param(
  [string]$ApiKey = $env:KIE_API_KEY
)

$ErrorActionPreference = "Stop"
if (-not $ApiKey) {
  Write-Error "Please pass -ApiKey 'YOUR_KIE_API_KEY' or set `$env:KIE_API_KEY"
}

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$MediaDir = Join-Path $ProjectRoot "frontend\public\demo-media"
$MetaFile = Join-Path $ProjectRoot "frontend\src\lib\realDemoTracks.json"
Set-Location $ProjectRoot
New-Item -ItemType Directory -Force -Path $MediaDir | Out-Null

$Headers = @{
  "Authorization" = "Bearer $ApiKey"
  "Content-Type"  = "application/json; charset=utf-8"
}
$Base = "https://api.kie.ai/api/v1"

try {
  $cr = Invoke-RestMethod -Uri "$Base/chat/credit" -Headers $Headers -Method Get -TimeoutSec 20
  Write-Host "Kie.ai credit balance: $($cr.data)" -ForegroundColor Cyan
} catch {
  Write-Host "Could not check credit balance (continuing)..." -ForegroundColor DarkYellow
}

$generatedMeta = @()

function Invoke-KieGeneration {
  param(
    [string]$Title,
    [string]$Genre,
    [string]$Style,
    [string]$Lyrics,
    [int]$SlotA,
    [int]$SlotB,
    [string]$GiftRecipient = "",
    [string]$GiftMessage = ""
  )

  Write-Host "`nCreating Suno V6 task: $Title ($Genre)..." -ForegroundColor Yellow
  $bodyObj = @{
    model = "ai-music-api/generate"
    input = @{
      custom_mode  = $true
      instrumental = $false
      model        = "V6"
      title        = $Title
      style        = $Style
      lyrics       = $Lyrics
    }
  }
  $jsonBytes = [System.Text.Encoding]::UTF8.GetBytes(($bodyObj | ConvertTo-Json -Depth 6))
  $createResp = Invoke-RestMethod -Uri "$Base/jobs/createTask" -Headers $Headers -Method Post -Body $jsonBytes -TimeoutSec 30
  if ($createResp.code -and $createResp.code -ne 200) {
    Write-Error "Kie.ai error ($($createResp.code)): $($createResp.msg)"
  }
  $taskId = $createResp.data.taskId
  if (-not $taskId) { Write-Error "Kie.ai did not return taskId" }
  Write-Host "  TaskId: $taskId — waiting for Suno V6 generation (usually 40-90 sec)..." -ForegroundColor Gray

  for ($attempt = 1; $attempt -le 48; $attempt++) {
    Start-Sleep -Seconds 5
    $stResp = Invoke-RestMethod -Uri "$Base/jobs/recordInfo?taskId=$taskId" -Headers $Headers -Method Get -TimeoutSec 25
    $st = $stResp.data
    $state = ([string]($st.state)).ToLower()
    if (-not $state) { $state = ([string]($st.status)).ToLower() }
    Write-Host "  [$attempt/48] status: $state" -ForegroundColor DarkGray

    if ($state -in @("success", "completed", "complete")) {
      $raw = $st.resultJson
      if (-not $raw) { $raw = $st.response }
      if ($raw -is [string]) { $resObj = $raw | ConvertFrom-Json } else { $resObj = $raw }

      $tracks = $resObj.data
      if (-not $tracks) { $tracks = $resObj.sunoData }
      if (-not $tracks) { $tracks = $resObj.tracks }
      if (-not $tracks -and $resObj.response) { $tracks = $resObj.response.sunoData }

      if (-not $tracks -or $tracks.Count -eq 0) {
        Write-Error "Task succeeded but returned no tracks"
      }

      $slots = @($SlotA, $SlotB)
      for ($i = 0; $i -lt [Math]::Min(2, $tracks.Count); $i++) {
        $item = $tracks[$i]
        $slot = $slots[$i]
        $streamUrl = if ($item.stream_audio_url) { $item.stream_audio_url } elseif ($item.streamAudioUrl) { $item.streamAudioUrl } else { "" }
        $audioUrl = if ($item.audioUrl) { $item.audioUrl } elseif ($item.audio_url) { $item.audio_url } else { "" }
        $coverUrl = if ($item.imageUrl) { $item.imageUrl } elseif ($item.image_url) { $item.image_url } else { "" }

        $mp3Path = Join-Path $MediaDir "track-$slot.mp3"
        $downloaded = $false
        foreach ($u in @($streamUrl, $audioUrl)) {
          if ($u -and -not $downloaded) {
            try {
              Invoke-WebRequest -Uri $u -OutFile $mp3Path -TimeoutSec 90
              if ((Get-Item $mp3Path).Length -gt 10000) { $downloaded = $true }
            } catch {
              Write-Host "  Retrying alternate audio URL..." -ForegroundColor DarkYellow
            }
          }
        }
        if (-not $downloaded) { Write-Error "Failed to download audio for slot $slot" }
        $kb = [math]::Round((Get-Item $mp3Path).Length / 1KB)
        Write-Host "  [OK] track-$slot.mp3 ($kb KB)" -ForegroundColor Green

        if ($coverUrl) {
          try {
            Invoke-WebRequest -Uri $coverUrl -OutFile (Join-Path $MediaDir "cover-$slot.jpg") -TimeoutSec 30
            Write-Host "  [OK] cover-$slot.jpg" -ForegroundColor Green
          } catch {
            Write-Host "  Warning: cover download failed for slot $slot" -ForegroundColor DarkYellow
          }
        }

        $dur = if ($item.duration) { [int]$item.duration } else { 120 }
        $displayTitle = if ($i -eq 0) { $Title } else { "$Title (Версия 2)" }
        $script:generatedMeta += [PSCustomObject]@{
          id             = "demo-$slot"
          slot           = $slot
          title          = $displayTitle
          genre          = $Genre
          style_tags     = $Style
          lyrics         = $Lyrics
          prompt         = $Title
          model_version  = "suno_v6"
          duration_sec   = $dur
          plays_count    = (320 - $slot * 40)
          likes_count    = (48 - $slot * 6)
          gift_recipient = if ($GiftRecipient) { $GiftRecipient } else { $null }
          gift_message   = if ($GiftMessage) { $GiftMessage } else { $null }
        }
      }
      return
    }

    if ($state -in @("fail", "failed", "error")) {
      Write-Error "Kie.ai generation failed: $($st.failMsg)"
    }
  }
  Write-Error "Timed out waiting for Kie.ai task $taskId"
}

$lyrics1 = @"
[Verse 1]
Белые ночи, огни на мостах,
Ветер играет в открытых окнах.
Музыка льётся из сердца в такт,
Мы зажигаем этот вечер так.

[Chorus]
Летим по городу до самого утра,
Свобода, ритм и тёплые ветра!
Пусть этот бит звучит сильней,
Мы создаём свой новый день!
"@

$lyrics2 = @"
[Verse 1]
Сегодня праздник ярче всех огней,
Мы собрались поздравить от души!
Пусть в жизни будет много светлых дней,
Улыбок, счастья, тепла и любви!

[Chorus]
С Днём Рождения, сияй ярче звёзд!
Пусть сбываются сотни желаний и грёз!
Пусть звучит эта песня сегодня для тебя,
От всего сердца поздравляем любя!
"@

Invoke-KieGeneration -Title "Огни на мостах" -Genre "Поп" -Style "modern Russian pop, catchy chorus, clean studio vocal, deep bass, 122 BPM" -Lyrics $lyrics1 -SlotA 1 -SlotB 2
Invoke-KieGeneration -Title "Песня в подарок" -Genre "Поздравление" -Style "warm festive Russian pop, upbeat acoustic guitar, joyful vocal, 118 BPM" -Lyrics $lyrics2 -SlotA 3 -SlotB 4 -GiftRecipient "Друга" -GiftMessage "С праздником! Эта персональная песня создана специально для тебя."

# Write UTF-8 JSON without BOM
$jsonText = $generatedMeta | ConvertTo-Json -Depth 5
[System.IO.File]::WriteAllText($MetaFile, $jsonText, (New-Object System.Text.UTF8Encoding $false))
Write-Host "`nSaved track metadata to frontend\src\lib\realDemoTracks.json" -ForegroundColor Green

Write-Host "`nCommitting and pushing 4 real Suno V6 tracks to GitHub..." -ForegroundColor Cyan
git add -A
git commit -m "Add 4 real Suno V6 tracks and remove placeholders"
git push
Write-Host "`nAll done! Wait ~1.5 min for GitHub Actions and press Ctrl+F5 on https://piarhunter-netizen.github.io/melobit/" -ForegroundColor Green
