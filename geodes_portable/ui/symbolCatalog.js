/**
 * symbolCatalog.js
 * Definiciones de simbología para GeoDesigner PRO.
 */

window.SYMBOL_CATALOG = {
    point: [
        { id: 'location_pin', label: 'Pin de Ubicación', icon: 'bi-geo-alt-fill text-blue-500' },
        { id: 'hospital_zone', label: 'Centro Médico', icon: 'bi-heart-pulse-fill text-cyan-400' },
        { id: 'control_station', label: 'Estación de Control', icon: 'bi-broadcast text-cyan-500' },
        { id: 'vivienda_node', label: 'Vivienda Cyberpunk', icon: 'bi-house-door-fill text-cyan-400' },
        { id: 'vulnerable_house', label: 'Vivienda Vulnerable (Pulso)', icon: 'bi-house-door-fill text-gray-400 shadow-orange' },
        { id: 'damaged_house', label: 'Vivienda Dañada (Fuego)', icon: 'bi-house-door-fill text-orange-900 shadow-orange' },
        { id: 'crime_hud', label: 'Alerta de Crimen', icon: 'bi-exclamation-octagon-fill text-red-500' },
        { id: 'tree_top_view', label: 'Árbol (Vista Cenital)', icon: 'bi-tree-fill text-green-500' },
        { id: 'mass_removal_risk', label: 'Riesgo Remoción', icon: 'bi-exclamation-triangle-fill text-yellow-500' },
        { id: 'last_seen_beacon', label: 'Ruido', icon: 'bi-radar text-red-500' },
        { id: 'energy_node', label: 'Nodo de Energía', icon: 'bi-nut-fill text-yellow-400' },
        { id: 'mining_capture', label: 'Minería / Escaneo', icon: 'bi-tools text-orange-500' },
        { id: 'pvc_cross', label: 'Cruz de PVC', icon: 'bi-plus-lg text-gray-200 shadow-cyan' },
        { id: 'fire_station', label: 'Estación Bomberos', icon: 'bi-shield-fill-exclamation text-red-500' },
        { id: 'nuclear_site', label: 'Planta Nuclear', icon: 'bi-radioactive text-green-400' },
        { id: 'industrial_zone', label: 'Zona Industrial', icon: 'bi-building-gear text-slate-400' },
        { id: 'school_zone', label: 'Zona Escolar', icon: 'bi-mortarboard-fill text-yellow-300' },
        { id: 'shop_zone', label: 'Comercio / Tienda', icon: 'bi-shop text-purple-400' },
        { id: 'restricted_zone', label: 'Zona Restringida', icon: 'bi-ban text-red-600' },
        { id: 'animal_spot', label: 'Avistamiento Animal', icon: 'bi-binoculars-fill text-orange-400' },
        { id: 'endangered_species', label: 'ANIMAL EN PELIGRO (Pulsante)', icon: 'bi-exclamation-octagon-fill text-orange-600' },
        { id: 'hq_node', label: 'Comando HQ', icon: 'bi-flag-fill text-blue-400' },
        { id: 'planta', label: 'Planta (Cyberpunk)', icon: 'bi-flower2 text-green-400' },
        { id: 'heavy_cargo', label: 'Camión de Carga Pesada', icon: 'bi-truck-front-fill text-orange-400' },
        { id: 'fire_hotspot', label: 'Foco de Incendio 🔥', emoji: '🔥', icon: 'bi-fire text-orange-500' },
        { id: 'storm_cell', label: 'Célula de Tormenta ⛈️', icon: 'bi-cloud-rain-heavy-fill text-blue-400' }
    ],
    polygon: [
        { id: 'default', label: 'Relleno Sólido', icon: 'bi-square-fill' },
        { id: 'cultivo_planta', label: 'Zona de Cultivo (Plantas)', icon: 'bi-grid-3x3-gap-fill text-green-400' },
        { id: 'cyber_polygon', label: 'Polígono Cyberpunk (Glow)', icon: 'bi-gem text-cyan-400 animate-pulse' },
        { id: 'ocean_depth', label: 'Mar Profundo (Cyberpunk)', icon: 'bi-water text-blue-500 animate-pulse' },
        { id: 'neural_network', label: 'Red Neuronal (Nodos)', icon: 'bi-diagram-3-fill text-pink-400' },
        { id: 'organic_forest', label: 'Bosque Orgánico (Cenital)', icon: 'bi-tree-fill text-green-600' },
        { id: 'cyber_lagoon', label: 'Laguna Cyberpunk (Partículas)', icon: 'bi-water text-cyan-400' },
        { id: 'cyber_circles_red', label: 'Círculos Rojos Cyberpunk', icon: 'bi-record-circle-fill text-red-500' },
        { id: 'white_marble', label: 'Mármol Blanco (Textura)', icon: 'bi-square-fill text-slate-100 border' },
        { id: 'disease_virus', label: 'Zona de Virus (Cyberpunk)', icon: 'bi-virus text-green-500 animate-pulse' },
        { id: 'black_polygon_red_lines', label: 'Polígono Técnico (Grid Rojo)', icon: 'bi-grid-3x3 text-red-500' },
        { id: 'sparkling_lake', label: 'Lago Centelleante (Óvalos)', icon: 'bi-droplet-half text-blue-800' },
        { id: 'city_traces', label: 'Trazos de Ciudad (Grid Animado)', icon: 'bi-grid-1x2 text-cyan-400' },
    ],
    line: [
        { id: 'default', label: 'Línea Estándar', icon: 'bi-dash-lg' },
        { id: 'road_line', label: 'Carretera / Vía', icon: 'bi-reception-4' },
        { id: 'truck_flow', label: 'Flujo de Camiones', icon: 'bi-truck' },
        { id: 'street_lights', label: 'Postes y Luces', icon: 'bi-lightbulb-fill' },
        { id: 'line_people', label: 'Flujo de Personas', icon: 'bi-people-fill' },
        { id: 'birds_flock', label: 'Parvada de Aves', icon: 'bi-wind' },
        { id: 'fish_school', label: 'Banco de Peces', icon: 'bi-water' },
        { id: 'line_pulse', label: 'Línea de Pulso', icon: 'bi-broadcast' },
        { id: 'line_flow_technical', label: 'Flujo Técnico (Flechas)', icon: 'bi-arrow-right-short' },
        { id: 'water_pipe', label: 'Tubería de Agua', icon: 'bi-droplet-fill' },
        { id: 'cargo_truck', label: 'Camiones de Carga', icon: 'bi-truck-front-fill' },
        { id: 'cyber_street', label: 'Cyber Street (Autos)', icon: 'bi-car-front-fill' },
        { id: 'dirt_path', label: 'Camino de Tierra', icon: 'bi-signpost-split-fill' },
        { id: 'power_grid', label: 'Red Eléctrica', icon: 'bi-lightning-charge-fill' },
        { id: 'flow_water_particles', label: 'Flujo de Agua (Partículas)', icon: 'bi-water text-cyan-400' },
        { id: 'bike_path_animated', label: 'Ciclovía Animada (Ciclistas)', icon: 'bi-bicycle text-green-400' },
        { id: 'line_footprints', label: 'Huellas de Caminantes', icon: 'bi-walking' }
    ],
    animations: [
        { id: 'default', label: 'Estándar / Propio' },
        { id: 'pulse', label: 'Pulse (Aura Dinámica)' },
        { id: 'ripple', label: 'Ripple (Ondas Concéntricas)' },
        { id: 'float', label: 'Float (Levitación)' },
        { id: 'rotate', label: 'Rotation (Spin)' },
        { id: 'glow_pulse', label: 'Glow Sync (Brillo Rítmico)' }
    ]
};
