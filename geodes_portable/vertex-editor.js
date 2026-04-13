// ========================================================================
// MÓDULO: EDITOR DE VÉRTICES (Vertex Editor v1.0)
// Edición directa interactiva sobre canvas/cartografía activa.
// ========================================================================

// ========================================================================
// MOTOR GEOMÉTRICO: VertexEditorEngine
// Funciones puras que operan sobre GeoJSON. Sin dependencias React.
// ========================================================================
window.VertexEditorEngine = {

    // ── Utilidades de coordenadas ────────────────────────────────────────

    /** Distancia Euclidiana entre dos puntos [lng, lat] */
    _dist([x1, y1], [x2, y2]) {
        return Math.sqrt((x1 - x2) ** 2 + (y1 - y2) ** 2);
    },

    /** Proyecta punto P sobre segmento AB, retorna {t, point} */
    _projectOnSegment([ax, ay], [bx, by], [px, py]) {
        const dx = bx - ax, dy = by - ay;
        const len2 = dx * dx + dy * dy;
        if (len2 === 0) return { t: 0, point: [ax, ay] };
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
        return { t, point: [ax + t * dx, ay + t * dy] };
    },

    /** Obtiene todos los anillos de una feature como array de [ring, featureId, ringIndex] */
    _getRings(feature) {
        const rings = [];
        const geom = feature.geometry;
        const fid = feature.properties?.__fid || feature.id;
        if (!geom) return rings;
        if (geom.type === 'Polygon') {
            geom.coordinates.forEach((ring, ri) => rings.push({ ring, featureId: fid, ringIndex: ri, geometryType: 'Polygon' }));
        } else if (geom.type === 'MultiPolygon') {
            geom.coordinates.forEach((poly, pi) =>
                poly.forEach((ring, ri) => rings.push({ ring, featureId: fid, ringIndex: ri, polyIndex: pi, geometryType: 'MultiPolygon' }))
            );
        } else if (geom.type === 'LineString') {
            rings.push({ ring: geom.coordinates, featureId: fid, ringIndex: 0, geometryType: 'LineString' });
        } else if (geom.type === 'MultiLineString') {
            geom.coordinates.forEach((coords, li) => rings.push({ ring: coords, featureId: fid, ringIndex: li, lineIndex: li, geometryType: 'MultiLineString' }));
        }
        return rings;
    },

    /** Convierte coord geográfica a pixel usando map Leaflet */
    _toPixel(coord, map) {
        const pt = map.latLngToContainerPoint(L.latLng(coord[1], coord[0]));
        return [pt.x, pt.y];
    },

    /** Profundidad clonada de un Feature GeoJSON */
    _cloneFeature(f) {
        return JSON.parse(JSON.stringify(f));
    },

    /** Clona la FeatureCollection */
    _cloneFC(fc) {
        return JSON.parse(JSON.stringify(fc));
    },

    // ── Detección ────────────────────────────────────────────────────────

    /**
     * Encuentra el vértice más cercano a un punto en pantalla.
     * @param {FeatureCollection} geojson
     * @param {[lng,lat]} coord
     * @param {number} tolerancePx - tolerancia en píxeles
     * @param {L.Map} map - instancia Leaflet
     * @param {string|null} targetFeatureId - si se especifica, solo busca en esa feature
     * @returns {{ featureId, ringIndex, vertexIndex, coord, distPx } | null}
     */
    findNearestVertex(geojson, coord, tolerancePx, map, targetFeatureId = null) {
        const px = this._toPixel(coord, map);
        let best = null;
        (geojson.features || []).forEach(feature => {
            const fid = feature.properties?.__fid || feature.id;
            if (targetFeatureId && fid !== targetFeatureId) return;
            this._getRings(feature).forEach(({ ring, featureId, ringIndex }) => {
                ring.forEach((v, vi) => {
                    const vpx = this._toPixel(v, map);
                    const d = this._dist(px, vpx);
                    if (d <= tolerancePx && (!best || d < best.distPx)) {
                        best = { featureId, ringIndex, vertexIndex: vi, coord: v, distPx: d };
                    }
                });
            });
        });
        return best;
    },

    /**
     * Encuentra el segmento más cercano a un punto en pantalla.
     * @returns {{ featureId, ringIndex, segmentIndex, insertCoord, distPx } | null}
     */
    findNearestSegment(geojson, coord, tolerancePx, map, targetFeatureId = null) {
        const px = this._toPixel(coord, map);
        let best = null;
        (geojson.features || []).forEach(feature => {
            const fid = feature.properties?.__fid || feature.id;
            if (targetFeatureId && fid !== targetFeatureId) return;
            this._getRings(feature).forEach(({ ring, featureId, ringIndex, geometryType }) => {
                const isClosedRing = geometryType === 'Polygon' || geometryType === 'MultiPolygon';
                const limit = isClosedRing ? ring.length : ring.length - 1;
                for (let i = 0; i < limit; i++) {
                    const a = ring[i];
                    const b = ring[(i + 1) % ring.length];
                    const apx = this._toPixel(a, map);
                    const bpx = this._toPixel(b, map);
                    const { t, point } = this._projectOnSegment(apx, bpx, px);
                    const d = this._dist(px, point);
                    if (d <= tolerancePx && (!best || d < best.distPx)) {
                        // Interpolate the geographic insert coordinate
                        const insertCoord = [
                            a[0] + t * (b[0] - a[0]),
                            a[1] + t * (b[1] - a[1])
                        ];
                        best = { featureId, ringIndex, segmentIndex: i, insertCoord, distPx: d, parametricT: Math.max(0.05, Math.min(0.95, t)) };
                    }
                }
            });
        });
        return best;
    },

    // ── Operaciones de vértices ──────────────────────────────────────────

    /**
     * Inserta un vértice en la posición indicada dentro del segmento.
     */
    insertVertex(geojson, featureId, ringIndex, segmentIndex, newCoord) {
        const fc = this._cloneFC(geojson);
        const feature = fc.features.find(f => (f.properties?.__fid || f.id) === featureId);
        if (!feature) return geojson;
        const geom = feature.geometry;
        const applyInsert = (ring) => {
            const next = [...ring];
            next.splice(segmentIndex + 1, 0, newCoord);
            return next;
        };
        if (geom.type === 'Polygon') {
            geom.coordinates[ringIndex] = applyInsert(geom.coordinates[ringIndex]);
        } else if (geom.type === 'MultiPolygon') {
            // ringIndex is flat across all rings - find correct poly/ring
            let count = 0;
            outer: for (let pi = 0; pi < geom.coordinates.length; pi++) {
                for (let ri = 0; ri < geom.coordinates[pi].length; ri++) {
                    if (count === ringIndex) {
                        geom.coordinates[pi][ri] = applyInsert(geom.coordinates[pi][ri]);
                        break outer;
                    }
                    count++;
                }
            }
        } else if (geom.type === 'LineString') {
            geom.coordinates = applyInsert(geom.coordinates);
        } else if (geom.type === 'MultiLineString') {
            geom.coordinates[ringIndex] = applyInsert(geom.coordinates[ringIndex]);
        }
        return fc;
    },

    /**
     * Elimina el vértice indicado. Valida que queden al menos 3 vértices en polígonos.
     * @returns {{ success: boolean, message: string, geojson: FeatureCollection }}
     */
    deleteVertex(geojson, featureId, ringIndex, vertexIndex) {
        const fc = this._cloneFC(geojson);
        const feature = fc.features.find(f => (f.properties?.__fid || f.id) === featureId);
        if (!feature) return { success: false, message: 'Feature no encontrada.', geojson };
        const geom = feature.geometry;

        const applyDelete = (ring, isPolygon) => {
            // Para polígonos, el primer y último coord son iguales (anillo cerrado)
            const effective = isPolygon ? ring.length - 1 : ring.length;
            if (effective <= 3 && isPolygon) {
                return { ok: false, ring };
            }
            if (effective <= 2 && !isPolygon) {
                return { ok: false, ring };
            }
            const next = ring.filter((_, i) => i !== vertexIndex);
            if (isPolygon) {
                // Re-cerrar el anillo si eliminamos primero o último
                if (vertexIndex === 0) next.push([...next[0]]);
                else if (vertexIndex === ring.length - 1) next[next.length - 1] = [...next[0]];
                else next[next.length - 1] = [...next[0]];
            }
            return { ok: true, ring: next };
        };

        if (geom.type === 'Polygon') {
            const { ok, ring } = applyDelete(geom.coordinates[ringIndex], true);
            if (!ok) return { success: false, message: 'Un polígono necesita al menos 3 vértices.', geojson };
            geom.coordinates[ringIndex] = ring;
        } else if (geom.type === 'MultiPolygon') {
            let count = 0, done = false;
            for (let pi = 0; pi < geom.coordinates.length && !done; pi++) {
                for (let ri = 0; ri < geom.coordinates[pi].length && !done; ri++) {
                    if (count === ringIndex) {
                        const { ok, ring } = applyDelete(geom.coordinates[pi][ri], true);
                        if (!ok) return { success: false, message: 'Un polígono necesita al menos 3 vértices.', geojson };
                        geom.coordinates[pi][ri] = ring;
                        done = true;
                    }
                    count++;
                }
            }
        } else if (geom.type === 'LineString') {
            const { ok, ring } = applyDelete(geom.coordinates, false);
            if (!ok) return { success: false, message: 'Una línea necesita al menos 2 vértices.', geojson };
            geom.coordinates = ring;
        } else if (geom.type === 'MultiLineString') {
            const { ok, ring } = applyDelete(geom.coordinates[ringIndex], false);
            if (!ok) return { success: false, message: 'Una línea necesita al menos 2 vértices.', geojson };
            geom.coordinates[ringIndex] = ring;
        }
        return { success: true, message: 'Vértice eliminado.', geojson: fc };
    },

    /**
     * Mueve un vértice a una nueva coordenada.
     */
    moveVertex(geojson, featureId, ringIndex, vertexIndex, newCoord) {
        const fc = this._cloneFC(geojson);
        const feature = fc.features.find(f => (f.properties?.__fid || f.id) === featureId);
        if (!feature) return geojson;
        const geom = feature.geometry;

        const applyMove = (ring, isPolygon) => {
            const next = [...ring];
            next[vertexIndex] = newCoord;
            if (isPolygon) {
                // Sincronizar el cierre del anillo
                if (vertexIndex === 0) next[next.length - 1] = [...newCoord];
                if (vertexIndex === next.length - 1) next[0] = [...newCoord];
            }
            return next;
        };

        if (geom.type === 'Polygon') {
            geom.coordinates[ringIndex] = applyMove(geom.coordinates[ringIndex], true);
        } else if (geom.type === 'MultiPolygon') {
            let count = 0;
            outer: for (let pi = 0; pi < geom.coordinates.length; pi++) {
                for (let ri = 0; ri < geom.coordinates[pi].length; ri++) {
                    if (count === ringIndex) {
                        geom.coordinates[pi][ri] = applyMove(geom.coordinates[pi][ri], true);
                        break outer;
                    }
                    count++;
                }
            }
        } else if (geom.type === 'LineString') {
            geom.coordinates = applyMove(geom.coordinates, false);
        } else if (geom.type === 'MultiLineString') {
            geom.coordinates[ringIndex] = applyMove(geom.coordinates[ringIndex], false);
        }
        return fc;
    },

    /**
     * Traslado paralelo de un segmento completo.
     * El delta está en grados lat/lng.
     */
    moveSegment(geojson, featureId, ringIndex, segmentIndex, deltaLng, deltaLat) {
        const fc = this._cloneFC(geojson);
        const feature = fc.features.find(f => (f.properties?.__fid || f.id) === featureId);
        if (!feature) return geojson;
        const geom = feature.geometry;

        const applySegmentMove = (ring, isPolygon) => {
            const next = ring.map(c => [...c]);
            const aIdx = segmentIndex;
            const bIdx = (segmentIndex + 1) % ring.length;
            next[aIdx][0] += deltaLng; next[aIdx][1] += deltaLat;
            next[bIdx][0] += deltaLng; next[bIdx][1] += deltaLat;
            if (isPolygon) {
                if (aIdx === 0) next[next.length - 1] = [...next[0]];
                if (bIdx === 0) next[next.length - 1] = [...next[0]];
                if (aIdx === next.length - 1) next[0] = [...next[next.length - 1]];
                if (bIdx === next.length - 1) next[0] = [...next[next.length - 1]];
            }
            return next;
        };

        if (geom.type === 'Polygon') {
            geom.coordinates[ringIndex] = applySegmentMove(geom.coordinates[ringIndex], true);
        } else if (geom.type === 'MultiPolygon') {
            let count = 0;
            outer: for (let pi = 0; pi < geom.coordinates.length; pi++) {
                for (let ri = 0; ri < geom.coordinates[pi].length; ri++) {
                    if (count === ringIndex) {
                        geom.coordinates[pi][ri] = applySegmentMove(geom.coordinates[pi][ri], true);
                        break outer;
                    }
                    count++;
                }
            }
        } else if (geom.type === 'LineString') {
            geom.coordinates = applySegmentMove(geom.coordinates, false);
        } else if (geom.type === 'MultiLineString') {
            geom.coordinates[ringIndex] = applySegmentMove(geom.coordinates[ringIndex], false);
        }
        return fc;
    },

    /**
     * Suavizado Chaikin - reduce esquinas angulosas.
     * @param {number} iterations - número de pasadas (1-5)
     */
    smoothGeometry(geojson, featureId, iterations = 2) {
        const fc = this._cloneFC(geojson);
        const feature = fc.features.find(f => (f.properties?.__fid || f.id) === featureId);
        if (!feature) return geojson;
        const geom = feature.geometry;

        const chaikin = (pts, closed) => {
            let result = [];
            const n = closed ? pts.length - 1 : pts.length;
            for (let i = 0; i < n - (closed ? 0 : 1); i++) {
                const a = pts[i];
                const b = pts[(i + 1) % pts.length];
                result.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]);
                result.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
            }
            if (closed) result.push([...result[0]]);
            else {
                result = [pts[0], ...result, pts[pts.length - 1]];
            }
            return result;
        };

        const applySmooth = (ring, isPolygon) => {
            let r = ring;
            for (let i = 0; i < iterations; i++) {
                r = chaikin(r, isPolygon);
            }
            return r;
        };

        if (geom.type === 'Polygon') {
            geom.coordinates = geom.coordinates.map(ring => applySmooth(ring, true));
        } else if (geom.type === 'MultiPolygon') {
            geom.coordinates = geom.coordinates.map(poly => poly.map(ring => applySmooth(ring, true)));
        } else if (geom.type === 'LineString') {
            geom.coordinates = applySmooth(geom.coordinates, false);
        } else if (geom.type === 'MultiLineString') {
            geom.coordinates = geom.coordinates.map(line => applySmooth(line, false));
        }
        return fc;
    },

    /**
     * Simplificación Douglas-Peucker via turf.simplify
     * @param {number} tolerance - tolerancia en grados
     */
    simplifyGeometry(geojson, featureId, tolerance = 0.0001) {
        const fc = this._cloneFC(geojson);
        const featureIndex = fc.features.findIndex(f => (f.properties?.__fid || f.id) === featureId);
        if (featureIndex === -1) return geojson;
        try {
            const simplified = turf.simplify(fc.features[featureIndex], { tolerance, highQuality: true });
            fc.features[featureIndex] = simplified;
        } catch (e) {
            console.warn('[VertexEditor] simplifyGeometry error:', e);
        }
        return fc;
    },

    /**
     * Curva Bezier aproximada sobre segmento dado.
     * @param {[lng,lat]} controlPoint - punto de control de la curva
     * @param {number} steps - número de segmentos interpolados
     */
    curveSegment(geojson, featureId, ringIndex, segmentIndex, controlPoint, steps = 16) {
        const fc = this._cloneFC(geojson);
        const feature = fc.features.find(f => (f.properties?.__fid || f.id) === featureId);
        if (!feature) return geojson;
        const geom = feature.geometry;

        const bezierPoints = (p0, p1, p2, n) => {
            const pts = [];
            for (let i = 0; i <= n; i++) {
                const t = i / n;
                const x = (1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0];
                const y = (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1];
                pts.push([x, y]);
            }
            return pts;
        };

        const applyCurve = (ring) => {
            const a = ring[segmentIndex];
            const b = ring[(segmentIndex + 1) % ring.length];
            const cp = controlPoint;
            const curve = bezierPoints(a, cp, b, steps);
            const next = [...ring];
            next.splice(segmentIndex, 2, ...curve);
            return next;
        };

        if (geom.type === 'Polygon') {
            geom.coordinates[ringIndex] = applyCurve(geom.coordinates[ringIndex]);
        } else if (geom.type === 'LineString') {
            geom.coordinates = applyCurve(geom.coordinates);
        } else if (geom.type === 'MultiLineString') {
            geom.coordinates[ringIndex] = applyCurve(geom.coordinates[ringIndex]);
        }
        return fc;
    },

    /**
     * Reforma la geometría reemplazando el tramo intersectado con una nueva línea.
     * @param {FeatureCollection} geojson
     * @param {string} featureId
     * @param {Array<[lng,lat]>} newLine - nueva línea de reshape
     */
    reshapeGeometry(geojson, featureId, newLine) {
        if (!newLine || newLine.length < 2) return geojson;
        const fc = this._cloneFC(geojson);
        const feature = fc.features.find(f => (f.properties?.__fid || f.id) === featureId);
        if (!feature) return geojson;
        const geom = feature.geometry;

        const applyReshape = (ring, isPolygon) => {
            try {
                const turfRing = isPolygon ? turf.polygon([ring]) : turf.lineString(ring);
                const turfLine = turf.lineString(newLine);

                // Encontrar intersecciones
                const intersects = turf.lineIntersect(turfRing, turfLine);
                if (!intersects.features || intersects.features.length < 2) return ring;

                const p1 = intersects.features[0].geometry.coordinates;
                const p2 = intersects.features[intersects.features.length - 1].geometry.coordinates;

                // Encontrar los índices de inserción en el anillo original
                const findInsertIdx = (ring, pt) => {
                    let best = 0, bestD = Infinity;
                    for (let i = 0; i < ring.length - 1; i++) {
                        const { point } = this._projectOnSegment(ring[i], ring[i + 1], pt);
                        const d = this._dist(point, pt);
                        if (d < bestD) { bestD = d; best = i + 1; }
                    }
                    return best;
                };

                const idx1 = findInsertIdx(ring, p1);
                const idx2 = findInsertIdx(ring, p2);

                const [startIdx, endIdx] = idx1 <= idx2 ? [idx1, idx2] : [idx2, idx1];
                const lineToInsert = idx1 <= idx2 ? [...newLine] : [...newLine].reverse();

                const newRing = [
                    ...ring.slice(0, startIdx),
                    p1,
                    ...lineToInsert,
                    p2,
                    ...ring.slice(endIdx)
                ];
                if (isPolygon) newRing.push([...newRing[0]]);
                return newRing;
            } catch (e) {
                console.warn('[VertexEditor] reshapeGeometry error:', e);
                return ring;
            }
        };

        if (geom.type === 'Polygon') {
            geom.coordinates = geom.coordinates.map(ring => applyReshape(ring, true));
        } else if (geom.type === 'LineString') {
            geom.coordinates = applyReshape(geom.coordinates, false);
        }
        return fc;
    },

    /**
     * Valida orientación de anillos (exterior CCW, interior CW).
     */
    ensureRingOrientation(geojson) {
        const fc = this._cloneFC(geojson);
        fc.features.forEach(f => {
            const geom = f.geometry;
            if (geom.type !== 'Polygon' && geom.type !== 'MultiPolygon') return;
            const fixPoly = (coords) => {
                return coords.map((ring, ri) => {
                    const area = turf.area(turf.polygon([ring]));
                    const turfRing = turf.polygon([ring]);
                    const isCCW = turf.booleanClockwise ? !turf.booleanClockwise(turf.lineString(ring)) : true;
                    if (ri === 0 && !isCCW) return [...ring].reverse();
                    if (ri > 0 && isCCW) return [...ring].reverse();
                    return ring;
                });
            };
            if (geom.type === 'Polygon') geom.coordinates = fixPoly(geom.coordinates);
            if (geom.type === 'MultiPolygon') geom.coordinates = geom.coordinates.map(fixPoly);
        });
        return fc;
    },

    /**
     * Validación básica: retorna { valid: boolean, message: string }
     */
    validate(geojson, featureId) {
        const feature = (geojson.features || []).find(f => (f.properties?.__fid || f.id) === featureId);
        if (!feature) return { valid: false, message: 'Feature no encontrada.' };
        try {
            turf.area(feature); // si no es área, lanzará error silencioso
            return { valid: true, message: 'Geometría válida.' };
        } catch (e) {
            return { valid: false, message: 'Geometría inválida: ' + e.message };
        }
    }
};

// ========================================================================
// OVERLAY ENGINE: VertexEditorOverlay
// Gestión del overlay SVG sobre el mapa Leaflet.
// ========================================================================
window.VertexEditorOverlay = {
    _map: null,
    _svgContainer: null,
    _svg: null,
    _active: false,
    _hoveredVertex: null,
    _selectedVertices: [], // Soporte para selección múltiple
    _dragState: null,
    _onEvent: null,
    _geojson: null,
    _activeFeatureId: null,
    _activeTool: null,
    _snapping: true,
    _snapTolerance: 12, // px
    _tooltipTag: null, // Componente para tooltip dinmico
    _mousePos: { x: 0, y: 0 },
    _shiftPressed: false,

    init(map, onEvent) {
        this._map = map;
        this._onEvent = onEvent;
        this._createSVG();
        this._createTooltip();
        map.on('move zoom', () => this._render());
        map.on('mousemove', (e) => this._onMouseMove(e));
        map.on('mousedown', (e) => this._onMouseDown(e));
        map.on('mouseup', (e) => this._onMouseUp(e));
        map.on('click', (e) => this._onClick(e));

        // Listener global para teclas modificadoras
        this._keydownHandler = (e) => { if (e.key === 'Shift') this._shiftPressed = true; };
        this._keyupHandler = (e) => { if (e.key === 'Shift') this._shiftPressed = false; };
        document.addEventListener('keydown', this._keydownHandler);
        document.addEventListener('keyup', this._keyupHandler);
    },

    destroy() {
        if (this._svgContainer) this._svgContainer.remove();
        if (this._tooltipTag) this._tooltipTag.remove();
        this._svgContainer = null;
        this._svg = null;
        this._tooltipTag = null;
        this._active = false;
        if (this._keydownHandler) document.removeEventListener('keydown', this._keydownHandler);
        if (this._keyupHandler) document.removeEventListener('keyup', this._keyupHandler);
    },

    setActive(active, geojson, featureId, tool, snapping = true) {
        this._active = active;
        this._geojson = geojson;
        this._activeFeatureId = featureId;
        this._activeTool = tool;
        this._snapping = snapping;
        if (!active) {
            this._hoveredVertex = null;
            this._selectedVertices = [];
            this._dragState = null;
            if (this._tooltipTag) this._tooltipTag.style.display = 'none';
        }
        this._render();
        // Update cursor and tooltip
        if (this._map && this._map._container) {
            const c = this._map._container;
            if (!active || !tool) {
                c.style.cursor = '';
                if (this._tooltipTag) this._tooltipTag.style.display = 'none';
            }
            else {
                if (['add_vertex', 'reshape'].includes(tool)) c.style.cursor = 'crosshair';
                else if (['move_node', 'move_segment'].includes(tool)) c.style.cursor = 'move';
                else if (tool === 'delete_vertex') c.style.cursor = 'not-allowed';
                else c.style.cursor = 'default';

                if (this._tooltipTag) this._tooltipTag.style.display = 'block';
            }
        }
    },

    update(geojson, featureId) {
        this._geojson = geojson;
        this._activeFeatureId = featureId;
        this._render();
    },

    _createSVG() {
        if (!this._map) return;
        const container = this._map.getContainer();
        this._svgContainer = document.createElement('div');
        this._svgContainer.id = 'vertex-editor-overlay';
        this._svgContainer.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:650;';
        container.style.position = 'relative';
        container.appendChild(this._svgContainer);
        this._svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        this._svg.style.cssText = 'width:100%;height:100%;overflow:visible;';
        this._svgContainer.appendChild(this._svg);
    },

    _createTooltip() {
        if (!this._map) return;
        this._tooltipTag = document.createElement('div');
        this._tooltipTag.id = 'vertex-editor-tooltip';
        this._tooltipTag.style.cssText = 'position:absolute;display:none;pointer-events:none;z-index:700;background:rgba(2, 6, 23, 0.85);backdrop-filter:blur(4px);border:1px solid rgba(16, 185, 129, 0.5);color:#a7f3d0;padding:6px 10px;border-radius:6px;font-family:monospace;font-size:10px;font-weight:700;box-shadow:0 4px 15px rgba(0,0,0,0.5);transform:translate(15px, 15px);white-space:nowrap;transition:opacity 0.2s;';
        document.body.appendChild(this._tooltipTag);
    },

    _getVertices() {
        const E = window.VertexEditorEngine;
        if (!this._geojson || !this._activeFeatureId) return [];
        const feature = this._geojson.features?.find(f => (f.properties?.__fid || f.id) === this._activeFeatureId);
        if (!feature) return [];
        const vertices = [];
        E._getRings(feature).forEach(({ ring, ringIndex }) => {
            ring.forEach((coord, vi) => {
                const pt = this._map.latLngToContainerPoint(L.latLng(coord[1], coord[0]));
                vertices.push({ coord, screenX: pt.x, screenY: pt.y, vertexIndex: vi, ringIndex, featureId: this._activeFeatureId });
            });
        });
        return vertices;
    },

    _render() {
        if (!this._svg) return;
        while (this._svg.firstChild) this._svg.removeChild(this._svg.firstChild);

        // Update tooltip content
        if (this._tooltipTag && this._active) {
            const toolLabels = {
                'node_tool': 'Seleccionar', 'add_vertex': 'Agregar Vértice', 'delete_vertex': 'Eliminar',
                'move_node': 'Mover', 'move_segment': 'Trasladar Seg', 'curve_segment': 'Curvar',
                'convert_segment': 'Convertir', 'reshape': 'Reformar', 'smooth': 'Suavizar', 'simplify': 'Simplificar'
            };
            const mode = toolLabels[this._activeTool] || 'Modo Libre';
            let content = `<div style="color:#10b981; margin-bottom:2px; font-size:11px"><i class="bi bi-cursor-fill"></i> ${mode.toUpperCase()}</div>`;

            if (this._hoveredVertex?.type === 'vertex') {
                content += `<div>SNAPPING: Vértice</div>`;
                content += `<div style="color:#64748b; font-size:8px; margin-top:2px;">Coord: [${this._hoveredVertex.coord[0].toFixed(5)}, ${this._hoveredVertex.coord[1].toFixed(5)}]</div>`;
            } else if (this._hoveredVertex?.type === 'segment') {
                content += `<div>SNAPPING: Segmento (Tol: ${this._snapTolerance}px)</div>`;
            } else {
                content += `<div style="color:#64748b; font-size:8px;">[${this._map.mouseEventToLatLng ? this._map.mouseEventToLatLng({ clientX: this._mousePos.x, clientY: this._mousePos.y }).lng.toFixed(5) : ''}]</div>`;
            }
            if (this._selectedVertices.length > 0) {
                content += `<div style="color:#fbbf24; margin-top:3px; border-top:1px solid rgba(251,191,36,0.3); padding-top:2px;">${this._selectedVertices.length} Nodos seleccionados</div>`;
            }
            this._tooltipTag.innerHTML = content;
            this._tooltipTag.style.left = `${this._mousePos.x}px`;
            this._tooltipTag.style.top = `${this._mousePos.y}px`;
        }


        if (!this._active || !this._geojson || !this._activeFeatureId) return;

        const E = window.VertexEditorEngine;
        const feature = this._geojson.features?.find(f => (f.properties?.__fid || f.id) === this._activeFeatureId);
        if (!feature) return;

        // Draw all rings as polylines
        E._getRings(feature).forEach(({ ring, ringIndex, geometryType }) => {
            const isClosed = geometryType === 'Polygon' || geometryType === 'MultiPolygon';
            const pts = ring.map(c => {
                const p = this._map.latLngToContainerPoint(L.latLng(c[1], c[0]));
                return `${p.x},${p.y}`;
            }).join(' ');
            const polyEl = document.createElementNS('http://www.w3.org/2000/svg', isClosed ? 'polygon' : 'polyline');
            polyEl.setAttribute('points', pts);
            polyEl.setAttribute('fill', 'rgba(16, 185, 129, 0.05)'); // sutil relleno esmeralda
            polyEl.setAttribute('stroke', '#10b981'); // emerald-500
            polyEl.setAttribute('stroke-width', '2');
            polyEl.setAttribute('stroke-dasharray', '6,4');
            polyEl.setAttribute('opacity', '0.8');
            this._svg.appendChild(polyEl);
        });

        // Draw hovered segment highlight
        if (this._hoveredVertex?.type === 'segment') {
            const { coord: aCoord, bCoord } = this._hoveredVertex;
            if (aCoord && bCoord) {
                const pa = this._map.latLngToContainerPoint(L.latLng(aCoord[1], aCoord[0]));
                const pb = this._map.latLngToContainerPoint(L.latLng(bCoord[1], bCoord[0]));
                const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                line.setAttribute('x1', pa.x); line.setAttribute('y1', pa.y);
                line.setAttribute('x2', pb.x); line.setAttribute('y2', pb.y);
                line.setAttribute('stroke', '#f59e0b'); // amber-500
                line.setAttribute('stroke-width', '4');
                line.setAttribute('opacity', '1');
                this._svg.appendChild(line);

                // Segment handles
                const midX = (pa.x + pb.x) / 2;
                const midY = (pa.y + pb.y) / 2;
                const hNode = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
                hNode.setAttribute('cx', midX); hNode.setAttribute('cy', midY);
                hNode.setAttribute('r', 4);
                hNode.setAttribute('fill', '#f59e0b');
                this._svg.appendChild(hNode);
            }
        }

        // Draw vertex circles
        this._getVertices().forEach(({ coord, screenX: x, screenY: y, vertexIndex: vi, ringIndex }) => {
            const isSelected = this._selectedVertices.some(v => v.vertexIndex === vi && v.ringIndex === ringIndex);
            const isHovered = this._hoveredVertex?.type === 'vertex' && this._hoveredVertex?.vertexIndex === vi && this._hoveredVertex?.ringIndex === ringIndex;

            const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');

            // Outer glow for selected
            if (isSelected) {
                const glow = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
                glow.setAttribute('cx', x); glow.setAttribute('cy', y);
                glow.setAttribute('r', 10);
                glow.setAttribute('fill', 'rgba(251, 191, 36, 0.4)');
                g.appendChild(glow);
            }

            const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
            circle.setAttribute('cx', x); circle.setAttribute('cy', y);
            circle.setAttribute('r', isHovered || isSelected ? 6.5 : 5);
            circle.setAttribute('fill', isSelected ? '#fbbf24' : (isHovered ? '#6ee7b7' : '#022c22')); // ambar, emerald-light, dark
            circle.setAttribute('stroke', isSelected ? '#fff' : (isHovered ? '#10b981' : '#34d399'));
            circle.setAttribute('stroke-width', isHovered || isSelected ? '2' : '1.5');
            g.appendChild(circle);

            this._svg.appendChild(g);
        });

        // Draw drag preview line if dragging
        if (this._dragState?.active) {
            const { type, startX, startY, curX, curY } = this._dragState;

            if (type === 'curve_segment') {
                const pa = this._map.latLngToContainerPoint(L.latLng(this._dragState.startCoord[1], this._dragState.startCoord[0]));
                const pb = this._map.latLngToContainerPoint(L.latLng(this._dragState.endCoord[1], this._dragState.endCoord[0]));

                const t = this._dragState.parametricT !== undefined ? this._dragState.parametricT : 0.5;
                const coeff = 2 * t * (1 - t);
                const termA = (1 - t) * (1 - t);
                const termB = t * t;
                const cbX = (curX - termA * pa.x - termB * pb.x) / coeff;
                const cbY = (curY - termA * pa.y - termB * pb.y) / coeff;

                const d = `M ${Math.round(pa.x)} ${Math.round(pa.y)} Q ${Math.round(cbX)} ${Math.round(cbY)} ${Math.round(pb.x)} ${Math.round(pb.y)}`;
                const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                path.setAttribute('d', d);
                path.setAttribute('stroke', '#a855f7'); // violet-500
                path.setAttribute('stroke-width', '4');
                path.setAttribute('fill', 'none');
                path.setAttribute('stroke-dasharray', '5,5');
                this._svg.appendChild(path);

                // Control point handle
                const cp = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
                cp.setAttribute('cx', curX); cp.setAttribute('cy', curY);
                cp.setAttribute('r', 5);
                cp.setAttribute('fill', '#a855f7');
                this._svg.appendChild(cp);
            } else if (type === 'lasso') {
                const pts = this._dragState.pointsPx.map(p => `${p.x},${p.y}`).join(' ');
                const polyEl = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
                polyEl.setAttribute('points', pts);
                polyEl.setAttribute('fill', 'rgba(239, 68, 68, 0.15)'); // red-500 light
                polyEl.setAttribute('stroke', '#ef4444');
                polyEl.setAttribute('stroke-width', '2');
                polyEl.setAttribute('stroke-dasharray', '4,4');
                this._svg.appendChild(polyEl);
            } else {
                const dline = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                dline.setAttribute('x1', startX); dline.setAttribute('y1', startY);
                dline.setAttribute('x2', curX); dline.setAttribute('y2', curY);
                dline.setAttribute('stroke', '#fbbf24');
                dline.setAttribute('stroke-width', '2');
                dline.setAttribute('stroke-dasharray', '4,3');
                this._svg.appendChild(dline);
            }
        }
    },

    _getMapCoord(e) {
        return [e.latlng.lng, e.latlng.lat];
    },

    _onMouseMove(e) {
        if (!this._active) {
            if (this._tooltipTag) this._tooltipTag.style.display = 'none';
            return;
        }

        // Track mouse position para el tooltip
        this._mousePos.x = e.originalEvent?.clientX || 0;
        this._mousePos.y = e.originalEvent?.clientY || 0;

        if (!this._geojson) {
            this._render();
            return;
        }

        const coord = this._getMapCoord(e);
        const E = window.VertexEditorEngine;

        if (this._dragState?.active) {
            const pt = this._map.latLngToContainerPoint(e.latlng);
            if (this._dragState.type === 'lasso') {
                this._dragState.pointsPx.push(pt);
                this._dragState.pointsCoord.push(coord);
                this._render();
                return;
            }
            this._dragState.curX = pt.x;
            this._dragState.curY = pt.y;
            this._dragState.curCoord = coord;
            this._render();
            // Solo mandamos evento del primer drag
            this._emitEvent({ type: 'vertex-drag', featureId: this._dragState.featureId, vertexIndex: this._dragState.vertexIndex, ringIndex: this._dragState.ringIndex, coord });
            return;
        }

        // Detect nearest vertex vs segment
        const limitSnap = this._snapping ? this._snapTolerance : 0.1; // pequea zona si snapping inactivo
        const vertex = E.findNearestVertex(this._geojson, coord, limitSnap, this._map, this._activeFeatureId);

        if (vertex) {
            this._hoveredVertex = { type: 'vertex', ...vertex };
        } else {
            const segment = E.findNearestSegment(this._geojson, coord, limitSnap, this._map, this._activeFeatureId);
            if (segment && ['add_vertex', 'move_segment', 'curve_segment', 'convert_segment'].includes(this._activeTool)) {
                // Get the two endpoint coords for highlight rendering
                const feature = this._geojson.features?.find(f => (f.properties?.__fid || f.id) === segment.featureId);
                if (feature) {
                    const rings = E._getRings(feature);
                    const ringData = rings.find(r => r.ringIndex === segment.ringIndex);
                    if (ringData) {
                        const ring = ringData.ring;
                        this._hoveredVertex = {
                            type: 'segment',
                            ...segment,
                            coord: ring[segment.segmentIndex],
                            bCoord: ring[(segment.segmentIndex + 1) % ring.length]
                        };
                    }
                } else {
                    this._hoveredVertex = { type: 'segment', ...segment };
                }
            } else {
                this._hoveredVertex = null;
            }
        }

        this._emitEvent({ type: 'vertex-hover', vertex: this._hoveredVertex, coord });
        this._render();
    },

    _onMouseDown(e) {
        if (!this._active || !this._geojson) return;
        const coord = this._getMapCoord(e);
        const E = window.VertexEditorEngine;
        const vertex = E.findNearestVertex(this._geojson, coord, this._snapTolerance, this._map, this._activeFeatureId);

        if (vertex && ['move_node', 'node_tool'].includes(this._activeTool)) {
            this._map.dragging.disable();
            const pt = this._map.latLngToContainerPoint(e.latlng);

            // Multiselección o sel simple
            const isAlreadySelected = this._selectedVertices.some(v => v.vertexIndex === vertex.vertexIndex && v.ringIndex === vertex.ringIndex);

            if (!this._shiftPressed && !isAlreadySelected) {
                this._selectedVertices = [vertex];
            } else if (this._shiftPressed && !isAlreadySelected) {
                this._selectedVertices.push(vertex);
            }

            this._dragState = {
                active: true,
                type: 'node',
                featureId: vertex.featureId,
                vertexIndex: vertex.vertexIndex,
                ringIndex: vertex.ringIndex,
                startCoord: vertex.coord,
                startX: pt.x, startY: pt.y,
                curX: pt.x, curY: pt.y,
                curCoord: coord
            };
            this._render();
        } else if (['curve_segment'].includes(this._activeTool)) {
            if (this._hoveredVertex && this._hoveredVertex.type === 'segment') {
                const segment = this._hoveredVertex;
                this._map.dragging.disable();
                const pt = this._map.latLngToContainerPoint(e.latlng);
                this._dragState = {
                    active: true,
                    type: 'curve_segment',
                    featureId: segment.featureId,
                    segmentIndex: segment.segmentIndex,
                    ringIndex: segment.ringIndex,
                    startCoord: segment.coord,
                    endCoord: segment.bCoord,
                    parametricT: segment.parametricT !== undefined ? segment.parametricT : 0.5,
                    startX: pt.x, startY: pt.y,
                    curX: pt.x, curY: pt.y,
                    curCoord: coord
                };
                this._render();
            }
        } else if (this._activeTool === 'delete_vertex' && !vertex) {
            this._map.dragging.disable();
            const pt = this._map.latLngToContainerPoint(e.latlng);
            this._dragState = {
                active: true,
                type: 'lasso',
                pointsPx: [pt],
                pointsCoord: [coord]
            };
            this._render();
        }
    },

    _onMouseUp(e) {
        if (!this._active) return;
        if (this._dragState?.active) {
            this._map.dragging.enable();
            const coord = this._getMapCoord(e);
            const ds = this._dragState;
            this._dragState = null;

            if (ds.type === 'curve_segment') {
                const t = ds.parametricT !== undefined ? ds.parametricT : 0.5;
                const coeff = 2 * t * (1 - t);
                const termA = (1 - t) * (1 - t);
                const termB = t * t;

                const cbLng = (coord[0] - termA * ds.startCoord[0] - termB * ds.endCoord[0]) / coeff;
                const cbLat = (coord[1] - termA * ds.startCoord[1] - termB * ds.endCoord[1]) / coeff;

                this._emitEvent({
                    type: 'segment-curve-end',
                    featureId: ds.featureId,
                    ringIndex: ds.ringIndex,
                    segmentIndex: ds.segmentIndex,
                    controlPoint: [cbLng, cbLat]
                });
            } else if (ds.type === 'lasso') {
                if (ds.pointsPx.length > 2) {
                    const poly = ds.pointsPx;
                    const toDelete = [];
                    this._getVertices().forEach(v => {
                        let inside = false;
                        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
                            const xi = poly[i].x, yi = poly[i].y;
                            const xj = poly[j].x, yj = poly[j].y;
                            const intersect = ((yi > v.screenY) !== (yj > v.screenY)) && (v.screenX < (xj - xi) * (v.screenY - yi) / (yj - yi) + xi);
                            if (intersect) inside = !inside;
                        }
                        if (inside) {
                            toDelete.push({ ...v });
                        }
                    });

                    if (toDelete.length > 0) {
                        this._emitEvent({ type: 'vertex-lasso-delete', vertices: toDelete });
                    }
                }
            } else {
                this._emitEvent({
                    type: 'vertex-drag-end',
                    featureId: ds.featureId,
                    vertexIndex: ds.vertexIndex,
                    ringIndex: ds.ringIndex,
                    coord
                });
            }
            this._render();
        }
    },

    _onClick(e) {
        if (!this._active || !this._geojson) return;
        const coord = this._getMapCoord(e);
        const E = window.VertexEditorEngine;

        const vertex = E.findNearestVertex(this._geojson, coord, this._snapTolerance, this._map, this._activeFeatureId);
        const segment = E.findNearestSegment(this._geojson, coord, this._snapTolerance, this._map, this._activeFeatureId);

        if (vertex) {
            // Seleccin múltiple limpia visual en click
            if (this._shiftPressed) {
                const existsIdx = this._selectedVertices.findIndex(v => v.vertexIndex === vertex.vertexIndex && v.ringIndex === vertex.ringIndex);
                if (existsIdx > -1) this._selectedVertices.splice(existsIdx, 1);
                else this._selectedVertices.push(vertex);
            } else if (['move_node', 'node_tool'].includes(this._activeTool)) {
                // Single select on click (mouse up triggers later)
            } else {
                this._selectedVertices = [vertex];
            }
            this._render();
            // Emitir un batch event si usamos delete en línea
            if (this._activeTool === 'delete_vertex' && this._selectedVertices.length > 1) {
                // Eliminar batch - se manejar desde app.js para multi loop, pero para ahora manda 1 array
                this._emitEvent({ type: 'vertex-click-multi', vertices: this._selectedVertices });
            } else {
                this._emitEvent({ type: 'vertex-click', featureId: vertex.featureId, vertexIndex: vertex.vertexIndex, ringIndex: vertex.ringIndex, coord: vertex.coord });
            }
        } else if (segment) {
            this._emitEvent({ type: 'segment-click', featureId: segment.featureId, ringIndex: segment.ringIndex, segmentIndex: segment.segmentIndex, coord: segment.insertCoord });
        } else {
            this._selectedVertices = [];
            this._render();
            this._emitEvent({ type: 'map-click', coord });
        }
    },

    _emitEvent(payload) {
        if (typeof this._onEvent === 'function') this._onEvent(payload);
    }
};

// ========================================================================
// COMPONENTE REACT: VertexEditorSidebar
// ========================================================================
function VertexEditorSidebar({
    activeLayerId,
    gisLayers,
    layerStyles,
    activeVertexTool,
    setActiveVertexTool,
    vertexEditorMsg,
    snapping,
    setSnapping,
    smoothIterations,
    setSmoothIterations,
    simplifyTolerance,
    setSimplifyTolerance,
    onUndo,
    onRedo,
    onApply,
    undoStack,
    redoStack,
    isLightTheme
}) {
    const { useState, useEffect } = React;
    const [tooltipMsg, setTooltipMsg] = useState('');

    const activeLayer = gisLayers?.find(l => l.id === activeLayerId);
    const geomType = activeLayer?.geometryType || activeLayer?.geojsonData?.features?.[0]?.geometry?.type || null;

    useEffect(() => {
        if (!activeLayer) setActiveVertexTool(null);
    }, [activeLayerId]);

    const CATEGORIES = [
        {
            id: 'selection',
            title: 'SELECCIÓN Y TRAZADO',
            color: 'emerald',
            tools: [
                { id: 'node_tool', label: 'Seleccionar Vértices', short: 'Select', icon: 'bi-cursor-fill', color: 'text-emerald-400', desc: 'Click simple o Shift+Click para seleccionar múltiples vértices.' }
            ]
        },
        {
            id: 'topological',
            title: 'EDICIÓN TOPOLGICA (NODOS)',
            color: 'sky',
            tools: [
                { id: 'add_vertex', label: 'Insertar Vértice', short: 'Añadir', icon: 'bi-node-plus-fill', color: 'text-sky-400', desc: 'Click sobre un segmento para crear un nuevo vértice en esa posición.' },
                { id: 'delete_vertex', label: 'Eliminar Vértice', short: 'Eliminar', icon: 'bi-node-minus-fill', color: 'text-red-400', desc: 'Dibuja un polígono arrastrando el mouse para seleccionar y borrar múltiples vértices, o haz clic individualmente.' },
                { id: 'move_node', label: 'Desplazar Nodo', short: 'Mover', icon: 'bi-arrows-move', color: 'text-sky-300', desc: 'Arrastrar (Drag) un vértice existente hacia una nueva posición espacial.' }
            ]
        },
        {
            id: 'segments',
            title: 'OPERACIONES DE SEGMENTOS',
            color: 'amber',
            tools: [
                { id: 'move_segment', label: 'Traslación Paralela', short: 'Mover Seg', icon: 'bi-layer-backward', color: 'text-amber-400', desc: 'Desplaza un segmento completo paralelamente a su orientación original.' },
                { id: 'curve_segment', label: 'Convertir a Curva (Bezier)', short: 'Curvar', icon: 'bi-bezier2', color: 'text-violet-400', desc: 'Transforma una recta en curva. Mantén presionado un segmento y arrástralo para estirar la curva interactuando con el punto de control.' },
                { id: 'convert_segment', label: 'Alternar Curvo/Recto', short: 'Alternar', icon: 'bi-arrow-repeat', color: 'text-fuchsia-400', desc: 'Transformación bidireccional rápida entre segmento lineal y arco curvo.' }
            ]
        },
        {
            id: 'global',
            title: 'GEOMETRÍA GLOBAL',
            color: 'indigo',
            tools: [
                { id: 'reshape', label: 'Reformar Contorno', short: 'Reshape', icon: 'bi-pen-fill', color: 'text-teal-400', desc: 'Traza una línea a travs de la superficie para redefinir el contorno interior/exterior.' },
                { id: 'smooth', label: 'Suavizar (Chaikin)', short: 'Suavizar', icon: 'bi-magic', color: 'text-indigo-400', desc: 'Itera sobre toda la geometría calculando curvos más suaves para eliminar vértices crudos.' },
                { id: 'simplify', label: 'Simplificar (Douglas-P.)', short: 'Simplificar', icon: 'bi-funnel-fill', color: 'text-indigo-300', desc: 'Elimina vértices redundantes preservando estructuralmente el polígono en base a la tolerancia.' }
            ]
        }
    ];

    const activeToolInfo = CATEGORIES.flatMap(c => c.tools).find(t => t.id === activeVertexTool);
    const canUndo = undoStack?.length > 0;
    const canRedo = redoStack?.length > 0;

    const themeBg = isLightTheme ? "bg-slate-50 border-slate-200" : "bg-slate-900 border-slate-800";
    const themeText = isLightTheme ? "text-slate-800" : "text-slate-200";
    const themeCard = isLightTheme ? "bg-white border-slate-200 shadow-sm" : "bg-slate-900/50 border-slate-800";

    return (
        <div className="flex flex-col gap-4 pb-12 animate-in fade-in duration-500 relative">

            {/* Cabecera Active Layer */}
            <div className={`p-4 rounded-xl border ${themeCard} ${!activeLayer ? 'opacity-50' : ''}`}>
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded bg-gradient-to-br from-slate-700 to-slate-900 flex items-center justify-center border border-slate-600 shadow-inner">
                        <i className={`bi bi-layers-fill text-slate-300`}></i>
                    </div>
                    <div>
                        <div className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Capa Objetivo</div>
                        {activeLayer ? (
                            <div className={`font-bold text-sm ${themeText} flex items-center gap-2`}>
                                <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: layerStyles[activeLayerId]?.color || '#10b981' }}></div>
                                {activeLayer.name}
                                <span className={`text-[8px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 uppercase`}>{geomType}</span>
                            </div>
                        ) : (
                            <div className="font-bold text-sm text-red-500 italic">No hay capa editable</div>
                        )}
                    </div>
                </div>
                {!activeLayer && <div className="mt-2 text-[10px] text-slate-500">Seleccione una capa vectorial desde el panel principal para comenzar la edición topolgica.</div>}
            </div>

            {/* Panel de Config Snapping & History */}
            {activeLayer && (
                <div className={`p-3 rounded-xl border flex flex-col gap-3 ${themeCard}`}>
                    {/* Botones Grandes de Deshacer / Rehacer estilo ArcGIS Pro */}
                    <div className="flex w-full gap-2">
                        <button
                            onClick={onUndo}
                            disabled={!canUndo}
                            title={`Deshacer edición (${undoStack?.length || 0})`}
                            className={`flex flex-1 items-center justify-center gap-2 btn btn-sm h-10 border transition-all ${canUndo ? 'bg-amber-900/30 hover:bg-amber-800/40 border-amber-500/50 text-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.15)]' : 'bg-slate-900/40 border-slate-800/60 text-slate-600 opacity-50 cursor-not-allowed grayscale'}`}
                        >
                            <i className="bi bi-arrow-u-left-top text-lg"></i>
                            <span className="text-[10px] font-bold tracking-wider uppercase">Deshacer</span>
                        </button>
                        <button
                            onClick={onRedo}
                            disabled={!canRedo}
                            title={`Rehacer edición (${redoStack?.length || 0})`}
                            className={`flex flex-1 items-center justify-center gap-2 btn btn-sm h-10 border transition-all ${canRedo ? 'bg-blue-900/30 hover:bg-blue-800/40 border-blue-500/50 text-blue-400 shadow-[0_0_10px_rgba(59,130,246,0.15)]' : 'bg-slate-900/40 border-slate-800/60 text-slate-600 opacity-50 cursor-not-allowed grayscale'}`}
                        >
                            <i className="bi bi-arrow-u-right-top text-lg"></i>
                            <span className="text-[10px] font-bold tracking-wider uppercase">Rehacer</span>
                        </button>
                    </div>

                    {/* Botón de Snapping separado abajo */}
                    <div className="flex justify-start">
                        <button
                            onClick={() => setSnapping?.(!snapping)}
                            title="Activar o desactivar snapping"
                            className={`btn btn-xs h-8 px-3 transition-colors text-[9px] uppercase tracking-wider font-bold border-none shadow ${snapping
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-500/30'
                                : 'bg-slate-800 hover:bg-slate-700 text-slate-400'}`}
                        >
                            <i className={`bi bi-magnet-fill ${snapping ? 'text-emerald-100' : ''} mr-1`}></i>
                            Snapping {snapping ? 'ACTIVO' : 'INACTIVO'}
                        </button>
                    </div>
                </div>
            )}

            {/* Info Herramienta Activa (Dynamic Context Panel) */}
            <div className={`p-3 rounded-xl border flex flex-col gap-2 transition-all ${activeVertexTool ? (isLightTheme ? 'bg-emerald-50 border-emerald-200' : 'bg-emerald-900/10 border-emerald-500/30 shadow-[0_0_15px_rgba(16,185,129,0.05)]') : themeCard}`}>
                <div className="flex items-center gap-2">
                    {activeToolInfo ? (
                        <>
                            <div className="w-6 h-6 rounded bg-emerald-500/20 flex items-center justify-center border border-emerald-500/30"><i className={`bi ${activeToolInfo.icon} text-emerald-400 text-xs`}></i></div>
                            <div>
                                <div className="text-[8px] font-black text-emerald-500/70 tracking-widest uppercase">Herramienta Activa</div>
                                <div className={`text-xs font-bold ${isLightTheme ? 'text-emerald-800' : 'text-emerald-300'}`}>{activeToolInfo.label}</div>
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="w-6 h-6 rounded bg-slate-800 flex items-center justify-center"><i className="bi bi-cursor text-slate-500 text-xs"></i></div>
                            <div className="text-xs font-bold text-slate-500 italic">Ninguna herramienta seleccionada</div>
                        </>
                    )}
                </div>

                {activeToolInfo && <p className="text-[10px] text-slate-400 leading-relaxed pt-1 border-t border-slate-700/50">{activeToolInfo.desc}</p>}

                {vertexEditorMsg && (
                    <div className="text-[9px] text-amber-400 bg-amber-900/20 px-2 py-1.5 rounded animate-pulse border border-amber-900/50 flex items-center gap-1.5 mt-1">
                        <i className="bi bi-info-circle-fill"></i> {vertexEditorMsg}
                    </div>
                )}
            </div>

            {/* Listado de Categors y Tools */}
            <div className="space-y-4 relative z-10">
                {CATEGORIES.map(cat => (
                    <div key={cat.id} className="pt-2">
                        <div className="flex items-center gap-2 mb-2 px-1">
                            <div className={`w-1.5 h-1.5 rounded-full bg-${cat.color}-500 shadow-[0_0_8px_currentColor] text-${cat.color}-500`}></div>
                            <h4 className={`text-[9px] font-black uppercase tracking-[0.2em] text-${cat.color}-500 opacity-80`}>{cat.title}</h4>
                            <div className={`flex-1 h-px bg-gradient-to-r from-${cat.color}-500/20 to-transparent`}></div>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                            {cat.tools.map(tool => (
                                <button
                                    key={tool.id}
                                    disabled={!activeLayer}
                                    title={tool.desc}
                                    onClick={() => {
                                        if (!activeLayer) return;
                                        setActiveVertexTool(activeVertexTool === tool.id ? null : tool.id);
                                    }}
                                    className={`relative flex flex-col justify-center items-center h-16 rounded-xl border transition-all overflow-hidden group ${activeVertexTool === tool.id
                                        ? `bg-${cat.color}-900/30 border-${cat.color}-500/50 shadow-inner`
                                        : `bg-slate-900/40 border-slate-800/80 hover:bg-slate-800 hover:border-${cat.color}-500/30`
                                        } ${!activeLayer ? 'opacity-30 cursor-not-allowed grayscale' : ''}`}
                                >
                                    {/* Fondo activo FX */}
                                    {activeVertexTool === tool.id && (
                                        <div className={`absolute inset-0 bg-gradient-to-t from-${cat.color}-500/10 to-transparent pointer-events-none`}></div>
                                    )}
                                    <i className={`bi ${tool.icon} text-lg mb-1 transition-transform group-hover:scale-110 ${activeVertexTool === tool.id ? `text-${cat.color}-400 drop-shadow-[0_0_5px_currentColor]` : tool.color}`}></i>
                                    <span className={`text-[8px] font-bold uppercase tracking-wider text-center px-1 leading-tight ${activeVertexTool === tool.id ? `text-${cat.color}-200` : 'text-slate-400 group-hover:text-slate-300'}`}>
                                        {tool.short}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>
                ))}
            </div>

            {/* Parmetros de Procesamiento Global */}
            {(activeVertexTool === 'smooth' || activeVertexTool === 'simplify') && (
                <div className={`mt-4 p-4 rounded-xl border shadow-lg ${isLightTheme ? 'bg-indigo-50 border-indigo-200' : 'bg-indigo-900/10 border-indigo-500/20'}`}>
                    <h4 className={`text-[10px] font-black uppercase mb-4 flex items-center gap-2 ${isLightTheme ? 'text-indigo-700' : 'text-indigo-400'}`}>
                        <i className={`bi ${activeVertexTool === 'smooth' ? 'bi-magic' : 'bi-funnel-fill'} text-lg`}></i>
                        Configuración de {activeVertexTool === 'smooth' ? 'Chaikin' : 'Dp-Simplification'}
                    </h4>

                    {activeVertexTool === 'smooth' ? (
                        <div className="space-y-4">
                            <div>
                                <div className="flex justify-between items-end mb-2">
                                    <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">Resolver Iteraciones</label>
                                    <span className="text-xl font-black text-indigo-400">{smoothIterations}x</span>
                                </div>
                                <input
                                    type="range" min="1" max="6" step="1"
                                    value={smoothIterations ?? 2}
                                    onChange={e => setSmoothIterations?.(Number(e.target.value))}
                                    className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                                />
                                <div className="flex justify-between text-[8px] text-slate-500 mt-1 font-bold">
                                    <span>Mínimo Básico (1)</span><span>Máximo Intensivo (6)</span>
                                </div>
                                <p className="text-[9px] text-slate-400 mt-2 bg-slate-900/50 p-2 rounded">El algoritmo de curva de Chaikin duplica el número de vértices en cada iteración redondeando las esquinas del polígono. Iteraciones más altas (&gt;4) generarán geometrías densas.</p>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <div>
                                <div className="flex justify-between items-end mb-2">
                                    <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">Tolerancia Douglas-Peucker</label>
                                    <span className="text-xl font-black text-indigo-400">{simplifyTolerance.toExponential(1)}</span>
                                </div>
                                <input
                                    type="range" min="0.00001" max="0.01" step="0.00001"
                                    value={simplifyTolerance ?? 0.0001}
                                    onChange={e => setSimplifyTolerance?.(Number(e.target.value))}
                                    className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                                />
                                <div className="flex justify-between text-[8px] text-slate-500 mt-1 font-bold">
                                    <span>Fina (Pocos cambios)</span><span>Agresiva (Alta reduccin)</span>
                                </div>
                                <p className="text-[9px] text-slate-400 mt-2 bg-slate-900/50 p-2 rounded">El algoritmo Douglas-Peucker reduce el número de vértices basándose en la distancia de los mismos a la línea de tendencia general. Tolerancias más altas deformarán más la geometría original.</p>
                            </div>
                        </div>
                    )}

                    <button
                        className="btn border-none w-full mt-5 font-black text-[10px] tracking-[0.2em] relative overflow-hidden group bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white shadow-lg shadow-indigo-500/30"
                        onClick={onApply}
                        disabled={!activeLayer}
                    >
                        <span className="relative z-10 flex items-center justify-center gap-2">EJECUTAR CÁLCULO GEOMÉTRICO <i className="bi bi-chevron-double-right"></i></span>
                        <div className="absolute inset-0 bg-white/20 translate-y-full group-hover:translate-y-0 transition-transform duration-300 pointer-events-none"></div>
                    </button>
                </div>
            )}
        </div>
    );
}

window.VertexEditorSidebar = VertexEditorSidebar;
