@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "PORT=8080"
if not "%~1"=="" set "PORT=%~1"

if not exist "ChatServer.exe" (
    echo ChatServer.exe derleniyor...
    set "CSC=C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
    if not exist "!CSC!" (
        echo HATA: .NET Framework derleyicisi bulunamadi.
        pause
        exit /b 1
    )
    "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /utf8output /optimize+ /target:exe /out:ChatServer.exe /reference:System.dll /reference:System.Core.dll /reference:System.Web.Extensions.dll server\Server.cs
    if errorlevel 1 (
        echo Derleme hatasi!
        pause
        exit /b 1
    )
)

echo Tarayici aciliyor: http://localhost:%PORT%/
start "" "http://localhost:%PORT%/"
ChatServer.exe %PORT%
