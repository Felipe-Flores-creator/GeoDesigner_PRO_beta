/**
 * REPORT BUILDER & GENERATOR
 * Advanced UI for automatic report generation
 */

(function () {
    const { useState, useEffect, useRef } = React;

    const ReportBuilderSidebar = ({ isOpen, onToggle, isLightTheme, onTogglePreview, isReportPreviewOpen, layout = 'sidebar' }) => {
        const bgMain = isLightTheme 
            ? 'bg-gradient-to-b from-slate-50 via-slate-200 to-white text-slate-800 border-l border-white/50' 
            : 'bg-gradient-to-br from-[#1e293b] via-[#0f172a] to-[#020617] text-slate-200 border-l border-white/10 shadow-[0_0_50px_rgba(0,0,0,0.8)]';
        
        const bgPane = isLightTheme 
            ? 'bg-gradient-to-br from-slate-100 to-white border-white' 
            : 'bg-slate-950/40 border-white/5 shadow-[inset_0_2px_10px_rgba(0,0,0,0.4)]';
            
        const borderC = isLightTheme ? 'border-slate-300' : 'border-slate-800/80';
        const inputBg = isLightTheme ? 'bg-white border-slate-300' : 'bg-slate-950/60 border-white/10 focus:border-indigo-500/50';
        const textMute = 'text-slate-500';

        const [config, setConfig] = useState({
            title: 'Informe Técnico Geoespacial',
            author: 'Analista SIG',
            date: new Date().toISOString().split('T')[0],
            template: 'professional',
            format: 'pdf',
            font: 'Inter',
            themeColor: '#4f46e5',
            includeMap: true,
            includeLegend: true,
            includeScale: true,
            includeStats: true,
            selectedLayer: 'all',
            blocks: [
                { id: 1, type: 'text', content: 'Introducción del análisis...' },
                { id: 2, type: 'map', content: 'Vista Principal del Mapa' },
                { id: 3, type: 'stats', content: 'Estadísticas Generales' }
            ]
        });

        const updateConfig = (key, value) => {
            setConfig(prev => ({ ...prev, [key]: value }));
            window.dispatchEvent(new CustomEvent('reportConfigChanged', { detail: { [key]: value } }));
        };

        const generateReport = async () => {
            try {
                const btn = document.getElementById('btn-generate-report');
                if (btn) btn.innerHTML = '<i class="bi bi-hourglass-split animate-spin text-indigo-400"></i> Procesando...';
                await new Promise(r => setTimeout(r, 1000));
                if (btn) btn.innerHTML = '<i class="bi bi-check2-circle text-green-400"></i> Generado';
                setTimeout(() => { if (btn) btn.innerHTML = '<i class="bi bi-lightning-fill mr-2"></i> Generar Reporte Final'; }, 2000);
            } catch (err) {
                console.error("Report generation failed", err);
            }
        };

        const renderRibbon = () => (
            <div className={`flex items-stretch gap-6 h-[220px] p-4 ${isOpen ? '' : 'hidden'}`}>
                <div className="flex flex-col border-r border-slate-800/50 pr-6 shrink-0 min-w-[200px]">
                    <div className="flex-1 space-y-2">
                        <div className="space-y-1">
                            <label className={`text-[8px] font-black uppercase tracking-widest ${textMute}`}>Título</label>
                            <input value={config.title} onChange={e => updateConfig('title', e.target.value)} className={`w-full h-8 px-2 rounded-lg text-[10px] outline-none metallic-input ${inputBg}`} />
                        </div>
                        <div className="space-y-1">
                            <label className={`text-[8px] font-black uppercase tracking-widest ${textMute}`}>Autor</label>
                            <input value={config.author} onChange={e => updateConfig('author', e.target.value)} className={`w-full h-8 px-2 rounded-lg text-[10px] outline-none metallic-input ${inputBg}`} />
                        </div>
                    </div>
                    <div className="mt-2 text-[8px] font-black text-slate-600 uppercase tracking-widest text-center">Configuración</div>
                </div>

                <div className="flex flex-col border-r border-slate-800/50 pr-6 shrink-0 min-w-[160px]">
                    <div className="flex-1 space-y-2">
                        <div className="space-y-1">
                            <label className={`text-[8px] font-black uppercase tracking-widest ${textMute}`}>Plantilla</label>
                            <select value={config.template} onChange={e => updateConfig('template', e.target.value)} className={`w-full h-8 px-2 rounded-lg text-[10px] outline-none ${inputBg}`}>
                                <option value="professional">Profesional</option>
                                <option value="modern">Moderno</option>
                                <option value="minimalist">Minimalista</option>
                            </select>
                        </div>
                        <div className="grid grid-cols-2 gap-2 mt-2">
                             <label className="flex items-center gap-1 cursor-pointer">
                                 <input type="checkbox" checked={config.includeMap} onChange={e => updateConfig('includeMap', e.target.checked)} className="checkbox checkbox-xs" />
                                 <span className="text-[8px] text-slate-500 font-bold uppercase">Mapa</span>
                             </label>
                             <label className="flex items-center gap-1 cursor-pointer">
                                 <input type="checkbox" checked={config.includeStats} onChange={e => updateConfig('includeStats', e.target.checked)} className="checkbox checkbox-xs" />
                                 <span className="text-[8px] text-slate-500 font-bold uppercase">Stats</span>
                             </label>
                        </div>
                    </div>
                    <div className="mt-2 text-[8px] font-black text-slate-600 uppercase tracking-widest text-center">Diseño</div>
                </div>

                <div className="flex flex-col shrink-0 min-w-[160px]">
                    <div className="flex-1 flex flex-col justify-center gap-2">
                        <button onClick={onTogglePreview} className={`btn btn-xs h-9 gap-2 ${isReportPreviewOpen ? 'bg-indigo-600 text-white' : 'btn-outline border-indigo-500/50 text-indigo-400'}`}>
                            <i className={`bi bi-eye${isReportPreviewOpen ? '-slash' : ''}`}></i>
                            {isReportPreviewOpen ? 'Ocultar Vista' : 'Ver Reporte'}
                        </button>
                        <button id="btn-generate-report" onClick={generateReport} className="btn btn-xs h-9 gap-2 bg-gradient-to-r from-indigo-700 to-blue-700 text-white border-none shadow-lg">
                            <i className="bi bi-file-earmark-pdf"></i>
                            Exportar PDF
                        </button>
                    </div>
                    <div className="mt-2 text-[8px] font-black text-slate-600 uppercase tracking-widest text-center">Generación</div>
                </div>
            </div>
        );

        return (
            <>
                <style>{`
                    .metallic-input { box-shadow: inset 0 2px 4px rgba(0,0,0,0.3); }
                    .shiny-header {
                        background: linear-gradient(to right, rgba(255,255,255,0) 0%, rgba(255,255,255,0.05) 50%, rgba(255,255,255,0) 100%);
                        background-size: 200% 100%;
                        animation: shine 4s infinite linear;
                    }
                    @keyframes shine { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
                `}</style>
                
                {layout === 'ribbon' ? renderRibbon() : (
                    <div className={`fixed top-0 right-0 h-screen w-[340px] z-[95] flex flex-col ${bgMain} overflow-hidden shadow-[0_0_100px_rgba(0,0,0,0.8)] transition-transform duration-500 ease-in-out ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}>
                        <div className={`relative flex justify-between items-center p-5 border-b ${borderC} bg-gradient-to-r ${isLightTheme ? 'from-slate-300 via-slate-100 to-slate-200' : 'from-slate-900 via-slate-800 to-slate-900 overflow-hidden'}`}>
                            <div className="absolute inset-0 shiny-header pointer-events-none"></div>
                            <div className="flex items-center gap-4 z-10">
                                <div className="w-12 h-12 bg-gradient-to-tr from-indigo-700 to-blue-900 rounded-xl flex items-center justify-center shadow-[0_0_20px_rgba(79,70,229,0.4)] border border-white/20 rotate-3">
                                    <i className="bi bi-file-earmark-richtext text-2xl text-white"></i>
                                </div>
                                <div>
                                    <h2 className="font-black text-[11px] uppercase tracking-[0.4em] text-indigo-400">Gen-Auto v1.2</h2>
                                    <h3 className={`font-black text-xl tracking-tighter leading-none ${isLightTheme ? 'text-slate-900' : 'text-white'}`}>Informes Pro</h3>
                                </div>
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-6">
                            <div className={`p-4 rounded-2xl border ${borderC} ${bgPane} space-y-4`}>
                                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-400 flex items-center gap-2"><i className="bi bi-gear-fill"></i> Configuración Técnica</h4>
                                <div className="space-y-1.5">
                                    <label className={`text-[9px] font-black uppercase tracking-widest ${textMute}`}>Título del Reporte</label>
                                    <input value={config.title} onChange={e => updateConfig('title', e.target.value)} className={`w-full h-8 px-3 rounded-lg text-xs outline-none metallic-input ${inputBg}`} />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <label className={`text-[9px] font-black uppercase tracking-widest ${textMute}`}>Autor Responsable</label>
                                        <input value={config.author} onChange={e => updateConfig('author', e.target.value)} className={`w-full h-8 px-3 rounded-lg text-xs outline-none metallic-input ${inputBg}`} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className={`text-[9px] font-black uppercase tracking-widest ${textMute}`}>Fecha Emisión</label>
                                        <input type="date" value={config.date} onChange={e => updateConfig('date', e.target.value)} className={`w-full h-8 px-3 rounded-lg text-xs outline-none metallic-input ${inputBg}`} />
                                    </div>
                                </div>
                            </div>

                            <div className={`p-4 rounded-2xl border ${borderC} ${bgPane} space-y-4`}>
                                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-400 flex items-center gap-2"><i className="bi bi-palette-fill"></i> Motor de Estilos</h4>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <label className={`text-[9px] font-black uppercase tracking-widest ${textMute}`}>Plantilla</label>
                                        <select value={config.template} onChange={e => updateConfig('template', e.target.value)} className={`w-full h-8 px-2 rounded-lg text-[10px] outline-none metallic-input ${inputBg}`}>
                                            <option value="professional">Profesional</option>
                                            <option value="academic">Académica</option>
                                            <option value="modern">Bloques</option>
                                        </select>
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className={`text-[9px] font-black uppercase tracking-widest ${textMute}`}>Tipografía</label>
                                        <select value={config.font} onChange={e => updateConfig('font', e.target.value)} className={`w-full h-8 px-2 rounded-lg text-[10px] outline-none metallic-input ${inputBg}`}>
                                            <option value="Inter">Inter UI</option>
                                            <option value="Arial">Sans Standard</option>
                                            <option value="Times New Roman">Serif Classic</option>
                                        </select>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className={`p-6 border-t ${borderC} flex flex-col gap-4 ${isLightTheme ? 'bg-slate-100' : 'bg-slate-950'}`}>
                            <button onClick={onTogglePreview} className={`w-full btn btn-sm h-10 rounded-xl transition-all duration-300 ${isReportPreviewOpen ? 'bg-slate-800 text-white' : 'btn-outline border-indigo-500/50 text-indigo-400'} text-[10px] font-black uppercase tracking-[0.2em]`}>
                                <i className={`bi ${isReportPreviewOpen ? 'bi-eye-slash-fill' : 'bi-eye-fill'} mr-2`}></i> {isReportPreviewOpen ? 'Ocultar Previsualización' : 'Ejecutar Preview'}
                            </button>
                            <button id="btn-generate-report" onClick={generateReport} className={`w-full h-11 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 text-white text-[11px] font-black uppercase tracking-[0.25em] shadow-lg`}>
                                <i className="bi bi-lightning-fill mr-2"></i> Generar Reporte Final
                            </button>
                        </div>
                    </div>
                )}
            </>
        );
    };

    const ReportPreviewPanel = ({ isLightTheme, isOpen, mapInstance }) => {
        const [reportData, setReportData] = useState({
            title: 'Informe Técnico Geoespacial',
            author: 'Analista SIG',
            date: new Date().toISOString().split('T')[0],
            themeColor: '#4f46e5',
            font: 'Inter',
            stats: {
                features: 42,
                area: '125.4 km²',
                perimeter: '45.2 km'
            }
        });

        useEffect(() => {
            const handleUpdate = (e) => {
                setReportData(prev => ({ ...prev, ...e.detail }));
            };
            window.addEventListener('reportConfigChanged', handleUpdate);
            return () => window.removeEventListener('reportConfigChanged', handleUpdate);
        }, []);

        useEffect(() => {
            if (mapInstance) {
                setTimeout(() => mapInstance.invalidateSize(), 150);
                setTimeout(() => mapInstance.invalidateSize(), 500);
            }
        }, [isOpen, mapInstance]);

        const [panelHeight, setPanelHeight] = React.useState(80);

        const startResize = (e) => {
            e.preventDefault();
            const startY = e.clientY;
            const startH = panelHeight;
            const onMove = (ev) => {
                const delta = startY - ev.clientY;
                const newH = Math.min(95, Math.max(50, startH + (delta / window.innerHeight) * 100));
                setPanelHeight(newH);
            };
            const onUp = () => {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
            };
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
        };

        return isOpen ? (
            <div
                className={`relative w-full shrink-0 z-[40] shadow-[0_-10px_40px_rgba(0,0,0,0.25)] flex flex-col transition-[height] duration-300 ease-in-out border-t ${isLightTheme ? 'border-slate-300' : 'border-slate-800'}`}
                style={{ height: `${panelHeight}vh` }}
            >
                <div onMouseDown={startResize} className={`w-full h-2 flex items-center justify-center cursor-ns-resize group flex-shrink-0 ${isLightTheme ? 'bg-slate-200 hover:bg-slate-300' : 'bg-slate-800 hover:bg-slate-700'}`}>
                    <div className={`w-10 h-0.5 rounded-full ${isLightTheme ? 'bg-slate-400' : 'bg-slate-600'} group-hover:bg-indigo-500 transition-colors`}></div>
                </div>

                <div className={`relative flex justify-between items-center px-6 py-3 flex-shrink-0 ${isLightTheme ? 'bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200 text-slate-800 border-b border-slate-300' : 'bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 border-b border-white/5 text-white'}`}>
                    <div className="absolute inset-0 shiny-header pointer-events-none opacity-50"></div>
                    <div className="flex items-center gap-3 z-10">
                        <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shadow-[0_0_10px_rgba(79,70,229,0.3)]">
                            <i className="bi bi-file-earmark-ruled text-white text-sm"></i>
                        </div>
                        <span className="text-[10px] font-black uppercase tracking-[0.3em]">Vista Previa del Informe — Engine v1.2</span>
                    </div>
                </div>

                <div className={`flex-1 overflow-y-auto p-8 custom-scrollbar flex justify-center ${isLightTheme ? 'bg-slate-300' : 'bg-[#0f172a]'}`}>
                    <div id="report-document-preview" className="bg-white text-slate-900 shadow-2xl p-12 w-[210mm] min-h-[297mm] mb-16 relative flex flex-col border border-slate-200" style={{ fontFamily: reportData.font }}>
                        <div className="border-b-[4px] pb-6 mb-8" style={{ borderBottomColor: reportData.themeColor }}>
                            <div className="flex justify-between items-start">
                                <div>
                                    <h1 className="text-4xl font-black tracking-tight" style={{ color: reportData.themeColor }}>{reportData.title}</h1>
                                    <p className="text-sm font-bold text-slate-500 mt-2 uppercase tracking-widest">GeoDesigner PRO 12.5 Auto-Report System</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-sm font-bold">{reportData.date}</p>
                                    <p className="text-sm text-slate-500 mt-1">Autor: {reportData.author}</p>
                                </div>
                            </div>
                        </div>

                        <div className="mb-8 p-4 bg-slate-50 border-l-4 rounded" style={{ borderLeftColor: reportData.themeColor }}>
                            <h3 className="text-sm font-black uppercase tracking-wider mb-2">Resumen Ejecutivo</h3>
                            <p className="text-sm text-slate-700 leading-relaxed">
                                El presente informe contiene el análisis espacial automatizado generado a partir de las capas seleccionadas.
                            </p>
                        </div>

                        <div className="mb-8 flex-1">
                            <h3 className="text-sm font-black uppercase tracking-wider mb-3">Tabla de Resultados (Resumen)</h3>
                            <table className="w-full text-sm text-left border border-slate-200">
                                <thead className="text-xs uppercase bg-slate-50 text-slate-700">
                                    <tr>
                                        <th className="px-4 py-3 border-b border-r">Atributo</th>
                                        <th className="px-4 py-3 border-b">Valor Cuantitativo</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr className="border-b">
                                        <td className="px-4 py-3 border-r font-medium">Zona A</td>
                                        <td className="px-4 py-3">12.44 Ha</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>

                        <div className="mt-auto pt-6 border-t border-slate-200 flex justify-between text-xs text-slate-500">
                            <p>Generado con GeoDesigner PRO 12.5 Core Engine</p>
                            <p>Página 1 de 1</p>
                        </div>
                    </div>
                </div>
            </div>
        ) : null;
    };

    window.ReportBuilderSidebar = ReportBuilderSidebar;
    window.ReportPreviewPanel = ReportPreviewPanel;
})();
