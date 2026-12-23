// The PDFs a start of Redline is given, and the files the program itself serves to the page.
using System;
using System.Collections.Generic;
using System.IO;

namespace Redline
{
    static class Files
    {
        /// <summary>As many PDFs as one start may bring.</summary>
        public const int Most = 30;

        /// <summary>The full path of an existing PDF, or null: not a PDF, not there, a folder, or a path that means something else to Windows.</summary>
        public static string Pdf(string given)
        {
            try
            {
                string full = Path.GetFullPath(given);
                if (!full.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase)) return null;
                if (full.StartsWith(@"\\.\", StringComparison.Ordinal) || full.StartsWith(@"\\?\", StringComparison.Ordinal)) return null;
                if (full.IndexOf(':', 2) >= 0) return null;                  // a stream inside another file
                return File.Exists(full) ? full : null;
            }
            catch (Exception e) { if (e is ArgumentException || e is IOException || e is NotSupportedException || e is UnauthorizedAccessException) return null; throw; }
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
