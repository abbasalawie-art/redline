// What the program itself remembers, in <data>/window.txt: where the window was, light or dark, and the folders used last.
// The drawings are not here: the page keeps them, as in a browser.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Text;
using System.Windows.Forms;

namespace Redline
{
    sealed class Kept
    {
        readonly string path;
        readonly Dictionary<string, string> all = new Dictionary<string, string>(StringComparer.Ordinal);

        public Kept(string folder)
        {
            path = Path.Combine(folder, "window.txt");
            try
            {
                if (!File.Exists(path)) return;
                foreach (string line in File.ReadAllLines(path, Encoding.UTF8))
                {
                    int eq = line.IndexOf('=');
                    if (eq > 0) all[line.Substring(0, eq)] = line.Substring(eq + 1);
                }
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }

        public string this[string key]
        {
            get { string v; return all.TryGetValue(key, out v) ? v : ""; }
            set { if (this[key] == value) return; all[key] = value; Save(); }
        }

        /// <summary>Written beside and moved into place: a PC that goes off half-way leaves the old one.</summary>
        void Save()
        {
            try
            {
                List<string> lines = new List<string>();
                foreach (KeyValuePair<string, string> x in all) lines.Add(x.Key + "=" + x.Value);
                string next = path + ".new";
                File.WriteAllLines(next, lines.ToArray(), new UTF8Encoding(false));
                if (File.Exists(path)) File.Replace(next, path, null); else File.Move(next, path);
            }
            catch (IOException) { Log.Write("window.txt could not be written"); }
            catch (UnauthorizedAccessException) { Log.Write("window.txt could not be written"); }
        }

        // ---- where the window was -------------------------------------------------

        /// <summary>The place of the window at the last end, put back on a screen if that one is gone. Pixels, as Windows counts them.</summary>
        public Rectangle Place()
        {
            Rectangle r = Rectangle.Empty;
            string[] n = this["place"].Split(',');
            int x, y, w, h;
            if (n.Length == 4 && int.TryParse(n[0], NumberStyles.Integer, CultureInfo.InvariantCulture, out x) && int.TryParse(n[1], NumberStyles.Integer, CultureInfo.InvariantCulture, out y)
                && int.TryParse(n[2], NumberStyles.Integer, CultureInfo.InvariantCulture, out w) && int.TryParse(n[3], NumberStyles.Integer, CultureInfo.InvariantCulture, out h)
                && Math.Abs((long)x) < 100000 && Math.Abs((long)y) < 100000 && w > 200 && h > 150 && w < 40000 && h < 40000)
                r = new Rectangle(x, y, w, h);
            List<Rectangle> screens = new List<Rectangle>();
            foreach (Screen s in Screen.AllScreens) screens.Add(s.WorkingArea);
            return Visible(r, screens, Screen.PrimaryScreen.WorkingArea);
        }

        /// <summary>
        /// As it was, if enough of the title bar is on a screen to take hold of it; one from a larger screen is cut down to the one it is on. Otherwise
        /// in the middle of the main screen, no bigger than that.
        /// </summary>
        public static Rectangle Visible(Rectangle was, List<Rectangle> screens, Rectangle main)
        {
            if (!was.IsEmpty)
            {
                Rectangle bar = new Rectangle(was.X, was.Y, was.Width, 32);
                long seen = 0;
                foreach (Rectangle s in screens) { Rectangle part = Rectangle.Intersect(was, s); seen += (long)part.Width * part.Height; }
                foreach (Rectangle s in screens)
                {
                    Rectangle hold = Rectangle.Intersect(bar, s);
                    if (hold.Width < 120 || hold.Height < 16) continue;
                    // One that lies across two screens is as large as the person made it; and Windows counts a border of a few pixels that is not seen.
                    if ((was.Width <= s.Width + 32 && was.Height <= s.Height + 32) || seen >= (long)was.Width * was.Height * 9 / 10) return was;
                    int cw = Math.Min(was.Width, s.Width), ch = Math.Min(was.Height, s.Height);
                    return new Rectangle(Math.Max(s.X, Math.Min(was.X, s.Right - cw)), Math.Max(s.Y, Math.Min(was.Y, s.Bottom - ch)), cw, ch);
                }
            }
            int w = was.IsEmpty ? main.Width * 86 / 100 : Math.Min(was.Width, main.Width), h = was.IsEmpty ? main.Height * 90 / 100 : Math.Min(was.Height, main.Height);
            return new Rectangle(main.X + (main.Width - w) / 2, main.Y + (main.Height - h) / 2, w, h);
        }

        public void KeepPlace(Rectangle r, bool maximised)
        {
            this["place"] = string.Format(CultureInfo.InvariantCulture, "{0},{1},{2},{3}", r.X, r.Y, r.Width, r.Height);
            this["maximised"] = maximised ? "1" : "0";
        }
    }
}
