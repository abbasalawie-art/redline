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

        public void Listen(IAnswers window)
        {
            Thread t = new Thread(delegate() { for (; ; ) { if (!Next(window)) Thread.Sleep(500); } });
            t.IsBackground = true;
            t.Name = "other starts";
            t.Start();
        }

        bool Next(IAnswers window)
        {
            try
            {
                PipeSecurity only = new PipeSecurity();
                only.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.NetworkSid, null), PipeAccessRights.FullControl, AccessControlType.Deny));
                only.AddAccessRule(new PipeAccessRule(WindowsIdentity.GetCurrent().User, PipeAccessRights.FullControl, AccessControlType.Allow));
                NamedPipeServerStream pipe = new NamedPipeServerStream(name, PipeDirection.InOut, 16, PipeTransmissionMode.Byte, PipeOptions.None, 4096, 4096, only);
                pipe.WaitForConnection();
                ThreadPool.QueueUserWorkItem(delegate { using (pipe) { try { Answer(pipe, window); } catch (Exception e) { Log.Error("another start", e); } } });
                return true;
            }
            catch (Exception e) { Log.Error("listening for other starts", e); return false; }
        }

        static void Answer(Stream pipe, IAnswers window)
        {
            StreamReader from = new StreamReader(pipe, new UTF8Encoding(false));
            StreamWriter to = new StreamWriter(pipe, new UTF8Encoding(false));
            to.AutoFlush = true;
            string word = from.ReadLine();
            if (word == "open")
            {
                List<string> files = new List<string>();
                string line;
                while (!string.IsNullOrEmpty(line = from.ReadLine()) && files.Count < Files.Most + 1) files.Add(line);
                to.WriteLine(window.OpenFiles(files) ? "ok" : "closing");
            }
            else if (word == "quit") to.WriteLine(window.Quit() ? "closing" : "stays");
        }

        // ---- a later one asks -----------------------------------------------------

        /// <summary>Say something to the first Redline. Its answer, or null if there is none to be had in that time.</summary>
        string Ask(int ms, string word, List<string> files, out int process)
        {
            string answer = null;
            int server = 0;
            Thread t = new Thread(delegate()
            {
                try
                {
                    using (NamedPipeClientStream pipe = new NamedPipeClientStream(".", name, PipeDirection.InOut, PipeOptions.None, TokenImpersonationLevel.Identification))
                    {
                        pipe.Connect(Math.Min(ms, 1000));
                        uint pid;
                        if (GetNamedPipeServerProcessId(pipe.SafePipeHandle.DangerousGetHandle(), out pid)) { server = (int)pid; AllowSetForegroundWindow(pid); }
                        StreamWriter to = new StreamWriter(pipe, new UTF8Encoding(false));
                        to.WriteLine(word);
                        if (files != null) { foreach (string f in files) to.WriteLine(f); to.WriteLine(); }
                        to.Flush();
                        answer = new StreamReader(pipe, new UTF8Encoding(false)).ReadLine();
                    }
                }
                catch (Exception) { /* not listening yet, or ended half-way */ }
            });
            t.IsBackground = true;
            t.Start();
            t.Join(ms);
            process = server;
            return answer;
        }

        public enum Handed { Over, NobodyThere, NoAnswer }

        /// <summary>Hand files to the Redline that runs. It may be starting (not listening yet) or closing: then this waits for it.</summary>
        public Handed HandOver(List<string> files, int ms)
        {
            Stopwatch clock = Stopwatch.StartNew();
            while (clock.ElapsedMilliseconds < ms)
            {
                int process;
                if (Ask(5000, "open", files, out process) == "ok") return Handed.Over;
                if (Take(200)) return Handed.NobodyThere;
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
                if (left <= 0) return false;
                string answer = Ask(left, "quit", null, out process);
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
    }
}
