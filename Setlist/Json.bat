@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

set "out=Setlist.json"
echo {> "%out%"

echo   "tracks": [>> "%out%"
set "first=1"
for %%F in (*.wav *.mp3) do (
    if "!first!"=="0" echo     ,>> "%out%"
    set "first=0"
    echo     {>> "%out%"
    echo       "title": "%%~nF",>> "%out%"
    echo       "audio": "%%~nxF">> "%out%"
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
