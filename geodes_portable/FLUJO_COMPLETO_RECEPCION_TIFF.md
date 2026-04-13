# 📥 FLUJO COMPLETO DE RECEPCIÓN Y PROCESAMIENTO DE TIFF

**GeoDesigner PRO 12.5 - Auditoría de Dependencias 25/02/2026**

---

## 🔴 1. INPUT HTML (ACEPTACIÓN DE ARCHIVOS)
**Ubicación:** [app.js](app.js#L609-L625)

```jsx
<label className="btn btn-sm btn-outline space-y-1">
    <i className="bi bi-file-earmark-arrow-up"></i>
    SUBIR RASTER(S) (TIFF/JPG/PNG)
    <input
        type="file"
        className="hidden"
        multiple
        accept=".tif,.tiff,.geotiff,image/tiff,image/geotiff,.jpg,.jpeg,.png,.webp"
        onChange={(e) => {
            const files = Array.from(e.target.files);
            if (files.length > 0 && onRasterUpload) {
                files.forEach(file => onRasterUpload(file));
            }
            e.target.value = '';
        }}
    />
</label>
<p className="text-[8px] text-gray-600 italic text-center">
    Soporte nativo para bandas R, G, B, NIR, SWIR
</p>
```

**¿Qué acepta?**
- `.tif`, `.tiff`, `.geotiff` (extensiones)
- `image/tiff`, `image/geotiff` (MIME types)
- `.jpg`, `.jpeg`, `.png`, `.webp` (fallback)

**Qué hace:**
1. Captura archivos múltiples
2. Itera sobre cada uno
3. Llama `onRasterUpload(file)` para CADA archivo
4. Limpia el input para permitir re-seleccionar

---

## 🟠 2. FUNCIÓN PRINCIPAL: handleRasterUpload()
**Ubicación:** [app.js](app.js#L1456-L1625)

```javascript
const handleRasterUpload = async (file) => {
    if (!file) return;
    setRasterMessage('Procesando raster...');

    try {
        const ext = file.name.toLowerCase().split('.').pop();
        const rasterId = `raster_${Date.now()}`;
        const isTiffByName = /\.(tif|tiff|geotiff)$/i.test(file.name || '');
        const isTiffFile = isTiffByName || 
                          ['tif', 'tiff', 'geotiff'].includes(ext) || 
                          /tiff/i.test(file.type || '');

        if (isTiffFile) {
            // Buscar parser GeoRaster disponible
            const parser = [window.parseGeoraster, window.georaster, window.georaster?.default]
                .find((candidate) => typeof candidate === 'function') || null;
            
            if (parser) {
                try {
                    console.log(`📂 Cargando GeoTIFF: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`);
                    
                    // PASO 1: Leer archivo completo en memoria
                    const arrayBuffer = await file.arrayBuffer();
                    console.log(`✅ ArrayBuffer leído (${(arrayBuffer.byteLength / 1024 / 1024).toFixed(2)} MB)`);
                    
                    // PASO 2: Extraer metadatos (EPSG, bounds)
                    const metadata = await readGeoTiffMetadata(arrayBuffer);
                    console.log(`✅ Metadatos leídos:`, metadata);
                    
                    // PASO 3: Parsear con GeoRaster (extrae valores de pixeles)
                    const georaster = await parser(arrayBuffer);
                    console.log(`✅ GeoRaster parseado:`, {
                        width: georaster.width,
                        height: georaster.height,
                        noDataValue: georaster.noDataValue,
                        numberOfRasters: georaster.numberOfRasters,
                        valuesLength: georaster.values?.length,
                        hasProjection: !!georaster.projection
                    });

                    // PASO 4: Extraer código de proyección
                    const projectionCode = parseProjectionCode(georaster.projection) || 
                                         metadata?.epsg || null;
                    if (projectionCode) {
                        await ensureProjectionDefinition(projectionCode);
                    }
                    
                    // PASO 5: Obtener bounds (límites geográficos)
                    const bounds = getRasterBoundsFromGeoRaster(georaster) || 
                                 metadata?.boundsWgs84 || null;
                    
                    // PASO 6: Contar bandas
                    const bandCount = Number(georaster.numberOfRasters || 
                                            georaster.values?.length || 1);
                    
                    // PASO 7: Crear preview imagen para seleccionar en sidebar
                    const previewImageUrl = await buildGeoRasterPreview(georaster) ||
                        buildFallbackPreview(georaster.width, georaster.height);
                    
                    // PASO 8: Establecer bounds por defecto si no tiene georeferencia
                    const effectiveBounds = bounds || getDefaultImageBounds();
                    
                    // PASO 9: Determinar CRS (coordinate reference system)
                    const sourceCrs = (projectionCode && projectionCode !== 0) ? 
                        `EPSG:${projectionCode}` : 'PROJ_AUTO/NONE';

                    // 🔴 CRÍTICO: PREPARAR ESTADÍSTICAS SENTINEL-2
                    // ⭐ Esto calcula P2, P98, scaleFactor ANTES del render
                    // ⭐ Evita que la imagen aparezca gris normalizando contra 0-65535
                    console.log(`🔬 Calculando estadísticas Sentinel-2...`);
                    const sentinelStats = prepareSentinelStatistics(georaster);
                    
                    if (sentinelStats.error) {
                        console.error(`❌ Error al calcular estadísticas:`, sentinelStats.error);
                        setRasterMessage(`Error al procesar raster: ${sentinelStats.error}`);
                        return;
                    }

                    // PASO 10: Crear objeto rasterLayer con todo lo necesario para renderizar
                    const newRasterLayer = {
                        id: rasterId,
                        name: file.name,
                        type: 'geotiff',
                        georaster,              // Datos crudos de píxeles
                        bounds: effectiveBounds,
                        previewImageUrl,
                        sourceCrs,
                        pixelSize: metadata?.pixelSize || null,
                        visible: true,
                        opacity: 0.9,
                        processMode: 'original',
                        bandCount,
                        brightness: 1,          // Control manual del usuario
                        contrast: 1,            // Control manual del usuario
                        gamma: 1,               // Control manual del usuario
                        sentinelStats: sentinelStats  // ⭐ CRÍTICO: Estadísticas precalculadas
                    };

                    console.log(`✅ newRasterLayer creado con sentinelStats:`, sentinelStats);
                    
                    // PASO 11: Actualizar estado React
                    setRasterLayers((prev) => [...prev, newRasterLayer]);
                    setActiveRasterLayerId(rasterId);
                    
                    // PASO 12: Ajustar vista del mapa a los bounds del raster
                    fitMapToBounds(effectiveBounds);
                    
                    const msg = bounds
                        ? `Raster cargado: ${file.name} (${sourceCrs})`
                        : `Raster proyectado en vista actual: ${file.name} (${sourceCrs})`;
                    console.log(`✅ ${msg}`);
                    setRasterMessage(msg);
                    return;
                    
                } catch (parseError) {
                    console.error('❌ Error al parsear GeoTIFF:', parseError);
                    console.warn('GeoTIFF parse fallback to image overlay:', parseError);
                }
            }

            // FALLBACK: Si GeoRaster falla, renderizar como imagen PNG
            const url = URL.createObjectURL(file);
            const renderableAsImage = await canRenderImageUrl(url);
            const bounds = getDefaultImageBounds();
            const fallbackImageUrl = renderableAsImage ? url : buildFallbackPreview(512, 512);

            if (!fallbackImageUrl) {
                URL.revokeObjectURL(url);
                throw new Error('No se pudo preparar vista previa raster para este TIFF.');
            }

            if (!renderableAsImage) {
                URL.revokeObjectURL(url);
            }

            const newRasterLayer = {
                id: rasterId,
                name: file.name,
                type: 'image',
                imageUrl: fallbackImageUrl,
                bounds,
                sourceCrs: 'SIN_CRS',
                visible: true,
                opacity: 0.85,
                processMode: 'original',
                bandCount: 1,
                brightness: 1,
                contrast: 1,
                gamma: 1
            };
            setRasterLayers((prev) => [...prev, newRasterLayer]);
            setActiveRasterLayerId(rasterId);
            fitMapToBounds(bounds);
            setRasterMessage(renderableAsImage
                ? `Raster TIFF cargado (modo imagen): ${file.name}`
                : `TIFF agregado con visualizacion de respaldo: ${file.name}`);
            return;
        }

        // Imágenes simples (JPG, PNG, WebP)
        if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
            const url = URL.createObjectURL(file);
            const bounds = getDefaultImageBounds();
            const newRasterLayer = {
                id: rasterId,
                name: file.name,
                type: 'image',
                imageUrl: url,
                bounds,
                visible: true,
                opacity: 0.85,
                processMode: 'original',
                bandCount: 3,
                brightness: 1,
                contrast: 1,
                gamma: 1
            };
            setRasterLayers((prev) => [...prev, newRasterLayer]);
            setActiveRasterLayerId(rasterId);
            fitMapToBounds(bounds);
            setRasterMessage(`Imagen raster cargada: ${file.name}`);
            return;
        }

        throw new Error('Formato raster no soportado.');
    } catch (error) {
        console.error('❌ handleRasterUpload error:', error);
        setRasterMessage(`Error raster: ${error.message}`);
    }
};
```

---

## 🟡 3. FUNCIONES AUXILIARES DE SOPORTE

### 3.1 parseProjectionCode()
**Ubicación:** [app.js](app.js#L973-L980)

```javascript
const parseProjectionCode = (projection) => {
    if (Number.isFinite(Number(projection))) 
        return Math.trunc(Number(projection));
    
    if (typeof projection === 'string') {
        const match = projection.match(/(\d{4,6})/);
        if (match) return Number(match[1]);
    }
    
    return null;
};
```

**¿Qué hace?** Extrae el código EPSG del GeoTIFF (ej: de "EPSG:4326" → 4326)

---

### 3.2 getRasterBoundsFromGeoRaster()
**Ubicación:** [app.js](app.js#L982-L1035)

```javascript
const getRasterBoundsFromGeoRaster = (georaster) => {
    if (!georaster) return null;
    
    const xmin = Number(georaster.xmin);
    const xmax = Number(georaster.xmax);
    const ymin = Number(georaster.ymin);
    const ymax = Number(georaster.ymax);
    
    if (![xmin, xmax, ymin, ymax].every((n) => Number.isFinite(n))) return null;
    
    const west = Math.min(xmin, xmax);
    const east = Math.max(xmin, xmax);
    const south = Math.min(ymin, ymax);
    const north = Math.max(ymin, ymax);
    
    if (west === east || south === north) return null;
    
    const isGeographicBounds =
        west >= -180 && east <= 180 &&
        south >= -90 && north <= 90;
    
    if (!isGeographicBounds) {
        // Proyección NO geográfica (ej: UTM)
        // Usar Proj4 para transformar a WGS84
        const projectionCode = parseProjectionCode(georaster.projection);
        const epsgCode = Number.isFinite(projectionCode) ? `EPSG:${projectionCode}` : null;
        
        if (epsgCode && window.proj4) {
            try {
                const swProjected = window.proj4(epsgCode, 'EPSG:4326', [west, south]);
                const neProjected = window.proj4(epsgCode, 'EPSG:4326', [east, north]);
                // ... conversión de coordenadas ...
            } catch (error) {
                // no-op
            }
        }
        
        return null;
    }
    
    // Ya está en WGS84, retornar bounds para Leaflet [[south, west], [north, east]]
    return [[south, west], [north, east]];
};
```

**¿Qué hace?** Extrae los límites geográficos (bounds) del GeoTIFF. Transforma de proyección si es necesario.

---

### 3.3 ensureProjectionDefinition()
**Ubicación:** [app.js](app.js#L1037-L1065)

```javascript
const ensureProjectionDefinition = async (projection) => {
    const codeNum = parseProjectionCode(projection);
    if (!Number.isFinite(codeNum) || !window.proj4) return;
    
    const epsgCode = `EPSG:${codeNum}`;
    const existing = window.proj4.defs(epsgCode);
    
    if (existing) return; // Ya existe definición
    
    try {
        const response = await fetch(`https://epsg.io/${codeNum}.json`);
        if (!response.ok) return;
        
        const data = await response.json();
        if (!data.wkt) return;
        
        window.proj4.defs(epsgCode, data.wkt);
    } catch (error) {
        console.warn(`⚠️ No se pudo cargar definición EPSG:${codeNum}`, error);
    }
};
```

**¿Qué hace?** Descarga definiciones de proyección desde epsg.io si no las tiene locales.

---

### 3.4 🔴 prepareSentinelStatistics() - CRÍTICO
**Ubicación:** [app.js](app.js#L1067-L1200)

```javascript
const prepareSentinelStatistics = (georaster) => {
    if (!georaster || !georaster.values) {
        console.warn('⚠️ prepareSentinelStatistics: georaster o values inválido');
        return { 
            min: 0, max: 65535, scaleFactor: 1, 
            percentile2: 0, percentile98: 65535, 
            bandStats: [], error: 'no_values' 
        };
    }

    const bandStats = [];
    const values = Array.isArray(georaster.values) ? georaster.values : [georaster.values];
    
    console.log(`📊 Leyendo ${values.length} banda(s) de georaster...`);

    // Para cada banda, calcular estadísticas correctas
    values.forEach((band, bandIdx) => {
        if (!band) {
            console.warn(`⚠️ Banda ${bandIdx} es null/undefined`);
            return;
        }
        
        // ⭐ CRÍTICO: Conversión robusta a array SIN usar .flat() que falla en TypedArray
        let flatArray = [];
        
        // Caso 1: Es un TypedArray (Uint16Array, Float32Array, etc.)
        if (ArrayBuffer.isView(band)) {
            flatArray = Array.from(band);
            console.log(`📈 Banda ${bandIdx}: TypedArray (${band.constructor.name}) de ${band.length} píxeles`);
        }
        // Caso 2: Es un Array normal
        else if (Array.isArray(band)) {
            // Verificar si es array 2D (filas de píxeles)
            if (band.length > 0 && (Array.isArray(band[0]) || ArrayBuffer.isView(band[0]))) {
                // Desempaquetar array 2D SIN usar .flat()
                for (let row = 0; row < band.length; row++) {
                    const rowData = band[row];
                    if (ArrayBuffer.isView(rowData)) {
                        flatArray.push(...rowData);
                    } else if (Array.isArray(rowData)) {
                        flatArray.push(...rowData);
                    } else {
                        flatArray.push(rowData);
                    }
                }
                console.log(`📈 Banda ${bandIdx}: Array 2D deserializado (${band.length} filas)`);
            } else {
                // Array 1D
                flatArray = Array.from(band);
                console.log(`📈 Banda ${bandIdx}: Array 1D de ${band.length} píxeles`);
            }
        }
        
        if (flatArray.length === 0) {
            console.warn(`⚠️ Banda ${bandIdx}: Array plano vacío`);
            return;
        }
        
        // Filtrar valores válidos (excluir noData, infinitos, NaN)
        const validValues = flatArray
            .filter(v => {
                const num = Number(v);
                return Number.isFinite(num) && 
                       num !== georaster.noDataValue && 
                       num !== null && 
                       num !== undefined;
            })
            .sort((a, b) => Number(a) - Number(b));
        
        if (validValues.length === 0) {
            console.warn(`⚠️ Banda ${bandIdx}: Sin valores válidos después de filtrar`);
            return;
        }
        
        // 📊 CALCULAR PERCENTILES REALES (ignorar extremos)
        // P2 y P98 evitan outliers en los extremos del histograma
        const p2Index = Math.max(0, Math.floor((validValues.length - 1) * 0.02));
        const p98Index = Math.min(validValues.length - 1, Math.ceil((validValues.length - 1) * 0.98));
        
        const rawPercentile2 = Number(validValues[p2Index]);
        const rawPercentile98 = Number(validValues[p98Index]);
        const rawMedian = Number(validValues[Math.floor(validValues.length / 2)]);
        const rawMin = Number(validValues[0]);
        const rawMax = Number(validValues[validValues.length - 1]);
        
        // 🔴 DETECTAR SI ES SENTINEL-2 CRUDO (UInt16)
        // Si maxVal está en rango Sentinel-2 (> 10000 y <= 65535), 
        // aplicar /10000 para convertir DN a reflectancia
        const isRawSentinel = rawMax > 10000 && rawMax <= 65535;
        const scaleFactor = isRawSentinel ? 0.0001 : 1; // DN/10000 = reflectancia
        
        console.log(`✅ Banda ${bandIdx}: isRawSentinel=${isRawSentinel}, scaleFactor=${scaleFactor}, rawMin=${rawMin}, rawMax=${rawMax}, P2=${rawPercentile2}, P98=${rawPercentile98}`);
        
        bandStats.push({
            bandIndex: bandIdx,
            // Almacenar sin escalar aquí (valores RAW)
            rawPercentile2: rawPercentile2,
            rawPercentile98: rawPercentile98,
            scaleFactor: scaleFactor,
            isRawSentinel: isRawSentinel,
            // Valores escalados para compatibilidad
            min: rawPercentile2 * scaleFactor,
            max: rawPercentile98 * scaleFactor,
            median: rawMedian * scaleFactor,
            // Debug info
            sampleCount: validValues.length,
            rawMin: rawMin,
            rawMax: rawMax
        });
    });

    if (bandStats.length === 0) {
        console.error('❌ prepareSentinelStatistics: NO se calcularon estadísticas para ninguna banda!');
        return { 
            min: 0, max: 65535, scaleFactor: 1, 
            percentile2: 0, percentile98: 65535, 
            bandStats: [], error: 'no_stats' 
        };
    }

    // Usar la primera banda para estadísticas globales
    const primaryStats = bandStats[0];
    
    const result = {
        // Percentiles SIN escalar (valores RAW)
        rawPercentile2: primaryStats.rawPercentile2,
        rawPercentile98: primaryStats.rawPercentile98,
        scaleFactor: primaryStats.scaleFactor,
        // Percentiles escalados (para compatibilidad)
        min: primaryStats.min,
        max: primaryStats.max,
        median: primaryStats.median,
        percentile2: primaryStats.percentile2 || primaryStats.min,
        percentile98: primaryStats.percentile98 || primaryStats.max,
        // Info
        bandStats: bandStats,
        isRawSentinel: primaryStats.isRawSentinel,
        bandCount: bandStats.length
    };
    
    console.log(`✅ Estadísticas finales:`, result);
    return result;
};
```

**¿Qué hace?** 
1. Lee TODOS los píxeles de la banda
2. Convierte TypedArray a Array sin usar `.flat()` (buggy)
3. Filtra valores válidos
4. Calcula **P2 y P98** (percentiles de verdad, no 0-65535)
5. Detecta si es Sentinel-2 crudo (UInt16)
6. Retorna estadísticas para usarlas en render

**¿Por qué es crítico?**
- Sin esto, Sentinel-2 aparece COMPLETAMENTE GRIS
- Porque normalizaría contra 0-65535 en lugar de real P2-P98

---

### 3.5 readGeoTiffMetadata()
**Ubicación:** [app.js](app.js#L1204-L1265)

```javascript
const readGeoTiffMetadata = async (arrayBuffer) => {
    if (!arrayBuffer || !window.GeoTIFF?.fromArrayBuffer) return null;
    
    try {
        const tiff = await window.GeoTIFF.fromArrayBuffer(arrayBuffer);
        const image = await tiff.getImage();
        const geoKeys = image.getGeoKeys ? image.getGeoKeys() : {};

        // Buscar código EPSG en diferentes claves
        const projected = Number(geoKeys?.ProjectedCSTypeGeoKey);
        const geographic = Number(geoKeys?.GeographicTypeGeoKey);
        const pcs = Number(geoKeys?.PCS);
        const epsg = (projected > 0 ? projected : 
                     (geographic > 0 ? geographic : 
                     (pcs > 0 ? pcs : null)));

        if (Number.isFinite(epsg)) {
            await ensureProjectionDefinition(epsg);
        }

        let boundsWgs84 = null;
        let rawBbox = null;

        // Intentar obtener bounding box
        if (typeof image.getBoundingBox === 'function') {
            rawBbox = image.getBoundingBox();
        } else if (image.fileDirectory) {
            // Fallback: leer directo del GeoTIFF
            const dir = image.fileDirectory;
            if (dir.ModelTiepoint && dir.ModelPixelScale) {
                const [, , , tx, ty, tz] = dir.ModelTiepoint;
                const [sx, sy, sz] = dir.ModelPixelScale;
                const w = image.getWidth();
                const h = image.getHeight();
                rawBbox = [tx, ty - (h * sy), tx + (w * sx), ty];
            }
        }

        if (Array.isArray(rawBbox) && rawBbox.length === 4) {
            const [minX, minY, maxX, maxY] = rawBbox.map(Number);
            if ([minX, minY, maxX, maxY].every(Number.isFinite)) {
                const alreadyWgs84 = minX >= -180 && maxX <= 180 && 
                                    minY >= -90 && maxY <= 90;
                
                if (alreadyWgs84) {
                    boundsWgs84 = [[Math.min(minY, maxY), Math.min(minX, maxX)], 
                                  [Math.max(minY, maxY), Math.max(minX, maxX)]];
                } else if (Number.isFinite(epsg) && window.proj4) {
                    try {
                        const from = `EPSG:${Math.trunc(epsg)}`;
                        const sw = window.proj4(from, 'EPSG:4326', [minX, minY]);
                        const ne = window.proj4(from, 'EPSG:4326', [maxX, maxY]);
                        if (sw && ne) {
                            boundsWgs84 = [[Math.min(sw[1], ne[1]), Math.min(sw[0], ne[0])], 
                                          [Math.max(sw[1], ne[1]), Math.max(sw[0], ne[0])]];
                        }
                    } catch (e) { 
                        console.warn("Proj4 transformation failed", e); 
                    }
                }
            }
        }

        return {
            epsg: Number.isFinite(epsg) ? Math.trunc(epsg) : null,
            boundsWgs84,
            width: image.getWidth(),
            height: image.getHeight()
        };
    } catch (error) {
        console.error("Metadata extraction error:", error);
        return null;
    }
};
```

**¿Qué hace?** Lee metadatos GeoTIFF (EPSG, bounds, dimensiones)

---

### 3.6 buildGeoRasterPreview()
**Ubicación:** [app.js](app.js#L1267-L1405)

```javascript
const buildGeoRasterPreview = async (georaster, maxSide = 1400) => {
    // Crear una pequeña imagen PNG de preview para mostrar en sidebar
    // Sin entrar en detalles, genera canvas y retorna PNG data URL
    // ...
    // Usa toByte() y procesamiento similar a map.js
    // ...
};
```

**¿Qué hace?** Crea una pequeña imagen PNG preview para seleccionar en el sidebar

---

### 3.7 buildFallbackPreview()
**Ubicación:** [app.js](app.js#L1407-L1422)

```javascript
const buildFallbackPreview = (width = 256, height = 256) => {
    try {
        const canvas = document.createElement('canvas');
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
```

**¿Qué hace?** Crea un placeholder gris si preview falla

---

### 3.8 canRenderImageUrl()
**Ubicación:** [app.js](app.js#L1424-L1453)

```javascript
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
```

**¿Qué hace?** Verifica si un URL de imagen se puede renderizar

---

## 🟢 4. RENDERIZADO EN EL MAPA (map.js)

### 4.1 🔴 createSentinelColorFn() - PIPELINE DE COLORES PROFESIONAL
**Ubicación:** [map.js](map.js#L177-L247)

```javascript
const createSentinelColorFn = (sentinelStats, rasterLayer) => {
    if (!sentinelStats) {
        console.warn('⚠️ createSentinelColorFn: sentinelStats es null');
        return null;
    }

    // IMPORTANTE: Usar percentiles RAW (sin escalar) y scaleFactor por separado
    const { rawPercentile2, rawPercentile98, scaleFactor, isRawSentinel } = sentinelStats;
    const georaster = rasterLayer?.georaster;
    const noDataValue = Number(georaster?.noDataValue);
    const brightness = Number(rasterLayer?.brightness ?? 1);
    const contrast = Number(rasterLayer?.contrast ?? 1);
    const gammaValue = Number(rasterLayer?.gamma ?? 1);
    const alpha = Number(rasterLayer?.opacity ?? 0.85);

    // Verificar que tenemos valores válidos
    if (!Number.isFinite(rawPercentile2) || !Number.isFinite(rawPercentile98)) {
        console.warn('⚠️ createSentinelColorFn: percentiles inválidos', 
                    { rawPercentile2, rawPercentile98 });
        return null;
    }

    // Rango visual correcto (en valores RAW, sin escalar)
    const visualMin = Number(rawPercentile2);
    const visualMax = Number(rawPercentile98);
    const visualRange = visualMax - visualMin || 1;
    const safeScaleFactor = Number(scaleFactor) || 1;

    console.log(`🎨 createSentinelColorFn: visualMin=${visualMin}, visualMax=${visualMax}, scaleFactor=${safeScaleFactor}`);

    return (values) => {
        if (!values) return null;

        // Obtener primer valor (banda individual para Sentinel-2)
        let rawValue = null;
        if (Array.isArray(values) && values.length > 0) {
            rawValue = values[0];
        } else if (ArrayBuffer.isView(values) && values.length > 0) {
            rawValue = values[0];
        } else {
            rawValue = values;
        }

        const rawNum = Number(rawValue);

        // Validar píxel
        if (!Number.isFinite(rawNum) || rawNum === noDataValue) {
            return null;
        }

        // PASO 1: Normalizar DIRECTAMENTE contra percentiles RAW
        // NO aplicar scaleFactor aquí - los percentiles ya están en escala RAW
        let normalized = (rawNum - visualMin) / visualRange;
        normalized = Math.max(0, Math.min(1, normalized));

        // PASO 2: Auto-levels (power transform para elevar detalles oscuros)
        let boosted = Math.min(1, Math.pow(normalized, 0.4) * 1.25);

        // PASO 3: Aplicar controles manuales de usuario
        boosted = boosted * brightness;
        boosted = (boosted - 0.5) * contrast + 0.5;
        boosted = Math.pow(Math.max(0, Math.min(1, boosted)), 1 / gammaValue);

        // PASO 4: Convertir a byte (0-255)
        const byte = Math.max(0, Math.min(255, Math.round(15 + (boosted * 240))));

        // Retornar en escala de grises para banda única
        const a = Math.round(255 * alpha);
        return `rgba(${byte}, ${byte}, ${byte}, ${a})`;
    };
};
```

**¿Qué hace?**
1. Usa percentiles REALES (P2, P98) calculados en `prepareSentinelStatistics()`
2. **NO normaliza contra 0-65535** (que es por qué aparecía gris)
3. Aplica auto-levels (power transform 0.4 para detalles)
4. Aplica controles de brillo/contraste/gamma del usuario
5. Retorna `rgba(byte, byte, byte, alpha)` para cada píxel

---

### 4.2 createGeoRasterColorFn()
**Ubicación:** [map.js](map.js#L248-L376)

```javascript
const createGeoRasterColorFn = (rasterLayer) => {
    // NUEVO: Si hay estadísticas Sentinel-2, usar el pipeline profesional
    if (rasterLayer?.sentinelStats) {
        return createSentinelColorFn(rasterLayer.sentinelStats, rasterLayer);
    }

    // Si no, usar el pipeline por defecto (para RGB naturales, etc.)
    const georaster = rasterLayer?.georaster;
    const mins = georaster?.mins || [];
    const maxs = georaster?.maxs || [];
    // ... resto del código ...
};
```

**¿Qué hace?** Detecta si tiene `sentinelStats`, si es así usa pipeline Sentinel-2, si no usa el tradicional.

---

### 4.3 Donde se usa en Leaflet
**Ubicación:** [map.js](map.js#L770)

```javascript
new GeoRasterLayer({
    georaster: layer.georaster,
    opacity: layer.opacity,
    pixelValuesToColorFn: createGeoRasterColorFn(layer)  // ⭐ Aquí se usa
})
```

**¿Qué hace?** GeoRasterLayer llama `pixelValuesToColorFn()` para CADA píxel que renderiza.

---

## 📊 DIAGRAMA DEL FLUJO COMPLETO

```
Usuario selecciona archivo TIFF
         ↓
Input HTML (accept=".tif,.tiff,...")
         ↓
onChange → onRasterUpload(file)
         ↓
handleRasterUpload(file)
         ├─ PASO 1: file.arrayBuffer() → datos binarios completos
         ├─ PASO 2: readGeoTiffMetadata(arrayBuffer) → EPSG, bounds
         ├─ PASO 3: window.parseGeoraster(arrayBuffer) → georaster object
         │          {width, height, values[], projection, xmin, ymin, xmax, ymax}
         ├─ PASO 4: parseProjectionCode(georaster.projection) → EPSG code
         ├─ PASO 5: getRasterBoundsFromGeoRaster(georaster) → [[S,W],[N,E]]
         ├─ PASO 6: bandCount = georaster.numberOfRasters
         ├─ PASO 7: buildGeoRasterPreview(georaster) → PNG preview
         ├─ 🔴 PASO 8: prepareSentinelStatistics(georaster) → {rawP2, rawP98, scaleFactor}
         │           └─ Lee todos los píxeles
         │           └─ Filtra valores válidos
         │           └─ Calcula percentiles REALES
         │           └─ Detecta si es Sentinel-2 UInt16
         ├─ PASO 9: newRasterLayer = {
         │           id, name, type, georaster,
         │           bounds, visible, opacity,
         │           brightness, contrast, gamma,
         │           sentinelStats: {rawP2, rawP98, scaleFactor}
         │        }
         ├─ PASO 10: setRasterLayers([...prev, newRasterLayer]) → React state
         ├─ PASO 11: setActiveRasterLayerId(rasterId)
         └─ PASO 12: fitMapToBounds(bounds) → pan/zoom mapa
                     ↓
            RENDER EN EL MAPA
                     ↓
            useEffect en map.js detecta rasterLayers cambió
                     ↓
            createGeoRasterColorFn(newRasterLayer)
                     ├─ Detecta sentinelStats ✅
                     ├─ Retorna createSentinelColorFn()
                     ↓
            GeoRasterLayer.pixelValuesToColorFn = (values) => {...}
                     ↓
            Para CADA píxel que renderiza:
                     ├─ rawValue = valores[0]
                     ├─ normalized = (rawValue - rawP2) / (rawP98 - rawP2)
                     ├─ boosted = Math.pow(normalized, 0.4) * 1.25 // auto-levels
                     ├─ boosted *= brightness // controles usuario
                     ├─ boosted = (boosted - 0.5) * contrast + 0.5
                     ├─ boosted = Math.pow(boosted, 1/gamma)
                     ├─ byte = 15 + (boosted * 240)
                     └─ return `rgba(${byte}, ${byte}, ${byte}, ${alpha})`
                     ↓
            Pixel se renderiza en el mapa
                     ↓
            Usuario ve imagen CON CONTRASTE (no gris)
```

---

## 🔑 PUNTOS CLAVE

| Componente | Archivo | Línea | Propósito |
|-----------|---------|-------|----------|
| Input HTML | app.js | 609 | Aceptar archivos TIFF |
| handleRasterUpload | app.js | 1456 | Orquestador principal |
| prepareSentinelStatistics | app.js | 1067 | 🔴 **CRÍTICO**: Calcular percentiles |
| readGeoTiffMetadata | app.js | 1204 | Extraer metadatos |
| createSentinelColorFn | map.js | 177 | 🔴 **CRÍTICO**: Renderizar píxeles |
| createGeoRasterColorFn | map.js | 248 | Detectar y usar estadísticas |

---

## ⚠️ PROBLEMAS CONOCIDOS & FIX

### Problema: Imagen completamente gris
**Causa:** Normalización contra 0-65535 en lugar de P2-P98  
**Fix:** `prepareSentinelStatistics()` + `createSentinelColorFn()`

### Problema: ".flat() is not a function"
**Causa:** Uint16Array no tiene método .flat()  
**Fix:** Usar `Array.from()` + loop manual para arrays 2D

### Problema: Percentiles escalados incorrectamente
**Causa:** Duplicar scaling (rawP2 * scaleFactor en prepareSentinelStatistics, Y en createSentinelColorFn)  
**Fix:** Almacenar `rawPercentile2/98` sin escalar, aplicar `scaleFactor` solo en render

---

**Última actualización:** 25/02/2026

