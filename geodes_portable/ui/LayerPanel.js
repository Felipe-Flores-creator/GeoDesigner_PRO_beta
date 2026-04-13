/**
 * LayerPanel.js
 * Componente visual avanzado para gestionar capas GIS.
 * Estilo ArcGIS Pro / QGIS para GeoDesigner PRO.
 */
function LayerPanel({ onOpenSymbolEditor, onOpenAttributeTable, isLightTheme }) {
    const [, setUpdate] = React.useState(0);
    const forceUpdate = () => setUpdate(prev => prev + 1);
    const [expandedGroups, setExpandedGroups] = React.useState({ 'Capas Generales': true });
    const [draggedLayerId, setDraggedLayerId] = React.useState(null);

    const toggleGroup = (groupName) => {
        setExpandedGroups(prev => ({ ...prev, [groupName]: !prev[groupName] }));
    };

    const handleDragStart = (e, layerId) => {
        setDraggedLayerId(layerId);
        e.dataTransfer.effectAllowed = "move";
        e.currentTarget.classList.add('opacity-40');
    };

    const handleDragEnd = (e) => {
        setDraggedLayerId(null);
        e.currentTarget.classList.remove('opacity-40');
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
    };

    const handleDrop = (e, targetLayerId) => {
        e.preventDefault();
        if (draggedLayerId && draggedLayerId !== targetLayerId) {
            if (window.layerController && window.layerController.reorderLayer) {
                window.layerController.reorderLayer(draggedLayerId, targetLayerId);
                forceUpdate();
            }
        }
    };

    React.useEffect(() => {
        if (window.layerController) {
            const events = ['layerAdded', 'visibilityChanged', 'layerRemoved', 'layersReordered', 'opacityChanged'];
            events.forEach(evt => window.layerController.on(evt, forceUpdate));
            const interval = setInterval(forceUpdate, 2000);
            return () => {
                events.forEach(evt => window.layerController.off(evt, forceUpdate));
                clearInterval(interval);
            };
        }
    }, []);

    const layers = window.layerController?.layers || [];
    const groupedLayers = layers.reduce((acc, layer) => {
        const groupName = layer.group || 'Capas Generales';
        if (!acc[groupName]) acc[groupName] = [];
        acc[groupName].push(layer);
        return acc;
    }, {});

    const groupNames = Object.keys(groupedLayers);

    const textColor = isLightTheme ? 'text-slate-800' : 'text-slate-100';
    const subTextColor = isLightTheme ? 'text-slate-500' : 'text-slate-400';
    const panelBg = isLightTheme ? 'bg-white' : 'bg-slate-950/40';
    const headerBg = isLightTheme ? 'bg-slate-50 border-slate-200' : 'bg-[#0f172a]/95 border-slate-800/80';
    const contentBg = isLightTheme ? 'bg-white' : 'bg-transparent';
    const itemBg = isLightTheme ? 'bg-slate-50' : 'bg-slate-900/40';
    const itemBorder = isLightTheme ? 'border-slate-200' : 'border-slate-800';

    return (
        <div className={`layer-panel-container flex flex-col w-full max-h-[600px] overflow-hidden ${panelBg} rounded-2xl border ${isLightTheme ? 'border-slate-200' : 'border-slate-800/50'} shadow-2xl backdrop-blur-xl`}>

            {/* Header del Panel */}
            <div className={`flex flex-col p-5 ${headerBg} border-b backdrop-blur-md sticky top-0 z-20`}>
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 shadow-inner group transition-all">
                            <i className="bi bi-stack text-blue-500 text-lg group-hover:scale-110 transition-transform"></i>
                            <div className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-blue-500 rounded-full animate-pulse shadow-[0_0_12px_rgba(59,130,246,0.8)]"></div>
                        </div>
                        <div>
                            <h3 className={`text-[11px] font-black uppercase tracking-[0.25em] ${textColor}`}>
                                Tabla de Contenidos
                            </h3>
                            <p className={`text-[9px] font-bold ${subTextColor} uppercase tracking-widest mt-0.5 opacity-80`}>Capas Geoespaciales</p>
                        </div>
                    </div>
                </div>
            </div>

            <div className={`flex flex-col gap-4 p-5 overflow-y-auto custom-scrollbar flex-1 ${contentBg}`}>
                {layers.length === 0 && (
                    <div className="flex flex-col items-center justify-center py-24 px-6 border-2 border-dashed border-slate-800/20 rounded-3xl animate-in fade-in zoom-in-95 duration-700">
                        <div className="w-16 h-16 bg-slate-900/30 rounded-full flex items-center justify-center mb-5">
                            <i className="bi bi-layers text-4xl text-slate-700"></i>
                        </div>
                        <p className="text-[11px] text-slate-500 font-black uppercase tracking-[0.2em] text-center">No se detectan capas activas</p>
                    </div>
                )}

                {groupNames.map(groupName => {
                    const groupLayers = groupedLayers[groupName];
                    const isExpanded = expandedGroups[groupName] !== false;

                    return (
                        <div key={groupName} className={`flex flex-col transition-all duration-500 ${isExpanded ? (isLightTheme ? 'bg-slate-100/30' : 'bg-slate-900/20') : 'bg-transparent'} rounded-2xl border ${isLightTheme ? 'border-slate-200/60' : 'border-slate-800/40'} overflow-hidden shadow-sm`}>
                            <button
                                onClick={() => toggleGroup(groupName)}
                                className={`w-full flex items-center justify-between px-4 py-3.5 ${isLightTheme ? 'bg-white hover:bg-slate-50' : 'bg-slate-950/30 hover:bg-slate-900/40'} transition-colors border-b ${isLightTheme ? 'border-slate-100' : 'border-slate-800/30'}`}
                            >
                                <div className="flex items-center gap-3">
                                    <div className={`w-5 h-5 rounded-md flex items-center justify-center ${isExpanded ? 'bg-blue-500 text-white' : 'bg-slate-800/30 text-slate-500'}`}>
                                        <i className={`text-[10px] bi bi-chevron-down ${isExpanded ? 'rotate-0' : '-rotate-90'} transition-transform duration-300`}></i>
                                    </div>
                                    <span className={`text-[10px] font-black uppercase tracking-[0.18em] ${isExpanded ? (isLightTheme ? 'text-blue-600' : 'text-blue-400') : textColor}`}>{groupName}</span>
                                </div>
                                <span className={`text-[9px] px-2.5 py-0.5 rounded-full ${isLightTheme ? 'bg-slate-200 text-slate-600' : 'bg-slate-800 text-slate-400'} font-black`}>{groupLayers.length}</span>
                            </button>

                            <div className={`flex flex-col ${isExpanded ? 'p-3 opacity-100' : 'max-h-0 p-0 opacity-0 overflow-hidden'}`}>
                                <div className="flex flex-col gap-2">
                                    {groupLayers.map(layer => (
                                        <div
                                            key={layer.id}
                                            draggable="true"
                                            onDragStart={(e) => handleDragStart(e, layer.id)}
                                            onDragEnd={handleDragEnd}
                                            onDragOver={handleDragOver}
                                            onDrop={(e) => handleDrop(e, layer.id)}
                                            className={`group flex flex-col p-2 rounded-xl border transition-all duration-300 ${layer.visible ? `${itemBg} ${itemBorder} shadow-lg shadow-black/10` : 'bg-transparent border-transparent opacity-40 hover:opacity-100'}`}
                                        >
                                            <div className="flex items-center justify-between gap-3">
                                                <div className="flex items-center gap-3 flex-1 min-w-0">
                                                    <button
                                                        onClick={() => {
                                                            if (window.layerController) window.layerController.toggleVisibility(layer.id);
                                                            forceUpdate();
                                                        }}
                                                        className={`w-7 h-7 flex shrink-0 items-center justify-center rounded-lg border transition-all ${layer.visible ? 'bg-blue-600 text-white border-blue-500 shadow-md shadow-blue-500/20' : (isLightTheme ? 'bg-slate-100 text-slate-400 border-slate-200' : 'bg-slate-950 text-slate-600 border-slate-800')}`}
                                                    >
                                                        <i className={`bi text-[12px] ${layer.visible ? 'bi-eye-fill' : 'bi-eye-slash-fill'}`}></i>
                                                    </button>

                                                    <div
                                                        className="relative w-5 h-5 shrink-0 rounded-lg border border-white/20 shadow-md group-hover:scale-110 transition-transform"
                                                        style={{ backgroundColor: layer.color || '#38bdf8' }}
                                                    >
                                                        <div className="absolute inset-0 bg-gradient-to-tr from-black/20 to-transparent"></div>
                                                    </div>

                                                    <div className="flex flex-col truncate">
                                                        <span className={`text-[10.5px] font-bold ${textColor} truncate max-w-[140px]`} title={layer.name}>{layer.name}</span>
                                                        <span className={`text-[7px] font-black uppercase ${subTextColor} tracking-widest`}>{layer.geometryType || 'Capa'}</span>
                                                    </div>
                                                </div>

                                                <div className="flex gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-all duration-300 translate-x-2 group-hover:translate-x-0">
                                                    <button
                                                        onClick={() => onOpenAttributeTable && onOpenAttributeTable(layer.id)}
                                                        className={`w-6 h-6 rounded-lg ${isLightTheme ? 'bg-white border-slate-200' : 'bg-slate-950 border-slate-800'} text-slate-500 hover:text-white hover:bg-emerald-600 border flex items-center justify-center transition-all`}
                                                        title="Tabla de Atributos"
                                                    >
                                                        <i className="bi bi-table text-[10px]"></i>
                                                    </button>

                                                    <button
                                                        onClick={() => onOpenSymbolEditor(layer.id)}
                                                        className={`w-6 h-6 rounded-lg ${isLightTheme ? 'bg-white border-slate-200' : 'bg-slate-950 border-slate-800'} text-slate-500 hover:text-white hover:bg-blue-600 border flex items-center justify-center transition-all`}
                                                        title="Simbología"
                                                    >
                                                        <i className="bi bi-palette-fill text-[10px]"></i>
                                                    </button>

                                                    <button
                                                        onClick={() => window.layerController?.zoomToLayer(layer.id)}
                                                        className={`w-6 h-6 rounded-lg ${isLightTheme ? 'bg-white border-slate-200' : 'bg-slate-950 border-slate-800'} text-slate-500 hover:text-white hover:bg-indigo-600 border flex items-center justify-center transition-all`}
                                                        title="Zoom a la Capa"
                                                    >
                                                        <i className="bi bi-fullscreen text-[10px]"></i>
                                                    </button>
                                                    <button
                                                        onClick={() => { if (confirm('¿Eliminar capa?')) window.layerController?.removeLayer(layer.id); forceUpdate(); }}
                                                        className={`w-6 h-6 rounded-lg ${isLightTheme ? 'bg-white border-slate-200' : 'bg-slate-950 border-slate-800'} text-slate-500 hover:text-white hover:bg-red-600 border flex items-center justify-center transition-all`}
                                                        title="Eliminar"
                                                    >
                                                        <i className="bi bi-trash3-fill text-[10px]"></i>
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            <div className={`p-4 ${isLightTheme ? 'bg-slate-50' : 'bg-slate-900/60'} border-t ${isLightTheme ? 'border-slate-200' : 'border-slate-800/80'} text-center`}>
                <p className={`text-[8px] ${subTextColor} font-black uppercase tracking-[0.4em]`}>GeoDesigner Engine v12.5</p>
            </div>
        </div>
    );
}
