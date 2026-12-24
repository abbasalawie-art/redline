# Makes "Redline Setup.exe": one file that carries the whole program and installs it for the user who starts it. Nothing is downloaded.
#   powershell -NoProfile -ExecutionPolicy Bypass -File desktop/build-setup.ps1 [-Kit <symbol set.redlinekit>]
# Without -Kit there is no symbol set in it. With one the file is private to the person whose symbols they are.
#
# For tests/setup-test.ps1:
#   -Folder <program folder> -Version <x.y.z>   pack this folder and do not build the program
#   -Package <zip>                              take this zip as it is, whatever is in it
#   -Out <file>                                 write the setup there
param([string]$Kit, [string]$Folder, [string]$Version, [string]$Package, [string]$Out)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
function Stop-Build([string]$why) { Write-Host $why -ForegroundColor Red; exit 1 }

$csc = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path $csc)) { Stop-Build "The compiler of the .NET Framework is not at $csc. It is part of Windows 10 and 11." }

# ---- the program ----
if (-not $Folder -and -not $Package) {
  $more = @()
  if ($Kit) { $more = '-Kit', $Kit }
  & (Join-Path $env:windir 'System32\WindowsPowerShell\v1.0\powershell.exe') -NoProfile -ExecutionPolicy Bypass -File (Join-Path $here 'build.ps1') @more
  if ($LASTEXITCODE -ne 0) { Stop-Build 'The program was not built, so there is no setup.' }
  $Folder = Join-Path $here 'out\Redline'
  foreach ($f in 'Redline.exe', 'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll', 'WebView2Loader.dll', 'app\index.html', 'app\sw.js', 'app\js\main.js') {
    if (-not (Test-Path -LiteralPath (Join-Path $Folder $f))) { Stop-Build "desktop\out\Redline\$f is missing, so there is no setup." }
  }
} elseif ($Kit) { Stop-Build '-Kit goes into the program: it cannot be combined with -Folder or -Package.' }
if (-not $Version) {
  $main = [IO.File]::ReadAllText((Join-Path (Split-Path -Parent $here) 'app\js\main.js'))
  if ($main -notmatch "const VERSION = '(\d+\.\d+\.\d+)'") { Stop-Build 'No VERSION found in app\js\main.js.' }
  $Version = $Matches[1]
}
if ($Version -notmatch '^\d+\.\d+\.\d+$') { Stop-Build "$Version is not a version like 0.7.0." }

# The shortcut has to carry the identity the program gives itself, or the taskbar shows two icons. So it is read from there
if ([IO.File]::ReadAllText((Join-Path $here 'Redline.cs')) -notmatch 'const string Identity = "([A-Za-z0-9.]{3,100})"') { Stop-Build 'No Identity found in desktop\Redline.cs.' }
$identity = $Matches[1]

if (-not $Out) { $Out = Join-Path $here 'out\Redline Setup.exe' }
$Out = [IO.Path]::GetFullPath($Out)
$work = Join-Path (Split-Path -Parent $Out) ".setup-work-$PID"
New-Item -ItemType Directory -Force $work | Out-Null
$private = $false
try {
  # ---- compile: twice the same source, once without and once with the program in it ----
  Copy-Item -LiteralPath (Join-Path $here 'Redline.ico') (Join-Path $work 'icon.ico')
  Copy-Item -LiteralPath (Join-Path $here 'Setup.cs'), (Join-Path $here 'Setup.exe.manifest') $work
  function Compile([string]$name, [string]$title, [string]$hash) {
    $built = "[assembly: System.Reflection.AssemblyTitle(`"$title`")]`r`n[assembly: System.Reflection.AssemblyVersion(`"$Version.0`")]`r`n[assembly: System.Reflection.AssemblyFileVersion(`"$Version.0`")]`r`n" +
      "[assembly: System.Reflection.AssemblyInformationalVersion(`"$Version`")]`r`n" +
      "namespace Redline.Setup { static class Built { public const string Version = `"$Version`", Identity = `"$identity`"; public static readonly string PackageHash = `"$hash`"; } }`r`n"
    [IO.File]::WriteAllText((Join-Path $work 'Built.cs'), $built)
    $options = @('/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/warn:4', '/warnaserror+', '/codepage:65001', "/out:$name",
      '/win32icon:icon.ico', '/win32manifest:Setup.exe.manifest', '/resource:icon.ico,icon',
      '/reference:System.dll', '/reference:System.Core.dll', '/reference:System.Drawing.dll', '/reference:System.Windows.Forms.dll', '/reference:System.IO.Compression.dll')
    if ($hash) { $options += '/resource:package.zip,package' }
    # Started in its own folder with plain names: the compiler takes a comma in a path for the end of it
    Push-Location -LiteralPath $work
    try { & $csc $options 'Built.cs' 'Setup.cs' } finally { Pop-Location }
    if ($LASTEXITCODE -ne 0) { throw 'The setup did not compile.' }
  }
  Compile 'Uninstall.exe' 'Uninstall Redline' ''

  # ---- pack ----
  Add-Type -AssemblyName System.IO.Compression
  $zip = Join-Path $work 'package.zip'
  if ($Package) { Copy-Item -LiteralPath $Package $zip }
  else {
    $Folder = (Get-Item -LiteralPath $Folder).FullName.TrimEnd('\')
    if (-not (Test-Path -LiteralPath (Join-Path $Folder 'Redline.exe'))) { throw "There is no Redline.exe in $Folder." }
    $files = @(Get-ChildItem -LiteralPath $Folder -Recurse -File -Force | Sort-Object FullName)
    $private = @($files | Where-Object { $_.FullName.Substring($Folder.Length + 1) -like 'kits\*' }).Count -gt 0
    $stream = [IO.File]::Open($zip, 'Create')
    $pack = New-Object IO.Compression.ZipArchive($stream, [IO.Compression.ZipArchiveMode]::Create)
    try {
      foreach ($f in @($files) + @(Get-Item -LiteralPath (Join-Path $work 'Uninstall.exe'))) {
        $name = if ($f.FullName.StartsWith($work)) { $f.Name } else { $f.FullName.Substring($Folder.Length + 1).Replace('\', '/') }
        $entry = $pack.CreateEntry($name, [IO.Compression.CompressionLevel]::Optimal)
        $to = $entry.Open()
        try { $bytes = [IO.File]::ReadAllBytes($f.FullName); $to.Write($bytes, 0, $bytes.Length) } finally { $to.Dispose() }
      }
    } finally { $pack.Dispose(); $stream.Dispose() }
  }
  Compile 'Setup.exe' 'Redline Setup' (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
  Copy-Item -LiteralPath (Join-Path $work 'Setup.exe') $Out -Force
} catch { Stop-Build "$_" }
finally { Remove-Item -LiteralPath $work -Recurse -Force }

Write-Host ("Redline Setup {0} is {1} ({2:n1} MB)" -f $Version, $Out, ((Get-Item -LiteralPath $Out).Length / 1MB))
if ($private) { Write-Host 'PRIVATE: there is a symbol set in it that belongs to this person. Do not put this file on the web and do not hand it to anybody else.' -ForegroundColor Yellow }
else { Write-Host 'There is no symbol set in it.' }
