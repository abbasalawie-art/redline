# Drives the real Redline.exe, as desktop/build.ps1 makes it, through its debugging port:
#   powershell -NoProfile -ExecutionPolicy Bypass -File tests/desktop-test.ps1 [-Only offline,save] [-Pictures <folder>] [-Work <folder>] [-Program <folder>] [-Drawings <folder>] [-Far <a PDF>]
#
# Nothing here touches the person's own Redline, browser or files. The program runs from a copy, keeps its data in a folder of the test, opens its
# windows outside the visible screen, takes no focus and asks its questions in a file (desktop/Test.cs). The app's address is played by a small
# server on this PC, or there is no connection at all; the live site is never asked for anything. Only programs started here are stopped, by number.
#
# -Drawings: where the PDFs of the checks "save", "tabs", "two sheets" and "drawing set" go. The web engine keeps no link to a file under AppData, so Save after a restart can only be
# seen with a folder elsewhere; without one that part is left out, and says so.
# -Far: a PDF outside AppData, for the check "again". It is only read: the page is kept from writing. Without one the test drawing beside this script is
# taken, if that is outside AppData.
param([string[]]$Only = @(), [string]$Pictures = '', [string]$Work = '', [string]$Program = '', [string]$Drawings = '', [string]$Far = '')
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
  public static bool Key(IntPtr w, int key, bool ctrl, bool shift) { return Key(w, key, ctrl, shift, false); }
  public static bool Key(IntPtr w, int key, bool ctrl, bool shift, bool alt) {
    IntPtr page = IntPtr.Zero; StringBuilder s = new StringBuilder(100); uint p;
    EnumChildWindows(w, delegate(IntPtr c, IntPtr x) { GetClassName(c, s, 100); if (s.ToString() == "Chrome_WidgetWin_1") page = c; return true; }, IntPtr.Zero);
    if (page == IntPtr.Zero) return false;
    uint they = GetWindowThreadProcessId(page, out p), me = GetCurrentThreadId();
    if (!AttachThreadInput(me, they, true)) return false;
    try {
      SetFocus(page);
      byte[] was = new byte[256], now = new byte[256]; GetKeyboardState(was);
      if (ctrl) now[0x11] = now[0xA2] = 0x80; if (shift) now[0x10] = now[0xA0] = 0x80;
      if (alt) now[0x12] = now[0xA4] = 0x80;
      SetKeyboardState(now);
      // With Alt held, and for Alt and F10 on their own, Windows sends its "system" keys: they are what opens the menu of a window.
      bool system = alt || key == 0x12 || key == 0x79; long scan = 1 | (MapVirtualKey((uint)key, 0) << 16) | (alt ? 1L << 29 : 0);
      PostMessage(page, system ? 0x104 : 0x100, (IntPtr)key, (IntPtr)scan); System.Threading.Thread.Sleep(60);
      if (alt && key == 0x12) { now[0x12] = now[0xA4] = 0; SetKeyboardState(now); }
      PostMessage(page, system ? 0x105 : 0x101, (IntPtr)key, (IntPtr)(scan | 0xC0000000L)); System.Threading.Thread.Sleep(40);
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

$script:port = 0; $script:from = $Work
$script:net = '--host-resolver-rules="MAP * ~NOTFOUND"'
function Start-Program([string[]]$arguments, [hashtable]$more = @{}) {
  $i = New-Object Diagnostics.ProcessStartInfo $exe
  $i.Arguments = ($arguments | ForEach-Object { if ($_ -match '[\s"]') { "`"$_`"" } else { $_ } }) -join ' '
  $i.UseShellExecute = $false
  $i.WorkingDirectory = $script:from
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
function Close-Window { [void][Win]::PostMessage((Get-Window), 0x10, [IntPtr]::Zero, [IntPtr]::Zero) }          # as the cross, Alt+F4 and the taskbar do
<# Stop the web engine of this test's Redline from outside: the process of the page, or the whole of it. Gives how many were stopped. #>
function Stop-Engine([string]$type) {
  $n = 0
  Get-CimInstance Win32_Process -Filter "Name = 'msedgewebview2.exe'" | Where-Object { $_.CommandLine -like "*$($script:folder)*" -and ($(if ($type) { $_.CommandLine -like "*--type=$type*" } else { $_.CommandLine -notlike '*--type=*' })) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force; $n++ }
  $n
}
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
const asks = words => until(() => !sheet.hidden && /^\s*Save before closing\?/.test(sheet.innerText) && sheet.innerText.includes(words), 6000), later = words => { const b = button(words); setTimeout(() => b.click(), 400); };          // later: the program ends with it, and this script should be over by then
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
  Check ([bool](Wait-For { [Win]::Text((Get-Window)) -eq 'E101 Level 1.pdf - Redline' })) 'the title of the window, and so the taskbar, says which drawing is open'
  [void](Invoke-Page ($js + "ok(await opened('E101 Level 1.pdf'), 'a PDF on the command line opens'); ok(app.doc.handle && await app.doc.handle.queryPermission({ mode: 'readwrite' }) === 'granted', 'and may be written to');"))
  Check ((Start-Second @('pdfs\E102.pdf')) -eq 0) 'a second start hands its file over and ends'
  [void](Invoke-Page ($js + "ok(await opened('E102.pdf'), 'the file is open in the first window, though its path was a short one');"))
  Check ((Get-Asked) -match 'to the front') 'the first window comes to the front'
  Check ((Start-Second @($broken, $a, $text, (Join-Path $Work 'pdfs\Gone.pdf'))) -eq 0) 'a start with four files, one of them good'
  [void](Invoke-Page ($js + @'
ok(await until(() => !sheet.hidden && /3 files would not open/.test(sheet.textContent), 15000), `one message for all that did not open: ${sheet.textContent.replace(/\s+/g, ' ')}`);
ok(sheet.textContent.includes('Broken.pdf (damaged, not a PDF, or locked with a password)') && sheet.textContent.includes('notes.txt (not a PDF)') && sheet.textContent.includes('Gone.pdf (moved, renamed or deleted)'), 'it names each of them, with the reason');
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

$checks['reasons'] = {
  New-Data 'reasons'
  $a = New-Pdf 'reasons\E104.pdf'; $held = New-Pdf 'reasons\Held.pdf'
  $deep = "$Work\pdfs\reasons\$('d' * 120)\$('e' * 120)"; & cmd /c "mkdir `"\\?\$deep`" & copy `"$a`" `"\\?\$deep\Deep.pdf`" >nul"
  # An address that is set aside for examples: nothing ever answers there
  $away = '\\192.0.2.55\share\Away.pdf'
  $t = [Diagnostics.Stopwatch]::StartNew()
  [void](Start-Redline @($away, $a))
  Check ([bool](Wait-For { @([Win]::Of($script:main.Id)).Count } 5000)) ("a PDF on a server that does not answer: the window is there after {0:n1} s" -f $t.Elapsed.TotalSeconds)
  [void](Invoke-Page ($js + "ok(await until(() => !sheet.hidden && /its server does not answer/.test(sheet.textContent), 15000), 'and says so: ' + sheet.textContent.replace(/\s+/g, ' ')); ok(await opened('E104.pdf'), 'the other file is open'); app.ui.closeSheet(); window.slowest = 0; let last = performance.now(); setInterval(() => { slowest = Math.max(slowest, performance.now() - last); last = performance.now(); }, 50);"))
  Check ($t.Elapsed.TotalSeconds -lt 12) ("all that within {0:n1} s" -f $t.Elapsed.TotalSeconds)
  $lock = [IO.File]::Open($held, 'Open', 'ReadWrite', 'None')
  try {
    $t = [Diagnostics.Stopwatch]::StartNew(); $w = Get-Window
    Check ((Start-Second @($away, $held, "$deep\Deep.pdf")) -eq 0 -and $t.Elapsed.TotalSeconds -lt 4) ("a second start with one is done in {0:n1} s" -f $t.Elapsed.TotalSeconds)
    $r = 0; $free = $true; while ($t.Elapsed.TotalSeconds -lt 5) { if (-not [Win]::Ask($w, 0, 0, 500, [ref]$r)) { $free = $false }; Start-Sleep -Milliseconds 50 }
    Check $free 'and the window answers all the while'
    [void](Invoke-Page ($js + @'
ok(await until(() => !sheet.hidden && /3 files would not open/.test(sheet.textContent), 15000), `each is named once, with its reason: ${sheet.textContent.replace(/\s+/g, ' ')}`);
for (const [n, why] of [['Away.pdf', 'its server does not answer'], ['Held.pdf', 'another program has it open'], ['Deep.pdf', 'its path has more than 259 letters']]) ok(sheet.textContent.includes(`${n} (${why}`), `${n}: ${why}`);
'@))
  } finally { $lock.Close(); Remove-Tree "$Work\pdfs\reasons\$('d' * 120)" }
  [void](Quit-Redline)
  # The folder a start comes from is the person's: it can be renamed while Redline runs
  $job = New-Pdf 'job\E105.pdf'; $script:from = Split-Path $job
  try { [void](Start-Redline @('E105.pdf')) } finally { $script:from = $Work }
  [void](Invoke-Page ($js + "ok(await opened('E105.pdf'), 'started in the folder of a PDF');"))
  [void](Start-Second @($a)); [void](Invoke-Page ($js + "ok(await opened('E104.pdf'), 'with another drawing open by now');"))
  $moved = $true; try { Rename-Item (Split-Path $job) 'job renamed' -ErrorAction Stop } catch { $moved = $false }
  Check $moved 'that folder can be renamed'
  [void](Quit-Redline)
}

$checks['choose'] = {
  New-Data 'choose'
  $a = New-Pdf 'choose\E202.pdf'; $new = Join-Path $Work 'pdfs\choose\E202 marked.pdf'
  [void](Start-Redline)
  $own = Invoke-Page ($js + "await until(() => !home.hidden); ok(![window.showOpenFilePicker, window.showSaveFilePicker].some(f => /native code/.test(Function.prototype.toString.call(f))), 'Open and Save as are windows of the program, not of the engine');")
  if ($own -match 'FAIL') { [void](Quit-Redline); return }              # they would come up in front of the person
  Set-Answers @('', $a, '', $new)
  [void](Invoke-Page ($js + @'
await app.files.openPicker(); ok(!app.doc && sheet.hidden, 'Open, called off: nothing happens');
await app.files.openPicker(); ok(await opened('E202.pdf'), 'a PDF chosen there opens'); await cloud();
await app.files.save({ as: true }); ok(app.doc.name === 'E202.pdf' && sheet.hidden && toast.hidden, 'Save as, called off: nothing happens');
await app.files.save({ as: true }); ok(await said('Saved to E202 marked.pdf') && app.doc.name === 'E202 marked.pdf', 'Save as into a new file');
await cloud(); await key('s', 'KeyS', 2); ok(await until(() => !app.doc.dirty) && await app.files.idle() === undefined, 'and from there on Ctrl+S saves into that one');
'@))
  Check ((Read-Text $new).StartsWith('%PDF') -and (Get-Item $a).Length -eq (Get-Item (Join-Path $tests 'test-a1.pdf')).Length) 'the new file is there, the first is as it was'
  $q = Get-Asked
  Check ($q -match '(?m)^open: PDFs from ' -and $q -match '(?m)^save as: E202\.pdf in .*\\choose\r?$') "with the drawing's name, in the folder it came from"
  Check ([Win]::Text((Get-Window)) -eq 'E202 marked.pdf - Redline') 'the title of the window goes along'
  [void](Quit-Redline)
}

$checks['meanwhile'] = {
  # Another program saves the file while Redline is building the PDF, which takes seconds for a large one
  New-Data 'meanwhile'
  $a = New-Pdf 'meanwhile\E203.pdf'
  [void](Start-Redline @($a))
  Invoke-While ($js + "await opened('E203.pdf'); await cloud(); const b = app.buildPdf; app.buildPdf = async o => { const r = await b(o); log('NOW'); await wait(1500); return r; }; await key('s', 'KeyS', 2); ok(await until(() => !sheet.hidden && /has changed since you opened it/.test(sheet.textContent), 6000), 'a file changed while Save is building the PDF is noticed'); await key('Escape', 'Escape', 0, 27); await app.files.idle();") {
    [IO.File]::AppendAllText($a, "`n% changed by somebody else`n")
  }
  Check ((Read-Text $a) -match 'changed by somebody else') 'and not written over'
  [void](Quit-Redline)
}

$checks['locked'] = {
  New-Data 'locked file'
  $a = New-Pdf 'locked\E120.pdf' 'test-a1-secured.pdf'; $was = (Get-FileHash $a).Hash
  [void](Start-Redline @($a))
  [void](Invoke-Page ($js + @'
await opened('E120.pdf'); app.ui.closeSheet(); await cloud(); await key('s', 'KeyS', 2);
ok(await until(() => !sheet.hidden && /takes the protection off/.test(sheet.textContent), 5000), `Ctrl+S over a protected PDF asks first: ${sheet.textContent.replace(/\s+/g, ' ')}`); await shot('protected');
await key('Escape', 'Escape', 0, 27); await app.files.idle(); ok(app.doc.dirty, 'called off: not saved');
'@))
  Check ((Get-FileHash $a).Hash -eq $was) 'and the file is as it was'
  [void](Invoke-Page ($js + "await key('s', 'KeyS', 2); await until(() => button('Save without protection')); await click(button('Save without protection')); ok(await said('Saved to E120.pdf'), 'told to, it saves'); await cloud(); await key('s', 'KeyS', 2); await until(() => !app.doc.dirty); await app.files.idle(); ok(sheet.hidden && !app.doc.dirty, 'the next time there is nothing to ask');"))
  Check ((Get-FileHash $a).Hash -ne $was) 'the file is written'
  [void](Quit-Redline)
}

$checks['again'] = {
  # A PDF that was dropped on the window, the next day. The web engine keeps links only to files outside AppData, so this one is a drawing of the tests in
  # its own place. It is read, never written: the page has nothing to write with.
  if (-not $Far) { $Far = Join-Path $tests 'test-a1.pdf' }
  if ($Far -like "$env:LOCALAPPDATA\*" -or -not (Test-Path $Far)) { Write-Host '      left out: needs a PDF outside AppData (-Far). It is only read'; return }
  $name = Split-Path $Far -Leaf; $was = (Get-FileHash $Far).Hash
  $never = "FileSystemFileHandle.prototype.createWritable = async () => { throw new Error('never'); }; const may = async () => { let r = null; addEventListener('keydown', () => { r = app.doc.handle.requestPermission({ mode: 'readwrite' }).catch(e => e.name); }, { once: true, capture: true }); await key('F8', 'F8', 0, 0x77); return r; };"
  New-Data 'again'
  [void](Start-Redline)
  [void](Invoke-Page ($js + $never + "const file = '$($Far.Replace('\', '/'))';" + @'
await until(() => !home.hidden);
for (const type of ['dragEnter', 'dragOver', 'drop']) await cdp('Input.dispatchDragEvent', { type, x: 600, y: 500, data: { items: [], files: [file], dragOperationsMask: 1 } });
await until(() => app.doc && app.doc.handle); app.ui.closeSheet(); ok(await may() === 'granted', 'a PDF dropped on the window may be written to'); await app.saveNow();
'@))
  [void](Quit-Redline); [void](Start-Redline)
  [void](Invoke-Page ($js + $never + "await until(() => app.doc && app.doc.name === '$name'); await wait(500); ok(app.doc.handle, 'after a restart its file is still known'); const r = await may(); ok(r === 'granted', 'and the first press of a key gets leave to write (' + r + ')');"))
  [void](Quit-Redline)
  Check ((Get-FileHash $Far).Hash -eq $was) 'the PDF itself was only read'
}

$checks['words'] = {
  # Things that belong to a browser or an iPad
  New-Data 'words'
  $a = New-Pdf 'words\E106.pdf'
  [void](Start-Redline @($a))
  [void](Invoke-Page ($js + @'
await opened('E106.pdf'); await key('F1', 'F1', 0, 0x70);
ok(await until(() => !sheet.hidden && /Keyboard shortcuts/.test(sheet.textContent)) && !/browser/i.test(sheet.textContent), 'the list of keys does not speak of a browser'); app.ui.closeSheet();
const st = stage.getBoundingClientRect(), wheel = async (deltaY, modifiers) => { const was = app.viewer.view.scale; await cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: st.x + 400, y: st.y + 300, deltaX: 0, deltaY, modifiers }); await until(() => app.viewer.view.scale !== was, 2000); await wait(150); return app.viewer.view.scale / was; };
const plain = await wheel(-100, 0), ctrl = await wheel(-100, 2), pinch = await wheel(-5, 2);
ok(Math.abs(plain - ctrl) < 0.02 && ctrl > 1.1 && ctrl < 1.4, `one notch of the wheel zooms the same with Ctrl held (${ctrl.toFixed(2)} and ${plain.toFixed(2)})`); ok(pinch > 1.04 && pinch < 1.1, `a pinch is as it was (${pinch.toFixed(3)})`);
await key('n', 'KeyN'); for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, x: st.x + 300, y: st.y + 300, button: 'left', clickCount: 1 });
ok(await until(() => !sheet.hidden && /Photo/i.test(sheet.textContent)) && !/Take photo/.test(sheet.textContent), 'a pin takes a photo from a file; the camera is for the iPad'); await shot('pin'); app.ui.closeSheet();
const L = await import(new URL('vendor/pdf-lib/pdf-lib.esm.min.js', location.href)), d = await L.PDFDocument.create(), p = d.addPage([600, 400]);
p.node.set(L.PDFName.of('Annots'), d.context.obj([d.context.register(d.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [50, 50, 200, 90], Border: [0, 0, 0], A: { S: 'URI', URI: L.PDFString.of('tel:+61200000000') } }))]));
await app.openBytes('Phone.pdf', await d.save()); await until(() => app.links.list().length); app.links.tap(app.links.list()[0].id);
ok(await until(() => !sheet.hidden && sheet.textContent.includes('+61200000000')) && button('Copy the number') && !button('Open'), `a phone number can be copied; nothing is offered that the program then refuses (${sheet.textContent.replace(/\s+/g, ' ')})`); app.ui.closeSheet();
'@))
  [void](Quit-Redline)
}

$checks['other programs'] = {
  # Any program of this user can reach the pipe between two starts, or take its name first.
  New-Data 'pipes'
  $a = New-Pdf 'pipes\E107.pdf'; $b = New-Pdf 'pipes\E108.pdf' 'test-2page.pdf'
  $before = @([IO.Directory]::GetFiles('\\.\pipe\')); [void](Start-Redline)
  [void](Invoke-Page ($js + "ok(await until(() => !home.hidden), 'started');"))
  $name = @([IO.Directory]::GetFiles('\\.\pipe\') | Where-Object { $before -notcontains $_ -and $_ -match 'Redline' })[0] -replace '^.*\\', ''
  $silent = @(); try { for ($i = 0; $i -lt 16; $i++) { $c = New-Object IO.Pipes.NamedPipeClientStream '.', $name, 'InOut'; $c.Connect(1000); $silent += $c } } catch { }
  Check ($silent.Count -ge 15) "$($silent.Count) connections that say nothing"
  $t = [Diagnostics.Stopwatch]::StartNew()
  Check ((Start-Second @($a)) -eq 0) ("a start still hands over its file ({0:n1} s)" -f $t.Elapsed.TotalSeconds)
  [void](Invoke-Page ($js + "ok(await opened('E107.pdf'), 'which opens');"))
  $silent | ForEach-Object { $_.Dispose() }
  Check (@((Get-Log) -split "`n" | Where-Object { $_ -match 'listening for other starts' }).Count -le 1) 'the log is not filled with it'
  [void](Quit-Redline)
  # The name is taken before Redline starts
  $thief = New-Object IO.Pipes.NamedPipeServerStream $name, 'InOut', 16, 'Byte', 'Asynchronous'
  try {
    $came = $thief.BeginWaitForConnection($null, $null)
    [void](Start-Redline)
    [void](Invoke-Page ($js + "ok(await opened('E107.pdf'), 'started');"))
    Check ((Start-Second @($b)) -eq 1 -and (Get-Asked) -match 'ask: Your files were not opened / Another program answers in the place of Redline') 'another program has the name of the pipe: a second start says so'
    $heard = ''; if ($came.IsCompleted) { $thief.EndWaitForConnection($came); $buf = New-Object byte[] 4096; $r = $thief.BeginRead($buf, 0, 4096, $null, $null); if ($r.AsyncWaitHandle.WaitOne(2000)) { $heard = [Text.Encoding]::UTF8.GetString($buf, 0, $thief.EndRead($r)) } }
    Check ($came.IsCompleted -and $heard -notmatch 'E108') "and the other program is not told which ($($heard.Length) letters)"
  } finally { $thief.Dispose() }
  [void](Quit-Redline)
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
await key('s', 'KeyS', 2); await wait(600); ok(true, 'Ctrl+S for a drawing whose file is not known any more');
'@))
    Check ((Get-Asked) -match '(?m)^save as: E201\.pdf in .*\\mail\r?$') 'Save asks where, in the folder the last PDF came from'
    [void](Quit-Redline)
  }
}

$checks['tabs'] = {
  # Several drawings open in the program: the title of the window, each Save into its own file, and closing with work in a tab that is not in view.
  New-Data 'tabs'
  $in = if ($Drawings) { $Drawings } else { "$Work\pdfs\tabs" }
  $a = New-Pdf 'E211 Power.pdf' 'test-a1.pdf' $in; $b = New-Pdf 'E212 Lighting.pdf' 'test-2page.pdf' $in; $c = New-Pdf 'E213 Data.pdf' 'test-a1.pdf' $in
  $sum = { "$((Get-FileHash $a).Hash) $((Get-FileHash $b).Hash) $((Get-FileHash $c).Hash)" -split ' ' }
  $tabs = "const tabs = () => app.tabs.list.map(t => (t.current ? '>' : '') + t.name.slice(0, 4) + (t.dirty ? '*' : '')).join(' ');"
  $press = { param([int]$k, [bool]$ctrl, [bool]$shift) [void][Win]::Key((Get-Window), $k, $ctrl, $shift) }
  $named = { param([string]$n) [bool](Wait-For { [Win]::Text((Get-Window)) -eq "$n - Redline" }) }
  [void](Start-Redline @($a)); [void](Invoke-Page ($js + $tabs + "ok(await opened('E211 Power.pdf') && tabs() === '>E211', 'one drawing, one tab (' + tabs() + ')'); await cloud();"))
  Check ((Start-Second @($b)) -eq 0) 'a second PDF comes by Open with while the first is being worked on'
  [void](Invoke-Page ($js + $tabs + "ok(await opened('E212 Lighting.pdf') && tabs() === 'E211* >E212', 'it gets a tab of its own, and the first stays, with its change (' + tabs() + ')');"))
  Check (& $named 'E212 Lighting.pdf') 'the window is called after the one in view'
  $was = & $sum
  & $press 0x09 $true $false
  Check (& $named 'E211 Power.pdf') 'Ctrl+Tab goes on to the next drawing, and so does the title of the window'
  [void](Invoke-Page ($js + $tabs + "ok(await opened('E211 Power.pdf') && app.markups.length === 1, 'with its cloud (' + tabs() + ')'); await cloud();"))
  & $press 0x53 $true $false
  [void](Invoke-Page ($js + $tabs + "ok(await said('Saved to E211 Power.pdf') && await until(() => tabs() === '>E211 E212'), 'Ctrl+S saves the one in view (' + tabs() + ')');"))
  $now = & $sum; Check ($now[0] -ne $was[0] -and $now[1] -eq $was[1]) 'into its own file; the other file is as it was'
  & $press 0x09 $true $true
  Check (& $named 'E212 Lighting.pdf') 'Ctrl+Shift+Tab goes back'
  [void](Invoke-Page ($js + "await opened('E212 Lighting.pdf'); await cloud();")); & $press 0x53 $true $false
  [void](Invoke-Page ($js + $tabs + "ok(await said('Saved to E212 Lighting.pdf') && !app.doc.dirty, 'Ctrl+S there');"))
  $then = & $sum; Check ($then[0] -eq $now[0] -and $then[1] -ne $now[1]) 'saves into that file only'
  # A change in one, the next one in view, and the cross at once
  [void](Invoke-Page ($js + $tabs + "await cloud(); app.tabs.next(-1); ok(await opened('E211 Power.pdf') && tabs() === '>E211 E212*', 'a change in one, and then the other is in view (' + tabs() + ')');"))
  Close-Window
  [void](Invoke-Page ($js + "ok(await asks('E212 Lighting.pdf does not have the last markups yet'), 'the cross asks about the one whose file does not have it (' + sheet.innerText.replace(/\s+/g, ' ') + ')'); later('Close without saving');"))
  Check ($script:main.WaitForExit(10000) -and (Get-Asked) -notmatch '(?m)^ask') 'closed without saving; all of it could be kept, so nothing else is asked'
  [void](Start-Redline)
  [void](Invoke-Page ($js + $tabs + "ok(await opened('E211 Power.pdf') && await until(() => tabs() === '>E211 E212*'), 'both tabs are back, and the dot says which has changes that are not in its file (' + tabs() + ')');"))
  if ($Drawings) { Close-Window; [void](Invoke-Page ($js + "ok(await asks('E212 Lighting.pdf does not have the last markups yet'), 'the cross knows it too, though that one has not been in view since the start'); await click(button('Go back')); ok(await until(() => sheet.hidden), 'Go back');")) }
  & $press 0x09 $true $false
  [void](Invoke-Page ($js + $tabs + "ok(await opened('E212 Lighting.pdf') && app.markups.length === 2, 'nothing is lost in the one that was not in view (' + app.markups.length + ')');"))
  if ($Drawings) {
    & $press 0x53 $true $false
    [void](Invoke-Page ($js + "ok(await said('Saved to E212 Lighting.pdf') && !app.doc.dirty, 'after a restart Ctrl+S still knows the file of that tab');"))
    $last = & $sum; Check ($last[0] -eq $then[0] -and $last[1] -ne $then[1] -and (Get-Asked) -notmatch '(?m)^save as') 'and writes into that one only'
  }
  # Work in a tab that is not in view cannot be stored: the program has to say so
  [void](Invoke-Page ($js + $tabs + "const put = IDBObjectStore.prototype.put, id = app.doc.id; window.storeAgain = () => { IDBObjectStore.prototype.put = put; }; IDBObjectStore.prototype.put = function (v, k) { if (v && v.id === id) throw new DOMException('full', 'QuotaExceededError'); return put.call(this, v, k); }; await cloud(); await app.tabs.next(-1); ok(await opened('E211 Power.pdf') && tabs() === '>E211 E212*', 'a change that finds no room, and then another drawing in view (' + tabs() + ')');"))
  Check ((Quit-Redline) -eq 1 -and (Get-Asked) -match 'ask: Redline could not save your last change') 'closing asks first, though that drawing is not in view'
  [void](Invoke-Page ($js + $tabs + "storeAgain(); app.ui.closeSheet(); ok(await app.saveNow() === true, 'with room again it is stored');"))
  # Ctrl+W is for the drawing, not for the program
  & $press 0x57 $true $false
  Check (& $named 'E212 Lighting.pdf') 'Ctrl+W closes the drawing and shows the next one'
  & $press 0x57 $true $false
  Check ([bool](Wait-For { [Win]::Text((Get-Window)) -eq 'Redline' })) 'with the last one the start page comes, and the program stays'
  # Several at once
  Check ((Start-Second @($a, $b, $c)) -eq 0) 'three files at once by Open with'
  [void](Invoke-Page ($js + $tabs + "ok(await until(() => tabs().replace(/\*/g, '') === 'E211 E212 >E213', 15000), 'three tabs, the last in view (' + tabs() + ')'); await wait(300); await app.tabs.next(-1); await opened('E212 Lighting.pdf'); ok(app.markups.length === 3, 'each with what was on it (' + app.markups.length + ')');"))
  Check ((Quit-Redline) -eq 0) 'closed'
}

$checks['two sheets'] = {
  # Two sheets side by side in the program: its keys, a drawing in each half, and the same two again after a restart.
  New-Data 'two'
  $in = if ($Drawings) { $Drawings } else { "$Work\pdfs\two" }
  $a = New-Pdf 'E221 Power.pdf' 'test-a1.pdf' $in; $b = New-Pdf 'E222 Lighting.pdf' 'test-2page.pdf' $in
  $say = "const halves = () => app.views.map((v, i) => (app.view === v ? '>' : '') + v.doc.name.slice(0, 4) + ' ' + (v.page + 1)).join(' | '), calm = () => until(() => !stage.querySelector('#layer.loading') && !app.work.on, 15000);"
  $press = { param([int]$k, [bool]$ctrl, [bool]$shift) [void][Win]::Key((Get-Window), $k, $ctrl, $shift) }
  [void](Start-Redline @($a)); [void](Invoke-Page ($js + $say + "ok(await opened('E221 Power.pdf') && !app.split.on, 'one drawing, one sheet'); await cloud(); window.large = devicePixelRatio;"))
  & $press 0x32 $true $false
  [void](Invoke-Page ($js + $say + "ok(await until(() => app.split.on && app.views.length === 2) && await calm(), 'Ctrl+2: two sheets side by side (' + halves() + ')'); ok(window.large === devicePixelRatio && visualViewport.scale === 1, 'and the page is not made larger or smaller');"))
  [void](Invoke-Page 'window.act = app.split.act; ok(true, "one of the two is in hand");'); & $press 0x31 $true $false
  [void](Invoke-Page ($js + $say + "ok(await until(() => app.split.act !== act), 'Ctrl+1: the other side is in hand (' + halves() + ')');")); & $press 0x31 $true $false
  [void](Invoke-Page ($js + $say + "ok(await until(() => app.split.act === act), 'and once more: back again');")); & $press 0x32 $true $true
  [void](Invoke-Page ($js + $say + "ok(await until(() => !app.split.on), 'Ctrl+Shift+2: one sheet again'); ok(app.doc.name === 'E221 Power.pdf' && app.markups.length === 1, 'with its cloud');"))
  Check ((Start-Second @($b)) -eq 0) 'another PDF by Open with'
  [void](Invoke-Page ($js + $say + "ok(await opened('E222 Lighting.pdf'), 'it is in view');")); & $press 0x32 $true $false
  [void](Invoke-Page ($js + $say + @'
ok(await until(() => app.split.on && app.views.length === 2) && await calm(), `Ctrl+2 there (${halves()})`);
const first = app.tabs.list.find(t => t.name === 'E221 Power.pdf'); await app.split.beside({ id: first.id, page: 0 }); await calm();
ok(await until(() => new Set(app.views.map(v => v.doc.name)).size === 2), `a drawing in each half (${halves()})`);
await app.split.to(app.views.find(v => v.doc.name === 'E222 Lighting.pdf').doc); await wait(200); await app.goPage(1); await calm();
ok(/>E222 2/.test(halves()), `the second sheet there (${halves()})`); window.was = halves(); await shot('two-sheets');
'@))
  Check ([bool](Wait-For { [Win]::Text((Get-Window)) -eq 'E222 Lighting.pdf - Redline' })) 'the title of the window is that of the half in hand'
  $before = (Invoke-Page ($js + $say + "log('halves ' + halves()); ok(await app.saveNow() !== false, 'kept');")) -split "`n" | Where-Object { $_ -match '^halves ' }
  Check ((Quit-Redline) -eq 0) 'closed'
  [void](Start-Redline)
  $after = (Invoke-Page ($js + $say + "ok(await until(() => app.split.on && app.views.length === 2, 20000) && await calm(), 'after a restart there are two again'); log('halves ' + halves()); await shot('two-sheets-again');")) -split "`n" | Where-Object { $_ -match '^halves ' }
  Check ($before -and "$before" -eq "$after") "the same two, on the same sheets, with the same one in hand ($after)"
  Check ([bool](Wait-For { [Win]::Text((Get-Window)) -eq 'E222 Lighting.pdf - Redline' })) 'and the title of the window with it'
  if ($Drawings) {
    $sum = { "$((Get-FileHash $a).Hash) $((Get-FileHash $b).Hash)" -split ' ' }; $was = & $sum
    [void](Invoke-Page ($js + "await cloud();")); & $press 0x53 $true $false
    [void](Invoke-Page ($js + "ok(await said('Saved to E222 Lighting.pdf'), 'Ctrl+S in the half in hand');"))
    $now = & $sum; Check ($now[0] -eq $was[0] -and $now[1] -ne $was[1] -and (Get-Asked) -notmatch '(?m)^save as') 'writes into the file of that half only, with no question'
  } else { Write-Host '      left out: Save after a restart needs a folder for drawings outside AppData (-Drawings)' }
  & $press 0x31 $true $false
  [void](Invoke-Page ($js + "ok(await opened('E221 Power.pdf') && app.markups.length === 1, 'Ctrl+1: the other one, with its cloud');")); & $press 0x31 $true $false
  [void](Invoke-Page ($js + "ok(await opened('E222 Lighting.pdf'), 'and back');")); & $press 0x32 $true $true
  [void](Invoke-Page ($js + "ok(await until(() => !app.split.on) && app.doc.name === 'E222 Lighting.pdf', 'Ctrl+Shift+2 leaves the one in hand'); await app.saveNow();"))
  if ((Quit-Redline) -ne 0) { Set-Answers 'Close anyway'; [void](Quit-Redline) }
  [void](Start-Redline)
  [void](Invoke-Page ($js + "ok(await opened('E222 Lighting.pdf') && await wait(800) === undefined && !app.split.on, 'and then a restart brings one');"))
  [void](Quit-Redline)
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
  Close-Window
  [void](Invoke-Page ($js + "ok(await asks('E301.pdf does not have the last markups yet'), 'the cross asks first: the file has none of it'); later('Close without saving');"))
  Check ($script:main.WaitForExit(10000)) 'and closes the window'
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

$checks['unsaved'] = {
  # Closing while PDFs lack the last markups: one box for all of them, in the page, without a clock. Whoever cannot wait for a person does not wait behind it.
  New-Data 'unsaved'
  $a = New-Pdf 'unsaved\E311 Power.pdf'; $b = New-Pdf 'unsaved\E312 Lighting.pdf' 'test-2page.pdf'; $c = New-Pdf 'unsaved\E313 Data.pdf'
  $sum = { "$((Get-FileHash $a).Hash) $((Get-FileHash $b).Hash)" }; $was = & $sum
  $r = 0; $native = { @((Get-Asked) -split "`n" | Where-Object { $_ -match '^ask' }).Count }
  $two = $js + @'
const list = () => app.tabs.list.map(t => t.name.slice(0, 4) + (t.dirty ? '*' : '')).join(' ');
const both = async () => { await until(() => ['E311', 'E312'].every(n => list().includes(n)) && app.doc, 15000); for (const t of app.tabs.list.slice(0, 2)) { app.tabs.show(t.id); await opened(t.name); if (!app.doc.dirty) await cloud(); } return until(() => /E311\*/.test(list()) && /E312\*/.test(list())); };
const dots = async () => await until(async () => (await app.tabs.lacking()).length === 2, 15000) && opened('E312 Lighting.pdf');          // both files are open again
const box = () => asks('E311 Power.pdf, E312 Lighting.pdf');
'@
  [void](Start-Redline @($a, $b))
  [void](Invoke-Page ($two + "ok(await both(), 'two drawings with changes that are not in their files (' + list() + ')');"))
  Close-Window
  [void](Invoke-Page ($two + "ok(await box(), 'the cross asks once, about both (' + sheet.innerText.replace(/\s+/g, ' ') + ')'); await wait(9500); ok(await box(), 'there is no hurry: after nine seconds it is still there'); await shot('closing');"))
  Check (-not $script:main.HasExited -and (& $native) -eq 0) 'and the program does not take that for a page that gives no answer'
  Check ((Start-Second) -eq 0) 'Redline is started once more meanwhile: no file, so the window comes to the front'
  [void](Invoke-Page ($two + "ok(await box(), 'with the question'); await click(button('Go back')); ok(await until(() => sheet.hidden), 'Go back');")); Start-Sleep -Milliseconds 600
  Check (-not $script:main.HasExited -and (Get-Log) -match 'the person stays') 'the window stays'
  Check ((Start-Second @($c)) -eq 0) 'a file from a second start'
  [void](Invoke-Page ($two + "ok(await opened('E313 Data.pdf'), 'opens as usual after that'); await app.tabs.close(app.doc.id, { quiet: true });"))
  Close-Window; [void](Invoke-Page ($two + "ok(await box(), 'asked again');"))
  Check ((Start-Second @($c)) -eq 0) 'a file from a second start while it asks'
  [void](Invoke-Page ($two + "ok(await opened('E313 Data.pdf') && sheet.hidden, 'the question goes, the window stays, and the file opens'); await app.tabs.close(app.doc.id, { quiet: true });"))
  Close-Window; [void](Invoke-Page ($two + "ok(await box(), 'the cross');")); Close-Window; Start-Sleep -Milliseconds 700
  [void](Invoke-Page ($two + "ok(await box() && document.querySelectorAll('#sheet .row button').length === 3, 'and the cross once more: it goes on asking');"))
  Check (-not $script:main.HasExited -and (& $native) -eq 0 -and (& $sum) -eq $was) 'nothing else is asked, and no file is touched'

  # A setup that brings an update, and Windows shutting down
  $t = [Diagnostics.Stopwatch]::StartNew(); $code = Quit-Redline
  Check ($code -eq 0 -and $script:main.WaitForExit(3000) -and $t.Elapsed.TotalSeconds -lt 12) ("--quit, as the setup says it, closes behind the question ({0:n1} s)" -f $t.Elapsed.TotalSeconds)
  Check ((& $native) -eq 0 -and (& $sum) -eq $was) 'without another question, and without writing into a file'
  [void](Start-Redline @($a, $b)); [void](Invoke-Page ($two + "ok(await dots(), 'all of it is there again, with the dots (' + list() + ')');"))
  Close-Window; [void](Invoke-Page ($two + "ok(await box(), 'the question once more');"))
  $t = [Diagnostics.Stopwatch]::StartNew(); $w = Get-Window
  Check ([Win]::Ask($w, 0x11, 0, 12000, [ref]$r) -and $r -eq 1 -and $t.Elapsed.TotalSeconds -lt 5) ("Windows shuts down behind it: the program says yes after {0:n1} s" -f $t.Elapsed.TotalSeconds)
  [void][Win]::PostMessage($w, 0x16, [IntPtr]::Zero, [IntPtr]::Zero); Start-Sleep -Milliseconds 500
  [void](Invoke-Page ($two + "ok(await until(() => sheet.hidden), 'Windows stays on after all: the question is gone, and the window is there');"))
  Close-Window; [void](Invoke-Page ($two + "ok(await box(), 'and the next cross asks again');"))
  Check ([Win]::Ask($w, 0x11, 0, 12000, [ref]$r) -and $r -eq 1) 'Windows shuts down once more'
  [void][Win]::PostMessage($w, 0x16, [IntPtr]1, [IntPtr]::Zero); Check ($script:main.WaitForExit(8000) -and (& $native) -eq 0) 'this time for good, and the program ends with it'

  # The page, or the whole engine, dies behind the question
  foreach ($type in 'renderer', '') {
    [void](Start-Redline @($a, $b)); [void](Invoke-Page ($two + "ok(await dots(), 'started again'); await until(() => navigator.serviceWorker.controller); await wait(400);"))
    Close-Window; [void](Invoke-Page ($two + "ok(await box(), 'the question');")); $before = & $native
    Check ((Stop-Engine $type) -ge 1) "$(if ($type) { 'the page' } else { 'the web engine' }) is stopped from outside while it asks"
    Start-Sleep -Milliseconds 1200
    # As in "going back": which drawings were open may not be on the disk yet when the whole engine ends. Then they are on the start page, and none has lost anything.
    $by = if ($type) { '' } else { "await until(() => app.doc || !home.hidden); await app.started; if (!app.doc) { log('from the start page'); for (const n of ['E311 Power.pdf', 'E312 Lighting.pdf']) { app.ui.showHome(true); await click(await until(() => [...home.querySelectorAll('.doc-open')].find(e => e.textContent.includes(n.slice(0, -4))))); await opened(n); } } " }
    [void](Invoke-Page ($two + $by + "ok(await until(() => list().includes('E311*') && list().includes('E312*'), 20000) && sheet.hidden, 'it starts again, with everything, and without the question (' + list() + ')');"))
    Check (-not $script:main.HasExited -and (& $native) -eq $before) 'the window stays, and nothing else is asked'
    Check ((Quit-Redline) -eq 0) 'closed'
  }
  # A page that no longer moves
  [void](Start-Redline @($a, $b)); [void](Invoke-Page ($two + "ok(await dots(), 'started again');"))
  Close-Window; [void](Invoke-Page ($two + "ok(await box(), 'the question, and then the page stands still'); setTimeout(() => { const t = performance.now(); while (performance.now() - t < 15000); }, 500);")); Start-Sleep -Milliseconds 900
  Set-Answers 'Close anyway'; $t = [Diagnostics.Stopwatch]::StartNew(); Close-Window
  Check ($script:main.WaitForExit(20000) -and (& $native) -eq 1 -and (Get-Asked) -match 'could not save your last change') ("the cross once more: after 8 seconds the program asks by itself, and closes ({0:n1} s)" -f $t.Elapsed.TotalSeconds)

  # Save all: one of the files is held by another program, then none
  [void](Start-Redline @($a, $b)); [void](Invoke-Page ($two + "ok(await dots(), 'started again');"))
  $lock = [IO.File]::Open($a, 'Open', 'Read', 'Read')
  try {
    Close-Window; [void](Invoke-Page ($two + "ok(await box(), 'the question'); await click(button('Save all')); ok(await until(() => !sheet.hidden && /That did not save/.test(sheet.innerText), 15000), 'Save all, but another program holds one of them: it says so (' + sheet.innerText.replace(/\s+/g, ' ').slice(0, 90) + ')'); ok(app.doc.name === 'E311 Power.pdf' && list() === 'E311* E312', 'with that drawing in view; the other is saved (' + list() + ')'); app.ui.closeSheet();"))
  } finally { $lock.Close() }
  Start-Sleep -Milliseconds 500; $now = & $sum
  Check (-not $script:main.HasExited -and ($now -split ' ')[0] -eq ($was -split ' ')[0] -and ($now -split ' ')[1] -ne ($was -split ' ')[1]) 'the window stays'
  [void](Invoke-Page ($two + "app.tabs.show(app.tabs.list[1].id); await opened('E312 Lighting.pdf'); await cloud(); ok(list() === 'E311* E312*', 'the other is changed again (' + list() + ')');"))
  Close-Window; [void](Invoke-Page ($two + "ok(await box(), 'the question'); later('Save all');"))
  Check ($script:main.WaitForExit(12000)) 'Save all, and the program closes by itself'
  $then = & $sum; Check (($then -split ' ')[0] -ne ($now -split ' ')[0] -and ($then -split ' ')[1] -ne ($now -split ' ')[1]) 'both files have what was in Redline'
  [void](Start-Redline); [void](Invoke-Page ($two + "ok(await opened('E312 Lighting.pdf') && await until(() => list() === 'E311 E312'), 'at the next start the same drawing is in view, and no dot is left (' + list() + ')');"))
  Close-Window; Check ($script:main.WaitForExit(8000) -and (& $native) -eq 1) 'and the cross closes at once'

  # A server that takes its time: the cross once more while a file is being written
  $slow = "const make = FileSystemFileHandle.prototype.createWritable; FileSystemFileHandle.prototype.createWritable = async function (...a) { await new Promise(r => { window.goOn = r; }); return make.apply(this, a); };"
  [void](Start-Redline @($a)); [void](Invoke-Page ($two + $slow + "await opened('E311 Power.pdf'); await until(() => app.doc.handle); await cloud(); ok(app.doc.dirty, 'a change, and a server that is slow');"))
  Close-Window; [void](Invoke-Page ($two + "ok(await asks('E311 Power.pdf does not'), 'the question'); await click(sheet.querySelector('.row button')); ok(await until(() => window.goOn), 'Save, and it takes long');"))
  Set-Answers 'Go back'; Close-Window
  Check ([bool](Wait-For { (Get-Asked) -match 'ask: A file is still being written' })) 'the cross once more: the program says that a file is still being written'
  Check (-not $script:main.HasExited) 'and stays, if the person goes back'
  $p = Start-Program @('--quit', '--data', $script:folder); Start-Sleep -Milliseconds 1200
  [void](Invoke-Page ($two + "ok(app.desktop, 'a setup asks it to close now'); setTimeout(() => goOn(), 200);"))
  Check ($p.WaitForExit(20000) -and $p.ExitCode -eq 0 -and (& $sum) -ne $then) 'the file is written to its end, and then it closes'

  # The same with the question of the program as a real window: it does not stand in the way of a setup either
  [void](Start-Redline @($b) @{ 'REDLINE_TEST' = 'windows' }); [void](Invoke-Page ($two + $slow + "await opened('E312 Lighting.pdf'); await until(() => app.doc.handle); await cloud(); ok(app.doc.dirty, 'a change');"))
  Close-Window; [void](Invoke-Page ($two + "ok(await asks('E312 Lighting.pdf does not'), 'the question'); await click(sheet.querySelector('.row button')); ok(await until(() => window.goOn), 'and a slow server');"))
  Close-Window; Check ([bool](Get-Question)) 'the window that asks whether to wait'
  $p = Start-Program @('--quit', '--data', $script:folder); Start-Sleep -Milliseconds 1200
  Check (-not @([Win]::Of($script:main.Id) | Where-Object { $_ -ne (Get-Window) -and [Win]::At($_).Width -gt 200 }).Count) 'goes when a setup asks'
  [void](Invoke-Page ($two + "ok(true, 'the server is done'); setTimeout(() => goOn(), 200);"))
  Check ($p.WaitForExit(20000) -and $p.ExitCode -eq 0) 'and the program closes'
}

$checks['going back'] = {
  # The page, or the whole engine, dies while the program is closing, and the person then stays.
  $a = New-Pdf 'back\E302.pdf'; $b = New-Pdf 'back\E303.pdf' 'test-2page.pdf'
  foreach ($type in 'renderer', '') {
    New-Data "back$type"
    [void](Start-Redline @($a))
    [void](Invoke-Page ($js + "await opened('E302.pdf'); await cloud(); await app.saveNow(); await until(() => navigator.serviceWorker.controller); app.saveNow = () => new Promise(() => {}); ok(true, 'a page that gives no answer');"))
    $p = Start-Program @('--quit', '--data', $script:folder); Start-Sleep -Milliseconds 1500
    Check ((Stop-Engine $type) -ge 1) "while closing, $(if ($type) { 'the page' } else { 'the web engine' }) is stopped from outside"
    [void]$p.WaitForExit(20000)
    Check ($p.ExitCode -eq 1 -and (Get-Asked) -match 'could not save your last change') 'it asks, and the person goes back'
    # Which drawing was open last is written down by the engine some seconds late: if the whole of it ended before that, the start page comes up, with the drawing in it
    [void](Invoke-Page ($js + "await until(() => app.doc || !home.hidden); await app.started; const by = app.doc ? 'by itself' : 'from the start page'; if (!app.doc) await click(await until(() => home.querySelector('.doc-open'))); ok(await opened('E302.pdf') && app.markups.length === 1, 'the page is started again, with the drawing and its cloud (' + by + ')');"))
    Check ((Start-Second @($b)) -eq 0) 'a second start hands over its file'
    [void](Invoke-Page ($js + "ok(await opened('E303.pdf'), 'which opens');"))
    Check ((Quit-Redline) -eq 0) 'and it closes as usual'
  }
}

$checks['no room'] = {
  # The disk is full: played by a file that lies where the web engine wants to make its folder for large pieces of data.
  New-Data 'room'
  [void](Start-Redline)
  [void](Invoke-Page ($js + "await until(() => !home.hidden && navigator.serviceWorker.controller); ok(true, 'started once');")); [void](Quit-Redline)
  $large = Get-Item "$($script:folder)\WebView2\EBWebView\Default\IndexedDB\*.indexeddb.leveldb" | ForEach-Object { $_.FullName -replace 'leveldb$', 'blob' }
  Remove-Tree $large; [IO.File]::WriteAllText($large, 'in the way')
  # A drawing of 3 MB: the engine puts only large ones there. What makes it large is a remark; the PDF still ends with where its index is.
  $a = New-Pdf 'room\E304.pdf'; $t = [IO.File]::ReadAllText($a, [Text.Encoding]::GetEncoding(28591)); $at = @([regex]::Matches($t, 'startxref\s+(\d+)'))[-1].Groups[1].Value
  [IO.File]::AppendAllText($a, "`n%$('x' * 3MB)`nstartxref`n$at`n%%EOF`n")
  [void](Start-Redline @($a))
  [void](Invoke-Page ($js + @'
ok(await opened('E304.pdf'), 'a drawing opens though there is no room to keep it');
ok(await until(() => !sheet.hidden && /are not being kept/.test(sheet.textContent)), `that is said at once, and stays (${sheet.textContent.replace(/\s+/g, ' ')})`);
ok(/Ctrl\+S/.test(sheet.textContent), 'with what to do'); await shot('not-kept');
await key('Escape', 'Escape', 0, 27); ok(await cloud(), 'it can be marked up'); ok(await app.saveNow() === false, 'and the page knows that it is not kept'); await wait(1500); ok(sheet.hidden, 'which is said once');
'@))
  Check ((Quit-Redline) -eq 1 -and (Get-Asked) -match 'could not save your last change') 'closing asks first'
  Remove-Item $large
  [void](Invoke-Page ($js + "ok(await cloud() && await app.saveNow() === true, 'with room again, the next change is kept');"))
  Check ((Quit-Redline) -eq 0) 'and it closes'
  [void](Start-Redline)
  [void](Invoke-Page ($js + "const n = app.markups.length; ok(await opened('E304.pdf') && app.markups.filter(m => m.type === 'cloud').length >= 2, 'the drawing is back with both clouds, and its pages');"))
  # What an earlier version left behind: a drawing whose pages were never stored
  [void](Invoke-Page ($js + @'
await opened('E304.pdf'); await app.saveNow(); const id = app.doc.id;
await new Promise((y, n) => { const r = indexedDB.open('redline'); r.onsuccess = () => { const t = r.result.transaction('files', 'readwrite'); t.objectStore('files').delete(id); t.oncomplete = () => { r.result.close(); y(); }; t.onerror = n; }; });
ok(true, 'its pages are taken away');
'@))
  [void](Quit-Redline); [void](Start-Redline)
  [void](Invoke-Page ($js + "ok(await until(() => !sheet.hidden && /Open the PDF it came from/.test(sheet.textContent)), 'without them it says what helps: ' + sheet.textContent.replace(/\s+/g, ' '));"))
  Check ((Start-Second @($a)) -eq 0) 'the PDF is opened again'
  [void](Invoke-Page ($js + "ok(await opened('E304.pdf') && app.markups.filter(m => m.type === 'cloud').length >= 2, 'and the markups are back on it');"))
  [void](Quit-Redline); [void](Start-Redline)
  [void](Invoke-Page ($js + "ok(await opened('E304.pdf'), 'from here on it opens by itself again');")); [void](Quit-Redline)

  # Nothing at all can be stored
  New-Data 'storage'
  $db = "$($script:folder)\WebView2\EBWebView\Default\IndexedDB"; New-Item -ItemType Directory -Force $db | Out-Null
  [IO.File]::WriteAllText("$db\https_abbasalawie-art.github.io_0.indexeddb.leveldb", 'in the way')
  [void](Start-Redline @($a))
  [void](Invoke-Page ($js + "ok(await opened('E304.pdf') && await until(() => !sheet.hidden && /are not being kept/.test(sheet.textContent)), 'storage that cannot be opened is said with the first drawing, not when closing');"))
  Set-Answers 'Close anyway'; [void](Quit-Redline)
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
  [void](Invoke-Page ($js + "ok(await showSaveFilePicker({ suggestedName: 'Northshore House '.repeat(12) + 'rev 1.2.pdf' }).catch(e => e.name) === 'AbortError', 'a drawing with a name of 215 letters is saved: called off as well');"))
  Check ((Get-Asked) -match '(?m)^save as: (Northshore House ){8}[^\\]{0,10}\.pdf in ') 'its name is made shorter and is still that of a PDF'
  Set-Answers (Join-Path $out 'Marked up.pdf')
  [void](Invoke-Page ($js + @'
await click(button('Editable markups'));
ok(await said('Saved to Marked up.pdf'), 'written: the usual line with the name of the file');
ok(sheet.hidden && !app.doc.dirty, 'the choices go away, and the drawing counts as handed over');
await shot('exported');
'@))
  Check ((Read-Text (Join-Path $out 'Marked up.pdf')).StartsWith('%PDF')) 'the file is there'
  Check (-not (Get-Item (Join-Path $out 'Marked up.pdf') -Stream 'Zone.Identifier' -ErrorAction SilentlyContinue)) 'and is not marked as fetched from the internet'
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

# A made-up set of drawings as PDFs of their own, from tests/made-set.mjs. $of: which sheets, and what about them is wrong.
function New-Set([string]$to, [string]$of) {
  New-Item -ItemType Directory -Force $to | Out-Null
  $f = Join-Path $Work 'make-set.mjs'
  [IO.File]::WriteAllText($f, @'
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const [tests, to, of] = process.argv.slice(2), from = f => import(pathToFileURL(path.join(tests, f)));
const L = await from('../app/vendor/pdf-lib/pdf-lib.esm.min.js'), made = await from('made-set.mjs');
for (const s of new Function('good', 'return ' + of)(made.goodSet())) fs.writeFileSync(path.join(to, `${s.number}.pdf`), await made.makeSet(L, [s]));
'@)
  $out = & node $f $tests $to $of 2>&1 | ForEach-Object { "$_" }
  if ($LASTEXITCODE) { Check $false "the made-up set was not made: $out" }
}
# The files in an Excel workbook, read as Excel would: the words of its sheets.
function Read-Excel([string]$p) {
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $z = [IO.Compression.ZipFile]::OpenRead($p)
  try { ($z.Entries | Where-Object { $_.FullName -match '^xl/(worksheets|sharedStrings)' } | ForEach-Object { $r = New-Object IO.StreamReader $_.Open(), ([Text.Encoding]::UTF8); try { $r.ReadToEnd() } finally { $r.Close() } }) -join "`n" } finally { $z.Dispose() }
}

$checks['drawing set'] = {
  # The drawing set check in the program: PDFs and a folder chosen in its own windows, both read again after the drawings were plotted anew, and the Excel file.
  New-Data 'set'
  $in = if ($Drawings) { Join-Path $Drawings 'Issue C' } else { "$Work\pdfs\Issue C" }; $out = Join-Path $Work 'out set'; New-Item -ItemType Directory -Force $out | Out-Null
  New-Set $in "good.filter(s => !['E001', 'E103'].includes(s.number))"
  $box = @'
const box = () => document.querySelector('.setcheck'), words = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : ''), found = () => [...document.querySelectorAll('.set-what b')].map(words), sheets = () => app.setcheck.now ? app.setcheck.now.rows.map(r => r.number).join(' ') : '';
const pressed = async what => { const was = app.setcheck.now, b = button(what); if (!b) return ok(false, `there is no button "${what}" in "${words(sheet)}"`); await click(b); return until(() => app.setcheck.now !== was && document.querySelector('.set-of') && !box().querySelector('.work'), 30000); };
'@ + "`n"
  [void](Start-Redline)
  $own = Invoke-Page ($js + "await until(() => !home.hidden); ok(![window.showOpenFilePicker, window.showDirectoryPicker].some(f => /native code/.test(Function.prototype.toString.call(f))), 'choosing PDFs and a folder are windows of the program, not of the engine');")
  if ($own -match 'FAIL') { [void](Quit-Redline); return }              # they would come up in front of the person
  Set-Answers @('', "$in\E101.pdf|$in\E102.pdf|$in\E104.pdf", '', $in)
  [void](Invoke-Page ($js + $box + @'
app.setcheck.open(); await wait(200);
await click(button('Choose PDFs')); await wait(500); ok(button('Choose PDFs') && !app.setcheck.now, 'choosing PDFs, called off: the box is as it was');
ok(await pressed('Choose PDFs') && sheets() === 'E101 E102 E104', `three PDFs chosen are read (${sheets()})`);
ok(found().some(t => /E103/.test(t)), `and the gap in their numbers is seen (${found().join(', ')})`);
await click(button('folder')); await wait(500); ok(sheets() === 'E101 E102 E104', 'choosing a folder, called off: the result is still there');
ok(await pressed('folder') && sheets() === 'E101 E102 E104 E201 E202 E203 E204 E301', `the folder is read (${sheets()})`);
ok(/^Issue C,/.test(words(document.querySelector('.set-of'))), `and gives the set its name (${words(document.querySelector('.set-of'))})`); await shot('set-folder');
'@) -Timeout 120)
  $q = Get-Asked
  Check (@($q -split "`n" | Where-Object { $_ -match '^folder: from .*\\Issue C\r?$' }).Count -eq 2) 'the window for a folder starts where the PDFs were'
  # The sheet that was left out is plotted, one is plotted anew and one goes away.
  New-Set $in "good.filter(s => s.number === 'E103').concat(good.filter(s => s.number === 'E104').map(s => ({ ...s, project: '16-18 SAMPLE STREET, NEWTOWN' })))"; Remove-Item "$in\E301.pdf"
  Set-Answers @((Join-Path $out 'Issue C.xlsx'))
  [void](Invoke-Page ($js + $box + @'
ok(await pressed('Read again') && sheets() === 'E101 E102 E103 E104 E201 E202 E203 E204', `the folder is looked through again (${sheets()})`);
ok(!found().some(t => /E103 is not/.test(t)) && app.setcheck.now.rows.find(r => r.number === 'E104').project.startsWith('16-18'), `and every PDF in it is read as it is now (${found().join(', ')})`);
await click(button('Excel file')); ok(await said('Saved to Issue C.xlsx'), 'the Excel file is saved where it was said'); await shot('set-excel');
'@) -Timeout 120)
  Check ((Get-Asked) -match '(?m)^save as: Issue C - drawing set check\.xlsx in ') 'Save as has the name of the set'
  $x = Join-Path $out 'Issue C.xlsx'
  if (Test-Path $x) { $t = Read-Excel $x; Check ($t -match 'E103' -and $t -match 'LEVEL 1 LIGHTING LAYOUT' -and $t -notmatch 'E301') 'the workbook has the sheets, as they were read last' } else { Check $false 'there is no workbook' }
  # One of the PDFs, opened from the list, and plotted anew after that
  [void](Invoke-Page ($js + $box + @'
app.setcheck.open(); await wait(300);
const b = [...document.querySelectorAll('.setcheck button')].filter(x => x.offsetParent && /E104/.test(words(x) + (x.getAttribute('aria-label') || '')))[0]; ok(b, 'a sheet of the list can be gone to'); if (b) { b.scrollIntoView({ block: 'center' }); await wait(200); await click(b); }
ok(await until(() => app.doc && app.doc.name === 'E104.pdf' && home.hidden, 15000), 'its PDF opens');
'@) -Timeout 60)
  Check ((Quit-Redline) -eq 0) 'closed'
}

$checks['trades'] = {
  # The lists for the trades: each saved by itself, all in a folder, and a mail, where the person says. A list that is there already stays.
  New-Data 'trades'
  $a = New-Pdf 'trades\Northshore House E101-E102.pdf' 'defects.pdf'; $out = Join-Path $Work 'out lists'; New-Item -ItemType Directory -Force $out, "$out\Sent" | Out-Null
  $set = [IO.File]::ReadAllText((Join-Path $tests 'defects-set.js')) -replace '(?m)^export ', '' -replace "'/js/", "'/redline/js/"
  [void](Start-Redline @($a))
  Set-Answers @('', (Join-Path $out 'Fire today.pdf'), '', "$out\Sent")
  [void](Invoke-Page ($js + "await opened('Northshore House E101-E102.pdf'); { $set`nawait put(app, { photos: false }); }`n" + @'
await wait(300); ok(app.markups.filter(m => m.type === 'pin').length > 20, 'a drawing with defects of several trades');
app.defects.lists(['Electrical', 'Fire']); await until(() => !sheet.hidden && document.querySelector('.send')); await wait(200);
const go = [...document.querySelectorAll('.send .box-foot button.primary, .send button.primary')].find(b => b.offsetParent); await click(go);
ok(await until(() => document.querySelectorAll('.send-file').length === 2, 60000), 'two lists are made');
const save = t => document.querySelector(`.send-file[data-trade="${t}"] [data-key$="Save"]`), state = t => (document.querySelector(`.send-file[data-trade="${t}"] [data-state]`) || { dataset: {} }).dataset.state || 'none';
await click(save('Fire')); await wait(1200); ok(state('Fire') === 'none' && toast.hidden, `Save, called off: the list does not count as saved (${state('Fire')})`);
await click(save('Fire')); ok(await said('Saved to Fire today.pdf'), 'Save as: the list of one trade'); ok(await until(() => state('Fire') !== 'none', 5000) && state('Electrical') === 'none', `that one counts as saved, the other not (${state('Fire')}, ${state('Electrical')})`);
const all = document.querySelector('.send-all [data-key^="all"]'); ok(all, 'there is a button for all of them');
await click(all); await wait(800); ok(state('Electrical') === 'none', 'choosing a folder, called off: nothing was saved');
await click(all); ok(await said('2 files are in Sent'), `all in a folder (${toast.textContent})`); ok(await until(() => state('Electrical') !== 'none', 5000), 'and then all count as saved'); await shot('lists-saved');
'@) -Timeout 120)
  Check ((Get-Asked) -match '(?m)^folder: from ') 'the folder is asked for in the window of the program'
  $made = @(Get-ChildItem "$out\Sent" -File); Check ($made.Count -eq 2 -and -not @($made | Where-Object { -not (Read-Text $_.FullName).StartsWith('%PDF') }).Count) "two PDFs are in it ($($made.Name -join ', '))"
  Check ((Read-Text (Join-Path $out 'Fire today.pdf')).StartsWith('%PDF')) 'and the one saved by itself is where it was said'
  Set-Answers @("$out\Sent", (Join-Path $out 'Fire.eml'))
  [void](Invoke-Page ($js + @'
await click(document.querySelector('.send-all [data-key^="all"]')); toast.hidden = true; ok(await said('2 files are in Sent'), 'once more into the same folder');
const mail = document.querySelector('.send-file[data-trade="Fire"] [data-key$="Mail"]'); await click(mail); ok(await said('it is a mail with the list in it'), `a mail is saved and what to do with it is said (${toast.textContent})`);
'@) -Timeout 60)
  $four = @(Get-ChildItem "$out\Sent" -File); Check ($four.Count -eq 4 -and @($four | Where-Object { $_.Name -like '*(2)*' }).Count -eq 2) "a list that is there already is not written over ($($four.Name -join ', '))"
  Check ((Get-Asked) -match ([regex]::Escape('folder: from ') + '.*' + [regex]::Escape('\Sent'))) 'and the window starts in the folder of the last time'
  $mail = Read-Text (Join-Path $out 'Fire.eml'); Check ($mail -match '(?m)^X-Unsent: 1' -and $mail -match 'application/pdf') 'the mail is a draft with the PDF in it'
  # The folder of the last time is gone, and one that cannot be written into
  Remove-Item "$out\Sent" -Recurse -Force; Set-Answers @('')
  [void](Invoke-Page ($js + "toast.hidden = true; await click(document.querySelector('.send-all [data-key^=`"all`"]')); await wait(800); ok(toast.hidden && document.querySelector('.send-all'), 'the folder of the last time is gone: the window still comes');"))
  Check ((Quit-Redline) -eq 0) 'closed'
}

$checks['late export'] = {
  New-Data 'late'
  $big = Join-Path $Work 'out\Big.zip'; New-Item -ItemType Directory -Force (Split-Path $big) | Out-Null; [IO.File]::WriteAllText($big, 'the old one')
  [void](Start-Redline)
  Set-Answers $big
  [void](Invoke-Page ($js + "await until(() => !home.hidden); const part = new Uint8Array(8 << 20); app.desktop.save(new File(Array(50).fill(part), 'Big.zip')); ok(true, 'a file of 400 MB is on its way');"))
  [void](Wait-For { (Get-Asked) -match 'save as: Big\.zip' })
  Check ((Quit-Redline) -eq 0) 'closed at once'
  Check ((Get-Item $big).Length -eq 400MB) ("the file is there, whole ({0:n0} MB)" -f ((Get-Item $big).Length / 1MB))
  Remove-Item $big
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
  Check ($q -match 'fill in \(dots\): This PDF needs a password:') 'and a password shows as dots'
  [void](Quit-Redline)
}

$checks['outside'] = {
  New-Data 'outside'
  $ear = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Loopback), 0; $ear.Start(); $net = $script:net
  $script:net = '--host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"'                # this one could be reached, if anything let it
  try { [void](Start-Redline) } finally { $script:net = $net }
  [void](Invoke-Page ($js + "const s = await new Promise(r => { try { const w = new WebSocket('ws://127.0.0.1:$($ear.LocalEndpoint.Port)/secret'); w.onerror = () => r('stopped'); setTimeout(r, 1500, 'waits for an answer'); } catch (e) { r('stopped'); } }); ok(s === 'stopped', 'nor does a socket get out (' + s + ')');"))
  Check (-not $ear.Pending()) 'nobody was called'
  $ear.Stop()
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

$checks['keys of the app'] = {
  # Keys that a window or the web engine might take first: each gets to the page, whether the cursor is on the drawing or in a field, and does what the list of keys says.
  New-Data 'keys2'
  $a = New-Pdf 'keys2\E611.pdf'; $b = New-Pdf 'keys2\E612.pdf' 'test-2page.pdf'
  [void](Start-Redline @($a)); [void](Invoke-Page ($js + "await opened('E611.pdf');")); [void](Start-Second @($b))
  [void](Invoke-Page ($js + @'
await opened('E612.pdf'); window.came = []; window.did = [];
addEventListener('keydown', e => came.push((e.ctrlKey ? 'Ctrl+' : '') + (e.altKey && e.key !== 'Alt' ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + (e.key === 'Alt' ? 'Alt' : e.code)), true);
const no = what => async () => { did.push(what); throw new DOMException('no', 'AbortError'); }; window.showSaveFilePicker = no('Save as'); window.showOpenFilePicker = no('Open');
app.ui.exportSheet = () => did.push('Export'); app.table.toggle = () => did.push('Table'); app.snap.toggle = () => did.push('Snaps'); app.menu.bar = () => did.push('Menus'); app.tabs.next = d => did.push(d > 0 ? 'Next' : 'Previous'); app.tabs.close = () => did.push('Close');
Object.defineProperty(app.snap, 'level', { get: () => false, set: () => did.push('Level') });
const save = app.files.save; app.files.save = o => { did.push(o && o.as ? 'Save as' : 'Save'); };
ok(true, 'listening');
'@))
  $w = Get-Window
  $all = @(@('Ctrl+KeyS', 0x53, 1, 0, 0, 'Save'), @('Ctrl+Shift+KeyS', 0x53, 1, 1, 0, 'Save as'), @('Ctrl+KeyO', 0x4F, 1, 0, 0, 'Open'), @('Ctrl+KeyP', 0x50, 1, 0, 0, 'Export'), @('Ctrl+KeyE', 0x45, 1, 0, 0, 'Export'), @('F3', 0x72, 0, 0, 0, 'Snaps'), @('F10', 0x79, 0, 0, 0, 'Menus'), @('Alt+KeyL', 0x4C, 0, 0, 1, 'Table'), @('Ctrl+Tab', 0x09, 1, 0, 0, 'Next'), @('Ctrl+Shift+Tab', 0x09, 1, 1, 0, 'Previous'), @('Ctrl+KeyW', 0x57, 1, 0, 0, 'Close'), @('F8', 0x77, 0, 0, 0, 'Level'), @('Alt', 0x12, 0, 0, 1, ''))
  foreach ($where in 'drawing', 'field') {
    if ($where -eq 'field') { $all = @($all | Where-Object { $_[0] -ne 'F10' }) }          # in a field that one belongs to the field
    if ($where -eq 'field') {
      [void](Invoke-Page ($js + "ok(await cloud(), 'a cloud'); app.select(app.markups.at(-1).id); if (app.ui.panel !== 'props') app.ui.togglePanel('props'); await wait(300); const f = [...document.querySelectorAll('#sheet textarea')].find(x => x.offsetParent); await click(f); await cdp('Input.insertText', { text: 'A comment' }); ok(document.activeElement === f && f.value === 'A comment', 'the cursor is in the comment of a markup');"))
    }
    foreach ($k in $all) {
      [void](Invoke-Page 'came.length = did.length = 0;' -Bare)
      [void][Win]::Key($w, $k[1], [bool]$k[2], [bool]$k[3], [bool]$k[4]); Start-Sleep -Milliseconds 150
      if (-not $k[5]) { [void](Invoke-Page 'ok(!did.length && document.hasFocus() !== null, "Alt alone changes nothing");' -Bare); [void][Win]::Key($w, 0x72, $false, $false, $false); Start-Sleep -Milliseconds 150; [void](Invoke-Page "ok(did.join() === 'Snaps', 'and the next key still goes to the page, not to a menu of the window (' + did.join() + ')');" -Bare); continue }
      [void](Invoke-Page ("ok(came.includes('{0}'), '{0} reaches the page, cursor in the {2} (' + came.join(' ') + ')'); ok(did.join() === '{1}', '{0}: {1} (' + did.join() + ')');" -f $k[0], $k[5], $where) -Bare)
    }
  }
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
  Set-Answers 'Undo'
  [void](Start-Second @((New-Pdf 'menu\E603.pdf')))
  [void](Invoke-Page ($js + @'
await opened('E603.pdf'); await key('t', 'KeyT'); const r = stage.getBoundingClientRect(); await drag(r.x + 200, r.y + 120, r.x + 420, r.y + 190);
ok(await until(() => app.editing), 'a text is being typed on the drawing'); const f = document.activeElement, b = f.getBoundingClientRect();
await cdp('Input.insertText', { text: 'one' }); ok(f.value === 'one', 'with a word in it');
for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, x: b.x + b.width / 2, y: b.y + b.height / 2, button: 'right', clickCount: 1 });
ok(await until(() => f.value === '', 3000), `Undo, chosen in the menu, takes it back ("${f.value}")`); ok(app.editing, 'and typing goes on');
'@))
  Check (@((Get-Asked) -split "`r`n" | Where-Object { $_ -like 'menu:*' }).Count -eq 2) 'the menu comes up there as well'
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

$checks['behind'] = {
  # The setup brings a newer app than the offline copy holds, and the address cannot be asked for it.
  New-Data 'behind'
  $a = New-Pdf 'behind\E502.pdf'
  $old = New-Version 'old' '0.0.9'
  try {
    Start-Live $old
    [void](Start-Redline @($a))
    [void](Invoke-Page ($js + "ok(await opened('E502.pdf') && app.version === '0.0.9', 'an old version from the address'); await cloud(); await until(() => navigator.serviceWorker.controller); await app.saveNow();")); [void](Quit-Redline)
    [void](Start-Redline)
    [void](Invoke-Page ($js + "await opened('E502.pdf'); await wait(2500); ok(app.version === '0.0.9', 'as long as the address answers, it decides');")); [void](Quit-Redline)
    Stop-Live
    [void](Start-Redline)
    Check ([bool](Wait-For { (Invoke-Page 'log("version " + (window.redline ? window.redline.version : "-"));' -Bare) -match 'version (?!0\.0\.9|-)' } 25000)) 'with no connection the newer app beside the program takes its place'
    [void](Invoke-Page ($js + "ok(await opened('E502.pdf') && app.markups.length === 1, 'the drawing is as it was (' + app.version + ')'); ok(app.version === app.desktop.version, 'the app is as new as the program');")); [void](Quit-Redline)
    [void](Start-Redline); [void](Invoke-Page ($js + "ok(await opened('E502.pdf') && app.version === app.desktop.version, 'and so at the next start');")); [void](Quit-Redline)
    Check (@((Get-Log) -split "`n" | Where-Object { $_ -match 'made anew from the files beside it' }).Count -eq 1) 'made anew once'
  } finally { Stop-Live }
}

$checks['release day'] = {
  # The setup brings a new app while the address still has the one before it; an hour later it has the new one.
  New-Data 'day'
  $f = Join-Path $Work 'live-day'; New-Item -ItemType Directory $f | Out-Null
  Push-Location $root; try { & git archive --format=zip -o "$f\app.zip" 5475024 app } finally { Pop-Location }
  Expand-Archive "$f\app.zip" $f
  $a = New-Pdf 'day\E503.pdf'
  try {
    Start-Live "$f\app"
    [void](Start-Redline @($a))
    [void](Invoke-Page ($js + "ok(await opened('E503.pdf') && app.version !== redlineProgram.version, 'the first start shows what the address has (' + app.version + ' in a program of ' + redlineProgram.version + ')'); await cloud(); await until(() => navigator.serviceWorker.controller); ok(await app.saveNow() !== false, 'and can be worked with'); await shot('day-before');"))
    [void](Quit-Redline)
    Remove-Tree "$f\app"; Copy-Item "$home_\app" "$f\app" -Recurse                    # the release is out
    [void](Start-Redline)
    Check ([bool](Wait-For { (Invoke-Page 'log("version " + (window.redline ? window.redline.version : "-"));' -Bare) -match ('version ' + [regex]::Escape((Get-Item $exe).VersionInfo.ProductVersion)) } 25000)) 'the next start after the release moves on to it by itself'
    [void](Invoke-Page ($js + "ok(await opened('E503.pdf') && app.markups.length === 1 && app.version === app.desktop.version, 'with the drawing and its cloud (' + app.version + ')'); const c = await caches.open((await caches.keys())[0]); ok((await caches.keys()).length === 1 && await c.match('./js/tabs.js'), 'the offline copy is the new one'); await shot('day-after');"))
    Check ((Quit-Redline) -eq 0 -and (Get-Asked) -notmatch '(?m)^ask') 'and nobody was asked anything'
  } finally { Stop-Live }
}

$checks['pairs'] = {
  # The page updates itself, the program only with a setup. The page of 0.7.0 in this program, and this page in the program of 0.7.0 (its commit, built here).
  $old = Join-Path $Work 'v070'; New-Item -ItemType Directory $old | Out-Null
  Push-Location $root; try { & git archive --format=zip -o "$old.zip" f53f89b } finally { Pop-Location }
  Expand-Archive "$old.zip" $old
  $a = New-Pdf 'pairs\E511.pdf'; $b = New-Pdf 'pairs\E512.pdf' 'test-2page.pdf'
  $change = "await until(() => app.tabs.list.length === 2 && app.doc, 15000); for (const t of app.tabs.list) { app.tabs.show(t.id); await opened(t.name); await cloud(); } ok(app.tabs.list.every(t => t.dirty), 'two drawings with changes that are not in their files');"
  $new = $script:exe
  try {
    New-Data 'pairs-page'
    Start-Live "$old\app"
    [void](Start-Redline @($a, $b))
    [void](Invoke-Page ($js + "ok(await opened('E512.pdf') && app.version === '0.7.0' && redlineProgram.version !== '0.7.0', 'the page of ' + app.version + ' in the program of ' + redlineProgram.version); $change"))
    $t = [Diagnostics.Stopwatch]::StartNew(); Close-Window
    Check ($script:main.WaitForExit(7000) -and (Get-Asked) -notmatch '(?m)^ask') ("it knows no such question: the cross closes, as with 0.7.0 ({0:n1} s)" -f $t.Elapsed.TotalSeconds)
    [void](Start-Redline); [void](Invoke-Page ($js + "ok(await opened('E512.pdf') && app.markups.length === 1 && app.version === '0.7.0', 'nothing is lost'); app.saveNow = () => new Promise(() => {});"))
    Set-Answers 'Close anyway'; $t = [Diagnostics.Stopwatch]::StartNew(); Close-Window
    Check ($script:main.WaitForExit(14000) -and $t.Elapsed.TotalSeconds -gt 7.5 -and (Get-Asked) -match 'could not save your last change') 'a page of 0.7.0 that gives no answer: asked after 8 seconds, as before'

    if (-not (Test-Path (Join-Path $root 'desktop\lib'))) { Write-Host '      left out: the program of 0.7.0, which needs desktop\lib to be built'; return }
    Copy-Item (Join-Path $root 'desktop\lib') "$old\desktop\lib" -Recurse
    & powershell -NoProfile -ExecutionPolicy Bypass -File "$old\desktop\build.ps1" | Out-Null
    $script:exe = "$old\desktop\out\Redline\Redline.exe"
    New-Data 'pairs-program'
    Start-Live "$home_\app"
    [void](Start-Redline @($a, $b))
    [void](Invoke-Page ($js + "ok(await opened('E512.pdf') && redlineProgram.version === '0.7.0' && app.version !== '0.7.0', 'the page of ' + app.version + ' in the program of ' + redlineProgram.version); $change"))
    $t = [Diagnostics.Stopwatch]::StartNew(); Close-Window
    Check ($script:main.WaitForExit(7000) -and (Get-Asked) -notmatch '(?m)^ask') ("that program gives 8 seconds and no more, so nothing is asked: the cross closes, as it did ({0:n1} s)" -f $t.Elapsed.TotalSeconds)
    [void](Start-Redline @($a)); [void](Invoke-Page ($js + "ok(await opened('E511.pdf') && app.markups.length === 1 && app.tabs.list.every(t => t.dirty), 'nothing is lost, and the dots say so'); await until(() => app.doc.handle); app.tabs.close(app.doc.id); ok(await said('Its PDF does not have the last markups yet'), 'closing a drawing says it'); await click(toast.querySelector('button')); ok(await said('Saved to E511.pdf'), 'and Save saves it');"))
    $r = 0; Check ([Win]::Ask((Get-Window), 0x11, 0, 12000, [ref]$r) -and $r -eq 1) 'Windows may shut down'
    [void][Win]::PostMessage((Get-Window), 0x16, [IntPtr]::Zero, [IntPtr]::Zero)
    Check ((Quit-Redline) -eq 0 -and (Get-Asked) -notmatch '(?m)^ask') '--quit closes it, and nobody was asked anything'
  } finally { Stop-Live; $script:exe = $new }
}

$checks['slow'] = {
  # A PC so busy that the app needs 11 seconds
  New-Data 'slow'
  $f = Join-Path $Work 'live-slow'; New-Item -ItemType Directory $f | Out-Null; Copy-Item "$home_\app" "$f\app" -Recurse
  $m = "$f\app\js\main.js"; [IO.File]::WriteAllText($m, "await new Promise(r => setTimeout(r, 11000));`n" + [IO.File]::ReadAllText($m)); Update-List $f
  try {
    Start-Live "$f\app"
    [void](Start-Redline)
    [void](Invoke-Page ($js + "ok(await until(() => !home.hidden, 20000), 'an app that needs 11 seconds comes up');"))
    Check ((Get-Log) -notmatch 'did not come up' -and (Get-Asked) -notmatch '(?m)^ask') 'without being broken off or asked about'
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
  Check ((Stop-Engine 'renderer') -ge 1) 'the process of the page is stopped from outside'
  Start-Sleep -Milliseconds 800
  [void](Invoke-Page ($js + "ok(await opened('E801.pdf') && app.markups.length === 1, 'the page starts again by itself, with the drawing'); ok(await said('started again'), 'and says so');"))
  Check ((Get-Asked) -notmatch '(?m)^ask') 'the first time without a question'
  Set-Answers 'Start it again'
  Check ((Stop-Engine 'renderer') -ge 1) 'and stopped once more'
  Check ([bool](Wait-For { (Get-Asked) -match 'ask: The page stopped working again' })) 'the second time it asks'
  [void](Invoke-Page ($js + "ok(await opened('E801.pdf'), 'and starts it again');"))
  Set-Answers 'Start it again'
  Check ((Stop-Engine '') -eq 1) 'the whole web engine is stopped from outside'
  Start-Sleep -Milliseconds 1200
  # As in "going back": which drawing was open last may not be on the disk yet when the whole engine ends. Then it is on the start page.
  [void](Invoke-Page ($js + "await until(() => app.doc || !home.hidden); await app.started; const by = app.doc ? 'by itself' : 'from the start page'; if (!app.doc) await click(await until(() => home.querySelector('.doc-open'))); ok(await opened('E801.pdf') && app.markups.length === 1, 'that is mended as well (' + by + ')');"))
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
  $wide = [Windows.Forms.Screen]::PrimaryScreen.WorkingArea
  [IO.File]::WriteAllLines($kept, @("place=$($wide.X + 100),$($wide.Y + 60),$($wide.Width * 3),$($wide.Height * 2)", 'maximised=0'))
  [void](Start-Redline); [void](Invoke-Page 'ok(true, "with a place from a much larger screen");')
  $line = @((Get-Asked) -split "`r`n" | Where-Object { $_ -like 'window at*' })[-1]
  Check ($line -match 'X=(-?\d+),Y=(-?\d+),Width=(\d+),Height=(\d+)' -and $wide.Contains((New-Object Drawing.Rectangle ([int]$Matches[1]), ([int]$Matches[2]), ([int]$Matches[3]), ([int]$Matches[4])))) "it is cut down to this one ($line)"
  [void](Quit-Redline)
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
    foreach ($q in @(@('confirm', "confirm('Remove `\`"E101 Level 1.pdf`\`" from this device? Its markups go with it.')"), @('prompt', "prompt('Words on the stamp:', 'AS BUILT')"), @('password', "prompt('This PDF needs a password:', 'made up')"), @('alert', "alert('Noted.')"))) {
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
