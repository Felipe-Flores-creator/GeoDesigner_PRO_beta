// ========================================================================
// COMPONENTE: MAPVIEW (Visor Cartográfico SIG Profesional con Dibujo)
// ========================================================================
window.MapView = function MapView({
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
    selectedFeatureMap,
    vectorPreview,
    vectorToolId,
    vectorDrawMode,
    vectorCursor,
    onVectorMapEvent,
    isMovementActive,
    hazardType,
    hazardDirection,
    particleSpeed
}) {
    const mapContainerRef = React.useRef(null);
    const mapRef = React.useRef(null);
    const layersRef = React.useRef({
        baselayers: {},
        activeBasemap: 'dark',
        rasterGroup: null,
        gisGroup: null,
        riskGroup: null,
        simGroup: null,
        animId: null,
        drawGroup: null,
        vectorPreviewGroup: null,
        vectorDrawGroup: null
    });

    const [animPhase, setAnimPhase] = React.useState(0);
    const clampByte = (value) => Math.max(0, Math.min(255, Math.round(value)));
    const normalizeBandValue = (value, min, max) => {
        if (value == null || Number.isNaN(value)) return 0;
        const safeMin = Number.isFinite(min) ? min : value;
        const safeMax = Number.isFinite(max) ? max : value + 1;
        const range = safeMax - safeMin || 1;
        return Math.max(0, Math.min(1, (value - safeMin) / range));
    };

    const indexToColor = (indexValue, alpha = 0.9) => {
        const v = Math.max(-1, Math.min(1, Number(indexValue) || 0));
        if (v < -0.2) return `rgba(239, 68, 68, ${alpha})`;
        if (v < 0.1) return `rgba(251, 191, 36, ${alpha})`;
        if (v < 0.4) return `rgba(52, 211, 153, ${alpha})`;
        return `rgba(22, 163, 74, ${alpha})`;
    };

    const createGeoRasterColorFn = (rasterLayer) => {
        const georaster = rasterLayer?.georaster;
        const mins = georaster?.mins || [];
        const maxs = georaster?.maxs || [];
        const alpha = Number(rasterLayer?.opacity ?? 0.85);
        const mode = rasterLayer?.processMode || 'original';

        return (values) => {
            if (!values || values.every((v) => v == null || Number.isNaN(v))) return null;

            if (mode === 'ndvi') {
                const red = Number(values[2]);
                const nir = Number(values[3]);
                if (!Number.isFinite(red) || !Number.isFinite(nir)) return null;
                const ndvi = (nir - red) / ((nir + red) || 1);
                return indexToColor(ndvi, alpha);
            }

            if (mode === 'ndwi') {
                const green = Number(values[1]);
                const nir = Number(values[3]);
                if (!Number.isFinite(green) || !Number.isFinite(nir)) return null;
                const ndwi = (green - nir) / ((green + nir) || 1);
                return indexToColor(ndwi, alpha);
            }

            if (mode === 'ndbr') {
                const nir = Number(values[3]);
                const swir = Number(values[4]);
                if (!Number.isFinite(nir) || !Number.isFinite(swir)) return null;
                const ndbr = (nir - swir) / ((nir + swir) || 1);
                return indexToColor(ndbr, alpha);
            }

            const rNorm = normalizeBandValue(values[0], mins[0], maxs[0]);
            const gNorm = normalizeBandValue(values[1] ?? values[0], mins[1] ?? mins[0], maxs[1] ?? maxs[0]);
            const bNorm = normalizeBandValue(values[2] ?? values[0], mins[2] ?? mins[0], maxs[2] ?? maxs[0]);

            if (mode === 'invert') {
                return `rgba(${255 - clampByte(rNorm * 255)}, ${255 - clampByte(gNorm * 255)}, ${255 - clampByte(bNorm * 255)}, ${alpha})`;
            }

            return `rgba(${clampByte(rNorm * 255)}, ${clampByte(gNorm * 255)}, ${clampByte(bNorm * 255)}, ${alpha})`;
        };
    };

    // Motor de Dibujo Legacy (sidebar izquierdo)
    React.useEffect(() => {
        if (!mapRef.current || vectorToolId) return;
        if (!layersRef.current.drawGroup) {
            layersRef.current.drawGroup = L.featureGroup().addTo(mapRef.current);
        }

        const map = mapRef.current;
        let points = [];
        let tempGraphic = null;

        const clearTemp = () => {
            if (tempGraphic) { map.removeLayer(tempGraphic); tempGraphic = null; }
        };

        if (!drawingMode) {
            clearTemp();
            return;
        }

        const onClick = (e) => {
            const ll = e.latlng;
            if (drawingMode === 'point') {
                const geo = { type: 'Feature', geometry: { type: 'Point', coordinates: [ll.lng, ll.lat] }, properties: {} };
                if (window.onMapDrawingComplete) window.onMapDrawingComplete({ type: 'FeatureCollection', features: [geo] }, 'point');
                return;
            }

            if (['line', 'polygon', 'risk'].includes(drawingMode)) {
                points.push([ll.lat, ll.lng]);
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
            const currentPoints = [...points, [e.latlng.lat, e.latlng.lng]];
            clearTemp();
            if (drawingMode === 'line') {
                tempGraphic = L.polyline(currentPoints, { color: '#fbbf24', dashArray: '5,5', opacity: 0.5, weight: 4 }).addTo(map);
            } else {
                tempGraphic = L.polygon(currentPoints, { color: '#fbbf24', dashArray: '5,5', fillOpacity: 0.1, opacity: 0.5 }).addTo(map);
            }
        };

        const finishDrawing = () => {
            if (points.length < 2 && drawingMode !== 'point') return;
            const type = drawingMode === 'risk' ? 'polygon' : drawingMode;
            if (type === 'point') return;

            const coords = points.map((p) => [p[1], p[0]]);
            if (type === 'polygon') coords.push(coords[0]);
            const geo = {
                type: 'Feature',
                geometry: {
                    type: type === 'line' ? 'LineString' : 'Polygon',
                    coordinates: type === 'line' ? coords : [coords]
                },
                properties: { created: Date.now() }
            };

            if (window.onMapDrawingComplete) {
                window.onMapDrawingComplete({ type: 'FeatureCollection', features: [geo] }, type);
            }
            points = [];
            clearTemp();
        };

        const onContext = (e) => {
            L.DomEvent.preventDefault(e);
            finishDrawing();
        };

        map.on('click', onClick);
        map.on('mousemove', onMouseMove);
        map.on('dblclick', finishDrawing);
        map.on('contextmenu', onContext);

        return () => {
            map.off('click', onClick);
            map.off('mousemove', onMouseMove);
            map.off('dblclick', finishDrawing);
            map.off('contextmenu', onContext);
            clearTemp();
        };
    }, [drawingMode, vectorToolId]);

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
            if (points.length < minPoints) return;
            const coords = points.map((pt) => [pt[1], pt[0]]);
            emit({ type: 'draw-complete', toolId: vectorToolId, coordinates: coords, geometryType: drawKind });
            points = [];
            clearTemp();
        };

        const onContext = (e) => {
            L.DomEvent.preventDefault(e);
            finishVectorDraw();
        };

        map.on('click', onClick);
        map.on('mousemove', onMove);
        map.on('dblclick', finishVectorDraw);
        map.on('contextmenu', onContext);

        return () => {
            map.off('click', onClick);
            map.off('mousemove', onMove);
            map.off('dblclick', finishVectorDraw);
            map.off('contextmenu', onContext);
            clearTemp();
        };
    }, [vectorToolId, vectorDrawMode, onVectorMapEvent]);

    // Animación de Simulación
    React.useEffect(() => {
        if (!isMovementActive) {
            if (layersRef.current.animId) cancelAnimationFrame(layersRef.current.animId);
            setAnimPhase(0);
            return;
        }
        const animate = () => {
            const speed = (particleSpeed || 50) / 1000;
            setAnimPhase(prev => (prev + speed) % 100);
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

        return () => {
            if (mapRef.current) {
                mapRef.current.remove();
                mapRef.current = null;
            }
        };
    }, []);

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

    // Capas Raster Dinamicas (GeoTIFF + Imagen)
    React.useEffect(() => {
        if (!mapRef.current) return;
        if (layersRef.current.rasterGroup) layersRef.current.rasterGroup.clearLayers();
        else layersRef.current.rasterGroup = L.layerGroup().addTo(mapRef.current);

        (rasterLayers || [])
            .filter((layer) => layer.visible !== false)
            .forEach((layer) => {
                try {
                    const zIndex = layer.id === activeRasterLayerId ? 280 : 220;

                    if (layer.type === 'geotiff' && layer.georaster && window.GeoRasterLayer) {
                        const instance = new window.GeoRasterLayer({
                            georaster: layer.georaster,
                            opacity: Number(layer.opacity ?? 0.85),
                            pixelValuesToColorFn: createGeoRasterColorFn(layer),
                            resolution: 256
                        });
                        if (typeof instance.setZIndex === 'function') instance.setZIndex(zIndex);
                        else instance.options.zIndex = zIndex;
                        layersRef.current.rasterGroup.addLayer(instance);
                        return;
                    }

                    if (layer.type === 'image' && layer.imageUrl && layer.bounds) {
                        const overlay = L.imageOverlay(layer.imageUrl, layer.bounds, {
                            opacity: Number(layer.opacity ?? 0.85),
                            interactive: false
                        });
                        if (typeof overlay.setZIndex === 'function') overlay.setZIndex(zIndex);
                        else overlay.options.zIndex = zIndex;
                        layersRef.current.rasterGroup.addLayer(overlay);
                    }
                } catch (error) {
                    console.error('Raster layer render error:', layer?.name, error);
                }
            });
    }, [rasterLayers, activeRasterLayerId]);

    // Capas GIS Dinámicas
    React.useEffect(() => {
        if (!mapRef.current) return;
        if (layersRef.current.gisGroup) layersRef.current.gisGroup.clearLayers();
        else layersRef.current.gisGroup = L.layerGroup().addTo(mapRef.current);

        (gisLayers || []).forEach(layer => {
            const style = layerStyles[layer.id] || { color: '#38bdf8', weight: 2, opacity: 0.8 };
            const selectedSet = new Set(selectedFeatureMap?.[layer.id] || layer.selectedFeatureIds || []);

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

            L.geoJSON(layer.geojsonData, {
                style: (f) => {
                    const fid = f?.properties?.__fid;
                    const selected = selectedSet.has(fid);
                    const isRoad = style.symbolType === 'road_line';
                    const isTrucks = style.symbolType === 'truck_flow';
                    const isLights = style.symbolType === 'street_lights';
                    const isPeople = style.symbolType === 'line_people';
                    const isBirds = style.symbolType === 'birds_flock';
                    const isFish = style.symbolType === 'fish_school';
                    const isLinePulse = style.symbolType === 'line_pulse';
                    const isWaterPipe = style.symbolType === 'water_pipe';
                    const isCargoTruck = style.symbolType === 'cargo_truck';
                    const isCyberStreet = style.symbolType === 'cyber_street';
                    const isDirtPath = style.symbolType === 'dirt_path';
                    const isPowerGrid = style.symbolType === 'power_grid';

                    if (isRoad) {
                        return {
                            color: '#444444',
                            weight: (style.weight || 10) * 1.5,
                            opacity: style.opacity,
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

                    if (isTrucks || isPeople) {
                        return {
                            color: style.color || '#334155',
                            weight: (style.weight || 2) + 2,
                            opacity: 0.1,
                            dashArray: '5, 10'
                        };
                    }

                    if (isLights) {
                        return {
                            color: 'rgba(255, 255, 255, 0.1)',
                            weight: style.weight || 8,
                            opacity: 0.9,
                            lineCap: 'round'
                        };
                    }

                    return {
                        color: selected ? '#22d3ee' : style.color,
                        fillColor: selected ? '#06b6d4' : (style.fillColor || style.color),
                        weight: selected ? (style.weight || 2) + 2 : (style.weight || 2),
                        fillOpacity: selected ? 0.8 : (style.opacity * 0.6),
                        opacity: selected ? 1 : style.opacity,
                        dashArray: selected ? '6,3' : (style.lineStyle === 'dashed' ? '10,10' : (style.lineStyle === 'dotted' ? '2,8' : null))
                    };
                },
                pointToLayer: (f, ll) => {
                    const fid = f?.properties?.__fid;
                    const selected = selectedSet.has(fid);

                    if (style.symbolType === 'fire_station') {
                        const userSize = style.radius || 12;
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
                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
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
                                const color = "#ff5500";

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

                    if (style.symbolType === 'nuclear_site') {
                        const userSize = style.radius || 12;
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
                                ctx.fillStyle = "#ffbb00";
                                ctx.strokeStyle = "#ffbb00";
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
                                    ctx.fillStyle = "rgba(255, 187, 0, " + (opacity * 0.4) + ")";
                                    ctx.beginPath();
                                    ctx.arc(horizontalWobble, -size - verticalPos, (size * 0.2) + (verticalPos * 0.1), 0, Math.PI * 2);
                                    ctx.fill();
                                }
                                ctx.restore();
                            };

                            const draw = (currentTime) => {
                                if (!mapRef.current) return;
                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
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
                                const color = "#ffbb00";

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

                    if (style.symbolType === 'industrial_zone') {
                        const userSize = style.radius || 12;
                        const factor = userSize / 12;
                        const markerSize = 100 * factor;

                        const marker = L.marker(ll, {
                            icon: L.divIcon({
                                className: 'industrial-zone-icon',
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

                            const drawFactory = (ctx, size, color) => {
                                ctx.beginPath();
                                ctx.moveTo(-size, size * 0.6);
                                ctx.lineTo(-size, 0);
                                ctx.lineTo(-size * 0.4, -size * 0.3);
                                ctx.lineTo(-size * 0.4, 0);
                                ctx.lineTo(size * 0.2, -size * 0.3);
                                ctx.lineTo(size * 0.2, 0);
                                ctx.lineTo(size * 0.8, -size * 0.3);
                                ctx.lineTo(size * 0.8, size * 0.6);
                                ctx.closePath();
                                ctx.fillStyle = "rgba(255, 170, 0, 0.2)";
                                ctx.fill();
                                ctx.strokeStyle = color;
                                ctx.lineWidth = 2;
                                ctx.stroke();
                                ctx.fillStyle = "rgba(255, 170, 0, 0.5)";
                                ctx.fillRect(size * 0.3, -size * 0.8, size * 0.2, size * 0.5);
                                ctx.fillRect(size * 0.55, -size * 0.8, size * 0.2, size * 0.5);
                                ctx.strokeRect(size * 0.3, -size * 0.8, size * 0.2, size * 0.5);
                                ctx.strokeRect(size * 0.55, -size * 0.8, size * 0.2, size * 0.5);
                                ctx.fillStyle = color;
                                for (var i = 0; i < 3; i++) {
                                    ctx.shadowBlur = 10; ctx.shadowColor = color;
                                    ctx.fillRect(-size * 0.8 + (i * size * 0.5), size * 0.1, size * 0.25, size * 0.3);
                                }
                                ctx.shadowBlur = 0;
                            };

                            const draw = (currentTime) => {
                                if (!mapRef.current) return;
                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
                                lastTime = currentTime;
                                if (shouldAnimate) accumulatedTime += dt * speed;
                                else accumulatedTime = 0;
                                const t = accumulatedTime;

                                const currentZoom = mapRef.current.getZoom();
                                const baseScale = Math.pow(2, currentZoom - 15);
                                const pixelScale = baseScale * factor;
                                const color = "#ffaa00";

                                const width = canvas.width;
                                const height = canvas.height;
                                ctx.clearRect(0, 0, width, height);
                                ctx.save();
                                ctx.translate(width / 2, height / 2);

                                for (var i = 0; i < 6; i++) {
                                    var smokeSpeed = 0.05;
                                    var effectiveT = shouldAnimate ? t : (i * 5000);
                                    var v = ((effectiveT * smokeSpeed) % 120);
                                    var alpha = 1 - (v / 120);
                                    ctx.fillStyle = "rgba(200, 200, 200, " + (alpha * 0.3) + ")";
                                    ctx.beginPath();
                                    ctx.arc(15 * pixelScale, -28 * pixelScale - v * pixelScale, (8 + v / 5) * pixelScale, 0, Math.PI * 2);
                                    ctx.arc(25 * pixelScale, -28 * pixelScale - v * pixelScale, (8 + v / 5) * pixelScale, 0, Math.PI * 2);
                                    ctx.fill();
                                }
                                drawFactory(ctx, 35 * pixelScale, color);
                                ctx.fillStyle = color;
                                ctx.font = "bold " + (11 * pixelScale) + "px 'Courier New'";
                                ctx.textAlign = "center";
                                ctx.fillText("INDUSTRIAL_UNIT", 0, 55 * pixelScale);
                                ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
                                ctx.font = (8 * pixelScale) + "px 'Courier New'";
                                ctx.fillText(f.properties.id || "ID", 0, 65 * pixelScale);
                                ctx.restore();

                                if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                else setTimeout(() => requestAnimationFrame(draw), 500);
                            };
                            animationFrameId = requestAnimationFrame(draw);
                            marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                        });
                        return marker;
                    }

                    if (style.symbolType === 'school_zone') {
                        const userSize = style.radius || 12;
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
                                ctx.fillStyle = "#00f2ff";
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
                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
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

                    if (style.symbolType === 'shop_zone') {
                        const userSize = style.radius || 12;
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
                                ctx.strokeStyle = "#ffcc00";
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
                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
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

                    if (style.symbolType === 'restricted_zone') {
                        const userSize = style.radius || 12;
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
                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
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

                    if (style.symbolType === 'animal_spot') {
                        const userSize = style.radius || 12;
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
                                ctx.fillStyle = "#ff00ff";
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
                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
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
                                        var r = ((t / 20 + i * 30) % 90) * pixelScale;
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

                    if (style.symbolType === 'location_pin') {
                        const userSize = style.radius || 12;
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

                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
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
                                var labelText = (f.properties.label || "FIXED_POINT").toUpperCase();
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

                    if (style.symbolType === 'endangered_species') {
                        const userSize = style.radius || 12;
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
                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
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

                    if (style.symbolType === 'damaged_house') {
                        const userSize = style.radius || 12;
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
                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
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
                                var accentColor = "#9e7777";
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

                    if (style.symbolType === 'vulnerable_house') {
                        const userSize = style.radius || 12;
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
                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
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

                    if (style.symbolType === 'hospital_zone') {
                        const userSize = style.radius || 12;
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
                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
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

                    if (style.symbolType === 'control_station') {
                        const userSize = style.radius || 12;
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
                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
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

                                ctx.strokeStyle = "rgba(0, 255, 255, 0.5)";
                                ctx.lineWidth = 1.5 * pixelScale;
                                ctx.shadowBlur = (10 + pulse * 5) * pixelScale;
                                ctx.shadowColor = "cyan";
                                ctx.beginPath();
                                ctx.arc(0, 0, 25 * pixelScale, 0, Math.PI * 2);
                                ctx.stroke();

                                ctx.shadowBlur = 0;
                                ctx.rotate(rotation);
                                ctx.strokeStyle = "rgba(0, 255, 255, 0.3)";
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
                                ctx.fillStyle = "rgba(0, 255, 255, 0.8)";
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

                    if (style.symbolType === 'vivienda_node') {
                        const userSize = style.radius || 12;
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
                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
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
                                ctx.shadowColor = "rgba(0, 255, 255, 0.7)";

                                var hw = 35 * pixelScale;
                                var hh = 30 * pixelScale;
                                var cut = 5 * pixelScale;

                                ctx.fillStyle = "#00FFFF";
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
                                ctx.strokeStyle = "#00FFFF";
                                ctx.lineWidth = 1 * pixelScale;
                                ctx.fillRect(-ww / 2, -wh / 2 + 5 * pixelScale, ww, wh);
                                ctx.strokeRect(-ww / 2, -wh / 2 + 5 * pixelScale, ww, wh);

                                var dw = 8 * pixelScale;
                                var dh = 18 * pixelScale;
                                ctx.fillStyle = "rgba(0, 255, 255, 0.2)";
                                ctx.strokeStyle = "#00FFFF";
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

                    if (style.symbolType === 'hq_node') {
                        const userSize = style.radius || 12;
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
                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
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

                                const color1 = "#00f2ff";
                                ctx.strokeStyle = color1;
                                ctx.lineWidth = 1 * pixelScale;

                                if (shouldAnimate) {
                                    ctx.setLineDash([5 * pixelScale, 5 * pixelScale]);
                                    ctx.beginPath(); ctx.arc(0, 0, 45 * pixelScale, 0, Math.PI * 2); ctx.stroke();
                                    ctx.setLineDash([]);
                                }

                                ctx.fillStyle = "#ffffff";
                                ctx.shadowBlur = 15 * pixelScale;
                                ctx.shadowColor = "#ffffff";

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

                    if (style.symbolType === 'crime_hud') {
                        const userSize = style.radius || 12;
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
                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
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

                    if (style.symbolType === 'tree_top_view') {
                        const userSize = style.radius || 12;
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
                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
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

                    if (style.symbolType === 'mass_removal_risk') {
                        const userSize = style.radius || 12;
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
                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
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

                    if (style.symbolType === 'last_seen_beacon') {
                        const userSize = style.radius || 12;
                        const factor = userSize / 12;
                        const markerSize = 100 * factor;

                        const marker = L.marker(ll, {
                            icon: L.divIcon({
                                className: 'beacon-icon',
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
                                const dt = currentTime - lastTime;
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

                                if (shouldAnimate) {
                                    var waveTime = (t % 2000) / 2000;
                                    var waveRadius = waveTime * 40 * pixelScale;
                                    var waveOpacity = 1 - waveTime;
                                    ctx.strokeStyle = "rgba(255, 50, 50, " + waveOpacity + ")";
                                    ctx.lineWidth = 2 * pixelScale;
                                    ctx.beginPath();
                                    ctx.arc(0, 0, waveRadius, 0, Math.PI * 2);
                                    ctx.stroke();
                                }

                                ctx.shadowBlur = 15 * pixelScale;
                                ctx.shadowColor = "red";
                                ctx.fillStyle = "#FF3232";
                                ctx.beginPath();
                                ctx.arc(0, 0, 5 * pixelScale, 0, Math.PI * 2);
                                ctx.fill();

                                ctx.shadowBlur = 0;
                                ctx.strokeStyle = "white";
                                ctx.lineWidth = 1 * pixelScale;
                                ctx.beginPath();
                                ctx.moveTo(-10 * pixelScale, 0); ctx.lineTo(10 * pixelScale, 0);
                                ctx.moveTo(0, -10 * pixelScale); ctx.lineTo(0, 8 * pixelScale);
                                ctx.stroke();

                                ctx.fillStyle = "white";
                                ctx.font = "bold " + (11 * pixelScale) + "px 'Courier New'";
                                var txt = (f.properties.label || "ULTIMO_AVISTAMIENTO").toUpperCase();
                                var txtWidth = ctx.measureText(txt).width;
                                ctx.fillStyle = "rgba(255, 0, 0, 0.7)";
                                ctx.fillRect(15 * pixelScale, -10 * pixelScale, txtWidth + 10 * pixelScale, 15 * pixelScale);
                                ctx.fillStyle = "white";
                                ctx.textBaseline = "middle";
                                ctx.fillText(txt, 20 * pixelScale, -2 * pixelScale);

                                ctx.restore();
                                if (shouldAnimate) animationFrameId = requestAnimationFrame(draw);
                                else setTimeout(() => requestAnimationFrame(draw), 500);
                            }
                            animationFrameId = requestAnimationFrame(draw);
                            marker.on('remove', () => cancelAnimationFrame(animationFrameId));
                        });
                        return marker;
                    }

                    if (style.symbolType === 'energy_node') {
                        const userSize = style.radius || 12;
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
                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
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

                    if (style.symbolType === 'mining_capture') {
                        const userSize = style.radius || 12;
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
                                ctx.strokeStyle = "#ff8800";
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

                                const speed = style.animationSpeed || 1;
                                const shouldAnimate = style.animate !== false;
                                const dt = currentTime - lastTime;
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
                                    ctx.arc(cx, cy, drillPhase * 40 * pixelScale, 0, Math.PI * 2);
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
                                const dt = currentTime - lastTime;
                                lastTime = currentTime;
                                if (shouldAnimate) accumulatedTime += dt * speed;
                                else accumulatedTime = 0;
                                const t = accumulatedTime;

                                const currentZoom = mapRef.current.getZoom();
                                const baseScale = Math.pow(2, currentZoom - 15); // Base zoom 17 from script
                                const pixelScale = baseScale * factor;

                                ctx.clearRect(0, 0, canvas.width, canvas.height);
                                const cx = canvas.width / 2;
                                const cy = canvas.height / 2;

                                ctx.save();
                                ctx.translate(cx, cy);

                                var pulse = shouldAnimate ? (Math.sin(t / 200) + 1) / 2 : 0.5;
                                var currentSize = pixelScale * 12 * (0.8 + pulse * 0.2); // Adjust base size factor

                                // Glow
                                ctx.shadowBlur = shouldAnimate ? (10 * pixelScale * pulse) : 5 * pixelScale;
                                ctx.shadowColor = 'rgba(200, 200, 200, 0.8)';

                                // Main Body
                                ctx.fillStyle = 'rgba(230, 230, 230, 0.9)';
                                // Horizontal
                                ctx.fillRect(-currentSize, -currentSize * 0.3, currentSize * 2, currentSize * 0.6);
                                // Vertical
                                ctx.fillRect(-currentSize * 0.3, -currentSize, currentSize * 0.6, currentSize * 2);

                                ctx.shadowBlur = 0;
                                ctx.strokeStyle = 'rgba(150, 150, 150, 0.8)';
                                ctx.lineWidth = 1 * pixelScale;

                                ctx.beginPath();
                                ctx.rect(-currentSize, -currentSize * 0.3, currentSize * 2, currentSize * 0.6);
                                ctx.stroke();
                                ctx.beginPath();
                                ctx.rect(-currentSize * 0.3, -currentSize, currentSize * 0.6, currentSize * 2);
                                ctx.stroke();

                                // Center Dot
                                ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.7 + pulse * 0.3) + ')';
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

                    return L.circleMarker(ll, {
                        radius: selected ? (style.radius || 6) + 2 : (style.radius || 6),
                        fillColor: selected ? '#06b6d4' : style.color,
                        color: selected ? '#a5f3fc' : '#fff',
                        weight: selected ? 2 : 1,
                        fillOpacity: selected ? 1 : style.opacity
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
            }).addTo(layersRef.current.gisGroup);

            // Capa de Decoración para Carreteras (Garantiza visibilidad sobre la base)
            if (style.symbolType === 'road_line') {
                const dashLayer = L.geoJSON(layer.geojsonData, {
                    style: {
                        color: '#ffffff',
                        weight: 2,
                        opacity: 1,
                        dashArray: '10, 15',
                        interactive: false
                    }
                }).addTo(layersRef.current.gisGroup);

                // Animación de la capa de guiones
                let offset = 0;
                let lastT = 0;
                const animateDashes = (t) => {
                    if (!mapRef.current || !layersRef.current.gisGroup.hasLayer(dashLayer)) return;

                    const dt = t - lastT;
                    lastT = t;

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
                // La limpieza se maneja al limpiar el gisGroup.clearLayers()
            }

            // Capa de Flujo de Camiones (Truck Flow) - v2 Improved
            if (style.symbolType === 'truck_flow') {
                const colors = ["#8A2BE2", "#FFFFFF", "#FFFF00"];
                const trucks = [];
                const features = layer.geojsonData.features || [];

                // Distribución de camiones entre todas las líneas de la capa
                features.forEach((feature, fIdx) => {
                    const coords = feature.geometry?.coordinates;
                    if (!coords || coords.length < 2) return;

                    const numTrucksForLine = 5;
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
                        const scale = Math.pow(2, currentZoom - 17) * (style.weight / 10 || 1);
                        const shouldAnimate = style.animate !== false;
                        const speedFactor = style.animationSpeed || 1;

                        trucks.forEach(truck => {
                            const feature = features[truck.featureIdx];
                            if (!feature) return;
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
                                const r = parseInt(truck.color.slice(1, 3), 16), g = parseInt(truck.color.slice(3, 5), 16), b = parseInt(truck.color.slice(5, 7), 16);
                                ctx.strokeStyle = `rgba(${r},${g},${b},0.3)`;
                                ctx.moveTo(truck.history[0].x, truck.history[0].y);
                                for (let j = 1; j < truck.history.length; j++) ctx.lineTo(truck.history[j].x, truck.history[j].y);
                                ctx.stroke();
                            }

                            ctx.save();
                            ctx.translate(curX, curY);
                            ctx.rotate(pt.angle);
                            const pulse = shouldAnimate ? Math.abs(Math.sin(t / 200)) : 0.5;
                            const r = parseInt(truck.color.slice(1, 3), 16), g = parseInt(truck.color.slice(3, 5), 16), b = parseInt(truck.color.slice(5, 7), 16);
                            ctx.fillStyle = `rgba(${r},${g},${b},${0.1 + pulse * 0.2})`;
                            ctx.beginPath();
                            ctx.moveTo(8 * scale, 0);
                            ctx.lineTo(25 * scale, -8 * scale);
                            ctx.lineTo(25 * scale, 8 * scale);
                            ctx.closePath();
                            ctx.fill();

                            ctx.fillStyle = truck.color;
                            ctx.shadowBlur = 4 * scale;
                            ctx.shadowColor = truck.color;
                            ctx.fillRect(-6 * scale, -4 * scale, 12 * scale, 8 * scale);
                            ctx.fillStyle = ColorLuminance(truck.color, -0.3);
                            ctx.fillRect(3 * scale, -3 * scale, 4 * scale, 6 * scale);
                            ctx.restore();
                        });
                    }
                });

                new TruckCanvasLayer().addTo(layersRef.current.gisGroup);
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
                        const scale = Math.pow(2, currentZoom - 18);
                        const visualScale = (style.weight / 10 || 1);

                        features.forEach(feature => {
                            const coords = feature.geometry?.coordinates;
                            if (!coords || coords.length < 2) return;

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

                                const poleDistance = style.poleDistance || 100;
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

                new StreetLightsLayer().addTo(layersRef.current.gisGroup);
            }

            // Capa de Flujo de Personas (Line People)
            if (style.symbolType === 'line_people') {
                const colors = ["#00f2ff", "#ff009d", "#00ff00", "#ffff00", "#ff6600", "#bc13fe"];
                const people = [];
                const features = layer.geojsonData.features || [];

                features.forEach((feature, fIdx) => {
                    const coords = feature.geometry?.coordinates;
                    if (!coords || coords.length < 2) return;

                    const numPeopleForLine = 20;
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

                            ctx.shadowBlur = 5 * scale * visualScale;
                            ctx.shadowColor = person.color;
                            ctx.strokeStyle = person.color;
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

                new LinePeopleLayer().addTo(layersRef.current.gisGroup);
            }

            // Capa de Parvada de Aves (Birds Flock)
            if (style.symbolType === 'birds_flock') {
                const birdsColors = ["#B0C4DE", "#ADD8E6", "#E0FFFF"];
                const birdsFeatures = layer.geojsonData.features || [];
                const birdsData = [];

                birdsFeatures.forEach((feature, fIdx) => {
                    const coords = feature.geometry?.coordinates;
                    if (!coords || coords.length < 2) return;
                    const numBirds = 100;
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

                            // Wing flap via angle rotation
                            const flapAngle = shouldAnimate
                                ? Math.sin((t / 30 + bird.wing_flap_offset)) * 0.7  // wings rotate ±0.7 rad (~40°)
                                : 0;

                            ctx.shadowBlur = 2 * scale;
                            ctx.shadowColor = bird.color;
                            ctx.strokeStyle = bird.color;
                            ctx.lineWidth = 1 * scale;

                            const sz = bird.size * scale;

                            // Left wing: pivots from body center, angle = π + flapAngle
                            const lAngle = Math.PI + flapAngle;
                            const lTipX = curX + Math.cos(lAngle) * sz;
                            const lTipY = curY + Math.sin(lAngle) * sz;

                            // Right wing: pivots from body center, angle = 0 - flapAngle (mirror)
                            const rAngle = -flapAngle;
                            const rTipX = curX + Math.cos(rAngle) * sz;
                            const rTipY = curY + Math.sin(rAngle) * sz;

                            // Body center dot
                            ctx.beginPath();
                            ctx.arc(curX, curY, 0.8 * scale, 0, Math.PI * 2);
                            ctx.fillStyle = bird.color;
                            ctx.fill();

                            // Wing lines
                            ctx.beginPath();
                            ctx.moveTo(lTipX, lTipY);
                            ctx.lineTo(curX, curY);
                            ctx.lineTo(rTipX, rTipY);
                            ctx.stroke();

                            ctx.shadowBlur = 0;
                        });
                    }
                });

                new BirdsFlockLayer().addTo(layersRef.current.gisGroup);
            }


            // Capa de Banco de Peces (Fish School)
            if (style.symbolType === 'fish_school') {
                const fishColors = ["#00FFFF", "#00FF88", "#88FFFF", "#00AAFF", "#CCCCCC", "#EEEEEE", "#AAAAAA"];
                const fishFeatures = layer.geojsonData.features || [];
                const fishData = [];

                fishFeatures.forEach((feature, fIdx) => {
                    const coords = feature.geometry?.coordinates;
                    if (!coords || coords.length < 2) return;
                    const numFish = 100;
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

                            // Swim wobble — matches Folium exactly
                            const wobble = shouldAnimate
                                ? Math.sin((t / 40 + fish.swim_wobble_offset) * 0.8) * 2 * scale
                                : 0;
                            curY += wobble;

                            ctx.shadowBlur = 2 * scale;
                            ctx.shadowColor = fish.color;
                            ctx.fillStyle = fish.color;

                            ctx.save();
                            ctx.translate(curX, curY);
                            ctx.rotate(pt.angle); // Orient fish along path direction

                            // Fish body — elongated ellipse
                            ctx.beginPath();
                            ctx.ellipse(0, 0, fish.size * 2 * scale, fish.size * 0.8 * scale, 0, 0, Math.PI * 2);
                            ctx.fill();

                            // Fish tail — triangle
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

                new FishSchoolLayer().addTo(layersRef.current.gisGroup);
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
                            const scale = Math.pow(2, this._map.getZoom() - 15) * ((style.weight || 5) / 5);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            const shouldAnimate = style.animate !== false;
                            const speedFactor = style.animationSpeed || 1;

                            const pathPixels = coords.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                            // Advance animation
                            if (shouldAnimate) {
                                globalAnimationProgress += animationSpeed * speedFactor;
                                if (globalAnimationProgress > 1.0) {
                                    globalAnimationProgress = 0;
                                    pointStates.forEach(s => s.activatedTime = null);
                                }
                            }

                            // Dim base line
                            ctx.beginPath();
                            ctx.moveTo(pathPixels[0].x, pathPixels[0].y);
                            for (let i = 1; i < pathPixels.length; i++) ctx.lineTo(pathPixels[i].x, pathPixels[i].y);
                            ctx.strokeStyle = 'rgba(255, 255, 0, 0.4)';
                            ctx.lineWidth = 3 * scale;
                            ctx.stroke();

                            // Illuminated segment
                            const cur = this._getPointAndSegment(pathPixels, globalAnimationProgress);
                            if (cur) {
                                ctx.beginPath();
                                ctx.moveTo(pathPixels[0].x, pathPixels[0].y);
                                for (let i = 1; i <= cur.segmentIndex; i++) ctx.lineTo(pathPixels[i].x, pathPixels[i].y);
                                ctx.lineTo(cur.x, cur.y);
                                ctx.strokeStyle = '#FFFF00';
                                ctx.lineWidth = 5 * scale;
                                ctx.shadowBlur = 12 * scale;
                                ctx.shadowColor = '#FFFF00';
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
                                    ctx.strokeStyle = '#FFFF00';
                                    ctx.lineWidth = 2 * scale;
                                    ctx.shadowBlur = hexSize * 0.8;
                                    ctx.shadowColor = '#FFD700';
                                    ctx.stroke();
                                    ctx.shadowBlur = 0;

                                    // Inner hexagon
                                    ctx.beginPath();
                                    for (let j = 0; j < 6; j++) {
                                        const ang = (j / 6) * Math.PI * 2;
                                        ctx.lineTo(Math.cos(ang) * innerHex, Math.sin(ang) * innerHex);
                                    }
                                    ctx.closePath();
                                    ctx.fillStyle = 'rgba(255, 255, 0, 0.4)';
                                    ctx.fill();
                                    ctx.strokeStyle = '#FFFF00';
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

                    new LinePulseLayer().addTo(layersRef.current.gisGroup);
                });
            }

            // Capa de Tubería con Agua (Water Pipe)
            if (style.symbolType === 'water_pipe') {
                const pipeFeatures = layer.geojsonData.features || [];
                const waterData = [];
                const numParticles = 300;

                for (let i = 0; i < numParticles; i++) {
                    waterData.push({
                        progress: Math.random(),
                        speed: 0.0005 + Math.random() * 0.0015,
                        size: 1.5 + Math.random() * 2.0,
                        offset: (Math.random() - 0.5) * 8,
                        color: 'rgba(0, 50, 200, 0.9)'
                    });
                }

                // Helper: draw pulsating hex junction at a point
                const drawPipeJunction = (ctx, x, y, size, t, shouldAnimate) => {
                    ctx.save();
                    ctx.translate(x, y);
                    const pulse = shouldAnimate ? (Math.sin(t / 200) + 1) / 2 : 0.5;
                    const curSize = size * (0.8 + pulse * 0.2);
                    const rotAngle = shouldAnimate ? t / 5000 : 0;

                    // Outer hex glow
                    ctx.beginPath();
                    for (let j = 0; j < 6; j++) {
                        const ang = (j / 6) * Math.PI * 2 + rotAngle;
                        ctx.lineTo(Math.cos(ang) * curSize, Math.sin(ang) * curSize);
                    }
                    ctx.closePath();
                    ctx.strokeStyle = 'rgba(0, 255, 255, 0.7)';
                    ctx.lineWidth = 1.5;
                    ctx.shadowBlur = 10 * pulse;
                    ctx.shadowColor = 'rgba(0, 255, 255, 0.7)';
                    ctx.stroke();
                    ctx.shadowBlur = 0;

                    // Inner hex body
                    ctx.beginPath();
                    for (let j = 0; j < 6; j++) {
                        const ang = (j / 6) * Math.PI * 2 + rotAngle;
                        ctx.lineTo(Math.cos(ang) * curSize * 0.7, Math.sin(ang) * curSize * 0.7);
                    }
                    ctx.closePath();
                    ctx.fillStyle = '#777777';
                    ctx.strokeStyle = '#555555';
                    ctx.lineWidth = 0.8;
                    ctx.fill();
                    ctx.stroke();

                    // Center dot
                    ctx.fillStyle = 'rgba(0, 255, 255, 0.7)';
                    ctx.shadowBlur = 5;
                    ctx.shadowColor = 'rgba(0, 255, 255, 0.7)';
                    ctx.beginPath();
                    ctx.arc(0, 0, 2, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.shadowBlur = 0;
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
                        const scale = Math.pow(2, this._map.getZoom() - 14) * ((style.weight || 5) / 5);
                        const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                        const shouldAnimate = style.animate !== false;
                        const speedFactor = style.animationSpeed || 1;

                        pipeFeatures.forEach(feature => {
                            const coords = feature.geometry?.coordinates;
                            if (!coords || coords.length < 2) return;
                            const pathPixels = coords.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                            ctx.lineCap = 'round';
                            ctx.lineJoin = 'round';
                            ctx.globalCompositeOperation = 'source-over';

                            // Outer pipe (dark)
                            ctx.beginPath();
                            ctx.moveTo(pathPixels[0].x, pathPixels[0].y);
                            for (let i = 1; i < pathPixels.length; i++) ctx.lineTo(pathPixels[i].x, pathPixels[i].y);
                            ctx.strokeStyle = 'rgba(51, 51, 51, 0.8)';
                            ctx.lineWidth = 10 * scale;
                            ctx.stroke();

                            // Mid pipe (gray)
                            ctx.beginPath();
                            ctx.moveTo(pathPixels[0].x, pathPixels[0].y);
                            for (let i = 1; i < pathPixels.length; i++) ctx.lineTo(pathPixels[i].x, pathPixels[i].y);
                            ctx.strokeStyle = 'rgba(136, 136, 136, 0.8)';
                            ctx.lineWidth = 8 * scale;
                            ctx.stroke();

                            // Inner channel (light)
                            ctx.beginPath();
                            ctx.moveTo(pathPixels[0].x, pathPixels[0].y);
                            for (let i = 1; i < pathPixels.length; i++) ctx.lineTo(pathPixels[i].x, pathPixels[i].y);
                            ctx.strokeStyle = 'rgba(204, 204, 204, 0.8)';
                            ctx.lineWidth = 6 * scale;
                            ctx.stroke();

                            // Clip to inner channel and draw water particles
                            ctx.save();
                            ctx.beginPath();
                            ctx.moveTo(pathPixels[0].x, pathPixels[0].y);
                            for (let i = 1; i < pathPixels.length; i++) ctx.lineTo(pathPixels[i].x, pathPixels[i].y);
                            ctx.lineWidth = 6 * scale;
                            ctx.stroke();
                            ctx.clip();

                            ctx.globalCompositeOperation = 'lighter';

                            waterData.forEach(p => {
                                if (shouldAnimate) {
                                    p.progress += p.speed * speedFactor;
                                    if (p.progress > 1) p.progress = 0;
                                }
                                const pt = getPointOnLine(pathPixels, p.progress);
                                if (!pt) return;

                                let curX = pt.x + pt.nx * (p.offset * scale);
                                let curY = pt.y + pt.ny * (p.offset * scale);
                                const wobble = shouldAnimate
                                    ? Math.sin(t / 100 + p.progress * 15) * 1.0 * scale : 0;
                                curX += wobble;

                                ctx.shadowBlur = 8 * scale;
                                ctx.shadowColor = p.color;
                                ctx.fillStyle = p.color;
                                ctx.beginPath();
                                ctx.arc(curX, curY, p.size * scale, 0, Math.PI * 2);
                                ctx.fill();
                            });

                            ctx.restore();
                            ctx.globalCompositeOperation = 'source-over';

                            // Hex junctions at start and end only
                            const jSize = 20 * scale;
                            drawPipeJunction(ctx, pathPixels[0].x, pathPixels[0].y, jSize, t, shouldAnimate);
                            drawPipeJunction(ctx, pathPixels[pathPixels.length - 1].x, pathPixels[pathPixels.length - 1].y, jSize, t, shouldAnimate);
                        });

                        ctx.globalCompositeOperation = 'source-over';
                    }
                });

                new WaterPipeLayer().addTo(layersRef.current.gisGroup);
            }

            // Capa de Camiones de Carga (Cargo Truck)
            if (style.symbolType === 'cargo_truck') {
                const truckFeatures = layer.geojsonData.features || [];
                const neonColors = ["#00f2ff", "#ff009d", "#00ff00", "#ffff00", "#ff6600", "#bc13fe"];

                truckFeatures.forEach(feature => {
                    const coords = feature.geometry?.coordinates;
                    if (!coords || coords.length < 2) return;

                    const numTrucks = 15;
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
                            // Zoom-17 to match original Folium code
                            const scale = Math.pow(2, this._map.getZoom() - 17) * ((style.weight || 5) / 5);
                            const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                            const shouldAnimate = style.animate !== false;
                            const speedFactor = style.animationSpeed || 1;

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

                                // Draw gradient trail first (behind truck)
                                if (truck.history.length > 1) {
                                    ctx.beginPath();
                                    ctx.lineWidth = 5 * scale;
                                    ctx.lineCap = 'round';
                                    const tailGrad = ctx.createLinearGradient(
                                        truck.history[0].x, truck.history[0].y, curX, curY
                                    );
                                    tailGrad.addColorStop(0, 'transparent');
                                    tailGrad.addColorStop(0.8, truck.color + '80');
                                    tailGrad.addColorStop(1, truck.color + 'e6');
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
                                ctx.fillStyle = truck.color;
                                ctx.shadowBlur = 15 * scale;
                                ctx.shadowColor = truck.color;
                                ctx.fillRect(bodyX, -9 * scale, 40 * scale, 18 * scale);

                                // Cabin
                                ctx.fillStyle = ColorLuminance(truck.color, -0.2);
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

                    new CargoTruckLayer().addTo(layersRef.current.gisGroup);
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
                        const scale = Math.pow(2, this._map.getZoom() - 17) * (style.weight / 10 || 1);
                        const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                        const shouldAnimate = style.animate !== false;
                        const speedFactor = style.animationSpeed || 1;

                        vehicles.forEach(v => {
                            const feature = roadFeatures[v.featureIdx];
                            if (!feature) return;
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

                            if (v.history.length > 1) {
                                ctx.beginPath();
                                ctx.lineWidth = 4 * scale;
                                ctx.lineCap = "round";
                                var grad = ctx.createLinearGradient(v.history[0].x, v.history[0].y, curX, curY);
                                grad.addColorStop(0, "transparent");
                                grad.addColorStop(1, v.color);
                                ctx.strokeStyle = grad;
                                ctx.moveTo(v.history[0].x, v.history[0].y);
                                for (var j = 1; j < v.history.length; j++) { ctx.lineTo(v.history[j].x, v.history[j].y); }
                                ctx.stroke();
                            }

                            ctx.shadowBlur = 15 * scale;
                            ctx.shadowColor = v.color;
                            ctx.fillStyle = "#ffffff";
                            ctx.beginPath();
                            ctx.arc(curX, curY, 2.5 * scale, 0, Math.PI * 2);
                            ctx.fill();
                            ctx.shadowBlur = 0;
                        });
                    }
                });

                new CyberStreetLayer().addTo(layersRef.current.gisGroup);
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
                            speed: 0.0005 + Math.random() * 0.0015,
                            offset: (Math.random() - 0.5) * 12,
                            size: 1.0 + Math.random() * 2.0,
                            life: Math.random(),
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
                        const scale = Math.pow(2, this._map.getZoom() - 17) * (style.weight / 10 || 1);
                        const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                        const shouldAnimate = style.animate !== false;
                        const speedFactor = style.animationSpeed || 1;

                        pathFeatures.forEach(path => {
                            const coords = path.geometry.coordinates;
                            const pathPixels = coords.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                            // 1. Dibuja el camino de tierra base (estático)
                            ctx.lineCap = "round";
                            ctx.lineJoin = "round";
                            ctx.beginPath();
                            ctx.moveTo(pathPixels[0].x, pathPixels[0].y);
                            for (var i = 1; i < pathPixels.length; i++) ctx.lineTo(pathPixels[i].x, pathPixels[i].y);
                            ctx.strokeStyle = "rgba(101, 67, 33, 0.8)";
                            ctx.lineWidth = 15 * scale;
                            ctx.stroke();

                            // 2. Partículas de polvo (Estáticas per requirement)
                            dustParticles.forEach(p => {
                                const pt = getPointOnLine(pathPixels, p.progress);
                                if (!pt) return;

                                var curX = pt.x + pt.nx * (p.offset * scale);
                                var curY = pt.y + pt.ny * (p.offset * scale);

                                ctx.shadowBlur = 5 * scale * p.life;
                                ctx.shadowColor = p.color;
                                ctx.fillStyle = p.color;

                                ctx.beginPath();
                                ctx.arc(curX, curY, p.size * scale * p.life, 0, Math.PI * 2);
                                ctx.fill();
                            });
                        });
                    }
                });

                new DirtPathLayer().addTo(layersRef.current.gisGroup);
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
                        const scale = Math.pow(2, this._map.getZoom() - 17) * (style.weight / 10 || 1);
                        const topLeft = this._map.containerPointToLayerPoint([0, 0]);

                        gridFeatures.forEach(feature => {
                            const coords = feature.geometry.coordinates;
                            if (!coords || coords.length < 2) return;
                            const pts = coords.map(c => this._map.latLngToLayerPoint([c[1], c[0]]).subtract(topLeft));

                            ctx.save();
                            ctx.lineCap = "round";
                            ctx.lineJoin = "round";

                            // 1. HALO DE ALTA TENSIÓN (Glow exterior)
                            ctx.shadowBlur = 15 * scale;
                            ctx.shadowColor = "rgba(0, 180, 255, 0.6)";
                            ctx.strokeStyle = "rgba(0, 100, 255, 0.2)";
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
                                ctx.shadowColor = "cyan";
                                ctx.fillStyle = "rgba(0, 255, 255, 0.8)";
                                ctx.beginPath();
                                ctx.arc(p.x, p.y, 3 * scale, 0, Math.PI * 2);
                                ctx.fill();
                            });

                            ctx.restore();
                        });
                    }
                });

                new PowerGridLayer().addTo(layersRef.current.gisGroup);
            }

        });
    }, [gisLayers, layerStyles, selectedFeatureMap, vectorToolId, onVectorMapEvent]);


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
            pointToLayer: (_f, ll) => L.circleMarker(ll, {
                radius: 7,
                fillColor: '#22d3ee',
                color: '#cffafe',
                weight: 2,
                fillOpacity: 0.9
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
                style: { color: layer.properties?.color || '#FF0000', weight: 3, fillOpacity: 0.4 }
            }).addTo(layersRef.current.riskGroup);
        });
    }, [riskLayers]);

    // Capa de Simulación
    React.useEffect(() => {
        if (!mapRef.current) return;
        if (layersRef.current.simGroup) layersRef.current.simGroup.clearLayers();
        else layersRef.current.simGroup = L.layerGroup().addTo(mapRef.current);

        if (isMovementActive && riskLayers && riskLayers.length > 0) {
            const color = hazardType === 'incendio' ? '#f59e0b' : '#3b82f6';
            riskLayers.forEach(layer => {
                L.geoJSON(layer, {
                    style: {
                        color: color,
                        weight: 4 + Math.sin(animPhase / 5) * 2,
                        opacity: 0.8,
                        dashArray: '10, 10',
                        dashOffset: animPhase.toString()
                    }
                }).addTo(layersRef.current.simGroup);
            });
        }
    }, [isMovementActive, hazardType, riskLayers, animPhase]);

    // Finalización rápida con Tecla Enter (v12.7)
    React.useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Enter' && (drawingMode || vectorToolId)) {
                // Disparar finishDrawing indirectamente a través del evento contextmenu o dblclick
                // Pero como finishDrawing es local al otro useEffect, mejor mover la lógica o dispararla
                const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
                mapRef.current.getContainer().dispatchEvent(event);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [drawingMode, vectorToolId]);

    return (
        <div
            ref={mapContainerRef}
            style={{ width: '100%', height: '100%', position: 'relative', background: '#020617' }}
        >
            <div className="absolute bottom-6 left-6 z-[1000] p-4 bg-slate-950/80 backdrop-blur-md rounded-2xl border border-white/5 shadow-2xl">
                <div className="flex items-center gap-3">
                    <div className="w-3 h-3 bg-blue-500 rounded-full animate-pulse"></div>
                    <span className="text-[10px] font-black uppercase tracking-[0.2em] text-white">Engine Signal Active</span>
                </div>
            </div>
            {vectorToolId && (
                <div className="absolute top-8 right-8 z-[1000] bg-cyan-600/95 px-5 py-2 rounded-xl text-white font-black text-[10px] shadow-2xl border border-cyan-300 uppercase tracking-[0.2em] flex items-center gap-2">
                    <i className="bi bi-tools"></i>
                    Herramienta activa: {(window.getVectorToolDefinition?.(vectorToolId)?.name || vectorToolId)}
                </div>
            )}
            {drawingMode && (
                <div className="absolute top-10 left-1/2 -translate-x-1/2 z-[1000] bg-blue-600 px-6 py-2 rounded-full text-white font-black text-xs shadow-2xl border-2 border-blue-400 uppercase tracking-widest flex items-center gap-3 animate-bounce">
                    <span className="w-2 h-2 bg-white rounded-full animate-ping"></span>
                    MODO DIBUJO: {drawingMode.toUpperCase()} | ENTER o Clic Derecho para finalizar
                </div>
            )}
        </div>
    );
}
