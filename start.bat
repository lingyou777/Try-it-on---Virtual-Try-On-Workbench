@echo off
setlocal
cd /d "%~dp0"

echo ========================================
echo   Try it on - Virtual Try-On Workbench
echo ========================================

set "PY_CMD="
where python >nul 2>nul && set "PY_CMD=python"
if "%PY_CMD%"=="" (
    where py >nul 2>nul && set "PY_CMD=py -3"
)

if "%PY_CMD%"=="" (
    echo [ERROR] Python 3 not found. Please install Python 3.10+ and check "Add Python to PATH":
    echo         https://www.python.org/downloads/
    pause
    exit /b 1
)

if not exist ".venv\Scripts\python.exe" (
    echo [1/3] Creating Python virtual environment .venv ...
    %PY_CMD% -m venv .venv
    if errorlevel 1 (
        echo [ERROR] Failed to create virtual environment.
        pause
        exit /b 1
    )
)

".venv\Scripts\python.exe" -c "import fastapi, uvicorn, PIL, google.genai, httpx, dotenv" >nul 2>nul
if errorlevel 1 (
    echo [2/3] Installing dependencies from requirements.txt ...
    ".venv\Scripts\python.exe" -m pip install -r requirements.txt
    if errorlevel 1 (
        echo [ERROR] Dependency installation failed. Please check your network.
        pause
        exit /b 1
    )
) else (
    echo [2/3] Dependencies ready.
)

echo [3/3] Starting server (opening http://127.0.0.1:8000 in browser) ...
echo       Press Ctrl+C to stop.
".venv\Scripts\python.exe" run.py --open-browser --no-reload
pause
