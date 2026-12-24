// Redline as a program of its own on Windows: the app of app/ in a window without a browser around it. It is shown by WebView2,
// the web engine that is part of Windows 11. Built by build.ps1 with the compiler that is part of Windows, which knows C# 5.
//
//   Redline.exe [file.pdf ...]        open these PDFs, in the Redline that runs already if there is one
//   Redline.exe --quit                ask a running Redline to close: 0 when none is running any more, 1 if it stays open or takes too long
//   Redline.exe --data <folder>       keep everything there and not in %LOCALAPPDATA%\Redline (for the tests)
//
//   Redline.cs     this: the start                              Files.cs   the PDFs given, and the copy of the app beside the program
//   Window.cs      the window and what the page may do in it    Kept.cs    what the program remembers
//   OneWindow.cs   a second start talks to the first            Look.cs    light or dark
//   Ask.cs         messages and questions                       Log.cs     redline.log
//   page.js        what the program adds to the page            Test.cs    switches for tests/desktop-test.ps1
using System;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Runtime.Versioning;
using System.Windows.Forms;

[assembly: TargetFramework(".NETFramework,Version=v4.8", FrameworkDisplayName = ".NET Framework 4.8")]
[assembly: AssemblyTitle("Redline")]
[assembly: AssemblyProduct("Redline")]
[assembly: AssemblyCompany("Redline")]
[assembly: AssemblyDescription("PDF markup")]
[assembly: ComVisible(false)]
[assembly: DefaultDllImportSearchPaths(DllImportSearchPath.System32)]

namespace Redline
{
    static class Program
    {
        /// <summary>What Windows knows the program by on the taskbar. The shortcut in the Start menu carries the same.</summary>
        public const string Identity = "Redline.Markup";

        public static string Version
        {
            get
            {
                object[] a = typeof(Program).Assembly.GetCustomAttributes(typeof(AssemblyInformationalVersionAttribute), false);
                return a.Length > 0 ? ((AssemblyInformationalVersionAttribute)a[0]).InformationalVersion : "";
            }
        }

        [STAThread]
        static int Main(string[] args)
        {
            string data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Redline");
            bool quit = false;
            List<string> files = new List<string>();
            for (int i = 0; i < args.Length; i++)
            {
                if (args[i] == "--data" && i + 1 < args.Length) data = args[++i];
                else if (args[i] == "--quit") quit = true;
                else if (!args[i].StartsWith("--", StringComparison.Ordinal)) files.Add(Full(args[i]));          // the first Redline has another folder to start from
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            SetCurrentProcessExplicitAppUserModelID(Identity);
            try { data = Path.GetFullPath(data); }
            catch (Exception) { Ask.Tell(null, "Redline cannot start", "The folder for its data is not a path that Windows knows."); return 2; }
            Test.Start(data);
            // Explorer starts a program in the folder of the PDF. Redline and its web engine would stand in it until the end, and nobody could rename or move it.
            try { Environment.CurrentDirectory = Environment.SystemDirectory; } catch (IOException) { }

            using (OneWindow one = new OneWindow(data))
            {
                if (quit) return one.AskToQuit(15000) ? 0 : 1;
                if (!one.Take(0))
                {
                    OneWindow.Handed handed = one.HandOver(files, 30000);
                    if (handed == OneWindow.Handed.Over) return 0;
                    if (handed == OneWindow.Handed.Stranger)
                    {
                        Ask.Tell(null, "Your files were not opened", "Another program answers in the place of Redline, so it was not told which files they are. It may be a second copy of Redline in another folder. Close it, then try again.");
                        return 1;
                    }
                    if (handed == OneWindow.Handed.NoAnswer)
                    {
                        Ask.Tell(null, "Redline does not answer", "It is running already, but busy or about to close. Look for its window, or try again in a moment.");
                        return 1;
                    }
                }
                return Run(data, files, one);
            }
        }

        static string Full(string file)
        {
            try { return Path.GetFullPath(file); }
            catch (Exception e) { if (e is ArgumentException || e is IOException || e is NotSupportedException) return file; throw; }
        }

        static int Run(string data, List<string> files, OneWindow one)
        {
            if (!CanWrite(data))
            {
                Look.Start(new Kept(data));
                Ask.Tell(null, "Redline cannot start", "It keeps your drawings in this folder, but Windows does not let it write there:\n\n" + data + "\n\nThe disk may be full, or the folder may be locked.");
                return 2;
            }
            Log.Start(data);
            Log.Write("start " + Version + (files.Count > 0 ? ", " + files.Count + " files" : ""));
            Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
            Application.ThreadException += delegate(object s, System.Threading.ThreadExceptionEventArgs e) { Log.Error("unexpected", e.Exception); };
            AppDomain.CurrentDomain.UnhandledException += delegate(object s, UnhandledExceptionEventArgs e) { if (e.ExceptionObject is Exception) Log.Error("fatal", (Exception)e.ExceptionObject); };
            try { return Show(data, files, one); }
            catch (Exception e)
            {
                Log.Error("the window", e);
                bool parts = e is FileNotFoundException || e is BadImageFormatException || e is FileLoadException || e is TypeInitializationException || e is DllNotFoundException;
                Ask.Tell(null, parts ? "Part of Redline is missing" : "Redline had to stop", parts ? "One of its own files is gone or damaged. Run the setup of Redline again: your drawings stay."
                    : "Something went wrong that it did not expect. Start it again: your drawings are kept.");
                return 2;
            }
        }

        /// <summary>Apart from the rest, so that a missing WebView2 file is noticed here and can be said in words.</summary>
        [MethodImpl(MethodImplOptions.NoInlining)]
        static int Show(string data, List<string> files, OneWindow one)
        {
            using (MainWindow w = new MainWindow(data, files, one)) { Application.Run(w); return w.Result; }
        }

        static bool CanWrite(string folder)
        {
            try
            {
                Directory.CreateDirectory(folder);
                string probe = Path.Combine(folder, "write-test-" + Guid.NewGuid().ToString("N") + ".tmp");
                File.WriteAllText(probe, "x");
                File.Delete(probe);
                return true;
            }
            catch (Exception e) { if (e is IOException || e is UnauthorizedAccessException || e is NotSupportedException || e is System.Security.SecurityException) return false; throw; }
        }

        [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SetCurrentProcessExplicitAppUserModelID(string id);
    }
}
