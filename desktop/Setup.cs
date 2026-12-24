// Redline's setup: puts the Windows program on the PC, updates it and takes it away again. For this user only, so it never needs an
// administrator. Built by build-setup.ps1 with the compiler that is part of Windows, which knows C# 5.
//
// The same source makes two programs. "Redline Setup.exe" carries the whole program folder inside it. "Uninstall.exe" carries nothing
// and lies beside Redline.exe: Windows starts it from Installed apps, and after an update that was cut off.
//
//   /quiet                 no window: what went wrong goes to the error output, and the exit code tells (Ended, below)
//   /uninstall             take Redline away
//   /drawings:keep|delete  with /quiet /uninstall: what becomes of the drawings kept in Redline. Without it they stay
//   /desktop:yes|no        a shortcut on the desktop     } without them: as chosen the last time, both yes the first time
//   /openwith:yes|no       offer Redline for PDF files   }
//   /root:<folder>         for tests: everything goes there and not to the real places ...
//   /keys:<HKCU subkey>    ... and this stands in for HKEY_CURRENT_USER\Software. The two only go together
//   /repair                finish or undo what was cut off. Windows starts it at the next sign-in
//
// How an update keeps the old version working until the new one is whole:
//   Programs\Redline           the program, with setup.txt: the list of what the setup put there. Only what is on it is ever deleted
//   Programs\Redline.update    only while the setup works: update.txt (which update this is), Uninstall.exe, new\ and later old\
// The new version is written to new\ and read back while the old one still runs. Then two folders change their names, Redline to old
// and new to Redline, which takes no time and cannot stop half-way through a file. If the PC goes off at any moment, the next sign-in
// starts Redline.update\Uninstall.exe /repair: the id in setup.txt and update.txt says whether the new version is in place (then the
// rest is finished) or not (then the old one gets its name back). The next start of a setup does the same.
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Runtime.Versioning;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

// Without this .NET takes the program for an old one and refuses paths of more than 260 letters, which the browser's own data has
[assembly: TargetFramework(".NETFramework,Version=v4.8", FrameworkDisplayName = ".NET Framework 4.8")]
[assembly: AssemblyProduct("Redline")]
[assembly: AssemblyCompany("Redline")]
[assembly: ComVisible(false)]
[assembly: DefaultDllImportSearchPaths(DllImportSearchPath.System32)]

namespace Redline.Setup
{
    /// <summary>The exit code.</summary>
    enum Ended { AllDone = 0, Failed = 1, NotUnderstood = 2, CalledOff = 3, StillOpen = 4, RunsAlready = 5, Damaged = 6 }

    /// <summary>Something the person can be told in words. Nothing else ever reaches the window.</summary>
    sealed class Trouble : Exception
    {
        public readonly Ended Code;
        public Trouble(Ended code, string words) : base(words) { Code = code; }
        public Trouble(Ended code, string words, Exception from) : base(words, from) { Code = code; }
        /// <summary>For the small print, when nobody foresaw it: something to ask about.</summary>
        public string Small { get { return Message == Disk.Unforeseen && InnerException != null ? "Code " + (InnerException.HResult & 0xffff) : null; } }
    }

    static class Program
    {
        [STAThread]
        static int Main(string[] args)
        {
            SetDefaultDllDirectories(0x800);                                  // a setup is often started from Downloads: no dll from there
            Directory.SetCurrentDirectory(Environment.SystemDirectory);       // a folder somebody stands in cannot be taken away
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Ended ended;
            // The repair at the sign-in is never seen either: what it cannot do today it tries again the next time
            bool quiet = Array.Exists(args, delegate(string a) { return string.Equals(a, "/quiet", StringComparison.OrdinalIgnoreCase) || string.Equals(a, "/repair", StringComparison.OrdinalIgnoreCase); });
            try { ended = Run(args, quiet); }
            catch (Trouble t) { ended = Tell(quiet, t); }
            catch (Exception e) { ended = Tell(quiet, new Trouble(Ended.Failed, Disk.InWords(e), e)); }
            Disk.DropLeft();
            return (int)ended;
        }

        static Ended Tell(bool quiet, Trouble t)
        {
            if (quiet) Console.Error.WriteLine(t.Message + (t.Small == null ? "" : " " + t.Small));
            else SetupWindow.Say(t);
            return t.Code;
        }

        static Ended Run(string[] args, bool quiet)
        {
            Options o = new Options(args);
            if (Test.On && o.Root == null) throw new Trouble(Ended.NotUnderstood, "A test never touches the real places: it needs /root: and /keys:.");
            Places at = new Places(o);
            if (!Package.Here && !o.Repair) o.Remove = true;                   // Uninstall.exe started by hand

            // One at a time for one user and one place, whoever started it
            string name = "Redline.Setup." + Package.Hash(Encoding.UTF8.GetBytes(WindowsIdentity.GetCurrent().User.Value + "|" + at.Program.ToUpperInvariant())).Substring(0, 24);
            using (Mutex one = new Mutex(false, "Global\\" + name))
            {
                bool mine;
                try { mine = one.WaitOne(o.Repair ? 60000 : 0); }
                catch (AbandonedMutexException) { mine = true; }               // the one before was stopped half-way: Recover sees to it
                if (!mine)
                {
                    if (o.Repair) return Ended.RunsAlready;
                    if (o.Quiet) throw new Trouble(Ended.RunsAlready, "The setup of Redline runs already.");
                    SetupWindow.ShowOther(name);
                    return Ended.RunsAlready;
                }
                try
                {
                    Job job = new Job(at);
                    if (o.Repair) { job.NextTimeAgain(); job.Recover(); return Ended.AllDone; }
                    if (!o.Quiet) return SetupWindow.Open(job, o, name);
                    if (o.Remove) job.Remove(o.Delete ?? false);
                    else
                    {
                        Package pack = Package.Open();
                        job.Recover();
                        job.LookAround();
                        job.Install(pack, o.Desktop ?? job.WantsDesktop, o.OpenWith ?? job.WantsOpenWith);
                    }
                    foreach (string note in job.Notes) Console.Error.WriteLine(note);
                    return job.Notes.Count == 0 ? Ended.AllDone : Ended.Failed;
                }
                finally { one.ReleaseMutex(); }
            }
        }

        [DllImport("kernel32.dll")] static extern bool SetDefaultDllDirectories(uint which);
    }

    /// <summary>For tests/setup-test.ps1 and without effect unless REDLINE_TEST is set, as in the program (Test.cs).</summary>
    //   REDLINE_TEST         the window opens outside the visible screen, takes no focus and has no taskbar button
    //   REDLINE_TEST_LOOK    dark or light: what Windows is taken to be set to
    //   REDLINE_TEST_SCALE   1.5: draw as on a screen of 150 %
    //   REDLINE_TEST_BREAK   <where>:<how>. Where: the calls of Break. How: fail, full (the disk), kill (as if the PC went off),
    //                        stuck (fails again when it is undone). Several with a comma between them
    static class Test
    {
        public static readonly bool On = !string.IsNullOrEmpty(Environment.GetEnvironmentVariable("REDLINE_TEST"));
        static string Get(string name) { return On ? Environment.GetEnvironmentVariable(name) : null; }
        public static readonly string Look = Get("REDLINE_TEST_LOOK");
        static readonly List<string> broken = new List<string>((Get("REDLINE_TEST_BREAK") ?? "").Split(','));

        public static float Scale
        {
            get { float f; return float.TryParse(Get("REDLINE_TEST_SCALE"), NumberStyles.Float, CultureInfo.InvariantCulture, out f) ? f : 0; }
        }

        public static void Break(string where)
        {
            foreach (string how in new[] { "kill", "full", "fail", "stuck" })
            {
                string b = where + ":" + how;
                if (!broken.Contains(b)) continue;
                if (how == "kill") { Process.GetCurrentProcess().Kill(); Thread.Sleep(Timeout.Infinite); }
                if (how != "stuck") broken.Remove(b);
                throw how == "full" ? new IOException("test", unchecked((int)0x80070070)) : new IOException("test");
            }
        }
    }

    sealed class Options
    {
        public readonly bool Quiet, Repair;
        public bool Remove;
        public readonly bool? Delete, Desktop, OpenWith;
        public readonly string Root, Keys;

        public Options(string[] args)
        {
            foreach (string a in args)
            {
                int colon = a.IndexOf(':');
                string name = (colon < 0 ? a : a.Substring(0, colon)).ToLowerInvariant(), value = colon < 0 ? null : a.Substring(colon + 1);
                if (name == "/quiet" && value == null) Quiet = true;
                else if (name == "/uninstall" && value == null) Remove = true;
                else if (name == "/repair" && value == null) Repair = true;
                else if (name == "/drawings") Delete = Either(a, value, "delete", "keep");
                else if (name == "/desktop") Desktop = Either(a, value, "yes", "no");
                else if (name == "/openwith") OpenWith = Either(a, value, "yes", "no");
                else if (name == "/root" && !string.IsNullOrEmpty(value)) Root = value;
                else if (name == "/keys" && !string.IsNullOrEmpty(value)) Keys = value.Trim('\\');
                else throw Unknown(a);
            }
            if ((Root == null) != (Keys == null)) throw new Trouble(Ended.NotUnderstood, "/root: and /keys: go together: half a test would change the real places.");
            if (Root == null) return;
            try { Root = Path.GetFullPath(Root).TrimEnd('\\'); }
            catch (Exception e) { throw new Trouble(Ended.NotUnderstood, "The folder after /root: is not a path that Windows knows.", e); }
            string[] k = Keys.Split('\\');
            if (k.Length < 2 || !k[0].Equals("Software", StringComparison.OrdinalIgnoreCase) || !k[1].StartsWith("RedlineTest", StringComparison.OrdinalIgnoreCase) || Array.IndexOf(k, "") >= 0)
                throw new Trouble(Ended.NotUnderstood, "The key after /keys: has to start with Software\\RedlineTest.");
        }

        static Trouble Unknown(string a) { return new Trouble(Ended.NotUnderstood, "This was given at the start, but the setup does not know it: " + a); }

        static bool Either(string a, string value, string yes, string no)
        {
            if (string.Equals(value, yes, StringComparison.OrdinalIgnoreCase)) return true;
            if (string.Equals(value, no, StringComparison.OrdinalIgnoreCase)) return false;
            throw Unknown(a);
        }
    }

    /// <summary>Where everything goes.</summary>
    sealed class Places
    {
        public const string ExeName = "Redline.exe", RemoverName = "Uninstall.exe", ListName = "setup.txt";
        public readonly string Program, Work, Data, Menu, Desktop;
        /// <summary>Under HKEY_CURRENT_USER. "Software", but not in a test.</summary>
        public readonly string Keys;
        public readonly bool Real;
        readonly string root;

        public Places(Options o)
        {
            Real = o.Root == null;
            root = o.Root;
            string local = Real ? Known(Environment.SpecialFolder.LocalApplicationData) : root;
            Program = local + @"\Programs\Redline";
            Data = local + @"\Redline";
            Menu = Real ? Known(Environment.SpecialFolder.Programs) : root + @"\Start Menu";
            Desktop = Real ? Known(Environment.SpecialFolder.DesktopDirectory) : root + @"\Desktop";
            Work = Program + ".update";
            Keys = o.Keys ?? "Software";
        }

        static string Known(Environment.SpecialFolder f)
        {
            string p = Environment.GetFolderPath(f, Environment.SpecialFolderOption.DoNotVerify);
            if (string.IsNullOrEmpty(p)) throw new Trouble(Ended.Failed, "Windows does not say where this user's programs go.");
            return p.TrimEnd('\\');
        }

        public string Exe { get { return Program + "\\" + ExeName; } }
        public string Entry { get { return Keys + @"\Microsoft\Windows\CurrentVersion\Uninstall\Redline"; } }
        /// <summary>What the program has to be told so that a copy made by a test keeps to its own folder.</summary>
        public string DataSwitch { get { return Real ? "" : " --data \"" + Data + "\""; } }
        public string Switches { get { return Real ? "" : " \"/root:" + root + "\" \"/keys:" + Keys + "\""; } }
    }

    // ---- files --------------------------------------------------------------------

    static class Disk
    {
        /// <summary>The form in which Windows takes paths of any length.</summary>
        public static string L(string p)
        {
            if (p.StartsWith(@"\\?\", StringComparison.Ordinal)) return p;
            return p.StartsWith(@"\\", StringComparison.Ordinal) ? @"\\?\UNC\" + p.Substring(2) : @"\\?\" + p;
        }

        public static bool Exists(string p) { return File.Exists(L(p)) || Directory.Exists(L(p)); }

        /// <summary>A junction or a symbolic link: what lies behind it is somewhere else. Not so the files that OneDrive holds back.</summary>
        public static bool IsLink(string p)
        {
            FindData d;
            IntPtr h = FindFirstFile(L(p), out d);
            if (h == new IntPtr(-1)) return false;
            FindClose(h);
            return (d.Attributes & 0x400) != 0 && (d.Reserved0 & 0x20000000) != 0;
        }

        /// <summary>Does the way from this folder to that file lead through a link?</summary>
        public static bool ThroughLink(string folder, string relative)
        {
            for (int i = relative.IndexOf('\\'); i > 0; i = relative.IndexOf('\\', i + 1)) if (IsLink(folder + "\\" + relative.Substring(0, i))) return true;
            return false;
        }

        /// <summary>Names of what is in a folder.</summary>
        public static List<string> In(string folder)
        {
            List<string> names = new List<string>();
            foreach (string p in Directory.GetFileSystemEntries(L(folder))) names.Add(p.Substring(p.LastIndexOf('\\') + 1));
            return names;
        }

        /// <summary>Virus scanners and the search of Windows hold new files for moments: try again for a while before giving up.</summary>
        public static void Patiently(int ms, Action what)
        {
            Stopwatch clock = Stopwatch.StartNew();
            for (; ; )
            {
                try { what(); return; }
                catch (Exception e)
                {
                    if (!(e is IOException || e is UnauthorizedAccessException) || IsFull(e) || clock.ElapsedMilliseconds > ms) throw;
                    Thread.Sleep(150);
                }
            }
        }

        public static bool IsFull(Exception e) { int c = e.HResult & 0xffff; return e is IOException && (c == 0x70 || c == 0x27); }

        /// <summary>Another name on the same disk, for a file or a whole folder. All of it or nothing.</summary>
        public static void Move(string from, string to, int ms)
        {
            Patiently(ms, delegate { if (!MoveFileEx(L(from), L(to), 8)) throw LastError(); });
        }

        static Exception LastError()
        {
            int c = Marshal.GetLastWin32Error();
            if (c == 5) return new UnauthorizedAccessException(new Win32Exception(c).Message);
            return new IOException(new Win32Exception(c).Message, unchecked((int)0x80070000) | c);
        }

        public static void Write(string path, string text)
        {
            byte[] b = new UTF8Encoding(false).GetBytes(text);
            using (FileStream f = new FileStream(L(path), FileMode.Create, FileAccess.Write, FileShare.None)) { f.Write(b, 0, b.Length); f.Flush(true); }
        }

        /// <summary>Delete one file. A link goes, what it points to stays.</summary>
        public static void Delete(string path)
        {
            if (!File.Exists(L(path))) return;
            if (IsMe(path)) { StepOut(path); return; }
            Patiently(4000, delegate
            {
                FileAttributes a = File.GetAttributes(L(path));
                if ((a & FileAttributes.ReadOnly) != 0) File.SetAttributes(L(path), a & ~FileAttributes.ReadOnly);
                File.Delete(L(path));
            });
        }

        /// <summary>Take a folder away if nothing is in it. True if it is gone.</summary>
        public static bool DropEmpty(string folder)
        {
            if (!Directory.Exists(L(folder))) return true;
            if (IsLink(folder)) return false;
            bool empty = false;
            Patiently(4000, delegate { empty = In(folder).Count == 0; if (empty) Directory.Delete(L(folder), false); });
            return empty;
        }

        /// <summary>A folder with all that is in it. For the browser's data only. Links go, what they point to stays.</summary>
        public static void DropAll(string folder)
        {
            foreach (string name in In(folder))
            {
                string p = folder + "\\" + name;
                if (!Directory.Exists(L(p)) || File.Exists(L(p))) Delete(p);
                else if (IsLink(p)) Patiently(4000, delegate { Directory.Delete(L(p), false); });
                else DropAll(p);
            }
            Patiently(4000, delegate
            {
                DirectoryInfo d = new DirectoryInfo(L(folder));
                if ((d.Attributes & FileAttributes.ReadOnly) != 0) d.Attributes &= ~FileAttributes.ReadOnly;
                d.Delete(false);
            });
        }

        // ---- a program cannot delete itself while it runs, but it can move out ----

        static readonly List<string> left = new List<string>();

        /// <summary>The same file, whatever way the path is written (short names, another letter for the same disk).</summary>
        static bool IsMe(string path)
        {
            string me = Assembly.GetExecutingAssembly().Location;
            if (string.Equals(me, path, StringComparison.OrdinalIgnoreCase)) return true;
            if (!string.Equals(Path.GetExtension(me), Path.GetExtension(path), StringComparison.OrdinalIgnoreCase)) return false;
            string a = Id(me), b = Id(path);
            return a != null && a == b;
        }

        static string Id(string path)
        {
            try
            {
                using (FileStream f = new FileStream(L(path), FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                {
                    FileInfo2 i;
                    return GetFileInformationByHandle(f.SafeFileHandle, out i) ? i.Volume + "/" + i.IndexHigh + "/" + i.IndexLow : null;
                }
            }
            catch (IOException) { return null; }
            catch (UnauthorizedAccessException) { return null; }
        }

        static void StepOut(string path)
        {
            string name = "\\Redline-remove-" + Guid.NewGuid().ToString("N").Substring(0, 8) + ".exe";
            // The second place is for a PC whose temporary folder is on another disk: moving is not possible between disks
            foreach (string folder in new[] { Path.GetTempPath().TrimEnd('\\'), Path.GetDirectoryName(Path.GetDirectoryName(path)) })
                if (MoveFileEx(L(path), L(folder + name), 0)) { left.Add(folder + name); return; }
            throw LastError();
        }

        /// <summary>The very last thing: a hidden cmd waits until this program has ended and deletes the file it ran from.</summary>
        public static void DropLeft()
        {
            foreach (string path in left)
                try
                {
                    ProcessStartInfo s = new ProcessStartInfo(Environment.SystemDirectory + "\\cmd.exe",
                        "/d /v:off /c for /l %n in (1,1,60) do @if exist \"%REDLINE_GONE%\" (del /f /q \"%REDLINE_GONE%\" & if exist \"%REDLINE_GONE%\" ping -n 2 127.0.0.1)");
                    s.EnvironmentVariables["REDLINE_GONE"] = path;             // not in the line itself: a user name may hold & or %
                    s.UseShellExecute = false;
                    s.CreateNoWindow = true;
                    s.WorkingDirectory = Environment.SystemDirectory;
                    Process.Start(s).Dispose();
                }
                catch (Win32Exception) { /* no cmd on this PC: one small file stays in the temporary folder */ }
        }

        // ---- in words ---------------------------------------------------------------

        public const string Unforeseen = "Something stopped it that the setup did not expect.";

        public static string InWords(Exception e)
        {
            if (IsFull(e)) return "The disk is full. Make some room, then try again.";
            if (e is UnauthorizedAccessException || e is System.Security.SecurityException) return "Windows did not allow it. A protection program may be in the way.";
            int c = e.HResult & 0xffff;
            if (e is IOException && (c == 32 || c == 33)) return "Another program holds a file of Redline open. Close it or restart the PC, then try again.";
            return Unforeseen;
        }

        /// <summary>The programs that hold one of these files open, as Windows calls them. Null if it cannot tell.</summary>
        public static string Holders(List<string> files)
        {
            uint session;
            StringBuilder key = new StringBuilder(33);
            if (files.Count == 0 || RmStartSession(out session, 0, key) != 0) return null;
            try
            {
                uint need, count = 8, reason = 0;
                RmProcess[] found = new RmProcess[count];
                if (RmRegisterResources(session, (uint)files.Count, files.ToArray(), 0, null, 0, null) != 0) return null;
                int answer = RmGetList(session, out need, ref count, found, ref reason);
                if (answer != 0 && answer != 234) return null;
                List<string> names = new List<string>();
                for (int i = 0; i < count && i < found.Length; i++)
                    if (found[i].Id != Process.GetCurrentProcess().Id && !string.IsNullOrEmpty(found[i].Name) && !names.Contains(found[i].Name)) names.Add(found[i].Name);
                return names.Count == 0 ? null : string.Join(" and ", names.GetRange(0, Math.Min(2, names.Count)).ToArray());
            }
            finally { RmEndSession(session); }
        }

        public static Trouble InUse(List<string> files)
        {
            string who = Holders(files);
            return new Trouble(Ended.Failed, who == null ? "Another program holds a file of Redline open. Close it or restart the PC, then try again."
                : "Redline's files are held open by " + who + ". Close that, then try again.");
        }

        public static long Free(string folder)
        {
            while (!Directory.Exists(L(folder)) && folder.LastIndexOf('\\') > 2) folder = folder.Substring(0, folder.LastIndexOf('\\'));
            long free, all, total;
            return GetDiskFreeSpaceEx(L(folder) + "\\", out free, out all, out total) ? free : long.MaxValue;
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode, Pack = 4)]
        struct FindData
        {
            public uint Attributes;
            public long Created, Read, Written;
            public uint SizeHigh, SizeLow, Reserved0, Reserved1;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string Name;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 14)] public string Short;
        }
        [StructLayout(LayoutKind.Sequential, Pack = 4)]
        struct FileInfo2 { public uint Attributes; public long Created, Read, Written; public uint Volume, SizeHigh, SizeLow, Links, IndexHigh, IndexLow; }
        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode, Pack = 4)]
        struct RmProcess
        {
            public int Id;
            public long Started;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string Name;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)] public string Service;
            public int Kind;
            public uint Status, Session;
            [MarshalAs(UnmanagedType.Bool)] public bool CanRestart;
        }
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr FindFirstFile(string path, out FindData d);
        [DllImport("kernel32.dll")] static extern bool FindClose(IntPtr h);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool MoveFileEx(string from, string to, int how);
        [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetFileInformationByHandle(Microsoft.Win32.SafeHandles.SafeFileHandle h, out FileInfo2 i);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool GetDiskFreeSpaceEx(string folder, out long free, out long all, out long total);
        [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode)] static extern int RmStartSession(out uint session, int flags, StringBuilder key);
        [DllImport("rstrtmgr.dll")] static extern int RmEndSession(uint session);
        [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode)] static extern int RmRegisterResources(uint session, uint files, string[] names, uint apps, RmProcess[] a, uint services, string[] s);
        [DllImport("rstrtmgr.dll")] static extern int RmGetList(uint session, out uint need, ref uint count, [In, Out] RmProcess[] found, ref uint reason);
    }

    /// <summary>setup.txt in the program's folder: what the setup put there and what was chosen.</summary>
    sealed class Record
    {
        const string First = "Redline setup list 1. Updating and removing go by this list: only what is on it is deleted.";
        public string Id = "", Version = "";
        public bool Desktop = true, OpenWith = true;
        public long Size;
        public readonly List<string> Files = new List<string>();

        public void Write(string folder)
        {
            StringBuilder s = new StringBuilder(First).Append("\r\nid=").Append(Id).Append("\r\nversion=").Append(Version)
                .Append("\r\ndesktop=").Append(Desktop ? "yes" : "no").Append("\r\nopenwith=").Append(OpenWith ? "yes" : "no")
                .Append("\r\nsize=").Append(Size.ToString(CultureInfo.InvariantCulture)).Append("\r\n");
            foreach (string f in Files) s.Append("file=").Append(f).Append("\r\n");
            Disk.Write(folder + "\\" + Places.ListName, s.Append("end\r\n").ToString());
        }

        /// <summary>The list of a folder. Null if there is none, or it is not whole. A name on it that leads out of the folder does not count.</summary>
        public static Record Of(string folder)
        {
            string path = Disk.L(folder + "\\" + Places.ListName);
            if (!File.Exists(path)) return null;
            string[] lines = File.ReadAllLines(path, Encoding.UTF8);
            if (lines.Length < 2 || lines[0] != First || lines[lines.Length - 1] != "end") return null;
            Record r = new Record();
            foreach (string line in lines)
            {
                int eq = line.IndexOf('=');
                string name = eq < 0 ? "" : line.Substring(0, eq), value = line.Substring(eq + 1);
                if (name == "id") r.Id = value;
                else if (name == "version") r.Version = value;
                else if (name == "desktop") r.Desktop = value == "yes";
                else if (name == "openwith") r.OpenWith = value == "yes";
                else if (name == "size") long.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out r.Size);
                else if (name == "file" && Package.IsPlain(value, '\\')) r.Files.Add(value);
            }
            return r;
        }

        public bool Lists(string relative) { return Files.Exists(delegate(string f) { return f.Equals(relative, StringComparison.OrdinalIgnoreCase); }); }

        /// <summary>The folders the files are in, the innermost first.</summary>
        public List<string> Folders()
        {
            List<string> all = new List<string>();
            foreach (string f in Files)
                for (int i = f.LastIndexOf('\\'); i > 0; i = f.LastIndexOf('\\', i - 1))
                {
                    string d = f.Substring(0, i);
                    if (!all.Exists(delegate(string x) { return x.Equals(d, StringComparison.OrdinalIgnoreCase); })) all.Add(d);
                }
            all.Sort(delegate(string a, string b) { return b.Split('\\').Length.CompareTo(a.Split('\\').Length); });
            return all;
        }
    }

    /// <summary>The program folder inside this file.</summary>
    sealed class Package
    {
        public static bool Here { get { return Built.PackageHash.Length > 0; } }

        readonly byte[] zip;
        public readonly List<string> Files = new List<string>();
        public long Size { get; private set; }

        Package(byte[] b) { zip = b; }

        static Trouble Damaged() { return new Trouble(Ended.Damaged, "Part of it is missing, or was changed on the way here. Nothing on this PC was touched. Get the file once more."); }

        /// <summary>Everything about the file is checked before anything on the PC changes.</summary>
        public static Package Open()
        {
            byte[] b;
            using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("package"))
            {
                if (s == null) throw Damaged();
                b = new byte[s.Length];
                int n = 0, got;
                while (n < b.Length && (got = s.Read(b, n, b.Length - n)) > 0) n += got;
            }
            if (Hash(b) != Built.PackageHash) throw Damaged();
            Package p = new Package(b);
            HashSet<string> seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            using (ZipArchive z = p.Zip())
                foreach (ZipArchiveEntry e in z.Entries)
                {
                    if (!IsPlain(e.FullName, '/') || e.FullName.Equals(Places.ListName, StringComparison.OrdinalIgnoreCase) || !seen.Add(e.FullName)) throw Damaged();
                    p.Files.Add(e.FullName.Replace('/', '\\'));
                    p.Size += e.Length;
                }
            if (!seen.Contains(Places.ExeName) || !seen.Contains(Places.RemoverName)) throw Damaged();
            return p;
        }

        ZipArchive Zip() { return new ZipArchive(new MemoryStream(zip, false), ZipArchiveMode.Read); }

        public static string Hash(byte[] b) { using (SHA256 sha = SHA256.Create()) return BitConverter.ToString(sha.ComputeHash(b)).Replace("-", "").ToLowerInvariant(); }

        /// <summary>A name below the folder: no way up, no drive, no second stream of a file, nothing Windows reads in another way than it is written.</summary>
        public static bool IsPlain(string name, char slash)
        {
            if (name.Length == 0 || name.Length > 200) return false;
            foreach (string part in name.Split(slash))
            {
                if (part.Length == 0 || part.EndsWith(".", StringComparison.Ordinal) || part.EndsWith(" ", StringComparison.Ordinal) || part.StartsWith(" ", StringComparison.Ordinal)) return false;
                foreach (char c in part) if (c < 32 || c == 127 || "\\/:*?\"<>|".IndexOf(c) >= 0) return false;
                string stem = part.Split('.')[0].TrimEnd().ToUpperInvariant();
                if (Array.IndexOf(new[] { "CON", "PRN", "AUX", "NUL", "CONIN$", "CONOUT$" }, stem) >= 0) return false;
                if (stem.Length == 4 && (stem.StartsWith("COM", StringComparison.Ordinal) || stem.StartsWith("LPT", StringComparison.Ordinal)) && !char.IsLetter(stem[3])) return false;
            }
            return true;
        }

        /// <summary>Write the files, make sure they are on the disk and not only on their way there, and read them back.</summary>
        public void Unpack(string to, Predicate<string> which, Action<long> soFar)
        {
            long done = 0;
            int n = 0;
            using (ZipArchive z = Zip())
                foreach (ZipArchiveEntry e in z.Entries)
                {
                    string name = e.FullName.Replace('/', '\\');
                    if (!which(name)) continue;
                    if (++n == z.Entries.Count / 2) Test.Break("unpack");
                    string path = to + "\\" + name;
                    Directory.CreateDirectory(Disk.L(path.Substring(0, path.LastIndexOf('\\'))));
                    byte[] b = new byte[e.Length];
                    using (Stream s = e.Open()) { int at = 0, got; while (at < b.Length && (got = s.Read(b, at, b.Length - at)) > 0) at += got; }
                    using (FileStream f = new FileStream(Disk.L(path), FileMode.CreateNew, FileAccess.Write, FileShare.None)) { f.Write(b, 0, b.Length); f.Flush(true); }
                    string want = Hash(b), have = null;
                    Disk.Patiently(4000, delegate { have = Hash(File.ReadAllBytes(Disk.L(path))); });
                    if (have != want) throw new Trouble(Ended.Failed, "A file did not arrive on the disk as it was written. The disk or a virus scanner may be the reason.");
                    soFar(done += b.Length);
                }
        }
    }

    // ---- the work -----------------------------------------------------------------

    sealed class Job
    {
        const string ProgId = "Redline.PDF.1", PlanName = "update.txt", PlanFirst = "Redline update 1", RunOnceName = "Redline Setup";
        const string WhatItIs = "Opens and marks up PDF drawings";
        /// <summary>What the program keeps in its data folder: the drawings with everything else of the page, small files of its own, and an empty folder.</summary>
        const string Drawings = "WebView2", Going = "WebView2.removing";
        static readonly string[] SmallData = { "window.txt", "window.txt.new", "redline.log" };

        public readonly Places At;
        /// <summary>How far it is, from 0 to 100, and what it does now.</summary>
        public Action<int, string> Progress = delegate { };
        /// <summary>What did not work although the rest did.</summary>
        public readonly List<string> Notes = new List<string>();
        /// <summary>After an Install that failed: nothing is different from before.</summary>
        public bool AsBefore { get; private set; }
        /// <summary>After Remove: the program's folder is still there because it holds something else.</summary>
        public bool FolderStays { get; private set; }

        /// <summary>Folders and keys that others use as well, which were not there before the first install. They go when they are empty again.</summary>
        readonly List<string> madeKeys = new List<string>(), madeFolders = new List<string>();

        public Job(Places at) { At = at; }

        string Old { get { return At.Work + "\\old"; } }
        string New { get { return At.Work + "\\new"; } }

        // ---- what is there ----------------------------------------------------------

        /// <summary>The version on this PC, or null.</summary>
        public string Installed { get; private set; }
        public bool WantsDesktop { get; private set; }
        public bool WantsOpenWith { get; private set; }
        public bool HasDrawings { get { return Disk.Exists(At.Data + "\\" + Drawings); } }

        public void LookAround()
        {
            Record r = Record.Of(At.Program);
            Installed = r != null && File.Exists(Disk.L(At.Exe)) ? r.Version : null;
            // Somebody who has thrown the shortcut away does not want it back with every update
            WantsDesktop = Installed == null || r.Desktop && MyLink(At.Desktop) != null;
            WantsOpenWith = Installed == null || r.OpenWith;
        }

        // ---- install and update -----------------------------------------------------

        public void Install(Package pack, bool desktop, bool openWith)
        {
            Record was = Record.Of(At.Program);
            Check(pack, was);
            if (was != null) was.Desktop = MyLink(At.Desktop) != null;          // as it is, not as it was chosen: that is what "as before" means
            Record now = new Record();
            now.Id = Guid.NewGuid().ToString("N");
            now.Version = Built.Version;
            now.Desktop = desktop;
            now.OpenWith = openWith;
            bool registering = false;
            AsBefore = true;
            try
            {
                Prepare(pack, was, now);
                CloseRedline(74);
                Progress(80, "Putting it in its place");
                PutInPlace();
                registering = true;
                Register(now);
            }
            catch (Exception e)
            {
                Undo(was, now, registering);
                if (e is Trouble) throw;
                throw new Trouble(Ended.Failed, Disk.InWords(e), e);
            }
            Progress(92, "Tidying up");
            // From here on the new version is there and known to Windows. What cannot be tidied now is tidied at the next sign-in
            try { Tidy(); }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
            Progress(100, "");
        }

        void Check(Package pack, Record was)
        {
            object release = Registry.GetValue(@"HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full", "Release", 0);
            if (!(release is int) || (int)release < 528040) throw new Trouble(Ended.Failed, "Redline needs Windows 11, or Windows 10 with the updates of 2019 or later.");
            if (Disk.IsLink(At.Program)) throw new Trouble(Ended.Failed, "The folder " + At.Program + " leads to another place. The setup does not write through it. Take that link away, then try again.");
            if (was == null && Disk.Exists(At.Exe)) throw new Trouble(Ended.Failed, "In " + At.Program + " is a Redline that this setup did not put there. Rename that folder, then try again.");
            if (Disk.Exists(At.Work)) throw new Trouble(Ended.Failed, "The folder " + At.Work + " is in the way. Move it somewhere else, then try again.");
            List<string> all = new List<string>(pack.Files);
            all.Add(Places.ListName);
            foreach (string f in all)          // Windows does not start a program from a longer path, and shortcuts cannot hold one
                if (At.Program.Length + 1 + f.Length > 259) throw new Trouble(Ended.Failed, "The path of the folder is too long for Windows programs: " + At.Program);
            if (Math.Max(At.Menu.Length, At.Desktop.Length) + 1 + LinkNames[1].Length > 259) throw new Trouble(Ended.Failed, "The path of the Start menu or the desktop is too long for a shortcut.");
            long need = pack.Size + 8 * 1024 * 1024;
            if (was != null) foreach (string k in KitsOf(was, pack)) need += Length(k);
            if (Disk.Free(At.Program) < need) throw new Trouble(Ended.Failed, "There is not enough room on the disk: Redline needs " + (need + 1024 * 1024 - 1) / (1024 * 1024) + " MB.");
        }

        long Length(string relative) { FileInfo f = new FileInfo(Disk.L(At.Program + "\\" + relative)); return f.Exists ? f.Length : 0; }

        /// <summary>A symbol set that an earlier setup brought and this one does not: it stays with the program.</summary>
        static List<string> KitsOf(Record was, Package pack)
        {
            Predicate<string> kit = delegate(string f) { return f.StartsWith("kits\\", StringComparison.OrdinalIgnoreCase); };
            return pack.Files.Exists(kit) ? new List<string>() : was.Files.FindAll(kit);
        }

        /// <summary>The whole new version beside the old one, which still works and may even be open.</summary>
        void Prepare(Package pack, Record was, Record now)
        {
            Progress(0, "Unpacking the files");
            string once = RunOnce;
            MakeFolder(Path.GetDirectoryName(At.Program));
            Remember(madeKeys, MissingKeys(once));
            Directory.CreateDirectory(Disk.L(At.Work));
            StringBuilder plan = new StringBuilder(PlanFirst).Append("\r\nid=").Append(now.Id).Append("\r\n");
            foreach (string k in madeKeys) plan.Append("key=").Append(k).Append("\r\n");
            foreach (string f in madeFolders) plan.Append("folder=").Append(f).Append("\r\n");
            Disk.Write(At.Work + "\\" + PlanName, plan.Append("end\r\n").ToString());
            pack.Unpack(At.Work, delegate(string f) { return f == Places.RemoverName; }, delegate { });
            Shared(once).Dispose();
            NextTimeAgain();

            List<string> kits = was == null ? new List<string>() : KitsOf(was, pack);
            kits.RemoveAll(delegate(string f) { return !File.Exists(Disk.L(At.Program + "\\" + f)) || Disk.ThroughLink(At.Program, f); });
            now.Files.AddRange(pack.Files);
            now.Files.AddRange(kits);
            now.Size = pack.Size;
            foreach (string k in kits) now.Size += Length(k);
            Directory.CreateDirectory(Disk.L(New));
            now.Write(New);                                                   // first, so that whatever follows can be taken away by it
            pack.Unpack(New, delegate { return true; }, delegate(long n) { Progress((int)(2 + 68 * n / Math.Max(1, pack.Size)), "Unpacking the files"); });
            foreach (string k in kits)
            {
                byte[] b = File.ReadAllBytes(Disk.L(At.Program + "\\" + k));
                string to = New + "\\" + k;
                Directory.CreateDirectory(Disk.L(to.Substring(0, to.LastIndexOf('\\'))));
                using (FileStream f = new FileStream(Disk.L(to), FileMode.CreateNew, FileAccess.Write, FileShare.None)) { f.Write(b, 0, b.Length); f.Flush(true); }
            }
        }

        /// <summary>Two folders change their names. If the second does not, the first gets its own back at once.</summary>
        void PutInPlace()
        {
            bool had = Disk.Exists(At.Program);
            if (had)
                try { Disk.Move(At.Program, Old, 8000); }
                catch (Exception e) { if (e is IOException || e is UnauthorizedAccessException) throw Disk.InUse(FilesIn(At.Program)); throw; }
            try { Test.Break("swap"); Disk.Move(New, At.Program, 8000); }
            catch (Exception) { if (had) Disk.Move(Old, At.Program, 8000); throw; }
            Test.Break("swapped");
        }

        static List<string> FilesIn(string folder)
        {
            Record r = Record.Of(folder);
            return r == null ? new List<string>() : r.Files.ConvertAll(delegate(string f) { return folder + "\\" + f; }).FindAll(delegate(string p) { return File.Exists(Disk.L(p)); });
        }

        /// <summary>The new version did not come about: everything as it was before.</summary>
        void Undo(Record was, Record now, bool registering)
        {
            try
            {
                Record there = Record.Of(At.Program);
                if (there != null && there.Id == now.Id) Disk.Move(At.Program, New, 8000);
                if (Disk.Exists(Old) && !Disk.Exists(At.Program)) { Test.Break("undo"); Disk.Move(Old, At.Program, 8000); }
                if (registering) { if (was != null) Register(was); else Unregister(); }
                Drop(New, false);
                DropWork();
                DropMade();
                AsBefore = !Disk.Exists(At.Work);
            }
            catch (Exception e)
            {
                AsBefore = false;
                // The repair at the next sign-in, or the next start of a setup, goes on from here
                if (!(e is IOException || e is UnauthorizedAccessException || e is System.Security.SecurityException || e is Trouble)) throw;
            }
        }

        // ---- what was cut off -------------------------------------------------------

        /// <summary>Finish or undo an update that was cut off. Does nothing if there is none.</summary>
        public void Recover()
        {
            Remember(madeKeys, Entry("MadeKeys"));
            Remember(madeFolders, Entry("MadeFolders"));
            if (!Directory.Exists(Disk.L(At.Work)) || Disk.IsLink(At.Work)) return;
            string plan = At.Work + "\\" + PlanName, id = null;
            string[] lines = File.Exists(Disk.L(plan)) ? File.ReadAllLines(Disk.L(plan), Encoding.UTF8) : new string[0];
            if (lines.Length == 0 || lines[0] != PlanFirst || lines[lines.Length - 1] != "end")
            {
                // Cut off before anything was done, or a folder of somebody else
                List<string> there = Disk.In(At.Work);
                if (there.Count == 1 && there[0] == PlanName) Disk.Delete(plan);
                Disk.DropEmpty(At.Work);
                return;
            }
            foreach (string line in lines)
            {
                if (line.StartsWith("id=", StringComparison.Ordinal)) id = line.Substring(3);
                if (line.StartsWith("key=", StringComparison.Ordinal)) Remember(madeKeys, new[] { line.Substring(4) });
                if (line.StartsWith("folder=", StringComparison.Ordinal)) Remember(madeFolders, new[] { line.Substring(7) });
            }
            Record r = Record.Of(At.Program);
            if (r != null && r.Id == id) { Register(r); Tidy(); }
            else
            {
                if (Disk.Exists(Old) && !Disk.Exists(At.Program)) { Disk.Move(Old, At.Program, 8000); r = Record.Of(At.Program); }
                Drop(New, false);
                if (r != null) { r.Desktop = MyLink(At.Desktop) != null; Register(r); }
                DropWork();
            }
            DropMade();
        }

        /// <summary>After the change of names: what the person had put among the old files comes along, the rest goes.</summary>
        void Tidy()
        {
            if (Disk.Exists(Old) && !Disk.IsLink(Old))
            {
                Record r = Record.Of(Old);
                if (r != null || !(Disk.In(Old).Contains(Places.ListName))) CarryOver(r, "");
                Test.Break("tidy");
                Drop(Old, false);
            }
            DropWork();
            DropMade();
        }

        void CarryOver(Record old, string inside)
        {
            foreach (string name in Disk.In(Old + inside))
            {
                string rel = inside + "\\" + name, from = Old + rel, to = At.Program + rel, plain = rel.Substring(1);
                bool folder = Directory.Exists(Disk.L(from)) && !Disk.IsLink(from);
                if (folder && (old != null && old.Folders().Exists(delegate(string d) { return d.Equals(plain, StringComparison.OrdinalIgnoreCase); }) || Disk.Exists(to)))
                {
                    CarryOver(old, rel);
                    if (old == null || !old.Folders().Exists(delegate(string d) { return d.Equals(plain, StringComparison.OrdinalIgnoreCase); })) Disk.DropEmpty(from);
                    continue;
                }
                if (!folder && (plain.Equals(Places.ListName, StringComparison.OrdinalIgnoreCase) || old != null && old.Lists(plain))) continue;
                Directory.CreateDirectory(Disk.L(to.Substring(0, to.LastIndexOf('\\'))));
                string free = to;
                for (int n = 1; Disk.Exists(free); n++) free = to.Substring(0, to.LastIndexOf('\\') + 1) + Path.GetFileNameWithoutExtension(name) + " (kept" + (n > 1 ? " " + n : "") + ")" + Path.GetExtension(name);
                Disk.Move(from, free, 4000);
            }
        }

        /// <summary>Take away what the list of this folder names, and the folder if nothing else is in it. The list goes last.</summary>
        static bool Drop(string folder, bool keepRemover)
        {
            if (!Directory.Exists(Disk.L(folder)) || Disk.IsLink(folder)) return true;
            Record r = Record.Of(folder);
            if (r != null)
            {
                int n = 0;
                foreach (string f in r.Files)
                {
                    if (keepRemover && ++n == r.Files.Count / 2) Test.Break("remove");
                    if (keepRemover && f.Equals(Places.RemoverName, StringComparison.OrdinalIgnoreCase)) continue;
                    if (!Disk.ThroughLink(folder, f)) Disk.Delete(folder + "\\" + f);
                }
                foreach (string d in r.Folders()) if (!Disk.ThroughLink(folder, d)) Disk.DropEmpty(folder + "\\" + d);
                if (keepRemover) return false;
                Disk.Delete(folder + "\\" + Places.ListName);
            }
            else
            {
                List<string> there = Disk.In(folder);
                if (there.Count == 1 && there[0] == Places.ListName) Disk.Delete(folder + "\\" + Places.ListName);          // cut off while it was written
            }
            return Disk.DropEmpty(folder);
        }

        string RunOnce { get { return At.Keys + @"\Microsoft\Windows\CurrentVersion\RunOnce"; } }

        /// <summary>Let Windows start the repair at the next sign-in. It takes the line away before it starts it, so an attempt that fails has to ask again.</summary>
        public void NextTimeAgain()
        {
            string repair = At.Work + "\\" + Places.RemoverName;
            if (!File.Exists(Disk.L(repair))) return;
            using (RegistryKey k = Registry.CurrentUser.CreateSubKey(RunOnce))
            {
                k.SetValue(RunOnceName, "\"" + repair + "\" /repair" + At.Switches);
                k.Flush();                                                    // at once: it is for the case that the power goes
            }
        }

        void DropWork()
        {
            if (!Directory.Exists(Disk.L(At.Work)) || Disk.Exists(Old) || Disk.Exists(New)) return;
            Disk.Delete(At.Work + "\\" + Places.RemoverName);
            Disk.Delete(At.Work + "\\" + PlanName);
            Disk.DropEmpty(At.Work);
            using (RegistryKey k = Registry.CurrentUser.OpenSubKey(RunOnce, true)) if (k != null) k.DeleteValue(RunOnceName, false);
        }

        // ---- a Redline that is open -------------------------------------------------

        void CloseRedline(int percent)
        {
            if (!File.Exists(Disk.L(At.Exe))) return;
            Progress(percent, "Closing Redline. If it asks something, answer it there");
            Trouble open = new Trouble(Ended.StillOpen, "Redline is still open. Finish what you are doing there and close it, then try again.");
            try
            {
                ProcessStartInfo s = new ProcessStartInfo(At.Exe, "--quit" + At.DataSwitch);
                s.UseShellExecute = false;
                s.WorkingDirectory = Environment.SystemDirectory;
                using (Process p = Process.Start(s))
                {
                    if (!p.WaitForExit(30000)) { p.Kill(); throw open; }
                    if (p.ExitCode == 1) throw open;
                }
            }
            catch (Win32Exception) { /* a Redline that cannot be started any more cannot be open either; the next lines make sure */ }
            Stopwatch clock = Stopwatch.StartNew();
            while (Runs(At.Exe)) { if (clock.ElapsedMilliseconds > 5000) throw open; Thread.Sleep(100); }
            Test.Break("closed");
        }

        /// <summary>Does a program run from this very file? A Redline for other data, or one that no longer answers.</summary>
        static bool Runs(string exe)
        {
            bool runs = false;
            foreach (Process p in Process.GetProcessesByName(Path.GetFileNameWithoutExtension(exe)))
                using (p)
                {
                    StringBuilder path = new StringBuilder(1024);
                    int n = path.Capacity;
                    IntPtr h = OpenProcess(0x1000, false, p.Id);
                    if (h == IntPtr.Zero) continue;
                    if (QueryFullProcessImageName(h, 0, path, ref n) && string.Equals(path.ToString(), exe, StringComparison.OrdinalIgnoreCase)) runs = true;
                    CloseHandle(h);
                }
            return runs;
        }

        // ---- remove -----------------------------------------------------------------

        public void Remove(bool drawings)
        {
            Progress(0, "Looking at what is there");
            Recover();
            Record r = Record.Of(At.Program);
            bool known = Has(At.Entry);
            if (Disk.IsLink(At.Program)) r = null;
            if (r == null && !known) throw new Trouble(Ended.Failed, "There is no Redline on this PC that this setup has put there.");
            if (r != null)
            {
                CloseRedline(10);
                MakeSureNothingIsHeld(r);
            }
            if (Disk.Exists(At.Data + "\\" + Going) || drawings) { Progress(35, "Deleting the drawings"); DropDrawings(drawings); }
            Progress(60, "Taking the program away");
            try
            {
                Unlink(At.Menu);
                Unlink(At.Desktop);
                RemoveOpenWith();
                if (r != null) Drop(At.Program, true);
                // The entry goes when all but the remover itself has gone: until then the person can start this again from Installed apps
                Registry.CurrentUser.DeleteSubKeyTree(At.Entry, false);
                if (r != null) FolderStays = !Drop(At.Program, false);
            }
            catch (Exception e)
            {
                if (e is IOException || e is UnauthorizedAccessException) throw new Trouble(Ended.Failed, Disk.InWords(e), e);
                throw;
            }
            DropMade();
            TellWindows();
            Progress(100, "");
        }

        /// <summary>Before anything goes: if a file cannot be deleted, all of Redline stays and works.</summary>
        void MakeSureNothingIsHeld(Record r)
        {
            foreach (string f in r.Files)
            {
                string path = At.Program + "\\" + f;
                if (f.Equals(Places.RemoverName, StringComparison.OrdinalIgnoreCase) || !File.Exists(Disk.L(path)) || Disk.ThroughLink(At.Program, f)) continue;
                try
                {
                    Disk.Patiently(5000, delegate
                    {
                        FileAttributes a = File.GetAttributes(Disk.L(path));
                        if ((a & FileAttributes.ReadOnly) != 0) File.SetAttributes(Disk.L(path), a & ~FileAttributes.ReadOnly);
                        using (new FileStream(Disk.L(path), FileMode.Open, FileAccess.ReadWrite, FileShare.None)) { }
                    });
                }
                catch (Exception e) { if (e is IOException || e is UnauthorizedAccessException) throw Disk.InUse(new List<string> { path }); throw; }
            }
        }

        /// <summary>
        /// The browser's folder first gets another name: that works only when nobody holds any file in it, so the drawings go as a
        /// whole or not at all. One with that other name is what an earlier removal could not finish.
        /// </summary>
        void DropDrawings(bool all)
        {
            string from = At.Data + "\\" + Drawings, going = At.Data + "\\" + Going;
            if (Disk.IsLink(At.Data) || Disk.IsLink(from))
            {
                if (all) Notes.Add("The drawings were left where they are: " + At.Data + " leads to another folder, and the setup does not delete there.");
                return;
            }
            try
            {
                if (Disk.Exists(going)) Disk.DropAll(going);
                if (!all) return;
                if (Disk.Exists(from)) { Disk.Move(from, going, 12000); Disk.DropAll(going); }
                foreach (string f in SmallData) Disk.Delete(At.Data + "\\" + f);
                if (Disk.Exists(At.Data)) foreach (string f in Disk.In(At.Data)) if (f.StartsWith("write-test-", StringComparison.Ordinal) && f.EndsWith(".tmp", StringComparison.Ordinal)) Disk.Delete(At.Data + "\\" + f);
                Disk.DropEmpty(At.Data + "\\Exports");
                Disk.DropEmpty(At.Data);
            }
            catch (Exception e)
            {
                if (!(e is IOException || e is UnauthorizedAccessException)) throw;
                throw new Trouble(Ended.Failed, Disk.Exists(from) ? "The drawings are still in use by another program, so nothing was removed. Restart the PC, then try again."
                    : "Some of the drawings could not be deleted. The program is still there: restart the PC, then remove it again.", e);
            }
        }

        // ---- what Windows is told -----------------------------------------------------

        RegistryKey Own(string path) { return Registry.CurrentUser.CreateSubKey(At.Keys + "\\" + path); }
        static bool Has(string path) { using (RegistryKey k = Registry.CurrentUser.OpenSubKey(path)) return k != null; }

        void Register(Record r)
        {
            Progress(86, "Telling Windows");
            RegisterEntry(r);
            Test.Break("register");
            Link(At.Menu, "Start menu");
            if (r.Desktop) Link(At.Desktop, "desktop"); else Unlink(At.Desktop);
            if (r.OpenWith) AddOpenWith(); else RemoveOpenWith();
            // On the disk before the tidying takes away what a repair would need
            using (RegistryKey k = Registry.CurrentUser.OpenSubKey(At.Entry, true)) k.Flush();
            TellWindows();
        }

        void Unregister()
        {
            Unlink(At.Menu);
            Unlink(At.Desktop);
            RemoveOpenWith();
            Registry.CurrentUser.DeleteSubKeyTree(At.Entry, false);
            TellWindows();
        }

        /// <summary>Installed apps in the settings of Windows.</summary>
        void RegisterEntry(Record r)
        {
            string remove = "\"" + At.Program + "\\" + Places.RemoverName + "\" /uninstall";
            Shared(At.Entry.Substring(0, At.Entry.LastIndexOf('\\'))).Dispose();
            using (RegistryKey k = Registry.CurrentUser.CreateSubKey(At.Entry))
            {
                k.SetValue("DisplayName", "Redline");
                k.SetValue("DisplayVersion", r.Version);
                k.SetValue("Publisher", "Redline");
                k.SetValue("DisplayIcon", At.Exe + ",0");
                k.SetValue("InstallLocation", At.Program);
                k.SetValue("InstallDate", DateTime.Now.ToString("yyyyMMdd", CultureInfo.InvariantCulture));
                k.SetValue("EstimatedSize", (int)Math.Min(int.MaxValue, (r.Size + 1023) / 1024), RegistryValueKind.DWord);
                k.SetValue("UninstallString", remove + At.Switches);
                k.SetValue("QuietUninstallString", remove + " /quiet" + At.Switches);
                k.SetValue("NoModify", 1, RegistryValueKind.DWord);
                k.SetValue("NoRepair", 1, RegistryValueKind.DWord);
                SaveMade(k);
            }
        }

        /// <summary>
        /// "Open with" for PDF files, in the two ways Windows documents: the program by its name, and a kind of file that is offered
        /// beside the one in use. The value of .pdf itself and the person's own choice are never written, so nothing opens differently.
        /// </summary>
        void AddOpenWith()
        {
            string command = "\"" + At.Exe + "\"" + At.DataSwitch + " \"%1\"", icon = At.Exe + ",0";
            string app = @"Classes\Applications\" + Places.ExeName, kind = @"Classes\" + ProgId;
            Shared(At.Keys + @"\Classes\Applications").Dispose();
            if (IsOurs(app))
            {
                using (RegistryKey k = Own(app)) k.SetValue("FriendlyAppName", "Redline");
                using (RegistryKey k = Own(app + @"\DefaultIcon")) k.SetValue("", icon);
                using (RegistryKey k = Own(app + @"\shell\open\command")) k.SetValue("", command);
                using (RegistryKey k = Own(app + @"\SupportedTypes")) k.SetValue(".pdf", "");
            }
            using (RegistryKey k = Own(kind)) { k.SetValue("", "PDF drawing"); k.SetValue("AppUserModelID", Built.Identity); }
            using (RegistryKey k = Own(kind + @"\DefaultIcon")) k.SetValue("", icon);
            using (RegistryKey k = Own(kind + @"\shell\open\command")) k.SetValue("", command);
            using (RegistryKey k = Shared(At.Keys + @"\Classes\.pdf\OpenWithProgids")) k.SetValue(ProgId, new byte[0], RegistryValueKind.None);
        }

        void RemoveOpenWith()
        {
            using (RegistryKey k = Registry.CurrentUser.OpenSubKey(At.Keys + @"\Classes\.pdf\OpenWithProgids", true)) if (k != null) k.DeleteValue(ProgId, false);
            foreach (string mine in new[] { @"Classes\" + ProgId, @"Classes\Applications\" + Places.ExeName })
                if (Has(At.Keys + "\\" + mine) && IsOurs(mine)) Registry.CurrentUser.DeleteSubKeyTree(At.Keys + "\\" + mine, false);
        }

        /// <summary>Does this key start our Redline, or nothing that still exists? There are other programs of that name.</summary>
        bool IsOurs(string path)
        {
            using (RegistryKey k = Registry.CurrentUser.OpenSubKey(At.Keys + "\\" + path + @"\shell\open\command"))
            {
                string c = k == null ? null : k.GetValue("") as string;
                if (string.IsNullOrEmpty(c)) return true;
                if (c.StartsWith("\"" + At.Exe + "\"", StringComparison.OrdinalIgnoreCase)) return true;
                int end = c[0] == '"' ? c.IndexOf('"', 1) : c.IndexOf(' ');
                string exe = c[0] == '"' && end > 0 ? c.Substring(1, end - 1) : end > 0 ? c.Substring(0, end) : c;
                try { return !File.Exists(exe); }
                catch (ArgumentException) { return false; }
            }
        }

        /// <summary>Explorer reads the list for "Open with" again. Not in a test: it would redraw the person's desktop.</summary>
        void TellWindows() { if (At.Real) SHChangeNotify(0x08000000, 0, IntPtr.Zero, IntPtr.Zero); }

        // ---- folders and keys that belong to everybody ----------------------------------

        static void Remember(List<string> list, IEnumerable<string> more)
        {
            foreach (string m in more) if (!list.Exists(delegate(string x) { return x.Equals(m, StringComparison.OrdinalIgnoreCase); })) list.Add(m);
        }

        static List<string> MissingKeys(string path)
        {
            List<string> missing = new List<string>();
            for (int i = path.IndexOf('\\'); ; i = path.IndexOf('\\', i + 1))
            {
                string part = i < 0 ? path : path.Substring(0, i);
                if (!Has(part)) missing.Add(part);
                if (i < 0) return missing;
            }
        }

        /// <summary>Open a key that others use as well, and remember it if it was not there.</summary>
        RegistryKey Shared(string path)
        {
            List<string> missing = MissingKeys(path);
            if (missing.Count > 0)
            {
                Remember(madeKeys, missing);
                using (RegistryKey k = Registry.CurrentUser.OpenSubKey(At.Entry, true)) if (k != null) SaveMade(k);
            }
            return Registry.CurrentUser.CreateSubKey(path);
        }

        void MakeFolder(string path)
        {
            List<string> missing = new List<string>();
            for (string p = path; !string.IsNullOrEmpty(p) && !Directory.Exists(Disk.L(p)); p = Path.GetDirectoryName(p)) missing.Add(p);
            if (missing.Count == 0) return;
            Remember(madeFolders, missing);
            using (RegistryKey k = Registry.CurrentUser.OpenSubKey(At.Entry, true)) if (k != null) SaveMade(k);
            Directory.CreateDirectory(Disk.L(path));
        }

        void SaveMade(RegistryKey entry)
        {
            entry.SetValue("MadeKeys", madeKeys.ToArray(), RegistryValueKind.MultiString);
            entry.SetValue("MadeFolders", madeFolders.ToArray(), RegistryValueKind.MultiString);
        }

        string[] Entry(string value) { using (RegistryKey k = Registry.CurrentUser.OpenSubKey(At.Entry)) return (k == null ? null : k.GetValue(value) as string[]) ?? new string[0]; }

        /// <summary>What was made for Redline alone and is empty again goes, from the inside out.</summary>
        void DropMade()
        {
            Comparison<string> innerFirst = delegate(string a, string b) { return b.Length.CompareTo(a.Length); };
            madeKeys.Sort(innerFirst);
            madeFolders.Sort(innerFirst);
            foreach (string path in madeKeys.ToArray())
            {
                // A list that somebody has changed must not lead anywhere else
                if (!path.StartsWith(At.Keys + "\\", StringComparison.OrdinalIgnoreCase) && !(!At.Real && At.Keys.StartsWith(path, StringComparison.OrdinalIgnoreCase) && path.IndexOf('\\') > 0)) continue;
                using (RegistryKey k = Registry.CurrentUser.OpenSubKey(path)) if (k != null && (k.SubKeyCount > 0 || k.ValueCount > 0)) continue;
                Registry.CurrentUser.DeleteSubKey(path, false);
                madeKeys.Remove(path);
            }
            foreach (string path in madeFolders.ToArray()) if (Disk.DropEmpty(path)) madeFolders.Remove(path);
            using (RegistryKey k = Registry.CurrentUser.OpenSubKey(At.Entry, true)) if (k != null) SaveMade(k);
        }

        // ---- shortcuts ----------------------------------------------------------------

        /// <summary>The second name is for a PC that has a "Redline" there already, such as the one Chrome makes when it installs the app.</summary>
        static readonly string[] LinkNames = { "Redline.lnk", "Redline for Windows.lnk" };

        void Link(string folder, string where)
        {
            try
            {
                MakeFolder(folder);
                string path = MyLink(folder);
                foreach (string name in LinkNames) if (path == null && !Disk.Exists(folder + "\\" + name)) path = folder + "\\" + name;
                if (path == null) path = folder + "\\" + LinkNames[1];
                IShellLink link = (IShellLink)new ShellLink();
                Marshal.ThrowExceptionForHR(link.SetPath(At.Exe));
                Marshal.ThrowExceptionForHR(link.SetArguments(At.DataSwitch.Trim()));
                Marshal.ThrowExceptionForHR(link.SetDescription(WhatItIs));
                Marshal.ThrowExceptionForHR(link.SetIconLocation(At.Exe, 0));
                // The same identity as the program's window, so that it and the pinned icon are one on the taskbar
                PropertyKey id = new PropertyKey(new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), 5);
                using (PropVariant value = new PropVariant(Built.Identity))
                {
                    IPropertyStore store = (IPropertyStore)link;
                    Marshal.ThrowExceptionForHR(store.SetValue(ref id, value));
                    Marshal.ThrowExceptionForHR(store.Commit());
                }
                ((IPersistFile)link).Save(path, true);
                Marshal.FinalReleaseComObject(link);
                using (FileStream f = new FileStream(Disk.L(path), FileMode.Open, FileAccess.ReadWrite, FileShare.ReadWrite | FileShare.Delete)) f.Flush(true);
            }
            catch (Exception e)
            {
                // Windows can be set to guard the desktop against programs it does not know. The program works without a shortcut there
                if (!(e is COMException || e is IOException || e is UnauthorizedAccessException)) throw;
                Notes.Add("The shortcut in the " + where + " could not be made: Windows did not allow it.");
            }
        }

        void Unlink(string folder) { for (string p; (p = MyLink(folder)) != null; ) Disk.Delete(p); }

        /// <summary>The shortcut in this folder that starts our Redline, or null. One that leads to something else is left alone.</summary>
        string MyLink(string folder)
        {
            foreach (string name in LinkNames)
            {
                string path = folder + "\\" + name;
                if (!File.Exists(Disk.L(path))) continue;
                try
                {
                    IShellLink link = (IShellLink)new ShellLink();
                    ((IPersistFile)link).Load(path, 0);
                    StringBuilder to = new StringBuilder(1024);
                    link.GetPath(to, to.Capacity, IntPtr.Zero, 4);
                    Marshal.FinalReleaseComObject(link);
                    if (string.Equals(to.ToString(), At.Exe, StringComparison.OrdinalIgnoreCase)) return path;
                }
                catch (COMException) { }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
            return null;
        }

        [ComImport, Guid("00021401-0000-0000-C000-000000000046")] class ShellLink { }
        [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("000214F9-0000-0000-C000-000000000046")]
        interface IShellLink
        {
            [PreserveSig] int GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder path, int size, IntPtr data, uint how);
            [PreserveSig] int GetIDList(out IntPtr list);
            [PreserveSig] int SetIDList(IntPtr list);
            [PreserveSig] int GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder text, int size);
            [PreserveSig] int SetDescription([MarshalAs(UnmanagedType.LPWStr)] string text);
            [PreserveSig] int GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder path, int size);
            [PreserveSig] int SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string path);
            [PreserveSig] int GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder text, int size);
            [PreserveSig] int SetArguments([MarshalAs(UnmanagedType.LPWStr)] string text);
            [PreserveSig] int GetHotkey(out short key);
            [PreserveSig] int SetHotkey(short key);
            [PreserveSig] int GetShowCmd(out int how);
            [PreserveSig] int SetShowCmd(int how);
            [PreserveSig] int GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder path, int size, out int index);
            [PreserveSig] int SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string path, int index);
            [PreserveSig] int SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string path, uint reserved);
            [PreserveSig] int Resolve(IntPtr window, uint how);
            [PreserveSig] int SetPath([MarshalAs(UnmanagedType.LPWStr)] string path);
        }
        [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99")]
        interface IPropertyStore
        {
            [PreserveSig] int GetCount(out uint count);
            [PreserveSig] int GetAt(uint i, out PropertyKey key);
            [PreserveSig] int GetValue(ref PropertyKey key, [In, Out] PropVariant value);
            [PreserveSig] int SetValue(ref PropertyKey key, [In] PropVariant value);
            [PreserveSig] int Commit();
        }
        [StructLayout(LayoutKind.Sequential, Pack = 4)]
        struct PropertyKey { Guid set; uint id; public PropertyKey(Guid g, uint i) { set = g; id = i; } }
        [StructLayout(LayoutKind.Sequential)]
        sealed class PropVariant : IDisposable
        {
            ushort kind; ushort a, b, c; IntPtr text; IntPtr more;
            public PropVariant(string s) { kind = 31; text = Marshal.StringToCoTaskMemUni(s); }
            public void Dispose() { Marshal.FreeCoTaskMem(text); text = IntPtr.Zero; kind = 0; }
        }
        [DllImport("shell32.dll")] static extern void SHChangeNotify(int what, uint how, IntPtr a, IntPtr b);
        [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, int id);
        [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr process, int how, StringBuilder path, ref int size);
    }

    // ---- the window -----------------------------------------------------------------

    sealed class SetupWindow : Form
    {
        readonly Job job;
        readonly Panel foot = new Panel();
        readonly Picture picture = new Picture();
        readonly List<IRow> rows = new List<IRow>();
        readonly List<Push> buttons = new List<Push>();
        readonly int showMessage;
        float scale = 1;
        bool working;
        Package pack;
        Ended result = Ended.CalledOff;

        SetupWindow(Job j, string name)
        {
            job = j;
            showMessage = name == null ? 0 : RegisterWindowMessage(name);
            Text = "Redline Setup";
            AutoScaleMode = AutoScaleMode.None;
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            ShowInTaskbar = !Test.On;
            StartPosition = FormStartPosition.Manual;
            DoubleBuffered = true;
            Icon = Picture.WindowIcon();
            picture.TabStop = false;
            foot.AccessibleRole = AccessibleRole.Grouping;
        }

        // ---- the ways in ------------------------------------------------------------

        public static Ended Open(Job job, Options o, string name)
        {
            using (SetupWindow w = new SetupWindow(job, name))
            {
                if (o.Remove) w.AskRemove(o);
                else w.AskInstall(o);
                w.Begin();
                Application.Run(w);
                return w.result;
            }
        }

        /// <summary>A window that only says what went wrong.</summary>
        public static void Say(Trouble t)
        {
            using (SetupWindow w = new SetupWindow(null, null))
            {
                w.Page(t.Code == Ended.Damaged ? "This setup file is damaged" : "The setup cannot go on", t);
                w.Button("Close", true, w.Close);
                w.Begin();
                Application.Run(w);
            }
        }

        /// <summary>A second start brings the window of the first to the front.</summary>
        public static void ShowOther(string name)
        {
            AllowSetForegroundWindow(-1);
            PostMessage(new IntPtr(0xffff), RegisterWindowMessage(name), IntPtr.Zero, IntPtr.Zero);
        }

        // ---- what it says -------------------------------------------------------------

        void AskInstall(Options o)
        {
            pack = Package.Open();
            job.Recover();
            job.LookAround();
            string was = job.Installed, now = Built.Version;
            int order = was == null ? 0 : Compare(now, was);
            Tick desktop, open;
            string verb;
            if (was == null) { verb = "Install"; Page("Install Redline", "Opens PDF drawings and marks them up, in a window of its own. For you on this PC; no administrator needed."); }
            else if (order == 0) { verb = "Install again"; Page("Install Redline again", "Version " + now + " is on this PC already. This puts its files right. Your drawings stay."); }
            else if (order > 0) { verb = "Update"; Page("Update Redline", "Version " + was + " is on this PC, this is " + now + ". Your drawings stay."); }
            else { verb = "Go back to " + now; Page("Go back to Redline " + now, "The newer version " + was + " is on this PC. Your drawings stay."); }
            Row(new Words(Kind.Quiet, "Goes to"), 18);
            Row(new Words(Kind.Path, job.At.Program), 2);
            Row(desktop = new Tick("Shortcut on the desktop", o.Desktop ?? job.WantsDesktop), 14);
            Row(open = new Tick("Offer Redline under Open with for PDF files", o.OpenWith ?? job.WantsOpenWith), 0);
            Row(new Words(Kind.Under, "What opens your PDFs today stays the same."), 0);
            Button(verb, true, delegate { Work(was == null, verb, delegate { job.Install(pack, desktop.Checked, open.Checked); }, delegate { Installed(was, order, open.Checked); }); });
        }

        void Installed(string was, int order, bool openWith)
        {
            Page(was == null ? "Redline is installed" : order == 0 ? "Redline is installed again" : "Redline is now version " + Built.Version,
                (was == null ? "You find it in the Start menu." : "Your drawings are where they were.") + (openWith && was == null ? " To open a PDF in it: right-click the file, Open with, Redline." : ""));
            foreach (string note in job.Notes) Row(new Words(Kind.Body, note), 10);
            Button("Open Redline", true, delegate { StartRedline(); Close(); });
            Button("Close", false, Close);
        }

        void AskRemove(Options o)
        {
            job.Recover();
            Dot keep = null, delete = null;
            Page("Remove Redline", "Takes away the program, its shortcuts and its place under Open with. Your PDF files stay where they are.");
            if (job.HasDrawings)
            {
                Row(new Words(Kind.Body, "Delete the drawings kept in Redline as well?"), 18);
                Row(new Words(Kind.Quiet, "These are the ones listed under Files in Redline, with their markups."), 2);
                Row(keep = new Dot("No, keep them", !(o.Delete ?? false)), 6);
                Row(delete = new Dot("Yes, delete them for good", o.Delete ?? false), 0);
            }
            Button("Remove", true, delegate
            {
                bool all = delete != null && delete.Checked, had = delete != null;
                Work(false, "Remove", delegate { job.Remove(all); }, delegate { Removed(had, all); });
            });
            Button("Cancel", false, Close);
        }

        void Removed(bool had, bool all)
        {
            Page("Redline is removed", !had ? "Nothing of it is left on this PC." : all && job.Notes.Count == 0 ? "The drawings that were kept in it are deleted too." : all ? "The program is gone."
                : "The drawings kept in it are still on this PC. Install Redline again and they are back.");
            if (job.FolderStays) Row(new Words(Kind.Body, "One folder stays, because it holds something that Redline did not put there: " + job.At.Program), 10);
            foreach (string note in job.Notes) Row(new Words(Kind.Body, note), 10);
            Button("Close", true, Close);
        }

        static int Compare(string a, string b)
        {
            Version x, y;
            return Version.TryParse(a, out x) && Version.TryParse(b, out y) ? x.CompareTo(y) : string.CompareOrdinal(a, b);
        }

        // ---- the work, on a thread of its own -------------------------------------------

        void Work(bool first, string verb, Action what, Action then)
        {
            bool removing = verb == "Remove";
            Bar bar = new Bar();
            Words step = new Words(Kind.Quiet, " ");
            Page(removing ? "Removing Redline" : first ? "Installing Redline" : "Updating Redline", (string)null);
            Row(bar, 14);
            Row(step, 10);
            working = true;
            Arrange();
            job.Notes.Clear();
            job.Progress = delegate(int percent, string words)
            {
                BeginInvoke((Action)delegate { bar.Percent = percent; if (words != "" && step.Text != words) { step.Text = words; Arrange(); } });
            };
            Thread t = new Thread(delegate()
            {
                Trouble trouble = null;
                try { what(); }
                catch (Trouble x) { trouble = x; }
                catch (Exception x) { trouble = new Trouble(Ended.Failed, Disk.InWords(x), x); }
                BeginInvoke((Action)delegate
                {
                    working = false;
                    job.Progress = delegate { };
                    result = trouble != null ? trouble.Code : job.Notes.Count == 0 ? Ended.AllDone : Ended.Failed;
                    if (trouble == null) then();
                    else
                    {
                        Page(removing ? "Redline was not removed" : first ? "Redline was not installed" : "The update was not made", trouble);
                        if (!removing && !job.AsBefore) Row(new Words(Kind.Body, "Some of it could not be put back yet. Restart the PC: the rest is done when you sign in."), 10);
                        else if (!removing && !first) Row(new Words(Kind.Body, "The version you have is as it was, and so are your drawings."), 10);
                        Button("Try again", true, delegate { job.Recover(); job.LookAround(); Work(first, verb, what, then); });          // at once, with the same choices
                        Button("Close", false, Close);
                    }
                    Arrange();
                    FocusFirst();
                });
            });
            t.SetApartmentState(ApartmentState.STA);          // the shortcuts of Windows want it so
            t.IsBackground = true;
            t.Start();
        }

        void StartRedline()
        {
            try
            {
                ProcessStartInfo s = new ProcessStartInfo(job.At.Exe, job.At.DataSwitch.Trim());
                // Somebody has started the setup as an administrator: Explorer starts Redline as the person, or no file could be dropped on it
                if (job.At.Real && new WindowsPrincipal(WindowsIdentity.GetCurrent()).IsInRole(WindowsBuiltInRole.Administrator))
                    s = new ProcessStartInfo(Environment.GetFolderPath(Environment.SpecialFolder.Windows) + "\\explorer.exe", "\"" + job.At.Exe + "\"");
                s.UseShellExecute = false;
                s.WorkingDirectory = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
                using (Process p = Process.Start(s)) AllowSetForegroundWindow(p.Id);
            }
            catch (Win32Exception) { /* it can still be started from the Start menu, and says there what is wrong */ }
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            // Closing in the middle would leave the tidying to the next sign-in. Windows going down is another matter: Recover is made for it
            if (working && e.CloseReason == CloseReason.UserClosing) e.Cancel = true;
            base.OnFormClosing(e);
        }

        // ---- how it is laid out -----------------------------------------------------------

        void Page(string heading, string text)
        {
            SuspendLayout();
            foreach (Control c in new List<IRow>(rows).ConvertAll(delegate(IRow r) { return (Control)r; })) { Controls.Remove(c); c.Dispose(); }
            foreach (Push b in buttons) { foot.Controls.Remove(b); b.Dispose(); }
            rows.Clear();
            buttons.Clear();
            AcceptButton = CancelButton = null;
            if (!Controls.Contains(foot)) { Controls.Add(picture); Controls.Add(foot); }
            Row(new Words(Kind.Heading, heading), 0);
            if (text != null) Row(new Words(Kind.Body, text), 6);
            ResumeLayout(false);
        }

        void Page(string heading, Trouble t)
        {
            Page(heading, t.Message);
            if (t.Small != null) Row(new Words(Kind.Quiet, t.Small), 4);
        }

        void Row(IRow r, float gap)
        {
            r.Gap = gap;
            Control c = (Control)r;
            c.TabIndex = rows.Count;
            rows.Add(r);
            Controls.Add(c);
            foot.TabIndex = rows.Count + 1;
        }

        void Button(string text, bool main, Action press)
        {
            Push b = new Push(text, main);
            b.Click += delegate { BeginInvoke((Action)delegate { Guarded(press); }); };          // not from inside the button: the next page takes it away
            b.TabIndex = buttons.Count;
            buttons.Add(b);
            foot.Controls.Add(b);
            if (main) AcceptButton = b;
            if (text == "Close" || text == "Cancel") CancelButton = b;
        }

        /// <summary>Whatever happens is said in words, never in the window .NET has for it.</summary>
        void Guarded(Action what)
        {
            try { what(); }
            catch (Exception x)
            {
                Trouble t = x as Trouble ?? new Trouble(Ended.Failed, Disk.InWords(x), x);
                result = t.Code;
                Page("The setup cannot go on", t);
                Button("Close", true, Close);
                Arrange();
                FocusFirst();
            }
        }

        int Px(float n) { return (int)Math.Round(n * scale); }

        /// <summary>First time on the screen: in the middle of the one the person looks at.</summary>
        void Begin()
        {
            Rectangle s = Screen.FromPoint(Cursor.Position).WorkingArea;
            if (Test.On) s = new Rectangle(SystemInformation.VirtualScreen.Right + 2000, 0, 1920, 1040);
            Location = new Point(s.X + s.Width / 3, s.Y + s.Height / 4);          // on that screen before its scale is asked for
            scale = Test.Scale > 0 ? Test.Scale : GetDpiForWindow(Handle) / 96f;
            Look.Read();
            Look.TitleBar(Handle);
            Arrange();
            Location = new Point(s.X + (s.Width - Width) / 2, s.Y + (s.Height - Height) * 2 / 5);
            FocusFirst();
        }

        /// <summary>The keyboard starts at the first button, and whoever hears the window hears with it what the page says.</summary>
        void FocusFirst()
        {
            if (buttons.Count == 0) return;
            string said = "";
            foreach (IRow r in rows) if (r is Words) said += ((Words)r).Text + (((Words)r).Text.EndsWith(".", StringComparison.Ordinal) ? " " : ". ");
            buttons[0].AccessibleDescription = said.Trim();
            ActiveControl = buttons[0];
        }

        /// <summary>Everything in its place for this scale and these words. The window grows if it has to and never shrinks: buttons should not jump.</summary>
        void Arrange()
        {
            if (!IsHandleCreated) return;
            SuspendLayout();
            BackColor = Look.Paper;
            ForeColor = Look.Ink;
            foot.BackColor = Look.Foot;
            int width = Px(480), pad = Px(24), left = pad + Px(48) + Px(16), y = Px(22), inside = width - left - pad;
            picture.SetBounds(pad, pad, Px(48), Px(48));
            foreach (IRow r in rows)
            {
                Control c = (Control)r;
                r.Scale = scale;
                y += Px(r.Gap);
                int h = r.HeightFor(inside);
                c.SetBounds(left - r.Ring, y, inside + 2 * r.Ring, h);
                c.Invalidate();
                y += h;
            }
            y = Math.Max(y, picture.Bottom) + Px(24);
            int footHeight = Px(72), x = width - pad;
            y = Math.Max(y, Math.Max(Px(170), ClientSize.Width == width ? ClientSize.Height - footHeight : 0));
            foot.SetBounds(0, y, width, footHeight);
            for (int i = buttons.Count - 1; i >= 0; i--)
            {
                Push b = buttons[i];
                b.Scale = scale;
                int w = Math.Max(Px(112), b.WidthForText()), ring = b.Ring;
                x -= w;
                b.SetBounds(x - ring, (footHeight - Px(32)) / 2 - ring, w + 2 * ring, Px(32) + 2 * ring);
                x -= Px(8);
            }
            Edges e = new Edges();
            e.Right = width;
            e.Bottom = y + footHeight;
            AdjustWindowRectExForDpi(ref e, GetWindowLong(Handle, -16), false, GetWindowLong(Handle, -20), GetDpiForWindow(Handle));
            Size = new Size(e.Right - e.Left, e.Bottom - e.Top);
            ResumeLayout(false);
            Invalidate(true);
        }

        protected override bool ProcessDialogKey(Keys key)
        {
            if (key == Keys.Escape && CancelButton == null) { Close(); return true; }          // the first page has only one button
            return base.ProcessDialogKey(key);
        }

        protected override bool ShowWithoutActivation { get { return Test.On; } }

        protected override CreateParams CreateParams
        {
            get { CreateParams p = base.CreateParams; if (Test.On) p.ExStyle |= 0x08000000; return p; }
        }

        protected override void WndProc(ref Message m)
        {
            if (showMessage != 0 && m.Msg == showMessage)
            {
                if (!Test.On) { if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal; Activate(); }
                return;
            }
            base.WndProc(ref m);
            if (m.Msg == 0x02E0 && Test.Scale == 0)          // moved to a screen of another scale
            {
                Edges to = (Edges)Marshal.PtrToStructure(m.LParam, typeof(Edges));
                scale = (m.WParam.ToInt64() & 0xffff) / 96f;
                Location = new Point(to.Left, to.Top);
                Arrange();
            }
            if (m.Msg == 0x001A && IsHandleCreated) { Look.Read(); Look.TitleBar(Handle); Arrange(); }          // light, dark or contrast was changed
        }

        [StructLayout(LayoutKind.Sequential)] struct Edges { public int Left, Top, Right, Bottom; }
        [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr window);
        [DllImport("user32.dll")] static extern bool AdjustWindowRectExForDpi(ref Edges r, int style, bool menu, int more, uint dpi);
        [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr window, int which);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int RegisterWindowMessage(string name);
        [DllImport("user32.dll")] static extern bool PostMessage(IntPtr window, int message, IntPtr w, IntPtr l);
        [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int process);
    }

    // ---- what the window is made of: drawn here, because the controls of .NET know neither the dark nor today's look ----

    static class Look
    {
        public static bool Contrast;
        static bool dark;
        public static Color Paper = Color.White, Foot, Ink, Soft, Line, Fill, FillOver, Edge, Accent, OnAccent;

        public static void Read()
        {
            Contrast = SystemInformation.HighContrast;
            object light = Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 1);
            dark = Test.Look != null ? Test.Look == "dark" : light is int && (int)light == 0;
            if (Contrast)
            {
                Paper = Foot = Fill = FillOver = SystemColors.Window;
                Ink = Soft = Edge = Line = SystemColors.WindowText;
                Accent = SystemColors.Highlight;
                OnAccent = SystemColors.HighlightText;
                return;
            }
            Paper = dark ? Rgb(0x2b2b2b) : Rgb(0xffffff);
            Foot = dark ? Rgb(0x202020) : Rgb(0xf3f3f3);
            Ink = dark ? Rgb(0xffffff) : Rgb(0x1a1a1a);
            Soft = dark ? Rgb(0xc8c8c8) : Rgb(0x5c5c5c);
            Line = dark ? Rgb(0x1c1c1c) : Rgb(0xe5e5e5);
            Fill = dark ? Rgb(0x373737) : Rgb(0xfdfdfd);
            FillOver = dark ? Rgb(0x404040) : Rgb(0xf6f6f6);
            Edge = dark ? Rgb(0x9a9a9a) : Rgb(0x868686);
            // The colour the person has chosen in Windows, in the shade Windows itself takes for its buttons
            byte[] p = Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Explorer\Accent", "AccentPalette", null) as byte[];
            int at = dark ? 4 : 16;
            Accent = p != null && p.Length >= 32 ? Color.FromArgb(p[at], p[at + 1], p[at + 2]) : dark ? Rgb(0x4cc2ff) : Rgb(0x0067c0);
            OnAccent = Light(Accent) > 0.18 ? Color.Black : Color.White;
        }

        static Color Rgb(int c) { return Color.FromArgb(c >> 16 & 255, c >> 8 & 255, c & 255); }

        /// <summary>Relative luminance. At 0.18 black and white can be read equally well.</summary>
        static double Light(Color c)
        {
            Func<byte, double> l = delegate(byte b) { double v = b / 255.0; return v <= 0.03928 ? v / 12.92 : Math.Pow((v + 0.055) / 1.055, 2.4); };
            return 0.2126 * l(c.R) + 0.7152 * l(c.G) + 0.0722 * l(c.B);
        }

        public static Color Mix(Color a, Color b, float part)
        {
            return Color.FromArgb((int)(a.R + (b.R - a.R) * part), (int)(a.G + (b.G - a.G) * part), (int)(a.B + (b.B - a.B) * part));
        }

        /// <summary>The title bar in the colour of what is under it.</summary>
        public static void TitleBar(IntPtr window)
        {
            int d = dark && !Contrast ? 1 : 0, c = Contrast ? -1 : Paper.R | Paper.G << 8 | Paper.B << 16;
            DwmSetWindowAttribute(window, 20, ref d, 4);          // dark: Windows 10 of 2020 and later
            DwmSetWindowAttribute(window, 35, ref c, 4);          // its colour: Windows 11
        }

        public static GraphicsPath Round(RectangleF r, float radius)
        {
            GraphicsPath p = new GraphicsPath();
            float d = Math.Min(radius * 2, Math.Min(r.Width, r.Height));
            p.AddArc(r.X, r.Y, d, d, 180, 90);
            p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
            p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
            p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
            p.CloseFigure();
            return p;
        }

        /// <summary>Where the keyboard is.</summary>
        public static void FocusRing(Graphics g, Rectangle r, float s)
        {
            float w = 2 * s;
            using (GraphicsPath p = Round(new RectangleF(r.X + w / 2, r.Y + w / 2, r.Width - w, r.Height - w), 6 * s))
            using (Pen pen = new Pen(Ink, w)) g.DrawPath(pen, p);
        }

        public static Font Face(string name, float px) { return new Font(name, px, FontStyle.Regular, GraphicsUnit.Pixel); }

        [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr window, int what, ref int value, int size);
    }

    interface IRow
    {
        /// <summary>Distance to the row above, in 96ths of an inch.</summary>
        float Gap { get; set; }
        float Scale { set; }
        int HeightFor(int width);
        /// <summary>Room around it for the mark of the keyboard.</summary>
        int Ring { get; }
    }

    enum Kind { Heading, Body, Quiet, Under, Path }

    sealed class Words : Label, IRow
    {
        readonly Kind kind;
        float s = 1;

        public Words(Kind k, string text) { kind = k; Text = text; UseMnemonic = false; TabStop = false; SetStyle(ControlStyles.OptimizedDoubleBuffer, true); }

        /// <summary>For those who hear the window: .NET would leave out every "&amp;", also that of a folder.</summary>
        protected override void OnTextChanged(EventArgs e) { AccessibleName = Text; base.OnTextChanged(e); }

        public float Gap { get; set; }
        public int Ring { get { return 0; } }
        public new float Scale { set { s = value; Font = kind == Kind.Heading ? Look.Face("Segoe UI Semibold", 20 * s) : Look.Face("Segoe UI", (kind == Kind.Quiet || kind == Kind.Under ? 12 : 14) * s); } }

        TextFormatFlags How
        {
            get
            {
                return TextFormatFlags.NoPrefix | TextFormatFlags.NoPadding | (kind == Kind.Path ? TextFormatFlags.SingleLine | TextFormatFlags.PathEllipsis : TextFormatFlags.WordBreak | TextFormatFlags.TextBoxControl);
            }
        }

        /// <summary>The line under a tick stands under its words, not under the box.</summary>
        int Indent { get { return kind == Kind.Under ? (int)Math.Round(28 * s) : 0; } }

        /// <summary>Measured with the same means as it is drawn: without them .NET sometimes counts a line too many.</summary>
        public int HeightFor(int width)
        {
            using (Graphics g = CreateGraphics()) return TextRenderer.MeasureText(g, Text, Font, new Size(width - Indent, int.MaxValue), How).Height + (int)(2 * s);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Rectangle r = ClientRectangle;
            r.X += Indent;
            r.Width -= Indent;
            TextRenderer.DrawText(e.Graphics, Text, Font, r, kind == Kind.Quiet || kind == Kind.Under ? Look.Soft : Look.Ink, How);
        }
    }

    /// <summary>A box to tick, and below it the round one to choose with.</summary>
    static class Choice
    {
        public static int Height(float s) { return (int)Math.Round(32 * s); }

        public static void Paint(Graphics g, ButtonBase c, float s, bool on, bool round, bool over, bool ring)
        {
            g.Clear(Look.Paper);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            int room = (int)Math.Round(4 * s);
            float d = (float)Math.Round(18 * s), y = (float)Math.Floor((c.Height - d) / 2);
            RectangleF box = new RectangleF(room + 0.5f, y + 0.5f, d - 1, d - 1);
            using (GraphicsPath p = Look.Round(box, round ? d : 4 * s))
            {
                Color fill = on ? Look.Accent : over ? Look.FillOver : Look.Paper;
                if (on && over && !Look.Contrast) fill = Look.Mix(fill, Look.Paper, 0.12f);
                using (SolidBrush b = new SolidBrush(fill)) g.FillPath(b, p);
                using (Pen pen = new Pen(on ? fill : Look.Edge, Math.Max(1, (float)Math.Floor(s)))) g.DrawPath(pen, p);
            }
            if (on && round)
            {
                float r = d * (over ? 0.28f : 0.24f), m = d / 2;
                using (SolidBrush b = new SolidBrush(Look.OnAccent)) g.FillEllipse(b, room + m - r, y + m - r, 2 * r, 2 * r);
            }
            else if (on)
                using (Pen pen = new Pen(Look.OnAccent, 1.6f * s))
                {
                    pen.StartCap = pen.EndCap = LineCap.Round;
                    pen.LineJoin = LineJoin.Round;
                    g.DrawLines(pen, new[] { new PointF(room + d * 0.27f, y + d * 0.52f), new PointF(room + d * 0.43f, y + d * 0.68f), new PointF(room + d * 0.74f, y + d * 0.34f) });
                }
            int x = room + (int)Math.Round(28 * s);
            TextFormatFlags how = TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.NoPadding | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix;
            Rectangle words = new Rectangle(x, 0, c.Width - x - room, c.Height);
            TextRenderer.DrawText(g, c.Text, c.Font, words, Look.Ink, how);
            if (!ring) return;
            int w = Math.Min(c.Width, x + TextRenderer.MeasureText(c.Text, c.Font, words.Size, how).Width + (int)(8 * s));
            Look.FocusRing(g, new Rectangle(0, (int)(3 * s), w, c.Height - 2 * (int)(3 * s)), s);
        }
    }

    sealed class Tick : CheckBox, IRow
    {
        float s = 1;
        bool over;
        public Tick(string text, bool on) { Text = AccessibleName = text; Checked = on; UseMnemonic = false; SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer, true); }
        public float Gap { get; set; }
        public int Ring { get { return (int)Math.Round(4 * s); } }
        public new float Scale { set { s = value; Font = Look.Face("Segoe UI", 14 * s); } }
        public int HeightFor(int width) { return Choice.Height(s); }
        protected override void OnMouseEnter(EventArgs e) { over = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { over = false; Invalidate(); base.OnMouseLeave(e); }
        protected override void OnPaint(PaintEventArgs e) { Choice.Paint(e.Graphics, this, s, Checked, false, over, Focused && ShowFocusCues); }
    }

    sealed class Dot : RadioButton, IRow
    {
        float s = 1;
        bool over;
        public Dot(string text, bool on) { Text = AccessibleName = text; Checked = on; UseMnemonic = false; SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer, true); }
        public float Gap { get; set; }
        public int Ring { get { return (int)Math.Round(4 * s); } }
        public new float Scale { set { s = value; Font = Look.Face("Segoe UI", 14 * s); } }
        public int HeightFor(int width) { return Choice.Height(s); }
        protected override void OnMouseEnter(EventArgs e) { over = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { over = false; Invalidate(); base.OnMouseLeave(e); }
        protected override void OnPaint(PaintEventArgs e) { Choice.Paint(e.Graphics, this, s, Checked, true, over, Focused && ShowFocusCues); }
    }

    sealed class Push : Button
    {
        readonly bool main;
        float s = 1;
        bool over, down;

        public Push(string text, bool m)
        {
            Text = AccessibleName = text;
            main = m;
            UseMnemonic = false;
            SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer, true);
        }

        public int Ring { get { return (int)Math.Round(3 * s); } }
        public new float Scale { set { s = value; Font = Look.Face("Segoe UI", 14 * s); } }
        public int WidthForText() { return TextRenderer.MeasureText(Text, Font, Size.Empty, TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix).Width + (int)(40 * s); }

        protected override void OnMouseEnter(EventArgs e) { over = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { over = down = false; Invalidate(); base.OnMouseLeave(e); }
        protected override void OnMouseDown(MouseEventArgs e) { down = true; Invalidate(); base.OnMouseDown(e); }
        protected override void OnMouseUp(MouseEventArgs e) { down = false; Invalidate(); base.OnMouseUp(e); }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.Clear(Look.Foot);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            Rectangle r = Rectangle.Inflate(ClientRectangle, -Ring, -Ring);
            Color fill = main ? Look.Accent : Look.Fill, ink = main ? Look.OnAccent : Look.Ink, edge = main ? fill : Look.Mix(Look.Fill, Look.Edge, Look.Contrast ? 1 : 0.35f);
            if (!Look.Contrast) fill = down ? Look.Mix(fill, Look.Foot, main ? 0.22f : 0.8f) : !over ? fill : main ? Look.Mix(fill, Look.Foot, 0.1f) : Look.FillOver;
            using (GraphicsPath p = Look.Round(new RectangleF(r.X + 0.5f, r.Y + 0.5f, r.Width - 1, r.Height - 1), 4 * s))
            using (SolidBrush b = new SolidBrush(fill))
            using (Pen pen = new Pen(main ? fill : edge, Math.Max(1, (float)Math.Floor(s)))) { g.FillPath(b, p); g.DrawPath(pen, p); }
            TextRenderer.DrawText(g, Text, Font, r, ink, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.NoPrefix);
            if (Focused && ShowFocusCues) Look.FocusRing(g, ClientRectangle, s);
        }
    }

    sealed class Bar : Control, IRow
    {
        float s = 1;
        int percent;
        public Bar() { SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer, true); AccessibleRole = AccessibleRole.ProgressBar; AccessibleName = "How far it is"; TabStop = false; }
        public float Gap { get; set; }
        public int Ring { get { return 0; } }
        public new float Scale { set { s = value; } }
        public int HeightFor(int width) { return (int)Math.Round(4 * s); }
        public int Percent { set { if (value <= percent) return; percent = value; AccessibleDescription = value + " %"; Invalidate(); } }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.Clear(Look.Paper);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            RectangleF all = new RectangleF(0, 0, Width, Height);
            using (GraphicsPath p = Look.Round(all, Height / 2f)) using (SolidBrush b = new SolidBrush(Look.Contrast ? Look.Soft : Look.Mix(Look.Paper, Look.Edge, 0.35f))) g.FillPath(b, p);
            if (percent == 0) return;
            all.Width = Math.Max(Height, Width * percent / 100f);
            using (GraphicsPath p = Look.Round(all, Height / 2f)) using (SolidBrush b = new SolidBrush(Look.Accent)) g.FillPath(b, p);
        }
    }

    /// <summary>The app's icon, from the picture in the file that is next bigger than the place for it.</summary>
    sealed class Picture : Control
    {
        public Picture() { SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer, true); AccessibleRole = AccessibleRole.Graphic; AccessibleName = "Redline"; }

        static byte[] File()
        {
            using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("icon")) { byte[] b = new byte[s.Length]; s.Read(b, 0, b.Length); return b; }
        }

        public static Icon WindowIcon() { return new Icon(new MemoryStream(File()), SystemInformation.IconSize); }

        static Bitmap Next(int size)
        {
            byte[] f = File();
            int best = -1, width = 0;
            for (int i = 0; i < BitConverter.ToUInt16(f, 4); i++)
            {
                int at = 6 + 16 * i, w = f[at] == 0 ? 256 : f[at];
                if (best < 0 || (width < size ? w > width : w >= size && w < width)) { best = at; width = w; }
            }
            int length = BitConverter.ToInt32(f, best + 8), from = BitConverter.ToInt32(f, best + 12);
            if (f[from] == 0x89) return new Bitmap(new MemoryStream(f, from, length));
            using (Icon i = new Icon(new MemoryStream(f), width, width)) return i.ToBitmap();
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            e.Graphics.Clear(Look.Paper);
            e.Graphics.InterpolationMode = InterpolationMode.HighQualityBicubic;
            e.Graphics.PixelOffsetMode = PixelOffsetMode.HighQuality;
            using (Bitmap b = Next(Width)) e.Graphics.DrawImage(b, ClientRectangle);
        }
    }
}
