            try { URL.revokeObjectURL(layer.previewImageUrl); } catch (e) { /* noop */ }
        }

        setRasterLayers((prev) => prev.filter((item) => item.id !== layerId));
        setRasterMessage(`Raster eliminado: ${layer.name}`);
    };

    const handleRasterControlChange = (layerId, controlName, value) => {
        console.log(`[RASTER_CTRL] Change request: id=${layerId}, control=${controlName}, val=${value}`);
        const layer = rasterLayers.find((l) => l.id === layerId);
        if (controlName === 'colormap') {
            const normalizeRasterColormap = (input) => {
                const key = String(input ?? 'default').trim().toLowerCase();
                if (!key || key === 'default') return 'default';
                return key;
            };
            const prevColormap = layer?.colormap || 'default';
            value = normalizeRasterColormap(value);
            console.log(`[RASTER_CTRL] set colormap for ${layerId}:`, value, `(prev=${prevColormap})`);
            setRasterMessage(`Simbologia aplicada: ${(layer?.name || layerId)} (${prevColormap} -> ${value})`);
        }

        // Store the callback to run after state update
        let layerWithNewColormap = null;
        const currentL = rasterLayers.find(l => l.id === layerId);
        if (currentL && controlName === 'colormap') {
            layerWithNewColormap = { ...currentL, [controlName]: value, updatedAt: Date.now() };
        }

        setRasterLayers((prev) => prev.map((layer) => {
            if (layer.id !== layerId) return layer;
            return { ...layer, [controlName]: value, updatedAt: Date.now() };
        }));

        // Regenerate preview if colormap changed so imageOverlay previews reflect the new ramp
        if (controlName === 'colormap' && layerWithNewColormap) {
            const layer = layerWithNewColormap;
            
            // IMMEDIATE: Dispatch remove event to clear the current layer from map
            try {
                window.dispatchEvent(new CustomEvent('geodes:removeRaster', { detail: { id: layerId } }));
                console.log('[RASTER_CTRL] dispatched geodes:removeRaster for', layerId);
            } catch (e) {
                console.warn('[RASTER_CTRL] failed to dispatch removeRaster', e);
            }

            // IMMEDIATE: Force immediate visual refresh on map with new colormap
            try {
                window.dispatchEvent(new CustomEvent('geodes:replaceRaster', {
                    detail: {
                        id: layerId,
                        colormap: value,
                        georaster: layer.georaster,
                        bounds: layer.bounds,
                        opacity: layer.opacity,
                        brightness: layer.brightness,
                        contrast: layer.contrast,
                        gamma: layer.gamma,
                        bandCount: layer.bandCount,
                        sentinelStats: layer.sentinelStats
                    }
                }));
                console.log('[RASTER_CTRL] dispatched immediate geodes:replaceRaster for', layerId);
            } catch (e) {
                console.warn('[RASTER_CTRL] failed to dispatch immediate replaceRaster', e);
            }

            // Also trigger map invalidation to force redraw
            if (window.map) {
                setTimeout(() => {
                    window.map.invalidateSize(false);
                    // Force pan by 1 pixel to trigger internal redraw
                    window.map.panBy([0, 1], { animate: false });
                    window.map.panBy([0, -1], { animate: false });
                }, 50);
            }

            // ASYNC: Regenerate preview in background for future renders
            if (layer && layer.georaster) {
                (async () => {
                    try {
                        const newPreview = await buildGeoRasterPreview(layer.georaster, 800, { colormapName: value, sentinelStats: layer.sentinelStats });
                        if (!newPreview) {
                            return;
                        }

                        // Convert dataURL to Blob URL to ensure a unique src and force reload in overlays
                        try {
                            const resp = await fetch(newPreview);
                            const blob = await resp.blob();
                            const blobUrl = URL.createObjectURL(blob);

                            setRasterLayers((prev) => prev.map((l) => {
                                if (l.id !== layerId) return l;
                                // revoke previous blob if any
                                try { if (l.previewImageUrl?.startsWith && l.previewImageUrl.startsWith('blob:')) URL.revokeObjectURL(l.previewImageUrl); } catch (e) { /* noop */ }
                                return { ...l, previewImageUrl: blobUrl, updatedAt: Date.now() };
                            }));
                            console.log('[RASTER_CTRL] Preview regenerado (blob) para', layerId, 'colormap=', value);

                            // Dispatch event to map to force remove+add with new preview
                            try {
                                window.dispatchEvent(new CustomEvent('geodes:removeRaster', { detail: { id: layerId } }));

                                setTimeout(() => {
                                    window.dispatchEvent(new CustomEvent('geodes:replaceRaster', {
                                        detail: {
                                            id: layerId,
                                            previewImageUrl: blobUrl,
                                            colormap: value,
                                            georaster: layer.georaster,
                                            bounds: layer.bounds,
                                            opacity: layer.opacity,
                                            brightness: layer.brightness,
                                            contrast: layer.contrast,
                                            gamma: layer.gamma,
                                            bandCount: layer.bandCount,
                                            sentinelStats: layer.sentinelStats
                                        }
                                    }));
                                }, 300);
                            } catch (e) {
                                console.warn('[RASTER_CTRL] No se pudo dispatch replaceRaster event', e);
                            }
                        } catch (convErr) {
                            setRasterLayers((prev) => prev.map((l) => l.id === layerId ? { ...l, previewImageUrl: newPreview, updatedAt: Date.now() } : l));
                            console.warn('[RASTER_CTRL] No se pudo convertir preview a blob, usando dataURL:', convErr);
                        }
                    } catch (err) {
                        console.warn('[RASTER_CTRL] Error regenerando preview para', layerId, err);
                    }
                })();
            }
        }
    };

    const handleRasterProcess = (mode) => {
        const active = rasterLayers.find((layer) => layer.id === activeRasterLayerId);
        if (!active) {
            setRasterMessage('Seleccione una capa raster activa.');
            return;
        }

        if (mode !== 'invert' && active.type !== 'geotiff') {
            setRasterMessage('Los \u00edndices requieren GeoTIFF multibanda.');
            return;
        }

        const bandCount = Number(active.bandCount || 1);
        if ((mode === 'ndvi' || mode === 'ndwi' || mode === 'savi' || mode === 'evi') && bandCount < 4) {
