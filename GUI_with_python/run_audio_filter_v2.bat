@echo off
chcp 65001 >nul
title Audio Filter - DSP Program v1.0
color 0B
:HEADER
cls
echo.
echo ╔════════════════════════════════════════════════════════════╗
echo ║          🎵 Audio Filter - DSP Program 🎵                 ║
echo ║                Digital Signal Processing                   ║
echo ╚════════════════════════════════════════════════════════════╝
echo.
:CHECK_PYTHON
echo [1/4] Checking Python installation...
python --version >nul 2>&1
if errorlevel 1 (
    color 0C
    echo.
    echo ❌ [ERROR] Python is NOT installed!
    echo.
    echo 📥 Please download and install Python from:
    echo    https://www.python.org/downloads/
    echo.
    echo ⚠️  Make sure to check "Add Python to PATH" during installation
    echo.
    pause
    exit /b 1
)
python --version
echo ✅ Python found successfully!
echo.
:CHECK_PIP
echo [2/4] Checking pip package manager...
pip --version >nul 2>&1
if errorlevel 1 (
    color 0C
    echo ❌ [ERROR] pip is not available!
    echo.
    pause
    exit /b 1
)
echo ✅ pip is ready
echo.
:CHECK_PACKAGES
echo [3/4] Checking required libraries...
echo.
set MISSING_PACKAGES=
python -c "import numpy" 2>nul || set MISSING_PACKAGES=%MISSING_PACKAGES% numpy
python -c "import matplotlib" 2>nul || set MISSING_PACKAGES=%MISSING_PACKAGES% matplotlib
python -c "import librosa" 2>nul || set MISSING_PACKAGES=%MISSING_PACKAGES% librosa
python -c "import scipy" 2>nul || set MISSING_PACKAGES=%MISSING_PACKAGES% scipy
python -c "import sounddevice" 2>nul || set MISSING_PACKAGES=%MISSING_PACKAGES% sounddevice

if "%MISSING_PACKAGES%"=="" (
    echo ✅ All required packages are already installed!
    echo.
    goto RUN_PROGRAM
)

echo ⚠️  Missing packages detected:%MISSING_PACKAGES%
echo.
echo 📦 Installing missing packages...
echo ⏳ Please wait...
echo.
pip install --upgrade%MISSING_PACKAGES% --quiet --disable-pip-version-check
if errorlevel 1 (
    color 0E
    echo.
    echo ⚠️  [WARNING] Some packages may have failed to install
    echo    The program will try to run anyway...
    echo.
    timeout /t 3 >nul
) else (
    echo.
    echo ✅ Packages installed successfully!
    echo.
)
:RUN_PROGRAM
echo [4/4] Starting Audio Filter Program...
echo.
echo ════════════════════════════════════════════════════════════
echo.
timeout /t 2 >nul
python audio_filter_gui_v2.py
if errorlevel 1 (
    color 0C
    echo.
    echo ════════════════════════════════════════════════════════════
    echo ❌ [ERROR] Program crashed or exited with error!
    echo ════════════════════════════════════════════════════════════
    echo.
    echo 💡 Possible solutions:
    echo    1. Check if audio_filter_gui.py exists in the same folder
    echo    2. Try reinstalling the required packages
    echo    3. Check Python error messages above
    echo.
    pause
    exit /b 1
)
:SUCCESS
color 0A
echo.
echo ════════════════════════════════════════════════════════════
echo ✅ Program closed successfully
echo ════════════════════════════════════════════════════════════
echo.
echo Thank you for using Audio Filter!
echo.
timeout /t 3
exit /b 0