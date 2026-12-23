@echo off
cd /d "%~dp0"
if not exist .venv (echo Run SETUP.bat first. & pause & exit /b 1)
start "LoanShadow-API" cmd /k .venv\Scripts\python -m uvicorn main:app --app-dir backend --port 8000
start "LoanShadow-Web" /d frontend cmd /k npm run dev
echo App: http://localhost:5173
echo API docs: http://localhost:8000/docs
pause
