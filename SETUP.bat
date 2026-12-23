@echo off
cd /d "%~dp0"
python --version >nul 2>&1 || (echo Install Python 3.10 or newer from python.org and tick "Add to PATH". & pause & exit /b 1)
call npm --version >nul 2>&1 || (echo Install Node.js 20 LTS or newer from nodejs.org. & pause & exit /b 1)
python -m venv .venv || goto fail
.venv\Scripts\python -m pip install -r backend\requirements.txt || goto fail
pushd frontend
call npm install || goto fail
popd
.venv\Scripts\python backend\seed.py || goto fail
echo Setup complete. Run START.bat
pause
exit /b 0
:fail
echo Setup failed. Read the error shown before this line.
pause
exit /b 1
