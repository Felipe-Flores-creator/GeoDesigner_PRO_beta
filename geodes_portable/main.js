/**
 * GEODESIGNER PRO 12.5 - Electron Main Process
 * =============================================
 * Este es el proceso principal de la aplicación.
 * Arquitectura Portable Nativa (Sin Express)
 */

'use strict';

const { app, BrowserWindow, ipcMain, dialog, Menu, protocol, net } = require('electron');
const path = require('path');
const fs = require('fs');
const url = require('url');

// Registrar esquema privilegiado antes de que app esté lista
protocol.registerSchemesAsPrivileged([
    {
        scheme: 'app',
        privileges: {
            standard: true,
            secure: true,
            supportFetchAPI: true,
            bypassCSP: true,
            corsEnabled: true
        }
    }
]);

// Variables globales
let mainWindow = null;

function getAppRoot() {
    // __dirname apunta al root correcto tanto en desarrollo
    // como en empaquetado (app.asar o carpeta unpacked).
    return __dirname;
}

function getWorkspacePath() {
    // Si estamos corriendo la app compilada portable, usamos env.PORTABLE_EXECUTABLE_DIR
    // Si no existe (instalado o dev), usamos el directorio de ejecución actual
    return process.env.PORTABLE_EXECUTABLE_DIR || process.cwd();
}

function isDevMode() {
    return process.argv.includes('--dev') || !app.isPackaged;
}

function registerProtocol() {
    // Interceptar llamadas al protocolo local 'app://'
    protocol.handle('app', (request) => {
        let requestUrl = request.url.replace(/^app:\/\//, '');
        // Eliminar posibles query params
        requestUrl = requestUrl.split('?')[0];

        // Manejo de la ruta base
        if (requestUrl === '' || requestUrl === '/') {
            requestUrl = 'index.html';
        }

        // Determinar el path absoluto
        let filePath = path.join(getAppRoot(), requestUrl);

        // Fallback básico si el archivo no existe (ej: para rutas de React Router)
        if (!fs.existsSync(filePath)) {
            filePath = path.join(getAppRoot(), 'index.html');
        }

        return net.fetch(url.pathToFileURL(filePath).toString());
    });
}

function createWindow() {
    const devMode = isDevMode();
    mainWindow = new BrowserWindow({
        width: 1600,
        height: 950,
        title: devMode ? 'GeoDesigner PRO 12.5 [DEV]' : 'GeoDesigner PRO 12.5',
        backgroundColor: '#020617',
        show: false,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            webSecurity: true, // Activado por seguridad, gracias al protocolo app://
            nodeIntegration: false, // Forzar apagado explícito
            sandbox: true // Añade contenedor sandbox del OS
        }
    });

    // Cargar la app mediante el custom protocol
    const cacheBust = devMode ? `?dev=1&t=${Date.now()}` : '';
    if (devMode) {
        mainWindow.webContents.session.clearCache().catch(() => {});
    }
    mainWindow.loadURL(`app://./index.html${cacheBust}`);

    mainWindow.once('ready-to-show', () => {
        mainWindow.show();
        if (isDevMode()) mainWindow.webContents.openDevTools({ mode: 'detach' });
    });
}

function buildMenu() {
    const template = [
        {
            label: 'Archivo',
            submenu: [
                { label: 'Recargar', accelerator: 'F5', click: () => mainWindow.webContents.reloadIgnoringCache() },
                { label: 'Desarrollador', accelerator: 'F12', click: () => mainWindow.webContents.toggleDevTools() },
                { label: 'Salir', accelerator: 'Alt+F4', click: () => app.quit() }
            ]
        }
    ];
    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// Handlers IPC
ipcMain.handle('dialog:openFile', async () => {
    const result = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'] });
    return result.canceled ? null : result.filePaths[0];
});
ipcMain.handle('app:getResourcePath', () => getAppRoot());

// Manejador para workspace portable
ipcMain.handle('app:getWorkspacePath', () => getWorkspacePath());

// Incrementa el límite de memoria dinámica a 8GB o más.
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=8192');

// Ciclo de vida
app.whenReady().then(() => {
    console.log(`[GEODES] mode=${app.isPackaged ? 'PACKAGED' : 'DEV'} root=${getAppRoot()} cwd=${process.cwd()}`);
    registerProtocol();
    buildMenu();
    createWindow();
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
