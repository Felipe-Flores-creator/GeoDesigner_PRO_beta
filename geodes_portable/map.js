// ========================================================================
// CAPA ESPECIALIZADA: LABELING LAYER (Motor de Etiquetado Avanzado)
// ========================================================================
const LabelingLayer = L.Layer.extend({
    onAdd: function (map) {
        this._map = map;
        this._container = L.DomUtil.create('canvas', 'leaflet-labeling-layer');
        this._container.style.position = 'absolute';
        this._container.style.top = 0;
        this._container.style.left = 0;
        this._container.style.pointerEvents = 'none';
        this._container.style.zIndex = 700;
        map.getPanes().overlayPane.appendChild(this._container);

        map.on('move zoom viewreset', this._syncAndRedraw, this);
        this._engine = (window.LabelEngine) ? new window.LabelEngine() : { calculateLayout: () => [], labelClasses: [] };
        this._sync();
        this._draw();
    },
    onRemove: function (map) {
        L.DomUtil.remove(this._container);
        map.off('move zoom viewreset', this._syncAndRedraw, this);
    },
    _sync: function () {
        if (!this._map) return;
        const size = this._map.getSize();
        this._container.width = size.x;
        this._container.height = size.y;
        const topLeft = this._map.containerPointToLayerPoint([0, 0]);
        L.DomUtil.setPosition(this._container, topLeft);
    },
    _syncAndRedraw: function () {
        this._sync();
        this._draw();
    },
    _draw: function () {
        const ctx = this._container.getContext('2d');
        if (!ctx || !this._map || !this.options.features) return;
        ctx.clearRect(0, 0, this._container.width, this._container.height);

        const zoom = this._map.getZoom();
        const scale = Math.pow(2, zoom - 15);
        const clampedScale = Math.max(0.5, Math.min(scale, 4));
        const topLeft = this._map.containerPointToLayerPoint([0, 0]);
        const style = this.options.style;

        // ── Convertir labelStyle del panel → labelClasses para el engine ──
        this._engine.labelClasses = [{
            enabled: true,
            expression: style.expression || '$feature.name',
            sqlQuery: style.sqlQuery || '',
            priority: (style.visibility && style.visibility.priority) || 50,
            minScale: 0,
            maxScale: Infinity,
            style: {
                fontFamily: (style.font && style.font.family) || 'Inter',
                fontSize: (style.font && style.font.size) || 12,
                fontWeight: (style.font && style.font.weight) || 'bold',
                fontColor: (style.font && style.font.color) || '#FFFFFF',
                haloColor: (style.halo && style.halo.color) || '#000000',
                haloSize: (style.halo && style.halo.size) || 2
            },
            placement: {
                position: (style.placement && style.placement.position) || 'best_fit',
                offset: 5,
                allowOverlap: (style.placement && style.placement.allowOverlap) || false,
                rotation: (style.placement && style.placement.rotation) || 0
            }
        }];

        // ── Llamar calculateLayout con firma correcta: (features, map, scale) ──
        const resolvedLabels = this._engine.calculateLayout(this.options.features, this._map, clampedScale);

        resolvedLabels.forEach(label => {
            const ls = label.style || {};
            const fontSize = (ls.fontSize || (style.font && style.font.size) || 12) * clampedScale;
            const fontFamily = ls.fontFamily || (style.font && style.font.family) || 'Inter';
            const fontWeight = ls.fontWeight || (style.font && style.font.weight) || 'bold';
            const fontColor = ls.fontColor || (style.font && style.font.color) || '#FFFFFF';
            const haloColor = ls.haloColor || (style.halo && style.halo.color) || '#000000';
            const haloSize = (ls.haloSize || (style.halo && style.halo.size) || 2) * clampedScale;

            ctx.save();
            ctx.translate(label.x - topLeft.x, label.y - topLeft.y);

            const rotation = label.rotation || (style.placement && style.placement.rotation) || 0;
            if (rotation) {
                ctx.rotate(rotation * Math.PI / 180);
            }

            ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
            ctx.textAlign = label.textAlign || 'center';
            ctx.textBaseline = label.textBaseline || 'middle';

            // Halo/Buffer
            if (haloSize > 0) {
                ctx.strokeStyle = haloColor;
                ctx.lineWidth = haloSize;
                ctx.lineJoin = 'round';
                ctx.miterLimit = 2;
                ctx.strokeText(label.text, 0, 0);
            }

            // Typography
            ctx.fillStyle = fontColor;
            ctx.fillText(label.text, 0, 0);

            ctx.restore();
        });
    }
});

window.MapView = React.memo(function MapView(props) {
    const {
        data,
        geoJsonData,
        basemap,
        rasterLayers,
        activeRasterLayerId,
        riskLayers,
        gisLayers,
        layerStyles,
        drawingMode,
        activeLayerId,
        activeSidebar,
        is3DPersistent,
        activeHazardPolygon,
        isMovementActive,
        hazardType,
        particleSpeed,
        hazardDirection,
        onBasemapChange,
        vectorToolId,
        vectorPreview,
        selectedFeatureMap,
        vectorDrawMode,
        vectorCursor,
        onVectorMapEvent,
        labelStyle,
        truckData,
        truckPhotos,
        setTruckPhotos,
        snappingConfig,
    } = props;
    const mapContainerRef = React.useRef(null);
    const mapRef = React.useRef(null);
    const drawingSessionRef = React.useRef({ features: [], type: null });
    const layersRef = React.useRef({
        baselayers: {},
        activeBasemap: 'dark',
        rasterGroup: null,
        rasterInstances: {},
        gisGroup: null,
        gisInstances: {}, // Nueva referencia para rastrear instancias de capas vectoriales
        riskGroup: null,
        simGroup: null,
        animId: null,
        drawGroup: null,
        vectorPreviewGroup: null,
        vectorDrawGroup: null,
        labelingGroup: null,
        truckMarkerGroup: null, // <--- New group for truck markers
        truckMarker: null       // <--- Reference to the active truck marker
    });

    const [controllerUpdateId, setControllerUpdateId] = React.useState(0);
    const [mouseCoords, setMouseCoords] = React.useState({ lat: 0, lng: 0, zoom: 0 });

    // Actualización de controladores en tiempo real (puntos puestos)
    React.useEffect(() => {
        const handler = () => setControllerUpdateId(prev => prev + 1);
        window.addEventListener('geodes:refreshSimulationControllers', handler);
        return () => window.removeEventListener('geodes:refreshSimulationControllers', handler);
    }, []);

    const clampByte = (value) => Math.max(0, Math.min(255, Math.round(value)));
    const hexToRgb = (hex) => {
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        return result ? {
            r: parseInt(result[1], 16),
            g: parseInt(result[2], 16),
            b: parseInt(result[3], 16)
        } : { r: 255, g: 255, b: 0 };
    };
    const defaultRangeFromValue = (value) => {
        const numeric = Number(value);
        if (!Number.isFinite(numeric)) return [0, 1];
        const abs = Math.abs(numeric);
        if (abs <= 1) return [0, 1];
        if (numeric < 0) return [-abs, abs];
        if (abs <= 255) return [0, 255];
        if (abs <= 65535) return [0, 65535];
        return [0, abs];
    };

    const calculatePercentile = (values, percentile) => {
        const finite = values.filter(v => Number.isFinite(v)).sort((a, b) => a - b);
        if (finite.length === 0) return 0;
        const index = Math.ceil((percentile / 100) * finite.length) - 1;
        return finite[Math.max(0, Math.min(index, finite.length - 1))];
    };

    const normalizeBandValue = (value, min, max, usePercentile = false, bandValues = null) => {
        if (value == null || Number.isNaN(value)) return 0;
        let safeMin = min;
        let safeMax = max;

        if (usePercentile && bandValues && Array.isArray(bandValues) && bandValues.length > 10) {
            safeMin = calculatePercentile(bandValues, 2);
            safeMax = calculatePercentile(bandValues, 98);
        }

        const hasValidRange = Number.isFinite(safeMin) && Number.isFinite(safeMax) && safeMax > safeMin;
        if (!hasValidRange) {
            const [defMin, defMax] = defaultRangeFromValue(value);
            safeMin = defMin;
            safeMax = defMax;
        }
        const range = safeMax - safeMin || 1;
        return Math.max(0, Math.min(1, (Number(value) - safeMin) / range));
    };
    const gammaLift = (value, gamma = 0.72) => {
        const v = Math.max(0, Math.min(1, Number(value) || 0));
        return Math.pow(v, gamma);
    };

    const indexToColor = (indexValue, alpha = 0.9) => {
        const v = Math.max(-1, Math.min(1, Number(indexValue) || 0));
        if (v < -0.2) return 'rgb(239, 68, 68)';
        if (v < 0.1) return 'rgb(251, 191, 36)';
        if (v < 0.4) return 'rgb(52, 211, 153)';
        return 'rgb(22, 163, 74)';
    };

    const normalizeColormapName = (input) => {
        const key = String(input ?? 'default').trim().toLowerCase();
        if (!key || key === 'default') return 'default';
        // Keep the selected name as-is; the colormap resolver handles unknown names.
        return key;
    };

    // PIPELINE PROFESIONAL DE SENTINEL-2
    // Soluciona problema: GeoTIFF UInt16 (0-65535) aparece gris porque se normaliza incorrectamente
    // Solución: Usar percentiles reales (2-98%) calculados al cargar, no rango 0-65535
    // ===================================================================
    // GLOBAL MUTABLE STYLE REGISTRY
    // This is the key fix for the tile cache problem. GeoRasterLayer
    // caches rendered tiles per zoom level using the colorFn captured
    // at creation time. By reading from a global registry inside the fn,
    // we ensure ALL tiles (cached or new) always use the latest colormap.
    // ===================================================================
    if (!window._GEODES_RASTER_STYLE) window._GEODES_RASTER_STYLE = {};

    // ===================================================================
    // COLOR LUT — Precalcula 256 entradas por colormap para lookup O(1)
    // Evita llamar getColormapColor() por cada píxel (muy costoso en CPU)
    // ===================================================================
    if (!window._GEODES_COLOR_LUT) window._GEODES_COLOR_LUT = {};

    const buildColorLUT = (colormapName) => {
        if (window._GEODES_COLOR_LUT[colormapName]) return window._GEODES_COLOR_LUT[colormapName];
        const lut = new Array(256);
        for (let i = 0; i < 256; i++) {
            const t = i / 255;
            lut[i] = (window.getColormapColor ? window.getColormapColor(t, colormapName) : null) || `rgb(${i},${i},${i})`;
        }
        window._GEODES_COLOR_LUT[colormapName] = lut;
        return lut;
    };

    // Invalidar LUT para forzar recalculo cuando cambia el colormap
    window._geodesInvalidateLUT = (name) => { if (name) delete window._GEODES_COLOR_LUT[name]; };

    const createSentinelColorFn = (sentinelStats, rasterLayer) => {
        if (!sentinelStats) {
            console.warn('⚠️ createSentinelColorFn: sentinelStats es null');
            return null;
        }

        const { rawPercentile2, rawPercentile98 } = sentinelStats;
        const georaster = rasterLayer?.georaster;
        const noDataValue = Number(georaster?.noDataValue);
        const layerId = rasterLayer?.id;

        if (!Number.isFinite(rawPercentile2) || !Number.isFinite(rawPercentile98)) {
            console.warn('⚠️ createSentinelColorFn: percentiles inválidos', { rawPercentile2, rawPercentile98 });
            return null;
        }

        const visualMin = Number(rawPercentile2);
        const visualMax = Number(rawPercentile98);
        const visualRange = visualMax - visualMin || 1;

        console.log(`%c🎨 createSentinelColorFn created: id=${layerId}`, "color: #ff00ff; font-weight: bold; background: #000; padding: 2px;");

        return (values) => {
            if (!values) return null;

            // READ FROM GLOBAL REGISTRY — not from stale closure captures
            const style = (window._GEODES_RASTER_STYLE && window._GEODES_RASTER_STYLE[layerId]) || {};
            const brightness = Number(style.brightness ?? 1);
            const contrast = Number(style.contrast ?? 1);
            const gammaValue = Number(style.gamma ?? 1);
            const alpha = Number(style.opacity ?? 0.85);
            const colormapName = normalizeColormapName(style.colormap);

            let rawValue = null;
            if (Array.isArray(values) && values.length > 0) {
                rawValue = values[0];
            } else if (ArrayBuffer.isView(values) && values.length > 0) {
                rawValue = values[0];
            } else {
                rawValue = values;
            }

            const rawNum = Number(rawValue);

            if (!Number.isFinite(rawNum) || rawNum === noDataValue) {
                return null;
            }

            let normalized = (rawNum - visualMin) / visualRange;
            normalized = Math.max(0, Math.min(1, normalized));

            let boosted = Math.min(1, Math.pow(normalized, 0.4) * 1.25);
            boosted = boosted * brightness;
            boosted = (boosted - 0.5) * contrast + 0.5;
            boosted = Math.pow(Math.max(0, Math.min(1, boosted)), 1 / gammaValue);

            const bval = Number.isFinite(boosted) ? boosted : 0;
            const byte = Math.max(0, Math.min(255, Math.round(15 + (bval * 240))));

            if (colormapName !== 'default') {
                try {
                    // LUT lookup O(1) — mucho más rápido que getColormapColor() por píxel
                    const lut = buildColorLUT(colormapName);
                    const idx = Math.min(255, Math.floor(normalized * 255));
                    const color = lut[idx];
                    if (color && typeof color === 'string') {
                        if (color.startsWith('rgb(') && !color.startsWith('rgba(')) {
                            return color.replace('rgb(', 'rgba(').replace(')', `, ${alpha})`);
                        }
                        return color;
                    }
                } catch (e) { }
            }

            const finalAlpha = Number.isFinite(alpha) ? alpha : 0.85;
            if (finalAlpha <= 0) return null;
            return `rgba(${byte}, ${byte}, ${byte}, ${finalAlpha})`;
        };
    };


    const createGeoRasterColorFn = (rasterLayer) => {
        if (rasterLayer?.sentinelStats) {
            return createSentinelColorFn(rasterLayer.sentinelStats, rasterLayer);
        }

        const georaster = rasterLayer?.georaster;
        const mins = georaster?.mins || [];
        const maxs = georaster?.maxs || [];
        const noDataValue = Number(georaster?.noDataValue);
        const hasNoDataValue = Number.isFinite(noDataValue);
        const layerId = rasterLayer?.id;

        const toFiniteNumber = (input) => {
            if (input == null) return null;
            if (typeof input === 'number') return Number.isFinite(input) ? input : null;
            if (Array.isArray(input) || ArrayBuffer.isView(input)) {
                for (let i = 0; i < input.length; i += 1) {
                    const nested = toFiniteNumber(input[i]);
                    if (nested != null) return nested;
                }
                return null;
            }
            const parsed = Number(input);
            return Number.isFinite(parsed) ? parsed : null;
        };

        const toSampleArray = (input) => {
            if (input == null) return [];
            const raw = (Array.isArray(input) || ArrayBuffer.isView(input)) ? Array.from(input) : [input];
            return raw.map((v) => toFiniteNumber(v));
        };

        return (values) => {
            const sample = toSampleArray(values);
            if (!sample.length) return null;
            const finiteValues = sample.filter((v) => Number.isFinite(v));
            if (!finiteValues.length) return null;
            if (hasNoDataValue && finiteValues.every((v) => v === noDataValue)) return null;

            // READ FROM GLOBAL REGISTRY — bypasses closure staleness
            const style = (window._GEODES_RASTER_STYLE && window._GEODES_RASTER_STYLE[layerId]) || {};
            const alpha = Number(style.opacity ?? 0.85);
            const mode = style.processMode || 'original';
            const colormapName = normalizeColormapName(style.colormap);
            const brightness = Number(style.brightness ?? 1);
            const contrast = Number(style.contrast ?? 1);
            const gammaValue = Number(style.gamma ?? 1);

            if (!_loggedOnce) {
                const styleId = rasterLayer?._geodes_style_id || 'manual';
                const curZoom = (window.map ? window.map.getZoom() : '?');
                console.log(`[GEORASTER_RENDER] Rendering with colormap="${colormapName}" zoom=${curZoom} styleId=${styleId}`);
                _loggedOnce = true;
            }


            const toByte = (value, min, max) => {
                const normalized = normalizeBandValue(value, min, max);
                let boosted = Math.min(1, Math.pow(normalized, 0.4) * 1.25);
                boosted = boosted * brightness;
                boosted = (boosted - 0.5) * contrast + 0.5;
                boosted = Math.pow(Math.max(0, Math.min(1, boosted)), 1 / gammaValue);
                return clampByte(15 + (boosted * 240));
            };

            if (mode === 'custom_calc') {
                const expr = style.calculatorExpression;
                const assignments = style.bandAssignments || {};
                const bandNames = Object.values(assignments);
                
                if (!expr || bandNames.length === 0) return null;

                if (!rasterLayer._evaluatorFn) {
                    try {
                        rasterLayer._evaluatorFn = new Function(...bandNames, 'Math', `try { return ${expr}; } catch(e) { return 0; }`);
                    } catch(e) {
                        console.error("[CALC] Eval error:", e);
                        rasterLayer._evaluatorFn = () => 0;
                    }
                }

                const args = bandNames.map((name, i) => Number(sample[i]) || 0);
                const result = Number(rasterLayer._evaluatorFn(...args, Math));
                
                if (!Number.isFinite(result)) return null;

                let normalized = 0.5;
                if (result > 1 || result < -1) {
                    normalized = 1 / (1 + Math.exp(-result)); 
                } else {
                    normalized = (result + 1) / 2;
                }
                
                const alpha = Number(style.opacity ?? 0.85);

                if (colormapName !== 'default' && window.getColormapColor) {
                    const color = window.getColormapColor(normalized, colormapName);
                   if (color && typeof color === 'string') {
                        if (color.startsWith('rgb(')) return color.replace('rgb(', 'rgba(').replace(')', `, ${alpha})`);
                        return color;
                    }
                }
                const byte = clampByte(normalized * 255);
                return `rgba(${byte}, ${byte}, ${byte}, ${alpha})`;
            }

            if (mode === 'ndvi') {
                const red = Number(sample[2]);
                const nir = Number(sample[3]);
                if (!Number.isFinite(red) || !Number.isFinite(nir)) return null;
                const ndvi = (nir - red) / ((nir + red) || 1);
                const normalized = Math.max(0, Math.min(1, (ndvi + 1) / 2));
                return window.getColormapColor ? window.getColormapColor(normalized, colormapName) : `rgb(0, 255, 0)`;
            }

            if (mode === 'ndwi') {
                const green = Number(sample[1]);
                const nir = Number(sample[3]);
                if (!Number.isFinite(green) || !Number.isFinite(nir)) return null;
                const ndwi = (green - nir) / ((green + nir) || 1);
                const normalized = Math.max(0, Math.min(1, (ndwi + 1) / 2));
                return window.getColormapColor ? window.getColormapColor(normalized, colormapName) : `rgb(0, 0, 255)`;
            }

            if (mode === 'ndbr') {
                const nir = Number(sample[3]);
                const swir = Number(sample[4]);
                if (!Number.isFinite(nir) || !Number.isFinite(swir)) return null;
                const ndbr = (nir - swir) / ((nir + swir) || 1);
                const normalized = Math.max(0, Math.min(1, (ndbr + 1) / 2));
                return window.getColormapColor ? window.getColormapColor(normalized, colormapName) : `rgb(255, 100, 0)`;
            }

            if (mode === 'savi') {
                const red = Number(sample[2]);
                const nir = Number(sample[3]);
                if (!Number.isFinite(red) || !Number.isFinite(nir)) return null;
                const savi = 1.5 * (nir - red) / ((nir + red + 0.5) || 1);
                const normalized = Math.max(0, Math.min(1, (savi + 1) / 2));
                return window.getColormapColor ? window.getColormapColor(normalized, colormapName) : `rgb(255, 255, 0)`;
            }

            if (mode === 'evi') {
                const blue = Number(sample[0]);
                const red = Number(sample[2]);
                const nir = Number(sample[3]);
                if (!Number.isFinite(blue) || !Number.isFinite(red) || !Number.isFinite(nir)) return null;
                const evi = 2.5 * (nir - red) / ((nir + 6 * red - 7.5 * blue + 1) || 1);
                const normalized = Math.max(0, Math.min(1, (evi + 1) / 2));
                return window.getColormapColor ? window.getColormapColor(normalized, colormapName) : `rgb(128, 0, 255)`;
            }

            if (mode === 'ndsi') {
                const green = Number(sample[1]);
                const swir = Number(sample[4]);
                if (!Number.isFinite(green) || !Number.isFinite(swir)) return null;
                const ndsi = (green - swir) / ((green + swir) || 1);
                const normalized = Math.max(0, Math.min(1, (ndsi + 1) / 2));
                return window.getColormapColor ? window.getColormapColor(normalized, colormapName) : `rgb(0, 255, 255)`;
            }

            const first = finiteValues[0];
            const rValue = Number.isFinite(sample[0]) ? sample[0] : first;
            const gValue = Number.isFinite(sample[1]) ? sample[1] : rValue;
            const bValue = Number.isFinite(sample[2]) ? sample[2] : rValue;

            const safeMin = (i) => (Number.isFinite(mins[i]) ? mins[i] : (Number.isFinite(mins[0]) ? mins[0] : 0));
            const safeMax = (i) => {
                if (Number.isFinite(maxs[i])) return maxs[i];
                if (Number.isFinite(maxs[0])) return maxs[0];
                const band = georaster?.values?.[i] || georaster?.values?.[0];
                if (band) {
                    const flat = band.flat ? band.flat() : band;
                    let sampleMax = 0;
                    for (let j = 0; j < Math.min(flat.length, 100); j++) {
                        const v = Math.abs(flat[j]);
                        if (Number.isFinite(v) && v > sampleMax) sampleMax = v;
                    }
                    if (sampleMax > 255) return 65535;
                }
                return 255;
            };

            const r = toByte(rValue, safeMin(0), safeMax(0));
            const g = toByte(gValue, safeMin(1), safeMax(1));
            const b = toByte(bValue, safeMin(2), safeMax(2));

            if (mode === 'invert') return `rgb(${255 - r}, ${255 - g}, ${255 - b})`;

            if (colormapName !== 'default') {
                try {
                    // LUT lookup O(1) — evita llamar getColormapColor() por cada píxel
                    const normalizedColor = Math.max(0, Math.min(1, ((r + g + b) / 3) / 255));
                    const lut = buildColorLUT(colormapName);
                    const idx = Math.min(255, Math.floor(normalizedColor * 255));
                    const color = lut[idx];
                    if (color && typeof color === 'string') {
                        const finalAlpha = Number.isFinite(alpha) ? alpha : 0.85;
                        if (color.startsWith('rgb(') && !color.startsWith('rgba(')) {
                            return color.replace('rgb(', 'rgba(').replace(')', `, ${finalAlpha})`);
                        }
                        return color;
                    }
                } catch (e) {
                    console.warn('Colormap LUT lookup failed', e);
                }
            }

            if (!_loggedOnce && _errorCount < 1) {
                console.log(`[GEORASTER_COLOR_FN] Sample render pixel[0]=${rValue} -> rgb(${r},${g},${b}) alpha=${alpha}`);
            }

            const finalAlpha = Number.isFinite(alpha) ? alpha : 0.85;
            if (finalAlpha <= 0) return null;

            return `rgba(${r}, ${g}, ${b}, ${finalAlpha})`;
        };

    };

    // Motor de Dibujo Legacy (sidebar izquierdo)
    React.useEffect(() => {
        if (!mapRef.current || vectorToolId) return;
        const map = mapRef.current;
        if (!layersRef.current.drawGroup) {
            layersRef.current.drawGroup = L.featureGroup().addTo(map);
        }

        let points = [];
        let tempGraphic = null;
        let sessionMarkers = [];
        let vertexMarkers = []; // Marcadores numerados para cada vértice en tiempo real
        let measureTooltip = null; // Tooltip flotante de medición

        // Inicializar sesión si hay un modo activo
        if (drawingMode) {
            drawingSessionRef.current = { features: [], type: drawingMode === 'risk' ? 'polygon' : drawingMode };
        }

        const clearTemp = () => {
            if (tempGraphic) { map.removeLayer(tempGraphic); tempGraphic = null; }
        };

        const clearSessionVisuals = () => {
            sessionMarkers.forEach(m => map.removeLayer(m));
            sessionMarkers = [];
        };

        const clearVertexMarkers = () => {
            vertexMarkers.forEach(m => map.removeLayer(m));
            vertexMarkers = [];
        };

        const clearMeasureTooltip = () => {
            if (measureTooltip) { map.removeLayer(measureTooltip); measureTooltip = null; }
        };

        if (!drawingMode) {
            clearTemp();
            clearSessionVisuals();
            return;
        }

        const getSnappedLL = (e) => {
            let coords = [e.latlng.lng, e.latlng.lat];
            if (snappingConfig?.enabled && window.GisEngine) {
                const candidates = snappingConfig.scope === 'active'
                    ? (activeLayerId ? [gisLayers.find(l => l.id === activeLayerId)] : [])
                    : gisLayers;
                coords = window.GisEngine.snapCoordinate(coords, candidates, snappingConfig);
            }
            return L.latLng(coords[1], coords[0]);
        };

        const createSessionGraphic = (feature, type) => {
            const coords = feature.geometry.coordinates;
            if (type === 'point') {
                return L.circleMarker([coords[1], coords[0]], {
                    radius: 7, color: '#ffffff', fillColor: '#f43f5e', fillOpacity: 0.8, weight: 2
                }).addTo(map);
            } else if (type === 'line') {
                return L.polyline(coords.map(c => [c[1], c[0]]), {
                    color: '#fbbf24', weight: 4, opacity: 0.8, dashArray: '5,5'
                }).addTo(map);
            } else if (type === 'polygon') {
                return L.polygon(coords[0].map(c => [c[1], c[0]]), {
                    color: '#fbbf24', fillOpacity: 0.2, weight: 3, dashArray: '5,5'
                }).addTo(map);
            }
            return null;
        };

        // --- Utilidades de medición ---
        const haversineDistance = (a, b) => {
            // a, b son [lat, lng]
            const R = 6371000; // metros
            const dLat = (b[0] - a[0]) * Math.PI / 180;
            const dLon = (b[1] - a[1]) * Math.PI / 180;
            const sinA = Math.sin(dLat / 2);
            const sinB = Math.sin(dLon / 2);
            const c = sinA * sinA + Math.cos(a[0] * Math.PI / 180) * Math.cos(b[0] * Math.PI / 180) * sinB * sinB;
            return R * 2 * Math.atan2(Math.sqrt(c), Math.sqrt(1 - c));
        };

        const getPolylineLength = (pts) => {
            let total = 0;
            for (let i = 1; i < pts.length; i++) total += haversineDistance(pts[i-1], pts[i]);
            return total;
        };

        const formatDistance = (meters) => {
            if (meters < 1000) return `${meters.toFixed(1)} m`;
            return `${(meters / 1000).toFixed(3)} km`;
        };

        const formatArea = (pts) => {
            // Shoelace formula en grados -> convertir a m2 aprox
            if (pts.length < 3) return '';
            let area = 0;
            const n = pts.length;
            for (let i = 0; i < n; i++) {
                const j = (i + 1) % n;
                area += pts[i][1] * pts[j][0];
                area -= pts[j][1] * pts[i][0];
            }
            // 1 grado lat ≈ 111320 m, 1 grado lon ≈ 111320 * cos(lat)
            const centerLat = pts.reduce((s, p) => s + p[0], 0) / n;
            const mPerDegLat = 111320;
            const mPerDegLon = 111320 * Math.cos(centerLat * Math.PI / 180);
            const m2 = Math.abs(area) / 2 * mPerDegLat * mPerDegLon;
            if (m2 < 10000) return `${m2.toFixed(1)} m²`;
            if (m2 < 1e6) return `${(m2 / 10000).toFixed(2)} ha`;
            return `${(m2 / 1e6).toFixed(3)} km²`;
        };

        // Añadir marcador numerado en cada vértice
        const addVertexMarker = (latlng, index) => {
            const icon = L.divIcon({
                className: '',
                html: `<div style="background:#1d4ed8;color:#fff;border:2px solid #93c5fd;border-radius:50%;width:20px;height:20px;display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:900;font-family:monospace;box-shadow:0 0 6px rgba(59,130,246,0.8);">${index + 1}</div>`,
                iconSize: [20, 20],
                iconAnchor: [10, 10]
            });
            const m = L.marker(latlng, { icon, interactive: false, keyboard: false }).addTo(map);
            vertexMarkers.push(m);
        };

        // Actualizar el tooltip de medición en tiempo real
        const updateMeasureTooltip = (latlng, previewPoints) => {
            clearMeasureTooltip();
            if (previewPoints.length < 2) return;
            let label = '';
            if (drawingMode === 'line') {
                const dist = getPolylineLength(previewPoints);
                label = `📏 ${formatDistance(dist)}`;
            } else if (['polygon', 'risk'].includes(drawingMode)) {
                const dist = getPolylineLength(previewPoints);
                const area = formatArea(previewPoints);
                label = `📏 ${formatDistance(dist)} | 📐 ${area}`;
            }
            if (!label) return;
            measureTooltip = L.marker(latlng, {
                icon: L.divIcon({
                    className: '',
                    html: `<div style="background:rgba(15,23,42,0.92);color:#e2e8f0;border:1px solid #334155;border-radius:8px;padding:4px 10px;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 2px 12px rgba(0,0,0,0.5);pointer-events:none;">${label}</div>`,
                    iconAnchor: [0, 32]
                }),
                interactive: false, keyboard: false
            }).addTo(map);
        };

        const styleId = 'disable-interactive-css';
        if (!document.getElementById(styleId)) {
            const style = document.createElement('style');
            style.id = styleId;
            style.innerHTML = '.disable-pointer-events .leaflet-interactive { pointer-events: none !important; }';
            document.head.appendChild(style);
        }
        map.getContainer().classList.add('disable-pointer-events');

        const onClick = (e) => {
            const snappedLL = getSnappedLL(e);

            if (drawingMode === 'eraser') {
                if (window.GisEngine && window.onDeleteFeature) {
                    let best = null;
                    const layersToSearch = activeLayerId
                        ? gisLayers.filter(l => l.id === activeLayerId)
                        : gisLayers;
                    layersToSearch.forEach(layer => {
                        const r = window.GisEngine.findNearestVertex(layer, [snappedLL.lng, snappedLL.lat], 20);
                        if (r && r.featureId && (!best || r.distance < best.distance)) {
                            best = r;
                        }
                    });
                    if (best && best.featureId) {
                        window.onDeleteFeature(best.featureId);
                    }
                }
                return;
            }

            if (drawingMode === 'point') {
                const feature = {
                    type: 'Feature',
                    geometry: { type: 'Point', coordinates: [snappedLL.lng, snappedLL.lat] },
                    properties: { created: Date.now() }
                };
                drawingSessionRef.current.features.push(feature);
                const m = createSessionGraphic(feature, 'point');
                if (m) sessionMarkers.push(m);
                return;
            }

            if (['line', 'polygon', 'risk'].includes(drawingMode)) {
                const idx = points.length;
                points.push([snappedLL.lat, snappedLL.lng]);
                addVertexMarker(snappedLL, idx);
                clearTemp();
                if (drawingMode === 'line') {
                    tempGraphic = L.polyline(points, { color: '#fbbf24', dashArray: '5,5', weight: 4 }).addTo(map);
                } else {
                    tempGraphic = L.polygon(points, { color: '#fbbf24', dashArray: '5,5', fillOpacity: 0.2 }).addTo(map);
                }
            }
        };

        const onMouseMove = (e) => {
            if (points.length === 0 || drawingMode === 'point') return;
            const snappedLL = getSnappedLL(e);
            const currentPoints = [...points, [snappedLL.lat, snappedLL.lng]];
            clearTemp();
            if (drawingMode === 'line') {
                tempGraphic = L.polyline(currentPoints, { color: '#fbbf24', dashArray: '5,5', opacity: 0.5, weight: 4 }).addTo(map);
            } else {
                tempGraphic = L.polygon(currentPoints, { color: '#fbbf24', dashArray: '5,5', fillOpacity: 0.1, opacity: 0.5 }).addTo(map);
            }
            // Actualizar tooltip de medición
            updateMeasureTooltip(snappedLL, currentPoints);
            setMouseCoords({ lat: snappedLL.lat, lng: snappedLL.lng, zoom: map.getZoom() });
        };

        const onMapMove = () => {
             setMouseCoords(prev => ({ ...prev, zoom: map.getZoom() }));
        };
        
        map.on('mousemove', onMouseMove);
        map.on('zoomend', onMapMove);
        map.on('move', onMapMove);

        const finishDrawingEntity = () => {
            if (drawingMode === 'point') return;
            if (points.length < 2) return;

            const type = drawingMode === 'risk' ? 'polygon' : drawingMode;
            const coords = points.map((p) => [p[1], p[0]]);
            if (type === 'polygon') coords.push(coords[0]);

            const feature = {
                type: 'Feature',
                geometry: {
                    type: type === 'line' ? 'LineString' : 'Polygon',
                    coordinates: type === 'line' ? coords : [coords]
                },
                properties: { created: Date.now() }
            };

            drawingSessionRef.current.features.push(feature);
            const m = createSessionGraphic(feature, type);
            if (m) sessionMarkers.push(m);

            // Limpiar estado del trazo actual (sin cancelar el modo)
            points = [];
            clearTemp();
            clearVertexMarkers();
            clearMeasureTooltip();
        };

        // Cancelar el trazo actual (Escape) sin salir del modo de dibujo
        const cancelCurrentTrace = () => {
            points = [];
            clearTemp();
            clearVertexMarkers();
            clearMeasureTooltip();
        };

        const onContext = (e) => {
            L.DomEvent.preventDefault(e);
            finishDrawingEntity();
        };

        const onKeyDown = (e) => {
            if (e.key === 'Enter') {
                const target = document.activeElement;
                if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
                e.preventDefault();
                e.stopPropagation();
                finishDrawingEntity();
                return;
            }
            // Escape: cancela el trazo en curso (no la sesión completa)
            if (e.key === 'Escape') {
                const target = document.activeElement;
                if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
                e.preventDefault();
                cancelCurrentTrace();
            }
        };

        // Evitar zoom con doble-clic mientras se dibuja
        map.doubleClickZoom.disable();

        map.on('click', onClick);
        map.on('mousemove', onMouseMove);
        map.on('dblclick', (e) => { L.DomEvent.stopPropagation(e); finishDrawingEntity(); });
        map.on('contextmenu', onContext);
        window.addEventListener('keydown', onKeyDown);

        return () => {
            // Guardar sesión al salir
            const session = drawingSessionRef.current;
            if (session.features.length > 0 && window.onMapDrawingComplete) {
                window.onMapDrawingComplete({ type: 'FeatureCollection', features: session.features }, session.type);
            }

            // Restaurar doble-clic zoom
            map.doubleClickZoom.enable();

            map.getContainer().classList.remove('disable-pointer-events');
            map.off('click', onClick);
            map.off('mousemove', onMouseMove);
            map.off('dblclick');
            map.off('contextmenu', onContext);
            window.removeEventListener('keydown', onKeyDown);
            clearTemp();
            clearSessionVisuals();
            clearVertexMarkers();
            clearMeasureTooltip();
            drawingSessionRef.current = { features: [], type: null };
        };
    }, [drawingMode, vectorToolId, snappingConfig, gisLayers, activeLayerId]);

    // --- TRUCK TRACKER MARKER SYSTEM (Multi-Truck Support) ---
    React.useEffect(() => {
        if (!mapRef.current) return;
        const map = mapRef.current;

        if (!layersRef.current.truckMarkerGroup) {
            layersRef.current.truckMarkerGroup = L.layerGroup().addTo(map);
            layersRef.current.truckMarkersMap = new Map(); // Store markers by truck ID or URL
        }

        const group = layersRef.current.truckMarkerGroup;
        const markersMap = layersRef.current.truckMarkersMap;

        // Add pulse animation style if not exists
        if (!document.getElementById('truck-pulse-style')) {
            const styleElement = document.createElement('style');
            styleElement.id = 'truck-pulse-style';
            styleElement.innerHTML = `
                @keyframes truck-pulse-anim {
                    0% { transform: scale(1); opacity: 0.8; }
                    100% { transform: scale(2.4); opacity: 0; }
                }
                .truck-premium-icon {
                    filter: drop-shadow(0 0 8px rgba(236, 72, 153, 0.5));
                    transition: all 0.3s ease;
                }
            `;
            document.head.appendChild(styleElement);
        }

        // Get current truck IDs
        const currentTruckUrls = new Set((truckData || []).filter(t => t.isActive && t.lat !== null).map(t => t.url));

        // Remove markers for trucks that are no longer active
        markersMap.forEach((marker, url) => {
            if (!currentTruckUrls.has(url)) {
                group.removeLayer(marker);
                markersMap.delete(url);
            }
        });

        // Add or update markers for active trucks
        (truckData || []).forEach((truck, index) => {
            if (!truck.isActive || truck.lat === null || truck.lon === null) return;

            const pos = [truck.lat, truck.lon];
            const truckUrl = truck.url;

            if (markersMap.has(truckUrl)) {
                markersMap.get(truckUrl).setLatLng(pos);
            } else {
                // SYMBLOGY SPECIFIC FOR TRUCKS (Premium Design)
                const truckIcon = L.divIcon({
                    className: 'truck-tracker-marker',
                    html: `
                        <div class="truck-premium-icon" style="position: relative; width: 50px; height: 50px; display: flex; align-items: center; justify-content: center;">
                            <!-- Outer Pulse -->
                            <div class="truck-pulse" style="position: absolute; width: 100%; height: 100%; border-radius: 50%; background: rgba(236, 72, 153, 0.3); animation: truck-pulse-anim 2s infinite;"></div>
                            
                            <!-- Inner Container -->
                            <div style="position: relative; width: 38px; height: 38px; background: #1e293b; border: 2px solid #ec4899; border-radius: 14px; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 20px rgba(0,0,0,0.4); overflow: visible;">
                                
                                <!-- Cargo Truck Symbology (from code reference) -->
                                <div style="display: flex; flex-direction: column; align-items: center; gap: 1px;">
                                    <i class="bi bi-truck-front-fill" style="color: #ec4899; font-size: 18px; line-height: 1;"></i>
                                    <div style="display: flex; gap: 1px; transform: scale(0.8);">
                                        <span style="width: 8px; height: 3px; background: #ec4899; border-radius: 1px;"></span>
                                        <span style="width: 5px; height: 3px; background: #22d3ee; border-radius: 1px; opacity: 0.8;"></span>
                                    </div>
                                </div>

                                <!-- Label indicator -->
                                <div style="position: absolute; top: -12px; background: #ec4899; color: white; font-size: 8px; padding: 1px 4px; border-radius: 4px; font-weight: bold; white-space: nowrap; box-shadow: 0 2px 4px rgba(0,0,0,0.3);">
                                    TRK-${index + 1}
                                </div>
                            </div>
                        </div>
                    `,
                    iconSize: [50, 50],
                    iconAnchor: [25, 25]
                });

                const marker = L.marker(pos, { icon: truckIcon }).addTo(group);
                markersMap.set(truckUrl, marker);
            }
        });

    }, [truckData]);

    // --- TRUCK PHOTO SYSTEM (Geolocated Photos with specific animations) ---
    React.useEffect(() => {
        if (!mapRef.current) return;
        const map = mapRef.current;

        if (!layersRef.current.truckPhotoGroup) {
            layersRef.current.truckPhotoGroup = L.layerGroup().addTo(map);
            layersRef.current.truckPhotosMap = new Map();
        }

        const group = layersRef.current.truckPhotoGroup;
        const photosMap = layersRef.current.truckPhotosMap;

        // Styles for photo markers
        if (!document.getElementById('truck-photo-style')) {
            const styleElement = document.createElement('style');
            styleElement.id = 'truck-photo-style';
            styleElement.innerHTML = `
                .truck-photo-marker {
                    transition: all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275);
                    cursor: pointer;
                    z-index: 500 !important;
                }
                .truck-photo-marker:hover {
                    transform: scale(1.4) translateY(-5px);
                    z-index: 1000 !important;
                    box-shadow: 0 10px 20px rgba(0,0,0,0.4);
                }
                .truck-photo-marker.expanded {
                    transform: scale(4);
                    z-index: 2000 !important;
                    box-shadow: 0 20px 40px rgba(0,0,0,0.6);
                    border: 1px solid white !important;
                }
                .photo-thumb {
                    width: 40px;
                    height: 40px;
                    border-radius: 8px;
                    border: 2px solid white;
                    object-fit: cover;
                    background: #020617;
                    box-shadow: 0 4px 10px rgba(0,0,0,0.3);
                }
            `;
            document.head.appendChild(styleElement);
        }

        // Handle Placement Click
        const onMapClick = (e) => {
            if (window.TruckPhotoPlacementMode && window.TruckPhotoPlacementMode.activeId) {
                const id = window.TruckPhotoPlacementMode.activeId;
                const { lat, lng } = e.latlng;

                setTruckPhotos(prev => prev.map(p => p.id === id ? { ...p, lat, lon: lng } : p));
                window.TruckPhotoPlacementMode.stop();
            }
        };

        map.on('click', onMapClick);

        // Global exposing for the Sidebar to trigger
        window.TruckPhotoPlacementMode = {
            activeId: null,
            start: function (id) {
                this.activeId = id;
                map.getContainer().style.cursor = 'crosshair';
            },
            stop: function () {
                this.activeId = null;
                map.getContainer().style.cursor = '';
            }
        };

        // Render Photos
        const currentPhotoIds = new Set((truckPhotos || []).filter(p => p.lat !== null).map(p => p.id));
        photosMap.forEach((marker, id) => {
            if (!currentPhotoIds.has(id)) {
                group.removeLayer(marker);
                photosMap.delete(id);
            }
        });

        (truckPhotos || []).forEach(photo => {
            if (photo.lat === null || photo.lon === null) return;
            const pos = [photo.lat, photo.lon];

            if (photosMap.has(photo.id)) {
                photosMap.get(photo.id).setLatLng(pos);
            } else {
                const photoIcon = L.divIcon({
                    className: 'truck-photo-marker',
                    html: `<img src="${photo.src}" class="photo-thumb" />`,
                    iconSize: [40, 40],
                    iconAnchor: [20, 20]
                });

                const marker = L.marker(pos, { icon: photoIcon }).addTo(group);

                // Add click expansion logic
                let isExpanded = false;
                marker.on('click', (ev) => {
                    L.DomEvent.stopPropagation(ev);
                    isExpanded = !isExpanded;
                    if (isExpanded) {
                        marker.getElement().classList.add('expanded');
                    } else {
                        marker.getElement().classList.remove('expanded');
                    }
                });

                photosMap.set(photo.id, marker);
            }
        });

        return () => {
            map.off('click', onMapClick);
        };
    }, [truckPhotos]);

    // Motor de interaccion de herramientas vectoriales (sidebar derecho)
    React.useEffect(() => {
        if (!mapRef.current || !vectorToolId) return;
        const map = mapRef.current;

        if (!layersRef.current.vectorDrawGroup) {
            layersRef.current.vectorDrawGroup = L.layerGroup().addTo(map);
        }
        layersRef.current.vectorDrawGroup.clearLayers();

        let points = [];
        let tempGraphic = null;
        let guideGraphic = null;

        // Fix para que los polígonos no intercepten los clics al usar herramientas vectoriales/orígenes
        const styleId2 = 'disable-interactive-css';
        if (!document.getElementById(styleId2)) {
            const style = document.createElement('style');
            style.id = styleId2;
            style.innerHTML = '.disable-pointer-events .leaflet-interactive { pointer-events: none !important; }';
            document.head.appendChild(style);
        }
        map.getContainer().classList.add('disable-pointer-events');

        const clearTemp = () => {
            if (tempGraphic) map.removeLayer(tempGraphic);
            if (guideGraphic) map.removeLayer(guideGraphic);
            tempGraphic = null;
            guideGraphic = null;
        };

        const buildDrawKind = () => {
            if (vectorToolId === 'create_line' || vectorToolId === 'split_feature') return 'line';
            if (vectorToolId === 'create_polygon') return 'polygon';
            if (vectorToolId === 'select_draw') return vectorDrawMode === 'line' ? 'line' : 'polygon';
            return null;
        };

        const drawKind = buildDrawKind();

        const emit = (payload) => {
            if (onVectorMapEvent) onVectorMapEvent(payload);
        };

        const onClick = (e) => {
            const coord = [e.latlng.lng, e.latlng.lat];

            if (vectorToolId === 'create_point') {
                emit({ type: 'draw-complete', toolId: vectorToolId, coordinates: [coord], geometryType: 'point' });
                return;
            }

            if (drawKind) {
                points.push([e.latlng.lat, e.latlng.lng]);
                clearTemp();
                if (drawKind === 'line') {
                    tempGraphic = L.polyline(points, { color: '#22d3ee', dashArray: '6,4', weight: 3 }).addTo(map);
                } else {
                    tempGraphic = L.polygon(points, { color: '#22d3ee', dashArray: '6,4', fillOpacity: 0.12, weight: 2 }).addTo(map);
                }
                return;
            }

            emit({ type: 'map-click', toolId: vectorToolId, latlng: e.latlng, coord });
        };

        const onMove = (e) => {
            emit({ type: 'map-move', toolId: vectorToolId, latlng: e.latlng, coord: [e.latlng.lng, e.latlng.lat] });
            if (!drawKind || points.length === 0) return;
            const moving = [...points, [e.latlng.lat, e.latlng.lng]];
            clearTemp();
            if (drawKind === 'line') {
                tempGraphic = L.polyline(moving, { color: '#22d3ee', dashArray: '6,4', opacity: 0.6, weight: 3 }).addTo(map);
            } else {
                tempGraphic = L.polygon(moving, { color: '#22d3ee', dashArray: '6,4', fillOpacity: 0.08, opacity: 0.6, weight: 2 }).addTo(map);
            }
        };

        const finishVectorDraw = () => {
            if (!drawKind) return;
            const minPoints = drawKind === 'polygon' ? 3 : 2;
            if (points.length < minPoints) {
                console.warn(`Insufficient points for ${drawKind}: ${points.length}`);
                points = [];
                clearTemp();
                return;
            }
            const coords = points.map((pt) => [pt[1], pt[0]]);
            try {
                emit({ type: 'draw-complete', toolId: vectorToolId, coordinates: coords, geometryType: drawKind });
            } catch (err) {
                console.error("Error emitting draw-complete:", err);
            }
            points = [];
            clearTemp();
        };

        const onContext = (e) => {
            L.DomEvent.preventDefault(e);
            finishVectorDraw();
        };

        const onKeyDown = (e) => {
            if (e.key === 'Enter') {
                const target = document.activeElement;
                if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;

                e.preventDefault();
                e.stopPropagation();
                finishVectorDraw();
            }
        };

        map.on('click', onClick);
        map.on('mousemove', onMove);
        map.on('dblclick', (e) => {
            L.DomEvent.stop(e);
            finishVectorDraw();
        });
        map.on('contextmenu', onContext);
        window.addEventListener('keydown', onKeyDown);

        return () => {
            map.getContainer().classList.remove('disable-pointer-events');
            map.off('click', onClick);
            map.off('mousemove', onMove);
            map.off('dblclick', finishVectorDraw);
            map.off('contextmenu', onContext);
            window.removeEventListener('keydown', onKeyDown);
            clearTemp();
        };
    }, [vectorToolId, vectorDrawMode, onVectorMapEvent]);

    // Estado interno para la pulsación sin trigger de re-render en App
    // Eliminado localAnimPhase ya que ahora se procesa imperativamente en layersRef.current.animPhase
    // Animación de Simulación (Optimizado: Imperativo, no React state)
    React.useEffect(() => {
        if (!isMovementActive) {
            if (layersRef.current.animId) cancelAnimationFrame(layersRef.current.animId);
            layersRef.current.animPhase = 0;
            return;
        }
        const animate = () => {
            const speed = (particleSpeed || 50) / 1000;
            layersRef.current.animPhase = ((layersRef.current.animPhase || 0) + speed) % 100;

            // Actualizar el polígono pulsante si existe (imperativo)
            if (layersRef.current.pulsantPolygon) {
                const phase = layersRef.current.animPhase;
                layersRef.current.pulsantPolygon.setStyle({
                    weight: 4 + Math.sin(phase / 2) * 2,
                    dashOffset: phase.toString()
                });
            }

            layersRef.current.animId = requestAnimationFrame(animate);
        };
        layersRef.current.animId = requestAnimationFrame(animate);
        return () => cancelAnimationFrame(layersRef.current.animId);
    }, [isMovementActive, particleSpeed]);

    // Inicialización del Mapa
    React.useEffect(() => {
        if (!mapContainerRef.current || mapRef.current) return;

        mapRef.current = L.map(mapContainerRef.current, {
            center: [-33.4489, -70.6483],
            zoom: 12,
            zoomControl: false,
            attributionControl: false,
            doubleClickZoom: false // Importante para el sistema de dibujo
        });

        layersRef.current.baselayers = {
            dark: L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png').addTo(mapRef.current),
            light: L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png'),
            voyager: L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png'),
            satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'),
            terrain: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}')
        };

        window.mapInstance = mapRef.current;
        window.map = mapRef.current;
        // ===== CONEXIÓN CON EL LAYER CONTROLLER (EL OÍDO DEL MAPA) =====
        window.layerController.on('visibilityChanged', ({ id, visible }) => {
            // Buscamos la capa en el controlador por su ID
            const layerEntry = window.layerController.layers.find(l => l.id === id);

            // Verificamos si existe la capa y si tiene una referencia física (L.layer)
            if (layerEntry && layerEntry.layerRef) {
                if (visible) {
                    // Si el controlador dice que es visible, la añadimos al mapa
                    layerEntry.layerRef.addTo(window.map);
                } else {
                    // Si no, la removemos del mapa
                    window.map.removeLayer(layerEntry.layerRef);
                }
            }
        });

        // ===== ESCUCHAR SOLICITUD DE ZOOM =====
        window.layerController.on('zoomRequested', (id) => {
            const layerEntry = window.layerController.layers.find(l => l.id === id);
            if (layerEntry && layerEntry.layerRef) {
                try {
                    const bounds = layerEntry.layerRef.getBounds();
                    window.map.flyToBounds(bounds, { padding: [40, 40], duration: 1.5 });
                } catch (e) {
                    if (layerEntry.layerRef.getLatLng) {
                        window.map.flyTo(layerEntry.layerRef.getLatLng(), 16, { animate: true, duration: 1.5 });
                    }
                }
            }
        });

        // ===== ESCUCHAR SOLICITUD DE ELIMINACIÓN =====
        window.layerController.on('layerRemoved', (id) => {
            window.map.eachLayer((l) => {
                if (l.options && l.options.id === id) {
                    window.map.removeLayer(l);
                }
            });
        });

        // ===== ESCUCHAR CAMBIO DE OPACIDAD =====
        window.layerController.on('opacityChanged', ({ id, opacity }) => {
            const layerEntry = window.layerController.layers.find(l => l.id === id);
            if (layerEntry && layerEntry.layerRef) {
                // Aplicamos la opacidad según el tipo de capa (Raster o Vectorial)
                if (layerEntry.layerRef.setOpacity) {
                    layerEntry.layerRef.setOpacity(opacity);
                } else if (layerEntry.layerRef.setStyle) {
                    layerEntry.layerRef.setStyle({ opacity: opacity, fillOpacity: opacity });
                }
            }
        });

        // ===== ESCUCHAR REORDENAMIENTO (DRAG & DROP) =====
        window.layerController.on('layersReordered', (layersList) => {
            // En ArcGIS, la primera capa de la lista está ARRIBA en el mapa.
            // Para lograr esto en Leaflet, iteramos de abajo hacia arriba (en reversa)
            // y obligamos a cada capa a "venir al frente" (bringToFront).
            for (let i = layersList.length - 1; i >= 0; i--) {
                const layerEntry = layersList[i];
                if (layerEntry.visible && layerEntry.layerRef && layerEntry.layerRef.bringToFront) {
                    try {
                        layerEntry.layerRef.bringToFront();
                    } catch (err) {
                        console.warn('Capa no permite cambiar z-index:', layerEntry.name);
                    }
                }
            }
        });

        // Botón de Visión Completa (Home) Premium
        const FullViewControl = L.Control.extend({
            options: { position: 'bottomright' },
            onAdd: function () {
                const container = L.DomUtil.create('div', 'leaflet-bar leaflet-control leaflet-control-custom');
                container.innerHTML = `
                    <button id="full-view-btn" title="Vista Completa" style="
                        background: rgba(15, 23, 42, 0.8);
                        backdrop-filter: blur(8px);
                        border: 1px solid rgba(255, 255, 255, 0.1);
                        width: 25px;
                        height: 25px;
                        border-radius: 10px;
                        cursor: pointer;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                        box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3), 0 2px 4px -1px rgba(0, 0, 0, 0.2);
                        color: #22d3ee;
                        margin-bottom: 20px;
                        margin-right: 15px;
                    ">
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                            <polyline points="9 22 9 12 15 12 15 22"></polyline>
                        </svg>
                    </button>
                    <style>
                        #full-view-btn:hover {
                            background: rgba(30, 41, 59, 0.9);
                            transform: translateY(-3px) scale(1.05);
                            box-shadow: 0 10px 15px -3px rgba(34, 211, 238, 0.3);
                            color: #ffffff;
                            border-color: rgba(34, 211, 238, 0.5);
                        }
                        #full-view-btn:active {
                            transform: translateY(0) scale(0.95);
                        }
                    </style>
                `;
                container.onclick = (e) => {
                    L.DomEvent.stopPropagation(e);

                    const doc = window.document;
                    const docEl = mapContainerRef.current; // The container holding the map

                    const requestFullScreen = docEl.requestFullscreen || docEl.mozRequestFullScreen || docEl.webkitRequestFullScreen || docEl.msRequestFullscreen;
                    const cancelFullScreen = doc.exitFullscreen || doc.mozCancelFullScreen || doc.webkitExitFullscreen || doc.msExitFullscreen;

                    if (!doc.fullscreenElement && !doc.mozFullScreenElement && !doc.webkitFullscreenElement && !doc.msFullscreenElement) {
                        if (requestFullScreen) {
                            requestFullScreen.call(docEl);
                        }
                    } else {
                        if (cancelFullScreen) {
                            cancelFullScreen.call(doc);
                        }
                    }
                };
                return container;
            }
        });
        mapRef.current.addControl(new FullViewControl());
        L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(mapRef.current);

        // Auto-refresh map calculation when container size changes (Sidebar transitions)(idealmente conservar esto no tocar más)
        let resizeTimer;
        const resizeObserver = new ResizeObserver(() => {
            if (mapRef.current) {
                clearTimeout(resizeTimer);
                // Usamos un pequeño delay para que la transición de CSS fluya sin que Leaflet sature la CPU
                resizeTimer = setTimeout(() => {
                    if (mapRef.current) mapRef.current.invalidateSize({ pan: true, animate: true });
                }, 50);
            }
        });
        resizeObserver.observe(mapContainerRef.current);

        if (window.VertexEditorOverlay) {
            window.VertexEditorOverlay.init(mapRef.current, onVectorMapEvent);
        }

        return () => {
            resizeObserver.disconnect();
            if (window.VertexEditorOverlay) {
                window.VertexEditorOverlay.destroy();
            }
            if (mapRef.current) {
                mapRef.current.remove();
                mapRef.current = null;
            }
        };
    }, []);

    // Sincronizar callback de eventos del Editor de Vértices para evitar closures obsoletos
    React.useEffect(() => {
        if (window.VertexEditorOverlay) {
            window.VertexEditorOverlay._onEvent = onVectorMapEvent;
        }
    }, [onVectorMapEvent]);

    // Cambio de Mapa Base
    React.useEffect(() => {
        if (!mapRef.current || !layersRef.current.baselayers) return;
        const current = layersRef.current.activeBasemap;
        if (current !== basemap) {
            layersRef.current.baselayers[current].remove();
            layersRef.current.baselayers[basemap].addTo(mapRef.current);
            layersRef.current.activeBasemap = basemap;
            // Forzar actualización de renderizado para evitar capas invisibles
            setTimeout(() => mapRef.current.invalidateSize(), 100);
        }
    }, [basemap]);

    // Cursor contextual segun herramienta activa
    React.useEffect(() => {
        if (!mapRef.current) return;
        const container = mapRef.current.getContainer();
        const nextCursor = vectorCursor || (drawingMode ? 'crosshair' : 'grab');
        container.style.cursor = nextCursor;
        return () => {
            if (container) container.style.cursor = 'grab';
        };
    }, [vectorCursor, drawingMode]);

    // ===================================================================
    // AUTO-VALIDACIÓN DE COLOR RAMP
    // Verifica 300ms después de cada cambio que el colormap fue aplicado.
    // Loguea ✅ si OK o ⚠️ si hay mismatch, y dispara auto-fix (redraw).
    // ===================================================================
    const validateColorRampApplied = (layerId, expectedColormap) => {
        setTimeout(() => {
            try {
                const inst = layersRef.current.rasterInstances?.[layerId];
                const style = window._GEODES_RASTER_STYLE?.[layerId];
                const appliedColormap = style?.colormap || 'default';
                const styleId = inst?._geodes_style_id || '';
                // styleId format: "style-{colormap}-{opacity}-..."
                const colormapInStyleId = styleId.split('-')[1] || 'unknown';
                const expected = (expectedColormap || 'default').trim().toLowerCase();
                const match = colormapInStyleId === expected || appliedColormap === expected;

                if (!inst) {
                    console.warn(
                        `%c⚠️ COLOR RAMP WARN [${layerId}]: instancia no encontrada en mapa`,
                        'color: #fbbf24; font-weight: bold; background: #451a03; padding: 2px 6px; border-radius: 3px'
                    );
                    return;
                }

                if (match) {
                    console.log(
                        `%c✅ COLOR RAMP OK [${layerId}]: "${appliedColormap}" aplicado correctamente`,
                        'color: #22c55e; font-weight: bold; background: #052e16; padding: 2px 6px; border-radius: 3px'
                    );
                } else {
                    console.warn(
                        `%c⚠️ COLOR RAMP MISMATCH [${layerId}]: esperado="${expected}" actual="${colormapInStyleId}"`,
                        'color: #fbbf24; font-weight: bold; background: #451a03; padding: 2px 6px; border-radius: 3px'
                    );
                    // AUTO-FIX: intentar forzar re-render de tiles visibles
                    if (typeof inst.redraw === 'function') {
                        inst.redraw();
                        console.log(
                            `%c🔄 AUTO-FIX: redraw() disparado para ${layerId}`,
                            'color: #60a5fa; font-style: italic;'
                        );
                    }
                }
            } catch (err) {
                console.warn('[MAP] validateColorRampApplied error:', err);
            }
        }, 300);
    };

    // Capas Raster Dinamicas (GeoTIFF + Imagen)
    // Ensure GeoRasterLayer lib is available when needed. If not, try to load it dynamically.
    const ensureGeoRasterLayerLoaded = () => {
        return new Promise((resolve) => {
            if (window.GeoRasterLayer) return resolve(true);
            // Avoid injecting multiple scripts
            if (document.querySelector('script[data-georaster-loader]')) {
                const existing = document.querySelector('script[data-georaster-loader]');
                existing.addEventListener('load', () => resolve(Boolean(window.GeoRasterLayer)));
                existing.addEventListener('error', () => resolve(false));
                return;
            }
            try {
                const script = document.createElement('script');
                script.setAttribute('data-georaster-loader', '1');
                script.src = 'https://unpkg.com/georaster-layer-for-leaflet/dist/georaster-layer-for-leaflet.min.js';
                script.async = true;
                script.onload = () => setTimeout(() => resolve(Boolean(window.GeoRasterLayer)), 50);
                script.onerror = () => resolve(false);
                document.head.appendChild(script);
            } catch (e) {
                console.warn('[MAP] No se pudo inyectar script de GeoRasterLayer', e);
                resolve(false);
            }
        });
    };

    const createRasterInstance = (layer, zIndex) => {
        // styleId SIN colormap: captura cambios de opacity/brightness/contrast/gamma/processMode
        // El colormap se maneja via setUrl() en el imageOverlay, no requiere recrear la instancia
        const styleId = `style-${layer.opacity}-${layer.brightness}-${layer.contrast}-${layer.gamma}-${layer.processMode || 'orig'}`;
        // colormapId: identifica qué colormap+URL tiene la instancia actualmente
        const colormapId = `cm-${layer.colormap || 'default'}-${layer.previewImageUrl?.length || 0}`;

        // WRITE to global style registry so color functions always have the latest values
        if (!window._GEODES_RASTER_STYLE) window._GEODES_RASTER_STYLE = {};
        window._GEODES_RASTER_STYLE[layer.id] = {
            colormap: layer.colormap,
            opacity: layer.opacity,
            brightness: layer.brightness,
            contrast: layer.contrast,
            gamma: layer.gamma,
            processMode: layer.processMode
        };

        // Invalidar LUT cacheada para que se recalcule con el nuevo colormap
        if (layer.colormap && window._geodesInvalidateLUT) {
            window._geodesInvalidateLUT(layer.colormap);
        }

        // ===================================================================
        // ESTRATEGIA DE RENDERIZADO DUAL:
        // PRIORIDAD 1: Si hay previewImageUrl — usar L.imageOverlay.
        //   El previewImageUrl es generado por buildGeoRasterPreview() en app.js
        //   con el colormap ya aplicado pixel-a-pixel. Al cambiar colormap,
        //   app.js regenera este URL. El update loop usa setUrl() para cambiarlo
        //   sin recrear la instancia (garantiza actualización inmediata).
        // PRIORIDAD 2: GeoRasterLayer fallback — solo si no hay previewImageUrl.
        // ===================================================================
        if (layer.previewImageUrl && layer.bounds) {
            const overlay = L.imageOverlay(layer.previewImageUrl, layer.bounds, {
                opacity: Number(layer.opacity ?? 0.85),
                interactive: false,
                className: 'geodes-raster-overlay'
            });
            overlay._geodes_style_id = styleId;
            overlay._geodes_colormap_id = colormapId;
            overlay._geodes_layer_id = layer.id;
            overlay._geodes_colormap = layer.colormap || 'default';
            if (typeof overlay.setZIndex === 'function') overlay.setZIndex(zIndex);
            console.log(`[MAP] createRasterInstance (imageOverlay): id=${layer.id} colormap=${layer.colormap}`);
            return overlay;
        }

        // FALLBACK: GeoRasterLayer cuando no hay previewImageUrl (e.g. primera carga sin preview)
        if (layer.type === 'geotiff' && layer.georaster && window.GeoRasterLayer) {
            const options = {
                georaster: layer.georaster,
                opacity: Number(layer.opacity ?? 0.85),
                resolution: 256,
                proj4: window.proj4,
                pixelValuesToColorFn: createGeoRasterColorFn(layer),
                updateWhenZooming: false,
                updateWhenIdle: true,
                keepBuffer: 2
            };
            const instance = new window.GeoRasterLayer(options);
            instance._geodes_style_id = styleId;
            instance._geodes_colormap_id = colormapId;
            instance._geodes_layer_id = layer.id;
            if (typeof instance.setZIndex === 'function') instance.setZIndex(zIndex);
            console.log(`[MAP] createRasterInstance (GeoRasterLayer fallback): id=${layer.id}`);
            return instance;
        }

        return null;
    };

    const removeRasterInstance = (id) => {
        const inst = layersRef.current.rasterInstances && layersRef.current.rasterInstances[id];
        if (!inst) return;

        console.log(`[MAP] Aggressive removal triggered for: ${id}`);

        try {
            // 1. Force remove tiles from memory
            if (inst._tiles) {
                Object.keys(inst._tiles).forEach(k => {
                    try {
                        if (inst._tiles[k].el) inst._tiles[k].el.remove();
                    } catch (e) { }
                    delete inst._tiles[k];
                });
            }

            // 2. Explicitly destroy any surviving Canvas/Image elements in the map's panes
            if (mapRef.current) {
                const panes = mapRef.current.getPanes();
                Object.values(panes).forEach(pane => {
                    const elements = pane.getElementsByClassName('leaflet-interactive');
                    for (let i = elements.length - 1; i >= 0; i--) {
                        const el = elements[i];
                        // If the element belongs to our layer (checked via Leaflet internal _leaflet_id or just brute force removal of orphans)
                        if (el._leaflet_id === inst._leaflet_id) {
                            el.remove();
                        }
                    }
                });
            }

            // 3. Standard Leaflet removal
            if (mapRef.current && mapRef.current.hasLayer(inst)) mapRef.current.removeLayer(inst);
            if (layersRef.current.rasterGroup) layersRef.current.rasterGroup.removeLayer(inst);

            // 4. Force call onRemove if it exists
            if (typeof inst.onRemove === 'function') {
                try { inst.onRemove(mapRef.current); } catch (e) { }
            }

        } catch (e) {
            console.warn('[MAP] Brute force removal error:', id, e);
        }

        delete layersRef.current.rasterInstances[id];
    };


    // Unified Raster Update Listener
    // Tracks rasterLayers changes and replaces instances ONLY when style or visibility changes
    React.useEffect(() => {
        if (!mapRef.current) return;

        (async () => {
            const needGeoRaster = (rasterLayers || []).some(l => l.type === 'geotiff' && l.georaster);
            if (needGeoRaster && !window.GeoRasterLayer) {
                await ensureGeoRasterLayerLoaded();
            }

            if (!layersRef.current.rasterGroup) {
                layersRef.current.rasterGroup = L.layerGroup().addTo(mapRef.current);
            }

            // 1. Identify layers that need to be removed, replaced, or just URL-updated
            const layersToAdd = [];
            const layersToRemove = [];
            const layersToUrlUpdate = []; // Capa ya existe, solo cambia el previewImageUrl → usar setUrl()

            Object.keys(layersRef.current.rasterInstances || {}).forEach(id => {
                const propLayer = (rasterLayers || []).find(l => l.id === id);
                if (!propLayer || propLayer.visible === false) {
                    layersToRemove.push(id);
                } else {
                    const inst = layersRef.current.rasterInstances[id];
                    // styleId SIN colormap: detecta cambios de opacity/brightness/contrast/gamma/processMode
                    const styleId = `style-${propLayer.opacity}-${propLayer.brightness}-${propLayer.contrast}-${propLayer.gamma}-${propLayer.processMode || 'orig'}`;
                    const colormapId = `cm-${propLayer.colormap || 'default'}-${propLayer.previewImageUrl?.length || 0}`;

                    if (!inst) {
                        layersToAdd.push(propLayer);
                        return;
                    }

                    // Detectar si solo cambió el previewImageUrl (colormap actualizado en background)
                    const isImageOverlay = typeof inst.setUrl === 'function' && typeof inst.getElement === 'function';
                    const currentUrl = inst._geodes_preview_url || '';
                    const newUrl = propLayer.previewImageUrl || '';
                    const urlChanged = newUrl && newUrl !== currentUrl;
                    const styleChanged = inst._geodes_style_id !== styleId;

                    if (styleChanged) {
                        // Cambiaron opacity/brightness/etc — recrear instancia
                        layersToAdd.push(propLayer);
                        layersToRemove.push(id);
                    } else if (isImageOverlay && urlChanged) {
                        // Solo cambió el imageUrl (nuevo colormap generado) — setUrl() sin recrear
                        layersToUrlUpdate.push({ inst, layer: propLayer, newUrl, colormapId });
                    }
                    // Si nada cambió, instancia estable — no hacer nada
                }
            });

            // 2. Add new layers (not currently in instances)
            (rasterLayers || []).forEach(l => {
                if (l.visible !== false && !layersRef.current.rasterInstances[l.id]) {
                    layersToAdd.push(l);
                }
            });

            // 3a. URL-only updates (setUrl) — inmediato, sin remover la instancia
            layersToUrlUpdate.forEach(({ inst, layer, newUrl, colormapId }) => {
                try {
                    inst.setUrl(newUrl);
                    inst._geodes_preview_url = newUrl;
                    inst._geodes_colormap_id = colormapId;
                    inst._geodes_colormap = layer.colormap || 'default';
                    if (typeof inst.setOpacity === 'function') {
                        inst.setOpacity(Number(layer.opacity ?? 0.85));
                    }
                    console.log(
                        `%c🎨 COLOR RAMP UPDATE [${layer.id}]: setUrl() disparado → colormap="${layer.colormap}"`,
                        'color: #22d3ee; font-weight: bold; background: #0c1a2e; padding: 2px 6px; border-radius: 3px'
                    );
                    validateColorRampApplied(layer.id, layer.colormap);
                } catch (e) {
                    console.warn('[MAP] setUrl failed, fallback to recreate:', e);
                    layersToAdd.push(layer);
                    layersToRemove.push(layer.id);
                }
            });

            // 3b. EXECUTE FULL REMOVALS
            layersToRemove.forEach(id => removeRasterInstance(id));

            // Mandatory delay to ensure DOM is clean and Leaflet internal state is cleared
            if (layersToAdd.length > 0 && layersToRemove.length > 0) {
                await new Promise(r => setTimeout(r, 60));
            }

            // 4. EXECUTE ADDITIONS (Clean Slate)
            layersToAdd.forEach((layer) => {
                const zIndex = layer.id === activeRasterLayerId ? 280 : 220;
                const instance = createRasterInstance(layer, zIndex);

                if (instance) {
                    // Guardar URL actual para detectar futuros cambios sin recrear
                    instance._geodes_preview_url = layer.previewImageUrl || '';
                    instance._geodes_colormap = layer.colormap || 'default';
                    layersRef.current.rasterGroup.addLayer(instance);
                    layersRef.current.rasterInstances[layer.id] = instance;
                    validateColorRampApplied(layer.id, layer.colormap);
                }
            });

            // 5. Update Z-Index for identical layers
            (rasterLayers || []).forEach(l => {
                const inst = layersRef.current.rasterInstances[l.id];
                if (inst && l.visible !== false) {
                    const zIndex = l.id === activeRasterLayerId ? 280 : 220;
                    if (typeof inst.setZIndex === 'function') inst.setZIndex(zIndex);
                }
            });

        })();
    }, [rasterLayers, activeRasterLayerId]);


    // REDUNDANT LISTENERS REMOVED:
    // geodes:replaceRaster is now handled by the main app state update in useEffect above.



    // Listener para remover rápidamente una instancia de raster (solo remove)
    React.useEffect(() => {
        if (!mapRef.current) return;
        const handler = (e) => {
            try {
                const id = e?.detail?.id;
                if (!id) return;
                const existing = layersRef.current.rasterInstances && layersRef.current.rasterInstances[id];
                if (existing) {
                    const doRemove = () => {
                        try { if (mapRef.current && mapRef.current.hasLayer && mapRef.current.hasLayer(existing)) mapRef.current.removeLayer(existing); } catch (ee) { }
                        try { layersRef.current.rasterGroup.removeLayer(existing); } catch (ee) { }
                        try { if (layersRef.current.rasterInstances && layersRef.current.rasterInstances[id] === existing) delete layersRef.current.rasterInstances[id]; } catch (ee) { }
                        console.log('[MAP] Removed raster instance on demand', id);
                    };

                    try {
                        // Immediately remove without opacity transitions to avoid overlay visual artifacts
                        doRemove();
                    } catch (err) {
                        doRemove();
                    }
                }
            } catch (err) {
                console.warn('[MAP] Error handling geodes:removeRaster', err);
            }
        };
        window.addEventListener('geodes:removeRaster', handler);
        return () => window.removeEventListener('geodes:removeRaster', handler);
    }, []);

    // Ensure dynamic renderer is used after zoom changes for georaster layers
    React.useEffect(() => {
        if (!mapRef.current) return;
        const onZoomEnd = () => {
            try {
                (rasterLayers || []).forEach((layer) => {
                    if (!layer || layer.type !== 'geotiff' || !layer.georaster) return;
                    const inst = layersRef.current.rasterInstances && layersRef.current.rasterInstances[layer.id];

                    const styleId = `style-${layer.colormap}-${layer.opacity}-${layer.brightness}-${layer.contrast}-${layer.gamma}-${layer.processMode || 'orig'}`;


                    // If we have an instance and its style matches, don't do anything
                    if (inst && inst._geodes_style_id === styleId) {
                        return;
                    }

                    // Otherwise, if it's an imageOverlay or style mismatch, replace it
                    try {
                        const isImageOverlay = inst && inst.getElement && (() => {
                            try {
                                const el = inst.getElement && inst.getElement();
                                return el && el.tagName === 'IMG';
                            } catch (e) { return false; }
                        })();

                        if (isImageOverlay || (inst && inst._geodes_style_id !== styleId)) {
                            console.log('[MAP] zoomend: updating raster for', layer.id);
                            window.dispatchEvent(new CustomEvent('geodes:replaceRaster', {
                                detail: {
                                    ...layer,
                                    id: layer.id
                                }
                            }));
                        }
                    } catch (e) { /* noop */ }
                });
            } catch (err) {
                console.warn('[MAP] zoomend replace check failed', err);
            }
        };

        mapRef.current.on('zoomend', onZoomEnd);
        return () => { if (mapRef.current) mapRef.current.off('zoomend', onZoomEnd); };
    }, [rasterLayers]);


    // Capas GIS Dinámicas
    React.useEffect(() => {
        if (!mapRef.current) return;
        if (!layersRef.current.gisGroup) {
            layersRef.current.gisGroup = L.layerGroup().addTo(mapRef.current);
        }

        const currentIds = new Set((gisLayers || []).map(l => l.id));
        const instances = layersRef.current.gisInstances;

        // 1. Eliminar capas que ya no existen
        Object.keys(instances).forEach(id => {
            if (!currentIds.has(id)) {
                layersRef.current.gisGroup.removeLayer(instances[id].group);
                delete instances[id];
            }
        });

        (gisLayers || []).forEach(layer => {
            if (!layer || !layer.id || !layer.geojsonData) return;

            const style = layerStyles[layer.id] || { color: '#38bdf8', weight: 2, opacity: 0.8 };
            // Detectar cambios: Hash simple de estilo y versión de datos
            const styleHash = JSON.stringify(style) + (selectedFeatureMap?.[layer.id]?.length || 0);
            const dataHash = layer.geojsonData.features?.length || 0;

            const prev = instances[layer.id];
            if (prev && prev.styleHash === styleHash && prev.dataHash === dataHash) {
                return; // Sin cambios, mantenemos la instancia
            }

            // Si hay cambios, eliminamos el grupo anterior de esta capa específica
            if (prev) {
                layersRef.current.gisGroup.removeLayer(prev.group);
            }

            // Creamos un nuevo grupo para esta capa (permitirá agrupar GeoJSON + Capas de Animación)
            const currentLayerGroup = L.featureGroup();

            const selectedSet = new Set(selectedFeatureMap?.[layer.id] || layer.selectedFeatureIds || []);
            const getSymbolDensity = (styleObj, fallback = 1) => {
                const raw = Number(styleObj?.symbolDensity ?? styleObj?.animationIntensity ?? fallback);
                if (!Number.isFinite(raw)) return fallback;
                return Math.min(5, Math.max(0.2, raw));
            };
            try {
                // --- CÁLCULO DE RANGO PARA SIMBOLOGÍA TEMÁTICA (GRADUATED COLORS) ---
                let attrMin = Infinity, attrMax = -Infinity;
                const attrField = style.attributeField;
                const hasThematicStyle = attrField && attrField !== 'none' && layer.geojsonData?.features;

                if (hasThematicStyle) {
                    layer.geojsonData.features.forEach(f => {
                        const val = parseFloat(f.properties?.[attrField]);
                        if (!isNaN(val)) {
                            if (val < attrMin) attrMin = val;
                            if (val > attrMax) attrMax = val;
                        }
                    });
                    if (attrMin === Infinity) { attrMin = 0; attrMax = 1; }
                    if (attrMin === attrMax) { attrMax = attrMin + 1; }
                }


                const drawLeafShape = (ctx, height, maxWidth, tipWidth, controlXFactor, controlYFactor) => {
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    ctx.bezierCurveTo(-maxWidth * controlXFactor, -height * controlYFactor, -tipWidth * controlXFactor, -height * (1 - controlYFactor), 0, -height);
                    ctx.bezierCurveTo(tipWidth * controlXFactor, -height * (1 - controlYFactor), maxWidth * controlXFactor, -height * controlYFactor, 0, 0);
                    ctx.closePath();
                    ctx.fill();
                    ctx.stroke();
                };

                const drawPlant = (ctx, x, y, size, color, scale) => {
                    ctx.save();
                    ctx.translate(x, y);
                    ctx.shadowBlur = 10 * scale;
                    ctx.shadowColor = color;
                    ctx.fillStyle = color;
                    ctx.strokeStyle = "#FFFFFF";
                    ctx.lineWidth = 1 * scale;
                    const leafMainHeight = size * 1.5 * scale;
                    const leafMaxWidth = size * 0.25 * scale;
                    const leafTipWidth = size * 0.08 * scale;
                    const leafControlX = 0.8, leafControlY = 0.3;
                    const tiltAngle = Math.PI / 5;
                    ctx.save(); drawLeafShape(ctx, leafMainHeight, leafMaxWidth, leafTipWidth, leafControlX, leafControlY); ctx.restore();
                    ctx.save(); ctx.rotate(-tiltAngle); drawLeafShape(ctx, leafMainHeight, leafMaxWidth, leafTipWidth, leafControlX, leafControlY); ctx.restore();
                    ctx.save(); ctx.rotate(tiltAngle); drawLeafShape(ctx, leafMainHeight, leafMaxWidth, leafTipWidth, leafControlX, leafControlY); ctx.restore();
                    ctx.fillStyle = "#FFFFFF";
                    ctx.shadowBlur = 5 * scale;
                    ctx.shadowColor = "#FFFFFF";
                    ctx.beginPath(); ctx.arc(0, 0, leafMainHeight * 0.05, 0, Math.PI * 2); ctx.fill();
                    ctx.restore();
                };

                const ColorLuminance = (hex, lum) => {
                    hex = String(hex).replace(/[^0-9a-f]/gi, '');
                    if (hex.length < 6) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
                    lum = lum || 0;
                    let rgb = "#", c, i;
                    for (i = 0; i < 3; i++) {
                        c = parseInt(hex.substr(i * 2, 2), 16);
                        c = Math.round(Math.min(Math.max(0, c + (c * lum)), 255)).toString(16);
                        rgb += ("00" + c).substr(c.length);
                    }
                    return rgb;
                };

                const getPointOnLine = (pixels, progress) => {
                    let totalLength = 0;
                    const segLens = [];
                    for (let i = 0; i < pixels.length - 1; i++) {
                        const d = Math.sqrt(Math.pow(pixels[i + 1].x - pixels[i].x, 2) + Math.pow(pixels[i + 1].y - pixels[i].y, 2));
                        segLens.push(d);
                        totalLength += d;
                    }
                    if (totalLength <= 0) return null;

                    const target = ((progress % 1) + 1) % 1 * totalLength;
                    let cur = 0;
                    for (let i = 0; i < segLens.length; i++) {
                        if (cur + segLens[i] >= target) {
                            const p = (target - cur) / segLens[i];
                            const p1 = pixels[i], p2 = pixels[i + 1];
                            const dx = p2.x - p1.x, dy = p2.y - p1.y;
                            const len = Math.sqrt(dx * dx + dy * dy);
                            return {
                                x: p1.x + dx * p,
                                y: p1.y + dy * p,
                                nx: -dy / len,
                                ny: dx / len,
                                angle: Math.atan2(dy, dx)
                            };
                        }
                        cur += segLens[i];
                    }
                    return { x: pixels[pixels.length - 1].x, y: pixels[pixels.length - 1].y, nx: 0, ny: 0, angle: 0 };
                };

                const geoJsonLayer = L.geoJSON(layer.geojsonData, {
                    style: (f) => {
                        const fid = f?.properties?.__fid;
                        const selected = selectedSet.has(fid);
                        const customStyle = f?.properties?.customStyle || {};
                        const mergedStyle = { ...style, ...customStyle };

                        const isRoad = mergedStyle.symbolType === 'road_line';
                        const isTrucks = mergedStyle.symbolType === 'truck_flow';
                        const isLights = mergedStyle.symbolType === 'street_lights';
                        const isPeople = mergedStyle.symbolType === 'line_people';
                        const isBirds = mergedStyle.symbolType === 'birds_flock';
                        const isFish = mergedStyle.symbolType === 'fish_school';
                        const isLinePulse = mergedStyle.symbolType === 'line_pulse';
                        const isFlowTechnical = mergedStyle.symbolType === 'line_flow_technical';
                        const isWaterPipe = mergedStyle.symbolType === 'water_pipe';
                        const isCargoTruck = mergedStyle.symbolType === 'cargo_truck';
                        const isCyberStreet = mergedStyle.symbolType === 'cyber_street';
                        const isDirtPath = mergedStyle.symbolType === 'dirt_path';
                        const isPowerGrid = mergedStyle.symbolType === 'power_grid';
                        const isCultivoPlanta = mergedStyle.symbolType === 'cultivo_planta';
                        const isSparklingLake = mergedStyle.symbolType === 'sparkling_lake';
                        const isFootprints = mergedStyle.symbolType === 'line_footprints';
                        const isCityTraces = mergedStyle.symbolType === 'city_traces';

                        if (isRoad) {
                            return {
                                color: '#444444',
                                weight: (mergedStyle.weight || 10) * 1.5,
                                opacity: mergedStyle.opacity,
                                lineCap: 'round',
                                lineJoin: 'round'
                            };
                        }

                        if (isBirds || isFish || isLinePulse || isWaterPipe || isCargoTruck || isCyberStreet || isDirtPath || isPowerGrid) {
                            return {
                                color: 'transparent',
                                weight: 1,
                                opacity: 0,
                                interactive: false
                            };
                        }

                        if (isFlowTechnical) {
                            return {
                                color: 'transparent',
                                weight: 15,
                                interactive: true
                            };
                        }

                        if (isFootprints) {
                            return {
                                color: 'transparent',
                                weight: 10,
                                interactive: false
                            };
                        }

                        if (isCultivoPlanta) {
                            return {
                                color: "#00FFFF", // Cian brillante para el borde
                                weight: 2,
                                opacity: 1.0,
                                fillColor: "#008080", // Teal oscuro para el interior
                                fillOpacity: 0.7,
                                interactive: true
                            };
                        }

                        if (isTrucks || isPeople) {
                            return {
                                color: mergedStyle.color || '#334155',
                                weight: (mergedStyle.weight || 2) + 2,
                                opacity: 0.1,
                                dashArray: '5, 10'
                            };
                        }

                        if (isLights) {
                            return {
                                color: 'rgba(255, 255, 255, 0.1)',
                                weight: mergedStyle.weight || 8,
                                opacity: 0.9,
                                lineCap: 'round'
                            };
                        }
                        if (isSparklingLake) {
                            return {
                                color: "#001a33",
                                weight: 1,
                                fillColor: "#001a33",
                                fillOpacity: 0.7,
                                interactive: true
                            };
                        }

                        if (isCityTraces) {
                            return {
                                color: "#00FFFF",
                                weight: 2.5,
                                opacity: 1.0,
                                fillColor: "rgba(10, 20, 30, 0.6)",
                                fillOpacity: 0.6,
                                interactive: true
                            };
                        }

                        // RENDERIZADO TEMÁTICO (GRADUATED COLORS)
                        if (hasThematicStyle) {
                            const val = parseFloat(f.properties?.[attrField]);
                            if (!isNaN(val)) {
                                const normalized = (val - attrMin) / (attrMax - attrMin);
                                const thematicColor = window.getColormapColor ? window.getColormapColor(normalized, style.colorRamp || 'viridis') : '#38bdf8';

                                return {
                                    fillColor: thematicColor,
                                    color: selected ? '#22d3ee' : ColorLuminance(thematicColor, -0.3),
                                    fillOpacity: selected ? 0.85 : (mergedStyle.opacity || 0.6),
                                    weight: selected ? (mergedStyle.weight || 2) + 1.5 : (mergedStyle.weight || 1),
                                    opacity: 1,
                                    dashArray: selected ? '6,3' : (mergedStyle.lineStyle === 'dashed' ? '10,10' : (mergedStyle.lineStyle === 'dotted' ? '2,8' : null))
                                };
                            }
                        }

                        return {
                            color: selected ? '#22d3ee' : (mergedStyle.color || '#38bdf8'),
                            fillColor: selected ? '#06b6d4' : (mergedStyle.fillColor || mergedStyle.color || '#38bdf8'),
                            weight: selected ? (mergedStyle.weight || 2) + 2 : (mergedStyle.weight || 2),
                            fillOpacity: selected ? 0.8 : (mergedStyle.opacity * 0.6),
                            opacity: selected ? 1 : (mergedStyle.opacity || 0.8),
                            dashArray: selected ? '6,3' : (mergedStyle.lineStyle === 'dashed' ? '10,10' : (mergedStyle.lineStyle === 'dotted' ? '2,8' : null))
                        };
                    },
                    pointToLayer: (f, ll) => {
                        const fid = f?.properties?.__fid;
                        const selected = selectedSet.has(fid);
                        const customStyle = f?.properties?.customStyle || {};
                        const mergedStyle = { ...style, ...customStyle };

                        if (mergedStyle.symbolType === 'fire_station') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'fire-station-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const drawFireStationIcon = (ctx, size) => {
                                    ctx.strokeStyle = "#ff5500";
                                    ctx.fillStyle = "#ff5500";
                                    ctx.lineWidth = 2;
                                    ctx.save();
                                    for (let i = 0; i < 2; i++) {
                                        ctx.save();
                                        ctx.rotate((i === 0 ? 1 : -1) * Math.PI / 4);
                                        ctx.fillRect(-1, -size * 0.8, 2, size * 1.6);
                                        ctx.beginPath();
                                        ctx.moveTo(0, -size * 0.8);
                                        ctx.lineTo(size * 0.4, -size * 0.9);
                                        ctx.lineTo(size * 0.4, -size * 0.6);
                                        ctx.lineTo(0, -size * 0.7);
                                        ctx.fill();
                                        ctx.restore();
                                    }
                                    ctx.restore();
                                    ctx.beginPath();
                                    ctx.arc(0, 0, size * 0.4, Math.PI, 0);
                                    ctx.fill();
                                    ctx.fillRect(-size * 0.5, 0, size, size * 0.1);
                                };

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;
                                    const speed = mergedStyle.animationSpeed || 1;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;
                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    else accumulatedTime = 0;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    const width = canvas.width;
                                    const height = canvas.height;
                                    ctx.clearRect(0, 0, width, height);
                                    ctx.save();
                                    ctx.translate(width / 2, height / 2);
                                    const color = mergedStyle.color || "#ff5500";

                                    if (shouldAnimate) {
                                        ctx.strokeStyle = "rgba(255, 85, 0, 0.4)";
                                        ctx.setLineDash([2 * pixelScale, 4 * pixelScale]);
                                        ctx.beginPath();
                                        ctx.arc(0, 0, 50 * pixelScale, 0, Math.PI * 2);
                                        ctx.stroke();
                                        ctx.setLineDash([]);

                                        for (let i = 0; i < 4; i++) {
                                            ctx.save();
                                            ctx.rotate(i * Math.PI / 2 + (t / 2000));
                                            ctx.beginPath();
                                            ctx.moveTo(0, -55 * pixelScale);
                                            ctx.lineTo(5 * pixelScale, -45 * pixelScale);
                                            ctx.lineTo(-5 * pixelScale, -45 * pixelScale);
                                            ctx.fill();
                                            ctx.restore();
                                        }
                                    }

                                    ctx.strokeStyle = color;
                                    ctx.lineWidth = 2.5 * pixelScale;
                                    ctx.shadowBlur = shouldAnimate ? (15 * pixelScale) : 5 * pixelScale;
                                    ctx.shadowColor = color;
                                    const sz = 35 * pixelScale;
                                    const c = 10 * pixelScale;
                                    for (let i = 0; i < 4; i++) {
                                        ctx.save();
                                        ctx.rotate(i * Math.PI / 2);
                                        ctx.beginPath(); ctx.moveTo(sz - c, -sz); ctx.lineTo(sz, -sz); ctx.lineTo(sz, -sz + c); ctx.stroke();
                                        ctx.restore();
                                    }

                                    ctx.save();
                                    const pulse = shouldAnimate ? (0.8 + Math.sin(t / 500) * 0.2) : 1;
                                    ctx.globalAlpha = pulse;
                                    drawFireStationIcon(ctx, 20 * pixelScale);
                                    ctx.restore();

                                    ctx.shadowBlur = 0;
                                    ctx.fillStyle = color;
                                    ctx.font = "bold " + (10 * pixelScale) + "px 'Courier New'";
                                    ctx.textAlign = "center";
                                    ctx.fillText("ESTACIÓN", 0, sz + 25 * pixelScale);
                                    ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
                                    ctx.font = (8 * pixelScale) + "px 'Courier New'";
                                    ctx.fillText(f.properties.id || "ID", 0, sz + 38 * pixelScale);
                                    ctx.restore();

                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                };
                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }

                        if (mergedStyle.symbolType === 'nuclear_site') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'nuclear-site-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const drawNuclearIcon = (ctx, size, t, shouldAnimate) => {
                                    ctx.save();
                                    ctx.fillStyle = mergedStyle.color || "#ffbb00";
                                    ctx.strokeStyle = mergedStyle.color || "#ffbb00";
                                    ctx.lineWidth = 2;
                                    var angleOffset = shouldAnimate ? t / 2000 : 0;
                                    ctx.beginPath();
                                    ctx.arc(0, 0, size * 0.15, 0, Math.PI * 2);
                                    ctx.fill();
                                    for (let i = 0; i < 3; i++) {
                                        ctx.beginPath();
                                        var start = (i * 2 * Math.PI / 3) - Math.PI / 6 + angleOffset;
                                        var end = start + Math.PI / 3;
                                        ctx.moveTo(Math.cos(start) * size * 0.2, Math.sin(start) * size * 0.2);
                                        ctx.arc(0, 0, size * 0.6, start, end);
                                        ctx.lineTo(0, 0);
                                        ctx.fill();
                                    }
                                    ctx.restore();
                                };

                                const drawSmoke = (ctx, x, y, size, t, shouldAnimate) => {
                                    ctx.save();
                                    for (let i = 0; i < 5; i++) {
                                        var speed = 0.1;
                                        var effectiveT = shouldAnimate ? t : (i * 2000);
                                        var verticalPos = ((effectiveT * speed) % 100);
                                        var opacity = 1 - (verticalPos / 100);
                                        var horizontalWobble = Math.sin((effectiveT / 200) + i) * 10;
                                        ctx.fillStyle = (mergedStyle.color || "#ffbb00").replace('rgb', 'rgba').replace(')', ', ' + (opacity * 0.4) + ')');
                                        if (!ctx.fillStyle.includes('rgba')) ctx.fillStyle = "rgba(255, 187, 0, " + (opacity * 0.4) + ")";
                                        ctx.beginPath();
                                        ctx.arc(horizontalWobble, -size - verticalPos, (size * 0.2) + (verticalPos * 0.1), 0, Math.PI * 2);
                                        ctx.fill();
                                    }
                                    ctx.restore();
                                };

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;
                                    const speed = mergedStyle.animationSpeed || 1;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;
                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    else accumulatedTime = 0;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    const width = canvas.width;
                                    const height = canvas.height;
                                    ctx.clearRect(0, 0, width, height);
                                    ctx.save();
                                    ctx.translate(width / 2, height / 2);
                                    const color = mergedStyle.color || "#ffbb00";

                                    ctx.strokeStyle = "rgba(255, 187, 0, 0.2)";
                                    ctx.beginPath();
                                    for (let i = 0; i < 6; i++) {
                                        var ang = i * Math.PI / 3;
                                        ctx.lineTo(Math.cos(ang) * 55 * pixelScale, Math.sin(ang) * 55 * pixelScale);
                                    }
                                    ctx.closePath(); ctx.stroke();

                                    ctx.strokeStyle = color;
                                    ctx.lineWidth = 3 * pixelScale;
                                    ctx.shadowBlur = shouldAnimate ? (15 * pixelScale) : 5 * pixelScale;
                                    ctx.shadowColor = color;
                                    const sz = 40 * pixelScale;
                                    const c = 12 * pixelScale;
                                    for (let i = 0; i < 4; i++) {
                                        ctx.save();
                                        ctx.rotate(i * Math.PI / 2);
                                        ctx.beginPath(); ctx.moveTo(sz - c, -sz); ctx.lineTo(sz, -sz); ctx.lineTo(sz, -sz + c); ctx.stroke();
                                        ctx.restore();
                                    }

                                    drawSmoke(ctx, 0, 0, 30 * pixelScale, t, shouldAnimate);
                                    drawNuclearIcon(ctx, 22 * pixelScale, t, shouldAnimate);

                                    ctx.shadowBlur = 0;
                                    ctx.fillStyle = color;
                                    ctx.font = "bold " + (10 * pixelScale) + "px 'Courier New'";
                                    ctx.textAlign = "center";
                                    ctx.fillText("NUCLEAR_OPS", 0, sz + 20 * pixelScale);
                                    ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
                                    ctx.font = (8 * pixelScale) + "px 'Courier New'";
                                    ctx.fillText(f.properties.id || "ID", 0, sz + 32 * pixelScale);
                                    ctx.restore();

                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                };
                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }

                        if (mergedStyle.symbolType === 'industrial_zone') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            // Canvas amplio para que las etiquetas y el humo no se corten.
                            // Dimensiones reales: 240x160 (CSS) -> 480x320 (Internal)
                            const dispW = 240 * factor;
                            const dispH = 160 * factor;
                            const internalW = 480 * factor;
                            const internalH = 320 * factor;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'industrial-zone-icon',
                                    html: `<canvas width="${internalW}" height="${internalH}" style="width: ${dispW}px; height: ${dispH}px; pointer-events: none;"></canvas>`,
                                    iconSize: [dispW, dispH],
                                    // Ancla en la base de la fábrica para evitar el desplazamiento al hacer zoom
                                    // cx = centro (dispW/2), cy = base de la estructura (~75% del alto)
                                    iconAnchor: [dispW / 2, dispH * 0.75]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let smokeParticles = [];

                                function createSmoke() {
                                    return {
                                        x: (Math.random() - 0.5) * 6,
                                        y: -40,
                                        vx: (Math.random() - 0.5) * 0.3,
                                        vy: -0.6 - Math.random() * 0.4,
                                        life: 1.0,
                                        decay: 0.008 + Math.random() * 0.005,
                                        size: 1 + Math.random() * 2
                                    };
                                }

                                const draw = (t) => {
                                    if (!mapRef.current) return;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const pixelScale = Math.min(Math.pow(2, mapRef.current.getZoom() - 15) * factor, 1.3);
                                    const color = mergedStyle.color || "#ffaa00";

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);

                                    // Centro en cx, cy (75% altura canvas)
                                    const cx = canvas.width / 2;
                                    const cy = canvas.height * 0.75;
                                    ctx.save();
                                    ctx.translate(cx, cy);

                                    // --- 1. Sombra / Glow de fondo ---
                                    ctx.shadowBlur = 25 * pixelScale;
                                    ctx.shadowColor = color.replace('rgb', 'rgba').replace(')', ', 0.4)');
                                    if (!ctx.shadowColor.includes('rgba')) ctx.shadowColor = "rgba(255, 170, 0, 0.4)";

                                    // --- 2. Humo (Partículas) ---
                                    if (shouldAnimate) {
                                        if (smokeParticles.length < 30) {
                                            smokeParticles.push(createSmoke());
                                            smokeParticles.push(createSmoke());
                                        }
                                        for (let i = smokeParticles.length - 1; i >= 0; i--) {
                                            let p = smokeParticles[i];
                                            p.x += p.vx * pixelScale;
                                            p.y += p.vy * pixelScale;
                                            p.life -= p.decay;
                                            if (p.life <= 0) { smokeParticles.splice(i, 1); continue; }

                                            ctx.beginPath();
                                            ctx.fillStyle = `rgba(180, 180, 180, ${p.life * 0.4})`;
                                            ctx.arc(p.x + (15 * pixelScale), p.y - (10 * pixelScale), (p.size + (1 - p.life) * 15) * pixelScale, 0, Math.PI * 2);
                                            ctx.fill();
                                        }
                                    }

                                    // --- 3. Base / Ground line ---
                                    ctx.strokeStyle = color;
                                    ctx.lineWidth = 1 * pixelScale;
                                    ctx.beginPath();
                                    ctx.moveTo(-45 * pixelScale, 0);
                                    ctx.lineTo(45 * pixelScale, 0);
                                    ctx.stroke();

                                    // --- 4. Galpón (Sawtooth Warehouse) ---
                                    ctx.fillStyle = "rgba(40, 40, 45, 0.9)";
                                    ctx.beginPath();
                                    ctx.moveTo(-35 * pixelScale, 0);
                                    ctx.lineTo(-35 * pixelScale, -25 * pixelScale);
                                    // Sawtooth Roof
                                    ctx.lineTo(-25 * pixelScale, -35 * pixelScale);
                                    ctx.lineTo(-25 * pixelScale, -25 * pixelScale);
                                    ctx.lineTo(-15 * pixelScale, -35 * pixelScale);
                                    ctx.lineTo(-15 * pixelScale, -25 * pixelScale);
                                    ctx.lineTo(-5 * pixelScale, -35 * pixelScale);
                                    ctx.lineTo(-5 * pixelScale, -25 * pixelScale);
                                    ctx.lineTo(10 * pixelScale, -25 * pixelScale);
                                    ctx.lineTo(10 * pixelScale, 0);
                                    ctx.closePath();
                                    ctx.fill();
                                    ctx.stroke();

                                    // --- 5. Chimenea / Cooling Tower ---
                                    ctx.fillStyle = "rgba(60, 60, 70, 0.9)";
                                    ctx.beginPath();
                                    ctx.moveTo(15 * pixelScale, 0);
                                    ctx.lineTo(12 * pixelScale, -45 * pixelScale);
                                    ctx.lineTo(28 * pixelScale, -45 * pixelScale);
                                    ctx.lineTo(25 * pixelScale, 0);
                                    ctx.closePath();
                                    ctx.fill();
                                    ctx.stroke();

                                    // Borde superior chimenea
                                    ctx.fillStyle = color;
                                    ctx.fillRect(11 * pixelScale, -48 * pixelScale, 18 * pixelScale, 3 * pixelScale);

                                    // --- 6. Detalles (Ventanas) ---
                                    ctx.shadowBlur = 0;
                                    ctx.fillStyle = color;
                                    for (let row = 0; row < 2; row++) {
                                        for (let col = 0; col < 3; col++) {
                                            ctx.fillRect(
                                                (-30 + col * 12) * pixelScale,
                                                (-18 + row * 8) * pixelScale,
                                                6 * pixelScale, 4 * pixelScale
                                            );
                                        }
                                    }

                                    // --- 7. Etiquetas ---
                                    const label = (f.properties?.name || f.properties?.label || "ZONA INDUSTRIAL").toUpperCase();
                                    ctx.font = `bold ${11 * pixelScale}px 'Courier New'`;
                                    ctx.textAlign = 'center';
                                    ctx.textBaseline = 'top';

                                    // Fondo etiqueta
                                    const labelW = ctx.measureText(label).width;
                                    ctx.fillStyle = "rgba(0,0,0,0.6)";
                                    ctx.fillRect(-labelW / 2 - 5 * pixelScale, 5 * pixelScale, labelW + 10 * pixelScale, 14 * pixelScale);

                                    // Texto etiqueta
                                    ctx.fillStyle = "#ffffff";
                                    ctx.fillText(label, 0, 7 * pixelScale);

                                    ctx.restore();

                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                };

                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }

                        if (mergedStyle.symbolType === 'school_zone') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'school-zone-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const drawStudent = (ctx, x, y, size) => {
                                    ctx.fillStyle = mergedStyle.color || "#00f2ff";
                                    ctx.beginPath();
                                    ctx.arc(x, y - size * 0.6, size * 0.2, 0, Math.PI * 2);
                                    ctx.fill();
                                    ctx.beginPath();
                                    ctx.moveTo(x - size * 0.3, y - size * 0.3);
                                    ctx.lineTo(x + size * 0.3, y - size * 0.3);
                                    ctx.lineTo(x + size * 0.4, y + size * 0.3);
                                    ctx.lineTo(x - size * 0.4, y + size * 0.3);
                                    ctx.closePath();
                                    ctx.fill();
                                    ctx.fillRect(x - size * 0.2, y + size * 0.3, size * 0.12, size * 0.4);
                                    ctx.fillRect(x + size * 0.08, y + size * 0.3, size * 0.12, size * 0.4);
                                    ctx.strokeStyle = "#000";
                                    ctx.lineWidth = 1;
                                    ctx.strokeRect(x - size * 0.15, y - size * 0.1, size * 0.3, size * 0.3);
                                };

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;
                                    const speed = mergedStyle.animationSpeed || 1;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;
                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    else accumulatedTime = 0;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    const width = canvas.width;
                                    const height = canvas.height;
                                    ctx.clearRect(0, 0, width, height);
                                    ctx.save();
                                    ctx.translate(width / 2, height / 2);

                                    ctx.strokeStyle = "rgba(0, 242, 255, 0.3)";
                                    ctx.lineWidth = 1 * pixelScale;
                                    if (shouldAnimate) {
                                        ctx.lineDashOffset = -t / 50;
                                        ctx.setLineDash([2 * pixelScale, 4 * pixelScale]);
                                    }
                                    ctx.beginPath();
                                    ctx.arc(0, 0, 35 * pixelScale, 0, Math.PI * 2);
                                    ctx.stroke();
                                    ctx.setLineDash([]);

                                    ctx.strokeStyle = "#00f2ff";
                                    ctx.lineWidth = 2 * pixelScale;
                                    ctx.shadowBlur = shouldAnimate ? (10 * pixelScale) : 2 * pixelScale;
                                    ctx.shadowColor = "#00f2ff";
                                    var sz = 30 * pixelScale;
                                    var c = 8 * pixelScale;
                                    for (var i = 0; i < 4; i++) {
                                        ctx.save();
                                        ctx.rotate(i * Math.PI / 2);
                                        ctx.beginPath(); ctx.moveTo(sz - c, -sz); ctx.lineTo(sz, -sz); ctx.lineTo(sz, -sz + c); ctx.stroke();
                                        ctx.restore();
                                    }

                                    drawStudent(ctx, 0, 0, 15 * pixelScale);

                                    ctx.shadowBlur = 0;
                                    ctx.fillStyle = "#00f2ff";
                                    ctx.font = "bold " + (9 * pixelScale) + "px Arial";
                                    ctx.textAlign = "center";
                                    ctx.fillText("Área_Escolar", 0, sz + 15 * pixelScale);
                                    ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
                                    ctx.font = (8 * pixelScale) + "px Arial";
                                    ctx.fillText(f.properties.id || "ID", 0, sz + 25 * pixelScale);
                                    ctx.restore();

                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                };
                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }

                        if (mergedStyle.symbolType === 'shop_zone') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'shop-zone-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const drawShopIcon = (ctx, x, y, size) => {
                                    ctx.strokeStyle = mergedStyle.color || "#ffcc00";
                                    ctx.lineWidth = 2;
                                    ctx.beginPath();
                                    ctx.rect(x - size * 0.4, y - size * 0.2, size * 0.8, size * 0.6);
                                    ctx.moveTo(x - size * 0.2, y - size * 0.2);
                                    ctx.quadraticCurveTo(x, y - size * 0.5, x + size * 0.2, y - size * 0.2);
                                    ctx.stroke();
                                    ctx.beginPath();
                                    ctx.setLineDash([2, 2]);
                                    ctx.moveTo(x - size * 0.3, y + size * 0.1);
                                    ctx.lineTo(x + size * 0.3, y + size * 0.1);
                                    ctx.stroke();
                                    ctx.setLineDash([]);
                                };

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;
                                    const speed = mergedStyle.animationSpeed || 1;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;
                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    else accumulatedTime = 0;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    const width = canvas.width;
                                    const height = canvas.height;
                                    ctx.clearRect(0, 0, width, height);
                                    var isScanning = shouldAnimate ? (Math.floor(t / 400) % 2 === 0) : true;
                                    ctx.save();
                                    ctx.translate(width / 2, height / 2);
                                    ctx.strokeStyle = "#ffcc00";
                                    ctx.lineWidth = 1.5 * pixelScale;
                                    var sz = 28 * pixelScale;
                                    var c = 8 * pixelScale;
                                    ctx.beginPath();
                                    ctx.moveTo(- sz, - sz + c); ctx.lineTo(- sz, - sz); ctx.lineTo(- sz + c, - sz);
                                    ctx.moveTo(+ sz - c, - sz); ctx.lineTo(+ sz, - sz); ctx.lineTo(+ sz, - sz + c);
                                    ctx.moveTo(- sz, + sz - c); ctx.lineTo(- sz, + sz); ctx.lineTo(- sz + c, + sz);
                                    ctx.moveTo(+ sz - c, + sz); ctx.lineTo(+ sz, + sz); ctx.lineTo(+ sz, + sz - c);
                                    ctx.stroke();
                                    drawShopIcon(ctx, 0, 0, 20 * pixelScale);
                                    if (isScanning) {
                                        ctx.fillStyle = "rgba(255, 204, 0, 0.3)";
                                        ctx.fillRect(- sz, - 2 * pixelScale, sz * 2, 4 * pixelScale);
                                        ctx.fillStyle = "#ffcc00";
                                        ctx.font = (9 * pixelScale) + "px Arial";
                                        ctx.textAlign = "left";
                                        ctx.fillText("SHOP_DETECT", sz + 5 * pixelScale, sz);
                                    }
                                    ctx.restore();

                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                };
                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }

                        if (mergedStyle.symbolType === 'restricted_zone') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'restricted-zone-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;
                                    const speed = mergedStyle.animationSpeed || 1;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;
                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    else accumulatedTime = 0;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    const width = canvas.width;
                                    const height = canvas.height;
                                    ctx.clearRect(0, 0, width, height);
                                    var isAlert = shouldAnimate ? (Math.floor(t / 800) % 2 === 0) : true;
                                    ctx.save();
                                    ctx.translate(width / 2, height / 2);
                                    ctx.save();
                                    if (shouldAnimate) ctx.rotate(t / 2500);
                                    ctx.strokeStyle = isAlert ? "rgba(255, 0, 0, 0.8)" : "rgba(255, 0, 0, 0.3)";
                                    ctx.lineWidth = 2 * pixelScale;
                                    ctx.setLineDash([15 * pixelScale, 5 * pixelScale]);
                                    ctx.beginPath();
                                    ctx.arc(0, 0, 40 * pixelScale, 0, Math.PI * 2);
                                    ctx.stroke();
                                    ctx.restore();
                                    ctx.strokeStyle = "#ff0000";
                                    ctx.lineWidth = 3 * pixelScale;
                                    ctx.shadowBlur = shouldAnimate ? (15 * pixelScale) : 5 * pixelScale;
                                    ctx.shadowColor = "#ff0000";
                                    ctx.beginPath();
                                    for (var i = 0; i < 6; i++) {
                                        var ang = (i / 6) * Math.PI * 2;
                                        ctx.lineTo(Math.cos(ang) * 15 * pixelScale, Math.sin(ang) * 15 * pixelScale);
                                    }
                                    ctx.closePath();
                                    ctx.stroke();
                                    ctx.beginPath();
                                    ctx.moveTo(-7 * pixelScale, -7 * pixelScale); ctx.lineTo(7 * pixelScale, 7 * pixelScale);
                                    ctx.moveTo(7 * pixelScale, -7 * pixelScale); ctx.lineTo(-7 * pixelScale, 7 * pixelScale);
                                    ctx.stroke();
                                    ctx.shadowBlur = 0;
                                    var sz = 45 * pixelScale;
                                    var c = 12 * pixelScale;
                                    ctx.lineWidth = 1 * pixelScale;
                                    for (var i = 0; i < 4; i++) {
                                        ctx.save();
                                        ctx.rotate(i * Math.PI / 2);
                                        ctx.beginPath(); ctx.moveTo(sz - c, -sz); ctx.lineTo(sz, -sz); ctx.lineTo(sz, -sz + c); ctx.stroke();
                                        ctx.restore();
                                    }
                                    if (isAlert) {
                                        ctx.fillStyle = "#ff0000";
                                        ctx.font = "bold " + (11 * pixelScale) + "px 'Courier New'";
                                        ctx.textAlign = "center";
                                        ctx.fillText("!! DO NOT ENTER !!", 0, -sz - 10 * pixelScale);
                                        ctx.font = (9 * pixelScale) + "px 'Courier New'";
                                        ctx.fillText(f.properties.id || "ZONE", 0, sz + 15 * pixelScale);
                                    }
                                    ctx.restore();

                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                };
                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }

                        if (mergedStyle.symbolType === 'animal_spot') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'animal-spot-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const drawPaw = (ctx, x, y, size) => {
                                    ctx.fillStyle = mergedStyle.color || "#ff00ff";
                                    ctx.beginPath();
                                    ctx.arc(x, y, size * 0.3, 0, Math.PI * 2);
                                    ctx.fill();
                                    for (var i = 0; i < 4; i++) {
                                        var ang = -Math.PI * 0.2 - (i * Math.PI * 0.2);
                                        ctx.beginPath();
                                        ctx.ellipse(x + Math.cos(ang) * size * 0.45, y + Math.sin(ang) * size * 0.45, size * 0.1, size * 0.15, ang + Math.PI / 2, 0, Math.PI * 2);
                                        ctx.fill();
                                    }
                                };

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;
                                    const speed = mergedStyle.animationSpeed || 1;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;
                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    else accumulatedTime = 0;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    const width = canvas.width;
                                    const height = canvas.height;
                                    ctx.clearRect(0, 0, width, height);
                                    ctx.save();
                                    ctx.translate(width / 2, height / 2);
                                    if (shouldAnimate) {
                                        ctx.strokeStyle = "rgba(255, 0, 255, 0.4)";
                                        ctx.lineWidth = 1 * pixelScale;
                                        for (var i = 0; i < 3; i++) {
                                            var r = Math.max(0, ((t / 20 + i * 30) % 90) * pixelScale);
                                            ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
                                        }
                                    }
                                    ctx.rotate(shouldAnimate ? Math.sin(t / 500) * 0.15 : 0);
                                    drawPaw(ctx, 0, 0, 25 * pixelScale);
                                    ctx.fillStyle = "#ff00ff";
                                    ctx.font = "bold " + (10 * pixelScale) + "px Arial";
                                    ctx.textAlign = "center";
                                    ctx.fillText("ANIMAL_DETECT", 0, 45 * pixelScale);
                                    ctx.restore();

                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                };
                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }

                        if (mergedStyle.symbolType === 'location_pin') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;
                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'location-pin-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;

                                    const speed = mergedStyle.animationSpeed || 1;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;

                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    else accumulatedTime = 0;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                                    const cx = canvas.width / 2;
                                    const cy = canvas.height / 2;

                                    var pulse = shouldAnimate ? (Math.sin(t / 250) + 1) / 2 : 0.5;
                                    var rotation = shouldAnimate ? t / 1800 : 0;

                                    ctx.save();
                                    ctx.translate(cx, cy + 10 * pixelScale);

                                    ctx.fillStyle = "rgba(0, 255, 255, 0.2)";
                                    ctx.beginPath();
                                    ctx.ellipse(0, 0, 10 * pixelScale, 4 * pixelScale, 0, 0, Math.PI * 2);
                                    ctx.fill();

                                    var gradient = ctx.createLinearGradient(-2 * pixelScale, 0, 2 * pixelScale, 0);
                                    gradient.addColorStop(0, "#2980B9");
                                    gradient.addColorStop(0.5, "#3498DB");
                                    gradient.addColorStop(1, "#2980B9");
                                    ctx.fillStyle = gradient;
                                    ctx.beginPath();
                                    ctx.moveTo(-1.5 * pixelScale, 0);
                                    ctx.lineTo(1.5 * pixelScale, 0);
                                    ctx.lineTo(1 * pixelScale, -25 * pixelScale);
                                    ctx.lineTo(-1 * pixelScale, -25 * pixelScale);
                                    ctx.fill();

                                    ctx.shadowBlur = shouldAnimate ? (15 + pulse * 15) * pixelScale : 5 * pixelScale;
                                    ctx.shadowColor = "rgba(0, 255, 255, 0.9)";
                                    ctx.fillStyle = pulse > 0.5 ? "white" : "#E0FFFF";
                                    ctx.beginPath();
                                    ctx.arc(0, -30 * pixelScale, 7 * pixelScale * (0.95 + pulse * 0.1), 0, Math.PI * 2);
                                    ctx.fill();
                                    ctx.shadowBlur = 0;

                                    ctx.save();
                                    ctx.translate(0, -30 * pixelScale);
                                    ctx.rotate(rotation);
                                    ctx.strokeStyle = "rgba(0, 255, 255, 0.7)";
                                    ctx.lineWidth = 1 * pixelScale;
                                    for (var i = 0; i < 3; i++) {
                                        var angle = (i * Math.PI * 2 / 3);
                                        var dist = (18 + pulse * 4) * pixelScale;
                                        var tx = Math.cos(angle) * dist;
                                        var ty = Math.sin(angle) * dist;
                                        ctx.beginPath();
                                        ctx.moveTo(tx, ty - 3 * pixelScale);
                                        ctx.lineTo(tx + 2.5 * pixelScale, ty + 2 * pixelScale);
                                        ctx.lineTo(tx - 2.5 * pixelScale, ty + 2 * pixelScale);
                                        ctx.closePath();
                                        ctx.stroke();
                                    }
                                    ctx.restore();

                                    ctx.font = "bold " + (10 * pixelScale) + "px 'Courier New', monospace";
                                    var labelText = (f.properties.label || "Punto").toUpperCase();
                                    var metrics = ctx.measureText(labelText);
                                    var padding = 6 * pixelScale;
                                    var bw = metrics.width + padding * 2;
                                    var bh = 14 * pixelScale + padding * 2;

                                    ctx.save();
                                    ctx.translate(0, -60 * pixelScale);
                                    ctx.fillStyle = "rgba(0, 20, 30, 0.85)";
                                    ctx.strokeStyle = "rgba(0, 255, 255, 0.5)";
                                    ctx.lineWidth = 1 * pixelScale;
                                    ctx.fillRect(-bw / 2, -bh, bw, bh);
                                    ctx.strokeRect(-bw / 2, -bh, bw, bh);
                                    ctx.fillStyle = "#fff";
                                    ctx.textAlign = "center";
                                    ctx.fillText(labelText, 0, -bh / 2 + 4 * pixelScale);
                                    ctx.restore();
                                    ctx.restore();

                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                }
                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });

                            return marker;
                        }

                        if (mergedStyle.symbolType === 'endangered_species') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'endangered-species-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;
                                    const speed = mergedStyle.animationSpeed || 1;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;
                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    else accumulatedTime = 0;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                                    ctx.save();
                                    ctx.translate(canvas.width / 2, canvas.height / 2);

                                    var mainColor = "#FF4500";
                                    var pulseColor = "rgba(255, 0, 0, ";
                                    var outlineColor = "#8B0000";
                                    var textColor = "#FFFFFF";

                                    var pulse = shouldAnimate ? (Math.sin(t / 400) + 1) / 2 : 0.75;
                                    var rotation = shouldAnimate ? t / 5000 : 0;

                                    // 1. Aura
                                    ctx.shadowBlur = (15 + pulse * 10) * pixelScale;
                                    ctx.shadowColor = pulseColor + (0.6 + pulse * 0.4) + ")";

                                    // 2. Paw Print
                                    ctx.fillStyle = mainColor;
                                    ctx.strokeStyle = outlineColor;
                                    ctx.lineWidth = 1.5 * pixelScale;

                                    var pawSize = 25 * pixelScale;

                                    ctx.save();
                                    ctx.rotate(rotation);

                                    // Central pad
                                    ctx.beginPath();
                                    ctx.ellipse(0, pawSize * 0.2, pawSize * 0.45, pawSize * 0.35, 0, 0, Math.PI * 2);
                                    ctx.fill();
                                    ctx.stroke();

                                    // Toes
                                    var fingerPositions = [
                                        { x: -0.5, y: -0.25 }, { x: -0.2, y: -0.55 },
                                        { x: 0.2, y: -0.55 }, { x: 0.5, y: -0.25 }
                                    ];

                                    fingerPositions.forEach(p => {
                                        ctx.beginPath();
                                        ctx.arc(p.x * pawSize, p.y * pawSize, pawSize * 0.18, 0, Math.PI * 2);
                                        ctx.fill();
                                        ctx.stroke();
                                    });

                                    ctx.restore();

                                    // 3. Text Label
                                    ctx.shadowBlur = 0;
                                    ctx.fillStyle = textColor;
                                    ctx.font = "bold " + (11 * pixelScale) + "px 'Arial', sans-serif";
                                    ctx.textAlign = "center";
                                    var labelText = (f.properties.label || "ANIMAL_EN_PELIGRO").toUpperCase();
                                    ctx.fillText(labelText, 0, pawSize + 15 * pixelScale);

                                    ctx.restore();

                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                };

                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });

                            return marker;
                        }

                        if (mergedStyle.symbolType === 'damaged_house') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;
                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'damaged-house-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                // Smoke particles local to this marker
                                const smokeParticles = [];
                                for (let i = 0; i < 20; i++) {
                                    smokeParticles.push({
                                        x: (Math.random() - 0.5) * 60,
                                        y: (Math.random() - 0.5) * 60,
                                        size: Math.random() * 10 + 5,
                                        opacity: Math.random() * 0.15 + 0.05,
                                        speed: Math.random() * 0.02 + 0.01
                                    });
                                }

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;
                                    const speed = mergedStyle.animationSpeed || 1;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;
                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    else accumulatedTime = 0;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                                    ctx.save();
                                    ctx.translate(canvas.width / 2, canvas.height / 2);

                                    var bodyColor = "#7c5f5f";
                                    var accentColor = mergedStyle.color || "#9e7777";
                                    var roofColor = "#553a3a";
                                    var windowColor = "rgba(0,0,0,0.6)";
                                    var smokeColor = "rgba(120, 120, 120, ";
                                    var fireGlow = "rgba(255, 90, 0, 0.8)";
                                    var flicker = shouldAnimate ? (Math.sin(t / 150) * 0.3 + 0.7) : 0.7;

                                    // House Body
                                    ctx.shadowBlur = 8 * pixelScale;
                                    ctx.shadowColor = "rgba(0,0,0,0.6)";
                                    var hw = 35 * pixelScale;
                                    var hh = 30 * pixelScale;
                                    var cut = 5 * pixelScale;

                                    ctx.fillStyle = bodyColor;
                                    ctx.strokeStyle = accentColor;
                                    ctx.lineWidth = 1.8 * pixelScale;

                                    ctx.beginPath();
                                    ctx.moveTo(-hw / 2 + cut, -hh / 2);
                                    ctx.lineTo(hw / 2 - cut + 5 * pixelScale, -hh / 2 + 3 * pixelScale);
                                    ctx.lineTo(hw / 2 + 2 * pixelScale, -hh / 2 + cut + 2 * pixelScale);
                                    ctx.lineTo(hw / 2 - 3 * pixelScale, hh / 2 - cut - 5 * pixelScale);
                                    ctx.lineTo(hw / 2 - cut - 4 * pixelScale, hh / 2 - 2 * pixelScale);
                                    ctx.lineTo(-hw / 2 + cut + 1 * pixelScale, hh / 2 - 1 * pixelScale);
                                    ctx.lineTo(-hw / 2 + 2 * pixelScale, hh / 2 - cut + 3 * pixelScale);
                                    ctx.lineTo(-hw / 2 - 1 * pixelScale, -hh / 2 + cut + 4 * pixelScale);
                                    ctx.closePath();
                                    ctx.fill();
                                    ctx.stroke();

                                    // Broken Roof
                                    ctx.shadowBlur = 0;
                                    ctx.strokeStyle = roofColor;
                                    ctx.lineWidth = 2.5 * pixelScale;
                                    ctx.beginPath();
                                    ctx.moveTo(-hw / 2, -hh / 2);
                                    ctx.lineTo(0, -hh / 2 - 15 * pixelScale);
                                    ctx.lineTo(hw / 2 * 0.7, -hh / 2 - 5 * pixelScale);
                                    ctx.stroke();

                                    // Broken Window with Flicker
                                    var ww = 15 * pixelScale;
                                    var wh = 15 * pixelScale;
                                    ctx.fillStyle = windowColor;
                                    ctx.strokeStyle = accentColor;
                                    ctx.lineWidth = 1 * pixelScale;
                                    ctx.fillRect(-ww / 2, -wh / 2 + 5 * pixelScale, ww, wh);
                                    ctx.strokeRect(-ww / 2, -wh / 2 + 5 * pixelScale, ww, wh);

                                    ctx.fillStyle = `rgba(255, ${100 + flicker * 100}, 0, ${0.4 + flicker * 0.4})`;
                                    ctx.fillRect(-ww / 2 + 1, -wh / 2 + 5 * pixelScale + 1, ww - 2, wh - 2);

                                    // Damaged Door
                                    var dw = 8 * pixelScale;
                                    var dh = 18 * pixelScale;
                                    ctx.fillStyle = bodyColor;
                                    ctx.strokeStyle = accentColor;
                                    ctx.fillRect(-dw / 2, hh / 2 - dh, dw, dh);
                                    ctx.strokeRect(-dw / 2, hh / 2 - dh, dw, dh);
                                    ctx.beginPath();
                                    ctx.moveTo(0, hh / 2 - dh);
                                    ctx.lineTo(dw / 2 * -0.2, hh / 2 - dh / 2 - 2 * pixelScale);
                                    ctx.lineTo(dw / 2 * 0.3, hh / 2 - dh / 4);
                                    ctx.lineTo(0, hh / 2);
                                    ctx.stroke();

                                    // Smoke Particles
                                    smokeParticles.forEach((p, idx) => {
                                        var timeOffset = shouldAnimate ? t : idx * 1000;
                                        var moveY = shouldAnimate ? ((t * p.speed) % 100) : 0;
                                        var alpha = p.opacity * (1 - (moveY / 100));

                                        ctx.globalAlpha = alpha;
                                        ctx.fillStyle = smokeColor + alpha + ")";
                                        ctx.beginPath();
                                        ctx.arc(p.x * pixelScale, (p.y - hh / 2 - moveY) * pixelScale, p.size * pixelScale, 0, Math.PI * 2);
                                        ctx.fill();

                                        if ((idx + t / 500) % 5 < 0.2) { // Subtle embers
                                            ctx.globalAlpha = 0.5;
                                            ctx.fillStyle = fireGlow;
                                            ctx.beginPath();
                                            ctx.arc((p.x + Math.sin(t / 200) * 5) * pixelScale, (p.y - hh / 2 - moveY) * pixelScale, 2 * pixelScale, 0, Math.PI * 2);
                                            ctx.fill();
                                        }
                                    });
                                    ctx.globalAlpha = 1.0;

                                    // Label
                                    ctx.shadowBlur = 0;
                                    ctx.fillStyle = "#FF4500";
                                    ctx.font = "bold " + (11 * pixelScale) + "px 'Arial', sans-serif";
                                    ctx.textAlign = "center";
                                    var labelText = (f.properties.label || "VIVIENDA_DAÑADA").toUpperCase();
                                    ctx.fillText(labelText, 0, hh / 2 + 22 * pixelScale);

                                    ctx.restore();

                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                };

                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });

                            return marker;
                        }

                        if (mergedStyle.symbolType === 'vulnerable_house') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;
                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'vulnerable-house-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;
                                    const speed = mergedStyle.animationSpeed || 1;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;
                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    else accumulatedTime = 0;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                                    ctx.save();
                                    ctx.translate(canvas.width / 2, canvas.height / 2);

                                    var bodyColor = "#D3D3D3";
                                    var roofColor = "#A9A9A9";
                                    var windowDoorColor = "#808080";
                                    var pulseColor = "rgba(255, 165, 0, ";
                                    var fragilityLineColor = "rgba(255, 215, 0, ";
                                    var textColor = "#FFFFFF";

                                    var pulse = shouldAnimate ? (Math.sin(t / 400) + 1) / 2 : 0.5;
                                    var sway = shouldAnimate ? Math.sin(t / 300) * 1 * pixelScale : 0;

                                    // 1. Vulnerability Aura
                                    ctx.shadowBlur = (12 + pulse * 10) * pixelScale;
                                    ctx.shadowColor = pulseColor + (0.6 + pulse * 0.4) + ")";

                                    // 2. House Base
                                    var hw = 35 * pixelScale;
                                    var hh = 30 * pixelScale;

                                    ctx.fillStyle = bodyColor;
                                    ctx.strokeStyle = roofColor;
                                    ctx.lineWidth = 1.5 * pixelScale;

                                    // Body
                                    ctx.beginPath();
                                    ctx.rect(-hw / 2 + sway, -hh / 2, hw, hh);
                                    ctx.fill();
                                    ctx.stroke();

                                    // Roof
                                    ctx.beginPath();
                                    ctx.moveTo(-hw / 2 + sway, -hh / 2);
                                    ctx.lineTo(sway, -hh / 2 - 15 * pixelScale);
                                    ctx.lineTo(hw / 2 + sway, -hh / 2);
                                    ctx.closePath();
                                    ctx.fillStyle = roofColor;
                                    ctx.fill();
                                    ctx.stroke();

                                    // Window
                                    ctx.fillStyle = windowDoorColor;
                                    ctx.fillRect(-8 * pixelScale + sway, -5 * pixelScale, 16 * pixelScale, 10 * pixelScale);
                                    ctx.strokeStyle = bodyColor;
                                    ctx.strokeRect(-8 * pixelScale + sway, -5 * pixelScale, 16 * pixelScale, 10 * pixelScale);

                                    // Door
                                    ctx.fillRect(-5 * pixelScale + sway, hh / 2 - 15 * pixelScale, 10 * pixelScale, 15 * pixelScale);
                                    ctx.strokeRect(-5 * pixelScale + sway, hh / 2 - 15 * pixelScale, 10 * pixelScale, 15 * pixelScale);

                                    // 3. Fragility Indicator (dashed line)
                                    ctx.shadowBlur = 0;
                                    var fragAlpha = shouldAnimate ? (0.7 - pulse * 0.3) : 0.4;
                                    ctx.strokeStyle = fragilityLineColor + fragAlpha + ")";
                                    ctx.lineWidth = 2 * pixelScale;
                                    ctx.setLineDash([4 * pixelScale, 4 * pixelScale]);
                                    ctx.beginPath();
                                    ctx.moveTo(sway, -hh / 2 - 20 * pixelScale);
                                    ctx.lineTo(sway, hh / 2 + 10 * pixelScale);
                                    ctx.stroke();
                                    ctx.setLineDash([]);

                                    // 4. Label
                                    ctx.fillStyle = textColor;
                                    ctx.font = "bold " + (11 * pixelScale) + "px 'Arial', sans-serif";
                                    ctx.textAlign = "center";
                                    var labelText = (f.properties.label || "VIVIENDA_VULNERABLE").toUpperCase();
                                    ctx.fillText(labelText, sway, hh / 2 + 25 * pixelScale);

                                    ctx.restore();

                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                };

                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });

                            return marker;
                        }

                        if (mergedStyle.symbolType === 'hospital_zone') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'hospital-zone-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;
                                    const speed = mergedStyle.animationSpeed || 1;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;

                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                                    const cx = canvas.width / 2;
                                    const cy = canvas.height / 2;

                                    var beat = shouldAnimate ? Math.pow(Math.sin(t / 250), 8) : 0;
                                    var pulse = shouldAnimate ? (Math.sin(t / 250) + 1) / 2 : 0.5;

                                    ctx.save();
                                    ctx.translate(cx, cy);

                                    ctx.strokeStyle = "rgba(0, 255, 255, 0.3)";
                                    ctx.lineWidth = 1 * pixelScale;
                                    ctx.beginPath();
                                    ctx.arc(0, 0, 30 * pixelScale, 0, Math.PI * 2);
                                    ctx.stroke();

                                    if (shouldAnimate) ctx.rotate(t / 1500);
                                    ctx.strokeStyle = "rgba(0, 255, 255, 0.6)";
                                    ctx.lineWidth = 2 * pixelScale;
                                    ctx.beginPath();
                                    ctx.arc(0, 0, 34 * pixelScale, 0, Math.PI / 1.5);
                                    ctx.stroke();
                                    if (shouldAnimate) ctx.rotate(-t / 1500);

                                    var crossScale = 1 + beat * 0.1;
                                    ctx.scale(crossScale, crossScale);
                                    ctx.shadowBlur = (20 + beat * 10) * pixelScale;
                                    ctx.shadowColor = "rgba(0, 255, 255, 0.8)";
                                    ctx.fillStyle = "rgba(230, 255, 255, 0.9)";

                                    var w = 8 * pixelScale;
                                    var l = 24 * pixelScale;
                                    ctx.beginPath();
                                    ctx.rect(-w / 2, -l / 2, w, l);
                                    ctx.rect(-l / 2, -w / 2, l, w);
                                    ctx.fill();

                                    ctx.scale(1 / crossScale, 1 / crossScale);
                                    ctx.shadowBlur = 0;
                                    ctx.font = "bold " + (11 * pixelScale) + "px 'Courier New', monospace";
                                    ctx.textAlign = "center";
                                    var statusText = (f.properties.name || "UNIDAD_MÉDICA").toUpperCase();
                                    ctx.fillStyle = "rgba(0, 255, 255, 0.9)";
                                    ctx.fillText(statusText, 0, 42 * pixelScale);

                                    ctx.font = (9 * pixelScale) + "px 'Courier New'";
                                    ctx.fillStyle = pulse > 0.5 ? "#fff" : "rgba(255, 255, 255, 0.5)";
                                    ctx.fillText("SIG_VITALES: ESTABLE", 0, 52 * pixelScale);

                                    ctx.restore();

                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                }
                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }

                        if (mergedStyle.symbolType === 'control_station') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'control-station-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const animate = (currentTime) => {
                                    if (!mapRef.current) return;
                                    const speed = mergedStyle.animationSpeed || 1;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;

                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    else accumulatedTime = 0;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                                    const cx = canvas.width / 2;
                                    const cy = canvas.height / 2;

                                    var rotation = t / 3000;
                                    var pulse = (Math.sin(t / 500) + 1) / 2;

                                    ctx.save();
                                    ctx.translate(cx, cy);

                                    ctx.strokeStyle = mergedStyle.color || "rgba(0, 255, 255, 0.5)";
                                    ctx.lineWidth = 1.5 * pixelScale;
                                    ctx.shadowBlur = (10 + pulse * 5) * pixelScale;
                                    ctx.shadowColor = mergedStyle.color || "cyan";
                                    ctx.beginPath();
                                    ctx.arc(0, 0, 25 * pixelScale, 0, Math.PI * 2);
                                    ctx.stroke();

                                    ctx.shadowBlur = 0;
                                    ctx.rotate(rotation);
                                    ctx.strokeStyle = mergedStyle.color || "rgba(0, 255, 255, 0.3)";
                                    ctx.setLineDash([15 * pixelScale, 10 * pixelScale]);
                                    ctx.beginPath();
                                    ctx.arc(0, 0, 32 * pixelScale, 0, Math.PI * 2);
                                    ctx.stroke();
                                    ctx.setLineDash([]);
                                    ctx.rotate(-rotation);

                                    ctx.fillStyle = "white";
                                    ctx.beginPath();
                                    ctx.arc(0, 0, 4 * pixelScale, 0, Math.PI * 2);
                                    ctx.fill();

                                    ctx.strokeStyle = "white";
                                    ctx.lineWidth = 1 * pixelScale;
                                    ctx.beginPath();
                                    ctx.moveTo(-8 * pixelScale, 0); ctx.lineTo(8 * pixelScale, 0);
                                    ctx.moveTo(0, -8 * pixelScale); ctx.lineTo(0, 8 * pixelScale);
                                    ctx.stroke();

                                    ctx.fillStyle = "#fff";
                                    ctx.font = "bold " + (10 * pixelScale) + "px 'Courier New', monospace";
                                    ctx.textAlign = "center";
                                    ctx.fillText((f.properties.label || "ESTACIÓN_CONTROL").toUpperCase(), 0, -40 * pixelScale);

                                    ctx.font = (7 * pixelScale) + "px 'Courier New'";
                                    ctx.fillStyle = mergedStyle.color || "rgba(0, 255, 255, 0.8)";
                                    ctx.fillText("STATUS: LINKED // SIGNAL: 98%", 0, 38 * pixelScale);

                                    ctx.restore();

                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(animate);
                                    else setTimeout(() => requestAnimationFrame(animate), 500);
                                };
                                animationFrameId = requestAnimationFrame(animate);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }

                        if (mergedStyle.symbolType === 'vivienda_node') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'vivienda-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;
                                    const speed = mergedStyle.animationSpeed || 1;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;

                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    else accumulatedTime = 0;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                                    const cx = canvas.width / 2;
                                    const cy = canvas.height / 2;

                                    var pulse = shouldAnimate ? (Math.sin(t / 400) + 1) / 2 : 0.5;

                                    ctx.save();
                                    ctx.translate(cx, cy + 10 * pixelScale);
                                    ctx.shadowBlur = (10 + pulse * 5) * pixelScale;
                                    ctx.shadowColor = mergedStyle.color || "rgba(0, 255, 255, 0.7)";

                                    var hw = 35 * pixelScale;
                                    var hh = 30 * pixelScale;
                                    var cut = 5 * pixelScale;

                                    ctx.fillStyle = mergedStyle.color || "#00FFFF";
                                    ctx.strokeStyle = "#00CED1";
                                    ctx.lineWidth = 1.8 * pixelScale;
                                    ctx.beginPath();
                                    ctx.moveTo(-hw / 2 + cut, -hh / 2);
                                    ctx.lineTo(hw / 2 - cut, -hh / 2);
                                    ctx.lineTo(hw / 2, -hh / 2 + cut);
                                    ctx.lineTo(hw / 2, hh / 2 - cut);
                                    ctx.lineTo(hw / 2 - cut, hh / 2);
                                    ctx.lineTo(-hw / 2 + cut, hh / 2);
                                    ctx.lineTo(-hw / 2, hh / 2 - cut);
                                    ctx.lineTo(-hw / 2, -hh / 2 + cut);
                                    ctx.closePath();
                                    ctx.fill();
                                    ctx.stroke();

                                    ctx.shadowBlur = 0;
                                    ctx.strokeStyle = "#00CED1";
                                    ctx.lineWidth = 1.5 * pixelScale;
                                    ctx.beginPath();
                                    ctx.moveTo(-hw / 2, -hh / 2);
                                    ctx.lineTo(0, -hh / 2 - 15 * pixelScale);
                                    ctx.lineTo(hw / 2, -hh / 2);
                                    ctx.stroke();

                                    var ww = 15 * pixelScale;
                                    var wh = 15 * pixelScale;
                                    ctx.fillStyle = "rgba(0, 255, 255, " + (0.2 + pulse * 0.2) + ")";
                                    ctx.strokeStyle = mergedStyle.color || "#00FFFF";
                                    ctx.lineWidth = 1 * pixelScale;
                                    ctx.fillRect(-ww / 2, -wh / 2 + 5 * pixelScale, ww, wh);
                                    ctx.strokeRect(-ww / 2, -wh / 2 + 5 * pixelScale, ww, wh);

                                    var dw = 8 * pixelScale;
                                    var dh = 18 * pixelScale;
                                    ctx.fillStyle = "rgba(0, 255, 255, 0.2)";
                                    ctx.strokeStyle = mergedStyle.color || "#00FFFF";
                                    ctx.fillRect(-dw / 2, hh / 2 - dh, dw, dh);
                                    ctx.strokeRect(-dw / 2, hh / 2 - dh, dw, dh);
                                    ctx.beginPath();
                                    ctx.moveTo(0, hh / 2 - dh);
                                    ctx.lineTo(0, hh / 2);
                                    ctx.stroke();

                                    ctx.fillStyle = "white";
                                    ctx.font = "bold " + (11 * pixelScale) + "px 'Arial', sans-serif";
                                    ctx.textAlign = "center";
                                    ctx.fillText(f.properties.label || "VIVIENDA", 0, hh / 2 + 22 * pixelScale);
                                    ctx.restore();

                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                }
                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }

                        if (mergedStyle.symbolType === 'hq_node') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'hq-node-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;
                                    const speed = mergedStyle.animationSpeed || 1;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;

                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    else accumulatedTime = 0;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                                    const cx = canvas.width / 2;
                                    const cy = canvas.height / 2;

                                    ctx.save();
                                    ctx.translate(cx, cy);

                                    const color1 = mergedStyle.color || "#00f2ff";
                                    ctx.strokeStyle = color1;
                                    ctx.lineWidth = 1 * pixelScale;

                                    if (shouldAnimate) {
                                        ctx.setLineDash([5 * pixelScale, 5 * pixelScale]);
                                        ctx.beginPath(); ctx.arc(0, 0, 45 * pixelScale, 0, Math.PI * 2); ctx.stroke();
                                        ctx.setLineDash([]);
                                    }

                                    ctx.fillStyle = "#ffffff";
                                    ctx.shadowBlur = 15 * pixelScale;
                                    ctx.shadowColor = mergedStyle.color || "#ffffff";

                                    ctx.beginPath();
                                    ctx.moveTo(0, -20 * pixelScale); ctx.lineTo(18 * pixelScale, 15 * pixelScale); ctx.lineTo(-18 * pixelScale, 15 * pixelScale);
                                    ctx.closePath();
                                    ctx.fill();

                                    ctx.shadowBlur = 0;
                                    ctx.font = "bold " + (12 * pixelScale) + "px 'Courier New'";
                                    ctx.textAlign = "center";
                                    ctx.fillText("HQ", 0, 5 * pixelScale);

                                    ctx.font = (9 * pixelScale) + "px 'Courier New'";
                                    ctx.fillText("COMMAND_CENTER", 0, 40 * pixelScale);

                                    ctx.restore();
                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                };

                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }

                        if (mergedStyle.symbolType === 'crime_hud') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'crime-hud-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;
                                    const speed = mergedStyle.animationSpeed || 1;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;

                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    else accumulatedTime = 0;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                                    const cx = canvas.width / 2;
                                    const cy = canvas.height / 2;

                                    var pulse = shouldAnimate ? Math.abs(Math.sin(t / 300)) : 0.5;
                                    var rotation = shouldAnimate ? t / 1000 : 0;
                                    var severity = f.properties.severity || 1.5;

                                    ctx.save();
                                    ctx.translate(cx, cy);
                                    ctx.shadowBlur = (15 * pulse + 5) * pixelScale;
                                    ctx.shadowColor = "rgba(255, 0, 50, 0.8)";

                                    ctx.rotate(rotation);
                                    ctx.strokeStyle = "rgba(255, 50, 50, " + (0.5 + pulse * 0.5) + ")";
                                    ctx.lineWidth = 2 * pixelScale;

                                    var r = 15 * severity * pixelScale;
                                    for (var i = 0; i < 4; i++) {
                                        ctx.rotate(Math.PI / 2);
                                        ctx.beginPath();
                                        ctx.moveTo(r * 0.5, 0);
                                        ctx.lineTo(r, 0);
                                        ctx.stroke();
                                    }

                                    ctx.rotate(-rotation);
                                    ctx.fillStyle = "rgba(255, 255, 255, " + (0.8 + pulse * 0.2) + ")";
                                    ctx.font = (12 * pixelScale) + "px 'Courier New', monospace";
                                    ctx.textAlign = "center";
                                    ctx.textBaseline = "middle";
                                    ctx.fillText("💀", 0, 0);

                                    ctx.fillStyle = "rgba(255, 50, 50, 0.9)";
                                    ctx.font = "bold " + (10 * pixelScale) + "px 'Courier New', monospace";
                                    ctx.textBaseline = "top";
                                    ctx.fillText((f.properties.type || "ALERTA").toUpperCase(), 0, r + (10 * pixelScale));

                                    ctx.restore();
                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                }
                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }

                        if (mergedStyle.symbolType === 'tree_top_view') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'tree-top-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const seed = (f.properties.id || (ll.lat + ll.lng)).toString();
                                const pseudoRandom = (offset) => {
                                    let h = 0;
                                    for (let i = 0; i < seed.length; i++) h = (h << 5) - h + seed.charCodeAt(i);
                                    const x = Math.sin(h + offset) * 10000;
                                    return x - Math.floor(x);
                                };

                                const drawOrganicCircle = (ctx, x, y, radius, segments) => {
                                    ctx.beginPath();
                                    for (let i = 0; i < segments; i++) {
                                        const angle = (i / segments) * Math.PI * 2;
                                        const rnd = pseudoRandom(i);
                                        const dist = radius * (0.8 + rnd * 0.4);
                                        const px = x + Math.cos(angle) * dist;
                                        const py = y + Math.sin(angle) * dist;
                                        if (i === 0) ctx.moveTo(px, py);
                                        else ctx.lineTo(px, py);
                                    }
                                    ctx.closePath();
                                    ctx.fill();
                                };

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;
                                    const speed = mergedStyle.animationSpeed || 1;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;

                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;
                                    const r = 12 * pixelScale;

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                                    const cx = canvas.width / 2;
                                    const cy = canvas.height / 2;

                                    ctx.save();
                                    if (shouldAnimate) {
                                        const sway = Math.sin(t / 2000) * 0.05;
                                        ctx.translate(cx, cy);
                                        ctx.rotate(sway);
                                        ctx.translate(-cx, -cy);
                                    }

                                    ctx.shadowBlur = 10 * pixelScale;
                                    ctx.shadowColor = "rgba(0, 40, 0, 0.5)";
                                    ctx.fillStyle = "rgba(20, 80, 40, 0.6)";
                                    drawOrganicCircle(ctx, cx, cy, r, 8);

                                    ctx.shadowBlur = 0;
                                    ctx.fillStyle = "rgba(40, 160, 80, 0.7)";
                                    drawOrganicCircle(ctx, cx, cy, r * 0.7, 6);

                                    ctx.fillStyle = "rgba(100, 255, 150, 0.8)";
                                    drawOrganicCircle(ctx, cx, cy, r * 0.3, 5);

                                    ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
                                    ctx.beginPath();
                                    ctx.arc(cx, cy, 1.5 * pixelScale, 0, Math.PI * 2);
                                    ctx.fill();

                                    ctx.restore();
                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                };

                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }

                        if (mergedStyle.symbolType === 'mass_removal_risk') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'mass-removal-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;
                                    const speed = mergedStyle.animationSpeed || 1;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;
                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    else accumulatedTime = 0;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                                    const cx = canvas.width / 2;
                                    const cy = canvas.height / 2;

                                    ctx.save();
                                    ctx.translate(cx, cy);

                                    var primaryColor = "#FFFF00";
                                    var dangerColor = "#000000";

                                    ctx.fillStyle = primaryColor;
                                    ctx.strokeStyle = dangerColor;
                                    ctx.lineWidth = 1.5 * pixelScale;
                                    ctx.shadowBlur = shouldAnimate ? (10 * pixelScale) : 0;
                                    ctx.shadowColor = primaryColor;

                                    ctx.beginPath();
                                    var triangleSide = 60 * pixelScale;
                                    var triangleHeight = triangleSide * Math.sqrt(3) / 2;
                                    ctx.moveTo(0, -triangleHeight / 2);
                                    ctx.lineTo(triangleSide / 2, triangleHeight / 2);
                                    ctx.lineTo(-triangleSide / 2, triangleHeight / 2);
                                    ctx.closePath();
                                    ctx.fill();
                                    ctx.stroke();

                                    ctx.shadowBlur = 0;
                                    ctx.fillStyle = dangerColor;
                                    var isize = 18 * pixelScale;

                                    const drawRock = (ox, oy, r) => {
                                        const effectivePos = shouldAnimate ? (oy + Math.sin(t / 500 + ox) * 2 * pixelScale) : oy;
                                        ctx.beginPath();
                                        ctx.arc(ox, effectivePos, r, 0, Math.PI * 2);
                                        ctx.fill();
                                    };

                                    drawRock(isize * 0.2, isize * 0.2, 3 * pixelScale);
                                    drawRock(-isize * 0.1, isize * 0.4, 2 * pixelScale);
                                    drawRock(isize * 0.4, isize * 0.5, 2.5 * pixelScale);
                                    drawRock(-isize * 0.3, -isize * 0.1, 1.8 * pixelScale);

                                    ctx.fillStyle = primaryColor;
                                    ctx.font = "bold " + (10 * pixelScale) + "px 'Courier New', monospace";
                                    ctx.textAlign = "center";
                                    ctx.fillText((f.properties.label || "REMOCIÓN EN MASA").toUpperCase(), 0, triangleHeight / 2 + 15 * pixelScale);

                                    ctx.restore();
                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                };

                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }



                        if (mergedStyle.symbolType === 'energy_node') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'energy-node-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;
                                    const speed = mergedStyle.animationSpeed || 1;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;
                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    else accumulatedTime = 0;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                                    const cx = canvas.width / 2;
                                    const cy = canvas.height / 2;

                                    ctx.save();
                                    ctx.translate(cx, cy);

                                    var pulse = shouldAnimate ? (Math.sin(t / 400) + 1) / 2 : 0.5;

                                    ctx.shadowBlur = shouldAnimate ? (15 * pixelScale * pulse) : 5 * pixelScale;
                                    ctx.shadowColor = "rgba(255, 215, 0, 0.8)";
                                    ctx.strokeStyle = "rgba(255, 215, 0, 0.9)";
                                    ctx.lineWidth = 2 * pixelScale;

                                    // Core Hexagon
                                    ctx.beginPath();
                                    for (let i = 0; i < 6; i++) {
                                        const angle = (i / 6) * Math.PI * 2 + (shouldAnimate ? t / 2000 : 0);
                                        const r = 8 * pixelScale;
                                        const x = Math.cos(angle) * r;
                                        const y = Math.sin(angle) * r;
                                        if (i === 0) ctx.moveTo(x, y);
                                        else ctx.lineTo(x, y);
                                    }
                                    ctx.closePath();
                                    ctx.stroke();

                                    // Outer rotating bits
                                    if (shouldAnimate || true) {
                                        for (let i = 0; i < 3; i++) {
                                            ctx.save();
                                            const angle = (i / 3) * Math.PI * 2 + (shouldAnimate ? -t / 1000 : 0);
                                            ctx.rotate(angle);
                                            ctx.fillStyle = "rgba(255, 255, 0, " + (0.3 + pulse * 0.4) + ")";
                                            ctx.beginPath();
                                            ctx.arc(15 * pixelScale, 0, 3 * pixelScale, 0, Math.PI * 2);
                                            ctx.fill();
                                            ctx.restore();
                                        }
                                    }

                                    ctx.restore();
                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                };

                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });

                            return marker;
                        }

                        if (mergedStyle.symbolType === 'mining_capture') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'mining-capture-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const drawMiningIcon = (ctx, x, y, size) => {
                                    ctx.strokeStyle = mergedStyle.color || "#ff8800";
                                    ctx.lineWidth = 2 * (size / 18);
                                    ctx.save();
                                    ctx.translate(x, y);
                                    for (let r of [-0.7, 0.7]) {
                                        ctx.save();
                                        ctx.rotate(r);
                                        ctx.beginPath();
                                        ctx.moveTo(-size * 0.4, 0);
                                        ctx.lineTo(size * 0.4, 0);
                                        ctx.moveTo(size * 0.3, -size * 0.3);
                                        ctx.quadraticCurveTo(size * 0.5, 0, size * 0.3, size * 0.3);
                                        ctx.stroke();
                                        ctx.restore();
                                    }
                                    ctx.restore();
                                };

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;

                                    const speed = mergedStyle.animationSpeed || 1;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;
                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    else accumulatedTime = 0;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                                    const cx = canvas.width / 2;
                                    const cy = canvas.height / 2;

                                    var drillPhase = shouldAnimate ? ((t / 500) % 1) : 0.5;

                                    ctx.save();

                                    // 1. Camera Brackets
                                    ctx.strokeStyle = "#ff8800";
                                    ctx.lineWidth = 1.5 * pixelScale;
                                    var sz = 32 * pixelScale;
                                    var c = 6 * pixelScale;

                                    ctx.beginPath();
                                    // Top-left
                                    ctx.moveTo(cx - sz, cy - sz + c); ctx.lineTo(cx - sz, cy - sz); ctx.lineTo(cx - sz + c, cy - sz);
                                    // Top-right
                                    ctx.moveTo(cx + sz - c, cy - sz); ctx.lineTo(cx + sz, cy - sz); ctx.lineTo(cx + sz, cy - sz + c);
                                    // Bottom-left
                                    ctx.moveTo(cx - sz, cy + sz - c); ctx.lineTo(cx - sz, cy + sz); ctx.lineTo(cx - sz + c, cy + sz);
                                    // Bottom-right
                                    ctx.moveTo(cx + sz - c, cy + sz); ctx.lineTo(cx + sz, cy + sz); ctx.lineTo(cx + sz, cy + sz - c);
                                    ctx.stroke();

                                    // 2. Depth Rings
                                    if (shouldAnimate) {
                                        ctx.strokeStyle = "rgba(255, 136, 0, " + (1 - drillPhase) + ")";
                                        ctx.beginPath();
                                        ctx.arc(cx, cy, Math.max(0, drillPhase * 40 * pixelScale), 0, Math.PI * 2);
                                        ctx.stroke();
                                    }

                                    // 3. Mining Icon
                                    drawMiningIcon(ctx, cx, cy, 18 * pixelScale);

                                    // 4. Status Text
                                    ctx.fillStyle = "#ff8800";
                                    ctx.font = "bold " + (9 * pixelScale) + "px 'Courier New'";
                                    ctx.textAlign = "left";
                                    ctx.fillText("DEPTH_SCAN: ACTIVE", cx + sz + 5 * pixelScale, cy);
                                    ctx.fillText("ORE_DETECTED", cx + sz + 5 * pixelScale, cy + 12 * pixelScale);

                                    ctx.restore();
                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                }
                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });

                            return marker;
                        }

                        if (mergedStyle.symbolType === 'planta') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 80 * factor;
                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'planta-icon',
                                    html: `<canvas width="${160 * factor}" height="${160 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                const draw = () => {
                                    if (!mapRef.current) return;
                                    const scale = Math.pow(2, mapRef.current.getZoom() - 15);
                                    const pixelScale = scale * factor;
                                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                                    drawPlant(ctx, canvas.width / 2, canvas.height / 2 + (15 * pixelScale), userSize, mergedStyle.color || "#00FF88", scale);
                                    if (mergedStyle.animate !== false) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                };
                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }

                        if (mergedStyle.symbolType === 'storm_cell') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            // Canvas amplio para que la lluvia que cae no se corte de inmediato
                            const dispW = 200 * factor;
                            const dispH = 260 * factor;
                            const internalW = dispW * 2;
                            const internalH = dispH * 2;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'storm-cell-icon',
                                    html: `<canvas width="${internalW}" height="${internalH}" style="width: ${dispW}px; height: ${dispH}px; pointer-events: none;"></canvas>`,
                                    iconSize: [dispW, dispH],
                                    // Ancla en el centro de la nube
                                    iconAnchor: [dispW / 2, dispH * 0.3]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                var raindrops = [];
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                function createRain(x, y, r, scale) {
                                    return {
                                        x: (Math.random() - 0.5) * r * 1.8,
                                        y: Math.random() * r * 0.5,
                                        v: (4 + Math.random() * 4) * scale,
                                        len: (1 + Math.random() * 2) * scale,
                                        alpha: 0.4 + Math.random() * 0.5
                                    };
                                }

                                const draw = (t) => {
                                    if (!mapRef.current) return;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const speed = mergedStyle.animationSpeed || 1;
                                    const dt = Math.max(0, t - lastTime);
                                    lastTime = t;
                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    const effectiveT = accumulatedTime;
                                    const scale = Math.pow(2, mapRef.current.getZoom() - 16) * factor;

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);

                                    // Centro de la nube en el canvas
                                    const cx = canvas.width / 2;
                                    const cy = canvas.height * 0.3;
                                    ctx.save();
                                    ctx.translate(cx, cy);

                                    var r = 30 * scale;

                                    // --- DIBUJAR NUBE (Multi-capa de vapor) ---
                                    for (var i = 0; i < 5; i++) {
                                        var offX = Math.sin(effectiveT / 1000 + i) * 5 * scale;
                                        var offY = Math.cos(effectiveT / 1200 + i) * 3 * scale;
                                        ctx.beginPath();
                                        ctx.fillStyle = "rgba(220, 220, 230, " + (0.15 - i * 0.02) + ")";
                                        ctx.arc(offX, offY, r + (i * 5 * scale), 0, Math.PI * 2);
                                        ctx.arc(offX + r * 0.6, offY - r * 0.2, r * 0.8, 0, Math.PI * 2);
                                        ctx.arc(offX - r * 0.6, offY - r * 0.2, r * 0.8, 0, Math.PI * 2);
                                        ctx.fill();
                                    }

                                    // --- NÚCLEO SOLIDO ---
                                    ctx.shadowBlur = 20 * scale;
                                    ctx.shadowColor = "rgba(100, 150, 255, 0.5)";
                                    ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
                                    ctx.beginPath();
                                    ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2);
                                    ctx.arc(r * 0.4, -r * 0.2, r * 0.5, 0, Math.PI * 2);
                                    ctx.arc(-r * 0.4, -r * 0.2, r * 0.5, 0, Math.PI * 2);
                                    ctx.fill();
                                    ctx.shadowBlur = 0;

                                    // --- LLUVIA ---
                                    if (shouldAnimate) {
                                        if (raindrops.length < 100) raindrops.push(createRain(0, 0, r, scale));
                                        raindrops.forEach((dr, idx) => {
                                            dr.y += dr.v * speed;
                                            if (dr.y > 120 * scale) { // Lluvia cae un poco más
                                                raindrops[idx] = createRain(0, 0, r, scale);
                                            }
                                            ctx.beginPath();
                                            ctx.strokeStyle = "rgba(100, 200, 255, " + dr.alpha + ")";
                                            ctx.lineWidth = 3.5 * scale;
                                            ctx.lineCap = "round";
                                            ctx.moveTo(dr.x, dr.y);
                                            ctx.lineTo(dr.x, dr.y + dr.len);
                                            ctx.stroke();
                                        });
                                    }

                                    // --- ETIQUETA HUD ---
                                    const label = (f.properties?.name || f.properties?.label || "STORM_CELL").toUpperCase();
                                    ctx.fillStyle = "#00f2ff";
                                    ctx.font = "bold " + (12 * scale) + "px 'Courier New'";
                                    ctx.textAlign = "center";
                                    ctx.fillText(label, 0, -r * 1.5);

                                    ctx.restore();

                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                };

                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }

                        if (mergedStyle.symbolType === 'fire_hotspot') {

                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 200 * factor;
                            var _fh_particles = [];

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'fire-hotspot-icon',
                                    html: `<canvas width="${400 * factor}" height="${400 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    // iconAnchor: el emoji se dibuja en cy = 75% del canvas
                                    // Por lo tanto el anchor debe apuntar a markerSize*0.75 desde el top
                                    iconAnchor: [markerSize / 2, markerSize * 0.75]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;

                                function _fh_newParticle() {
                                    return {
                                        x: (Math.random() - 0.5) * 4,
                                        y: 0,
                                        vx: (Math.random() - 0.5) * 0.5,
                                        vy: -(Math.random() * 1.2 + 0.4),
                                        life: Math.random() * 60 + 40
                                    };
                                }

                                const draw = (t) => {
                                    if (!mapRef.current) return;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const pixelScale = Math.min(Math.pow(2, mapRef.current.getZoom() - 15) * factor, 1.5);

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                                    const cx = canvas.width / 2;
                                    // cy al 75% del canvas → el 75% superior queda libre para partículas
                                    const cy = canvas.height * 0.75;
                                    ctx.save();
                                    ctx.translate(cx, cy);

                                    // --- Anillo de calor expansivo ---
                                    if (shouldAnimate) {
                                        var ring = (t / 1200) % 1;
                                        ctx.beginPath();
                                        ctx.strokeStyle = "rgba(255, 80, 0, " + (1 - ring) + ")";
                                        ctx.lineWidth = 2 * pixelScale;
                                        ctx.arc(0, 0, ring * 50 * pixelScale, 0, Math.PI * 2);
                                        ctx.stroke();
                                    }

                                    // --- Partículas ascendentes ---
                                    if (shouldAnimate && _fh_particles.length < 25) {
                                        _fh_particles.push(_fh_newParticle());
                                    }
                                    for (var i = _fh_particles.length - 1; i >= 0; i--) {
                                        var p = _fh_particles[i];
                                        p.x += p.vx * pixelScale;
                                        p.y += p.vy * pixelScale;
                                        p.life--;
                                        ctx.beginPath();
                                        ctx.fillStyle = "rgba(255, 150, 50, " + (p.life / 100) + ")";
                                        ctx.arc(p.x, p.y, 2 * pixelScale, 0, Math.PI * 2);
                                        ctx.fill();
                                        if (p.life <= 0) _fh_particles.splice(i, 1);
                                    }

                                    // --- Emoji 🔥 con glow pulsante ---
                                    var pulse = Math.abs(Math.sin(t / 300));
                                    ctx.shadowBlur = (20 + pulse * 20) * pixelScale;
                                    ctx.shadowColor = "rgba(255, 120, 0, 0.9)";
                                    var emojiSize = Math.round(28 * pixelScale);
                                    ctx.font = emojiSize + "px serif";
                                    ctx.textAlign = "center";
                                    ctx.textBaseline = "middle";
                                    ctx.fillText("\uD83D\uDD25", 0, 0);
                                    ctx.shadowBlur = 0;

                                    // --- Etiqueta debajo del emoji ---
                                    var label = ((f.properties && (f.properties.label || f.properties.name)) || "FOCO INCENDIO").toUpperCase();
                                    var fontSize = Math.round(10 * pixelScale);
                                    ctx.font = "bold " + fontSize + "px 'Courier New'";
                                    ctx.textBaseline = "top";
                                    var txtW = ctx.measureText(label).width;
                                    ctx.fillStyle = "rgba(180, 30, 0, 0.80)";
                                    ctx.fillRect(-txtW / 2 - 4 * pixelScale, 18 * pixelScale, txtW + 8 * pixelScale, fontSize + 4 * pixelScale);
                                    ctx.fillStyle = "#ffffff";
                                    ctx.fillText(label, 0, 19 * pixelScale);

                                    ctx.restore();

                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                };
                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }

                        if (mergedStyle.symbolType === 'heavy_cargo') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            // Canvas ancho (horizontal) porque el camión se orienta horizontalmente
                            // Display: 240×120 px — anchor en el centro exacto del dibujo
                            const dispW = 240 * factor;
                            const dispH = 120 * factor;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'heavy-cargo-icon',
                                    html: `<canvas width="${dispW * 2}" height="${dispH * 2}" style="width: ${dispW}px; height: ${dispH}px; pointer-events: none;"></canvas>`,
                                    iconSize: [dispW, dispH],
                                    // Anchor al centro exacto del canvas = punto (0,0) del dibujo
                                    iconAnchor: [dispW / 2, dispH / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;

                                const draw = () => {
                                    if (!mapRef.current) return;
                                    // pixelScale fijo para no mover el dibujo dentro del canvas al hacer zoom
                                    const s = Math.min(Math.pow(2, mapRef.current.getZoom() - 15) * factor, 1.4);

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                                    // Centrar el sistema de coordenadas en el centro del canvas
                                    const cx = canvas.width / 2;
                                    const cy = canvas.height / 2;
                                    ctx.save();
                                    ctx.translate(cx, cy);

                                    var primaryColor = mergedStyle.color || "#FF8C00"; // Naranja industrial
                                    var accentColor = "#FFD700";   // Dorado para cabina
                                    var wheelColor = "#333333";   // Gris oscuro
                                    var windowColor = "#ADD8E6";   // Azul claro

                                    // Sombra general
                                    ctx.shadowBlur = 10 * s;
                                    ctx.shadowColor = primaryColor;

                                    // 1. Área de carga (contenedor grande)
                                    var cargoW = 40 * s, cargoH = 20 * s;
                                    ctx.fillStyle = primaryColor;
                                    ctx.strokeStyle = accentColor;
                                    ctx.lineWidth = 1.5 * s;
                                    ctx.fillRect(-cargoW / 2, -cargoH / 2, cargoW, cargoH);
                                    ctx.strokeRect(-cargoW / 2, -cargoH / 2, cargoW, cargoH);

                                    // Líneas de detalle del contenedor
                                    ctx.beginPath();
                                    ctx.moveTo(-cargoW / 2 + 5 * s, -cargoH / 2);
                                    ctx.lineTo(-cargoW / 2 + 5 * s, cargoH / 2);
                                    ctx.moveTo(cargoW / 2 - 5 * s, -cargoH / 2);
                                    ctx.lineTo(cargoW / 2 - 5 * s, cargoH / 2);
                                    ctx.stroke();

                                    // 2. Cabina (conectada al frente del contenedor)
                                    var cabinW = 15 * s, cabinH = 15 * s;
                                    ctx.fillStyle = accentColor;
                                    ctx.strokeStyle = primaryColor;
                                    ctx.fillRect(cargoW / 2 - 2 * s, -cabinH / 2, cabinW, cabinH);
                                    ctx.strokeRect(cargoW / 2 - 2 * s, -cabinH / 2, cabinW, cabinH);

                                    // 3. Ventana de la cabina
                                    ctx.shadowBlur = 0;
                                    ctx.fillStyle = windowColor;
                                    ctx.fillRect(cargoW / 2 + 4 * s, -cabinH / 2 + 3 * s, 5 * s, 7 * s);

                                    // 4. Ruedas
                                    ctx.shadowBlur = 5 * s;
                                    ctx.shadowColor = "rgba(0,0,0,0.7)";
                                    ctx.fillStyle = wheelColor;
                                    var wheelR = 7 * s;

                                    // Rueda delantera (bajo la cabina)
                                    ctx.beginPath();
                                    ctx.arc(cargoW / 2 + cabinW / 2 - 5 * s, cargoH / 2 + 3 * s, wheelR, 0, Math.PI * 2);
                                    ctx.fill();

                                    // Rueda trasera (bajo el contenedor)
                                    ctx.beginPath();
                                    ctx.arc(-cargoW / 2 + 10 * s, cargoH / 2 + 3 * s, wheelR, 0, Math.PI * 2);
                                    ctx.fill();
                                    ctx.shadowBlur = 0;

                                    // 5. Etiqueta encima del contenedor
                                    var label = (f.properties && (f.properties.label || f.properties.name)) || "Camión de carga";
                                    ctx.fillStyle = "white";
                                    ctx.font = "bold " + (10 * s) + "px 'Courier New', monospace";
                                    ctx.textAlign = "center";
                                    ctx.textBaseline = "bottom";
                                    ctx.fillText(label.toUpperCase(), 0, -cargoH / 2 - 4 * s);

                                    ctx.restore();

                                    // Símbolo estático — redibujar solo si cambia el zoom
                                    animationFrameId = null;
                                };

                                draw();

                                // Redibujar al cambiar zoom (igual que el código Folium de referencia)
                                const redraw = () => { if (!animationFrameId) animationFrameId = requestAnimationFrame(() => { draw(); animationFrameId = null; }); };
                                mapRef.current.on('zoomend', redraw);
                                marker.on('remove', () => { mapRef.current && mapRef.current.off('zoomend', redraw); });
                            });
                            return marker;
                        }

                        if (mergedStyle.symbolType === 'last_seen_beacon') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            // Canvas amplio para los halos expansivos (90px radio * factor * scale)
                            const dispW = 300 * factor;
                            const dispH = 300 * factor;
                            const internalW = dispW * 2;
                            const internalH = dispH * 2;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'last-seen-beacon-icon',
                                    html: `<canvas width="${internalW}" height="${internalH}" style="width: ${dispW}px; height: ${dispH}px; pointer-events: none;"></canvas>`,
                                    iconSize: [dispW, dispH],
                                    iconAnchor: [dispW / 2, dispH / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;

                                // Helper para dibujar halos con gradiente radial
                                function drawHalo(ctx, radius, opacity, baseColor, shadowColor, lineWidth, scale, t, index) {
                                    ctx.save();

                                    // 1. Clipping y Gradiente Radial
                                    ctx.beginPath();
                                    ctx.arc(0, 0, radius, 0, Math.PI * 2);
                                    ctx.clip();

                                    const pulseFactor = (Math.sin(t / 100 + index * 20) + 1) / 2;
                                    const innerColor = baseColor + (opacity * 0.2 * (0.5 + pulseFactor)) + ")";
                                    const outerColor = baseColor + "0)";

                                    const grad = ctx.createRadialGradient(0, 0, radius * 0.1, 0, 0, radius);
                                    grad.addColorStop(0, innerColor);
                                    grad.addColorStop(1, outerColor);
                                    ctx.fillStyle = grad;
                                    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
                                    ctx.restore();

                                    // 2. Contorno
                                    ctx.save();
                                    ctx.strokeStyle = baseColor + opacity + ")";
                                    ctx.lineWidth = lineWidth * scale;
                                    ctx.shadowBlur = 15 * scale;
                                    ctx.shadowColor = shadowColor;
                                    ctx.beginPath();
                                    ctx.arc(0, 0, radius, 0, Math.PI * 2);
                                    ctx.stroke();
                                    ctx.restore();
                                }

                                const draw = (t) => {
                                    if (!mapRef.current) return;
                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const scale = Math.pow(2, mapRef.current.getZoom() - 15) * factor;

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                                    const cx = canvas.width / 2;
                                    const cy = canvas.height / 2;
                                    ctx.save();
                                    ctx.translate(cx, cy);

                                    const currentTime = shouldAnimate ? t : 0;

                                    // --- 1. HALOS DE EMISIÓN ---
                                    const p1 = (Math.sin(currentTime / 150) + 1) / 2;
                                    const p2 = (Math.sin(currentTime / 200) + 1) / 2;
                                    const p3 = (Math.sin(currentTime / 250) + 1) / 2;

                                    // Halo 1: Verde (Cercano)
                                    drawHalo(ctx, 30 * scale * (0.8 + p1 * 0.4), 0.9 - p1 * 0.5, "rgba(0, 255, 0, ", "#00FF00", 2, scale, currentTime, 0);
                                    // Halo 2: Naranja (Medio)
                                    drawHalo(ctx, 60 * scale * (0.8 + p2 * 0.4), 0.8 - p2 * 0.4, "rgba(255, 165, 0, ", "#FFA500", 3, scale, currentTime, 1);
                                    // Halo 3: Rojo (Extremo)
                                    const r3 = 90 * scale * (0.8 + p3 * 0.4);
                                    drawHalo(ctx, r3, 0.7 - p3 * 0.3, "rgba(255, 0, 0, ", "#FF0000", 4, scale, currentTime, 2);

                                    // --- 2. NÚCLEO CENTRAL CYBERPUNK ---
                                    ctx.save();
                                    const flicker = shouldAnimate ? (Math.random() > 0.9 ? 0.3 + Math.random() * 0.7 : 1) : 1;
                                    const glitch = shouldAnimate ? (Math.random() > 0.95 ? (Math.random() - 0.5) * 5 : 0) : 0;

                                    ctx.globalAlpha = flicker;
                                    ctx.shadowBlur = 10 * scale;
                                    ctx.shadowColor = "white";
                                    ctx.fillStyle = "white";
                                    ctx.beginPath();
                                    ctx.arc(glitch * scale, glitch * scale, 5 * scale, 0, Math.PI * 2);
                                    ctx.fill();
                                    ctx.globalAlpha = 1;

                                    // Líneas de escaneo rotatorias
                                    ctx.strokeStyle = "white";
                                    ctx.lineWidth = 1.5 * scale;
                                    ctx.rotate(shouldAnimate ? currentTime / 500 : 0);
                                    ctx.beginPath();
                                    ctx.moveTo(-15 * scale, 0); ctx.lineTo(15 * scale, 0);
                                    ctx.moveTo(0, -15 * scale); ctx.lineTo(0, 15 * scale);
                                    ctx.stroke();
                                    ctx.restore();

                                    // Corchetes HUD
                                    ctx.strokeStyle = "white";
                                    ctx.lineWidth = 1 * scale;
                                    const bSize = 12 * scale;
                                    const cLen = 5 * scale;
                                    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => {
                                        ctx.beginPath();
                                        ctx.moveTo(sx * bSize + (-sx * cLen), sy * bSize);
                                        ctx.lineTo(sx * bSize, sy * bSize);
                                        ctx.lineTo(sx * bSize, sy * bSize + (-sy * cLen));
                                        ctx.stroke();
                                    });

                                    // --- 3. ETIQUETA DINÁMICA ---
                                    const label = (f.properties?.name || f.properties?.label || "Ruido").toUpperCase();
                                    ctx.fillStyle = "#00FFFF";
                                    ctx.font = `bold ${12 * scale}px 'Courier New', monospace`;
                                    ctx.textAlign = "center";
                                    ctx.fillText(label, 0, -(r3 + 20 * scale));

                                    // Línea de subrayado brillante
                                    ctx.strokeStyle = `rgba(0, 255, 255, ${0.5 + p3 * 0.5})`;
                                    ctx.lineWidth = 1 * scale;
                                    ctx.beginPath();
                                    ctx.moveTo(-60 * scale, -(r3 + 18 * scale));
                                    ctx.lineTo(60 * scale, -(r3 + 18 * scale));
                                    ctx.stroke();

                                    ctx.restore();

                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                };

                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }

                        if (style.symbolType === 'pvc_cross') {


                            const userSize = style.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;
                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'pvc-cross-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;
                                    const speed = style.animationSpeed || 1;
                                    const shouldAnimate = style.animate !== false;
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;
                                    if (shouldAnimate) accumulatedTime += dt * speed;
                                    else accumulatedTime = 0;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                                    const cx = canvas.width / 2;
                                    const cy = canvas.height / 2;

                                    ctx.save();
                                    ctx.translate(cx, cy);
                                    var pulse = shouldAnimate ? (Math.sin(t / 200) + 1) / 2 : 0.5;
                                    var currentSize = pixelScale * 12 * (0.8 + pulse * 0.2);

                                    ctx.shadowBlur = shouldAnimate ? (10 * pixelScale * pulse) : 5 * pixelScale;
                                    ctx.shadowColor = 'rgba(200, 200, 200, 0.8)';
                                    ctx.strokeStyle = "#FFFFFF";
                                    ctx.lineWidth = 2 * pixelScale;
                                    ctx.beginPath();
                                    ctx.moveTo(-currentSize, 0); ctx.lineTo(currentSize, 0);
                                    ctx.moveTo(0, -currentSize); ctx.lineTo(0, currentSize);
                                    ctx.stroke();

                                    ctx.shadowBlur = shouldAnimate ? (5 * pixelScale * pulse) : 2 * pixelScale;
                                    ctx.shadowColor = 'rgba(0, 150, 255, 0.8)';
                                    ctx.beginPath();
                                    ctx.arc(0, 0, currentSize * 0.2, 0, Math.PI * 2);
                                    ctx.fill();

                                    ctx.restore();
                                    if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                    else setTimeout(() => requestAnimationFrame(draw), 500);
                                };
                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }

                        // ========================================================================
                        // MOTOR DE ANIMACIÓN GENÉRICO (Pulse, Ripple, Float, etc.)
                        // ========================================================================
                        if (mergedStyle.animate !== false && mergedStyle.animationType && mergedStyle.animationType !== 'default') {
                            const userSize = mergedStyle.radius || 12;
                            const factor = userSize / 12;
                            const markerSize = 100 * factor;

                            const marker = L.marker(ll, {
                                icon: L.divIcon({
                                    className: 'generic-animated-icon',
                                    html: `<canvas width="${200 * factor}" height="${200 * factor}" style="width: ${markerSize}px; height: ${markerSize}px; pointer-events: none;"></canvas>`,
                                    iconSize: [markerSize, markerSize],
                                    iconAnchor: [markerSize / 2, markerSize / 2]
                                })
                            });

                            marker.on('add', () => {
                                const icon = marker.getElement();
                                const canvas = icon.querySelector('canvas');
                                if (!canvas) return;
                                const ctx = canvas.getContext('2d');
                                let animationFrameId;
                                let lastTime = performance.now();
                                let accumulatedTime = 0;

                                const draw = (currentTime) => {
                                    if (!mapRef.current) return;

                                    // Lazy Animation: Culling if outside viewport
                                    const bounds = mapRef.current.getBounds().pad(0.3);
                                    if (!bounds.contains(ll)) {
                                        animationFrameId = requestAnimationFrame(draw);
                                        return;
                                    }

                                    const speed = mergedStyle.animationSpeed || 1;
                                    const density = getSymbolDensity(mergedStyle, 1);
                                    const dt = Math.max(0, currentTime - lastTime);
                                    lastTime = currentTime;
                                    accumulatedTime += dt * speed;
                                    const t = accumulatedTime;

                                    const currentZoom = mapRef.current.getZoom();
                                    const baseScale = Math.pow(2, currentZoom - 15);
                                    const pixelScale = baseScale * factor;

                                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                                    const cx = canvas.width / 2;
                                    const cy = canvas.height / 2;

                                    ctx.save();
                                    ctx.translate(cx, cy);

                                    // Efectos de Transformación (Float / Rotate)
                                    if (mergedStyle.animationType === 'float') {
                                        ctx.translate(0, Math.sin(t / 400) * 15 * pixelScale * density);
                                    } else if (mergedStyle.animationType === 'rotate') {
                                        ctx.rotate(t / (1000 / density));
                                    }

                                    // Efectos de Brillo Posterior
                                    if (mergedStyle.animationType === 'glow_pulse') {
                                        const glow = (Math.sin(t / 300) + 1) / 2;
                                        ctx.shadowBlur = (15 + glow * 25) * pixelScale * density;
                                        ctx.shadowColor = mergedStyle.color || "#00f2ff";
                                    }

                                    // Dibujar Simbología Base (Círculo Estándar)
                                    ctx.fillStyle = selected ? '#06b6d4' : (mergedStyle.color || "#00f2ff");
                                    ctx.strokeStyle = "#ffffff";
                                    ctx.lineWidth = 2 * pixelScale;
                                    ctx.beginPath();
                                    ctx.arc(0, 0, (mergedStyle.radius || 12) * pixelScale, 0, Math.PI * 2);
                                    ctx.fill();
                                    ctx.stroke();
                                    ctx.shadowBlur = 0; // Reset after base drawing

                                    // Efectos de Aura (Pulse / Ripple)
                                    if (mergedStyle.animationType === 'pulse') {
                                        const pulse = (Math.sin(t / 400) + 1) / 2;
                                        const auraSize = (mergedStyle.radius || 12) * 2.5 * pixelScale * (0.8 + pulse * 0.4 * density);
                                        ctx.beginPath();
                                        ctx.arc(0, 0, auraSize, 0, Math.PI * 2);
                                        ctx.strokeStyle = mergedStyle.color || "#00f2ff";
                                        ctx.globalAlpha = (1 - pulse) * 0.6 * density;
                                        ctx.lineWidth = 1.5 * pixelScale;
                                        ctx.stroke();
                                    } else if (mergedStyle.animationType === 'ripple') {
                                        const ringCount = Math.max(1, Math.round(2 * density));
                                        for (let i = 0; i < ringCount; i++) {
                                            const rippleT = (t / (1000 + i * 350)) % 1;
                                            const rippleSize = Math.max(0, rippleT * 60 * pixelScale * density);
                                            ctx.beginPath();
                                            ctx.arc(0, 0, rippleSize, 0, Math.PI * 2);
                                            ctx.strokeStyle = mergedStyle.color || "#00f2ff";
                                            ctx.lineWidth = 1 * pixelScale;
                                            ctx.globalAlpha = (1 - rippleT) * density;
                                            ctx.stroke();
                                        }
                                    }

                                    ctx.restore();

                                    // Renderizar Etiqueta si existe id o label
                                    if (f.properties.id || f.properties.label) {
                                        ctx.fillStyle = "white";
                                        ctx.font = `bold ${Math.round(10 * pixelScale)}px Arial`;
                                        ctx.textAlign = "center";
                                        ctx.fillText(f.properties.id || f.properties.label, cx, cy + (mergedStyle.radius || 12) * 2 * pixelScale + 10);
                                    }

                                    animationFrameId = requestAnimationFrame(draw);
                                };
                                animationFrameId = requestAnimationFrame(draw);
                                marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                            });
                            return marker;
                        }

                        return L.circleMarker(ll, {
                            radius: selected ? (mergedStyle.radius || 12) + 2 : (mergedStyle.radius || 12),
                            fillColor: selected ? '#06b6d4' : mergedStyle.color,
                            color: selected ? '#a5f3fc' : '#fff',
                            weight: selected ? 2 : 1,
                            fillOpacity: selected ? 1 : mergedStyle.opacity
                        });
                    },
                    onEachFeature: (f, l) => {
                        l.on('click', (evt) => {
                            if (onVectorMapEvent) {
                                onVectorMapEvent({
                                    type: 'feature-click',
                                    toolId: vectorToolId,
                                    layerId: layer.id,
                                    featureId: f.properties?.__fid,
                                    feature: f,
                                    latlng: evt.latlng
                                });
                            }
                        });
                        l.bindPopup(`<b>${layer.name}</b><br/>${Object.entries(f.properties).slice(0, 5).map(([k, v]) => `<b>${k}:</b> ${v}`).join('<br/>')}`);
                    }
                }).addTo(currentLayerGroup);

                // ========================================================================
                // MOTOR DE ANIMACIÓN VECTORIAL GENÉRICO (Líneas y Polígonos)
                // ========================================================================
                if (style.animate !== false && (style.geometryType === 'line' || style.geometryType === 'polygon')) {
                    let lastT = 0;
                    let offset = 0;
                    const animateVector = (t) => {
                        if (!mapRef.current || !layersRef.current.gisGroup.hasLayer(geoJsonLayer)) {
                            cancelAnimationFrame(geoJsonLayer._animId);
                            return;
                        }

                        const dt = t - lastT;
                        lastT = t;
                        const speed = style.animationSpeed || 1;
                        const density = getSymbolDensity(style, 1);

                        // Dash Animation para Líneas
                        if (style.geometryType === 'line') {
                            offset = (offset - (0.05 * dt * speed)) % 100;
                        }

                        geoJsonLayer.eachLayer(l => {
                            // Optimización: Solo animar si la entidad está en pantalla
                            const bounds = mapRef.current.getBounds().pad(0.2);
                            const isVisible = l.getBounds ? bounds.intersects(l.getBounds()) : true;
                            if (!isVisible) return;

                            if (l.setStyle) {
                                const updates = {};
                                const pulse = (Math.sin(t / 400) + 1) / 2;

                                // Efectos de Pulso / Glow Pulse
                                if (style.animationType === 'pulse' || style.animationType === 'glow_pulse') {
                                    if (style.geometryType === 'polygon') {
                                        updates.fillOpacity = (style.fillOpacity || 0.4) * (0.6 + pulse * 0.4 * density);
                                    }
                                    updates.opacity = (style.opacity || 1) * (0.8 + pulse * 0.2 * density);
                                    updates.weight = (style.weight || 2) * (1 + pulse * 0.2 * density);
                                }

                                // Efecto Ripple para Vectores (Expansión de ancho y desvanecimiento)
                                if (style.animationType === 'ripple') {
                                    const ripple = (t / 1000) % 1;
                                    updates.weight = (style.weight || 2) * (1 + ripple * 2 * density);
                                    updates.opacity = (style.opacity || 1) * (1 - ripple * density);
                                    if (style.geometryType === 'polygon') {
                                        updates.fillOpacity = (style.fillOpacity || 0.4) * (1 - ripple * density);
                                    }
                                }

                                // Dash Offset para líneas con patrón
                                if (l.options.dashArray) {
                                    updates.dashOffset = offset.toString();
                                }

                                if (Object.keys(updates).length > 0) l.setStyle(updates);
                            }
                        });
                        geoJsonLayer._animId = requestAnimationFrame(animateVector);
                    };
                    geoJsonLayer._animId = requestAnimationFrame(animateVector);
                }

                // Capa de Decoración para Carreteras (Garantiza visibilidad sobre la base)
                if (style.symbolType === 'road_line') {
                    const roadFeatures = layer.geojsonData.features.filter(f => (f.properties.customStyle?.symbolType || style.symbolType) === 'road_line');
                    const dashLayer = L.geoJSON({ ...layer.geojsonData, features: roadFeatures }, {
                        style: (f) => {
                            const customStyle = f?.properties?.customStyle || {};
                            const mergedStyle = { ...style, ...customStyle };
                            return {
                                color: '#ffffff',
                                weight: 2,
                                opacity: 1,
                                dashArray: '10, 15',
                                interactive: false
                            };
                        }
                    }).addTo(currentLayerGroup);

                    // Animación de la capa de guiones
                    let offset = 0;
                    let lastT = 0;
                    const animateDashes = (t) => {
                        if (!mapRef.current || !layersRef.current.gisGroup.hasLayer(dashLayer)) return;

                        const dt = t - lastT;
                        lastT = t;

                        // Use layer style as default for animation
                        if (style.animate !== false) {
                            const speed = style.animationSpeed || 1;
                            offset = (offset - (0.05 * dt * speed)) % 25;
                            dashLayer.eachLayer(l => {
                                if (l.setStyle) l.setStyle({ dashOffset: offset.toString() });
                            });
                        }
                        dashLayer._roadAnimId = requestAnimationFrame(animateDashes);
                    };
                    dashLayer._roadAnimId = requestAnimationFrame(animateDashes);
                }

                // Capa de Flujo de Camiones (Truck Flow) - v2 Improved
                if (style.symbolType === 'truck_flow') {
                    const colors = ["#8A2BE2", "#FFFFFF", "#FFFF00"];
                    const trucks = [];
                    const features = layer.geojsonData.features || [];

                    // Distribución de camiones entre todas las líneas de la capa
                    features.forEach((feature, fIdx) => {
                        // Skip features that have overridden their symbolType to something else
                        const featureStyle = { ...style, ...(feature.properties?.customStyle || {}) };
                        const currentSymbolType = featureStyle.symbolType || style.symbolType;
                        if (currentSymbolType !== 'truck_flow') return;

                        const coords = feature.geometry?.coordinates;
                        if (!coords || coords.length < 2) return;

                        const density = getSymbolDensity(featureStyle, 1);
                        const numTrucksForLine = Math.max(1, Math.round(5 * density));
                        for (let i = 0; i < numTrucksForLine; i++) {
                            trucks.push({
                                featureIdx: fIdx,
                                lane_offset_factor: i % 2 === 0 ? 1 : -1,
                                progress: Math.random(),
                                speed: 0.0008 + Math.random() * 0.0015,
                                color: colors[Math.floor(Math.random() * colors.length)],
                                history: []
                            });
                        }
                    });

                    const ColorLuminance = (hex, lum) => {
                        hex = String(hex).replace(/[^0-9a-f]/gi, '');
                        if (hex.length < 6) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
                        lum = lum || 0;
                        let rgb = "#", c, i;
                        for (i = 0; i < 3; i++) {
                            c = parseInt(hex.substr(i * 2, 2), 16);
                            c = Math.round(Math.min(Math.max(0, c + (c * lum)), 255)).toString(16);
                            rgb += ("00" + c).substr(c.length);
                        }
                        return rgb;
                    };

                    const TruckCanvasLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-truck-layer');
                            this._ctx = this._container.getContext('2d');
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._sync, this);
                            this._sync();
                            this._startAnimation();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._sync, this);
                            cancelAnimationFrame(this._animId);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _startAnimation: function () {
                            const loop = (t) => {
                                this._draw(t);
                                this._animId = requestAnimationFrame(loop);
                            };
                            this._animId = requestAnimationFrame(loop);
                        },
                        _draw: function (t) {
                            const ctx = this._ctx;
                            const map = this._map;
                            if (!ctx || !map) return;

                            ctx.clearRect(0, 0, this._container.width, this._container.height);
                            const topLeft = map.containerPointToLayerPoint([0, 0]);
                            const currentZoom = map.getZoom();

                            trucks.forEach(truck => {
                                const feature = features[truck.featureIdx];
                                if (!feature) return;

                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };

                                const scale = Math.pow(2, currentZoom - 17) * (mergedStyle.weight / 10 || 1);
                                const shouldAnimate = mergedStyle.animate !== false;
                                const speedFactor = mergedStyle.animationSpeed || 1;

                                const coords = feature.geometry.coordinates;
                                const pixels = coords.map(c => map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                if (shouldAnimate) {
                                    truck.progress += truck.speed * speedFactor;
                                }

                                const pt = getPointOnLine(pixels, truck.progress);
                                if (!pt) return;

                                const laneWidth = 10 * scale;
                                const curX = pt.x + pt.nx * (truck.lane_offset_factor * laneWidth);
                                const curY = pt.y + pt.ny * (truck.lane_offset_factor * laneWidth);

                                if (truck.history.length > 0) {
                                    const last = truck.history[truck.history.length - 1];
                                    const dist = Math.sqrt(Math.pow(curX - last.x, 2) + Math.pow(curY - last.y, 2));
                                    if (dist > 100 * scale) truck.history = [];
                                }
                                if (shouldAnimate) {
                                    truck.history.push({ x: curX, y: curY });
                                    if (truck.history.length > 20) truck.history.shift();
                                }

                                if (truck.history.length > 1) {
                                    ctx.beginPath();
                                    ctx.lineWidth = 2 * scale;
                                    ctx.lineCap = "round";
                                    const truckColor = mergedStyle.color || truck.color;
                                    const r = parseInt(truckColor.slice(1, 3), 16), g = parseInt(truckColor.slice(3, 5), 16), b = parseInt(truckColor.slice(5, 7), 16);
                                    ctx.strokeStyle = `rgba(${r},${g},${b},0.3)`;
                                    ctx.moveTo(truck.history[0].x, truck.history[0].y);
                                    for (let j = 1; j < truck.history.length; j++) ctx.lineTo(truck.history[j].x, truck.history[j].y);
                                    ctx.stroke();
                                }

                                ctx.save();
                                ctx.translate(curX, curY);
                                ctx.rotate(pt.angle);
                                const pulse = shouldAnimate ? Math.abs(Math.sin(t / 200)) : 0.5;
                                const truckColor = mergedStyle.color || truck.color;
                                const r = parseInt(truckColor.slice(1, 3), 16), g = parseInt(truckColor.slice(3, 5), 16), b = parseInt(truckColor.slice(5, 7), 16);
                                ctx.fillStyle = `rgba(${r},${g},${b},${0.1 + pulse * 0.2})`;
                                ctx.beginPath();
                                ctx.moveTo(8 * scale, 0);
                                ctx.lineTo(25 * scale, -8 * scale);
                                ctx.lineTo(25 * scale, 8 * scale);
                                ctx.closePath();
                                ctx.fill();

                                ctx.fillStyle = truckColor;
                                ctx.shadowBlur = 4 * scale;
                                ctx.shadowColor = truckColor;
                                ctx.fillRect(-6 * scale, -4 * scale, 12 * scale, 8 * scale);
                                ctx.fillStyle = ColorLuminance(truckColor, -0.3);
                                ctx.fillRect(3 * scale, -3 * scale, 4 * scale, 6 * scale);
                                ctx.restore();
                            });
                        }
                    });

                    new TruckCanvasLayer().addTo(currentLayerGroup);
                }

                // Capa de Postes y Luces (Street Lights)
                if (style.symbolType === 'street_lights') {
                    const features = layer.geojsonData.features || [];

                    const StreetLightsLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-lights-layer');
                            this._ctx = this._container.getContext('2d');
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._sync, this);
                            this._sync();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._sync, this);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                            this._draw();
                        },
                        _draw: function () {
                            const ctx = this._ctx;
                            const map = this._map;
                            if (!ctx || !map) return;

                            ctx.clearRect(0, 0, this._container.width, this._container.height);
                            const topLeft = map.containerPointToLayerPoint([0, 0]);
                            const currentZoom = map.getZoom();

                            features.forEach(feature => {
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };
                                if (mergedStyle.symbolType !== 'street_lights') return;

                                const coords = feature.geometry?.coordinates;
                                if (!coords || coords.length < 2) return;

                                const scale = Math.pow(2, currentZoom - 18);
                                const visualScale = (mergedStyle.weight / 10 || 1);

                                const pixels = coords.map(c => map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                // 1. Dibujar la línea sutil de la calle
                                ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
                                ctx.lineWidth = 10 * scale * visualScale;
                                ctx.lineCap = "round";
                                ctx.beginPath();
                                pixels.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
                                ctx.stroke();

                                // 2. Colocar postes
                                for (let i = 0; i < pixels.length - 1; i++) {
                                    const p1 = pixels[i];
                                    const p2 = pixels[i + 1];
                                    const dx = p2.x - p1.x;
                                    const dy = p2.y - p1.y;
                                    const dist = Math.sqrt(dx * dx + dy * dy);

                                    const poleDistance = mergedStyle.poleDistance || 100;
                                    const step = poleDistance * scale;
                                    if (step <= 0) continue;

                                    for (let d = 0; d < dist; d += step) {
                                        const ratio = d / dist;
                                        const lx = p1.x + dx * ratio;
                                        const ly = p1.y + dy * ratio;

                                        // Halo de Luz
                                        const gardenRadius = 40 * scale * visualScale;
                                        if (gardenRadius > 0.5) {
                                            const gradient = ctx.createRadialGradient(lx, ly, 0, lx, ly, gardenRadius);
                                            gradient.addColorStop(0, "rgba(255, 204, 0, 0.4)");
                                            gradient.addColorStop(1, "rgba(255, 204, 0, 0)");
                                            ctx.fillStyle = gradient;
                                            ctx.beginPath();
                                            ctx.arc(lx, ly, gardenRadius, 0, Math.PI * 2);
                                            ctx.fill();
                                        }

                                        // Poste
                                        ctx.fillStyle = "#333";
                                        const poleSize = 2 * scale * visualScale;
                                        ctx.fillRect(lx - poleSize / 2, ly - poleSize / 2, poleSize, poleSize);

                                        // Lámpara
                                        ctx.fillStyle = "#fff";
                                        ctx.shadowBlur = 10 * scale * visualScale;
                                        ctx.shadowColor = "#ffcc00";
                                        ctx.beginPath();
                                        ctx.arc(lx, ly, 1.5 * scale * visualScale, 0, Math.PI * 2);
                                        ctx.fill();
                                        ctx.shadowBlur = 0;
                                    }
                                }
                            });
                        }
                    });

                    new StreetLightsLayer().addTo(currentLayerGroup);
                }

                // Capa de Flujo de Personas (Line People)
                if (style.symbolType === 'line_people') {
                    const colors = ["#00f2ff", "#ff009d", "#00ff00", "#ffff00", "#ff6600", "#bc13fe"];
                    const people = [];
                    const features = layer.geojsonData.features || [];

                    features.forEach((feature, fIdx) => {
                        const featureStyle = { ...style, ...(feature.properties?.customStyle || {}) };
                        const currentSymbolType = featureStyle.symbolType || style.symbolType;
                        if (currentSymbolType !== 'line_people') return;

                        const coords = feature.geometry?.coordinates;
                        if (!coords || coords.length < 2) return;

                        const density = getSymbolDensity(featureStyle, 1);
                        const numPeopleForLine = Math.max(1, Math.round(20 * density));
                        for (let i = 0; i < numPeopleForLine; i++) {
                            people.push({
                                featureIdx: fIdx,
                                progress: Math.random(),
                                speed: 0.0001 + Math.random() * 0.0004,
                                color: colors[Math.floor(Math.random() * colors.length)],
                                offset: (Math.random() - 0.5) * 8,
                                direction: Math.random() > 0.5 ? 1 : -1
                            });
                        }
                    });

                    const LinePeopleLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-people-layer');
                            this._ctx = this._container.getContext('2d');
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._sync, this);
                            this._sync();
                            this._startAnimation();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._sync, this);
                            cancelAnimationFrame(this._animId);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _startAnimation: function () {
                            const animate = (t) => {
                                this._draw(t);
                                this._animId = requestAnimationFrame(animate);
                            };
                            this._animId = requestAnimationFrame(animate);
                        },
                        _draw: function (t) {
                            const ctx = this._ctx;
                            if (!ctx || !this._map) return;

                            ctx.clearRect(0, 0, this._container.width, this._container.height);
                            const scale = Math.pow(2, this._map.getZoom() - 17);
                            const visualScale = (style.weight / 10 || 1);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            const shouldAnimate = style.animate !== false;
                            const speedFactor = style.animationSpeed || 1;

                            people.forEach(person => {
                                const feature = features[person.featureIdx];
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };

                                const scale = Math.pow(2, this._map.getZoom() - 17);
                                const visualScale = (mergedStyle.weight / 10 || 1);
                                const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                                const shouldAnimate = mergedStyle.animate !== false;
                                const speedFactor = mergedStyle.animationSpeed || 1;

                                const coords = feature.geometry.coordinates;
                                const pixels = coords.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                if (shouldAnimate) {
                                    person.progress += person.speed * person.direction * speedFactor;
                                    if (person.direction === 1 && person.progress > 1) {
                                        person.direction = -1;
                                        person.progress = 1;
                                    } else if (person.direction === -1 && person.progress < 0) {
                                        person.direction = 1;
                                        person.progress = 0;
                                    }
                                }

                                const pt = getPointOnLine(pixels, person.progress);
                                if (!pt) return;

                                let curX = pt.x + pt.nx * (person.offset * scale * visualScale);
                                let curY = pt.y + pt.ny * (person.offset * scale * visualScale);

                                const walkCycle = shouldAnimate ? (t / 150 + person.progress * 10) : (person.progress * 10);
                                const swaying = Math.cos(walkCycle * 0.5) * 1 * scale * visualScale;
                                curX += swaying;

                                const personColor = mergedStyle.color || person.color;
                                ctx.shadowBlur = 5 * scale * visualScale;
                                ctx.shadowColor = personColor;
                                ctx.strokeStyle = personColor;
                                ctx.lineWidth = 3 * scale * visualScale;

                                const opacityPulse = !shouldAnimate ? 0.9 : (Math.sin(t / 200 + person.progress * 5) * 0.1) + 0.9;
                                ctx.globalAlpha = opacityPulse;

                                const figureHeight = 6 * scale * visualScale;
                                ctx.beginPath();
                                ctx.moveTo(curX, curY - figureHeight / 2);
                                ctx.lineTo(curX, curY + figureHeight / 2);
                                ctx.stroke();

                                ctx.shadowBlur = 0;
                                ctx.globalAlpha = 1.0;
                            });
                        }
                    });

                    new LinePeopleLayer().addTo(currentLayerGroup);
                }

                // Capa de Cultivo de Plantas (Plant Grid)
                if (style.symbolType === 'cultivo_planta') {
                    const plantFeatures = layer.geojsonData.features || [];

                    const CultivoPlantaLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-plants-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0;
                            this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._sync();
                            this._draw();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () {
                            this._sync();
                            this._draw();
                        },
                        _draw: function () {
                            const canvas = this._container;
                            const ctx = canvas.getContext('2d');
                            if (!ctx || !this._map) return;
                            ctx.clearRect(0, 0, canvas.width, canvas.height);

                            const scale = Math.pow(2, this._map.getZoom() - 15);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            const color = style.color || "#00FF88";

                            plantFeatures.forEach(feature => {
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };
                                if (mergedStyle.symbolType !== 'cultivo_planta') return;

                                if (feature.geometry.type !== 'Polygon' && feature.geometry.type !== 'MultiPolygon') return;

                                const coords = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
                                const plantColor = mergedStyle.color || "#00FF88";

                                coords.forEach(polyCoords => {
                                    const ring = polyCoords[0];
                                    if (!ring || ring.length < 3) return;

                                    // Clipping to polygon
                                    ctx.save();
                                    ctx.beginPath();
                                    const path = ring.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));
                                    ctx.moveTo(path[0].x, path[0].y);
                                    for (let i = 1; i < path.length; i++) ctx.lineTo(path[i].x, path[i].y);
                                    ctx.closePath();
                                    ctx.clip();

                                    // Grid generation (Ordered 15x15 grid)
                                    let lats = ring.map(c => c[1]), lons = ring.map(c => c[0]);
                                    let minLat = Math.min(...lats), maxLat = Math.max(...lats);
                                    let minLon = Math.min(...lons), maxLon = Math.max(...lons);

                                    const numPlantsPerSide = 15;
                                    const latStep = (maxLat - minLat) / numPlantsPerSide;
                                    const lonStep = (maxLon - minLon) / numPlantsPerSide;

                                    for (let i = 0; i < numPlantsPerSide; i++) {
                                        for (let j = 0; j < numPlantsPerSide; j++) {
                                            const lat = minLat + (i + 0.5) * latStep;
                                            const lon = minLon + (j + 0.5) * lonStep;
                                            const pt = turf.point([lon, lat]);
                                            if (turf.booleanPointInPolygon(pt, feature)) {
                                                const pos = this._map.latLngToLayerPoint([lat, lon]).subtract(topLeft);
                                                drawPlant(ctx, pos.x, pos.y, 10, "#00FF88", scale);
                                            }
                                        }
                                    }
                                    ctx.restore();
                                });
                            });
                        }
                    });

                    new CultivoPlantaLayer().addTo(currentLayerGroup);
                }

                // Capa de Polígono Técnico (Grid Rojo)
                if (style.symbolType === 'black_polygon_red_lines') {
                    const polyFeatures = layer.geojsonData.features || [];
                    const BlackPolygonRedLinesLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-blackred-poly-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0;
                            this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            this._container.style.zIndex = 600;
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._sync();
                            this._draw(); // Only draw when moved or zoomed
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () {
                            this._sync();
                            this._draw();
                        },
                        _draw: function () {
                            const ctx = this._container.getContext('2d');
                            if (!ctx || !this._map) return;
                            ctx.clearRect(0, 0, this._container.width, this._container.height);

                            const scale = Math.pow(2, this._map.getZoom() - 15);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);

                            polyFeatures.forEach(feature => {
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };
                                if (mergedStyle.symbolType !== 'black_polygon_red_lines') return;
                                if (feature.geometry.type !== 'Polygon' && feature.geometry.type !== 'MultiPolygon') return;

                                const coords = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;

                                coords.forEach(polyCoords => {
                                    const ring = polyCoords[0];
                                    if (!ring || ring.length < 3) return;
                                    const pts = ring.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                    ctx.save();
                                    ctx.beginPath();
                                    ctx.moveTo(pts[0].x, pts[0].y);
                                    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                                    ctx.closePath();
                                    ctx.clip(); // Limitar el dibujo al polígono

                                    // Fondo negro del polígono
                                    ctx.fillStyle = "rgba(0, 0, 0, 0.8)";
                                    ctx.fill();

                                    // Dibujar líneas rojas (simulando una cuadrícula o patrón interno)
                                    ctx.strokeStyle = "rgba(255, 0, 0, 0.7)"; // Rojo con opacidad
                                    ctx.lineWidth = 1.5 * scale;
                                    ctx.setLineDash([5 * scale, 5 * scale]); // Líneas discontinuas para un efecto más técnico

                                    // Dibujar líneas horizontales
                                    var minX = Math.min(...pts.map(p => p.x));
                                    var maxX = Math.max(...pts.map(p => p.x));
                                    var minY = Math.min(...pts.map(p => p.y));
                                    var maxY = Math.max(...pts.map(p => p.y));

                                    var lineSpacing = 20 * scale;

                                    for (var y = minY; y < maxY; y += lineSpacing) {
                                        ctx.beginPath();
                                        ctx.moveTo(minX, y);
                                        ctx.lineTo(maxX, y);
                                        ctx.stroke();
                                    }

                                    // Dibujar líneas verticales
                                    for (var x = minX; x < maxX; x += lineSpacing) {
                                        ctx.beginPath();
                                        ctx.moveTo(x, minY);
                                        ctx.lineTo(x, maxY);
                                        ctx.stroke();
                                    }

                                    ctx.setLineDash([]); // Resetear el patrón de línea
                                    ctx.restore(); // Restaurar el contexto (remover el clipping)

                                    // Borde exterior del polígono en rojo sólido y brillante
                                    ctx.beginPath();
                                    ctx.moveTo(pts[0].x, pts[0].y);
                                    for (var i = 1; i < pts.length; i++) { ctx.lineTo(pts[i].x, pts[i].y); }
                                    ctx.closePath();
                                    ctx.strokeStyle = "#FF0000"; // Rojo brillante
                                    ctx.lineWidth = 3 * scale;
                                    ctx.shadowBlur = 10 * scale;
                                    ctx.shadowColor = "#FF0000";
                                    ctx.stroke();
                                    ctx.shadowBlur = 0; // Resetear sombra
                                });
                            });
                        }
                    });

                    new BlackPolygonRedLinesLayer().addTo(currentLayerGroup);
                }

                // Capa de Polígono Cyberpunk (Glow)
                if (style.symbolType === 'cyber_polygon') {
                    const polyFeatures = layer.geojsonData.features || [];

                    const WhiteBrickPolyLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-cyberpoly-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0;
                            this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            this._container.style.zIndex = 600;
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._syncAndRedraw();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () {
                            this._sync();
                            this._draw();
                        },
                        _draw: function () {
                            const ctx = this._container.getContext('2d');
                            if (!ctx || !this._map) return;
                            
                            ctx.clearRect(0, 0, this._container.width, this._container.height);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);

                            polyFeatures.forEach(feature => {
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };
                                if (mergedStyle.symbolType !== 'cyber_polygon') return;
                                if (feature.geometry.type !== 'Polygon' && feature.geometry.type !== 'MultiPolygon') return;

                                // Modificador de grosor dinámico interactuando con la escala original de Folium
                                const scale = Math.pow(2, this._map.getZoom() - 15) * ((mergedStyle.weight || 5) / 5);
                                const userColorValue = mergedStyle.color || "#ffffff";
                                const rgb = hexToRgb(userColorValue) || { r: 255, g: 255, b: 255 };

                                const coords = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;

                                coords.forEach(polyCoords => {
                                    const ring = polyCoords[0];
                                    if (!ring || ring.length < 3) return;
                                    const pts = ring.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                    // Calcular BBOX local en píxeles para optimizar brutalmente el bucle de la grilla 
                                    // de ladrillos (evitando redibujar todo el map viewport en cada feature).
                                    let minX = pts[0].x, maxX = pts[0].x;
                                    let minY = pts[0].y, maxY = pts[0].y;
                                    for (let i = 1; i < pts.length; i++) {
                                        minX = Math.min(minX, pts[i].x);
                                        maxX = Math.max(maxX, pts[i].x);
                                        minY = Math.min(minY, pts[i].y);
                                        maxY = Math.max(maxY, pts[i].y);
                                    }

                                    ctx.save();
                                    
                                    // Clipping al polígono
                                    ctx.beginPath();
                                    ctx.moveTo(pts[0].x, pts[0].y);
                                    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                                    ctx.clip();

                                    // Fondo oscuro base 
                                    ctx.fillStyle = "#050505";
                                    ctx.fill();

                                    // Parámetros de los ladrillos idénticos al Folium original
                                    const brickWidth = 45 * scale;
                                    const brickHeight = 22 * scale;
                                    const mortar = 3 * scale;

                                    const rowHeight = brickHeight + mortar;
                                    const colWidth = brickWidth + mortar;

                                    // Alineación global de la textura estática en su cuadrante BBOX
                                    // Así si hay 2 polígonos colindantes, los ladrillos encajan a la perfección.
                                    const startY = minY - (Math.abs(minY % rowHeight) || 0) - rowHeight;
                                    const startX = minX - (Math.abs(minX % colWidth) || 0) - colWidth;

                                    for (let y = startY; y < maxY + rowHeight; y += rowHeight) {
                                        const isOddRow = Math.round(y / rowHeight) % 2 !== 0;
                                        const offset = isOddRow ? brickWidth / 2 : 0;

                                        for (let x = startX; x < maxX + colWidth; x += colWidth) {
                                            const px = x + offset;

                                            ctx.save();
                                            ctx.shadowBlur = 8 * scale;
                                            ctx.shadowColor = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.5)`;
                                            ctx.strokeStyle = userColorValue;
                                            ctx.lineWidth = 1.2 * scale;

                                            // Dibujar borde del ladrillo
                                            ctx.strokeRect(px + scale, y + scale, brickWidth - 2 * scale, brickHeight - 2 * scale);

                                            // Relleno tenue del ladrillo
                                            ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.05)`;
                                            ctx.fillRect(px + scale, y + scale, brickWidth - 2 * scale, brickHeight - 2 * scale);
                                            ctx.restore();
                                        }
                                    }

                                    ctx.restore();

                                    // Borde exterior del polígono en sólido
                                    ctx.strokeStyle = userColorValue;
                                    ctx.lineWidth = 2 * scale;
                                    ctx.shadowBlur = 12 * scale;
                                    ctx.shadowColor = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.8)`;
                                    ctx.beginPath();
                                    ctx.moveTo(pts[0].x, pts[0].y);
                                    for(let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                                    ctx.closePath();
                                    ctx.stroke();
                                    ctx.shadowBlur = 0; // cleanup clear the shadow
                                });
                            });
                        }
                    });

                    new WhiteBrickPolyLayer().addTo(currentLayerGroup);
                }

                // Capa de Mar Profundo (Ocean Depth)
                if (style.symbolType === 'ocean_depth') {
                    const oceanFeatures = layer.geojsonData.features || [];
                    const OceanDepthLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-oceandepth-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0;
                            this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            this._container.style.zIndex = 500;
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._sync();
                            this._startAnimation();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                            cancelAnimationFrame(this._animId);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () {
                            this._sync();
                            this._draw(performance.now());
                        },
                        _startAnimation: function () {
                            const loop = (t) => {
                                this._draw(t);
                                this._animId = requestAnimationFrame(loop);
                            };
                            this._animId = requestAnimationFrame(loop);
                        },
                        _draw: function (t) {
                            const ctx = this._container.getContext('2d');
                            if (!ctx || !this._map) return;
                            ctx.clearRect(0, 0, this._container.width, this._container.height);

                            const scale = Math.pow(2, this._map.getZoom() - 15);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);

                            oceanFeatures.forEach(feature => {
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };
                                if (mergedStyle.symbolType !== 'ocean_depth') return;
                                if (feature.geometry.type !== 'Polygon' && feature.geometry.type !== 'MultiPolygon') return;

                                const coords = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;

                                coords.forEach(polyCoords => {
                                    const ring = polyCoords[0];
                                    if (!ring || ring.length < 3) return;
                                    const pts = ring.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                    ctx.save();
                                    ctx.beginPath();
                                    ctx.moveTo(pts[0].x, pts[0].y);
                                    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                                    ctx.closePath();
                                    ctx.clip();

                                    // Calcular el centroide
                                    const centerX = pts.reduce((sum, p) => sum + p.x, 0) / pts.length;
                                    const centerY = pts.reduce((sum, p) => sum + p.y, 0) / pts.length;

                                    // Determinar radio max
                                    let maxRadius = 0;
                                    for (let i = 0; i < pts.length; i++) {
                                        const dist = Math.sqrt(Math.pow(pts[i].x - centerX, 2) + Math.pow(pts[i].y - centerY, 2));
                                        if (dist > maxRadius) maxRadius = dist;
                                    }

                                    // Gradiente Radial
                                    const gradient = ctx.createRadialGradient(centerX, centerY, maxRadius * 0.1, centerX, centerY, maxRadius * 1.2);
                                    gradient.addColorStop(0, "rgba(0, 255, 255, 0.4)");
                                    gradient.addColorStop(0.5, "rgba(100, 100, 255, 0.6)");
                                    gradient.addColorStop(1, "rgba(100, 0, 150, 0.8)");

                                    ctx.fillStyle = gradient;
                                    ctx.fillRect(0, 0, this._container.width, this._container.height);
                                    ctx.restore();

                                    // Borde
                                    ctx.beginPath();
                                    ctx.moveTo(pts[0].x, pts[0].y);
                                    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                                    ctx.closePath();
                                    ctx.strokeStyle = "#00FFFF";
                                    ctx.lineWidth = (mergedStyle.weight || 2) * scale;

                                    const shouldAnimate = mergedStyle.animate !== false;
                                    const speedFactor = mergedStyle.animationSpeed || 1;
                                    const pulseValue = shouldAnimate ? Math.abs(Math.sin((t * speedFactor) / 200)) : 0.5;

                                    ctx.save();
                                    ctx.shadowBlur = (20 + pulseValue * 15) * scale;
                                    ctx.shadowColor = "#00FFFF";
                                    ctx.stroke();
                                    ctx.restore();

                                    // Glitches
                                    if (shouldAnimate && Math.random() < 0.1) {
                                        ctx.save();
                                        ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
                                        ctx.lineWidth = 2 * scale;
                                        const glitchPos = Math.floor(Math.random() * pts.length);
                                        const pt1 = pts[glitchPos];
                                        const pt2 = pts[(glitchPos + 1) % pts.length];
                                        ctx.beginPath();
                                        ctx.moveTo(pt1.x + Math.random() * 8 - 4, pt1.y + Math.random() * 8 - 4);
                                        ctx.lineTo(pt2.x + Math.random() * 8 - 4, pt2.y + Math.random() * 8 - 4);
                                        ctx.stroke();
                                        ctx.restore();
                                    }
                                });
                            });
                        }
                    });
                    new OceanDepthLayer().addTo(currentLayerGroup);
                }

                // Capa de Red Neuronal (Neural Network)
                if (style.symbolType === 'neural_network') {
                    const polyFeatures = layer.geojsonData.features || [];

                    const drawHexagon = (ctx, x, y, size) => {
                        ctx.beginPath();
                        for (let i = 0; i < 6; i++) {
                            const angle = i * Math.PI / 3;
                            ctx.lineTo(x + size * Math.cos(angle), y + size * Math.sin(angle));
                        }
                        ctx.closePath();
                        ctx.stroke();
                    };

                    const HexGridLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-hexgrid-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0;
                            this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            this._container.style.zIndex = 600;
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._syncAndRedraw();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () {
                            this._sync();
                            this._draw();
                        },
                        _draw: function () {
                            const ctx = this._container.getContext('2d');
                            if (!ctx || !this._map) return;
                            
                            const size = this._map.getSize();
                            ctx.clearRect(0, 0, this._container.width, this._container.height);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);

                            polyFeatures.forEach(feature => {
                                if (!feature.geometry || (feature.geometry.type !== 'Polygon' && feature.geometry.type !== 'MultiPolygon')) return;

                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };
                                if (mergedStyle.symbolType !== 'neural_network') return;

                                const scale = Math.pow(2, this._map.getZoom() - 15) * ((mergedStyle.weight || 5) / 5);
                                const userColorValue = mergedStyle.color;
                                const baseColorRGB = userColorValue ? hexToRgb(userColorValue) : hexToRgb("#00FFFF"); // Default cyan from Folium

                                const allPaths = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;

                                allPaths.forEach(polyCoords => {
                                    const ring = polyCoords[0];
                                    if (!ring || ring.length < 3) return;
                                    const pts = ring.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                    // Calcular BBOX local en píxeles para optimizar brutalmente el bucle de la grilla (evitar dibujar fuera)
                                    let minX = pts[0].x, maxX = pts[0].x;
                                    let minY = pts[0].y, maxY = pts[0].y;
                                    for (let i = 1; i < pts.length; i++) {
                                        minX = Math.min(minX, pts[i].x);
                                        maxX = Math.max(maxX, pts[i].x);
                                        minY = Math.min(minY, pts[i].y);
                                        maxY = Math.max(maxY, pts[i].y);
                                    }

                                    ctx.save();
                                    // Clipping al polígono
                                    ctx.beginPath();
                                    ctx.moveTo(pts[0].x, pts[0].y);
                                    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                                    ctx.clip();

                                    // Fondo
                                    ctx.fillStyle = baseColorRGB ? `rgba(${baseColorRGB.r}, ${baseColorRGB.g}, ${baseColorRGB.b}, 0.2)` : "rgba(0, 50, 100, 0.2)";
                                    ctx.fill();

                                    // Dibujar Rejilla Hexagonal
                                    ctx.strokeStyle = baseColorRGB ? `rgba(${baseColorRGB.r}, ${baseColorRGB.g}, ${baseColorRGB.b}, 0.5)` : "rgba(0, 255, 255, 0.5)";
                                    ctx.lineWidth = 1 * scale;

                                    const hexSize = 20 * scale;
                                    const h = hexSize * Math.sqrt(3);
                                    const w = hexSize * 2;

                                    // Ajustar los topes de iteración a la grilla global pero evaluando dentro del cuadrante BBOX local
                                    // Esto asegura que la grilla sea seamless (continua) entre múltiples polígonos.
                                    const startX = minX - (minX % (w * 0.75)) - w;
                                    const startY = minY - (minY % h) - h;

                                    for (let y = startY; y < maxY + h; y += h) {
                                        for (let x = startX; x < maxX + w; x += w * 0.75) {
                                            const offsetY = (Math.round(x / (w * 0.75)) % 2) * (h / 2);
                                            drawHexagon(ctx, x, y + offsetY, hexSize * 0.9);
                                        }
                                    }

                                    ctx.restore();

                                    // Borde exterior
                                    ctx.strokeStyle = baseColorRGB ? `rgba(${baseColorRGB.r}, ${baseColorRGB.g}, ${baseColorRGB.b}, 1)` : "#00FFFF";
                                    ctx.lineWidth = 2 * scale;
                                    ctx.shadowBlur = 10 * scale;
                                    ctx.shadowColor = baseColorRGB ? `rgba(${baseColorRGB.r}, ${baseColorRGB.g}, ${baseColorRGB.b}, 1)` : "#00FFFF";
                                    
                                    ctx.beginPath();
                                    ctx.moveTo(pts[0].x, pts[0].y);
                                    for(let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                                    ctx.closePath();
                                    ctx.stroke();
                                    ctx.shadowBlur = 0; // cleanup
                                });
                            });
                        }
                    });

                    new HexGridLayer().addTo(currentLayerGroup);
                }

                // Capa de Bosque Orgánico (Organic Forest)
                if (style.symbolType === 'organic_forest') {
                    const organicFeatures = layer.geojsonData.features || [];
                    const forestData = [];

                    organicFeatures.forEach((feature, fIdx) => {
                        const customStyle = feature.properties.customStyle || {};
                        const mergedStyle = { ...style, ...customStyle };
                        if (mergedStyle.symbolType !== 'organic_forest') return;
                        if (feature.geometry.type !== 'Polygon' && feature.geometry.type !== 'MultiPolygon') return;

                        const numTrees = 100;
                        const trees = [];
                        const bbox = turf.bbox(feature);

                        for (let i = 0; i < numTrees; i++) {
                            let pt;
                            for (let j = 0; j < 50; j++) {
                                const lon = bbox[0] + Math.random() * (bbox[2] - bbox[0]);
                                const lat = bbox[1] + Math.random() * (bbox[3] - bbox[1]);
                                pt = turf.point([lon, lat]);
                                if (turf.booleanPointInPolygon(pt, feature)) break;
                            }
                            trees.push({
                                lat: pt.geometry.coordinates[1],
                                lon: pt.geometry.coordinates[0],
                                r: 8 + Math.random() * 12
                            });
                        }
                        forestData.push({ featureIdx: fIdx, trees });
                    });

                    const OrganicForestLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-organicforest-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0;
                            this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            this._container.style.zIndex = 450;
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._sync();
                            this._draw();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () {
                            this._sync();
                            this._draw();
                        },
                        _draw: function () {
                            const ctx = this._container.getContext('2d');
                            if (!ctx || !this._map) return;
                            ctx.clearRect(0, 0, this._container.width, this._container.height);

                            const scale = Math.pow(2, this._map.getZoom() - 17);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);

                            function drawOrganicShape(ctx, x, y, radius, segments, fillColor, shadowColor, shadowBlur, lat, lon) {
                                ctx.save();
                                ctx.shadowBlur = shadowBlur;
                                ctx.shadowColor = shadowColor;
                                ctx.fillStyle = fillColor;

                                ctx.beginPath();
                                for (let i = 0; i < segments; i++) {
                                    const angle = (i / segments) * Math.PI * 2;
                                    const seed = (lat * 1000 + lon * 1000 + i) * 10;
                                    const organicVar = (Math.sin(seed) + 1) / 2;
                                    const dist = radius * (0.8 + organicVar * 0.4);
                                    const px = x + Math.cos(angle) * dist;
                                    const py = y + Math.sin(angle) * dist;
                                    if (i === 0) ctx.moveTo(px, py);
                                    else ctx.lineTo(px, py);
                                }
                                ctx.closePath();
                                ctx.fill();
                                ctx.restore();
                            }

                            forestData.forEach(d => {
                                const feature = organicFeatures[d.featureIdx];
                                const coords = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;

                                coords.forEach(polyCoords => {
                                    const ring = polyCoords[0];
                                    if (!ring || ring.length < 3) return;
                                    const pts = ring.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                    ctx.save();
                                    ctx.beginPath();
                                    ctx.moveTo(pts[0].x, pts[0].y);
                                    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                                    ctx.closePath();
                                    ctx.clip();

                                    d.trees.forEach(t => {
                                        const pos = this._map.latLngToLayerPoint([t.lat, t.lon]).subtract(topLeft);
                                        const radius = t.r * scale;

                                        drawOrganicShape(ctx, pos.x, pos.y, radius, 8, "rgba(10, 50, 20, 0.4)", "rgba(0, 40, 0, 0.5)", 10 * scale, t.lat, t.lon);
                                        drawOrganicShape(ctx, pos.x, pos.y, radius * 0.8, 7, "rgba(30, 160, 70, 0.7)", "rgba(20, 100, 50, 0.6)", 8 * scale, t.lat, t.lon);
                                        drawOrganicShape(ctx, pos.x, pos.y, radius * 0.4, 6, "rgba(80, 220, 120, 0.9)", "rgba(50, 180, 90, 0.8)", 6 * scale, t.lat, t.lon);

                                        ctx.fillStyle = "rgba(255, 255, 255, 0.3)";
                                        ctx.beginPath();
                                        ctx.arc(pos.x, pos.y, 1.5 * scale, 0, Math.PI * 2);
                                        ctx.fill();
                                    });
                                    ctx.restore();
                                });
                            });
                        }
                    });
                    new OrganicForestLayer().addTo(currentLayerGroup);
                }

                // Capa de Laguna Cyberpunk (Cyber Lagoon)
                if (style.symbolType === 'cyber_lagoon') {
                    const polyFeatures = layer.geojsonData.features || [];

                    const drawRhombus = (ctx, x, y, width, height, color, glowColor, glowBlur) => {
                        ctx.save();
                        ctx.shadowBlur = glowBlur;
                        ctx.shadowColor = glowColor;
                        ctx.strokeStyle = color;
                        ctx.lineWidth = 1;

                        ctx.beginPath();
                        ctx.moveTo(x, y - height / 2); // Top point
                        ctx.lineTo(x + width / 2, y);     // Right point
                        ctx.lineTo(x, y + height / 2); // Bottom point
                        ctx.lineTo(x - width / 2, y);     // Left point
                        ctx.closePath();
                        ctx.stroke();
                        ctx.restore();
                    };

                    const DiamondMeshLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-diamond-mesh-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0;
                            this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            this._container.style.zIndex = 600;
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._syncAndRedraw();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () {
                            this._sync();
                            this._draw();
                        },
                        _draw: function () {
                            const ctx = this._container.getContext('2d');
                            if (!ctx || !this._map) return;
                            
                            ctx.clearRect(0, 0, this._container.width, this._container.height);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);

                            polyFeatures.forEach(feature => {
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };
                                if (mergedStyle.symbolType !== 'cyber_lagoon') return;
                                if (feature.geometry.type !== 'Polygon' && feature.geometry.type !== 'MultiPolygon') return;

                                const scale = Math.pow(2, this._map.getZoom() - 15) * ((mergedStyle.weight || 5) / 5);
                                const userColorValue = mergedStyle.color || "#00FFFF";
                                const rgb = hexToRgb(userColorValue);

                                const coords = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;

                                coords.forEach(polyCoords => {
                                    const ring = polyCoords[0];
                                    if (!ring || ring.length < 3) return;
                                    const pts = ring.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                    // Calcular BBOX local en píxeles para optimización
                                    let minX = pts[0].x, maxX = pts[0].x;
                                    let minY = pts[0].y, maxY = pts[0].y;
                                    for (let i = 1; i < pts.length; i++) {
                                        minX = Math.min(minX, pts[i].x);
                                        maxX = Math.max(maxX, pts[i].x);
                                        minY = Math.min(minY, pts[i].y);
                                        maxY = Math.max(maxY, pts[i].y);
                                    }

                                    ctx.save();
                                    // Clipping al polígono
                                    ctx.beginPath();
                                    ctx.moveTo(pts[0].x, pts[0].y);
                                    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                                    ctx.clip();

                                    // Fondo oscuro tenue
                                    ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
                                    ctx.fill();

                                    // Dibujar Malla de Rombos
                                    const rhombusWidth = 40 * scale;
                                    const rhombusHeight = 60 * scale;
                                    const spacingX = rhombusWidth * 0.8;
                                    const spacingY = rhombusHeight * 0.7;

                                    const startY = minY - (Math.abs(minY % spacingY) || 0) - rhombusHeight;
                                    const startX = minX - (Math.abs(minX % spacingX) || 0) - rhombusWidth;

                                    for (let y = startY; y < maxY + rhombusHeight; y += spacingY) {
                                        for (let x = startX; x < maxX + rhombusWidth; x += spacingX) {
                                            const offsetY = (Math.round(x / spacingX) % 2) * (spacingY / 2);
                                            drawRhombus(ctx, x, y + offsetY, rhombusWidth, rhombusHeight, userColorValue, userColorValue, 8 * scale);
                                        }
                                    }

                                    ctx.restore();

                                    // Borde exterior
                                    ctx.strokeStyle = userColorValue;
                                    ctx.lineWidth = 2 * scale;
                                    ctx.shadowBlur = 10 * scale;
                                    ctx.shadowColor = userColorValue;
                                    ctx.beginPath();
                                    ctx.moveTo(pts[0].x, pts[0].y);
                                    for(let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                                    ctx.closePath();
                                    ctx.stroke();
                                    ctx.shadowBlur = 0;
                                });
                            });
                        }
                    });

                    new DiamondMeshLayer().addTo(currentLayerGroup);
                }

                // Capa de Círculos Rojos Cyberpunk (Red Circles Cyberpunk)
                if (style.symbolType === 'cyber_circles_red') {
                    const redCircleFeatures = layer.geojsonData.features || [];
                    const redCircleData = [];

                    redCircleFeatures.forEach((feature, fIdx) => {
                        const customStyle = feature.properties.customStyle || {};
                        const mergedStyle = { ...style, ...customStyle };
                        if (mergedStyle.symbolType !== 'cyber_circles_red') return;
                        if (feature.geometry.type !== 'Polygon' && feature.geometry.type !== 'MultiPolygon') return;

                        const numCircles = 100;
                        const circles = [];
                        const bbox = turf.bbox(feature);

                        for (let i = 0; i < numCircles; i++) {
                            let pt;
                            for (let j = 0; j < 50; j++) {
                                const lon = bbox[0] + Math.random() * (bbox[2] - bbox[0]);
                                const lat = bbox[1] + Math.random() * (bbox[3] - bbox[1]);
                                pt = turf.point([lon, lat]);
                                if (turf.booleanPointInPolygon(pt, feature)) break;
                            }
                            // Usar semillas basadas en coordenadas para que sean "estáticas" al redibujar
                            const seed = pt.geometry.coordinates[0] + pt.geometry.coordinates[1];
                            circles.push({
                                lat: pt.geometry.coordinates[1],
                                lon: pt.geometry.coordinates[0],
                                r: 2 + ((Math.sin(seed * 1000) + 1) / 2) * 8, // Radio variable estático
                                opacity: 0.1 + ((Math.cos(seed * 500) + 1) / 2) * 0.4 // Opacidad variable estática
                            });
                        }
                        redCircleData.push({ featureIdx: fIdx, circles });
                    });

                    const CyberCirclesRedLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-redcircles-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0;
                            this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            this._container.style.zIndex = 600;
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._sync();
                            this._draw();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () {
                            this._sync();
                            this._draw();
                        },
                        _draw: function () {
                            const ctx = this._container.getContext('2d');
                            if (!ctx || !this._map) return;
                            ctx.clearRect(0, 0, this._container.width, this._container.height);

                            const scale = Math.pow(2, this._map.getZoom() - 15);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);

                            redCircleData.forEach(d => {
                                const feature = redCircleFeatures[d.featureIdx];
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };

                                const coords = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;

                                coords.forEach(polyCoords => {
                                    const ring = polyCoords[0];
                                    if (!ring || ring.length < 3) return;
                                    const pts = ring.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                    ctx.save();
                                    ctx.beginPath();
                                    ctx.moveTo(pts[0].x, pts[0].y);
                                    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                                    ctx.closePath();
                                    ctx.clip();

                                    // Fondo sutil rojo oscuro
                                    ctx.fillStyle = "rgba(50, 0, 0, 0.4)";
                                    ctx.fill();

                                    // Círculos
                                    d.circles.forEach(c => {
                                        const pos = this._map.latLngToLayerPoint([c.lat, c.lon]).subtract(topLeft);
                                        ctx.fillStyle = `rgba(255, 0, 0, ${c.opacity})`;
                                        ctx.beginPath();
                                        ctx.arc(pos.x, pos.y, c.r * scale, 0, Math.PI * 2);
                                        ctx.fill();
                                    });
                                    ctx.restore();

                                    // Borde
                                    ctx.beginPath();
                                    ctx.moveTo(pts[0].x, pts[0].y);
                                    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                                    ctx.closePath();

                                    const borderColor = mergedStyle.color || "#FF0000";
                                    ctx.strokeStyle = borderColor;
                                    ctx.lineWidth = (mergedStyle.weight || 2) * scale;
                                    ctx.save();
                                    ctx.shadowBlur = 15 * scale;
                                    ctx.shadowColor = borderColor;
                                    ctx.stroke();
                                    ctx.restore();
                                });
                            });
                        }
                    });
                    new CyberCirclesRedLayer().addTo(currentLayerGroup);
                }
                ////Capa de lago centelleante (Óvalos y Brillo Solar)
                if (style.symbolType === 'sparkling_lake') {
                    const lakeFeatures = layer.geojsonData.features || [];

                    const SparklingLakeLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-lake-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0; this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            map.getPanes().overlayPane.appendChild(this._container);

                            // Inicializar partículas (ondas/brillos) por cada polígono
                            this._waves = [];
                            lakeFeatures.forEach(feature => {
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };
                                if (mergedStyle.symbolType !== 'sparkling_lake') return;
                                if (feature.geometry.type !== 'Polygon') return;

                                const density = getSymbolDensity(mergedStyle, 1);
                                const numWaves = 400 * density;
                                const bbox = turf.bbox(feature);
                                for (let i = 0; i < numWaves; i++) {
                                    let pt;
                                    for (let j = 0; j < 20; j++) {
                                        const lon = bbox[0] + Math.random() * (bbox[2] - bbox[0]);
                                        const lat = bbox[1] + Math.random() * (bbox[3] - bbox[1]);
                                        pt = turf.point([lon, lat]);
                                        if (turf.booleanPointInPolygon(pt, feature)) {
                                            this._waves.push({
                                                lat: lat, lon: lon,
                                                baseW: 2 + Math.random() * 4,
                                                baseH: 0.5 + Math.random() * 1,
                                                life: Math.random(),
                                                speed: 0.005 + Math.random() * 0.01,
                                                isGlint: Math.random() > 0.7,
                                                feature: feature,
                                                mergedStyle: mergedStyle // Guardar estilo para animación individual
                                            });
                                            break;
                                        }
                                    }
                                }
                            });
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._sync();
                            this._startAnimation();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                            cancelAnimationFrame(this._animId);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () { this._sync(); this._draw(performance.now()); },
                        _startAnimation: function () {
                            const loop = (t) => { this._draw(t); this._animId = requestAnimationFrame(loop); };
                            this._animId = requestAnimationFrame(loop);
                        },
                        _draw: function (t) {
                            const ctx = this._container.getContext('2d');
                            if (!ctx || !this._map) return;
                            ctx.clearRect(0, 0, this._container.width, this._container.height);
                            const scale = Math.pow(2, this._map.getZoom() - 15);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);

                            this._waves.forEach((w, i) => {
                                const shouldAnimate = w.mergedStyle.animate !== false;
                                const speedFactor = w.mergedStyle.animationSpeed || 1;

                                if (shouldAnimate) {
                                    w.life -= w.speed * speedFactor;
                                    if (w.life <= 0) w.life = 1.0;
                                }

                                // Bamboleo orbital microscópico
                                const ox = shouldAnimate ? Math.cos(t * 0.002 + i) * 0.000003 : 0;
                                const oy = shouldAnimate ? Math.sin(t * 0.002 + i) * 0.000002 : 0;
                                const pos = this._map.latLngToLayerPoint([w.lat + oy, w.lon + ox]).subtract(topLeft);
                                const alpha = Math.sin(w.life * Math.PI);
                                ctx.save();
                                ctx.beginPath();
                                ctx.ellipse(pos.x, pos.y, w.baseW * scale, w.baseH * scale, 0, 0, Math.PI * 2);
                                if (w.isGlint) {
                                    ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.6})`;
                                    ctx.shadowBlur = 4 * scale;
                                    ctx.shadowColor = "white";
                                } else {
                                    ctx.fillStyle = `rgba(135, 206, 250, ${alpha * 0.3})`;
                                }
                                ctx.fill();
                                ctx.restore();
                            });
                        }
                    });
                    new SparklingLakeLayer().addTo(currentLayerGroup);
                }

                // Capa de Trazos de Ciudad (City Traces)
                if (style.symbolType === 'city_traces') {
                    const cityFeatures = layer.geojsonData.features || [];

                    const CityTracesLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-citytraces-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0; this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            this._container.style.zIndex = 600;
                            map.getPanes().overlayPane.appendChild(this._container);

                            this._time = 0;
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._sync();
                            this._startAnimation();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                            cancelAnimationFrame(this._animId);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () { this._sync(); this._draw(performance.now()); },
                        _startAnimation: function () {
                            const loop = (t) => { this._draw(t); this._animId = requestAnimationFrame(loop); };
                            this._animId = requestAnimationFrame(loop);
                        },
                        _draw: function (t) {
                            const ctx = this._container.getContext('2d');
                            if (!ctx || !this._map) return;
                            ctx.clearRect(0, 0, this._container.width, this._container.height);
                            const scale = Math.pow(2, this._map.getZoom() - 15);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);

                            this._time += 0.1;

                            cityFeatures.forEach(feature => {
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };
                                if (mergedStyle.symbolType !== 'city_traces') return;
                                if (feature.geometry.type !== 'Polygon' && feature.geometry.type !== 'MultiPolygon') return;

                                const shouldAnimate = mergedStyle.animate !== false;
                                const speedFactor = mergedStyle.animationSpeed || 1;

                                const coords = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;

                                coords.forEach(polyCoords => {
                                    const ring = polyCoords[0];
                                    if (!ring || ring.length < 3) return;

                                    const pts = ring.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                    ctx.save();

                                    // 1. Clipping
                                    ctx.beginPath();
                                    ctx.moveTo(pts[0].x, pts[0].y);
                                    for (let i = 1; i < pts.length; i++) { ctx.lineTo(pts[i].x, pts[i].y); }
                                    ctx.closePath();
                                    ctx.clip();

                                    // 2. Fondo
                                    ctx.fillStyle = "rgba(10, 20, 30, 0.6)";
                                    ctx.fill();

                                    // 3. Cuadrícula Animada
                                    const gridSpacing = 30 * scale;
                                    const offset = (this._time * 1.5 * speedFactor) % gridSpacing;

                                    ctx.strokeStyle = "rgba(0, 255, 255, 0.4)";
                                    ctx.lineWidth = 1 * scale;
                                    ctx.shadowBlur = 5 * scale;
                                    ctx.shadowColor = "#00FFFF";

                                    const minX = Math.min(...pts.map(p => p.x));
                                    const maxX = Math.max(...pts.map(p => p.x));
                                    const minY = Math.min(...pts.map(p => p.y));
                                    const maxY = Math.max(...pts.map(p => p.y));

                                    // Líneas horizontales
                                    for (let y = minY - gridSpacing; y < maxY + gridSpacing; y += gridSpacing) {
                                        ctx.beginPath();
                                        const yy = y + (shouldAnimate ? offset : 0);
                                        ctx.moveTo(minX, yy);
                                        ctx.lineTo(maxX, yy);
                                        ctx.stroke();
                                    }

                                    // Líneas verticales
                                    for (let x = minX - gridSpacing; x < maxX + gridSpacing; x += gridSpacing) {
                                        ctx.beginPath();
                                        const xx = x + (shouldAnimate ? offset : 0);
                                        ctx.moveTo(xx, minY);
                                        ctx.lineTo(xx, maxY);
                                        ctx.stroke();
                                    }

                                    ctx.restore();

                                    // 4. Borde Exterior
                                    ctx.beginPath();
                                    ctx.moveTo(pts[0].x, pts[0].y);
                                    for (let i = 1; i < pts.length; i++) { ctx.lineTo(pts[i].x, pts[i].y); }
                                    ctx.closePath();
                                    ctx.strokeStyle = "#00FFFF";
                                    ctx.lineWidth = 2.5 * scale;
                                    ctx.shadowBlur = 15 * scale;
                                    ctx.shadowColor = "#00FFFF";
                                    ctx.stroke();
                                    ctx.shadowBlur = 0;
                                });
                            });
                        }
                    });

                    new CityTracesLayer().addTo(currentLayerGroup);
                }

                // Capa de Mármol Blanco (White Marble)
                if (style.symbolType === 'white_marble') {
                    const marbleFeatures = layer.geojsonData.features || [];
                    const WhiteMarbleLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-marble-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0;
                            this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            map.getPanes().overlayPane.appendChild(this._container);

                            // Crear patrón de mármol
                            this._patternCanvas = document.createElement('canvas');
                            this._patternCanvas.width = 100;
                            this._patternCanvas.height = 100;
                            const pctx = this._patternCanvas.getContext('2d');

                            // Base
                            pctx.fillStyle = "#F5F5F5";
                            pctx.fillRect(0, 0, 100, 100);

                            // Vetajes grises
                            pctx.strokeStyle = "#D3D3D3";

                            const drawVein = (pctx, d, opacity, width) => {
                                pctx.beginPath();
                                pctx.globalAlpha = opacity;
                                pctx.lineWidth = width;
                                if (d.includes("M0,10")) {
                                    pctx.moveTo(0, 10);
                                    pctx.quadraticCurveTo(25, 0, 50, 15);
                                    pctx.quadraticCurveTo(75, 30, 100, 20);
                                } else if (d.includes("M0,30")) {
                                    pctx.moveTo(0, 30);
                                    pctx.quadraticCurveTo(20, 40, 40, 25);
                                    pctx.quadraticCurveTo(60, 10, 100, 50);
                                } else if (d.includes("M0,60")) {
                                    pctx.moveTo(0, 60);
                                    pctx.quadraticCurveTo(30, 70, 60, 55);
                                    pctx.quadraticCurveTo(90, 40, 100, 75);
                                } else if (d.includes("M10,0")) {
                                    pctx.moveTo(10, 0);
                                    pctx.quadraticCurveTo(0, 25, 20, 50);
                                    pctx.quadraticCurveTo(40, 75, 40, 100);
                                } else if (d.includes("M70,0")) {
                                    pctx.moveTo(70, 0);
                                    pctx.quadraticCurveTo(60, 30, 80, 60);
                                    pctx.quadraticCurveTo(100, 90, 100, 90);
                                }
                                pctx.stroke();
                            };

                            drawVein(pctx, "M0,10 Q25,0 50,15 T100,20", 0.6, 1);
                            drawVein(pctx, "M0,30 Q20,40 40,25 T100,50", 0.4, 0.8);
                            drawVein(pctx, "M0,60 Q30,70 60,55 T100,75", 0.7, 1.2);
                            drawVein(pctx, "M10,0 Q0,25 20,50 T40,100", 0.5, 0.7);
                            drawVein(pctx, "M70,0 Q60,30 80,60 T100,90", 0.6, 0.9);

                            // Puntos y manchas
                            pctx.globalAlpha = 0.3; pctx.fillStyle = "#D3D3D3"; pctx.beginPath(); pctx.arc(15, 25, 0.8, 0, Math.PI * 2); pctx.fill();
                            pctx.globalAlpha = 0.2; pctx.beginPath(); pctx.arc(80, 10, 0.5, 0, Math.PI * 2); pctx.fill();
                            pctx.globalAlpha = 0.4; pctx.fillRect(50, 40, 1, 1);
                            pctx.globalAlpha = 0.2; pctx.fillRect(25, 80, 0.7, 0.7);

                            pctx.globalAlpha = 1.0;
                            this._pattern = pctx.createPattern(this._patternCanvas, 'repeat');

                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._sync();
                            this._draw();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () {
                            this._sync();
                            this._draw();
                        },
                        _draw: function () {
                            const ctx = this._container.getContext('2d');
                            if (!ctx || !this._map) return;
                            ctx.clearRect(0, 0, this._container.width, this._container.height);

                            const scale = Math.pow(2, this._map.getZoom() - 15);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);

                            marbleFeatures.forEach(feature => {
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };
                                if (mergedStyle.symbolType !== 'white_marble') return;
                                if (feature.geometry.type !== 'Polygon' && feature.geometry.type !== 'MultiPolygon') return;

                                const coords = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;

                                coords.forEach(polyCoords => {
                                    const ring = polyCoords[0];
                                    if (!ring || ring.length < 3) return;
                                    const pts = ring.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                    ctx.save();
                                    ctx.beginPath();
                                    ctx.moveTo(pts[0].x, pts[0].y);
                                    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                                    ctx.closePath();

                                    // Relleno con patrón
                                    ctx.fillStyle = this._pattern;
                                    ctx.fill();

                                    // Borde light grey
                                    ctx.strokeStyle = "#CCCCCC";
                                    ctx.lineWidth = (mergedStyle.weight || 1) * scale;
                                    ctx.stroke();

                                    ctx.restore();
                                });
                            });
                        }
                    });
                    new WhiteMarbleLayer().addTo(currentLayerGroup);
                }

                // Capa de Zona de Virus / Enfermedad Cyberpunk (Disease/Virus)
                if (style.symbolType === 'disease_virus') {
                    const diseaseFeatures = layer.geojsonData.features || [];
                    const diseaseData = [];

                    diseaseFeatures.forEach((feature, fIdx) => {
                        const customStyle = feature.properties.customStyle || {};
                        const mergedStyle = { ...style, ...customStyle };
                        if (mergedStyle.symbolType !== 'disease_virus') return;
                        if (feature.geometry.type !== 'Polygon' && feature.geometry.type !== 'MultiPolygon') return;

                        const numMicrobes = 80;
                        const microbes = [];
                        const bbox = turf.bbox(feature);

                        for (let i = 0; i < numMicrobes; i++) {
                            let pt;
                            for (let j = 0; j < 50; j++) {
                                const lon = bbox[0] + Math.random() * (bbox[2] - bbox[0]);
                                const lat = bbox[1] + Math.random() * (bbox[3] - bbox[1]);
                                pt = turf.point([lon, lat]);
                                if (turf.booleanPointInPolygon(pt, feature)) break;
                            }
                            const seed = pt.geometry.coordinates[0] + pt.geometry.coordinates[1];
                            microbes.push({
                                lat: pt.geometry.coordinates[1],
                                lon: pt.geometry.coordinates[0],
                                size: 2 + ((Math.sin(seed * 700) + 1) / 2) * 6,
                                baseOpacity: 0.5 + ((Math.cos(seed * 300) + 1) / 2) * 0.5,
                                baseGlow: 0.5 + ((Math.sin(seed * 900) + 1) / 2) * 0.5
                            });
                        }
                        diseaseData.push({ featureIdx: fIdx, microbes });
                    });

                    const DiseaseVirusLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-disease-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0;
                            this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            this._container.style.zIndex = 600;
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._sync();
                            this._draw();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () {
                            this._sync();
                            this._draw();
                        },
                        _draw: function () {
                            const ctx = this._container.getContext('2d');
                            if (!ctx || !this._map) return;
                            ctx.clearRect(0, 0, this._container.width, this._container.height);

                            const scale = Math.pow(2, this._map.getZoom() - 15);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);

                            diseaseData.forEach(d => {
                                const feature = diseaseFeatures[d.featureIdx];
                                const coords = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;

                                coords.forEach(polyCoords => {
                                    const ring = polyCoords[0];
                                    if (!ring || ring.length < 3) return;
                                    const pts = ring.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                    ctx.save();
                                    ctx.beginPath();
                                    ctx.moveTo(pts[0].x, pts[0].y);
                                    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                                    ctx.closePath();
                                    ctx.clip();

                                    // Microbios
                                    d.microbes.forEach(m => {
                                        const pos = this._map.latLngToLayerPoint([m.lat, m.lon]).subtract(topLeft);

                                        ctx.fillStyle = `rgba(0, 255, 0, ${m.baseOpacity})`;
                                        ctx.shadowBlur = (10 * m.baseGlow) * scale;
                                        ctx.shadowColor = `rgba(0, 255, 0, ${m.baseOpacity})`;

                                        ctx.beginPath();
                                        ctx.arc(pos.x, pos.y, m.size * scale, 0, Math.PI * 2);
                                        ctx.fill();

                                        // Antenas
                                        ctx.strokeStyle = `rgba(0, 255, 0, ${m.baseOpacity * 0.7})`;
                                        ctx.lineWidth = 1 * scale;
                                        ctx.shadowBlur = (5 * m.baseGlow) * scale;
                                        ctx.shadowColor = `rgba(0, 255, 0, ${m.baseOpacity * 0.7})`;

                                        const numAntennas = 5;
                                        const antennaLength = m.size * scale * 0.8;
                                        for (let i = 0; i < numAntennas; i++) {
                                            const angle = (i / numAntennas) * Math.PI * 2;
                                            const startX = pos.x + Math.cos(angle) * (m.size * scale * 0.8);
                                            const startY = pos.y + Math.sin(angle) * (m.size * scale * 0.8);
                                            const endX = pos.x + Math.cos(angle) * (m.size * scale + antennaLength);
                                            const endY = pos.y + Math.sin(angle) * (m.size * scale + antennaLength);

                                            ctx.beginPath();
                                            ctx.moveTo(startX, startY);
                                            ctx.lineTo(endX, endY);
                                            ctx.stroke();
                                        }
                                        ctx.shadowBlur = 0;
                                    });
                                    ctx.restore();

                                    // Borde
                                    ctx.beginPath();
                                    ctx.moveTo(pts[0].x, pts[0].y);
                                    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                                    ctx.closePath();
                                    ctx.strokeStyle = "#00FF00";
                                    ctx.lineWidth = 2 * scale;
                                    ctx.save();
                                    ctx.shadowBlur = 15 * scale;
                                    ctx.shadowColor = "#00FF00";
                                    ctx.stroke();
                                    ctx.restore();
                                });
                            });
                        }
                    });
                    new DiseaseVirusLayer().addTo(currentLayerGroup);
                }

                // Capa de Parvada de Aves (Birds Flock)
                if (style.symbolType === 'birds_flock') {
                    const birdsColors = ["#B0C4DE", "#ADD8E6", "#E0FFFF"];
                    const birdsFeatures = layer.geojsonData.features || [];
                    const birdsData = [];

                    birdsFeatures.forEach((feature, fIdx) => {
                        const featureStyle = { ...style, ...(feature.properties?.customStyle || {}) };
                        const currentSymbolType = featureStyle.symbolType || style.symbolType;
                        if (currentSymbolType !== 'birds_flock') return;

                        const coords = feature.geometry?.coordinates;
                        if (!coords || coords.length < 2) return;
                        const density = getSymbolDensity(featureStyle, 1);
                        const numBirds = Math.max(1, Math.round(100 * density));
                        for (let i = 0; i < numBirds; i++) {
                            birdsData.push({
                                featureIdx: fIdx,
                                progress: Math.random(),
                                speed: 0.0005 + Math.random() * 0.001,
                                offset: (Math.random() - 0.5) * 10,
                                size: 1.0 + Math.random() * 1.5,
                                wing_flap_offset: Math.random() * 100,
                                color: birdsColors[Math.floor(Math.random() * birdsColors.length)]
                            });
                        }
                    });

                    const BirdsFlockLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-birds-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0;
                            this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._sync();
                            this._startAnimation();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                            cancelAnimationFrame(this._animId);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () {
                            this._sync();
                            this._draw(performance.now());
                        },
                        _startAnimation: function () {
                            const loop = (t) => {
                                this._draw(t);
                                this._animId = requestAnimationFrame(loop);
                            };
                            this._animId = requestAnimationFrame(loop);
                        },
                        _draw: function (t) {
                            const canvas = this._container;
                            const ctx = canvas.getContext('2d');
                            if (!ctx || !this._map) return;

                            ctx.clearRect(0, 0, canvas.width, canvas.height);

                            // Zoom-15 to match the original Folium code
                            const scale = Math.pow(2, this._map.getZoom() - 15) * ((style.weight || 5) / 5);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            const shouldAnimate = style.animate !== false;
                            const speedFactor = style.animationSpeed || 1;

                            birdsData.forEach(bird => {
                                const feature = birdsFeatures[bird.featureIdx];
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };

                                const scale = Math.pow(2, this._map.getZoom() - 15) * ((mergedStyle.weight || 5) / 5);
                                const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                                const shouldAnimate = mergedStyle.animate !== false;
                                const speedFactor = mergedStyle.animationSpeed || 1;

                                const coords = feature.geometry.coordinates;
                                const pathPixels = coords.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                if (shouldAnimate) {
                                    bird.progress += bird.speed * speedFactor;
                                    if (bird.progress > 1) bird.progress = 0;
                                }

                                const pt = getPointOnLine(pathPixels, bird.progress);
                                if (!pt) return;

                                let curX = pt.x + pt.nx * (bird.offset * scale);
                                let curY = pt.y + pt.ny * (bird.offset * scale);

                                const flapAngle = shouldAnimate
                                    ? Math.sin((t / 30 + bird.wing_flap_offset)) * 0.7
                                    : 0;

                                const birdColor = mergedStyle.color || bird.color;
                                ctx.shadowBlur = 2 * scale;
                                ctx.shadowColor = birdColor;
                                ctx.strokeStyle = birdColor;
                                ctx.lineWidth = 1 * scale;

                                const sz = bird.size * scale;

                                const lAngle = Math.PI + flapAngle;
                                const lTipX = curX + Math.cos(lAngle) * sz;
                                const lTipY = curY + Math.sin(lAngle) * sz;

                                const rAngle = -flapAngle;
                                const rTipX = curX + Math.cos(rAngle) * sz;
                                const rTipY = curY + Math.sin(rAngle) * sz;

                                ctx.beginPath();
                                ctx.arc(curX, curY, 0.8 * scale, 0, Math.PI * 2);
                                ctx.fillStyle = birdColor;
                                ctx.fill();

                                ctx.beginPath();
                                ctx.moveTo(lTipX, lTipY);
                                ctx.lineTo(curX, curY);
                                ctx.lineTo(rTipX, rTipY);
                                ctx.stroke();

                                ctx.shadowBlur = 0;
                            });
                        }
                    });

                    new BirdsFlockLayer().addTo(currentLayerGroup);
                }


                // Capa de Banco de Peces (Fish School)
                if (style.symbolType === 'fish_school') {
                    const fishColors = ["#00FFFF", "#00FF88", "#88FFFF", "#00AAFF", "#CCCCCC", "#EEEEEE", "#AAAAAA"];
                    const fishFeatures = layer.geojsonData.features || [];
                    const fishData = [];

                    fishFeatures.forEach((feature, fIdx) => {
                        const featureStyle = { ...style, ...(feature.properties?.customStyle || {}) };
                        const currentSymbolType = featureStyle.symbolType || style.symbolType;
                        if (currentSymbolType !== 'fish_school') return;

                        const coords = feature.geometry?.coordinates;
                        if (!coords || coords.length < 2) return;
                        const density = getSymbolDensity(featureStyle, 1);
                        const numFish = Math.max(1, Math.round(100 * density));
                        for (let i = 0; i < numFish; i++) {
                            fishData.push({
                                featureIdx: fIdx,
                                progress: Math.random(),
                                speed: 0.0005 + Math.random() * 0.001,
                                offset: (Math.random() - 0.5) * 12,
                                size: 1.0 + Math.random() * 1.5,
                                swim_wobble_offset: Math.random() * 100,
                                color: fishColors[Math.floor(Math.random() * fishColors.length)]
                            });
                        }
                    });

                    const FishSchoolLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-fish-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0;
                            this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._sync();
                            this._startAnimation();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                            cancelAnimationFrame(this._animId);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () {
                            this._sync();
                            this._draw(performance.now());
                        },
                        _startAnimation: function () {
                            const loop = (t) => {
                                this._draw(t);
                                this._animId = requestAnimationFrame(loop);
                            };
                            this._animId = requestAnimationFrame(loop);
                        },
                        _draw: function (t) {
                            const canvas = this._container;
                            const ctx = canvas.getContext('2d');
                            if (!ctx || !this._map) return;

                            ctx.clearRect(0, 0, canvas.width, canvas.height);

                            // Zoom-13 to match the original Folium code
                            const scale = Math.pow(2, this._map.getZoom() - 13) * ((style.weight || 5) / 5);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            const shouldAnimate = style.animate !== false;
                            const speedFactor = style.animationSpeed || 1;

                            fishData.forEach(fish => {
                                const feature = fishFeatures[fish.featureIdx];
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };

                                const scale = Math.pow(2, this._map.getZoom() - 13) * ((mergedStyle.weight || 5) / 5);
                                const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                                const shouldAnimate = mergedStyle.animate !== false;
                                const speedFactor = mergedStyle.animationSpeed || 1;

                                const coords = feature.geometry.coordinates;
                                const pathPixels = coords.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                if (shouldAnimate) {
                                    fish.progress += fish.speed * speedFactor;
                                    if (fish.progress > 1) fish.progress = 0;
                                }

                                const pt = getPointOnLine(pathPixels, fish.progress);
                                if (!pt) return;

                                let curX = pt.x + pt.nx * (fish.offset * scale);
                                let curY = pt.y + pt.ny * (fish.offset * scale);

                                const wobble = shouldAnimate
                                    ? Math.sin((t / 40 + fish.swim_wobble_offset) * 0.8) * 2 * scale
                                    : 0;
                                curY += wobble;

                                const fishColor = mergedStyle.color || fish.color;
                                ctx.shadowBlur = 2 * scale;
                                ctx.shadowColor = fishColor;
                                ctx.fillStyle = fishColor;

                                ctx.save();
                                ctx.translate(curX, curY);
                                ctx.rotate(pt.angle);

                                ctx.beginPath();
                                ctx.ellipse(0, 0, fish.size * 2 * scale, fish.size * 0.8 * scale, 0, 0, Math.PI * 2);
                                ctx.fill();

                                ctx.beginPath();
                                ctx.moveTo(-fish.size * 2 * scale, 0);
                                ctx.lineTo(-fish.size * 2.8 * scale, -fish.size * 0.8 * scale);
                                ctx.lineTo(-fish.size * 2.8 * scale, fish.size * 0.8 * scale);
                                ctx.closePath();
                                ctx.fill();

                                ctx.restore();
                                ctx.shadowBlur = 0;
                            });
                        }
                    });

                    new FishSchoolLayer().addTo(currentLayerGroup);
                }

                // Capa de Línea con Pulso (Line Pulse)
                if (style.symbolType === 'line_pulse') {
                    const pulseFeatures = layer.geojsonData.features || [];

                    pulseFeatures.forEach((feature) => {
                        const coords = feature.geometry?.coordinates;
                        if (!coords || coords.length < 2) return;

                        // State per layer instance (closure)
                        let globalAnimationProgress = 0;
                        const animationSpeed = 0.0008;
                        const pointPulsationDuration = 1000;
                        const pointStates = coords.map(() => ({ activatedTime: null }));

                        const LinePulseLayer = L.Layer.extend({
                            onAdd: function (map) {
                                this._map = map;
                                this._container = L.DomUtil.create('canvas', 'leaflet-pulse-layer');
                                this._container.style.position = 'absolute';
                                this._container.style.top = 0;
                                this._container.style.left = 0;
                                this._container.style.pointerEvents = 'none';
                                map.getPanes().overlayPane.appendChild(this._container);
                                map.on('move zoom viewreset', this._syncAndRedraw, this);
                                this._sync();
                                this._startAnimation();
                            },
                            onRemove: function (map) {
                                L.DomUtil.remove(this._container);
                                map.off('move zoom viewreset', this._syncAndRedraw, this);
                                cancelAnimationFrame(this._animId);
                            },
                            _sync: function () {
                                if (!this._map) return;
                                const size = this._map.getSize();
                                this._container.width = size.x;
                                this._container.height = size.y;
                                const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                                L.DomUtil.setPosition(this._container, topLeft);
                            },
                            _syncAndRedraw: function () {
                                this._sync();
                                this._draw(performance.now());
                            },
                            _startAnimation: function () {
                                const loop = (t) => {
                                    this._draw(t);
                                    this._animId = requestAnimationFrame(loop);
                                };
                                this._animId = requestAnimationFrame(loop);
                            },
                            _getPointAndSegment: function (pathPixels, progress) {
                                let totalLength = 0;
                                const segLens = [];
                                for (let i = 0; i < pathPixels.length - 1; i++) {
                                    const p1 = pathPixels[i], p2 = pathPixels[i + 1];
                                    const len = Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
                                    segLens.push(len);
                                    totalLength += len;
                                }
                                let target = progress * totalLength;
                                let cur = 0;
                                for (let i = 0; i < segLens.length; i++) {
                                    if (cur + segLens[i] >= target) {
                                        const sp = (target - cur) / segLens[i];
                                        const p1 = pathPixels[i], p2 = pathPixels[i + 1];
                                        return {
                                            x: p1.x + (p2.x - p1.x) * sp,
                                            y: p1.y + (p2.y - p1.y) * sp,
                                            segmentIndex: i,
                                            segmentProgress: sp
                                        };
                                    }
                                    cur += segLens[i];
                                }
                                const last = pathPixels[pathPixels.length - 1];
                                return { x: last.x, y: last.y, segmentIndex: pathPixels.length - 2, segmentProgress: 1.0 };
                            },
                            _draw: function (t) {
                                const canvas = this._container;
                                const ctx = canvas.getContext('2d');
                                if (!ctx || !this._map) return;

                                ctx.clearRect(0, 0, canvas.width, canvas.height);
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };

                                const scale = Math.pow(2, this._map.getZoom() - 15) * ((mergedStyle.weight || 5) / 5);
                                const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                                const shouldAnimate = mergedStyle.animate !== false;
                                const speedFactor = mergedStyle.animationSpeed || 1;

                                const pathPixels = coords.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                // Animación abanzada
                                if (shouldAnimate) {
                                    globalAnimationProgress += animationSpeed * speedFactor;
                                    if (globalAnimationProgress > 1.0) {
                                        globalAnimationProgress = 0;
                                        pointStates.forEach(s => s.activatedTime = null);
                                    }
                                }

                                // Dim base line
                                const pulseColor = mergedStyle.color || '#FFFF00';
                                const rgb = hexToRgb(pulseColor);
                                ctx.beginPath();
                                ctx.moveTo(pathPixels[0].x, pathPixels[0].y);
                                for (let i = 1; i < pathPixels.length; i++) ctx.lineTo(pathPixels[i].x, pathPixels[i].y);
                                ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.4)`;
                                ctx.lineWidth = 3 * scale;
                                ctx.stroke();

                                // Illuminated segment
                                const cur = this._getPointAndSegment(pathPixels, globalAnimationProgress);
                                if (cur) {
                                    ctx.beginPath();
                                    ctx.moveTo(pathPixels[0].x, pathPixels[0].y);
                                    for (let i = 1; i <= cur.segmentIndex; i++) ctx.lineTo(pathPixels[i].x, pathPixels[i].y);
                                    ctx.lineTo(cur.x, cur.y);
                                    ctx.strokeStyle = pulseColor;
                                    ctx.lineWidth = 5 * scale;
                                    ctx.shadowBlur = 12 * scale;
                                    ctx.shadowColor = pulseColor;
                                    ctx.stroke();
                                    ctx.shadowBlur = 0;

                                    // Pulsating hexagonal nodes at each vertex
                                    coords.forEach((coord, i) => {
                                        const px = this._map.latLngToLayerPoint([coord[1], coord[0]]).subtract(topLeft);
                                        const pointRadius = 8 * scale;
                                        let pulseFactor = 0;

                                        const reached = (i <= cur.segmentIndex) ||
                                            (i === pathPixels.length - 1 && cur.segmentIndex === pathPixels.length - 2 && cur.segmentProgress >= 0.99);

                                        if (reached && pointStates[i].activatedTime === null) {
                                            pointStates[i].activatedTime = t;
                                        }
                                        if (pointStates[i].activatedTime !== null) {
                                            const elapsed = t - pointStates[i].activatedTime;
                                            pulseFactor = elapsed < pointPulsationDuration
                                                ? Math.sin(elapsed / pointPulsationDuration * Math.PI) * 1.7
                                                : 0;
                                        }

                                        const hexSize = pointRadius * (1 + pulseFactor * 0.5);
                                        const innerHex = hexSize * 0.6;

                                        ctx.save();
                                        ctx.translate(px.x, px.y);
                                        ctx.rotate(shouldAnimate ? t / 2000 : 0);

                                        // Outer hexagon
                                        ctx.beginPath();
                                        for (let j = 0; j < 6; j++) {
                                            const ang = (j / 6) * Math.PI * 2;
                                            ctx.lineTo(Math.cos(ang) * hexSize, Math.sin(ang) * hexSize);
                                        }
                                        ctx.closePath();
                                        ctx.strokeStyle = pulseColor;
                                        ctx.lineWidth = 2 * scale;
                                        ctx.shadowBlur = hexSize * 0.8;
                                        ctx.shadowColor = pulseColor;
                                        ctx.stroke();
                                        ctx.shadowBlur = 0;

                                        // Inner hexagon
                                        ctx.beginPath();
                                        for (let j = 0; j < 6; j++) {
                                            const ang = (j / 6) * Math.PI * 2;
                                            ctx.lineTo(Math.cos(ang) * innerHex, Math.sin(ang) * innerHex);
                                        }
                                        ctx.closePath();
                                        ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.4)`;
                                        ctx.fill();
                                        ctx.strokeStyle = pulseColor;
                                        ctx.lineWidth = 1 * scale;
                                        ctx.stroke();

                                        // Spokes center → vertices
                                        ctx.beginPath();
                                        for (let j = 0; j < 6; j++) {
                                            const ang = (j / 6) * Math.PI * 2;
                                            ctx.moveTo(0, 0);
                                            ctx.lineTo(Math.cos(ang) * innerHex, Math.sin(ang) * innerHex);
                                        }
                                        ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
                                        ctx.lineWidth = 0.8 * scale;
                                        ctx.stroke();

                                        // Central dot
                                        ctx.beginPath();
                                        ctx.arc(0, 0, hexSize * 0.1, 0, Math.PI * 2);
                                        ctx.fillStyle = 'white';
                                        ctx.shadowBlur = hexSize * 0.4;
                                        ctx.shadowColor = '#FFF';
                                        ctx.fill();
                                        ctx.shadowBlur = 0;

                                        ctx.restore();
                                    });
                                }
                            }
                        });

                        new LinePulseLayer().addTo(currentLayerGroup);
                    });
                }

                // Capa de Flujo Técnico (Technical Flow)
                if (style.symbolType === 'line_flow_technical') {
                    const flowFeatures = layer.geojsonData.features || [];
                    const COLORS = {
                        BASE_LINE: "#2C3E50",
                        FLOW_GLOW: "#00E5FF",
                        ARROW_COLOR: "#00E5FF",
                        ARROW_SHADOW: "rgba(0, 229, 255, 0.8)"
                    };

                    const TechnicalFlowLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-technical-flow-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0;
                            this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._sync();
                            this._startAnimation();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                            cancelAnimationFrame(this._animId);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () {
                            this._sync();
                            this._draw(performance.now());
                        },
                        _startAnimation: function () {
                            const loop = (t) => {
                                this._draw(t);
                                this._animId = requestAnimationFrame(loop);
                            };
                            this._animId = requestAnimationFrame(loop);
                        },
                        _draw: function (t) {
                            const canvas = this._container;
                            const ctx = canvas.getContext('2d');
                            if (!ctx || !this._map) return;

                            ctx.clearRect(0, 0, canvas.width, canvas.height);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);

                            flowFeatures.forEach(feature => {
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };
                                if (mergedStyle.symbolType !== 'line_flow_technical') return;

                                const scale = Math.pow(2, this._map.getZoom() - 15) * ((mergedStyle.weight || 5) / 5);
                                const shouldAnimate = mergedStyle.animate !== false;
                                const speedFactor = mergedStyle.animationSpeed || 1;

                                const userColor = mergedStyle.color || COLORS.FLOW_GLOW;
                                const rgb = hexToRgb(userColor);

                                const coords = feature.geometry.coordinates;
                                const pathPixels = coords.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));
                                if (pathPixels.length < 2) return;

                                // Lógica de Renderizado Exacta del Folium (Adaptada al requestAnimationFrame)
                                // 1. LÍNEA BASE CON BAJA OPACIDAD
                                ctx.beginPath();
                                ctx.moveTo(pathPixels[0].x, pathPixels[0].y);
                                for(let i=1; i<pathPixels.length; i++) ctx.lineTo(pathPixels[i].x, pathPixels[i].y);
                                ctx.strokeStyle = 'rgba(0, 255, 255, 0.08)';
                                ctx.lineWidth = 1 * scale; 
                                ctx.stroke();

                                // 2. MOTOR DE FLECHAS CON ESTELA
                                const arrowCount = 6;
                                const baseTime = shouldAnimate ? (t * 0.0003 * speedFactor) : 0; // Aproximación a time += 0.0003 por frame

                                for(let i=0; i < arrowCount; i++) {
                                    const progress = (baseTime + (i / arrowCount)) % 1;
                                    const point = getPointOnLine(pathPixels, progress);
                                    if(!point) continue;

                                    ctx.save();
                                    ctx.translate(point.x, point.y);
                                    ctx.rotate(point.angle);
                                    
                                    const fade = Math.sin(progress * Math.PI);
                                    
                                    // Dibujar las capas de la flecha con glowing effect
                                    for(let c=0; c<3; c++) {
                                        const offset = -c * 8 * scale; 
                                        const alpha = fade * (1 - c * 0.3); 
                                        const arrowSize = (6 - c) * scale;
                                        
                                        ctx.strokeStyle = `rgba(0, 255, 255, ${alpha})`;
                                        ctx.lineWidth = (2 - c*0.5) * scale; 
                                        ctx.lineCap = 'square';
                                        ctx.shadowBlur = (12 - c*3) * scale; 
                                        ctx.shadowColor = '#00FFFF';
                                        
                                        ctx.beginPath(); 
                                        ctx.moveTo(offset - arrowSize, -arrowSize); 
                                        ctx.lineTo(offset, 0); 
                                        ctx.lineTo(offset - arrowSize, arrowSize); 
                                        ctx.stroke();
                                    }
                                    
                                    // Dibujar núcleo/foco (Punto magenta)
                                    ctx.shadowBlur = 10 * scale; 
                                    ctx.shadowColor = '#FF00FF';
                                    ctx.fillStyle = `rgba(255, 0, 255, ${fade * 0.8})`;
                                    ctx.beginPath(); 
                                    ctx.arc(0, 0, 1.5 * scale, 0, Math.PI * 2); 
                                    ctx.fill(); 
                                    ctx.restore();
                                }
                            });
                        }
                    });

                    new TechnicalFlowLayer().addTo(currentLayerGroup);
                }

                // Capa de Huellas de Caminantes (Footprints)
                if (style.symbolType === 'line_footprints') {
                    const footprintFeatures = layer.geojsonData.features || [];
                    const walkersData = [];

                    footprintFeatures.forEach((feature, fIdx) => {
                        const featureStyle = { ...style, ...(feature.properties?.customStyle || {}) };
                        const currentSymbolType = featureStyle.symbolType || style.symbolType;
                        if (currentSymbolType !== 'line_footprints') return;

                        const coords = feature.geometry?.coordinates;
                        if (!coords || coords.length < 2) return;

                        const density = getSymbolDensity(featureStyle, 1);
                        const numFootprints = Math.max(10, Math.round(40 * density));
                        const footprints = [];
                        for (let i = 0; i < numFootprints; i++) {
                            footprints.push({
                                fixed_progress: i / (numFootprints - 1),
                                lateral_offset_factor: i % 2 === 0 ? 1 : -1,
                                step_index: i,
                                trail: 0.0,
                                rotation_offset: (Math.random() - 0.5) * 0.1
                            });
                        }

                        walkersData.push({
                            featureIdx: fIdx,
                            footprints: footprints,
                            walk_progress: 0
                        });
                    });

                    const LineFootprintsLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-footprints-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0;
                            this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._sync();
                            this._startAnimation();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                            cancelAnimationFrame(this._animId);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () {
                            this._sync();
                            this._draw(performance.now());
                        },
                        _startAnimation: function () {
                            const loop = (t) => {
                                this._draw(t);
                                this._animId = requestAnimationFrame(loop);
                            };
                            this._animId = requestAnimationFrame(loop);
                        },
                        _draw: function (t) {
                            const canvas = this._container;
                            const ctx = canvas.getContext('2d');
                            if (!ctx || !this._map) return;

                            ctx.clearRect(0, 0, canvas.width, canvas.height);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            const zoomScale = Math.pow(2, this._map.getZoom() - 19);

                            walkersData.forEach(data => {
                                const feature = footprintFeatures[data.featureIdx];
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };
                                if (mergedStyle.symbolType !== 'line_footprints') return;

                                const shouldAnimate = mergedStyle.animate !== false;
                                const speedFactor = mergedStyle.animationSpeed || 1;
                                const weightScale = (mergedStyle.weight || 10) / 10;
                                const scale = zoomScale * weightScale;

                                const color = mergedStyle.color || "#00FFFF";
                                const rgb = hexToRgb(color);

                                const coords = feature.geometry.coordinates;
                                const pathPixels = coords.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));
                                if (pathPixels.length < 2) return;

                                // Parámetros de caminata
                                const numWalkers = 6;
                                const spacingSteps = 6.5;
                                const walkSpeed = 0.035 * speedFactor;
                                const trailDecay = 0.012 * (shouldAnimate ? speedFactor : 1);

                                if (shouldAnimate) {
                                    data.walk_progress += walkSpeed;
                                }

                                // 1. Actualizar estelas (trails)
                                for (let w = 0; w < numWalkers; w++) {
                                    const walkerOffset = w * spacingSteps;
                                    data.footprints.forEach(fp => {
                                        let phase = data.walk_progress - walkerOffset - fp.step_index;
                                        const len = data.footprints.length;
                                        phase = ((phase % len) + len) % len;

                                        if (phase < 1.0) {
                                            const stepGlow = Math.pow(Math.sin(phase * Math.PI), 3);
                                            fp.trail = Math.max(fp.trail, stepGlow);
                                        }
                                    });
                                }

                                // 2. Dibujar huellas
                                data.footprints.forEach(fp => {
                                    fp.trail = Math.max(0, fp.trail - trailDecay);
                                    if (fp.trail <= 0.01) return;

                                    const pt = getPointOnLine(pathPixels, fp.fixed_progress);
                                    if (!pt) return;

                                    const lateral = 10 * scale;
                                    const x = pt.x + pt.nx * (fp.lateral_offset_factor * lateral);
                                    const y = pt.y + pt.ny * (fp.lateral_offset_factor * lateral);

                                    ctx.save();
                                    ctx.translate(x, y);
                                    ctx.rotate(pt.angle + Math.PI / 2 + fp.rotation_offset);

                                    const alpha = fp.trail;
                                    ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
                                    ctx.shadowBlur = 20 * scale;
                                    ctx.shadowColor = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;

                                    // Forma de la huella (dos elipses)
                                    // Parte superior (dedos/empeine)
                                    ctx.beginPath();
                                    ctx.ellipse(0, -4 * scale, 4 * scale, 6 * scale, 0, 0, Math.PI * 2);
                                    ctx.fill();

                                    // Parte inferior (talón)
                                    ctx.beginPath();
                                    ctx.ellipse(0, 4 * scale, 3 * scale, 3.5 * scale, 0, 0, Math.PI * 2);
                                    ctx.fill();

                                    ctx.restore();
                                });
                            });
                        }
                    });

                    new LineFootprintsLayer().addTo(currentLayerGroup);
                }

                // Capa de Tubería con Agua (Water Pipe)
                if (style.symbolType === 'water_pipe') {
                    const pipeFeatures = layer.geojsonData.features || [];
                    const waterData = [];
                    const weightFactor = (style.weight || 5) / 5;
                    const numParticles = Math.max(20, Math.round(300 * getSymbolDensity(style, 1) * weightFactor));

                    for (let i = 0; i < numParticles; i++) {
                        waterData.push({
                            progress: Math.random(),
                            speed: 0.001 + Math.random() * 0.002, // Velocidad de flujo más lenta (0.001 - 0.003)
                            size: 1.0 + Math.random() * 1.5,     // Tamaño de las partículas de agua (más finas) (1.0 - 2.5)
                            offset: (Math.random() - 0.5) * 8,    // Dispersión lateral para el ancho de la tubería (-4 a 4)
                            color: 'rgba(0, 120, 255, 0.7)'       // Partículas de color azul más estándar
                        });
                    }

                    // Helper: draw pulsating hex junction at a point
                    const drawPipeJunction = (ctx, x, y, size, color, glowColor, t, scale, shouldAnimate) => {
                        ctx.save();
                        ctx.translate(x, y);

                        const pulse = shouldAnimate ? (Math.sin(t / 200) + 1) / 2 : 0.5; // Pulsation effect
                        const currentSize = size * (0.8 + pulse * 0.2); // Pulsating size
                        const rotAngle = shouldAnimate ? t / 5000 : 0; // Slight rotation

                        // Outer hexagonal glow
                        ctx.beginPath();
                        for (let i = 0; i < 6; i++) {
                            const angle = (i / 6) * Math.PI * 2 + rotAngle; 
                            ctx.lineTo(Math.cos(angle) * currentSize, Math.sin(angle) * currentSize);
                        }
                        ctx.closePath();
                        ctx.strokeStyle = glowColor;
                        ctx.lineWidth = 1.5 * scale;
                        ctx.shadowBlur = 10 * scale * pulse;
                        ctx.shadowColor = glowColor;
                        ctx.stroke();
                        ctx.shadowBlur = 0;

                        // Inner hexagonal body
                        ctx.beginPath();
                        for (let i = 0; i < 6; i++) {
                            const angle = (i / 6) * Math.PI * 2 + rotAngle; // Consistent rotation
                            ctx.lineTo(Math.cos(angle) * currentSize * 0.7, Math.sin(angle) * currentSize * 0.7);
                        }
                        ctx.closePath();
                        ctx.fillStyle = color; // Metallic gray
                        ctx.strokeStyle = '#555555'; // Darker gray for border
                        ctx.lineWidth = 0.8 * scale;
                        ctx.fill();
                        ctx.stroke();

                        // Center glowing dot
                        ctx.fillStyle = glowColor;
                        ctx.shadowBlur = 5 * scale;
                        ctx.shadowColor = glowColor;
                        ctx.beginPath();
                        ctx.arc(0, 0, 2 * scale, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.restore();
                    };

                    const WaterPipeLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-waterpipe-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0;
                            this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._sync();
                            this._startAnimation();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                            cancelAnimationFrame(this._animId);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () {
                            this._sync();
                            this._draw(performance.now());
                        },
                        _startAnimation: function () {
                            const loop = (t) => {
                                this._draw(t);
                                this._animId = requestAnimationFrame(loop);
                            };
                            this._animId = requestAnimationFrame(loop);
                        },
                        _draw: function (t) {
                            const canvas = this._container;
                            const ctx = canvas.getContext('2d');
                            if (!ctx || !this._map) return;

                            ctx.clearRect(0, 0, canvas.width, canvas.height);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);

                            pipeFeatures.forEach(feature => {
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };
                                if (mergedStyle.symbolType !== 'water_pipe') return;

                                const coords = feature.geometry?.coordinates;
                                if (!coords || coords.length < 2) return;
                                const pathPixels = coords.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                const scale = Math.pow(2, this._map.getZoom() - 14) * ((mergedStyle.weight || 5) / 5);
                                const shouldAnimate = mergedStyle.animate !== false;
                                const speedFactor = mergedStyle.animationSpeed || 1;

                                ctx.globalCompositeOperation = 'source-over'; // Ensure pipe drawing is normal
                                ctx.lineCap = "round";
                                ctx.lineJoin = "round";

                                // 1. Draw the outer pipe structure (darker, shadow)
                                ctx.beginPath();
                                ctx.moveTo(pathPixels[0].x, pathPixels[0].y);
                                for(let i=1; i<pathPixels.length; i++) ctx.lineTo(pathPixels[i].x, pathPixels[i].y);
                                ctx.strokeStyle = "#333333"; // Dark gray for outer pipe
                                ctx.lineWidth = 10 * scale;
                                ctx.stroke();

                                // 2. Draw the main pipe body (medium gray)
                                ctx.beginPath();
                                ctx.moveTo(pathPixels[0].x, pathPixels[0].y);
                                for(let i=1; i<pathPixels.length; i++) ctx.lineTo(pathPixels[i].x, pathPixels[i].y);
                                ctx.strokeStyle = "#888888"; // Medium gray for pipe body
                                ctx.lineWidth = 8 * scale;
                                ctx.stroke();

                                // 3. Draw the inner pipe channel (lighter gray)
                                ctx.beginPath();
                                ctx.moveTo(pathPixels[0].x, pathPixels[0].y);
                                for(let i=1; i<pathPixels.length; i++) ctx.lineTo(pathPixels[i].x, pathPixels[i].y);
                                ctx.strokeStyle = "#CCCCCC"; // Light gray for inner channel
                                ctx.lineWidth = 6 * scale;
                                ctx.stroke();

                                // Clip the drawing context to the innermost pipe channel to contain particles
                                ctx.save(); // Save context state before clipping
                                ctx.beginPath();
                                ctx.moveTo(pathPixels[0].x, pathPixels[0].y);
                                for(let i=1; i<pathPixels.length; i++) ctx.lineTo(pathPixels[i].x, pathPixels[i].y);
                                ctx.lineWidth = 6 * scale; // Clip to the innermost line width
                                ctx.stroke(); // Stroke to define the path for clipping (it won't actually draw anything here due to the clip)
                                ctx.clip(); // Apply clipping

                                ctx.globalCompositeOperation = 'lighter'; // Effect of brightness for water particles

                                const waterColorOverride = mergedStyle.color;
                                
                                waterData.forEach(p => {
                                    if(shouldAnimate) {
                                        p.progress += p.speed * speedFactor;
                                        if (p.progress > 1) p.progress = 0; // Reiniciar al inicio de la ruta para flujo continuo
                                    }

                                    const pt = getPointOnLine(pathPixels, p.progress);
                                    if (!pt) return;

                                    // Offset lateral para la dispersión (grosor de la tubería)
                                    let curX = pt.x + pt.nx * (p.offset * scale);
                                    let curY = pt.y + pt.ny * (p.offset * scale);

                                    // Oscilación sutil para un efecto más dinámico
                                    const wobble = shouldAnimate ? Math.sin(t / 100 + p.progress * 15) * 1.0 * scale : 0;
                                    curX += wobble;

                                    const finalWaterColor = waterColorOverride ? `rgba(${hexToRgb(waterColorOverride).r}, ${hexToRgb(waterColorOverride).g}, ${hexToRgb(waterColorOverride).b}, 0.7)` : p.color;

                                    ctx.shadowBlur = 3 * scale; // Increased shadow blur for stronger glow
                                    ctx.shadowColor = finalWaterColor; // Color de la sombra igual al de la partícula
                                    ctx.fillStyle = finalWaterColor; // Color de la partícula (celeste)

                                    ctx.beginPath();
                                    ctx.arc(curX, curY, p.size * scale, 0, Math.PI * 2);
                                    ctx.fill();
                                });

                                ctx.restore(); // Restore context to remove clipping

                                ctx.globalCompositeOperation = 'source-over'; // Restore default composite mode

                                // Draw pulsating hexagonal junctions at start and end of pipe
                                const junctionSize = 12 * scale;
                                const junctionColor = '#777777'; // Metallic gray
                                const junctionGlow = waterColorOverride ? `rgba(${hexToRgb(waterColorOverride).r}, ${hexToRgb(waterColorOverride).g}, ${hexToRgb(waterColorOverride).b}, 0.7)` : 'rgba(0, 255, 255, 0.7)'; // Celeste glow

                                // Start junction
                                drawPipeJunction(ctx, pathPixels[0].x, pathPixels[0].y, junctionSize, junctionColor, junctionGlow, t, scale, shouldAnimate);
                                // End junction
                                drawPipeJunction(ctx, pathPixels[pathPixels.length - 1].x, pathPixels[pathPixels.length - 1].y, junctionSize, junctionColor, junctionGlow, t, scale, shouldAnimate);
                            });

                            ctx.globalCompositeOperation = 'source-over';
                        }
                    });

                    new WaterPipeLayer().addTo(currentLayerGroup);
                }

                // Capa de Camiones de Carga (Cargo Truck)
                if (style.symbolType === 'cargo_truck') {
                    const truckFeatures = layer.geojsonData.features || [];
                    const neonColors = ["#00f2ff", "#ff009d", "#00ff00", "#ffff00", "#ff6600", "#bc13fe"];

                    truckFeatures.forEach(feature => {
                        const coords = feature.geometry?.coordinates;
                        if (!coords || coords.length < 2) return;

                        const featureStyle = { ...style, ...(feature.properties?.customStyle || {}) };
                        const numTrucks = Math.max(1, Math.round(15 * getSymbolDensity(featureStyle, 1)));
                        const trucks = [];
                        for (let i = 0; i < numTrucks; i++) {
                            trucks.push({
                                progress: Math.random(),
                                speed: 0.0005 + Math.random() * 0.001,
                                direction: Math.random() > 0.5 ? 1 : -1,
                                color: neonColors[Math.floor(Math.random() * neonColors.length)],
                                history: []
                            });
                        }

                        const CargoTruckLayer = L.Layer.extend({
                            onAdd: function (map) {
                                this._map = map;
                                this._container = L.DomUtil.create('canvas', 'leaflet-cargotruck-layer');
                                this._container.style.position = 'absolute';
                                this._container.style.top = 0;
                                this._container.style.left = 0;
                                this._container.style.pointerEvents = 'none';
                                map.getPanes().overlayPane.appendChild(this._container);
                                map.on('move zoom viewreset', this._syncAndRedraw, this);
                                this._sync();
                                this._startAnimation();
                            },
                            onRemove: function (map) {
                                L.DomUtil.remove(this._container);
                                map.off('move zoom viewreset', this._syncAndRedraw, this);
                                cancelAnimationFrame(this._animId);
                            },
                            _sync: function () {
                                if (!this._map) return;
                                const size = this._map.getSize();
                                this._container.width = size.x;
                                this._container.height = size.y;
                                const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                                L.DomUtil.setPosition(this._container, topLeft);
                            },
                            _syncAndRedraw: function () {
                                this._sync();
                                this._draw(performance.now());
                            },
                            _startAnimation: function () {
                                const loop = (t) => {
                                    this._draw(t);
                                    this._animId = requestAnimationFrame(loop);
                                };
                                this._animId = requestAnimationFrame(loop);
                            },
                            _draw: function (t) {
                                const canvas = this._container;
                                const ctx = canvas.getContext('2d');
                                if (!ctx || !this._map) return;

                                ctx.clearRect(0, 0, canvas.width, canvas.height);
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };
                                if (mergedStyle.symbolType !== 'cargo_truck') return;

                                const scale = Math.pow(2, this._map.getZoom() - 17) * ((mergedStyle.weight || 5) / 5);
                                const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                                const shouldAnimate = mergedStyle.animate !== false;
                                const speedFactor = mergedStyle.animationSpeed || 1;

                                const roadPixels = coords.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                trucks.forEach(truck => {
                                    if (shouldAnimate) {
                                        truck.progress += truck.speed * truck.direction * speedFactor;
                                        if (truck.direction === 1 && truck.progress >= 1) {
                                            truck.direction = -1;
                                        } else if (truck.direction === -1 && truck.progress <= 0) {
                                            truck.direction = 1;
                                        }
                                        truck.progress = Math.max(0, Math.min(1, truck.progress));
                                    }

                                    const pt = getPointOnLine(roadPixels, truck.progress);
                                    if (!pt) return;

                                    const curX = pt.x;
                                    const curY = pt.y;

                                    // Manage history trail
                                    if (truck.history.length > 0) {
                                        const last = truck.history[truck.history.length - 1];
                                        const dist = Math.sqrt(Math.pow(curX - last.x, 2) + Math.pow(curY - last.y, 2));
                                        if (dist > 100 * scale) truck.history = [];
                                    }
                                    if (shouldAnimate) {
                                        truck.history.push({ x: curX, y: curY });
                                        if (truck.history.length > 40) truck.history.shift();
                                    }

                                    const truckColor = mergedStyle.color || truck.color;

                                    // Draw gradient trail first (behind truck)
                                    if (truck.history.length > 1) {
                                        ctx.beginPath();
                                        ctx.lineWidth = 5 * scale;
                                        ctx.lineCap = 'round';
                                        const tailGrad = ctx.createLinearGradient(
                                            truck.history[0].x, truck.history[0].y, curX, curY
                                        );
                                        tailGrad.addColorStop(0, 'transparent');
                                        tailGrad.addColorStop(0.8, truckColor + '80');
                                        tailGrad.addColorStop(1, truckColor + 'e6');
                                        ctx.strokeStyle = tailGrad;
                                        ctx.moveTo(truck.history[0].x, truck.history[0].y);
                                        for (let j = 1; j < truck.history.length; j++) {
                                            ctx.lineTo(truck.history[j].x, truck.history[j].y);
                                        }
                                        ctx.stroke();
                                    }

                                    // Draw truck body
                                    ctx.save();
                                    ctx.translate(curX, curY);
                                    ctx.rotate(pt.angle);

                                    const d = truck.direction;
                                    const bodyX = d === 1 ? -22 * scale : -18 * scale;
                                    const cabinX = d === 1 ? 18 * scale : -30 * scale;
                                    const windowX = d === 1 ? 20 * scale : -28 * scale;
                                    const w1X = d === 1 ? -16 * scale : 16 * scale;
                                    const w2X = d === 1 ? 6 * scale : -6 * scale;
                                    const w3X = d === 1 ? 22 * scale : -22 * scale;

                                    // Cargo body
                                    ctx.fillStyle = truckColor;
                                    ctx.shadowBlur = 15 * scale;
                                    ctx.shadowColor = truckColor;
                                    ctx.fillRect(bodyX, -9 * scale, 40 * scale, 18 * scale);

                                    // Cabin
                                    ctx.fillStyle = ColorLuminance(truckColor, -0.2);
                                    ctx.fillRect(cabinX, -7 * scale, 12 * scale, 14 * scale);

                                    // Window
                                    ctx.fillStyle = '#ADD8E6';
                                    ctx.fillRect(windowX, -5 * scale, 8 * scale, 10 * scale);

                                    // Wheels
                                    ctx.fillStyle = '#333333';
                                    ctx.shadowBlur = 5 * scale;
                                    ctx.shadowColor = 'rgba(0,0,0,0.5)';
                                    [w1X, w2X, w3X].forEach(wx => {
                                        ctx.beginPath();
                                        ctx.arc(wx, 9 * scale, 6 * scale, 0, Math.PI * 2);
                                        ctx.fill();
                                    });
                                    ctx.shadowBlur = 0;

                                    ctx.restore();
                                });
                            }
                        });

                        new CargoTruckLayer().addTo(currentLayerGroup);
                    });
                }

                // Capa de Cyber Street (Cyberpunk Road with Vehicles)
                if (style.symbolType === 'cyber_street') {
                    const roadFeatures = layer.geojsonData.features || [];
                    const numVehicles = 15;
                    const vehicles = [];

                    roadFeatures.forEach((feature, fIdx) => {
                        const coords = feature.geometry?.coordinates;
                        if (!coords || coords.length < 2) return;

                        for (let i = 0; i < numVehicles; i++) {
                            const lane = i < numVehicles / 2 ? 1 : -1;
                            vehicles.push({
                                featureIdx: fIdx,
                                lane: lane,
                                progress: Math.random(),
                                speed: 0.001 + Math.random() * 0.002,
                                color: lane === 1 ? "#00f2ff" : "#ff009d",
                                history: []
                            });
                        }
                    });

                    const CyberStreetLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-cyberstreet-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0;
                            this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            this._container.style.zIndex = 600;
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._sync();
                            this._startAnimation();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                            cancelAnimationFrame(this._animId);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () {
                            this._sync();
                            this._draw(performance.now());
                        },
                        _startAnimation: function () {
                            const loop = (t) => {
                                this._draw(t);
                                this._animId = requestAnimationFrame(loop);
                            };
                            this._animId = requestAnimationFrame(loop);
                        },
                        _draw: function (t) {
                            const ctx = this._container.getContext('2d');
                            if (!ctx || !this._map) return;

                            ctx.clearRect(0, 0, this._container.width, this._container.height);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);

                            vehicles.forEach(v => {
                                const feature = roadFeatures[v.featureIdx];
                                if (!feature) return;

                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };
                                if (mergedStyle.symbolType !== 'cyber_street') return;

                                const scale = Math.pow(2, this._map.getZoom() - 17) * (mergedStyle.weight / 10 || 1);
                                const shouldAnimate = mergedStyle.animate !== false;
                                const speedFactor = mergedStyle.animationSpeed || 1;
                                const coords = feature.geometry.coordinates;
                                const roadPixels = coords.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                if (shouldAnimate) {
                                    v.progress += v.speed * v.lane * speedFactor;
                                }

                                const pt = getPointOnLine(roadPixels, v.progress);
                                if (!pt) return;

                                const off = v.lane * (8 * scale);
                                const curX = pt.x + pt.nx * off;
                                const curY = pt.y + pt.ny * off;

                                if (v.history.length > 0) {
                                    var last = v.history[v.history.length - 1];
                                    var dist = Math.sqrt(Math.pow(curX - last.x, 2) + Math.pow(curY - last.y, 2));
                                    if (dist > 100 * scale) { v.history = []; }
                                }

                                if (shouldAnimate) {
                                    v.history.push({ x: curX, y: curY });
                                    if (v.history.length > 25) v.history.shift();
                                }

                                var vehicleColor = (typeof mergedStyle !== 'undefined' && mergedStyle.color) ? mergedStyle.color : v.color;

                                if (v.history.length > 1) {
                                    ctx.beginPath();
                                    ctx.lineWidth = 4 * scale;
                                    ctx.lineCap = "round";
                                    var grad = ctx.createLinearGradient(v.history[0].x, v.history[0].y, curX, curY);
                                    grad.addColorStop(0, "transparent");
                                    grad.addColorStop(1, vehicleColor);
                                    ctx.strokeStyle = grad;
                                    ctx.moveTo(v.history[0].x, v.history[0].y);
                                    for (var j = 1; j < v.history.length; j++) { ctx.lineTo(v.history[j].x, v.history[j].y); }
                                    ctx.stroke();
                                }

                                ctx.shadowBlur = 15 * scale;
                                ctx.shadowColor = vehicleColor;
                                ctx.fillStyle = "#ffffff";
                                ctx.beginPath();
                                ctx.arc(curX, curY, 2.5 * scale, 0, Math.PI * 2);
                                ctx.fill();
                                ctx.shadowBlur = 0;
                            });
                        }
                    });

                    new CyberStreetLayer().addTo(currentLayerGroup);
                }

                // Capa de Camino de Tierra y Polvo (Dirt Path)
                if (style.symbolType === 'dirt_path') {
                    const pathFeatures = layer.geojsonData.features || [];
                    const dustParticles = [];
                    const numDustParticles = 150;

                    pathFeatures.forEach((feature, fIdx) => {
                        const coords = feature.geometry?.coordinates;
                        if (!coords || coords.length < 2) return;

                        for (let i = 0; i < numDustParticles; i++) {
                            dustParticles.push({
                                featureIdx: fIdx,
                                progress: Math.random(),
                                speed: 0, // Estático
                                offset: (Math.random() - 0.5) * 12, // Rango de -6 a 6
                                size: 1.0 + Math.random() * 2.0, // Tamaño de 1 a 3
                                life: 1.0, // Fijo en 1.0
                                color: ["rgba(139, 69, 19, 0.7)", "rgba(160, 82, 45, 0.7)", "rgba(101, 67, 33, 0.7)"][Math.floor(Math.random() * 3)]
                            });
                        }
                    });

                    const DirtPathLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-dirtpath-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0;
                            this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            this._container.style.zIndex = 600;
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._sync();
                            this._startAnimation();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                            cancelAnimationFrame(this._animId);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () {
                            this._sync();
                            this._draw(performance.now());
                        },
                        _startAnimation: function () {
                            const loop = (t) => {
                                this._draw(t);
                                this._animId = requestAnimationFrame(loop);
                            };
                            this._animId = requestAnimationFrame(loop);
                        },
                        _draw: function (t) {
                            const ctx = this._container.getContext('2d');
                            if (!ctx || !this._map) return;

                            ctx.clearRect(0, 0, this._container.width, this._container.height);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);

                            pathFeatures.forEach(path => {
                                const customStyle = path.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };
                                if (mergedStyle.symbolType !== 'dirt_path') return;

                                const scale = Math.pow(2, this._map.getZoom() - 17) * (mergedStyle.weight / 10 || 1);
                                const shouldAnimate = mergedStyle.animate !== false;
                                const speedFactor = mergedStyle.animationSpeed || 1;

                                const coords = path.geometry.coordinates;
                                const pathPixels = coords.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                // 1. Dibuja el camino de tierra base (estático)
                                const pathColor = mergedStyle.color || "rgba(101, 67, 33, 0.8)";
                                ctx.lineCap = "round";
                                ctx.lineJoin = "round";
                                ctx.beginPath();
                                ctx.moveTo(pathPixels[0].x, pathPixels[0].y);
                                for (var i = 1; i < pathPixels.length; i++) ctx.lineTo(pathPixels[i].x, pathPixels[i].y);
                                ctx.strokeStyle = pathColor;
                                ctx.lineWidth = 15 * scale;
                                ctx.stroke();

                                // 2. Partículas de polvo (Controladas por animación)
                                const dustColorOverride = mergedStyle.color ? `rgba(${hexToRgb(mergedStyle.color).r}, ${hexToRgb(mergedStyle.color).g}, ${hexToRgb(mergedStyle.color).b}, 0.7)` : null;

                                dustParticles.forEach(p => {
                                    if (p.featureIdx !== pathFeatures.indexOf(path)) return;

                                    p.life = 1.0; // Estático según requerimiento

                                    const pt = getPointOnLine(pathPixels, p.progress);
                                    if (!pt) return;

                                    const curX = pt.x + pt.nx * (p.offset * scale);
                                    const curY = pt.y + pt.ny * (p.offset * scale);

                                    const finalDustColor = dustColorOverride || p.color;
                                    ctx.shadowBlur = 5 * scale * p.life;
                                    ctx.shadowColor = finalDustColor;
                                    ctx.fillStyle = finalDustColor;

                                    ctx.beginPath();
                                    ctx.arc(curX, curY, p.size * scale * p.life, 0, Math.PI * 2);
                                    ctx.fill();
                                });
                            });
                        }
                    });

                    new DirtPathLayer().addTo(currentLayerGroup);
                }

                // Capa de Red Eléctrica (Power Grid)
                if (style.symbolType === 'power_grid') {
                    const gridFeatures = layer.geojsonData.features || [];

                    const PowerGridLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-powergrid-layer');
                            this._container.style.position = 'absolute';
                            this._container.style.top = 0;
                            this._container.style.left = 0;
                            this._container.style.pointerEvents = 'none';
                            this._container.style.zIndex = 600;
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._sync();
                            this._draw();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () {
                            this._sync();
                            this._draw();
                        },
                        _draw: function () {
                            const ctx = this._container.getContext('2d');
                            if (!ctx || !this._map) return;

                            ctx.clearRect(0, 0, this._container.width, this._container.height);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);

                            gridFeatures.forEach(feature => {
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };
                                if (mergedStyle.symbolType !== 'power_grid') return;

                                const scale = Math.pow(2, this._map.getZoom() - 17) * (mergedStyle.weight / 10 || 1);
                                const coords = feature.geometry.coordinates;
                                if (!coords || coords.length < 2) return;
                                const pts = coords.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                                ctx.save();
                                ctx.lineCap = "round";
                                ctx.lineJoin = "round";

                                const gridColor = mergedStyle.color || "#00b4ff";
                                const gridRgb = hexToRgb(gridColor);

                                // 1. HALO DE ALTA TENSIÓN (Glow exterior)
                                ctx.shadowBlur = 15 * scale;
                                ctx.shadowColor = `rgba(${gridRgb.r}, ${gridRgb.g}, ${gridRgb.b}, 0.6)`;
                                ctx.strokeStyle = `rgba(${gridRgb.r}, ${gridRgb.g}, ${gridRgb.b}, 0.2)`;
                                ctx.lineWidth = 6 * scale;
                                ctx.beginPath();
                                ctx.moveTo(pts[0].x, pts[0].y);
                                for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                                ctx.stroke();

                                // 2. NÚCLEO CONDUCTOR (Luz central fría)
                                ctx.shadowBlur = 5 * scale;
                                ctx.shadowColor = "white";
                                ctx.strokeStyle = "rgba(180, 255, 255, 0.9)";
                                ctx.lineWidth = 1.5 * scale;
                                ctx.stroke();

                                // 3. POSTES / TRANSFORMADORES (Nodos tácticos)
                                pts.forEach(p => {
                                    ctx.shadowBlur = 10 * scale;
                                    ctx.shadowColor = gridColor;
                                    ctx.fillStyle = `rgba(${gridRgb.r}, ${gridRgb.g}, ${gridRgb.b}, 0.8)`;
                                    ctx.beginPath();
                                    ctx.arc(p.x, p.y, 3 * scale, 0, Math.PI * 2);
                                    ctx.fill();
                                });

                                ctx.restore();
                            });
                        }
                    });

                    new PowerGridLayer().addTo(currentLayerGroup);
                }

                // Capa de Flujo de Agua Artificial (Water Flow Particles) - Custom Folium Port
                if (style.symbolType === 'flow_water_particles') {
                    const features = layer.geojsonData.features || [];
                    const particles = [];
                    // Incorporar weightFactor para que tuberías anchas tengan más partículas y finas menos, manteniendo calidad visual.
                    const weightFactor = (style.weight || 5) / 5;
                    const numParticles = Math.max(20, Math.round(250 * getSymbolDensity(style, 1) * weightFactor));

                    for (let i = 0; i < numParticles; i++) {
                        particles.push({
                            progress: Math.random(),
                            speed: 0.0008 + Math.random() * 0.0017, // 0.0008 a 0.0025
                            size: 1.0 + Math.random() * 2.0,        // 1.0 a 3.0
                            offset: (Math.random() - 0.5) * 8,      // Dispersión lateral -4 a 4
                            color: "rgba(0, 200, 255, 0.7)"
                        });
                    }

                    const WaterFlowParticlesLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-water-flow-layer');
                            this._ctx = this._container.getContext('2d');
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._syncAndRedraw, this);
                            this._sync();
                            this._startAnimation();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._syncAndRedraw, this);
                            cancelAnimationFrame(this._animId);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _syncAndRedraw: function () {
                            this._sync();
                            this._draw(performance.now());
                        },
                        _startAnimation: function () {
                            const loop = (t) => {
                                this._draw(t);
                                this._animId = requestAnimationFrame(loop);
                            };
                            this._animId = requestAnimationFrame(loop);
                        },
                        _draw: function (t) {
                            const ctx = this._ctx;
                            const map = this._map;
                            if (!ctx || !map) return;

                            ctx.clearRect(0, 0, this._container.width, this._container.height);
                            const topLeft = map.containerPointToLayerPoint([0, 0]);

                            features.forEach(feature => {
                                if (!feature.geometry || (feature.geometry.type !== 'LineString' && feature.geometry.type !== 'MultiLineString')) return;

                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };
                                
                                // Escala base de Folium (zoom-14) * el multiplicador del grosor seleccionado por el usuario en el editor
                                const scale = Math.pow(2, map.getZoom() - 14) * ((mergedStyle.weight || 5) / 5);
                                const shouldAnimate = mergedStyle.animate !== false; // Funciona como el 'isAnimationPaused' del script original
                                const speedFactor = mergedStyle.animationSpeed || 1;
                                
                                const userColorValue = mergedStyle.color;
                                const baseColorRGB = userColorValue ? hexToRgb(userColorValue) : null;

                                const allPaths = feature.geometry.type === 'MultiLineString' ? feature.geometry.coordinates : [feature.geometry.coordinates];

                                allPaths.forEach(coords => {
                                    const pixels = coords.map(c => map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));
                                    if (pixels.length < 2) return;

                                    // 1. Base Line (sutil)
                                    ctx.globalCompositeOperation = 'source-over';
                                    ctx.beginPath();
                                    ctx.moveTo(pixels[0].x, pixels[0].y);
                                    for (let i = 1; i < pixels.length; i++) ctx.lineTo(pixels[i].x, pixels[i].y);
                                    
                                    // Base oscuro semi-transparente como en el Folium original, pero adaptable al color de usuario si cambia
                                    ctx.strokeStyle = baseColorRGB ? `rgba(${baseColorRGB.r}, ${baseColorRGB.g}, ${baseColorRGB.b}, 0.3)` : "rgba(0, 100, 200, 0.3)";
                                    ctx.lineWidth = 8 * scale;
                                    ctx.lineCap = "round";
                                    ctx.lineJoin = "round";
                                    ctx.stroke();

                                    // 2. Flow Particles
                                    ctx.globalCompositeOperation = 'lighter'; // Efecto de brillo
                                    particles.forEach(p => {
                                        if (shouldAnimate) {
                                            p.progress += p.speed * speedFactor;
                                            if (p.progress > 1) p.progress = 0;
                                        }

                                        const pt = getPointOnLine(pixels, p.progress);
                                        if (!pt) return;

                                        let curX = pt.x + pt.nx * (p.offset * scale);
                                        let curY = pt.y + pt.ny * (p.offset * scale);

                                        // Oscilación sutil usando the logical flag of Folium
                                        const wobble = shouldAnimate ? Math.sin(t / 100 + p.progress * 15) * 1.0 * scale : 0;
                                        curX += wobble;

                                        const finalParticleColor = baseColorRGB ? `rgba(${baseColorRGB.r}, ${baseColorRGB.g}, ${baseColorRGB.b}, 0.7)` : p.color;

                                        ctx.shadowBlur = 5 * scale;
                                        ctx.shadowColor = finalParticleColor;
                                        ctx.fillStyle = finalParticleColor;

                                        ctx.beginPath();
                                        ctx.arc(curX, curY, p.size * scale, 0, Math.PI * 2);
                                        ctx.fill();
                                    });
                                });
                            });
                            ctx.globalCompositeOperation = 'source-over';
                        }
                    });

                    new WaterFlowParticlesLayer().addTo(currentLayerGroup);
                }

                // Capa de Ciclovía Animada (Bike Path) - Custom Folium Port
                if (style.symbolType === 'bike_path_animated') {
                    const features = layer.geojsonData.features || [];
                    const cyclists = [];
                    const numCyclists = Math.round(12 * getSymbolDensity(style, 1));

                    for (let i = 0; i < numCyclists; i++) {
                        cyclists.push({
                            t: Math.random(),
                            speed: 0.00015 + Math.random() * 0.00025
                            // El color se asignará dinámicamente en el bucle render para respetar Custom Styles
                        });
                    }

                    const BikePathLayer = L.Layer.extend({
                        onAdd: function (map) {
                            this._map = map;
                            this._container = L.DomUtil.create('canvas', 'leaflet-bike-path-layer');
                            this._ctx = this._container.getContext('2d');
                            map.getPanes().overlayPane.appendChild(this._container);
                            map.on('move zoom viewreset', this._sync, this);
                            this._sync();
                            this._startAnimation();
                        },
                        onRemove: function (map) {
                            L.DomUtil.remove(this._container);
                            map.off('move zoom viewreset', this._sync, this);
                            cancelAnimationFrame(this._animId);
                        },
                        _sync: function () {
                            if (!this._map) return;
                            const size = this._map.getSize();
                            this._container.width = size.x;
                            this._container.height = size.y;
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            L.DomUtil.setPosition(this._container, topLeft);
                        },
                        _startAnimation: function () {
                            const loop = (t) => {
                                this._draw(t);
                                this._animId = requestAnimationFrame(loop);
                            };
                            this._animId = requestAnimationFrame(loop);
                        },
                        _drawBike: function (ctx, x, y, angle, size, color, scale) {
                            ctx.save();
                            ctx.translate(x, y);
                            ctx.rotate(angle);
                            ctx.strokeStyle = color;
                            ctx.lineWidth = 1.5 * scale;

                            // Wheels
                            ctx.beginPath();
                            ctx.arc(-size, size / 2, size / 2.5, 0, Math.PI * 2);
                            ctx.stroke();
                            ctx.beginPath();
                            ctx.arc(size, size / 2, size / 2.5, 0, Math.PI * 2);
                            ctx.stroke();

                            // Frame
                            ctx.beginPath();
                            ctx.moveTo(-size, size / 2);
                            ctx.lineTo(0, -size / 2);
                            ctx.lineTo(size, size / 2);
                            ctx.moveTo(0, -size / 2);
                            ctx.lineTo(size / 2, -size);
                            ctx.stroke();

                            // Glow
                            ctx.shadowBlur = 10 * scale;
                            ctx.shadowColor = color;
                            ctx.stroke();
                            ctx.restore();
                        },
                        _draw: function (t) {
                            const ctx = this._ctx;
                            const map = this._map;
                            if (!ctx || !map) return;

                            ctx.clearRect(0, 0, this._container.width, this._container.height);
                            const topLeft = map.containerPointToLayerPoint([0, 0]);
                            features.forEach(feature => {
                                if (!feature.geometry || (feature.geometry.type !== 'LineString' && feature.geometry.type !== 'MultiLineString')) return;
                                
                                const customStyle = feature.properties.customStyle || {};
                                const mergedStyle = { ...style, ...customStyle };
                                
                                // Adaptabilidad de tamaño: Multiplicar escala base por ponderador del grosor en píxeles.
                                // Esto aumenta el tamaño del ciclista según el PX del grosor "weight".
                                const scale = Math.pow(2, map.getZoom() - 17) * ((mergedStyle.weight || 5) / 5);
                                const shouldAnimate = mergedStyle.animate !== false;
                                const speedFactor = mergedStyle.animationSpeed || 1;
                                
                                const userColorValue = mergedStyle.color || '#32ff64';
                                const baseColorRGB = hexToRgb(userColorValue);

                                const allPaths = feature.geometry.type === 'MultiLineString' ? feature.geometry.coordinates : [feature.geometry.coordinates];

                                allPaths.forEach(coords => {
                                    const pixels = coords.map(c => map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));
                                    if (pixels.length < 2) return;

                                    // 1. Path highlight (Base)
                                    ctx.beginPath();
                                    ctx.moveTo(pixels[0].x, pixels[0].y);
                                    for (let i = 1; i < pixels.length; i++) ctx.lineTo(pixels[i].x, pixels[i].y);
                                    
                                    ctx.strokeStyle = baseColorRGB ? `rgba(${baseColorRGB.r}, ${baseColorRGB.g}, ${baseColorRGB.b}, 0.15)` : "rgba(50, 255, 100, 0.15)";
                                    ctx.lineWidth = 10 * scale;
                                    ctx.lineCap = "round";
                                    ctx.lineJoin = "round";
                                    ctx.stroke();

                                    // 2. Cyclists
                                    cyclists.forEach(c => {
                                        if (shouldAnimate) {
                                            c.t = (c.t + c.speed * speedFactor) % 1;
                                        }

                                        const pt = getPointOnLine(pixels, c.t);
                                        if (pt) {
                                            const cyclistColor = userColorValue;
                                            this._drawBike(ctx, pt.x, pt.y, pt.angle, 4 * scale, cyclistColor, scale);
                                        }
                                    });
                                });
                            });
                        }
                    });

                    new BikePathLayer().addTo(currentLayerGroup);
                }

                // === SYNC AUTOMÁTICO HACIA LAYER_CONTROLLER ===
                if (window.layerController && layer.id) {
                    let ctrlLayer = window.layerController.layers.find(l => l.id === layer.id);
                    const layerColor = style.color || style.fillColor || '#38bdf8';
                    const layerGroup = layer.group || 'Capas Vectoriales';

                    if (!ctrlLayer) {
                        window.layerController.addLayer({
                            id: layer.id,
                            name: layer.name || 'Capa sin nombre',
                            group: layerGroup,
                            layerRef: geoJsonLayer,
                            color: layerColor
                        });
                    } else {
                        ctrlLayer.layerRef = geoJsonLayer;
                        ctrlLayer.color = layerColor;
                        ctrlLayer.group = layerGroup;
                    }
                }

                // --- FINALIZAR: Agregar el grupo de esta capa a la escena y registrar instancia ---
                currentLayerGroup.addTo(layersRef.current.gisGroup);
                instances[layer.id] = { group: currentLayerGroup, styleHash, dataHash };
            } catch (error) {
                console.error('GIS layer render error:', layer?.name || layer?.id, error);
            }
        });
    }, [gisLayers, layerStyles, selectedFeatureMap, vectorToolId, onVectorMapEvent]);

    // EFECTO: Motor de Etiquetado Profesional
    React.useEffect(() => {
        if (!mapRef.current) return;
        if (layersRef.current.labelingGroup) layersRef.current.labelingGroup.clearLayers();
        else layersRef.current.labelingGroup = L.layerGroup().addTo(mapRef.current);

        if (!labelStyle || !labelStyle.enabled) return;

        // Collect and filter features to label based on targetLayerId
        let allFeatures = [];
        if (labelStyle.targetLayerId === 'all') {
            allFeatures = (gisLayers || []).flatMap(layer => layer.geojsonData.features || []);
        } else {
            const target = (gisLayers || []).find(l => l.id === labelStyle.targetLayerId);
            if (target) allFeatures = target.geojsonData.features || [];
        }
        
        if (allFeatures.length === 0) return;

        const currentLabelStyle = labelStyle || {
            targetLayerId: 'all',
            expression: '$feature.name',
            font: { family: 'Inter', size: 12, color: '#FFFFFF', weight: 'bold' },
            halo: { color: '#000000', size: 3 },
            placement: { position: 'best_fit', offsetX: 0, offsetY: 0, rotation: 0 }
        };

        const labelingInstance = new LabelingLayer({
            features: allFeatures,
            style: currentLabelStyle
        });

        layersRef.current.labelingGroup.addLayer(labelingInstance);
    }, [gisLayers, labelStyle]);


    // Preview temporal de herramientas vectoriales
    React.useEffect(() => {
        if (!mapRef.current) return;
        if (layersRef.current.vectorPreviewGroup) layersRef.current.vectorPreviewGroup.clearLayers();
        else layersRef.current.vectorPreviewGroup = L.layerGroup().addTo(mapRef.current);

        if (!vectorPreview?.geojson) return;

        L.geoJSON(vectorPreview.geojson, {
            style: {
                color: '#22d3ee',
                weight: 3,
                opacity: 0.9,
                fillColor: '#22d3ee',
                fillOpacity: 0.16,
                dashArray: '8,5'
            },
            interactive: false,
            pointToLayer: (_f, ll) => L.circleMarker(ll, {
                radius: 7,
                fillColor: '#22d3ee',
                color: '#cffafe',
                weight: 2,
                fillOpacity: 0.9,
                interactive: false
            })
        }).addTo(layersRef.current.vectorPreviewGroup);
    }, [vectorPreview]);

    // Renderizado de Riesgo
    React.useEffect(() => {
        if (!mapRef.current || !riskLayers) return;
        if (layersRef.current.riskGroup) layersRef.current.riskGroup.clearLayers();
        else layersRef.current.riskGroup = L.layerGroup().addTo(mapRef.current);

        riskLayers.forEach(layer => {
            L.geoJSON(layer, {
                style: { color: layer.properties?.color || '#FF0000', weight: 3, fillOpacity: 0 },
                interactive: false
            }).addTo(layersRef.current.riskGroup);
        });
    }, [riskLayers]);

    // Capa de Simulación: Polígonos y Bordes
    React.useEffect(() => {
        if (!mapRef.current) return;
        if (layersRef.current.simGroup) layersRef.current.simGroup.clearLayers();
        else layersRef.current.simGroup = L.layerGroup().addTo(mapRef.current);

        const actualPolygon = activeHazardPolygon || (riskLayers && riskLayers.length > 0 ? riskLayers[0] : null);

        if (isMovementActive && actualPolygon) {
            const color = (hazardType === 'incendio' || hazardType === 'incandecente' || hazardType === 'lava' || hazardType === 'tormenta') ? '#f59e0b' : '#3b82f6';

            // OPTIMIZACIÓN: Solo crear la capa si no existe, luego usar setStyle
            if (!layersRef.current.pulsantPolygon) {
                layersRef.current.pulsantPolygon = L.geoJSON(actualPolygon, {
                    style: {
                        color: color,
                        weight: 4,
                        opacity: 0.8,
                        fillOpacity: 0,
                        dashArray: '10, 10'
                    },
                    interactive: false
                }).addTo(layersRef.current.simGroup);
            } else {
                layersRef.current.pulsantPolygon.setStyle({
                    weight: 4 + Math.sin(localAnimPhase / 5) * 2,
                    dashOffset: localAnimPhase.toString()
                });
            }
        } else {
            layersRef.current.pulsantPolygon = null;
        }

        // VISUALIZACIÓN DE CONTROLADORES (Puntos de origen, aceleradores, frenos)
        const ts = window.threatSimulation;
        if (ts) {
            // Orígenes
            (ts.originControllers || []).forEach((oc, idx) => {
                if (oc.type === 'point' && oc.coord) {
                    L.marker(oc.coord, {
                        interactive: false,
                        icon: L.divIcon({
                            className: 'custom-div-icon',
                            html: `<div class="animate-pulse" style="background: #ef4444; width: 14px; height: 14px; border: 2px solid white; border-radius: 50%; box-shadow: 0 0 15px #ef4444; display: flex; align-items: center; justify-content: center;"><i class="bi bi-fire" style="color: white; font-size: 8px;"></i></div>`,
                            iconSize: [14, 14],
                            iconAnchor: [7, 7]
                        })
                    }).addTo(layersRef.current.simGroup);
                } else if (oc.type === 'line' && oc.coords) {
                    L.polyline(oc.coords, { color: '#ef4444', weight: 4, dashArray: '5,5', opacity: 0.8, interactive: false }).addTo(layersRef.current.simGroup);
                }
            });

        }
    }, [isMovementActive, hazardType, riskLayers, activeHazardPolygon, drawingMode, vectorToolId, controllerUpdateId]);

    // Capa de Simulacion: Particulas Avanzadas (Movido a hazard-simulation.js)
    React.useEffect(() => {
        if (!mapRef.current) return;
        const map = mapRef.current;
        const actualPolygon = activeHazardPolygon || (riskLayers && riskLayers.length > 0 ? riskLayers[0] : null);

        if (isMovementActive && actualPolygon && window.ThreatSimulationVisuals) {
            window.ThreatSimulationVisuals.start(map, {
                hazardType,
                hazardDirection,
                particleSpeed,
                actualPolygon
            });
        } else if (window.ThreatSimulationVisuals) {
            window.ThreatSimulationVisuals.stop(map);
        }

        return () => {
            if (window.ThreatSimulationVisuals) window.ThreatSimulationVisuals.stop(map);
        };
    }, [isMovementActive, hazardType, riskLayers, activeHazardPolygon, particleSpeed, hazardDirection]);




    return (
        <div style={{ width: '100%', height: '100%', position: 'relative', background: '#020617' }}>
            <div
                ref={mapContainerRef}
                style={{
                    width: '100%',
                    height: '100%',
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    // When 3D mode is active, Leaflet should be visually hidden but still mounted
                    opacity: activeSidebar === '3d' || is3DPersistent ? 0 : 1,
                    pointerEvents: activeSidebar === '3d' || is3DPersistent ? 'none' : 'auto',
                    transition: 'opacity 0.3s ease-in-out',
                    zIndex: 1
                }}
            />

            <div className={`absolute bottom-4 left-4 z-[1000] p-2 bg-slate-950/80 backdrop-blur-md rounded-xl border border-white/5 shadow-xl transition-opacity ${activeSidebar === '3d' ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
                <div className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
                    <span className="text-[7px] font-black uppercase tracking-[0.2em] text-white">Engine Signal Active</span>
                </div>
            </div>
            {vectorToolId && activeSidebar !== '3d' && (
                <div className="absolute top-8 right-8 z-[1000] bg-cyan-600/95 px-5 py-2 rounded-xl text-white font-black text-[10px] shadow-2xl border border-cyan-300 uppercase tracking-[0.2em] flex items-center gap-2">
                    <i className="bi bi-tools"></i>
                    Herramienta activa: {(window.getVectorToolDefinition?.(vectorToolId)?.name || vectorToolId)}
                </div>
            )}
            {drawingMode && activeSidebar !== '3d' && (
                <div className="absolute top-10 left-1/2 -translate-x-1/2 z-[1000] bg-blue-700/95 px-5 py-2.5 rounded-2xl text-white font-black text-[10px] shadow-2xl border-2 border-blue-400 uppercase tracking-widest flex flex-col items-center gap-1 pointer-events-none">
                    <div className="flex items-center gap-2">
                        <span className="w-2 h-2 bg-white rounded-full animate-ping"></span>
                        <span>MODO DIBUJO: {drawingMode === 'point' ? '📍 PUNTO' : drawingMode === 'line' ? '📏 LÍNEA' : '🔷 POLÍGONO'}</span>
                    </div>
                    <span className="text-blue-200 text-[8px] font-normal normal-case tracking-normal">
                        {drawingMode === 'point'
                            ? 'Clic en el mapa para colocar puntos. Salir del modo para confirmar.'
                            : 'Clic = añadir vértice · Enter / Doble-clic / Clic derecho = finalizar · Esc = cancelar trazo'}
                    </span>
                </div>
            )}

            {activeSidebar !== '3d' && (
                <BasemapSelector current={basemap} onChange={onBasemapChange} />
            )}

            {/* Inyección del Visor 3D MapLibre al nivel de contenedor hermano para que puedan superponerse */}
            {window.MapLibreView && (
                <window.MapLibreView isVisible={activeSidebar === '3d' || window.geodesPersistent3D} />
            )}

            {/* North Arrow - ArcGIS Pro Style */}
            <div className="absolute top-20 right-4 z-[1000] pointer-events-none flex flex-col items-center gap-1">
                <div className="text-[9px] font-black text-white/40 tracking-widest">N</div>
                <div 
                    className="w-1 h-8 bg-gradient-to-t from-red-600 to-white rounded-full shadow-lg"
                    style={{ 
                        transform: `rotate(${-((mouseCoords.zoom - 12) * 2)}deg)`, // Simulation only if bearing is not tracked
                        transition: 'transform 0.3s ease'
                    }}
                ></div>
            </div>

            {/* Coordinate Display Bar - ArcGIS Pro Style */}
            <div className="absolute bottom-0 left-0 right-0 h-6 bg-slate-950/90 backdrop-blur-md border-t border-slate-800 z-[1000] flex items-center px-4 justify-between pointer-events-none">
                <div className="flex gap-4 items-center">
                    <div className="flex gap-2 items-center">
                        <span className="text-[7px] font-black text-slate-500 uppercase tracking-widest">Lat:</span>
                        <span className="text-[10px] font-mono text-cyan-400 w-20">{mouseCoords.lat.toFixed(6)}°</span>
                    </div>
                    <div className="flex gap-2 items-center border-l border-slate-800 pl-4">
                        <span className="text-[7px] font-black text-slate-500 uppercase tracking-widest">Lon:</span>
                        <span className="text-[10px] font-mono text-cyan-400 w-20">{mouseCoords.lng.toFixed(6)}°</span>
                    </div>
                    <div className="flex gap-2 items-center border-l border-slate-800 pl-4">
                        <span className="text-[7px] font-black text-slate-500 uppercase tracking-widest">Escala:</span>
                        <span className="text-[10px] font-mono text-amber-400">1 : {Math.round(591657550.5 / Math.pow(2, mouseCoords.zoom || 12))}</span>
                    </div>
                </div>
                <div className="flex gap-4 items-center">
                    <div className="flex gap-2 items-center border-r border-slate-800 pr-4">
                        <span className="text-[9px] font-black text-indigo-400 uppercase tracking-tighter">EPSG:4326 | WGS84</span>
                    </div>
                    <div className="text-[8px] font-bold text-slate-600 uppercase">GeoDesigner Core v12.7 Engine</div>
                </div>
            </div>
        </div>
    );

});

// ========================================================================
// COMPONENTE: BasemapSelector (Botón de Capas Flotante)
// ========================================================================
function BasemapSelector({ current, onChange }) {
    const [isOpen, setIsOpen] = React.useState(false);
    const containerRef = React.useRef(null);

    const options = [
        { id: 'dark', name: 'Carto Dark', icon: 'bi-moon-stars-fill' },
        { id: 'light', name: 'Carto Light', icon: 'bi-brightness-high-fill' },
        { id: 'voyager', name: 'Voyager', icon: 'bi-compass-fill' },
        { id: 'satellite', name: 'Satélite', icon: 'bi-globe-central-south-asia' },
        { id: 'terrain', name: 'Terreno', icon: 'bi-mountain' }
    ];

    React.useEffect(() => {
        const handleClickOutside = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    return (
        <div ref={containerRef} className="absolute top-4 right-4 z-[1001] flex flex-col items-end">
            <button
                onClick={() => setIsOpen(!isOpen)}
                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-300 shadow-2xl border ${isOpen ? 'bg-indigo-600 border-indigo-400 text-white scale-110' : 'bg-slate-900/80 backdrop-blur-md border-white/10 text-blue-400 hover:border-blue-500/50 hover:text-white'}`}
                title="Cambiar Mapa Base"
            >
                <i className={`bi ${isOpen ? 'bi-x-lg' : 'bi-layers-fill'} text-lg`}></i>
            </button>

            <div className={`mt-3 flex flex-col gap-2 transition-all duration-500 origin-top-right ${isOpen ? 'scale-100 opacity-100' : 'scale-90 opacity-0 pointer-events-none'}`}>
                {options.map((opt) => (
                    <button
                        key={opt.id}
                        onClick={() => {
                            onChange(opt.id);
                            setIsOpen(false);
                        }}
                        className={`group flex items-center gap-3 px-4 py-2.5 rounded-xl border transition-all duration-300 backdrop-blur-xl ${current === opt.id ? 'bg-indigo-600/90 border-indigo-400 text-white shadow-[0_0_20px_rgba(79,70,229,0.4)]' : 'bg-slate-900/90 border-white/5 text-slate-400 hover:bg-slate-800 hover:border-white/20 hover:text-white'}`}
                    >
                        <i className={`bi ${opt.icon} text-sm ${current === opt.id ? 'text-white' : 'text-slate-500 group-hover:text-blue-400'}`}></i>
                        <span className="text-[10px] font-black uppercase tracking-widest whitespace-nowrap">{opt.name}</span>
                        {current === opt.id && (
                            <div className="w-1.5 h-1.5 bg-white rounded-full animate-pulse ml-auto"></div>
                        )}
                    </button>
                ))}
            </div>
        </div>
    );
}
