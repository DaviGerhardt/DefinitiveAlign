# Abre o instalador como uma pessoa faria e fotografa cada tela (no GitHub Actions).
$ErrorActionPreference = 'Stop'
if (-not $env:CI) { throw 'So no CI: este teste instala o DefinitiveAlign.' }
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
$ver = (Get-Content latest.json -Raw | ConvertFrom-Json).version
New-Item -ItemType Directory -Force fotos | Out-Null
$sh = New-Object -ComObject WScript.Shell
function Foto($n) {
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  $g = [System.Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
  $bmp.Save("$PWD/fotos/$n.png"); $g.Dispose(); $bmp.Dispose()
}
function Enter { $null = $sh.AppActivate('Instalar o DefinitiveAlign'); Start-Sleep -Milliseconds 400; $sh.SendKeys('~'); Start-Sleep -Milliseconds 1500 }
$exe = "out/DefinitiveAlign-Setup-v$ver.exe"
$null = Start-Process $exe; Start-Sleep 5
foreach ($i in 1..5) { Foto "1-boasvindas-$i"; Start-Sleep -Milliseconds 350 }
Enter; Foto '2-resumo'
Enter; Start-Sleep 4; Foto '3-fim'
Enter; Start-Sleep 1
if (-not (Test-Path "$env:APPDATA/Adobe/CEP/extensions/DefinitiveAlign/CSXS/manifest.xml")) { throw 'Nao instalou pela tela' }
# de novo, agora ja instalado: oferece reinstalar ou desinstalar
$null = Start-Process $exe; Start-Sleep 5
Enter; Foto '4-ja-instalado'
Get-Process | Where-Object { $_.ProcessName -like 'DefinitiveAlign-Setup*' } | Stop-Process -Force -ErrorAction SilentlyContinue
