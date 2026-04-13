'use strict';
// Test: what's available in Electron's main process runtime?
console.log('process.versions.electron:', process.versions && process.versions.electron);
console.log('process.electronBinding type:', typeof process.electronBinding);
console.log('process.type:', process.type);

// Check if Electron's built-in modules are in the module system
const Module = require('module');
console.log('Module.builtinModules slice:', Module.builtinModules.slice(0, 5));

// Try to load via the internal node:electron path
try {
    const e = Module._load('electron', { id: 'electron', filename: null, paths: [] }, false);
    console.log('Module._load electron type:', typeof e);
    if (e && typeof e === 'object') console.log('app type:', typeof e.app);
} catch (err2) {
    console.log('Module._load error:', err2.message);
}

// Check if it's available as a global
console.log('global.electron type:', typeof global.electron);
