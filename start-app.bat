@echo off
title CHATROOM - Server & Client Launcher
color 0A

echo ============================================
echo    CHATROOM APP LAUNCHER
echo    Server + Client akan dijalankan
echo ============================================
echo.

:: Cek apakah node_modules sudah ada di server
if not exist "server\node_modules" (
    echo [INFO] Menginstall dependencies server...
    cd /d "%~dp0server"
    npm install
    cd /d "%~dp0"
    echo.
)

:: Cek apakah node_modules sudah ada di client
if not exist "client\node_modules" (
    echo [INFO] Menginstall dependencies client...
    cd /d "%~dp0client"
    npm install
    cd /d "%~dp0"
    echo.
)

echo [1/2] Menjalankan Server...
start "CHATROOM - SERVER" cmd /k "cd /d %~dp0server && echo === SERVER STARTED === && node server.js"

:: Tunggu sebentar agar server siap
timeout /t 3 /nobreak >nul

echo [2/2] Menjalankan Client (Vite)...
start "CHATROOM - CLIENT" cmd /k "cd /d %~dp0client && echo === CLIENT STARTED === && npm run dev"

echo.
echo ============================================
echo    Semua berjalan!
echo    Server : window "CHATROOM - SERVER"
echo    Client : window "CHATROOM - CLIENT"
echo ============================================
echo.
echo Tekan tombol apapun untuk menutup launcher ini...
echo (Server dan Client tetap berjalan di window masing-masing)
pause >nul
