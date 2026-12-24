# Drives the real Redline.exe, as desktop/build.ps1 makes it, through its debugging port:
#   powershell -NoProfile -ExecutionPolicy Bypass -File tests/desktop-test.ps1 [-Only offline,save] [-Pictures <folder>] [-Work <folder>] [-Program <folder>] [-Drawings <folder>]
#
# Nothing here touches the person's own Redline, browser or files. The program runs from a copy, keeps its data in a folder of the test, opens its
# windows outside the visible screen, takes no focus and asks its questions in a file (desktop/Test.cs). The app's address is played by a small
# server on this PC, or there is no connection at all; the live site is never asked for anything. Only programs started here are stopped, by number.
#
# -Drawings: where the PDFs of the check "save" go. The web engine keeps no link to a file under AppData, so Save after a restart can only be
# seen with a folder elsewhere; without one that part is left out, and says so.
param([string[]]$Only = @(), [string]$Pictures = '', [string]$Work = '', [string]$Program = '', [string]$Drawings = '')
$ErrorActionPreference = 'Stop'
$tests = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $tests
$Only = @($Only | ForEach-Object { $_ -split ',' } | Where-Object { $_ })
if (-not $Program) { $Program = Join-Path $root 'desktop\out\Redline' }
if (-not (Test-Path (Join-Path $Program 'Redline.exe'))) { Write-Host "There is no Redline.exe in $Program. Run desktop/build.ps1 first."; exit 2 }
if (-not $Work) { $Work = Join-Path $env:TEMP "redline-desktop-test-$PID" }
# The web engine makes paths of more than 260 letters, which Remove-Item of PowerShell 5 cannot take away.
function Remove-Tree([string]$folder) { if (Test-Path $folder) { $p = if ($folder.StartsWith('\\')) { $folder } else { "\\?\$folder" }; & cmd /c "rd /s /q `"$p`"" 2>$null } }
if (-not [IO.Path]::IsPathRooted($Work)) { $Work = Join-Path (Get-Location) $Work }
Remove-Tree $Work
New-Item -ItemType Directory -Force $Work | Out-Null
$Work = (Get-Item $Work).FullName
if (-not $Pictures) { $Pictures = Join-Path $Work 'pictures' }
$drive = Join-Path $tests 'desktop-drive.mjs'

Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System; using System.Collections.Generic; using System.Drawing; using System.Runtime.InteropServices; using System.Text;
public static class Win {
  delegate bool Each(IntPtr w, IntPtr x);
  [StructLayout(LayoutKind.Sequential)] public struct R { public int L, T, Ri, B; }
  [DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr x);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr w, out uint p);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr w);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr w, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr w, out R r);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] public static extern IntPtr GetWindowLong(IntPtr w, int i);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr w, int m, IntPtr a, IntPtr b);
  [DllImport("user32.dll")] public static extern IntPtr SendMessageTimeout(IntPtr w, int m, IntPtr a, IntPtr b, int how, int ms, out IntPtr r);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr w, IntPtr after, int x, int y, int cx, int cy, uint how);
  [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr w, IntPtr dc, uint how);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr w, int what, out int v, int size);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr w, int what, out R v, int size);
  public static IntPtr[] Of(int process) { List<IntPtr> l = new List<IntPtr>(); EnumWindows(delegate(IntPtr w, IntPtr x) { uint p; GetWindowThreadProcessId(w, out p); if (p == process && IsWindowVisible(w)) l.Add(w); return true; }, IntPtr.Zero); return l.ToArray(); }
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr w, Each f, IntPtr x);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr w, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool on);
  [DllImport("user32.dll")] static extern bool GetKeyboardState(byte[] s);
  [DllImport("user32.dll")] static extern bool SetKeyboardState(byte[] s);
  [DllImport("user32.dll")] static extern IntPtr SetFocus(IntPtr w);
  [DllImport("user32.dll")] static extern uint MapVirtualKey(uint c, uint how);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  /// <summary>A key as Windows would hand it to the web engine's own window, with Ctrl or Shift held for that window only. Nothing reaches any other program.</summary>
  public static bool Key(IntPtr w, int key, bool ctrl, bool shift) {
    IntPtr page = IntPtr.Zero; StringBuilder s = new StringBuilder(100); uint p;
    EnumChildWindows(w, delegate(IntPtr c, IntPtr x) { GetClassName(c, s, 100); if (s.ToString() == "Chrome_WidgetWin_1") page = c; return true; }, IntPtr.Zero);
    if (page == IntPtr.Zero) return false;
    uint they = GetWindowThreadProcessId(page, out p), me = GetCurrentThreadId();
    if (!AttachThreadInput(me, they, true)) return false;
    try {
      SetFocus(page);
      byte[] was = new byte[256], now = new byte[256]; GetKeyboardState(was);
      if (ctrl) now[0x11] = now[0xA2] = 0x80; if (shift) now[0x10] = now[0xA0] = 0x80;
      SetKeyboardState(now);
      IntPtr scan = (IntPtr)(1 | (int)(MapVirtualKey((uint)key, 0) << 16));
      PostMessage(page, 0x100, (IntPtr)key, scan); System.Threading.Thread.Sleep(60);
      PostMessage(page, 0x101, (IntPtr)key, (IntPtr)((long)scan | 0xC0000000L)); System.Threading.Thread.Sleep(40);
      SetKeyboardState(was);
    } finally { AttachThreadInput(me, they, false); }
    return true;
  }
  public static string Text(IntPtr w) { StringBuilder s = new StringBuilder(500); GetWindowText(w, s, 500); return s.ToString(); }
  public static Rectangle At(IntPtr w) { R r; GetWindowRect(w, out r); return Rectangle.FromLTRB(r.L, r.T, r.Ri, r.B); }
  public static bool DarkBar(IntPtr w) { int v; DwmGetWindowAttribute(w, 20, out v, 4); return v != 0; }
  public static bool Ask(IntPtr w, int m, int a, int ms, out int answer) { IntPtr r; IntPtr ok = SendMessageTimeout(w, m, (IntPtr)a, IntPtr.Zero, 0, ms, out r); answer = (int)r; return ok != IntPtr.Zero; }
  public static void Picture(IntPtr w, string file) {
    Rectangle all = At(w); R v; DwmGetWindowAttribute(w, 9, out v, 16);
    using (Bitmap b = new Bitmap(all.Width, all.Height)) {
      using (Graphics g = Graphics.FromImage(b)) { IntPtr dc = g.GetHdc(); PrintWindow(w, dc, 2); g.ReleaseHdc(dc); }
      Rectangle seen = Rectangle.FromLTRB(v.L - all.X, v.T - all.Y, v.Ri - all.X, v.B - all.Y);
      using (Bitmap c = b.Clone(seen, b.PixelFormat)) c.Save(file, System.Drawing.Imaging.ImageFormat.Png);
    }
  }
}
'@

# ---- small tools ------------------------------------------------------------------
$script:bad = 0; $script:good = 0
$started = New-Object System.Collections.ArrayList
function Check([bool]$cond, [string]$what) { if ($cond) { $script:good++; Write-Host "ok    $what" } else { $script:bad++; Write-Host "FAIL  $what" -ForegroundColor Red } }
function Wait-For([scriptblock]$test, [int]$ms = 10000) { $t = [Diagnostics.Stopwatch]::StartNew(); while ($t.ElapsedMilliseconds -lt $ms) { $v = & $test; if ($v) { return $v }; Start-Sleep -Milliseconds 60 }; return $null }
function Read-Text([string]$p) { if (Test-Path -LiteralPath $p) { $f = [IO.File]::Open($p, 'Open', 'Read', 'ReadWrite'); try { (New-Object IO.StreamReader $f, ([Text.Encoding]::UTF8)).ReadToEnd() } finally { $f.Close() } } else { '' } }
function Get-FreePort { $l = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Loopback), 0; $l.Start(); $p = $l.LocalEndpoint.Port; $l.Stop(); $p }

# A copy of the program, with an offline list that knows every file in it.
$home_ = Join-Path $Work 'program'
Copy-Item $Program $home_ -Recurse
function Update-List([string]$folder) { New-Item -ItemType Directory -Force "$folder\tools" | Out-Null; Copy-Item (Join-Path $root 'tools\build-sw.mjs') "$folder\tools"; & node "$folder\tools\build-sw.mjs" | Out-Null; Remove-Item "$folder\tools" -Recurse -Force }
Update-List $home_
$exe = Join-Path $home_ 'Redline.exe'

if ($Drawings) { $Drawings = Join-Path $Drawings "drawings-$PID" }
function New-Pdf([string]$name, [string]$from = 'test-a1.pdf', [string]$in = "$Work\pdfs") { $p = Join-Path $in $name; New-Item -ItemType Directory -Force (Split-Path $p) | Out-Null; Copy-Item (Join-Path $tests $from) $p -Force; $p }

$script:port = 0
$script:net = '--host-resolver-rules="MAP * ~NOTFOUND"'
function Start-Program([string[]]$arguments, [hashtable]$more = @{}) {
  $i = New-Object Diagnostics.ProcessStartInfo $exe
  $i.Arguments = ($arguments | ForEach-Object { if ($_ -match '[\s"]') { "`"$_`"" } else { $_ } }) -join ' '
  $i.UseShellExecute = $false
  $i.WorkingDirectory = $Work
  $i.EnvironmentVariables['REDLINE_TEST'] = '1'
  $i.EnvironmentVariables['REDLINE_TEST_LOOK'] = 'light'
  $i.EnvironmentVariables['WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS'] = "--remote-debugging-port=$($script:port) --disable-features=CalculateNativeWinOcclusion $($script:net)"
  foreach ($k in $more.Keys) { $i.EnvironmentVariables[$k] = $more[$k] }
  $p = [Diagnostics.Process]::Start($i)
  [void]$started.Add($p)
  $p
}
$script:folder = ''; $script:main = $null
function New-Data([string]$name) { $script:folder = Join-Path $Work "data-$name"; Remove-Tree $script:folder; New-Item -ItemType Directory $script:folder | Out-Null }
function Start-Redline([string[]]$files = @(), [hashtable]$more = @{}) { $script:port = Get-FreePort; $script:main = Start-Program (@('--data', $script:folder) + $files) $more; $script:main }
function Start-Second([string[]]$files = @()) { $p = Start-Program (@('--data', $script:folder) + $files); if (-not $p.WaitForExit(20000)) { return -1 }; $p.ExitCode }
function Quit-Redline { $p = Start-Program @('--quit', '--data', $script:folder); if (-not $p.WaitForExit(25000)) { return -1 }; $p.ExitCode }
function Get-Log { Read-Text (Join-Path $script:folder 'redline.log') }
function Get-Asked { Read-Text (Join-Path $script:folder 'asked.log') }
function Set-Answers([string[]]$lines) { [IO.File]::WriteAllLines((Join-Path $script:folder 'answers.txt'), $lines) }
function Get-Window { Wait-For { $script:main.Refresh(); @([Win]::Of($script:main.Id) | Sort-Object { -[Win]::At($_).Width } | Where-Object { [Win]::At($_).Width -gt 300 })[0] } 8000 }
$script:n = 0
<# Start a script in the page, do something while it waits (it prints NOW), and let it finish. #>
function Invoke-While([string]$js, [scriptblock]$do) {
  $script:n++
  $f = Join-Path $Work "script-$($script:n).js"; [IO.File]::WriteAllText($f, $js)
  $p = Start-Process node -ArgumentList @("`"$drive`"", '--port', $script:port, '--shots', "`"$Pictures`"", "`"$f`"") -PassThru -WindowStyle Hidden -RedirectStandardOutput "$f.txt"
  [void]$started.Add($p)
  if (Wait-For { (Read-Text "$f.txt") -match '(?m)^NOW' } 30000) { & $do } else { Check $false 'the page did not get ready' }
  [void]$p.WaitForExit(65000)
  Show-Lines @((Read-Text "$f.txt") -split "`r?`n" | Where-Object { $_ -and $_ -ne 'NOW' })
}
<# Run a script in the page. Its ok() lines count here. Gives everything it printed. #>
function Invoke-Page([string]$js, [switch]$Bare, [int]$Timeout = 60) {
  $script:n++
  $f = Join-Path $Work "script-$($script:n).js"
  [IO.File]::WriteAllText($f, $js)
  $a = @($drive, '--port', $script:port, '--shots', $Pictures, '--timeout', $Timeout, $f)
  if ($Bare) { $a += '--bare' }
  $out = @(& node $a 2>&1 | ForEach-Object { "$_" })
  Show-Lines $out
  $out -join "`n"
}
function Show-Lines([string[]]$lines) {
  foreach ($l in $lines) {
    if ($l -like 'ok    *') { $script:good++; Write-Host $l } elseif ($l -like 'FAIL*') { $script:bad++; Write-Host $l -ForegroundColor Red } elseif ($l -notmatch '^(all good|\d+ FAILED|version \S+)$') { Write-Host "      $l" }
  }
}

# Pieces of script that several checks need.
$js = @'
const stage = document.getElementById('stage'), sheet = document.getElementById('sheet'), home = document.getElementById('home'), toast = document.getElementById('toast');
const key = async (k, code, mods = 0, vk = 0) => { for (const type of ['rawKeyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: k, code, modifiers: mods, windowsVirtualKeyCode: vk || k.toUpperCase().charCodeAt(0) }); };
const drag = async (x1, y1, x2, y2) => {
  const ev = (type, x, y) => cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  await ev('mousePressed', x1, y1); for (let i = 1; i < 6; i++) await ev('mouseMoved', x1 + (x2 - x1) * i / 6, y1 + (y2 - y1) * i / 6); await ev('mouseMoved', x2, y2); await ev('mouseReleased', x2, y2);
};
const click = async el => { const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
const button = words => [...document.querySelectorAll('button')].find(b => b.offsetParent && b.textContent.includes(words));
const opened = name => until(() => app.doc && app.doc.name === name && home.hidden && !stage.querySelector('#layer.loading'), 15000);
const cloud = async () => { const n = app.markups.length, r = stage.getBoundingClientRect(); await key('c', 'KeyC'); const x = r.x + r.width / 2, y = r.y + r.height / 2, d = 12 * n; await drag(x - 90 + d, y - 60 + d, x + 60 + d, y + 40 + d); await key('Escape', 'Escape', 0, 27); return until(() => app.markups.length === n + 1, 4000); };
const said = words => until(() => !toast.hidden && toast.textContent.includes(words), 15000);

'@

# ---- the checks --------------------------------------------------------------------
$checks = [ordered]@{}

$checks['offline'] = {
  New-Data 'offline'
  $front = [Win]::GetForegroundWindow()
  [void](Start-Redline)
  [void](Invoke-Page ($js + @'
ok(location.href === 'https://abbasalawie-art.github.io/redline/', `the app is at its own address (${location.href})`);
ok(await until(() => !home.hidden), 'with no connection and an empty data folder it starts, on the start page');
ok(await until(() => /make a backup there and restore it here/.test(home.textContent)), 'the start page says where drawings kept in a browser are');
ok(await until(() => navigator.serviceWorker.controller), 'the offline copy is made');
ok(await until(() => navigator.storage.persisted(), 3000), 'Windows may not clear the drawings when the disk runs full');
ok(app.desktop && app.desktop.version === app.version, `app.desktop knows the version (${app.desktop && app.desktop.version})`);
await shot('start-light');
'@))
  $w = Get-Window
  Check ($w -and [Win]::Text($w) -eq 'Redline') 'the window is called Redline'
  $style = [Win]::GetWindowLong($w, -20).ToInt64()
  Check (($style -band 0x08000000) -and -not ($style -band 0x40000)) 'in a test it takes no focus and has no taskbar button'
  Check (-not ([System.Drawing.Rectangle]::Intersect([Win]::At($w), [Windows.Forms.SystemInformation]::VirtualScreen)).Width) 'and is outside the screen'
  Check ([Win]::GetForegroundWindow() -eq $front -or -not ([Win]::Of($script:main.Id) -contains [Win]::GetForegroundWindow())) 'what the person has in front stays there'
  Check ((Quit-Redline) -eq 0 -and $script:main.HasExited) '--quit closes it and gives 0'
  Check ((Quit-Redline) -eq 0) '--quit gives 0 when none is running'
  Rename-Item "$home_\app" 'app-away'
  try {
    [void](Start-Redline)
    [void](Invoke-Page ($js + 'ok(await until(() => !home.hidden), "started from the offline copy: the files beside the program are not needed any more");'))
    [void](Quit-Redline)
  } finally { Rename-Item "$home_\app-away" 'app' }
  Check (@((Get-Log) -split "`n" | Where-Object { $_ -match 'using the files beside' }).Count -eq 1) 'the files beside the program were used the first time only'
}

$checks['folder'] = {
  # Without sw.js there is no offline copy, so every request comes to the program.
  New-Data 'folder'
  Rename-Item "$home_\app\sw.js" 'sw.away'
  try {
    [void](Start-Redline)
    [void](Invoke-Page ($js + @'
const get = u => fetch(u, { cache: 'no-store' }).then(async r => ({ code: r.status, type: r.headers.get('content-type') || '', text: (await r.text()).slice(0, 200) }), e => ({ code: 0, text: e.message }));
for (const [u, type] of [['', 'text/html'], ['index.html?x=1', 'text/html'], ['js/main.js', 'text/javascript'], ['vendor/pdfjs/pdf.min.mjs', 'text/javascript'], ['css/app.css', 'text/css'], ['manifest.webmanifest', 'application/manifest+json'], ['vendor/pdfjs/wasm/qcms_bg.wasm', 'application/wasm'], ['icons/icon-192.png', 'image/png']]) {
  const r = await get(u); ok(r.code === 200 && r.type.startsWith(type), `${u || '(the address itself)'} comes as ${r.type || r.text}`);
}
for (const u of ['js/not-there.js', 'js', 'js/', '..%2fRedline.exe', '..%5cRedline.exe', 'js/..%2f..%2fRedline.exe', 'js/..%5c..%5cRedline.exe', '%252e%252e%252fRedline.exe', '....//Redline.exe', 'C:/Windows/win.ini', 'C%3A%5CWindows%5Cwin.ini', '/C:/Windows/win.ini', 'js/main.js:x', 'js/main.js::$DATA', 'js%2fmain.js%00', 'index.html.', 'INDEX.HTML', '//localhost/c$/Windows/win.ini', 'kits/built-in.redlinekit', 'kits/other.redlinekit']) {
  const r = await get(new URL('/redline/', location.origin) + u); ok(r.code === 404, `404 for ${u} (${r.code} ${r.text.slice(0, 40)})`);
}
const up = await get('../Redline.exe'); ok(up.code === 403, `kept out: ../Redline.exe (${up.code})`);
'@))
    [void](Quit-Redline)
  } finally { Rename-Item "$home_\app\sw.away" 'sw.js' }
}

$checks['files'] = {
  New-Data 'files'
  $a = New-Pdf 'E101 Level 1.pdf'; $b = New-Pdf 'E102.pdf' 'test-2page.pdf'
  $broken = Join-Path $Work 'pdfs\Broken.pdf'; [IO.File]::WriteAllText($broken, 'this is not a PDF')
  $text = Join-Path $Work 'pdfs\notes.txt'; [IO.File]::WriteAllText($text, 'x')
  [void](Start-Redline @($a))
  [void](Invoke-Page ($js + "ok(await opened('E101 Level 1.pdf'), 'a PDF on the command line opens'); ok(app.doc.handle && await app.doc.handle.queryPermission({ mode: 'readwrite' }) === 'granted', 'and may be written to');"))
  Check ((Start-Second @('pdfs\E102.pdf')) -eq 0) 'a second start hands its file over and ends'
  [void](Invoke-Page ($js + "ok(await opened('E102.pdf'), 'the file is open in the first window, though its path was a short one');"))
  Check ((Get-Asked) -match 'to the front') 'the first window comes to the front'
  Check ((Start-Second @($broken, $a, $text, (Join-Path $Work 'pdfs\Gone.pdf'))) -eq 0) 'a start with four files, one of them good'
  [void](Invoke-Page ($js + @'
ok(await until(() => !sheet.hidden && /3 files would not open/.test(sheet.textContent), 15000), `one message for all that did not open: ${sheet.textContent.replace(/\s+/g, ' ')}`);
ok(['Broken.pdf', 'notes.txt', 'Gone.pdf'].every(n => sheet.textContent.includes(n)), 'it names each of them');
ok(await opened('E101 Level 1.pdf'), 'the good one is open');
await shot('refused');
await key('Escape', 'Escape', 0, 27); ok(sheet.hidden, 'and Esc puts the message away');
'@))
  Check ((Start-Second) -eq 0) 'a start without a file only brings the window to the front'
  $many = 1..32 | ForEach-Object { New-Pdf "many\S$('{0:00}' -f $_).pdf" 'test-2page.pdf' }
  Check ((Start-Second $many) -eq 0) 'a start with 32 files'
  [void](Invoke-Page ($js + @'
ok(await until(() => !sheet.hidden && /files would not open/.test(sheet.textContent), 60000), 'no more than 30 at a time');
ok(/2 files/.test(sheet.textContent) && sheet.textContent.includes('S31.pdf') && sheet.textContent.includes('S32.pdf'), `the others are named: ${sheet.textContent.replace(/\s+/g, ' ')}`);
ok(app.doc.name === 'S30.pdf', `the last one is in view (${app.doc.name})`);
'@) -Timeout 90)
  Check ((Quit-Redline) -eq 0) 'closed'
  Check ((Get-Log) -notmatch 'E101|E102|S0\d|Broken|\.pdf') 'no name of a file in the log'
}

$checks['save'] = {
  $ask = @'
ok(await cloud(), 'a cloud is drawn');
await key('s', 'KeyS', 2);
ok(await said('Saved to E201.pdf'), 'Ctrl+S says it is saved');
ok(sheet.hidden, 'and asks nothing');
'@
  if ($Drawings) {
    New-Data 'save'
    $a = New-Pdf 'E201.pdf' 'test-a1.pdf' $Drawings; $was = (Get-Item $a).Length
    [void](Start-Redline @($a))
    [void](Invoke-Page ($js + "ok(await opened('E201.pdf'), 'the drawing is open');" + $ask))
    $one = (Get-Item $a).Length
    Check ($one -gt $was -and (Read-Text $a).StartsWith('%PDF')) "the file on the disk has changed ($was to $one bytes)"
    [void](Quit-Redline)
    [void](Start-Redline)
    [void](Invoke-Page ($js + "ok(await opened('E201.pdf') && app.markups.length === 1, 'after a restart the drawing is back, with its markup');" + $ask))
    $two = (Get-Item $a).Length
    Check ($two -gt $one) "and Ctrl+S writes into the same file, with no question ($one to $two bytes)"
    Check ((Get-Asked) -notmatch '(?m)^(ask|save as|fill in)') 'Windows did not ask either'
    [IO.File]::AppendAllText($a, "`n% changed by somebody else`n")
    [void](Invoke-Page ($js + @'
await wait(300); await cloud(); await key('s', 'KeyS', 2);
ok(await until(() => !sheet.hidden && /has changed since you opened it/.test(sheet.textContent)), 'a file changed meanwhile is noticed');
await key('Escape', 'Escape', 0, 27);
'@))
    Check ((Read-Text $a) -match 'changed by somebody else') 'and not written over'
    [void](Quit-Redline)
  } else { Write-Host '      left out: Save after a restart needs a folder for drawings outside AppData (-Drawings)' }

  # A PDF opened from a mail lies under AppData, where the web engine keeps no link to it. The drawing must not suffer from that.
  if ("$Work\" -like "$env:LOCALAPPDATA\*") {
    New-Data 'mail'
    $a = New-Pdf 'mail\E201.pdf'
    [void](Start-Redline @($a))
    [void](Invoke-Page ($js + "ok(await opened('E201.pdf'), 'a PDF from a mail is open');" + $ask))
    Check ((Quit-Redline) -eq 0) 'closed'
    [void](Start-Redline)
    [void](Invoke-Page ($js + "ok(await opened('E201.pdf') && app.markups.length === 1, 'it is back after a restart'); ok(await cloud(), 'and is marked up further');"))
    Check ((Quit-Redline) -eq 0) 'closed again, with no question: the change could be kept'
    [void](Start-Redline)
    [void](Invoke-Page ($js + @'
ok(await opened('E201.pdf') && app.markups.length === 2, `the change is there (${app.markups.length})`);
let asked = null; window.showSaveFilePicker = async o => { asked = o.suggestedName; throw new DOMException('called off', 'AbortError'); };   // the real window would come up in front of the person
await key('s', 'KeyS', 2);
ok(await until(() => asked === 'E201.pdf', 4000), 'Save asks where, as for a drawing that has no file');
'@))
    [void](Quit-Redline)
  }
}

$checks['closing'] = {
  New-Data 'closing'
  $a = New-Pdf 'closing\E301.pdf'
  [void](Start-Redline @($a))
  # A change and the cross at the same moment: the app itself writes a change down 0.4 s after it.
  [void](Invoke-Page ($js + @'
await opened('E301.pdf'); await cloud();
await key('t', 'KeyT'); const r = stage.getBoundingClientRect(); await drag(r.x + 200, r.y + 120, r.x + 420, r.y + 190);
await until(() => app.editing); await cdp('Input.insertText', { text: 'Half a sentence' });
ok(app.editing && document.activeElement.value === 'Half a sentence', 'a text is being typed');
'@))
  [void][Win]::PostMessage((Get-Window), 0x10, [IntPtr]::Zero, [IntPtr]::Zero)
  Check ($script:main.WaitForExit(10000)) 'the cross closes the window'
  [void](Start-Redline)
  [void](Invoke-Page ($js + @'
await opened('E301.pdf');
ok(app.markups.length === 2 && app.markups.some(m => m.text === 'Half a sentence'), `what was being typed is kept (${app.markups.map(m => m.type + ' ' + (m.text || '')).join(', ')})`);
app.saveNow = async () => false;
'@))
  Check ((Quit-Redline) -eq 1) 'if it cannot be saved it asks, and --quit gives 1 when the person goes back'
  Check ((Get-Asked) -match 'ask: Redline could not save your last change / .* \[Close anyway\] \[Go back\]') 'the question is the one agreed'
  Check (-not $script:main.HasExited) 'the window stays'
  [void](Invoke-Page ($js + "app.saveNow = () => new Promise(() => {}); ok(true, 'the page now gives no answer');"))
  Set-Answers 'Close anyway'
  $t = [Diagnostics.Stopwatch]::StartNew(); $code = Quit-Redline; $s = $t.Elapsed.TotalSeconds
  Check ($code -eq 0 -and $s -gt 7.5 -and $s -lt 13) ("no answer in 8 seconds: it asks, and closes when told to ({0:n1} s, {1})" -f $s, $code)
  Check ($script:main.HasExited) 'the program is gone'
}

$checks['exports'] = {
  New-Data 'exports'
  $a = New-Pdf 'exports\E401.pdf'
  $out = Join-Path $Work 'out'; New-Item -ItemType Directory -Force $out | Out-Null
  [void](Start-Redline @($a))
  [void](Invoke-Page ($js + @'
await opened('E401.pdf'); await cloud();
await key('e', 'KeyE', 2); ok(button('Editable markups'), 'Ctrl+E: the choices for an export');
await click(button('Editable markups')); await wait(1500);
ok(!sheet.hidden && button('Editable markups') && toast.hidden, 'called off: nothing is said, the choices are still there');
ok(app.doc.dirty, 'and the drawing does not count as handed over');
'@))
  Check ((Get-Asked) -match 'save as: E401\.pdf in ') 'the window "Save as" has the name of the drawing'
  Set-Answers (Join-Path $out 'Marked up.pdf')
  [void](Invoke-Page ($js + @'
await click(button('Editable markups'));
ok(await said('Saved to Marked up.pdf'), 'written: the usual line with the name of the file');
ok(sheet.hidden && !app.doc.dirty, 'the choices go away, and the drawing counts as handed over');
await shot('exported');
'@))
  Check ((Read-Text (Join-Path $out 'Marked up.pdf')).StartsWith('%PDF')) 'the file is there'
  Set-Answers @((Join-Path $out 'Words.docx'), (Join-Path $out 'Backup.zip'))
  [void](Invoke-Page ($js + @'
app.search.textToWord(); ok(await said('Saved to Words.docx'), 'the words for Word');
app.backup.make(); ok(await said('Saved to Backup.zip'), 'a backup, also with a drawing in it whose file the web engine keeps no link to');
'@))
  Check ((Get-Asked) -match ([regex]::Escape("save as: E401 (text).docx in ") + '.*' + [regex]::Escape($out))) 'the next one starts in the folder used last'
  foreach ($f in 'Backup.zip', 'Words.docx') { $p = Join-Path $out $f; Check ((Test-Path $p) -and [IO.File]::ReadAllBytes($p)[0] -eq 0x50 -and [IO.File]::ReadAllBytes($p)[1] -eq 0x4b) "$f is what it says" }
  $size = (Get-Item (Join-Path $out 'Marked up.pdf')).Length
  Set-Answers (Join-Path $out 'Marked up.pdf')
  [void](Invoke-Page ($js + "await cloud(); await cloud(); await key('e', 'KeyE', 2); await click(button('Editable markups')); ok(await said('Saved to Marked up.pdf'), 'again under the same name');"))
  Check ((Get-Item (Join-Path $out 'Marked up.pdf')).Length -gt $size -and @(Get-ChildItem $out -Filter 'Marked*').Count -eq 1) 'takes the place of the first'
  # A file another program holds open
  $held = [IO.File]::Open((Join-Path $out 'Marked up.pdf'), 'Open', 'Read', 'Read')
  try {
    Set-Answers (Join-Path $out 'Marked up.pdf')
    [void](Invoke-Page ($js + "await cloud(); await wait(3500); await key('e', 'KeyE', 2); await click(button('Editable markups')); await wait(2500); ok(app.doc.dirty, 'a file that cannot be written: the drawing does not count as handed over');"))
    Check ((Get-Asked) -match 'ask: That did not save') 'and Windows says so in words'
  } finally { $held.Close() }
  Check (-not (Test-Path (Join-Path $script:folder 'Exports')) -or -not @(Get-ChildItem (Join-Path $script:folder 'Exports') -Recurse -File).Count) 'nothing is left in the data folder'
  [void](Quit-Redline)
}

$checks['questions'] = {
  New-Data 'questions'
  [void](Start-Redline)
  Set-Answers @('OK', 'Cancel', '=Site stamp', '', 'OK')
  [void](Invoke-Page ($js + @'
await until(() => !home.hidden);
ok(confirm('Remove "E1 & E2.pdf"?') === true, 'confirm: OK');
ok(confirm('Remove it?') === false, 'confirm: Cancel');
ok(prompt('Words on the stamp:', 'AS BUILT') === 'Site stamp', 'prompt: a line filled in');
ok(prompt('This PDF needs a password:') === null, 'prompt: called off');
alert('Noted'); ok(true, 'alert: read');
'@))
  $q = Get-Asked
  Check ($q -match 'ask: Remove "E1 & E2\.pdf"\? \[OK\] \[Cancel\]' -and $q -match 'fill in: Words on the stamp: \[AS BUILT\]' -and $q -match 'ask: Noted \[OK\]') 'all of them were windows of the program'
  [void](Quit-Redline)
}

$checks['outside'] = {
  New-Data 'outside'
  [void](Start-Redline)
  [void](Invoke-Page ($js + @'
await until(() => !home.hidden); const here = location.href, keep = window.redline;
const link = async (href, target) => { const a = document.createElement('a'); a.href = href; if (target) a.target = target; a.textContent = 'a link'; a.style.cssText = 'position:fixed;left:20px;top:20px;z-index:999;background:#fff;width:80px;height:30px'; document.body.append(a); await click(a); await wait(250); a.remove(); };
window.open('https://one.example/a?b=1&c=2', '_blank', 'noopener,noreferrer'); await wait(300);
await link('https://two.example/', '_blank');
await link('http://three.example/');
await link('mailto:somebody@four.example?subject=E1');
await link('tel:+61000000');
await link('file:///C:/Windows/win.ini', '_blank');
await link('ms-settings:about', '_blank');
await link('javascript:void(0)');
await wait(300);
ok(location.href === here && window.redline === keep, 'the window still shows the app');
const f = document.createElement('iframe'); f.src = 'https://five.example/'; document.body.append(f); await wait(500);
let inside = ''; try { inside = f.contentWindow.location.href; } catch { inside = 'another site'; }
ok(inside === 'about:blank', `a frame does not get out (${inside})`); f.remove();
const g = document.createElement('iframe'); g.src = URL.createObjectURL(new Blob(['<p>made here</p>'], { type: 'text/html' })); document.body.append(g); await wait(500);
ok(g.contentDocument && g.contentDocument.body.textContent === 'made here', 'what the app itself makes does show in a frame'); g.remove();
ok(await fetch('https://six.example/x', { mode: 'no-cors' }).then(r => r.type === 'opaque' ? 'opaque' : r.status, () => 'stopped') !== 200, 'nothing is fetched from elsewhere');
const pic = src => new Promise(res => { const i = new Image(); i.onload = () => res(true); i.onerror = () => res(false); i.src = src; });
ok(!(await pic('https://seven.example/a.png')), 'no picture from elsewhere');
ok(await pic('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>') && await pic(URL.createObjectURL(await (await fetch('icons/icon-192.png')).blob())), 'data: and blob: pictures of the app work');
ok(await until(() => !navigator.userActivation.isActive, 8000), 'the last click is a while ago'); location.href = 'https://eight.example/'; await wait(500);
ok(location.href === here && window.redline === keep, 'nor can a script lead the window away');
'@))
  $q = @((Get-Asked) -split "`r`n" | Where-Object { $_ -like 'open outside:*' })
  Check ((($q[0..3]) -join ';') -eq 'open outside: https://one.example/a?b=1&c=2;open outside: https://two.example/;open outside: http://three.example/;open outside: mailto:somebody@four.example?subject=E1') "web and mail links go to the person's own programs: $($q -join '; ')"
  Check ($q.Count -eq 4) 'nothing else is started'
  Check ((Get-Asked) -match 'ask: Redline does not open this kind of link') 'a link of another kind gets a word instead of silence'
  Check ((Get-Log) -notmatch 'example') 'no address in the log'
  [void](Quit-Redline)
}

$checks['messages'] = {
  New-Data 'messages'
  [void](Start-Redline)
  [void](Invoke-Page ($js + @'
await until(() => !home.hidden);
const post = m => chrome.webview.postMessage(m), back = []; chrome.webview.addEventListener('message', e => back.push(e.data));
for (const m of ['ready', 7, null, [], {}, { type: 1 }, { type: ['kept'] }, { type: 'nothing' }, { type: 'kept' }, { type: 'kept', id: 'x', ok: 1 }, { type: 'kept', id: 1e99, ok: true }, { type: 'theme' }, { type: 'theme', choice: { a: 1 }, dark: 'yes', back: 'url(https://nine.example/)' },
  { type: 'theme', back: 'rgb(1,2,300)' }, { type: 'theme', back: 'x'.repeat(1e6) }, ...['open', 'read', 'list', 'start', 'run', 'delete', 'quit', 'files', 'save'].map(type => ({ type, path: 'C:\\Windows\\win.ini', files: ['C:\\Windows\\win.ini'], url: 'https://nine.example/' }))]) post(m);
await wait(600);
ok(!back.length, `whatever the page asks for, nothing comes back (${JSON.stringify(back).slice(0, 80)})`);
ok(!chrome.webview.hostObjects || !(await Promise.race([chrome.webview.hostObjects.anything.then(() => true, () => false), wait(500)])), 'and it has no other way in');
post({ type: 'theme', choice: 'auto', dark: false, back: getComputedStyle(document.body).backgroundColor });
'@))
  Check ((Get-Asked) -notmatch '(?m)^(ask|open outside|save as)') 'nothing was started or asked'
  Check ((Quit-Redline) -eq 0) 'the program goes on as before'
  Check ((Get-Log) -notmatch 'unexpected|fatal') 'and nothing went wrong inside'
}

$checks['keyboard'] = {
  New-Data 'keys'
  $a = New-Pdf 'keys\E601.pdf'
  [void](Start-Redline @($a))
  [void](Invoke-Page ($js + @'
await opened('E601.pdf'); window.mark = 1; window.came = [];
addEventListener('keydown', e => came.push((e.ctrlKey ? 'Ctrl+' : '') + (e.shiftKey ? 'Shift+' : '') + e.code), true);
let asked = 0; window.showSaveFilePicker = async () => { asked++; throw new DOMException('no', 'AbortError'); }; window.showOpenFilePicker = async () => { throw new DOMException('no', 'AbortError'); };
ok(true, 'listening for keys');
'@))
  $w = Get-Window; $all = [ordered]@{ 'F5' = @(0x74, $false, $false); 'Ctrl+KeyR' = @(0x52, $true, $false); 'Ctrl+KeyP' = @(0x50, $true, $false); 'Ctrl+KeyF' = @(0x46, $true, $false); 'Ctrl+KeyG' = @(0x47, $true, $false); 'Ctrl+KeyU' = @(0x55, $true, $false)
    'Ctrl+KeyW' = @(0x57, $true, $false); 'Ctrl+KeyJ' = @(0x4A, $true, $false); 'Ctrl+KeyH' = @(0x48, $true, $false); 'Ctrl+KeyN' = @(0x4E, $true, $false); 'Ctrl+KeyT' = @(0x54, $true, $false); 'F12' = @(0x7B, $false, $false); 'Ctrl+Shift+KeyI' = @(0x49, $true, $true); 'F7' = @(0x76, $false, $false); 'F3' = @(0x72, $false, $false); 'Ctrl+KeyS' = @(0x53, $true, $false) }
  foreach ($k in $all.Keys) { [void][Win]::Key($w, $all[$k][0], $all[$k][1], $all[$k][2]); Start-Sleep -Milliseconds 120 }
  Start-Sleep -Milliseconds 600
  [void](Invoke-Page ($js + @"
ok(window.mark === 1, 'no key of a browser loads the page again or leaves it');
const missing = '$($all.Keys -join ' ')'.split(' ').filter(k => !(window.came || []).includes(k)); ok(!missing.length, 'every one of them reaches the app' + (missing.length ? ', but not ' + missing.join(' ') : ''));
"@))
  Check (@([Win]::Of($script:main.Id)).Count -eq 1) 'and no window of a browser has come up'
  [void](Quit-Redline)
}

$checks['menu'] = {
  New-Data 'menu'
  [void](Start-Redline)
  [void](Invoke-Page ($js + @'
await until(() => !home.hidden);
const right = async el => { const r = el.getBoundingClientRect(); for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, x: r.x + r.width / 2, y: r.y + r.height / 2, button: 'right', clickCount: 1 }); await wait(300); };
await right(home.querySelector('h2') || home);
const f = document.createElement('textarea'); f.value = 'some words'; f.style.cssText = 'position:fixed;left:40px;top:40px;width:300px;height:90px;z-index:999'; document.body.append(f); await wait(100);
await click(f); for (const c of 'ab') await cdp('Input.dispatchKeyEvent', { type: 'keyDown', text: c, key: c, code: 'Key' + c.toUpperCase(), windowsVirtualKeyCode: c.toUpperCase().charCodeAt(0) }); f.select(); await right(f); f.remove(); ok(true, 'the right button on the page and in a field');
'@))
  $m = @((Get-Asked) -split "`r`n" | Where-Object { $_ -like 'menu:*' })
  Check ($m.Count -eq 1) 'a menu comes up in fields only'
  Check ($m[0] -match '^menu: Undo cut copy paste selectAll$') "with what is needed for typing ($($m[0]))"
  [void](Quit-Redline)
}

$checks['drop'] = {
  New-Data 'drop'
  $a = New-Pdf 'drop\E602.pdf'
  [void](Start-Redline)
  [void](Invoke-Page ($js + "const file = '$($a.Replace('\', '/'))';" + @'
await until(() => !home.hidden);
for (const type of ['dragEnter', 'dragOver', 'drop']) await cdp('Input.dispatchDragEvent', { type, x: 600, y: 500, data: { items: [], files: [file], dragOperationsMask: 1 } });
ok(await opened('E602.pdf'), 'a PDF dropped on the window opens'); ok(app.doc.handle, 'and can be written back to');
await cloud(); await key('s', 'KeyS', 2); ok(await said('Saved to E602.pdf'), 'which Ctrl+S does, without a question');
'@))
  Check ((Get-Asked) -notmatch '(?m)^(ask|save as)') 'no window of the program came up for it'
  [void](Quit-Redline)
}

$checks['permissions'] = {
  New-Data 'permissions'
  $was = $script:net; $script:net += ' --use-fake-device-for-media-stream'          # an invented camera: the real one stays off
  try {
    [void](Start-Redline)
    [void](Invoke-Page ($js + @'
await until(() => !home.hidden); await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
const media = o => navigator.mediaDevices.getUserMedia(o).then(s => { s.getTracks().forEach(t => t.stop()); return 'yes'; }, e => e.name);
ok(await media({ video: true }) === 'yes', 'the camera, without a question');
const mic = await media({ audio: true }); ok(mic === 'NotAllowedError', `not the microphone (${mic})`);
const clip = await navigator.clipboard.readText().then(() => 'yes', e => e.name); ok(clip === 'yes', `the clipboard, without a question (${clip})`);
const where = await new Promise(r => navigator.geolocation.getCurrentPosition(() => r('yes'), e => r(e.code), { timeout: 4000 })); ok(where === 1, `not where the PC is (${where})`);
const note = await Notification.requestPermission(); ok(note === 'denied', `no notifications (${note})`);
const fonts = await Promise.resolve(window.queryLocalFonts ? queryLocalFonts().then(f => f.length, e => e.name) : 'none'); ok(fonts === 'NotAllowedError' || fonts === 0 || fonts === 'none', `not the fonts of the PC (${fonts})`);
'@))
    Check ((Get-Asked) -notmatch '(?m)^ask') 'no window came up for any of it'
    [void](Quit-Redline)
  } finally { $script:net = $was }
}

$checks['kit'] = {
  New-Data 'kit'
  $kits = Join-Path $home_ 'kits'; New-Item -ItemType Directory -Force $kits | Out-Null
  $make = { param($name) [IO.File]::WriteAllText("$kits\built-in.redlinekit", ('{{"name":"Test set","symbols":[{{"name":"{0}","w":20,"h":20,"items":[{{"d":"M0 0L20 20","s":"#000000","w":1}}]}}]}}' -f $name)) }
  $see = "const names = async () => (await new Promise((y, n) => { const r = indexedDB.open('redline'); r.onsuccess = () => { const q = r.result.transaction('library').objectStore('library').getAll(); q.onsuccess = () => { r.result.close(); y(q.result); }; }; r.onerror = n; })).filter(e => e.builtIn).map(e => e.name).join(); await until(() => navigator.serviceWorker.controller);"
  try {
    & $make 'Downlight'
    [void](Start-Redline)
    [void](Invoke-Page ($js + $see + "ok(await until(async () => await names() === 'Downlight'), 'the symbols beside the program are in the tray');"))
    [void](Quit-Redline); [void](Start-Redline)
    [void](Invoke-Page ($js + $see + "await wait(800); ok(await names() === 'Downlight', 'and still there the next time');"))
    [void](Quit-Redline)
    & $make 'Batten'
    [void](Start-Redline)
    [void](Invoke-Page ($js + $see + "ok(await until(async () => await names() === 'Batten'), 'a newer set takes its place at the next start, though the app runs from its offline copy');"))
    [void](Quit-Redline)
  } finally { Remove-Item $kits -Recurse -Force }
}

# The app's own address, played on this PC: an app folder of any version behind it.
$script:live = $null; $say = Join-Path $Work 'live.txt'
function Start-Live([string]$folder) {
  $pfx = Join-Path $Work 'live.pfx'
  if (-not (Test-Path $pfx)) {
    $rsa = New-Object Security.Cryptography.RSACng 2048
    $r = New-Object Security.Cryptography.X509Certificates.CertificateRequest 'CN=abbasalawie-art.github.io', $rsa, ([Security.Cryptography.HashAlgorithmName]::SHA256), ([Security.Cryptography.RSASignaturePadding]::Pkcs1)
    $c = $r.CreateSelfSigned([DateTimeOffset]::Now.AddDays(-1), [DateTimeOffset]::Now.AddDays(2))
    [IO.File]::WriteAllBytes($pfx, $c.Export('Pfx', 'test'))
  }
  Stop-Live
  [IO.File]::WriteAllText($say, 'ok')
  $p = Get-FreePort
  $script:live = Start-Process node -ArgumentList @("`"$drive`"", '--live', "`"$folder`"", '--port', $p, '--pfx', "`"$pfx`"", '--say', "`"$say`"") -PassThru -WindowStyle Hidden
  [void]$started.Add($script:live)
  [void](Wait-For { try { (New-Object Net.Sockets.TcpClient '127.0.0.1', $p).Close(); $true } catch { $false } })
  $script:net = "--host-resolver-rules=`"MAP abbasalawie-art.github.io 127.0.0.1:$p, MAP * ~NOTFOUND`" --ignore-certificate-errors"
}
function Stop-Live { if ($script:live -and -not $script:live.HasExited) { $script:live.Kill(); [void]$script:live.WaitForExit(3000) }; $script:live = $null; $script:net = '--host-resolver-rules="MAP * ~NOTFOUND"' }
function Say-Live([string]$how) { [IO.File]::WriteAllText($say, $how) }
function New-Version([string]$name, [string]$version) {
  $f = Join-Path $Work "live-$name"; New-Item -ItemType Directory $f | Out-Null; Copy-Item "$home_\app" "$f\app" -Recurse
  $m = "$f\app\js\main.js"; [IO.File]::WriteAllText($m, ([IO.File]::ReadAllText($m) -replace "const VERSION = '[\d.]+'", "const VERSION = '$version'")); Update-List $f; "$f\app"
}

$checks['updates'] = {
  New-Data 'updates'
  $newer = New-Version 'newer' '9.9.9'
  try {
    # First with no connection, then with one, and a newer version at the address.
    [void](Start-Redline)
    [void](Invoke-Page ($js + "ok(await until(() => navigator.serviceWorker.controller), 'started with no connection'); ok(app.version !== '9.9.9', 'from the files beside the program: ' + app.version);"))
    [void](Quit-Redline)
    Start-Live $newer
    $a = New-Pdf 'updates\E501.pdf'
    [void](Start-Redline)
    Check ([bool](Wait-For { (Invoke-Page 'log("version " + (window.redline ? window.redline.version : "-"));' -Bare) -match '9\.9\.9' } 25000)) 'with a connection the newer version arrives by itself, as on the iPad'
    [void](Start-Second @($a))
    [void](Invoke-Page ($js + "ok(await opened('E501.pdf'), 'and opens files as before');"))
    [void](Quit-Redline)
    Check (@((Get-Log) -split "`n" | Where-Object { $_ -match 'using the files beside' }).Count -eq 1) 'the files beside the program played no part in it'
    Say-Live 'off'
    [void](Start-Redline)
    [void](Invoke-Page ($js + "ok(await opened('E501.pdf') && app.version === '9.9.9', 'the connection gone again: still the newer version');"))
    [void](Quit-Redline)
  } finally { Stop-Live }
}

$checks['older'] = {
  # The version of the app from before js/desktop.js is what the address has until 0.7 is published.
  New-Data 'older'
  $f = Join-Path $Work 'live-older'; New-Item -ItemType Directory $f | Out-Null
  Push-Location $root; try { & git archive --format=zip -o "$f\app.zip" 5475024 app } finally { Pop-Location }
  Expand-Archive "$f\app.zip" $f
  $a = New-Pdf 'older\E601.pdf'; $b = New-Pdf 'older\E602.pdf' 'test-2page.pdf'
  try {
    Start-Live "$f\app"
    [void](Start-Redline @($a))
    [void](Invoke-Page ($js + "ok(!('desktop' in app), 'the version at the address knows nothing of this program (' + app.version + ')'); ok(await opened('E601.pdf'), 'a file still opens'); await cloud(); await key('s', 'KeyS', 2); ok(await said('Saved to E601.pdf'), 'and is saved'); window.open('https://one.example/', '_blank', 'noopener'); await wait(300);"))
    Check ((Get-Asked) -match 'open outside: https://one\.example/') 'links go outside'
    [void](Start-Second @($b, (Join-Path $Work 'Gone.pdf')))
    [void](Invoke-Page ($js + "ok(await opened('E602.pdf'), 'a second start hands over its file'); ok(await until(() => !sheet.hidden && sheet.textContent.includes('Gone.pdf')), 'and names what did not open');"))
    $out = Join-Path $Work 'older.pdf'; Set-Answers $out
    [void](Invoke-Page ($js + "app.ui.closeSheet(); await cloud(); await key('e', 'KeyE', 2); await click(button('Editable markups')); await until(() => button('Download')); await click(button('Download')); ok(await said('Saved to older.pdf'), 'an export goes through the window of the program'); app.ui.closeSheet(); await cloud();"))
    Check ((Quit-Redline) -eq 0 -and (Test-Path $out)) 'it closes when asked'
    [void](Start-Redline)
    [void](Invoke-Page ($js + "ok(await opened('E602.pdf') && app.markups.length === 2, 'with the last change kept (' + app.markups.length + ')'); await until(() => !app.doc.handle, 3000); await cloud();"))
    Check ((Quit-Redline) -eq 0) 'closed'
    [void](Start-Redline)
    [void](Invoke-Page ($js + "ok(await opened('E602.pdf') && app.markups.length === 3, 'and so on after a restart, though the file is one the web engine keeps no link to (' + app.markups.length + ')'); app.saveNow = async () => { throw new Error('no'); };"))
    Check ((Quit-Redline) -eq 1) 'and asks when it could not be kept'
    Set-Answers 'Close anyway'; [void](Quit-Redline)
  } finally { Stop-Live }
}

$checks['trouble'] = {
  # Something answers at the address, but it is not the app.
  $a = New-Pdf 'trouble\E701.pdf'
  try {
    Start-Live "$home_\app"
    foreach ($how in 'login', '500', 'off') {
      New-Data "trouble-$how"; Say-Live $how
      [void](Start-Redline)
      [void](Invoke-Page ($js + "ok(await until(() => !home.hidden), 'the app is up though the address answers with: $how');"))
      [void](Quit-Redline)
    }
    Check ((Get-Asked) -notmatch '(?m)^(ask|open outside)') 'nobody was asked anything'
  } finally { Stop-Live }
  # A broken offline copy
  New-Data 'trouble-copy'
  [void](Start-Redline @($a))
  [void](Invoke-Page ($js + @'
await opened('E701.pdf'); await cloud(); await until(() => navigator.serviceWorker.controller); await app.saveNow();
const c = await caches.open((await caches.keys())[0]);
await c.put(new URL('js/main.js', location.href), new Response('throw new Error("broken")', { headers: { 'Content-Type': 'text/javascript' } })); ok(true, 'the offline copy is broken now');
'@))
  [void](Quit-Redline); [void](Start-Redline)
  [void](Invoke-Page ($js + "ok(await opened('E701.pdf') && app.markups.length === 1, 'a broken offline copy is made anew by itself, and the drawing is still there');"))
  [void](Quit-Redline)
}

$checks['crash'] = {
  New-Data 'crash'
  $a = New-Pdf 'crash\E801.pdf'
  [void](Start-Redline @($a))
  [void](Invoke-Page ($js + "await opened('E801.pdf'); await cloud(); await app.saveNow(); await until(() => navigator.serviceWorker.controller); ok(true, 'a drawing with a cloud');"))
  $kill = { param($type) $n = 0; Get-CimInstance Win32_Process -Filter "Name = 'msedgewebview2.exe'" | Where-Object { $_.CommandLine -like "*$($script:folder)*" -and ($(if ($type) { $_.CommandLine -like "*--type=$type*" } else { $_.CommandLine -notlike '*--type=*' })) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force; $n++ }; $n }
  Check ((& $kill 'renderer') -ge 1) 'the process of the page is stopped from outside'
  Start-Sleep -Milliseconds 800
  [void](Invoke-Page ($js + "ok(await opened('E801.pdf') && app.markups.length === 1, 'the page starts again by itself, with the drawing'); ok(await said('started again'), 'and says so');"))
  Check ((Get-Asked) -notmatch '(?m)^ask') 'the first time without a question'
  Set-Answers 'Start it again'
  Check ((& $kill 'renderer') -ge 1) 'and stopped once more'
  Check ([bool](Wait-For { (Get-Asked) -match 'ask: The page stopped working again' })) 'the second time it asks'
  [void](Invoke-Page ($js + "ok(await opened('E801.pdf'), 'and starts it again');"))
  Set-Answers 'Start it again'
  Check ((& $kill '') -eq 1) 'the whole web engine is stopped from outside'
  Start-Sleep -Milliseconds 1200
  [void](Invoke-Page ($js + "ok(await opened('E801.pdf') && app.markups.length === 1, 'that is mended as well');"))
  Check ((Quit-Redline) -eq 0) 'closed'
}

$checks['missing'] = {
  # No WebView2 on the PC
  New-Data 'no-webview'
  $empty = Join-Path $Work 'empty'; New-Item -ItemType Directory -Force $empty | Out-Null
  $p = Start-Redline @() @{ 'WEBVIEW2_BROWSER_EXECUTABLE_FOLDER' = $empty }
  Check ($p.WaitForExit(15000) -and $p.ExitCode -eq 2) 'no WebView2: it ends'
  Check ((Get-Asked) -match 'ask: Redline needs WebView2 / .*Install it, then start Redline again\. \[Get WebView2\] \[Close\]') 'and says what is missing and where it is from'
  # A data folder that cannot be made: there is a file of that name
  New-Data 'locked'
  $file = Join-Path $Work 'a-file'; [IO.File]::WriteAllText($file, 'x')
  $p = Start-Program @('--data', "$file\Redline") @{ 'REDLINE_TEST_DIR' = $script:folder }
  Check ($p.WaitForExit(15000) -and $p.ExitCode -eq 2 -and (Get-Asked) -match 'ask: Redline cannot start / .*does not let it write there') 'a data folder that cannot be written: said in words'
  # One of its own files gone
  Rename-Item "$home_\Microsoft.Web.WebView2.WinForms.dll" 'away.dll'
  try {
    $p = Start-Redline
    Check ($p.WaitForExit(15000) -and $p.ExitCode -eq 2 -and (Get-Asked) -match 'ask: .* / One of its own files is gone or damaged\. Run the setup of Redline again: your drawings stay\.') 'a file of the program gone: said in words'
  } finally { Rename-Item "$home_\away.dll" 'Microsoft.Web.WebView2.WinForms.dll' }
  # Neither a connection nor files beside it
  New-Data 'nothing'
  Rename-Item "$home_\app" 'app-away'
  try {
    $p = Start-Redline
    Check ($p.WaitForExit(20000) -and (Get-Asked) -match 'ask: Redline did not start / .*\[Try again\] \[Close\]') 'nothing to show at all: said in words'
  } finally { Rename-Item "$home_\app-away" 'app' }
  Check (-not (((Get-ChildItem $Work -Directory -Filter 'data-*' | ForEach-Object { Read-Text (Join-Path $_.FullName 'asked.log') }) -join "`n") -match '(\.cs\b|Exception|0x8)')) 'never a list of code'
}

$checks['shutdown'] = {
  New-Data 'shutdown'
  $a = New-Pdf 'shutdown\E901.pdf'
  [void](Start-Redline @($a))
  [void](Invoke-Page ($js + "await opened('E901.pdf'); await cloud(); ok(true, 'a change, just now');"))
  $w = Get-Window; $r = 0
  Check ([Win]::Ask($w, 0x11, 0, 12000, [ref]$r) -and $r -eq 1) 'Windows asks whether it may shut down: yes, once the change is kept'
  [void][Win]::PostMessage($w, 0x16, [IntPtr]1, [IntPtr]::Zero)
  Check ($script:main.WaitForExit(8000)) 'and the program ends with Windows'
  [void](Start-Redline)
  [void](Invoke-Page ($js + "ok(await opened('E901.pdf') && app.markups.length === 1, 'the change is there'); app.saveNow = () => new Promise(() => {});"))
  $t = [Diagnostics.Stopwatch]::StartNew(); $w = Get-Window
  Check ([Win]::Ask($w, 0x11, 0, 15000, [ref]$r) -and $r -eq 1 -and $t.Elapsed.TotalSeconds -lt 10) ("a page that does not answer holds Windows up for {0:n1} s and no longer" -f $t.Elapsed.TotalSeconds)
  [void][Win]::PostMessage($w, 0x16, [IntPtr]::Zero, [IntPtr]::Zero)
  Set-Answers 'Close anyway'
  Check ((Quit-Redline) -eq 0) 'if Windows then stays on after all, the program goes on as before'
}

$checks['place'] = {
  New-Data 'place'
  [void](Start-Redline); [void](Invoke-Page 'ok(true, "started");')
  $w = Get-Window; $was = [Win]::At($w)
  [void][Win]::SetWindowPos($w, [IntPtr]::Zero, $was.X + 40, $was.Y + 30, 900, 700, 0x14)
  [void](Quit-Redline); [void](Start-Redline); [void](Invoke-Page 'ok(true, "started again");')
  $now = [Win]::At((Get-Window))
  Check ($now.X -eq $was.X + 40 -and $now.Y -eq $was.Y + 30 -and $now.Width -eq 900 -and $now.Height -eq 700) "place and size are as they were left ($now)"
  [void](Quit-Redline)
  $kept = Join-Path $script:folder 'window.txt'
  [IO.File]::WriteAllLines($kept, @('place=60000,-9000,1000,700', 'maximised=1'))
  [void](Start-Redline); [void](Invoke-Page 'ok(true, "with a place on a screen that is gone");')
  $line = @((Get-Asked) -split "`r`n" | Where-Object { $_ -like 'window at*' })[-1]
  $on = $line -match 'X=(-?\d+),Y=(-?\d+),Width=(\d+),Height=(\d+)' -and [Windows.Forms.Screen]::PrimaryScreen.WorkingArea.Contains((New-Object Drawing.Rectangle ([int]$Matches[1]), ([int]$Matches[2]), ([int]$Matches[3]), ([int]$Matches[4])))
  Check $on "it is put back on the main screen ($line)"
  Check ($line -match 'maximised') 'and maximised, as it was'
  [void](Quit-Redline)
  Check ((Read-Text $kept) -match 'maximised=1') 'which it still is for the next time'
  [IO.File]::WriteAllText($kept, "place=x,,-1`r`n===`r`nlook=purple`r`n")
  [void](Start-Redline); [void](Invoke-Page 'ok(true, "a damaged window.txt does no harm");'); [void](Quit-Redline)
}

$checks['log'] = {
  New-Data 'log'
  $l = Join-Path $script:folder 'redline.log'
  [IO.File]::WriteAllText($l, (("an old line`r`n") * 90000))
  [void](Start-Redline); [void](Invoke-Page 'ok(true, "started with a log of more than 1 MB");'); [void](Quit-Redline)
  Check ((Get-Item $l).Length -lt 1MB -and (Get-Log) -match 'the app is up') ("the log stays under 1 MB ({0:n0} KB) and has the newest lines" -f ((Get-Item $l).Length / 1KB))
}

$checks['look'] = {
  New-Data 'look'
  [void](Start-Redline)
  [void](Invoke-Page ($js + "await until(() => !home.hidden); await wait(200); ok(true, 'Windows is light');"))
  Check (-not [Win]::DarkBar((Get-Window))) 'so is the title bar'
  Invoke-While ($js + "await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] }); await wait(400); ok(matchMedia('(prefers-color-scheme: dark)').matches, 'now the page is dark'); await shot('start-dark'); log('NOW'); await wait(1500);") {
    Check ([Win]::DarkBar((Get-Window))) 'the title bar follows the page'
  }
  Check ([bool](Wait-For { -not [Win]::DarkBar((Get-Window)) } 3000)) 'and goes back with it'
  [void](Quit-Redline)
  # What app.theme of version 0.7 will say: the person has chosen dark in the app, though Windows is light.
  [void](Start-Redline)
  [void](Invoke-Page ($js + "await until(() => !home.hidden); chrome.webview.postMessage({ type: 'theme', choice: 'dark', dark: true, back: 'rgb(28, 36, 34)' }); await wait(300); ok(true, 'dark is chosen in the app');"))
  Check ([Win]::DarkBar((Get-Window))) 'the title bar is dark'
  [void](Quit-Redline)
  [void](Start-Redline)
  $w = Get-Window
  Check ([Win]::DarkBar($w)) 'the next start is dark from the first moment'
  [void](Invoke-Page 'ok(true, "started");')
  [void](Quit-Redline)
}

# Not a check, and only when asked for by name: pictures of the window and of its questions, light and dark, to look at.
function Save-Picture([IntPtr]$w, [string]$name) { New-Item -ItemType Directory -Force $Pictures | Out-Null; [Win]::Picture($w, (Join-Path $Pictures "$name.png")); Write-Host "      $name.png" }
function Get-Question { Wait-For { $m = Get-Window; @([Win]::Of($script:main.Id) | Where-Object { $_ -ne $m -and [Win]::At($_).Width -gt 200 })[0] } 12000 }
function Close-Question([IntPtr]$w) { [void][Win]::PostMessage($w, 0x10, [IntPtr]::Zero, [IntPtr]::Zero); Start-Sleep -Milliseconds 300 }
$checks['pictures'] = {
  $a = New-Pdf 'pictures\E101 Level 1.pdf'
  foreach ($look in 'light', 'dark') {
    $show = @{ 'REDLINE_TEST' = 'windows'; 'REDLINE_TEST_LOOK' = $look }
    New-Data "pictures-$look"
    [void](Start-Redline @() $show)
    [void](Invoke-Page ($js + "await until(() => !home.hidden); await wait(900); ok(true, 'the start page, $look');"))
    Save-Picture (Get-Window) "window-start-$look"
    [void](Start-Second @($a))
    [void](Invoke-Page ($js + "await opened('E101 Level 1.pdf'); await cloud(); await wait(600); ok(true, 'a drawing');"))
    Save-Picture (Get-Window) "window-drawing-$look"
    foreach ($q in @(@('confirm', "confirm('Remove `\`"E101 Level 1.pdf`\`" from this device? Its markups go with it.')"), @('prompt', "prompt('Words on the stamp:', 'AS BUILT')"), @('alert', "alert('Noted.')"))) {
      Invoke-While "log('NOW'); await wait(400); $($q[1]); ok(true, '$($q[0]) answered');" { $w = Get-Question; if ($w) { Start-Sleep -Milliseconds 400; Save-Picture $w "$($q[0])-$look"; Close-Question $w } else { Check $false "no window for $($q[0])" } }
    }
    [void](Invoke-Page ($js + "app.saveNow = async () => false; ok(true, 'cannot save');"))
    $p = Start-Program @('--quit', '--data', $script:folder)
    $w = Get-Question; Start-Sleep -Milliseconds 400; Save-Picture $w "not-saved-$look"; Close-Question $w; [void]$p.WaitForExit(20000)
    [void](Invoke-Page ($js + "app.saveNow = async () => true; ok(true, 'can save again');")); [void](Quit-Redline)
    $empty = Join-Path $Work 'empty'; New-Item -ItemType Directory -Force $empty | Out-Null
    [void](Start-Redline @() ($show + @{ 'WEBVIEW2_BROWSER_EXECUTABLE_FOLDER' = $empty }))
    $w = Get-Question; Start-Sleep -Milliseconds 400; Save-Picture $w "no-webview-$look"; Close-Question $w; [void]$script:main.WaitForExit(8000)
    # A slow connection at the first start
    New-Data "pictures-slow-$look"
    try {
      Start-Live "$home_\app"; Say-Live 'slow'
      [void](Start-Redline @() $show); Start-Sleep -Milliseconds 4500
      Save-Picture (Get-Window) "slow-start-$look"
      Say-Live 'ok'; [void](Invoke-Page ($js + "ok(await until(() => !home.hidden, 20000), 'and then the app');")); [void](Quit-Redline)
    } finally { Stop-Live }
  }
}

# ---- run ------------------------------------------------------------------------------
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$clock = [Diagnostics.Stopwatch]::StartNew()
try {
  foreach ($k in @($checks.GetEnumerator() | ForEach-Object { $_.Key })) {
    if ($(if ($Only.Count) { $Only -notcontains $k } else { $k -eq 'pictures' })) { continue }
    Write-Host "`n== $k"
    try { & $checks[$k] } catch { $script:bad++; Write-Host "FAIL  $k stopped: $_ ($($_.InvocationInfo.ScriptLineNumber))" -ForegroundColor Red }
    if ($script:main -and -not $script:main.HasExited) { Set-Answers @('Close anyway', 'Close anyway'); if ((Quit-Redline) -ne 0) { try { $script:main.Kill() } catch { } } }
  }
} finally {
  foreach ($p in $started) { try { if (-not $p.HasExited) { $p.Kill(); Write-Host "stopped $($p.Id)" } } catch { } }
  if ($Drawings) { Remove-Tree $Drawings }
  if ($Work -like "*redline-desktop-test-*") { for ($i = 0; $i -lt 10; $i++) { Remove-Tree $Work; if (-not (Test-Path $Work)) { break }; Start-Sleep -Milliseconds 500 } }
}
Write-Host ("`n{0} ok, {1} FAILED, {2:n0} s" -f $script:good, $script:bad, $clock.Elapsed.TotalSeconds)
if (-not ($script:good + $script:bad)) { Write-Host "Nothing was checked. There are: $(@($checks.GetEnumerator() | ForEach-Object { $_.Key }) -join ', ')"; exit 2 }
exit $(if ($script:bad) { 1 } else { 0 })
