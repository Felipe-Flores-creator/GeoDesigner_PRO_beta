const { useState, useEffect, useRef, useCallback } = React;

function AgroAttributeTable({ isOpen, onClose, isLightTheme = false }) {
    const tableRef = useRef(null);
    const tabulatorRef = useRef(null);
    const [isResizing, setIsResizing] = useState(false);
    const [panelHeight, setPanelHeight] = useState(300); // Altura inicial
    const panelRef = useRef(null);
    const resizerRef = useRef(null);

    // TODO: Connect this with AgroMapController points/features
    const [tableData, setTableData] = useState([]);

    // Configuración base de columnas de Tabulator
    const baseColumns = [
        { title: "ID", field: "id", width: 60, resizable: false, frozen: true, headerSort: false, cssClass: isLightTheme ? "font-black text-slate-500 bg-slate-100" : "font-black text-gray-400 bg-slate-900" },
        { title: "Longitud", field: "lng", width: 120, editor: false },
    ];

    const buildColumns = useCallback((data) => {
        let cols = [...baseColumns];
        if (data && data.length > 0) {
            const sample = data[0];
            const exclude = ["id", "estado", "lat", "lng"];
            // Extract dynamic properties
            Object.keys(sample).forEach(key => {
                if (!exclude.includes(key)) {
                    cols.push({
                        title: key,
                        field: key,
                        editor: "input",
                        headerSort: true,
                        headerMenu: [
                            {
                                label: "<i class='bi bi-trash text-red-400'></i> Eliminar Columna",
                                action: function (e, column) {
                                    if (confirm(`¿Seguro que deseas eliminar el campo '${key}' de todos los registros?`)) {
                                        if (window.AgroMapController) window.AgroMapController.deleteColumn(key);
                                    }
                                }
                            }
                        ]
                    });
                }
            });
        }
        return cols;
    }, [isLightTheme]);

    const loadTableData = useCallback(() => {
        if (!window.AgroMapController) return;
        const data = window.AgroMapController.getTableData();
        setTableData(data);
        if (tabulatorRef.current) {
            tabulatorRef.current.setData(data);
        }
    }, []);

    const initTabulator = () => {
        if (!tableRef.current) return;

        // Custom theme para que coincida con GeoDesigner
        if (tabulatorRef.current) {
            tabulatorRef.current.destroy();
        }

        tabulatorRef.current = new Tabulator(tableRef.current, {
            data: tableData, //link data to table
            reactiveData: true, //enable data reactivity
            layout: "fitDataFill", //fit columns to width of table
            columns: buildColumns(tableData),
            height: "100%",
            placeholder: "No hay registros en la malla.",
            selectable: true, // Auto selection
            rowSelectionChanged: function (data, rows) {
                if (window.AgroMapController) {
                    window.AgroMapController.selectElements(data.map(d => d.id));
                }
            },
            cellEdited: function (cell) {
                // Sync edits to map properties
                if (window.AgroMapController) {
                    const rowData = cell.getRow().getData();
                    window.AgroMapController.updateFromTable(rowData.id, cell.getField(), cell.getValue());
                }
            }
        });
    }

    // Initialize/Destroy Tabulator instance
    useEffect(() => {
        if (isOpen) {
            loadTableData();
            setTimeout(initTabulator, 100);
        } else {
            if (tabulatorRef.current) {
                tabulatorRef.current.destroy();
                tabulatorRef.current = null;
            }
        }
    }, [isOpen, loadTableData]);

    useEffect(() => {
        // Register map update listener
        if (window.AgroMapController && isOpen) {
            window.AgroMapController.onTableUpdate(() => {
                loadTableData();
            });

            window.AgroMapController.onTableSelect((id) => {
                if (tabulatorRef.current) {
                    // Prevenir loop infinito deshabilitando temporalmente el evento
                    tabulatorRef.current.deselectRow();
                    tabulatorRef.current.selectRow(id);
                    tabulatorRef.current.scrollToRow(id, "center", false);
                }
            });
        }
    }, [isOpen, loadTableData]);

    useEffect(() => {
        // Redraw columns if data structure changes (new properties added/removed)
        if (tabulatorRef.current && tableData && tableData.length > 0) {
            const currentCols = tabulatorRef.current.getColumns().map(c => c.getField());
            const expectedCols = buildColumns(tableData).map(c => c.field);
            // Simple comparison lengths to trigger redraw (could be more robust)
            if (currentCols.length !== expectedCols.length) {
                tabulatorRef.current.setColumns(buildColumns(tableData));
            }
        }
    }, [tableData, buildColumns]);

    // UI Handlers
    const handleAddColumn = () => {
        const colName = prompt("Ingrese el nombre del nuevo campo (sin espacios, preferiblemente minúsculas):");
        if (colName && colName.trim() !== "") {
            const field = colName.trim().replace(/\s+/g, '_').toLowerCase();
            if (["id", "estado", "lat", "lng"].includes(field)) {
                alert("Ese nombre está reservado.");
                return;
            }
            if (window.AgroMapController) {
                window.AgroMapController.addColumn(field, "");
            }
        }
    };

    // Lógica para redimensionar el panel de la tabla hacia arriba
    const handleMouseDown = (e) => {
        setIsResizing(true);
        e.preventDefault();
    };

    useEffect(() => {
        const handleMouseMove = (e) => {
            if (!isResizing) return;
            // Calcular nueva altura desde abajo
            const newHeight = window.innerHeight - e.clientY;
            // Limitar alturas (min 150px, max 80vh)
            const minHeight = 150;
            const maxHeight = window.innerHeight * 0.8;
            setPanelHeight(Math.max(minHeight, Math.min(newHeight, maxHeight)));
        };

        const handleMouseUp = () => {
            if (isResizing) {
                setIsResizing(false);
                // Forzar invalidación del mapa y redibujo de la tabla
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

    // Redibujar map al abrir o cerrar la tabla
    useEffect(() => {
        // Necesitamos darle tiempo al CSS para animar
        const timer = setTimeout(() => {
            if (window.map) {
                try { window.map.invalidateSize(); } catch (err) { }
            }
        }, 350);
        return () => clearTimeout(timer);
    }, [isOpen]);

    if (!isOpen) return null;

    return (
        <div
            ref={panelRef}
            className={`agro-attribute-table absolute bottom-0 left-0 w-full ${isLightTheme ? 'bg-white border-slate-300' : 'bg-slate-950 border-slate-700'} border-t shadow-[0_-10px_40px_rgba(0,0,0,0.5)] z-[400] flex flex-col transition-transform duration-300 ease-in-out ${isLightTheme ? 'ui-theme-light' : ''}`}
            style={{ height: `${panelHeight}px` }}
        >
            {/* Grabber para resize */}
            <div
                ref={resizerRef}
                onMouseDown={handleMouseDown}
                className={`h-2 w-full ${isLightTheme ? 'bg-slate-100 border-slate-200 hover:bg-slate-200' : 'bg-slate-900 border-slate-800 hover:bg-slate-800'} border-b cursor-row-resize flex justify-center items-center transition-colors`}
                title="Arrastrar para redimensionar tabla"
            >
                <div className={`w-16 h-1 rounded-full ${isLightTheme ? 'bg-slate-300' : 'bg-slate-600'}`}></div>
            </div>

            {/* Toolbar */}
            <div className={`flex items-center justify-between px-4 py-2 ${isLightTheme ? 'bg-slate-50 border-slate-200' : 'bg-slate-900 border-slate-800'} border-b shrink-0`}>
                <div className="flex items-center gap-3">
                    <i className={`bi bi-table ${isLightTheme ? 'text-emerald-600' : 'text-emerald-500'}`}></i>
                    <h3 className={`text-xs font-black uppercase tracking-widest ${isLightTheme ? 'text-slate-800' : 'text-slate-300'}`}>
                        Tabla de Atributos: <span className={isLightTheme ? 'text-emerald-700' : 'text-emerald-400'}>Malla Agrícola</span>
                    </h3>
                    <span className={`text-[10px] ${isLightTheme ? 'bg-slate-200 text-slate-600' : 'bg-slate-800 text-slate-400'} px-2 py-0.5 rounded-full font-bold ml-2`}>
                        {tableData.length} registros
                    </span>
                </div>

                <div className="flex items-center gap-2">
                    <button onClick={handleAddColumn} className={`btn btn-xs ${isLightTheme ? 'btn-outline border-slate-300 text-slate-600 hover:bg-slate-100' : 'btn-outline border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'}`} title="Añadir Columna (Campo)">
                        <i className="bi bi-layout-three-columns"></i> +Campo
                    </button>
                    <button className={`btn btn-xs ${isLightTheme ? 'btn-outline border-slate-300 text-slate-600 hover:bg-slate-100' : 'btn-outline border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'}`} title="Añadir Fila (Registro)">
                        <i className="bi bi-plus-square"></i> +Registro
                    </button>
                    <div className={`w-px h-4 ${isLightTheme ? 'bg-slate-200' : 'bg-slate-700'} mx-1`}></div>
                    <button onClick={onClose} className="btn btn-xs btn-ghost text-slate-400 hover:text-red-400 p-1 min-w-0" title="Cerrar Tabla">
                        <i className="bi bi-x-lg text-sm"></i>
                    </button>
                </div>
            </div>

            {/* Contenedor Tabulator */}
            <div className={`flex-1 w-full relative ${isLightTheme ? 'bg-white' : 'bg-slate-950'} p-2 overflow-hidden`}>
                <div ref={tableRef} className="h-full w-full tabulator-agro-custom"></div>
            </div>

            <style>{`
                .tabulator-agro-custom .tabulator-header { background: #0f172a !important; color: #94a3b8 !important; border-bottom: 2px solid #1e293b !important; font-size: 10px; font-weight: 900; text-transform: uppercase; }
                .tabulator-agro-custom .tabulator-col { background: transparent !important; border-right: 1px solid #1e293b !important; }
                .tabulator-agro-custom .tabulator-row { background: #020617 !important; color: #cbd5e1 !important; border-bottom: 1px solid #0f172a !important; font-size: 11px; }
                .tabulator-agro-custom .tabulator-row:nth-child(even) { background-color: #0c1222 !important; }
                .tabulator-agro-custom .tabulator-row.tabulator-selected { background-color: rgba(16, 185, 129, 0.15) !important; border-bottom: 1px solid #10b981 !important; }
                .tabulator-agro-custom .tabulator-cell { border-right: 1px solid #0f172a !important; padding: 6px 8px !important; }

                /* Light Theme */
                .ui-theme-light .tabulator-agro-custom .tabulator-header { background: #f1f5f9 !important; color: #475569 !important; border-bottom-color: #e2e8f0 !important; }
                .ui-theme-light .tabulator-agro-custom .tabulator-col { border-right-color: #e2e8f0 !important; }
                .ui-theme-light .tabulator-agro-custom .tabulator-row { background: #ffffff !important; color: #1e293b !important; border-bottom-color: #f1f5f9 !important; }
                .ui-theme-light .tabulator-agro-custom .tabulator-row:nth-child(even) { background-color: #f8fafc !important; }
                .ui-theme-light .tabulator-agro-custom .tabulator-row.tabulator-selected { background-color: rgba(16, 185, 129, 0.1) !important; color: #065f46 !important; }
                .ui-theme-light .tabulator-agro-custom .tabulator-cell { border-right: 1px solid #f1f5f9 !important; }
            `}</style>
        </div>
    );
}

window.AgroAttributeTable = AgroAttributeTable;
