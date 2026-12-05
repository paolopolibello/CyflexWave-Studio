@echo off
title CyflexWave Studio - SCM Cyflex F900
cd /d "%~dp0"
echo Avvio CyflexWave Studio su http://127.0.0.1:8765 ...
start "" "http://127.0.0.1:8765"
python server.py 8765
pause
