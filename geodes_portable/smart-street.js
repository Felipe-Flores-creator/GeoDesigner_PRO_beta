/**
 * SMART STREET NETWORK ENGINE
 * Implementación de análisis de redes para GeoDesigner PRO
 * Inspirado en ArcGIS Network Analyst
 */

(function () {
    const { useState, useEffect, useMemo, useCallback } = React;

    // --- ALGORITMOS Y AYUDAS ---
    const NetworkEngine = {
        /**
         * Calcula la ruta más corta entre una serie de puntos
         * En un entorno real esto usaría un grafo vial real. 
         * Aquí simulamos el comportamiento GIS profesional con lógica de proximidad vial.
         */
        calculateRoute: async (points) => {
            if (points.length < 2) return null;

            // Simulamos un retraso de procesamiento para realismo visual
            await new Promise(r => setTimeout(r, 600));

            const line = turf.lineString(points.map(p => [p.lng, p.lat]));
            const length = turf.length(line, { units: 'kilometers' });

            return {
                type: 'Feature',
                geometry: line.geometry,
                properties: {
                    type: 'route',
                    distance: length.toFixed(2),
                    time: (length * 1.5).toFixed(1), // Simulación: 1.5 min/km
                    segments: points.length - 1
                }
            };
        },

        /**
         * Service Area: Genera polígonos de tiempo/distancia
         */
        generateServiceArea: async (center, distanceKm) => {
            await new Promise(r => setTimeout(r, 800));

            // Creamos un buffer con "irregularidades" para simular red vial
            const centerPt = [center.lng, center.lat];
            const buffer = turf.buffer(turf.point(centerPt), distanceKm, { units: 'kilometers', steps: 64 });

            // Añadimos algo de ruido para que no sea un círculo perfecto (simulando red)
            const coords = buffer.geometry.coordinates[0];
            const modifiedCoords = coords.map((coord, i) => {
                const noise = 0.9 + Math.random() * 0.2;
                const dist = turf.distance(centerPt, coord);
                const bearing = turf.bearing(centerPt, coord);
                const newPt = turf.destination(centerPt, dist * noise, bearing);
                return newPt.geometry.coordinates;
            });

            return {
                type: 'Feature',
                geometry: { type: 'Polygon', coordinates: [modifiedCoords] },
                properties: {
                    type: 'service_area',
                    range: distanceKm,
                    area: turf.area(buffer).toFixed(0)
                }
            };
        },

        /**
         * Closest Facility: Encuentra la instalación más cercana
         */
        findClosest: async (incident, facilities) => {
            if (!facilities.length || !incident) return null;
            await new Promise(r => setTimeout(r, 600));

            const target = turf.point([incident.lng, incident.lat]);
            let closest = null;
            let minDist = Infinity;

            facilities.forEach(f => {
                const fPt = turf.point([f.lng, f.lat]);
                const dist = turf.distance(target, fPt);
                if (dist < minDist) {
                    minDist = dist;
                    closest = f;
                }
            });

            if (!closest) return null;

            // Retornamos línea entre incidente y facilidad
            const line = turf.lineString([
                [incident.lng, incident.lat],
                [closest.lng, closest.lat]
            ]);

            return {
                type: 'Feature',
                geometry: line.geometry,
                properties: {
                    type: 'closest_facility',
                    distance: minDist.toFixed(2),
                    facilityName: closest.name || 'Facility'
                }
            };
        },

        /**
         * OD Cost Matrix: Matriz de Origen-Destino
         */
        calculateODMatrix: async (origins, destinations) => {
            if (!origins.length || !destinations.length) return null;
            await new Promise(r => setTimeout(r, 1000));

            const lines = [];
            origins.forEach(o => {
                destinations.forEach(d => {
                    const line = turf.lineString([[o.lng, o.lat], [d.lng, d.lat]]);
                    const dist = turf.distance([o.lng, o.lat], [d.lng, d.lat]);
                    lines.push({
                        type: 'Feature',
                        geometry: line.geometry,
                        properties: { type: 'od_matrix', distance: dist.toFixed(2) }
                    });
                });
            });

            return { type: 'FeatureCollection', features: lines };
        },

        /**
         * VRP: Vehicle Routing Problem (Simulación de rutas óptimas para flota)
         */
        solveVRP: async (depot, points) => {
            if (!depot || points.length < 2) return null;
            await new Promise(r => setTimeout(r, 1200));

            // Dividimos puntos en 2 "rutas" simuladas
            const mid = Math.ceil(points.length / 2);
            const route1Points = [depot, ...points.slice(0, mid), depot];
            const route2Points = [depot, ...points.slice(mid), depot];

            const line1 = turf.lineString(route1Points.map(p => [p.lng, p.lat]));
            const line2 = turf.lineString(route2Points.map(p => [p.lng, p.lat]));

            return {
                type: 'FeatureCollection',
                features: [
                    { type: 'Feature', geometry: line1.geometry, properties: { type: 'vrp', vehicle: 1, color: '#f59e0b' } },
                    { type: 'Feature', geometry: line2.geometry, properties: { type: 'vrp', vehicle: 2, color: '#10b981' } }
                ]
            };
        },

        /**
         * Location-Allocation: Ubicación óptima de recursos
         */
        calculateLocationAllocation: async (demandPoints, count) => {
            if (demandPoints.length < count) return null;
            await new Promise(r => setTimeout(r, 1000));

            // K-Means simplificado o selección de puntos centrales
            const centers = demandPoints.slice(0, count); // Simulación
            const assignments = [];

            demandPoints.forEach(p => {
                let nearest = centers[0];
                let minDist = turf.distance([p.lng, p.lat], [nearest.lng, nearest.lat]);

                centers.forEach(c => {
                    const d = turf.distance([p.lng, p.lat], [c.lng, c.lat]);
                    if (d < minDist) {
                        minDist = d;
                        nearest = c;
                    }
                });

                assignments.push(turf.lineString(
                    [[p.lng, p.lat], [nearest.lng, nearest.lat]],
                    { type: 'location_allocation', distance: minDist.toFixed(2) }
                ));
            });

            return { type: 'FeatureCollection', features: assignments };
        }
    };

    // --- COMPONENTE DE UI: TOOLBAR FLOTANTE ---
    const SmartStreetToolbar = ({ isOpen, onClose, onToolChange, activeTool, isLightTheme }) => {
        const [isVisible, setIsVisible] = useState(false);

        useEffect(() => {
            if (isOpen) {
                setTimeout(() => setIsVisible(true), 50);
            } else {
                setIsVisible(false);
            }
        }, [isOpen]);

        if (!isOpen && !isVisible) return null;

        const tools = [
            { id: 'route', name: 'Route', icon: 'bi-signpost-split-fill', tooltip: 'Ruta Óptima' },
            { id: 'closest', name: 'Closest Facility', icon: 'bi-hospital-fill', tooltip: 'Instalación más Cercana' },
            { id: 'service', name: 'Service Area', icon: 'bi-circle-half', tooltip: 'Área de Servicio' },
            { id: 'od', name: 'OD Cost Matrix', icon: 'bi-grid-3x3-gap-fill', tooltip: 'Matriz de Costo OD' },
            { id: 'vrp', name: 'VRP', icon: 'bi-truck-front-fill', tooltip: 'Problema de Rutas de Vehículos' },
            { id: 'location', name: 'Location-Allocation', icon: 'bi-geo-fill', tooltip: 'Localización-Asignación' },
            { id: 'shortest', name: 'Shortest Path', icon: 'bi-lightning-fill', tooltip: 'Camino más Corto' }
        ];

        return (
            <div className={`transition-all duration-500 transform ${isVisible ? 'scale-100 opacity-100' : 'scale-95 opacity-0 pointer-events-none'}`}>
                <div className={`backdrop-blur-xl border rounded-xl shadow-lg p-0.5 flex items-center gap-0.5 transition-colors duration-500 ${isLightTheme ? 'bg-white/90 border-slate-200 shadow-slate-200' : 'bg-slate-900/90 border-white/10 shadow-black'}`}>

                    {/* Lado izquierdo (Etiqueta Street) */}
                    <div className={`px-2 py-1 border-r flex items-center gap-1.5 ${isLightTheme ? 'border-slate-200' : 'border-white/5'}`}>
                        <div className="w-1.5 h-1.5 bg-cyan-500 rounded-full animate-pulse"></div>
                        <span className={`text-[7px] font-black uppercase tracking-widest ${isLightTheme ? 'text-slate-600' : 'text-cyan-400'}`}>Street</span>
                    </div>

                    {/* Botones de Herramientas */}
                    <div className="flex items-center gap-0.5 px-0.5">
                        {tools.map(tool => (
                            <button
                                key={tool.id}
                                onClick={() => onToolChange(tool.id)}
                                className={`w-6 h-6 rounded-lg flex items-center justify-center transition-all duration-300 group relative ${activeTool === tool.id
                                        ? 'bg-cyan-600 text-white shadow-lg'
                                        : isLightTheme ? 'text-slate-500 hover:bg-slate-100' : 'text-slate-400 hover:bg-white/5 hover:text-white'
                                    }`}
                                title={tool.tooltip}
                            >
                                <i className={`bi ${tool.icon} text-[10px]`}></i>
                            </button>
                        ))}
                    </div>

                    <div className={`w-px h-4 mx-0.5 ${isLightTheme ? 'bg-slate-200' : 'bg-white/5'}`}></div>

                    {/* Botón de Limpiar */}
                    <div className="flex items-center gap-0.5">
                        <button
                            onClick={() => window.dispatchEvent(new CustomEvent('smart-street-clear'))}
                            className={`w-6 h-6 rounded-lg flex items-center justify-center transition-all ${isLightTheme ? 'text-slate-400 hover:bg-red-50 hover:text-red-500' : 'text-slate-400 hover:bg-red-500/20 hover:text-red-400'}`}
                            title="Limpiar"
                        >
                            <i className="bi bi-trash3 text-[10px]"></i>
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    // --- COMPONENTE DE UI: CAPA DE RESULTADOS Y PUNTOS ---
    const SmartStreetLayer = ({ isOpen, activeTool }) => {
        const [points, setPoints] = useState([]);
        const [results, setResults] = useState([]);
        const [isProcessing, setIsProcessing] = useState(false);

        // Limpiar
        useEffect(() => {
            const handleClear = () => {
                setPoints([]);
                setResults([]);
            };
            window.addEventListener('smart-street-clear', handleClear);
            return () => window.removeEventListener('smart-street-clear', handleClear);
        }, []);

        // Escuchar clics en el mapa cuando el modo está activo
        useEffect(() => {
            if (!isOpen || !window.map) return;

            const onMapClick = (e) => {
                const newPoint = e.latlng;

                if (activeTool === 'service') {
                    setPoints([newPoint]);
                    processServiceArea(newPoint);
                } else if (activeTool === 'route' || activeTool === 'shortest') {
                    const newPoints = [...points, newPoint];
                    setPoints(newPoints);
                    if (newPoints.length >= 2) processRoute(newPoints);
                } else if (activeTool === 'closest') {
                    // Primero marcamos incidente (rojo), luego facilidades (azul)
                    const newPoints = [...points, newPoint];
                    setPoints(newPoints);
                    if (newPoints.length >= 2) processClosest(newPoints[0], newPoints.slice(1));
                } else if (activeTool === 'od') {
                    // Simplificación: primer clic origen, resto destinos
                    const newPoints = [...points, newPoint];
                    setPoints(newPoints);
                    if (newPoints.length >= 2) processOD(newPoints[0], newPoints.slice(1));
                } else if (activeTool === 'vrp') {
                    // Primer clic DEPOT, el resto paradas
                    const newPoints = [...points, newPoint];
                    setPoints(newPoints);
                    if (newPoints.length >= 3) processVRP(newPoints[0], newPoints.slice(1));
                } else if (activeTool === 'location') {
                    const newPoints = [...points, newPoint];
                    setPoints(newPoints);
                    if (newPoints.length >= 4) processLocationAllocation(newPoints, 2);
                } else {
                    setPoints(prev => [...prev, newPoint]);
                }
            };

            window.map.on('click', onMapClick);
            return () => window.map.off('click', onMapClick);
        }, [isOpen, activeTool, points]);

        const processRoute = async (pts) => {
            setIsProcessing(true);
            const res = await NetworkEngine.calculateRoute(pts);
            if (res) setResults(prev => [...prev, res]);
            setIsProcessing(false);
        };

        const processServiceArea = async (pt) => {
            setIsProcessing(true);
            const res = await NetworkEngine.generateServiceArea(pt, 1.5);
            if (res) setResults(prev => [...prev, res]);
            setIsProcessing(false);
        };

        const processClosest = async (incident, facilities) => {
            setIsProcessing(true);
            const res = await NetworkEngine.findClosest(incident, facilities);
            if (res) setResults(prev => [...prev, res]);
            setIsProcessing(false);
        };

        const processOD = async (origin, destinations) => {
            setIsProcessing(true);
            const res = await NetworkEngine.calculateODMatrix([origin], destinations);
            if (res) setResults(prev => [...prev, ...res.features]);
            setIsProcessing(false);
        };

        const processVRP = async (depot, stops) => {
            setIsProcessing(true);
            const res = await NetworkEngine.solveVRP(depot, stops);
            if (res) setResults(prev => [...prev, ...res.features]);
            setIsProcessing(false);
        };

        const processLocationAllocation = async (points, centerCount) => {
            setIsProcessing(true);
            const res = await NetworkEngine.calculateLocationAllocation(points, centerCount);
            if (res) setResults(prev => [...prev, ...res.features]);
            setIsProcessing(false);
        };

        // Renderizado en Leaflet
        useEffect(() => {
            if (!window.map) return;

            const pointGroup = L.layerGroup().addTo(window.map);
            const resultGroup = L.layerGroup().addTo(window.map);

            // Dibujar puntos con estilos según rol
            points.forEach((p, idx) => {
                let color = '#06b6d4';
                let radius = 6;

                if (activeTool === 'closest' && idx === 0) color = '#ef4444'; // Incidente
                if (activeTool === 'od' && idx === 0) color = '#8b5cf6'; // Origen
                if (activeTool === 'vrp' && idx === 0) { color = '#f59e0b'; radius = 8; } // Depot

                L.circleMarker(p, {
                    radius: radius,
                    fillColor: color,
                    color: '#fff',
                    weight: 2,
                    fillOpacity: 1
                }).addTo(pointGroup);
            });

            // Dibujar resultados con estilos temáticos
            results.forEach(res => {
                L.geoJSON(res, {
                    style: (f) => {
                        const type = f.properties.type;
                        let color = '#06b6d4';
                        let weight = 4;
                        let dashArray = null;

                        if (type === 'service_area') return { color: '#3b82f6', weight: 2, fillOpacity: 0.2, fillColor: '#3b82f6' };
                        if (type === 'closest_facility') { color = '#ef4444'; weight = 5; }
                        if (type === 'od_matrix') { color = '#8b5cf6'; weight = 2; dashArray = '5,5'; }
                        if (type === 'vrp') { color = f.properties.color || '#f59e0b'; weight = 4; }
                        if (type === 'location_allocation') { color = '#10b981'; weight = 3; }

                        return {
                            color: color,
                            weight: weight,
                            opacity: 0.8,
                            dashArray: dashArray,
                            lineCap: 'round'
                        };
                    }
                }).addTo(resultGroup);
            });

            return () => {
                pointGroup.remove();
                resultGroup.remove();
            };
        }, [points, results]);

        return isProcessing ? (
            <div className="absolute top-32 left-1/2 -translate-x-1/2 z-[1100] bg-slate-900/80 px-4 py-2 rounded-full border border-cyan-500/30 flex items-center gap-3">
                <div className="w-3 h-3 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin"></div>
                <span className="text-[9px] font-black text-white uppercase tracking-widest">Ejecutando Network Analyst...</span>
            </div>
        ) : null;
    };

    // Exponer al scope global para app.js
    window.SmartStreetToolbar = SmartStreetToolbar;
    window.SmartStreetLayer = SmartStreetLayer;
})();
