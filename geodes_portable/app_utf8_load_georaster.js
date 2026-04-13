            return null;
        }
    };

    const buildFallbackPreview = (width = 256, height = 256) => {
        try {
            if (!window.document) return null;
            const canvas = window.document.createElement('canvas');
            canvas.width = Math.max(2, Number(width) || 256);
            canvas.height = Math.max(2, Number(height) || 256);
            const ctx = canvas.getContext('2d');
            if (!ctx) return null;
            const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
            gradient.addColorStop(0, '#3a3a3a');
            gradient.addColorStop(1, '#c7c7c7');
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            return canvas.toDataURL('image/png');
        } catch (error) {
            return null;
        }
    };

    const canRenderImageUrl = (url, timeoutMs = 1500) => new Promise((resolve) => {
        const img = new Image();
        let done = false;
        const timer = setTimeout(() => {
            finish(false);
        }, timeoutMs);
        const finish = (result) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            img.onload = null;
            img.onerror = null;
            resolve(result);
        };
        img.onload = () => finish(true);
        img.onerror = () => finish(false);
        img.src = url;
    });

    const handleRasterUpload = async (file) => {
        if (!file) return;
        setRasterMessage('Procesando raster...');

        try {
            const ext = file.name.toLowerCase().split('.').pop();
            const rasterId = `raster_${Date.now()}`;
            const isTiffByName = /\.(tif|tiff|geotiff)$/i.test(file.name || '');
            const isTiffFile = isTiffByName || ['tif', 'tiff', 'geotiff'].includes(ext) || /tiff/i.test(file.type || '');

            if (isTiffFile) {
                const parser = [window.parseGeoraster, window.georaster, window.georaster?.default]
                    .find((candidate) => typeof candidate === 'function') || null;
                if (parser) {
                    try {
                        console.log(`Cargando GeoTIFF: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`);

                        const arrayBuffer = await file.arrayBuffer();
                        console.log(`ArrayBuffer leído (${(arrayBuffer.byteLength / 1024 / 1024).toFixed(2)} MB)`);

                        const metadata = await readGeoTiffMetadata(arrayBuffer);
                        console.log(`Metadatos leídos:`, metadata);

                        const georaster = await parser(arrayBuffer);
                        console.log(`GeoRaster parseado:`, {
                            width: georaster.width,
                            height: georaster.height,
                            noDataValue: georaster.noDataValue,
                            numberOfRasters: georaster.numberOfRasters,
                            valuesLength: georaster.values?.length,
                            hasProjection: !!georaster.projection
                        });

                        // NO hacer .flat() aquí - prepareSentinelStatistics ya lo hace correctamente

                        const projectionCode = parseProjectionCode(georaster.projection) || metadata?.epsg || null;
                        if (projectionCode) {
                            await ensureProjectionDefinition(projectionCode);
                        }
                        const bounds = getRasterBoundsFromGeoRaster(georaster) || metadata?.boundsWgs84 || null;
                        const bandCount = Number(georaster.numberOfRasters || georaster.values?.length || 1);
                        const previewImageUrl = await buildGeoRasterPreview(georaster) ||
                            buildFallbackPreview(georaster.width, georaster.height);
                        const effectiveBounds = bounds || getDefaultImageBounds();
                        const sourceCrs = (projectionCode && projectionCode !== 0) ? `EPSG:${projectionCode}` : 'PROJ_AUTO/NONE';

                        // Preparar estadísticas Sentinel-2 (cálculo una sola vez al cargar)
                        console.log(`Calculando estadísticas Sentinel-2...`);
                        const sentinelStats = prepareSentinelStatistics(georaster);

                        if (sentinelStats.error) {
                            console.error(`Error al calcular estadísticas:`, sentinelStats.error);
                            setRasterMessage(`Error al procesar raster: ${sentinelStats.error}`);
                            return;
                        }

                        const newRasterLayer = {
                            id: rasterId,
                            name: file.name,
                            type: 'geotiff',
                            georaster,
                            bounds: effectiveBounds,
                            previewImageUrl,
                            sourceCrs,
                            pixelSize: metadata?.pixelSize || null,
                            visible: true,
                            opacity: 0.9,
                            processMode: 'original',
                            bandCount,
                            brightness: 1,
                            contrast: 1,
                            gamma: 1,
                            colormap: 'default',
                            sentinelStats: sentinelStats
                        };

                        console.log(`newRasterLayer creado con sentinelStats:`, sentinelStats);

                        setRasterLayers((prev) => [...prev, newRasterLayer]);
                        setActiveRasterLayerId(rasterId);
                        fitMapToBounds(effectiveBounds);

                        const msg = bounds
                            ? `Raster cargado: ${file.name} (${sourceCrs})`
                            : `Raster proyectado en vista actual: ${file.name} (${sourceCrs})`;
                        console.log(msg);
                        setRasterMessage(msg);
                        return;
                    } catch (parseError) {
                        console.error('Error al parsear GeoTIFF:', parseError);
                        console.warn('GeoTIFF parse fallback to image overlay:', parseError);
                    }
                }

                const url = URL.createObjectURL(file);
                const renderableAsImage = await canRenderImageUrl(url);
                const bounds = getDefaultImageBounds();
                const fallbackImageUrl = renderableAsImage
                    ? url
                    : buildFallbackPreview(512, 512);

                if (!fallbackImageUrl) {
                    URL.revokeObjectURL(url);
                    throw new Error('No se pudo preparar vista previa raster para este TIFF.');
                }

                if (!renderableAsImage) {
                    URL.revokeObjectURL(url);
