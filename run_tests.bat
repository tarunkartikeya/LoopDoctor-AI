@echo off
TITLE LoopDoctor AI - Automated Test Suite
COLOR 0A

:: Ensure working directory is the project directory
cd /d "%~dp0"

echo =======================================================================
echo          LOOPDOCTOR AI: RUNNING AUTOMATED UNIT & SAFETY TESTS
echo =======================================================================
echo.

python -m unittest discover -s tests -p "test_*.py" -v

echo.
echo =======================================================================
if %errorlevel% equ 0 (
    echo [SUCCESS] All unit tests and safety validation cases PASSED!
) else (
    echo [FAILURE] One or more tests failed. Review output above.
)
echo =======================================================================
echo.
pause
