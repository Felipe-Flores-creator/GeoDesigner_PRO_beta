const { spawn } = require('child_process');
const path = require('path');

const env = Object.assign({}, process.env);
// Remove the problematic variable completely
delete env.ELECTRON_RUN_AS_NODE;

const isDev = process.argv.includes('--dev');
const args = ['.'];
if (isDev) args.push('--dev');

const electronPath = process.platform === 'win32'
    ? '"' + path.join(__dirname, 'node_modules', '.bin', 'electron.cmd') + '"'
    : path.join(__dirname, 'node_modules', '.bin', 'electron');

const child = spawn(electronPath, args, {
    env,
    stdio: 'inherit',
    windowsHide: false,
    shell: process.platform === 'win32'
});

child.on('exit', code => process.exit(code || 0));
