# Makes desktop/Redline.ico from the app's own icon (app/icons/icon-512.png), 16 to 256 pixels:
#   powershell -NoProfile -ExecutionPolicy Bypass -File desktop/make-icon.ps1
# Windows shows icons with round corners and nothing behind them; the iPad cuts its own corners, so the app's picture has none.
# The small sizes are cut closer round the drawing: with the margin of the big one, lines would be thinner than a pixel.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$source = [System.Drawing.Image]::FromFile((Join-Path $here '..\app\icons\icon-512.png'))

function New-Picture([int]$side) {
  # Drawn four times as big and then made smaller: that gives smooth corners and even lines.
  $big = 4 * $side
  if ($side -le 24) { $crop = 420 } elseif ($side -le 48) { $crop = 452 } else { $crop = 512 }
  $from = New-Object System.Drawing.RectangleF ([float](245 - $crop / 2)), ([float](254 - $crop / 2)), $crop, $crop
  if ($crop -eq 512) { $from = New-Object System.Drawing.RectangleF 0, 0, 512, 512 }
  $b = New-Object System.Drawing.Bitmap $big, $big, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($b)
  $g.SmoothingMode = 'AntiAlias'; $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'
  $r = [float]($big * 0.4); $e = [float]($big - 0.4 * $big)
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $path.AddArc(0, 0, $r, $r, 180, 90); $path.AddArc($e, 0, $r, $r, 270, 90); $path.AddArc($e, $e, $r, $r, 0, 90); $path.AddArc(0, $e, $r, $r, 90, 90); $path.CloseFigure()
  $whole = New-Object System.Drawing.Bitmap $big, $big, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $w = [System.Drawing.Graphics]::FromImage($whole)
  $w.InterpolationMode = 'HighQualityBicubic'; $w.PixelOffsetMode = 'HighQuality'
  $w.Clear([System.Drawing.Color]::FromArgb(255, 0xe1, 0x1d, 0x2a))
  $w.DrawImage($source, (New-Object System.Drawing.RectangleF 0, 0, $big, $big), $from, 'Pixel')
  $w.Dispose()
  $brush = New-Object System.Drawing.TextureBrush $whole
  $g.FillPath($brush, $path)
  $g.Dispose()
  $small = New-Object System.Drawing.Bitmap $side, $side, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $s = [System.Drawing.Graphics]::FromImage($small)
  $s.InterpolationMode = 'HighQualityBicubic'; $s.PixelOffsetMode = 'HighQuality'; $s.CompositingMode = 'SourceCopy'
  $s.DrawImage($b, 0, 0, $side, $side)
  $s.Dispose(); $b.Dispose(); $whole.Dispose()
  return $small
}

# Up to 64 pixels as plain pictures, which every part of Windows reads; the two big ones as PNG, which keeps the file small.
function Get-Bytes([System.Drawing.Bitmap]$b) {
  $n = $b.Width; $m = New-Object System.IO.MemoryStream
  if ($n -gt 64) { $b.Save($m, [System.Drawing.Imaging.ImageFormat]::Png); return , $m.ToArray() }
  $w = New-Object System.IO.BinaryWriter $m
  $row = [int][Math]::Floor(($n + 31) / 32) * 4
  $w.Write([int]40); $w.Write([int]$n); $w.Write([int](2 * $n)); $w.Write([int16]1); $w.Write([int16]32)
  $w.Write([int]0); $w.Write([int]($n * $n * 4 + $row * $n)); $w.Write([int]0); $w.Write([int]0); $w.Write([int]0); $w.Write([int]0)
  for ($y = $n - 1; $y -ge 0; $y--) { for ($x = 0; $x -lt $n; $x++) { $w.Write($b.GetPixel($x, $y).ToArgb()) } }
  $w.Write((New-Object byte[] ($row * $n)))
  $w.Flush()
  return , $m.ToArray()
}

$sizes = 16, 20, 24, 32, 40, 48, 64, 128, 256
$parts = @()
foreach ($n in $sizes) { $p = New-Picture $n; $parts += , (Get-Bytes $p); $p.Dispose() }
$out = New-Object System.IO.MemoryStream
$w = New-Object System.IO.BinaryWriter $out
$w.Write([int16]0); $w.Write([int16]1); $w.Write([int16]$sizes.Count)
$at = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $w.Write([byte]($sizes[$i] % 256)); $w.Write([byte]($sizes[$i] % 256)); $w.Write([int16]0)
  $w.Write([int16]1); $w.Write([int16]32); $w.Write([int]$parts[$i].Length); $w.Write([int]$at)
  $at += $parts[$i].Length
}
foreach ($p in $parts) { $w.Write([byte[]]$p) }
$w.Flush()
[System.IO.File]::WriteAllBytes((Join-Path $here 'Redline.ico'), $out.ToArray())
$source.Dispose()
Write-Host ("Redline.ico written: {0} sizes, {1} KB" -f $sizes.Count, [int]($out.Length / 1024))
