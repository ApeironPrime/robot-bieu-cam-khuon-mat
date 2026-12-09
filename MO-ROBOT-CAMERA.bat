@echo off
setlocal
cd /d "%~dp0"
where python >nul 2>nul
if not errorlevel 1 (
    python "%~dp0chay_robot.py"
    goto :done
)
where py >nul 2>nul
if not errorlevel 1 (
    py -3 "%~dp0chay_robot.py"
    goto :done
)
echo Can Python 3 de chay may chu cuc bo. May nay chua tim thay Python.
pause
exit /b 1
:done
if errorlevel 1 pause
