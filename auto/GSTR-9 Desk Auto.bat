@echo off
setlocal
title GSTR-9 Desk Auto
cd /d "%~dp0"
set "BASE=%~dp0"
rem ---- files unzipped from a download carry Windows' "from the internet" mark: clear it for this folder only ----
powershell -NoProfile -Command "Get-ChildItem -LiteralPath '%BASE:~0,-1%' -Recurse -File | Unblock-File" >nul 2>&1
if not exist "%BASE%auto.cjs" (
  echo  auto.cjs is missing next to this file. Right-click the downloaded zip ^> Properties ^> tick Unblock ^> OK,
  echo  then right-click it ^> Extract All, and run this file from the extracted folder ^(not from inside the zip^).
  pause & exit /b 1
)
echo.
echo  GSTR-9 Desk Auto: reads TallyPrime and opens the GST portal in Microsoft Edge for GSTR-9 Desk.
echo  Runs on this PC only (127.0.0.1). It never files or submits anything on the portal.
echo.
rem ---- 1. Node.js: kept once per PC in %LOCALAPPDATA%\GSTR-9 Desk Auto, so a new copy of this folder starts at once ----
rem    The helper needs Node.js 18 or newer. An older Node on the PC is left alone and a private copy is used.
set "DEPS=%LOCALAPPDATA%\GSTR-9 Desk Auto"
if not exist "%DEPS%" mkdir "%DEPS%"
rem    a private copy made by an earlier version inside this folder is moved there, not downloaded again
if not exist "%DEPS%\node\node.exe" if exist "%BASE%node\node.exe" move "%BASE%node" "%DEPS%\node" >nul 2>nul
if not exist "%DEPS%\node_modules\playwright-core\package.json" if exist "%BASE%node_modules\playwright-core\package.json" move "%BASE%node_modules" "%DEPS%\node_modules" >nul 2>nul
set "NODE="
if exist "%DEPS%\node\node.exe" set "NODE=%DEPS%\node\node.exe"
if not defined NODE for /f "delims=" %%N in ('where node 2^>nul') do if not defined NODE set "NODE=%%N"
set "NODEMAJ=0"
if defined NODE for /f %%V in ('call "%NODE%" -p "parseInt(process.version.slice(1))" 2^>nul') do set "NODEMAJ=%%V"
if defined NODE if %NODEMAJ% LSS 18 (
  echo  Node.js on this PC is version %NODEMAJ%, too old for the helper ^(needs 18 or newer^). It is left as it is.
  set "NODE="
)
if not defined NODE (
  echo  Getting a private copy of Node.js into this folder ^(about 30 MB, once^)...
  powershell -NoProfile -Command "$ErrorActionPreference='Stop'; [Net.ServicePointManager]::SecurityProtocol='Tls12'; $i=Invoke-RestMethod 'https://nodejs.org/dist/index.json'; $v=($i | Where-Object { $_.lts } | Select-Object -First 1).version; $z=Join-Path $env:TEMP ('node-'+$v+'.zip'); Invoke-WebRequest ('https://nodejs.org/dist/'+$v+'/node-'+$v+'-win-x64.zip') -OutFile $z; Expand-Archive $z -DestinationPath '%DEPS%\node-tmp' -Force; Move-Item (Get-ChildItem '%DEPS%\node-tmp' | Select-Object -First 1).FullName '%DEPS%\node'; Remove-Item '%DEPS%\node-tmp' -Recurse -Force"
  if exist "%DEPS%\node\node.exe" set "NODE=%DEPS%\node\node.exe"
)
if defined NODE for /f %%V in ('call "%NODE%" -p "parseInt(process.version.slice(1))" 2^>nul') do set "NODEMAJ=%%V"
if defined NODE if %NODEMAJ% LSS 18 (
  echo.
  echo  Node.js %NODEMAJ% could not be started here. Node 18+ needs Windows 10 or newer ^(64-bit^).
  echo  On this PC use Manual mode in GSTR-9 Desk: drop the files instead.
  pause & exit /b 1
)
if not defined NODE (
  echo.
  echo  Could not get Node.js ^(no internet or blocked^). Install it from nodejs.org ^(LTS^) and run this file again.
  pause & exit /b 1
)
for %%D in ("%NODE%") do set "NODEDIR=%%~dpD"
set "PATH=%NODEDIR%;%PATH%"
rem ---- 2. playwright-core: drives the Edge already on this PC, downloads no browser ----
if not exist "%DEPS%\node_modules\playwright-core\package.json" (
  echo  Installing playwright-core ^(once per PC^)...
  set "PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1"
  call "%NODEDIR%npm.cmd" install playwright-core@1 --prefix "%DEPS%" --no-audit --no-fund --loglevel=error
  title GSTR-9 Desk Auto
)
if not exist "%DEPS%\node_modules\playwright-core\package.json" (
  echo  playwright-core could not be installed. Check the internet and run this file again.
  pause & exit /b 1
)
rem ---- 3. check, then serve ----
if /i "%1"=="doctor" ( set "G9_DEPS=%DEPS%" & "%NODE%" "%BASE%auto.cjs" doctor & pause & exit /b 0 )
set "G9_DEPS=%DEPS%"
echo  Ready ^(Node.js %NODEMAJ%^). Open GSTR9_Desk.html in Edge: Auto mode connects by itself.
echo  Keep this window open while you work. Close it to stop.
echo.
"%NODE%" "%BASE%auto.cjs" serve
pause
