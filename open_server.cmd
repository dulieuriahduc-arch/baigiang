@echo off
del /q /f /s "%LOCALAPPDATA%\Google\Chrome\User Data\Default\Cache\*"
del /q /f /s "%LOCALAPPDATA%\Microsoft\Edge\User Data\Default\Cache\*"
del /q /f /s "%LOCALAPPDATA%\CocCoc\Browser\User Data\Default\Cache\*"
ipconfig
E:
cd /d E:\baigiang

echo.
echo [INFO] Killing processes on ports 3000-3002 (if any)...
for %%p in (3000 3001 3002) do (
	for /f "tokens=5" %%a in ('netstat -aon ^| findstr :%%p ^| findstr LISTENING') do (
		taskkill /F /PID %%a >nul 2>&1
	)
)

echo [INFO] Starting server...
npm start
