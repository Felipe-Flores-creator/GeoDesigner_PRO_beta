// ========================================================================
// CAPA ESPECIALIZADA: VISOR 3D (MapLibre GL)
// ========================================================================
const { useState, useEffect, useRef, useMemo, useCallback } = React;

// ── Helpers Globales de Rampa ──────────────────────────────────────
const RAMPS = {
    viridis: [[68, 1, 84], [58, 82, 139], [32, 144, 140], [94, 201, 97], [253, 231, 36]],
    inferno: [[0, 0, 3], [87, 15, 109], [188, 55, 84], [249, 142, 8], [252, 255, 164]],
    turbo: [[35, 23, 27], [107, 0, 192], [23, 150, 243], [99, 231, 75], [244, 65, 3]],
    spectral: [[158, 1, 66], [244, 109, 67], [254, 224, 139], [171, 221, 164], [94, 79, 162]],
    grayscale: [[20, 20, 20], [80, 80, 80], [140, 140, 140], [200, 200, 200], [240, 240, 240]],
};
const RAMP_LABELS = { viridis: 'Viridis', inferno: 'Inferno', turbo: 'Turbo', spectral: 'Spectral', grayscale: 'Escala de Grises' };

function interpolateRamp(t, stops) {
    const n = stops.length - 1;
    const idx = Math.min(Math.floor(t * n), n - 1);
    const frac = t * n - idx;
    const a = stops[idx], b = stops[idx + 1];
    const r = Math.round(a[0] + (b[0] - a[0]) * frac);
    const g = Math.round(a[1] + (b[1] - a[1]) * frac);
    const bl = Math.round(a[2] + (b[2] - a[2]) * frac);
    return `rgb(${r},${g},${bl})`;
}
function rgbToHex(rgb) {
    const m = rgb.match(/\d+/g);
    return '#' + m.map(v => (+v).toString(16).padStart(2, '0')).join('');
}
function rampPreviewGradient(stops) {
    const cols = stops.map(s => `rgb(${s[0]},${s[1]},${s[2]})`).join(',');
    return `linear-gradient(to right,${cols})`;
}
function notifyGeodesToast(msg, ms = 2200) {
    const el = document.getElementById('geodes-toast');
    if (el) {
        el.textContent = msg;
        el.style.opacity = 1;
        clearTimeout(el._t);
        el._t = setTimeout(() => { el.style.opacity = 0; }, ms);
    } else {
        console.log("3D TOAST:", msg);
    }
}

// ── Global 3D Engine Instance ────────────────────────────────────────
window.Visor3dEngine = {
    map: null,
    buildings: [],
    selectedId: null,
    drawMode: false,
    drawPoints: [],
    drawMarkers: [],
    bldVisible: true,
    is3d: false,
    activeRamp: null,
    rasters: [],
    terrainExaggeration: 2.0,
    terrainActive: false,
    is3DPersistent: window.geodesPersistent3D || false,
    contourInterval: 20,
    sunEnabled: false,
    sunTime: 12,
    sunIntensity: 0.8,

    // ── Estado DEM Tools ──────────────────────────────────────────────
    profileMode: false,
    profilePoints: [],
    profileMarkers: [],
    profileData: [],
    profileActiveRasterId: null,

    // ── Helpers de Proyección ──────────────────────────────────────────
    _parseEPSG(projection) {
        if (!projection) return 4326;
        if (Number.isFinite(Number(projection))) return Math.trunc(Number(projection));
        const s = String(projection).toLowerCase();
        if ((s.includes('wgs') && s.includes('84')) || s.includes('4326')) return 4326;
        if (typeof projection === 'string') {
            const match = projection.match(/(\d{4,6})/);
            if (match) return Number(match[1]);
        }
        return null;
    },

    async _fetchProjDef(epsg) {
        if (!epsg || !window.proj4) return;
        const code = `EPSG:${epsg}`;
        if (window.proj4.defs(code)) return;
        try {
            const r = await fetch(`https://epsg.io/${epsg}.json`);
            if (r.ok) {
                const data = await r.json();
                if (data.wkt) window.proj4.defs(code, data.wkt);
            }
        } catch (e) { console.warn(`[3D] No se pudo cargar EPSG:${epsg}`, e); }
    },

    _toWgs84(coords, epsg, rawProjection) {
        if (!window.proj4) return coords;
        if (!epsg && !rawProjection) return coords;
        if (epsg === 4326) return coords;
        if (rawProjection) {
            const s = String(rawProjection).toLowerCase();
            if ((s.includes('wgs') || s.includes('whs')) && s.includes('84')) return coords;
            if (s.includes('4326')) return coords;
        }
        try {
            const source = epsg ? `EPSG:${epsg}` : rawProjection;
            const res = window.proj4(source, 'EPSG:4326', coords);
            // Validación estricta: si los grados no tienen sentido, la transformación falló.
            if (!res || Math.abs(res[0]) > 180 || Math.abs(res[1]) > 90) return null;
            return res;
        } catch (e) {
            return null;
        }
    },

    init(mapInstance) {
        this.map = mapInstance;

        // Custom protocol para convertir el TIFF a teselas 3D en tiempo real (Terrain-RGB)
        if (window.maplibregl && !window._demProtocolRegistered) {
            window._demProtocolRegistered = true;
            window.maplibregl.addProtocol('local-dem', (params) => {
                return new Promise((resolve) => {
                    const m = params.url.match(/local-dem:\/\/(.*?)\/(\d+)\/(\d+)\/(\d+)/);
                    if (!m) return resolve({ data: new ArrayBuffer(0) });

                    const [_, rId, zStr, xStr, yStr] = m;
                    const r = window.Visor3dEngine.rasters.find(x => x.id === rId);
                    if (!r || !r.georaster || !r.georaster.values) return resolve({ data: new ArrayBuffer(0) });

                    const z = parseInt(zStr), x = parseInt(xStr), y = parseInt(yStr);
                    const n = Math.pow(2, z);
                    const tileNorth = (180 / Math.PI) * Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n)));
                    const tileSouth = (180 / Math.PI) * Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + 1) / n)));
                    const tileWest = (x / n) * 360 - 180;
                    const tileEast = ((x + 1) / n) * 360 - 180;

                    const rW = r.boundsWgs84[0][0], rS = r.boundsWgs84[0][1];
                    const rE = r.boundsWgs84[1][0], rN = r.boundsWgs84[1][1];

                    // Si no intersecta, devolvemos un canvas transparente (cota cero = 1,134,160)
                    if (tileWest > rE || tileEast < rW || tileSouth > rN || tileNorth < rS) {
                        return handleEmptyTile();
                    }

                    const canvas = document.createElement('canvas');
                    canvas.width = 256; canvas.height = 256;
                    const ctx = canvas.getContext('2d');
                    const img = ctx.createImageData(256, 256);
                    const data = img.data;
                    const noData = r.georaster.noDataValue;

                    for (let py = 0; py < 256; py++) {
                        const plat = tileNorth - (py / 256) * (tileNorth - tileSouth);
                        for (let px = 0; px < 256; px++) {
                            const plon = tileWest + (px / 256) * (tileEast - tileWest);

                            let rx = -1, ry = -1;

                            // Mapeo Inteligente basado en Proyección
                            if (window.proj4 && r.epsg && r.epsg !== 4326) {
                                try {
                                    const source = `EPSG:${r.epsg}`;
                                    const projPoint = window.proj4('EPSG:4326', source, [plon, plat]);
                                    rx = Math.floor(((projPoint[0] - r.georaster.xmin) / (r.georaster.xmax - r.georaster.xmin)) * r.georaster.width);
                                    ry = Math.floor(((r.georaster.ymax - projPoint[1]) / (r.georaster.ymax - r.georaster.ymin)) * r.georaster.height);
                                } catch (e) { /* fallback linear */ }
                            }

                            if (rx === -1) {
                                rx = Math.floor(((plon - rW) / (rE - rW)) * r.georaster.width);
                                ry = Math.floor(((rN - plat) / (rN - rS)) * r.georaster.height);
                            }

                            const idx = (py * 256 + px) * 4;
                            if (rx >= 0 && rx < r.georaster.width && ry >= 0 && ry < r.georaster.height) {
                                const h = r.georaster.values[0][ry][rx];
                                if (h !== noData && h !== undefined) {
                                    const h10 = Math.round((h * 10) + 100000);
                                    data[idx] = (h10 >> 16) & 0xFF;
                                    data[idx + 1] = (h10 >> 8) & 0xFF;
                                    data[idx + 2] = h10 & 0xFF;
                                    data[idx + 3] = 255;
                                    continue;
                                }
                            }
                            // Cota 0 por defecto (standard Terrain-RGB = [1, 134, 160])
                            data[idx] = 1; data[idx + 1] = 134; data[idx + 2] = 160; data[idx + 3] = 255;
                        }
                    }
                    ctx.putImageData(img, 0, 0);
                    canvas.toBlob(blob => {
                        if (!blob) return handleEmptyTile();
                        blob.arrayBuffer().then(ab => resolve({ data: ab }));
                    });

                    function handleEmptyTile() {
                        const c = document.createElement('canvas');
                        c.width = 1; c.height = 1;
                        const d = c.getContext('2d').createImageData(1, 1);
                        d.data.set([1, 134, 160, 255]); // Zero height (standard Terrain-RGB)
                        c.getContext('2d').putImageData(d, 0, 0);
                        c.toBlob(blob => blob.arrayBuffer().then(ab => resolve({ data: ab })));
                    }
                });
            });
        }

        // Pre-definir proyecciones comunes para evitar fallos de red
        if (window.proj4) {
            window.proj4.defs("EPSG:4326", "+proj=longlat +datum=WGS84 +no_defs");
            window.proj4.defs("EPSG:3857", "+proj=merc +a=6378137 +b=6378137 +lat_ts=0.0 +lon_0=0.0 +x_0=0.0 +y_0=0 +k=1.0 +units=m +nadgrids=@null +wktext +no_defs");
            // Sirgas Chile y UTM comunes
            window.proj4.defs("EPSG:32719", "+proj=utm +zone=19 +south +datum=WGS84 +units=m +no_defs");
            window.proj4.defs("EPSG:5361", "+proj=utm +zone=19 +south +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs");
        }

        this.buildings = [];
        this.selectedId = null;
        this.drawMode = false;
        this._dblClickGuard = false; // guard to absorb click events fired by dblclick
        this.SOURCE_ID = 'buildings-src';
        this.LAYER_FILL = 'buildings-fill';

        this.map.addSource(this.SOURCE_ID, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        this.map.addLayer({
            id: this.LAYER_FILL,
            type: 'fill-extrusion',
            source: this.SOURCE_ID,
            paint: {
                'fill-extrusion-color': ['coalesce', ['get', 'color'], '#3b82f6'],
                'fill-extrusion-height': ['coalesce', ['get', 'height'], 0],
                'fill-extrusion-base': 0,
                'fill-extrusion-opacity': 0.85,
            }
        });

        // Capa para Perfiles Topográficos
        this.map.addSource('profile-src', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        this.map.addLayer({
            id: 'profile-line',
            type: 'line',
            source: 'profile-src',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
                'line-color': '#facc15',
                'line-width': 4,
                'line-dasharray': [2, 1],
                'line-blur': 1
            }
        });
        this.map.addLayer({
            id: 'profile-points',
            type: 'circle',
            source: 'profile-src',
            paint: {
                'circle-radius': 4,
                'circle-color': '#ffffff',
                'circle-stroke-width': 2,
                'circle-stroke-color': '#facc15'
            }
        });

        // Eventos
        this.map.on('click', (e) => this._onMapClick(e));
        this.map.on('dblclick', (e) => this._onMapDblClick(e));
        this.map.on('click', this.LAYER_FILL, (e) => {
            if (this.drawMode) return;
            this.selectBuilding(e.features[0].properties.id);
        });
        this.map.on('mouseenter', this.LAYER_FILL, () => {
            if (!this.drawMode) this.map.getCanvas().style.cursor = 'pointer';
        });
        this.map.on('mouseleave', this.LAYER_FILL, () => {
            if (!this.drawMode) this.map.getCanvas().style.cursor = '';
        });

        // Inicializar luz si está habilitada
        if (this.sunEnabled) this.updateSun(this.sunTime);

        this._sync();
    },

    destroy() {
        this.map = null;
    },

    _sync() {
        window.dispatchEvent(new CustomEvent('vis3d-sync', {
            detail: {
                buildings: [...this.buildings],
                selectedId: this.selectedId,
                drawMode: this.drawMode,
                bldVisible: this.bldVisible,
                is3d: this.is3d,
                activeRamp: this.activeRamp,
                rasters: [...this.rasters],
                terrainExaggeration: this.terrainExaggeration,
                terrainActive: this.terrainActive,
                profileMode: this.profileMode,
                profilePoints: [...this.profilePoints],
                profileData: [...this.profileData],
                profileActiveRasterId: this.profileActiveRasterId,
                sunEnabled: this.sunEnabled,
                sunTime: this.sunTime,
                sunIntensity: this.sunIntensity
            }
        }));
        if (this.map && this.map.getSource(this.SOURCE_ID || 'buildings-src')) {
            this.map.getSource(this.SOURCE_ID || 'buildings-src').setData({ type: 'FeatureCollection', features: this.buildings });
            const layerId = this.LAYER_FILL || 'buildings-fill';
            if (this.map.getLayer(layerId)) {
                this.map.setPaintProperty(layerId, 'fill-extrusion-opacity', 0.85);
            }
        }
    },

    setSunEnabled(enabled) {
        this.sunEnabled = enabled;
        if (enabled) {
            this.updateSun(this.sunTime);
        } else {
            if (this.map) {
                this.map.setLight({
                    anchor: 'viewport',
                    color: '#ffffff',
                    intensity: 0.5,
                    position: [1.15, 210, 30]
                });
            }
        }
        this._sync();
    },

    updateSun(time) {
        this.sunTime = parseFloat(time);
        if (!this.map || !this.sunEnabled) {
            this._sync();
            return;
        }

        const center = this.map.getCenter();
        const lat = center.lat;
        const t = this.sunTime;
        const isDay = t >= 5.5 && t <= 18.5;

        // Azimut dinámico según hemisferio
        // Norte: E(90) -> S(180) -> W(270)
        // Sur: E(90) -> N(0) -> W(-90/270)
        let azimuth = 90;
        if (lat >= 0) {
            azimuth = 90 + ((t - 6) / 12) * 180;
        } else {
            azimuth = 90 - ((t - 6) / 12) * 180;
        }

        let altitude = isDay ? 90 * Math.sin(Math.PI * (t - 5.5) / 13) : -10;
        const polar = 90 - altitude;

        let color = '#ffffff';
        let intensity = 0.8;
        if (t < 7 || t > 17) {
            color = '#ffccaa';
            intensity = 0.6;
        } else if (!isDay) {
            color = '#445588';
            intensity = 0.2;
        }

        this.map.setLight({
            anchor: 'map',
            position: [1.5, azimuth, polar],
            color: color,
            intensity: intensity
        });
        this._sync();
    },

    syncWithMapTime() {
        if (!this.map) return;
        const lng = this.map.getCenter().lng;
        // Obtener hora UTC actual
        const now = new Date();
        const utcHours = now.getUTCHours() + now.getUTCMinutes() / 60;
        // Estimar offset horario por longitud (15° = 1h)
        const offset = lng / 15;
        let mapTime = (utcHours + offset) % 24;
        if (mapTime < 0) mapTime += 24;

        notifyGeodesToast(`🕒 Sincronizado con Hora Solar Local (~${Math.floor(mapTime)}:${Math.round((mapTime % 1) * 60).toString().padStart(2, '0')})`);
        this.updateSun(mapTime);
    },

    toggle3d() {
        if (!this.map) return;
        this.is3d = !this.is3d;
        this.map.easeTo({ pitch: this.is3d ? 55 : 0, duration: 800 });
        notifyGeodesToast(this.is3d ? 'Modo 3D activado' : 'Vista 2D (pitch 0)');
        this._sync();
    },

    toggleBuildings() {
        if (!this.map) return;
        this.bldVisible = !this.bldVisible;

        // Edificios personalizados: toggle visibilidad
        const layerId = this.LAYER_FILL || 'buildings-fill';
        if (this.map.getLayer(layerId)) {
            this.map.setLayoutProperty(layerId, 'visibility', this.bldVisible ? 'visible' : 'none');
        }

        // Edificios reales del mapa vectorial:
        // En lugar de ocultar, ponemos fill-extrusion-height en 0 (plano) o en su valor real.
        // Iteramos todas las capas del estilo y buscamos fill-extrusion que sean del mapa base.
        try {
            const style = this.map.getStyle();
            if (style && style.layers) {
                style.layers.forEach(layer => {
                    if (layer.type === 'fill-extrusion' && layer.id !== layerId) {
                        if (this.bldVisible) {
                            // Restaurar altura real (la expresión original del estilo)
                            const origHeight = (this._origBldHeights && this._origBldHeights[layer.id]) || ['get', 'render_height'];
                            this.map.setPaintProperty(layer.id, 'fill-extrusion-height', origHeight);
                        } else {
                            // Guardar expresión original antes de aplanar
                            if (!this._origBldHeights) this._origBldHeights = {};
                            if (!this._origBldHeights[layer.id]) {
                                const cur = this.map.getPaintProperty(layer.id, 'fill-extrusion-height');
                                this._origBldHeights[layer.id] = cur;
                            }
                            // Aplanar a cero
                            this.map.setPaintProperty(layer.id, 'fill-extrusion-height', 0);
                        }
                    }
                });
            }
        } catch (e) { console.warn('[3D] toggleBuildings error:', e); }

        notifyGeodesToast(this.bldVisible ? 'Altura 3D activada' : 'Vista plana (sin alturas)');
        this._sync();
    },

    startDraw() {
        if (!this.map) return;
        this.drawMode = true;
        this.drawPoints = [];
        this._clearDrawMarkers();
        this.map.getCanvas().style.cursor = 'crosshair';
        notifyGeodesToast('Haz click para añadir vértices. Doble-click para finalizar.');
        this._sync();
    },

    cancelDraw() {
        if (!this.map) return;
        this.drawMode = false;
        this.drawPoints = [];
        this._clearDrawMarkers();
        this._clearTempLine();
        this.map.getCanvas().style.cursor = '';
        this._sync();
    },

    _clearDrawMarkers() {
        this.drawMarkers.forEach(m => m.remove());
        this.drawMarkers = [];
    },

    _clearTempLine() {
        if (this.map.getLayer('draw-line')) this.map.removeLayer('draw-line');
        if (this.map.getLayer('draw-fill')) this.map.removeLayer('draw-fill');
        if (this.map.getSource('draw-src')) this.map.removeSource('draw-src');
    },

    _updateTempLine() {
        if (this.drawPoints.length < 2) return;
        const coords = [...this.drawPoints, this.drawPoints[0]];
        const geojson = { type: 'Feature', geometry: { type: 'Polygon', coordinates: [coords] } };

        if (!this.map.getSource('draw-src')) {
            this.map.addSource('draw-src', { type: 'geojson', data: geojson });
            this.map.addLayer({ id: 'draw-fill', type: 'fill', source: 'draw-src', paint: { 'fill-color': '#f59e0b', 'fill-opacity': 0.12 } });
            this.map.addLayer({ id: 'draw-line', type: 'line', source: 'draw-src', paint: { 'line-color': '#f59e0b', 'line-width': 2, 'line-dasharray': [4, 2] } });
        } else {
            this.map.getSource('draw-src').setData(geojson);
        }
    },

    _onMapClick(e) {
        if (this.profileMode) {
            if (this._dblClickGuard) return;
            this.profilePoints.push([e.lngLat.lng, e.lngLat.lat]);

            const el = document.createElement('div');
            el.style.cssText = 'width:10px;height:10px;background:#facc15;border:2px solid #fff;border-radius:50%;box-shadow:0 0 5px rgba(0,0,0,0.5);';
            const m = new maplibregl.Marker({ element: el }).setLngLat(e.lngLat).addTo(this.map);
            this.profileMarkers.push(m);

            this._updateProfileLine();
            this._sync();
            return;
        }

        if (!this.drawMode) return;
        // Guard: absorb clicks that browsers fire as part of a dblclick sequence.
        if (this._dblClickGuard) return;
        this.drawPoints.push([e.lngLat.lng, e.lngLat.lat]);
        const el = document.createElement('div');
        el.style.cssText = 'width:8px;height:8px;background:#f59e0b;border:1.5px solid #fff;border-radius:50%;z-index:9999;';
        const m = new maplibregl.Marker({ element: el }).setLngLat(e.lngLat).addTo(this.map);
        this.drawMarkers.push(m);
        this._updateTempLine();
    },

    _onMapDblClick(e) {
        if (this.profileMode) {
            e.preventDefault();
            this._dblClickGuard = true;
            setTimeout(() => { this._dblClickGuard = false; }, 400);

            if (this.profilePoints.length < 2) {
                notifyGeodesToast("⚠️ Selecciona al menos 2 puntos para el perfil.");
                return;
            }

            this.generateProfile();
            this.profileMode = false;
            this.map.getCanvas().style.cursor = '';
            this._sync();
            return;
        }

        if (!this.drawMode) return;
        e.preventDefault();
        // Activar guard para que el click que viene con el dblclick no añada un punto extra
        this._dblClickGuard = true;
        setTimeout(() => { this._dblClickGuard = false; }, 300);

        if (this.drawPoints.length < 3) {
            notifyGeodesToast('Necesitas al menos 3 puntos para crear un edificio.');
            return;
        }

        // Tomar los puntos antes de cancelar
        const coords = [...this.drawPoints];
        const h = parseInt(window._tempNewHeight || 30, 10);
        const userColor = window._tempBuildingColor || '#3b82f6';
        const id = 'bld-' + Date.now();
        const feature = {
            type: 'Feature',
            id,
            geometry: { type: 'Polygon', coordinates: [[...coords, coords[0]]] },
            properties: { id, height: h, color: userColor, originalColor: userColor }
        };
        this.buildings.push(feature);
        // Limpiar dibujo temporal
        this.drawMode = false;
        this._clearDrawMarkers();
        this._clearTempLine();
        this.map.getCanvas().style.cursor = '';
        // Sincronizar con la fuente ANTES de seleccionar para que aparezca en mapa
        this._sync();
        this.selectedId = id;
        this._sync();
        notifyGeodesToast(`✅ Edificio ${h}m creado. Puedes editarlo en el panel.`);
        this._reapplyRampIfActive();
    },

    selectBuilding(id) {
        this.selectedId = id;
        const bld = this.buildings.find(b => b.properties.id === id);
        if (bld && this.map) {
            const coords = bld.geometry.coordinates[0];
            const lng = coords.reduce((s, c) => s + c[0], 0) / coords.length;
            const lat = coords.reduce((s, c) => s + c[1], 0) / coords.length;
            this.map.easeTo({ center: [lng, lat], duration: 500 });
        }
        this._sync();
    },

    deleteSelected() {
        if (!this.selectedId) return;
        this.buildings = this.buildings.filter(b => b.properties.id !== this.selectedId);
        this.selectedId = null;
        notifyGeodesToast('Edificio eliminado.');
        this._sync();
    },

    updateHeight(id, h) {
        const bld = this.buildings.find(b => b.properties.id === id);
        if (!bld) return;
        bld.properties.height = parseInt(h, 10);
        this._sync();
        this._reapplyRampIfActive();
    },

    updateColor(id, color) {
        const bld = this.buildings.find(b => b.properties.id === id);
        if (!bld) return;
        bld.properties.color = color;
        bld.properties.originalColor = color;
        this._sync();
    },

    // ── Herramientas Perfil Topográfico ────────────────────────────────
    startProfileDraw(rasterId) {
        if (!this.map) return;
        this.profileActiveRasterId = rasterId;
        this.profileMode = true;
        this.profilePoints = [];
        this.profileData = [];
        this._clearProfileVisuals();
        this.map.getCanvas().style.cursor = 'crosshair';
        notifyGeodesToast('📏 Perfil: Haz click para puntos, Doble-click para finalizar.');
        this._sync();
    },

    cancelProfileDraw() {
        this.profileMode = false;
        this.profilePoints = [];
        this.profileActiveRasterId = null;
        this._clearProfileVisuals();
        if (this.map) this.map.getCanvas().style.cursor = '';
        this._sync();
    },

    _clearProfileVisuals() {
        if (this.profileMarkers) this.profileMarkers.forEach(m => m.remove());
        this.profileMarkers = [];
        if (this.map && this.map.getSource('profile-src')) {
            this.map.getSource('profile-src').setData({ type: 'FeatureCollection', features: [] });
        }
    },

    _updateProfileLine() {
        if (!this.map || this.profilePoints.length < 1) return;
        const features = [];
        if (this.profilePoints.length >= 2) {
            features.push({
                type: 'Feature',
                geometry: { type: 'LineString', coordinates: this.profilePoints }
            });
        }
        this.profilePoints.forEach(p => {
            features.push({
                type: 'Feature',
                geometry: { type: 'Point', coordinates: p }
            });
        });
        this.map.getSource('profile-src').setData({ type: 'FeatureCollection', features });
    },

    async generateProfile() {
        const rasterId = this.profileActiveRasterId;
        const r = this.rasters.find(x => x.id === rasterId);
        if (!r || this.profilePoints.length < 2) return;

        notifyGeodesToast('⏳ Calculando perfil topográfico...');

        try {
            const line = turf.lineString(this.profilePoints);
            const length = turf.length(line, { units: 'meters' });
            const sampleCount = 50;
            const step = length / sampleCount;

            const samples = [];
            for (let i = 0; i <= sampleCount; i++) {
                const dist = i * step;
                const pt = turf.along(line, dist, { units: 'meters' });
                const [lon, lat] = pt.geometry.coordinates;
                const ele = this._sampleRasterAt(r, lon, lat);
                samples.push({
                    distance: Math.round(dist),
                    elevation: ele !== null ? parseFloat(ele.toFixed(2)) : null
                });
            }

            this.profileData = samples;
            this._sync();
            notifyGeodesToast('✅ Perfil generado con éxito.');
        } catch (err) {
            console.error('[3D] Profile error:', err);
            notifyGeodesToast('❌ Error al generar el perfil.');
        }
    },

    _sampleRasterAt(r, lon, lat) {
        const georaster = r.georaster;
        const noData = georaster.noDataValue;
        let rx = -1, ry = -1;

        if (window.proj4 && r.epsg && r.epsg !== 4326) {
            try {
                const source = `EPSG:${r.epsg}`;
                const projPoint = window.proj4('EPSG:4326', source, [lon, lat]);
                rx = Math.floor(((projPoint[0] - r.georaster.xmin) / (r.georaster.xmax - r.georaster.xmin)) * r.georaster.width);
                ry = Math.floor(((r.georaster.ymax - projPoint[1]) / (r.georaster.ymax - r.georaster.ymin)) * r.georaster.height);
            } catch (e) { }
        }

        if (rx === -1) {
            rx = Math.floor(((lon - georaster.xmin) / (georaster.xmax - georaster.xmin)) * georaster.width);
            ry = Math.floor(((georaster.ymax - lat) / (georaster.ymax - georaster.ymin)) * georaster.height);
        }

        if (rx >= 0 && rx < georaster.width && ry >= 0 && ry < georaster.height) {
            const val = georaster.values[0][ry][rx];
            return (val !== noData && val !== undefined) ? val : null;
        }
        return null;
    },

    applyRamp(rampKey) {
        if (!this.map) return;
        const stops = RAMPS[rampKey];
        this.activeRamp = rampKey;

        // ── 1. Colorear edificios personalizados ──────────────────────────
        if (this.buildings.length > 0) {
            const heights = this.buildings.map(b => b.properties.height);
            const minH = Math.min(...heights);
            const maxH = Math.max(...heights);
            const range = maxH - minH || 1;
            this.buildings.forEach(b => {
                const t = (b.properties.height - minH) / range;
                b.properties.color = rgbToHex(interpolateRamp(t, stops));
            });
        }

        // ── 2. Colorear edificios reales del mapa vectorial ───────────────
        // Construimos una expresión MapLibre `interpolate` basada en la altura del edificio.
        // Los edificios reales usan 'render_height' o 'height' como propiedad de altura.
        // Usamos pasos representativos de la rampa distribuidos entre 0m y 200m.
        try {
            const rampStops = stops;
            // Distribuimos los stops en el rango 0-200m
            const heightStops = rampStops.map((rgb, i) => {
                const h = Math.round((i / (rampStops.length - 1)) * 200);
                return [h, `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`];
            });
            // Construir expresión interpolate
            const interpolateExpr = ['interpolate', ['linear'],
                ['coalesce', ['get', 'render_height'], ['get', 'height'], 0],
                ...heightStops.flatMap(([h, c]) => [h, c])
            ];

            const customLayerId = this.LAYER_FILL || 'buildings-fill';
            const style = this.map.getStyle();
            if (style && style.layers) {
                style.layers.forEach(layer => {
                    if (layer.type === 'fill-extrusion') {
                        if (layer.id === customLayerId) {
                            // Para edificios personalizados — la expresión usa 'color' de la feature
                            // Ya se actualizaron las propiedades arriba, setData se llama en _sync()
                            return;
                        }
                        // Guardar color original antes de primera aplicación
                        if (!this._origBldColors) this._origBldColors = {};
                        if (!this._origBldColors[layer.id]) {
                            this._origBldColors[layer.id] = this.map.getPaintProperty(layer.id, 'fill-extrusion-color');
                        }
                        this.map.setPaintProperty(layer.id, 'fill-extrusion-color', interpolateExpr);
                    }
                });
            }
        } catch (err) {
            console.warn('[3D] applyRamp city buildings error:', err);
        }

        this._sync();
        notifyGeodesToast(`🎨 Rampa "${RAMP_LABELS[rampKey]}" aplicada a todos los edificios.`);
    },

    resetColors() {
        this.activeRamp = null;

        // Restaurar edificios personalizados
        this.buildings.forEach(b => { b.properties.color = b.properties.originalColor || '#3b82f6'; });

        // Restaurar colores originales de edificios reales del mapa
        try {
            if (this._origBldColors && this.map) {
                Object.entries(this._origBldColors).forEach(([layerId, origColor]) => {
                    if (this.map.getLayer(layerId) && origColor !== undefined) {
                        this.map.setPaintProperty(layerId, 'fill-extrusion-color', origColor);
                    }
                });
                this._origBldColors = {};
            }
        } catch (err) {
            console.warn('[3D] resetColors city buildings error:', err);
        }

        this._sync();
        notifyGeodesToast('↩️ Colores originales restaurados.');
    },

    _reapplyRampIfActive() {
        if (this.activeRamp) this.applyRamp(this.activeRamp);
    },

    // ── Raster & Terrain ─────────────────────────────────────────────
    async addTiff(file) {
        if (!this.map || !file) return;
        notifyGeodesToast(`Procesando ${file.name}...`, 4000);

        try {
            const arrayBuffer = await file.arrayBuffer();
            const parser = [window.parseGeoraster, window.georaster].find(c => typeof c === 'function');
            if (!parser) throw new Error('No se encontró el parser GeoRaster.');

            const georaster = await parser(arrayBuffer);
            const epsg = this._parseEPSG(georaster.projection);
            if (epsg && epsg !== 4326 && epsg !== 3857) await this._fetchProjDef(epsg);

            const id = 'raster-' + Date.now();
            const sourceId = id + '-src';
            const layerId = id + '-layer';

            // 1. Transformar esquinas a WGS84 para MapLibre
            const rawCorners = [
                this._toWgs84([georaster.xmin, georaster.ymax], epsg, georaster.projection), // NW
                this._toWgs84([georaster.xmax, georaster.ymax], epsg, georaster.projection), // NE
                this._toWgs84([georaster.xmax, georaster.ymin], epsg, georaster.projection), // SE
                this._toWgs84([georaster.xmin, georaster.ymin], epsg, georaster.projection)  // SW
            ];

            if (rawCorners.some(c => c === null)) {
                throw new Error("El sistema de coordenadas del TIFF no es compatible o no pudo ser transformado a WGS84.");
            }
            const corners = rawCorners;

            // 2. Pintado Robusto (Single Band / RGB)
            const canvas = document.createElement('canvas');
            const maxRes = 2048;
            canvas.width = Math.min(georaster.width, maxRes);
            canvas.height = Math.min(georaster.height, maxRes);
            const ctx = canvas.getContext('2d');
            const imgData = ctx.createImageData(canvas.width, canvas.height);

            const bandCount = georaster.numberOfRasters;
            const values = georaster.values;
            const noData = georaster.noDataValue;

            for (let y = 0; y < canvas.height; y++) {
                for (let x = 0; x < canvas.width; x++) {
                    const gx = Math.floor(x * georaster.width / canvas.width);
                    const gy = Math.floor(y * georaster.height / canvas.height);
                    const idx = (y * canvas.width + x) * 4;

                    if (values[0][gy][gx] === noData) {
                        imgData.data[idx + 3] = 0;
                        continue;
                    }

                    if (bandCount >= 3) {
                        // Modo RGB
                        imgData.data[idx] = this._normalize(values[0][gy][gx], georaster.mins[0], georaster.maxs[0]);
                        imgData.data[idx + 1] = this._normalize(values[1][gy][gx], georaster.mins[1], georaster.maxs[1]);
                        imgData.data[idx + 2] = this._normalize(values[2][gy][gx], georaster.mins[2], georaster.maxs[2]);
                        imgData.data[idx + 3] = 255;
                    } else {
                        // Modo Grayscale / DEM
                        const v = this._normalize(values[0][gy][gx], georaster.mins[0], georaster.maxs[0]);
                        imgData.data[idx] = v;
                        imgData.data[idx + 1] = v;
                        imgData.data[idx + 2] = v;
                        imgData.data[idx + 3] = 255;

                        // Tinte especial para DEM (facilita percibir relieve)
                        if (georaster.maxs[0] > 100) {
                            imgData.data[idx + 1] = Math.min(255, v + 20);
                            imgData.data[idx + 2] = Math.min(255, v + 40);
                        }
                    }
                }
            }
            ctx.putImageData(imgData, 0, 0);

            this.map.addSource(sourceId, {
                type: 'image',
                url: canvas.toDataURL(),
                coordinates: corners
            });
            this.map.addLayer({
                id: layerId,
                type: 'raster',
                source: sourceId,
                paint: { 'raster-opacity': 0.85, 'raster-fade-duration': 0 }
            });

            // 3. Cálcular la Bounding Box real y perfecta (Evita recortes en 3D)
            const lats = corners.map(c => c[1]);
            const lngs = corners.map(c => c[0]);
            const minLng = Math.min(...lngs);
            const maxLng = Math.max(...lngs);
            const minLat = Math.min(...lats);
            const maxLat = Math.max(...lats);

            const newRaster = {
                id, name: file.name, georaster, sourceId, layerId,
                boundsWgs84: [[minLng, minLat], [maxLng, maxLat]], // [sw, ne] absolutos
                visible: true,
                epsg: epsg,
                projection: georaster.projection,
                corners: corners
            };
            this.rasters.push(newRaster);

            // Centrar
            this.map.fitBounds([[minLng, minLat], [maxLng, maxLat]], { padding: 40 });

            this._sync();
            notifyGeodesToast(`Tiff cargado: ${file.name} (${epsg || '4326'})`);
        } catch (err) {
            console.error('Error addTiff:', err);
            notifyGeodesToast('Error al procesar TIFF. Soporte: WGS84/UTM/Projected.');
        }
    },

    _normalize(val, min, max) {
        const range = max - min || 1;
        return Math.max(0, Math.min(255, Math.round(((val - min) / range) * 255)));
    },

    toggleRasterVisible(id) {
        const r = this.rasters.find(x => x.id === id);
        if (!r || !this.map) return;
        r.visible = !r.visible;
        if (this.map.getLayer(r.layerId)) {
            this.map.setLayoutProperty(r.layerId, 'visibility', r.visible ? 'visible' : 'none');
        }
        if (r.contoursLayerId && this.map.getLayer(r.contoursLayerId)) {
            this.map.setLayoutProperty(r.contoursLayerId, 'visibility', r.visible ? 'visible' : 'none');
        }
        this._sync();
    },

    removeRaster(id) {
        const r = this.rasters.find(x => x.id === id);
        if (!r || !this.map) return;
        if (this.map.getLayer(r.layerId)) this.map.removeLayer(r.layerId);
        if (this.map.getSource(r.sourceId)) this.map.removeSource(r.sourceId);
        if (r.contoursLayerId) {
            if (this.map.getLayer(r.contoursLayerId)) this.map.removeLayer(r.contoursLayerId);
            if (this.map.getSource(r.contoursLayerId)) this.map.removeSource(r.contoursLayerId);
        }
        this.rasters = this.rasters.filter(x => x.id !== id);
        this._sync();
    },

    async calculateContours(rasterId, interval = null) {
        const r = this.rasters.find(x => x.id === rasterId);
        if (!r || !window.turf || r.isProcessingContours) return;

        const activeInterval = interval || r.contourInterval || this.contourInterval || 10;
        r.isProcessingContours = true;
        this._sync();
        notifyGeodesToast(`Procesando curvas (${activeInterval}m)...`, 4000);

        try {
            const georaster = r.georaster;
            const values = georaster.values[0];
            const noData = georaster.noDataValue;

            // Optimización: Reducimos la cuadrícula para evitar sobrecarga
            const targetSize = 70;
            const stepX = Math.max(1, Math.floor(georaster.width / targetSize));
            const stepY = Math.max(1, Math.floor(georaster.height / targetSize));

            const points = [];

            // Procesamiento asíncrono en fragmentos (chunks)
            const processRowChunk = async (startY) => {
                const endY = Math.min(startY + 8, georaster.height);
                for (let y = startY; y < endY; y += stepY) {
                    for (let x = 0; x < georaster.width; x += stepX) {
                        const val = values[y][x];
                        if (val !== noData && val !== undefined && val > -9999) {
                            const lng = georaster.xmin + (x / georaster.width) * (georaster.xmax - georaster.xmin);
                            const lat = georaster.ymax - (y / georaster.height) * (georaster.ymax - georaster.ymin);
                            points.push(turf.point([lng, lat], { elevation: val }));
                        }
                    }
                }
                if (endY < georaster.height) {
                    await new Promise(res => setTimeout(res, 0)); // Ceder el hilo a la UI
                    return processRowChunk(endY);
                }
            };

            await processRowChunk(0);

            if (points.length < 10) {
                throw new Error("Pocos datos de elevación detectados.");
            }

            const minH = georaster.mins[0], maxH = georaster.maxs[0];
            const breaks = [];
            for (let b = Math.ceil(minH / activeInterval) * activeInterval; b <= maxH; b += activeInterval) {
                breaks.push(b);
            }

            if (breaks.length > 80) {
                throw new Error(`Demasiados niveles (${breaks.length}). Aumenta el intervalo.`);
            }

            // Cálculo final asíncrono para MapLibre
            setTimeout(() => {
                try {
                    const grid = turf.featureCollection(points);
                    const isolines = turf.isolines(grid, breaks, { zProperty: 'elevation' });

                    const contoursId = rasterId + '-contours';
                    if (this.map.getLayer(contoursId)) this.map.removeLayer(contoursId);
                    if (this.map.getSource(contoursId)) this.map.removeSource(contoursId);

                    this.map.addSource(contoursId, { type: 'geojson', data: isolines });
                    this.map.addLayer({
                        id: contoursId,
                        type: 'line',
                        source: contoursId,
                        paint: {
                            'line-color': '#f59e0b',
                            'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1, 16, 2],
                            'line-opacity': 0.65
                        }
                    });

                    r.contoursLayerId = contoursId;
                    r.currentInterval = activeInterval;
                    r.isProcessingContours = false;
                    this._sync();
                    notifyGeodesToast(`✅ Curvas generadas.`);
                } catch (e) {
                    console.error("Async contour error:", e);
                    r.isProcessingContours = false;
                    this._sync();
                }
            }, 50);

        } catch (err) {
            console.warn('Contour optimization error:', err.message);
            notifyGeodesToast(`⚠️ ${err.message}`);
            r.isProcessingContours = false;
            this._sync();
        }
    },

    applyContourRamp(rasterId, rampKey) {
        const r = this.rasters.find(x => x.id === rasterId);
        if (!r || !r.contoursLayerId || !this.map) return;

        const georaster = r.georaster;
        const minH = georaster.mins[0];
        const maxH = georaster.maxs[0];
        const stops = RAMPS[rampKey];
        if (!stops) return;

        const heightStops = stops.map((rgb, i) => {
            const h = minH + (i / (stops.length - 1)) * (maxH - minH);
            return [h, `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`];
        });

        const interpolateExpr = [
            'interpolate', ['linear'], ['get', 'elevation'],
            ...heightStops.flatMap(([h, c]) => [h, c])
        ];

        this.map.setPaintProperty(r.contoursLayerId, 'line-color', interpolateExpr);
        r.activeContourRamp = rampKey;
        this._sync();
        notifyGeodesToast(`🎨 Simbología "${RAMP_LABELS[rampKey]}" aplicada a curvas.`);
    },

    resetContourColors(rasterId) {
        const r = this.rasters.find(x => x.id === rasterId);
        if (!r || !r.contoursLayerId || !this.map) return;

        this.map.setPaintProperty(r.contoursLayerId, 'line-color', '#f59e0b');
        r.activeContourRamp = null;
        this._sync();
        notifyGeodesToast('↩️ Color original de curvas restaurado.');
    },

    applyRasterRamp(rasterId, rampKey) {
        const r = this.rasters.find(x => x.id === rasterId);
        if (!r || !this.map) return;
        r.activeRasterRamp = rampKey;

        const georaster = r.georaster;
        const canvas = document.createElement('canvas');
        canvas.width = Math.min(georaster.width, 2048);
        canvas.height = Math.min(georaster.height, 2048);
        const ctx = canvas.getContext('2d');
        const imgData = ctx.createImageData(canvas.width, canvas.height);
        const stops = RAMPS[rampKey];
        const min = georaster.mins[0], max = georaster.maxs[0], noData = georaster.noDataValue;

        for (let y = 0; y < canvas.height; y++) {
            for (let x = 0; x < canvas.width; x++) {
                const gx = Math.floor(x * georaster.width / canvas.width);
                const gy = Math.floor(y * georaster.height / canvas.height);
                const val = georaster.values[0][gy][gx];
                const idx = (y * canvas.width + x) * 4;
                if (val === noData || val === undefined) { imgData.data[idx + 3] = 0; continue; }
                const t = (val - min) / (max - min || 1);
                const n = stops.length - 1;
                const sIdx = Math.min(Math.floor(t * n), n - 1);
                const frac = t * n - sIdx;
                const a = stops[sIdx], b = stops[sIdx + 1];
                imgData.data[idx] = Math.round(a[0] + (b[0] - a[0]) * frac);
                imgData.data[idx + 1] = Math.round(a[1] + (b[1] - a[1]) * frac);
                imgData.data[idx + 2] = Math.round(a[2] + (b[2] - a[2]) * frac);
                imgData.data[idx + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);
        const source = this.map.getSource(r.sourceId);
        if (source) source.updateImage({ url: canvas.toDataURL(), coordinates: r.corners });
        this._sync();
        notifyGeodesToast(`🎨 Rampa aplicada al DEM.`);
    },

    resetRasterSymbology(rasterId) {
        const r = this.rasters.find(x => x.id === rasterId);
        if (!r || !this.map) return;
        r.activeRasterRamp = null;
        const georaster = r.georaster;
        const canvas = document.createElement('canvas');
        canvas.width = Math.min(georaster.width, 1024);
        canvas.height = Math.min(georaster.height, 1024);
        const ctx = canvas.getContext('2d');
        const imgData = ctx.createImageData(canvas.width, canvas.height);
        for (let y = 0; y < canvas.height; y++) {
            for (let x = 0; x < canvas.width; x++) {
                const gx = Math.floor(x * georaster.width / canvas.width);
                const gy = Math.floor(y * georaster.height / canvas.height);
                const val = georaster.values[0][gy][gx];
                const idx = (y * canvas.width + x) * 4;
                if (val === georaster.noDataValue) { imgData.data[idx + 3] = 0; continue; }
                const v = this._normalize(val, georaster.mins[0], georaster.maxs[0]);
                imgData.data[idx] = v; imgData.data[idx + 1] = v; imgData.data[idx + 2] = v; imgData.data[idx + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);
        const source = this.map.getSource(r.sourceId);
        if (source) source.updateImage({ url: canvas.toDataURL(), coordinates: r.corners });
        this._sync();
    },

    toggleTerrain() {
        if (!this.map) return;
        const sourceId = 'mapbox-dem';
        const isLoaded = this.map.getSource(sourceId);

        if (this.terrainLocalId) {
            this.setRasterAsTerrain(null); // Desactivar dem local si estuviese
        }

        if (this.map.getSource('local-dem-source')) {
            if (this.map.getTerrain()) this.map.setTerrain(null);
            this.map.removeSource('local-dem-source');
        }

        if (!isLoaded) {
            this.map.addSource(sourceId, {
                'type': 'raster-dem',
                'tiles': ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
                'tileSize': 256,
                'encoding': 'terrarium',
                'maxzoom': 14
            });
            this.map.setTerrain({ 'source': sourceId, 'exaggeration': this.terrainExaggeration });
            this.terrainActive = true;
            this.terrainLocalId = null;
            notifyGeodesToast('Terreno Mundial Activado');
        } else {
            this.map.setTerrain(null);
            this.map.removeSource(sourceId);
            this.terrainActive = false;
            notifyGeodesToast('Terreno Desactivado');
        }
        this._sync();
    },

    setRasterAsTerrain(rasterId) {
        if (!this.map) return;
        this.terrainLocalId = rasterId;

        // Quitar terrenos anteriores porsiacaso
        if (this.map.getTerrain()) this.map.setTerrain(null);
        if (this.map.getSource('mapbox-dem')) this.map.removeSource('mapbox-dem');
        if (this.map.getSource('local-dem-source')) this.map.removeSource('local-dem-source');

        if (rasterId) {
            const r = this.rasters.find(x => x.id === rasterId);
            if (!r) return;

            this.map.addSource('local-dem-source', {
                type: 'raster-dem',
                tiles: [`local-dem://${rasterId}/{z}/{x}/{y}`],
                tileSize: 256,
                maxzoom: 18,
                bounds: [r.boundsWgs84[0][0], r.boundsWgs84[0][1], r.boundsWgs84[1][0], r.boundsWgs84[1][1]]
            });
            this.map.setTerrain({ 'source': 'local-dem-source', 'exaggeration': this.terrainExaggeration });
            this.terrainActive = true;
            notifyGeodesToast('🏔️ Altura aplicada al DEM en 3D!');
        } else {
            this.terrainActive = false;
            notifyGeodesToast('Terreno local desactivado');
        }
        this._sync();
    },

    setTerrainExaggeration(val) {
        this.terrainExaggeration = parseFloat(val);
        if (this.map && this.terrainActive) {
            const src = this.terrainLocalId ? 'local-dem-source' : 'mapbox-dem';
            this.map.setTerrain({ 'source': src, 'exaggeration': this.terrainExaggeration });
        }
        this._sync();
    }
};

// ========================================================================
// COMPONENTE: VISOR 3D SIDEBAR
// ========================================================================
function Visor3DSidebar({ onClose, isLightTheme }) {
    const [state, setState] = useState({
        buildings: [], selectedId: null, drawMode: false, bldVisible: true, is3d: false, activeRamp: null,
        profileMode: false, profileData: [], profileActiveRasterId: null
    });
    const [newH, setNewH] = useState(30);
    const [buildColor, setBuildColor] = useState('#3b82f6');

    useEffect(() => {
        window._tempNewHeight = newH;
    }, [newH]);

    useEffect(() => {
        window._tempBuildingColor = buildColor;
    }, [buildColor]);

    useEffect(() => {
        const handleSync = (e) => setState(prev => ({ ...prev, ...e.detail }));
        window.addEventListener('vis3d-sync', handleSync);
        // Force sync on mount
        if (window.Visor3dEngine && window.Visor3dEngine.map) window.Visor3dEngine._sync();
        return () => window.removeEventListener('vis3d-sync', handleSync);
    }, []);

    const selectedBld = state.buildings.find(b => b.properties.id === state.selectedId);

    const themeText = isLightTheme ? "text-slate-800" : "text-white";
    const themeSubText = isLightTheme ? "text-slate-500" : "text-slate-400";
    const themeCard = isLightTheme ? "bg-white border-slate-200 shadow-sm" : "bg-slate-900/40 border-slate-800";
    const themeInnerCard = isLightTheme ? "bg-slate-50 border-slate-200" : "bg-slate-950/50 border-slate-800/50";

    return (
        <div className="animate-in slide-in-from-left-4 h-full flex flex-col pb-10">
            <div className="flex flex-col gap-1 mb-4 p-2">
                <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-gradient-to-tr from-cyan-600 to-blue-600 rounded-xl flex items-center justify-center shadow-2xl shadow-cyan-500/20 rotate-3">
                        <i className="bi bi-box text-2xl text-white"></i>
                    </div>
                    <div>
                        <h2 className="font-black text-[10px] uppercase tracking-[0.4em] text-cyan-400">GeoDesigner PRO</h2>
                        <h3 className={`font-bold text-xl tracking-tight ${themeText}`}>Visor 3D</h3>
                    </div>
                </div>
            </div>

            <div className="space-y-4 flex-1 overflow-y-auto pr-2 custom-scrollbar">

                {/* ── Sección: Modo 3D ────────────────────────── */}
                <div className={`${themeCard} rounded-xl p-3`}>
                    <h4 className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                        <i className="bi bi-badge-3d-fill text-cyan-500"></i> Visualización 3D
                    </h4>
                    <div className={`flex items-center justify-between p-2 ${themeInnerCard} rounded-lg border mb-2`}>
                        <span className={`text-[11px] font-bold ${isLightTheme ? 'text-slate-600' : 'text-slate-300'}`}>Modo 3D (Pitch)</span>
                        <div className={`relative w-10 h-5 rounded-full cursor-pointer transition-colors ${state.is3d ? 'bg-cyan-500' : 'bg-slate-700'}`} onClick={() => window.Visor3dEngine.toggle3d()}>
                            <div className={`absolute top-1 left-1 w-3 h-3 bg-white rounded-full transition-transform ${state.is3d ? 'translate-x-5' : ''}`}></div>
                        </div>
                    </div>
                    <div className={`flex items-center justify-between p-2 ${themeInnerCard} rounded-lg border mb-2`}>
                        <div className="flex items-center gap-2">
                            <i className="bi bi-pin-angle-fill text-amber-400"></i>
                            <span className={`text-[11px] font-bold ${isLightTheme ? 'text-slate-600' : 'text-slate-300'}`}>Mantener 3D Fijo</span>
                        </div>
                        <div className={`relative w-10 h-5 rounded-full cursor-pointer transition-colors ${window.geodesPersistent3D ? 'bg-amber-500' : 'bg-slate-700'}`} onClick={() => {
                            window.dispatchEvent(new CustomEvent('geodes:toggle3dPersistent', { detail: !window.geodesPersistent3D }));
                            setState(s => ({ ...s, _forceRender: Math.random() }));
                        }}>
                            <div className={`absolute top-1 left-1 w-3 h-3 bg-white rounded-full transition-transform ${window.geodesPersistent3D ? 'translate-x-5' : ''}`}></div>
                        </div>
                    </div>
                    <div className={`flex items-center justify-between p-2 ${themeInnerCard} rounded-lg border`}>
                        <div className="flex items-center gap-2">
                            <i className="bi bi-building text-blue-400"></i>
                            <span className={`text-[11px] font-bold ${isLightTheme ? 'text-slate-600' : 'text-slate-300'}`}>Mostrar Alturas 3D</span>
                        </div>
                        <div className={`relative w-10 h-5 rounded-full cursor-pointer transition-colors ${state.bldVisible ? 'bg-blue-500' : 'bg-slate-700'}`} onClick={() => window.Visor3dEngine.toggleBuildings()}>
                            <div className={`absolute top-1 left-1 w-3 h-3 bg-white rounded-full transition-transform ${state.bldVisible ? 'translate-x-5' : ''}`}></div>
                        </div>
                    </div>
                </div>

                {/* ── Sección: Herramientas Dibujo ────────────────────────── */}
                <div className={`${themeCard} rounded-xl p-3`}>
                    <h4 className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                        <i className="bi bi-pencil-square text-amber-500"></i> Crear Edificio
                    </h4>
                    <div className="flex gap-2 mb-3">
                        <button
                            className={`flex-1 flex gap-2 justify-center items-center py-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all border ${state.drawMode ? 'bg-amber-600/20 border-amber-500 text-amber-500' : 'bg-blue-600/20 border-blue-500 text-blue-400 hover:bg-blue-600/40 text-white'}`}
                            onClick={() => window.Visor3dEngine.startDraw()}
                        >
                            <i className="bi bi-vector-pen"></i> {state.drawMode ? 'Dibujando...' : 'Dibujar'}
                        </button>
                        <button
                            className="px-3 py-2 rounded-lg text-[10px] font-black uppercase tracking-wider bg-slate-800 border border-slate-700 text-slate-400 hover:text-white disabled:opacity-30 transition-all"
                            disabled={!state.drawMode}
                            onClick={() => window.Visor3dEngine.cancelDraw()}
                        >
                            <i className="bi bi-x-lg"></i>
                        </button>
                    </div>
                    <div className="flex flex-col gap-2">
                        <div className="flex justify-between items-center text-[9px] text-slate-400 font-bold uppercase tracking-widest">
                            <span>Altura inicial</span>
                            <span className="text-amber-400 font-black">{newH} m</span>
                        </div>
                        <input type="range" min="5" max="300" value={newH} onChange={e => setNewH(e.target.value)} className="w-full accent-amber-500" />
                        <div className="flex items-center justify-between mt-1">
                            <span className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">Color inicial</span>
                            <div className="flex items-center gap-2">
                                <div className="w-5 h-5 rounded-full border border-white/20" style={{ backgroundColor: buildColor }}></div>
                                <input type="color" value={buildColor} onChange={e => setBuildColor(e.target.value)} className="w-8 h-6 rounded cursor-pointer bg-transparent border-none" />
                            </div>
                        </div>
                    </div>
                </div>

                {/* ── Sección: Edificios y Editor ────────────────────────── */}
                <div className={`${themeCard} rounded-xl p-3`}>
                    <div className="flex justify-between items-center mb-3">
                        <h4 className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-2">
                            <i className="bi bi-buildings-fill text-purple-500"></i> Edificios ({state.buildings.length})
                        </h4>
                        {state.selectedId && (
                            <button className="text-[9px] font-black text-slate-400 hover:text-white transition-colors" onClick={() => window.Visor3dEngine.selectBuilding(null)}>Deseleccionar</button>
                        )}
                    </div>

                    <div className="space-y-1 max-h-32 overflow-y-auto mb-3">
                        {state.buildings.length === 0 && <p className="text-[9px] text-slate-600 italic text-center py-2">Sin edificios. Dibuja un polígono.</p>}
                        {state.buildings.map(b => (
                            <div key={b.properties.id} onClick={() => window.Visor3dEngine.selectBuilding(b.properties.id)} className={`flex items-center justify-between p-2 rounded-lg cursor-pointer border transition-colors ${state.selectedId === b.properties.id ? 'bg-blue-600/20 border-blue-500' : `${themeInnerCard} hover:border-slate-700`}`}>
                                <div className="flex items-center gap-2">
                                    <div className="w-2.5 h-2.5 rounded-full border border-white/20" style={{ backgroundColor: b.properties.color }}></div>
                                    <span className={`text-[10px] font-bold ${isLightTheme ? 'text-slate-700' : 'text-slate-300'}`}>#{b.properties.id.slice(-5)}</span>
                                </div>
                                <span className="text-[9px] font-black text-slate-500">{b.properties.height}m</span>
                            </div>
                        ))}
                    </div>

                    {selectedBld && (
                        <div className="bg-blue-900/10 border border-blue-500/30 rounded-lg p-3 mt-2 slide-in-from-top-2 animate-in">
                            <p className="text-[9px] font-black text-blue-400 uppercase tracking-widest mb-3">✏️ Editando: {selectedBld.properties.id.slice(-5)}</p>

                            <div className="flex justify-between items-center text-[9px] text-slate-400 font-bold uppercase tracking-widest">
                                <span>Altura</span>
                                <span className={isLightTheme ? 'text-slate-800 font-bold' : 'text-white'}>{selectedBld.properties.height} m</span>
                            </div>
                            <input type="range" min="1" max="500" value={selectedBld.properties.height} onChange={e => window.Visor3dEngine.updateHeight(state.selectedId, e.target.value)} className="w-full accent-blue-500 my-2" />

                            <div className="flex items-center justify-between mt-3">
                                <span className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">Color</span>
                                <input type="color" value={selectedBld.properties.color} onChange={e => window.Visor3dEngine.updateColor(state.selectedId, e.target.value)} className="w-8 h-8 rounded border-none bg-transparent cursor-pointer" />
                            </div>

                            <button onClick={() => window.Visor3dEngine.deleteSelected()} className="w-full mt-3 py-1.5 rounded-md bg-red-900/20 text-red-500 border border-red-500/20 hover:bg-red-500/20 transition-colors text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-2">
                                <i className="bi bi-trash3-fill"></i> Eliminar
                            </button>
                        </div>
                    )}
                </div>

                {/* ── Sección: Análisis Raster y Terreno ────────────────── */}
                <div className={`${themeCard} rounded-xl p-3`}>
                    <h4 className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                        <i className="bi bi-layers-half text-cyan-500"></i> Análisis Raster & DEM
                    </h4>

                    <div className="flex gap-2 mb-3">
                        <label className="flex-1 flex gap-2 justify-center items-center py-2 rounded-lg text-[10px] font-black uppercase tracking-wider bg-cyan-600/20 border border-cyan-500 text-cyan-400 hover:bg-cyan-600/40 hover:text-white cursor-pointer transition-all">
                            <i className="bi bi-file-earmark-arrow-up"></i> Recibir TIFF
                            <input
                                type="file"
                                accept=".tif,.tiff"
                                className="hidden"
                                onChange={(e) => {
                                    if (e.target.files?.[0]) window.Visor3dEngine.addTiff(e.target.files[0]);
                                    e.target.value = '';
                                }}
                            />
                        </label>
                    </div>

                    <div className="space-y-2">
                        {state.rasters?.length === 0 && (
                            <p className="text-[9px] text-slate-600 italic text-center py-2">Sin archivos TIFF cargados.</p>
                        )}
                        {state.rasters?.map(r => (
                            <div key={r.id} className={`${themeInnerCard} rounded-lg p-2 border`}>
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2 overflow-hidden mr-2">
                                        <i className={`bi ${r.visible ? 'bi-eye-fill text-cyan-400' : 'bi-eye-slash text-slate-600'}`} onClick={() => window.Visor3dEngine.toggleRasterVisible(r.id)}></i>
                                        <span className="text-[10px] font-bold text-slate-300 truncate">{r.name}</span>
                                    </div>
                                    <i className="bi bi-trash text-red-500 hover:text-red-400 cursor-pointer" onClick={() => window.Visor3dEngine.removeRaster(r.id)}></i>
                                </div>
                                <div className="flex flex-col gap-2 mt-2 pt-2 border-t border-slate-800/30">
                                    <div className="flex justify-between items-center px-1">
                                        <div className="flex flex-col">
                                            <span className="text-[7px] font-black text-slate-500 uppercase tracking-tighter">Intervalo</span>
                                            <span className="text-[9px] font-bold text-amber-500">{(r.tempInterval || r.currentInterval || 10)}m</span>
                                        </div>
                                        <input
                                            type="range"
                                            min="1" max="100" step="1"
                                            defaultValue={r.currentInterval || 10}
                                            onChange={(e) => {
                                                r.tempInterval = parseInt(e.target.value);
                                                window.Visor3dEngine._sync();
                                            }}
                                            className="w-24 h-1 accent-amber-500 bg-slate-800 rounded-lg appearance-none cursor-pointer"
                                        />
                                    </div>
                                    <div className="flex gap-2">
                                        <button
                                            onClick={() => window.Visor3dEngine.setRasterAsTerrain(window.Visor3dEngine.terrainLocalId === r.id ? null : r.id)}
                                            className={`flex-1 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all border ${window.Visor3dEngine.terrainLocalId === r.id ? 'bg-emerald-600/20 text-emerald-400 border-emerald-500 shadow-lg shadow-emerald-500/10' : `${isLightTheme ? 'bg-slate-100' : 'bg-slate-900'} hover:bg-slate-800 text-slate-400 border-slate-700 hover:text-white`}`}
                                        >
                                            <i className="bi bi-mountain mr-1"></i> Altura 3D
                                        </button>
                                        <button
                                            onClick={() => {
                                                window.Visor3dEngine.calculateContours(r.id, r.tempInterval || r.currentInterval || 10);
                                                delete r.tempInterval;
                                            }}
                                            className={`flex-1 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all border ${r.contoursLayerId ? 'bg-amber-600/10 border-amber-500/40 text-amber-500 hover:bg-amber-600/20' : `${isLightTheme ? 'bg-slate-100' : 'bg-slate-900'} border-slate-700 text-slate-500 hover:border-amber-500/50 hover:text-amber-500`}`}
                                        >
                                            <i className="bi bi-graph-up-arrow mr-1"></i>
                                            {r.contoursLayerId ? 'Actualizar' : 'Generar Curvas'}
                                        </button>
                                    </div>

                                    {/* Sub-sección: Simbología de Curvas (Solo si existen) */}
                                    {r.contoursLayerId && (
                                        <div className="mt-3 pt-2 border-t border-slate-800/20 animate-in fade-in slide-in-from-top-1">
                                            <div className="flex justify-between items-center mb-2 px-1">
                                                <span className="text-[7px] font-black text-slate-500 uppercase tracking-widest">Simbología Curvas</span>
                                                {r.activeContourRamp && (
                                                    <button
                                                        onClick={() => window.Visor3dEngine.resetContourColors(r.id)}
                                                        className="text-[7px] text-red-400 hover:text-red-300 font-bold uppercase"
                                                    >
                                                        Limpiar
                                                    </button>
                                                )}
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {Object.keys(RAMPS).map(key => (
                                                    <button
                                                        key={key}
                                                        onClick={() => window.Visor3dEngine.applyContourRamp(r.id, key)}
                                                        title={RAMP_LABELS[key]}
                                                        className={`w-5 h-5 rounded-full border transition-all hover:scale-110 ${r.activeContourRamp === key ? 'border-white scale-110 shadow-lg' : 'border-transparent opacity-60 hover:opacity-100'}`}
                                                        style={{ background: rampPreviewGradient(RAMPS[key]) }}
                                                    />
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                    <div className="mt-3 pt-2 border-t border-slate-800/20">
                                        <div className="flex justify-between items-center mb-2 px-1">
                                            <span className="text-[7px] font-black text-slate-500 uppercase tracking-widest">Simbología Raster</span>
                                            {r.activeRasterRamp && (
                                                <button onClick={() => window.Visor3dEngine.resetRasterSymbology(r.id)} className="text-[7px] text-red-300 hover:text-red-200 font-bold uppercase">Reset</button>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap gap-1.5 mb-3">
                                            {Object.keys(RAMPS).map(key => (
                                                <button
                                                    key={key}
                                                    onClick={() => window.Visor3dEngine.applyRasterRamp(r.id, key)}
                                                    className={`w-5 h-5 rounded-md border transition-all ${r.activeRasterRamp === key ? 'border-white scale-110 shadow-lg' : 'border-transparent opacity-60 hover:opacity-100'}`}
                                                    style={{ background: rampPreviewGradient(RAMPS[key]) }}
                                                />
                                            ))}
                                        </div>

                                        <button
                                            onClick={() => state.profileMode && state.profileActiveRasterId === r.id ? window.Visor3dEngine.cancelProfileDraw() : window.Visor3dEngine.startProfileDraw(r.id)}
                                            className={`w-full py-1.5 rounded-lg text-[9px] font-black uppercase transition-all border ${state.profileMode && state.profileActiveRasterId === r.id ? 'bg-amber-600/20 border-amber-500 text-amber-500 animate-pulse' : `${isLightTheme ? 'bg-slate-100 hover:bg-slate-200' : 'bg-slate-900 hover:bg-slate-800'} border-slate-700 text-slate-400 hover:text-white hover:border-slate-500`}`}
                                        >
                                            <i className="bi bi-rulers mr-2"></i>
                                            {state.profileMode && state.profileActiveRasterId === r.id ? 'Detener' : 'Perfil Topográfico'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* ── Sección: Resultado Perfil Topográfico ────────────────── */}
                {state.profileData && state.profileData.length > 0 && (
                    <div className={`${isLightTheme ? 'bg-white border-amber-500' : 'bg-slate-950/90 border-amber-500/40'} border rounded-xl p-3 animate-in slide-in-from-bottom-4 shadow-2xl space-y-3`}>
                        <div className="flex justify-between items-center">
                            <h4 className="text-[9px] font-black text-amber-500 uppercase tracking-widest flex items-center gap-2">
                                <i className="bi bi-activity"></i> Análisis de Elevación
                            </h4>
                            <button onClick={() => window.Visor3dEngine.cancelProfileDraw()} className={`w-5 h-5 flex items-center justify-center rounded-full ${isLightTheme ? 'bg-slate-100 border-slate-300 text-slate-400' : 'bg-slate-900 border-slate-800 text-slate-500'} hover:text-white transition-all`}>
                                <i className="bi bi-x-lg text-[9px]"></i>
                            </button>
                        </div>

                        <div className={`h-32 ${isLightTheme ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/80 border-slate-800'} rounded-lg border p-2 relative overflow-hidden`}>
                            {(() => {
                                const data = state.profileData.filter(d => d.elevation !== null);
                                if (data.length < 2) return <div className="h-full flex items-center justify-center text-[9px] text-slate-600">Procesando...</div>;

                                const elevs = data.map(d => d.elevation);
                                const minE = Math.min(...elevs);
                                const maxE = Math.max(...elevs);
                                const eRange = (maxE - minE) || 1;

                                const pts = data.map((d, i) => {
                                    const x = (i / (data.length - 1)) * 100;
                                    const y = 90 - ((d.elevation - minE) / eRange) * 80;
                                    return `${x},${y}`;
                                }).join(' ');

                                return (
                                    <svg viewBox="0 0 100 100" className="w-full h-full overflow-visible" preserveAspectRatio="none">
                                        <defs>
                                            <linearGradient id="pGrad" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.4" />
                                                <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                                            </linearGradient>
                                        </defs>
                                        <polygon points={`0,100 ${pts} 100,100`} fill="url(#pGrad)" />
                                        <polyline points={pts} fill="none" stroke="#f59e0b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                        <text x="0" y="10" className={`text-[4px] font-black ${isLightTheme ? 'fill-slate-400' : 'fill-slate-500'}`}>{maxE.toFixed(1)}m</text>
                                        <text x="0" y="98" className={`text-[4px] font-black ${isLightTheme ? 'fill-slate-400' : 'fill-slate-500'}`}>{minE.toFixed(1)}m</text>
                                    </svg>
                                );
                            })()}
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <div className={`${isLightTheme ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/60 border-slate-800/50'} p-2 rounded border`}>
                                <p className="text-[7px] font-black text-slate-500 uppercase tracking-tighter">Distancia</p>
                                <p className={`text-[11px] font-bold ${isLightTheme ? 'text-slate-800' : 'text-white'}`}>{state.profileData[state.profileData.length - 1]?.distance}m</p>
                            </div>
                            <div className={`${isLightTheme ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/60 border-slate-800/50'} p-2 rounded border`}>
                                <p className="text-[7px] font-black text-slate-500 uppercase tracking-tighter">Desnivel</p>
                                <p className={`text-[11px] font-bold ${isLightTheme ? 'text-slate-800' : 'text-white'}`}>{(Math.max(...state.profileData.map(d => d.elevation || 0)) - Math.min(...state.profileData.map(d => d.elevation || 1000000))).toFixed(1)}m</p>
                            </div>
                        </div>
                    </div>
                )}

                {/* ── Sección: Herramientas Terreno & Solar ────────────────── */}
                <div className={`${themeCard} rounded-xl p-3 space-y-4`}>
                    <div className="space-y-3">
                        <div className="flex flex-col gap-1.5">
                            <div className="flex justify-between items-center text-[9px] text-slate-400 font-black uppercase tracking-[0.2em]">
                                <span>🏔️ Exageración Terreno</span>
                                <span className="text-emerald-500 font-bold">{state.terrainExaggeration}x</span>
                            </div>
                            <input
                                type="range"
                                min="0" max="10" step="0.5"
                                value={state.terrainExaggeration || 1.5}
                                onChange={e => window.Visor3dEngine.setTerrainExaggeration(e.target.value)}
                                className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500 transition-all hover:bg-slate-700"
                            />
                        </div>

                        <button
                            className={`w-full flex items-center justify-center gap-2 py-2 rounded-xl text-[10px] font-black uppercase tracking-[0.1em] transition-all duration-300 border shadow-lg ${state.terrainActive ? 'bg-emerald-600/20 border-emerald-500 text-emerald-400 shadow-emerald-500/10' : `${isLightTheme ? 'bg-slate-100' : 'bg-slate-900'} border-slate-700 text-slate-400 hover:border-emerald-500/50 hover:text-emerald-500`}`}
                            onClick={() => window.Visor3dEngine.toggleTerrain()}
                        >
                            <i className={`bi ${state.terrainActive ? 'bi-mountain-fill' : 'bi-mountain'}`}></i>
                            {state.terrainActive ? 'Terrain (Active)' : 'Activar Terreno 3D'}
                        </button>
                    </div>

                    <div className="pt-3 border-t border-slate-800/50">
                        <div className="flex items-center justify-between mb-2">
                            <h4 className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-2">
                                <i className="bi bi-sun-fill text-amber-500"></i> Control Solar & Sombras
                            </h4>
                            <div className={`relative w-8 h-4 rounded-full cursor-pointer transition-colors ${state.sunEnabled ? 'bg-amber-500' : 'bg-slate-700'}`} onClick={() => window.Visor3dEngine.setSunEnabled(!state.sunEnabled)}>
                                <div className={`absolute top-0.5 left-0.5 w-3 h-3 bg-white rounded-full transition-transform ${state.sunEnabled ? 'translate-x-4' : ''}`}></div>
                            </div>
                        </div>

                        {state.sunEnabled && (
                            <div className={`${isLightTheme ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-800/60'} rounded-xl p-3 border animate-in zoom-in-95 duration-200`}>
                                <div className="flex justify-between items-center mb-4">
                                    <div className="flex flex-col">
                                        <div className="flex items-center gap-2">
                                            <span className={`text-[14px] font-black ${isLightTheme ? 'text-slate-800' : 'text-white'} leading-none`}>
                                                {Math.floor(state.sunTime).toString().padStart(2, '0')}:
                                                {Math.round((state.sunTime % 1) * 60).toString().padStart(2, '0')}
                                            </span>
                                            <button
                                                onClick={() => window.Visor3dEngine.syncWithMapTime()}
                                                title="Sincronizar con hora local de la zona"
                                                className="w-4 h-4 rounded-full bg-slate-800 border border-slate-700 text-amber-500 hover:bg-amber-500 hover:text-white transition-all flex items-center justify-center"
                                            >
                                                <i className="bi bi-clock-history text-[8px]"></i>
                                            </button>
                                        </div>
                                        <span className="text-[7px] text-slate-500 uppercase font-black tracking-widest">Hora Local Map</span>
                                    </div>
                                    <div className={`w-10 h-10 rounded-full border-2 ${isLightTheme ? 'border-slate-200 bg-white' : 'border-slate-800/50 bg-slate-900'} flex items-center justify-center relative overflow-hidden shadow-sm`}>
                                        <div className="absolute inset-0 bg-gradient-to-b from-amber-500/20 to-transparent" style={{ opacity: state.sunTime > 6 && state.sunTime < 18 ? 1 : 0 }}></div>
                                        <i className={`bi ${state.sunTime > 6 && state.sunTime < 18 ? 'bi-sun' : 'bi-moon-stars'} text-amber-400 text-xs`}></i>
                                    </div>
                                </div>

                                <div className="relative h-12 mb-2 mt-1">
                                    <svg viewBox="0 0 100 40" className="w-full h-full">
                                        <path d="M 5 35 A 45 45 0 0 1 95 35" fill="none" stroke={isLightTheme ? "rgba(0,0,0,0.05)" : "rgba(255,255,255,0.05)"} strokeWidth="2" strokeDasharray="2 2" />
                                        {(() => {
                                            const angle = ((state.sunTime - 6) / 12) * Math.PI;
                                            const cx = 50 - 45 * Math.cos(angle);
                                            const cy = 35 - 45 * Math.sin(angle);
                                            const showSun = state.sunTime >= 6 && state.sunTime <= 18;
                                            return showSun ? (
                                                <g transform={`translate(${cx}, ${cy})`}>
                                                    <circle r="4" fill="#fbbf24" className="animate-pulse" />
                                                    <circle r="7" fill="none" stroke="#fbbf24" strokeWidth="0.5" strokeDasharray="1 1" />
                                                </g>
                                            ) : (
                                                <g transform="translate(50, 45)">
                                                    <path d="M -4 0 A 4 4 0 1 1 4 0" fill="#94a3b8" />
                                                </g>
                                            );
                                        })()}
                                    </svg>
                                </div>

                                <div className="relative pt-2 pb-1">
                                    <input
                                        type="range"
                                        min="0" max="23.9" step="0.1"
                                        value={state.sunTime || 12}
                                        onChange={(e) => window.Visor3dEngine.updateSun(e.target.value)}
                                        className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
                                    />
                                    <div className="flex justify-between mt-2 px-1">
                                        <span className="text-[7px] font-black text-slate-400">00:00</span>
                                        <span className="text-[7px] font-black text-slate-500">12:00</span>
                                        <span className="text-[7px] font-black text-slate-400">23:59</span>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* ── Sección: Simbología Rampas ────────────────────────── */}
                <div className={`${themeCard} rounded-xl p-3`}>
                    <h4 className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                        <i className="bi bi-palette-fill text-green-500"></i> Simbología por Altura
                    </h4>

                    <div className="space-y-1 mb-3">
                        {Object.keys(RAMPS).map(key => (
                            <div key={key} onClick={() => window.Visor3dEngine.applyRamp(key)} className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer border transition-colors ${state.activeRamp === key ? 'bg-green-600/20 border-green-500 shadow-sm' : `${themeInnerCard} hover:border-slate-700`}`}>
                                <div className="w-16 h-3 rounded shadow-sm border border-white/10" style={{ background: rampPreviewGradient(RAMPS[key]) }}></div>
                                <span className={`text-[10px] font-bold ${isLightTheme ? 'text-slate-600' : 'text-slate-300'}`}>{RAMP_LABELS[key]}</span>
                            </div>
                        ))}
                    </div>

                    <button
                        disabled={!state.activeRamp}
                        onClick={() => window.Visor3dEngine.resetColors()}
                        className={`w-full py-2 rounded-md ${isLightTheme ? 'bg-slate-100 text-slate-500 border-slate-200' : 'bg-slate-800 text-slate-400 border-slate-700'} hover:bg-slate-700 hover:text-white disabled:opacity-30 transition-colors text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-2 border`}
                    >
                        <i className="bi bi-arrow-counterclockwise"></i> Restaurar Colores
                    </button>
                </div>
            </div>

            {/* Global Toast para MapLibre */}
            <div id="geodes-toast" className={`fixed bottom-8 left-1/2 -translate-x-1/2 ${isLightTheme ? 'bg-white text-slate-800 shadow-xl border-blue-200' : 'bg-slate-900 border-blue-500 text-white'} border overflow-hidden shadow-2xl text-[10px] font-black uppercase tracking-[0.2em] px-6 py-2 rounded-[24px] opacity-0 transition-opacity z-[9999] pointer-events-none`}></div>

            {state.drawMode && (
                <div className="fixed bottom-12 right-6 bg-amber-500 text-slate-950 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest shadow-2xl z-[9999] flex items-center gap-2 animate-pulse pointer-events-none">
                    <i className="bi bi-vector-pen"></i> Dibujando Extrusión
                </div>
            )}
        </div>
    );
}
window.Visor3DSidebar = Visor3DSidebar;

// ========================================================================
// COMPONENTE: MAPLIBRE VIEW (Entorno 3D)
// ========================================================================
function MapLibreView({ isVisible }) {
    const mapContainerRef = useRef(null);
    const mapRef = useRef(null);

    // Inicialización de MapLibre
    useEffect(() => {
        if (!mapContainerRef.current || mapRef.current) return;

        console.log('[VISOR 3D] Inicializando MapLibre GL...');

        const map = new maplibregl.Map({
            container: mapContainerRef.current,
            // OpenFreeMap: mapa vectorial 100% gratuito SIN API KEY con edificios 3D incluidos
            style: 'https://tiles.openfreemap.org/styles/liberty',
            center: [-70.6483, -33.4489],
            zoom: 14,
            pitch: 45,
            bearing: 0,
            antialias: true
        });

        map.addControl(new maplibregl.NavigationControl({ visualizePitch: true, showCompass: true, showZoom: true }), 'bottom-right');

        map.on('load', () => {
            window.Visor3dEngine.init(map);
        });

        mapRef.current = map;

        return () => {
            if (mapRef.current) {
                window.Visor3dEngine.destroy();
                mapRef.current.remove();
                mapRef.current = null;
            }
        };
    }, []);

    // Forzar redibujado cuando se hace visible
    useEffect(() => {
        if (isVisible && mapRef.current) {
            setTimeout(() => { mapRef.current.resize(); }, 100);
        }
    }, [isVisible]);

    return (
        <div
            ref={mapContainerRef}
            style={{
                width: '100%',
                height: '100%',
                position: 'absolute',
                top: 0,
                left: 0,
                background: '#020617',
                visibility: isVisible ? 'visible' : 'hidden',
                zIndex: isVisible ? 10 : -50,
                opacity: isVisible ? 1 : 0,
                transition: 'opacity 0.4s ease-in-out',
                pointerEvents: isVisible ? 'auto' : 'none'
            }}
        >
        </div>
    );
}
window.MapLibreView = MapLibreView;
