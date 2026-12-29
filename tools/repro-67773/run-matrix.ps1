# Runs repro.js against several official Windows x64 node.exe builds, so that
# the result does not depend on the Node.js version installed on the machine.
#
#   powershell -ExecutionPolicy Bypass -File tools\repro-67773\run-matrix.ps1
#   powershell -ExecutionPolicy Bypass -File tools\repro-67773\run-matrix.ps1 -Versions v24.21.0 -Rounds 20000
#
# Binaries are downloaded once from https://nodejs.org/dist into
# %LOCALAPPDATA%\node-repro-67773 and reused afterwards.

param(
  # v22.23.2 is the version reported clean; the others are reported affected.
  [string[]]$Versions = @('v22.23.2', 'v24.21.0', 'v24.22.3', 'v26.13.1'),
  [int]$Rounds = 5000
)

$ErrorActionPreference = 'Stop'
$script = Join-Path $PSScriptRoot 'repro.js'
$cache = Join-Path $env:LOCALAPPDATA 'node-repro-67773'
$summary = @()

foreach ($version in $Versions) {
  $dir = Join-Path $cache $version
  $exe = Join-Path $dir 'node.exe'
  if (-not (Test-Path $exe)) {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    Write-Host "Downloading node.exe $version ..."
    Invoke-WebRequest -Uri "https://nodejs.org/dist/$version/win-x64/node.exe" -OutFile $exe
  }

  Write-Host "`n===== $version ====="
  & $exe $script "--rounds=$Rounds"
  $summary += [pscustomobject]@{
    Version = $version
    Result  = if ($LASTEXITCODE -eq 0) { 'PASS' } else { 'FAIL' }
  }
}

Write-Host "`n===== Summary ====="
$summary | Format-Table -AutoSize
