const fs = require('fs');

try {
    const filePath = 'app.js';
    let content = fs.readFileSync(filePath, 'utf16le');

    // Normalize newlines for regular expressions
    content = content.replace(/\r\n/g, '\n');

    // We want to replace the exact buggy block inside handleRasterControlChange
    // We'll use a regex that matches the setup of layerWithNewColormap and the setRasterLayers block

    const regex = /let layerWithNewColormap\s*=\s*null;\s*setRasterLayers\(\(prev\) => \{\s*const updatedLayers = prev\.map\(\(layer\) => \{\s*if \(layer\.id !== layerId\) return layer;\s*return \{ \.\.\.layer, \[controlName\]: value, updatedAt: Date\.now\(\) \};\s*\}\);\s*\/\/ Get the layer with the NEW colormap value for preview regeneration\s*if \(controlName === 'colormap'\) \{\s*layerWithNewColormap = updatedLayers\.find\(\(l\) => l\.id === layerId\);\s*\}\s*return updatedLayers;\s*\}\);/g;

    const replaceString = `let layerWithNewColormap = null;
        const currentL = rasterLayers.find(l => l.id === layerId);
        if (currentL && controlName === 'colormap') {
            layerWithNewColormap = { ...currentL, [controlName]: value, updatedAt: Date.now() };
        }
        
        setRasterLayers((prev) => prev.map((layer) => {
            if (layer.id !== layerId) return layer;
            return { ...layer, [controlName]: value, updatedAt: Date.now() };
        }));`;

    if (!regex.test(content)) {
        console.error('Regex not found in app.js');
        process.exit(1);
    }

    // reset regex index
    regex.lastIndex = 0;

    let newContent = content.replace(regex, replaceString);

    // Restore CRLF if needed (Windows)
    newContent = newContent.replace(/\n/g, '\r\n');

    fs.writeFileSync(filePath, newContent, 'utf16le');

    console.log('Successfully updated app.js (utf16le)');
} catch (e) {
    console.error('Error:', e);
    process.exit(1);
}