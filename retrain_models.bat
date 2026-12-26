@echo off
TITLE LoopDoctor AI - Machine Learning Pipeline Retrainer
COLOR 0E

:: Ensure working directory is the project directory
cd /d "%~dp0"

echo =======================================================================
echo          LOOPDOCTOR AI: REGENERATING DATASET & RETRAINING ML MODELS
echo =======================================================================
echo.

echo [1/3] Generating multi-scenario simulation dataset (600 episodes)...
python ml\generate_simulation_data.py
if %errorlevel% neq 0 ( echo [ERROR] Dataset generation failed. & pause & exit /b 1 )

echo.
echo [2/3] Training Decision Tree, Logistic Regression, and Random Forest models...
python ml\train_model.py
if %errorlevel% neq 0 ( echo [ERROR] Model training failed. & pause & exit /b 1 )

echo.
echo [3/3] Generating evaluation metrics report and confusion matrix...
python ml\evaluate_model.py
if %errorlevel% neq 0 ( echo [ERROR] Report generation failed. & pause & exit /b 1 )

echo.
echo =======================================================================
echo [SUCCESS] Retraining complete! Artifacts updated in ml\models\ and ml\reports\
echo =======================================================================
echo.
pause
