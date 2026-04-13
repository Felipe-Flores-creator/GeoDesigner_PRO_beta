const { useState: uSt, useEffect: uEff, useRef: uRef, useCallback: uCb, useMemo: uMemo } = React;

function GisAttributeTable({
    isOpen,
    onClose,
    layer,
    onUpdateFeature,
    onAddColumn,
    onDeleteColumn,
    selectedFeatureIds,
    onSelectFeatures,
    isLightTheme = false
}) {
    const tableRef = uRef(null);
    const tabulatorRef = uRef(null);
    const chartCanvasRef = uRef(null);
    const chartInstance = uRef(null);

    const [isResizing, setIsResizing] = uSt(false);
    const [panelHeight, setPanelHeight] = uSt(350);
    const panelRef = uRef(null);

    // --- ESTADOS DE GRÁFICO Y EDICIÓN ---
    const [showChart, setShowChart] = uSt(false);
    const [chartConfig, setChartConfig] = uSt({
        labelCol: '',
        dataCol: '',
        type: 'bar',
        color: '#3b82f6'
    });

    // --- NUEVOS ESTADOS DE SIG AVANZADO (FASES 1 Y 2) ---
    const [showSelectedOnly, setShowSelectedOnly] = uSt(false);
    const [filterQuery, setFilterQuery] = uSt('');
    const [statsResult, setStatsResult] = uSt(null);

    // --- ESTADOS DE CALCULADORA DE CAMPOS ---
    const [fieldCalcState, setFieldCalcState] = uSt({
        isOpen: false,
        targetCol: '',
        expression: ''
    });

    // Preparar datos para Tabulator
    const tableData = uMemo(() => {
        if (!layer || !layer.geojsonData) return [];
        return layer.geojsonData.features.map(f => ({
            id: f.properties?.__fid || f.id || Math.random(),
            geometryType: f.geometry.type,
            ...f.properties
        }));
    }, [layer]);

    const availableCols = uMemo(() => {
        if (!tableData || tableData.length === 0) return [];
        return Object.keys(tableData[0]).filter(k => !["id", "geometryType", "__fid", "customStyle"].includes(k));
    }, [tableData]);

    const handleCalculateGeometry = uCb((targetCol) => {
        if (!layer || !layer.geojsonData || !window.turf) return;

        const firstGeomType = layer.geojsonData.features[0]?.geometry?.type;
        let p = 'Área (Hectáreas)';
        if (firstGeomType?.includes('Line')) p = 'Longitud (Kilómetros)';
        else if (firstGeomType?.includes('Point')) p = 'Coordenadas (XY)';

        if (!confirm(`Esto calculará ${p} y sobreescribirá los valores existentes en la columna '${targetCol}'. ¿Desea continuar?`)) return;

        layer.geojsonData.features.forEach(f => {
            let val = null;
            const fid = f.properties?.__fid || f.id;

            try {
                if (f.geometry.type.includes('Polygon')) {
                    const areaSqM = window.turf.area(f);
                    val = (areaSqM / 10000).toFixed(4); // Hectareas
                } else if (f.geometry.type.includes('Line')) {
                    const lenM = window.turf.length(f, { units: 'kilometers' });
                    val = lenM.toFixed(4); // KM
                } else if (f.geometry.type.includes('Point')) {
                    val = `${f.geometry.coordinates[0].toFixed(5)}, ${f.geometry.coordinates[1].toFixed(5)}`;
                }

                if (val !== null && onUpdateFeature) {
                    onUpdateFeature(layer.id, fid, targetCol, !isNaN(val) ? Number(val) : val);
                }
            } catch (e) { console.error("Error calc geom", e); }
        });

    }, [layer, onUpdateFeature]);

    const calculateColumnStats = uCb((col) => {
        if (!tableData || tableData.length === 0) return;

        let arr = tableData.map(r => r[col]).filter(x => x !== undefined && x !== null && x !== '');

        // Revisar si son numéricos
        let isNumeric = !arr.some(isNaN);

        if (!isNumeric || arr.length === 0) {
            // Frecuencia para nominales
            let counts = {};
            arr.forEach(x => { counts[x] = (counts[x] || 0) + 1; });
            const keys = Object.keys(counts);
            const max = keys.length ? Object.entries(counts).reduce((a, b) => a[1] > b[1] ? a : b)[0] : 'N/A';
            setStatsResult({
                campo: col,
                tipo: 'Texto / Categórico',
                total: arr.length,
                unicos: keys.length,
                frecuente: max
            });
        } else {
            // Estadísticas comunes
            arr = arr.map(Number);
            const sum = arr.reduce((a, b) => a + b, 0);
            const avg = sum / arr.length;
            const min = Math.min(...arr);
            const max = Math.max(...arr);

            setStatsResult({
                campo: col,
                tipo: 'Numérico',
                total: arr.length,
                suma: sum.toFixed(2),
                promedio: avg.toFixed(2),
                minimo: min.toFixed(2),
                maximo: max.toFixed(2)
            });
        }
    }, [tableData]);

    const handleExecuteFieldCalculator = uCb(() => {
        if (!layer || !layer.geojsonData || !fieldCalcState.targetCol) return;

        let successCount = 0;
        let pName = fieldCalcState.targetCol;

        layer.geojsonData.features.forEach(f => {
            const fid = f.properties?.__fid || f.id;
            try {
                // Crear un contexto evaluable limpio por cada entidad
                const context = { ...f.properties };

                // Sustituir "[nombre_campo]" por su equivalente de forma segura (como variable de objeto)
                let evalExp = fieldCalcState.expression;

                // Reemplazador Regex Básico para variables entre corchetes [Variable] a context['Variable']
                evalExp = evalExp.replace(/\[([^\]]+)\]/g, "context['$1']");

                // Función flecha para sandbox rápido
                const mathResolver = new Function('context', `return ${evalExp};`);
                const result = mathResolver(context);

                if (result !== undefined && !Number.isNaN(result) && onUpdateFeature) {
                    onUpdateFeature(layer.id, fid, pName, result);
                    successCount++;
                }

            } catch (e) {
                console.warn(`Error de cálculo en la entidad ${fid}:`, e);
            }
        });

        alert(`Cálculo de campo completado. Se procesaron ${successCount} registros.`);
        setFieldCalcState({ isOpen: false, targetCol: '', expression: '' });
    }, [layer, fieldCalcState, onUpdateFeature]);

    const buildColumns = uCb((data) => {
        const baseColumns = [
            { title: "FID", field: "id", width: 60, resizable: false, frozen: true, headerSort: false, cssClass: isLightTheme ? "font-black text-slate-500 bg-slate-100" : "font-black text-gray-400 bg-slate-900" },
            { title: "Geometría", field: "geometryType", width: 100, editor: false, cssClass: "text-slate-500 italic" },
        ];

        let cols = [...baseColumns];
        if (data && data.length > 0) {
            const sample = data[0];
            const exclude = ["id", "geometryType", "__fid", "customStyle"];

            Object.keys(sample).forEach(key => {
                if (!exclude.includes(key)) {
                    // Inferir el tipo de dato para el editor
                    let isNumber = true;
                    for (let i = 0; i < Math.min(data.length, 5); i++) {
                        if (isNaN(parseFloat(data[i][key])) || !isFinite(data[i][key])) {
                            isNumber = false;
                            break;
                        }
                    }

                    cols.push({
                        title: key,
                        field: key,
                        editor: isNumber ? "number" : "input",
                        editorParams: isNumber ? { step: "any" } : {},
                        headerSort: true,
                        headerMenu: [
                            {
                                label: "<i class='bi bi-input-cursor-text text-amber-400'></i> Calculadora de Campos",
                                action: function (e, column) {
                                    setFieldCalcState({ isOpen: true, targetCol: key, expression: `[${key}]` });
                                }
                            },
                            {
                                label: "<i class='bi bi-calculator text-emerald-400'></i> Calcular Geometría",
                                action: function (e, column) {
                                    handleCalculateGeometry(key);
                                }
                            },
                            {
                                label: "<i class='bi bi-bar-chart-steps text-indigo-400'></i> Ver Estadísticas",
                                action: function (e, column) {
                                    calculateColumnStats(key);
                                }
                            },
                            { separator: true },
                            {
                                label: "<i class='bi bi-trash text-red-400'></i> Eliminar Columna",
                                action: function (e, column) {
                                    if (confirm(`¿Seguro que deseas eliminar el campo '${key}' de la capa?`)) {
                                        if (onDeleteColumn) onDeleteColumn(key);
                                    }
                                }
                            }
                        ]
                    });
                }
            });
        }
        return cols;
    }, [onDeleteColumn, isLightTheme, handleCalculateGeometry, calculateColumnStats]);

    const initTabulator = () => {
        if (!tableRef.current || !isOpen) return;

        if (tabulatorRef.current) {
            tabulatorRef.current.destroy();
        }

        tabulatorRef.current = new Tabulator(tableRef.current, {
            data: tableData,
            reactiveData: true,
            layout: "fitDataFill",
            columns: buildColumns(tableData),
            height: "100%",
            placeholder: "No hay datos en esta capa.",
            selectable: true,
            rowSelectionChanged: function (data, rows) {
                if (onSelectFeatures) {
                    onSelectFeatures(data.map(d => d.id));
                }
            },
            cellEdited: function (cell) {
                const rowData = cell.getRow().getData();
                let newValue = cell.getValue();
                const field = cell.getField();

                // Intentar cast a número si era texto numérico
                if (!isNaN(newValue) && newValue !== "") {
                    newValue = Number(newValue);
                }

                if (onUpdateFeature) {
                    onUpdateFeature(layer.id, rowData.id, field, newValue);
                }
            }
        });
    };

    uEff(() => {
        if (isOpen) {
            setTimeout(initTabulator, 100);
        } else {
            if (tabulatorRef.current) {
                tabulatorRef.current.destroy();
                tabulatorRef.current = null;
            }
        }
    }, [isOpen, layer?.id]);

    uEff(() => {
        if (tabulatorRef.current && selectedFeatureIds) {
            tabulatorRef.current.deselectRow();
            selectedFeatureIds.forEach(id => {
                tabulatorRef.current.selectRow(id);
            });
            if (selectedFeatureIds.length > 0 && tabulatorRef.current.getRows().length > 0) {
                try {
                    tabulatorRef.current.scrollToRow(selectedFeatureIds[0], "center", false);
                } catch (e) { }
            }
        }
    }, [selectedFeatureIds]);

    uEff(() => {
        if (tabulatorRef.current && tableData.length > 0) {
            const currentCols = tabulatorRef.current.getColumns().map(c => c.getField());
            const sample = tableData[0];
            const expectedCols = Object.keys(sample).filter(k => !["__fid", "customStyle"].includes(k));

            if (currentCols.length !== expectedCols.length + 1) {
                tabulatorRef.current.setColumns(buildColumns(tableData));
            }
        }
    }, [tableData, buildColumns]);

    // --- ACCIONES DE TABLA AVANZADAS (ArcGIS PRO Style) ---

    // 1. Mostrar solo seleccionados
    uEff(() => {
        if (!tabulatorRef.current) return;

        if (showSelectedOnly) {
            tabulatorRef.current.setFilter(function (data) {
                return selectedFeatureIds && selectedFeatureIds.includes(data.id);
            });
        } else {
            // Apply text query filter if exists, otherwise clear filters
            if (filterQuery) {
                applyTextFilter(filterQuery);
            } else {
                tabulatorRef.current.clearFilter();
            }
        }
    }, [showSelectedOnly, selectedFeatureIds, filterQuery]);

    // 2. Buscador Tipo "Select by Attributes" (Simple)
    const applyTextFilter = uCb((query) => {
        if (!tabulatorRef.current) return;
        if (!query) {
            if (!showSelectedOnly) tabulatorRef.current.clearFilter();
            return;
        }

        tabulatorRef.current.setFilter(function (data) {
            let match = false;
            for (let key in data) {
                if (key !== "id" && key !== "geometryType" && String(data[key]).toLowerCase().includes(query.toLowerCase())) {
                    match = true;
                    break;
                }
            }
            if (showSelectedOnly && (!selectedFeatureIds || !selectedFeatureIds.includes(data.id))) {
                match = false;
            }
            return match;
        });
    }, [showSelectedOnly, selectedFeatureIds]);

    // 3. Zoom a los Seleccionados
    const handleZoomToSelected = () => {
        if (!selectedFeatureIds || selectedFeatureIds.length === 0 || !window.map) return;

        const LArray = layer.geojsonData.features.filter(f => selectedFeatureIds.includes(f.properties?.__fid || f.id));
        if (LArray.length === 0) return;

        const tempGeoJson = { type: "FeatureCollection", features: LArray };
        try {
            const bbox = window.turf.bbox(tempGeoJson);
            window.map.fitBounds([
                [bbox[1], bbox[0]],
                [bbox[3], bbox[2]]
            ], { padding: [50, 50] });
        } catch (e) {
            console.warn("Error calculando bbox para zoom:", e);
        }
    };

    // 4. Limpiar Selección
    const handleClearSelection = () => {
        if (onSelectFeatures) onSelectFeatures([]);
    };


    uEff(() => {
        const handleMouseMove = (e) => {
            if (!isResizing) return;
            const newHeight = window.innerHeight - e.clientY;
            setPanelHeight(Math.max(200, Math.min(newHeight, window.innerHeight * 0.9)));
        };
        const handleMouseUp = () => {
            if (isResizing) {
                setIsResizing(false);
                if (window.map) {
                    try { window.map.invalidateSize(); } catch (err) { }
                }
                if (tabulatorRef.current) tabulatorRef.current.redraw();
            }
        };
        if (isResizing) {
            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
        }
        return () => {
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isResizing]);

    // --- LÓGICA DE GRÁFICOS ---
    const updateChart = uCb(() => {
        if (!showChart || !chartCanvasRef.current || !window.Chart) return;

        const { labelCol, dataCol, type, color } = chartConfig;

        let labels = [];
        let data = [];

        if (labelCol && dataCol) {
            // Agrupación sencilla de categorías
            let grouped = {};

            // Si tenemos filtrado o ShowSelectedOnly activo, obtenemos la data visible en tabulator
            const dataSource = tabulatorRef.current ?
                tabulatorRef.current.getData("active") : tableData;

            dataSource.forEach(row => {
                const l = String(row[labelCol] || 'N/A');
                const v = parseFloat(row[dataCol]) || 0;
                grouped[l] = (grouped[l] || 0) + v;
            });

            labels = Object.keys(grouped);
            data = Object.values(grouped);
        } else {
            labels = ['Sin Datos'];
            data = [0];
        }

        if (chartInstance.current) {
            chartInstance.current.destroy();
        }

        const ctx = chartCanvasRef.current.getContext('2d');
        chartInstance.current = new window.Chart(ctx, {
            type: type,
            data: {
                labels: labels,
                datasets: [{
                    label: dataCol || 'Valores',
                    data: data,
                    backgroundColor: color + '80', // opacidad
                    borderColor: color,
                    borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        labels: { color: isLightTheme ? '#0f172a' : '#cbd5e1' }
                    }
                },
                scales: {
                    x: { ticks: { color: isLightTheme ? '#475569' : '#94a3b8' }, grid: { color: isLightTheme ? '#e2e8f0' : '#1e293b' } },
                    y: { ticks: { color: isLightTheme ? '#475569' : '#94a3b8' }, grid: { color: isLightTheme ? '#e2e8f0' : '#1e293b' } }
                }
            }
        });
    }, [showChart, chartConfig, tableData, isLightTheme, showSelectedOnly, filterQuery]);

    uEff(() => {
        updateChart();
    }, [showChart, chartConfig, tableData, isLightTheme, updateChart]);

    // Component Cleanup
    uEff(() => {
        return () => {
            if (chartInstance.current) chartInstance.current.destroy();
        }
    }, [])

    const [isActuallyOpen, setIsActuallyOpen] = uSt(false);

    uEff(() => {
        if (isOpen) {
            setTimeout(() => setIsActuallyOpen(true), 10);
        } else {
            setIsActuallyOpen(false);
        }
    }, [isOpen]);

    if (!layer && !isActuallyOpen) return null;

    return (
        <div
            ref={panelRef}
            className={`gis-attribute-table relative flex flex-col shrink-0 w-full ${isLightTheme ? 'bg-white border-slate-300' : 'bg-slate-950 border-slate-700'} border-t z-[30] transition-all duration-700 ease-in-out overflow-hidden ${isLightTheme ? 'ui-theme-light' : ''}`}
            style={{
                height: isActuallyOpen ? `${panelHeight}px` : '0px',
                opacity: isActuallyOpen ? 1 : 0,
                transform: isActuallyOpen ? 'translateY(0)' : 'translateY(20px)'
            }}
        >
            <div
                onMouseDown={(e) => { setIsResizing(true); e.preventDefault(); }}
                className={`h-2 w-full shrink-0 ${isLightTheme ? 'bg-slate-100 border-slate-200 hover:bg-slate-200' : 'bg-slate-900 border-slate-800 hover:bg-slate-800'} border-b cursor-row-resize flex justify-center items-center transition-colors`}
            >
                <div className={`w-16 h-1 rounded-full ${isLightTheme ? 'bg-slate-300' : 'bg-slate-600'}`}></div>
            </div>

            {/* BARRA DE HERRAMIENTAS PRINCIPAL (Estilo Pro) */}
            <div className={`flex items-center justify-between px-4 py-2 shrink-0 ${isLightTheme ? 'bg-slate-50 border-slate-200' : 'bg-slate-900 border-slate-800'} border-b`}>
                <div className="flex items-center gap-2">
                    <i className={`bi bi-database-fill ${isLightTheme ? 'text-blue-600' : 'text-blue-500'} mr-1`}></i>
                    <h3 className={`text-xs font-black uppercase tracking-widest ${isLightTheme ? 'text-slate-800' : 'text-slate-300'}`}>
                        <span className={isLightTheme ? 'text-blue-700' : 'text-blue-400'}>{layer.name}</span>
                    </h3>

                    <div className={`w-px h-4 ${isLightTheme ? 'bg-slate-300' : 'bg-slate-700'} mx-2`}></div>

                    {/* Botones de Selección */}
                    <div className="flex items-center gap-1 bg-slate-950/20 rounded-md p-1 border border-slate-800/30">
                        <button
                            onClick={handleZoomToSelected}
                            className={`btn btn-xs rounded flex items-center justify-center w-7 h-7 ${isLightTheme ? 'btn-ghost hover:bg-slate-200 text-slate-700' : 'btn-ghost hover:bg-slate-800 text-slate-300'}`}
                            title="Acercar a Selección (Zoom)"
                            disabled={!selectedFeatureIds || selectedFeatureIds.length === 0}
                        >
                            <i className="bi bi-zoom-in text-indigo-400 text-sm"></i>
                        </button>
                        <button
                            onClick={handleClearSelection}
                            className={`btn btn-xs rounded flex items-center justify-center w-7 h-7 ${isLightTheme ? 'btn-ghost hover:bg-slate-200 text-slate-700' : 'btn-ghost hover:bg-slate-800 text-slate-300'}`}
                            title="Limpiar Selección"
                            disabled={!selectedFeatureIds || selectedFeatureIds.length === 0}
                        >
                            <i className="bi bi-eraser text-red-400 text-sm"></i>
                        </button>
                    </div>

                    <div className="ml-2 relative flex items-center">
                        <i className={`bi bi-search absolute left-2 text-[10px] ${isLightTheme ? 'text-slate-400' : 'text-slate-500'}`}></i>
                        <input
                            type="text"
                            placeholder="Buscar registros..."
                            value={filterQuery}
                            onChange={(e) => {
                                setFilterQuery(e.target.value);
                                applyTextFilter(e.target.value);
                            }}
                            className={`pl-6 pr-2 py-1 text-[10px] font-bold w-48 rounded-md outline-none ${isLightTheme ? 'bg-white border-slate-300 text-slate-700' : 'bg-slate-950 border-slate-800 text-slate-300'}`}
                        />
                    </div>

                </div>

                <div className="flex items-center gap-2">
                    {/* Switcher Solo Seleccionados */}
                    <label className="flex items-center gap-2 cursor-pointer mr-2">
                        <span className={`text-[10px] font-bold uppercase tracking-wider ${showSelectedOnly ? 'text-cyan-500' : (isLightTheme ? 'text-slate-500' : 'text-slate-500')}`}>Solo Sel. ({selectedFeatureIds ? selectedFeatureIds.length : 0})</span>
                        <input
                            type="checkbox"
                            className="toggle toggle-xs toggle-info"
                            checked={showSelectedOnly}
                            onChange={(e) => setShowSelectedOnly(e.target.checked)}
                        />
                    </label>

                    <button
                        onClick={() => setShowChart(!showChart)}
                        className={`btn btn-xs ${showChart ? (isLightTheme ? 'btn-info' : 'btn-info text-white') : (isLightTheme ? 'btn-outline border-slate-300 text-slate-600' : 'btn-outline border-slate-700 text-slate-300')}`}
                        title="Análisis Visual"
                    >
                        <i className="bi bi-bar-chart-fill"></i>
                        Dashboard
                    </button>

                    <button
                        onClick={() => {
                            const name = prompt("Nuevo campo alfanumérico:");
                            if (name && onAddColumn) onAddColumn(name);
                        }}
                        className={`btn btn-xs ml-2 ${isLightTheme ? 'btn-outline border-slate-300 text-slate-600 hover:bg-slate-100' : 'btn-outline border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'}`}
                    >
                        <i className="bi bi-plus-circle"></i>
                    </button>
                    <div className={`w-px h-4 ${isLightTheme ? 'bg-slate-200' : 'bg-slate-700'} mx-1`}></div>
                    <button onClick={onClose} className="btn btn-xs btn-ghost text-slate-400 hover:text-red-400 p-1 min-w-0">
                        <i className="bi bi-x-lg text-sm"></i>
                    </button>
                </div>
            </div>

            <div className={`flex flex-col lg:flex-row flex-1 min-h-0 w-full relative ${isLightTheme ? 'bg-white' : 'bg-slate-950'} overflow-hidden`}>
                <div className={`flex-1 ${showChart ? 'w-full lg:w-2/3' : 'w-full'} min-h-0 p-2 overflow-hidden transition-all duration-300`}>
                    <div ref={tableRef} className={`h-full w-full tabulator-custom ${isLightTheme ? 'light' : ''}`}></div>
                </div>

                {/* Panel de Gráfico Lateral / Info */}
                {showChart && (
                    <div className={`w-full lg:w-1/3 flex flex-col p-4 border-l ${isLightTheme ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-900'} overflow-y-auto transition-all duration-500 ease-out shrink-0`}>
                        <h4 className={`text-xs font-black uppercase tracking-wider mb-4 ${isLightTheme ? 'text-slate-700' : 'text-slate-300'}`}>
                            <i className="bi bi-graph-up mr-2 text-blue-500"></i>
                            Análisis Visual (Interactivo)
                        </h4>

                        <div className="flex flex-col gap-2 mb-4 shrink-0">
                            <label className={`text-[10px] font-bold ${isLightTheme ? 'text-slate-500' : 'text-slate-400'}`}>Campo Agrupador (Categoría / Eje X)</label>
                            <select
                                className={`select select-sm w-full font-bold text-xs rounded-lg ${isLightTheme ? 'bg-white border-slate-300 text-slate-700' : 'bg-slate-950 border-slate-800 text-slate-300'}`}
                                value={chartConfig.labelCol}
                                onChange={(e) => setChartConfig({ ...chartConfig, labelCol: e.target.value })}
                            >
                                <option value="">Seleccionar Categoría...</option>
                                {availableCols.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>

                            <label className={`text-[10px] font-bold mt-2 ${isLightTheme ? 'text-slate-500' : 'text-slate-400'}`}>Campo Numérico (Valores / Eje Y)</label>
                            <select
                                className={`select select-sm w-full font-bold text-xs rounded-lg ${isLightTheme ? 'bg-white border-slate-300 text-slate-700' : 'bg-slate-950 border-slate-800 text-slate-300'}`}
                                value={chartConfig.dataCol}
                                onChange={(e) => setChartConfig({ ...chartConfig, dataCol: e.target.value })}
                            >
                                <option value="">Seleccionar Valor Numérico...</option>
                                {availableCols.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>

                            <div className="flex justify-between mt-2 gap-2">
                                <select
                                    className={`select select-sm flex-1 font-bold text-[10px] uppercase rounded-lg ${isLightTheme ? 'bg-white border-slate-300 text-slate-700' : 'bg-slate-950 border-slate-800 text-slate-300'}`}
                                    value={chartConfig.type}
                                    onChange={(e) => setChartConfig({ ...chartConfig, type: e.target.value })}
                                >
                                    <option value="bar">Barras</option>
                                    <option value="line">Líneas</option>
                                    <option value="pie">Torta</option>
                                    <option value="doughnut">Donut</option>
                                </select>

                                <input
                                    type="color"
                                    className="h-8 w-10 border-0 p-0 rounded-lg cursor-pointer bg-transparent"
                                    value={chartConfig.color}
                                    onChange={(e) => setChartConfig({ ...chartConfig, color: e.target.value })}
                                />
                            </div>
                        </div>

                        <div className={`flex-1 min-h-[200px] w-full relative rounded-xl border ${isLightTheme ? 'border-slate-200 bg-white' : 'border-slate-800 bg-slate-950/50'} p-2`}>
                            {(!chartConfig.labelCol || !chartConfig.dataCol) ? (
                                <div className="absolute inset-0 flex flex-col items-center justify-center opacity-50">
                                    <i className="bi bi-pie-chart text-4xl mb-2"></i>
                                    <p className="text-[10px] font-black uppercase text-center px-4 mt-2">Selecciona ejes para generar el gráfico</p>
                                </div>
                            ) : (
                                <canvas ref={chartCanvasRef}></canvas>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* MODAL DE ESTADÍSTICAS FLOTANTE */}
            {statsResult && (
                <div className="absolute right-4 bottom-4 w-64 bg-slate-900 border border-slate-700 shadow-2xl rounded-xl p-4 z-50 animate-in slide-in-from-bottom">
                    <div className="flex justify-between items-center mb-3 border-b border-slate-800 pb-2">
                        <h4 className="text-[10px] font-black uppercase text-indigo-400 tracking-wider">
                            <i className="bi bi-calculator mr-1"></i> Resumen: {statsResult.campo}
                        </h4>
                        <button onClick={() => setStatsResult(null)} className="text-slate-500 hover:text-white"><i className="bi bi-x-lg"></i></button>
                    </div>
                    <div className="text-[10px] font-mono text-slate-300 flex flex-col gap-1.5">
                        <div className="flex justify-between"><span className="text-slate-500">Tipo:</span> <span>{statsResult.tipo}</span></div>
                        <div className="flex justify-between"><span className="text-slate-500">Conteo:</span> <span>{statsResult.total} regs</span></div>

                        {statsResult.tipo === 'Numérico' ? (
                            <>
                                <div className="flex justify-between"><span className="text-slate-500">Suma:</span> <span className="text-emerald-400 font-bold">{statsResult.suma}</span></div>
                                <div className="flex justify-between"><span className="text-slate-500">Promedio:</span> <span className="text-cyan-400 font-bold">{statsResult.promedio}</span></div>
                                <div className="flex justify-between"><span className="text-slate-500">Rango:</span> <span>[{statsResult.minimo} , {statsResult.maximo}]</span></div>
                            </>
                        ) : (
                            <>
                                <div className="flex justify-between"><span className="text-slate-500">Val. Únicos:</span> <span className="text-emerald-400">{statsResult.unicos}</span></div>
                                <div className="flex justify-between"><span className="text-slate-500">Más Frecuente:</span> <span className="text-cyan-400 truncate max-w-[100px] text-right">{statsResult.frecuente}</span></div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* MODAL CALCULADORA DE CAMPOS (TIPO ENTERPRISE) */}
            {fieldCalcState.isOpen && (
                <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/60 backdrop-blur-sm">
                    <div className={`w-[500px] border shadow-2xl rounded-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200 ${isLightTheme ? 'bg-slate-50 border-slate-300' : 'bg-slate-900 border-slate-700'}`}>
                        {/* Cabecera del modal */}
                        <div className={`flex justify-between items-center p-3 border-b ${isLightTheme ? 'bg-slate-200 border-slate-300' : 'bg-slate-950/50 border-slate-800'}`}>
                            <h3 className={`text-xs font-black uppercase tracking-widest flex items-center gap-2 ${isLightTheme ? 'text-slate-800' : 'text-slate-200'}`}>
                                <i className="bi bi-input-cursor-text text-amber-500"></i> Field Calculator
                            </h3>
                            <button onClick={() => setFieldCalcState({ ...fieldCalcState, isOpen: false })} className={`text-xl leading-none ${isLightTheme ? 'text-slate-500 hover:text-red-500' : 'text-slate-400 hover:text-white'}`}>&times;</button>
                        </div>

                        {/* Cuerpo del modal */}
                        <div className="p-5 flex flex-col gap-4">
                            <div className="flex flex-col gap-1">
                                <label className={`text-[10px] font-black uppercase tracking-wider ${isLightTheme ? 'text-slate-500' : 'text-slate-400'}`}>Columna Destino:</label>
                                <div className={`p-2 rounded-lg font-mono text-sm border font-bold ${isLightTheme ? 'bg-white text-slate-800 border-slate-300' : 'bg-slate-950 text-emerald-400 border-slate-800'}`}>
                                    {fieldCalcState.targetCol} =
                                </div>
                            </div>

                            <div className="flex flex-col gap-1">
                                <label className={`text-[10px] font-black uppercase tracking-wider ${isLightTheme ? 'text-slate-500' : 'text-slate-400'}`}>Expresión a inyectar (JS/Math):</label>
                                <textarea
                                    className={`w-full h-32 p-3 font-mono text-xs border rounded-lg resize-none outline-none ${isLightTheme ? 'bg-white text-slate-800 border-slate-300 focus:border-blue-400' : 'bg-slate-950 text-slate-200 border-slate-700 focus:border-blue-500'}`}
                                    placeholder="Ej. [Area] * 10.5&#10;o&#10;'[' + [Categoria] + '] - Normal'"
                                    value={fieldCalcState.expression}
                                    onChange={(e) => setFieldCalcState({ ...fieldCalcState, expression: e.target.value })}
                                />
                                <span className={`text-[9px] mt-1 italic ${isLightTheme ? 'text-slate-500' : 'text-slate-500'}`}>
                                    Envuelve campos existentes con corchetes: <strong>[NombreColumna]</strong>.<br />Usa funciones estándar de JS. Ej: <code>Math.round([Cost] * 0.19)</code>
                                </span>
                            </div>

                            <div className={`mt-2 p-3 rounded-lg border ${isLightTheme ? 'bg-blue-50 border-blue-200' : 'bg-blue-900/10 border-blue-900/30'}`}>
                                <h4 className={`text-[9px] font-black uppercase mb-2 ${isLightTheme ? 'text-blue-700' : 'text-blue-400'}`}>Ayudante de Variables Atributivas:</h4>
                                <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto pr-1">
                                    {availableCols.map(col => (
                                        <button
                                            key={col}
                                            onClick={() => setFieldCalcState(prev => ({ ...prev, expression: prev.expression + `[${col}]` }))}
                                            className={`text-[9px] px-2 py-1 rounded border hover:opacity-80 transition-all font-mono whitespace-nowrap ${col === fieldCalcState.targetCol ? (isLightTheme ? 'bg-amber-100 border-amber-300 text-amber-800' : 'bg-amber-900/30 border-amber-700 text-amber-300') : (isLightTheme ? 'bg-slate-100 border-slate-200 text-slate-600' : 'bg-slate-800 border-slate-700 text-slate-300')}`}
                                            title="Insertar en Expresión"
                                        >
                                            {col}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Pie del modal */}
                        <div className={`flex justify-end gap-2 p-3 border-t ${isLightTheme ? 'bg-slate-100 border-slate-300' : 'bg-slate-950/50 border-slate-800'}`}>
                            <button onClick={() => setFieldCalcState({ ...fieldCalcState, isOpen: false })} className={`btn btn-sm ${isLightTheme ? 'btn-ghost text-slate-600' : 'btn-ghost text-slate-300'}`}>Cancelar</button>
                            <button
                                onClick={handleExecuteFieldCalculator}
                                className="btn btn-sm btn-primary shadow-lg shadow-blue-500/20"
                                disabled={!fieldCalcState.expression.trim()}
                            >
                                <i className="bi bi-play-fill text-lg"></i>
                                Ejecutar Cálculo
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <style>{`
                .tabulator-custom .tabulator-header { background: #0f172a !important; color: #94a3b8 !important; border-bottom: 1px solid #1e293b !important; font-size: 10px; font-weight: 900; text-transform: uppercase; }
                .tabulator-custom .tabulator-header .tabulator-col { background: transparent !important; }
                .tabulator-custom .tabulator-row { background: #020617 !important; color: #cbd5e1 !important; border-bottom: 1px solid #0f172a !important; font-size: 11px; }
                .tabulator-custom .tabulator-row.tabulator-row-even { background: #0f172a !important; }
                .tabulator-custom .tabulator-row.tabulator-selected { background: rgba(56, 189, 248, 0.2) !important; color: #fff !important; }
                .tabulator-custom .tabulator-cell { padding: 6px 12px !important; border-right: 1px solid rgba(255,255,255,0.05) !important; }

                /* Light Theme */
                .ui-theme-light .tabulator-custom .tabulator-header { background: #f1f5f9 !important; color: #475569 !important; border-bottom: 1px solid #e2e8f0 !important; }
                .ui-theme-light .tabulator-custom .tabulator-row { background: #ffffff !important; color: #1e293b !important; border-bottom: 1px solid #f1f5f9 !important; }
                .ui-theme-light .tabulator-custom .tabulator-row.tabulator-row-even { background: #f8fafc !important; }
                .ui-theme-light .tabulator-custom .tabulator-row.tabulator-selected { background: rgba(59, 130, 246, 0.1) !important; color: #1e3a8a !important; }
                .ui-theme-light .tabulator-custom .tabulator-cell { border-right: 1px solid #f1f5f9 !important; }
            `}</style>
        </div>
    );
}

window.GisAttributeTable = GisAttributeTable;
