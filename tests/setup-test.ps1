# Installs, updates, breaks and removes Redline with the real setup, in a folder and a key of its own, and compares both before and after.
#   powershell -NoProfile -ExecutionPolicy Bypass -File tests/setup-test.ps1 [-Only <word>] [-Program <built program folder>]
# Nothing real is touched: /root: stands in for this user's folders and /keys: for HKEY_CURRENT_USER\Software. Windows open outside the
# visible screen and take no focus (REDLINE_TEST). Most of it runs with a small stand-in for Redline.exe that answers --quit and --data;
# with -Program (desktop\out\Redline) the last parts install, run, update and remove the real one, and put it over 0.7.0 with drawings open in it.
param([string]$Only, [string]$Program, [string]$Work = (Join-Path $env:TEMP "redline-setup-test-$PID"), [string]$Keys = "Software\RedlineTest-setup-$PID", [switch]$Keep)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$build = Join-Path (Split-Path -Parent $here) 'desktop\build-setup.ps1'
$csc = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$script:good = 0; $script:bad = @(); $script:part = ''
if ($Keys -notlike 'Software\RedlineTest*') { throw 'The key of a test starts with Software\RedlineTest.' }
if (Test-Path -LiteralPath $Work) { throw "$Work is there already." }
New-Item -ItemType Directory $Work | Out-Null
$Work = (Get-Item -LiteralPath $Work).FullName
# Accents, spaces and every sign that cmd, PowerShell or a shortcut could trip over. By number: this file has no accents in it
$odd = "Pr$([char]0xFC)fung $([char]0x17D) & 100% [a] 'b'"
$temp = Join-Path $Work 'temp'; New-Item -ItemType Directory $temp | Out-Null
$env:REDLINE_TEST = '1'; $env:TEMP = $temp; $env:TMP = $temp

Add-Type -ReferencedAssemblies System.Core, Accessibility -TypeDefinition @'
using System; using System.Collections.Generic; using Accessibility; using System.Diagnostics; using System.IO; using System.Runtime.InteropServices; using System.Text;
public static class Help {
  delegate bool Each(IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr l);
  [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr w, out int pid);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr w, int m, IntPtr a, IntPtr b);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr LoadLibraryEx(string p, IntPtr z, int how);
  [DllImport("kernel32.dll")] static extern IntPtr FindResource(IntPtr m, IntPtr name, IntPtr type);
  [DllImport("kernel32.dll")] static extern int SizeofResource(IntPtr m, IntPtr r);
  [DllImport("kernel32.dll")] static extern IntPtr LoadResource(IntPtr m, IntPtr r);
  [DllImport("kernel32.dll")] static extern bool FreeLibrary(IntPtr m);
  public static IntPtr Window(int pid) { IntPtr found = IntPtr.Zero; EnumWindows(delegate(IntPtr w, IntPtr l) { int p; GetWindowThreadProcessId(w, out p); if (p == pid && IsWindowVisible(w)) { found = w; return false; } return true; }, IntPtr.Zero); return found; }
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr w, int m, IntPtr a, IntPtr b);
  public static bool PostClose(IntPtr w) { return PostMessage(w, 0x10, IntPtr.Zero, IntPtr.Zero); }
  public static void CloseWindow(IntPtr w) { SendMessage(w, 0x10, IntPtr.Zero, IntPtr.Zero); }
  public static string Manifest(string exe) {
    IntPtr m = LoadLibraryEx(exe, IntPtr.Zero, 0x22), r = FindResource(m, new IntPtr(1), new IntPtr(24));
    if (r == IntPtr.Zero) return "";
    byte[] b = new byte[SizeofResource(m, r)]; Marshal.Copy(new IntPtr(LoadResource(m, r).ToInt64() & ~3L), b, 0, b.Length); FreeLibrary(m); return Encoding.UTF8.GetString(b);
  }
  // Starts without the shell: a program that wants an administrator fails here with error 740. Quoted by the rules of Windows
  public static Process Start(string exe, string[] args) {
    StringBuilder line = new StringBuilder();
    foreach (string a in args) { if (line.Length > 0) line.Append(' '); line.Append('"').Append(a).Append(a.EndsWith("\\") ? "\\" : "").Append('"'); }
    ProcessStartInfo s = new ProcessStartInfo(exe, line.ToString()); s.UseShellExecute = false; s.RedirectStandardError = true; return Process.Start(s);
  }
  public static string Long(string p) { return @"\\?\" + p; }

  // What a screen reader is told about a window, and presses in it
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr w, Each e, IntPtr l);
  [DllImport("oleacc.dll")] static extern int AccessibleObjectFromWindow(IntPtr w, uint what, ref Guid kind, [MarshalAs(UnmanagedType.IUnknown)] out object o);
  public class Thing { public string Name, About; public int Role, State; public IAccessible It; public bool On { get { return (State & 0x10) != 0; } } public void Press() { It.accDoDefaultAction(0); } }
  public static List<Thing> Things(IntPtr window) {
    List<Thing> all = new List<Thing>();
    EnumChildWindows(window, delegate(IntPtr w, IntPtr l) {
      Guid kind = new Guid("618736e0-3c3d-11cf-810c-00aa00389b71"); object o;
      if (IsWindowVisible(w) && AccessibleObjectFromWindow(w, 0xFFFFFFFC, ref kind, out o) == 0) try {
        IAccessible a = (IAccessible)o; Thing t = new Thing(); t.It = a; t.Name = a.get_accName(0); t.About = a.get_accDescription(0); t.Role = Convert.ToInt32(a.get_accRole(0)); t.State = Convert.ToInt32(a.get_accState(0)); all.Add(t);
      } catch (Exception) { }          // the page changes while it is read
      return true; }, IntPtr.Zero);
    return all;
  }
}
'@
Add-Type -AssemblyName System.IO.Compression

# ---- telling ----
function Part([string]$name) {
  $script:part = $name
  if ($Only -and $name -notlike "*$Only*") { return $false }
  Write-Host "`n$name"; return $true
}
function Ok($yes, [string]$what) {
  if ($yes) { $script:good++; Write-Host "  ok    $what" } else { $script:bad += "$($script:part): $what"; Write-Host "  FAIL  $what" -ForegroundColor Red }
}
function Same([string[]]$was, [string[]]$now, [string]$what) {
  $d = @(Compare-Object @($was) @($now) -CaseSensitive)
  Ok ($d.Count -eq 0) $what
  $d | Select-Object -First 8 | ForEach-Object { Write-Host "          $(if ($_.SideIndicator -eq '=>') { 'new  ' } else { 'gone ' }) $($_.InputObject)" -ForegroundColor DarkYellow }
}

# ---- a stand-in for Redline.exe, in as many versions as wanted ----
$standIn = @'
using System; using System.IO; using System.Text; using System.Threading;
static class StandIn {
  static int Main(string[] a) {
    string data = null; bool quit = false; string files = "";
    for (int i = 0; i < a.Length; i++) { if (a[i] == "--data") data = a[++i]; else if (a[i] == "--quit") quit = true; else files += a[i] + "|"; }
    if (data == null) return 9;                          // a test never touches the real drawings
    string name = "Local\\RedlineStandIn-" + BitConverter.ToString(System.Security.Cryptography.SHA256.Create().ComputeHash(Encoding.UTF8.GetBytes(data.ToUpperInvariant())), 0, 8);
    bool made;
    using (Mutex one = new Mutex(false, name)) using (EventWaitHandle end = new EventWaitHandle(false, EventResetMode.ManualReset, name + "-end", out made)) {
      if (quit) {
        if (one.WaitOne(0)) { one.ReleaseMutex(); return 0; }
        if (File.Exists(Path.Combine(data, "refuse"))) return 1;
        end.Set();
        bool gone; try { gone = one.WaitOne(15000); } catch (AbandonedMutexException) { gone = true; }
        return gone ? 0 : 1;
      }
      one.WaitOne();
      Directory.CreateDirectory(data);
      File.WriteAllText(Path.Combine(data, "started.txt"), files);
      end.WaitOne(120000);
      return 0;
    }
  }
}
'@
function New-Version([string]$version, [hashtable]$files, [switch]$NoSetup) {
  $folder = Join-Path $Work "v$version"
  New-Item -ItemType Directory $folder | Out-Null
  [IO.File]::WriteAllText("$Work\StandIn.cs", $standIn)
  & $csc /nologo /target:winexe "/out:$folder\Redline.exe" "/win32icon:$(Join-Path (Split-Path -Parent $build) 'Redline.ico')" "$Work\StandIn.cs"
  if ($LASTEXITCODE) { throw 'The stand-in did not compile.' }
  foreach ($f in $files.Keys) { $p = Join-Path $folder $f; New-Item -ItemType Directory -Force (Split-Path -Parent $p) | Out-Null; [IO.File]::WriteAllText($p, $files[$f]) }
  if ($NoSetup) { return }
  $exe = Join-Path $Work "Redline Setup $version.exe"
  New-Setup @('-Folder', $folder, '-Version', $version) $exe
  return $exe
}
function New-Setup([string[]]$what, [string]$exe) {
  $said = & "$env:windir\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File $build @what -Out $exe
  if ($LASTEXITCODE) { throw "build-setup.ps1: $said" }
  $script:said = $said
}

# ---- starting it ----
function Start-Setup([string]$exe, [string]$root, [string[]]$more) { [Help]::Start($exe, @(@("/root:$root", "/keys:$Keys") + $more | Where-Object { $_ })) }
function Setup([string]$exe, [string]$root, [string[]]$more, [string]$break) {
  $env:REDLINE_TEST_BREAK = $break
  try { $p = Start-Setup $exe $root (@('/quiet') + $more) } finally { $env:REDLINE_TEST_BREAK = $null }
  $script:words = $p.StandardError.ReadToEnd().Trim()
  if (-not $p.WaitForExit(90000)) { $p.Kill(); return 'hangs' }
  return $p.ExitCode
}
# A line from the registry, as Windows would start it
function Start-Line([string]$line) {
  if ($line -notmatch '^"([^"]+)" (.*)$') { throw "Not a line that Windows can start: $line" }
  $s = New-Object Diagnostics.ProcessStartInfo $Matches[1], $Matches[2]
  $s.UseShellExecute = $false; $s.WorkingDirectory = Split-Path -Parent $Matches[1]          # the worst place to start from
  $p = [Diagnostics.Process]::Start($s)
  if (-not $p.WaitForExit(90000)) { $p.Kill(); return 'hangs' }
  return $p.ExitCode
}
function Get-Key([string]$sub, [string]$value) { $k = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey("$Keys\$sub"); if ($k) { $v = $k.GetValue($value); $k.Dispose(); $v } }
$entry = 'Microsoft\Windows\CurrentVersion\Uninstall\Redline'; $once = 'Microsoft\Windows\CurrentVersion\RunOnce'

# ---- looking ----
function Files([string]$folder, [switch]$NoDates) {
  if (-not [IO.Directory]::Exists([Help]::Long($folder))) { return @() }
  $root = [Help]::Long($folder)
  foreach ($p in [IO.Directory]::EnumerateFileSystemEntries($root, '*', 'AllDirectories') | Sort-Object) {
    $n = $p.Substring($root.Length + 1)
    if ([IO.Directory]::Exists($p)) { "$n\" } else { $sha = [Security.Cryptography.SHA256]::Create(); "$n $([BitConverter]::ToString($sha.ComputeHash([IO.File]::ReadAllBytes($p)), 0, 6))" }
  }
}
function Keys([string]$sub) {
  $k = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($(if ($sub) { "$Keys\$sub" } else { $Keys }))
  if (-not $k) { return @() }
  "[$sub]"
  foreach ($v in $k.GetValueNames() | Sort-Object) { "[$sub] $v = $($k.GetValueKind($v)) $($k.GetValue($v) -join ',')" }
  foreach ($s in $k.GetSubKeyNames() | Sort-Object) { Keys $(if ($sub) { "$sub\$s" } else { $s }) }
  $k.Dispose()
}
# setup.txt and the dates of an entry differ from one install to the next; everything else has to be the same
function State([string]$root) { @(Files $root | Where-Object { $_ -notmatch '\\setup\.txt |\.lnk ' }) + @(Keys '') }
function Link([string]$folder, [string]$name = 'Redline.lnk') {
  if (-not (Test-Path -LiteralPath "$folder\$name")) { return $null }
  $l = (New-Object -ComObject WScript.Shell).CreateShortcut("$folder\$name")
  $id = (New-Object -ComObject Shell.Application).NameSpace($folder).ParseName($name).ExtendedProperty('System.AppUserModel.ID')
  [pscustomobject]@{ Target = $l.TargetPath; Args = $l.Arguments; Id = $id; Icon = $l.IconLocation }
}
function Wait-Until([scriptblock]$what, [int]$seconds = 15) { for ($i = 0; $i -lt $seconds * 10; $i++) { if (& $what) { return $true }; Start-Sleep -Milliseconds 100 }; return $false }
function Temp-Empty { Wait-Until { @(Get-ChildItem -LiteralPath $temp -Filter '*.exe').Count -eq 0 } }
function Clear-All([string]$root) {
  Get-Process Redline, Uninstall -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($Work) } | ForEach-Object { $_.Kill(); $_.WaitForExit() }
  if ([IO.Directory]::Exists([Help]::Long($root))) { cmd /d /c rmdir /s /q ([Help]::Long($root)) }
  [Microsoft.Win32.Registry]::CurrentUser.DeleteSubKeyTree($Keys, $false)
}

# ---- the window ----
function Open-Window([string]$exe, [string]$root, [string[]]$more) {
  $script:proc = Start-Setup $exe $root $more
  if (-not (Wait-Until { [Help]::Window($script:proc.Id) -ne 0 } 20)) { throw 'No window came.' }
  $script:win = [Help]::Window($script:proc.Id)
}
# Roles: 41 words, 43 button, 44 box to tick, 45 one of several, 48 progress
function Texts { @([Help]::Things($script:win) | Where-Object Role -eq 41 | ForEach-Object { $_.Name }) }
function Control([string]$name, [int]$role) {
  # A page puts its parts up one after the other, and on a busy PC it can be read in the middle of that
  $c = @(); for ($i = 0; $i -lt 50 -and $c.Count -ne 1; $i++) { if ($i) { Start-Sleep -Milliseconds 100 }; $c = @([Help]::Things($script:win) | Where-Object { $_.Name -eq $name -and $_.Role -eq $role }) }
  if ($c.Count -ne 1) { throw "The window has no '$name' of kind $role." }
  return $c[0]
}
function Press([string]$name) { (Control $name 43).Press() }
function Says([string]$words) { Wait-Until { (Texts) -like "*$words*" } 30 }
function Ended { if ($script:proc.WaitForExit(15000)) { $script:proc.ExitCode } else { $script:proc.Kill(); 'hangs' } }

$root = Join-Path $Work $odd
$prog = "$root\Programs\Redline"; $data = "$root\Redline"
try {
  Write-Host 'Making the setups'
  $v1 = New-Version '1.0.0' @{ 'app\index.html' = 'one'; 'app\js\main.js' = 'one'; 'app\old\only-in-one.txt' = 'x'; 'WebView2 LICENSE.txt' = 'licence'; 'kits\built-in.redlinekit' = 'symbols of one' }
  $private = $script:said
  $v2 = New-Version '1.1.0' @{ 'app\index.html' = 'two'; 'app\js\main.js' = 'two'; 'app\new\only-in-two.txt' = 'y'; 'WebView2 LICENSE.txt' = 'licence' }
  $public = $script:said

  if (Part 'What build-setup.ps1 says') {
    Ok ($private[-1] -like 'PRIVATE*') 'with a symbol set its last line says that the file is private'
    Ok ($public[-1] -eq 'There is no symbol set in it.') 'without one it says so'
    Ok (([Help]::Manifest($v2)) -match 'level="asInvoker"') 'the setup asks for no administrator'
    Ok (@(Get-ChildItem -LiteralPath $Work -Filter '.setup-work*' -Force).Count -eq 0) 'nothing of the building is left'
  }

  if (Part 'Install and remove, nothing there before') {
    $code = Setup $v1 $root
    Ok ($code -eq 0) "installs ($code $words)"
    Same (@(Files "$Work\v1.0.0") -notmatch '^Uninstall') (@(Files $prog) -notmatch '^(setup\.txt|Uninstall\.exe) ') 'the folder is what was packed'
    Ok (([Help]::Manifest("$prog\Uninstall.exe")) -match 'level="asInvoker"') 'Uninstall.exe asks for no administrator'
    Ok (-not (Test-Path -LiteralPath "$prog.update") -and -not (Get-Key $once 'Redline Setup')) 'nothing is left of the work: no folder, no line for the next sign-in'
    foreach ($w in 'Start Menu', 'Desktop') {
      $l = Link "$root\$w"
      Ok ($l -and $l.Target -eq "$prog\Redline.exe" -and $l.Args -eq "--data `"$data`"" -and $l.Id -eq 'Redline.Markup' -and $l.Icon -eq "$prog\Redline.exe,0") "$w shortcut: target, identity and icon"
    }
    $command = "`"$prog\Redline.exe`" --data `"$data`" `"%1`""
    Ok ((Get-Key 'Classes\Applications\Redline.exe\shell\open\command' '') -ceq $command) 'Open with: the program by its name'
    Ok ((Get-Key 'Classes\Applications\Redline.exe\SupportedTypes' '.pdf') -ceq '') 'and only for PDF files'
    Ok ((Get-Key 'Classes\Redline.PDF.1\shell\open\command' '') -ceq $command) 'Open with: the kind of file'
    Ok ((Get-Key 'Classes\Redline.PDF.1' 'AppUserModelID') -ceq 'Redline.Markup') 'with the same identity'
    $k = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey("$Keys\Classes\.pdf\OpenWithProgids")
    Ok ($k -and $k.GetValueKind('Redline.PDF.1') -eq 'None') 'offered for .pdf'; if ($k) { $k.Dispose() }
    Ok ($null -eq (Get-Key 'Classes\.pdf' '')) 'the default for .pdf is not written'
    Ok (@(@(Keys '') -match 'UserChoice|RegisteredApplications').Count -eq 0) 'nor the choice of the person'
    $size = [math]::Ceiling(((Get-ChildItem -LiteralPath $prog -Recurse -File | Where-Object Name -ne 'setup.txt' | Measure-Object Length -Sum).Sum) / 1KB)
    Ok ((Get-Key $entry 'DisplayName') -eq 'Redline' -and (Get-Key $entry 'DisplayVersion') -eq '1.0.0' -and (Get-Key $entry 'Publisher') -eq 'Redline' -and (Get-Key $entry 'EstimatedSize') -eq $size) "Installed apps: name, version, publisher, size ($size KB)"
    Ok ((Get-Key $entry 'DisplayIcon') -eq "$prog\Redline.exe,0" -and (Get-Key $entry 'InstallLocation') -eq $prog) 'and its icon and place'
    $code = Start-Line (Get-Key $entry 'QuietUninstallString')
    Ok ($code -eq 0) "removes itself, started from its own folder ($code)"
    Same @() @(Files $root) 'no file and no folder is left'
    Same @() @(Keys '') 'no key is left'
    Ok (Temp-Empty) 'the program that moved out to delete itself is gone as well'
    Clear-All $root
  }

  if (Part 'What others have stays') {
    New-Item -ItemType Directory -Force "$root\Start Menu", "$root\Desktop", "$root\Programs\Other" | Out-Null
    [IO.File]::WriteAllText("$root\Programs\Other\o.txt", 'other')
    foreach ($w in 'Start Menu', 'Desktop') { $l = (New-Object -ComObject WScript.Shell).CreateShortcut("$root\$w\r.lnk"); $l.TargetPath = "$env:windir\notepad.exe"; $l.Save(); [IO.File]::Move("$root\$w\r.lnk", "$root\$w\Redline.lnk") }
    $cu = [Microsoft.Win32.Registry]::CurrentUser
    $k = $cu.CreateSubKey("$Keys\Classes\.pdf\OpenWithProgids"); $k.SetValue('Other.Document', [byte[]]@(), 'None'); $k.Dispose()
    $k = $cu.CreateSubKey("$Keys\Classes\.pdf"); $k.SetValue('', 'Other.Document'); $k.Dispose()
    $k = $cu.CreateSubKey("$Keys\Classes\Applications\Redline.exe\shell\open\command"); $k.SetValue('', "`"$env:windir\notepad.exe`" `"%1`""); $k.Dispose()
    $cu.CreateSubKey("$Keys\Microsoft\Windows\CurrentVersion\RunOnce").Dispose()
    $files = @(Files $root); $keysWere = @(Keys '')
    $code = Setup $v1 $root
    Ok ($code -eq 0) "installs ($code $words)"
    Ok ((Link "$root\Desktop").Target -like '*notepad.exe' -and (Link "$root\Desktop" 'Redline for Windows.lnk').Target -eq "$prog\Redline.exe") 'a "Redline" on the desktop that starts something else stays; ours has another name'
    Ok ((Get-Key 'Classes\.pdf' '') -eq 'Other.Document') 'the default for PDF files is what it was'
    Ok ((Get-Key 'Classes\Applications\Redline.exe\shell\open\command' '') -like '*notepad*') 'another program called Redline.exe keeps its place'
    $code = Setup $v2 $root; Ok ($code -eq 0) "updates ($code $words)"
    Ok (@(Get-ChildItem -LiteralPath "$root\Desktop").Count -eq 2) 'an update does not add another shortcut'
    $code = Setup $v2 $root '/uninstall'; Ok ($code -eq 0) "removes ($code $words)"
    Same $files @(Files $root) 'folder as before'
    Same $keysWere @(Keys '') 'keys as before, the empty one included'
    Clear-All $root
  }

  if (Part 'Update over an older version') {
    [void](Setup $v1 $root '/desktop:no')
    Ok (-not (Link "$root\Desktop")) 'installed without a shortcut on the desktop'
    [IO.File]::WriteAllText("$prog\my notes.txt", 'mine'); New-Item -ItemType Directory "$prog\my folder\deep" -Force | Out-Null; [IO.File]::WriteAllText("$prog\my folder\deep\a.txt", 'mine')
    [IO.File]::WriteAllText("$prog\app\old\beside.txt", 'mine'); [IO.File]::WriteAllText((New-Item -ItemType Directory "$prog\app\new" -Force).FullName + '\only-in-two.txt', 'mine')
    $run = [Help]::Start("$prog\Redline.exe", @('--data', $data)); [void](Wait-Until { Test-Path -LiteralPath "$data\started.txt" })
    New-Item -ItemType Directory "$data\WebView2" | Out-Null; [IO.File]::WriteAllText("$data\WebView2\drawing", 'kept')
    $code = Setup $v2 $root
    Ok ($code -eq 0) "updates while Redline is open ($code $words)"
    Ok ($run.HasExited) 'Redline was asked to close and did'
    Ok ([IO.File]::ReadAllText("$prog\app\index.html") -eq 'two' -and -not (Test-Path -LiteralPath "$prog\app\old\only-in-one.txt")) 'the files are those of the new version, the old ones are gone'
    Ok ((Get-Key $entry 'DisplayVersion') -eq '1.1.0') 'Installed apps shows the new version'
    Ok ([IO.File]::ReadAllText("$prog\kits\built-in.redlinekit") -eq 'symbols of one') 'the symbol set of before stays although the new setup has none'
    Ok ([IO.File]::ReadAllText("$data\WebView2\drawing") -eq 'kept') 'the drawings are as they were'
    Ok (-not (Link "$root\Desktop") -and (Link "$root\Start Menu")) 'the choice of before is kept: still nothing on the desktop'
    Ok ([IO.File]::ReadAllText("$prog\my notes.txt") + [IO.File]::ReadAllText("$prog\my folder\deep\a.txt") + [IO.File]::ReadAllText("$prog\app\old\beside.txt") -eq 'mineminemine') "the person's own files in the folder came along"
    Ok ([IO.File]::ReadAllText("$prog\app\new\only-in-two (kept).txt") -eq 'mine' -and [IO.File]::ReadAllText("$prog\app\new\only-in-two.txt") -eq 'y') 'one with the name of a new file is kept beside it'
    Ok (-not (Test-Path -LiteralPath "$prog.update")) 'nothing is left of the work'
    $code = Setup $v2 $root @('/desktop:yes', '/openwith:no'); Ok ($code -eq 0 -and (Link "$root\Desktop") -and -not (Get-Key 'Classes\Redline.PDF.1' '')) 'choices can be changed by installing again'
    Remove-Item -LiteralPath "$root\Desktop\Redline.lnk"
    [void](Setup $v1 $root)
    Ok (-not (Link "$root\Desktop")) 'a shortcut the person has thrown away does not come back'
    Ok (-not (Get-Key 'Classes\Applications\Redline.exe' 'FriendlyAppName') -and (Get-Key $entry 'DisplayVersion') -eq '1.0.0') 'going back to an older version works, Open with stays off'
    $code = Setup $v1 $root '/uninstall'
    Ok ($code -eq 0) "removes ($code $words)"
    Same @('app\', 'app\new\', 'app\new\only-in-two (kept).txt', 'app\old\', 'app\old\beside.txt', 'my folder\', 'my folder\deep\', 'my folder\deep\a.txt', 'my notes.txt') (@(Files $prog) -replace ' [0-9A-F-]{17}$', '') "only the person's own files are left in the folder"
    Ok ([IO.File]::ReadAllText("$data\WebView2\drawing") -eq 'kept') 'the drawings stay when nothing is said about them'
    $code = Setup $v2 $root; Ok ($code -eq 0 -and (Test-Path -LiteralPath "$prog\my notes.txt")) "installs again into the folder with the person's files ($code $words)"
    Clear-All $root
  }

  if (Part 'An update that breaks') {
    [void](Setup $v1 $root)
    New-Item -ItemType Directory "$data\WebView2" -Force | Out-Null; [IO.File]::WriteAllText("$data\WebView2\drawing", 'kept')
    [IO.File]::WriteAllText("$prog\my notes.txt", 'mine')
    $was = @(State $root)
    foreach ($b in 'unpack:full', 'unpack:fail', 'closed:fail', 'swap:fail', 'swapped:fail', 'register:fail') {
      $code = Setup $v2 $root @() $b
      Ok ($code -eq 1 -and $words) "$b ends with 1 and says why: $words"
      Same $was @(State $root) "$b leaves everything as it was"
    }
    foreach ($b in 'swapped:fail,undo:fail', 'swapped:fail,undo:kill') {
      [void](Setup $v2 $root @() $b)
      Ok ([IO.File]::ReadAllText("$prog.update\old\app\index.html") -eq 'one' -and -not (Test-Path -LiteralPath $prog)) "${b}: stopped between the two names on the way back"
      $code = Start-Line (Get-Key $once 'Redline Setup')
      Same $was @(State $root) "and the next sign-in gives the old version its name back ($code)"
    }
    [void](Setup $v2 $root @() 'register:stuck')
    Ok ((Test-Path -LiteralPath "$prog.update") -and [IO.File]::ReadAllText("$prog\app\index.html") -eq 'one') 'if undoing it fails as well, the old version is there all the same'
    $code = Start-Line (Get-Key $once 'Redline Setup')
    Same $was @(State $root) "and the next sign-in puts the rest right ($code)"
    # A file that another program holds open, for real
    $hold = [IO.File]::Open("$prog\app\index.html", 'Open', 'Read', 'Read')
    $code = Setup $v2 $root; $hold.Close()
    Ok ($code -eq 1 -and $words -match 'held open|holds a file') "a file held open: $words"
    Same $was @(State $root) 'leaves everything as it was'
    # Redline is open and stays open
    $run = [Help]::Start("$prog\Redline.exe", @('--data', $data)); [void](Wait-Until { Test-Path -LiteralPath "$data\started.txt" }); [IO.File]::WriteAllText("$data\refuse", '')
    $code = Setup $v2 $root
    Ok ($code -eq 4 -and -not $run.HasExited) "Redline stays open: $words"
    $run.Kill(); $run.WaitForExit(); Remove-Item -LiteralPath "$data\refuse", "$data\started.txt"
    Same $was @(State $root) 'leaves everything as it was'
    # A Redline for other data, that no --quit reaches
    $run = [Help]::Start("$prog\Redline.exe", @('--data', "$Work\elsewhere")); [void](Wait-Until { Test-Path -LiteralPath "$Work\elsewhere\started.txt" })
    $code = Setup $v2 $root; Ok ($code -eq 4 -and -not $run.HasExited) 'one that is open with other data is noticed too'; $run.Kill(); $run.WaitForExit()
    Same $was @(State $root) 'leaves everything as it was'
    $code = Setup $v2 $root; Ok ($code -eq 0) 'and afterwards the update works'
    Clear-All $root
  }

  if (Part 'The PC goes off during an update') {
    foreach ($by in 'the next sign-in', 'the next setup', 'removing') {
      foreach ($b in 'unpack', 'closed', 'swap', 'swapped', 'register', 'tidy') {
        [void](Setup $v1 $root)
        [IO.File]::WriteAllText("$prog\my notes.txt", 'mine')
        $was = @(State $root)
        [void](Setup $v2 $root @() "${b}:kill")
        Ok (Test-Path -LiteralPath "$prog.update") "${b}: cut off in the middle"
        if ($b -in 'unpack', 'closed') { Ok ([IO.File]::ReadAllText("$prog\app\index.html") -eq 'one') "${b}: the old version is there and whole meanwhile" }
        if ($by -eq 'the next sign-in') {
          $code = Start-Line (Get-Key $once 'Redline Setup')
          Ok ($code -eq 0) "${b}: the repair at $by ends with 0 ($code)"
          if ($b -in 'unpack', 'closed', 'swap') { Same $was @(State $root) "${b}: the old version is back, exactly" }
          else {
            Ok ([IO.File]::ReadAllText("$prog\app\index.html") -eq 'two' -and (Get-Key $entry 'DisplayVersion') -eq '1.1.0' -and (Link "$root\Start Menu") -and (Link "$root\Desktop")) "${b}: the new version is whole and known to Windows"
            Ok (-not (Test-Path -LiteralPath "$prog\app\old") -and [IO.File]::ReadAllText("$prog\my notes.txt") -eq 'mine') "${b}: the old files are gone, the person's own is there"
          }
          Ok (-not (Test-Path -LiteralPath "$prog.update") -and -not (Get-Key $once 'Redline Setup')) "${b}: nothing is left of the work"
          Ok (Temp-Empty) "${b}: nor of the repair"
        } elseif ($by -eq 'the next setup') {
          $code = Setup $v2 $root
          Ok ($code -eq 0 -and [IO.File]::ReadAllText("$prog\app\index.html") -eq 'two' -and [IO.File]::ReadAllText("$prog\my notes.txt") -eq 'mine' -and -not (Test-Path -LiteralPath "$prog.update") -and -not (Get-Key $once 'Redline Setup')) "${b}: $by puts it right ($code $words)"
        } else {
          Remove-Item -LiteralPath "$prog\my notes.txt", "$prog.update\old\my notes.txt" -ErrorAction SilentlyContinue
          $code = Setup $v2 $root '/uninstall'
          Ok ($code -eq 0) "${b}: $by works at once ($code $words)"
          Same @() (@(Files $root) + @(Keys '')) "${b}: and leaves nothing"
        }
        Clear-All $root
      }
    }
  }

  if (Part 'A first install that breaks or is cut off') {
    foreach ($b in 'unpack:full', 'swap:fail', 'swapped:fail', 'register:fail') {
      $code = Setup $v1 $root @() $b
      Ok ($code -eq 1) "$b ends with 1"
      Same @() (@(Files $root) + @(Keys '')) "$b leaves nothing"
    }
    foreach ($b in 'unpack', 'swap') {
      [void](Setup $v1 $root @() "${b}:kill")
      $code = Start-Line (Get-Key $once 'Redline Setup')
      Ok ($code -eq 0) "${b}: cut off, the next sign-in tidies up"
      Same @() (@(Files $root) + @(Keys '')) "${b}: and leaves nothing"; [void](Temp-Empty)
    }
    foreach ($b in 'swapped', 'register') {
      [void](Setup $v1 $root @() "${b}:kill")
      $code = Start-Line (Get-Key $once 'Redline Setup')
      Ok ($code -eq 0 -and (Link "$root\Start Menu") -and (Get-Key $entry 'DisplayVersion') -eq '1.0.0' -and -not (Test-Path -LiteralPath "$prog.update")) "${b}: cut off after the files were in place, the next sign-in finishes it"
      Clear-All $root
    }
  }

  if (Part 'What Windows makes of it') {
    # Asks the shell itself which programs it offers for a PDF, in a small program for which the test's keys stand in for the real ones
    [IO.File]::WriteAllText("$Work\Shell.cs", @'
using System; using System.Runtime.InteropServices; using Microsoft.Win32;
static class Shell {
  [DllImport("advapi32.dll")] static extern int RegOverridePredefKey(IntPtr key, IntPtr by);
  [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SHAssocEnumHandlers(string kind, int which, out IAll all);
  [ComImport, Guid("973810ae-9599-4b88-9e4d-6ee98c9552da"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IAll { [PreserveSig] int Next(int n, out IOne one, out int got); }
  [ComImport, Guid("F04061AC-1659-4a3f-A954-775AA57FC083"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IOne {
    [PreserveSig] int GetName([MarshalAs(UnmanagedType.LPWStr)] out string s); [PreserveSig] int GetUIName([MarshalAs(UnmanagedType.LPWStr)] out string s);
    [PreserveSig] int GetIconLocation([MarshalAs(UnmanagedType.LPWStr)] out string s, out int i); [PreserveSig] int IsRecommended(); }
  [STAThread] static void Main(string[] a) {
    RegistryKey user = Registry.CurrentUser.OpenSubKey(a[0], true), classes = Registry.CurrentUser.OpenSubKey(a[0] + "\\Software\\Classes", true);
    RegOverridePredefKey(new IntPtr(unchecked((int)0x80000001)), user.Handle.DangerousGetHandle()); RegOverridePredefKey(new IntPtr(unchecked((int)0x80000000)), classes.Handle.DangerousGetHandle());
    IAll all; IOne one; int got, i; string exe, name, icon;
    if (SHAssocEnumHandlers(".pdf", 0, out all) != 0) return;
    while (all.Next(1, out one, out got) == 0 && got == 1) { one.GetName(out exe); one.GetUIName(out name); one.GetIconLocation(out icon, out i); Console.WriteLine(name + "|" + (one.IsRecommended() == 0) + "|" + (icon == exe) + "|" + exe.EndsWith("\\Programs\\Redline\\Redline.exe")); }
  }
}
'@)
    & $csc /nologo "/out:$Work\Shell.exe" "$Work\Shell.cs"
    $mine = $Keys; $Keys = "$mine\Software"
    $code = Setup $v1 $root
    $said = @(& "$Work\Shell.exe" $mine)
    Ok ($code -eq 0 -and $said.Count -eq 1 -and $said[0] -eq 'Redline|True|True|True') "Open with offers Redline once, by its name and with its icon: $said"
    $code = Setup $v1 $root '/uninstall'
    [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey("$Keys\Classes").Dispose()          # the removal has taken it away
    $said = @(& "$Work\Shell.exe" $mine)
    Ok ($code -eq 0 -and -not ($said -like 'Redline*')) 'and no more when it is removed'
    $Keys = $mine; Clear-All $root
  }

  if (Part 'Twice at the same time') {
    Open-Window $v1 $root
    $code = Setup $v2 $root
    Ok ($code -eq 5 -and -not (Test-Path -LiteralPath $prog)) "a second one ends with 5 and changes nothing: $words"
    $second = Start-Setup $v2 $root
    Ok ($second.WaitForExit(15000) -and $second.ExitCode -eq 5) 'a second window does not open'
    [Help]::CloseWindow([Help]::Window($script:proc.Id))
    Ok ((Ended) -eq 3) 'the first one, closed without installing, ends with 3'
    Same @() (@(Files $root) + @(Keys '')) 'and has changed nothing'
    Clear-All $root
  }

  if (Part 'A damaged or a wicked setup') {
    [void](Setup $v1 $root); $was = @(State $root)
    $whole = [IO.File]::ReadAllBytes($v2)
    # The program inside is one long run of packed bytes in the middle of the file
    $b = [byte[]]$whole.Clone(); $at = [int]($b.Length * 0.6); $b[$at] = $b[$at] -bxor 1; [IO.File]::WriteAllBytes("$Work\changed.exe", $b)
    $code = Setup "$Work\changed.exe" $root
    Ok ($code -eq 6) "one bit changed: $words"
    foreach ($part in 0.3, 0.7, 0.99) {
      [IO.File]::WriteAllBytes("$Work\cut.exe", [byte[]]$whole[0..([int]($whole.Length * $part))])
      try { $code = Setup "$Work\cut.exe" $root } catch { $code = 'Windows does not start it' }
      Ok ($code -eq 6 -or $code -is [string] -and $code -ne 'hangs') "cut off at $($part * 100) %: $code"
    }
    $wicked = [ordered]@{ 'up' = '../../../out.txt'; 'up inside' = 'app/../../../../out.txt'; 'backslashes' = '..\..\..\out.txt'; 'drive' = 'C:/out.txt'; 'root' = '/out.txt'; 'share' = '//server/x/out.txt'; 'stream' = 'app/a.txt:out'
      'device' = 'app/nul.txt'; 'dot at the end' = 'app /out.txt.'; 'its own list' = 'setup.txt'; 'the same name twice' = 'REDLINE.EXE'; 'a folder' = 'app/' }
    foreach ($w in $wicked.Keys) {
      $zip = "$Work\wicked.zip"
      $s = [IO.File]::Open($zip, 'Create'); $z = New-Object IO.Compression.ZipArchive($s, [IO.Compression.ZipArchiveMode]::Create)
      foreach ($n in 'Redline.exe', 'Uninstall.exe', $wicked[$w]) { $t = $z.CreateEntry($n).Open(); $t.WriteByte(65); $t.Dispose() }
      $z.Dispose(); $s.Dispose()
      New-Setup @('-Package', $zip, '-Version', '6.6.6') "$Work\wicked.exe"
      $code = Setup "$Work\wicked.exe" $root
      Ok ($code -eq 6) "a name in it that is not plain ($w) is refused ($code $(if ($code -ne 6) { $words }))"
    }
    Same $was @(State $root) 'and none of them changed anything'
    Ok (@(Get-ChildItem -LiteralPath $Work, $root -Filter 'out.txt*' -Recurse).Count -eq 0) 'nothing was written anywhere else'
    # Somebody changed the list so that it leads out of the folder
    [IO.File]::WriteAllText("$root\precious.txt", 'x')
    $list = [IO.File]::ReadAllText("$prog\setup.txt").Replace("end`r`n", "file=..\..\precious.txt`r`nfile=$root\precious.txt`r`nend`r`n"); [IO.File]::WriteAllText("$prog\setup.txt", $list)
    $code = Setup $v1 $root '/uninstall'
    Ok ($code -eq 0 -and (Test-Path -LiteralPath "$root\precious.txt")) 'a changed list does not make it delete anything outside its folder'
    Clear-All $root
  }

  if (Part 'Folders that lead elsewhere') {
    $out = "$Work\outside"; New-Item -ItemType Directory "$out\js" -Force | Out-Null; [IO.File]::WriteAllText("$out\index.html", 'precious'); [IO.File]::WriteAllText("$out\js\main.js", 'precious')
    [void](Setup $v1 $root)
    Remove-Item -LiteralPath "$prog\app" -Recurse -Force; New-Item -ItemType Junction -Path "$prog\app".Replace('[', '`[').Replace(']', '`]') -Target $out | Out-Null
    New-Item -ItemType Directory "$data\WebView2\Default" -Force | Out-Null
    cmd /d /c mklink /j "$data\WebView2\Default\away" $out | Out-Null
    if (-not (Test-Path -LiteralPath "$prog\app\index.html")) { cmd /d /c mklink /j "$prog\app" $out | Out-Null }
    $code = Setup $v1 $root @('/uninstall', '/drawings:delete')
    Ok ($code -eq 0) "removes ($code $words)"
    Ok ([IO.File]::ReadAllText("$out\index.html") -eq 'precious' -and [IO.File]::ReadAllText("$out\js\main.js") -eq 'precious') 'what lies behind a junction is not touched, in the program and in the data'
    Ok (-not (Test-Path -LiteralPath $data)) 'the data folder is gone'
    Clear-All $root
    New-Item -ItemType Directory "$root\Programs" | Out-Null; cmd /d /c mklink /j "$prog" $out | Out-Null
    $code = Setup $v1 $root
    Ok ($code -eq 1 -and @(Get-ChildItem -LiteralPath $out).Count -eq 2) "a program folder that is a junction is refused: $words"
    cmd /d /c rmdir "$prog"
    Clear-All $root
    [void](Setup $v1 $root)
    [void](Setup $v2 $root @() 'swapped:kill'); cmd /d /c mklink /j "$prog.update\old\app\js\away" $out | Out-Null
    $code = Start-Line (Get-Key $once 'Redline Setup')
    Ok ($code -eq 0 -and (Test-Path -LiteralPath "$out\index.html")) 'nor is one followed while tidying up after an update'
    Clear-All $root; Remove-Item -LiteralPath $out -Recurse
  }

  if (Part 'Long paths') {
    # kits\built-in.redlinekit is the longest name, 24 letters
    $just = "$Work\" + ('l' * (259 - 25 - '\Programs\Redline'.Length - $Work.Length - 1))
    $code = Setup $v1 $just; Ok ($code -eq 0) "the longest path that Windows starts a program from works ($code $words)"
    $code = Setup $v2 $just; Ok ($code -eq 0) "and is updated, although the folder of the work is longer ($code $words)"
    $deep = "$just\Redline\WebView2" + ("\" + 'd' * 60) * 5; [void][IO.Directory]::CreateDirectory([Help]::Long($deep)); [IO.File]::WriteAllText([Help]::Long("$deep\drawing"), 'x'); [IO.File]::SetAttributes([Help]::Long("$deep\drawing"), 'ReadOnly')
    $code = Setup $v2 $just @('/uninstall', '/drawings:delete')
    Ok ($code -eq 0) "drawings $($deep.Length) letters deep are deleted ($code $words)"
    Same @() (@(Files $just) + @(Keys '')) 'nothing is left'
    Clear-All $just
    $code = Setup $v1 ($just + 'x'); Ok ($code -eq 1) "one letter more is refused: $($words.Substring(0, [math]::Min(60, $words.Length)))"
    Same @() (@(Files ($just + 'x')) + @(Keys '')) 'and nothing was made'
  }

  if (Part 'Removing') {
    function Fill { New-Item -ItemType Directory "$data\WebView2\Default" -Force | Out-Null; [IO.File]::WriteAllText("$data\WebView2\Default\drawing", 'kept'); New-Item -ItemType Directory "$data\Exports" | Out-Null; foreach ($f in 'window.txt', 'redline.log', 'write-test-0.tmp') { [IO.File]::WriteAllText("$data\$f", 'x') } }
    [void](Setup $v1 $root); Fill; $kept = @(Files $data)
    $hold = [IO.File]::Open("$prog\Redline.exe", 'Open', 'Read', 'Read'); $was = @(State $root)
    $code = Setup $v1 $root @('/uninstall', '/drawings:delete'); $hold.Close()
    Ok ($code -eq 1) "a file held open: $words"
    Same $was @(State $root) 'Redline, its entry and the drawings are all still there'
    $hold = [IO.File]::Open("$data\WebView2\Default\drawing", 'Open', 'Read', 'Read')
    $code = Setup $v1 $root @('/uninstall', '/drawings:delete'); $hold.Close()
    Ok ($code -eq 1) "drawings in use: $words"
    Same $was @(State $root) 'nothing is gone'
    [void](Setup $v1 $root '/uninstall' 'remove:kill')
    Ok ((Get-Key $entry 'UninstallString') -and (Test-Path -LiteralPath "$prog\Uninstall.exe")) 'cut off in the middle, it can be started again from Installed apps'
    $code = Start-Line (Get-Key $entry 'QuietUninstallString')
    Ok ($code -eq 0) "and then finishes ($code)"
    Same $kept @(Files $data) 'the drawings are kept, untouched'
    Same @('Redline\') @((Files $root) -match '^[^\\]+\\$') 'and nothing else is left in the folder'
    Same @() @(Keys '') 'nor in the keys'
    $code = Setup $v1 $root '/uninstall'; Ok ($code -eq 1) "removing what is not there: $words"
    [void](Setup $v1 $root); New-Item -ItemType Directory "$data\WebView2.removing" | Out-Null; [IO.File]::WriteAllText("$data\of somebody else.txt", 'x')
    $code = Setup $v1 $root @('/uninstall', '/drawings:delete')
    Ok ($code -eq 0) "with the drawings ($code $words)"
    Same @('of somebody else.txt') (@(Files $data) -replace ' [0-9A-F-]{17}$', '') 'a file in the data folder that Redline did not make stays'
    [void](Temp-Empty); Clear-All $root
  }

  if (Part 'Lines it does not know') {
    foreach ($a in @('/root:C:\x'), @("/keys:$Keys"), @("/root:$root", '/keys:Software\Microsoft'), @("/root:$root", "/keys:$Keys", '/wat'), @("/root:$root", "/keys:$Keys", '/desktop:maybe'), @()) {
      $p = [Help]::Start($v1, @('/quiet') + $a); [void]$p.WaitForExit(20000)
      Ok ($p.ExitCode -eq 2) "$(if ($a.Count) { $a[-1] } else { 'a test without /root:' }) ends with 2"
    }
    Same @() (@(Files $root) + @(Keys '')) 'and does nothing'
  }

  if (Part 'The window') {
    Open-Window $v1 $root
    Ok (Wait-Until { (Texts) -contains 'Install Redline' -and (Texts) -contains $prog } 5) 'says what it does and where it goes'
    Ok ((Control 'Shortcut on the desktop' 44).On -and (Control 'Offer Redline under Open with for PDF files' 44).On) 'both boxes are ticked'
    Ok ((Control 'Install' 43).About -like 'Install Redline. Opens PDF drawings*') 'whoever hears it hears what the page says with the first button'
    (Control 'Shortcut on the desktop' 44).Press()
    Press 'Install'
    Ok (Says 'Redline is installed') 'installs'
    Ok (-not (Link "$root\Desktop") -and (Link "$root\Start Menu")) 'as ticked'
    Press 'Open Redline'
    Ok ((Ended) -eq 0) 'ends with 0'
    Ok (Wait-Until { Test-Path -LiteralPath "$data\started.txt" }) 'and Redline is open'
    New-Item -ItemType Directory "$data\WebView2" -Force | Out-Null; [IO.File]::WriteAllText("$data\WebView2\drawing", 'kept'); [IO.File]::WriteAllText("$data\refuse", '')
    Open-Window $v2 $root
    Ok (Wait-Until { (Texts) -contains 'Update Redline' -and ((Texts) -like '*1.0.0*1.1.0*') } 5) 'the next one says that it updates, and from what to what'
    Ok (-not (Control 'Shortcut on the desktop' 44).On) 'and remembers the box'
    Press 'Update'
    Ok (Says 'Redline is still open') 'if Redline does not close, it says so'
    Ok (Says 'as it was') 'and that nothing has changed'
    Remove-Item -LiteralPath "$data\refuse"
    Press 'Try again'
    Ok (Says 'Redline is now version 1.1.0') 'Try again does it at once, and it works'
    Press 'Close'; Ok ((Ended) -eq 0) 'ends with 0'
    Open-Window $v2 $root; Ok (Says 'Install Redline again') 'the same version again says so'; [Help]::CloseWindow([Help]::Window($script:proc.Id)); [void](Ended)
    $env:REDLINE_TEST_BREAK = 'unpack:fail'
    try { Open-Window $v2 $root } finally { $env:REDLINE_TEST_BREAK = $null }
    Press 'Install again'
    Ok (Says 'Something stopped it that the setup did not expect.') 'a fault nobody foresaw is said in words'
    Ok ((Wait-Until { (Texts) -contains 'Code 5664' } 5) -and -not ((Texts) -like '*Exception*')) 'with its number in the small print'
    Press 'Try again'
    Ok (Says 'Redline is installed again') 'and Try again does it at once'
    Press 'Close'; Ok ((Ended) -eq 0) 'ends with 0'
    Open-Window $v1 $root; Ok (Says 'Go back to Redline 1.0.0') 'an older one says that it goes back'; [Help]::CloseWindow([Help]::Window($script:proc.Id)); [void](Ended)
    Open-Window "$prog\Uninstall.exe" $root @('/uninstall')
    [void](Wait-Until { $script:dots = @([Help]::Things($script:win) | Where-Object Role -eq 45); $script:dots.Count -eq 2 -and $script:dots[0].On } 5); $dots = $script:dots
    Ok ($dots.Count -eq 2 -and $dots[0].Name -like 'No*' -and $dots[0].On -and -not $dots[1].On) 'removing asks about the drawings, No first and chosen'
    Press 'Cancel'; Ok ((Ended) -eq 3 -and (Test-Path -LiteralPath "$prog\Redline.exe")) 'called off: 3, and all is there'
    Open-Window "$prog\Uninstall.exe" $root @('/uninstall')
    (Control 'Yes, delete them for good' 45).Press(); Ok (Control 'Yes, delete them for good' 45).On 'Yes can be chosen'
    Press 'Remove'
    Ok (Says 'Redline is removed') 'removes, started from its own folder'
    Press 'Close'; Ok ((Ended) -eq 0) 'ends with 0'
    Remove-Item -LiteralPath "$data\started.txt" -ErrorAction SilentlyContinue; Remove-Item -LiteralPath $data -ErrorAction SilentlyContinue
    Same @() (@(Files $root) + @(Keys '')) 'nothing is left'
    Ok (Temp-Empty) 'also not of the remover'
    $b = [IO.File]::ReadAllBytes($v1); $at = [int]($b.Length * 0.6); $b[$at] = $b[$at] -bxor 1; [IO.File]::WriteAllBytes("$Work\changed 1.exe", $b)
    Open-Window "$Work\changed 1.exe" $root; Ok (Says 'This setup file is damaged') 'a damaged file says so in a window'; Press 'Close'; Ok ((Ended) -eq 6) 'and ends with 6'
    Clear-All $root
  }

  if ($Program -and (Part 'The real program')) {
    $Program = (Get-Item -LiteralPath $Program).FullName
    $r1 = "$Work\real 1.exe"; $r2 = "$Work\real 2.exe"
    New-Setup @('-Folder', $Program, '-Version', '0.0.1') $r1; New-Setup @('-Folder', $Program, '-Version', '0.0.2') $r2
    $clock = [Diagnostics.Stopwatch]::StartNew(); $code = Setup $r1 $root; Ok ($code -eq 0) "installs in $([math]::Round($clock.Elapsed.TotalSeconds, 1)) s ($code $words)"
    Same (@(Files $Program)) (@(Files $prog) -notmatch '^(setup\.txt|Uninstall\.exe) ') 'the folder is the one that was built'
    $s = Link "$root\Start Menu"
    $run = [Help]::Start($s.Target, @('--data', $data))
    Ok (Wait-Until { (Test-Path -LiteralPath "$data\WebView2") -and [Help]::Window($run.Id) -ne 0 } 60) 'starts by its shortcut and makes its data folder'
    Start-Sleep 5
    $code = Setup $r2 $root
    Ok ($code -eq 0 -and $run.HasExited -and (Get-Key $entry 'DisplayVersion') -eq '0.0.2') "is updated while it is open ($code $words)"
    $run = [Help]::Start("$prog\Redline.exe", @('--data', $data)); [void](Wait-Until { [Help]::Window($run.Id) -ne 0 } 60); Start-Sleep 5
    $code = Start-Line ((Get-Key $entry 'QuietUninstallString') + ' /drawings:delete')
    Ok ($code -eq 0 -and $run.HasExited) "is removed while it is open, with the drawings ($code)"
    $left = @(Files $root); if ($left) { Write-Host "        $($left -join "`n        ")" }
    Same @() @((Files $root) -notmatch '\\asked\.log |^Redline\\$') 'nothing is left but what the test itself makes'
    Same @() @(Keys '') 'nor in the keys'
    Ok (Temp-Empty) 'nor of the remover'
    Clear-All $root
  }

  if ($Program -and (Part 'Over the released 0.7.0')) {
    # 0.7.0 as it was released (its commit, built here), at work with two drawings; then this one's setup, twice
    $Program = (Get-Item -LiteralPath $Program).FullName; $top = Split-Path -Parent $here; $old = "$Work\v070"; $now = (Get-Item "$Program\Redline.exe").VersionInfo.ProductVersion
    & git -C $top archive --format=zip -o "$old.zip" f53f89b; Expand-Archive "$old.zip" $old; Copy-Item "$top\desktop\lib" "$old\desktop\lib" -Recurse
    & powershell -NoProfile -ExecutionPolicy Bypass -File "$old\desktop\build.ps1" | Out-Null
    $r1 = "$Work\released.exe"; $r2 = "$Work\this.exe"; New-Setup @('-Folder', "$old\desktop\out\Redline", '-Version', '0.7.0') $r1; New-Setup @('-Folder', $Program, '-Version', $now) $r2
    foreach ($n in 'E601 Power', 'E602 Data') { Copy-Item "$here\test-2page.pdf" "$Work\$n.pdf" }; $sums = { @(Get-FileHash "$Work\E60*.pdf" | ForEach-Object Hash) -join ' ' }; $was = & $sums
    $l = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Loopback), 0; $l.Start(); $port = $l.LocalEndpoint.Port; $l.Stop()
    # No connection: the live site is never asked for anything
    $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=$port --disable-features=CalculateNativeWinOcclusion --host-resolver-rules=`"MAP * ~NOTFOUND`""
    function Page([string]$js) {
      [IO.File]::WriteAllText("$Work\page.js", "const list = () => app.tabs.list.map(t => t.name.slice(0, 4) + (t.dirty ? '*' : '')).join(' '), at = n => until(() => app.doc && app.doc.name.startsWith(n) && app.doc.pageInfo && !document.querySelector('#layer.loading'), 20000);`n$js")
      foreach ($said in @(& node "$here\desktop-drive.mjs" --port $port --shots $Work "$Work\page.js" 2>&1 | ForEach-Object { "$_" })) { if ($said -like 'ok    *') { Ok $true $said.Substring(6) } elseif ($said -like 'FAIL*') { Ok $false $said.Substring(6) } }
    }
    $box = "ok(await until(() => { const s = document.getElementById('sheet'); return !s.hidden && s.innerText.includes('Save before closing?'); }), 'the cross: it asks about the two PDFs');"
    try {
      $code = Setup $r1 $root; Ok ($code -eq 0 -and (Get-Key $entry 'DisplayVersion') -eq '0.7.0') "0.7.0 is installed ($code $words)"
      $run = [Help]::Start("$prog\Redline.exe", @('--data', $data, "$Work\E601 Power.pdf", "$Work\E602 Data.pdf"))
      Page "await until(() => app.tabs.list.length === 2, 20000); await at('E602'); await until(() => navigator.serviceWorker.controller); for (const t of app.tabs.list) { app.tabs.show(t.id); await at(t.name); const r = document.getElementById('stage').getBoundingClientRect(), ev = (type, x, y) => cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 }); app.setTool('rect'); await ev('mousePressed', r.x + 300, r.y + 200); for (let i = 1; i < 6; i++) await ev('mouseMoved', r.x + 300 + 20 * i, r.y + 200 + 12 * i); await ev('mouseReleased', r.x + 400, r.y + 260); await until(() => app.markups.length === 1); } app.setTool('select'); app.prefs.author = 'Tester'; app.savePrefs(); ok(app.version === '0.7.0' && list() === 'E601* E602*', app.version + ' with two drawings, each with a markup that its PDF does not have (' + list() + ')');"
      $code = Setup $r2 $root; Ok ($code -eq 0 -and $run.HasExited -and (Get-Key $entry 'DisplayVersion') -eq $now) "the setup of $now goes over it while it is open ($code $words)"
      Same (@(Files $Program)) (@(Files $prog) -notmatch '^(setup\.txt|Uninstall\.exe) ') 'the folder is the new one, and nothing of the old is left in it'
      $run = [Help]::Start("$prog\Redline.exe", @('--data', $data))
      [IO.File]::WriteAllText("$Work\bare.js", "log('version ' + (window.redline ? window.redline.version : '-'));")
      Ok (Wait-Until { (@(& node "$here\desktop-drive.mjs" --port $port --bare --shots $Work "$Work\bare.js" 2>&1) -join ' ') -match "version $([regex]::Escape($now))" } 12) 'the app moves on to the new version by itself (if not: was app/sw.js made anew before the program was built?)'
      Page "await at('E60'); await until(() => list() === 'E601* E602*', 15000); ok(list() === 'E601* E602*' && app.prefs.author === 'Tester', 'both tabs are there with their dots, and the settings (' + list() + ')'); for (const t of app.tabs.list) { app.tabs.show(t.id); await at(t.name); ok(app.markups.length === 1 && app.doc.pdf.numPages === 2, t.name + ': its pages and its markup'); }"
      Ok ((& $sums) -eq $was) 'no PDF was touched'
      # Once more, while it asks whether to save
      $more = [Help]::Start("$prog\Redline.exe", @('--data', $data, "$Work\E601 Power.pdf", "$Work\E602 Data.pdf")); [void]$more.WaitForExit(20000)
      Page "ok(await until(async () => (await app.tabs.lacking()).length === 2, 15000), 'both PDFs are opened again');"
      [void][Help]::PostClose([Help]::Window($run.Id)); Page $box
      $clock = [Diagnostics.Stopwatch]::StartNew(); $code = Setup $r2 $root
      Ok ($code -eq 0 -and $run.HasExited) "the setup does not wait behind that question ($code $words, $([math]::Round($clock.Elapsed.TotalSeconds, 1)) s)"
      $run = [Help]::Start("$prog\Redline.exe", @('--data', $data)); Page "await at('E60'); ok(await until(() => list() === 'E601* E602*', 15000), 'and everything is there after it (' + list() + ')');"
      Ok ((& $sums) -eq $was) 'no PDF was touched'
      $code = Start-Line ((Get-Key $entry 'QuietUninstallString') + ' /drawings:delete'); Ok ($code -eq 0 -and $run.HasExited) "removed ($code)"
    } finally { $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = $null; if ($run -and -not $run.HasExited) { $run.Kill() } }
    Clear-All $root
  }
} finally {
  if ($script:proc -and -not $script:proc.HasExited) { $script:proc.Kill(); $script:proc.WaitForExit() }
  if (-not $Keep) {
    Clear-All $root
    Start-Sleep -Milliseconds 300
    if ([IO.Directory]::Exists($Work)) { cmd /d /c rmdir /s /q ([Help]::Long($Work)) }
    Ok (-not [IO.Directory]::Exists($Work) -and -not ([Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($Keys))) 'the test itself has left nothing' | Out-Null
  }
}
if (-not $Program) { Write-Host "`nOnly the stand-in was used. With the real program: -Program desktop\out\Redline" }
Write-Host "`n$($script:good) ok, $($script:bad.Count) failed"
$script:bad | ForEach-Object { Write-Host "  $_" -ForegroundColor Red }
exit [int]($script:bad.Count -gt 0)
