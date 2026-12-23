// For tests/desktop-test.ps1 only, and without any effect unless REDLINE_TEST is set: the person may be working at this PC while the tests run.
//   REDLINE_TEST=1        windows open outside the visible screen, take no focus and have no taskbar button; questions are written down
//                         instead of shown, and answered by the test; links are written down instead of opened
//   REDLINE_TEST=windows  the same, but the questions appear as windows (also outside the screen), to look at them
//   REDLINE_TEST_DIR      where asked.log and answers.txt are (otherwise the data folder)
//   REDLINE_TEST_LOOK     dark or light: what Windows is taken to be set to
using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Text;
using System.Windows.Forms;

namespace Redline
{
    static class Test
    {
        static readonly string mode = Environment.GetEnvironmentVariable("REDLINE_TEST") ?? "";
        static string dir = Environment.GetEnvironmentVariable("REDLINE_TEST_DIR");

        public static readonly bool On = mode != "";
        public static readonly bool Windows = mode == "windows";
        public static readonly string Look = On ? Environment.GetEnvironmentVariable("REDLINE_TEST_LOOK") : null;

        public static void Start(string dataFolder) { if (string.IsNullOrEmpty(dir)) dir = dataFolder; }

        /// <summary>How far a window is moved to be out of sight.</summary>
        public static Point Away { get { return On ? new Point(SystemInformation.VirtualScreen.Width + 2000, 0) : Point.Empty; } }

        /// <summary>Write down what would have been shown or started.</summary>
        public static void Note(string line)
        {
            if (!On || dir == null) return;
            lock (mode) File.AppendAllText(Path.Combine(dir, "asked.log"), line.Replace("\r", "").Replace("\n", " | ") + "\r\n", new UTF8Encoding(false));
        }

        /// <summary>The next answer the test has laid ready, or null.</summary>
        public static string Answer(string asked)
        {
            Note(asked);
            if (dir == null) return null;
            string path = Path.Combine(dir, "answers.txt");
            if (!File.Exists(path)) return null;
            List<string> lines = new List<string>(File.ReadAllLines(path, Encoding.UTF8));
            if (lines.Count == 0) return null;
            string first = lines[0];
            lines.RemoveAt(0);
            File.WriteAllLines(path, lines.ToArray(), new UTF8Encoding(false));
            return first;
        }
    }
}
