@echo off
taskkill /FI "WINDOWTITLE eq LoanShadow-API*" /T /F
taskkill /FI "WINDOWTITLE eq LoanShadow-Web*" /T /F
pause
