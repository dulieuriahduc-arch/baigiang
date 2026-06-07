@echo off
setlocal EnableExtensions

title Windows 10 Clean and Repair

set "LOG=%~dp0win10_clean_repair.log"

call :banner
call :ensureAdmin "%~1" || goto :eof

echo ================================================== > "%LOG%"
echo Windows 10 Clean and Repair Log >> "%LOG%"
echo Start: %date% %time% >> "%LOG%"
echo ================================================== >> "%LOG%"

call :run "Create restore point (optional)" powershell -NoProfile -ExecutionPolicy Bypass -Command "Checkpoint-Computer -Description 'Pre_Clean_Repair' -RestorePointType 'MODIFY_SETTINGS'"

call :run "Clean user temp" cmd /c del /f /s /q "%TEMP%\*"
call :run "Remove empty folders in user temp" cmd /c for /d %%G in ("%TEMP%\*") do rd /s /q "%%G"

call :run "Clean Windows temp" cmd /c del /f /s /q "%SystemRoot%\Temp\*"
call :run "Remove empty folders in Windows temp" cmd /c for /d %%G in ("%SystemRoot%\Temp\*") do rd /s /q "%%G"

call :run "Clean prefetch" cmd /c del /f /s /q "%SystemRoot%\Prefetch\*"
call :run "Clear recycle bin" powershell -NoProfile -ExecutionPolicy Bypass -Command "Clear-RecycleBin -Force -ErrorAction SilentlyContinue"

call :run "Flush DNS cache" ipconfig /flushdns
call :run "Reset Winsock" netsh winsock reset
call :run "Reset TCP/IP stack" netsh int ip reset

call :run "DISM StartComponentCleanup" DISM /Online /Cleanup-Image /StartComponentCleanup
call :run "DISM RestoreHealth" DISM /Online /Cleanup-Image /RestoreHealth
call :run "SFC Scan" sfc /scannow
call :run "CHKDSK scan C:" chkdsk C: /scan

echo.>> "%LOG%"
echo End: %date% %time% >> "%LOG%"
echo ================================================== >> "%LOG%"

echo.
echo Completed. Log file:
echo %LOG%
echo.
choice /c YN /n /m "Reboot now? (Y/N): "
if errorlevel 2 goto :done
shutdown /r /t 10
goto :done

:banner
echo ===============================================
echo   WINDOWS 10 CLEAN + REPAIR (ADMIN REQUIRED)
echo ===============================================
echo.
goto :eof

:ensureAdmin
set "PASS_ARG=%~1"
fltmc >nul 2>&1
if %errorlevel% equ 0 exit /b 0

if /i "%PASS_ARG%"=="__elevated__" (
    echo [ERROR] Failed to run with Administrator rights.
    echo [ERROR] Please right click this file and choose Run as administrator.
    pause
    exit /b 1
)

echo [INFO] Requesting Administrator permission...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -ArgumentList '__elevated__' -Verb RunAs"
if %errorlevel% neq 0 (
    echo [ERROR] UAC was cancelled. Script cannot continue.
    pause
    exit /b 1
)

echo [INFO] Elevated window opened. Continue in the new window.
timeout /t 2 >nul
exit /b 1

:run
set "STEP=%~1"
shift
echo [STEP] %STEP%
echo [STEP] %STEP% >> "%LOG%"
%* >> "%LOG%" 2>&1
if %errorlevel% neq 0 (
    echo [WARN] %STEP% returned error code %errorlevel%.
    echo [WARN] %STEP% returned error code %errorlevel%. >> "%LOG%"
) else (
    echo [OK] %STEP%
    echo [OK] %STEP% >> "%LOG%"
)
echo.>> "%LOG%"
goto :eof

:done
echo.
echo Done. Press any key to close.
pause >nul
endlocal
exit /b 0
