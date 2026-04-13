/**
 * GEODESIGNER PRO 12.5 — MÓDULO AGRÍCOLA v2.0
 * =============================================
 * Sidebar derecho de herramientas de agricultura de precisión.
 *
 * ARQUITECTURA MODULAR:
 *   AgroGeometryEngine  → Lógica geométrica pura. Sin React, sin DOM.
 *   AgroMapController   → Controlador Leaflet. Sin React.
 *   AgroSidebar         → Componente React. Solo UI y estado.
 *
 * INTEGRACIÓN DE TEMA:
 *   Usa clases DaisyUI (btn, card, checkbox, range) y variables CSS del tema global.
 *   Se adapta automáticamente al cambio de modo oscuro/claro vía data-theme.
 *   Sin colores hardcodeados en el JSX — todo via CSS custom properties.
 *
 * CONTROL BIDIRECCIONAL:
 *   Equidistancia ↔ Cantidad de puntos siempre sincronizados.
 *   Formula inversa: distance = sqrt(areaInPolygon / targetCount)
 */

// ============================================================================
// MÓDULO 1: MOTOR GEOMÉTRICO PURO
// ============================================================================

const AgroGeometryEngine = (() => {

    /**
     * Genera grilla cuadrada equidistante dentro de un polígono GeoJSON.
     *
     * Algoritmo:
     * 1. Bounding box del polígono (turf.bbox).
     * 2. turf.pointGrid(bbox, distKm, {units:'kilometers'}) → candidatos con
     *    espaciado real en metros, no en grados decimales.
     * 3. Filtrado booleanPointInPolygon → solo puntos dentro.
     * 4. Índice de filas/columnas (lat/lng redondeado) → líneas sin saltos.
     *
     * @param  {GeoJSON.Geometry} polygonGeom   Geometría del polígono (EPSG:4326)
     * @param  {number}           distanceMeters Distancia entre puntos en metros
     * @returns {{ points, hLines, vLines, count, areaSqm }}
     */
    function generateGrid(polygonGeom, distanceMeters) {
        if (!polygonGeom || !distanceMeters || distanceMeters <= 0) {
            return _emptyResult();
        }
        try {
            const feature = { type: 'Feature', geometry: polygonGeom, properties: {} };
            const bbox = turf.bbox(feature);
            const distKm = distanceMeters / 1000;

            const grid = turf.pointGrid(bbox, distKm, { units: 'kilometers' });
            if (!grid?.features?.length) return _emptyResult();

            // Filtrar: solo puntos dentro del polígono
            const inside = grid.features.filter(pt =>
                turf.booleanPointInPolygon(pt, feature)
            );
            if (!inside.length) return _emptyResult();

            // Extraer + deduplicar coordenadas
            const P = 6; // decimales de precisión
            const seen = new Set();
            const pts = [];
            inside.forEach(f => {
                const [lng, lat] = f.geometry.coordinates;
                const key = `${lng.toFixed(P)},${lat.toFixed(P)}`;
                if (!seen.has(key)) {
                    seen.add(key);
                    pts.push({ lat: +lat.toFixed(P), lng: +lng.toFixed(P) });
                }
            });

            // Índice por fila (lat) y columna (lng) — 4 decimales (~11 m) para agrupar
            const SNAP = 4;
            const rowMap = new Map();
            const colMap = new Map();
            pts.forEach(p => {
                const rk = p.lat.toFixed(SNAP);
                const ck = p.lng.toFixed(SNAP);
                if (!rowMap.has(rk)) rowMap.set(rk, []);
                if (!colMap.has(ck)) colMap.set(ck, []);
                rowMap.get(rk).push(p);
                colMap.get(ck).push(p);
            });

            // Líneas horizontales: vecinos en la misma fila ordenados por lng
            const hLines = [];
            rowMap.forEach(row => {
                row.sort((a, b) => a.lng - b.lng);
                for (let i = 0; i < row.length - 1; i++) {
                    hLines.push([[row[i].lat, row[i].lng], [row[i + 1].lat, row[i + 1].lng]]);
                }
            });

            // Líneas verticales: vecinos en la misma columna ordenados por lat
            const vLines = [];
            colMap.forEach(col => {
                col.sort((a, b) => a.lat - b.lat);
                for (let i = 0; i < col.length - 1; i++) {
                    vLines.push([[col[i].lat, col[i].lng], [col[i + 1].lat, col[i + 1].lng]]);
                }
            });

            const areaSqm = Math.round(turf.area(feature));
            return { points: pts, hLines, vLines, count: pts.length, areaSqm };

        } catch (err) {
            console.error('[AgroGeo] Error:', err);
            return _emptyResult();
        }
    }

    /**
     * Dada un área y un número de puntos objetivo, estima la equidistancia necesaria.
     * Fórmula: distance = sqrt(areaInPolygon / N)  →  grilla cuadrada ideal.
     *
     * @param {number} areaSqm        Área del polígono en m²
     * @param {number} targetCount    Número de puntos deseado
     * @returns {number}              Distancia estimada en metros
     */
    function distanceFromCount(areaSqm, targetCount) {
        if (!areaSqm || !targetCount || targetCount <= 0) return 0;
        return Math.max(1, Math.round(Math.sqrt(areaSqm / targetCount)));
    }

    /**
     * Estima cuántos puntos cabrán con una equidistancia dada dentro de un área.
     * Fórmula inversa: N ≈ area / distance²
     *
     * @param {number} areaSqm      Área en m²
     * @param {number} distance     Distancia en metros
     * @returns {number}            Cantidad estimada de puntos
     */
    function countFromDistance(areaSqm, distance) {
        if (!areaSqm || !distance || distance <= 0) return 0;
        // Factor ~0.78 compensa que no todos los puntos del bbox caen dentro del polígono.
        return Math.max(1, Math.round((areaSqm / (distance * distance)) * 0.78));
    }

    function formatArea(sqm) {
        return sqm >= 10000
            ? `${(sqm / 10000).toFixed(2)} ha`
            : `${sqm.toLocaleString('es-CL')} m²`;
    }

    function _emptyResult() {
        return { points: [], hLines: [], vLines: [], count: 0, areaSqm: 0 };
    }

    return { generateGrid, distanceFromCount, countFromDistance, formatArea };
})();


// ============================================================================
// MÓDULO 2: CONTROLADOR DE MAPA LEAFLET
// ============================================================================
// Gestiona todas las capas Leaflet del módulo agrícola.
// Incluye sistema de estado de riego por planta:
//   - _irrigatedSet: Set de índices de plantas regadas
//   - Marcadores DivIcon clickables (pulso celeste = regada / rojo = seca)
//   - toggleIrrigation(idx), markAll(bool), getIrrigationStats()
// ============================================================================

const AgroMapController = (() => {

    let _polyLayer = null;
    let _tempLayer = null;
    let _vertices = [];
    let _ptLayers = [];      // L.Marker DivIcon por planta
    let _lineLayers = [];
    let _coords = [];
    let _active = false;
    let _cb = null;    // callback de vértices durante dibujo
    let _points = [];      // copia de los puntos actuales del grid
    let _irrigatedSet = new Set(); // índices de plantas regadas
    let _irrigationCb = null;  // callback cuando cambia el estado de riego
    let _tableUpdateCb = null; // callback para notificar a la tabla
    let _tableSelectCb = null; // callback para seleccionar fila en la tabla
    let _selectedIds = new Set(); // IDs seleccionados desde la tabla


    // ── Rutas de Riego (Canvas) ──
    let _routes = [];          // array de pares de coordenadas: [ [{lat,lng}, {lat,lng}], ... ]
    let _routeMode = false;    // activo cuando el usuario está creando una ruta
    let _routeStartIdx = null; // índice de la primera planta seleccionada
    let _routeCb = null;       // callback(statusText, step)
    let _canvas = null;
    let _ctx = null;
    let _animFrame = null;
    let _particles = [];       // array global de partículas para todas las rutas

    const _polyStyle = {
        color: 'hsl(var(--su,142 76% 36%))',
        fillColor: 'transparent',
        weight: 2, opacity: 0.8, dashArray: '6 4', fillOpacity: 0.1
    };
    const _vtxStyle = {
        radius: 5.5, weight: 2,
        color: 'hsl(var(--su,142 76% 36%))',
        fillColor: '#020617', fillOpacity: 1
    };

    function map() { return window.map || null; }

    // ── Dibujo de polígono ──

    function startDrawing(onUpdate) {
        const m = map(); if (!m) return;
        _active = true; _coords = []; _cb = onUpdate;
        m.getContainer().style.cursor = 'crosshair';
        m._agroCH = e => {
            if (!_active) return;
            const { lat, lng } = e.latlng;
            _coords.push([lat, lng]);
            _vertices.push(L.circleMarker([lat, lng], _vtxStyle).addTo(m));
            _updateTemp();
            if (_cb) _cb([..._coords]);
        };
        m.on('click', m._agroCH);
    }

    function finishDrawing() {
        const m = map(); if (!m) return null;
        _active = false;
        m.getContainer().style.cursor = '';
        if (m._agroCH) { m.off('click', m._agroCH); delete m._agroCH; }
        if (_coords.length < 3) { clearPolygon(); return null; }
        _clearTemp();
        _vertices.forEach(v => m.removeLayer(v)); _vertices = [];
        if (_polyLayer) { m.removeLayer(_polyLayer); _polyLayer = null; }
        _polyLayer = L.polygon(_coords, _polyStyle).addTo(m);
        return {
            type: 'Feature',
            geometry: {
                type: 'Polygon',
                coordinates: [[..._coords.map(([lat, lng]) => [lng, lat]), [_coords[0][1], _coords[0][0]]]]
            },
            properties: {}
        };
    }

    function cancelDrawing() {
        const m = map(); if (!m) return;
        _active = false;
        m.getContainer().style.cursor = '';
        if (m._agroCH) { m.off('click', m._agroCH); delete m._agroCH; }
        clearPolygon();
    }

    // ── Renderizado de grilla ──

    /**
     * Genera un DivIcon HTML para cada planta.
     * Regada: punto verde con anillo de pulso celeste debajo.
     * Seca:   punto rojo estático.
     */
    function _makePlantIcon(irrigated, isRouteStart = false, isSelected = false) {
        let classes = irrigated ? 'agro-plant--irrigated' : 'agro-plant--dry';
        if (isRouteStart) classes += ' agro-plant--route-start';

        let extraStyles = '';
        if (isSelected) {
            extraStyles = 'box-shadow: 0 0 0 4px #facc15, 0 0 10px #facc15; transform: scale(1.2); z-index: 1000; border-radius: 50%;';
        }

        // Solo agregar el pulso si está regada o si es el inicio de una ruta
        const pulseHtml = (irrigated || isRouteStart) ? '<div class="agro-plant__pulse"></div>' : '';

        const html = `
            <div class="agro-plant ${classes}" style="${extraStyles}">
                ${pulseHtml}
                <div class="agro-plant__dot"></div>
            </div>
        `;
        return L.divIcon({
            html,
            className: '',           // evitar clase Leaflet por defecto
            iconSize: [16, 16],
            iconAnchor: [8, 8]
        });
    }

    /**
     * Renderiza la grilla completa con estado de riego.
     * Se llama tanto al generar la malla como al actualizar el riego.
     *
     * @param {object}   result       Resultado de AgroGeometryEngine.generateGrid()
     * @param {boolean}  showPts      Mostrar marcadores de plantas
     * @param {boolean}  showLines    Mostrar líneas de grilla
     * @param {Function} onPlantClick Callback (idx, isIrrigated) al hacer clic en planta
     */
    function renderGrid(result, showPts, showLines, onPlantClick) {
        clearGrid();
        const m = map(); if (!m || !result) return;
        const { points, hLines, vLines } = result;

        // Augmentar puntos con properties si no existen
        _points = points.map(p => ({
            ...p,
            properties: p.properties || {}
        }));

        if (showPts) {
            points.forEach((p, idx) => {
                const irrigated = _irrigatedSet.has(idx);
                const isSelected = _selectedIds.has(idx + 1);
                const marker = L.marker([p.lat, p.lng], {
                    icon: _makePlantIcon(irrigated, false, isSelected),
                    title: irrigated ? 'Planta regada' : 'Planta sin riego',
                    zIndexOffset: isSelected ? 100 : 10
                });

                // Clic en planta → toggle de riego o selección de ruta
                marker.on('click', e => {
                    L.DomEvent.stopPropagation(e);

                    if (_routeMode) {
                        _handleRouteClick(idx);
                        return;
                    }

                    if (_irrigatedSet.has(idx)) {
                        _irrigatedSet.delete(idx);
                    } else {
                        _irrigatedSet.add(idx);
                    }
                    // Actualizar solo el ícono del marcador tocado
                    const isSelected = _selectedIds.has(idx + 1);
                    marker.setIcon(_makePlantIcon(_irrigatedSet.has(idx), false, isSelected));
                    marker.setTitle(_irrigatedSet.has(idx) ? 'Planta regada' : 'Planta sin riego');
                    if (onPlantClick) onPlantClick(idx, _irrigatedSet.has(idx));
                    if (_irrigationCb) _irrigationCb(getIrrigationStats());
                    if (_tableUpdateCb) _tableUpdateCb(); // Notificar a la tabla
                    if (_tableSelectCb) _tableSelectCb(idx + 1); // Notificar selección a la tabla
                });

                marker.addTo(m);
                _ptLayers.push(marker);
            });
        }

        if (showLines) {
            const ls = { color: 'rgba(74,222,128,0.4)', weight: 1 };
            [...hLines, ...vLines].forEach(c =>
                _lineLayers.push(L.polyline(c, ls).addTo(m))
            );
        }
    }

    /**
     * Redibuja SOLO los íconos de plantas sin limpiar líneas.
     * Más eficiente que renderGrid completo cuando solo cambia el riego.
     */
    function refreshPlantIcons() {
        _ptLayers.forEach((marker, idx) => {
            const irrigated = _irrigatedSet.has(idx);
            const isRouteStart = (_routeStartIdx === idx);
            const isSelected = _selectedIds.has(idx + 1);
            marker.setIcon(_makePlantIcon(irrigated, isRouteStart, isSelected));
            if (isSelected) marker.setZIndexOffset(100);
            else marker.setZIndexOffset(10);
        });
    }

    // ── API de riego ──

    /** Marca todas las plantas como regadas (true) o secas (false) */
    function markAll(irrigated) {
        if (irrigated) {
            _points.forEach((_, idx) => _irrigatedSet.add(idx));
        } else {
            _irrigatedSet.clear();
        }
        refreshPlantIcons();
        if (_irrigationCb) _irrigationCb(getIrrigationStats());
        if (_tableUpdateCb) _tableUpdateCb();
    }

    /** Invierte el estado de riego de todas las plantas */
    function invertAll() {
        _points.forEach((_, idx) => {
            if (_irrigatedSet.has(idx)) _irrigatedSet.delete(idx);
            else _irrigatedSet.add(idx);
        });
        refreshPlantIcons();
        if (_irrigationCb) _irrigationCb(getIrrigationStats());
        if (_tableUpdateCb) _tableUpdateCb();
    }

    /** Registra un callback que recibe stats cuando el riego cambia */
    function onIrrigationChange(cb) { _irrigationCb = cb; }

    /** Registra callback para la tabla de atributos */
    function onTableUpdate(cb) { _tableUpdateCb = cb; }

    /** Registra callback para selección en la tabla */
    function onTableSelect(cb) { _tableSelectCb = cb; }

    /** Obtiene datos para la tabla */
    function getTableData() {
        return _points.map((p, idx) => ({
            id: idx + 1,
            estado: _irrigatedSet.has(idx) ? "Regada" : "Seca",
            lat: Number(p.lat).toFixed(6),
            lng: Number(p.lng).toFixed(6),
            ...p.properties
        }));
    }

    /** Actualiza datos de un punto desde la tabla */
    function updateFromTable(id, field, value) {
        const idx = id - 1;
        if (idx < 0 || idx >= _points.length) return;

        if (field === "estado") {
            if (value === "Regada") _irrigatedSet.add(idx);
            else _irrigatedSet.delete(idx);
            refreshPlantIcons();
            if (_irrigationCb) _irrigationCb(getIrrigationStats());
        } else if (field !== "id" && field !== "lat" && field !== "lng") {
            _points[idx].properties[field] = value;
        }
    }

    /** Seleccionar elementos desde la tabla */
    function selectElements(idsArray) {
        _selectedIds = new Set(idsArray);
        refreshPlantIcons();
    }

    /** Añadir un nuevo campo/columna a todos los registros */
    function addColumn(name, defaultValue = "") {
        _points.forEach(p => p.properties[name] = defaultValue);
        if (_tableUpdateCb) _tableUpdateCb();
    }

    /** Eliminar un campo/columna de todos los registros */
    function deleteColumn(name) {
        _points.forEach(p => delete p.properties[name]);
        if (_tableUpdateCb) _tableUpdateCb();
    }

    /** Devuelve estadísticas de riego */
    function getIrrigationStats() {
        const total = _points.length;
        const irrigated = _irrigatedSet.size;
        return { total, irrigated, dry: total - irrigated };
    }

    /** Resetea el estado de riego (al generar nueva malla) */
    function resetIrrigation() {
        _irrigatedSet.clear();
        if (_irrigationCb) _irrigationCb(getIrrigationStats());
    }

    // ── Lasso de selección de riego ──
    //
    // Permite dibujar un polígono temporal sobre el mapa para marcar todas las
    // plantas que queden dentro de él como regadas (irrigate) o secas (dry).
    // El polígono de selección se elimina automáticamente al finalizar.

    let _selCoords = [];    // vértices del lasso
    let _selVtx = [];    // círculos de vértice temporales
    let _selPoly = null;  // L.polygon del lasso
    let _selActive = false;
    let _selMode = null;  // 'irrigate' | 'dry'
    let _selDoneCb = null;  // callback(affectedCount)

    function startSelectionDraw(mode, onDone) {
        const m = map(); if (!m) return;
        // Cancelar cualquier selección previa
        _cancelSelInternal();
        _selActive = true;
        _selMode = mode;     // 'irrigate' | 'dry'
        _selDoneCb = onDone;
        _selCoords = [];
        m.getContainer().style.cursor = mode === 'irrigate' ? 'cell' : 'not-allowed';

        m._agroSelCH = e => {
            if (!_selActive) return;
            const { lat, lng } = e.latlng;
            _selCoords.push([lat, lng]);

            // Marcar vértice visual
            const vtx = L.circleMarker([lat, lng], {
                radius: 4, weight: 1.5,
                color: mode === 'irrigate' ? '#22d3ee' : '#f87171',
                fillColor: mode === 'irrigate' ? '#0e7490' : '#991b1b',
                fillOpacity: 1
            }).addTo(m);
            _selVtx.push(vtx);

            // Redibujar lasso temporal
            if (_selPoly) m.removeLayer(_selPoly);
            if (_selCoords.length >= 2) {
                _selPoly = L.polygon(_selCoords, {
                    color: mode === 'irrigate' ? '#22d3ee' : '#f87171',
                    weight: 1.5, dashArray: '5 4', opacity: 0.8,
                    fillOpacity: 0.06, fillColor: mode === 'irrigate' ? '#22d3ee' : '#f87171'
                }).addTo(m);
            }
        };
        m.on('click', m._agroSelCH);
    }

    function finishSelectionDraw() {
        const m = map(); if (!m || !_selActive) return 0;
        _selActive = false;
        m.getContainer().style.cursor = '';
        if (m._agroSelCH) { m.off('click', m._agroSelCH); delete m._agroSelCH; }

        let affected = 0;

        if (_selCoords.length >= 3) {
            // Construir polígono GeoJSON del lasso
            const ring = [..._selCoords, _selCoords[0]];
            const lassoGeo = {
                type: 'Feature',
                geometry: { type: 'Polygon', coordinates: [ring.map(([lat, lng]) => [lng, lat])] },
                properties: {}
            };

            // Filtrar plantas dentro del lasso con Turf.js
            _points.forEach((p, idx) => {
                const pt = turf.point([p.lng, p.lat]);
                if (turf.booleanPointInPolygon(pt, lassoGeo)) {
                    if (_selMode === 'irrigate') _irrigatedSet.add(idx);
                    else _irrigatedSet.delete(idx);
                    affected++;
                }
            });

            // Actualizar íconos de plantas afectadas
            refreshPlantIcons();
            if (_irrigationCb) _irrigationCb(getIrrigationStats());
        }

        // Limpiar lasso visual
        _cancelSelInternal();
        if (_selDoneCb) _selDoneCb(affected);
        return affected;
    }

    function cancelSelectionDraw() {
        const m = map(); if (!m) return;
        _selActive = false;
        m.getContainer().style.cursor = '';
        if (m._agroSelCH) { m.off('click', m._agroSelCH); delete m._agroSelCH; }
        _cancelSelInternal();
        if (_selDoneCb) _selDoneCb(0);
    }

    function _cancelSelInternal() {
        const m = map(); if (!m) return;
        _selVtx.forEach(v => m.removeLayer(v)); _selVtx = [];
        if (_selPoly) { m.removeLayer(_selPoly); _selPoly = null; }
        _selCoords = [];
    }

    function isSelectionActive() { return _selActive; }

    // ── Enrutamiento P2P Animado (Canvas) ──

    function startRouteMode(onStatus) {
        _routeMode = true;
        _routeStartIdx = null;
        _routeCb = onStatus;
        const m = map();
        if (m) m.getContainer().style.cursor = 'crosshair';
        if (_routeCb) _routeCb('Selecciona la primera planta (origen).', 1);
    }

    function cancelRouteMode() {
        _routeMode = false;
        _routeStartIdx = null;
        const m = map();
        if (m) m.getContainer().style.cursor = '';
        if (_routeCb) _routeCb('Conexión cancelada.', 0);
        refreshPlantIcons(); // quitar estilos de selección si los hay
    }

    function clearRoutes() {
        _routes = [];
        _initParticles(true); // vaciar partículas
        if (_routeCb) _routeCb('Rutas eliminadas.', 0);
    }

    function _handleRouteClick(idx) {
        if (_routeStartIdx === null) {
            // Primer clic
            _routeStartIdx = idx;
            refreshPlantIcons(); // Resaltar el seleccionado (lógica en _makePlantIcon)
            if (_routeCb) _routeCb('Apareamiento: Selecciona la segunda planta (destino).', 2);
        } else {
            // Segundo clic
            if (_routeStartIdx !== idx) {
                const ptA = _points[_routeStartIdx];
                const ptB = _points[idx];
                _routes.push([ptA, ptB]);
                _initCanvas();
            }
            // Resetear origenes pero mantenerse en modo 'route' para crear múltiples
            _routeStartIdx = null;
            refreshPlantIcons();
            if (_routeCb) _routeCb('Ruta creada. Selecciona otra planta origen (o Cancelar).', 1);
        }
    }

    function _initCanvas() {
        const m = map(); if (!m) return;

        if (!_canvas) {
            _canvas = document.createElement('canvas');
            _canvas.style.position = 'absolute';
            _canvas.style.top = 0; _canvas.style.left = 0;
            _canvas.style.pointerEvents = 'none';
            _canvas.style.zIndex = 300; // debajo de los marcadores
            m.getPanes().overlayPane.appendChild(_canvas);

            m.on('move', _syncCanvas);
            m.on('zoom', _syncCanvas);
        }

        if (!_animFrame) _animLoop();

        _initParticles(false); // append for new route
    }

    function _initParticles(clearAll = false) {
        if (clearAll) {
            _particles = [];
            _routes.forEach((route, rIdx) => _addRouteParticles(rIdx));
        } else if (_routes.length > 0) {
            // Solo agregar partículas para la ÚLTIMA ruta creada
            _addRouteParticles(_routes.length - 1);
        }
    }

    function _addRouteParticles(rIdx) {
        for (let i = 0; i < 15; i++) {
            _particles.push({
                rIdx: rIdx,
                t: Math.random(), // Posición a lo largo del camino (0 a 1)
                speed: 0.002 + Math.random() * 0.004,
                size: 1.0 + Math.random() * 1.5
            });
        }
    }

    function _syncCanvas() {
        // Redibujado forzado al mover el mapa para evitar lag visual si es necesario
    }

    function _animLoop() {
        if (!_canvas || _routes.length === 0) {
            _animFrame = null;
            if (_canvas) {
                const ctx = _canvas.getContext('2d');
                ctx.clearRect(0, 0, _canvas.width, _canvas.height);
            }
            return;
        }

        const m = map();
        const size = m.getSize();
        const scale = Math.pow(2, m.getZoom() - 17);
        const topLeft = m.containerPointToLayerPoint([0, 0]);

        _canvas.width = size.x;
        _canvas.height = size.y;
        L.DomUtil.setPosition(_canvas, topLeft);

        const ctx = _canvas.getContext('2d');

        // Precalcular puntos de pantalla de todas las rutas
        const screenRoutes = _routes.map(r => [
            m.latLngToLayerPoint([r[0].lat, r[0].lng]).subtract(topLeft),
            m.latLngToLayerPoint([r[1].lat, r[1].lng]).subtract(topLeft)
        ]);

        // 1. DIBUJAR VÍAS (Línea tenue de fondo)
        ctx.strokeStyle = "rgba(0, 255, 255, 0.08)";
        ctx.lineWidth = 0.5 * Math.max(0.5, scale); // Línea extra fina
        ctx.beginPath();
        screenRoutes.forEach(pts => {
            ctx.moveTo(pts[0].x, pts[0].y);
            ctx.lineTo(pts[1].x, pts[1].y);
        });
        ctx.stroke();

        // 2. ANIMAR PARTÍCULAS
        _particles.forEach(p => {
            p.t += p.speed;
            if (p.t > 1) p.t = 0;

            const pts = screenRoutes[p.rIdx];
            if (!pts) return;

            const curX = pts[0].x + (pts[1].x - pts[0].x) * p.t;
            const curY = pts[0].y + (pts[1].y - pts[0].y) * p.t;

            // Estética de la partícula (Cometa de neón)
            ctx.save();
            ctx.shadowBlur = 8 * Math.max(0.5, scale);
            ctx.shadowColor = "#06b6d4";
            ctx.fillStyle = "rgba(34, 211, 238, 0.9)";

            ctx.beginPath();
            ctx.arc(curX, curY, p.size * Math.max(0.5, scale), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        });

        _animFrame = requestAnimationFrame(_animLoop);
    }

    // ── Limpieza ──

    function clearGrid() {
        const m = map(); if (!m) return;
        [..._ptLayers, ..._lineLayers].forEach(l => m.removeLayer(l));
        _ptLayers = []; _lineLayers = [];
    }

    function clearPolygon() {
        const m = map(); if (!m) return;
        _clearTemp();
        if (_polyLayer) { m.removeLayer(_polyLayer); _polyLayer = null; }
        _vertices.forEach(v => m.removeLayer(v)); _vertices = [];
        _coords = [];
    }

    function clearAll() {
        clearPolygon(); clearGrid();
        _points = []; _irrigatedSet.clear();
        clearRoutes();
        cancelRouteMode();
        if (_irrigationCb) _irrigationCb({ total: 0, irrigated: 0, dry: 0 });
    }

    function _updateTemp() {
        const m = map(); if (!m || _coords.length < 2) return;
        _clearTemp();
        _tempLayer = L.polygon(_coords, { ..._polyStyle, fillOpacity: 0.05 }).addTo(m);
    }
    function _clearTemp() {
        const m = map();
        if (_tempLayer && m) { m.removeLayer(_tempLayer); _tempLayer = null; }
    }

    return {
        startDrawing, finishDrawing, cancelDrawing,
        renderGrid, clearGrid, clearPolygon, clearAll,
        markAll, invertAll, resetIrrigation,
        onIrrigationChange, getIrrigationStats,
        onTableUpdate, onTableSelect, getTableData, updateFromTable,
        selectElements, addColumn, deleteColumn,
        startSelectionDraw, finishSelectionDraw, cancelSelectionDraw, isSelectionActive,
        startRouteMode, cancelRouteMode, clearRoutes
    };
})();


// ============================================================================
// MÓDULO 3: COMPONENTE REACT — SIDEBAR AGRÍCOLA v2
// ============================================================================

const { useState: uSt, useEffect: uEff, useRef: uRef, useCallback: uCb } = React;

window.AgroSidebar = React.memo(function AgroSidebar(props) {
    const { isOpen, onToggle, isTableOpen, onToggleTable, onExportToGIS, layout = 'sidebar' } = props;

    // ── Estado de dibujo ──
    const [isDrawing, setIsDrawing] = uSt(false);
    const [vtxCount, setVtxCount] = uSt(0);
    const [polygon, setPolygon] = uSt(null);    // GeoJSON Feature
    const [areaSqm, setAreaSqm] = uSt(0);

    // ── Estado de malla ──
    const [distance, setDistance] = uSt(50);
    const [ptTarget, setPtTarget] = uSt(0);
    const [gridResult, setGridResult] = uSt(null);
    const [showPts, setShowPts] = uSt(true);
    const [showLines, setShowLines] = uSt(true);
    const [isCalc, setIsCalc] = uSt(false);
    const [status, setStatus] = uSt('');

    // ── Estado de riego y rutas ──
    const [irrigStats, setIrrigStats] = uSt({ total: 0, irrigated: 0, dry: 0 });
    const [selMode, setSelMode] = uSt(null);   // null | 'irrigate' | 'dry' | 'route'
    const [selVtxCount, setSelVtxCount] = uSt(0);
    const [routeStatus, setRouteStatus] = uSt('');

    // Registrar callback de riego una sola vez
    uEff(() => {
        AgroMapController.onIrrigationChange(stats => setIrrigStats({ ...stats }));
    }, []);

    // Helper unificado para cancelar acciones de Card 3
    const handleCancelModes = () => {
        if (selMode === 'route') AgroMapController.cancelRouteMode();
        else AgroMapController.cancelSelectionDraw();
        setSelMode(null);
        setRouteStatus('');
        setStatus('Acción cancelada.');
    };

    const handleExportToGIS = () => {
        if (!gridResult) return;

        const tableData = AgroMapController.getTableData();
        const pointsFC = {
            type: 'FeatureCollection',
            features: tableData.map((d, idx) => ({
                type: 'Feature',
                geometry: { type: 'Point', coordinates: [parseFloat(d.lng), parseFloat(d.lat)] },
                properties: { ...d, __fid: idx + 1 }
            }))
        };

        const linesFC = {
            type: 'FeatureCollection',
            features: [...gridResult.hLines, ...gridResult.vLines].map((coords, idx) => ({
                type: 'Feature',
                geometry: {
                    type: 'LineString',
                    coordinates: coords.map(c => [c[1], c[0]])
                },
                properties: { id: idx + 1, __fid: idx + 1 }
            }))
        };

        if (onExportToGIS) {
            onExportToGIS(pointsFC, linesFC);
            setStatus('Exportado a Capas SIG.');
        }
    };

    // Refs para evitar loops en sincronización bidireccional
    const distLock = uRef(false);
    const cntLock = uRef(false);

    // ── Limpiar acciones pendientes al cerrar ──
    uEff(() => {
        if (!isOpen) {
            // Solo cancelamos interacciones pendientes, pero NO borramos el mapa
            if (isDrawing) {
                AgroMapController.cancelDrawing();
                setIsDrawing(false);
                setVtxCount(0);
                setStatus('');
            }
            if (selMode) {
                handleCancelModes();
            }
        }
    }, [isOpen]);

    // ── Re-render de grilla al cambiar visibilidad ──
    uEff(() => {
        if (gridResult) AgroMapController.renderGrid(gridResult, showPts, showLines);
    }, [showPts, showLines]);

    // ─────────────────────────────────────────────────────────
    // SINCRONIZACIÓN BIDIRECCIONAL equidistancia ↔ puntos
    // ─────────────────────────────────────────────────────────

    /** Usuario cambia la distancia → estimar cantidad de puntos */
    const handleDistanceChange = uCb((raw) => {
        if (distLock.current) return;
        const d = Math.max(1, Math.min(5000, Number(raw) || 1));
        setDistance(d);
        if (areaSqm > 0) {
            cntLock.current = true;
            setPtTarget(AgroGeometryEngine.countFromDistance(areaSqm, d));
            setTimeout(() => { cntLock.current = false; }, 0);
        }
    }, [areaSqm]);

    /** Usuario cambia la cantidad → estimar distancia */
    const handleTargetChange = uCb((raw) => {
        if (cntLock.current) return;
        const n = Math.max(1, Math.min(100000, Number(raw) || 1));
        setPtTarget(n);
        if (areaSqm > 0) {
            distLock.current = true;
            setDistance(AgroGeometryEngine.distanceFromCount(areaSqm, n));
            setTimeout(() => { cntLock.current = false; }, 0);
        }
    }, [areaSqm]);

    // ─────────────────────────────────────────────────────────
    // ACCIONES DE DIBUJO
    // ─────────────────────────────────────────────────────────

    const handleStartDraw = () => {
        AgroMapController.clearAll();
        setPolygon(null); setAreaSqm(0);
        setGridResult(null); setVtxCount(0);
        setPtTarget(0);
        setStatus('Clic en el mapa para añadir vértices. Mínimo 3.');
        setIsDrawing(true);
        AgroMapController.startDrawing(coords => setVtxCount(coords.length));
    };

    const handleFinishDraw = () => {
        setIsDrawing(false);
        const geo = AgroMapController.finishDrawing();
        if (!geo) { setStatus('Se necesitan al menos 3 vértices.'); return; }
        const area = Math.round(turf.area(geo));
        setPolygon(geo);
        setAreaSqm(area);
        // Estimar cantidad inicial con la distancia actual
        setPtTarget(AgroGeometryEngine.countFromDistance(area, distance));
        setStatus(`Polígono listo · ${AgroGeometryEngine.formatArea(area)}`);
    };

    const handleCancelDraw = () => {
        AgroMapController.cancelDrawing();
        setIsDrawing(false); setVtxCount(0);
        setStatus('Dibujo cancelado.');
    };

    // ─────────────────────────────────────────────────────────
    // GENERACIÓN DE MALLA
    // ─────────────────────────────────────────────────────────

    const handleGenerate = uCb(() => {
        if (!polygon) { setStatus('Dibuja un polígono primero.'); return; }
        setIsCalc(true);
        setStatus('Calculando grilla...');
        setTimeout(() => {
            const result = AgroGeometryEngine.generateGrid(polygon.geometry, distance);
            AgroMapController.resetIrrigation();     // nueva malla = resetear riego
            setGridResult(result);
            setIrrigStats({ total: result.count, irrigated: 0, dry: result.count });
            AgroMapController.renderGrid(result, showPts, showLines);
            setStatus(result.count === 0
                ? 'Sin resultados. Reduce la distancia o amplía el polígono.'
                : `${result.count.toLocaleString('es-CL')} planta(s) generadas.`
            );
            setIsCalc(false);
        }, 40);
    }, [polygon, distance, showPts, showLines]);

    const handleClearGrid = () => {
        AgroMapController.clearGrid();
        AgroMapController.resetIrrigation();
        setGridResult(null);
        setIrrigStats({ total: 0, irrigated: 0, dry: 0 });
        setStatus('Grilla borrada.');
    };

    // ─────────────────────────────────────────────────────────
    // RENDER
    // ─────────────────────────────────────────────────────────

    const hasPolygon = Boolean(polygon);

    if (layout === 'ribbon') {
        const hasPolygon = Boolean(polygon);
        return (
            <div className={`flex items-stretch gap-6 h-[220px] p-4 ${isOpen ? '' : 'hidden'}`}>
                {/* Grupo 1: Herramientas de Área */}
                <div className="flex flex-col border-r border-slate-800/50 pr-6 shrink-0 min-w-[150px]">
                    <div className="flex-1 space-y-3">
                        {!isDrawing ? (
                            <button 
                                className="btn btn-xs w-full justify-start gap-2 btn-outline border-emerald-500/30 text-emerald-400"
                                onClick={handleStartDraw}
                            >
                                <i className="bi bi-pentagon-fill"></i>
                                DIBUJAR ÁREA
                            </button>
                        ) : (
                            <button 
                                className="btn btn-xs w-full justify-start gap-2 btn-error"
                                onClick={handleFinishDraw}
                            >
                                <i className="bi bi-stop-circle"></i>
                                TERMINAR ({vtxCount})
                            </button>
                        )}
                        <div className="text-[10px] font-mono text-emerald-300 bg-emerald-900/20 p-2 rounded-lg border border-emerald-500/10">
                            {areaSqm.toLocaleString('es-CL')} m²
                        </div>
                    </div>
                    <div className="mt-2 text-[8px] font-black text-slate-600 uppercase tracking-widest text-center">Área de Cultivo</div>
                </div>

                {/* Grupo 2: Malla */}
                <div className="flex flex-col border-r border-slate-800/50 pr-6 shrink-0 min-w-[200px]">
                    <div className="flex-1 space-y-2">
                        <div className="flex items-center gap-2">
                            <span className="text-[8px] font-black text-slate-500">DIST.</span>
                            <input 
                                type="range" min="15" max="150" value={distance} 
                                onChange={(e) => setDistance(Number(e.target.value))}
                                className="range range-xs !h-2 range-emerald flex-1"
                            />
                            <span className="text-[9px] font-mono text-emerald-400 w-8">{distance}m</span>
                        </div>
                        <div className="flex gap-1">
                            <button className="btn btn-[8px] h-7 min-h-0 flex-1 bg-emerald-600 border-none text-white hover:bg-emerald-500" onClick={handleGenerate}>GENERAR</button>
                            <button className="btn btn-[8px] h-7 min-h-0 flex-1 btn-outline border-slate-700" onClick={handleClearGrid}>BORRAR</button>
                        </div>
                        <div className="flex gap-1">
                             <button className={`btn btn-[6px] h-6 min-h-0 flex-1 ${showPts ? 'bg-emerald-500/20 text-emerald-400' : 'text-slate-500'}`} onClick={() => setShowPts(!showPts)}>PUNTOS</button>
                             <button className={`btn btn-[6px] h-6 min-h-0 flex-1 ${showLines ? 'bg-emerald-500/20 text-emerald-400' : 'text-slate-500'}`} onClick={() => setShowLines(!showLines)}>LÍNEAS</button>
                        </div>
                    </div>
                    <div className="mt-2 text-[8px] font-black text-slate-600 uppercase tracking-widest text-center">Malla Agrícola</div>
                </div>

                {/* Grupo 3: Riego */}
                <div className="flex flex-col border-r border-slate-800/50 pr-6 shrink-0">
                    <div className="flex-1 flex flex-col justify-center gap-1.5 min-w-[140px]">
                        <div className="flex gap-1">
                            <button className="btn btn-[8px] h-7 min-h-0 flex-1 bg-cyan-600 text-white border-none" onClick={() => AgroMapController.markAll(true)}>REGAR TODO</button>
                            <button className="btn btn-[8px] h-7 min-h-0 flex-1 bg-rose-600 text-white border-none" onClick={() => AgroMapController.markAll(false)}>SECAR TODO</button>
                        </div>
                        <div className="flex gap-1">
                            <button className="btn btn-[8px] h-7 min-h-0 flex-1 btn-outline border-cyan-500/40 text-cyan-400" onClick={() => { setSelMode('irrigate'); AgroMapController.startSelectionDraw('irrigate', (n)=>setSelMode(null));}}>LASSO RIEGO</button>
                            <button className="btn btn-[8px] h-7 min-h-0 flex-1 btn-outline border-emerald-500/40 text-emerald-400" onClick={() => { setSelMode('route'); AgroMapController.startRouteMode((m,s)=>{ if(s===0)setSelMode(null); }); }}>UNIR PLANTAS</button>
                        </div>
                    </div>
                    <div className="mt-2 text-[8px] font-black text-slate-600 uppercase tracking-widest text-center">Estatus y Riego</div>
                </div>

                {/* Grupo 4: Acciones GIS */}
                <div className="flex flex-col shrink-0 min-w-[100px]">
                    <div className="flex-1 flex flex-col justify-center gap-2">
                        <button className="btn btn-xs btn-outline border-indigo-500/50 text-indigo-400 h-8 gap-2" onClick={onExportToGIS}>
                            <i className="bi bi-box-arrow-up"></i> EXPORTAR SIG
                        </button>
                        <button className={`btn btn-xs h-8 gap-2 ${isTableOpen ? 'bg-indigo-600 text-white' : 'btn-outline border-slate-700 text-slate-400'}`} onClick={onToggleTable}>
                            <i className="bi bi-table"></i> TABLA
                        </button>
                    </div>
                    <div className="mt-2 text-[8px] font-black text-slate-600 uppercase tracking-widest text-center">Salida de Datos</div>
                </div>
            </div>
        );
    }

    return (
        <>
            <aside className={`agro-sidebar ${isOpen ? 'agro-sidebar--open' : ''}`} aria-hidden={!isOpen}>

                {/* ── Header ── */}
                <div className="agro-header">
                    <div className="agro-header__icon">
                        <i className="bi bi-flower1"></i>
                    </div>
                    <div>
                        <p className="agro-header__label">GeoDesigner PRO</p>
                        <h2 className="agro-header__title">Herramientas Agrícolas</h2>
                    </div>
                </div>

                {/* ── Mensaje de estado ── */}
                {status && (
                    <div className="agro-status" role="status">
                        <i className="bi bi-info-circle-fill" aria-hidden="true"></i>
                        <span>{status}</span>
                    </div>
                )}

                {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
                    CARD 1: CREACIÓN DE POLÍGONO
                ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
                <section className="agro-card">
                    <h3 className="agro-card__title">
                        <i className="bi bi-pentagon-fill" aria-hidden="true"></i>
                        Creación de Polígono
                    </h3>

                    {/* Indicador de vértices durante dibujo */}
                    {(isDrawing || hasPolygon) && (
                        <div className="agro-kv">
                            <span className="agro-kv__label">Vértices</span>
                            <span className="agro-kv__value">{vtxCount}{hasPolygon && !isDrawing ? ' ✓' : ''}</span>
                        </div>
                    )}

                    <div className="agro-btn-row">
                        {!isDrawing && !hasPolygon && (
                            <button className="btn btn-sm btn-success agro-btn--full" onClick={handleStartDraw}>
                                <i className="bi bi-pencil-fill"></i>
                                <span>Dibujar Polígono</span>
                            </button>
                        )}

                        {isDrawing && (
                            <>
                                <p className="agro-hint">Haciendo clic en el mapa…</p>
                                <div className="agro-btn-row agro-btn-row--grid2">
                                    <button
                                        className="btn btn-sm btn-success"
                                        disabled={vtxCount < 3}
                                        onClick={handleFinishDraw}
                                    >
                                        <i className="bi bi-check-circle-fill"></i>
                                        <span>Finalizar</span>
                                    </button>
                                    <button className="btn btn-sm btn-ghost agro-btn--danger" onClick={handleCancelDraw}>
                                        <i className="bi bi-x-circle"></i>
                                        <span>Cancelar</span>
                                    </button>
                                </div>
                            </>
                        )}

                        {hasPolygon && !isDrawing && (
                            <div className="agro-btn-row agro-btn-row--grid2">
                                <button className="btn btn-sm btn-outline btn-success" onClick={handleStartDraw}>
                                    <i className="bi bi-arrow-counterclockwise"></i>
                                    <span>Redibujar</span>
                                </button>
                                <button className="btn btn-sm btn-ghost" onClick={() => {
                                    AgroMapController.clearAll();
                                    setPolygon(null); setAreaSqm(0);
                                    setGridResult(null); setVtxCount(0);
                                    setPtTarget(0); setStatus('Capas borradas.');
                                }}>
                                    <i className="bi bi-trash3-fill"></i>
                                    <span>Limpiar</span>
                                </button>
                            </div>
                        )}
                    </div>
                </section>

                {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
                    CARD 2: GENERACIÓN DE MALLA
                ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
                <section className={`agro-card ${!hasPolygon ? 'agro-card--disabled' : ''}`} aria-disabled={!hasPolygon}>
                    <h3 className="agro-card__title">
                        <i className="bi bi-grid-3x3-gap-fill" aria-hidden="true"></i>
                        Malla Equidistante
                    </h3>

                    {!hasPolygon ? (
                        <p className="agro-hint agro-hint--center">
                            <i className="bi bi-arrow-up" aria-hidden="true"></i>
                            Crea un polígono para habilitar esta sección.
                        </p>
                    ) : (
                        <>
                            {/* ── Control 1: Distancia ── */}
                            <div className="agro-control">
                                <label className="agro-label">
                                    <span>Distancia entre puntos</span>
                                    <strong className="agro-label__badge">{distance} m</strong>
                                </label>
                                <input
                                    type="range"
                                    className="range range-xs range-success"
                                    min="5" max="1000" step="5"
                                    value={distance}
                                    onChange={e => handleDistanceChange(e.target.value)}
                                    aria-label="Distancia en metros"
                                />
                                <div className="agro-range-hints">
                                    <span>5 m</span><span>1 000 m</span>
                                </div>
                                <input
                                    type="number"
                                    className="input input-bordered input-sm input-success agro-numbox"
                                    min="1" max="5000"
                                    value={distance}
                                    onChange={e => handleDistanceChange(e.target.value)}
                                    aria-label="Distancia en metros (numérico)"
                                />
                            </div>

                            {/* ── Control 2: Cantidad de puntos (NUEVO) ── */}
                            <div className="agro-control">
                                <label className="agro-label">
                                    <span>Cantidad de puntos</span>
                                    <span className="agro-label__hint">↕ sincronizado</span>
                                </label>
                                <input
                                    type="number"
                                    className="input input-bordered input-sm input-warning agro-numbox"
                                    min="1" max="100000"
                                    value={ptTarget}
                                    onChange={e => handleTargetChange(e.target.value)}
                                    aria-label="Cantidad de puntos objetivo"
                                />
                                <p className="agro-hint">Cambia este valor y la distancia se recalcula.</p>
                            </div>

                            {/* ── Botones de acción ── */}
                            <div className="agro-btn-row agro-btn-row--grid2">
                                <button
                                    className={`btn btn-sm btn-success ${isCalc ? 'loading' : ''}`}
                                    onClick={handleGenerate}
                                    disabled={isCalc}
                                >
                                    {!isCalc && <i className="bi bi-stars" aria-hidden="true"></i>}
                                    <span>{gridResult ? 'Actualizar malla' : 'Generar malla'}</span>
                                </button>
                                <button
                                    className="btn btn-sm btn-ghost"
                                    disabled={!gridResult}
                                    onClick={handleClearGrid}
                                >
                                    <i className="bi bi-eraser-fill" aria-hidden="true"></i>
                                    <span>Borrar</span>
                                </button>
                            </div>

                            {/* ── Botón Tabla de Atributos ── */}
                            <div className="agro-btn-row mt-2">
                                <button
                                    className={`btn btn-sm w-full font-black tracking-widest uppercase flex items-center justify-center gap-2 transition-all ${isTableOpen ? 'bg-emerald-600 border-emerald-500 text-white shadow-[0_0_15px_rgba(5,150,105,0.4)]' : 'btn-outline border-slate-700 text-slate-300 hover:text-emerald-400 hover:border-emerald-700 hover:bg-emerald-950/30'}`}
                                    disabled={!gridResult}
                                    onClick={onToggleTable}
                                >
                                    <i className="bi bi-table text-sm" aria-hidden="true"></i>
                                    <span>{isTableOpen ? 'Ocultar Atributos' : 'Tabla de Atributos'}</span>
                                </button>
                                <button
                                    className="btn btn-sm btn-info w-full font-black tracking-widest uppercase flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(6,182,212,0.3)] transition-all hover:scale-[1.02]"
                                    disabled={!gridResult}
                                    onClick={handleExportToGIS}
                                >
                                    <i className="bi bi-send-fill text-sm"></i>
                                    <span>Pasar a Capas SIG</span>
                                </button>
                            </div>

                            {/* ── Checkboxes de visualización ── */}
                            <div className="agro-checks">
                                <label className="cursor-pointer flex items-center gap-3">
                                    <input
                                        type="checkbox"
                                        className="checkbox checkbox-xs checkbox-success"
                                        checked={showPts}
                                        onChange={e => setShowPts(e.target.checked)}
                                    />
                                    <span className="agro-checks__label">
                                        <i className="bi bi-record-circle" aria-hidden="true"></i>
                                        Mostrar puntos
                                    </span>
                                </label>
                                <label className="cursor-pointer flex items-center gap-3">
                                    <input
                                        type="checkbox"
                                        className="checkbox checkbox-xs checkbox-success"
                                        checked={showLines}
                                        onChange={e => setShowLines(e.target.checked)}
                                    />
                                    <span className="agro-checks__label">
                                        <i className="bi bi-grid" aria-hidden="true"></i>
                                        Mostrar líneas de conexión
                                    </span>
                                </label>
                            </div>

                            {/* ── Indicadores dinámicos ── */}
                            {gridResult && (
                                <div className="agro-stats">
                                    <div className="agro-stat">
                                        <i className="bi bi-record-circle-fill" aria-hidden="true"></i>
                                        <p className="agro-stat__value">{gridResult.count.toLocaleString('es-CL')}</p>
                                        <p className="agro-stat__label">Puntos</p>
                                    </div>
                                    <div className="agro-stat">
                                        <i className="bi bi-bounding-box" aria-hidden="true"></i>
                                        <p className="agro-stat__value">{AgroGeometryEngine.formatArea(gridResult.areaSqm)}</p>
                                        <p className="agro-stat__label">Área</p>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </section>

                {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
                    CARD 3: SELECTOR DE RIEGO
                ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
                <section className={`agro-card ${!gridResult ? 'agro-card--disabled' : ''}`}>
                    <h3 className="agro-card__title" style={{ color: 'hsl(var(--in))' }}>
                        <i className="bi bi-droplet-fill" aria-hidden="true"></i>
                        Estado de Riego
                    </h3>

                    {!gridResult ? (
                        <p className="agro-hint agro-hint--center">
                            <i className="bi bi-arrow-up"></i> Genera una malla primero.
                        </p>
                    ) : (
                        <>
                            {/* ── Barra de progreso ── */}
                            <div className="agro-irrig-bar-wrap">
                                <div
                                    className="agro-irrig-bar"
                                    style={{ width: irrigStats.total > 0 ? `${(irrigStats.irrigated / irrigStats.total * 100).toFixed(1)}%` : '0%' }}
                                ></div>
                            </div>
                            <p className="agro-hint" style={{ textAlign: 'center', marginBottom: '10px' }}>
                                {irrigStats.total > 0
                                    ? `${(irrigStats.irrigated / irrigStats.total * 100).toFixed(0)}% de plantas regadas`
                                    : 'Sin plantas'}
                            </p>

                            {/* ── Contadores ── */}
                            <div className="agro-stats" style={{ marginBottom: '12px' }}>
                                <div className="agro-stat agro-stat--irrigated">
                                    <i className="bi bi-droplet-fill"></i>
                                    <p className="agro-stat__value" style={{ color: '#22d3ee' }}>{irrigStats.irrigated.toLocaleString('es-CL')}</p>
                                    <p className="agro-stat__label">Regadas</p>
                                </div>
                                <div className="agro-stat agro-stat--dry">
                                    <i className="bi bi-droplet" style={{ color: '#f87171' }}></i>
                                    <p className="agro-stat__value" style={{ color: '#f87171' }}>{irrigStats.dry.toLocaleString('es-CL')}</p>
                                    <p className="agro-stat__label">Sin riego</p>
                                </div>
                            </div>

                            {/* ── SELECTOR DE ÁREA POR LASSO ── */}
                            <div className="agro-lasso-section">
                                <p className="agro-lasso-title">
                                    <i className="bi bi-pencil-square"></i>
                                    Selección por área
                                </p>

                                {/* Estado: ninguna selección activa */}
                                {!selMode && (
                                    <div className="agro-btn-row agro-btn-row--grid2">
                                        <button
                                            className="btn btn-sm agro-btn--irrigate agro-btn--outline-cyan"
                                            onClick={() => {
                                                setSelMode('irrigate');
                                                AgroMapController.startSelectionDraw('irrigate', (count) => {
                                                    setSelMode(null);
                                                    if (count > 0) setStatus(`${count} planta(s) marcadas como regadas.`);
                                                    else setStatus('Selección cancelada (< 3 vértices).');
                                                });
                                                setStatus('Dibuja el área de riego en el mapa. Mín. 3 vértices.');
                                            }}
                                        >
                                            <i className="bi bi-droplet-fill"></i>
                                            <span>Regar área</span>
                                        </button>
                                        <button
                                            className="btn btn-sm agro-btn--dry agro-btn--outline-red"
                                            onClick={() => {
                                                setSelMode('dry');
                                                AgroMapController.startSelectionDraw('dry', (count) => {
                                                    setSelMode(null);
                                                    if (count > 0) setStatus(`${count} planta(s) marcadas como secas.`);
                                                    else setStatus('Selección cancelada.');
                                                });
                                                setStatus('Dibuja el área a secar en el mapa. Mín. 3 vértices.');
                                            }}
                                        >
                                            <i className="bi bi-droplet"></i>
                                            <span>Secar área</span>
                                        </button>
                                    </div>
                                )}
                                {/* ── Enrutamiento P2P ── */}
                                {!selMode && (
                                    <div className="agro-btn-row agro-btn-row--grid2" style={{ marginTop: '8px' }}>
                                        <button
                                            className="btn btn-sm btn-outline btn-info"
                                            onClick={() => {
                                                setSelMode('route');
                                                AgroMapController.startRouteMode((msg, step) => {
                                                    setRouteStatus(msg);
                                                    if (step === 0) setSelMode(null); // finished or cancelled
                                                });
                                            }}
                                        >
                                            <i className="bi bi-bezier2"></i>
                                            <span>Unir Plantas</span>
                                        </button>
                                        <button
                                            className="btn btn-sm btn-ghost"
                                            onClick={() => AgroMapController.clearRoutes()}
                                        >
                                            <i className="bi bi-eraser-fill"></i>
                                            <span>Borrar Rutas</span>
                                        </button>
                                    </div>
                                )}

                                {/* Estado: lasso activo */}
                                {(selMode === 'irrigate' || selMode === 'dry') && (
                                    <div className="agro-lasso-active" style={{
                                        borderColor: selMode === 'irrigate' ? '#22d3ee' : '#f87171',
                                        marginTop: '8px'
                                    }}>
                                        <p className="agro-lasso-active__label" style={{
                                            color: selMode === 'irrigate' ? '#22d3ee' : '#f87171'
                                        }}>
                                            <i className={`bi bi-${selMode === 'irrigate' ? 'droplet-fill' : 'droplet'}`}></i>
                                            {selMode === 'irrigate' ? ' Lasso de riego activo' : ' Lasso de secado activo'}
                                        </p>
                                        <p className="agro-hint" style={{ margin: '4px 0 10px' }}>
                                            Haz clic en el mapa para añadir vértices. Mínimo 3.
                                        </p>
                                        <div className="agro-btn-row agro-btn-row--grid2">
                                            <button
                                                className="btn btn-sm btn-success"
                                                onClick={() => {
                                                    const n = AgroMapController.finishSelectionDraw();
                                                    setSelMode(null);
                                                }}
                                            >
                                                <i className="bi bi-check-circle-fill"></i>
                                                <span>Aplicar</span>
                                            </button>
                                            <button
                                                className="btn btn-sm btn-ghost"
                                                onClick={handleCancelModes}
                                            >
                                                <i className="bi bi-x-circle"></i>
                                                <span>Cancelar</span>
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Estado: route activo */}
                                {selMode === 'route' && (
                                    <div className="agro-lasso-active" style={{ borderColor: '#0ea5e9', marginTop: '8px' }}>
                                        <p className="agro-lasso-active__label" style={{ color: '#0ea5e9' }}>
                                            <i className="bi bi-bezier2"></i> Creando Ruta de Riego
                                        </p>
                                        <p className="agro-hint" style={{ margin: '4px 0 10px' }}>
                                            {routeStatus}
                                        </p>
                                        <button
                                            className="btn btn-sm btn-ghost agro-btn--full"
                                            onClick={handleCancelModes}
                                        >
                                            <i className="bi bi-x-circle"></i>
                                            <span>Cancelar Conexión</span>
                                        </button>
                                    </div>
                                )}
                            </div>

                            {/* ── Separador ── */}
                            <div className="agro-divider">Controles globales</div>

                            {/* ── Botones globales ── */}
                            <div className="agro-btn-row agro-btn-row--grid2" style={{ marginBottom: '8px' }}>
                                <button
                                    className="btn btn-sm btn-ghost"
                                    onClick={() => AgroMapController.markAll(true)}
                                >
                                    <i className="bi bi-droplet-fill" style={{ color: '#22d3ee' }}></i>
                                    <span>Regar todo</span>
                                </button>
                                <button
                                    className="btn btn-sm btn-ghost"
                                    onClick={() => AgroMapController.markAll(false)}
                                >
                                    <i className="bi bi-droplet" style={{ color: '#f87171' }}></i>
                                    <span>Secar todo</span>
                                </button>
                            </div>
                            <button
                                className="btn btn-sm btn-ghost agro-btn--full"
                                onClick={() => AgroMapController.invertAll()}
                            >
                                <i className="bi bi-arrow-left-right"></i>
                                <span>Invertir selección</span>
                            </button>

                            {/* ── Instrucción clic directo ── */}
                            <p className="agro-hint" style={{ marginTop: '10px' }}>
                                <i className="bi bi-cursor-fill"></i>
                                También puedes clicar cada planta para alternar su estado.
                            </p>
                        </>
                    )}
                </section>

                {/* ── Footer ── */}
                <footer className="agro-footer">
                    <p>Motor: Turf.js · PointGrid + BooleanPIP · v2.0</p>
                </footer>
            </aside>
        </>
    );
});

// Exponer en scope global
window.AgroGeometryEngine = AgroGeometryEngine;
window.AgroMapController = AgroMapController;


// ============================================================================
// ESTILOS — Integrados al tema global via CSS custom properties DaisyUI
// ============================================================================
// Se usa "hsl(var(--xxx))" para heredar el tema activo (dark/light).
// Los colores de marca agrícola se expresan solo como modificadores del
// sistema de colores existente, garantizando contraste WCAG AA.
// ============================================================================

const _agroStyle = document.createElement('style');
_agroStyle.innerHTML = `
/* ── Botón toggle (borde derecho de pantalla) ── */
.agro-toggle-btn {
    position: fixed;
    right: 0;
    top: 9rem;
    background: #020617;
    border: 1px solid #1e293b;
    border-right: none;
    color: #22c55e;
    padding: 0.8rem;
    border-radius: 1rem 0 0 1rem;
    cursor: pointer;
    transition: right 0.45s cubic-bezier(0.4,0,0.2,1),
                background 0.2s,
                color 0.2s;
    box-shadow: -6px 0 24px rgba(0,0,0,0.5);
    font-size: 18px;
    line-height: 1;
    user-select: none;
    z-index: 600; /* Higher than other sidebars */
}
.ui-theme-light .agro-toggle-btn {
    background: #f8fafc;
    border-color: #cbd5e1;
    color: #16a34a;
    box-shadow: -6px 0 24px rgba(0,0,0,0.1);
}
.agro-toggle-btn:hover {
    background: #1e293b;
}
.ui-theme-light .agro-toggle-btn:hover {
    background: #f1f5f9;
}

/* ── Panel principal ── */
.agro-sidebar {
    position: fixed;
    right: -344px;
    top: 0;
    width: 340px;
    height: 100vh;
    background: #020617;
    border-left: 1px solid #1e293b;
    z-index: 450;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    overflow-x: hidden;
    transition: right 0.45s cubic-bezier(0.4,0,0.2,1);
    box-shadow: -20px 0 50px rgba(0,0,0,0.4);
    padding: 1.75rem 1.5rem;
    scrollbar-width: thin;
    scrollbar-color: #334155 transparent;
}
.ui-theme-light .agro-sidebar {
    background: #ffffff;
    border-left-color: #cbd5e1;
    box-shadow: -20px 0 50px rgba(0,0,0,0.05);
}
.agro-sidebar::-webkit-scrollbar { width: 4px; }
.agro-sidebar::-webkit-scrollbar-thumb {
    background: hsl(var(--bc) / 0.15);
    border-radius: 99px;
}
.agro-sidebar--open { right: 0; }

/* ── Header ── */
.agro-header {
    display: flex;
    align-items: center;
    gap: 0.875rem;
    margin-bottom: 1.5rem;
}
.agro-header__icon {
    width: 46px; height: 46px; flex-shrink: 0;
    background: hsl(var(--su) / 0.15);
    color: hsl(var(--su));
    border: 1px solid hsl(var(--su) / 0.25);
    border-radius: 14px;
    display: flex; align-items: center; justify-content: center;
    font-size: 22px;
}
.agro-header__label {
    font-size: 9px;
    font-weight: 900;
    text-transform: uppercase;
    letter-spacing: .35em;
    color: hsl(var(--su));
    margin: 0 0 2px;
}
.agro-header__title {
    font-size: 17px;
    font-weight: 900;
    color: #ffffff;
    margin: 0;
    line-height: 1.15;
}
.ui-theme-light .agro-header__title {
    color: #0f172a;
}

/* ── Status badge ── */
.agro-status {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    background: rgba(34, 197, 94, 0.1);
    border: 1px solid rgba(34, 197, 94, 0.2);
    border-radius: 10px;
    padding: 9px 12px;
    margin-bottom: 1rem;
    font-size: 10px;
    font-weight: 700;
    color: #94a3b8;
    line-height: 1.4;
}
.ui-theme-light .agro-status {
    background: rgba(34, 197, 94, 0.05);
    color: #475569;
}
.agro-status i { color: hsl(var(--su)); flex-shrink: 0; margin-top: 0.5px; }

/* ── Cards ── */
.agro-card {
    background: #0f172a;
    border: 1px solid #1e293b;
    border-radius: 1.25rem;
    padding: 1.25rem;
    margin-bottom: 1rem;
    transition: border-color 0.3s;
}
.ui-theme-light .agro-card {
    background: #f8fafc;
    border-color: #e2e8f0;
}
.agro-card--disabled {
    opacity: 0.55;
    pointer-events: none;
}
.agro-card__title {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 10px;
    font-weight: 900;
    text-transform: uppercase;
    letter-spacing: .15em;
    color: hsl(var(--su));
    margin: 0 0 1rem;
}

/* ── Key-value row ── */
.agro-kv {
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: #020617;
    border: 1px solid #1e293b;
    border-radius: 8px;
    padding: 6px 12px;
    margin-bottom: 10px;
}
.ui-theme-light .agro-kv {
    background: #ffffff;
    border-color: #e2e8f0;
}
.agro-kv__label {
    font-size: 9px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: .12em;
    color: hsl(var(--bc) / 0.5);
}
.agro-kv__value {
    font-size: 13px;
    font-weight: 900;
    color: hsl(var(--su));
}

/* ── Botón rows ── */
.agro-btn-row {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 4px;
}
.agro-btn-row--grid2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
}
/* Asegurar que los btns nunca desborden texto */
.agro-btn-row .btn {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
    justify-content: center;
    gap: 4px;
    font-size: 10px;       /* texto proporcional al tamaño btn-sm */
    font-weight: 700;
    letter-spacing: .02em;
    padding-left: 8px;
    padding-right: 8px;
}
.agro-btn-row .btn i {
    font-size: 11px;       /* ícono proporcional al texto */
    flex-shrink: 0;
}
.agro-btn--full { grid-column: 1 / -1; width: 100%; }
.agro-btn--danger { color: hsl(var(--er)) !important; }

/* ── Lasso de selección ── */
.agro-lasso-section {
    background: #020617;
    border: 1px solid #1e293b;
    border-radius: 12px;
    padding: 12px;
    margin-bottom: 12px;
}
.ui-theme-light .agro-lasso-section {
    background: #ffffff;
    border-color: #e2e8f0;
}
.agro-lasso-title {
    font-size: 9px;
    font-weight: 900;
    text-transform: uppercase;
    letter-spacing: .15em;
    color: hsl(var(--bc) / 0.5);
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0 0 10px;
}
.agro-lasso-active {
    background: hsl(var(--b1));
    border: 1.5px dashed;
    border-radius: 10px;
    padding: 10px 12px;
    animation: agro-lasso-blink 1.8s ease-in-out infinite;
}
.agro-lasso-active__label {
    font-size: 10px;
    font-weight: 800;
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0 0 2px;
}
@keyframes agro-lasso-blink {
    0%, 100% { border-opacity: 1; }
    50%  { opacity: 0.75; }
}

/* ── Separador de sección ── */
.agro-divider {
    text-align: center;
    font-size: 8px;
    font-weight: 900;
    text-transform: uppercase;
    letter-spacing: .2em;
    color: hsl(var(--bc) / 0.3);
    position: relative;
    margin: 12px 0 10px;
}
.agro-divider::before,
.agro-divider::after {
    content: '';
    position: absolute;
    top: 50%;
    width: 28%;
    height: 1px;
    background: hsl(var(--bc) / 0.1);
}
.agro-divider::before { left: 0; }
.agro-divider::after  { right: 0; }

/* ── Botones de lasso (outline personalizado) ── */
.agro-btn--outline-cyan {
    border: 1px solid #22d3ee;
    color: #22d3ee;
    background: transparent;
}
.agro-btn--outline-cyan:hover { background: rgba(34,211,238,0.1); }
.agro-btn--outline-red {
    border: 1px solid #f87171;
    color: #f87171;
    background: transparent;
}
.agro-btn--outline-red:hover { background: rgba(248,113,113,0.1); }

/* ── Controles ── */
.agro-control { margin-bottom: 1rem; }
.agro-label {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 9px;
    font-weight: 900;
    text-transform: uppercase;
    letter-spacing: .1em;
    color: hsl(var(--bc) / 0.5);
    margin-bottom: 6px;
}
.agro-label__badge {
    font-size: 10px;
    color: hsl(var(--su));
    font-weight: 900;
    font-style: normal;
}
.agro-label__hint {
    font-size: 8px;
    color: hsl(var(--wa));
    font-weight: 700;
    letter-spacing: .05em;
}
.agro-range-hints {
    display: flex;
    justify-content: space-between;
    font-size: 8px;
    color: hsl(var(--bc) / 0.3);
    margin: 2px 0 6px;
}
.agro-numbox {
    width: 100%;
    margin-top: 6px;
    background: #020617 !important;
    color: #ffffff !important;
    border-color: #1e293b !important;
}
.ui-theme-light .agro-numbox {
    background: #ffffff !important;
    color: #0f172a !important;
    border-color: #cbd5e1 !important;
}
.agro-numbox::-webkit-inner-spin-button,
.agro-numbox::-webkit-outer-spin-button { opacity: 0.5; }

/* ── Checkboxes ── */
.agro-checks {
    display: flex;
    flex-direction: column;
    gap: 8px;
    background: #020617;
    border: 1px solid #1e293b;
    border-radius: 10px;
    padding: 12px 14px;
    margin: 10px 0;
}
.ui-theme-light .agro-checks {
    background: #ffffff;
    border-color: #e2e8f0;
}
.agro-checks__label {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 10px;
    font-weight: 600;
    color: hsl(var(--bc) / 0.8);
}

/* ── Indicadores ── */
.agro-stats {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-top: 10px;
}
.agro-stat {
    background: #020617;
    border: 1px solid #1e293b;
    border-radius: 10px;
    padding: 10px;
    text-align: center;
}
.ui-theme-light .agro-stat {
    background: #ffffff;
    border-color: #e2e8f0;
}
.agro-stat i {
    color: #22c55e;
    font-size: 16px;
    display: block;
    margin-bottom: 4px;
}
.agro-stat__value {
    font-size: 13px;
    font-weight: 900;
    color: #22c55e;
    margin: 0 0 2px;
    word-break: break-all;
}
.ui-theme-light .agro-stat__value {
    color: #16a34a;
}
.agro-stat__label {
    font-size: 8px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: .12em;
    color: hsl(var(--bc) / 0.4);
    margin: 0;
}

/* ── Hints ── */
.agro-hint {
    font-size: 10px;
    color: hsl(var(--bc) / 0.4);
    margin: 4px 0 0;
    line-height: 1.4;
}
.agro-hint--center { text-align: center; padding: 6px 0; }

/* ── Footer ── */
.agro-footer {
    margin-top: auto;
    padding-top: 1.25rem;
    border-top: 1px solid hsl(var(--bc) / 0.08);
    text-align: center;
}
.agro-footer p {
    font-size: 8px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: .15em;
    color: hsl(var(--bc) / 0.25);
    margin: 0;
}

/* ── Ajuste del toggle cuando el sidebar está abierto ── */
.agro-sidebar--open ~ .agro-toggle-btn,
.agro-toggle-btn[data-open="true"] {
    right: 340px;
    background: rgba(34, 197, 94, 0.2);
    color: #22c55e;
}
.ui-theme-light .agro-sidebar--open ~ .agro-toggle-btn,
.ui-theme-light .agro-toggle-btn[data-open="true"] {
    background: rgba(34, 197, 94, 0.1);
    color: #16a34a;
}

/* ══════════════════════════════════════════
   MARCADORES DE PLANTAS (L.divIcon)
══════════════════════════════════════════ */

/* Contenedor base: 16×16 px centrado */
.agro-plant {
    position: relative;
    width: 16px;
    height: 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
}

/* Punto central — dot */
.agro-plant__dot {
    position: relative;
    z-index: 2;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    border: 1.5px solid rgba(255,255,255,0.6);
    transition: transform 0.15s ease;
}

/* Planta REGADA: punto verde-claro con pulso celeste */
.agro-plant--irrigated .agro-plant__dot {
    background: #22d3ee;          /* cyan-400 */
    border-color: rgba(255,255,255,0.7);
    box-shadow: 0 0 4px rgba(34,211,238,0.8);
}

/* Planta SECA: punto rojo sin pulso */
.agro-plant--dry .agro-plant__dot {
    background: #f87171;          /* red-400 */
    border-color: rgba(255,255,255,0.5);
    box-shadow: 0 0 3px rgba(248,113,113,0.5);
}

/* Hover: el punto crece un poco */
.agro-plant:hover .agro-plant__dot {
    transform: scale(1.4);
}

/* ── Pulso celeste (solo plantas regadas) ── */
.agro-plant__pulse {
    position: absolute;
    top: 50%; left: 50%;
    width: 24px; height: 24px;
    background: #22d3ee;
    border-radius: 50%;
    transform: translate(-50%, -50%);
    animation: agro-pulse 2.8s ease-in-out infinite;
}

/* Modificador para origen de ruta (resaltado amarillo dorado) */
.agro-plant--route-start .agro-plant__dot {
    background: #eab308 !important; /* yellow-500 */
    box-shadow: 0 0 8px rgba(234, 179, 8, 1) !important;
    transform: translate(-50%, -50%) scale(1.5);
    z-index: 20;
}
.agro-plant--route-start .agro-plant__pulse {
    background: #facc15; /* yellow-400 */
    animation: agro-pulse-fast 1s ease-in-out infinite;
}

@keyframes agro-pulse {
    0%   { transform: translate(-50%,-50%) scale(0.55); opacity: 0.85; }
    50%  { transform: translate(-50%,-50%) scale(1.10); opacity: 0.20; }
    100% { transform: translate(-50%,-50%) scale(0.55); opacity: 0.85; }
}
@keyframes agro-pulse-fast {
    0%   { transform: translate(-50%,-50%) scale(0.7); opacity: 0.9; }
    50%  { transform: translate(-50%,-50%) scale(1.3); opacity: 0.4; }
    100% { transform: translate(-50%,-50%) scale(0.7); opacity: 0.9; }
}

/* ══════════════════════════════════════════
   BARRA DE PROGRESO DE RIEGO
══════════════════════════════════════════ */

.agro-irrig-bar-wrap {
    background: hsl(var(--b3));
    border: 1px solid hsl(var(--bc) / 0.1);
    border-radius: 99px;
    height: 8px;
    overflow: hidden;
    margin-bottom: 6px;
}
.agro-irrig-bar {
    height: 100%;
    border-radius: 99px;
    background: linear-gradient(90deg, #22d3ee, #06b6d4);
    transition: width 0.5s cubic-bezier(0.4,0,0.2,1);
    min-width: 0;
    box-shadow: 0 0 8px rgba(34,211,238,0.4);
}

/* ── Stats override para riego ── */
.agro-stat--irrigated { border-color: rgba(34,211,238,0.2) !important; }
.agro-stat--irrigated i { color: #22d3ee !important; font-size: 14px; }
.agro-stat--dry { border-color: rgba(248,113,113,0.2) !important; }
.agro-stat--dry i { color: #f87171 !important; font-size: 14px; }

/* ── Botones de acción de riego ── */
.agro-btn--irrigate {
    border-color: #22d3ee !important;
    color: #22d3ee !important;
}
.agro-btn--irrigate:hover {
    background: rgba(34,211,238,0.12) !important;
}
.agro-btn--dry {
    border-color: #f87171 !important;
    color: #f87171 !important;
}
.agro-btn--dry:hover {
    background: rgba(248,113,113,0.12) !important;
}
`;
document.head.appendChild(_agroStyle);
