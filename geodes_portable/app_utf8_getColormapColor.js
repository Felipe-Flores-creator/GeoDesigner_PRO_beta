    };

    // Función para obtener color de un colormap basado en valor normalizado (0-1)
    const getColormapColor = (normalizedValue, colormapName = 'viridis') => {
        if (Math.random() < 0.002) {
            console.log(`[GET_COLORMAP] name="${colormapName}" val=${normalizedValue.toFixed(3)}`);
        }

        // Soporte explícito para escala de grises (default)
        if (colormapName === 'default' || !colormapName) {
            const gray = Math.round(255 * Math.max(0, Math.min(1, normalizedValue)));
            return `rgb(${gray},${gray},${gray})`;
        }

        const colormap = CMASHER_COLORMAPS[colormapName] || CMASHER_COLORMAPS['viridis'];
        const v = Math.max(0, Math.min(1, normalizedValue));
        const scaledIndex = v * (colormap.length - 1);
        const lowerIndex = Math.floor(scaledIndex);
        const upperIndex = Math.min(lowerIndex + 1, colormap.length - 1);
        const fraction = scaledIndex - lowerIndex;

        const lower = colormap[lowerIndex];
        const upper = colormap[upperIndex];

        const r = Math.round(255 * (lower[0] * (1 - fraction) + upper[0] * fraction));
        const g = Math.round(255 * (lower[1] * (1 - fraction) + upper[1] * fraction));
        const b = Math.round(255 * (lower[2] * (1 - fraction) + upper[2] * fraction));

        return `rgb(${r},${g},${b})`;
    };

    // Exponer globalmente para que todos los scripts puedan acceder
    window.CMASHER_COLORMAPS = CMASHER_COLORMAPS;
    window.getColormapColor = getColormapColor;
})();

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
