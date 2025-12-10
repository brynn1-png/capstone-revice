@echo off
echo Starting RFID Database Server...
cd /d "%~dp0"
npm run start-db
pause
