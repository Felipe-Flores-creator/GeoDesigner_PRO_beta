/**
 * GEODESIGNER PRO 12.5 - MASTER ARCHITECTURE
 * -------------------------------------------
 * Versión de Alta Fidelidad Restaurada (Rollback a v12.5 Stable).
 */

const { useState, useEffect, useRef, useMemo } = React;

// ========================================================================
// COMPONENTE: LABEL EDITOR PANEL (Motor de Etiquetado Profesional)
// ========================================================================
function LabelEditorPanel({ style, setStyle, isOpen, onToggleOpen, layers }) {
    const updateStyle = (key, value) => setStyle({ ...style, [key]: value });
    const updateSubStyle = (section, key, value) => {
        setStyle({ ...style, [section]: { ...style[section], [key]: value } });
    };

    return (
        <>
            <div className={`label-sidebar ${isOpen ? '' : 'collapsed'}`}>
                <div className="flex justify-between items-center mb-8 border-b border-slate-800 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="w-11 h-11 bg-indigo-500/20 rounded-xl flex items-center justify-center border border-indigo-500/40 shadow-xl shadow-indigo-500/10">
                            <i className="bi bi-fonts text-indigo-400 text-xl"></i>
                        </div>
                        <div>
                            <h3 className="text-[10px] font-black text-white uppercase tracking-[0.3em]">Labeling Lab</h3>
                            <p className="text-lg font-black tracking-tight text-white leading-tight">GIS Styles</p>
                        </div>
                    </div>
                    <button onClick={onToggleOpen} className="btn btn-ghost btn-xs text-gray-400 hover:text-white">
                        <i className={`bi bi-chevron-${isOpen ? 'right' : 'left'}`}></i>
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar space-y-6">
                    {/* Toggle Principal */}
                    <div className="flex items-center justify-between p-4 bg-indigo-500/5 rounded-2xl border border-indigo-500/20 mb-2">
                        <span className="text-[9px] font-black uppercase text-indigo-300 tracking-widest">Habilitar Etiquetado</span>
                        <input
                            type="checkbox"
                            className="toggle toggle-indigo toggle-sm"
                            checked={style.enabled}
                            onChange={(e) => updateStyle('enabled', e.target.checked)}
                        />
                    </div>

                    <div className="space-y-6">
                        {/* Section: Typography */}
                        <div className="collapse collapse-arrow bg-slate-950/40 border border-slate-800/50 rounded-2xl">
                            <input type="checkbox" defaultChecked />
                            <div className="collapse-title text-[9px] font-black uppercase tracking-widest text-indigo-400 flex items-center gap-3">
                                <i className="bi bi-type"></i> Typography & Expression
                            </div>
                            <div className="collapse-content space-y-4">
                                <div className="space-y-2">
                                    <label className="text-[8px] font-black text-gray-500 uppercase">Input Expression</label>
                                    <input
                                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-[10px] font-mono text-indigo-300 outline-none focus:border-indigo-500 transition-colors"
                                        value={style.expression}
                                        onChange={(e) => updateStyle('expression', e.target.value)}
                                        placeholder="$feature.name"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <label className="text-[8px] font-black text-gray-500 uppercase">Text Color</label>
                                        <input type="color" className="w-full h-8 rounded-lg bg-transparent border-none" value={style.font.color} onChange={(e) => updateSubStyle('font', 'color', e.target.value)} />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[8px] font-black text-gray-500 uppercase">Font Size ({style.font.size}px)</label>
                                        <input type="range" min="8" max="32" step="1" className="range range-indigo range-xs" value={style.font.size} onChange={(e) => updateSubStyle('font', 'size', parseInt(e.target.value))} />
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Section: Placement & Conflict */}
                        <div className="collapse collapse-arrow bg-slate-950/40 border border-slate-800/50 rounded-2xl">
                            <input type="checkbox" />
                            <div className="collapse-title text-[9px] font-black uppercase tracking-widest text-emerald-400 flex items-center gap-3">
                                <i className="bi bi-arrows-move"></i> Placement & Conflict
                            </div>
                            <div className="collapse-content space-y-4">
                                <div className="space-y-2">
                                    <label className="text-[8px] font-black text-gray-500 uppercase">Global Rotation ({style.placement.rotation}°)</label>
                                    <input type="range" min="0" max="360" step="1" className="range range-emerald range-xs" value={style.placement.rotation} onChange={(e) => updateSubStyle('placement', 'rotation', parseInt(e.target.value))} />
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-[9px] font-bold text-gray-400 uppercase">Evitar Superposición</span>
                                    <div className="rating rating-xs">
                                        <input type="checkbox" className="checkbox checkbox-xs checkbox-emerald" checked={!style.placement.allowOverlap} onChange={(e) => updateSubStyle('placement', 'allowOverlap', !e.target.checked)} />
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Section: Effects (Halo / Buffers) */}
                        <div className="collapse collapse-arrow bg-slate-950/40 border border-slate-800/50 rounded-2xl">
                            <input type="checkbox" />
                            <div className="collapse-title text-[9px] font-black uppercase tracking-widest text-cyan-400 flex items-center gap-3">
                                <i className="bi bi-layers"></i> Advanced Effects (Halo)
                            </div>
                            <div className="collapse-content space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <label className="text-[8px] font-black text-gray-500 uppercase">Halo Color</label>
                                        <input type="color" className="w-full h-8 rounded-lg bg-transparent border-none" value={style.halo.color} onChange={(e) => updateSubStyle('halo', 'color', e.target.value)} />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[8px] font-black text-gray-500 uppercase">Halo Size ({style.halo.size}px)</label>
                                        <input type="range" min="0" max="10" step="0.5" className="range range-cyan range-xs" value={style.halo.size} onChange={(e) => updateSubStyle('halo', 'size', parseFloat(e.target.value))} />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="mt-auto p-4 bg-amber-500/5 border border-amber-500/20 rounded-2xl">
                        <div className="flex gap-3">
                            <i className="bi bi-info-circle-fill text-amber-500 text-xs"></i>
                            <p className="text-[8px] font-medium text-amber-200/60 leading-relaxed uppercase tracking-wider">
                                El motor de etiquetado utiliza indexación espacial R-Tree para optimizar el rendimiento y evitar colisiones visuales.
                            </p>
                        </div>
                    </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-800 text-center">
                    <p className="text-[8px] text-gray-700 font-black uppercase tracking-widest italic leading-none">Label Core Engine v12.7</p>
                </div>
            </div>

            <button
                className={`label-sidebar-toggle ${isOpen ? '' : 'collapsed'}`}
                title={isOpen ? 'Cerrar panel de etiquetado' : 'Abrir panel de etiquetado'}
                onClick={onToggleOpen}
            >
                <i className={`bi bi-chevron-${isOpen ? 'right' : 'left'}`}></i>
            </button>
        </>
    );
}

// ========================================================================
// COMPONENTE: SYMBOL EDITOR PANEL (Gestión de Simbología)
// ========================================================================
function SymbolEditorPanel({ layer, style, setStyle, onClose, featureId }) {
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

            <div className="text-[9px] text-gray-500 uppercase font-black mb-1 truncate italic">
                Capa: {layer.name}
            </div>
            {featureId && (
                <div className="text-[10px] text-blue-400 uppercase font-black mb-4 truncate italic border-b border-slate-800 pb-2">
                    Editando Entidad: {featureId}
                </div>
            )}
            {!featureId && <div className="border-b border-slate-800 mb-4"></div>}

            <div className="bg-slate-950/50 border border-slate-800/50 p-4 rounded-xl mb-6 flex flex-col items-center justify-center">
                <div className="text-[8px] uppercase font-bold text-gray-600 mb-3 tracking-widest text-center">Previsualización</div>
                <div
                    className={`transition-all shadow-[0_0_20px_rgba(0,0,0,0.5)] flex items-center justify-center relative ${style.animate !== false ? (
                        style.animationType === 'rotate' ? 'animate-spin' :
                            style.animationType === 'float' ? 'preview-float' :
                                style.animationType === 'glow_pulse' ? 'preview-glow-sync' : ''
                    ) : ''}`}
                    style={{
                        width: style.geometryType === 'point' ? '60px' : '100%',
                        height: style.geometryType === 'point' ? '60px' : '12px',
                        backgroundColor: (style.geometryType === 'polygon' ? style.fillColor : (style.geometryType === 'line' ? 'transparent' : style.color)),
                        opacity: style.opacity,
                        borderRadius: style.shape === 'circle' ? '50%' : '4px',
                        border: (style.geometryType === 'point' && !['fire_station', 'hospital_zone', 'location_pin', 'control_station', 'vivienda_node', 'crime_hud', 'tree_top_view', 'mass_removal_risk', 'last_seen_beacon', 'energy_node', 'mining_capture', 'pvc_cross', 'endangered_species', 'nuclear_site', 'industrial_zone', 'school_zone', 'shop_zone', 'restricted_zone', 'animal_spot', 'hq_node', 'damaged_house', 'vulnerable_house', 'planta'].includes(style.symbolType)) || style.geometryType === 'polygon' ? `${style.weight || 1}px solid ${style.color || '#fff'}` : 'none',
                        boxShadow: style.symbolType === 'cyber_polygon' ? `0 0 15px ${style.color || '#00FFFF'}` : (['cyber_circles_red', 'white_marble', 'disease_virus'].includes(style.symbolType) ? `0 0 15px ${style.color || (style.symbolType === 'white_marble' ? '#CCC' : (style.symbolType === 'disease_virus' ? '#00FF00' : '#FF0000'))}` : 'none'),
                        backgroundImage: style.symbolType === 'cultivo_planta' ? 'radial-gradient(circle, #00FF88 2px, transparent 2px)' : (style.symbolType === 'cyber_circles_red' ? `radial-gradient(circle, ${style.color || '#FF0000'} 2px, transparent 2px)` : (style.symbolType === 'white_marble' ? 'linear-gradient(45deg, #F5F5F5 25%, transparent 25%, transparent 75%, #F5F5F5 75%, #F5F5F5), linear-gradient(45deg, #F5F5F5 25%, #D3D3D3 25%, #D3D3D3 75%, #F5F5F5 75%, #F5F5F5)' : (style.symbolType === 'disease_virus' ? `radial-gradient(circle, #00FF00 2px, transparent 2px), radial-gradient(circle, #00FF00 1px, transparent 1px)` : 'none'))),
                        backgroundSize: style.symbolType === 'white_marble' ? '20px 20px' : (style.symbolType === 'disease_virus' ? '15px 15px, 20px 20px' : '10px 10px'),
                        borderTop: style.geometryType === 'line' ? `${style.weight}px ${style.dashArray ? 'dashed' : 'solid'} ${style.color}` : undefined,
                        '--glow-color': style.color || '#00f2ff'
                    }}
                >
                    {style.animate !== false && style.animationType === 'ripple' && <div className="preview-ripple" style={{ color: style.color }}></div>}
                    {style.animate !== false && style.animationType === 'pulse' && <div className="preview-ripple" style={{ color: style.color, animationDuration: '1s' }}></div>}
                    {style.symbolType === 'fire_station' && <i className="bi bi-shield-fill-exclamation text-white text-2xl"></i>}
                    {style.symbolType === 'hospital_zone' && <i className="bi bi-heart-pulse-fill text-cyan-400 text-2xl"></i>}
                    {style.symbolType === 'location_pin' && <i className="bi bi-geo-alt-fill text-blue-500 text-2xl"></i>}
                    {style.symbolType === 'control_station' && <i className="bi bi-broadcast text-cyan-500 text-2xl"></i>}
                    {style.symbolType === 'vivienda_node' && <i className="bi bi-house-door-fill text-cyan-400 text-2xl"></i>}
                    {style.symbolType === 'crime_hud' && <span className="text-2xl">Ã°Å¸â€™â‚¬</span>}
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
                    {style.symbolType === 'planta' && <i className="bi bi-flower2 text-green-400 text-2xl" style={{ filter: 'drop-shadow(0 0 10px rgba(0,255,136,0.8))' }}></i>}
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
                                { id: 'crime_hud', label: 'Alerta de Crimen', emoji: 'Ã°Å¸â€™â‚¬' },
                                { id: 'tree_top_view', label: 'ÃƒÂrbol (Vista Cenital)', icon: 'bi-tree-fill text-green-500' },
                                { id: 'mass_removal_risk', label: 'Riesgo Remoción', icon: 'bi-exclamation-triangle-fill text-yellow-500' },
                                { id: 'last_seen_beacon', label: 'ÃƒÅ¡ltimo Avistamiento', icon: 'bi-radar text-red-500' },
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

                {style.geometryType === 'polygon' && (
                    <div className="space-y-4">
                        <div className="space-y-3">
                            <label className="block text-[9px] uppercase font-black text-gray-500 tracking-tighter">Tipo de Relleno (Polígono)</label>
                            <div className="grid grid-cols-1 gap-2 max-h-40 overflow-y-auto pr-2 custom-scrollbar">
                                {[
                                    { id: 'default', label: 'Relleno Sólido', icon: 'bi-square-fill' },
                                    { id: 'cultivo_planta', label: 'Zona de Cultivo (Plantas)', icon: 'bi-grid-3x3-gap-fill text-green-400' },
                                    { id: 'cyber_polygon', label: 'Polígono Cyberpunk (Glow)', icon: 'bi-gem text-cyan-400 animate-pulse' },
                                    { id: 'ocean_depth', label: 'Mar Profundo (Cyberpunk)', icon: 'bi-water text-blue-500 animate-pulse' },
                                    { id: 'neural_network', label: 'Red Neuronal (Nodos)', icon: 'bi-diagram-3-fill text-pink-400' },
                                    { id: 'organic_forest', label: 'Bosque Orgánico (Cenital)', icon: 'bi-tree-fill text-green-600' },
                                    { id: 'cyber_lagoon', label: 'Laguna Cyberpunk (Partículas)', icon: 'bi-water text-cyan-400' },
                                    { id: 'cyber_circles_red', label: 'Círculos Rojos Cyberpunk', icon: 'bi-record-circle-fill text-red-500' },
                                    { id: 'white_marble', label: 'Mármol Blanco (Textura)', icon: 'bi-square-fill text-slate-100 border' },
                                    { id: 'disease_virus', label: 'Zona de Virus (Cyberpunk)', icon: 'bi-virus text-green-500 animate-pulse' }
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

                    {/* Motor de Animación Avanzado */}
                    {(style.geometryType === 'point' || style.geometryType === 'line' || style.geometryType === 'polygon') && (
                        <div className="pt-4 border-t border-slate-800/50 mt-4 space-y-4 bg-slate-900/40 p-3 rounded-xl">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <i className="bi bi-magic text-blue-400 text-xs"></i>
                                    <label className="text-[9px] uppercase font-black text-blue-400 tracking-widest">Motor de Animación</label>
                                </div>
                                <input
                                    type="checkbox"
                                    className="toggle toggle-xs toggle-info"
                                    checked={style.animate !== false}
                                    onChange={e => updateStyle('animate', e.target.checked)}
                                />
                            </div>

                            {style.animate !== false && (
                                <div className="space-y-4 animate-in fade-in zoom-in-95 duration-300">
                                    <div className="space-y-2">
                                        <label className="block text-[8px] uppercase font-black text-gray-600 tracking-tighter">Efecto Cinemático</label>
                                        <select
                                            className="select select-bordered select-xs w-full bg-slate-950 border-slate-800 text-[10px] h-7"
                                            value={style.animationType || 'default'}
                                            onChange={(e) => updateStyle('animationType', e.target.value)}
                                        >
                                            <option value="default">Estándar / Propio</option>
                                            <option value="pulse">Pulse (Aura Dinámica)</option>
                                            <option value="ripple">Ripple (Ondas Concéntricas)</option>
                                            <option value="float">Float (Levitación)</option>
                                            <option value="rotate">Rotation (Spin)</option>
                                            <option value="glow_pulse">Glow Sync (Brillo Rítmico)</option>
                                        </select>
                                    </div>

                                    <div className="space-y-2">
                                        <label className="flex justify-between text-[8px] uppercase font-black text-gray-600 tracking-tighter">
                                            Velocidad <span>{style.animationSpeed || 1}x</span>
                                        </label>
                                        <input
                                            type="range" min="0.1" max="5" step="0.1"
                                            value={style.animationSpeed || 1}
                                            onChange={e => updateStyle('animationSpeed', Number(e.target.value))}
                                            className="range range-xs range-info"
                                        />
                                    </div>

                                    <div className="space-y-2">
                                        <label className="flex justify-between text-[8px] uppercase font-black text-gray-600 tracking-tighter">
                                            Intensidad / Amplitud <span>{style.animationIntensity || 1}x</span>
                                        </label>
                                        <input
                                            type="range" min="0.1" max="2" step="0.1"
                                            value={style.animationIntensity || 1}
                                            onChange={e => updateStyle('animationIntensity', Number(e.target.value))}
                                            className="range range-xs range-info"
                                        />
                                    </div>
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
                            NDBR (ÃƒÂreas Quemadas) <i className="bi bi-fire text-orange-500"></i>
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
                            ÃƒÂLGEBRA DE CAPAS (+)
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
function BasemapSelector({ basemap, setBasemap, inline = false }) {
    const [isOpen, setIsOpen] = useState(false);
    const options = [
        { id: 'dark', name: 'Carto Dark (Default)', icon: 'bi-moon-stars-fill' },
        { id: 'light', name: 'Carto Light', icon: 'bi-brightness-high-fill' },
        { id: 'voyager', name: 'Voyager Exploration', icon: 'bi-compass-fill' },
        { id: 'satellite', name: 'Satelite Profesional', icon: 'bi-globe-americas' },
        { id: 'terrain', name: 'Terreno (Esri Topo)', icon: 'bi-geo-alt-fill' },
    ];

    if (inline) {
        return (
            <div className="relative flex items-center gap-2">
                <button
                    onClick={() => setIsOpen(!isOpen)}
                    className={`h-7 px-2 rounded-lg flex items-center gap-1.5 shadow-sm transition-all duration-300 border text-[8px] font-black uppercase tracking-[0.12em] ${isOpen ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-900/90 border-slate-700 text-blue-400 hover:bg-slate-800 hover:text-blue-300'}`}
                    title="Cambiar Mapa Base"
                >
                    <i className="bi bi-layers-half text-[10px]"></i>
                    Mapa Base
                    <i className={`bi bi-chevron-${isOpen ? 'up' : 'down'} text-[9px]`}></i>
                </button>

                {isOpen && (
                    <div className="absolute top-full mt-2 left-0 bg-slate-900/95 backdrop-blur-md rounded-xl border border-slate-700 p-2 flex flex-col gap-1 w-56 shadow-2xl animate-in fade-in slide-in-from-top-2 origin-top-left z-[1200]">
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

function LocationSearchInline() {
    const [query, setQuery] = useState('');
    const [isSearching, setIsSearching] = useState(false);

    const handleSearch = async (e) => {
        if (e) e.preventDefault();
        const trimmed = query.trim();
        if (!trimmed || isSearching) return;
        setIsSearching(true);
        try {
            const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(trimmed)}&limit=1`);
            const results = await response.json();
            if (results && results.length > 0 && window.map) {
                const { lat, lon } = results[0];
                window.map.flyTo([parseFloat(lat), parseFloat(lon)], 15, { animate: true, duration: 1.6 });
            }
        } catch (error) {
            console.error('[GEOSEARCH]', error);
        } finally {
            setIsSearching(false);
        }
    };

    return (
        <form onSubmit={handleSearch} className="flex items-center gap-2">
            <div className="relative">
                <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Buscar zona..."
                    className="h-7 w-52 bg-slate-900 border border-slate-700 rounded-lg pl-8 pr-2 text-[9px] font-black uppercase tracking-[0.08em] text-slate-200 outline-none focus:border-blue-500"
                />
                <i className="bi bi-search absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-500"></i>
            </div>
            <button
                type="submit"
                disabled={isSearching}
                className="btn btn-xs h-7 min-h-0 px-3 text-[9px] font-black uppercase tracking-[0.12em]"
            >
                {isSearching ? 'Buscando...' : 'Ir'}
            </button>
        </form>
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
    const [isAgroSidebarOpen, setIsAgroSidebarOpen] = useState(false);
    const [isVideoBuilderOpen, setIsVideoBuilderOpen] = useState(false);
    const [isTruckSidebarOpen, setIsTruckSidebarOpen] = useState(false);
    const [isReportSidebarOpen, setIsReportSidebarOpen] = useState(false);
    const [isReportPreviewOpen, setIsReportPreviewOpen] = useState(false);
    const [isAgroTableOpen, setIsAgroTableOpen] = useState(false);
    const [isGisTableOpen, setIsGisTableOpen] = useState(false);
    const [isCalcOpen, setIsCalcOpen] = useState(false);
    const [isSelectionMode, setIsSelectionMode] = useState(false);
    const [selectionType, setSelectionType] = useState('click'); // 'click' | 'lasso'
    const [activeTopRibbon, setActiveTopRibbon] = useState(null); // 'search' | 'basemap' | null
    const [uiTheme, setUiTheme] = useState(() => {
        try {
            const saved = localStorage.getItem('uiTheme');
            return saved === 'light' ? 'light' : 'dark';
        } catch (error) {
            return 'dark';
        }
    });

    const [editingFeatureId, setEditingFeatureId] = useState(null);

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
    const [showLabelEditor, setShowLabelEditor] = useState(false);
    const [truckData, setTruckData] = useState([]);
    const [truckPhotos, setTruckPhotos] = useState([]);
    const [isSmartStreetOpen, setIsSmartStreetOpen] = useState(false);
    const [activeSmartTool, setActiveSmartTool] = useState('route');

    // VECTOR TOOLKIT STATES
    const [isVectorSidebarOpen, setIsVectorSidebarOpen] = useState(false);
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
    const [labelStyle, setLabelStyle] = useState({
        enabled: false,
        expression: '$feature.name',
        font: { family: 'Inter', size: 12, color: '#FFFFFF', weight: 'bold', opacity: 1 },
        halo: { color: '#000000', size: 2, opacity: 1 },
        placement: { position: 'best_fit', offsetX: 0, offsetY: 0, rotation: 0, allowOverlap: false },
        visibility: { minZoom: 0, maxZoom: 22, priority: 50 },
        effects: { shadow: false, glow: false }
    });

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
    const topRibbonTabs = [
        { id: 'search', label: 'Buscar', icon: 'bi-search' },
        { id: 'basemap', label: 'Mapa Base', icon: 'bi-layers-half' }
    ];
    const networkToolOptions = [
        { id: 'route', label: 'Ruta', icon: 'bi-signpost-split-fill' },
        { id: 'closest', label: 'Cercana', icon: 'bi-hospital-fill' },
        { id: 'service', label: 'Servicio', icon: 'bi-circle-half' },
        { id: 'od', label: 'OD', icon: 'bi-grid-3x3-gap-fill' },
        { id: 'vrp', label: 'VRP', icon: 'bi-truck-front-fill' },
        { id: 'location', label: 'Ubicacion', icon: 'bi-geo-fill' },
        { id: 'shortest', label: 'Corta', icon: 'bi-lightning-fill' }
    ];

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

    const withSnapping = React.useCallback((coord) => {
        if (!window.GisEngine?.snapCoordinate) return coord;
        const candidates = snappingConfig.scope === 'all'
            ? gisLayers
            : gisLayers.filter((layer) => layer.id === activeLayerId);
        return window.GisEngine.snapCoordinate(coord, candidates, snappingConfig);
    }, [gisLayers, activeLayerId, snappingConfig]);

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

    const handleAgroExport = (pointsFC, linesFC) => {
        const timestamp = Date.now();
        const pointsLayer = {
            id: 'agro_points_' + timestamp,
            name: 'Agro | Puntos',
            geojsonData: pointsFC,
            visible: true,
            opacity: 1,
            type: 'point'
        };
        const linesLayer = {
            id: 'agro_lines_' + timestamp,
            name: 'Agro | Líneas',
            geojsonData: linesFC,
            visible: true,
            opacity: 1,
            type: 'line'
        };

        setGisLayers(prev => [...prev, pointsLayer, linesLayer]);
        setLayerStyles(prev => ({
            ...prev,
            [pointsLayer.id]: { color: '#22d3ee', radius: 4, fillOpacity: 0.8, weight: 1, symbolType: 'circle' },
            [linesLayer.id]: { color: '#22d3ee', weight: 1.5, opacity: 0.6 }
        }));
        setVectorMessage('Malla agrícola exportada como capas SIG.');
    };

    const setFeatureStyle = (layerId, featureId, newStyle) => {
        setGisLayers(prev => prev.map(layer => {
            if (layer.id !== layerId) return layer;
            return {
                ...layer,
                geojsonData: {
                    ...layer.geojsonData,
                    features: layer.geojsonData.features.map(f => {
                        if (f.properties?.__fid === featureId) {
                            return {
                                ...f,
                                properties: {
                                    ...f.properties,
                                    customStyle: newStyle
                                }
                            };
                        }
                        return f;
                    })
                }
            };
        }));
    };

    const updateFeatureProperty = (layerId, featureId, key, value) => {
        pushHistory();
        setGisLayers(prev => prev.map(layer => {
            if (layer.id !== layerId) return layer;
            return {
                ...layer,
                geojsonData: {
                    ...layer.geojsonData,
                    features: layer.geojsonData.features.map(f => {
                        if (f.properties?.__fid === featureId || f.id === featureId) {
                            return {
                                ...f,
                                properties: { ...f.properties, [key]: value }
                            };
                        }
                        return f;
                    })
                }
            };
        }));
    };

    const addLayerColumn = (layerId, colName) => {
        pushHistory();
        const field = colName.trim().replace(/\s+/g, '_').toLowerCase();
        setGisLayers(prev => prev.map(layer => {
            if (layer.id !== layerId) return layer;
            return {
                ...layer,
                geojsonData: {
                    ...layer.geojsonData,
                    features: layer.geojsonData.features.map(f => ({
                        ...f,
                        properties: { ...f.properties, [field]: "" }
                    }))
                }
            };
        }));
    };

    const deleteLayerColumn = (layerId, colName) => {
        pushHistory();
        setGisLayers(prev => prev.map(layer => {
            if (layer.id !== layerId) return layer;
            return {
                ...layer,
                geojsonData: {
                    ...layer.geojsonData,
                    features: layer.geojsonData.features.map(f => {
                        const newProps = { ...f.properties };
                        delete newProps[colName];
                        return { ...f, properties: newProps };
                    })
                }
            };
        }));
    };

    const onVectorMapEvent = React.useCallback((event) => {
        // --- MODO SELECCION DIRECTA PARA SIMBOLOGIA ---
        if (isSelectionMode && event.type === 'feature-click') {
            const layer = getLayerById(event.layerId);
            if (!layer) return;

            // Si ya estaba seleccionado, activamos el editor para esa entidad específica
            const isAlreadySelected = (selectedFeatureMap[layer.id] || []).includes(event.featureId);

            setActiveLayerId(layer.id);
            setSelectedLayerId(layer.id);
            setEditingFeatureId(event.featureId);
            setShowSymbolEditor(true);

            if (!isAlreadySelected) {
                applySelectionForLayer(layer.id, [event.featureId]);
            }
            return;
        }

        if (isSelectionMode && selectionType === 'lasso' && event.type === 'draw-complete') {
            const coords = event.coordinates;
            if (coords.length < 3) return;
            const ring = [...coords];
            const first = ring[0];
            const last = ring[ring.length - 1];
            if (first[0] !== last[0] || first[1] !== last[1]) ring.push(first);
            const lasso = turf.polygon([ring]);

            let foundFirstLayer = null;
            let totalFound = 0;
            const newSelectionMap = {};

            gisLayers.forEach(layer => {
                const ids = [];
                layer.geojsonData.features.forEach(f => {
                    try {
                        if (turf.booleanIntersects(f, lasso)) {
                            ids.push(f.properties?.__fid);
                        }
                    } catch (e) { }
                });
                if (ids.length > 0) {
                    newSelectionMap[layer.id] = ids;
                    totalFound += ids.length;
                    if (!foundFirstLayer) foundFirstLayer = layer.id;
                }
            });

            setSelectedFeatureMap(newSelectionMap);
            if (foundFirstLayer) {
                setActiveLayerId(foundFirstLayer);
                setSelectedLayerId(foundFirstLayer);
                setEditingFeatureId(null);
                setShowSymbolEditor(true);
                setVectorMessage(`Capturadas ${totalFound} entidades. Toque una para editar su simbología individual.`);
            } else {
                setVectorMessage('No se encontraron entidades en el área.');
            }

            setDrawingMode(null);
            if (window.onMapDrawingComplete) window.onMapDrawingComplete({ type: 'FeatureCollection', features: [] }, 'polygon');
            return;
        }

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
    }, [isSelectionMode, selectionType, gisLayers, selectedFeatureMap, activeVectorToolId, activeLayerId, vectorDraft, vectorInteraction, vectorToolParams, withSnapping]);

    const activateVectorTool = (toolId) => {
        setDrawingMode(null);
        setIsSelectionMode(false);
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
                if (ext === 'json' || ext === 'geojson') {
                    processGeoJSON(JSON.parse(ev.target.result));
                } else if (ext === 'zip') {
                    const g = await shp(ev.target.result);
                    processGeoJSON(Array.isArray(g) ? g[0] : g);
                }
            } catch (err) { alert("Error al cargar archivo: " + err.message); }
        };

        if (ext === 'csv') {
            Papa.parse(file, {
                header: true, dynamicTyping: true, worker: true, complete: res => {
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
        } else if (ext === 'zip') {
            reader.readAsArrayBuffer(file);
        } else {
            reader.readAsText(file);
        }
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

    const closeSecondarySidebars = () => {
        setIsVectorSidebarOpen(false);
        setIsAgroSidebarOpen(false);
        setIsVideoBuilderOpen(false);
        setIsTruckSidebarOpen(false);
        setIsReportSidebarOpen(false);
    };

    const toggleSecondarySidebar = (name) => {
        const isTargetOpen =
            (name === 'vector' && isVectorSidebarOpen) ||
            (name === 'agro' && isAgroSidebarOpen) ||
            (name === 'video' && isVideoBuilderOpen) ||
            (name === 'truck' && isTruckSidebarOpen) ||
            (name === 'report' && isReportSidebarOpen);

        if (isTargetOpen) {
            closeSecondarySidebars();
            return;
        }

        closeSecondarySidebars();
        if (name === 'vector') setIsVectorSidebarOpen(true);
        if (name === 'agro') setIsAgroSidebarOpen(true);
        if (name === 'video') setIsVideoBuilderOpen(true);
        if (name === 'truck') setIsTruckSidebarOpen(true);
        if (name === 'report') setIsReportSidebarOpen(true);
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
                                        featureId={editingFeatureId}
                                        style={editingFeatureId ?
                                            gisLayers.find(l => l.id === selectedLayerId)?.geojsonData.features.find(f => f.properties.__fid === editingFeatureId)?.properties.customStyle || layerStyles[selectedLayerId]
                                            : layerStyles[selectedLayerId]}
                                        setStyle={(newStyle) => {
                                            if (editingFeatureId) {
                                                setFeatureStyle(selectedLayerId, editingFeatureId, newStyle);
                                            } else {
                                                setLayerStyles(prev => ({ ...prev, [selectedLayerId]: newStyle }));
                                            }
                                        }}
                                        onClose={() => { setShowSymbolEditor(false); setEditingFeatureId(null); }}
                                    />
                                </div>
                            ) : (
                                <>
                                    <div className="card border-blue-900/10 bg-blue-900/5">
                                        <h4 className="text-[10px] font-black text-blue-400 uppercase mb-4 flex items-center gap-2 tracking-widest">
                                            <i className="bi bi-vector-pen"></i> Herramientas de Dibujo SIG
                                        </h4>
                                        <div className="grid grid-cols-2 gap-2 mb-3">
                                            <button className={`btn btn-xs ${drawingMode === 'point' ? 'btn-primary' : 'btn-outline border-slate-800 text-[9px]'}`} onClick={() => { setActiveVectorToolId(null); clearVectorDraft(); setDrawingMode(drawingMode === 'point' ? null : 'point'); setIsSelectionMode(false); }}>
                                                <i className="bi bi-geo-alt-fill"></i> Punto
                                            </button>
                                            <button className={`btn btn-xs ${drawingMode === 'line' ? 'btn-primary' : 'btn-outline border-slate-800 text-[9px]'}`} onClick={() => { setActiveVectorToolId(null); clearVectorDraft(); setDrawingMode(drawingMode === 'line' ? null : 'line'); setIsSelectionMode(false); }}>
                                                <i className="bi bi-reception-4 rotate-90"></i> Línea
                                            </button>
                                            <button className={`btn btn-xs ${drawingMode === 'polygon' ? 'btn-primary' : 'btn-outline border-slate-800 text-[9px]'}`} onClick={() => { setActiveVectorToolId(null); clearVectorDraft(); setDrawingMode(drawingMode === 'polygon' ? null : 'polygon'); setIsSelectionMode(false); }}>
                                                <i className="bi bi-hexagon-fill"></i> Polígono
                                            </button>
                                            <button className={`btn btn-xs ${drawingMode === 'risk' ? 'btn-warning' : 'btn-outline border-slate-800 text-[9px]'}`} onClick={() => { setActiveVectorToolId(null); clearVectorDraft(); setDrawingMode(drawingMode === 'risk' ? null : 'risk'); setIsSelectionMode(false); }}>
                                                <i className="bi bi-exclamation-triangle-fill"></i> Riesgo
                                            </button>
                                            <button
                                                className={`btn btn-xs col-span-2 ${isSelectionMode ? 'btn-info' : 'btn-outline border-slate-800 text-[9px]'}`}
                                                onClick={() => {
                                                    setDrawingMode(null);
                                                    setActiveVectorToolId(null);
                                                    clearVectorDraft();
                                                    if (isSelectionMode) {
                                                        setIsSelectionMode(false);
                                                        setVectorMessage('');
                                                    } else {
                                                        setIsSelectionMode(true);
                                                        setSelectionType('lasso');
                                                        setDrawingMode('polygon');
                                                        setVectorMessage('Selector Activo: Dibuje un polígono para capturar todas las entidades.');
                                                    }
                                                }}
                                            >
                                                <i className="bi bi-cursor-fill"></i> Selector de Entidades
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
                                                    <option value="incendio">Ã°Å¸â€Â¥ Incendio Forestal</option>
                                                    <option value="viento">Ã°Å¸â€™Â¨ Viento Dinámico</option>
                                                    <option value="inundacion">Ã°Å¸Å’Å  Desborde / Inundación</option>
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
                                                {isMovementActive ? 'DETENER SIMULACIÃƒâ€œN' : 'INICIAR SIMULACIÃƒâ€œN'}
                                            </button>
                                        </div>
                                    </div>

                                    <div className="card">
                                        <h4 className="text-[10px] font-black text-gray-500 uppercase mb-4 flex justify-between items-center">
                                            Capas Cargadas
                                            {activeLayerId && (
                                                <button
                                                    onClick={() => setIsGisTableOpen(!isGisTableOpen)}
                                                    className={`btn btn-xs ${isGisTableOpen ? 'btn-info' : 'btn-outline border-slate-800'} text-[8px] px-2 h-5 min-h-0`}
                                                >
                                                    <i className="bi bi-table"></i> TABLA
                                                </button>
                                            )}
                                        </h4>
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
                ) : activeSidebar === '3d' ? (
                    window.Visor3DSidebar ? (
                        <window.Visor3DSidebar onClose={() => setIsSidebarOpen(false)} isLightTheme={isLightTheme} />
                    ) : (
                        <div className="card">
                            <h4 className="text-[10px] font-black uppercase text-cyan-400">Visor 3D</h4>
                            <p className="text-[10px] text-slate-400 mt-2">No se encontro el modulo 3D en esta compilacion.</p>
                        </div>
                    )
                ) : activeSidebar === 'network' ? (
                    <div className="animate-in slide-in-from-left-4 h-full flex flex-col">
                        <div className="flex items-center gap-3 mb-6 p-2">
                            <div className="w-12 h-12 bg-gradient-to-tr from-cyan-700 to-blue-700 rounded-xl flex items-center justify-center shadow-2xl shadow-cyan-500/20 rotate-3">
                                <i className="bi bi-signpost-split-fill text-2xl text-white"></i>
                            </div>
                            <div>
                                <h2 className="font-black text-[10px] uppercase tracking-[0.4em] text-cyan-400">GeoDesigner PRO</h2>
                                <h3 className="font-bold text-xl tracking-tight text-white">Network Analyst</h3>
                            </div>
                        </div>

                        <div className="space-y-4 flex-1 overflow-y-auto pr-2 custom-scrollbar">
                            <div className="card border-cyan-900/30 bg-cyan-900/10">
                                <h4 className="text-[10px] font-black text-cyan-400 uppercase mb-3 tracking-widest flex items-center gap-2">
                                    <i className="bi bi-activity"></i> Estado de Analisis
                                </h4>
                                <button
                                    onClick={() => setIsSmartStreetOpen((prev) => !prev)}
                                    className={`w-full py-2.5 rounded-xl flex items-center justify-center gap-2 font-black text-[9px] uppercase tracking-[0.2em] transition-all ${isSmartStreetOpen
                                        ? 'bg-cyan-600 text-white shadow-[0_0_16px_rgba(6,182,212,0.35)]'
                                        : 'bg-slate-900 border border-slate-700 text-slate-300 hover:text-white'
                                        }`}
                                >
                                    <i className={`bi ${isSmartStreetOpen ? 'bi-pause-circle-fill' : 'bi-play-circle-fill'} text-sm`}></i>
                                    {isSmartStreetOpen ? 'Detener Analisis' : 'Iniciar Analisis'}
                                </button>
                                <p className="text-[9px] text-slate-400 mt-3">
                                    Con el analisis activo, haz clic en el mapa para agregar puntos de calculo.
                                </p>
                            </div>

                            <div className="card border-cyan-900/30 bg-cyan-900/10">
                                <h4 className="text-[10px] font-black text-cyan-400 uppercase mb-3 tracking-widest flex items-center gap-2">
                                    <i className="bi bi-diagram-3-fill"></i> Herramientas
                                </h4>
                                <div className="grid grid-cols-3 gap-2">
                                    {networkToolOptions.map((tool) => (
                                        <button
                                            key={tool.id}
                                            onClick={() => {
                                                setActiveSmartTool(tool.id);
                                                if (!isSmartStreetOpen) setIsSmartStreetOpen(true);
                                            }}
                                            className={`h-10 rounded-lg border text-[8px] font-black uppercase tracking-wide transition-all flex flex-col items-center justify-center gap-0.5 ${activeSmartTool === tool.id
                                                ? 'bg-cyan-600 border-cyan-300 text-white'
                                                : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                                                }`}
                                            title={tool.label}
                                        >
                                            <i className={`bi ${tool.icon} text-[11px]`}></i>
                                            <span>{tool.label}</span>
                                        </button>
                                    ))}
                                </div>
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

            {/* Sidebar Band (accesos directos completos) */}
            <div
                style={{ top: '22%' }}
                className={`fixed left-0 z-[70] transition-transform duration-500 ${isSidebarOpen ? 'translate-x-[360px]' : 'translate-x-0'}`}
            >
                <div className="flex flex-col gap-1.5 rounded-r-2xl border border-l-0 border-slate-700/90 bg-gradient-to-b from-slate-700/90 via-slate-900/95 to-slate-950/95 p-1.5 shadow-[12px_0_28px_rgba(0,0,0,0.45)]">
                    <button
                        title="Capas SIG y Riesgo"
                        className={`h-9 w-10 rounded-r-xl border border-l-0 shadow-md transition-all ${activeSidebar === 'main'
                            ? 'bg-gradient-to-b from-blue-500 to-blue-700 border-blue-300 text-white'
                            : 'bg-gradient-to-b from-slate-700/60 to-slate-900 border-slate-600 text-slate-300 hover:text-white'
                            }`}
                        onClick={() => { setActiveSidebar('main'); setIsSidebarOpen(true); }}
                    >
                        <i className="bi bi-layers-fill text-sm"></i>
                    </button>
                    <button
                        title="Analisis Raster y Sensores"
                        className={`h-9 w-10 rounded-r-xl border border-l-0 shadow-md transition-all ${activeSidebar === 'raster'
                            ? 'bg-gradient-to-b from-indigo-500 to-indigo-700 border-indigo-300 text-white'
                            : 'bg-gradient-to-b from-slate-700/60 to-slate-900 border-slate-600 text-slate-300 hover:text-white'
                            }`}
                        onClick={() => { setActiveSidebar('raster'); setIsSidebarOpen(true); }}
                    >
                        <i className="bi bi-image-fill text-sm"></i>
                    </button>
                    <button
                        title="Sidebar 3D"
                        className={`h-9 w-10 rounded-r-xl border border-l-0 shadow-md transition-all ${activeSidebar === '3d'
                            ? 'bg-gradient-to-b from-cyan-500 to-cyan-700 border-cyan-300 text-white'
                            : 'bg-gradient-to-b from-slate-700/60 to-slate-900 border-slate-600 text-slate-300 hover:text-white'
                            }`}
                        onClick={() => { setActiveSidebar('3d'); setIsSidebarOpen(true); }}
                    >
                        <i className="bi bi-badge-3d-fill text-sm"></i>
                    </button>
                    <button
                        title="Sidebar Network Analysis"
                        className={`h-9 w-10 rounded-r-xl border border-l-0 shadow-md transition-all ${activeSidebar === 'network'
                            ? 'bg-gradient-to-b from-teal-500 to-teal-700 border-teal-300 text-white'
                            : 'bg-gradient-to-b from-slate-700/60 to-slate-900 border-slate-600 text-slate-300 hover:text-white'
                            }`}
                        onClick={() => { setActiveSidebar('network'); setIsSidebarOpen(true); }}
                    >
                        <i className="bi bi-signpost-split-fill text-sm"></i>
                    </button>
                    <button
                        title="Configuracion de Etiquetado"
                        className={`h-9 w-10 rounded-r-xl border border-l-0 shadow-md transition-all ${showLabelEditor
                            ? 'bg-gradient-to-b from-cyan-500 to-cyan-700 border-cyan-300 text-white'
                            : 'bg-gradient-to-b from-slate-700/60 to-slate-900 border-slate-600 text-slate-300 hover:text-white'
                            }`}
                        onClick={() => {
                            setShowLabelEditor(!showLabelEditor);
                            if (!showLabelEditor) setIsSidebarOpen(true);
                        }}
                    >
                        <i className="bi bi-fonts text-sm"></i>
                    </button>
                    <button
                        title="Sidebar Vectorial"
                        className={`h-9 w-10 rounded-r-xl border border-l-0 shadow-md transition-all ${isVectorSidebarOpen
                            ? 'bg-gradient-to-b from-violet-500 to-violet-700 border-violet-300 text-white'
                            : 'bg-gradient-to-b from-slate-700/60 to-slate-900 border-slate-600 text-slate-300 hover:text-white'
                            }`}
                        onClick={() => toggleSecondarySidebar('vector')}
                    >
                        <i className="bi bi-vector-pen text-sm"></i>
                    </button>
                    <button
                        title="Sidebar Agricola"
                        className={`h-9 w-10 rounded-r-xl border border-l-0 shadow-md transition-all ${isAgroSidebarOpen
                            ? 'bg-gradient-to-b from-emerald-500 to-emerald-700 border-emerald-300 text-white'
                            : 'bg-gradient-to-b from-slate-700/60 to-slate-900 border-slate-600 text-slate-300 hover:text-white'
                            }`}
                        onClick={() => toggleSecondarySidebar('agro')}
                    >
                        <i className="bi bi-tree-fill text-sm"></i>
                    </button>
                    <button
                        title="Sidebar Video"
                        className={`h-9 w-10 rounded-r-xl border border-l-0 shadow-md transition-all ${isVideoBuilderOpen
                            ? 'bg-gradient-to-b from-rose-500 to-rose-700 border-rose-300 text-white'
                            : 'bg-gradient-to-b from-slate-700/60 to-slate-900 border-slate-600 text-slate-300 hover:text-white'
                            }`}
                        onClick={() => toggleSecondarySidebar('video')}
                    >
                        <i className="bi bi-film text-sm"></i>
                    </button>
                    <button
                        title="Sidebar Camiones"
                        className={`h-9 w-10 rounded-r-xl border border-l-0 shadow-md transition-all ${isTruckSidebarOpen
                            ? 'bg-gradient-to-b from-pink-500 to-pink-700 border-pink-300 text-white'
                            : 'bg-gradient-to-b from-slate-700/60 to-slate-900 border-slate-600 text-slate-300 hover:text-white'
                            }`}
                        onClick={() => toggleSecondarySidebar('truck')}
                    >
                        <i className="bi bi-truck text-sm"></i>
                    </button>
                    <button
                        title="Sidebar Reportes"
                        className={`h-9 w-10 rounded-r-xl border border-l-0 shadow-md transition-all ${isReportSidebarOpen
                            ? 'bg-gradient-to-b from-indigo-500 to-indigo-700 border-indigo-300 text-white'
                            : 'bg-gradient-to-b from-slate-700/60 to-slate-900 border-slate-600 text-slate-300 hover:text-white'
                            }`}
                        onClick={() => toggleSecondarySidebar('report')}
                    >
                        <i className="bi bi-file-earmark-bar-graph text-sm"></i>
                    </button>
                    <button
                        title={isSidebarOpen ? 'Contraer sidebar izquierdo' : 'Expandir sidebar izquierdo'}
                        className="mt-2 h-8 w-10 rounded-r-xl border border-l-0 border-slate-600 bg-gradient-to-b from-slate-700/70 to-slate-900 text-blue-300 hover:text-white transition-colors"
                        onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                    >
                        <i className={`bi bi-chevron-${isSidebarOpen ? 'left' : 'right'} text-sm`}></i>
                    </button>
                </div>
            </div>
            <div className={`main-content ${isSidebarOpen ? '' : 'expanded'} ${isVectorSidebarOpen ? 'vector-open' : ''} ${isAgroSidebarOpen ? 'agro-open' : ''} ${isVideoBuilderOpen ? 'video-open' : ''} ${isTruckSidebarOpen ? 'truck-open' : ''} ${isReportSidebarOpen ? 'report-sidebar-open' : ''} ${showLabelEditor ? 'label-open' : ''} flex flex-col h-screen overflow-y-auto overflow-x-hidden`}>
                <header className="flex flex-col gap-2 mb-0 px-4 shrink-0">
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2">
                        <div>
                            <h1 className="text-2xl font-black bg-gradient-to-r from-white via-slate-400 to-slate-700 bg-clip-text text-transparent tracking-tighter mb-0">GEODESIGNER PRO</h1>
                            <p className="text-[10px] font-black text-slate-500 mt-0.5 flex items-center gap-2 uppercase tracking-[0.2em]">
                                <span className="flex h-1.5 w-1.5 relative">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500"></span>
                                </span>
                                Diseno y planificacion urbana
                            </p>
                        </div>
                        <div className="flex items-center gap-3">
                            <div className="flex items-center gap-1">
                                {topRibbonTabs.map((tab) => (
                                    <button
                                        key={tab.id}
                                        onClick={() => setActiveTopRibbon((prev) => prev === tab.id ? null : tab.id)}
                                        className={`btn btn-xs h-7 min-h-0 px-2 font-black uppercase tracking-[0.12em] ${activeTopRibbon === tab.id
                                            ? 'bg-blue-600 border-blue-500 text-white'
                                            : 'btn-outline border-slate-700 text-slate-300 hover:border-blue-500 hover:text-blue-400'
                                            }`}
                                        title={tab.label}
                                    >
                                        <i className={`bi ${tab.icon} text-[10px]`}></i>
                                        {tab.label}
                                    </button>
                                ))}
                            </div>
                            <button
                                onClick={toggleUiTheme}
                                className="btn btn-xs btn-outline border-slate-700 text-[9px] font-black uppercase tracking-widest hover:border-blue-500 hover:text-blue-500"
                                title={isLightTheme ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'}
                            >
                                <i className={`bi ${isLightTheme ? 'bi-moon-stars-fill' : 'bi-brightness-high-fill'} text-xs`}></i>
                                {isLightTheme ? 'Oscuro' : 'Claro'}
                            </button>
                            <label className="btn btn-primary btn-xs px-4 h-7 min-h-0 border-none bg-gradient-to-br from-blue-600 to-indigo-700 hover:from-blue-500 hover:to-indigo-600 shadow-md shadow-blue-900/30 font-black tracking-wider text-[9px] transition-all hover:scale-105 active:scale-95">
                                <i className="bi bi-cloud-arrow-up-fill text-xs mr-1"></i> IMPORTAR
                                <input type="file" onChange={handleFileUpload} className="hidden" />
                            </label>
                        </div>
                    </div>

                    <div className={`overflow-hidden transition-all duration-300 ${activeTopRibbon ? 'max-h-14 opacity-100' : 'max-h-0 opacity-0'}`}>
                        <div className="rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2 flex items-center gap-2">
                            {activeTopRibbon === 'search' && <LocationSearchInline />}
                            {activeTopRibbon === 'basemap' && <BasemapSelector basemap={basemap} setBasemap={setBasemap} inline={true} />}
                        </div>
                    </div>
                </header>

                <window.Gauges data={data} isVisible={showRiskGauges} />

                <div className="mt-2 flex-1 flex flex-col min-h-[85vh] px-4 pb-2">
                    <div className="flex-1 w-full flex flex-col bg-slate-900 rounded-3xl border border-slate-800 shadow-[0_0_30px_rgba(0,0,0,0.5)] overflow-hidden relative group">
                        <BandSpectrumOverlay visible={showSpectrum} onClose={() => setShowSpectrum(false)} />

                        {/* Contenedor del Mapa Flex */}
                        <div className="flex-1 min-h-0 relative">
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
                                labelStyle={labelStyle}
                            />

                            {window.SmartStreetToolbar && (
                                <div className="absolute top-3 right-3 z-[1000]">
                                    <window.SmartStreetToolbar
                                        isOpen={isSmartStreetOpen}
                                        onClose={() => setIsSmartStreetOpen(false)}
                                        onToolChange={(toolId) => setActiveSmartTool(toolId)}
                                        activeTool={activeSmartTool}
                                        isLightTheme={isLightTheme}
                                    />
                                </div>
                            )}

                            {window.SmartStreetLayer && (
                                <window.SmartStreetLayer
                                    isOpen={isSmartStreetOpen}
                                    activeTool={activeSmartTool}
                                />
                            )}

                        </div>

                        {/* Sidebar de Etiquetado Pro */}
                        <LabelEditorPanel
                            style={labelStyle}
                            setStyle={setLabelStyle}
                            isOpen={showLabelEditor}
                            onToggleOpen={() => setShowLabelEditor(!showLabelEditor)}
                            layers={gisLayers}
                        />

                        {/* Tabla de Atributos Pro SIG (General) */}
                        {window.GisAttributeTable && isGisTableOpen && (
                            <window.GisAttributeTable
                                isOpen={isGisTableOpen}
                                onClose={() => setIsGisTableOpen(false)}
                                layer={gisLayers.find(l => l.id === activeLayerId)}
                                onUpdateFeature={updateFeatureProperty}
                                onAddColumn={(name) => addLayerColumn(activeLayerId, name)}
                                onDeleteColumn={(name) => deleteLayerColumn(activeLayerId, name)}
                                selectedFeatureIds={selectedFeatureMap[activeLayerId] || []}
                                onSelectFeatures={(ids) => applySelectionForLayer(activeLayerId, ids)}
                            />
                        )}

                        {/* Tabla de Atributos Agrícola Flexible (debajo del mapa, en el mismo contenedor) */}
                        {window.AgroAttributeTable && (
                            <window.AgroAttributeTable
                                isOpen={isAgroTableOpen}
                                onClose={() => setIsAgroTableOpen(false)}
                            />
                        )}
                    </div>
                </div>

                <div className="mt-8 flex flex-col items-center shrink-0 mb-8">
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

                {window.ReportPreviewPanel && (
                    <window.ReportPreviewPanel
                        isOpen={isReportPreviewOpen}
                        isLightTheme={isLightTheme}
                        mapInstance={window.map}
                    />
                )}
            </div>

            <window.VectorToolsSidebar
                isOpen={isVectorSidebarOpen}
                onToggleOpen={() => toggleSecondarySidebar('vector')}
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

            {/* Ã¢â€â‚¬Ã¢â€â‚¬ SIDEBAR DERECHO: HERRAMIENTAS AGRÃƒÂCOLAS Ã¢â€â‚¬Ã¢â€â‚¬ */}
            <window.AgroSidebar
                isOpen={isAgroSidebarOpen}
                onToggle={() => toggleSecondarySidebar('agro')}
                isTableOpen={isAgroTableOpen}
                onToggleTable={() => setIsAgroTableOpen(prev => !prev)}
                onExportToGIS={handleAgroExport}
            />

            {window.VideoBuilderSidebar && (
                <window.VideoBuilderSidebar
                    isOpen={isVideoBuilderOpen}
                    onToggleOpen={() => toggleSecondarySidebar('video')}
                    rasterLayers={rasterLayers}
                    activeRasterLayerId={activeRasterLayerId}
                    onLayerSelect={handleRasterLayerSelect}
                    isLightTheme={isLightTheme}
                />
            )}

            {window.TruckTrackerSidebar && (
                <window.TruckTrackerSidebar
                    isOpen={isTruckSidebarOpen}
                    onToggleOpen={() => toggleSecondarySidebar('truck')}
                    truckData={truckData}
                    setTruckData={setTruckData}
                    truckPhotos={truckPhotos}
                    setTruckPhotos={setTruckPhotos}
                    isLightTheme={isLightTheme}
                    onFlyTo={(coords) => window.map?.flyTo(coords, 17)}
                />
            )}

            {window.ReportBuilderSidebar && (
                <window.ReportBuilderSidebar
                    isOpen={isReportSidebarOpen}
                    onToggle={() => toggleSecondarySidebar('report')}
                    isLightTheme={isLightTheme}
                    isReportPreviewOpen={isReportPreviewOpen}
                    onTogglePreview={() => setIsReportPreviewOpen(!isReportPreviewOpen)}
                />
            )}
        </div>
    );
}

// ESTILOS DE INTERFAZ PREMIUM (v20260323-2)
const styleId = 'geodesign-premium-styles';
let style = document.getElementById(styleId);
if (!style) {
    style = document.createElement('style');
    style.id = styleId;
    style.innerHTML = `
    .sidebar { background: #020617; border-right: 1px solid #1e293b; padding: 2.5rem; height: 100vh; position: fixed; width: 360px; transition: all 0.5s cubic-bezier(0.4, 0, 0.2, 1); z-index: 50; overflow-y: auto; box-shadow: 20px 0 50px rgba(0,0,0,0.3); }
    .sidebar.collapsed { transform: translateX(-360px); }

    @keyframes ripple {
        0% { transform: scale(1); opacity: 0.8; border-width: 2px; }
        100% { transform: scale(2.5); opacity: 0; border-width: 1px; }
    }
    .preview-ripple { position: absolute; border: 1px solid currentColor; border-radius: 50%; width: 100%; height: 100%; animation: ripple 1.5s infinite ease-out; pointer-events: none; }
    
    @keyframes glow-sync {
        0%, 100% { filter: drop-shadow(0 0 5px var(--glow-color, #00f2ff)); opacity: 0.8; }
        50% { filter: drop-shadow(0 0 25px var(--glow-color, #00f2ff)); opacity: 1; }
    }
    .preview-glow-sync { animation: glow-sync 1s infinite ease-in-out; }

    @keyframes float-marker {
        0%, 100% { transform: translateY(0); }
        50% { transform: translateY(-15px); }
    }
    .preview-float { animation: float-marker 2s infinite ease-in-out; }
    .main-content { margin-left: 360px; padding: 1.5rem; transition: margin-left 0.5s cubic-bezier(0.4, 0, 0.2, 1); min-height: 100vh; position: relative; z-index: 10; background-image: radial-gradient(circle at top right, #0f172a, #020617); }
    .main-content.expanded { margin-left: 0; padding: 1rem; }
    .main-content.vector-open { margin-right: 360px; transition: margin-right 0.45s cubic-bezier(0.4, 0, 0.2, 1); }
    .main-content.agro-open { margin-right: 340px; transition: margin-right 0.45s cubic-bezier(0.4, 0, 0.2, 1); }
    .main-content.video-open { margin-right: 380px; transition: margin-right 0.45s cubic-bezier(0.4, 0, 0.2, 1); }
    .main-content.truck-open { margin-right: 360px; transition: margin-right 0.45s cubic-bezier(0.4, 0, 0.2, 1); }
    .main-content.report-sidebar-open { margin-right: 340px; transition: margin-right 0.45s cubic-bezier(0.4, 0, 0.2, 1); }
    .main-content.label-open { margin-right: 380px; transition: margin-right 0.45s cubic-bezier(0.4, 0, 0.2, 1); }
    .main-content.vector-open.agro-open { margin-right: 700px; }
    .main-content.vector-open.label-open { margin-right: 740px; }
    
    .label-sidebar {
        position: fixed; right: 0; top: -10rem; width: 380px; height: 100vh;
        background: #020617; border-left: 1px solid #1e293b; padding: 2.5rem 1.5rem;
        transition: transform 0.45s cubic-bezier(0.4, 0, 0.2, 1); z-index: 100;
        overflow-y: hidden; box-shadow: -20px 0 50px rgba(0,0,0,0.3);
        display: flex; flex-direction: column;
    }
    .label-sidebar.collapsed { transform: translateX(380px); }
    .label-sidebar-toggle {
        position: fixed; right: 380px; top: -4rem; z-index: 101;
        background: #020617; border: 1px solid #1e293b; color: #818cf8; padding: 0.8rem;
        border-radius: 1rem 0 0 1rem; transition: all 0.45s cubic-bezier(0.4, 0, 0.2, 1);
        box-shadow: -10px 0 30px rgba(0,0,0,0.4); cursor: pointer;
    }
    .label-sidebar-toggle.collapsed { right: 0; }
    .label-sidebar-toggle:hover { color: #fff; background: #1e293b; }

    .sidebar-toggle { position: fixed; left: 360px; top: 2rem; z-index: 60; transition: all 0.5s cubic-bezier(0.4, 0, 0.2, 1); background: #1e293b; border: 1px solid #334155; color: #38bdf8; padding: 1rem; border-radius: 0 1.5rem 1.5rem 0; cursor: pointer; box-shadow: 10px 0 30px rgba(0,0,0,0.4); }
    .sidebar-toggle:hover { background: #2e3b55; color: #fff; }
    .sidebar-toggle.collapsed { left: 0; }
    .card { background: #0f172a; border-radius: 2rem; padding: 1.75rem; margin-bottom: 2rem; border: 1px solid #1e293b; transition: all 0.4s ease; }
    .card:hover { border-color: #334155; transform: translateY(-4px); box-shadow: 0 20px 40px rgba(0,0,0,0.2); }
    .calc-button { height: 60px; background: #020617; border: 1px solid #1e293b; border-radius: 1rem; cursor: pointer; display: flex; flex-direction: column; justify-content: center; align-items: center; transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1); color: #64748b; }
    .calc-button:hover { background: #1e293b; border-color: #38bdf8; color: #fff; transform: translateY(-1px); }
    .calc-button.active { background: #1e3a8a; border-color: #3b82f6; color: #fff; box-shadow: 0 0 20px rgba(59,130,246,0.3); }
    .calc-button i { font-size: 18px; margin-bottom: 3px; }
    .calc-button span { font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; color: inherit; line-height: 1; text-align: center; padding: 0 4px; }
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
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
