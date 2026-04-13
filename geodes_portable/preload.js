/**
 * GEODESIGNER PRO 12.5 - Preload Script
 * Bridge seguro entre el proceso principal de Electron y el renderer.
 * Por seguridad, contextIsolation está activado.
 */
const { contextBridge, ipcRenderer } = require('electron');

// Expone APIs seguras al renderer (la app web)
contextBridge.exposeInMainWorld('electronAPI', {
    // Información de la plataforma
    platform: process.platform,
    version: process.env.npm_package_version || '12.5.0',

    // Solicitar apertura de archivos desde el sistema nativo
    openFile: () => ipcRenderer.invoke('dialog:openFile'),

    // Solicitar guardado de archivos
    saveFile: (content, filename) => ipcRenderer.invoke('dialog:saveFile', content, filename),

    // Obtener la ruta de recursos (para archivos locales como datos_ejemplo.csv)
    getResourcePath: () => ipcRenderer.invoke('app:getResourcePath'),

    // Indicar al proceso principal que la app cargó correctamente
    appReady: () => ipcRenderer.send('app:ready'),

    // Obtener ruta del workspace portable (donde está el .exe o donde se ejecuta)
    getWorkspacePath: () => ipcRenderer.invoke('app:getWorkspacePath'),

    // Para recibir mensajes del proceso principal (si se necesita)
    onMainMessage: (callback) => ipcRenderer.on('main:message', (_event, value) => callback(value))
});
