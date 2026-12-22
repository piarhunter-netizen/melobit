param(
  [Parameter(Mandatory = $true)]
  [string]$RepoUrl,
  [string]$VpsUrl = "http://147.78.66.109",
  [switch]$SkipMediaSync
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host "=== MeloBit -> GitHub Pages Demo Publisher ===" -ForegroundColor Cyan
Write-Host "Project: $ProjectRoot"

# 1. Optional: pull 4 real Suno V6 MP3 tracks & covers from VPS so clients hear real songs
if (-not $SkipMediaSync) {
  $mediaDir = Join-Path $ProjectRoot "frontend\public\demo-media"
  New-Item -ItemType Directory -Force -Path $mediaDir | Out-Null
  Write-Host "`n[1/4] Downloading 4 real Suno V6 tracks & covers from $VpsUrl ..." -ForegroundColor Yellow
  try {
    $tracks = Invoke-RestMethod -Uri "$VpsUrl/api/tracks?limit=4" -TimeoutSec 20
    $idx = 1
    foreach ($tr in $tracks) {
      if ($idx -gt 4) { break }
      if ($tr.audio_url) {
        $audioUri = if ($tr.audio_url -match "^https?://") { $tr.audio_url } else { "$VpsUrl$($tr.audio_url)" }
        Invoke-WebRequest -Uri $audioUri -OutFile (Join-Path $mediaDir "track-$idx.mp3") -TimeoutSec 40
      }
      if ($tr.cover_url) {
        $coverUri = if ($tr.cover_url -match "^https?://") { $tr.cover_url } else { "$VpsUrl$($tr.cover_url)" }
        Invoke-WebRequest -Uri $coverUri -OutFile (Join-Path $mediaDir "cover-$idx.jpg") -TimeoutSec 20
      }
      Write-Host "  Saved track-$idx.mp3 ($($tr.title))" -ForegroundColor Green
      $idx++
    }
  } catch {
    Write-Host "  Warning: could not download media from VPS ($($_.Exception.Message)). Demo will use built-in browser synth audio." -ForegroundColor DarkYellow
  }
} else {
  Write-Host "`n[1/4] Skipping VPS media sync (-SkipMediaSync)." -ForegroundColor Gray
}

# 2. Initialize git repo if needed
Write-Host "`n[2/4] Preparing Git repository..." -ForegroundColor Yellow
if (-not (Test-Path (Join-Path $ProjectRoot ".git"))) {
  git init -b main
} else {
  git branch -M main
}

# Safety check: never stage .env files
if (Test-Path (Join-Path $ProjectRoot ".env")) {
  git rm --cached .env 2>$null | Out-Null
}

# 3. Commit
Write-Host "`n[3/4] Committing files..." -ForegroundColor Yellow
git add -A
$status = git status --porcelain
if ($status) {
  git commit -m "Deploy MeloBit interactive GitHub Pages demo"
} else {
  Write-Host "  Nothing new to commit." -ForegroundColor Gray
}

# 4. Push to GitHub
Write-Host "`n[4/4] Pushing to $RepoUrl ..." -ForegroundColor Yellow
$existingRemote = git remote get-url origin 2>$null
if ($LASTEXITCODE -eq 0 -and $existingRemote) {
  git remote set-url origin $RepoUrl
} else {
  git remote add origin $RepoUrl
}
git push -u origin main

Write-Host "`nDone! Now open your repository on GitHub:" -ForegroundColor Green
Write-Host "  Settings -> Pages -> Build and deployment -> Source: 'GitHub Actions'" -ForegroundColor Cyan
Write-Host "Within ~2 minutes your demo site will be live on HTTPS (*.github.io)." -ForegroundColor Green
