$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$VpsUrl = "http://147.78.66.109"
$MediaDir = Join-Path $ProjectRoot "frontend\public\demo-media"

Set-Location $ProjectRoot
New-Item -ItemType Directory -Force -Path $MediaDir | Out-Null

Write-Host "Fetching track list from $VpsUrl ..." -ForegroundColor Cyan
$tracks = Invoke-RestMethod -Uri "$VpsUrl/api/tracks?sort=trending&limit=20" -TimeoutSec 25

$keywords = @("Неоновый", "Гроза", "Ночной", "Рождения")
$selected = @($null, $null, $null, $null)
$used = @{}

for ($i = 0; $i -lt 4; $i++) {
  foreach ($tr in $tracks) {
    if ($tr.audio_url -and ($tr.title -like "*$($keywords[$i])*") -and ($tr.title -notlike "*Альтернативная*") -and (-not $used.ContainsKey($tr.id))) {
      $selected[$i] = $tr
      $used[$tr.id] = $true
      break
    }
  }
}

for ($i = 0; $i -lt 4; $i++) {
  if ($null -eq $selected[$i]) {
    foreach ($tr in $tracks) {
      if ($tr.audio_url -and (-not $used.ContainsKey($tr.id))) {
        $selected[$i] = $tr
        $used[$tr.id] = $true
        break
      }
    }
  }
}

$count = 0
for ($i = 0; $i -lt 4; $i++) {
  $tr = $selected[$i]
  if ($null -eq $tr) { continue }
  $idx = $i + 1
  $audioUri = if ($tr.audio_url -match "^https?://") { $tr.audio_url } else { "$VpsUrl$($tr.audio_url)" }
  $coverUri = if ($tr.cover_url -and $tr.cover_url -match "^https?://") { $tr.cover_url } elseif ($tr.cover_url) { "$VpsUrl$($tr.cover_url)" } else { "" }

  $mp3Path = Join-Path $MediaDir "track-$idx.mp3"
  Invoke-WebRequest -Uri $audioUri -OutFile $mp3Path -TimeoutSec 60
  $kb = [math]::Round((Get-Item $mp3Path).Length / 1KB)
  Write-Host "  [OK] track-$idx.mp3 ($kb KB) — $($tr.title)" -ForegroundColor Green

  if ($coverUri) {
    $covPath = Join-Path $MediaDir "cover-$idx.jpg"
    Invoke-WebRequest -Uri $coverUri -OutFile $covPath -TimeoutSec 30
  }
  $count++
}

if ($count -eq 0) {
  Write-Error "No tracks downloaded from $VpsUrl"
}

Write-Host "`nCommitting and pushing $count real Suno V6 tracks to GitHub..." -ForegroundColor Cyan
git add -A
git commit -m "Bundle 4 real Suno V6 MP3 tracks and covers for GitHub Pages"
git push
Write-Host "Done! Wait ~1.5 min and press Ctrl+F5 on https://piarhunter-netizen.github.io/melobit/" -ForegroundColor Green
