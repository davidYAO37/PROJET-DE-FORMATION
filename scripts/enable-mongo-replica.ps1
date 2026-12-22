# Convertit le service MongoDB local en replica set single-node "rs0"
# pour activer les transactions (requis par les admissions hospitalieres).
# A lancer en administrateur :
#   powershell -ExecutionPolicy Bypass -File scripts\enable-mongo-replica.ps1
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$logFile = Join-Path $project 'scripts\mongo-rs-setup.log'
Start-Transcript -Path $logFile -Force | Out-Null
Set-Location $project

try {
  $cfg = 'C:\Program Files\MongoDB\Server\8.0\bin\mongod.cfg'
  if (-not (Test-Path $cfg)) { throw "mongod.cfg introuvable : $cfg" }

  $content = Get-Content $cfg -Raw
  if ($content -match 'replSetName') {
    Write-Output 'replSetName deja present dans mongod.cfg'
  } else {
    Copy-Item $cfg "$cfg.bak" -Force
    $content = $content -replace '#replication:', "replication:`r`n  replSetName: `"rs0`""
    Set-Content $cfg $content -NoNewline
    Write-Output 'replSetName "rs0" ajoute a mongod.cfg'
  }

  Write-Output 'Redemarrage du service MongoDB...'
  Restart-Service MongoDB -Force

  $t = 0
  do {
    Start-Sleep -Seconds 1
    $t++
    $up = Test-NetConnection 127.0.0.1 -Port 27017 -InformationLevel Quiet -WarningAction SilentlyContinue
  } until ($up -or $t -gt 60)
  if (-not $up) { throw 'mongod ne repond pas sur 127.0.0.1:27017 apres 60s' }
  Write-Output 'mongod demarre.'

  node (Join-Path $project 'scripts\mongo-rs-initiate.cjs')
  if ($LASTEXITCODE -ne 0) { throw "mongo-rs-initiate a echoue (code $LASTEXITCODE)" }

  # Attente de l'election du primary
  $t = 0
  $ok = $false
  while ($t -lt 30 -and -not $ok) {
    Start-Sleep -Seconds 1
    $t++
    $r = node -e "const{MongoClient}=require('mongodb');(async()=>{const c=new MongoClient('mongodb://127.0.0.1:27017/?directConnection=true');await c.connect();const h=await c.db('admin').command({hello:1});console.log(JSON.stringify({set:h.setName,primary:h.isWritablePrimary||h.ismaster}));await c.close()})().catch(e=>{console.log(JSON.stringify({err:e.message}));process.exit(0)})"
    Write-Output "hello: $r"
    if ($r -match '"primary":true') { $ok = $true }
  }
  if (-not $ok) { throw "Le replica set n'est pas devenu primary apres 30s" }

  Write-Output 'OK: replica set rs0 actif, transactions disponibles.'
} catch {
  Write-Output "ERREUR: $($_.Exception.Message)"
  Stop-Transcript | Out-Null
  exit 1
}
Stop-Transcript | Out-Null
exit 0
