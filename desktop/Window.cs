// The window, and what the page in it may do. The page is the app at its own address; everything that is not that address is kept out.
//
// Program and page talk in short messages. From the page (page.js, app/js/desktop.js), and there is no other:
//   { type: 'ready', version }                        the app is up and can be given files
//   { type: 'theme', choice, dark, back }             light or dark, and the colour of its background
//   { type: 'kept', id, ok }                          the answer to 'closing'
//   { type: 'asking', id, working }                   it is still to come: the person is being asked, for as long as it takes; working: a file is being saved
//   { type: 'stay', id }                              the answer to 'closing': the person would rather stay, and knows why
//   { type: 'offline' }                               the offline copy of the app has been made
//   { type: 'broken' }                                a script failed before the app was up
//   { type: 'behind' }                                the offline copy is older than this program, and the address does not answer
//   { type: 'pick', id, how, name, many }             the person is to choose a file: how is 'open', 'save' or 'folder' (name: 'read' or 'readwrite')
// To the page:
//   { type: 'open', refused: [{ name, why }] } with handles   open these PDFs, and say which could not be
//   { type: 'picked', id, failed } with handles       what the person chose; no handles: called off
//   { type: 'renew' }                                 make the offline copy anew: the files beside the program answer now
//   { type: 'closing', id, ask }                      put away what is being worked on, and say when that is done; ask: the person may be asked first about
//                                                     PDFs that do not have the last markups. Without it nobody can wait: Windows is shutting down, a setup goes on
//   { type: 'saved' | 'unsaved', uri, name, failed }  what became of a file the app handed over
//   { type: 'say', text }                             a short line at the bottom
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Redline
{
    sealed class MainWindow : Form, IAnswers
    {
        const string Home = "https://abbasalawie-art.github.io", Root = Home + "/redline/";
        const string Kit = "kits/built-in.redlinekit";
        const int KeepTime = 8000;                  // how long the page may take to say that everything is kept

        public const int NoActivate = 0x08000000, WmDpiChanged = 0x02E0;

        /// <summary>What the program exits with.</summary>
        public int Result { get; private set; }

        readonly string data;
        readonly OneWindow one;
        readonly Kept kept;
        readonly Beside own = new Beside(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app"));
        readonly string kit = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, @"kits\built-in.redlinekit");
        readonly JavaScriptSerializer json = new JavaScriptSerializer();
        readonly Cover cover = new Cover();
        readonly List<string> first;                // the files this start was given

        CoreWebView2Environment environment;
        TaskCompletionSource<bool> browserGone;
        WebView2 view;
        CoreWebView2 web;

        public MainWindow(string data, List<string> files, OneWindow one)
        {
            this.data = data;
            this.one = one;
            kept = new Kept(data);
            Look.Start(kept);
            Text = "Redline";
            AutoScaleMode = AutoScaleMode.None;
            MinimumSize = new Size(480, 360);
            BackColor = Look.Back;
            Icon = Resource.Icon(SystemInformation.IconSize);
            StartPosition = FormStartPosition.Manual;
            ShowInTaskbar = !Test.On;

            Rectangle place = kept.Place();
            bool maximised = kept["maximised"] == "1";
            Test.Note("window at " + place + (maximised ? " maximised" : ""));
            place.Offset(Test.Away);
            Bounds = place;
            if (maximised && !Test.On) WindowState = FormWindowState.Maximized;

            cover.Dock = DockStyle.Fill;
            cover.BackColor = Look.Back;
            Controls.Add(cover);
            clock.Interval = 250;
            clock.Tick += delegate { Tick(); };
            first = files;
        }

        // ---- start ----------------------------------------------------------------

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            one.Listen(this);
            Bring(first);
            Begin();
        }

        async void Begin()
        {
            string heading = "Redline cannot show its page", words = null;
            bool get = false;
            try
            {
                if (environment == null)
                {
                    CoreWebView2EnvironmentOptions o = new CoreWebView2EnvironmentOptions();
                    o.EnableTrackingPrevention = false;                       // one address, one app: nothing to look out for
                    o.ScrollBarStyle = CoreWebView2ScrollbarStyle.FluentOverlay;          // as in the programs of Windows 11, not as in a web page
                    o.TargetCompatibleBrowserVersion = "128.0.2739.42";       // the first with everything used here; Windows keeps it newer than this by itself
                    environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(data, "WebView2"), o);
                    environment.BrowserProcessExited += delegate { Log.Write("the web engine has ended"); if (browserGone != null) browserGone.TrySetResult(true); };
                    Log.Write("WebView2 " + environment.BrowserVersionString);
                }
                await MakeView();
                return;
            }
            catch (WebView2RuntimeNotFoundException e)
            {
                Log.Error("no WebView2", e);
                heading = "Redline needs WebView2";
                words = "It draws its pages with Microsoft Edge WebView2. That is part of Windows 11, but it is missing on this PC. It is free, from Microsoft. Install it, then start Redline again.";
                get = true;
            }
            catch (Exception e)
            {
                if (closing || IsDisposed) return;
                Log.Error("starting the page", e);
                words = e is FileNotFoundException || e is DllNotFoundException || e is BadImageFormatException
                    ? "One of its own files is gone or damaged. Run the setup of Redline again: your drawings stay."
                    : "The web engine of Windows (Microsoft Edge WebView2) did not start. Restart the PC and try again. If that does not help, let Windows Update finish. Your drawings are kept.";
            }
            if (get && Ask.Pick(this, heading, words, new[] { "Get WebView2", "Close" }, 0, 1) == 0) Outside("https://developer.microsoft.com/microsoft-edge/webview2/consumer/");
            else if (!get) Ask.Tell(this, heading, words);
            Result = 2;
            leaving = true;
            Close();
        }

        async Task MakeView()
        {
            view = new WebView2();
            view.DefaultBackgroundColor = Look.Back;
            view.Dock = DockStyle.Fill;
            view.AccessibleName = "Redline";
            Controls.Add(view);
            cover.Start();
            await view.EnsureCoreWebView2Async(environment);
            web = view.CoreWebView2;

            CoreWebView2Settings s = web.Settings;
            s.AreBrowserAcceleratorKeysEnabled = false;
            s.AreDevToolsEnabled = false;
            s.AreDefaultScriptDialogsEnabled = false;
            s.AreHostObjectsAllowed = false;
            s.IsBuiltInErrorPageEnabled = false;
            s.IsGeneralAutofillEnabled = false;
            s.IsPasswordAutosaveEnabled = false;
            s.IsPinchZoomEnabled = false;
            s.IsStatusBarEnabled = false;
            s.IsSwipeNavigationEnabled = false;
            s.IsZoomControlEnabled = false;
            web.Profile.DefaultDownloadFolderPath = Path.Combine(data, "Exports");       // always empty, so a suggested name never gets a "(1)" from a file that lies there
            if (Test.Look != null) web.Profile.PreferredColorScheme = Test.Look == "dark" ? CoreWebView2PreferredColorScheme.Dark : CoreWebView2PreferredColorScheme.Light;

            web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All, CoreWebView2WebResourceRequestSourceKinds.All);
            web.WebResourceRequested += Requested;
            web.NavigationStarting += Navigating;
            web.ContentLoading += delegate { if (stage == Stage.Asking) Wait(Stage.Loading, 90); };
            web.NavigationCompleted += Navigated;
            web.FrameNavigationStarting += delegate(object o, CoreWebView2NavigationStartingEventArgs e) { if (!FrameMay(e.Uri)) { e.Cancel = true; Elsewhere(e.Uri, false); } };          // the app has no links in frames: whatever wants out there was not clicked
            web.NewWindowRequested += delegate(object o, CoreWebView2NewWindowRequestedEventArgs e) { e.Handled = true; Elsewhere(e.Uri, e.IsUserInitiated); };
            web.LaunchingExternalUriScheme += delegate(object o, CoreWebView2LaunchingExternalUriSchemeEventArgs e) { e.Cancel = true; Elsewhere(e.Uri, e.IsUserInitiated); };
            web.PermissionRequested += Permission;
            web.DownloadStarting += Exporting;
            web.ScriptDialogOpening += Question;
            web.ContextMenuRequested += RightClick;
            web.WebMessageReceived += Heard;
            web.ProcessFailed += Failed;
            web.DocumentTitleChanged += delegate { string t = web.DocumentTitle; Text = string.IsNullOrWhiteSpace(t) || t.StartsWith("http", StringComparison.OrdinalIgnoreCase) ? "Redline" : t; };
            await web.AddScriptToExecuteOnDocumentCreatedAsync(Resource.Text("page.js").Replace("#VERSION#", Program.Version).Replace("#KIT#", File.Exists(kit) ? "yes" : "no"));
            // On record, not only asked for: after a restart the engine otherwise turns down the first Save into a file it knows from before, without a word to
            // the program, and the press of Ctrl+S is used up. Only for the app's own address, as in Permission.
            await web.Profile.SetPermissionStateAsync(CoreWebView2PermissionKind.FileReadWrite, Home, CoreWebView2PermissionState.Allow);
            Go();
        }

        // ---- from the address, or from the files beside the program -----------------

        // The page comes from its address: out of the offline copy, if there is one, otherwise over the network. If it does not come that way
        // (no connection, an answer from somebody else's sign-in page, a broken copy), the files beside the program are served at that address.
        // The app then makes its offline copy from them, and from there on they are not used any more: updates come from the address.
        enum Stage { Rest, Asking, Loading, Starting }
        Stage stage;
        readonly System.Windows.Forms.Timer clock = new System.Windows.Forms.Timer();
        DateTime until;
        bool beside;                // the files beside the program are being served
        bool ready;                 // the app has said that it is up
        bool fresh;                 // the offline copy has been thrown away once already
        ulong navigation;

        void Wait(Stage s, int seconds) { stage = s; until = DateTime.UtcNow.AddSeconds(seconds); if (s == Stage.Rest) clock.Stop(); else clock.Start(); }

        void Go() { ready = false; Wait(Stage.Asking, 12); web.Navigate(Root); }

        // A PC that is busy gets the time it needs; a copy that is broken says so by itself (page.js), and is given up after a moment.
        const int StartTime = 30;
        bool broken;

        void Tick() { if (stage != Stage.Rest && DateTime.UtcNow > until && !closing) NotThere("too slow while " + stage, stage != Stage.Asking); }

        void Navigating(object sender, CoreWebView2NavigationStartingEventArgs e)
        {
            if (!IsApp(e.Uri)) { e.Cancel = true; Elsewhere(e.Uri, e.IsUserInitiated); return; }
            navigation = e.NavigationId;
            ready = broken = false;
            Wait(Stage.Asking, 12);
        }

        void Navigated(object sender, CoreWebView2NavigationCompletedEventArgs e)
        {
            if (e.NavigationId != navigation || stage == Stage.Rest) return;
            if (e.IsSuccess && e.HttpStatusCode < 400) { Wait(Stage.Starting, broken ? 4 : StartTime); return; }
            if (e.WebErrorStatus == CoreWebView2WebErrorStatus.OperationCanceled && stage != Stage.Asking) return;       // another one has taken its place
            NotThere(e.IsSuccess ? "answer " + e.HttpStatusCode : e.WebErrorStatus.ToString(), false);
        }

        /// <summary>A script failed before the app was up. If the app comes all the same, all is well.</summary>
        void Broken()
        {
            if (stage != Stage.Loading && stage != Stage.Starting) return;
            Log.Write("a script failed at the start");
            broken = true;
            if (stage == Stage.Starting) Wait(Stage.Starting, 4);
        }

        /// <summary>The app did not come up. `copy`: something did come, so a broken offline copy may be in the way.</summary>
        async void NotThere(string why, bool copy)
        {
            Log.Write("the app did not come up: " + why + (beside ? ", from the files beside the program" : ""));
            Wait(Stage.Rest, 0);
            if (own.Any && (!beside || (copy && !fresh)))
            {
                beside = true;
                web.Stop();
                if (copy)
                {
                    fresh = true;
                    // Only the copy of the app itself. The drawings are in another place (IndexedDB) and are not touched.
                    await web.Profile.ClearBrowsingDataAsync(CoreWebView2BrowsingDataKinds.ServiceWorkers | CoreWebView2BrowsingDataKinds.CacheStorage);
                    if (closing) return;
                }
                Log.Write("using the files beside the program");
                Go();
                return;
            }
            int pick = Ask.Pick(this, "Redline did not start", "Its page could not be loaded. Your drawings are kept.", new[] { "Try again", "Close" }, 0, 1);
            if (pick == 0) { fresh = beside = false; Go(); } else Close();
        }

        static bool IsApp(string address)
        {
            Uri u;
            return Uri.TryCreate(address, UriKind.Absolute, out u) && OnSite(u) && u.AbsolutePath.StartsWith("/redline/", StringComparison.Ordinal);
        }

        static bool OnSite(Uri u) { return u.GetLeftPart(UriPartial.Authority) == Home && u.UserInfo == ""; }

        /// <summary>A frame may hold the app's own pages, and what the app itself has made.</summary>
        static bool FrameMay(string address)
        {
            return IsApp(address) || address == "about:blank" || address == "about:srcdoc" || address.StartsWith("blob:" + Home + "/", StringComparison.Ordinal) || address.StartsWith("data:", StringComparison.OrdinalIgnoreCase);
        }

        void Requested(object sender, CoreWebView2WebResourceRequestedEventArgs e)
        {
            string address = e.Request.Uri;
            if (!address.StartsWith("http", StringComparison.OrdinalIgnoreCase)) return;                  // blob: and data: are the app's own
            if (!IsApp(address)) { Answer(e, 403, "Forbidden", null, null); return; }
            string rest = new Uri(address).AbsolutePath.Substring("/redline/".Length);
            if (rest == Kit)
            {
                if (File.Exists(kit)) Answer(e, 200, "OK", kit, "Vary: *\r\n");                            // a page with "Vary: *" is not put in the offline copy: another set takes its place at once
                else if (beside) Answer(e, 404, "Not Found", null, null);
                return;
            }
            if (!beside) return;
            string file = own.Find(rest);
            if (file == null) Answer(e, 404, "Not Found", null, null); else Answer(e, 200, "OK", file, null);
        }

        void Answer(CoreWebView2WebResourceRequestedEventArgs e, int code, string reason, string file, string more)
        {
            Stream body = null;
            string head = "Cache-Control: no-store\r\n" + more;
            if (file != null)
            {
                try { body = new MemoryStream(File.ReadAllBytes(file)); head += "Content-Type: " + Beside.TypeOf(file); }
                catch (IOException) { code = 500; reason = "Unreadable"; }
                catch (UnauthorizedAccessException) { code = 500; reason = "Unreadable"; }
            }
            e.Response = environment.CreateWebResourceResponse(body, code, reason, head);
        }

        /// <summary>A link to somewhere else: into the person's own browser or mail program, and only if the person pressed it.</summary>
        void Elsewhere(string address, bool byPerson)
        {
            Uri u;
            bool known = Uri.TryCreate(address, UriKind.Absolute, out u) && (u.Scheme == "http" || u.Scheme == "https" || u.Scheme == "mailto");
            Log.Write("an address outside the app was kept out" + (known && byPerson ? " and handed on" : ""));
            if (!byPerson) return;
            if (known) Later(delegate { Outside(u.AbsoluteUri); });
            else Later(delegate { Ask.Tell(this, "Redline does not open this kind of link", "It passes on web pages and email addresses only. Copy the address and use it in the program it is meant for."); });
        }

        void Outside(string address)
        {
            if (Test.On) { Test.Note("open outside: " + address); return; }
            try { using (Process.Start(new ProcessStartInfo(address) { UseShellExecute = true })) { } }
            catch (Exception e)
            {
                if (!(e is System.ComponentModel.Win32Exception || e is FileNotFoundException)) throw;
                Log.Error("a link", e);
                Ask.Tell(this, "That link did not open", "Windows has no program set for it.");
            }
        }

        /// <summary>After the event that is running: WebView2 does not take a window that waits for an answer in the middle of one.</summary>
        void Later(Action what) { if (IsHandleCreated && !IsDisposed) BeginInvoke(what); }

        // ---- what the page asks of the browser ----------------------------------------

        void Permission(object sender, CoreWebView2PermissionRequestedEventArgs e)
        {
            Uri u;
            bool ours = Uri.TryCreate(e.Uri, UriKind.Absolute, out u) && OnSite(u);
            CoreWebView2PermissionKind k = e.PermissionKind;
            bool yes = ours && (k == CoreWebView2PermissionKind.FileReadWrite || k == CoreWebView2PermissionKind.Camera || k == CoreWebView2PermissionKind.ClipboardRead
                || k == CoreWebView2PermissionKind.MultipleAutomaticDownloads           // several exports one after another
                || k == CoreWebView2PermissionKind.PersistentStorage);                  // Windows is not to clear the drawings when the disk runs full
            e.State = yes ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny;
            e.SavesInProfile = yes && k == CoreWebView2PermissionKind.PersistentStorage;       // this one counts only while it is on record; the others are asked for each time
            e.Handled = true;
            if (!yes) Log.Write("refused: " + k);
        }

        void Question(object sender, CoreWebView2ScriptDialogOpeningEventArgs e)
        {
            CoreWebView2Deferral wait = e.GetDeferral();
            Later(delegate
            {
                try
                {
                    switch (e.Kind)
                    {
                        case CoreWebView2ScriptDialogKind.Alert: Ask.Tell(this, null, e.Message); e.Accept(); break;
                        case CoreWebView2ScriptDialogKind.Confirm: if (Ask.Pick(this, null, e.Message, new[] { "OK", "Cancel" }, 0, 1) == 0) e.Accept(); break;
                        case CoreWebView2ScriptDialogKind.Prompt:
                            string line = Ask.Line(this, e.Message, e.DefaultText, e.Message.IndexOf("password", StringComparison.OrdinalIgnoreCase) >= 0);
                            if (line != null) { e.ResultText = line; e.Accept(); }
                            break;
                        default: e.Accept(); break;          // leaving the page: the app has kept everything by itself
                    }
                }
                finally { wait.Complete(); if (!Test.On) view.Focus(); }
            });
        }

        static readonly HashSet<string> InFields = new HashSet<string> { "undo", "cut", "copy", "paste", "selectAll" };

        async void RightClick(object sender, CoreWebView2ContextMenuRequestedEventArgs e)
        {
            if (!e.ContextMenuTarget.IsEditable) { e.Handled = true; return; }
            using (e.GetDeferral())
            {
                bool undo = false;
                try { undo = await web.ExecuteScriptAsync("document.queryCommandEnabled('undo')") == "true"; } catch (Exception x) { Log.Error("the menu", x); }
                Offer(e, undo);
            }
        }

        void Offer(CoreWebView2ContextMenuRequestedEventArgs e, bool undo)
        {
            IList<CoreWebView2ContextMenuItem> all = e.MenuItems;
            for (int i = all.Count - 1; i >= 0; i--) if (!InFields.Contains(all[i].Name)) all.RemoveAt(i);
            Action back = delegate { web.ExecuteScriptAsync("document.execCommand('undo')"); };
            if (all.Count > 0 && all[0].Name != "undo")                     // the engine has a name for it, but does not offer it
            {
                CoreWebView2ContextMenuItem item = environment.CreateContextMenuItem("Undo", null, CoreWebView2ContextMenuItemKind.Command);
                item.IsEnabled = undo;
                item.CustomItemSelected += delegate { back(); };
                all.Insert(0, item);
            }
            if (all.Count == 0) e.Handled = true;
            if (!Test.On || e.Handled) return;
            string names = "";
            foreach (CoreWebView2ContextMenuItem i in all) names += " " + (i.Name == "other" ? i.Label : i.Name) + (i.IsEnabled ? "" : " (off)");
            if (Test.Answer("menu:" + names) == "Undo") back();          // a menu keeps to the visible screen: in a test it would open in front of the person
            e.Handled = true;
        }

        int writing;                                          // files that are on their way out: closing waits for them
        TaskCompletionSource<bool> written;

        void Written() { if (writing > 0 && --writing == 0) written.TrySetResult(true); }

        void Exporting(object sender, CoreWebView2DownloadStartingEventArgs e)
        {
            e.Handled = true;                                  // the browser's list of downloads stays away
            if (writing++ == 0) written = new TaskCompletionSource<bool>();
            CoreWebView2Deferral wait = e.GetDeferral();
            Later(delegate
            {
                CoreWebView2DownloadOperation job = e.DownloadOperation;
                string uri = job.Uri;
                bool goes = false;
                try
                {
                    string to = AskWhere(Path.GetFileName(e.ResultFilePath), "folder");
                    if (to == null) { e.Cancel = true; Send(new Dictionary<string, object> { { "type", "unsaved" }, { "uri", uri } }); return; }
                    e.ResultFilePath = to;
                    EventHandler<object> done = null;
                    done = delegate
                    {
                        if (job.State == CoreWebView2DownloadState.InProgress) return;
                        job.StateChanged -= done;
                        bool good = job.State == CoreWebView2DownloadState.Completed;
                        // The engine marks what it writes as fetched from the internet, and Word then opens it for reading only. It was made on this PC, by the app.
                        if (good && uri.StartsWith("blob:" + Home + "/", StringComparison.Ordinal)) DeleteFile(to + ":Zone.Identifier");
                        Written();
                        Log.Write(good ? "export written" : "export failed: " + job.InterruptReason);
                        Send(new Dictionary<string, object> { { "type", good ? "saved" : "unsaved" }, { "uri", uri }, { "name", Path.GetFileName(to) }, { "failed", !good } });
                        if (!good) Later(delegate { Ask.Tell(this, "That did not save", "The file may be open in another program, the folder may not allow changes, or the disk may be full. Try another name or another folder."); });
                    };
                    job.StateChanged += done;
                    goes = true;
                }
                finally { if (!goes) Written(); wait.Complete(); }
            });
        }

        /// <summary>The page wants a file or a folder chosen. The engine has windows of its own for that, but they speak of a "site"; these are the usual ones, and a test can answer them.</summary>
        void Pick(object id, string how, string name, bool many)
        {
            List<object> handles = new List<object>();
            bool failed = false;
            if (!picking)
            {
                picking = true;
                try
                {
                    if (how == "folder")
                    {
                        // To write into: the lists for the trades. To read: a set of drawings, from where the PDFs are.
                        bool write = name == "readwrite";
                        string key = write ? "lists" : "pdfs", folder = FolderWindow.Ask(this, Folder(key));
                        if (folder != null)
                        {
                            handles.Add(environment.CreateWebFileSystemDirectoryHandle(folder, write ? CoreWebView2FileSystemHandlePermission.ReadWrite : CoreWebView2FileSystemHandlePermission.ReadOnly));
                            kept[key] = folder;
                        }
                    }
                    else
                    {
                        string[] files = how == "open" ? AskWhich(many) : new[] { AskWhere(name, "pdfs") };
                        foreach (string f in files) if (f != null) handles.Add(environment.CreateWebFileSystemFileHandle(f, CoreWebView2FileSystemHandlePermission.ReadWrite));
                    }
                }
                catch (Exception e) { Log.Error("choosing a file", e); failed = true; }
                finally { picking = false; }
            }
            Send(new Dictionary<string, object> { { "type", "picked" }, { "id", id }, { "failed", failed } }, handles);
        }

        bool picking;

        /// <summary>Where a file window starts: the folder of the last time, if it is there. A server that is away must not hold the window up.</summary>
        string Folder(string key)
        {
            string last = kept[key];
            if (last != "")
            {
                Task<bool> there = Task.Factory.StartNew(delegate { return Directory.Exists(last); }, TaskCreationOptions.LongRunning);
                if (there.Wait(1500) && there.Result) return last;
            }
            return Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
        }

        string[] AskWhich(bool many)
        {
            string folder = Folder("pdfs");
            string[] files;
            if (Test.On)
            {
                string one = Test.Answer("open: " + (many ? "PDFs" : "a PDF") + " from " + folder);
                if (string.IsNullOrEmpty(one)) return new string[0];
                files = one.Split('|');
            }
            else
            {
                using (OpenFileDialog d = new OpenFileDialog())
                {
                    d.Title = "Open";
                    d.InitialDirectory = folder;
                    d.Multiselect = many;
                    d.RestoreDirectory = true;
                    d.Filter = KindOf("pdf") + "|All files (*.*)|*.*";
                    if (d.ShowDialog(this) != DialogResult.OK) return new string[0];
                    files = d.FileNames;
                }
            }
            kept["pdfs"] = Path.GetDirectoryName(files[0]);
            return files;
        }

        string AskWhere(string name, string key)
        {
            string folder = Folder(key), ext = Path.GetExtension(name).TrimStart('.').ToLowerInvariant(), to;
            if (Test.On)
            {
                to = Test.Answer("save as: " + name + " in " + folder);
                if (string.IsNullOrEmpty(to)) return null;
            }
            else
            {
                using (SaveFileDialog d = new SaveFileDialog())
                {
                    d.Title = "Save as";
                    d.FileName = name;
                    d.InitialDirectory = folder;
                    d.DefaultExt = ext;
                    d.AddExtension = true;
                    d.OverwritePrompt = true;
                    d.RestoreDirectory = true;                 // the program stays in no folder of the person's
                    d.Filter = KindOf(ext) + "|All files (*.*)|*.*";
                    if (d.ShowDialog(this) != DialogResult.OK) return null;
                    to = d.FileName;
                }
            }
            kept[key] = Path.GetDirectoryName(to);
            return to;
        }

        static string KindOf(string ext)
        {
            string what = ext == "pdf" ? "PDF" : ext == "docx" ? "Word document" : ext == "xlsx" ? "Excel workbook" : ext == "zip" ? "Backup of Redline" : ext == "redlinekit" ? "Symbol set"
                : ext == "btx" ? "Tool set of Revu" : ext == "png" || ext == "jpg" ? "Picture" : ext.ToUpperInvariant() + " file";
            return ext == "" ? "All files (*.*)|*.*" : what + " (*." + ext + ")|*." + ext;
        }

        // ---- messages -----------------------------------------------------------------

        void Send(Dictionary<string, object> message) { Send(message, null); }

        void Send(Dictionary<string, object> message, List<object> with)
        {
            if (web == null) return;
            if (with == null) web.PostWebMessageAsJson(json.Serialize(message)); else web.PostWebMessageAsJson(json.Serialize(message), with);
        }

        void Heard(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            if (!IsApp(e.Source)) return;
            Dictionary<string, object> m;
            try { m = json.DeserializeObject(e.WebMessageAsJson) as Dictionary<string, object>; }
            catch (ArgumentException) { return; }
            catch (InvalidOperationException) { return; }
            if (m == null) return;
            switch (Word(m, "type"))
            {
                case "ready":
                    Log.Write("the app is up" + (m.ContainsKey("older") ? ", from before js/desktop.js" : "") + (beside ? ", from the files beside the program" : ""));
                    ready = true;
                    Wait(Stage.Rest, 0);
                    cover.Gone();
                    if (ActiveForm == this && !Test.On) view.Focus();
                    if (crashed) { crashed = false; Send(new Dictionary<string, object> { { "type", "say" }, { "text", "The page stopped working and was started again. Your drawing is kept." } }); }
                    HandFiles();
                    break;
                case "broken": Broken(); break;
                case "pick":
                    object call, many;
                    if (m.TryGetValue("id", out call) && call is int && (Word(m, "how") == "open" || Word(m, "how") == "save" || Word(m, "how") == "folder"))
                        Later(delegate { Pick(call, Word(m, "how"), SafeName(Word(m, "name")), m.TryGetValue("many", out many) && many is bool && (bool)many); });
                    break;
                case "behind":
                    // The setup has brought a newer app than the offline copy holds, and the address cannot be asked for it.
                    if (!ready || beside || !own.Any) break;
                    Log.Write("the offline copy is older than the program: it is made anew from the files beside it");
                    beside = true;
                    Send(new Dictionary<string, object> { { "type", "renew" } });
                    break;
                case "offline":
                    if (beside) Log.Write("the offline copy is made: the files beside the program are done with");
                    beside = false;
                    break;
                case "theme":
                    object dark;
                    Look.Say(Word(m, "choice"), m.TryGetValue("dark", out dark) && dark is bool && (bool)dark, Word(m, "back"));
                    ShowLook();
                    break;
                case "kept": if (Asked(m)) answer.TrySetResult(True(m, "ok") ? Said.Kept : Said.NotKept); break;
                case "stay": if (Asked(m)) answer.TrySetResult(Said.Stay); break;
                case "asking": if (Asked(m) && mayAsk) { working = True(m, "working"); pause.TrySetResult(true); } break;
            }
        }

        /// <summary>A name the page suggests, as a name and nothing else.</summary>
        static string SafeName(string name)
        {
            name = Files.NameOf(name ?? "");
            foreach (char c in Path.GetInvalidFileNameChars()) name = name.Replace(c, '_');
            string ext = Path.GetExtension(name);                 // without it the window would not know what kind of file it asks for
            return name.Length <= 150 ? name : ext.Length > 12 ? name.Substring(0, 150) : name.Substring(0, 150 - ext.Length).TrimEnd() + ext;
        }

        static string Word(Dictionary<string, object> m, string key) { object v; return m.TryGetValue(key, out v) ? v as string : null; }
        static bool True(Dictionary<string, object> m, string key) { object v; return m.TryGetValue(key, out v) && v is bool && (bool)v; }
        /// <summary>Is this about the last time the page was asked to put everything away? An answer to an earlier one counts no more.</summary>
        bool Asked(Dictionary<string, object> m) { object id; return answer != null && m.TryGetValue("id", out id) && id is int && (int)id == asked; }

        // ---- files --------------------------------------------------------------------

        readonly List<string> toOpen = new List<string>();
        readonly List<Given> refused = new List<Given>();

        /// <summary>Look for the files, away from the window, and hand them to the page.</summary>
        void Bring(List<string> files)
        {
            if (files.Count == 0) return;
            Task.Factory.StartNew(delegate { return Files.Look(files, 4000); }, TaskCreationOptions.LongRunning)
                .ContinueWith(delegate(Task<List<Given>> t) { Take(t.Result); }, TaskScheduler.FromCurrentSynchronizationContext());
        }

        void Take(List<Given> files)
        {
            foreach (Given g in files)
            {
                if (g.Path == null) refused.Add(g);
                else if (toOpen.Count >= Files.Most) refused.Add(new Given { Name = g.Name, Why = Files.TooMany });
                else if (!toOpen.Exists(delegate(string x) { return string.Equals(x, g.Path, StringComparison.OrdinalIgnoreCase); })) toOpen.Add(g.Path);
            }
            if (toOpen.Count > 0) kept["pdfs"] = Path.GetDirectoryName(toOpen[toOpen.Count - 1]);          // "Save as" and "Open" start there
            if (gather == null)
            {
                gather = new System.Windows.Forms.Timer();
                gather.Interval = 200;
                gather.Tick += delegate { gather.Stop(); HandFiles(); };
            }
            gather.Stop();
            gather.Start();
        }

        void HandFiles()
        {
            if (!ready || closing || toOpen.Count + refused.Count == 0) return;
            List<object> handles = new List<object>(), no = new List<object>();
            foreach (string f in toOpen)
            {
                try { handles.Add(environment.CreateWebFileSystemFileHandle(f, CoreWebView2FileSystemHandlePermission.ReadWrite)); }
                catch (Exception e) { Log.Error("a file", e); refused.Add(new Given { Name = Files.NameOf(f), Why = "not a file Windows can open" }); }
            }
            foreach (Given g in refused) no.Add(new Dictionary<string, object> { { "name", g.Name }, { "why", g.Why } });
            Log.Write("handing over " + handles.Count + " files" + (no.Count > 0 ? ", " + no.Count + " cannot be opened" : ""));
            Send(new Dictionary<string, object> { { "type", "open" }, { "refused", no } }, handles);
            toOpen.Clear();
            refused.Clear();
        }

        // Explorer starts Redline once for each of several files: what comes within a moment goes to the page together.
        System.Windows.Forms.Timer gather;

        bool IAnswers.OpenFiles(List<string> files)
        {
            return (bool)Invoke(new Func<bool>(delegate
            {
                if (closing && !person) return false;
                ToFront();
                if (closing && files.Count > 0) answer.TrySetResult(Said.Stay);          // while the person is being asked: there is more to do, so the window stays
                Bring(files);
                return true;
            }));
        }

        void ToFront()
        {
            Test.Note("to the front");
            if (Test.On) return;
            if (WindowState == FormWindowState.Minimized) ShowWindow(Handle, 9);
            SetForegroundWindow(Handle);
        }

        // ---- closing --------------------------------------------------------------------

        bool closing, leaving;                       // on its way out; nothing in the way any more
        bool hurry;                                  // whoever closes it cannot wait for a person: Windows, or a setup
        bool ending;                                 // Windows is shutting down, and has not said yet whether it does
        bool mayAsk;                                 // the page was told that it may ask the person
        bool person, working;                        // it is asking; it is saving a file, so there is nothing to answer
        bool still;                                  // the question whether to wait for that file is up
        int asked;
        enum Said { Kept, NotKept, Stay, Working, Again }          // Again: the page is to be asked once more, by now on other terms
        TaskCompletionSource<Said> answer;
        TaskCompletionSource<bool> pause;            // the page has said that its answer takes as long as the person does
        Task<Said> keeping;
        readonly List<TaskCompletionSource<bool>> quitters = new List<TaskCompletionSource<bool>>();

        /// <summary>
        /// Have the page keep what is being worked on. Unless there is a hurry it may ask the person about files that lack the last markups, and then there
        /// is no clock. Never `Again`; `NotKept` if it could not keep everything, or did not say so in time.
        /// </summary>
        async Task<Said> KeepAll()
        {
            while (true)
            {
                if (web == null || !ready) return Said.Kept;                           // the app is not up: there is nothing in it yet
                TaskCompletionSource<Said> mine = answer = new TaskCompletionSource<Said>();
                pause = new TaskCompletionSource<bool>();
                asked++;
                Dictionary<string, object> m = new Dictionary<string, object> { { "type", "closing" }, { "id", asked } };
                mayAsk = !hurry;
                if (mayAsk) m["ask"] = true;
                try { Send(m); }
                catch (Exception e) { Log.Error("asking the page to keep all", e); return Said.NotKept; }
                await Task.WhenAny(mine.Task, pause.Task, Task.Delay(KeepTime));
                if (!mine.Task.IsCompleted && pause.Task.IsCompleted)
                {
                    if (working) { await Task.Yield(); return Said.Working; }
                    Log.Write("the person is asked about PDFs that do not have everything");
                    person = true;
                    ToFront();                                                         // closed from the taskbar it may be out of sight
                    await mine.Task;
                    person = false;
                }
                await Task.Yield();                                                    // out of the event that brought the answer: a question may follow
                Said said = mine.Task.IsCompleted ? mine.Task.Result : Said.NotKept;
                if (said == Said.Again) continue;
                Log.Write(said == Said.Kept ? "everything is kept" : said == Said.Stay ? "the person stays" : mine.Task.IsCompleted ? "the page could not keep the last change" : "the page did not say in time that everything is kept");
                return said;
            }
        }

        /// <summary>Somebody closes it who cannot wait for a person. If one is being asked, the page is told so, and puts the question away.</summary>
        void Hurry()
        {
            hurry = true;
            if (mayAsk && answer != null) answer.TrySetResult(Said.Again);
            if (still) Ask.Withdraw();
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            base.OnFormClosing(e);
            if (leaving) return;
            e.Cancel = true;
            if (!closing) GoAway();
            else if (person) answer.TrySetResult(Said.Again);                          // the cross once more: is the page still there, and what is it doing?
        }

        async void GoAway()
        {
            closing = true;
            try { if (!await MayLeave()) return; }
            catch (Exception e) { Log.Error("closing", e); }               // whatever went wrong: a window that cannot be closed, or a program nobody sees, must not stay
            leaving = true;
            foreach (TaskCompletionSource<bool> q in quitters) q.TrySetResult(true);
            Log.Write("end");
            Close();
        }

        /// <summary>Keep everything and put the page away. False if the person would rather stay.</summary>
        async Task<bool> MayLeave()
        {
            Said said = await (keeping = KeepAll());
            while (said == Said.Working && !ending)
            {
                still = true;
                int pick = Ask.Pick(this, "A file is still being written", "If you close Redline now, that file will be missing or stay as it was.", new[] { "Close anyway", "Go back" }, 1, 1);
                still = false;
                said = hurry ? await (keeping = KeepAll()) : pick == 1 ? Said.Stay : Said.Kept;
            }
            if (ending) return false;                                                  // WM_ENDSESSION says how it goes on
            bool stay = said == Said.Stay || said == Said.NotKept && Ask.Pick(this, "Redline could not save your last change", "If you close it now, what you did last may be lost.", new[] { "Close anyway", "Go back" }, 1, 1) == 1;
            if (!stay && writing > 0)
            {
                await Task.WhenAny(written.Task, Task.Delay(KeepTime));
                stay = writing > 0 && Ask.Pick(this, "A file is still being written", "If you close Redline now, that file will be missing or stay as it was.", new[] { "Close anyway", "Go back" }, 1, 1) == 1;
            }
            if (stay) { GoBack(); return false; }
            RememberPlace();
            leaving = true;
            Hide();
            await EndBrowser();
            return true;
        }

        /// <summary>Not closing after all. A page that died meanwhile is started again.</summary>
        void GoBack()
        {
            foreach (TaskCompletionSource<bool> q in quitters) q.TrySetResult(false);
            quitters.Clear();
            closing = hurry = ending = false;
            if (dead) { dead = false; StartAgain(web == null); } else HandFiles();
        }

        /// <summary>Wait until the web engine has let go of the data folder: a start right after this, or the setup, finds it free.</summary>
        async Task EndBrowser()
        {
            if (view == null) return;
            browserGone = new TaskCompletionSource<bool>();
            web = null;
            view.Dispose();
            view = null;
            await Task.WhenAny(browserGone.Task, Task.Delay(5000));
        }

        bool IAnswers.Quit()
        {
            TaskCompletionSource<bool> done = new TaskCompletionSource<bool>();
            BeginInvoke(new Action(delegate { quitters.Add(done); Hurry(); if (!closing) GoAway(); }));
            return done.Task.Result;
        }

        void RememberPlace()
        {
            Rectangle r = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
            Point away = Test.Away;
            r.Offset(-away.X, -away.Y);
            kept.KeepPlace(r, Test.On ? kept["maximised"] == "1" : WindowState == FormWindowState.Maximized || (WindowState == FormWindowState.Minimized && wasMaximised));
        }

        bool wasMaximised;
        protected override void OnResize(EventArgs e)
        {
            base.OnResize(e);
            if (WindowState != FormWindowState.Minimized) wasMaximised = WindowState == FormWindowState.Maximized;
        }

        /// <summary>Windows is shutting down: keep everything, but do not hold it up for longer than that takes.</summary>
        void ShutDown()
        {
            if (leaving) return;
            closing = ending = true;
            ShutdownBlockReasonCreate(Handle, "Redline is keeping your last change");
            Hurry();
            Task<Said> t = keeping != null && !keeping.IsCompleted ? keeping : (keeping = KeepAll());
            Stopwatch s = Stopwatch.StartNew();
            while ((!t.IsCompleted || writing > 0) && s.ElapsedMilliseconds < KeepTime + 500) { Application.DoEvents(); Thread.Sleep(10); }
            Application.DoEvents();                                                    // whoever was closing it before sees that Windows is
            RememberPlace();
            ShutdownBlockReasonDestroy(Handle);
        }

        // ---- when something breaks ---------------------------------------------------------

        bool crashed;
        bool dead;                                   // the page has ended while the program was closing
        DateTime lastCrash;

        void Failed(object sender, CoreWebView2ProcessFailedEventArgs e)
        {
            CoreWebView2ProcessFailedKind k = e.ProcessFailedKind;
            Log.Write("a process of the web engine: " + k + ", " + e.Reason + ", 0x" + e.ExitCode.ToString("X8"));
            if (k != CoreWebView2ProcessFailedKind.RenderProcessExited && k != CoreWebView2ProcessFailedKind.BrowserProcessExited) return;          // the others come back by themselves
            ready = false;
            Wait(Stage.Rest, 0);
            if (writing > 0 && k == CoreWebView2ProcessFailedKind.BrowserProcessExited) { writing = 0; written.TrySetResult(false); }          // that has ended with it
            if (closing)
            {
                dead = true;
                if (k == CoreWebView2ProcessFailedKind.BrowserProcessExited) web = null;
                if (answer != null) answer.TrySetResult(person ? Said.Stay : Said.NotKept);          // before the person was asked everything was kept: the page comes back with it
                return;
            }
            Later(delegate { StartAgain(k == CoreWebView2ProcessFailedKind.BrowserProcessExited); });
        }

        async void StartAgain(bool all)
        {
            bool again = (DateTime.UtcNow - lastCrash).TotalMinutes < 5;
            lastCrash = DateTime.UtcNow;
            if (all) { web = null; if (view != null) { Controls.Remove(view); view.Dispose(); view = null; } }
            if (again && Ask.Pick(this, "The page stopped working again", "Redline started it once by itself, and it stopped again. Your drawing is kept as it was at the last change.", new[] { "Start it again", "Close" }, 0, 1) == 1)
            {
                Close();
                return;
            }
            crashed = !again;
            cover.Back();
            if (!all) { Go(); return; }
            await Task.Delay(300);
            Begin();
        }

        // ---- the frame of the window ---------------------------------------------------------

        void ShowLook()
        {
            BackColor = cover.BackColor = Look.Back;
            if (view != null) view.DefaultBackgroundColor = Look.Back;
            if (IsHandleCreated) Look.TitleBar(Handle, Look.Back);
            cover.Invalidate();
        }

        protected override void OnHandleCreated(EventArgs e) { base.OnHandleCreated(e); Look.TitleBar(Handle, Look.Back); }

        protected override bool ShowWithoutActivation { get { return Test.On; } }

        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams p = base.CreateParams;
                if (Test.On) p.ExStyle |= NoActivate;
                return p;
            }
        }

        protected override void OnActivated(EventArgs e)
        {
            base.OnActivated(e);
            if (view != null && web != null && !Test.On) view.Focus();
        }

        protected override void WndProc(ref Message m)
        {
            switch (m.Msg)
            {
                case 0x0112:                                              // WM_SYSCOMMAND: Alt or F10 on their own would put the window in the mood for a menu it does not have
                    if ((m.WParam.ToInt64() & 0xfff0) == 0xf100 && m.LParam == IntPtr.Zero) return;
                    break;
                case 0x0011: ShutDown(); m.Result = (IntPtr)1; return;                              // WM_QUERYENDSESSION
                case 0x0016:                                                                        // WM_ENDSESSION
                    if (m.WParam != IntPtr.Zero) { leaving = true; Log.Write("end, with Windows"); Close(); } else GoBack();
                    return;
                case WmDpiChanged:
                    Edges r = (Edges)Marshal.PtrToStructure(m.LParam, typeof(Edges));
                    SetWindowPos(Handle, IntPtr.Zero, r.Left, r.Top, r.Right - r.Left, r.Bottom - r.Top, 0x14);
                    break;
                case 0x001A:                                                                        // WM_SETTINGCHANGE
                    if (m.LParam != IntPtr.Zero && Marshal.PtrToStringUni(m.LParam) == "ImmersiveColorSet" && Look.WindowsChanged()) ShowLook();
                    break;
            }
            base.WndProc(ref m);
        }

        [StructLayout(LayoutKind.Sequential)] struct Edges { public int Left, Top, Right, Bottom; }
        [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int w, int h, uint how);
        [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
        [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr window, int how);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool ShutdownBlockReasonCreate(IntPtr window, string reason);
        [DllImport("user32.dll")] static extern bool ShutdownBlockReasonDestroy(IntPtr window);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool DeleteFile(string path);
    }

    /// <summary>What is seen until the app is there: its icon, and after a while a word.</summary>
    sealed class Cover : Control
    {
        readonly System.Windows.Forms.Timer slow = new System.Windows.Forms.Timer();
        bool word;

        public Cover()
        {
            SetStyle(ControlStyles.OptimizedDoubleBuffer | ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.ResizeRedraw, true);
            slow.Interval = 3000;
            slow.Tick += delegate { slow.Stop(); word = true; Invalidate(); };
        }

        public void Start() { BringToFront(); slow.Start(); }
        public void Gone() { slow.Stop(); Visible = false; }
        public void Back() { word = false; Visible = true; Start(); }

        protected override void OnPaint(PaintEventArgs e)
        {
            float s = Look.Scale(Handle);
            int side = (int)(64 * s);
            Rectangle at = new Rectangle((Width - side) / 2, (Height - side) * 2 / 5, side, side);
            using (Icon i = Resource.Icon(new Size(side, side))) using (Bitmap b = i.ToBitmap())
            {
                e.Graphics.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                e.Graphics.DrawImage(b, at);
            }
            if (!word) return;
            using (Font f = new Font("Segoe UI", 14 * s, FontStyle.Regular, GraphicsUnit.Pixel))
                TextRenderer.DrawText(e.Graphics, "Starting…", f, new Rectangle(0, at.Bottom + (int)(16 * s), Width, (int)(24 * s)), Look.Dark ? Color.FromArgb(0xa9, 0xb8, 0xb2) : Color.FromArgb(0x46, 0x56, 0x50), TextFormatFlags.HorizontalCenter);
        }
    }

    static class Resource
    {
        static Stream Open(string name) { return typeof(Resource).Assembly.GetManifestResourceStream(name); }
        public static string Text(string name) { using (StreamReader r = new StreamReader(Open(name), Encoding.UTF8)) return r.ReadToEnd(); }
        public static Icon Icon(Size size) { using (Stream s = Open("Redline.ico")) return new Icon(s, size); }
    }
}
