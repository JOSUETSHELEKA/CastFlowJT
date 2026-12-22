@echo off
chcp 65001 >nul
title Generation CastFlowJT Windows (.exe)
echo ======================================================
echo   CastFlowJT - Generation des fichiers Windows (.exe)
echo ======================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERREUR] Node.js n'est pas installe.
  echo Telechargez Node.js LTS sur https://nodejs.org puis relancez ce script.
  pause
  exit /b 1
)

echo [1/4] Installation des dependances web...
call npm install --legacy-peer-deps
if errorlevel 1 goto :error

echo [2/4] Compilation de l'application (dist/)...
call npm run build
if errorlevel 1 goto :error

echo [3/4] Installation d'Electron et electron-builder...
call npm install --no-save --legacy-peer-deps electron electron-builder
if errorlevel 1 goto :error

echo [4/4] Generation des fichiers .exe (Installateur + Portable)...
set CSC_IDENTITY_AUTO_DISCOVERY=false
call npx electron-builder --config electron-builder.yml --win --x64 --publish never
if errorlevel 1 goto :error

echo.
echo [SUCCES] Vos fichiers .exe sont prets dans le dossier : release\windows\
if exist "release\windows" explorer "release\windows"
pause
exit /b 0

:error
echo.
echo [ERREUR] La generation a echoue. Verifiez le message ci-dessus.
pause
exit /b 1
