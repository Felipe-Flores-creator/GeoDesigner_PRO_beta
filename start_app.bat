@echo off
set PORT=8080
echo ==========================================
echo    GeoDesigner PRO 12.5 - LANZADOR
echo ==========================================
echo.
echo 1. Intentando iniciar servidor en puerto %PORT%...
echo.

:: Cambiar al directorio donde estan los archivos
cd /d "%~dp0\geodes_portable"

:: Verificar Python
python --version >nul 2>&1
if %errorlevel% neq 0 (
    py --version >nul 2>&1
    if %errorlevel% neq 0 (
        echo [ERROR] No se detecto Python. 
        echo Por favor instala Python o usa la extension 'Live Server' de VS Code.
        pause
        exit /b
    ) else (
        set PY_CMD=py
    )
) else (
    set PY_CMD=python
)

:: Abrir el navegador con un pequeño retraso
echo 2. Abriendo navegador...
start http://localhost:%PORT%/index.html

:: Iniciar el servidor
echo 3. Servidor activo. NO CIERRES ESTA VENTANA.
%PY_CMD% -m http.server %PORT%

if %errorlevel% neq 0 (
    echo.
    echo [ERROR] El servidor falló al iniciar. 
    echo Es posible que el puerto %PORT% este ocupado.
    pause
)
