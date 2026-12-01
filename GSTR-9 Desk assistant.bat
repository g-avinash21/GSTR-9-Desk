@echo off
setlocal
title GSTR-9 Desk assistant
set "BASE=%~dp0"
echo.
echo  GSTR-9 Desk assistant (the same assistant serves ITC Desk)
echo  Runs a small AI model on this computer. No client data leaves it.
echo.
curl -s -m 2 http://127.0.0.1:8080/health >nul 2>nul
if not errorlevel 1 (
  echo  The assistant is already running on this PC ^(for example from ITC assistant.bat^).
  echo  Nothing to do: go back to GSTR-9 Desk and click Test.
  pause
  exit /b 0
)
call :find
if not defined EXE (
  where winget >nul 2>nul
  if not errorlevel 1 (
    echo  Installing llama.cpp through winget. This happens only once.
    winget install llama.cpp --accept-source-agreements --accept-package-agreements
    call :find
  )
)
if not defined EXE (
  echo  Downloading llama.cpp ^(Windows CPU build, about 30 MB^) from github.com/ggml-org/llama.cpp. Only once.
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; [Net.ServicePointManager]::SecurityProtocol='Tls12'; $r=Invoke-RestMethod 'https://api.github.com/repos/ggml-org/llama.cpp/releases/latest' -Headers @{'User-Agent'='gstr9desk'}; $a=$r.assets | Where-Object { $_.name -like '*bin-win-cpu-x64.zip' } | Select-Object -First 1; if(-not $a){throw 'no Windows CPU zip in the latest release'}; $z=Join-Path $env:TEMP $a.name; Invoke-WebRequest $a.browser_download_url -OutFile $z -UseBasicParsing; Expand-Archive $z -DestinationPath (Join-Path '%BASE%' 'llama.cpp') -Force; Remove-Item $z"
  call :find
)
if not defined EXE (
  echo.
  echo  llama-server.exe could not be found or downloaded ^(no internet, or blocked^).
  echo  By hand: open github.com/ggml-org/llama.cpp/releases, download the file ending "bin-win-cpu-x64.zip",
  echo  unzip it into the folder that holds this file, and double-click this file again.
  pause
  exit /b 1
)
echo  Using %EXE% %SUB%
set "CFG=%BASE%assistant model.txt"
if not exist "%CFG%" if exist "%BASE%ITC assistant model.txt" copy /y "%BASE%ITC assistant model.txt" "%CFG%" >nul
if exist "%CFG%" (
  choice /c CK /t 4 /d K /n /m "  Press C to change the model, or wait 4 seconds: "
  if not errorlevel 2 del "%CFG%"
)
if not exist "%CFG%" (
  echo.
  echo  Which model?
  echo    S  Qwen3 4B Instruct     2.5 GB  best drafts, slowest
  echo    M  LFM2.5 1.2B Instruct  0.7 GB  good balance for 8 GB RAM
  echo    L  Qwen2.5 1.5B Instruct 1.0 GB  light
  echo    T  LFM2 350M             0.2 GB  fastest, weakest; for old PCs
  echo  If you type nothing, M is chosen in 20 seconds.
  choice /c SMLT /t 20 /d M /n /m "  Type S, M, L or T: "
  if errorlevel 4 (echo LiquidAI/LFM2-350M-GGUF:Q4_K_M> "%CFG%") else if errorlevel 3 (echo Qwen/Qwen2.5-1.5B-Instruct-GGUF:Q4_K_M> "%CFG%") else if errorlevel 2 (echo LiquidAI/LFM2.5-1.2B-Instruct-GGUF:Q4_K_M> "%CFG%") else (echo unsloth/Qwen3-4B-Instruct-2507-GGUF:Q4_K_M> "%CFG%")
)
set /p MODEL=<"%CFG%"
echo.
echo  Starting the assistant with %MODEL%
echo  The first start downloads the model from Hugging Face. Later starts work offline.
echo  When you see "listening on http://127.0.0.1:8080", go back to GSTR-9 Desk and click Test. Keep this window open.
echo.
"%EXE%" %SUB% -hf %MODEL% -c 8192 --host 127.0.0.1 --port 8080
echo.
echo  The assistant stopped. To change the model, run this file again and press C.
pause
exit /b 0

:find
set "EXE="
set "SUB="
for /f "delims=" %%F in ('where llama-server 2^>nul') do if not defined EXE set "EXE=%%F"
if defined EXE exit /b 0
for %%R in ("%BASE%" "%LOCALAPPDATA%\Microsoft\WinGet\Links" "%LOCALAPPDATA%\Microsoft\WinGet\Packages" "%ProgramFiles%\WinGet\Packages" "%ProgramFiles%\llama.cpp" "%LOCALAPPDATA%\llama.cpp" "%USERPROFILE%\Downloads") do (
  if not defined EXE for /f "delims=" %%F in ('dir /s /b "%%~R\llama-server.exe" 2^>nul') do if not defined EXE set "EXE=%%F"
)
if defined EXE exit /b 0
for /f "delims=" %%F in ('where llama 2^>nul') do if not defined EXE (
  set "EXE=%%F"
  set "SUB=serve"
)
exit /b 0
