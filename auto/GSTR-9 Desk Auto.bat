@echo off
setlocal
title GSTR-9 Desk Auto
cd /d "%~dp0"
set "BASE=%~dp0"
set "SELF=%~f0"
set "DEPS=%LOCALAPPDATA%\GSTR-9 Desk Auto"
set "LNK=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\GSTR-9 Desk Auto.lnk"
set "npm_config_update_notifier=false"
rem ---- "min": started by this file itself or by Windows at logon. Everything is ready, so it only serves, on the taskbar. ----
if /i "%~1"=="min" goto :quiet
rem ---- files unzipped from a download carry Windows' "from the internet" mark: clear it for this folder only ----
powershell -NoProfile -Command "Get-ChildItem -LiteralPath '%BASE:~0,-1%' -Recurse -File | Unblock-File" >nul 2>&1
if not exist "%BASE%auto.cjs" (
  echo  auto.cjs is missing next to this file. Right-click the downloaded zip ^> Properties ^> tick Unblock ^> OK,
  echo  then right-click it ^> Extract All, and run this file from the extracted folder ^(not from inside the zip^).
  pause & exit /b 1
)
echo.
echo   GSTR-9 Desk Auto  ^|  the helper for GSTR-9 Desk
echo   Reads TallyPrime and opens the GST portal in Edge. This PC only; it never files anything.
echo.
rem ---- 1. Node.js 18+: kept once per PC in %LOCALAPPDATA%\GSTR-9 Desk Auto; an older Node on the PC is left alone ----
if not exist "%DEPS%" mkdir "%DEPS%"
if not exist "%DEPS%\node\node.exe" if exist "%BASE%node\node.exe" move "%BASE%node" "%DEPS%\node" >nul 2>nul
if not exist "%DEPS%\node_modules\playwright-core\package.json" if exist "%BASE%node_modules\playwright-core\package.json" move "%BASE%node_modules" "%DEPS%\node_modules" >nul 2>nul
call :findnode
if defined NODE if %NODEMAJ% LSS 18 (
  echo  [1/3] Node.js %NODEMAJ% on this PC is too old ^(18 or newer needed^). It is left as it is; a private copy is used.
  set "NODE="
)
if not defined NODE call :getnode
if not defined NODE call :findnode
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
echo  [1/3] Node.js %NODEMAJ% ............ ready
for %%D in ("%NODE%") do set "NODEDIR=%%~dpD"
set "PATH=%NODEDIR%;%PATH%"
rem ---- 2. playwright-core: drives the Edge already on this PC, downloads no browser ----
if not exist "%DEPS%\node_modules\playwright-core\package.json" (
  echo  [2/3] Edge driver: installing playwright-core ^(once per PC, under a minute^)...
  set "PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1"
  call "%NODEDIR%npm.cmd" install playwright-core@1 --prefix "%DEPS%" --no-audit --no-fund --no-update-notifier --loglevel=error >nul
  title GSTR-9 Desk Auto
)
if not exist "%DEPS%\node_modules\playwright-core\package.json" (
  echo  playwright-core could not be installed. Check the internet and run this file again.
  pause & exit /b 1
)
echo  [2/3] Edge driver ............ ready
set "G9_DEPS=%DEPS%"
if /i "%~1"=="doctor" ( "%NODE%" "%BASE%auto.cjs" doctor & pause & exit /b 0 )
rem ---- 3. already running? then nothing to start ----
curl.exe -s -m 2 -o nul http://127.0.0.1:8765/status >nul 2>nul && (
  echo  [3/3] The helper is already running ^(see the taskbar^). GSTR9_Desk.html is connected to it.
  timeout /t 5 >nul
  exit /b 0
)
if exist "%LNK%" ( set "SU=on" ) else ( set "SU=off" )
echo  [3/3] Starting the helper. It sits minimised on the taskbar; GSTR9_Desk.html connects by itself.
echo        To stop it, close "GSTR-9 Desk Auto" on the taskbar.
echo.
echo        Start with Windows: %SU%.  Press W to switch it, or wait 5 seconds.
choice /c SW /n /t 5 /d S >nul
if errorlevel 2 call :startup
start "GSTR-9 Desk Auto" /min "%ComSpec%" /c ""%SELF%" min"
exit /b 0

rem ---- serving, minimised ----
:quiet
call :findnode
if not defined NODE goto :setup
if %NODEMAJ% LSS 18 goto :setup
if not exist "%DEPS%\node_modules\playwright-core\package.json" goto :setup
for %%D in ("%NODE%") do set "NODEDIR=%%~dpD"
set "PATH=%NODEDIR%;%PATH%"
set "G9_DEPS=%DEPS%"
title GSTR-9 Desk Auto - running
echo.
echo   GSTR-9 Desk Auto is running. Open GSTR9_Desk.html in Edge: Auto mode connects by itself.
echo   Leave this window on the taskbar. Close it to stop.
echo.
"%NODE%" "%BASE%auto.cjs" serve
rem a clean exit closes the window; a problem keeps it open so the message can be read
if errorlevel 1 pause
exit /b 0
:setup
rem something is missing (first run at logon, or the cache was cleared): do the visible setup instead
start "GSTR-9 Desk Auto" "%ComSpec%" /c ""%SELF%""
exit /b 0

rem ---- start with Windows: a shortcut in the Startup folder, switched on or off here ----
:startup
if exist "%LNK%" (
  del "%LNK%" >nul 2>nul
  echo        Start with Windows: now off.
) else (
  powershell -NoProfile -Command "$s = (New-Object -ComObject WScript.Shell).CreateShortcut($env:LNK); $s.TargetPath = $env:SELF; $s.Arguments = 'min'; $s.WorkingDirectory = $env:BASE; $s.WindowStyle = 7; $s.Description = 'GSTR-9 Desk Auto helper'; $s.Save()" >nul 2>nul
  if exist "%LNK%" ( echo        Start with Windows: now on. If you move this folder, run this file again and press W twice. ) else ( echo        Could not make the Startup shortcut. The helper still starts now. )
)
timeout /t 3 >nul
goto :eof

rem ---- which Node.js: the private copy first, then one on the PC ----
:findnode
set "NODE="
set "NODEMAJ=0"
if exist "%DEPS%\node\node.exe" set "NODE=%DEPS%\node\node.exe"
if not defined NODE for /f "delims=" %%N in ('where node 2^>nul') do if not defined NODE set "NODE=%%N"
if defined NODE for /f %%V in ('call "%NODE%" -p "parseInt(process.version.slice(1))" 2^>nul') do set "NODEMAJ=%%V"
goto :eof

rem ---- private Node.js, once per PC (a subroutine, so the version number is read after it is set) ----
:getnode
set "NODEV="
echo  [1/3] Node.js: getting a private copy ^(about 30 MB, once per PC, 1-3 minutes^)...
rem fast path: Windows 10/11 have curl.exe and tar.exe built in; PowerShell is the fallback, with its slow progress bar switched off
for /f "delims=" %%V in ('powershell -NoProfile -Command "[Net.ServicePointManager]::SecurityProtocol='Tls12'; (Invoke-RestMethod 'https://nodejs.org/dist/index.json' | Where-Object { $_.lts } | Select-Object -First 1).version"') do set "NODEV=%%V"
if not defined NODEV ( echo  Could not reach nodejs.org. Check the internet connection and run this again. & goto :eof )
set "NODEZIP=%TEMP%\node-%NODEV%.zip"
where curl.exe >nul 2>nul && ( echo        downloading Node.js %NODEV%... & curl.exe -L --fail --progress-bar -o "%NODEZIP%" "https://nodejs.org/dist/%NODEV%/node-%NODEV%-win-x64.zip" )
if not exist "%NODEZIP%" powershell -NoProfile -Command "$ProgressPreference='SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol='Tls12'; Invoke-WebRequest 'https://nodejs.org/dist/%NODEV%/node-%NODEV%-win-x64.zip' -OutFile '%NODEZIP%'"
echo        unpacking...
if exist "%DEPS%\node-tmp" rmdir /s /q "%DEPS%\node-tmp"
mkdir "%DEPS%\node-tmp" 2>nul
where tar.exe >nul 2>nul && tar.exe -xf "%NODEZIP%" -C "%DEPS%\node-tmp"
if not exist "%DEPS%\node-tmp\node-%NODEV%-win-x64\node.exe" powershell -NoProfile -Command "$ProgressPreference='SilentlyContinue'; Expand-Archive '%NODEZIP%' -DestinationPath '%DEPS%\node-tmp' -Force"
if exist "%DEPS%\node-tmp\node-%NODEV%-win-x64\node.exe" move "%DEPS%\node-tmp\node-%NODEV%-win-x64" "%DEPS%\node" >nul
if exist "%DEPS%\node-tmp" rmdir /s /q "%DEPS%\node-tmp"
del "%NODEZIP%" 2>nul
goto :eof
