@echo off
cd /d "%~dp0"
if not exist "local-results\ocr-runtime\eng.traineddata" (
  python setup_rectangle_ocr.py
  if errorlevel 1 goto done
)
start "" "http://127.0.0.1:8358/rectangles.html"
python serve_rectangles.py
:done
pause
