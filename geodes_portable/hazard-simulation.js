/**
 * GEODESIGNER PRO 12.5 - HAZARD SIMULATION ENGINE & VISUALS
 * ---------------------------------------------------------
 * Este documento centraliza la lógica de propagación y las animaciones 
 * de alta fidelidad para Incendios, Tsunamis, Tormentas y Lava.
 */

// ========================================================================
// 1. ESTADO GLOBAL DE SIMULACIÓN
// ========================================================================
window.threatSimulation = {
    polygon: null,
    threatType: "incendio",
    globalDirection: { angle: 45, vector: [0.7071, 0.7071] },
    baseSpeed: 1.0,
    originControllers: [],
    velocityControllers: []
};

// ========================================================================
// 2. MOTOR DE CÁLCULO (Propagación y Lógica)
// ========================================================================
window.ThreatSimulationEngine = {
    init: function (polygonObj, threatType, directionAngle, baseSpeed) {
        window.threatSimulation.polygon = polygonObj;
        window.threatSimulation.threatType = threatType || "incendio";
        const rad = (directionAngle || 0) * Math.PI / 180;
        window.threatSimulation.globalDirection = {
            angle: directionAngle || 0,
            vector: [Math.sin(rad), Math.cos(rad)]
        };
        window.threatSimulation.baseSpeed = baseSpeed || 1.0;
        console.log(`[SIMULATION] Motor inicializado con tipo: ${window.threatSimulation.threatType}`);
    },
    addOrigin: function (type, coords) {
        window.threatSimulation.originControllers.push({
            type: type,
            coord: type === 'point' ? coords : null,
            coords: type !== 'point' ? coords : null
        });
        window.dispatchEvent(new CustomEvent('geodes:refreshSimulationControllers'));
    },
    addVelocityController: function (coord, speedMultiplier, influenceRadius) {
        window.threatSimulation.velocityControllers.push({
            coord: coord,
            speedMultiplier: speedMultiplier,
            influenceRadius: influenceRadius || 0.004
        });
        window.dispatchEvent(new CustomEvent('geodes:refreshSimulationControllers'));
    },
    clearControllers: function () {
        window.threatSimulation.originControllers = [];
        window.threatSimulation.velocityControllers = [];
        window.dispatchEvent(new CustomEvent('geodes:refreshSimulationControllers'));
    },
    distance: function (lat1, lon1, lat2, lon2) {
        const dx = lat1 - lat2;
        const dy = lon1 - lon2;
        return Math.sqrt(dx * dx + dy * dy);
    },
    dotProduct: function (v1, v2) {
        return v1[0] * v2[0] + v1[1] * v2[1];
    },
    propagationSpeed: function (lat, lon) {
        let speed = window.threatSimulation.baseSpeed;
        const controllers = window.threatSimulation.velocityControllers || [];
        controllers.forEach(c => {
            let d = this.distance(lat, lon, c.coord[0], c.coord[1]);
            if (d < c.influenceRadius) {
                let w = 1 - (d / c.influenceRadius);
                speed *= (1 + (c.speedMultiplier - 1) * w);
            }
        });
        return speed;
    },
    calculateHeatmapValue: function (lat, lon) {
        if (!window.threatSimulation.originControllers.length) return 0;
        const origin = window.threatSimulation.originControllers[0];
        let oLat = origin.coord ? origin.coord[0] : origin.coords[0][0];
        let oLon = origin.coord ? origin.coord[1] : origin.coords[0][1];

        let d = this.distance(lat, lon, oLat, oLon);
        if (d === 0) return 0;

        const posVector = [lon - oLon, lat - oLat];
        const normPos = [posVector[0] / d, posVector[1] / d];
        const gVec = window.threatSimulation.globalDirection.vector;
        const directionFactor = this.dotProduct(normPos, gVec);

        const localSpeed = this.propagationSpeed(lat, lon);
        let finalSpeed = localSpeed * Math.max(0.1, (1 + directionFactor));

        return d / finalSpeed;
    }
};

// ========================================================================
// 3. MOTOR VISUAL (Animaciones y Canvas)
// ========================================================================
window.ThreatSimulationVisuals = {
    activeAnim: null,
    canvas: null,
    onMoveHandler: null,

    start: function (map, options) {
        this.stop(map); // Limpiar previas

        const { hazardType, hazardDirection, particleSpeed, actualPolygon } = options;
        if (!actualPolygon) return;

        // --- Obtener Geometría ---
        let geom;
        if (actualPolygon.toGeoJSON) {
            geom = actualPolygon.toGeoJSON();
            if (geom.type === 'FeatureCollection') geom = geom.features[0];
            if (geom && geom.type === 'Feature') geom = geom.geometry;
        } else if (actualPolygon.type === 'FeatureCollection') {
            const f = actualPolygon.features && actualPolygon.features[0];
            geom = f ? (f.geometry || f) : null;
        } else if (actualPolygon.type === 'Feature') {
            geom = actualPolygon.geometry;
        } else {
            geom = actualPolygon.geometry || actualPolygon;
        }

        if (!geom || !geom.coordinates) return;

        let polyCoords = [];
        if (geom.type === 'Polygon') {
            polyCoords = geom.coordinates[0].map(c => [c[1], c[0]]);
        } else if (geom.type === 'MultiPolygon') {
            polyCoords = geom.coordinates[0][0].map(c => [c[1], c[0]]);
        }

        if (!polyCoords || polyCoords.length < 3) return;

        // --- Setup Canvas ---
        const canvas = document.createElement('canvas');
        canvas.style.position = 'absolute';
        canvas.style.top = 0; canvas.style.left = 0;
        canvas.style.pointerEvents = 'none';
        canvas.style.zIndex = 600;
        map.getPanes().overlayPane.appendChild(canvas);
        this.canvas = canvas;

        // --- Configuración Interna ---
        let bounds;
        try {
            bounds = L.polygon(polyCoords).getBounds();
        } catch (e) { return; }

        const minPolyLat = Math.min(...polyCoords.map(c => c[0]));
        const maxPolyLat = Math.max(...polyCoords.map(c => c[0]));
        const minPolyLon = bounds.getWest();
        const maxPolyLon = bounds.getEast();
        const latRange = maxPolyLat - minPolyLat;
        const lonRange = maxPolyLon - minPolyLon;

        if (isNaN(latRange) || isNaN(lonRange) || latRange < 0 || lonRange < 0) return;

        const polyBBox = { minLat: minPolyLat, maxLat: maxPolyLat, minLon: minPolyLon, maxLon: maxPolyLon };

        let hazardAdvanceProgress = 0.0;
        let lastFullBurnTime = 0;
        let particles = [];
        let initialParticleCount = hazardType === 'incendio' ? 600 : (hazardType === 'incandecente' ? 300 : (hazardType === 'tormenta' ? 600 : (hazardType === 'lava' ? 300 : (hazardType === 'viento' ? 180 : (hazardType === 'remocion' ? 700 : (hazardType === 'lluvia' ? 700 : 400))))));
        let flashData = { countdown: 60, currentIdx: -1, duration: 8 };

        // --- Helpers Internos ---
        const isPointInPoly = (pt) => {
            if (pt[0] < polyBBox.minLat || pt[0] > polyBBox.maxLat || pt[1] < polyBBox.minLon || pt[1] > polyBBox.maxLon) return false;
            let c = false;
            for (let i = -1, l = polyCoords.length, j = l - 1; ++i < l; j = i)
                ((polyCoords[i][0] <= pt[0] && pt[0] < polyCoords[j][0]) || (polyCoords[j][0] <= pt[0] && pt[0] < polyCoords[i][0]))
                    && (pt[1] < (polyCoords[j][1] - polyCoords[i][1]) * (pt[0] - polyCoords[i][0]) / (polyCoords[j][0] - polyCoords[i][0]) + polyCoords[i][1])
                    && (c = !c);
            return c;
        };

        const buildHazardConfig = (directionDeg, baseSpeed) => {
            let d = ((directionDeg % 360) + 360) % 360;
            let startEdge, expansionDirection;
            if (d >= 315 || d < 45) { startEdge = 'bottom'; expansionDirection = 'up'; }
            else if (d >= 45 && d < 135) { startEdge = 'left'; expansionDirection = 'right'; }
            else if (d >= 135 && d < 225) { startEdge = 'top'; expansionDirection = 'down'; }
            else { startEdge = 'right'; expansionDirection = 'left'; }
            return { startEdge, expansionDirection, advanceSpeed: baseSpeed, resetDelay: 3000 };
        };

        const spawnOnEdge = (edge, bandFraction = 0.05) => {
            let lat, lon;
            if (edge === 'top') { lat = maxPolyLat - Math.random() * latRange * bandFraction; lon = minPolyLon + Math.random() * lonRange; }
            else if (edge === 'bottom') { lat = minPolyLat + Math.random() * latRange * bandFraction; lon = minPolyLon + Math.random() * lonRange; }
            else if (edge === 'left') { lat = minPolyLat + Math.random() * latRange; lon = minPolyLon + Math.random() * lonRange * bandFraction; }
            else { lat = minPolyLat + Math.random() * latRange; lon = maxPolyLon - Math.random() * lonRange * bandFraction; }
            return { lat, lon };
        };

        const getFrontCoord = (edge, progress) => {
            if (edge === 'top') return { lat: maxPolyLat - latRange * progress, lon: minPolyLon + lonRange * 0.5 };
            else if (edge === 'bottom') return { lat: minPolyLat + latRange * progress, lon: minPolyLon + lonRange * 0.5 };
            else if (edge === 'left') return { lat: minPolyLat + latRange * 0.5, lon: minPolyLon + lonRange * progress };
            else return { lat: minPolyLat + latRange * 0.5, lon: maxPolyLon - lonRange * progress };
        };

        const getVelocityDir = (expansionDir) => {
            if (expansionDir === 'up') return { dlat: 1, dlon: 0 };
            if (expansionDir === 'down') return { dlat: -1, dlon: 0 };
            if (expansionDir === 'right') return { dlat: 0, dlon: 1 };
            if (expansionDir === 'left') return { dlat: 0, dlon: -1 };
            return { dlat: 1, dlon: 0 };
        };

        const createParticle = (lat, lon) => {
            if (hazardType === 'incendio') {
                return { lat, lon, r: 1.5 + Math.random() * 4, life: 1.0, speed: 0.00002 + Math.random() * 0.00006, offset: Math.random() * 100, isSpark: Math.random() > 0.8 };
            } else if (hazardType === 'incandecente' || hazardType === 'tormenta' || hazardType === 'lava') {
                const isCloud = (hazardType === 'tormenta') ? true : (hazardType === 'incandecente' ? Math.random() > 0.4 : false);
                return {
                    lat, lon, baseLat: lat, baseLon: lon, seed: Math.random() * 1000, phase: Math.random() * Math.PI * 2, offset: Math.random() * 100,
                    radiusMultiplier: isCloud ? (1.0 + Math.random() * 0.5) : (0.5 + Math.random() * 0.5), size: Math.random() * 7 + 3,
                    type: isCloud ? 'cloud' : 'ash', life: 1.0,
                    opacity: hazardType === 'tormenta' ? (0.015 + Math.random() * 0.05) : (hazardType === 'lava' ? 1.0 : (isCloud ? (0.02 + Math.random() * 0.03) : (0.3 + Math.random() * 0.4))),
                    thunderLife: 0, progress: 0
                };
            } else if (hazardType === 'viento') {
                return {
                    lat, lon, life: 0.3 + Math.random() * 0.7, history: [],
                    seed: Math.random() * 1000,
                    offset: Math.random() * 100
                };
            } else if (hazardType === 'remocion') {
                return {
                    progress: -Math.random(),
                    speed: 0.002 + Math.random() * 0.004,
                    offset: (Math.random() - 0.5) * 2.0,
                    size: 1 + Math.random() * 2,
                    isDust: Math.random() > 0.65,
                    color: ["#5D4037", "#795548", "#3E2723", "#8D6E63"][Math.floor(Math.random() * 4)],
                    lat, lon, spawnLat: lat, spawnLon: lon
                };
            } else if (hazardType === 'lluvia') {
                const isCloud = Math.random() < 0.43; // aprox 300 nubes, 400 gotas
                if (isCloud) {
                    return { type: 'cloud', lat: lat, lon: lon, baseLat: lat, baseLon: lon, seed: Math.random() * 1000, phase: Math.random() * Math.PI * 2, offsetLon: Math.random() * lonRange };
                } else {
                    return { type: 'drop', lat: lat, lon: lon, originLat: lat, l: 5 + Math.random() * 8, v: 0.0003 + Math.random() * 0.0004, maxDist: 0.003 + Math.random() * 0.004, alpha: 0.2 + Math.random() * 0.4 };
                }
            } else { // tsunami
                return { lat, lon, v: 0.00005 + Math.random() * 0.00012, life: 1.0, isActive: false, offset: Math.random() * 100 };
            }
        };

        // --- Inicializar Partículas ---
        for (let i = 0; i < initialParticleCount; i++) {
            let sp, attempts = 0;
            do { sp = { lat: minPolyLat + Math.random() * latRange, lon: minPolyLon + Math.random() * lonRange }; attempts++; } while (!isPointInPoly([sp.lat, sp.lon]) && attempts < 50);
            if (isPointInPoly([sp.lat, sp.lon])) particles.push(createParticle(sp.lat, sp.lon));
        }

        // --- Loop de Animación ---
        const update = () => {
            if (!this.canvas) return;
            const ctx = this.canvas.getContext('2d');
            const size = map.getSize();
            const topLeft = map.containerPointToLayerPoint([0, 0]);
            L.DomUtil.setPosition(this.canvas, topLeft);
            if (this.canvas.width !== size.x || this.canvas.height !== size.y) { this.canvas.width = size.x; this.canvas.height = size.y; }
            ctx.clearRect(0, 0, size.x, size.y);

            const liveSpeed = (particleSpeed / 100) * 0.001 || 0.0005;
            const config = buildHazardConfig(hazardDirection, liveSpeed);

            if (!['incandecente', 'tormenta', 'lava', 'viento', 'remocion', 'lluvia'].includes(hazardType)) {
                if (hazardAdvanceProgress < 1.0) { hazardAdvanceProgress += config.advanceSpeed * (hazardType === 'tsunami' ? 1.5 : 2); }
                else if (lastFullBurnTime === 0) { lastFullBurnTime = performance.now(); }
                else if (performance.now() - lastFullBurnTime > config.resetDelay) {
                    hazardAdvanceProgress = 0.0; lastFullBurnTime = 0; particles = [];
                    for (let i = 0; i < initialParticleCount; i++) {
                        let rsp = spawnOnEdge(config.startEdge, 0.1);
                        if (isPointInPoly([rsp.lat, rsp.lon])) particles.push(createParticle(rsp.lat, rsp.lon));
                    }
                }
            }

            if (hazardType === 'tormenta') {
                flashData.countdown--;
                if (flashData.countdown <= 0 && flashData.currentIdx === -1) {
                    flashData.currentIdx = Math.floor(Math.random() * (particles.length || 1));
                    if (particles[flashData.currentIdx]) particles[flashData.currentIdx].thunderLife = 1;
                    flashData.countdown = 60 + Math.random() * 120;
                }
            }

            const frontCoord = getFrontCoord(config.startEdge, hazardAdvanceProgress);
            const vDir = getVelocityDir(config.expansionDirection);

            // --- INICIO DIBUJO ---
            ctx.save();

            // Solo aplicamos clip si no es Tsunami para ver la ola cruzar los bordes
            if (hazardType !== 'tsunami') {
                ctx.beginPath();
                const pts = polyCoords.map(c => map.latLngToLayerPoint(c).subtract(topLeft));
                if (pts.length > 2) {
                    ctx.moveTo(pts[0].x, pts[0].y);
                    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                    ctx.closePath();
                    ctx.clip();
                }
            }

            if (hazardType === 'tsunami') {
                try {
                    const prog = Math.max(0, Math.min(1, hazardAdvanceProgress || 0));
                    ctx.fillStyle = 'rgba(30, 80, 255, 0.5)';
                    if (config.startEdge === 'top') ctx.fillRect(0, 0, size.x, size.y * prog);
                    else if (config.startEdge === 'bottom') ctx.fillRect(0, size.y * (1 - prog), size.x, size.y * prog);
                    else if (config.startEdge === 'left') ctx.fillRect(0, 0, size.x * prog, size.y);
                    else ctx.fillRect(size.x * (1 - prog), 0, size.x * prog, size.y);

                    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)'; ctx.lineWidth = 4;
                    // Dibujar línea de frente
                    ctx.beginPath();
                    if (['top', 'bottom'].includes(config.startEdge)) {
                        const y = config.startEdge === 'top' ? size.y * prog : size.y * (1 - prog);
                        ctx.moveTo(0, y); ctx.lineTo(size.x, y);
                    } else {
                        const x = config.startEdge === 'left' ? size.x * prog : size.x * (1 - prog);
                        ctx.moveTo(x, 0); ctx.lineTo(x, size.y);
                    }
                    ctx.stroke();
                } catch (e) { console.warn("Tsunami drawing error", e); }
            }

            particles.forEach((p, idx) => {
                const inPoly = isPointInPoly([p.lat, p.lon]);
                let isDead = false;

                if (hazardType === 'incendio') {
                    const wobble = Math.sin(p.life * 8 + p.offset) * 0.000015;
                    p.lat += vDir.dlat * p.speed * (p.isSpark ? 1.8 : 1.2);
                    p.lon += vDir.dlon * p.speed * (p.isSpark ? 1.8 : 1.2);
                    if (vDir.dlat !== 0) p.lon += wobble; else p.lat += wobble;
                    p.life -= inPoly ? 0.005 : 0.012;
                    if (p.life <= 0 || p.lat < minPolyLat - 0.1 || p.lat > maxPolyLat + 0.1) isDead = true;
                } else if (hazardType === 'tsunami') {
                    let isBehind = (config.startEdge === 'top' && p.lat > frontCoord.lat) || (config.startEdge === 'bottom' && p.lat < frontCoord.lat) || (config.startEdge === 'left' && p.lon < frontCoord.lon) || (config.startEdge === 'right' && p.lon > frontCoord.lon);
                    if (isBehind) p.isActive = true;
                    if (p.isActive) {
                        p.lat += vDir.dlat * p.v; p.lon += vDir.dlon * p.v;
                        if ((config.startEdge === 'top' && p.lat < minPolyLat) || (config.startEdge === 'bottom' && p.lat > maxPolyLat) || (config.startEdge === 'left' && p.lon > maxPolyLon) || (config.startEdge === 'right' && p.lon < minPolyLon)) isDead = true;
                    }
                } else if (['incandecente', 'tormenta', 'lava', 'lluvia'].includes(hazardType) && hazardType !== 'lluvia') {
                    const drift = (particleSpeed || 50) * 0.0000025;
                    const angleRad = (hazardDirection - 90) * Math.PI / 180;
                    const dx = Math.cos(angleRad) * drift, dy = -Math.sin(angleRad) * drift;

                    if (hazardType === 'lava') {
                        p.lat += dy * 0.8; p.lon += dx * 0.8;
                        let prog = Math.abs(dy) > Math.abs(dx) ? (dy > 0 ? (p.lat - minPolyLat) / latRange : (maxPolyLat - p.lat) / latRange) : (dx > 0 ? (p.lon - minPolyLon) / lonRange : (maxPolyLon - p.lon) / lonRange);
                        p.progress = Math.max(0, Math.min(1, prog));
                        if (p.lat < minPolyLat - 0.01 || p.lat > maxPolyLat + 0.01 || p.lon < minPolyLon - 0.01 || p.lon > maxPolyLon + 0.01) isDead = true;
                    } else {
                        const t = performance.now() * 0.01;
                        const lLat = Math.sin(t * 0.3 + p.phase) * 0.0003, lLon = Math.cos(t * 0.25 + p.phase) * 0.0003;
                        p.baseLat += dy; p.baseLon += dx;
                        
                        // Envolver coordenadas para que nunca se vacíe el polígono
                        if (p.baseLat < minPolyLat) p.baseLat += latRange;
                        else if (p.baseLat > maxPolyLat) p.baseLat -= latRange;
                        if (p.baseLon < minPolyLon) p.baseLon += lonRange;
                        else if (p.baseLon > maxPolyLon) p.baseLon -= lonRange;

                        p.lat = p.baseLat + lLat; p.lon = p.baseLon + lLon;
                        p.life -= 0.001;
                    }
                    if (p.life <= 0) isDead = true;
                } else if (hazardType === 'viento') {
                    const drift = (particleSpeed || 50) * 0.000003;
                    const angleRad = (hazardDirection - 90) * Math.PI / 180;
                    const dx = Math.cos(angleRad) * drift, dy = -Math.sin(angleRad) * drift;
                    p.lat += dy; p.lon += dx;
                    p.life -= 0.003;
                    if (p.life <= 0 || !inPoly) isDead = true;
                } else if (hazardType === 'remocion') {
                    const speedMult = (particleSpeed / 50) || 1.0;
                    p.progress += p.speed * speedMult;
                    if (p.progress > 1.2) {
                        p.progress = -0.2;
                        const sp = spawnOnEdge(config.startEdge, 0.5);
                        p.spawnLat = sp.lat; p.spawnLon = sp.lon;
                    }
                    if (p.progress >= 0) {
                        const progClamped = Math.min(p.progress, 1.0);
                        const angleRad = (hazardDirection - 90) * Math.PI / 180;
                        const mainDx = Math.cos(angleRad), mainDy = -Math.sin(angleRad);
                        const nx = -mainDy, ny = mainDx;

                        // Punto fijo para este ciclo de la partícula (evita vibración)
                        const spawnPt = { lat: p.spawnLat, lon: p.spawnLon };
                        const movementScale = Math.max(latRange, lonRange);
                        const spreadFactor = 0.15 * p.offset * (1 + progClamped * 1.2);

                        p.lat = spawnPt.lat + mainDy * movementScale * progClamped + ny * movementScale * spreadFactor;
                        p.lon = spawnPt.lon + mainDx * movementScale * progClamped + nx * movementScale * spreadFactor;
                    }
                }

                if (isDead) {
                    let newPt, att = 0;
                    do {
                        if (['incandecente', 'tormenta', 'lava', 'viento', 'remocion', 'lluvia'].includes(hazardType)) newPt = { lat: minPolyLat + Math.random() * latRange, lon: minPolyLon + Math.random() * lonRange };
                        else if (hazardAdvanceProgress < 1.0 && Math.random() < 0.8) {
                            newPt = spawnOnEdge(config.startEdge, 0.05);
                            if (['top', 'bottom'].includes(config.startEdge)) newPt.lat = frontCoord.lat + (Math.random() - 0.5) * latRange * 0.05; else newPt.lon = frontCoord.lon + (Math.random() - 0.5) * lonRange * 0.05;
                        } else {
                            if (config.startEdge === 'top') newPt = { lat: frontCoord.lat + Math.random() * (maxPolyLat - frontCoord.lat), lon: minPolyLon + Math.random() * lonRange };
                            else if (config.startEdge === 'bottom') newPt = { lat: minPolyLat + Math.random() * (frontCoord.lat - minPolyLat), lon: minPolyLon + Math.random() * lonRange };
                            else if (config.startEdge === 'left') newPt = { lat: minPolyLat + Math.random() * latRange, lon: minPolyLon + Math.random() * (frontCoord.lon - minPolyLon) };
                            else newPt = { lat: minPolyLat + Math.random() * latRange, lon: frontCoord.lon + Math.random() * (maxPolyLon - frontCoord.lon) };
                        }
                        att++;
                    } while (!isPointInPoly([newPt.lat, newPt.lon]) && att < 12);
                    if (!isPointInPoly([newPt.lat, newPt.lon])) newPt = { lat: minPolyLat + Math.random() * latRange, lon: minPolyLon + Math.random() * lonRange };
                    Object.assign(p, createParticle(newPt.lat, newPt.lon));
                }

                const pos = map.latLngToLayerPoint([p.lat, p.lon]).subtract(topLeft);
                if (hazardType === 'incendio') {
                    ctx.beginPath();
                    if (p.isSpark) { ctx.arc(pos.x, pos.y, p.r * 1.5, 0, Math.PI * 2); ctx.fillStyle = `rgba(255, 255, 150, ${p.life})`; ctx.shadowBlur = 15; ctx.shadowColor = 'yellow'; }
                    else if (p.life > 0.4) {
                        const rR = p.r * (1.2 + p.life), gV = Math.floor((1.0 - p.life) * 230 + 15);
                        ctx.arc(pos.x, pos.y, rR, 0, Math.PI * 2); ctx.fillStyle = `rgba(255,${gV},0,${p.life * (inPoly ? 0.9 : 0.4)})`;
                        if (inPoly) { ctx.shadowBlur = 12; ctx.shadowColor = 'rgba(255, 50, 0, 0.7)'; }
                    } else { ctx.arc(pos.x, pos.y, p.r * (1.5 + (1.0 - p.life) * 5), 0, Math.PI * 2); ctx.fillStyle = `rgba(80, 80, 80, ${p.life * (inPoly ? 0.6 : 0.2)})`; ctx.shadowBlur = 0; }
                    ctx.fill();
                } else if (['incandecente', 'tormenta', 'lava', 'viento'].includes(hazardType)) {
                    let r, col, sb, sc, fInt = 0;
                    if (hazardType === 'viento') {
                        const scale = (map.getZoom() / 14);
                        p.history.push({ x: pos.x, y: pos.y });
                        if (p.history.length > 35) p.history.shift();

                        if (p.history.length > 1) {
                            ctx.beginPath();
                            ctx.lineWidth = 3.5 * scale;
                            ctx.lineCap = 'round';
                            const windGrad = ctx.createLinearGradient(p.history[0].x, p.history[0].y, pos.x, pos.y);
                            windGrad.addColorStop(0, 'transparent');
                            windGrad.addColorStop(0.5, `rgba(0, 200, 255, ${p.life * 0.3})`);
                            windGrad.addColorStop(1, `rgba(0, 255, 255, ${p.life * 0.9})`);
                            ctx.strokeStyle = windGrad;
                            ctx.moveTo(p.history[0].x, p.history[0].y);
                            for (var j = 1; j < p.history.length; j++) ctx.lineTo(p.history[j].x, p.history[j].y);
                            ctx.stroke();
                        }

                        ctx.fillStyle = `rgba(255, 255, 255, ${p.life})`;
                        ctx.beginPath();
                        ctx.arc(pos.x, pos.y, 2.5 * scale, 0, Math.PI * 2);
                        ctx.fill();
                        return;
                    }
                    if (hazardType === 'lava') {
                        const sca = (map.getZoom() / 15), t = 1.0 - (p.progress * 0.7), pul = Math.sin(Date.now() / 250 + p.offset) * 4;
                        ctx.shadowBlur = (20 * t + pul) * sca; ctx.shadowColor = `rgba(255, 80, 0, ${t})`; ctx.fillStyle = `rgb(255, ${Math.max(0, Math.floor(180 * t))}, 0)`;
                        ctx.beginPath(); ctx.arc(pos.x, pos.y, p.size * sca * 1.5, 0, Math.PI * 2); ctx.fill();
                        if (p.progress > 0.4) { ctx.fillStyle = `rgba(20, 20, 20, ${p.progress - 0.3})`; ctx.beginPath(); ctx.arc(pos.x, pos.y, p.size * sca * 1.2, 0, Math.PI * 2); ctx.fill(); }
                        ctx.shadowBlur = 0; return;
                    }
                    const n = Math.sin(pos.x * 0.008 + performance.now() * 0.001 + p.seed) * 0.5;
                    if (hazardType === 'tormenta') {
                        r = (45 + n * 35) * p.radiusMultiplier * (map.getZoom() / 12); col = `rgba(100, 100, 120, ${p.opacity * 1.5 * p.life})`; sb = 0;
                        if (flashData.currentIdx === idx) {
                            p.thunderLife++;
                            if (p.thunderLife > flashData.duration) { flashData.currentIdx = -1; p.thunderLife = 0; }
                            else { fInt = Math.sin(p.thunderLife / flashData.duration * Math.PI); col = `rgba(255, 255, 255, ${fInt})`; sb = 35; sc = "rgba(255, 255, 200, 0.9)"; r *= 1.8; }
                        }
                    } else {
                        if (p.type === 'cloud') { r = (30 + n * 15) * p.radiusMultiplier * (map.getZoom() / 12); col = `rgba(255, 40, 60, ${p.opacity * p.life})`; sb = 15; sc = "rgba(255, 100, 100, 0.5)"; }
                        else { r = (2 + Math.random() * 3) * p.radiusMultiplier * (map.getZoom() / 12); col = `rgba(255, 120, 0, ${p.opacity * 1.5 * p.life})`; sb = 8; sc = "rgba(255, 160, 0, 0.8)"; }
                    }
                    const radGrad = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, r);
                    radGrad.addColorStop(0, col);
                    if (hazardType === 'tormenta' && fInt > 0) radGrad.addColorStop(0.6, `rgba(255,255,255,${fInt * 0.7})`);
                    else radGrad.addColorStop(0.6, col.replace(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/, (m, r, g, b, a) => `rgba(${r},${g},${b},${a * 0.4})` || `rgba(100,100,120,0.1)`));
                    radGrad.addColorStop(1, col.replace(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/, (m, r, g, b, a) => `rgba(${r},${g},${b},0)` || `rgba(100,100,120,0)`));
                    ctx.fillStyle = radGrad; ctx.shadowBlur = sb; ctx.shadowColor = sc || "rgba(255, 255, 200, 0.9)";
                    ctx.beginPath(); ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
                } else if (hazardType === 'lluvia') {
                    if (p.type === 'cloud') {
                        // Drift speed based on particleSpeed slider, equivalent to tormenta/viento speed
                        const drift = (particleSpeed || 50) * 0.000004;
                        const angleRad = (hazardDirection - 90) * Math.PI / 180;
                        const dx = Math.cos(angleRad) * drift, dy = -Math.sin(angleRad) * drift;
                        
                        p.offsetLon = (p.offsetLon + dx);
                        if (p.offsetLon < 0) p.offsetLon += lonRange;
                        if (p.offsetLon > lonRange) p.offsetLon -= lonRange;
                        
                        p.baseLat += dy; // Clouds drift vertically too based on wind direction
                        // Wrap lat around bbox if they drift too far
                        if (p.baseLat < minPolyLat) p.baseLat += latRange;
                        if (p.baseLat > maxPolyLat) p.baseLat -= latRange;

                        p.lat = p.baseLat + Math.cos(performance.now() * 0.00018 + p.phase) * 0.001; 
                        p.lon = minPolyLon + ((p.baseLon + p.offsetLon - minPolyLon) % lonRange);

                        let posC = map.latLngToLayerPoint([p.lat, p.lon]).subtract(topLeft);
                        let radius = (50 + Math.sin(p.lon * 1000 + performance.now() * 0.001) * 20) * (map.getZoom() / 13);
                        let alpha = 0.04 + 0.1;

                        var grad = ctx.createRadialGradient(posC.x, posC.y, 0, posC.x, posC.y, radius);
                        grad.addColorStop(0, "rgba(0, 120, 255, " + alpha + ")");
                        grad.addColorStop(1, "rgba(0, 50, 150, 0)");
                        ctx.fillStyle = grad;
                        ctx.beginPath();
                        ctx.arc(posC.x, posC.y, radius, 0, Math.PI * 2);
                        ctx.fill();
                    } else {
                        const fallSpeed = p.v * (particleSpeed / 50);
                        const angleRad = (hazardDirection - 90) * Math.PI / 180;
                        const windDx = Math.cos(angleRad), windDy = -Math.sin(angleRad);
                        
                        p.lat -= fallSpeed; // Gravedad
                        p.lat += windDy * fallSpeed * 0.8; // Viento arrastra la gota
                        p.lon += windDx * fallSpeed * 0.8;

                        let posStart = map.latLngToLayerPoint([p.lat, p.lon]).subtract(topLeft);

                        if (Math.abs(p.originLat - p.lat) > p.maxDist || p.lat < minPolyLat - latRange || p.lat > maxPolyLat + latRange) {
                            // Vincular la gota a una nube aleatoria como origen para reiniciar
                            const clouds = particles.filter(pt => pt.type === 'cloud');
                            if (clouds.length > 0) {
                                let cloud = clouds[Math.floor(Math.random() * clouds.length)];
                                let cLon = minPolyLon + ((cloud.baseLon + cloud.offsetLon - minPolyLon) % lonRange);
                                let cLat = cloud.baseLat + Math.cos(performance.now() * 0.00018 + cloud.phase) * 0.001;
                                p.lat = cLat;
                                p.lon = cLon;
                            } else {
                                p.lat = minPolyLat + Math.random() * latRange;
                                p.lon = minPolyLon + Math.random() * lonRange;
                            }
                            p.originLat = p.lat;
                            p.originLon = p.lon;
                            posStart = map.latLngToLayerPoint([p.lat, p.lon]).subtract(topLeft);
                        }
                        
                        // Vector matemático perfecto (evita jitter/forma de V por pérdida de precisión al traducir coords)
                        // Gravedad tira Y hacia abajo (+1), Viento empuja X y Y.
                        let vecX = windDx * 0.8;
                        let vecY = 1.0 - (windDy * 0.8);
                        let norm = Math.sqrt(vecX*vecX + vecY*vecY) || 1;
                        let tailX = posStart.x - (vecX / norm) * p.l * 1.2;
                        let tailY = posStart.y - (vecY / norm) * p.l * 1.2;

                        ctx.beginPath();
                        ctx.strokeStyle = "rgba(150, 200, 255, " + p.alpha + ")";
                        ctx.lineWidth = 1;
                        ctx.moveTo(posStart.x, posStart.y);
                        ctx.lineTo(tailX, tailY);
                        ctx.stroke();
                    }
                } else if (hazardType === 'remocion') {
                    if (p.progress >= 0) {
                        const scale = (map.getZoom() / 16);
                        const progClamped = Math.min(p.progress, 1.0);

                        if (p.isDust) {
                            ctx.globalAlpha = progClamped >= 0.9 ? 0.08 : 0.07;
                            ctx.fillStyle = "#A1887F";
                            ctx.beginPath();
                            ctx.arc(pos.x, pos.y, p.size * 20 * scale, 0, Math.PI * 2);
                            ctx.fill();
                        } else {
                            ctx.globalAlpha = 0.7;
                            ctx.fillStyle = p.color;
                            ctx.beginPath();
                            ctx.arc(pos.x, pos.y, p.size * 2 * scale, 0, Math.PI * 2);
                            ctx.fill();
                        }
                        ctx.globalAlpha = 1.0;
                    }
                } else if (p.isActive) {
                    const pos2 = map.latLngToLayerPoint([p.lat - vDir.dlat * 0.0008, p.lon - vDir.dlon * 0.0008]).subtract(topLeft);
                    ctx.beginPath(); ctx.moveTo(pos.x, pos.y); ctx.lineTo(pos2.x, pos2.y); ctx.stroke();
                }
            });
            ctx.restore();
            this.activeAnim = requestAnimationFrame(update);
        };

        this.onMoveHandler = update;
        map.on('move zoom viewreset', this.onMoveHandler);
        update();
    },

    stop: function (map) {
        if (this.activeAnim) cancelAnimationFrame(this.activeAnim);
        if (this.canvas && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
        if (this.onMoveHandler && map) map.off('move zoom viewreset', this.onMoveHandler);
        this.activeAnim = null; this.canvas = null; this.onMoveHandler = null;
    }
};
