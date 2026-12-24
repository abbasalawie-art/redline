// The PDFs a start of Redline is given, and the files the program itself serves to the page.
using System;
using System.Collections.Generic;
using System.IO;
using System.Threading.Tasks;

namespace Redline
{
    /// <summary>A PDF that is to be opened: where it is, or why that will not do, in words that go in brackets behind its name.</summary>
    sealed class Given { public string Path, Name, Why; }

    static class Files
    {
        /// <summary>As many PDFs as one start may bring.</summary>
        public const int Most = 30;

        public static readonly string TooMany = "no more than " + Most + " open at a time";
        const string TooLong = "its path has more than 259 letters, which Windows does not open: move it, or give a folder on the way a shorter name";

        /// <summary>
        /// Look for the files, each on a thread of its own. Windows waits 40 seconds and more for a server that is away; after `ms` that counts as
        /// no answer, so it holds up the other files no longer. Not to be called by the thread of the window.
        /// </summary>
        public static List<Given> Look(List<string> given, int ms)
        {
            List<Task<Given>> looks = new List<Task<Given>>();
            for (int i = 0; i < given.Count && i < Most; i++) { string f = given[i]; looks.Add(Task.Factory.StartNew(delegate { return Look(f); }, TaskCreationOptions.LongRunning)); }
            Task.WaitAll(looks.ToArray(), ms);
            List<Given> all = new List<Given>();
            for (int i = 0; i < given.Count; i++) all.Add(i >= Most ? No(given[i], TooMany) : looks[i].IsCompleted ? looks[i].Result : No(given[i], "its server does not answer"));
            return all;
        }

        static Given No(string given, string why) { return new Given { Name = NameOf(given), Why = why }; }

        static Given Look(string given)
        {
            try
            {
                string full = Path.GetFullPath(given);
                bool device = full.StartsWith(@"\\.\", StringComparison.Ordinal) || full.StartsWith(@"\\?\", StringComparison.Ordinal);
                if (device || !full.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase) || full.IndexOf(':', 2) >= 0) return No(given, "not a PDF");         // the last: a stream inside another file
                if (File.Exists(full)) return new Given { Path = full, Name = NameOf(full) };
                return No(given, full.Length > 259 ? TooLong : "moved, renamed or deleted");
            }
            catch (PathTooLongException) { return No(given, TooLong); }
            catch (Exception e) { if (e is ArgumentException || e is IOException || e is NotSupportedException || e is UnauthorizedAccessException) return No(given, "not a file Windows can open"); throw; }
        }

        /// <summary>What to call a file on screen, whatever was given.</summary>
        public static string NameOf(string given)
        {
            int cut = Math.Max(given.LastIndexOf('\\'), given.LastIndexOf('/'));
            return cut >= 0 && cut < given.Length - 1 ? given.Substring(cut + 1) : given;
        }
    }

    /// <summary>
    /// The copy of the app in the folder "app" beside the program. It is served at the app's own address when there is neither an offline
    /// copy nor a connection. What may be served is written down once at the start, so no address can lead out of the folder.
    /// </summary>
    sealed class Beside
    {
        readonly Dictionary<string, string> files = new Dictionary<string, string>(StringComparer.Ordinal);

        public Beside(string folder)
        {
            if (!Directory.Exists(folder)) return;
            string root = Path.GetFullPath(folder).TrimEnd('\\') + "\\";
            foreach (string f in Directory.GetFiles(root, "*", SearchOption.AllDirectories)) files[f.Substring(root.Length).Replace('\\', '/')] = f;
            if (files.ContainsKey("index.html")) files[""] = files["index.html"];
        }

        public bool Any { get { return files.ContainsKey(""); } }

        /// <summary>The file behind the part of an address that follows the app's own. Null if there is none.</summary>
        public string Find(string rest)
        {
            int end = rest.IndexOfAny(new[] { '?', '#' });
            string file;
            return files.TryGetValue(Uri.UnescapeDataString(end >= 0 ? rest.Substring(0, end) : rest), out file) ? file : null;
        }

        /// <summary>A browser runs a script and a service worker only if they come as such.</summary>
        public static string TypeOf(string path)
        {
            switch (Path.GetExtension(path).ToLowerInvariant())
            {
                case ".html": return "text/html; charset=utf-8";
                case ".js": case ".mjs": return "text/javascript; charset=utf-8";
                case ".css": return "text/css; charset=utf-8";
                case ".json": case ".redlinekit": return "application/json; charset=utf-8";
                case ".webmanifest": return "application/manifest+json; charset=utf-8";
                case ".wasm": return "application/wasm";
                case ".png": return "image/png";
                case ".svg": return "image/svg+xml";
                case ".ttf": return "font/ttf";
                default: return "application/octet-stream";
            }
        }
    }
}
