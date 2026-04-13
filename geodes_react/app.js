/**
 * GEODESIGNER PRO 12.5 - MASTER ARCHITECTURE
 * -------------------------------------------
 * Versión de Alta Fidelidad Restaurada (Rollback a v12.5 Stable).
 */

const { useState, useEffect, useRef, useMemo } = React;

// ========================================================================
// COMPONENTE: SYMBOL EDITOR PANEL (Gestión de Simbología)
// ========================================================================
function SymbolEditorPanel({ layer, style, setStyle, onClose }) {
    if (!layer || !style) return null;

    const updateStyle = (key, value) => {
        setStyle({ ...style, [key]: value });
    };

    return (
        <div className="bg-slate-900/50 backdrop-blur-md border border-slate-800 rounded-2xl p-5 overflow-y-auto animate-in slide-in-from-right-4">
            <div className="flex justify-between items-center mb-6">
                <h3 className="text-sm font-black flex items-center gap-2 text-white uppercase tracking-widest">
                    <i className="bi bi-palette-fill text-blue-400"></i> Simbología
                </h3>
            </div>

            <div className="text-[9px] text-gray-500 uppercase font-black mb-4 truncate italic border-b border-slate-800 pb-2">
                Capa: {layer.name}
            </div>

            <div className="bg-slate-950/50 border border-slate-800/50 p-4 rounded-xl mb-6 flex flex-col items-center justify-center">
                <div className="text-[8px] uppercase font-bold text-gray-600 mb-3 tracking-widest text-center">Previsualización</div>
                <div
                    className="transition-all shadow-[0_0_20px_rgba(0,0,0,0.5)] flex items-center justify-center"
                    style={{
                        width: style.geometryType === 'point' ? '60px' : '100%',
                        height: style.geometryType === 'point' ? '60px' : '12px',
                        backgroundColor: (style.geometryType === 'polygon' ? style.fillColor : (style.geometryType === 'line' ? 'transparent' : style.color)),
                        opacity: style.opacity,
                        borderRadius: style.shape === 'circle' ? '50%' : '4px',
                        border: style.geometryType === 'point' && !['fire_station', 'hospital_zone', 'location_pin', 'control_station', 'vivienda_node', 'crime_hud', 'tree_top_view', 'mass_removal_risk', 'last_seen_beacon', 'energy_node', 'mining_capture', 'pvc_cross', 'endangered_species', 'nuclear_site', 'industrial_zone', 'school_zone', 'shop_zone', 'restricted_zone', 'animal_spot', 'hq_node', 'damaged_house', 'vulnerable_house'].includes(style.symbolType) ? `${style.outlineWidth || 1}px solid ${style.outlineColor || '#fff'}` : 'none',
                        borderTop: style.geometryType === 'line' ? `${style.weight}px ${style.dashArray ? 'dashed' : 'solid'} ${style.color}` : undefined
                    }}
                >
                    {style.symbolType === 'fire_station' && <i className="bi bi-shield-fill-exclamation text-white text-2xl"></i>}
                    {style.symbolType === 'hospital_zone' && <i className="bi bi-heart-pulse-fill text-cyan-400 text-2xl"></i>}
                    {style.symbolType === 'location_pin' && <i className="bi bi-geo-alt-fill text-blue-500 text-2xl"></i>}
                    {style.symbolType === 'control_station' && <i className="bi bi-broadcast text-cyan-500 text-2xl"></i>}
                    {style.symbolType === 'vivienda_node' && <i className="bi bi-house-door-fill text-cyan-400 text-2xl"></i>}
                    {style.symbolType === 'crime_hud' && <span className="text-2xl">💀</span>}
                    {style.symbolType === 'tree_top_view' && <i className="bi bi-tree-fill text-green-500 text-2xl"></i>}
                    {style.symbolType === 'mass_removal_risk' && <i className="bi bi-exclamation-triangle-fill text-yellow-500 text-2xl"></i>}
                    {style.symbolType === 'last_seen_beacon' && <i className="bi bi-radar text-red-500 text-2xl"></i>}
                    {style.symbolType === 'energy_node' && <i className="bi bi-nut-fill text-yellow-400 text-2xl"></i>}
                    {style.symbolType === 'mining_capture' && <i className="bi bi-tools text-orange-500 text-2xl"></i>}
                    {style.symbolType === 'pvc_cross' && <i className="bi bi-plus-lg text-gray-200 text-2xl" style={{ textShadow: '0 0 5px cyan' }}></i>}
                    {style.symbolType === 'endangered_species' && <i className="bi bi-paw-fill text-orange-500 text-2xl" style={{ filter: 'drop-shadow(0 0 8px rgba(255,0,0,0.8))' }}></i>}
                    {style.symbolType === 'nuclear_site' && <i className="bi bi-radioactive text-green-400 text-2xl"></i>}
                    {style.symbolType === 'industrial_zone' && <i className="bi bi-building-gear text-slate-400 text-2xl"></i>}
                    {style.symbolType === 'school_zone' && <i className="bi bi-mortarboard-fill text-yellow-300 text-2xl"></i>}
                    {style.symbolType === 'shop_zone' && <i className="bi bi-shop text-purple-400 text-2xl"></i>}
                    {style.symbolType === 'restricted_zone' && <i className="bi bi-ban text-red-600 text-2xl"></i>}
                    {style.symbolType === 'animal_spot' && <i className="bi bi-binoculars-fill text-orange-400 text-2xl"></i>}
                    {style.symbolType === 'hq_node' && <i className="bi bi-flag-fill text-blue-400 text-2xl"></i>}
                    {style.symbolType === 'damaged_house' && <i className="bi bi-house-door-fill text-orange-800 text-2xl" style={{ filter: 'drop-shadow(0 0 5px orange)' }}></i>}
                    {style.symbolType === 'vulnerable_house' && <i className="bi bi-house-door-fill text-gray-300 text-2xl" style={{ filter: 'drop-shadow(0 0 8px orange)' }}></i>}
                    {style.symbolType === 'road_line' && (
                        <div className="relative w-full h-4 bg-slate-700 rounded-full flex items-center px-1">
                            <div className="w-full h-[2px] border-t border-dashed border-white opacity-60"></div>
                        </div>
                    )}
                    {style.symbolType === 'truck_flow' && (
                        <div className="flex gap-1 items-center justify-center">
                            <div className="w-3 h-2 bg-purple-500 rounded-sm"></div>
                            <div className="w-4 h-2 bg-white rounded-sm"></div>
                            <div className="w-2 h-2 bg-yellow-400 rounded-sm"></div>
                        </div>
                    )}
                    {style.symbolType === 'street_lights' && (
                        <div className="flex gap-3 items-center justify-center">
                            <div className="w-2 h-2 bg-yellow-400 rounded-full shadow-[0_0_8px_rgba(255,204,0,0.8)]"></div>
                            <div className="w-2 h-2 bg-yellow-400 rounded-full shadow-[0_0_8px_rgba(255,204,0,0.8)] opacity-60"></div>
                            <div className="w-2 h-2 bg-yellow-400 rounded-full shadow-[0_0_8px_rgba(255,204,0,0.8)] opacity-30"></div>
                        </div>
                    )}
                    {style.symbolType === 'line_people' && (
                        <div className="flex gap-2 items-center justify-center">
                            <div className="w-[2px] h-4 bg-cyan-400 shadow-[0_0_5px_cyan]"></div>
                            <div className="w-[2px] h-4 bg-pink-500 shadow-[0_0_5px_pink]"></div>
                            <div className="w-[2px] h-4 bg-green-400 shadow-[0_0_5px_green]"></div>
                        </div>
                    )}
                    {style.symbolType === 'birds_flock' && (
                        <div className="flex gap-3 items-center justify-center">
                            <i className="bi bi-wind text-cyan-200 animate-pulse text-lg mr-2"></i>
                            <div className="flex gap-1">
                                <span className="w-1 h-1 bg-white rounded-full animate-bounce"></span>
                                <span className="w-1 h-1 bg-cyan-100 rounded-full animate-bounce delay-75"></span>
                                <span className="w-1 h-1 bg-cyan-300 rounded-full animate-bounce delay-150"></span>
                            </div>
                        </div>
                    )}
                    {style.symbolType === 'fish_school' && (
                        <div className="flex gap-2 items-center justify-center">
                            <i className="bi bi-water text-cyan-400 text-lg animate-pulse"></i>
                            <div className="flex gap-1">
                                <span className="w-2 h-1 bg-cyan-300 rounded-full"></span>
                                <span className="w-2 h-1 bg-teal-300 rounded-full opacity-70"></span>
                                <span className="w-2 h-1 bg-cyan-200 rounded-full opacity-50"></span>
                            </div>
                        </div>
                    )}
                    {style.symbolType === 'line_pulse' && (
                        <div className="flex gap-2 items-center justify-center">
                            <i className="bi bi-broadcast text-yellow-300 text-lg animate-pulse"></i>
                            <div className="flex gap-1 items-center">
                                <span className="w-3 h-0.5 bg-yellow-400 rounded-full"></span>
                                <span className="w-1.5 h-1.5 bg-yellow-300 rounded-full animate-ping"></span>
                                <span className="w-3 h-0.5 bg-yellow-400 rounded-full opacity-50"></span>
                            </div>
                        </div>
                    )}
                    {style.symbolType === 'water_pipe' && (
                        <div className="flex gap-2 items-center justify-center">
                            <i className="bi bi-droplet-fill text-blue-400 text-lg animate-bounce"></i>
                            <div className="flex gap-1 items-center">
                                <span className="w-4 h-2 bg-gray-500 rounded-sm border border-gray-400"></span>
                                <span className="w-1 h-1 bg-blue-400 rounded-full animate-ping"></span>
                                <span className="w-4 h-2 bg-gray-500 rounded-sm border border-gray-400 opacity-60"></span>
                            </div>
                        </div>
                    )}
                    {style.symbolType === 'cargo_truck' && (
                        <div className="flex gap-2 items-center justify-center">
                            <i className="bi bi-truck-front-fill text-pink-400 text-lg"></i>
                            <div className="flex gap-1 items-center">
                                <span className="w-5 h-2 bg-pink-500 rounded-sm"></span>
                                <span className="w-3 h-2 bg-cyan-400 rounded-sm opacity-80"></span>
                            </div>
                        </div>
                    )}
                    {style.symbolType === 'cyber_street' && (
                        <div className="flex gap-4 items-center justify-center">
                            <i className="bi bi-car-front-fill text-cyan-400 text-lg animate-pulse"></i>
                            <div className="relative w-12 h-[2px] bg-gradient-to-r from-transparent via-cyan-400 to-white"></div>
                            <i className="bi bi-car-front-fill text-pink-500 text-lg animate-pulse"></i>
                        </div>
                    )}
                    {style.symbolType === 'dirt_path' && (
                        <div className="relative w-full h-8 bg-[#654321] rounded-lg overflow-hidden flex items-center justify-around">
                            <div className="w-1 h-1 bg-[#8B4513] rounded-full animate-bounce"></div>
                            <div className="w-1.5 h-1.5 bg-[#A0522D] rounded-full animate-bounce delay-75"></div>
                            <div className="w-1 h-1 bg-[#654321] rounded-full animate-bounce delay-150"></div>
                            <div className="w-2 h-2 bg-[#8B4513] rounded-full animate-bounce delay-100"></div>
                        </div>
                    )}
                    {style.symbolType === 'power_grid' && (
                        <div className="flex flex-col gap-1 items-center justify-center">
                            <div className="relative w-full h-1 bg-gradient-to-r from-blue-600 via-white to-blue-600 shadow-[0_0_10px_rgba(0,180,255,0.8)]"></div>
                            <div className="flex justify-between w-full px-2">
                                <div className="w-2 h-2 bg-cyan-400 rounded-full shadow-[0_0_8px_cyan]"></div>
                                <div className="w-2 h-2 bg-cyan-400 rounded-full shadow-[0_0_8px_cyan]"></div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <div className="space-y-6">
                {/* Geometry Specific Controls */}
                {style.geometryType === 'point' && (
                    <div className="space-y-3">
                        <label className="block text-[9px] uppercase font-black text-gray-500 tracking-tighter">Tipo de Símbolo</label>
                        <div className="grid grid-cols-1 gap-2 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
                            {[
                                { id: 'location_pin', label: 'Pin de Ubicación', icon: 'bi-geo-alt-fill text-blue-500' },
                                { id: 'hospital_zone', label: 'Centro Médico', icon: 'bi-heart-pulse-fill text-cyan-400' },
                                { id: 'control_station', label: 'Estación de Control', icon: 'bi-broadcast text-cyan-500' },
                                { id: 'vivienda_node', label: 'Vivienda Cyberpunk', icon: 'bi-house-door-fill text-cyan-400' },
                                { id: 'vulnerable_house', label: 'Vivienda Vulnerable (Pulso)', icon: 'bi-house-door-fill text-gray-400 shadow-orange' },
                                { id: 'damaged_house', label: 'Vivienda Dañada (Fuego)', icon: 'bi-house-door-fill text-orange-900 shadow-orange' },
                                { id: 'crime_hud', label: 'Alerta de Crimen', emoji: '💀' },
                                { id: 'tree_top_view', label: 'Árbol (Vista Cenital)', icon: 'bi-tree-fill text-green-500' },
                                { id: 'mass_removal_risk', label: 'Riesgo Remoción', icon: 'bi-exclamation-triangle-fill text-yellow-500' },
                                { id: 'last_seen_beacon', label: 'Último Avistamiento', icon: 'bi-radar text-red-500' },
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
                                { id: 'circle', label: 'Círculo Simple', icon: 'bi-circle-fill text-white' }
                            ].map(opt => (
                                <button
                                    key={opt.id}
                                    onClick={() => updateStyle('symbolType', opt.id)}
                                    className={`flex items-center gap-3 p-2 rounded-xl border transition-all text-left group ${style.symbolType === opt.id ? 'bg-blue-900/30 border-blue-500/60 shadow-lg shadow-blue-500/10' : 'bg-slate-950/50 border-slate-800 hover:border-slate-600 hover:bg-slate-900'}`}
                                >
                                    <div className={`w-8 h-8 rounded-lg ${style.symbolType === opt.id ? 'bg-blue-500/20' : 'bg-slate-900'} flex items-center justify-center border border-slate-800 group-hover:scale-110 transition-transform`}>
                                        {opt.emoji ? <span className="text-sm">{opt.emoji}</span> : <i className={`bi ${opt.icon} text-lg`}></i>}
                                    </div>
                                    <span className={`text-[9px] font-bold uppercase tracking-wider ${style.symbolType === opt.id ? 'text-blue-300' : 'text-gray-500 group-hover:text-gray-300'}`}>
                                        {opt.label}
                                    </span>
                                    {style.symbolType === opt.id && <i className="bi bi-check-circle-fill text-blue-500 text-xs ml-auto"></i>}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {style.geometryType === 'line' && (
                    <div className="space-y-4">
                        <div className="space-y-3">
                            <label className="block text-[9px] uppercase font-black text-gray-500 tracking-tighter">Tipo de Símbolo (Línea)</label>
                            <div className="grid grid-cols-1 gap-2 max-h-72 overflow-y-auto pr-2 custom-scrollbar">
                                {[
                                    { id: 'default', label: 'Línea Estándar', icon: 'bi-dash-lg' },
                                    { id: 'road_line', label: 'Carretera / Vía', icon: 'bi-reception-4' },
                                    { id: 'truck_flow', label: 'Flujo de Camiones', icon: 'bi-truck' },
                                    { id: 'street_lights', label: 'Postes y Luces', icon: 'bi-lightbulb-fill' },
                                    { id: 'line_people', label: 'Flujo de Personas', icon: 'bi-people-fill' },
                                    { id: 'birds_flock', label: 'Parvada de Aves', icon: 'bi-wind' },
                                    { id: 'fish_school', label: 'Banco de Peces', icon: 'bi-water' },
                                    { id: 'line_pulse', label: 'Línea de Pulso', icon: 'bi-broadcast' },
                                    { id: 'water_pipe', label: 'Tubería de Agua', icon: 'bi-droplet-fill' },
                                    { id: 'cargo_truck', label: 'Camiones de Carga', icon: 'bi-truck-front-fill' },
                                    { id: 'cyber_street', label: 'Cyber Street (Autos)', icon: 'bi-car-front-fill' },
                                    { id: 'dirt_path', label: 'Camino de Tierra', icon: 'bi-signpost-split-fill' },
                                    { id: 'power_grid', label: 'Red Eléctrica', icon: 'bi-lightning-charge-fill' }
                                ].map(opt => (
                                    <button
                                        key={opt.id}
                                        onClick={() => updateStyle('symbolType', opt.id)}
                                        className={`flex items-center gap-3 p-2 rounded-xl border transition-all text-left group ${style.symbolType === opt.id || (opt.id === 'default' && !style.symbolType) ? 'bg-blue-900/30 border-blue-500/60 shadow-lg shadow-blue-500/10' : 'bg-slate-950/50 border-slate-800 hover:border-slate-600 hover:bg-slate-900'}`}
                                    >
                                        <div className={`w-8 h-8 rounded-lg ${style.symbolType === opt.id || (opt.id === 'default' && !style.symbolType) ? 'bg-blue-500/20' : 'bg-slate-900'} flex items-center justify-center border border-slate-800 group-hover:scale-110 transition-transform`}>
                                            <i className={`bi ${opt.icon} text-lg`}></i>
                                        </div>
                                        <span className={`text-[9px] font-bold uppercase tracking-wider ${style.symbolType === opt.id || (opt.id === 'default' && !style.symbolType) ? 'text-blue-300' : 'text-gray-500 group-hover:text-gray-300'}`}>
                                            {opt.label}
                                        </span>
                                        {(style.symbolType === opt.id || (opt.id === 'default' && !style.symbolType)) && <i className="bi bi-check-circle-fill text-blue-500 text-xs ml-auto"></i>}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="space-y-3">
                            <label className="block text-[9px] uppercase font-black text-gray-500 tracking-tighter">Patrón de Trazo</label>
                            <select
                                className="select select-bordered select-xs w-full bg-slate-900 border-slate-700 text-[10px]"
                                value={style.lineStyle || 'solid'}
                                onChange={(e) => updateStyle('lineStyle', e.target.value)}
                                disabled={style.symbolType === 'road_line'}
                            >
                                <option value="solid">Sólida</option>
                                <option value="dashed">Discontinua (Dashed)</option>
                                <option value="dotted">Punteada (Dotted)</option>
                            </select>
                        </div>
                    </div>
                )}

                <div className="space-y-3">
                    <label className="block text-[9px] uppercase font-black text-gray-500 tracking-tighter">Color Principal</label>
                    <div className="flex gap-2 items-center">
                        <input type="color" className="w-full h-8 cursor-pointer rounded-lg bg-slate-900 border border-slate-700" value={style.color} onChange={e => updateStyle('color', e.target.value)} />
                    </div>

                    {style.geometryType === 'polygon' && (
                        <>
                            <label className="block text-[9px] uppercase font-black text-gray-500 tracking-tighter mt-4">Color de Relleno</label>
                            <input type="color" className="w-full h-8 cursor-pointer rounded-lg bg-slate-900 border border-slate-700" value={style.fillColor} onChange={e => updateStyle('fillColor', e.target.value)} />
                        </>
                    )}
                </div>

                <div className="space-y-4 pt-2">
                    <label className="flex justify-between text-[9px] uppercase font-black text-gray-500 tracking-tighter">Opacidad <span>{Math.round(style.opacity * 100)}%</span></label>
                    <input type="range" min="0" max="1" step="0.1" value={style.opacity} onChange={e => updateStyle('opacity', Number(e.target.value))} className="range range-xs range-primary" />

                    {style.geometryType === 'point' && (
                        <>
                            <label className="flex justify-between text-[9px] uppercase font-black text-gray-500 tracking-tighter">Tamaño / Radio <span>{style.radius}px</span></label>
                            <input type="range" min="5" max="200" value={style.radius} onChange={e => updateStyle('radius', Number(e.target.value))} className="range range-xs range-primary" />
                        </>
                    )}
                    {style.geometryType === 'line' && (
                        <>
                            <label className="flex justify-between text-[9px] uppercase font-black text-gray-500 tracking-tighter">Grosor <span>{style.weight}px</span></label>
                            <input type="range" min="1" max="100" value={style.weight} onChange={e => updateStyle('weight', Number(e.target.value))} className="range range-xs range-primary" />
                        </>
                    )}
                    {style.symbolType === 'street_lights' && (
                        <div className="pt-2 animate-in fade-in slide-in-from-top-2">
                            <label className="flex justify-between text-[9px] uppercase font-black text-amber-500 tracking-tighter">Distancia entre Postes <span>{style.poleDistance || 100}px</span></label>
                            <input type="range" min="20" max="500" value={style.poleDistance || 100} onChange={e => updateStyle('poleDistance', Number(e.target.value))} className="range range-xs range-warning" />
                        </div>
                    )}

                    {/* Shared Animation Controls */}
                    {(style.geometryType === 'point' || style.geometryType === 'line') && (
                        <div className="pt-2 border-t border-slate-800/50 mt-2 space-y-4">
                            <div className="flex items-center justify-between">
                                <label className="text-[9px] uppercase font-black text-gray-500 tracking-tighter">Animación Global</label>
                                <input type="checkbox" className="toggle toggle-xs toggle-success" checked={style.animate !== false} onChange={e => updateStyle('animate', e.target.checked)} />
                            </div>

                            {style.animate !== false && (
                                <div className="space-y-3">
                                    <label className="flex justify-between text-[9px] uppercase font-black text-gray-500 tracking-tighter">Velocidad de Movimiento <span>{style.animationSpeed || 1}x</span></label>
                                    <input type="range" min="0.1" max="5" step="0.1" value={style.animationSpeed || 1} onChange={e => updateStyle('animationSpeed', Number(e.target.value))} className="range range-xs range-secondary" />
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-800 text-center">
                <p className="text-[8px] text-gray-700 font-black uppercase tracking-widest italic">Visual Identity Core v4.1</p>
            </div>
        </div>
    );
}

// ========================================================================
// COMPONENTE: RASTER SIDEBAR (Análisis Espectral)
// ========================================================================
function RasterSidebar({
    onClose,
    rasterLayers,
    setShowSpectrum,
    activeRasterLayerId,
    onRasterUpload,
    onRasterLayerSelect,
    onRasterLayerFocus,
    onRasterProcess,
    rasterMessage,
    isRasterProcessing
}) {
    return (
        <div className="animate-in slide-in-from-left-4 h-full flex flex-col">
            <div className="flex items-center gap-3 mb-10 p-2">
                <div className="w-12 h-12 bg-gradient-to-tr from-indigo-700 to-purple-600 rounded-xl flex items-center justify-center shadow-2xl shadow-indigo-500/20 rotate-3">
                    <i className="bi bi-image-fill text-2xl text-white"></i>
                </div>
                <div>
                    <h2 className="font-black text-[10px] uppercase tracking-[0.4em] text-indigo-400">Raster Analyst</h2>
                    <h3 className="font-bold text-xl tracking-tight text-white">Sensor v1.0</h3>
                </div>
            </div>

            <div className="space-y-6 flex-1 overflow-y-auto pr-2">
                <div className="card border-indigo-900/10 bg-indigo-900/5">
                    <h4 className="text-[10px] font-black text-indigo-400 uppercase mb-4 flex items-center gap-2">
                        <i className="bi bi-cloud-arrow-up-fill"></i> Ingesta de Imágenes
                    </h4>
                    <label className="btn btn-xs btn-outline border-indigo-800 w-full text-[9px] mb-2 font-black">
                        SUBIR RASTER (TIFF/JPG)
                        <input
                            type="file"
                            className="hidden"
                            accept=".tif,.tiff,.jpg,.jpeg,.png,.webp"
                            onChange={(e) => {
                                const file = e.target.files[0];
                                if (file && onRasterUpload) onRasterUpload(file);
                                e.target.value = '';
                            }}
                        />
                    </label>
                    <p className="text-[8px] text-gray-600 italic text-center">Soporte nativo para bandas R, G, B, NIR, SWIR</p>
                </div>

                <div className="card border-slate-800 bg-slate-900/40">
                    <h4 className="text-[10px] font-black text-slate-400 uppercase mb-4">Pipeline de Transformación</h4>
                    <div className="grid grid-cols-1 gap-2">
                        <button
                            className="btn btn-xs btn-outline border-slate-700 text-[9px] flex justify-between items-center px-4 group hover:bg-green-950/30"
                            onClick={() => onRasterProcess && onRasterProcess('ndvi')}
                            disabled={isRasterProcessing}
                        >
                            NDVI (Vegetación) <i className="bi bi-tree text-green-500"></i>
                        </button>
                        <button
                            className="btn btn-xs btn-outline border-slate-700 text-[9px] flex justify-between items-center px-4 group hover:bg-blue-950/30"
                            onClick={() => onRasterProcess && onRasterProcess('ndwi')}
                            disabled={isRasterProcessing}
                        >
                            NDWI (Humedad/Agua) <i className="bi bi-droplet-fill text-blue-400"></i>
                        </button>
                        <button
                            className="btn btn-xs btn-outline border-slate-700 text-[9px] flex justify-between items-center px-4 group hover:bg-orange-950/30"
                            onClick={() => onRasterProcess && onRasterProcess('ndbr')}
                            disabled={isRasterProcessing}
                        >
                            NDBR (Áreas Quemadas) <i className="bi bi-fire text-orange-500"></i>
                        </button>
                    </div>
                </div>

                <div className="card">
                    <h4 className="text-[10px] font-black text-gray-500 uppercase mb-4">Herramientas Rasterio Core</h4>
                    <div className="space-y-2">
                        <button className="btn btn-xs w-full bg-slate-950 border-slate-800 text-[9px] font-black tracking-widest" onClick={() => setShowSpectrum(true)}>
                            VER ESPECTRO DE BANDAS
                        </button>
                        <button
                            className="btn btn-xs w-full bg-slate-950 border-slate-800 text-[9px] font-black tracking-widest text-blue-400"
                            onClick={() => onRasterProcess && onRasterProcess('invert')}
                            disabled={isRasterProcessing}
                        >
                            ÁLGEBRA DE CAPAS (+)
                        </button>
                    </div>
                </div>

                <div className="card">
                    <h4 className="text-[10px] font-black text-gray-500 uppercase mb-4 text-center">Capas Raster</h4>
                    {rasterLayers.length === 0 ? (
                        <p className="text-[9px] text-gray-700 italic text-center py-4">No hay sensores activos</p>
                    ) : (
                        <div className="space-y-2">
                            {rasterLayers.map(r => (
                                <div
                                    key={r.id}
                                    className="flex justify-between items-center bg-indigo-950/20 p-2 rounded border border-indigo-900/30 cursor-pointer"
                                    onClick={() => onRasterLayerSelect && onRasterLayerSelect(r.id)}
                                >
                                    <span className="text-[10px] font-bold truncate w-40">{r.name}</span>
                                    <i
                                        className="bi bi-gear-fill text-indigo-500 cursor-pointer"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            if (onRasterLayerFocus) onRasterLayerFocus(r.id);
                                        }}
                                    ></i>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-800/50">
                <p className="text-[8px] text-gray-600 font-bold text-center uppercase tracking-widest">Spectral Engine v2.0</p>
            </div>
        </div>
    );
}


// ========================================================================
// COMPONENTE: BASEMAP SELECTOR (Nuevo Control de Mapa)
// ========================================================================
function BasemapSelector({ basemap, setBasemap }) {
    const [isOpen, setIsOpen] = useState(false);
    const options = [
        { id: 'dark', name: 'Carto Dark (Default)', icon: 'bi-moon-stars-fill' },
        { id: 'light', name: 'Carto Light', icon: 'bi-brightness-high-fill' },
        { id: 'voyager', name: 'Voyager Exploration', icon: 'bi-compass-fill' },
        { id: 'satellite', name: 'Satélite Profesional', icon: 'bi-globe-americas' },
        { id: 'terrain', name: 'Terreno (Esri Topo)', icon: 'bi-geo-alt-fill' },
    ];

    return (
        <div className="absolute top-6 left-6 z-[400] flex flex-col gap-2 font-sans">
            <button
                onClick={() => setIsOpen(!isOpen)}
                className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-lg transition-all duration-300 border ${isOpen ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-900/90 border-slate-700 text-blue-400 hover:bg-slate-800 hover:text-blue-300'}`}
                title="Cambiar Mapa Base"
            >
                <i className="bi bi-layers-half text-lg"></i>
            </button>

            {isOpen && (
                <div className="bg-slate-900/90 backdrop-blur-md rounded-xl border border-slate-700 p-2 flex flex-col gap-1 w-52 shadow-2xl animate-in fade-in slide-in-from-top-2 origin-top-left">
                    <div className="px-2 py-1 text-[9px] font-black text-slate-500 uppercase tracking-widest border-b border-slate-800 mb-1">
                        Seleccionar Mapa Base
                    </div>
                    {options.map(opt => (
                        <button
                            key={opt.id}
                            onClick={() => { setBasemap(opt.id); setIsOpen(false); }}
                            className={`flex items-center gap-3 px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wide transition-all ${basemap === opt.id ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                        >
                            <i className={`bi ${opt.icon}`}></i>
                            {opt.name}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

// ========================================================================
// COMPONENTE: BAND SPECTRUM OVERLAY (v14.0)
// ========================================================================
function BandSpectrumOverlay({ visible, onClose }) {
    if (!visible) return null;
    return (
        <div className="absolute top-10 left-1/2 -translate-x-1/2 z-[1000] w-[600px] bg-slate-950/90 backdrop-blur-2xl border border-blue-500/30 rounded-3xl p-6 shadow-[0_0_80px_rgba(37,99,235,0.2)] animate-in zoom-in-95 duration-300">
            <div className="flex justify-between items-center mb-6">
                <div className="flex items-center gap-3">
                    <i className="bi bi-activity text-blue-400 text-xl"></i>
                    <div>
                        <h4 className="text-sm font-black text-white uppercase tracking-widest italic">Monitor Espectral de Bandas</h4>
                        <p className="text-[8px] text-gray-500 uppercase font-bold">Firma radiométrica de la escena capturada</p>
                    </div>
                </div>
                <button onClick={onClose} className="btn btn-ghost btn-circle btn-sm">
                    <i className="bi bi-x-lg"></i>
                </button>
            </div>

            <div className="h-40 flex items-end gap-1 px-4 mb-4">
                {[45, 60, 85, 40, 30, 95, 80, 50, 65, 40, 20].map((h, i) => (
                    <div key={i} className="flex-1 bg-gradient-to-t from-blue-600 to-indigo-400 rounded-t-sm relative group" style={{ height: `${h}%` }}>
                        <div className="absolute -top-6 left-1/2 -translate-x-1/2 text-[8px] font-black text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">B{i + 1}: {h * 10}nm</div>
                    </div>
                ))}
            </div>

            <div className="flex justify-between text-[8px] font-black text-gray-600 uppercase tracking-tighter px-2 border-t border-slate-800 pt-3">
                <span>Azul (450nm)</span>
                <span>Verde (560nm)</span>
                <span>Rojo (660nm)</span>
                <span>NIR (840nm)</span>
                <span>SWIR (1600nm)</span>
            </div>
        </div>
    );
}

// ========================================================================
// COMPONENTE: APP (Orquestador Principal)
// ========================================================================
function App() {
    // UI STATES
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [activeSidebar, setActiveSidebar] = useState('main'); // 'main' | 'raster'
    const [basemap, setBasemap] = useState('dark');
    const [isCalcOpen, setIsCalcOpen] = useState(false);
    const [uiTheme, setUiTheme] = useState(() => {
        try {
            const saved = localStorage.getItem('uiTheme');
            return saved === 'light' ? 'light' : 'dark';
        } catch (error) {
            return 'dark';
        }
    });

    // DATA STATES
    const [data, setData] = useState(null);
    const [geoJsonData, setGeoJsonData] = useState(null);
    const [gisLayers, setGisLayers] = useState([]);
    const [layerStyles, setLayerStyles] = useState({});
    const [activeLayerId, setActiveLayerId] = useState(null);
    const [selectedLayerId, setSelectedLayerId] = useState(null);
    const [showSymbolEditor, setShowSymbolEditor] = useState(false);
    const [riskLayers, setRiskLayers] = useState([]);
    const [rasterLayers, setRasterLayers] = useState([]); // Nueva colección raster
    const [activeRasterLayerId, setActiveRasterLayerId] = useState(null);
    const [rasterMessage, setRasterMessage] = useState('');
    const [isRasterProcessing, setIsRasterProcessing] = useState(false);
    const [riskGaugeResult, setRiskGaugeResult] = useState(null);

    // VECTOR TOOLKIT STATES
    const [isVectorSidebarOpen, setIsVectorSidebarOpen] = useState(true);
    const [activeVectorToolId, setActiveVectorToolId] = useState(null);
    const [vectorToolParams, setVectorToolParams] = useState(() => window.getDefaultVectorToolParams ? window.getDefaultVectorToolParams() : {});
    const [vectorDraft, setVectorDraft] = useState(null);
    const [vectorMessage, setVectorMessage] = useState('');
    const [vectorProgress, setVectorProgress] = useState(null);
    const [snappingConfig, setSnappingConfig] = useState({ enabled: true, toleranceMeters: 15, scope: 'active' });
    const [selectedFeatureMap, setSelectedFeatureMap] = useState({});
    const [undoStack, setUndoStack] = useState([]);
    const [redoStack, setRedoStack] = useState([]);
    const [vectorInteraction, setVectorInteraction] = useState({ splitFeatureId: null, pendingVertex: null });

    // SIMULATOR STATES
    const [drawingMode, setDrawingMode] = useState(null);
    const [isMovementActive, setIsMovementActive] = useState(false);
    const [hazardType, setHazardType] = useState('incendio');
    const [hazardDirection, setHazardDirection] = useState(45);
    const [particleSpeed, setParticleSpeed] = useState(50);
    const [showSpectrum, setShowSpectrum] = useState(false);

    const toolControllerRef = useRef(null);
    const rasterLayersRef = useRef([]);

    const deepClone = (value) => JSON.parse(JSON.stringify(value));

    const activeVectorTool = useMemo(() => window.getVectorToolDefinition ? window.getVectorToolDefinition(activeVectorToolId) : null, [activeVectorToolId]);
    const vectorCursor = activeVectorTool?.cursor || null;
    const vectorDrawMode = activeVectorToolId === 'select_draw'
        ? (vectorToolParams?.select_draw?.drawMode || 'polygon')
        : null;
    const isLightTheme = uiTheme === 'light';
    const showRiskGauges = Boolean(data && data.length > 0 && riskGaugeResult?.isRiskCalculated);

    const toggleUiTheme = () => {
        setUiTheme((prev) => prev === 'light' ? 'dark' : 'light');
    };

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', uiTheme === 'light' ? 'light' : 'dark');
        try {
            localStorage.setItem('uiTheme', uiTheme);
        } catch (error) {
            // no-op
        }
    }, [uiTheme]);

    const fitMapToBounds = (bounds) => {
        try {
            if (!bounds || !window.map || !window.map.fitBounds) return;
            window.map.fitBounds(bounds, { padding: [25, 25], maxZoom: 17 });
        } catch (error) {
            // no-op
        }
    };

    const getRasterBoundsFromGeoRaster = (georaster) => {
        if (!georaster) return null;
        const xmin = Number(georaster.xmin);
        const xmax = Number(georaster.xmax);
        const ymin = Number(georaster.ymin);
        const ymax = Number(georaster.ymax);
        if (![xmin, xmax, ymin, ymax].every((n) => Number.isFinite(n))) return null;
        return [[ymin, xmin], [ymax, xmax]];
    };

    const getDefaultImageBounds = () => {
        if (window.map && window.map.getBounds) {
            const b = window.map.getBounds();
            return [[b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()]];
        }
        return [[-33.56, -70.78], [-33.35, -70.52]];
    };

    const handleRasterUpload = async (file) => {
        if (!file) return;
        setRasterMessage('Procesando raster...');

        try {
            const ext = file.name.toLowerCase().split('.').pop();
            const rasterId = `raster_${Date.now()}`;

            if (ext === 'tif' || ext === 'tiff') {
                const parser = window.parseGeoraster || window.georaster;
                if (!parser) throw new Error('Motor GeoRaster no disponible.');
                const arrayBuffer = await file.arrayBuffer();
                const georaster = await parser(arrayBuffer);
                const bounds = getRasterBoundsFromGeoRaster(georaster) || getDefaultImageBounds();
                const bandCount = Number(georaster.numberOfRasters || georaster.values?.length || 1);

                const newRasterLayer = {
                    id: rasterId,
                    name: file.name,
                    type: 'geotiff',
                    georaster,
                    bounds,
                    visible: true,
                    opacity: 0.85,
                    processMode: 'original',
                    bandCount
                };

                setRasterLayers((prev) => [...prev, newRasterLayer]);
                setActiveRasterLayerId(rasterId);
                fitMapToBounds(bounds);
                setRasterMessage(`Raster cargado: ${file.name}`);
                return;
            }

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
                    bandCount: 3
                };
                setRasterLayers((prev) => [...prev, newRasterLayer]);
                setActiveRasterLayerId(rasterId);
                fitMapToBounds(bounds);
                setRasterMessage(`Imagen raster cargada: ${file.name}`);
                return;
            }

            throw new Error('Formato raster no soportado.');
        } catch (error) {
            setRasterMessage(`Error raster: ${error.message}`);
        }
    };

    const handleRasterLayerSelect = (layerId) => {
        setActiveRasterLayerId(layerId);
        const layer = rasterLayers.find((item) => item.id === layerId);
        if (layer?.bounds) fitMapToBounds(layer.bounds);
    };

    const handleRasterLayerFocus = (layerId) => {
        const layer = rasterLayers.find((item) => item.id === layerId);
        if (!layer?.bounds) {
            setRasterMessage('La capa raster no tiene extensión espacial válida.');
            return;
        }
        fitMapToBounds(layer.bounds);
        setRasterMessage(`Enfocado en ${layer.name}`);
    };

    const handleRasterProcess = (mode) => {
        const active = rasterLayers.find((layer) => layer.id === activeRasterLayerId);
        if (!active) {
            setRasterMessage('Seleccione una capa raster activa.');
            return;
        }

        if (mode !== 'invert' && active.type !== 'geotiff') {
            setRasterMessage('NDVI/NDWI/NDBR requieren GeoTIFF multibanda.');
            return;
        }

        const bandCount = Number(active.bandCount || 1);
        if ((mode === 'ndvi' || mode === 'ndwi') && bandCount < 4) {
            setRasterMessage('NDVI/NDWI requieren al menos 4 bandas (RGB+NIR).');
            return;
        }
        if (mode === 'ndbr' && bandCount < 5) {
            setRasterMessage('NDBR requiere al menos 5 bandas (NIR+SWIR).');
            return;
        }

        setIsRasterProcessing(true);
        setRasterLayers((prev) => prev.map((layer) => (
            layer.id === activeRasterLayerId
                ? { ...layer, processMode: mode, updatedAt: Date.now() }
                : layer
        )));
        setRasterMessage(`Procesamiento aplicado: ${mode.toUpperCase()}`);
        setTimeout(() => setIsRasterProcessing(false), 150);
    };

    useEffect(() => {
        rasterLayersRef.current = rasterLayers;
    }, [rasterLayers]);

    useEffect(() => {
        return () => {
            rasterLayersRef.current.forEach((layer) => {
                if (layer?.type === 'image' && layer.imageUrl?.startsWith('blob:')) {
                    URL.revokeObjectURL(layer.imageUrl);
                }
            });
        };
    }, []);

    const buildLayerFromGeoJSON = (base) => {
        if (!window.GisEngine?.normalizeLayer) {
            return {
                ...base,
                selectedFeatureIds: [],
                editable: true,
                crs: 'EPSG:4326'
            };
        }
        return window.GisEngine.normalizeLayer(base);
    };

    const getLayerById = (layerId) => gisLayers.find((layer) => layer.id === layerId) || null;

    useEffect(() => {
        if (!gisLayers.length) {
            if (activeLayerId) setActiveLayerId(null);
            return;
        }
        if (!activeLayerId || !gisLayers.some((layer) => layer.id === activeLayerId)) {
            setActiveLayerId(gisLayers[0].id);
        }
    }, [gisLayers, activeLayerId]);

    useEffect(() => {
        if (!rasterLayers.length) {
            if (activeRasterLayerId) setActiveRasterLayerId(null);
            return;
        }
        if (!activeRasterLayerId || !rasterLayers.some((layer) => layer.id === activeRasterLayerId)) {
            setActiveRasterLayerId(rasterLayers[rasterLayers.length - 1].id);
        }
    }, [rasterLayers, activeRasterLayerId]);

    useEffect(() => {
        setSelectedFeatureMap((prev) => {
            let changed = false;
            const next = { ...prev };

            gisLayers.forEach((layer) => {
                if (!next[layer.id]) {
                    next[layer.id] = deepClone(layer.selectedFeatureIds || []);
                    changed = true;
                }
            });

            Object.keys(next).forEach((layerId) => {
                if (!gisLayers.some((layer) => layer.id === layerId)) {
                    delete next[layerId];
                    changed = true;
                }
            });

            return changed ? next : prev;
        });
    }, [gisLayers]);

    const getSnapshot = () => ({
        gisLayers: deepClone(gisLayers),
        layerStyles: deepClone(layerStyles),
        selectedFeatureMap: deepClone(selectedFeatureMap),
        activeLayerId
    });

    const restoreSnapshot = (snapshot) => {
        if (!snapshot) return;
        setGisLayers(snapshot.gisLayers || []);
        setLayerStyles(snapshot.layerStyles || {});
        setSelectedFeatureMap(snapshot.selectedFeatureMap || {});
        setActiveLayerId(snapshot.activeLayerId || null);
    };

    const pushHistory = () => {
        setUndoStack((prev) => [...prev.slice(-39), getSnapshot()]);
        setRedoStack([]);
    };

    const applySelectionForLayer = (layerId, selectedIds) => {
        const ids = [...new Set(selectedIds || [])];
        setSelectedFeatureMap((prev) => ({ ...prev, [layerId]: ids }));
        setGisLayers((prev) => prev.map((layer) => (
            layer.id === layerId ? { ...layer, selectedFeatureIds: ids } : layer
        )));
    };

    const clearVectorDraft = () => {
        setVectorDraft(null);
        setVectorProgress(null);
    };

    const withSnapping = (coord) => {
        if (!window.GisEngine?.snapCoordinate) return coord;
        const candidates = snappingConfig.scope === 'all'
            ? gisLayers
            : gisLayers.filter((layer) => layer.id === activeLayerId);
        return window.GisEngine.snapCoordinate(coord, candidates, snappingConfig);
    };

    // Motor de Persistencia de Dibujo v2.3
    useEffect(() => {
        window.onMapDrawingComplete = (geoJson, type) => {
            const layerId = `drawn_${Date.now()}`;
            const name = `Dibujo ${type.toUpperCase()} ${new Date().toLocaleTimeString()}`;

            const normalizedLayer = buildLayerFromGeoJSON({
                id: layerId,
                name: name,
                geojsonData: geoJson,
                data: geoJson.features.map(f => f.properties),
                geometryType: type === 'risk' ? 'polygon' : type,
                editable: true
            });

            if (type === 'risk') {
                setRiskLayers(prev => [...prev, geoJson.features[0]]);
            } else {
                setGisLayers(prev => [...prev, normalizedLayer]);
                setLayerStyles(prev => ({ ...prev, [layerId]: getDefaultStyle(normalizedLayer.geometryType) }));
                setSelectedFeatureMap(prev => ({ ...prev, [layerId]: [] }));
                setActiveLayerId(layerId);
            }
            setDrawingMode(null);
        };
    }, []);

    const detectGeometryType = (geoJson) => {
        if (!geoJson || !geoJson.features || geoJson.features.length === 0) return 'point';
        const type = geoJson.features[0].geometry?.type;
        if (type?.includes('Point')) return 'point';
        if (type?.includes('Line')) return 'line';
        if (type?.includes('Polygon')) return 'polygon';
        return 'point';
    };

    const getDefaultStyle = (gType) => ({
        geometryType: gType,
        opacity: 0.8,
        visible: true,
        color: gType === 'polygon' ? '#38bdf8' : (gType === 'line' ? '#fbbf24' : '#f43f5e'),
        fillColor: gType === 'polygon' ? '#38bdf8' : '#38bdf8',
        radius: 6,
        weight: 3,
        fillOpacity: 0.5
    });

    const runLayerOperationDraft = (toolId) => {
        if (!activeLayerId) {
            setVectorMessage('Seleccione una capa activa para ejecutar la herramienta.');
            return null;
        }

        const activeLayer = getLayerById(activeLayerId);
        if (!activeLayer || !window.GisEngine) {
            setVectorMessage('No hay motor GIS disponible.');
            return null;
        }

        const params = vectorToolParams?.[toolId] || {};
        const selectedIds = selectedFeatureMap[activeLayerId] || [];
        const findLayer = (id) => gisLayers.find((layer) => layer.id === id);

        try {
            if (toolId === 'buffer') {
                const result = window.GisEngine.bufferLayer(activeLayer, params.distance, params.units);
                return {
                    type: 'layer_result',
                    sourceLayerId: activeLayer.id,
                    targetLayerId: activeLayer.id,
                    resultGeoJSON: result,
                    createOutputLayer: params.createOutputLayer !== false,
                    outputName: `${activeLayer.name} | Buffer`
                };
            }

            if (toolId === 'clip') {
                const mask = findLayer(params.overlayLayerId);
                if (!mask) throw new Error('Seleccione una capa mascara para Clip.');
                const result = window.GisEngine.clipLayer(activeLayer, mask);
                return {
                    type: 'layer_result',
                    sourceLayerId: activeLayer.id,
                    targetLayerId: activeLayer.id,
                    resultGeoJSON: result,
                    createOutputLayer: params.createOutputLayer !== false,
                    outputName: `${activeLayer.name} | Clip`
                };
            }

            if (toolId === 'intersect') {
                const overlay = findLayer(params.overlayLayerId);
                if (!overlay) throw new Error('Seleccione capa de interseccion.');
                const result = window.GisEngine.intersectLayers(activeLayer, overlay);
                return {
                    type: 'layer_result',
                    sourceLayerId: activeLayer.id,
                    targetLayerId: activeLayer.id,
                    resultGeoJSON: result,
                    createOutputLayer: params.createOutputLayer !== false,
                    outputName: `${activeLayer.name} | Intersect`
                };
            }

            if (toolId === 'union') {
                const overlay = findLayer(params.overlayLayerId);
                if (!overlay) throw new Error('Seleccione capa secundaria para Union.');
                const result = window.GisEngine.unionLayers(activeLayer, overlay);
                return {
                    type: 'layer_result',
                    sourceLayerId: activeLayer.id,
                    targetLayerId: activeLayer.id,
                    resultGeoJSON: result,
                    createOutputLayer: params.createOutputLayer !== false,
                    outputName: `${activeLayer.name} | Union`
                };
            }

            if (toolId === 'dissolve') {
                const result = window.GisEngine.dissolveLayer(activeLayer, params.field);
                return {
                    type: 'layer_result',
                    sourceLayerId: activeLayer.id,
                    targetLayerId: activeLayer.id,
                    resultGeoJSON: result,
                    createOutputLayer: params.createOutputLayer !== false,
                    outputName: `${activeLayer.name} | Dissolve`
                };
            }

            if (toolId === 'spatial_join') {
                const joinLayer = findLayer(params.joinLayerId);
                if (!joinLayer) throw new Error('Seleccione capa para Spatial Join.');
                const result = window.GisEngine.spatialJoin(activeLayer, joinLayer, {
                    predicate: params.predicate,
                    prefix: params.prefix,
                    strategy: params.strategy
                });
                return {
                    type: 'layer_result',
                    sourceLayerId: activeLayer.id,
                    targetLayerId: activeLayer.id,
                    resultGeoJSON: result,
                    createOutputLayer: params.createOutputLayer !== false,
                    outputName: `${activeLayer.name} | SpatialJoin`
                };
            }

            if (toolId === 'centroid') {
                const result = window.GisEngine.centroidLayer(activeLayer);
                return {
                    type: 'layer_result',
                    sourceLayerId: activeLayer.id,
                    targetLayerId: activeLayer.id,
                    resultGeoJSON: result,
                    createOutputLayer: params.createOutputLayer !== false,
                    outputName: `${activeLayer.name} | Centroid`
                };
            }

            if (toolId === 'multipart_to_singlepart') {
                const result = window.GisEngine.multipartToSinglepart(activeLayer);
                return {
                    type: 'layer_result',
                    sourceLayerId: activeLayer.id,
                    targetLayerId: activeLayer.id,
                    resultGeoJSON: result,
                    createOutputLayer: params.createOutputLayer !== false,
                    outputName: `${activeLayer.name} | Singlepart`
                };
            }

            if (toolId === 'simplify_geometry') {
                const result = window.GisEngine.simplifyLayer(activeLayer, params.tolerance, params.highQuality);
                return {
                    type: 'layer_result',
                    sourceLayerId: activeLayer.id,
                    targetLayerId: activeLayer.id,
                    resultGeoJSON: result,
                    createOutputLayer: params.createOutputLayer !== false,
                    outputName: `${activeLayer.name} | Simplify`
                };
            }

            if (toolId === 'repair_geometry') {
                const result = window.GisEngine.repairLayer(activeLayer);
                return {
                    type: 'layer_result',
                    sourceLayerId: activeLayer.id,
                    targetLayerId: activeLayer.id,
                    resultGeoJSON: result,
                    createOutputLayer: params.createOutputLayer !== false,
                    outputName: `${activeLayer.name} | Repair`
                };
            }

            if (toolId === 'merge_features') {
                const merge = window.GisEngine.mergeSelected(activeLayer, selectedIds);
                if (!merge.success) throw new Error(merge.message);
                return {
                    type: 'layer_update',
                    targetLayerId: activeLayer.id,
                    resultGeoJSON: merge.geojson,
                    message: merge.message
                };
            }

            if (toolId === 'delete_feature') {
                const result = window.GisEngine.deleteSelected(activeLayer, selectedIds);
                return {
                    type: 'layer_update',
                    targetLayerId: activeLayer.id,
                    resultGeoJSON: result,
                    message: `${selectedIds.length} entidades marcadas para eliminar.`
                };
            }

            if (toolId === 'select_by_attribute') {
                const ids = window.GisEngine.selectionByAttribute(activeLayer, params);
                const preview = {
                    type: 'FeatureCollection',
                    features: activeLayer.geojsonData.features.filter((f) => ids.includes(f.properties?.__fid))
                };
                return {
                    type: 'selection',
                    targetLayerId: activeLayer.id,
                    selectedIds: ids,
                    resultGeoJSON: preview,
                    message: `${ids.length} entidades cumplen el filtro.`
                };
            }

            if (toolId === 'select_spatial') {
                const sourceLayer = findLayer(params.sourceLayerId);
                if (!sourceLayer) throw new Error('Seleccione capa fuente para seleccion espacial.');
                const ids = window.GisEngine.selectionBySpatial(activeLayer, sourceLayer, params.predicate);
                const preview = {
                    type: 'FeatureCollection',
                    features: activeLayer.geojsonData.features.filter((f) => ids.includes(f.properties?.__fid))
                };
                return {
                    type: 'selection',
                    targetLayerId: activeLayer.id,
                    selectedIds: ids,
                    resultGeoJSON: preview,
                    message: `${ids.length} entidades seleccionadas espacialmente.`
                };
            }
        } catch (error) {
            setVectorMessage(error.message || 'No se pudo ejecutar la herramienta.');
            return null;
        }

        return null;
    };

    const previewActiveTool = () => {
        if (!activeVectorToolId) return;
        if (window.isMapInteractiveVectorTool?.(activeVectorToolId)) {
            setVectorMessage('Esta herramienta requiere interacción directa sobre el mapa.');
            return;
        }
        setVectorProgress({ label: 'Preview', value: 35 });
        const draft = runLayerOperationDraft(activeVectorToolId);
        if (draft) {
            setVectorDraft(draft);
            setVectorMessage(draft.message || `Preview listo: ${activeVectorTool?.name || activeVectorToolId}`);
        }
        setTimeout(() => setVectorProgress(null), 250);
    };

    const executeActiveTool = () => {
        if (!activeVectorToolId) return;
        if (window.isMapInteractiveVectorTool?.(activeVectorToolId)) {
            setVectorMessage('Use el mapa para construir el borrador y luego Apply.');
            return;
        }
        setVectorProgress({ label: 'Execute', value: 65 });
        const draft = runLayerOperationDraft(activeVectorToolId);
        if (draft) {
            setVectorDraft(draft);
            setVectorMessage(draft.message || `Resultado preparado para Apply.`);
        }
        setTimeout(() => setVectorProgress(null), 300);
    };

    const applyVectorDraft = () => {
        if (!vectorDraft) return;
        pushHistory();

        if (vectorDraft.type === 'selection') {
            applySelectionForLayer(vectorDraft.targetLayerId, vectorDraft.selectedIds || []);
            setVectorMessage(vectorDraft.message || 'Seleccion actualizada.');
            clearVectorDraft();
            return;
        }

        if (vectorDraft.type === 'layer_update') {
            const layer = getLayerById(vectorDraft.targetLayerId);
            if (!layer) {
                setVectorMessage('La capa objetivo no existe.');
                return;
            }
            const updated = buildLayerFromGeoJSON({
                ...layer,
                geojsonData: vectorDraft.resultGeoJSON
            });
            setGisLayers((prev) => prev.map((item) => item.id === layer.id ? updated : item));
            applySelectionForLayer(layer.id, []);
            const validation = window.GisEngine?.validateTopology ? window.GisEngine.validateTopology(updated) : { valid: true, issues: [] };
            setVectorMessage(validation.valid ? 'Cambios aplicados.' : `Aplicado con ${validation.issues.length} observaciones topologicas.`);
            clearVectorDraft();
            return;
        }

        if (vectorDraft.type === 'layer_result') {
            const sourceLayer = getLayerById(vectorDraft.sourceLayerId);
            if (!sourceLayer) return;

            if (vectorDraft.createOutputLayer) {
                const newLayerId = `tool_${Date.now()}`;
                const gType = detectGeometryType(vectorDraft.resultGeoJSON);
                const newLayer = buildLayerFromGeoJSON({
                    id: newLayerId,
                    name: vectorDraft.outputName || `${sourceLayer.name} | Resultado`,
                    geojsonData: vectorDraft.resultGeoJSON,
                    geometryType: gType,
                    editable: true,
                    crs: sourceLayer.crs || 'EPSG:4326'
                });
                setGisLayers((prev) => [...prev, newLayer]);
                setLayerStyles((prev) => ({ ...prev, [newLayerId]: getDefaultStyle(gType) }));
                setSelectedFeatureMap((prev) => ({ ...prev, [newLayerId]: [] }));
                setActiveLayerId(newLayerId);
                const validation = window.GisEngine?.validateTopology ? window.GisEngine.validateTopology(newLayer) : { valid: true, issues: [] };
                setVectorMessage(validation.valid ? 'Resultado agregado como nueva capa.' : `Nueva capa creada con ${validation.issues.length} observaciones topologicas.`);
            } else {
                const updated = buildLayerFromGeoJSON({
                    ...sourceLayer,
                    geojsonData: vectorDraft.resultGeoJSON
                });
                setGisLayers((prev) => prev.map((layer) => layer.id === sourceLayer.id ? updated : layer));
                applySelectionForLayer(sourceLayer.id, []);
                const validation = window.GisEngine?.validateTopology ? window.GisEngine.validateTopology(updated) : { valid: true, issues: [] };
                setVectorMessage(validation.valid ? 'Resultado aplicado sobre capa activa.' : `Aplicado con ${validation.issues.length} observaciones topologicas.`);
            }

            clearVectorDraft();
        }
    };

    const undo = () => {
        if (!undoStack.length) return;
        const current = getSnapshot();
        const previous = undoStack[undoStack.length - 1];
        setUndoStack((prev) => prev.slice(0, -1));
        setRedoStack((prev) => [...prev, current]);
        restoreSnapshot(previous);
        setVectorMessage('Undo aplicado.');
        clearVectorDraft();
    };

    const redo = () => {
        if (!redoStack.length) return;
        const current = getSnapshot();
        const next = redoStack[redoStack.length - 1];
        setRedoStack((prev) => prev.slice(0, -1));
        setUndoStack((prev) => [...prev, current]);
        restoreSnapshot(next);
        setVectorMessage('Redo aplicado.');
        clearVectorDraft();
    };

    const buildSelectionPreview = (layer, selectedIds, extraFeature = null) => {
        if (!layer) return null;
        const features = layer.geojsonData.features.filter((feature) => selectedIds.includes(feature.properties?.__fid));
        if (extraFeature) features.push(extraFeature);
        return { type: 'FeatureCollection', features };
    };

    const onVectorMapEvent = (event) => {
        if (!activeVectorToolId || !window.GisEngine) return;
        const toolId = activeVectorToolId;
        const activeLayer = getLayerById(activeLayerId);
        if (!activeLayer) return;

        if (toolId === 'select_feature') {
            if (event.type !== 'feature-click' || !event.featureId || !event.layerId) return;
            const layer = getLayerById(event.layerId);
            if (!layer) return;
            setActiveLayerId(layer.id);
            const base = vectorDraft?.type === 'selection' && vectorDraft.targetLayerId === layer.id
                ? (vectorDraft.selectedIds || [])
                : (selectedFeatureMap[layer.id] || []);
            const set = new Set(base);
            if (set.has(event.featureId)) set.delete(event.featureId);
            else set.add(event.featureId);
            const ids = Array.from(set);
            setVectorDraft({
                type: 'selection',
                targetLayerId: layer.id,
                selectedIds: ids,
                resultGeoJSON: buildSelectionPreview(layer, ids),
                message: `${ids.length} entidades en seleccion temporal.`
            });
            setVectorMessage('Use Apply para confirmar seleccion.');
            return;
        }

        if (toolId === 'split_feature') {
            if (event.type === 'feature-click' && event.layerId === activeLayerId) {
                setVectorInteraction((prev) => ({ ...prev, splitFeatureId: event.featureId }));
                setVectorMessage('Entidad objetivo seleccionada. Dibuje una linea de corte y finalice con doble click.');
                return;
            }

            if (event.type === 'draw-complete') {
                const snappedCoords = (event.coordinates || []).map((coord) => withSnapping(coord));
                if (snappedCoords.length < 2) return;
                const splitter = turf.lineString(snappedCoords, { split_source: true });

                const sourceLayer = (vectorDraft?.type === 'layer_update' && vectorDraft.targetLayerId === activeLayer.id)
                    ? { ...activeLayer, geojsonData: vectorDraft.resultGeoJSON }
                    : activeLayer;

                const fc = sourceLayer.geojsonData;

                // Determine target IDs: explicitly clicked feature OR all features intersected by the line
                let targetIds = [];
                if (vectorInteraction.splitFeatureId && fc.features.some(f => f.properties?.__fid === vectorInteraction.splitFeatureId)) {
                    targetIds = [vectorInteraction.splitFeatureId];
                } else {
                    targetIds = fc.features
                        .filter(f => {
                            try {
                                return turf.booleanIntersects(f, splitter);
                            } catch (e) { return false; }
                        })
                        .map(f => f.properties?.__fid);
                }

                if (targetIds.length === 0) {
                    setVectorMessage('El corte no intersecta ninguna entidad en la capa activa.');
                    return;
                }

                let currentFC = fc;
                let successCount = 0;
                let lastMessage = '';

                for (const fid of targetIds) {
                    const split = window.GisEngine.splitFeature({ ...sourceLayer, geojsonData: currentFC }, fid, splitter);
                    if (split.success) {
                        currentFC = split.geojson;
                        successCount++;
                        lastMessage = split.message;
                    }
                }

                if (successCount === 0) {
                    setVectorMessage('No se pudo dividir ninguna de las entidades intersectadas.');
                    return;
                }

                setVectorDraft({
                    type: 'layer_update',
                    targetLayerId: activeLayer.id,
                    resultGeoJSON: currentFC,
                    message: successCount > 1 ? `${successCount} entidades divididas.` : lastMessage
                });
                setVectorMessage(`Preview actualizado (${successCount} cortes). Puede realizar más cortes o Apply.`);
                return;
            }
        }

        if (toolId === 'edit_vertices' && event.type === 'map-click') {
            const snapped = withSnapping(event.coord);
            if (!vectorInteraction.pendingVertex) {
                const nearest = window.GisEngine.findNearestVertex(activeLayer, snapped, snappingConfig.toleranceMeters);
                if (!nearest) {
                    setVectorMessage('No se encontro vertice cercano.');
                    return;
                }
                setVectorInteraction((prev) => ({ ...prev, pendingVertex: nearest }));
                setVectorMessage('Vertice elegido. Haga click en la nueva posicion para previsualizar.');
                return;
            }

            const updatedGeoJSON = window.GisEngine.updateVertex(
                activeLayer,
                vectorInteraction.pendingVertex.featureId,
                vectorInteraction.pendingVertex.vertexRef,
                snapped
            );
            setVectorDraft({
                type: 'layer_update',
                targetLayerId: activeLayer.id,
                resultGeoJSON: updatedGeoJSON,
                message: 'Edicion de vertice lista para Apply.'
            });
            setVectorInteraction((prev) => ({ ...prev, pendingVertex: null }));
            setVectorMessage('Preview de edicion de vertices generado.');
            return;
        }

        if (['create_point', 'create_line', 'create_polygon'].includes(toolId) && event.type === 'draw-complete') {
            const snappedCoords = (event.coordinates || []).map((coord) => withSnapping(coord));
            const newFeature = window.GisEngine.createFeatureFromSketch(toolId, snappedCoords);
            if (!newFeature) {
                setVectorMessage('Geometria insuficiente para crear entidad.');
                return;
            }
            const merged = {
                type: 'FeatureCollection',
                features: [...activeLayer.geojsonData.features, newFeature]
            };
            const normalized = window.GisEngine.ensureFeatureIds(merged, activeLayer.id);
            setVectorDraft({
                type: 'layer_update',
                targetLayerId: activeLayer.id,
                resultGeoJSON: normalized,
                message: 'Nueva entidad lista para Apply.'
            });
            setVectorMessage('Preview de nueva entidad generado.');
            return;
        }

        if (toolId === 'select_draw' && event.type === 'draw-complete') {
            const snappedCoords = (event.coordinates || []).map((coord) => withSnapping(coord));
            const drawMode = vectorToolParams?.select_draw?.drawMode || 'polygon';
            const predicate = vectorToolParams?.select_draw?.predicate || 'intersects';
            let selector = null;
            if (drawMode === 'line') selector = turf.lineString(snappedCoords, { draw_selector: true });
            else {
                const ring = [...snappedCoords];
                if (ring.length < 3) return;
                const first = ring[0];
                const last = ring[ring.length - 1];
                if (first[0] !== last[0] || first[1] !== last[1]) ring.push(first);
                selector = turf.polygon([ring], { draw_selector: true });
            }

            const ids = window.GisEngine.selectionByGeometry(activeLayer, selector, predicate);
            setVectorDraft({
                type: 'selection',
                targetLayerId: activeLayer.id,
                selectedIds: ids,
                resultGeoJSON: buildSelectionPreview(activeLayer, ids, selector),
                message: `${ids.length} entidades seleccionadas por dibujo.`
            });
            setVectorMessage('Preview de seleccion por dibujo listo.');
        }
    };

    const activateVectorTool = (toolId) => {
        setDrawingMode(null);
        if (activeVectorToolId === toolId) {
            if (toolControllerRef.current) toolControllerRef.current.activeToolId = null;
            setActiveVectorToolId(null);
            setVectorInteraction({ splitFeatureId: null, pendingVertex: null });
            clearVectorDraft();
            setVectorMessage('Herramienta vectorial desactivada.');
            return;
        }
        if (toolControllerRef.current) toolControllerRef.current.activate(toolId);
        setActiveVectorToolId(toolId);
        setVectorInteraction({ splitFeatureId: null, pendingVertex: null });
        clearVectorDraft();
        const nextTool = window.getVectorToolDefinition ? window.getVectorToolDefinition(toolId) : null;
        setVectorMessage(nextTool ? `Herramienta activa: ${nextTool.name}` : 'Herramienta activa');
    };

    const updateToolParam = (toolId, key, value) => {
        setVectorToolParams((prev) => ({
            ...prev,
            [toolId]: {
                ...(prev[toolId] || {}),
                [key]: value
            }
        }));
    };

    const triggerPreview = () => {
        if (toolControllerRef.current) toolControllerRef.current.preview();
        previewActiveTool();
    };

    const triggerExecute = () => {
        if (toolControllerRef.current) toolControllerRef.current.execute();
        executeActiveTool();
    };

    const triggerCommit = () => {
        if (toolControllerRef.current) toolControllerRef.current.commit();
        applyVectorDraft();
    };

    useEffect(() => {
        if (!toolControllerRef.current && window.ToolController) {
            toolControllerRef.current = new window.ToolController();
        }
    }, []);

    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        setRiskGaugeResult(null);
        const name = file.name;
        const ext = name.toLowerCase().split('.').pop();
        const reader = new FileReader();

        const processGeoJSON = (g) => {
            const gType = detectGeometryType(g);
            const layerId = `layer_${Date.now()}`;
            const newLayer = buildLayerFromGeoJSON({
                id: layerId,
                name,
                geojsonData: g,
                data: g.features.map(f => f.properties),
                geometryType: gType,
                editable: true
            });
            setGisLayers(prev => [...prev, newLayer]);
            setLayerStyles(prev => ({ ...prev, [layerId]: getDefaultStyle(gType) }));
            setSelectedFeatureMap(prev => ({ ...prev, [layerId]: [] }));
            setActiveLayerId(layerId);
            setData(newLayer.data);
            setGeoJsonData(g);
        };

        reader.onload = async (ev) => {
            try {
                if (ext === 'csv') {
                    Papa.parse(ev.target.result, {
                        header: true, dynamicTyping: true, complete: res => {
                            const valid = res.data.filter(r => r.lat && (r.lng || r.lon));
                            const g = {
                                type: 'FeatureCollection',
                                features: valid.map((row, i) => ({
                                    type: 'Feature',
                                    geometry: { type: 'Point', coordinates: [row.lon || row.lng, row.lat] },
                                    properties: { ...row, id: i }
                                }))
                            };
                            processGeoJSON(g);
                        }
                    });
                } else if (ext === 'json' || ext === 'geojson') {
                    processGeoJSON(JSON.parse(ev.target.result));
                } else if (ext === 'zip') {
                    const g = await shp(ev.target.result);
                    processGeoJSON(Array.isArray(g) ? g[0] : g);
                }
            } catch (err) { alert("Error al cargar archivo: " + err.message); }
        };

        if (ext === 'zip') reader.readAsArrayBuffer(file);
        else reader.readAsText(file);
    };

    const removeLayer = (layerId) => {
        pushHistory();
        setGisLayers((prev) => prev.filter((layer) => layer.id !== layerId));
        setLayerStyles((prev) => {
            const next = { ...prev };
            delete next[layerId];
            return next;
        });
        setSelectedFeatureMap((prev) => {
            const next = { ...prev };
            delete next[layerId];
            return next;
        });
        if (selectedLayerId === layerId) setSelectedLayerId(null);
        if (activeLayerId === layerId) {
            const next = gisLayers.find((layer) => layer.id !== layerId);
            setActiveLayerId(next?.id || null);
        }
    };

    const selectedCount = (selectedFeatureMap[activeLayerId] || []).length;

    const clearDrawings = () => {
        pushHistory();
        const removedIds = gisLayers.filter((layer) => layer.id.startsWith('drawn_')).map((layer) => layer.id);
        const removedSet = new Set(removedIds);
        setRiskLayers([]);
        setRiskGaugeResult(null);
        setGisLayers((prev) => prev.filter((layer) => !removedSet.has(layer.id)));
        setLayerStyles((prev) => {
            const next = { ...prev };
            removedIds.forEach((id) => delete next[id]);
            return next;
        });
        setSelectedFeatureMap((prev) => {
            const next = { ...prev };
            removedIds.forEach((id) => delete next[id]);
            return next;
        });
        if (removedSet.has(activeLayerId)) {
            const nextLayer = gisLayers.find((layer) => !removedSet.has(layer.id));
            setActiveLayerId(nextLayer?.id || null);
        }
    };

    return (
        <div className={`relative min-h-screen bg-slate-950 text-slate-200 ui-theme-${uiTheme}`}>
            {/* Sidebar Contextual */}
            <div className={`sidebar ${isSidebarOpen ? '' : 'collapsed'}`}>
                {activeSidebar === 'main' ? (
                    <div className="animate-in slide-in-from-left-4">
                        <div className="flex items-center gap-3 mb-10 p-2">
                            <div className="w-12 h-12 bg-gradient-to-tr from-blue-700 to-indigo-600 rounded-xl flex items-center justify-center shadow-2xl shadow-blue-500/20 rotate-3">
                                <i className="bi bi-shield-check text-2xl text-white"></i>
                            </div>
                            <div>
                                <h2 className="font-black text-[10px] uppercase tracking-[0.4em] text-blue-500">GeoDesigner PRO</h2>
                                <h3 className="font-bold text-xl tracking-tight text-white">Console v12.5</h3>
                            </div>
                        </div>

                        <div className="space-y-6">
                            {showSymbolEditor ? (
                                <div className="animate-in slide-in-from-right-4">
                                    <button onClick={() => setShowSymbolEditor(false)} className="btn btn-xs btn-outline border-slate-700 w-full mb-4 text-[9px] uppercase font-black">
                                        <i className="bi bi-arrow-left"></i> Volver a Herramientas
                                    </button>
                                    <SymbolEditorPanel
                                        layer={gisLayers.find(l => l.id === selectedLayerId)}
                                        style={layerStyles[selectedLayerId]}
                                        setStyle={(newStyle) => setLayerStyles(prev => ({ ...prev, [selectedLayerId]: newStyle }))}
                                        onClose={() => setShowSymbolEditor(false)}
                                    />
                                </div>
                            ) : (
                                <>
                                    <div className="card border-blue-900/10 bg-blue-900/5">
                                        <h4 className="text-[10px] font-black text-blue-400 uppercase mb-4 flex items-center gap-2 tracking-widest">
                                            <i className="bi bi-vector-pen"></i> Herramientas de Dibujo SIG
                                        </h4>
                                        <div className="grid grid-cols-2 gap-2 mb-3">
                                            <button className={`btn btn-xs ${drawingMode === 'point' ? 'btn-primary' : 'btn-outline border-slate-800 text-[9px]'}`} onClick={() => { setActiveVectorToolId(null); clearVectorDraft(); setDrawingMode(drawingMode === 'point' ? null : 'point'); }}>
                                                <i className="bi bi-geo-alt-fill"></i> Punto
                                            </button>
                                            <button className={`btn btn-xs ${drawingMode === 'line' ? 'btn-primary' : 'btn-outline border-slate-800 text-[9px]'}`} onClick={() => { setActiveVectorToolId(null); clearVectorDraft(); setDrawingMode(drawingMode === 'line' ? null : 'line'); }}>
                                                <i className="bi bi-reception-4 rotate-90"></i> Línea
                                            </button>
                                            <button className={`btn btn-xs ${drawingMode === 'polygon' ? 'btn-primary' : 'btn-outline border-slate-800 text-[9px]'}`} onClick={() => { setActiveVectorToolId(null); clearVectorDraft(); setDrawingMode(drawingMode === 'polygon' ? null : 'polygon'); }}>
                                                <i className="bi bi-hexagon-fill"></i> Polígono
                                            </button>
                                            <button className={`btn btn-xs ${drawingMode === 'risk' ? 'btn-warning' : 'btn-outline border-slate-800 text-[9px]'}`} onClick={() => { setActiveVectorToolId(null); clearVectorDraft(); setDrawingMode(drawingMode === 'risk' ? null : 'risk'); }}>
                                                <i className="bi bi-exclamation-triangle-fill"></i> Riesgo
                                            </button>
                                        </div>
                                        <button className="btn btn-xs btn-outline btn-error w-full text-[9px]" onClick={clearDrawings}>
                                            <i className="bi bi-trash-fill"></i> Limpiar Dibujos
                                        </button>
                                    </div>

                                    <div className="card border-amber-900/10 bg-amber-900/5">
                                        <h4 className="text-[10px] font-black text-amber-500 uppercase mb-4 flex items-center gap-2">
                                            <i className="bi bi-lightning-charge-fill"></i> Simulador de Amenazas
                                        </h4>
                                        <div className="space-y-4">
                                            <div>
                                                <select className="select select-bordered select-xs w-full bg-slate-900 border-slate-800 text-[10px]" value={hazardType} onChange={e => setHazardType(e.target.value)}>
                                                    <option value="incendio">🔥 Incendio Forestal</option>
                                                    <option value="viento">💨 Viento Dinámico</option>
                                                    <option value="inundacion">🌊 Desborde / Inundación</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label className="flex justify-between text-[9px] font-bold text-gray-500 mb-2 uppercase">Dirección (Viento) <span>{hazardDirection}°</span></label>
                                                <input type="range" min="0" max="360" value={hazardDirection} onChange={e => setHazardDirection(Number(e.target.value))} className="range range-xs range-warning" />
                                            </div>
                                            <div>
                                                <label className="flex justify-between text-[9px] font-bold text-gray-500 mb-2 uppercase">Velocidad Flujo <span>{particleSpeed}%</span></label>
                                                <input type="range" min="10" max="100" value={particleSpeed} onChange={e => setParticleSpeed(Number(e.target.value))} className="range range-xs range-warning" />
                                            </div>
                                            <button className={`btn btn-sm w-full font-black ${isMovementActive ? 'btn-error animate-pulse' : 'btn-warning'}`} onClick={() => setIsMovementActive(!isMovementActive)}>
                                                {isMovementActive ? 'DETENER SIMULACIÓN' : 'INICIAR SIMULACIÓN'}
                                            </button>
                                        </div>
                                    </div>

                                    <div className="card">
                                        <h4 className="text-[10px] font-black text-gray-500 uppercase mb-4">Capas Cargadas</h4>
                                        <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                                            {gisLayers.length === 0 && <p className="text-[10px] text-gray-700 italic text-center py-4">Sin capas activas</p>}
                                            {gisLayers.map(l => (
                                                <div
                                                    key={l.id}
                                                    className={`flex justify-between items-center bg-slate-900/50 p-3 rounded-lg border transition-all group cursor-pointer ${activeLayerId === l.id ? 'border-cyan-500/60' : 'border-slate-800/50 hover:border-blue-500/30'}`}
                                                    onClick={() => setActiveLayerId(l.id)}
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: layerStyles[l.id]?.color }}></div>
                                                        <span className="text-[11px] font-bold truncate w-24 text-slate-300">{l.name}</span>
                                                    </div>
                                                    <div className="flex gap-2">
                                                        <button onClick={(e) => { e.stopPropagation(); setSelectedLayerId(l.id); setShowSymbolEditor(true); }} className="hover:text-blue-400 transition-colors"><i className="bi bi-palette-fill"></i></button>
                                                        <button onClick={(e) => { e.stopPropagation(); removeLayer(l.id); }} className="hover:text-red-400 transition-colors"><i className="bi bi-trash3-fill"></i></button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </>
                            )}



                            <div className="card bg-slate-900/20 border-slate-900/40">
                                <label className="text-[10px] font-black text-gray-600 uppercase mb-3 block">Cartografía Base</label>
                                <select className="select select-bordered select-xs w-full bg-slate-950 border-slate-800 text-gray-400" value={basemap} onChange={e => setBasemap(e.target.value)}>
                                    <option value="dark">Carto Dark (Default)</option>
                                    <option value="light">Carto Light</option>
                                    <option value="voyager">Voyager Exploration</option>
                                    <option value="satellite">Satélite Profesional (Esri/World)</option>
                                    <option value="terrain">Terreno (Esri Topo)</option>
                                </select>
                            </div>

                            <div className="mt-8 pt-6 border-t border-slate-800/50 text-center">
                                <p className="text-[8px] text-gray-600 font-bold uppercase tracking-tighter">Sincronización de Reportes SEIA Activa</p>
                            </div>
                        </div>
                    </div>
                ) : (
                    <RasterSidebar
                        onClose={() => setIsSidebarOpen(false)}
                        rasterLayers={rasterLayers}
                        setShowSpectrum={setShowSpectrum}
                        activeRasterLayerId={activeRasterLayerId}
                        onRasterUpload={handleRasterUpload}
                        onRasterLayerSelect={handleRasterLayerSelect}
                        onRasterLayerFocus={handleRasterLayerFocus}
                        onRasterProcess={handleRasterProcess}
                        rasterMessage={rasterMessage}
                        isRasterProcessing={isRasterProcessing}
                    />
                )}
            </div>

            {/* TAB SELECTORS (v14.0) */}
            <div className={`fixed left-0 top-1/4 z-[70] flex flex-col gap-2 transition-transform duration-500 ${isSidebarOpen ? 'translate-x-[360px]' : 'translate-x-0'}`}>
                <button
                    title="Capas SIG & Riesgo"
                    className={`p-4 rounded-r-2xl border border-l-0 shadow-2xl transition-all ${activeSidebar === 'main' ? 'bg-blue-600 border-blue-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-500'}`}
                    onClick={() => { setActiveSidebar('main'); setIsSidebarOpen(true); }}
                >
                    <i className="bi bi-layers-fill text-xl"></i>
                </button>
                <button
                    title="Análisis Raster & Sensores"
                    className={`p-4 rounded-r-2xl border border-l-0 shadow-2xl transition-all ${activeSidebar === 'raster' ? 'bg-indigo-600 border-indigo-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-500'}`}
                    onClick={() => { setActiveSidebar('raster'); setIsSidebarOpen(true); }}
                >
                    <i className="bi bi-image-fill text-xl"></i>
                </button>
                <button
                    className="p-3 bg-slate-950 border border-slate-800 text-blue-400 rounded-r-xl mt-4 hover:bg-slate-900 transition-colors"
                    onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                >
                    <i className={`bi bi-chevron-${isSidebarOpen ? 'left' : 'right'}`}></i>
                </button>
            </div>

            <div className={`main-content ${isSidebarOpen ? '' : 'expanded'} ${isVectorSidebarOpen ? 'vector-open' : ''}`}>
                <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-12">
                    <div>
                        <h1 className="text-6xl font-black bg-gradient-to-r from-white via-slate-400 to-slate-700 bg-clip-text text-transparent tracking-tighter mb-2">GEODESIGNER PRO</h1>
                        <p className="text-xs font-black text-slate-500 mt-2 flex items-center gap-2 uppercase tracking-[0.2em]">
                            <span className="flex h-2 w-2 relative">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                            </span>
                            Ingeniería & Análisis Ambiental SEIA v14.0
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={toggleUiTheme}
                            className="btn btn-sm btn-outline border-slate-700 text-[10px] font-black uppercase tracking-widest hover:border-blue-500 hover:text-blue-500"
                            title={isLightTheme ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'}
                        >
                            <i className={`bi ${isLightTheme ? 'bi-moon-stars-fill' : 'bi-brightness-high-fill'} text-base`}></i>
                            {isLightTheme ? 'Modo Oscuro' : 'Modo Claro'}
                        </button>
                        <label className="btn btn-primary px-10 border-none bg-gradient-to-br from-blue-600 to-indigo-700 hover:from-blue-500 hover:to-indigo-600 shadow-2xl shadow-blue-900/30 font-black tracking-widest text-xs transition-all hover:scale-105 active:scale-95">
                            <i className="bi bi-cloud-arrow-up-fill text-lg mr-2"></i> IMPORTAR DATASET
                            <input type="file" onChange={handleFileUpload} className="hidden" />
                        </label>
                    </div>
                </header>

                <window.Gauges data={data} isVisible={showRiskGauges} />

                <div className="mt-16">
                    <div className="flex items-center justify-between mb-8">
                        <h2 className="text-3xl font-black flex items-center gap-4 text-white uppercase italic">
                            <i className="bi bi-map-fill text-blue-500 drop-shadow-[0_0_10px_rgba(59,130,246,0.5)]"></i> Digital Twin Explorer
                        </h2>
                    </div>
                    <div className="h-[750px] w-full bg-slate-900 rounded-[2.5rem] border border-slate-800 shadow-[0_0_50px_rgba(0,0,0,0.5)] overflow-hidden relative group">
                        <BandSpectrumOverlay visible={showSpectrum} onClose={() => setShowSpectrum(false)} />
                        <window.MapView
                            data={data}
                            geoJsonData={geoJsonData}
                            basemap={basemap}
                            rasterLayers={rasterLayers}
                            activeRasterLayerId={activeRasterLayerId}
                            gisLayers={gisLayers}
                            layerStyles={layerStyles}
                            riskLayers={riskLayers}
                            drawingMode={drawingMode}
                            activeLayerId={activeLayerId}
                            selectedFeatureMap={selectedFeatureMap}
                            vectorPreview={vectorDraft ? { geojson: vectorDraft.resultGeoJSON } : null}
                            vectorToolId={activeVectorToolId}
                            vectorDrawMode={vectorDrawMode}
                            vectorCursor={vectorCursor}
                            onVectorMapEvent={onVectorMapEvent}
                            isMovementActive={isMovementActive}
                            hazardType={hazardType}
                            hazardDirection={hazardDirection}
                            particleSpeed={particleSpeed}
                        />
                    </div>
                </div>

                <div className="mt-12 flex flex-col items-center">
                    <button
                        onClick={() => setIsCalcOpen(!isCalcOpen)}
                        className="bg-slate-900 border-x border-t border-slate-800 px-10 py-3 rounded-t-3xl text-[10px] font-black uppercase tracking-[0.3em] text-blue-400 hover:text-white transition-all shadow-2xl flex items-center gap-4 group"
                    >
                        <i className={`bi bi-calculator-fill transition-transform ${isCalcOpen ? 'rotate-180' : ''}`}></i>
                        {isCalcOpen ? 'Ocultar Terminal de Cálculo' : 'Desplegar Terminal Científica'}
                        <i className={`bi bi-chevron-${isCalcOpen ? 'down' : 'up'} opacity-50`}></i>
                    </button>

                    <div className={`w-full transition-all duration-700 ease-in-out overflow-hidden ${isCalcOpen ? 'max-h-[1200px] opacity-100' : 'max-h-0 opacity-0'}`}>
                        <window.CalculadoraAmbiental
                            data={data}
                            onModelCreated={(hull) => setRiskLayers(prev => [...prev, hull])}
                            onRiskResult={(riskPayload) => setRiskGaugeResult({ isRiskCalculated: true, ...riskPayload })}
                        />
                    </div>
                </div>
            </div>

            <window.VectorToolsSidebar
                isOpen={isVectorSidebarOpen}
                onToggleOpen={() => setIsVectorSidebarOpen(!isVectorSidebarOpen)}
                categories={window.VectorToolCatalog || []}
                activeToolId={activeVectorToolId}
                onActivateTool={activateVectorTool}
                params={vectorToolParams}
                onParamChange={updateToolParam}
                onPreview={triggerPreview}
                onExecute={triggerExecute}
                onCommit={triggerCommit}
                onResetDraft={clearVectorDraft}
                activeLayerId={activeLayerId}
                layers={gisLayers}
                onSelectActiveLayer={(id) => setActiveLayerId(id || null)}
                canApply={Boolean(vectorDraft)}
                hasPreview={Boolean(vectorDraft)}
                progress={vectorProgress}
                onUndo={undo}
                onRedo={redo}
                canUndo={undoStack.length > 0}
                canRedo={redoStack.length > 0}
                message={vectorMessage}
                snapping={snappingConfig}
                onSnappingChange={setSnappingConfig}
                selectedCount={selectedCount}
            />
        </div>
    );
}

// ESTILOS DE INTERFAZ PREMIUM
const style = document.createElement('style');
style.innerHTML = `
    .sidebar { background: #020617; border-right: 1px solid #1e293b; padding: 2.5rem; height: 100vh; position: fixed; width: 360px; transition: all 0.5s cubic-bezier(0.4, 0, 0.2, 1); z-index: 50; overflow-y: auto; box-shadow: 20px 0 50px rgba(0,0,0,0.3); }
    .sidebar.collapsed { transform: translateX(-360px); }
    .main-content { margin-left: 360px; padding: 4rem; transition: margin-left 0.5s cubic-bezier(0.4, 0, 0.2, 1); min-height: 100vh; position: relative; z-index: 10; background-image: radial-gradient(circle at top right, #0f172a, #020617); }
    .main-content.expanded { margin-left: 0; }
    .main-content.vector-open { margin-right: 360px; transition: margin-right 0.45s cubic-bezier(0.4, 0, 0.2, 1); }
    .sidebar-toggle { position: fixed; left: 360px; top: 2rem; z-index: 60; transition: all 0.5s cubic-bezier(0.4, 0, 0.2, 1); background: #1e293b; border: 1px solid #334155; color: #38bdf8; padding: 1rem; border-radius: 0 1.5rem 1.5rem 0; cursor: pointer; box-shadow: 10px 0 30px rgba(0,0,0,0.4); }
    .sidebar-toggle:hover { background: #2e3b55; color: #fff; }
    .sidebar-toggle.collapsed { left: 0; }
    .card { background: #0f172a; border-radius: 2rem; padding: 1.75rem; margin-bottom: 2rem; border: 1px solid #1e293b; transition: all 0.4s ease; }
    .card:hover { border-color: #334155; transform: translateY(-4px); box-shadow: 0 20px 40px rgba(0,0,0,0.2); }
    .calc-button { height: 85px; background: #020617; border: 1px solid #1e293b; border-radius: 1.5rem; cursor: pointer; display: flex; flex-direction: column; justify-content: center; align-items: center; transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1); color: #64748b; }
    .calc-button:hover { background: #1e293b; border-color: #38bdf8; color: #fff; transform: translateY(-2px); }
    .calc-button.active { background: #1e3a8a; border-color: #3b82f6; color: #fff; box-shadow: 0 0 30px rgba(59,130,246,0.3); }
    .calc-button i { font-size: 30px; margin-bottom: 6px; }
    .calc-button span { font-size: 0.65rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; color: inherit; }
    .ui-theme-light { background: #f8fafc !important; color: #0f172a !important; }
    .ui-theme-light .main-content { background-image: radial-gradient(circle at top right, #f8fafc, #e2e8f0) !important; }
    .ui-theme-light .sidebar,
    .ui-theme-light .vector-sidebar { background: #ffffff !important; border-color: #cbd5e1 !important; box-shadow: 12px 0 30px rgba(15, 23, 42, 0.08) !important; }
    .ui-theme-light .card { background: #f8fafc !important; border-color: #cbd5e1 !important; }
    .ui-theme-light .bg-slate-950,
    .ui-theme-light .bg-slate-900,
    .ui-theme-light .bg-slate-900\\/50,
    .ui-theme-light .bg-slate-900\\/40,
    .ui-theme-light .bg-slate-900\\/20 { background-color: #f8fafc !important; }
    .ui-theme-light .text-white { color: #0f172a !important; }
    .ui-theme-light .text-slate-500,
    .ui-theme-light .text-slate-600,
    .ui-theme-light .text-slate-400,
    .ui-theme-light .text-gray-500,
    .ui-theme-light .text-gray-600,
    .ui-theme-light .text-gray-700 { color: #334155 !important; }
    .ui-theme-light .btn-outline { border-color: #94a3b8 !important; color: #0f172a !important; }
    .ui-theme-light .sidebar-toggle,
    .ui-theme-light .vector-sidebar-toggle { background: #e2e8f0 !important; border-color: #94a3b8 !important; color: #0f172a !important; }
    .ui-theme-light .radial-progress { background-color: #e2e8f0 !important; }
    ::-webkit-scrollbar { width: 5px; }
    ::-webkit-scrollbar-track { background: transparent; }
    ::-webkit-scrollbar-thumb { background: #1e293b; border-radius: 10px; }
`;
document.head.appendChild(style);

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
