// The small windows of the program: a message, a question, a line to fill in. Drawn here and not with MessageBox because that one
// is always light and cannot name its buttons.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace Redline
{
    sealed class Ask : Form
    {
        readonly Words heading, body;
        readonly Panel foot = new Panel();
        readonly Panel frame;
        readonly TextBox field;
        readonly List<Button> buttons = new List<Button>();
        float scale = 1;
        int pick;

        /// <summary>
        /// Show a message with these buttons, from left to right. Gives the number of the one pressed. Enter presses `enter`;
        /// Esc and the cross count as `closed`.
        /// </summary>
        public static int Pick(IWin32Window owner, string heading, string text, string[] answers, int enter, int closed)
        {
            string line = "ask: " + (heading == null ? "" : heading + " / ") + text + " [" + string.Join("] [", answers) + "]";
            if (Test.On && !Test.Windows)
            {
                int i = Array.IndexOf(answers, Test.Answer(line));
                return i >= 0 ? i : closed;
            }
            Test.Note(line);
            using (Ask w = new Ask(owner, heading, text, null, answers, enter, closed)) { shown = w; try { w.ShowDialog(owner); } finally { shown = null; } return w.pick; }
        }

        /// <summary>Ask for a line of text; `secret`: show dots for what is typed. Null if it was called off.</summary>
        public static string Line(IWin32Window owner, string text, string start, bool secret)
        {
            string line = "fill in" + (secret ? " (dots): " : ": ") + text + " [" + start + "]";
            if (Test.On && !Test.Windows)
            {
                string a = Test.Answer(line);
                return a != null && a.StartsWith("=", StringComparison.Ordinal) ? a.Substring(1) : null;
            }
            Test.Note(line);
            using (Ask w = new Ask(owner, null, text, start ?? "", new[] { "OK", "Cancel" }, 0, 1)) { w.field.UseSystemPasswordChar = secret; w.ShowDialog(owner); return w.pick == 0 ? w.field.Text : null; }
        }

        static Ask shown;
        /// <summary>Take the question away that is up, if there is one: it counts as closed.</summary>
        public static void Withdraw() { if (shown != null) shown.Close(); }

        /// <summary>Just say it.</summary>
        public static void Tell(IWin32Window owner, string heading, string text) { Pick(owner, heading, text, new[] { "OK" }, 0, 0); }

        Ask(IWin32Window owner, string head, string text, string start, string[] answers, int enter, int closed)
        {
            pick = closed;
            Text = "Redline";
            AutoScaleMode = AutoScaleMode.None;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = MinimizeBox = false;
            ShowInTaskbar = owner == null && !Test.On;
            StartPosition = FormStartPosition.Manual;
            BackColor = Look.Dark ? Color.FromArgb(0x2b, 0x2b, 0x2b) : Color.White;
            ForeColor = Look.Dark ? Color.White : Color.FromArgb(0x1a, 0x1a, 0x1a);
            foot.BackColor = Look.Dark ? Color.FromArgb(0x20, 0x20, 0x20) : Color.FromArgb(0xf3, 0xf3, 0xf3);
            if (SystemInformation.HighContrast) { BackColor = foot.BackColor = SystemColors.Window; ForeColor = SystemColors.WindowText; }

            if (head != null) Controls.Add(heading = new Words(head));
            Controls.Add(body = new Words(text));
            if (start != null)
            {
                frame = new Panel();
                field = new TextBox();
                field.BorderStyle = BorderStyle.None;
                field.Text = start;
                field.AccessibleName = text;
                field.ForeColor = ForeColor;
                field.BackColor = frame.BackColor = Look.Dark ? Color.FromArgb(0x1f, 0x1f, 0x1f) : Color.White;
                frame.Paint += delegate(object s, PaintEventArgs e)
                {
                    Color line = field.Focused ? SystemColors.Highlight : Look.Dark ? Color.FromArgb(0x9a, 0x9a, 0x9a) : Color.FromArgb(0x86, 0x86, 0x86);
                    ControlPaint.DrawBorder(e.Graphics, frame.ClientRectangle, line, ButtonBorderStyle.Solid);
                };
                frame.Click += delegate { field.Focus(); };
                field.GotFocus += delegate { frame.Invalidate(); };
                field.LostFocus += delegate { frame.Invalidate(); };
                frame.Controls.Add(field);
                Controls.Add(frame);
            }
            for (int i = 0; i < answers.Length; i++)
            {
                int n = i;
                Button b = new Button();
                b.Text = answers[i];
                b.UseMnemonic = false;
                b.FlatStyle = FlatStyle.System;
                b.Click += delegate { pick = n; Close(); };
                buttons.Add(b);
                foot.Controls.Add(b);
                if (i == enter) AcceptButton = b;
                if (i == closed) CancelButton = b;
            }
            foot.ForeColor = ForeColor;
            Controls.Add(foot);
            ActiveControl = field != null ? (Control)field : buttons[enter];

            IntPtr over = owner == null ? IntPtr.Zero : owner.Handle;
            Arrange(Look.Scale(over));
            Rectangle place = over == IntPtr.Zero ? Screen.PrimaryScreen.WorkingArea : BoundsOf(over);
            if (over == IntPtr.Zero) place.Offset(Test.Away);
            Location = new Point(place.X + (place.Width - Width) / 2, place.Y + (place.Height - Height) * 2 / 5);
        }

        int Px(float n) { return (int)Math.Round(n * scale); }

        /// <summary>Put everything in its place for a screen of this scale.</summary>
        void Arrange(float s)
        {
            scale = s;
            Font = new Font("Segoe UI", 14 * s, FontStyle.Regular, GraphicsUnit.Pixel);
            int width = Px(440), pad = Px(24), y = Px(20), inside = width - 2 * pad;
            if (heading != null)
            {
                heading.Font = new Font("Segoe UI Semibold", 18 * s, FontStyle.Regular, GraphicsUnit.Pixel);
                heading.SetBounds(pad, y, inside, heading.HeightFor(inside));
                y = heading.Bottom + Px(8);
            }
            body.Font = Font;
            body.SetBounds(pad, y, inside, body.HeightFor(inside));
            y = body.Bottom;
            if (field != null)
            {
                field.Font = Font;
                frame.SetBounds(pad, y + Px(12), inside, Px(32));
                field.SetBounds(Px(9), (frame.Height - field.PreferredHeight) / 2, inside - Px(18), field.PreferredHeight);
                y = frame.Bottom;
            }
            y += Px(22);
            int high = Px(32), x = width - pad;
            for (int i = buttons.Count - 1; i >= 0; i--)
            {
                Button b = buttons[i];
                b.Font = Font;
                int w = Math.Max(Px(96), TextRenderer.MeasureText(b.Text, Font).Width + Px(28));
                x -= w;
                b.SetBounds(x, Px(16), w, high);
                b.TabIndex = i;
                x -= Px(8);
            }
            foot.SetBounds(0, y, width, high + Px(32));
            ClientSize = new Size(width, foot.Bottom);
        }

        protected override bool ShowWithoutActivation { get { return Test.On; } }

        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams p = base.CreateParams;
                if (Test.On) p.ExStyle |= MainWindow.NoActivate;
                return p;
            }
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            Look.TitleBar(Handle, BackColor);
            foreach (Button b in buttons) Look.Buttons(b);
        }

        protected override void WndProc(ref Message m)
        {
            base.WndProc(ref m);
            if (m.Msg == MainWindow.WmDpiChanged)          // moved to a screen of another scale
            {
                Arrange((m.WParam.ToInt64() & 0xffff) / 96f);
                Invalidate(true);
            }
        }

        static Rectangle BoundsOf(IntPtr window)
        {
            Edges r;
            return GetWindowRect(window, out r) ? Rectangle.FromLTRB(r.Left, r.Top, r.Right, r.Bottom) : Screen.PrimaryScreen.WorkingArea;
        }

        [StructLayout(LayoutKind.Sequential)] struct Edges { public int Left, Top, Right, Bottom; }
        [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out Edges r);

        /// <summary>Text that wraps, also inside a long file name.</summary>
        sealed class Words : Label
        {
            const TextFormatFlags How = TextFormatFlags.WordBreak | TextFormatFlags.TextBoxControl | TextFormatFlags.NoPrefix | TextFormatFlags.NoPadding;

            public Words(string text) { Text = text; UseMnemonic = false; }
            public int HeightFor(int width) { return TextRenderer.MeasureText(Text, Font, new Size(width, int.MaxValue), How).Height; }
            protected override void OnPaint(PaintEventArgs e) { TextRenderer.DrawText(e.Graphics, Text, Font, ClientRectangle, ForeColor, How); }
        }
    }
}
