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
                                { id: 'crime_hud', label: 'Alerta de Crimen', emoji: '💀' },
                                { id: 'tree_top_view', label: 'Árbol (Vista Cenital)', icon: 'bi-tree-fill text-green-500' },
                                { id: 'mass_removal_risk', label: 'Riesgo Remoción', icon: 'bi-exclamation-triangle-fill text-yellow-500' },
                                { id: 'last_seen_beacon', label: 'Ruido', icon: 'bi-volume-up-fill text-red-500' },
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
                                            Densidad de Elementos <span>{style.symbolDensity ?? style.animationIntensity ?? 1}x</span>
                                        </label>
                                        <input
                                            type="range" min="0.2" max="3" step="0.1"
                                            value={style.symbolDensity ?? style.animationIntensity ?? 1}
                                            onChange={e => updateStyle('symbolDensity', Number(e.target.value))}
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
// NOTA: CMASHER_COLORMAPS se define en el IIFE al inicio de app.js
// Usar window.CMASHER_COLORMAPS para acceder globalmente
// ========================================================================
// const CMASHER_COLORMAPS = {
viridis: [
    [0.267004, 0.004874, 0.329415],
    [0.282623, 0.140461, 0.469470],
    [0.253935, 0.265254, 0.529983],
    [0.206756, 0.371758, 0.553806],
    [0.163625, 0.471133, 0.558148],
    [0.127568, 0.566949, 0.550556],
    [0.134692, 0.658636, 0.517649],
    [0.266941, 0.748751, 0.440573],
    [0.477504, 0.821444, 0.318195],
    [0.741388, 0.873449, 0.149561],
    [0.993248, 0.906157, 0.143936]
],
    plasma;[
        [0.050383, 0.029803, 0.529975],
        [0.063536, 0.028099, 0.533124],
        [0.075541, 0.027424, 0.538007],
        [0.086896, 0.029106, 0.546167],
        [0.196994, 0.208765, 0.636305],
        [0.363219, 0.284423, 0.755701],
        [0.562396, 0.330652, 0.826199],
        [0.740397, 0.358168, 0.795369],
        [0.918393, 0.456269, 0.523303],
        [0.988362, 0.645281, 0.174661],
        [0.988888, 0.998327, 0.645281]
    ],
        hot;[
            [0.041865, 0.041865, 0.041865],
            [0.250963, 0.000000, 0.000000],
            [0.501923, 0.250000, 0.000000],
            [0.752882, 0.500963, 0.000000],
            [1.000000, 0.751923, 0.501923],
            [1.000000, 1.000000, 1.000000]
        ],
            cool;[
                [0.000000, 1.000000, 1.000000],
                [0.250000, 0.750000, 1.000000],
                [0.500000, 0.500000, 1.000000],
                [0.750000, 0.250000, 1.000000],
                [1.000000, 0.000000, 1.000000]
            ],
                spring;[
                    [1.000000, 0.000000, 1.000000],
                    [1.000000, 0.250000, 0.750000],
                    [1.000000, 0.500000, 0.500000],
                    [1.000000, 0.750000, 0.250000],
                    [1.000000, 1.000000, 0.000000]
                ],
                    summer;[
                        [0.000000, 0.500000, 0.400000],
                        [0.250000, 0.625000, 0.400000],
                        [0.500000, 0.750000, 0.400000],
                        [0.750000, 0.875000, 0.400000],
                        [1.000000, 1.000000, 0.400000]
                    ],
                        autumn;[
                            [1.000000, 0.000000, 0.000000],
                            [1.000000, 0.250000, 0.000000],
                            [1.000000, 0.500000, 0.000000],
                            [1.000000, 0.750000, 0.000000],
                            [1.000000, 1.000000, 0.000000]
                        ],
                            winter;[
                                [0.000000, 0.000000, 1.000000],
                                [0.000000, 0.250000, 0.750000],
                                [0.000000, 0.500000, 0.500000],
                                [0.000000, 0.750000, 0.250000],
                                [0.000000, 1.000000, 0.000000]
                            ],
                                twilight;[
                                    [0.737632, 0.001462, 0.325886],
                                    [0.475706, 0.194657, 0.559927],
                                    [0.282623, 0.362800, 0.582125],
                                    [0.220625, 0.449313, 0.486710],
                                    [0.420625, 0.360313, 0.306710],
                                    [0.713512, 0.298080, 0.635684],
                                    [0.888826, 0.298080, 0.335684],
                                    [0.920000, 0.200000, 0.112000]
                                ],
                                    spectral;[
                                        [0.968235, 0.310588, 0.635294],
                                        [0.992157, 0.705882, 0.383216],
                                        [1.000000, 1.000000, 0.749020],
                                        [0.749020, 0.937255, 0.131373],
                                        [0.396078, 0.812353, 0.414706],
                                        [0.192157, 0.403922, 0.780392],
                                        [0.137255, 0.102745, 0.588235]
                                    ],
                                        ocean;[
                                            [0.000000, 0.000000, 0.129412],
                                            [0.000000, 0.105882, 0.380392],
                                            [0.000000, 0.376471, 0.596078],
                                            [0.290196, 0.596078, 0.733333],
                                            [0.647059, 0.741176, 0.776471],
                                            [0.925490, 0.870588, 0.768627],
                                            [1.000000, 1.000000, 1.000000]
                                        ]
    ;

// ========================================================================
// COMPONENTE: COLORMAP RAMP VISUALIZER (Visualización de Rampas)
// ========================================================================
function ColormapRampVisualizer({ colormapName, width = '100%', height = 16 }) {
    const colormap = window.CMASHER_COLORMAPS?.[colormapName] || window.CMASHER_COLORMAPS?.['viridis'] || [];
    const segments = 100;
    const heightNum = typeof height === 'string' ? parseInt(height, 10) : height;

    if (!colormap || colormap.length === 0) {
        return (
            <div className="w-full">
                <div className="w-full bg-slate-700 rounded border border-slate-600" style={{ height: `${heightNum}px` }}>
                    <div className="flex items-center justify-center h-full text-[8px] text-slate-400">
                        [Cargando colormap...]
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="w-full">
            <div className="w-full flex overflow-hidden rounded border border-slate-600" style={{ height: `${heightNum}px` }}>
                {Array.from({ length: segments }).map((_, i) => {
                    const normalized = i / segments;
                    const color = window.getColormapColor ? window.getColormapColor(normalized, colormapName) : `rgb(100, 100, 100)`;
                    return (
                        <div
                            key={i}
                            style={{
                                flex: 1,
                                height: '100%',
                                backgroundColor: color,
                                minWidth: '1px'
                            }}
                        />
                    );
                })}
            </div>
        </div>
    );
}

// ========================================================================
// COMPONENTE: RASTER SYMBOLOGY PANEL (Panel de Simbología)
// ========================================================================
function RasterSymbologyPanel({ layer, selectedColormap, onColormapChange, onClose }) {
    if (!layer) return null;

    const colormapOptions = [
        'viridis', 'plasma', 'hot', 'cool', 'spring', 'summer', 'autumn', 'winter', 'twilight', 'spectral', 'ocean'
    ];

    const colormapLabels = {
        viridis: '🌈 Viridis',
        plasma: '🔥 Plasma',
        hot: '🌡️ Hot',
        cool: '❄️ Cool',
        spring: '🌸 Spring',
        summer: '☀️ Summer',
        autumn: '🍂 Autumn',
        winter: '❄️ Winter',
        twilight: '🌅 Twilight',
        spectral: '✨ Spectral',
        ocean: '🌊 Ocean'
    };

    return (
        <div className="fixed inset-0 z-50 pointer-events-none flex items-start justify-start pt-16 pl-4">
            <div className="pointer-events-auto bg-gradient-to-b from-slate-900 to-slate-950 border-2 border-indigo-600 shadow-2xl shadow-indigo-500/50 rounded-xl p-5 w-96 max-h-[70vh] overflow-y-auto backdrop-blur-sm">
                <div className="flex justify-between items-center mb-5 pb-4 border-b border-indigo-700/50">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-blue-500/20 rounded-lg flex items-center justify-center">
                            <i className="bi bi-palette-fill text-blue-400 text-sm"></i>
                        </div>
                        <div>
                            <h5 className="text-[11px] font-black text-blue-400 uppercase tracking-wider">Simbología Raster</h5>
                            <p className="text-[8px] text-slate-400 mt-0.5">{layer.name || 'Sin nombre'}</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="btn btn-ghost btn-sm btn-circle hover:bg-slate-800/50"
                    >
                        <i className="bi bi-x-lg text-lg text-slate-400"></i>
                    </button>
                </div>

                <div className="space-y-2">
                    {colormapOptions.map(cmName => (
                        <div
                            key={cmName}
                            onClick={() => {
                                console.log(`[PANEL] Usuario seleccionó colormap: ${cmName}`);
                                onColormapChange(cmName);
                            }}
                            className={`p-3 rounded-lg cursor-pointer transition-all duration-200 ${selectedColormap === cmName
                                    ? 'bg-indigo-700/60 border-2 border-indigo-400 shadow-lg shadow-indigo-400/30'
                                    : 'bg-slate-800/40 border-2 border-slate-700/50 hover:bg-slate-700/40 hover:border-slate-600/50'
                                }`}
                        >
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-[10px] font-bold text-slate-200">{colormapLabels[cmName]}</span>
                                {selectedColormap === cmName && (
                                    <div className="flex items-center gap-1">
                                        <div className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse"></div>
                                        <i className="bi bi-check-circle-fill text-green-400 text-[12px]"></i>
                                    </div>
                                )}
                            </div>
                            <ColormapRampVisualizer colormapName={cmName} width="100%" height="22" />
                        </div>
                    ))}
                </div>

                <div className="mt-4 pt-4 border-t border-slate-700/50 text-[8px] text-slate-500 text-center">
                    <p>Selecciona una rampa para aplicar colores al raster</p>
                </div>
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
    setShowRasterMetadata,
    setShowBandAssignment,
    activeRasterLayerId,
    onRasterUpload,
    onRasterLayerSelect,
    onRasterLayerFocus,
    onRasterLayerToggle,
    onRasterLayerRemove,
    onRasterControlChange,
    onRasterProcess,
    rasterMessage,
    isRasterProcessing
}) {
    const [symbologyLayerId, setSymbologyLayerId] = useState(null);

    const handleSymbologyClick = (layerId) => {
        setSymbologyLayerId(symbologyLayerId === layerId ? null : layerId);
    };

    const handleColormapChange = (cmName) => {
        if (symbologyLayerId) {
            console.log(`[SYMBOLOGY] Cambiando colormap de ${symbologyLayerId} a: ${cmName}`);
            onRasterControlChange && onRasterControlChange(symbologyLayerId, 'colormap', cmName);
        }
    };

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
                        SUBIR RASTER(S) (TIFF/JPG/PNG)
                        <input
                            type="file"
                            className="hidden"
                            multiple
                            accept=".tif,.tiff,.geotiff,image/tiff,image/geotiff,.jpg,.jpeg,.png,.webp"
                            onChange={(e) => {
                                const files = Array.from(e.target.files);
                                if (files.length > 0 && onRasterUpload) {
                                    files.forEach(file => onRasterUpload(file));
                                }
                                e.target.value = '';
                            }}
                        />
                    </label>
                    <p className="text-[8px] text-gray-600 italic text-center">Soporte nativo para bandas R, G, B, NIR, SWIR</p>
                </div>

                <div className="card">
                    <h4 className="text-[10px] font-black text-gray-500 uppercase mb-4">Herramientas Rasterio Core</h4>
                    <div className="space-y-2">
                        <button className="btn btn-xs w-full bg-slate-950 border-slate-800 text-[9px] font-black tracking-widest" onClick={() => setShowSpectrum(true)}>
                            VER ESPECTRO DE BANDAS
                        </button>
                        <button className="btn btn-xs w-full bg-slate-950 border-slate-800 text-[9px] font-black tracking-widest text-cyan-400" onClick={() => setShowRasterMetadata(true)}>
                            VER METADATA
                        </button>
                        <button
                            className="btn btn-xs w-full bg-slate-950 border-slate-800 text-[9px] font-black tracking-widest text-purple-400"
                            onClick={() => setShowBandAssignment(true)}
                        >
                            CAPAS
                        </button>
                    </div>
                </div>

                <div className="card relative">
                    <h4 className="text-[10px] font-black text-gray-500 uppercase mb-4 text-center">Capas Raster</h4>

                    {/* Panel de Simbología Flotante */}
                    {symbologyLayerId && (
                        <RasterSymbologyPanel
                            layer={rasterLayers.find(r => r.id === symbologyLayerId)}
                            selectedColormap={rasterLayers.find(r => r.id === symbologyLayerId)?.colormap || 'viridis'}
                            onColormapChange={handleColormapChange}
                            onClose={() => setSymbologyLayerId(null)}
                        />
                    )}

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
                                    <div className="flex items-center gap-3">
                                        <i
                                            className={`bi ${r.visible === false ? 'bi-eye-slash-fill text-slate-500' : 'bi-eye-fill text-emerald-400'} cursor-pointer`}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                if (onRasterLayerToggle) onRasterLayerToggle(r.id);
                                            }}
                                        ></i>
                                        <i
                                            className={`bi bi-gear-fill cursor-pointer transition-all ${symbologyLayerId === r.id ? 'text-blue-400 text-lg' : 'text-indigo-500 hover:text-blue-400'}`}
                                            title="Simbología"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                handleSymbologyClick(r.id);
                                            }}
                                        ></i>
                                        <i
                                            className="bi bi-trash3-fill text-rose-500 cursor-pointer"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                if (onRasterLayerRemove) onRasterLayerRemove(r.id);
                                            }}
                                        ></i>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                    {activeRasterLayerId && rasterLayers.find(r => r.id === activeRasterLayerId) && (
                        <div className="mt-4 p-3 bg-slate-900/60 border border-indigo-800/30 rounded space-y-3">
                            <div className="text-[9px] font-black text-indigo-300 uppercase mb-2">Controles de Visualización</div>

                            <div>
                                <div className="flex justify-between mb-1">
                                    <label className="text-[9px] text-slate-300 font-bold">Brillo</label>
                                    <span className="text-[8px] text-indigo-400 font-mono">{(rasterLayers.find(r => r.id === activeRasterLayerId)?.brightness || 1).toFixed(2)}</span>
                                </div>
                                <input
                                    type="range"
                                    min="0.1"
                                    max="2"
                                    step="0.1"
                                    value={rasterLayers.find(r => r.id === activeRasterLayerId)?.brightness || 1}
                                    onChange={(e) => onRasterControlChange && onRasterControlChange(activeRasterLayerId, 'brightness', parseFloat(e.target.value))}
                                    className="w-full h-2 bg-slate-800 rounded appearance-none cursor-pointer accent-indigo-500"
                                />
                            </div>

                            <div>
                                <div className="flex justify-between mb-1">
                                    <label className="text-[9px] text-slate-300 font-bold">Contraste</label>
                                    <span className="text-[8px] text-indigo-400 font-mono">{(rasterLayers.find(r => r.id === activeRasterLayerId)?.contrast || 1).toFixed(2)}</span>
                                </div>
                                <input
                                    type="range"
                                    min="0.1"
                                    max="3"
                                    step="0.1"
                                    value={rasterLayers.find(r => r.id === activeRasterLayerId)?.contrast || 1}
                                    onChange={(e) => onRasterControlChange && onRasterControlChange(activeRasterLayerId, 'contrast', parseFloat(e.target.value))}
                                    className="w-full h-2 bg-slate-800 rounded appearance-none cursor-pointer accent-indigo-500"
                                />
                            </div>

                            <div>
                                <div className="flex justify-between mb-1">
                                    <label className="text-[9px] text-slate-300 font-bold">Gamma</label>
                                    <span className="text-[8px] text-indigo-400 font-mono">{(rasterLayers.find(r => r.id === activeRasterLayerId)?.gamma || 1).toFixed(2)}</span>
                                </div>
                                <input
                                    type="range"
                                    min="0.3"
                                    max="3"
                                    step="0.1"
                                    value={rasterLayers.find(r => r.id === activeRasterLayerId)?.gamma || 1}
                                    onChange={(e) => onRasterControlChange && onRasterControlChange(activeRasterLayerId, 'gamma', parseFloat(e.target.value))}
                                    className="w-full h-2 bg-slate-800 rounded appearance-none cursor-pointer accent-indigo-500"
                                />
                            </div>

                            <button
                                className="w-full btn btn-xs btn-outline border-slate-700 text-[9px] mt-2"
                                onClick={() => {
                                    onRasterControlChange && onRasterControlChange(activeRasterLayerId, 'brightness', 1);
                                    onRasterControlChange && onRasterControlChange(activeRasterLayerId, 'contrast', 1);
                                    onRasterControlChange && onRasterControlChange(activeRasterLayerId, 'gamma', 1);
                                }}
                            >
                                Restaurar Valores
                            </button>

                            {/* SIMBOLOGÍA - Selector de Colormap */}
                            <div className="border-t border-slate-700 mt-4 pt-4">
                                <div className="text-[9px] font-black text-blue-300 uppercase mb-3 flex items-center gap-2">
                                    <i className="bi bi-palette-fill"></i> Simbología
                                </div>
                                <select
                                    value={rasterLayers.find(r => r.id === activeRasterLayerId)?.colormap || 'viridis'}
                                    onChange={(e) => onRasterControlChange && onRasterControlChange(activeRasterLayerId, 'colormap', e.target.value)}
                                    className="w-full p-2 rounded border border-slate-600 bg-slate-800 text-white text-[8px] font-bold"
                                >
                                    <option value="viridis">🌈 Viridis</option>
                                    <option value="plasma">🔥 Plasma</option>
                                    <option value="hot">🌡️ Hot</option>
                                    <option value="cool">❄️ Cool</option>
                                    <option value="spring">🌸 Spring</option>
                                    <option value="summer">☀️ Summer</option>
                                    <option value="autumn">🍂 Autumn</option>
                                    <option value="winter">❄️ Winter</option>
                                    <option value="twilight">🌅 Twilight</option>
                                    <option value="spectral">✨ Spectral</option>
                                    <option value="ocean">🌊 Ocean</option>
                                </select>
                                <div className="text-[7px] text-slate-500 mt-2 italic text-center">
                                    Colormap cMasher para visualización
                                </div>
                            </div>
                        </div>
                    )}
                    {rasterMessage ? (
                        <p className="text-[9px] text-indigo-300 mt-3 text-center">{rasterMessage}</p>
                    ) : null}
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
function BandSpectrumPanel({ visible, onClose, rasterLayer, brightness, contrast, gamma, isLightTheme }) {
    if (!rasterLayer) return null;

    const bandCount = rasterLayer.bandCount || 1;
    const bandLabels = ['Azul', 'Verde', 'Rojo', 'NIR', 'SWIR', 'TIR', 'B7', 'B8A', 'B11', 'B12', 'Extra'];
    const bandWavelengths = [450, 560, 660, 840, 1600, 10600, 2190, 865, 1610, 2290, 0];

    // Simular valores espectrales basados en controles del usuario
    const generateSpectralValues = () => {
        const base = [45, 60, 85, 40, 30, 95, 80, 50, 65, 40, 20];
        return base.slice(0, bandCount).map(val => {
            let adjusted = val;
            adjusted = adjusted * brightness;
            adjusted = (adjusted - 50) * contrast + 50;
            adjusted = Math.pow(adjusted / 100, 1 / gamma) * 100;
            return Math.max(10, Math.min(100, adjusted));
        });
    };

    const spectralValues = generateSpectralValues();
    const maxBands = Math.min(bandCount, 11);

    // Clases dinámicas según tema
    const bgClass = isLightTheme ? 'bg-gray-50 border-gray-200' : 'bg-slate-900 border-blue-500/30';
    const textPrimaryClass = isLightTheme ? 'text-gray-900' : 'text-white';
    const textSecondaryClass = isLightTheme ? 'text-gray-600' : 'text-gray-500';
    const subHeaderBgClass = isLightTheme ? 'bg-gray-100' : 'bg-slate-800/50';
    const barGradientClass = isLightTheme
        ? 'from-blue-400 via-cyan-300 to-blue-200'
        : 'from-blue-500 via-cyan-400 to-blue-300';
    const chartBgClass = isLightTheme ? 'bg-gray-100' : 'bg-slate-900/70';
    const chartBorderClass = isLightTheme ? 'border-gray-300' : 'border-slate-800/50';

    return (
        <div className={`border-t ${bgClass} shadow-2xl}`}>
            <div className="w-full max-w-full px-6 py-5">
                {/* Header */}
                <div className="flex justify-between items-start mb-5 gap-4">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                        <i className="bi bi-activity text-blue-400 text-lg shrink-0"></i>
                        <div className="min-w-0">
                            <h4 className={`text-sm font-black uppercase tracking-widest truncate ${textPrimaryClass}`}>Espectro de Bandas</h4>
                            <p className={`text-[8px] uppercase font-bold truncate ${textSecondaryClass}`}>📊 {rasterLayer.name}</p>
                        </div>
                    </div>

                    {/* Indicadores de Controles */}
                    <div className="flex items-center gap-3 text-[8px] whitespace-nowrap shrink-0">
                        <span className={`flex items-center gap-1 ${textSecondaryClass}`}>
                            <i className="bi bi-brightness-high text-yellow-400"></i>
                            <span className="font-bold text-yellow-600 dark:text-yellow-300">{brightness.toFixed(2)}</span>
                        </span>
                        <span className={`flex items-center gap-1 ${textSecondaryClass}`}>
                            <i className="bi bi-contrast text-cyan-500"></i>
                            <span className="font-bold text-cyan-700 dark:text-cyan-300">{contrast.toFixed(2)}</span>
                        </span>
                        <span className={`flex items-center gap-1 ${textSecondaryClass}`}>
                            <i className="bi bi-sliders text-indigo-500"></i>
                            <span className="font-bold text-indigo-700 dark:text-indigo-300">{gamma.toFixed(2)}</span>
                        </span>
                    </div>

                    <button
                        onClick={onClose}
                        className={`btn btn-ghost btn-circle btn-sm shrink-0 ${isLightTheme ? 'hover:bg-gray-200' : 'hover:bg-slate-800'}`}
                        title="Cerrar panel"
                    >
                        <i className="bi bi-x-lg text-lg"></i>
                    </button>
                </div>

                {/* Gráfico de Bandas - Responsive */}
                <div className={`h-40 flex items-end gap-1.5 px-3 mb-4 rounded-lg p-4 border ${chartBgClass} ${chartBorderClass}`}>
                    {spectralValues.map((h, i) => (
                        <div key={i} className="flex-1 flex flex-col items-center group">
                            <div
                                className={`w-full bg-gradient-to-t ${barGradientClass} rounded-sm transition-all duration-200 ${isLightTheme ? 'hover:shadow-lg' : 'hover:shadow-[0_0_15px_rgba(34,197,94,0.4)]'} cursor-pointer`}
                                style={{ height: `${h}%`, minHeight: '2px' }}
                                title={`Banda ${i + 1}: ${bandLabels[i]} (${bandWavelengths[i]}nm) - ${(h * 10).toFixed(0)} DN`}
                            ></div>
                            <div className={`text-[7px] font-bold mt-2 uppercase ${textSecondaryClass} group-hover:text-blue-400 transition`}>
                                B{i + 1}
                            </div>
                        </div>
                    ))}
                </div>

                {/* Labels de Bandas - Responsive */}
                <div
                    className={`flex justify-between text-[7px] font-black uppercase tracking-tighter px-3 pb-2 overflow-x-auto ${textSecondaryClass}`}
                    style={{
                        minWidth: '100%',
                        overscrollBehavior: 'contain'
                    }}
                >
                    {Array.from({ length: maxBands }).map((_, i) => (
                        <span key={i} className="whitespace-nowrap px-1">
                            {bandLabels[i]}<br />({bandWavelengths[i]}nm)
                        </span>
                    ))}
                </div>

                {/* Info adicional */}
                <div className={`mt-3 pt-3 border-t ${isLightTheme ? 'border-gray-300' : 'border-slate-800/50'} ${textSecondaryClass} flex justify-between px-3 text-[8px]`}>
                    <span>📊 Bandas: {bandCount} | 📁 {rasterLayer.type === 'geotiff' ? 'GeoTIFF' : 'Imagen'}</span>
                    <span>✨ Controles en tiempo real</span>
                </div>
            </div>
        </div>
    );
}

// ========================================================================
// COMPONENTE: RASTER METADATA PANEL
// ========================================================================
function RasterMetadataPanel({ rasterLayer, isLightTheme, onClose }) {
    if (!rasterLayer) return null;

    const bgClass = isLightTheme ? 'bg-gray-50 border-gray-200' : 'bg-slate-900 border-blue-500/30';
    const textPrimaryClass = isLightTheme ? 'text-gray-900' : 'text-white';
    const textSecondaryClass = isLightTheme ? 'text-gray-600' : 'text-gray-500';
    const headerBgClass = isLightTheme ? 'bg-gray-100' : 'bg-slate-800/50';
    const entryCellClass = isLightTheme ? 'bg-gray-100 border-gray-300' : 'bg-slate-800/30 border-slate-700/50';

    const metadataItems = [
        { label: '📄 Archivo', value: rasterLayer.name },
        { label: '🔷 Tipo', value: rasterLayer.type === 'geotiff' ? 'GeoTIFF' : rasterLayer.type },
        { label: '🌍 CRS', value: rasterLayer.sourceCrs || 'No disponible' },
        { label: '📊 Bandas', value: rasterLayer.bandCount || 'N/A' },
        { label: '📐 Pixel Size', value: rasterLayer.pixelSize ? `${rasterLayer.pixelSize}m` : 'N/A' },
        { label: '👁️ Opacidad', value: `${Math.round((rasterLayer.opacity || 0.9) * 100)}%` },
        { label: '💾 Estado', value: rasterLayer.visible ? '🟢 Visible' : '🔴 Oculto' }
    ];

    if (rasterLayer.bounds) {
        metadataItems.push(
            { label: '🗺️ Bounds (N)', value: rasterLayer.bounds.north?.toFixed(4) || 'N/A' },
            { label: '🗺️ Bounds (S)', value: rasterLayer.bounds.south?.toFixed(4) || 'N/A' },
            { label: '🗺️ Bounds (E)', value: rasterLayer.bounds.east?.toFixed(4) || 'N/A' },
            { label: '🗺️ Bounds (W)', value: rasterLayer.bounds.west?.toFixed(4) || 'N/A' }
        );
    }

    return (
        <div className={`border-t ${bgClass} shadow-2xl`}>
            <div className="w-full max-w-full px-6 py-5">
                {/* Header */}
                <div className="flex justify-between items-start mb-5 gap-4">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                        <i className="bi bi-info-circle text-blue-400 text-lg shrink-0"></i>
                        <div className="min-w-0">
                            <h4 className={`text-sm font-black uppercase tracking-widest truncate ${textPrimaryClass}`}>Metadatos de Imagen</h4>
                            <p className={`text-[8px] uppercase font-bold truncate ${textSecondaryClass}`}>ℹ️ {rasterLayer.name}</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className={`btn btn-ghost btn-circle btn-sm shrink-0 ${isLightTheme ? 'hover:bg-gray-200' : 'hover:bg-slate-800'}`}
                        title="Cerrar panel"
                    >
                        <i className="bi bi-x-lg text-lg"></i>
                    </button>
                </div>

                {/* Grid de Metadata */}
                <div className="grid grid-cols-2 gap-3 max-h-96 overflow-y-auto">
                    {metadataItems.map((item, idx) => (
                        <div key={idx} className={`p-3 rounded-lg border ${entryCellClass}`}>
                            <div className={`text-[8px] font-black uppercase tracking-widest mb-1 text-blue-400`}>
                                {item.label}
                            </div>
                            <div className={`text-[9px] font-mono font-bold break-words ${textPrimaryClass}`}>
                                {String(item.value).substring(0, 50)}
                            </div>
                        </div>
                    ))}
                </div>

                {/* Footer */}
                <div className={`mt-4 pt-3 border-t ${isLightTheme ? 'border-gray-300' : 'border-slate-800/50'} ${textSecondaryClass} text-center text-[8px]`}>
                    ✨ Información completa del raster activo
                </div>
            </div>
        </div>
    );
}

// ========================================================================
// COMPONENTE: BAND ASSIGNMENT PANEL
// ========================================================================
function BandAssignmentPanel({ rasterLayers, bandAssignments, onAssignmentChange, isLightTheme, onClose, onRasterProcess, isRasterProcessing }) {
    const [draggedRasterId, setDraggedRasterId] = useState(null);
    const [selectedSatellite, setSelectedSatellite] = useState('sentinel2');

    // Definiciones de bandas para cada satélite
    const satelliteConfigs = {
        sentinel2: {
            name: 'Sentinel-2',
            bands: ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B8A', 'B11', 'B12'],
            descriptions: {
                'B1': 'Aerosol', 'B2': 'Azul', 'B3': 'Verde', 'B4': 'Rojo', 'B5': 'NIR-1',
                'B6': 'NIR-2', 'B7': 'NIR-3', 'B8': 'NIR-4', 'B8A': 'NIR-5', 'B11': 'SWIR-1', 'B12': 'SWIR-2'
            }
        },
        sentinel1: {
            name: 'Sentinel-1',
            bands: ['VV', 'VH', 'VV_ASC', 'VH_ASC'],
            descriptions: {
                'VV': 'Polarización VV', 'VH': 'Polarización VH', 'VV_ASC': 'VV Ascendente', 'VH_ASC': 'VH Ascendente'
            }
        },
        landsat8: {
            name: 'Landsat-8',
            bands: ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10', 'B11'],
            descriptions: {
                'B1': 'Costero', 'B2': 'Azul', 'B3': 'Verde', 'B4': 'Rojo', 'B5': 'NIR',
                'B6': 'SWIR-1', 'B7': 'SWIR-2', 'B8': 'Pancromático', 'B9': 'Cirros', 'B10': 'Thermal-1', 'B11': 'Thermal-2'
            }
        },
        sentinel3: {
            name: 'Sentinel-3',
            bands: ['Oa01', 'Oa02', 'Oa03', 'Oa04', 'Oa05', 'Oa06', 'Oa07', 'Oa08', 'Oa09', 'Oa10', 'Oa11', 'Oa12'],
            descriptions: {
                'Oa01': '400nm', 'Oa02': '412.5nm', 'Oa03': '442.5nm', 'Oa04': '490nm', 'Oa05': '510nm', 'Oa06': '560nm',
                'Oa07': '620nm', 'Oa08': '665nm', 'Oa09': '673.75nm', 'Oa10': '681.25nm', 'Oa11': '708.75nm', 'Oa12': '753.75nm'
            }
        },
        modis: {
            name: 'MODIS',
            bands: ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10'],
            descriptions: {
                'B1': '620-670nm Rojo', 'B2': '841-876nm NIR', 'B3': '459-479nm Azul', 'B4': '545-565nm Verde',
                'B5': '1230-1250nm SWIR-1', 'B6': '1628-1652nm SWIR-2', 'B7': '2105-2155nm SWIR-3',
                'B8': '405-420nm Azul-UV', 'B9': '438-448nm Azul-UV', 'B10': '483-493nm Verde-UV'
            }
        }
    };

    const currentConfig = satelliteConfigs[selectedSatellite];
    const currentBands = currentConfig.bands;
    const bandDescriptions = currentConfig.descriptions;

    const bgClass = isLightTheme ? 'bg-gray-50 border-gray-200' : 'bg-slate-900 border-blue-500/30';
    const textPrimaryClass = isLightTheme ? 'text-gray-900' : 'text-white';
    const textSecondaryClass = isLightTheme ? 'text-gray-600' : 'text-gray-500';
    const cellBgClass = isLightTheme ? 'bg-white border-gray-300 hover:bg-blue-50' : 'bg-slate-800/50 border-slate-700/50 hover:bg-blue-900/30';
    const rasterItemClass = isLightTheme ? 'bg-blue-100 border-blue-300 text-blue-900' : 'bg-blue-900/30 border-blue-700/50 text-blue-300';
    const assignedClass = isLightTheme ? 'bg-green-100 border-green-400' : 'bg-green-900/30 border-green-700/50';

    const handleDragStart = (rasterId) => {
        setDraggedRasterId(rasterId);
    };

    const handleDragOver = (e) => {
        e.preventDefault();
    };

    const handleDropOnBand = (bandId) => {
        if (draggedRasterId) {
            onAssignmentChange(draggedRasterId, bandId);
            setDraggedRasterId(null);
        }
    };

    const handleClearAssignment = (bandId) => {
        onAssignmentChange(null, bandId);
    };

    const getAssignedRasterForBand = (bandId) => {
        return Object.entries(bandAssignments).find(([rasterId, band]) => band === bandId)?.[0];
    };

    return (
        <div className={`border-t ${bgClass} shadow-2xl w-full`}>
            <div className="w-full max-w-full px-6 py-5">
                {/* Header */}
                <div className="flex justify-between items-center mb-5 gap-4">
                    <div className="flex items-center gap-3 flex-1">
                        <i className="bi bi-diagram-3 text-blue-400 text-lg"></i>
                        <div>
                            <h4 className={`text-sm font-black uppercase tracking-widest ${textPrimaryClass}`}>Asignación de Bandas</h4>
                            <p className={`text-[8px] uppercase font-bold ${textSecondaryClass}`}>🔗 Arrastra imágenes a sus bandas</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className={`btn btn-ghost btn-circle btn-sm ${isLightTheme ? 'hover:bg-gray-200' : 'hover:bg-slate-800'}`}
                        title="Cerrar panel"
                    >
                        <i className="bi bi-x-lg text-lg"></i>
                    </button>
                </div>

                {/* Pipeline de Transformación - Botones NDVI, NDWI, NDBR, SAVI, EVI, NDSI */}
                <div className="mb-4 p-4 rounded-lg border" style={{ borderColor: isLightTheme ? '#d1d5db' : '#475569', backgroundColor: isLightTheme ? '#f3f4f6' : '#1e293b' }}>
                    <div className="text-[9px] font-black uppercase mb-3 text-slate-400">
                        🔄 Pipeline de Transformación
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            className="btn btn-xs btn-outline border-slate-700 text-[9px] flex justify-between items-center px-3 group hover:bg-green-950/30"
                            onClick={() => onRasterProcess && onRasterProcess('ndvi')}
                            disabled={isRasterProcessing}
                        >
                            NDVI <i className="bi bi-tree text-green-500"></i>
                        </button>
                        <button
                            className="btn btn-xs btn-outline border-slate-700 text-[9px] flex justify-between items-center px-3 group hover:bg-blue-950/30"
                            onClick={() => onRasterProcess && onRasterProcess('ndwi')}
                            disabled={isRasterProcessing}
                        >
                            NDWI <i className="bi bi-droplet-fill text-blue-400"></i>
                        </button>
                        <button
                            className="btn btn-xs btn-outline border-slate-700 text-[9px] flex justify-between items-center px-3 group hover:bg-orange-950/30"
                            onClick={() => onRasterProcess && onRasterProcess('ndbr')}
                            disabled={isRasterProcessing}
                        >
                            NDBR <i className="bi bi-fire text-orange-500"></i>
                        </button>
                        <button
                            className="btn btn-xs btn-outline border-slate-700 text-[9px] flex justify-between items-center px-3 group hover:bg-yellow-950/30"
                            onClick={() => onRasterProcess && onRasterProcess('savi')}
                            disabled={isRasterProcessing}
                        >
                            SAVI <i className="bi bi-brightness-high text-yellow-500"></i>
                        </button>
                        <button
                            className="btn btn-xs btn-outline border-slate-700 text-[9px] flex justify-between items-center px-3 group hover:bg-purple-950/30"
                            onClick={() => onRasterProcess && onRasterProcess('evi')}
                            disabled={isRasterProcessing}
                        >
                            EVI <i className="bi bi-gem text-purple-400"></i>
                        </button>
                        <button
                            className="btn btn-xs btn-outline border-slate-700 text-[9px] flex justify-between items-center px-3 group hover:bg-cyan-950/30"
                            onClick={() => onRasterProcess && onRasterProcess('ndsi')}
                            disabled={isRasterProcessing}
                        >
                            NDSI <i className="bi bi-snow text-cyan-400"></i>
                        </button>
                    </div>
                </div>

                {/* Selector de Satélite */}
                <div className="mb-4 p-4 rounded-lg border" style={{ borderColor: isLightTheme ? '#d1d5db' : '#475569', backgroundColor: isLightTheme ? '#f3f4f6' : '#1e293b' }}>
                    <label className="text-[9px] font-black uppercase mb-2 text-slate-400 block">
                        📡 Seleccionar Satélite
                    </label>
                    <select
                        value={selectedSatellite}
                        onChange={(e) => setSelectedSatellite(e.target.value)}
                        className="w-full p-2 rounded border text-[9px] font-bold bg-slate-950 border-slate-700 text-white"
                    >
                        <option value="sentinel2">Sentinel-2 (ESA)</option>
                        <option value="sentinel1">Sentinel-1 (ESA)</option>
                        <option value="landsat8">Landsat-8 (USGS)</option>
                        <option value="sentinel3">Sentinel-3 (ESA)</option>
                        <option value="modis">MODIS (NASA)</option>
                    </select>
                </div>

                {/* Layout: Izquierda (Rasters) y Derecha (Bandas) */}
                <div className="grid grid-cols-2 gap-4">
                    {/* LADO IZQUIERDO: Rasters disponibles */}
                    <div className="flex flex-col border rounded-lg p-4"
                        style={{ borderColor: isLightTheme ? '#d1d5db' : '#475569', backgroundColor: isLightTheme ? '#f3f4f6' : '#1e293b', maxHeight: '400px', overflowY: 'auto' }}>
                        <div className="text-[9px] font-black uppercase mb-3 text-blue-400">
                            📁 Imágenes Cargadas
                        </div>
                        {rasterLayers.length === 0 ? (
                            <div className={`text-[8px] italic text-center py-8 ${textSecondaryClass}`}>
                                Sin imágenes cargadas
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {rasterLayers.map(raster => (
                                    <div
                                        key={raster.id}
                                        draggable={true}
                                        onDragStart={() => handleDragStart(raster.id)}
                                        className={`p-3 rounded border-2 cursor-move text-[9px] font-bold transition-all ${rasterItemClass}`}
                                    >
                                        <div className="truncate font-bold">{raster.name}</div>
                                        <div className="text-[7px] opacity-70 mt-1">({raster.bandCount || 1} bandas)</div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* LADO DERECHO: Bandas del Satélite Seleccionado */}
                    <div className="flex flex-col border rounded-lg p-4"
                        style={{ borderColor: isLightTheme ? '#d1d5db' : '#475569', backgroundColor: isLightTheme ? '#f3f4f6' : '#1e293b', maxHeight: '400px', overflowY: 'auto' }}>
                        <div className="text-[9px] font-black uppercase mb-3 text-blue-400">
                            📊 Bandas {currentConfig.name}
                        </div>
                        <div className="space-y-2">
                            {currentBands.map(bandId => {
                                const assignedRasterId = getAssignedRasterForBand(bandId);
                                const assignedRaster = assignedRasterId ? rasterLayers.find(r => r.id === assignedRasterId) : null;

                                return (
                                    <div
                                        key={bandId}
                                        onDragOver={handleDragOver}
                                        onDrop={() => handleDropOnBand(bandId)}
                                        className={`p-3 rounded border-2 text-[9px] transition-all cursor-drop minimum h-16`}
                                        style={{
                                            borderColor: assignedRaster ? (isLightTheme ? '#22c55e' : '#16a34a') : (isLightTheme ? '#d1d5db' : '#475569'),
                                            backgroundColor: assignedRaster ? (isLightTheme ? '#dcfce7' : '#166534') : (isLightTheme ? '#ffffff' : '#0f172a')
                                        }}
                                    >
                                        <div className="font-black text-blue-500 mb-1">
                                            {bandId}
                                        </div>
                                        <div className="text-[7px] mb-1">
                                            {bandDescriptions[bandId] || 'Banda'}
                                        </div>
                                        {assignedRaster ? (
                                            <div className="flex justify-between items-start gap-1">
                                                <div className="text-[7px] font-bold truncate">
                                                    ✅ {assignedRaster.name}
                                                </div>
                                                <button
                                                    onClick={() => handleClearAssignment(bandId)}
                                                    className="text-[8px] opacity-60 hover:opacity-100"
                                                    title="Limpiar"
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                        ) : (
                                            <div className={`text-[7px] italic ${textSecondaryClass}`}>
                                                Arrastra aquí
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className={`mt-4 pt-3 border-t text-center text-[8px] ${textSecondaryClass}`}
                    style={{ borderColor: isLightTheme ? '#d1d5db' : '#334155' }}>
                    ℹ️ Asignaciones para cálculos automáticos (NDVI, NDWI, NDBR, SAVI, EVI, NDSI)
                </div>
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
    const [isAgroTableOpen, setIsAgroTableOpen] = useState(false);
    const [isGisTableOpen, setIsGisTableOpen] = useState(false);
    const [isCalcOpen, setIsCalcOpen] = useState(false);
    const [isSelectionMode, setIsSelectionMode] = useState(false);
    const [selectionType, setSelectionType] = useState('click'); // 'click' | 'lasso'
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
    const [showRasterMetadata, setShowRasterMetadata] = useState(false);
    const [showBandAssignment, setShowBandAssignment] = useState(false);
    const [bandAssignments, setBandAssignments] = useState({});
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

    const handleBandAssignment = (rasterId, bandId) => {
        setBandAssignments(prev => {
            const newAssignments = { ...prev };

            // Si rasterId es null, limpiamos la asignación de esa banda
            if (rasterId === null) {
                delete newAssignments[Object.keys(newAssignments).find(key => newAssignments[key] === bandId)];
            } else {
                // Buscamos si este raster ya está asignado a otra banda y lo quitamos
                Object.keys(newAssignments).forEach(key => {
                    if (newAssignments[key] === bandId && key !== rasterId) {
                        delete newAssignments[key];
                    }
                });
                // Asignamos el nuevo raster a la banda
                newAssignments[rasterId] = bandId;
            }

            return newAssignments;
        });
    };

    const parseProjectionCode = (projection) => {
        if (Number.isFinite(Number(projection))) return Math.trunc(Number(projection));
        if (typeof projection === 'string') {
            const match = projection.match(/(\d{4,6})/);
            if (match) return Number(match[1]);
        }
        return null;
    };

    const getRasterBoundsFromGeoRaster = (georaster) => {
        if (!georaster) return null;
        const xmin = Number(georaster.xmin);
        const xmax = Number(georaster.xmax);
        const ymin = Number(georaster.ymin);
        const ymax = Number(georaster.ymax);
        if (![xmin, xmax, ymin, ymax].every((n) => Number.isFinite(n))) return null;
        const west = Math.min(xmin, xmax);
        const east = Math.max(xmin, xmax);
        const south = Math.min(ymin, ymax);
        const north = Math.max(ymin, ymax);
        if (west === east || south === north) return null;
        const isGeographicBounds =
            west >= -180 && east <= 180 &&
            south >= -90 && north <= 90;
        if (!isGeographicBounds) {
            const projectionCode = parseProjectionCode(georaster.projection);
            const epsgCode = Number.isFinite(projectionCode) ? `EPSG:${projectionCode}` : null;
            if (epsgCode && window.proj4) {
                try {
                    const swProjected = window.proj4(epsgCode, 'EPSG:4326', [west, south]);
                    const neProjected = window.proj4(epsgCode, 'EPSG:4326', [east, north]);
                    const swLng = Number(swProjected?.[0]);
                    const swLat = Number(swProjected?.[1]);
                    const neLng = Number(neProjected?.[0]);
                    const neLat = Number(neProjected?.[1]);
                    const transformedValid =
                        [swLng, swLat, neLng, neLat].every((n) => Number.isFinite(n)) &&
                        swLng >= -180 && swLng <= 180 &&
                        neLng >= -180 && neLng <= 180 &&
                        swLat >= -90 && swLat <= 90 &&
                        neLat >= -90 && neLat <= 90;
                    if (transformedValid) {
                        return [
                            [Math.min(swLat, neLat), Math.min(swLng, neLng)],
                            [Math.max(swLat, neLat), Math.max(swLng, neLng)]
                        ];
                    }
                } catch (error) {
                    // no-op
                }
            }
            return null;
        }
        return [[south, west], [north, east]];
    };

    const getDefaultImageBounds = () => {
        if (window.map && window.map.getBounds) {
            const b = window.map.getBounds();
            return [[b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()]];
        }
        return [[-33.56, -70.78], [-33.35, -70.52]];
    };

    const ensureProjectionDefinition = async (projection) => {
        const codeNum = parseProjectionCode(projection);
        if (!Number.isFinite(codeNum) || !window.proj4?.defs) return;
        const code = `EPSG:${codeNum}`;
        if (code === 'EPSG:4326' || code === 'EPSG:3857') return;
        if (window.proj4.defs(code)) return;

        // Definiciones UTM WGS84 offline (evita depender de red para EPSG 326xx/327xx).
        if (codeNum >= 32601 && codeNum <= 32660) {
            const zone = codeNum - 32600;
            window.proj4.defs(code, `+proj=utm +zone=${zone} +datum=WGS84 +units=m +no_defs +type=crs`);
            return;
        }
        if (codeNum >= 32701 && codeNum <= 32760) {
            const zone = codeNum - 32700;
            window.proj4.defs(code, `+proj=utm +zone=${zone} +south +datum=WGS84 +units=m +no_defs +type=crs`);
            return;
        }

        try {
            const response = await fetch(`https://epsg.io/${codeNum}.proj4`);
            if (!response.ok) return;
            const definition = (await response.text()).trim();
            if (!definition || definition.toLowerCase().includes('not found')) return;
            window.proj4.defs(code, definition);
        } catch (error) {
            // no-op
        }
    };

    const prepareSentinelStatistics = (georaster) => {
        if (!georaster || !georaster.values) {
            console.warn('⚠️ prepareSentinelStatistics: georaster o values inválido');
            return { min: 0, max: 65535, scaleFactor: 1, percentile2: 0, percentile98: 65535, bandStats: [], error: 'no_values' };
        }

        const bandStats = [];
        const values = Array.isArray(georaster.values) ? georaster.values : [georaster.values];

        console.log(`📊 Leyendo ${values.length} banda(s) de georaster...`);

        // Para cada banda, calcular estadísticas correctas
        values.forEach((band, bandIdx) => {
            if (!band) {
                console.warn(`⚠️ Banda ${bandIdx} es null/undefined`);
                return;
            }

            // Conversión robusta a array SIN usar .flat() que falla en TypedArray
            let flatArray = [];

            // Caso 1: Es un TypedArray (Uint16Array, Float32Array, etc.)
            if (ArrayBuffer.isView(band)) {
                flatArray = Array.from(band);
                console.log(`📈 Banda ${bandIdx}: TypedArray (${band.constructor.name}) de ${band.length} píxeles`);
            }
            // Caso 2: Es un Array normal
            else if (Array.isArray(band)) {
                // Verificar si es array 2D (filas de píxeles)
                if (band.length > 0 && (Array.isArray(band[0]) || ArrayBuffer.isView(band[0]))) {
                    // Desempaquetar array 2D SIN usar .flat()
                    for (let row = 0; row < band.length; row++) {
                        const rowData = band[row];
                        if (ArrayBuffer.isView(rowData)) {
                            flatArray.push(...rowData);
                        } else if (Array.isArray(rowData)) {
                            flatArray.push(...rowData);
                        } else {
                            flatArray.push(rowData);
                        }
                    }
                    console.log(`📈 Banda ${bandIdx}: Array 2D deserializado (${band.length} filas)`);
                } else {
                    // Array 1D
                    flatArray = Array.from(band);
                    console.log(`📈 Banda ${bandIdx}: Array 1D de ${band.length} píxeles`);
                }
            } else {
                console.warn(`⚠️ Banda ${bandIdx}: Formato desconocido`, band.constructor.name);
                return;
            }

            if (flatArray.length === 0) {
                console.warn(`⚠️ Banda ${bandIdx}: Array plano vacío`);
                return;
            }

            // Filtrar valores válidos (excluir noData, infinitos, NaN)
            const validValues = flatArray
                .filter(v => {
                    const num = Number(v);
                    return Number.isFinite(num) &&
                        num !== georaster.noDataValue &&
                        num !== null &&
                        num !== undefined;
                })
                .sort((a, b) => Number(a) - Number(b));

            if (validValues.length === 0) {
                console.warn(`⚠️ Banda ${bandIdx}: Sin valores válidos después de filtrar`);
                return;
            }

            // Calcular percentiles REALES (ignorar extremos)
            const p2Index = Math.max(0, Math.floor((validValues.length - 1) * 0.02));
            const p98Index = Math.min(validValues.length - 1, Math.ceil((validValues.length - 1) * 0.98));

            const rawPercentile2 = Number(validValues[p2Index]);
            const rawPercentile98 = Number(validValues[p98Index]);
            const rawMedian = Number(validValues[Math.floor(validValues.length / 2)]);
            const rawMin = Number(validValues[0]);
            const rawMax = Number(validValues[validValues.length - 1]);

            // Para Sentinel-2, detectar si necesita escalar (UInt16 típicamente)
            // Si maxVal está en rango Sentinel-2 (> 10000 y <= 65535), aplicar /10000
            const isRawSentinel = rawMax > 10000 && rawMax <= 65535;
            const scaleFactor = isRawSentinel ? 0.0001 : 1; // DN/10000 = reflectancia

            console.log(`✅ Banda ${bandIdx}: isRawSentinel=${isRawSentinel}, scaleFactor=${scaleFactor}, rawMin=${rawMin}, rawMax=${rawMax}, P2=${rawPercentile2}, P98=${rawPercentile98}`);

            bandStats.push({
                bandIndex: bandIdx,
                // Almacenar sin escalar aquí
                rawPercentile2: rawPercentile2,
                rawPercentile98: rawPercentile98,
                scaleFactor: scaleFactor,
                isRawSentinel: isRawSentinel,
                // Valores escalados para compatibilidad
                min: rawPercentile2 * scaleFactor,
                max: rawPercentile98 * scaleFactor,
                median: rawMedian * scaleFactor,
                // Debug info
                sampleCount: validValues.length,
                rawMin: rawMin,
                rawMax: rawMax
            });
        });

        if (bandStats.length === 0) {
            console.error('❌ prepareSentinelStatistics: NO se calcularon estadísticas para ninguna banda!');
            return { min: 0, max: 65535, scaleFactor: 1, percentile2: 0, percentile98: 65535, bandStats: [], error: 'no_stats' };
        }

        // Usar la primera banda para estadísticas globales
        const primaryStats = bandStats[0];

        const result = {
            // Percentiles SIN escalar (valores RAW)
            rawPercentile2: primaryStats.rawPercentile2,
            rawPercentile98: primaryStats.rawPercentile98,
            scaleFactor: primaryStats.scaleFactor,
            // Percentiles escalados (para compatibilidad)
            min: primaryStats.min,
            max: primaryStats.max,
            median: primaryStats.median,
            percentile2: primaryStats.percentile2 || primaryStats.min,
            percentile98: primaryStats.percentile98 || primaryStats.max,
            // Info
            bandStats: bandStats,
            isRawSentinel: primaryStats.isRawSentinel,
            bandCount: bandStats.length
        };

        console.log(`✅ Estadísticas finales:`, result);
        return result;
    };

    const readGeoTiffMetadata = async (arrayBuffer) => {
        if (!arrayBuffer || !window.GeoTIFF?.fromArrayBuffer) return null;
        try {
            const tiff = await window.GeoTIFF.fromArrayBuffer(arrayBuffer);
            const image = await tiff.getImage();
            const geoKeys = image.getGeoKeys ? image.getGeoKeys() : {};

            // Try different keys for EPSG
            const projected = Number(geoKeys?.ProjectedCSTypeGeoKey);
            const geographic = Number(geoKeys?.GeographicTypeGeoKey);
            const pcs = Number(geoKeys?.PCS);
            const epsg = (projected > 0 ? projected : (geographic > 0 ? geographic : (pcs > 0 ? pcs : null)));

            if (Number.isFinite(epsg)) {
                await ensureProjectionDefinition(epsg);
            }

            let boundsWgs84 = null;
            let rawBbox = null;

            if (typeof image.getBoundingBox === 'function') {
                rawBbox = image.getBoundingBox();
            } else if (image.fileDirectory) {
                // Fallback direct read from file directory if getBoundingBox fails
                const dir = image.fileDirectory;
                if (dir.ModelTiepoint && dir.ModelPixelScale) {
                    const [, , , tx, ty, tz] = dir.ModelTiepoint;
                    const [sx, sy, sz] = dir.ModelPixelScale;
                    const w = image.getWidth();
                    const h = image.getHeight();
                    rawBbox = [tx, ty - (h * sy), tx + (w * sx), ty];
                }
            }

            if (Array.isArray(rawBbox) && rawBbox.length === 4) {
                const [minX, minY, maxX, maxY] = rawBbox.map(Number);
                if ([minX, minY, maxX, maxY].every(Number.isFinite)) {
                    const alreadyWgs84 = minX >= -180 && maxX <= 180 && minY >= -90 && maxY <= 90;
                    if (alreadyWgs84) {
                        boundsWgs84 = [[Math.min(minY, maxY), Math.min(minX, maxX)], [Math.max(minY, maxY), Math.max(minX, maxX)]];
                    } else if (Number.isFinite(epsg) && window.proj4) {
                        try {
                            const from = `EPSG:${Math.trunc(epsg)}`;
                            const sw = window.proj4(from, 'EPSG:4326', [minX, minY]);
                            const ne = window.proj4(from, 'EPSG:4326', [maxX, maxY]);
                            if (sw && ne) boundsWgs84 = [[Math.min(sw[1], ne[1]), Math.min(sw[0], ne[0])], [Math.max(sw[1], ne[1]), Math.max(sw[0], ne[0])]];
                        } catch (e) { console.warn("Proj4 transformation failed in metadata read", e); }
                    }
                }
            }

            return {
                epsg: Number.isFinite(epsg) ? Math.trunc(epsg) : null,
                boundsWgs84,
                width: image.getWidth(),
                height: image.getHeight()
            };
        } catch (error) {
            console.error("Metadata extraction error:", error);
            return null;
        }
    };

    const buildGeoRasterPreview = async (georaster, maxSide = 1400) => {
        try {
            if (!georaster || !window.document) return null;
            const width = Number(georaster.width);
            const height = Number(georaster.height);
            if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;

            const scale = Math.min(1, maxSide / Math.max(width, height));
            const outW = Math.max(1, Math.round(width * scale));
            const outH = Math.max(1, Math.round(height * scale));

            let sampleValues = georaster.values;
            let sampleWidth = width;
            let sampleHeight = height;

            const hasValueCollection = (v) => {
                if (!v) return false;
                if (Array.isArray(v)) return v.length > 0;
                return ArrayBuffer.isView(v);
            };

            if (!hasValueCollection(sampleValues) && typeof georaster.getValues === 'function') {
                const readAttempts = [
                    { width: outW, height: outH, resampleMethod: 'nearest' },
                    { left: 0, top: 0, right: width, bottom: height, width: outW, height: outH, resampleMethod: 'nearest' },
                    { window: [0, 0, width, height], width: outW, height: outH, resampleMethod: 'nearest' },
                    {}
                ];
                for (let i = 0; i < readAttempts.length; i += 1) {
                    try {
                        const sampled = await georaster.getValues(readAttempts[i]);
                        if (sampled && hasValueCollection(sampled.values || sampled)) {
                            sampleValues = sampled.values || sampled;
                            sampleWidth = Number(sampled.width) || outW;
                            sampleHeight = Number(sampled.height) || outH;
                            break;
                        }
                    } catch (error) {
                        // try next strategy
                    }
                }
            }

            if (!hasValueCollection(sampleValues)) return null;
            const values = Array.isArray(sampleValues) ? sampleValues : [sampleValues];

            const canvas = window.document.createElement('canvas');
            canvas.width = outW;
            canvas.height = outH;
            const ctx = canvas.getContext('2d');
            if (!ctx) return null;
            const imageData = ctx.createImageData(outW, outH);
            const data = imageData.data;

            const bandCount = Number(georaster.numberOfRasters || values.length || 1);
            const mins = georaster.mins || [];
            const maxs = georaster.maxs || [];

            const getBand = (index) => {
                if (!values.length) return null;
                const i = Math.max(0, Math.min(values.length - 1, index));
                return values[i];
            };

            const readBandValue = (band, row, col) => {
                if (!band) return null;
                const first = band[0];
                if (Array.isArray(first) || ArrayBuffer.isView(first)) {
                    const rowData = band[row];
                    if (!rowData) return null;
                    const v = rowData[col];
                    return Number.isFinite(Number(v)) ? Number(v) : null;
                }
                if ((Array.isArray(band) || ArrayBuffer.isView(band)) && band.length === sampleWidth * sampleHeight) {
                    const v = band[row * sampleWidth + col];
                    return Number.isFinite(Number(v)) ? Number(v) : null;
                }
                return null;
            };

            const normalize = (value, min, max) => {
                if (value == null || Number.isNaN(value)) return 0;
                if (Number.isFinite(min) && Number.isFinite(max) && max > min) {
                    return Math.max(0, Math.min(1, (value - min) / (max - min)));
                }
                const abs = Math.abs(value);
                const fallbackMax = abs <= 1 ? 1 : (abs <= 255 ? 255 : (abs <= 65535 ? 65535 : abs));
                return Math.max(0, Math.min(1, value / (fallbackMax || 1)));
            };

            const toByte = (value, min, max) => {
                const n = normalize(value, min, max);
                // Enhanced contrast stretch (Auto-Levels simplified)
                // Use a power transform to lift the detail in dark/high-depth rasters
                const boosted = Math.min(1, Math.pow(n, 0.4) * 1.25);
                return Math.max(0, Math.min(255, Math.round(15 + (boosted * 240))));
            };

            const rBand = getBand(0);
            const gBand = getBand(Math.min(1, bandCount - 1));
            const bBand = getBand(Math.min(2, bandCount - 1));

            const mapXToSample = (x) => {
                if (sampleWidth <= 1 || outW <= 1) return 0;
                if (sampleWidth === outW) return x;
                return Math.max(0, Math.min(sampleWidth - 1, Math.round((x / (outW - 1)) * (sampleWidth - 1))));
            };
            const mapYToSample = (y) => {
                if (sampleHeight <= 1 || outH <= 1) return 0;
                if (sampleHeight === outH) return y;
                return Math.max(0, Math.min(sampleHeight - 1, Math.round((y / (outH - 1)) * (sampleHeight - 1))));
            };

            let pixelOffset = 0;
            for (let y = 0; y < outH; y += 1) {
                const srcY = mapYToSample(y);
                for (let x = 0; x < outW; x += 1) {
                    const srcX = mapXToSample(x);
                    const rVal = readBandValue(rBand, srcY, srcX);
                    const gVal = readBandValue(gBand, srcY, srcX);
                    const bVal = readBandValue(bBand, srcY, srcX);
                    const firstVal = rVal ?? gVal ?? bVal;

                    if (firstVal == null) {
                        data[pixelOffset] = 128;
                        data[pixelOffset + 1] = 128;
                        data[pixelOffset + 2] = 128;
                        data[pixelOffset + 3] = 255;
                    } else if (bandCount <= 1) {
                        const gray = toByte(firstVal, mins[0], maxs[0]);
                        data[pixelOffset] = gray;
                        data[pixelOffset + 1] = gray;
                        data[pixelOffset + 2] = gray;
                        data[pixelOffset + 3] = 255;
                    } else {
                        data[pixelOffset] = toByte(rVal ?? firstVal, mins[0], maxs[0]);
                        data[pixelOffset + 1] = toByte(gVal ?? firstVal, mins[1] ?? mins[0], maxs[1] ?? maxs[0]);
                        data[pixelOffset + 2] = toByte(bVal ?? firstVal, mins[2] ?? mins[0], maxs[2] ?? maxs[0]);
                        data[pixelOffset + 3] = 255;
                    }
                    pixelOffset += 4;
                }
            }

            ctx.putImageData(imageData, 0, 0);
            return canvas.toDataURL('image/png');
        } catch (error) {
            return null;
        }
    };

    const buildFallbackPreview = (width = 256, height = 256) => {
        try {
            if (!window.document) return null;
            const canvas = window.document.createElement('canvas');
            canvas.width = Math.max(2, Number(width) || 256);
            canvas.height = Math.max(2, Number(height) || 256);
            const ctx = canvas.getContext('2d');
            if (!ctx) return null;
            const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
            gradient.addColorStop(0, '#3a3a3a');
            gradient.addColorStop(1, '#c7c7c7');
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            return canvas.toDataURL('image/png');
        } catch (error) {
            return null;
        }
    };

    const canRenderImageUrl = (url, timeoutMs = 1500) => new Promise((resolve) => {
        const img = new Image();
        let done = false;
        const timer = setTimeout(() => {
            finish(false);
        }, timeoutMs);
        const finish = (result) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            img.onload = null;
            img.onerror = null;
            resolve(result);
        };
        img.onload = () => finish(true);
        img.onerror = () => finish(false);
        img.src = url;
    });

    const handleRasterUpload = async (file) => {
        if (!file) return;
        setRasterMessage('Procesando raster...');

        try {
            const ext = file.name.toLowerCase().split('.').pop();
            const rasterId = `raster_${Date.now()}`;
            const isTiffByName = /\.(tif|tiff|geotiff)$/i.test(file.name || '');
            const isTiffFile = isTiffByName || ['tif', 'tiff', 'geotiff'].includes(ext) || /tiff/i.test(file.type || '');

            if (isTiffFile) {
                const parser = [window.parseGeoraster, window.georaster, window.georaster?.default]
                    .find((candidate) => typeof candidate === 'function') || null;
                if (parser) {
                    try {
                        console.log(`📂 Cargando GeoTIFF: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`);

                        const arrayBuffer = await file.arrayBuffer();
                        console.log(`✅ ArrayBuffer leído (${(arrayBuffer.byteLength / 1024 / 1024).toFixed(2)} MB)`);

                        const metadata = await readGeoTiffMetadata(arrayBuffer);
                        console.log(`✅ Metadatos leídos:`, metadata);

                        const georaster = await parser(arrayBuffer);
                        console.log(`✅ GeoRaster parseado:`, {
                            width: georaster.width,
                            height: georaster.height,
                            noDataValue: georaster.noDataValue,
                            numberOfRasters: georaster.numberOfRasters,
                            valuesLength: georaster.values?.length,
                            hasProjection: !!georaster.projection
                        });

                        // NO hacer .flat() aquí - prepareSentinelStatistics ya lo hace correctamente

                        const projectionCode = parseProjectionCode(georaster.projection) || metadata?.epsg || null;
                        if (projectionCode) {
                            await ensureProjectionDefinition(projectionCode);
                        }
                        const bounds = getRasterBoundsFromGeoRaster(georaster) || metadata?.boundsWgs84 || null;
                        const bandCount = Number(georaster.numberOfRasters || georaster.values?.length || 1);
                        const previewImageUrl = await buildGeoRasterPreview(georaster) ||
                            buildFallbackPreview(georaster.width, georaster.height);
                        const effectiveBounds = bounds || getDefaultImageBounds();
                        const sourceCrs = (projectionCode && projectionCode !== 0) ? `EPSG:${projectionCode}` : 'PROJ_AUTO/NONE';

                        // Preparar estadísticas Sentinel-2 (cálculo una sola vez al cargar)
                        console.log(`🔬 Calculando estadísticas Sentinel-2...`);
                        const sentinelStats = prepareSentinelStatistics(georaster);

                        if (sentinelStats.error) {
                            console.error(`❌ Error al calcular estadísticas:`, sentinelStats.error);
                            setRasterMessage(`Error al procesar raster: ${sentinelStats.error}`);
                            return;
                        }

                        const newRasterLayer = {
                            id: rasterId,
                            name: file.name,
                            type: 'geotiff',
                            georaster,
                            bounds: effectiveBounds,
                            previewImageUrl,
                            sourceCrs,
                            pixelSize: metadata?.pixelSize || null,
                            visible: true,
                            opacity: 0.9,
                            processMode: 'original',
                            bandCount,
                            brightness: 1,
                            contrast: 1,
                            gamma: 1,
                            colormap: 'viridis',
                            sentinelStats: sentinelStats
                        };

                        console.log(`✅ newRasterLayer creado con sentinelStats:`, sentinelStats);

                        setRasterLayers((prev) => [...prev, newRasterLayer]);
                        setActiveRasterLayerId(rasterId);
                        fitMapToBounds(effectiveBounds);

                        const msg = bounds
                            ? `Raster cargado: ${file.name} (${sourceCrs})`
                            : `Raster proyectado en vista actual: ${file.name} (${sourceCrs})`;
                        console.log(`✅ ${msg}`);
                        setRasterMessage(msg);
                        return;
                    } catch (parseError) {
                        console.error('❌ Error al parsear GeoTIFF:', parseError);
                        console.warn('GeoTIFF parse fallback to image overlay:', parseError);
                    }
                }

                const url = URL.createObjectURL(file);
                const renderableAsImage = await canRenderImageUrl(url);
                const bounds = getDefaultImageBounds();
                const fallbackImageUrl = renderableAsImage
                    ? url
                    : buildFallbackPreview(512, 512);

                if (!fallbackImageUrl) {
                    URL.revokeObjectURL(url);
                    throw new Error('No se pudo preparar vista previa raster para este TIFF.');
                }

                if (!renderableAsImage) {
                    URL.revokeObjectURL(url);
                }

                const newRasterLayer = {
                    id: rasterId,
                    name: file.name,
                    type: 'image',
                    imageUrl: fallbackImageUrl,
                    bounds,
                    sourceCrs: 'SIN_CRS',
                    visible: true,
                    opacity: 0.85,
                    processMode: 'original',
                    bandCount: 1,
                    brightness: 1,
                    contrast: 1,
                    gamma: 1,
                    colormap: 'viridis'
                };
                setRasterLayers((prev) => [...prev, newRasterLayer]);
                setActiveRasterLayerId(rasterId);
                fitMapToBounds(bounds);
                setRasterMessage(renderableAsImage
                    ? `Raster TIFF cargado (modo imagen): ${file.name}`
                    : `TIFF agregado con visualizacion de respaldo: ${file.name}`);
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
                    bandCount: 3,
                    brightness: 1,
                    contrast: 1,
                    gamma: 1,
                    colormap: 'viridis'
                };
                setRasterLayers((prev) => [...prev, newRasterLayer]);
                setActiveRasterLayerId(rasterId);
                fitMapToBounds(bounds);
                setRasterMessage(`Imagen raster cargada: ${file.name}`);
                return;
            }

            throw new Error('Formato raster no soportado.');
        } catch (error) {
            console.error('❌ handleRasterUpload error:', error);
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

    const handleRasterLayerToggle = (layerId) => {
        let nextVisible = true;
        let layerName = '';
        setRasterLayers((prev) => prev.map((layer) => {
            if (layer.id !== layerId) return layer;
            nextVisible = layer.visible === false;
            layerName = layer.name;
            return { ...layer, visible: nextVisible };
        }));
        if (layerName) {
            setRasterMessage(`${nextVisible ? 'Capa visible' : 'Capa oculta'}: ${layerName}`);
        }
    };

    const handleRasterLayerRemove = (layerId) => {
        const layer = rasterLayers.find((item) => item.id === layerId);
        if (!layer) {
            setRasterMessage('La capa raster ya no existe.');
            return;
        }

        if (layer.type === 'image' && layer.imageUrl?.startsWith('blob:')) {
            URL.revokeObjectURL(layer.imageUrl);
        }

        setRasterLayers((prev) => prev.filter((item) => item.id !== layerId));
        setRasterMessage(`Raster eliminado: ${layer.name}`);
    };

    const handleRasterControlChange = (layerId, controlName, value) => {
        setRasterLayers((prev) => prev.map((layer) => {
            if (layer.id !== layerId) return layer;
            return { ...layer, [controlName]: value };
        }));
    };

    const handleRasterProcess = (mode) => {
        const active = rasterLayers.find((layer) => layer.id === activeRasterLayerId);
        if (!active) {
            setRasterMessage('Seleccione una capa raster activa.');
            return;
        }

        if (mode !== 'invert' && active.type !== 'geotiff') {
            setRasterMessage('Los \u00edndices requieren GeoTIFF multibanda.');
            return;
        }

        const bandCount = Number(active.bandCount || 1);
        if ((mode === 'ndvi' || mode === 'ndwi' || mode === 'savi' || mode === 'evi') && bandCount < 4) {
            setRasterMessage('NDVI/NDWI/SAVI/EVI requieren al menos 4 bandas (RGB+NIR).');
            return;
        }
        if ((mode === 'ndbr' || mode === 'ndsi') && bandCount < 5) {
            setRasterMessage('NDBR/NDSI requieren al menos 5 bandas (incluyendo SWIR).');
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
        fillOpacity: 0.5,
        symbolDensity: 1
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
            const expectedGeometryType = toolId === 'create_point'
                ? 'point'
                : (toolId === 'create_line' ? 'line' : 'polygon');
            if (activeLayer.geometryType && activeLayer.geometryType !== expectedGeometryType) {
                setVectorMessage(`La capa activa es tipo ${activeLayer.geometryType}. Seleccione una capa tipo ${expectedGeometryType} para continuar.`);
                return;
            }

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
                ) : (
                    <RasterSidebar
                        onClose={() => setIsSidebarOpen(false)}
                        rasterLayers={rasterLayers}
                        setShowSpectrum={setShowSpectrum}
                        setShowRasterMetadata={setShowRasterMetadata}
                        setShowBandAssignment={setShowBandAssignment}
                        activeRasterLayerId={activeRasterLayerId}
                        onRasterUpload={handleRasterUpload}
                        onRasterLayerSelect={handleRasterLayerSelect}
                        onRasterLayerFocus={handleRasterLayerFocus}
                        onRasterLayerToggle={handleRasterLayerToggle}
                        onRasterLayerRemove={handleRasterLayerRemove}
                        onRasterControlChange={handleRasterControlChange}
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
                    className={`p-3 rounded-r-2xl border border-l-0 shadow-2xl transition-all ${activeSidebar === 'main' ? 'bg-blue-600 border-blue-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-500'}`}
                    onClick={() => { setActiveSidebar('main'); setIsSidebarOpen(true); }}
                >
                    <i className="bi bi-layers-fill text-base"></i>
                </button>
                <button
                    title="Análisis Raster & Sensores"
                    className={`p-3 rounded-r-2xl border border-l-0 shadow-2xl transition-all ${activeSidebar === 'raster' ? 'bg-indigo-600 border-indigo-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-500'}`}
                    onClick={() => { setActiveSidebar('raster'); setIsSidebarOpen(true); }}
                >
                    <i className="bi bi-image-fill text-base"></i>
                </button>
                <button
                    title="Configuración de Etiquetado"
                    className={`p-3 rounded-r-2xl border border-l-0 shadow-2xl transition-all ${showLabelEditor ? 'bg-indigo-600 border-indigo-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-500'}`}
                    onClick={() => {
                        setShowLabelEditor(!showLabelEditor);
                        if (!showLabelEditor) setIsSidebarOpen(true); // Ensure main sidebar area is visible for context
                    }}
                >
                    <i className="bi bi-fonts text-base"></i>
                </button>
                <button
                    className="p-2 bg-slate-950 border border-slate-800 text-blue-400 rounded-r-xl mt-4 hover:bg-slate-900 transition-colors"
                    onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                >
                    <i className={`bi bi-chevron-${isSidebarOpen ? 'left' : 'right'}`}></i>
                </button>
            </div>

            <div className={`main-content ${isSidebarOpen ? '' : 'expanded'} ${isVectorSidebarOpen ? 'vector-open' : ''} ${isAgroSidebarOpen ? 'agro-open' : ''} ${showLabelEditor ? 'label-open' : ''} flex flex-col h-screen overflow-y-auto overflow-x-hidden`}>
                <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2 mb-0 px-4 shrink-0">
                    <div>
                        <h1 className="text-2xl font-black bg-gradient-to-r from-white via-slate-400 to-slate-700 bg-clip-text text-transparent tracking-tighter mb-0">GEODESIGNER PRO</h1>
                        <p className="text-[10px] font-black text-slate-500 mt-0.5 flex items-center gap-2 uppercase tracking-[0.2em]">
                            <span className="flex h-1.5 w-1.5 relative">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500"></span>
                            </span>
                            Diseño y planificación urbana
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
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
                </header>

                <window.Gauges data={data} isVisible={showRiskGauges} />

                <div className="mt-2 flex-1 flex flex-col min-h-[85vh] px-4 pb-2">
                    <div className="flex-1 w-full flex flex-col bg-slate-900 rounded-3xl border border-slate-800 shadow-[0_0_30px_rgba(0,0,0,0.5)] overflow-hidden relative group">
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

                {/* Panel de Espectro de Bandas - aparece debajo del mapa sin pestaña */}
                {showSpectrum && (
                    <div className="w-full transition-all duration-700 ease-in-out">
                        <BandSpectrumPanel
                            visible={showSpectrum}
                            onClose={() => setShowSpectrum(false)}
                            rasterLayer={rasterLayers.find(r => r.id === activeRasterLayerId)}
                            brightness={rasterLayers.find(r => r.id === activeRasterLayerId)?.brightness || 1}
                            contrast={rasterLayers.find(r => r.id === activeRasterLayerId)?.contrast || 1}
                            gamma={rasterLayers.find(r => r.id === activeRasterLayerId)?.gamma || 1}
                            isLightTheme={isLightTheme}
                        />
                    </div>
                )}

                {/* Panel de Metadata del Raster - aparece debajo del mapa sin pestaña */}
                {showRasterMetadata && (
                    <div className="w-full transition-all duration-700 ease-in-out">
                        <RasterMetadataPanel
                            rasterLayer={rasterLayers.find(r => r.id === activeRasterLayerId)}
                            isLightTheme={isLightTheme}
                            onClose={() => setShowRasterMetadata(false)}
                        />
                    </div>
                )}

                {/* Panel de Asignación de Bandas - aparece debajo del mapa sin pestaña */}
                {showBandAssignment && (
                    <div className="w-full transition-all duration-700 ease-in-out">
                        <BandAssignmentPanel
                            rasterLayers={rasterLayers}
                            bandAssignments={bandAssignments}
                            onAssignmentChange={handleBandAssignment}
                            isLightTheme={isLightTheme}
                            onClose={() => setShowBandAssignment(false)}
                            onRasterProcess={handleRasterProcess}
                            isRasterProcessing={isRasterProcessing}
                        />
                    </div>
                )}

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

            {/* ── SIDEBAR DERECHO: HERRAMIENTAS AGRÍCOLAS ── */}
            <window.AgroSidebar
                isOpen={isAgroSidebarOpen}
                onToggle={() => setIsAgroSidebarOpen(prev => !prev)}
                isTableOpen={isAgroTableOpen}
                onToggleTable={() => setIsAgroTableOpen(prev => !prev)}
                onExportToGIS={handleAgroExport}
            />
        </div>
    );
}

// ESTILOS DE INTERFAZ PREMIUM
const style = document.createElement('style');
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
    .main-content.label-open { margin-right: 380px; transition: margin-right 0.45s cubic-bezier(0.4, 0, 0.2, 1); }
    .main-content.vector-open.agro-open { margin-right: 700px; }
    .main-content.vector-open.label-open { margin-right: 740px; }
    
    .label-sidebar {
        position: fixed; right: 0; top: 0; width: 380px; height: 100vh;
        background: #020617; border-left: 1px solid #1e293b; padding: 2.5rem 1.5rem;
        transition: transform 0.45s cubic-bezier(0.4, 0, 0.2, 1); z-index: 100;
        overflow-y: hidden; box-shadow: -20px 0 50px rgba(0,0,0,0.3);
        display: flex; flex-direction: column;
    }
    .label-sidebar.collapsed { transform: translateX(380px); }
    .label-sidebar-toggle {
        position: fixed; right: 380px; top: 2rem; z-index: 101;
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

// ========================================================================
// INICIALIZACIÓN GLOBAL: COLORMAPS (Antes de renderizar la aplicación)
// ========================================================================
(function () {
    if (typeof window === 'undefined') return;

    // CMASHER COLORMAPS - Definir y exponer inmediatamente
    const CMASHER_COLORMAPS = {
        viridis: [
            [0.267004, 0.004874, 0.329415],
            [0.282623, 0.140461, 0.469470],
            [0.253935, 0.265254, 0.529983],
            [0.206756, 0.371758, 0.553806],
            [0.163625, 0.471133, 0.558148],
            [0.127568, 0.566949, 0.550556],
            [0.134692, 0.658636, 0.517649],
            [0.266941, 0.748751, 0.440573],
            [0.477504, 0.821444, 0.318195],
            [0.741388, 0.873449, 0.149561],
            [0.993248, 0.906157, 0.143936]
        ],
        plasma: [
            [0.050383, 0.029803, 0.529975],
            [0.063536, 0.028099, 0.533124],
            [0.075541, 0.027424, 0.538007],
            [0.086896, 0.029106, 0.546167],
            [0.196994, 0.208765, 0.636305],
            [0.363219, 0.284423, 0.755701],
            [0.562396, 0.330652, 0.826199],
            [0.740397, 0.358168, 0.795369],
            [0.918393, 0.456269, 0.523303],
            [0.988362, 0.645281, 0.174661],
            [0.988888, 0.998327, 0.645281]
        ],
        hot: [
            [0.041865, 0.041865, 0.041865],
            [0.250963, 0.000000, 0.000000],
            [0.501923, 0.250000, 0.000000],
            [0.752882, 0.500963, 0.000000],
            [1.000000, 0.751923, 0.501923],
            [1.000000, 1.000000, 1.000000]
        ],
        cool: [
            [0.000000, 1.000000, 1.000000],
            [0.250000, 0.750000, 1.000000],
            [0.500000, 0.500000, 1.000000],
            [0.750000, 0.250000, 1.000000],
            [1.000000, 0.000000, 1.000000]
        ],
        spring: [
            [1.000000, 0.000000, 1.000000],
            [1.000000, 0.250000, 0.750000],
            [1.000000, 0.500000, 0.500000],
            [1.000000, 0.750000, 0.250000],
            [1.000000, 1.000000, 0.000000]
        ],
        summer: [
            [0.000000, 0.500000, 0.400000],
            [0.250000, 0.625000, 0.400000],
            [0.500000, 0.750000, 0.400000],
            [0.750000, 0.875000, 0.400000],
            [1.000000, 1.000000, 0.400000]
        ],
        autumn: [
            [1.000000, 0.000000, 0.000000],
            [1.000000, 0.250000, 0.000000],
            [1.000000, 0.500000, 0.000000],
            [1.000000, 0.750000, 0.000000],
            [1.000000, 1.000000, 0.000000]
        ],
        winter: [
            [0.000000, 0.000000, 1.000000],
            [0.000000, 0.250000, 0.750000],
            [0.000000, 0.500000, 0.500000],
            [0.000000, 0.750000, 0.250000],
            [0.000000, 1.000000, 0.000000]
        ],
        twilight: [
            [0.737632, 0.001462, 0.325886],
            [0.475706, 0.194657, 0.559927],
            [0.282623, 0.362800, 0.582125],
            [0.220625, 0.449313, 0.486710],
            [0.420625, 0.360313, 0.306710],
            [0.713512, 0.298080, 0.635684],
            [0.888826, 0.298080, 0.335684],
            [0.920000, 0.200000, 0.112000]
        ],
        spectral: [
            [0.968235, 0.310588, 0.635294],
            [0.992157, 0.705882, 0.383216],
            [1.000000, 1.000000, 0.749020],
            [0.749020, 0.937255, 0.131373],
            [0.396078, 0.812353, 0.414706],
            [0.192157, 0.403922, 0.780392],
            [0.137255, 0.102745, 0.588235]
        ],
        ocean: [
            [0.000000, 0.000000, 0.129412],
            [0.000000, 0.105882, 0.380392],
            [0.000000, 0.376471, 0.596078],
            [0.290196, 0.596078, 0.733333],
            [0.647059, 0.741176, 0.776471],
            [0.925490, 0.870588, 0.768627],
            [1.000000, 1.000000, 1.000000]
        ]
    };

    // Función para obtener color de un colormap basado en valor normalizado (0-1)
    const getColormapColor = (normalizedValue, colormapName = 'viridis') => {
        const colormap = CMASHER_COLORMAPS[colormapName] || CMASHER_COLORMAPS['viridis'];
        const v = Math.max(0, Math.min(1, normalizedValue));
        const scaledIndex = v * (colormap.length - 1);
        const lowerIndex = Math.floor(scaledIndex);
        const upperIndex = Math.min(lowerIndex + 1, colormap.length - 1);
        const fraction = scaledIndex - lowerIndex;

        const lower = colormap[lowerIndex];
        const upper = colormap[upperIndex];

        const r = Math.round(255 * (lower[0] * (1 - fraction) + upper[0] * fraction));
        const g = Math.round(255 * (lower[1] * (1 - fraction) + upper[1] * fraction));
        const b = Math.round(255 * (lower[2] * (1 - fraction) + upper[2] * fraction));

        return `rgb(${r},${g},${b})`;
    };

    // Exponer globalmente para que todos los scripts puedan acceder
    window.CMASHER_COLORMAPS = CMASHER_COLORMAPS;
    window.getColormapColor = getColormapColor;
})();

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
