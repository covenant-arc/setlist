@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

set "out=Setlist.json"
echo {> "%out%"

echo   "tracks": [>> "%out%"
set "first=1"
for %%F in (*.wav *.mp3 *.ogg *.flac *.m4a *.mp4 *.webm *.mkv *.mov) do (
    if "!first!"=="0" echo     ,>> "%out%"
    set "first=0"

    set "mtype=audio"
    for %%E in (.mp4 .webm .mkv .mov) do (
        if /I "%%~xF"=="%%E" set "mtype=video"
    )

    set "cov="
    if exist "%%~nF.jpg" set "cov=%%~nF.jpg"
    if not defined cov if exist "%%~nF.jpeg" set "cov=%%~nF.jpeg"
    if not defined cov if exist "%%~nF.png" set "cov=%%~nF.png"
    if not defined cov if exist "%%~nF.webp" set "cov=%%~nF.webp"

    echo     {>> "%out%"
    echo       "title": "%%~nF",>> "%out%"
    echo       "file": "%%~nxF",>> "%out%"
    echo       "type": "!mtype!",>> "%out%"
    echo       "cover": "!cov!">> "%out%"
    echo     }>> "%out%"
)
echo   ],>> "%out%"

echo   "rars": [>> "%out%"
set "first=1"
for %%R in (*.rar) do (
    if "!first!"=="0" echo     ,>> "%out%"
    set "first=0"
    echo     {>> "%out%"
    echo       "title": "%%~nR",>> "%out%"
    echo       "file": "%%~nxR">> "%out%"
    echo     }>> "%out%"
)
echo   ],>> "%out%"

echo   "txts": [>> "%out%"
set "first=1"
for %%T in (*.txt) do (
    if "!first!"=="0" echo     ,>> "%out%"
    set "first=0"
    echo     {>> "%out%"
    echo       "title": "%%~nT",>> "%out%"
    echo       "file": "%%~nxT">> "%out%"
    echo     }>> "%out%"
)
echo   ]>> "%out%"

echo }>> "%out%"

if not exist "Pinned.json" (
    echo []> "Pinned.json"
)

echo Setlist.json updated!
pause
