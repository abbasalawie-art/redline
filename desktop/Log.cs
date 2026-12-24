// <data>/redline.log: what happened, for finding out why something went wrong. Never the name of a file, a drawing or an address in it:
// the log may be sent to somebody.
using System;
using System.Diagnostics;
using System.IO;
using System.Text;

namespace Redline
{
    static class Log
    {
        const int Most = 1024 * 1024;
        static readonly object one = new object();
        static string path;

        public static void Start(string folder) { path = Path.Combine(folder, "redline.log"); }

        public static void Write(string line)
        {
            if (path == null) return;
            lock (one)
            {
                try
                {
                    FileInfo was = new FileInfo(path);
                    if (was.Exists && was.Length > Most - 4096) Shorten();
                    if (line.Length > 2000) line = line.Substring(0, 2000);
                    File.AppendAllText(path, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss.fff ") + line.Replace("\r", "").Replace("\n", " | ") + "\r\n", new UTF8Encoding(false));
                }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
        }

        /// <summary>The kind of an error and where it came from. Not its words: those often hold a path.</summary>
        public static void Error(string during, Exception e)
        {
            StringBuilder s = new StringBuilder(during).Append(": ");
            for (Exception x = e; x != null; x = x.InnerException)
            {
                s.Append(x.GetType().Name).Append(" 0x").Append(x.HResult.ToString("X8"));
                StackFrame[] frames = new StackTrace(x, false).GetFrames();
                for (int i = 0; frames != null && i < frames.Length && i < 12; i++)
                {
                    System.Reflection.MethodBase m = frames[i].GetMethod();
                    if (m != null) s.Append(i == 0 ? " in " : " < ").Append(m.DeclaringType == null ? "" : m.DeclaringType.Name + ".").Append(m.Name);
                }
                if (x.InnerException != null) s.Append("; from ");
            }
            Write(s.ToString());
        }

        /// <summary>Keep the newer half.</summary>
        static void Shorten()
        {
            byte[] all = File.ReadAllBytes(path);
            int from = Math.Max(0, all.Length - Most / 2);
            while (from < all.Length && all[from] != '\n') from++;
            from = Math.Min(all.Length, from + 1);
            using (FileStream f = new FileStream(path, FileMode.Create, FileAccess.Write)) f.Write(all, from, all.Length - from);
        }
    }
}
