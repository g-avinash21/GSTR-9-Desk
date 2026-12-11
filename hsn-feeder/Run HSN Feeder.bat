@echo off
rem Put your item list in the input folder (Excel or CSV, one item per row), then double-click this file.
cd /d "%~dp0"
where python >nul 2>nul || (echo Python is not installed. Install it from python.org, tick "Add to PATH", then run this again. & pause & exit /b 1)
python -m pip install --quiet scikit-learn openpyxl xlrd
for %%F in (input\*.xlsx input\*.xls input\*.csv input\*.txt) do python hsn_feeder.py suggest "%%F"
echo.
echo Results are in the output folder. Check every code against the supplier invoice.
pause
