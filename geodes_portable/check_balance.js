const fs = require('fs');
const code = fs.readFileSync('app.js', 'utf8');
const lines = code.split('\n');

function trace(start, end) {
    let depth = 0;
    for (let i = start - 1; i < end; i++) {
        let line = lines[i];
        let cleaned = line.replace(/\{.*\}/g, '').replace(/<div[^\/>]*\/>/g, ''); // Crude but for tracing divs
        let opens = (cleaned.match(/<div(\s|>)/g) || []).length;
        let closes = (cleaned.match(/<\/div>/g) || []).length;
        depth += (opens - closes);
        console.log(`${i + 1}: Depth ${depth} | ${line.trim()}`);
    }
}

console.log('--- App Block (around and inside main-content) ---');
trace(3840, 4010);
