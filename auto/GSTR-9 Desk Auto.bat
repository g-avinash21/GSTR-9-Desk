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
if /i "%~1"=="speedtest" ( "%NODE%" "%BASE%auto.cjs" speedtest %2 %3 & pause & exit /b 0 )
if /i "%~1"=="datecheck" ( "%NODE%" "%BASE%auto.cjs" datecheck %2 %3 & pause & exit /b 0 )
rem ---- 3. install in one fixed place (%LOCALAPPDATA%\GSTR-9 Desk Auto\app) and run there without a window ----
rem    From then on the downloaded zip and its folder are not needed: the helper puts them in the Recycle Bin by itself.
set "APP=%DEPS%\app"
if not exist "%APP%" mkdir "%APP%"
if /i not "%BASE%"=="%APP%\" (
  for %%F in ("auto.cjs" "README.txt" "config.sample.json" "GSTR-9 Desk Auto.bat" "icon.ico") do if exist "%BASE%%%~F" copy /y "%BASE%%%~F" "%APP%\" >nul
  if exist "%BASE%config.json" if not exist "%APP%\config.json" copy /y "%BASE%config.json" "%APP%\" >nul
)
rem    a small starter that runs the helper with no window at all
> "%APP%\start-hidden.vbs" echo Set sh = CreateObject("WScript.Shell")
>> "%APP%\start-hidden.vbs" echo sh.Environment("Process")("G9_DEPS") = "%DEPS%"
>> "%APP%\start-hidden.vbs" echo sh.CurrentDirectory = "%APP%"
>> "%APP%\start-hidden.vbs" echo sh.Run """%NODE%"" ""%APP%\auto.cjs"" serve", 0, False
rem    an older copy still running is asked to close first, so the new one takes its place
curl.exe -s -m 2 -o nul -X POST -H "Content-Type: application/json" -d "{}" http://127.0.0.1:8765/quit >nul 2>nul && timeout /t 2 >nul
wscript.exe "%APP%\start-hidden.vbs"
rem    starts with Windows, silently, unless it was switched off here before (W): after a restart it is simply there,
rem    so nobody downloads it again
if exist "%LNK%" del "%LNK%" >nul 2>nul
if not exist "%DEPS%\no-startup" call :mklnk
if exist "%LNK%" ( set "SU=on" ) else ( set "SU=off" )
rem    the page itself is kept with the helper (the GSTR9_Desk.html beside this file, else the newest one in Downloads), and a
rem    GSTR-9 Desk icon on the Desktop starts the helper and opens that page: staff use the icon, nothing is downloaded again
set "PAGE="
for %%H in ("%BASE%GSTR9_Desk*.html" "%BASE%index.html") do if exist "%%~H" if not defined PAGE set "PAGE=%%~H"
if not defined PAGE for /f "delims=" %%H in ('dir /b /o-d "%USERPROFILE%\Downloads\GSTR9_Desk*.html" 2^>nul') do if not defined PAGE set "PAGE=%USERPROFILE%\Downloads\%%H"
if defined PAGE copy /y "%PAGE%" "%APP%\GSTR9_Desk.html" >nul
> "%APP%\open-desk.vbs" echo Set sh = CreateObject("WScript.Shell")
>> "%APP%\open-desk.vbs" echo sh.Run "wscript.exe ""%APP%\start-hidden.vbs""", 0, False
>> "%APP%\open-desk.vbs" echo If CreateObject("Scripting.FileSystemObject").FileExists("%APP%\GSTR9_Desk.html") Then sh.Run """%APP%\GSTR9_Desk.html""" Else sh.Run "https://g-avinash21.github.io/GSTR-9-Desk/"
set "DESK=%USERPROFILE%\Desktop\GSTR-9 Desk.lnk"
for /f "tokens=2,*" %%A in ('reg query "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Shell Folders" /v Desktop 2^>nul ^| find "Desktop"') do set "DESK=%%B\GSTR-9 Desk.lnk"
powershell -NoProfile -Command "$s = (New-Object -ComObject WScript.Shell).CreateShortcut($env:DESK); $s.TargetPath = 'wscript.exe'; $s.Arguments = '\"' + $env:APP + '\open-desk.vbs\"'; $s.WorkingDirectory = $env:APP; $s.IconLocation = $env:APP + '\icon.ico'; $s.Description = 'GSTR-9 Desk'; $s.Save()" >nul 2>nul
rem    copies downloaded before (GSTR-9 Desk Auto (4).zip, GSTR-9 Desk Auto (5).bat, their folders) go to the Recycle Bin now;
rem    the folder this file runs from follows a minute later, done by the helper
powershell -NoProfile -Command "Add-Type -AssemblyName Microsoft.VisualBasic; $d = Join-Path $env:USERPROFILE 'Downloads'; $me = $env:BASE.TrimEnd('\'); Get-ChildItem -LiteralPath $d -Force | Where-Object { $_.Name -match '^GSTR-9 Desk Auto ?(\(\d+\))?(\.zip|\.bat)?$' -and $_.FullName -ne $me -and -not $me.StartsWith($_.FullName + '\') } | ForEach-Object { try { if ($_.PSIsContainer) { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($_.FullName,'OnlyErrorDialogs','SendToRecycleBin','DoNothing') } else { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($_.FullName,'OnlyErrorDialogs','SendToRecycleBin','DoNothing') } } catch {} }" >nul 2>nul
rem    a "gstr9desk:" link that starts the installed helper: the page's Start button uses it when the helper is not running
reg add "HKCU\Software\Classes\gstr9desk" /ve /d "URL:GSTR-9 Desk Auto" /f >nul 2>nul
reg add "HKCU\Software\Classes\gstr9desk" /v "URL Protocol" /d "" /f >nul 2>nul
reg add "HKCU\Software\Classes\gstr9desk\DefaultIcon" /ve /d "%APP%\icon.ico" /f >nul 2>nul
reg add "HKCU\Software\Classes\gstr9desk\shell\open\command" /ve /d "wscript.exe \"%APP%\start-hidden.vbs\"" /f >nul 2>nul
echo  [3/3] Installed and running in the background ^(no window^). GSTR9_Desk.html connects by itself.
echo        From now on use the GSTR-9 Desk icon on the Desktop. Do not download the helper again.
echo        It starts by itself with Windows, with no window. Old copies in Downloads go to the Recycle Bin.
echo.
echo        Start with Windows: %SU%.  Press W to switch it, or wait 5 seconds.
choice /c SW /n /t 5 /d S >nul
if errorlevel 2 call :startup
if exist "%LNK%" (
  del "%LNK%" >nul 2>nul
  type nul > "%DEPS%\no-startup"
  echo        Start with Windows: now off.
) else (
  del "%DEPS%\no-startup" >nul 2>nul
  call :mklnk
  if exist "%LNK%" ( echo        Start with Windows: now on ^(it starts in the background, no window^). ) else ( echo        Could not make the Startup entry. The helper still runs now. )
)
timeout /t 3 >nul
goto :eof
:mklnk
set "VBS=%DEPS%\app\start-hidden.vbs"
powershell -NoProfile -Command "$s = (New-Object -ComObject WScript.Shell).CreateShortcut($env:LNK); $s.TargetPath = 'wscript.exe'; $s.Arguments = '\"' + $env:VBS + '\"'; $s.WorkingDirectory = (Split-Path $env:VBS); $s.Description = 'GSTR-9 Desk Auto helper'; $i = Join-Path (Split-Path $env:VBS) 'icon.ico'; if (Test-Path $i) { $s.IconLocation = $i }; $s.Save()" >nul 2>nul
goto :eof

rem ---- which Node.js: the private copy first, then one on the PC ----
:findnode
set "NODE="
set "NODEMAJ=0"
if exist "%DEPS%\node\node.exe" set "NODE=%DEPS%\node\node.exe"
if not defined NODE for /f "delims=" %%N in ('where node 2^>nul') do if not defined NODE set "NODE=%%N"
if not defined NODE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
if defined NODE for /f %%V in ('call "%NODE%" -p "parseInt(process.version.slice(1))" 2^>nul') do set "NODEMAJ=%%V"
goto :eof

rem ---- private Node.js, once per PC (a subroutine, so the version number is read after it is set) ----
:getnode
set "NODEV="
echo  [1/3] Node.js: getting a private copy ^(about 30 MB, once per PC, 1-3 minutes^)...
rem fast path: Windows 10/11 have curl.exe and tar.exe built in; PowerShell is the fallback, with its slow progress bar switched off
for /f "delims=" %%V in ('powershell -NoProfile -Command "[Net.ServicePointManager]::SecurityProtocol='Tls12'; (Invoke-RestMethod 'https://nodejs.org/dist/index.json' | Where-Object { $_.lts } | Select-Object -First 1).version"') do set "NODEV=%%V"
rem PowerShell blocked or too old to ask nodejs.org: a known LTS release
if not defined NODEV set "NODEV=v22.12.0"
set "NODEZIP=%TEMP%\node-%NODEV%.zip"
where curl.exe >nul 2>nul && ( echo        downloading Node.js %NODEV%... & curl.exe -L --fail --progress-bar -o "%NODEZIP%" "https://nodejs.org/dist/%NODEV%/node-%NODEV%-win-x64.zip" )
if not exist "%NODEZIP%" powershell -NoProfile -Command "$ProgressPreference='SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol='Tls12'; Invoke-WebRequest 'https://nodejs.org/dist/%NODEV%/node-%NODEV%-win-x64.zip' -OutFile '%NODEZIP%'"
if not exist "%NODEZIP%" bitsadmin /transfer g9node /download /priority foreground "https://nodejs.org/dist/%NODEV%/node-%NODEV%-win-x64.zip" "%NODEZIP%" >nul 2>nul
echo        unpacking...
if exist "%DEPS%\node-tmp" rmdir /s /q "%DEPS%\node-tmp"
mkdir "%DEPS%\node-tmp" 2>nul
where tar.exe >nul 2>nul && tar.exe -xf "%NODEZIP%" -C "%DEPS%\node-tmp"
if not exist "%DEPS%\node-tmp\node-%NODEV%-win-x64\node.exe" powershell -NoProfile -Command "$ProgressPreference='SilentlyContinue'; Expand-Archive '%NODEZIP%' -DestinationPath '%DEPS%\node-tmp' -Force"
if exist "%DEPS%\node-tmp\node-%NODEV%-win-x64\node.exe" if exist "%DEPS%\node" rmdir /s /q "%DEPS%\node"
if exist "%DEPS%\node-tmp\node-%NODEV%-win-x64\node.exe" move "%DEPS%\node-tmp\node-%NODEV%-win-x64" "%DEPS%\node" >nul
if exist "%DEPS%\node-tmp" rmdir /s /q "%DEPS%\node-tmp"
del "%NODEZIP%" 2>nul
if exist "%DEPS%\node\node.exe" goto :eof
rem last try: the Windows package manager installs Node.js LTS for this user, no questions asked
where winget >nul 2>nul && ( echo        trying the Windows installer ^(winget^)... & winget install --id OpenJS.NodeJS.LTS -e --silent --scope user --accept-source-agreements --accept-package-agreements >nul 2>nul )
goto :eof
