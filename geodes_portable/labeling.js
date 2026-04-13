/**
 * ADVANCED LABELING ENGINE CORE & SIDEBAR (ArcGIS Pro Style)
 * Módulo de etiquetado avanzado, expresiones Arcade y Smart Placement.
 */

(function () {
    const { useState, useEffect, useRef, useMemo, useCallback } = React;

    // ========================================================================
    // CLASE BASE: ADVANCED LABEL ENGINE (Motor de colocación)
    // ========================================================================
    class AdvancedLabelEngine {
        constructor() {
            this.labelClasses = [];
            this.spatialIndex = []; // Detección de colisiones (R-Tree simulación)
            this.ctx = document.createElement('canvas').getContext('2d');
        }

        /**
         * Parsea y evalúa una expresión estilo Arcade / SQL
         */
        evaluateArcade(feature, expression) {
            if (!expression || typeof expression !== 'string') return '';
            let text = expression;
            try {
                // Soporte básico $feature.CAMPO
                const regex = /\$feature\.([a-zA-Z0-9_]+)/g;
                text = text.replace(regex, (match, fieldName) => {
                    return feature.properties[fieldName] || (fieldName === 'id' ? feature.id : '');
                });

                // Soporte para concatenación simple si hay un `+` (ej: $feature.NAME + " - " + $feature.ID)
                if (text.includes('+') && !text.includes('return')) {
                    // Eval básico MUY seguro (solo reemplaza comillas)
                    text = text.replace(/['"]/g, '').split('+').map(t => t.trim()).join('');
                } else if (text === expression && feature.properties[expression]) {
                    text = feature.properties[expression];
                }
            } catch (err) {
                console.warn("[Label Engine] Error evaluating expression:", err);
            }
            return text !== null && text !== undefined ? text.toString().trim() : '';
        }

        /**
         * Evalúa consultas SQL simples para filtrar clases de etiquetas
         * Ej: "POPULATION > 1000" o "TYPE = 'URBAN'"
         */
        evaluateSQLQuery(feature, query) {
            if (!query || query.trim() === '') return true; // Si no hay query, aplica a todo

            try {
                // Parseo muy básico para simular SQL (Campo Operador Valor)
                const parts = query.trim().split(/\s+/);
                if (parts.length >= 3) {
                    const field = parts[0];
                    const op = parts[1];
                    let val = parts.slice(2).join(' ').replace(/['"]/g, '');

                    let featVal = feature.properties[field];
                    if (featVal === undefined) return false;

                    // Conversión numérica si es posible
                    if (!isNaN(parseFloat(val))) val = parseFloat(val);
                    if (!isNaN(parseFloat(featVal))) featVal = parseFloat(featVal);

                    switch (op) {
                        case '=':
                        case '==': return featVal == val;
                        case '!=':
                        case '<>': return featVal != val;
                        case '>': return featVal > val;
                        case '<': return featVal < val;
                        case '>=': return featVal >= val;
                        case '<=': return featVal <= val;
                        case 'LIKE': return String(featVal).toLowerCase().includes(String(val).toLowerCase());
                        default: return false;
                    }
                }
                return true;
            } catch (e) {
                return false;
            }
        }

        // Calcula el layout de las etiquetas para el viewport actual
        calculateLayout(features, map, scale) {
            this.spatialIndex = [];
            let allLabels = [];

            if (!this.labelClasses || this.labelClasses.length === 0) return [];

            // 1. Filtrar y clasificar entidades por clase de etiqueta
            const candidatesQueue = [];

            features.forEach(f => {
                // Validar en qué clases entra
                this.labelClasses.forEach(lblClass => {
                    if (!lblClass.enabled) return;
                    if (scale > lblClass.maxScale || scale < lblClass.minScale) return;
                    
                    if (this.evaluateSQLQuery(f, lblClass.sqlQuery)) {
                        const text = this.evaluateArcade(f, lblClass.expression);
                        if (text && text.trim() !== '') {
                            candidatesQueue.push({
                                feature: f,
                                text: text,
                                priority: lblClass.priority || 50,
                                style: lblClass.style || {},
                                placement: lblClass.placement || {}
                            });
                        }
                    }
                });
            });

            // 2. Ordenar por prioridad global (Mayor a menor)
            candidatesQueue.sort((a, b) => b.priority - a.priority);

            // 3. Resolución espacial y colisiones
            for (const cand of candidatesQueue) {
                const style = cand.style;
                const fontStr = `${style.fontWeight || 'normal'} ${style.fontSize || 12}px ${style.fontFamily || 'Inter'}`;
                this.ctx.font = fontStr;
                const metrics = this.ctx.measureText(cand.text);
                const w = metrics.width;
                const h = style.fontSize || 12;

                const centerPx = this.getLabelAnchor(cand.feature, map);
                if (!centerPx) continue; // Fuera de vista o error

                let placed = false;
                const positionOptions = this.generatePlacementOptions(centerPx, w, h, cand.placement, cand.feature.geometry.type);

                for (let pos of positionOptions) {
                    if (!this.checkCollision(pos.bbox)) {
                        this.spatialIndex.push(pos.bbox);
                        allLabels.push({
                            featureId: cand.feature.id || cand.feature.properties.id || Math.random(),
                            text: cand.text,
                            x: pos.x,
                            y: pos.y,
                            bbox: pos.bbox,
                            rotation: pos.rotation || 0,
                            style: style,
                            textAlign: pos.align || 'center',
                            textBaseline: pos.baseline || 'middle'
                        });
                        placed = true;
                        break; // Se ubicó en la mejor posición disponible sin colisión
                    }
                }

                // Fallback: Si se permiten colisiones (Never Remove)
                if (!placed && cand.placement.allowOverlap) {
                    const fallback = positionOptions[0]; // Fuerza la posición primaria
                    allLabels.push({
                        featureId: cand.feature.id || cand.feature.properties.id || Math.random(),
                        text: cand.text,
                        x: fallback.x,
                        y: fallback.y,
                        bbox: fallback.bbox,
                        rotation: fallback.rotation || 0,
                        style: style,
                        textAlign: fallback.align || 'center',
                        textBaseline: fallback.baseline || 'middle'
                    });
                }
            }

            return allLabels;
        }

        getLabelAnchor(feature, map) {
            let loc = null;
            if (feature.geometry.type === 'Point') {
                loc = [feature.geometry.coordinates[1], feature.geometry.coordinates[0]];
            } else if (feature.geometry.type.includes('Polygon')) {
                // Centroid (fallback simple si turf falla)
                if (typeof turf !== 'undefined') {
                    try {
                        const c = turf.centroid(feature);
                        loc = [c.geometry.coordinates[1], c.geometry.coordinates[0]];
                    } catch (e) {
                         const c = feature.geometry.coordinates[0][0];
                         loc = [c[1], c[0]];
                    }
                }
            } else if (feature.geometry.type.includes('Line')) {
                const coords = feature.geometry.type === 'LineString' ? feature.geometry.coordinates : feature.geometry.coordinates[0];
                const mid = Math.floor(coords.length / 2);
                loc = [coords[mid][1], coords[mid][0]];
            }
            return loc ? map.latLngToLayerPoint(loc) : null;
        }

        generatePlacementOptions(center, w, h, placementRule, geomType) {
            const options = [];
            const offset = parseInt(placementRule.offset) || 5;
            
            if (geomType === 'Point') {
                const preference = placementRule.pointPosition || 'top-right';
                // Definir prioridades según ArcGIS Pro (Esquina sup. derecha primero, etc.)
                const mapPos = {
                    'top-right': { dx: offset, dy: -h/2 - offset, align: 'left', bas: 'bottom' },
                    'top': { dx: 0, dy: -h/2 - offset, align: 'center', bas: 'bottom' },
                    'top-left': { dx: -offset, dy: -h/2 - offset, align: 'right', bas: 'bottom' },
                    'right': { dx: offset, dy: 0, align: 'left', bas: 'middle' },
                    'bottom-right': { dx: offset, dy: h/2 + offset, align: 'left', bas: 'top' },
                    'bottom': { dx: 0, dy: h/2 + offset, align: 'center', bas: 'top' },
                    'bottom-left': { dx: -offset, dy: h/2 + offset, align: 'right', bas: 'top' },
                    'left': { dx: -offset, dy: 0, align: 'right', bas: 'middle' }
                };

                // Añadir la preferida primero
                if (mapPos[preference]) {
                     const p = mapPos[preference];
                     options.push(this._makeBBox(center, w, h, p.dx, p.dy, p.align, p.bas));
                }

                // Generar las alternativas si "Smart Placement" está activo
                if (placementRule.strategy === 'dynamic') {
                    Object.keys(mapPos).forEach(k => {
                        if (k !== preference) {
                            const p = mapPos[k];
                            options.push(this._makeBBox(center, w, h, p.dx, p.dy, p.align, p.bas));
                        }
                    });
                }
            } else if (geomType.includes('Line')) {
                 if (placementRule.linePosition === 'above') {
                     options.push(this._makeBBox(center, w, h, 0, -offset - h/2, 'center', 'bottom'));
                 } else if (placementRule.linePosition === 'on') {
                     options.push(this._makeBBox(center, w, h, 0, 0, 'center', 'middle'));
                 } else if (placementRule.linePosition === 'below') {
                     options.push(this._makeBBox(center, w, h, 0, offset + h/2, 'center', 'top'));
                 } else {
                     options.push(this._makeBBox(center, w, h, 0, offset + h/2, 'center', 'top')); // Default
                 }
            } else {
                 // Polígonos
                 options.push(this._makeBBox(center, w, h, 0, 0, 'center', 'middle'));
                 if (placementRule.strategy === 'dynamic') {
                      options.push(this._makeBBox(center, w, h, 0, -offset, 'center', 'bottom'));
                      options.push(this._makeBBox(center, w, h, 0, offset, 'center', 'top'));
                 }
            }
            return options;
        }

        _makeBBox(center, w, h, dx, dy, align, baseline) {
            const x = center.x + dx;
            const y = center.y + dy;
            let x1 = x, x2 = x, y1 = y, y2 = y;

            if (align === 'center') { x1 = x - w/2; x2 = x + w/2; }
            else if (align === 'left') { x1 = x; x2 = x + w; }
            else if (align === 'right') { x1 = x - w; x2 = x; }

            if (baseline === 'middle') { y1 = y - h/2; y2 = y + h/2; }
            else if (baseline === 'top') { y1 = y; y2 = y + h; }
            else if (baseline === 'bottom') { y1 = y - h; y2 = y; }

            // Añadir margen mínimo
            const margin = 2;
            return {
                 x, y,
                 align, baseline,
                 bbox: { x1: x1 - margin, y1: y1 - margin, x2: x2 + margin, y2: y2 + margin }
            };
        }

        checkCollision(bbox) {
            for (const other of this.spatialIndex) {
               if (!(bbox.x2 < other.x1 || bbox.x1 > other.x2 || bbox.y2 < other.y1 || bbox.y1 > other.y2)) {
                   return true;
               }
            }
            return false;
        }
    }

    // Exportar el motor globalmente
    window.AdvancedLabelEngine = AdvancedLabelEngine;
    window.LabelEngine = AdvancedLabelEngine;
    if (!window.labelEngineInstance) {
        window.labelEngineInstance = new AdvancedLabelEngine();
    }

    // ========================================================================
    // COMPONENTE UI: ADVANCED LABELING SIDEBAR
    // ========================================================================
    window.LabelingSidebar = function LabelingSidebar({ onClose, isLightTheme }) {
        const bgMain = isLightTheme ? 'bg-white text-slate-800' : 'bg-slate-950/90 text-slate-200 border-r border-slate-800/80';
        const bgPane = isLightTheme ? 'bg-slate-50' : 'bg-slate-900/40';
        const borderC = isLightTheme ? 'border-slate-200' : 'border-slate-800';
        const inputBg = isLightTheme ? 'bg-white border-slate-300' : 'bg-slate-950/80 border-slate-700 focus:border-indigo-500';
        const textMute = isLightTheme ? 'text-slate-500' : 'text-slate-400';

        const [activeTab, setActiveTab] = useState('class'); // class, symbol, position, expression
        
        // Estado base (clásico de ArcGIS Pro)
        const [labelClasses, setLabelClasses] = useState([
            {
                id: 'class_1',
                name: 'Clase 1',
                enabled: true,
                priority: 50,
                minScale: 0,
                maxScale: 200,
                sqlQuery: '',
                expression: '$feature.name',
                language: 'arcade',
                style: {
                    fontFamily: 'Inter',
                    fontSize: 12,
                    fontWeight: 'bold',
                    fontColor: '#FFFFFF',
                    haloColor: '#000000',
                    haloSize: 2,
                    shadow: true
                },
                placement: {
                    strategy: 'dynamic', // dynamic, fixed
                    pointPosition: 'top-right',
                    linePosition: 'above',
                    polygonPosition: 'centroid',
                    allowOverlap: false,
                    offset: 5
                }
            }
        ]);
        const [activeClassId, setActiveClassId] = useState('class_1');
        const activeClass = labelClasses.find(c => c.id === activeClassId) || labelClasses[0];

        // Sincronizar el motor con los cambios de la UI
        useEffect(() => {
            if (window.labelEngineInstance) {
                window.labelEngineInstance.labelClasses = labelClasses.map(c => ({
                    ...c,
                    minScale: c.minScale || 0,
                    maxScale: c.maxScale || 22,
                    style: {
                        fontFamily: c.style.fontFamily,
                        fontSize: parseFloat(c.style.fontSize) || 12,
                        fontWeight: c.style.fontWeight,
                        color: c.style.fontColor,
                        haloColor: c.style.haloColor,
                        haloSize: parseFloat(c.style.haloSize) || 0,
                        shadow: c.style.shadow
                    }
                }));
                // Realizar trigger de mapa para repintar
                if (window.map) window.map.fire('zoomend'); 
            }
        }, [labelClasses]);

        const updateClass = (propPath, value) => {
            setLabelClasses(prev => prev.map(c => {
                if (c.id !== activeClassId) return c;
                
                // Deep update
                const parts = propPath.split('.');
                if (parts.length === 1) return { ...c, [parts[0]]: value };
                if (parts.length === 2) return { ...c, [parts[0]]: { ...c[parts[0]], [parts[1]]: value } };
                return c;
            }));
        };

        const addClass = () => {
            const newId = 'class_' + Date.now();
            setLabelClasses(prev => [...prev, {
                ...prev[prev.length - 1], // Copia la última
                id: newId,
                name: `Clase ${prev.length + 1}`
            }]);
            setActiveClassId(newId);
        };

        const removeClass = (id) => {
            if (labelClasses.length <= 1) return;
            setLabelClasses(prev => prev.filter(c => c.id !== id));
            if (activeClassId === id) setActiveClassId(labelClasses[0].id);
        };

        return (
            <div className={`block h-[100%] max-h-[100vh] w-full flex flex-col ${bgMain} overflow-hidden shadow-2xl relative`}>
                {/* Header Estilo Pro */}
                <div className={`flex justify-between items-center p-4 border-b ${borderC} bg-gradient-to-r ${isLightTheme ? 'from-slate-100 to-white' : 'from-slate-900 to-slate-950'}`}>
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center shadow-[0_0_15px_rgba(79,70,229,0.3)] border border-indigo-400/50 relative overflow-hidden">
                            <i className="bi bi-tags-fill text-xl text-white z-10"></i>
                        </div>
                        <div>
                            <h2 className="font-black text-[10px] uppercase tracking-[0.3em] text-indigo-500">Labeling</h2>
                            <h3 className={`font-bold text-lg tracking-tight leading-none`}>Class Manager</h3>
                        </div>
                    </div>
                </div>

                {/* Toolbar de Tabs (ArcGIS Pro Ribbon style) */}
                <div className={`flex border-b ${borderC} px-2 pt-2 gap-1 text-[10px] font-bold uppercase tracking-widest ${isLightTheme ? 'bg-slate-50' : 'bg-slate-900/80'} overflow-x-auto custom-scrollbar`}>
                    {[
                        { id: 'class', label: 'Class', icon: 'bi-list-task' },
                        { id: 'symbol', label: 'Symbol', icon: 'bi-palette' },
                        { id: 'position', label: 'Position', icon: 'bi-crosshair' },
                        { id: 'expression', label: 'Expression', icon: 'bi-code-square' }
                    ].map(t => (
                        <button
                            key={t.id}
                            onClick={() => setActiveTab(t.id)}
                            className={`px-4 py-2 mb-[-1px] border border-b-0 rounded-t-lg transition-colors flex items-center gap-2 
                                ${activeTab === t.id 
                                    ? (isLightTheme ? 'bg-white border-slate-300 text-indigo-600 border-b-white' : 'bg-slate-950/90 border-slate-700 text-indigo-400 border-b-slate-950/90') 
                                    : (isLightTheme ? 'bg-transparent border-transparent text-slate-500 hover:bg-slate-200' : 'bg-transparent border-transparent text-slate-400 hover:bg-slate-800')
                                }`}
                        >
                            <i className={`bi ${t.icon}`}></i> {t.label}
                        </button>
                    ))}
                </div>

                {/* Body scrollable */}
                <div className={`flex-1 overflow-y-auto custom-scrollbar p-5 space-y-6 ${bgMain}`}>
                    
                    {/* TAB: CLASS (Gestor de Clases y SQL) */}
                    {activeTab === 'class' && (
                        <div className="space-y-6 animate-in slide-in-from-bottom-2">
                            <div className="flex justify-between items-center mb-2">
                                <span className={`text-[10px] font-black uppercase tracking-widest ${textMute}`}>Clases de Etiquetas</span>
                                <button onClick={addClass} className="btn btn-xs btn-outline btn-primary text-[9px] uppercase"><i className="bi bi-plus"></i> Nueva Clase</button>
                            </div>
                            
                            <div className={`border ${borderC} rounded-xl overflow-hidden`}>
                                {labelClasses.map(c => (
                                    <div key={c.id} 
                                      className={`flex items-center gap-3 p-3 border-b ${borderC} last:border-0 cursor-pointer transition-colors ${activeClassId === c.id ? (isLightTheme ? 'bg-indigo-50 border-l-4 border-l-indigo-500' : 'bg-indigo-900/20 border-l-4 border-l-indigo-500') : (isLightTheme ? 'bg-white hover:bg-slate-50' : 'bg-slate-900 hover:bg-slate-800/50')}`}
                                      onClick={() => setActiveClassId(c.id)}
                                    >
                                        <input type="checkbox" className="checkbox checkbox-xs checkbox-primary" checked={c.enabled} onChange={(e) => { e.stopPropagation(); updateClass('enabled', e.target.checked); }} />
                                        <span className="flex-1 text-xs font-bold">{c.name}</span>
                                        <button onClick={(e) => { e.stopPropagation(); removeClass(c.id); }} className={`btn btn-xs btn-ghost text-red-500 px-1`} disabled={labelClasses.length === 1}><i className="bi bi-trash"></i></button>
                                    </div>
                                ))}
                            </div>

                            <div className={`p-4 rounded-xl border ${borderC} ${bgPane} space-y-4`}>
                                <div className="space-y-1">
                                    <label className={`text-[9px] font-bold uppercase tracking-wider ${textMute}`}>Nombre de la Clase</label>
                                    <input value={activeClass.name} onChange={e => updateClass('name', e.target.value)} className={`w-full input input-sm text-xs ${inputBg}`} />
                                </div>
                                
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1">
                                        <label className={`text-[9px] font-bold uppercase tracking-wider ${textMute}`}>Prioridad (0-100)</label>
                                        <input type="number" value={activeClass.priority} onChange={e => updateClass('priority', parseInt(e.target.value))} className={`w-full input input-sm text-xs ${inputBg}`} min="0" max="100"/>
                                    </div>
                                    <div className="space-y-1">
                                        <label className={`text-[9px] font-bold uppercase tracking-wider ${textMute}`}>Rango Escala</label>
                                        <div className="flex items-center gap-1">
                                            <input type="number" value={activeClass.minScale} onChange={e => updateClass('minScale', parseFloat(e.target.value))} className={`w-full input input-sm text-xs px-1 ${inputBg}`} title="In" />
                                            <span className="text-slate-500">-</span>
                                            <input type="number" value={activeClass.maxScale} onChange={e => updateClass('maxScale', parseFloat(e.target.value))} className={`w-full input input-sm text-xs px-1 ${inputBg}`} title="Out"/>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-1 pt-2 border-t border-slate-700/50 border-dashed">
                                    <label className={`text-[9px] font-bold uppercase tracking-wider text-indigo-400 flex justify-between`}>
                                        <span>SQL Query (Filtrar Features)</span>
                                        <button className="text-slate-400 hover:text-white" title="Validar"><i className="bi bi-check2-circle"></i></button>
                                    </label>
                                    <textarea 
                                        value={activeClass.sqlQuery} 
                                        onChange={e => updateClass('sqlQuery', e.target.value)} 
                                        className={`w-full textarea textarea-sm text-[11px] font-mono leading-relaxed h-16 ${inputBg}`} 
                                        placeholder="Ej: TYPE = 'Urban' AND POP > 1000"
                                    />
                                    <p className={`text-[8px] italic ${textMute}`}>Deja vacío para etiquetar todas las entidades de la capa.</p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* TAB: EXPRESSION (Arcade) */}
                    {activeTab === 'expression' && (
                        <div className="space-y-4 animate-in slide-in-from-bottom-2 h-full flex flex-col">
                            <div className="flex justify-between items-center bg-slate-800 rounded-lg p-2 border border-slate-700 shadow-inner">
                                <span className={`text-[9px] font-black uppercase tracking-widest text-emerald-400`}>Language</span>
                                <select className="select select-xs select-ghost text-xs text-white" value={activeClass.language} onChange={e => updateClass('language', e.target.value)}>
                                    <option value="arcade">Arcade</option>
                                    <option value="python">Python</option>
                                    <option value="vbscript">VBScript</option>
                                </select>
                            </div>

                            <div className="flex-1 flex flex-col relative h-[300px]">
                                <label className={`text-[10px] font-black uppercase tracking-wider ${textMute} mb-2 absolute top-3 right-4 z-10 text-emerald-500/50 pointer-events-none`}>
                                    Script Editor
                                </label>
                                <textarea 
                                    value={activeClass.expression} 
                                    onChange={e => updateClass('expression', e.target.value)} 
                                    className={`w-full flex-1 rounded-xl p-4 text-[13px] font-mono leading-relaxed resize-none shadow-inner border focus:ring-2 focus:ring-emerald-500/50 transition-all ${isLightTheme ? 'bg-slate-100 border-slate-300 text-slate-800' : 'bg-[#0f172a] border-emerald-500/20 text-emerald-300'}`} 
                                    placeholder="$feature.NOMBRE + '\n' + $feature.POBLACION"
                                    spellCheck="false"
                                />
                                <div className="mt-3 grid grid-cols-2 gap-2">
                                    <button className={`btn btn-sm btn-outline ${isLightTheme ? 'border-slate-300' : 'border-slate-700'}`} onClick={() => updateClass('expression', activeClass.expression + " + '\\n' + ")}><i className="bi bi-arrow-return-left"></i> Añadir Nueva Línea</button>
                                    <button className={`btn btn-sm ${isLightTheme ? 'bg-emerald-100 text-emerald-700' : 'bg-emerald-900/30 text-emerald-400 border border-emerald-500/50'}`}>Verificar Expresión</button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* TAB: SYMBOL (Apariencia) */}
                    {activeTab === 'symbol' && (
                        <div className="space-y-6 animate-in slide-in-from-bottom-2">
                            {/* Previsualización en vivo Simulada */}
                            <div className={`h-24 rounded-2xl border ${borderC} flex items-center justify-center relative overflow-hidden ${isLightTheme ? 'bg-white bg-[radial-gradient(#e5e7eb_1px,transparent_1px)]' : 'bg-slate-900 bg-[radial-gradient(#1e293b_1px,transparent_1px)]'} [background-size:16px_16px]`}>
                                <div style={{
                                    fontFamily: activeClass.style.fontFamily,
                                    fontSize: `${activeClass.style.fontSize}px`,
                                    fontWeight: activeClass.style.fontWeight,
                                    color: activeClass.style.fontColor,
                                    textShadow: activeClass.style.shadow ? '2px 2px 4px rgba(0,0,0,0.5)' : 'none',
                                    WebkitTextStroke: `${activeClass.style.haloSize}px ${activeClass.style.haloColor}`,
                                    paintOrder: 'stroke fill',
                                    whiteSpace: 'pre-wrap',
                                    textAlign: 'center'
                                }}>
                                    GeoDesigner PRO<br/>Preview
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1 col-span-2">
                                    <label className={`text-[9px] font-bold uppercase tracking-wider ${textMute}`}>Família Tipográfica</label>
                                    <select value={activeClass.style.fontFamily} onChange={e => updateClass('style.fontFamily', e.target.value)} className={`select select-sm w-full font-mono text-xs ${inputBg}`}>
                                        <option value="Inter">Inter (Sans-Serif)</option>
                                        <option value="Arial">Arial (Standard)</option>
                                        <option value="'Courier New'">Courier New (Mono)</option>
                                        <option value="'Times New Roman'">Times New Roman (Serif)</option>
                                        <option value="'Comic Sans MS'">Comic Sans</option>
                                    </select>
                                </div>

                                <div className="space-y-1">
                                    <label className={`text-[9px] font-bold uppercase tracking-wider ${textMute}`}>Tamaño (pt)</label>
                                    <input type="number" value={activeClass.style.fontSize} onChange={e => updateClass('style.fontSize', parseFloat(e.target.value))} className={`w-full input input-sm text-xs ${inputBg}`} min="4" max="72"/>
                                </div>
                                <div className="space-y-1">
                                    <label className={`text-[9px] font-bold uppercase tracking-wider ${textMute}`}>Estilo</label>
                                    <select value={activeClass.style.fontWeight} onChange={e => updateClass('style.fontWeight', e.target.value)} className={`select select-sm w-full text-xs ${inputBg}`}>
                                        <option value="normal">Regular</option>
                                        <option value="bold">Negrita (Bold)</option>
                                        <option value="italic">Itálica</option>
                                        <option value="900">Black</option>
                                    </select>
                                </div>

                                <div className="space-y-1">
                                    <label className={`text-[9px] font-bold uppercase tracking-wider ${textMute}`}>Color Texto</label>
                                    <div className={`flex items-center gap-2 p-1 rounded-lg border ${borderC} ${bgPane}`}>
                                        <input type="color" value={activeClass.style.fontColor} onChange={e => updateClass('style.fontColor', e.target.value)} className="w-8 h-6 bg-transparent rounded cursor-pointer border-none"/>
                                        <span className="text-xs font-mono lowercase">{activeClass.style.fontColor}</span>
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <label className={`text-[9px] font-bold uppercase tracking-wider ${textMute}`}>Sombra (Shadow)</label>
                                    <div className="h-8 flex items-center">
                                        <input type="checkbox" className="toggle toggle-sm toggle-primary" checked={activeClass.style.shadow} onChange={e => updateClass('style.shadow', e.target.checked)}/>
                                    </div>
                                </div>
                            </div>

                            <div className="pt-4 border-t border-slate-700/50">
                                <h4 className={`text-[10px] font-black uppercase tracking-widest text-cyan-500 mb-4`}><i className="bi bi-circle-square"></i> Efecto Halo</h4>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1">
                                        <label className={`text-[9px] font-bold uppercase tracking-wider ${textMute}`}>Color del Halo</label>
                                        <input type="color" value={activeClass.style.haloColor} onChange={e => updateClass('style.haloColor', e.target.value)} className="w-full h-8 rounded-lg bg-transparent cursor-pointer border-none"/>
                                    </div>
                                    <div className="space-y-1">
                                        <label className={`text-[9px] font-bold uppercase tracking-wider ${textMute}`}>Grosor (pt)</label>
                                        <input type="number" value={activeClass.style.haloSize} onChange={e => updateClass('style.haloSize', parseFloat(e.target.value))} className={`w-full input input-sm text-xs ${inputBg}`} min="0" max="10" step="0.5"/>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* TAB: POSITION (Smart Placement) */}
                    {activeTab === 'position' && (
                        <div className="space-y-6 animate-in slide-in-from-bottom-2">
                            <div className={`p-4 rounded-xl border ${borderC} ${bgPane} space-y-4`}>
                                <div className="flex justify-between items-center pb-2 border-b border-slate-700/50">
                                    <span className="text-[11px] font-bold">Colocación Base</span>
                                    <select value={activeClass.placement.strategy} onChange={e => updateClass('placement.strategy', e.target.value)} className={`select select-xs text-[10px] uppercase font-black tracking-widest ${inputBg}`}>
                                        <option value="dynamic">Dinámico (Motor GIS)</option>
                                        <option value="fixed">Fijo</option>
                                    </select>
                                </div>

                                <div className="grid grid-cols-1 gap-4">
                                    <div className="space-y-2">
                                        <label className={`text-[9px] font-bold uppercase tracking-wider text-pink-500`}><i className="bi bi-geo-alt-fill"></i> Puntos</label>
                                        <select value={activeClass.placement.pointPosition} onChange={e => updateClass('placement.pointPosition', e.target.value)} className={`select select-sm w-full text-xs ${inputBg}`}>
                                            <option value="top-right">Esquina Sup. Derecha (Recomendado)</option>
                                            <option value="top">Arriba Centrado</option>
                                            <option value="right">Derecha Centro</option>
                                            <option value="bottom">Abajo Centrado</option>
                                            <option value="center">Centrado (Sobre el punto)</option>
                                        </select>
                                    </div>

                                    <div className="space-y-2">
                                        <label className={`text-[9px] font-bold uppercase tracking-wider text-purple-500`}><i className="bi bi-slash-lg"></i> Líneas</label>
                                        <select value={activeClass.placement.linePosition} onChange={e => updateClass('placement.linePosition', e.target.value)} className={`select select-sm w-full text-xs ${inputBg}`}>
                                            <option value="above">Sobre la Línea (Curvo Paralelo)</option>
                                            <option value="on">En la Línea</option>
                                            <option value="below">Bajo la Línea</option>
                                        </select>
                                    </div>

                                    <div className="space-y-2">
                                        <label className={`text-[9px] font-bold uppercase tracking-wider text-orange-500`}><i className="bi bi-bounding-box"></i> Polígonos</label>
                                        <div className="flex gap-2">
                                            <button className={`flex-1 py-1.5 rounded border text-[10px] font-bold uppercase ${activeClass.placement.polygonPosition === 'centroid' ? 'bg-orange-500/20 text-orange-400 border-orange-500' : `${inputBg} text-slate-400`}`} onClick={() => updateClass('placement.polygonPosition', 'centroid')}>Centroide</button>
                                            <button className={`flex-1 py-1.5 rounded border text-[10px] font-bold uppercase ${activeClass.placement.polygonPosition === 'straight' ? 'bg-orange-500/20 text-orange-400 border-orange-500' : `${inputBg} text-slate-400`}`} onClick={() => updateClass('placement.polygonPosition', 'straight')}>Horizontal</button>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className={`p-4 rounded-xl border ${borderC} ${bgPane} space-y-4`}>
                                <h4 className={`text-[9px] font-black uppercase tracking-widest text-red-500`}><i className="bi bi-shield-x"></i> Conflict Resolution</h4>
                                <div className="flex items-center justify-between">
                                    <div className="flex flex-col">
                                        <span className="text-[11px] font-bold">Permitir Superposición</span>
                                        <span className={`text-[8px] ${textMute}`}>Las etiquetas pueden pisarse (Overlapping)</span>
                                    </div>
                                    <input type="checkbox" className="toggle toggle-sm toggle-error" checked={activeClass.placement.allowOverlap} onChange={e => updateClass('placement.allowOverlap', e.target.checked)}/>
                                </div>
                                <div className="space-y-1 mt-3">
                                    <label className={`text-[9px] font-bold uppercase tracking-wider flex justify-between`}>
                                        <span className={textMute}>Distancia de Offset (px)</span>
                                        <span className="text-white font-mono">{activeClass.placement.offset}</span>
                                    </label>
                                    <input type="range" min="0" max="25" step="1" value={activeClass.placement.offset} onChange={e => updateClass('placement.offset', parseInt(e.target.value))} className="range range-xs range-primary w-full"/>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        );
    };
})();
