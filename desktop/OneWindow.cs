// One Redline at a time for each data folder. A second start hands its files to the first and ends; --quit asks the first to close.
// They talk through a named pipe that only this user can open. What goes through it is one of two words and names of PDFs.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace Redline
{
    /// <summary>What the first Redline does for a later start.</summary>
    interface IAnswers
    {
        /// <summary>Open these and come to the front. False if this window is on its way out.</summary>
        bool OpenFiles(List<string> files);
        /// <summary>Close the window as if the person had. False if it stays open; does not return true before the end is certain.</summary>
        bool Quit();
    }

    sealed class OneWindow : IDisposable
    {
        readonly string name;
        Mutex mutex;
        bool mine;

        public OneWindow(string dataFolder)
        {
            string who = WindowsIdentity.GetCurrent().User.Value;
            using (SHA256 sha = SHA256.Create())
            {
                byte[] sum = sha.ComputeHash(Encoding.UTF8.GetBytes(who + "|" + dataFolder.TrimEnd('\\').ToUpperInvariant()));
                name = "Redline-" + BitConverter.ToString(sum, 0, 12).Replace("-", "");
            }
        }

        /// <summary>Be the one Redline, if there is none.</summary>
        public bool Take(int ms)
        {
            if (mutex == null) mutex = new Mutex(false, "Local\\" + name);
            try { mine = mutex.WaitOne(ms); }
            catch (AbandonedMutexException) { mine = true; }          // the one before ended without saying goodbye
            return mine;
        }

        // ---- the first one listens ------------------------------------------------

        const int Patience = 3000;                 // for the words of a later start, which come at once
        const int Longest = 1 << 20;               // more letters than all the paths of one start have
        readonly object hands = new object();
        string lastHand;                           // the files handed over last, by the number their start gave them
        Task<bool> lastTaken;                      // and whether the window took them

        public void Listen(IAnswers window)
        {
            bool said = false;                     // a pipe that cannot be opened goes into the log once, not twice a second
            Thread t = new Thread(delegate() { for (; ; ) { if (Next(window, said)) said = false; else { said = true; Thread.Sleep(500); } } });
            t.IsBackground = true;
            t.Name = "other starts";
            t.Start();
        }

        bool Next(IAnswers window, bool said)
        {
            try
            {
                PipeSecurity only = new PipeSecurity();
                only.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.NetworkSid, null), PipeAccessRights.FullControl, AccessControlType.Deny));
                only.AddAccessRule(new PipeAccessRule(WindowsIdentity.GetCurrent().User, PipeAccessRights.FullControl, AccessControlType.Allow));
                NamedPipeServerStream pipe = new NamedPipeServerStream(name, PipeDirection.InOut, 16, PipeTransmissionMode.Byte, PipeOptions.Asynchronous, 4096, 4096, only);
                pipe.WaitForConnection();
                ThreadPool.QueueUserWorkItem(delegate { using (pipe) { try { Answer(pipe, window); } catch (Exception e) { Log.Error("another start", e); } } });
                return true;
            }
            catch (Exception e) { if (!said) Log.Error("listening for other starts", e); return false; }
        }

        /// <summary>What a later start has to say: its lines up to an empty one. Null if they do not come: whoever connects and says nothing must not block the way for the others.</summary>
        static string[] Hear(Stream pipe)
        {
            Stopwatch clock = Stopwatch.StartNew();
            MemoryStream all = new MemoryStream();
            byte[] some = new byte[4096];
            while (all.Length < Longest)
            {
                Task<int> read = pipe.ReadAsync(some, 0, some.Length);
                if (!read.Wait(Math.Max(0, Patience - (int)clock.ElapsedMilliseconds)) || read.Result == 0) return null;
                all.Write(some, 0, read.Result);
                string words = new UTF8Encoding(false).GetString(all.GetBuffer(), 0, (int)all.Length);
                if (words.EndsWith("\n\n", StringComparison.Ordinal)) return words.TrimEnd('\n').Split('\n');
            }
            return null;
        }

        void Answer(Stream pipe, IAnswers window)
        {
            string[] lines = Hear(pipe);
            string answer = null;
            if (lines != null && lines[0].StartsWith("open ", StringComparison.Ordinal))
            {
                List<string> files = new List<string>(lines);
                files.RemoveAt(0);
                Task<bool> taken;
                lock (hands)          // a start that had no answer in time asks again, with the same number: its files are opened once
                {
                    if (lines[0] != lastHand) { lastHand = lines[0]; lastTaken = Task.Factory.StartNew(delegate { return window.OpenFiles(files); }); }
                    taken = lastTaken;
                }
                if (!taken.Result) lock (hands) lastHand = null;
                answer = taken.Result ? "ok" : "closing";
            }
            else if (lines != null && lines[0] == "quit") answer = window.Quit() ? "closing" : "stays";
            if (answer == null) return;
            byte[] back = Encoding.UTF8.GetBytes(answer + "\n");
            pipe.Write(back, 0, back.Length);
        }

        // ---- a later one asks -----------------------------------------------------

        /// <summary>Say something to the first Redline. Its answer, or null if there is none to be had in that time.</summary>
        string Ask(int ms, string word, List<string> files, out int process, out bool stranger)
        {
            string answer = null;
            int server = 0;
            bool other = false;
            Thread t = new Thread(delegate()
            {
                try
                {
                    using (NamedPipeClientStream pipe = new NamedPipeClientStream(".", name, PipeDirection.InOut, PipeOptions.None, TokenImpersonationLevel.Identification))
                    {
                        pipe.Connect(Math.Min(ms, 1000));
                        uint pid;
                        if (GetNamedPipeServerProcessId(pipe.SafePipeHandle.DangerousGetHandle(), out pid)) server = (int)pid;
                        // Any program of this user can take the name of the pipe first; Windows then gives its number for every connection.
                        // Which files are opened is for Redline only.
                        string it = ProgramOf(server), me = ProgramOf(Process.GetCurrentProcess().Id);
                        if (files != null && !string.Equals(it, me, StringComparison.OrdinalIgnoreCase)) { other = it != null; return; }
                        AllowSetForegroundWindow(pid);
                        StringBuilder all = new StringBuilder(word).Append('\n');
                        if (files != null) foreach (string f in files) if (f.Length > 0) all.Append(f.Replace("\n", "")).Append('\n');
                        byte[] words = Encoding.UTF8.GetBytes(all.Append('\n').ToString());
                        pipe.Write(words, 0, words.Length);
                        answer = new StreamReader(pipe, new UTF8Encoding(false)).ReadLine();
                    }
                }
                catch (Exception) { /* not listening yet, or ended half-way */ }
            });
            t.IsBackground = true;
            t.Start();
            t.Join(ms);
            process = server;
            stranger = other;
            return answer;
        }

        /// <summary>The file a process runs from. Null if it has ended.</summary>
        static string ProgramOf(int process)
        {
            IntPtr p = OpenProcess(0x1000, false, process);          // enough to ask for its name, and no more
            if (p == IntPtr.Zero) return null;
            StringBuilder path = new StringBuilder(32768);
            int size = path.Capacity;
            try { return QueryFullProcessImageName(p, 0, path, ref size) ? path.ToString() : null; }
            finally { CloseHandle(p); }
        }

        public enum Handed { Over, NobodyThere, NoAnswer, Stranger }

        /// <summary>Hand files to the Redline that runs. It may be starting (not listening yet) or closing: then this waits for it.</summary>
        public Handed HandOver(List<string> files, int ms)
        {
            Stopwatch clock = Stopwatch.StartNew();
            string word = "open " + Guid.NewGuid().ToString("N");
            while (clock.ElapsedMilliseconds < ms)
            {
                int process;
                bool stranger;
                if (Ask(5000, word, files, out process, out stranger) == "ok") return Handed.Over;
                if (Take(200)) return Handed.NobodyThere;
                if (stranger) return Handed.Stranger;
            }
            return Handed.NoAnswer;
        }

        /// <summary>Ask the Redline that runs to close. True when none is running any more.</summary>
        public bool AskToQuit(int ms)
        {
            Stopwatch clock = Stopwatch.StartNew();
            while (!Take(0))
            {
                int left = ms - (int)clock.ElapsedMilliseconds, process;
                bool stranger;
                if (left <= 0) return false;
                string answer = Ask(left, "quit", null, out process, out stranger);
                if (answer == "stays") return false;
                left = Math.Max(0, ms - (int)clock.ElapsedMilliseconds);
                if (process != 0) try { using (Process p = Process.GetProcessById(process)) p.WaitForExit(left); } catch (ArgumentException) { /* gone already */ }
                Thread.Sleep(50);
            }
            return true;
        }

        public void Dispose()
        {
            if (mutex == null) return;
            if (mine) try { mutex.ReleaseMutex(); } catch (ApplicationException) { /* taken on another thread */ }
            mutex.Dispose();
            mutex = null;
        }

        [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetNamedPipeServerProcessId(IntPtr pipe, out uint process);
        [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(uint process);
        [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, int process);
        [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr process, int how, StringBuilder path, ref int size);
    }
}
