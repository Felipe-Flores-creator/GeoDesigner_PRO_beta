// GEODESIGNER PRO 12.5 - MOTOR CIENTÍFICO v9.1
// -------------------------------------------

const ENVIRONMENTAL_SEMANTIC_MODEL = {
    // A. AMENAZAS (FUENTES DE ENERGÍA / PELIGRO)
    'Pendiente': {
        role: 'HAZARD', label: 'Pendiente', icon: 'bi-graph-up-arrow',
        intensities: { risk: 1.1, env: 0.3, soc: 0.4 },
        type: 'terrain', affects: ['risk', 'environment', 'social']
    },
    'soil_type': {
        role: 'HAZARD', label: 'Suelos erosionados', icon: 'bi-moisture',
        intensities: { risk: 0.9, env: 0.9, soc: 0.5 },
        type: 'terrain', affects: ['risk', 'environment', 'social']
    },
    'combustible_vegetal': {
        role: 'HAZARD', label: 'Biomasa', icon: 'bi-tree-fill',
        intensities: { risk: 0.8, env: 0.6, soc: 0.4, resilience: 0.9 }, // PATCH V9.1
        type: 'fuel', affects: ['risk', 'environment', 'resilience']
    },
    'dist_red_electrica': {
        role: 'HAZARD', label: 'Red Eléctrica', icon: 'bi-lightning-charge',
        intensities: { risk: 0.7, env: 0.1, soc: 0.4 },
        type: 'infrastructure', affects: ['risk', 'social']
    },
    'temp_mean': {
        role: 'HAZARD', label: 'Temperatura', icon: 'bi-thermometer-half',
        intensities: { risk: 0.8, env: 0.3, soc: 0.6 },
        type: 'climate', affects: ['risk', 'social']
    },
    'wind_speed': {
        role: 'HAZARD', label: 'Viento', icon: 'bi-wind',
        intensities: { risk: 0.7, env: 0.2, soc: 0.5 },
        type: 'climate', affects: ['risk', 'social']
    },
    'incendio': {
        role: 'HAZARD', label: 'Frente de Fuego', icon: 'bi-fire',
        intensities: { risk: 1.1, env: 1.0, soc: 0.9 },
        type: 'hazard_event', affects: ['risk', 'environment', 'social']
    },

    // B. RECEPTORES (ELEMENTOS EXPUESTOS / SENSIBLES)
    'biodiversidad': {
        role: 'RECEPTOR', label: 'Biodiversidad', icon: 'bi-bug-fill',
        intensities: { risk: 0.1, env: 1.0, soc: 0.3 },
        type: 'ecological', affects: ['environment', 'resilience']
    },
    'flora_density': {
        role: 'RECEPTOR', label: 'Flora', icon: 'bi-flower1',
        intensities: { risk: -0.2, env: 0.8, soc: 0.4 },
        type: 'ecological', affects: ['environment', 'resilience']
    },
    'humedales': {
        role: 'RECEPTOR', label: 'Humedales', icon: 'bi-water',
        intensities: { risk: 0.2, env: 1.0, soc: 0.4 },
        type: 'ecological', affects: ['environment', 'resilience']
    },
    'Life': {
        role: 'RECEPTOR', label: 'Población', icon: 'bi-people-fill',
        intensities: { risk: 0.5, env: 0.2, soc: 1.0 },
        type: 'social', affects: ['risk', 'social']
    },
    'infraestructura': {
        role: 'RECEPTOR', label: 'Infraestructura', icon: 'bi-building-fill',
        intensities: { risk: 0.6, env: 0.4, soc: 0.9 },
        type: 'social', affects: ['risk', 'social']
    },
    'economic_activity': {
        role: 'RECEPTOR', label: 'Actividad Econ.', icon: 'bi-cash-stack',
        intensities: { risk: 0.3, env: 0.5, soc: 0.8 },
        type: 'social', affects: ['social']
    },
    'residencial': {
        role: 'RECEPTOR', label: 'Residencial', icon: 'bi-house-heart-fill',
        intensities: { risk: 0.5, env: 0.4, soc: 0.8 },
        type: 'social', affects: ['risk', 'social']
    },

    // C. MODULADORES (INFLUENCIA / CONTEXTO)
    'humedad': {
        role: 'MODULATOR', label: 'Humedad', icon: 'bi-droplet-fill',
        intensities: { risk: -0.4, env: 0.2, soc: 0.1 },
        type: 'modulation', affects: ['risk', 'resilience']
    },
    'ruido': {
        role: 'MODULATOR', label: 'Ruido', icon: 'bi-volume-up-fill',
        intensities: { risk: 0.0, env: 0.1, soc: 0.6 },
        type: 'modulation', affects: ['social']
    },
    'calidad_aire': {
        role: 'MODULATOR', label: 'Calidad Aire', icon: 'bi-clouds-fill',
        intensities: { risk: 0.1, env: 0.8, soc: 0.7 },
        type: 'modulation', affects: ['environment', 'social']
    }
};

const CAUSAL_RELATIONS = {
    risk: [['HAZARD', 'RECEPTOR']],
    environment: [['HAZARD', 'RECEPTOR'], ['RECEPTOR', 'MODULATOR']],
    social: [['HAZARD', 'RECEPTOR'], ['RECEPTOR', 'MODULATOR']],
    resilience: [['RECEPTOR', 'RECEPTOR'], ['RECEPTOR', 'MODULATOR']]
};

function haversine(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

const computeIndexByDomain = (tokens, domain, data, statsCache, mode = 'scientific') => {
    const domainTokens = tokens.filter(t => t.type === 'operator' || (t.type === 'variable' && t.affects?.includes(domain)));
    if (domainTokens.filter(t => t.type === 'variable').length === 0) return null;

    const gridSize = 0.01;
    const grid = {};
    data.forEach(row => {
        const key = `${Math.floor(row.lng / gridSize)}_${Math.floor(row.lat / gridSize)}`;
        if (!grid[key]) grid[key] = [];
        grid[key].push(row);
    });

    const getNearbyRecords = (lng, lat) => {
        const gx = Math.floor(lng / gridSize);
        const gy = Math.floor(lat / gridSize);
        let results = [];
        for (let x = -1; x <= 1; x++) {
            for (let y = -1; y <= 1; y++) {
                const key = `${gx + x}_${gy + y}`;
                if (grid[key]) results = results.concat(grid[key]);
            }
        }
        return results;
    };

    return data.map(record => {
        const valuesMap = {};
        let driverFound = false;
        let modulationFactor = 1.0;
        let distSum = 0, distCount = 0;

        domainTokens.forEach(token => {
            if (token.type !== 'variable') return;
            const col = token.value;
            const stats = statsCache[col];
            if (!stats) return;

            const p10 = stats.p10 || stats.min;
            const p90 = stats.p90 || stats.max;
            const pRange = p90 - p10;
            let nLocal = pRange > 0 ? (record[col] - p10) / pRange : (record[col] > p10 ? 1 : 0);
            nLocal = Math.max(0, Math.min(1, nLocal));

            const neighbors = getNearbyRecords(record.lng, record.lat);
            let neighborSum = 0, weightSum = 0;

            neighbors.forEach(neighbor => {
                const dist = haversine(record.lat, record.lng, neighbor.lat, neighbor.lng);

                // AJUSTE POR MODO: El decaimiento es más lento en científico (mayor influencia remota)
                const decayFactor = mode === 'scientific' ? 1500 : (mode === 'automatic' ? 1000 : 800);
                const influence = Math.exp(-dist / decayFactor);

                const nNeighbor = pRange > 0 ? (neighbor[col] - p10) / pRange : (neighbor[col] > p10 ? 1 : 0);
                neighborSum += Math.max(0, Math.min(1, nNeighbor)) * influence;
                weightSum += influence;
                distSum += dist; distCount++;
            });

            // PESOS POR MODO (Local vs Vecinos)
            // Científico: 70/30 (Suavizado) | Calibrado: 90/10 (Fidelidad de punto) | Automático: 80/20
            const localWeight = mode === 'scientific' ? 0.7 : (mode === 'calibrated' ? 0.9 : 0.8);
            const neighborWeight = 1 - localWeight;

            valuesMap[col] = (localWeight * nLocal) + (neighborWeight * (weightSum > 0 ? neighborSum / weightSum : nLocal));
        });

        let exprResult = 0, lastOp = '+';
        domainTokens.forEach(t => {
            if (t.type === 'operator') {
                lastOp = t.value;
            } else if (t.type === 'variable') {
                const model = ENVIRONMENTAL_SEMANTIC_MODEL[t.value];
                const intensity = model?.intensities?.[domain] ?? 1.0;

                // AMPLIFICACIÓN DE INTENSIDAD EN MODO CALIBRADO
                const calibratedVal = mode === 'calibrated' ? valuesMap[t.value] * (intensity * 1.2) : valuesMap[t.value] * intensity;
                const val = Math.max(0, calibratedVal);

                let role = model.role;
                if (t.value === 'combustible_vegetal') {
                    role = (domain === 'risk') ? 'HAZARD' : (domain === 'resilience' ? 'RECEPTOR' : 'RECEPTOR');
                }

                if (role === 'MODULATOR') {
                    modulationFactor *= (1 + val);
                } else {
                    driverFound = true;
                    if (lastOp === '+') exprResult += val;
                    else if (lastOp === '-') exprResult -= val;
                    else if (lastOp === '*') exprResult = (exprResult === 0) ? val : exprResult * (1 + val);
                    else if (lastOp === '/') exprResult = (exprResult === 0) ? val : exprResult / (1 + val);
                }
            }
        });

        if (!driverFound || exprResult <= 0) return 0;
        const R_avg = (distSum / (distCount || 1));

        // INTERACCIÓN ESPACIAL FINAL
        const interactionDecay = mode === 'scientific' ? 1500 : 1000;
        const interaction = (domain === 'risk') ? Math.exp(-R_avg / interactionDecay) : 1;

        const finalValue = 100 * (1 - Math.exp(-(exprResult * modulationFactor * interaction)));
        return Math.max(0, Math.min(100, finalValue));
    });
};

const getLevelDescriptor = (value) => {
    if (value >= 85) return "CRÍTICO";
    if (value >= 65) return "ALTO";
    if (value >= 40) return "MEDIO";
    if (value >= 15) return "BAJO";
    return "MUY BAJO";
};

const getEnabledContexts = (tokens) => {
    const getRole = (token, domain) => {
        const model = ENVIRONMENTAL_SEMANTIC_MODEL[token.value];
        if (!model) return null;
        if (token.value === 'combustible_vegetal') return (domain === 'risk') ? 'HAZARD' : 'RECEPTOR';
        return model.role;
    };

    const countRoles = (domain) => {
        const dTokens = tokens.filter(t => t.type === 'variable' && ENVIRONMENTAL_SEMANTIC_MODEL[t.value]?.affects?.includes(domain));
        return {
            HAZARD: dTokens.filter(t => getRole(t, domain) === 'HAZARD').length,
            RECEPTOR_SOC: dTokens.filter(t => getRole(t, domain) === 'RECEPTOR' && ENVIRONMENTAL_SEMANTIC_MODEL[t.value].type === 'social').length,
            RECEPTOR_ECO: dTokens.filter(t => getRole(t, domain) === 'RECEPTOR' && ENVIRONMENTAL_SEMANTIC_MODEL[t.value].type === 'ecological').length,
            MODULATOR: dTokens.filter(t => getRole(t, domain) === 'MODULATOR').length
        };
    };

    const contexts = [];
    const rRisk = countRoles('risk'), rEnv = countRoles('environment'), rSoc = countRoles('social'), rRes = countRoles('resilience');

    if (rRisk.HAZARD >= 1 && rRisk.RECEPTOR_SOC >= 1) contexts.push('RIESGO_TERRITORIAL');
    if (rEnv.HAZARD >= 1 && rEnv.RECEPTOR_ECO >= 1) contexts.push('IMPACTO_AMBIENTAL');
    if (rSoc.HAZARD >= 1 && rSoc.RECEPTOR_SOC >= 1) contexts.push('IMPACTO_SOCIAL');
    if (rRes.RECEPTOR_ECO >= 1 && (rRes.MODULATOR >= 1 || rRes.RECEPTOR_ECO >= 2)) contexts.push('COMPATIBILIDAD_ECOLOGICA');

    if (contexts.length === 0) {
        if (tokens.some(t => t.type === 'variable' && ENVIRONMENTAL_SEMANTIC_MODEL[t.value].role === 'MODULATOR')) {
            return { valid: false, msg: "Los Moduladores requieren una Amenaza o Receptor base." };
        }
        return { valid: false, msg: "Selección insuficiente para RIESGO o IMPACTO." };
    }
    return { valid: true, contexts };
};

const generateProfessionalPolygons = (results, context, threshold) => {
    if (!results || results.length === 0) return null;
    const contextColors = {
        'RIESGO_TERRITORIAL': '#FF0000',
        'IMPACTO_AMBIENTAL': '#FFA500',
        'IMPACTO_SOCIAL': '#800080',
        'COMPATIBILIDAD_ECOLOGICA': '#2E8B57'
    };

    try {
        const highValuePoints = results.map((v, i) => ({ val: v, ...window.mapInstance.data[i] })).filter(p => p.val > threshold);
        if (highValuePoints.length < 3) return null;

        const points = turf.featureCollection(highValuePoints.map(p => turf.point([p.lng, p.lat])));
        let shape = turf.concave(points, { maxEdge: 0.005 });
        if (!shape) shape = turf.convex(points);

        if (shape) {
            shape.properties = { context, color: contextColors[context], avg: (results.reduce((a, b) => a + b, 0) / results.length).toFixed(1) };
            return shape;
        }
    } catch (e) { console.error("Error generating polygon:", e); }
    return null;
};

function CalcButtons({ addToken, activeBtn, calcularIndice, borrarUltimo, tokens, isLightTheme }) {
    const CalcButton = ({ id, icon, label, onClick, colorClass }) => {
        const defaultClass = colorClass || (isLightTheme ? "bg-white border-slate-200 text-slate-800 hover:bg-slate-50" : "bg-slate-900 border-slate-800 text-white hover:bg-slate-800");
        return (
            <div onClick={onClick} className={`calc-button ${defaultClass} ${activeBtn === id ? 'active' : ''} border rounded-xl flex flex-col items-center justify-center p-2 cursor-pointer transition-all`}>
                <i className={`bi ${icon} text-lg mb-1`}></i>
                <span className="text-[8px] font-black uppercase text-center leading-tight">{label}</span>
            </div>
        );
    };

    return (
        <div className="space-y-6">
            <div className="space-y-2">
                <h4 className="font-black text-[10px] text-blue-500 uppercase tracking-widest">🛠️ OPERADORES Y FÓRMULAS</h4>
                <div className="grid grid-cols-6 gap-3">
                    <CalcButton id="enter" icon="bi-play-fill" label="Calcular" onClick={calcularIndice} colorClass="bg-blue-600 text-white border-blue-500" />
                    <CalcButton id="clear" icon="bi-backspace" label="Borrar" onClick={borrarUltimo} />
                    <CalcButton id="plus" icon="bi-plus" label="+" onClick={() => addToken({ type: 'operator', value: '+', label: '+' })} />
                    <CalcButton id="minus" icon="bi-dash" label="-" onClick={() => addToken({ type: 'operator', value: '-', label: '-' })} />
                    <CalcButton id="mult" icon="bi-x" label="*" onClick={() => addToken({ type: 'operator', value: '*', label: '*' })} />
                    <CalcButton id="div" icon="bi-slash-lg" label="/" onClick={() => addToken({ type: 'operator', value: '/', label: '/' })} />
                </div>
            </div>

            <div className="space-y-2">
                <h4 className="font-black text-[10px] text-red-500 uppercase tracking-widest">🌋 AMENAZAS / HAZARDS</h4>
                <div className="grid grid-cols-6 gap-3">
                    {Object.entries(ENVIRONMENTAL_SEMANTIC_MODEL).filter(([k, v]) => v.role === 'HAZARD').map(([k, v]) => (
                        <CalcButton key={k} id={k} icon={v.icon || "bi-activity"} label={v.label} onClick={() => addToken({ type: 'variable', value: k, label: v.label, ...v })} />
                    ))}
                </div>
            </div>

            <div className="space-y-2">
                <h4 className="font-black text-[10px] text-green-500 uppercase tracking-widest">🌿 IMPACTO / RECEPTORES</h4>
                <div className="grid grid-cols-6 gap-3">
                    {Object.entries(ENVIRONMENTAL_SEMANTIC_MODEL).filter(([k, v]) => v.role === 'RECEPTOR').map(([k, v]) => (
                        <CalcButton key={k} id={k} icon={v.icon || "bi-geo"} label={v.label} onClick={() => addToken({ type: 'variable', value: k, label: v.label, ...v })} />
                    ))}
                </div>
            </div>

            <div className="space-y-2">
                <h4 className="font-black text-[10px] text-amber-500 uppercase tracking-widest">🔧 MODULADORES</h4>
                <div className="grid grid-cols-6 gap-3">
                    {Object.entries(ENVIRONMENTAL_SEMANTIC_MODEL).filter(([k, v]) => v.role === 'MODULATOR').map(([k, v]) => (
                        <CalcButton key={k} id={k} icon={v.icon || "bi-gear-wide-connected"} label={v.label} onClick={() => addToken({ type: 'variable', value: k, label: v.label, ...v })} />
                    ))}
                </div>
            </div>
        </div>
    );
}

window.CalculadoraAmbiental = React.memo(function CalculadoraAmbiental({ data, onModelCreated, onRiskResult, isLightTheme }) {
    const [tokens, setTokens] = React.useState([]);
    const [calcResult, setCalcResult] = React.useState('');
    const [calcMode, setCalcMode] = React.useState('scientific'); // modes: scientific, automatic, calibrated

    const statsCache = React.useMemo(() => {
        if (!data || data.length === 0) return {};
        const cache = {};
        Object.keys(data[0]).forEach(key => {
            const values = data.map(row => row[key]).filter(v => typeof v === 'number' && !isNaN(v));
            if (values.length === 0) return;
            const sorted = [...values].sort((a, b) => a - b);
            cache[key] = { min: sorted[0], max: sorted[sorted.length - 1], p10: sorted[Math.floor(sorted.length * 0.1)], p90: sorted[Math.floor(sorted.length * 0.9)] };
        });
        return cache;
    }, [data]);

    const addToken = (t) => {
        setTokens([...tokens, { ...t, id: Date.now() }]);
        setCalcResult('');
    };

    const calcularIndice = () => {
        const validation = getEnabledContexts(tokens);
        if (!validation.valid) { setCalcResult(`❌ ${validation.msg}`); return; }

        let report = `[MODO: ${calcMode.toUpperCase()}]\n--------------------------\n`;
        validation.contexts.forEach(ctx => {
            const domain = ctx.includes('RIESGO') ? 'risk' : (ctx.includes('AMBIENTAL') ? 'environment' : (ctx.includes('SOCIAL') ? 'social' : 'resilience'));

            // Lógica de Modos (PATCH v2.4)
            // En modo científico se usa la lógica completa. En calibrado se enfatizan las intensidades.
            // En automático se disparan umbrales más agresivos para polígonos.

            const res = computeIndexByDomain(tokens, domain, data, statsCache, calcMode);
            if (res) {
                const avg = res.reduce((a, b) => a + b, 0) / res.length;
                report += `${ctx}: ${avg.toFixed(1)}% (${getLevelDescriptor(avg)})\n`;

                if (domain === 'risk' && onRiskResult) {
                    onRiskResult({
                        context: ctx,
                        average: Number(avg.toFixed(1)),
                        level: getLevelDescriptor(avg),
                        mode: calcMode
                    });
                }

                // Umbrales dinámicos por modo
                const threshold = calcMode === 'scientific' ? 65 : (calcMode === 'automatic' ? 50 : 60);
                const hull = generateProfessionalPolygons(res, ctx, threshold);
                if (hull) onModelCreated(hull);
            }
        });
        setCalcResult(report);
    };

    const ModeButton = ({ id, label, icon, activeColor }) => (
        <button
            onClick={() => setCalcMode(id)}
            className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl border-2 transition-all font-black text-[9px] uppercase tracking-tighter ${calcMode === id
                ? `${activeColor} border-transparent shadow-md scale-105 z-10 text-white`
                : (isLightTheme ? 'bg-slate-100 border-slate-200 text-slate-500' : 'bg-slate-800 border-slate-700 text-slate-500 opacity-60 hover:opacity-100 hover:bg-slate-700')
                }`}
        >
            <i className={`bi ${icon}`}></i> {label}
        </button>
    );

    return (
        <div className={`card mt-16 ${isLightTheme ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'} p-8 shadow-2xl`}>
            <h2 className={`text-2xl font-black ${isLightTheme ? 'text-slate-800' : 'text-white'} italic mb-8 text-center tracking-widest`}>
                <i className="bi bi-cpu-fill text-blue-500 mr-4"></i> ENVIRONMENTAL CALCULATOR PRO v12.5
            </h2>

            {/* Selector de Modos de Cálculo */}
            <div className="flex gap-4 mb-8">
                <ModeButton id="scientific" label="Científico" icon="bi-mortarboard-fill" activeColor="bg-blue-600 shadow-blue-500/20" />
                <ModeButton id="automatic" label="Automático" icon="bi-robot" activeColor="bg-indigo-600 shadow-indigo-500/20" />
                <ModeButton id="calibrated" label="Calibrado" icon="bi-sliders" activeColor="bg-emerald-600 shadow-emerald-500/20" />
            </div>

            {/* Display Estilo Retro (Fondo Blanco, Texto Negro) - Premium Version */}
            <div className={`max-w-2xl mx-auto w-full p-6 rounded-[2rem] border-[3px] ${isLightTheme ? 'bg-slate-50 border-slate-300 shadow-inner' : 'bg-white border-slate-700 shadow-[0_10px_35px_rgba(0,0,0,0.5)]'} mb-8 relative overflow-hidden group`}>
                <div className="absolute top-0 right-0 p-3 text-[8px] font-black text-slate-300 uppercase tracking-tighter italic">Precision Analysis Engine v12.7</div>
                <div className={`absolute top-1 left-1/2 -translate-x-1/2 w-20 h-1.5 rounded-full ${isLightTheme ? 'bg-slate-200' : 'bg-slate-100/50'}`}></div>

                <textarea
                    value={tokens.map(t => t.label).join(' ')}
                    readOnly
                    placeholder="Seleccione variables para iniciar análisis..."
                    className={`w-full bg-transparent ${isLightTheme ? 'text-slate-700' : 'text-black'} font-mono text-lg font-black h-16 resize-none focus:outline-none border-none leading-snug mt-4 text-center px-4 placeholder:text-slate-300`}
                />

                {calcResult && (
                    <div className={`mt-4 p-4 ${isLightTheme ? 'bg-white border-blue-200 text-slate-800' : 'bg-slate-50 border-slate-800 text-slate-900'} border-l-[6px] font-mono text-[11px] font-black whitespace-pre-line leading-relaxed shadow-sm rounded-r-xl border-y border-r animate-in fade-in slide-in-from-top-4`}>
                        {calcResult}
                    </div>
                )}
            </div>

            <CalcButtons
                addToken={addToken}
                tokens={tokens}
                borrarUltimo={() => setTokens(tokens.slice(0, -1))}
                calcularIndice={calcularIndice}
                isLightTheme={isLightTheme}
            />

            <div className={`mt-12 pt-8 border-t ${isLightTheme ? 'border-slate-100' : 'border-slate-800'} text-center`}>
                <p className={`text-[10px] ${isLightTheme ? 'text-slate-400' : 'text-slate-600'} font-bold uppercase tracking-[0.4em]`}>Scientific Model Integrity Guaranteed</p>
            </div>
        </div>
    );
});;
