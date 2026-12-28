@echo off
rem ============================================================
rem  deploy-vps.bat — Deploie l'application sur le VPS OVH.
rem
rem  Usage :
rem     scripts\deploy-vps.bat            -> deploye easy_medical
rem     scripts\deploy-vps.bat kiosque    -> deploye easy-kiosque
rem
rem  Une SAUVEGARDE des bases est faite AVANT chaque deploiement
rem  (envoyee par mail + conservee sur le serveur).
rem
rem  Le .env du serveur est PRESERVE (jamais ecrase) : si vous
rem  ajoutez une variable d'environnement en local, pensez a la
rem  reporter dans ~/easy_medical/.env (ou ~/easy-kiosque/.env.local)
rem  sur le serveur.
rem ============================================================
setlocal

set APP=%1
if "%APP%"=="" set APP=medical

if /i "%APP%"=="kiosque" (
  set SRC=C:\Users\DAVID-YAO-PC\Desktop\easy-kiosque
  set DST=easy-kiosque
  set PM2=easy-kiosque
) else (
  set SRC=%~dp0..
  set DST=easy_medical
  set PM2=easy-medical
)

set ARCHIVE=%TEMP%\deploy-%APP%.tgz

echo === [1/4] Sauvegarde des bases avant deploiement ===
ssh ubuntu@148.113.36.159 "cd ~/easy_medical && node scripts/sauvegarde-mail.cjs"
if errorlevel 1 (
  echo.
  echo !!! LA SAUVEGARDE A ECHOUE !!!
  choice /c ON /m "Continuer le deploiement sans sauvegarde ? (O/N)"
  if errorlevel 2 goto fin
)

echo === [2/4] Transfert %APP% vers le VPS ===
cd /d "%SRC%"
tar -czf "%ARCHIVE%" --exclude=node_modules --exclude=.next --exclude=.git --exclude=backups --exclude=.env --exclude=.env.local --exclude="scripts/.tmp*" .
if errorlevel 1 goto erreur
ssh ubuntu@148.113.36.159 "mkdir -p ~/%DST% && tar xzf - -C ~/%DST%" < "%ARCHIVE%"
if errorlevel 1 goto erreur

echo === [3/4] npm ci + build sur le serveur ===
ssh ubuntu@148.113.36.159 "cd ~/%DST% && npm ci --no-audit --no-fund && NODE_OPTIONS=--max-old-space-size=8192 node node_modules/next/dist/bin/next build"
if errorlevel 1 goto erreur

echo === [4/4] Redemarrage %PM2% ===
ssh ubuntu@148.113.36.159 "pm2 restart %PM2% --update-env"
if errorlevel 1 goto erreur

echo.
echo === DEPLOIEMENT %APP% TERMINE ===
goto fin

:erreur
echo.
echo !!! ECHEC a l'etape precedente — voir le message ci-dessus !!!

:fin
del "%ARCHIVE%" 2>nul
pause
