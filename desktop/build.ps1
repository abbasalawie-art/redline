# Builds the Windows program with the compiler that is part of Windows. Nothing is downloaded or installed.
#   powershell -NoProfile -ExecutionPolicy Bypass -File desktop/build.ps1 [-Kit <symbol set.redlinekit>]
# The result is the folder desktop/out/Redline: start Redline.exe there. desktop/build-setup.ps1 makes the setup from it.
param([string]$Kit)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $here
function Stop-Build([string]$why) { Write-Host $why -ForegroundColor Red; exit 1 }

# ---- what it needs ----
$csc = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path $csc)) { Stop-Build "The compiler of the .NET Framework is not at $csc. It is part of Windows 10 and 11." }

$sdk = '1.0.4402.50'
$get = @"
The program is written against Microsoft's WebView2 SDK, version $sdk. It is not in git. To put it in place:
  1. Get the package Microsoft.Web.WebView2, version $sdk, from nuget.org ("Download package") and unpack it: a .nupkg file is a zip.
  2. Copy these into $here\lib :
       lib\net462\Microsoft.Web.WebView2.Core.dll
       lib\net462\Microsoft.Web.WebView2.WinForms.dll
       runtimes\win-x64\native\WebView2Loader.dll
       LICENSE.txt   as "WebView2 LICENSE.txt"
       NOTICE.txt    as "WebView2 NOTICE.txt"
"@
$dlls = 'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll', 'WebView2Loader.dll'
$texts = 'WebView2 LICENSE.txt', 'WebView2 NOTICE.txt'
$lib = Join-Path $here 'lib'
foreach ($f in $dlls + $texts) { if (-not (Test-Path (Join-Path $lib $f))) { Stop-Build "desktop\lib\$f is missing.`n$get" } }
foreach ($f in $dlls) {
  $p = Join-Path $lib $f
  $s = Get-AuthenticodeSignature -LiteralPath $p
  if ($s.Status -ne 'Valid' -or $s.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation(,|$)') { Stop-Build "desktop\lib\$f does not carry a valid signature of Microsoft, so it is not used.`n$get" }
  $v = (Get-Item $p).VersionInfo.FileVersion
  if ($v -ne $sdk) { Stop-Build "desktop\lib\$f is version $v, not $sdk.`n$get" }
}

$main = [IO.File]::ReadAllText((Join-Path $root 'app\js\main.js'))
if ($main -notmatch "const VERSION = '(\d+\.\d+\.\d+)'") { Stop-Build 'No VERSION found in app\js\main.js.' }
$version = $Matches[1]
if ($Kit -and -not (Test-Path -LiteralPath $Kit -PathType Leaf)) { Stop-Build "There is no symbol set at $Kit" }

# The offline copy is made from the list in sw.js. A file that is not in it is missing as soon as there is no connection.
$sw = [IO.File]::ReadAllText((Join-Path $root 'app\sw.js'))
$listed = [regex]::Matches($sw, '"\./([^"]+)"') | ForEach-Object { $_.Groups[1].Value }
$app = Join-Path $root 'app'
$gone = @($listed | Where-Object { -not (Test-Path (Join-Path $app $_)) })
$new = @(Get-ChildItem (Join-Path $app 'js'), (Join-Path $app 'css') -File | ForEach-Object { $_.Directory.Name + '/' + $_.Name } | Where-Object { $listed -notcontains $_ })
if ($gone.Count) { Stop-Build ("app\sw.js lists files that are not there: " + ($gone -join ', ') + ". Run: node tools/build-sw.mjs") }

# ---- compile ----
$out = Join-Path $here 'out\Redline'
$work = Join-Path $here 'out\work'
if (Test-Path $out) {
  try { Remove-Item $out -Recurse -Force } catch { Stop-Build "desktop\out\Redline cannot be replaced. Is Redline.exe running from there? Close it and try again." }
}
New-Item -ItemType Directory -Force $out, $work | Out-Null
$stamp = Join-Path $work 'Version.cs'
[IO.File]::WriteAllText($stamp, "[assembly: System.Reflection.AssemblyVersion(`"$version.0`")]`r`n[assembly: System.Reflection.AssemblyFileVersion(`"$version.0`")]`r`n[assembly: System.Reflection.AssemblyInformationalVersion(`"$version`")]`r`n")
$sources = 'Redline.cs', 'Window.cs', 'OneWindow.cs', 'Files.cs', 'Folder.cs', 'Kept.cs', 'Look.cs', 'Ask.cs', 'Log.cs', 'Test.cs' | ForEach-Object { Join-Path $here $_ }
$exe = Join-Path $out 'Redline.exe'
$options = @(
  '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/warn:4', '/warnaserror+', '/codepage:65001', "/out:$exe",
  "/win32icon:$(Join-Path $here 'Redline.ico')", "/win32manifest:$(Join-Path $here 'Redline.exe.manifest')",
  "/resource:$(Join-Path $here 'Redline.ico'),Redline.ico", "/resource:$(Join-Path $here 'page.js'),page.js",
  "/reference:$(Join-Path $lib 'Microsoft.Web.WebView2.Core.dll')", "/reference:$(Join-Path $lib 'Microsoft.Web.WebView2.WinForms.dll')",
  '/reference:System.dll', '/reference:System.Core.dll', '/reference:System.Drawing.dll', '/reference:System.Windows.Forms.dll', '/reference:System.Web.Extensions.dll'
)
& $csc $options $stamp $sources
if ($LASTEXITCODE -ne 0) { Stop-Build 'The program did not compile.' }
Remove-Item $work -Recurse -Force

# ---- put the folder together ----
foreach ($f in $dlls + $texts) { Copy-Item (Join-Path $lib $f) $out }
Copy-Item $app (Join-Path $out 'app') -Recurse
$kits = Join-Path $out 'app\kits'
if (Test-Path $kits) { Remove-Item $kits -Recurse -Force }          # a symbol set lies beside the app, never in it
if ($Kit) {
  New-Item -ItemType Directory -Force (Join-Path $out 'kits') | Out-Null
  Copy-Item -LiteralPath $Kit (Join-Path $out 'kits\built-in.redlinekit')
}
$size = (Get-ChildItem $out -Recurse -File | Measure-Object Length -Sum).Sum
if ($new.Count) { Write-Host ("Note: app\sw.js does not list " + ($new -join ', ') + ". Run node tools/build-sw.mjs before this goes to anybody: without it the program does not start with no connection.") -ForegroundColor Yellow }
Write-Host ("Redline {0} is in {1} ({2:n1} MB){3}" -f $version, $out, ($size / 1MB), $(if ($Kit) { ', with a symbol set: private to this person' } else { '' }))
