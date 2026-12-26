@echo off
TITLE LoopDoctor AI - Intelligent Control-Loop Oscillation Detector
COLOR 0B

:: Ensure working directory is the project directory
cd /d "%~dp0"

echo =======================================================================
echo          LOOPDOCTOR AI: CONTROL-LOOP OSCILLATION DETECTOR
echo          Variant 19.01 - Embedded IoT, ML & Industrial Dashboard
echo =======================================================================
echo.

:: 1. Check Python installation
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Python is not found in system PATH.
    echo Please install Python 3.10+ and add it to PATH.
    pause
    exit /b 1
)

:: 2. Check and ensure trained model exists
if not exist "ml\models\loopdoctor_rf_model.joblib" (
    echo [SETUP] Initializing dataset and training production ML models...
    python ml\generate_simulation_data.py
    python ml\train_model.py
    python ml\evaluate_model.py
    echo [SETUP] Model training complete!
    echo.
)

:: 3. Launch Default Browser after 1.5 seconds in background
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:5000"

:: 4. Start Unified Application & Terminal Streamer
echo [STARTING] Launching LoopDoctor AI on http://127.0.0.1:5000 ...
echo [INFO] Streaming live telemetry to this console. Press Ctrl+C to stop.
echo.
python main.py

pause
