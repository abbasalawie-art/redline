// Light or dark, for everything around the page: title bar, small dialogs, the file windows of Windows, and the colour before the page is there.
// The person chooses in the app (same as this device, light, dark); the page says what is on, and the last answer is kept for the next start.
using System;
using System.Drawing;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Win32;

namespace Redline
{
    static class Look
    {
        static string choice = "auto";
        static Kept kept;

        public static bool Dark { get; private set; }
        /// <summary>What lies behind the page, so that nothing flashes before it is drawn.</summary>
        public static Color Back { get; private set; }

        public static void Start(Kept k)
        {
            kept = k;
            if (k["look"] == "dark" || k["look"] == "light") choice = k["look"];
            Now(choice == "auto" ? WindowsDark : choice == "dark");
        }

        static void Now(bool dark)
        {
            Dark = dark;
            Color c;
            Back = TryColour(kept[dark ? "back-dark" : "back-light"], out c) ? c : dark ? Color.FromArgb(0x1c, 0x24, 0x22) : Color.FromArgb(0xee, 0xf2, 0xf0);
            Menus();
        }

        /// <summary>The page has said what is on: auto, light or dark, what that comes to, and the colour of its background.</summary>
        public static void Say(string said, bool dark, string back)
        {
            choice = said == "dark" || said == "light" ? said : "auto";
            kept["look"] = choice;
            Color c;
            if (TryColour(back, out c)) kept[dark ? "back-dark" : "back-light"] = back;
            Now(dark);
        }

        /// <summary>Windows has changed over. True if that changes anything here.</summary>
        public static bool WindowsChanged()
        {
            if (choice != "auto" || Dark == WindowsDark) return false;
            Now(WindowsDark);
            return true;
        }

        /// <summary>"rgb(28, 36, 34)", as a page gives a colour.</summary>
        static bool TryColour(string s, out Color c)
        {
            c = Color.Empty;
            if (s == null || s.Length > 40 || !s.StartsWith("rgb(", StringComparison.Ordinal) || !s.EndsWith(")", StringComparison.Ordinal)) return false;
            string[] n = s.Substring(4, s.Length - 5).Split(',');
            byte r, g, b;
            if (n.Length != 3 || !byte.TryParse(n[0].Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out r) || !byte.TryParse(n[1].Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out g)
                || !byte.TryParse(n[2].Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out b)) return false;
            c = Color.FromArgb(r, g, b);
            return true;
        }

        static bool WindowsDark
        {
            get
            {
                if (Test.Look != null) return Test.Look == "dark";
                object v = Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 1);
                return v is int && (int)v == 0;
            }
        }

        // ---- telling Windows ------------------------------------------------------

        /// <summary>The title bar in the colour of the page's own top, so that the two read as one.</summary>
        public static void TitleBar(IntPtr window, Color colour)
        {
            if (SystemInformation.HighContrast) return;
            int dark = Dark ? 1 : 0, rgb = colour.R | colour.G << 8 | colour.B << 16;
            DwmSetWindowAttribute(window, 20, ref dark, 4);            // dark title bar: Windows 10 of 2020 and later
            DwmSetWindowAttribute(window, 35, ref rgb, 4);             // its colour: Windows 11; older ones say no, which does no harm
        }

        /// <summary>
        /// The menus and the file windows that Windows draws for this program. There is no published call for it; this one is what
        /// Explorer and the browsers use since 2019. Without it they are light, which is all that is lost if it goes away.
        /// </summary>
        static void Menus()
        {
            try { SetPreferredAppMode(Dark ? 2 : 3); FlushMenuThemes(); }
            catch (EntryPointNotFoundException) { }
        }

        public static void Buttons(Control c) { SetWindowTheme(c.Handle, Dark ? "DarkMode_Explorer" : null, null); }

        /// <summary>How many pixels go into one of the 96 to the inch, where this window is.</summary>
        public static float Scale(IntPtr window)
        {
            uint dpi = window == IntPtr.Zero ? 0 : GetDpiForWindow(window);
            if (dpi == 0) dpi = GetDpiForSystem();
            return dpi / 96f;
        }

        [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr window, int what, ref int value, int size);
        [DllImport("uxtheme.dll", EntryPoint = "#135")] static extern int SetPreferredAppMode(int mode);
        [DllImport("uxtheme.dll", EntryPoint = "#136")] static extern void FlushMenuThemes();
        [DllImport("uxtheme.dll", CharSet = CharSet.Unicode)] static extern int SetWindowTheme(IntPtr window, string app, string ids);
        [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr window);
        [DllImport("user32.dll")] static extern uint GetDpiForSystem();
    }
}
