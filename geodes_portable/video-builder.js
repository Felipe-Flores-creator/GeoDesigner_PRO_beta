// ========================================================================
// VIDEO BUILDER SIDEBAR (Constructor de Video de Imágenes Satelitales)
// ========================================================================
(function () {
    const { useState, useEffect, useRef, useMemo } = React;

    // --------------------------------------------------------------------
    // Video Builder Sidebar Component
    // --------------------------------------------------------------------
    window.VideoBuilderSidebar = React.memo(function VideoBuilderSidebar(props) {
        const {
            isOpen,
            onToggleOpen,
            rasterLayers,
            activeRasterLayerId,
            onLayerSelect,
            isLightTheme = false,
            layout = 'sidebar'
        } = props;

        // State for video timeline
        const [timelineFrames, setTimelineFrames] = useState([]);
        const [isPlaying, setIsPlaying] = useState(false);
        const [currentFrameIndex, setCurrentFrameIndex] = useState(0);
        const [playbackSpeed, setPlaybackSpeed] = useState(1000); // ms per frame
        const [isExporting, setIsExporting] = useState(false);
        const [exportProgress, setExportProgress] = useState(0);

        const playIntervalRef = useRef(null);

        // Get available images from raster layers
        const availableImages = useMemo(() => {
            if (!rasterLayers || rasterLayers.length === 0) return [];

            return rasterLayers
                .filter(layer => layer.type === 'geotiff' && layer.name)
                .map(layer => ({
                    id: layer.id,
                    name: layer.name,
                    date: layer.name.match(/\d{4}[-_]?\d{2}[-_]?\d{2}/)?.[0] || layer.createdAt || layer.updatedAt || 'Sin fecha',
                    thumbnail: layer.previewImageUrl || null,
                    bounds: layer.bounds,
                    georaster: layer.georaster,
                    colormap: layer.colormap,
                    opacity: layer.opacity
                }))
                .sort((a, b) => {
                    const dateA = new Date(a.date.replace(/_/g, '-'));
                    const dateB = new Date(b.date.replace(/_/g, '-'));
                    return dateA - dateB;
                });
        }, [rasterLayers]);

        // Add all project TIFFs to timeline
        const addAllToTimeline = () => {
            setTimelineFrames(availableImages);
        };

        // Add image to timeline
        const addToTimeline = (image) => {
            if (!timelineFrames.find(f => f.id === image.id)) {
                setTimelineFrames(prev => [...prev, image]);
            }
        };

        // Remove image from timeline
        const removeFromTimeline = (imageId) => {
            setTimelineFrames(prev => prev.filter(f => f.id !== imageId));
        };

        // Clear timeline
        const clearTimeline = () => {
            setTimelineFrames([]);
            setCurrentFrameIndex(0);
            setIsPlaying(false);
        };

        // Move frame up/down in timeline
        const moveFrame = (imageId, direction) => {
            setTimelineFrames(prev => {
                const index = prev.findIndex(f => f.id === imageId);
                if (index === -1) return prev;

                const newIndex = index + direction;
                if (newIndex < 0 || newIndex >= prev.length) return prev;

                const newFrames = [...prev];
                [newFrames[index], newFrames[newIndex]] = [newFrames[newIndex], newFrames[index]];
                return newFrames;
            });
        };

        // Play/Pause video
        const togglePlayback = () => {
            if (timelineFrames.length === 0) return;

            if (isPlaying) {
                setIsPlaying(false);
                if (playIntervalRef.current) {
                    clearInterval(playIntervalRef.current);
                    playIntervalRef.current = null;
                }
            } else {
                setIsPlaying(true);
                playIntervalRef.current = setInterval(() => {
                    setCurrentFrameIndex(prev => {
                        const next = prev + 1;
                        if (next >= timelineFrames.length) {
                            return 0; // Loop
                        }
                        return next;
                    });
                }, playbackSpeed);
            }
        };

        // Go to specific frame
        const goToFrame = (index) => {
            if (index >= 0 && index < timelineFrames.length) {
                setCurrentFrameIndex(index);
                if (onLayerSelect) {
                    onLayerSelect(timelineFrames[index].id);
                }
            }
        };

        // Export Functionality
        const exportMP4 = async () => {
            if (timelineFrames.length < 2) {
                alert("Agregue al menos 2 imágenes para construir un video.");
                return;
            }

            setIsExporting(true);
            setExportProgress(0);

            try {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                canvas.width = 1280;
                canvas.height = 720;

                const stream = canvas.captureStream(30);
                const mediaRecorder = new MediaRecorder(stream, {
                    mimeType: 'video/webm;codecs=vp9',
                    bitsPerSecond: 5000000
                });

                const chunks = [];
                mediaRecorder.ondataavailable = (e) => chunks.push(e.data);
                mediaRecorder.onstop = () => {
                    const blob = new Blob(chunks, { type: 'video/webm' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `geodes_video_${Date.now()}.webm`;
                    a.click();
                    URL.revokeObjectURL(url);
                    setIsExporting(false);
                    setExportProgress(100);
                };

                mediaRecorder.start();

                for (let i = 0; i < timelineFrames.length; i++) {
                    const frame = timelineFrames[i];
                    setExportProgress(Math.round(((i + 1) / timelineFrames.length) * 100));

                    ctx.fillStyle = '#020617';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);

                    if (frame.thumbnail) {
                        try {
                            const img = await new Promise((resolve, reject) => {
                                const img = new Image();
                                img.crossOrigin = "anonymous";
                                img.onload = () => resolve(img);
                                img.onerror = reject;
                                img.src = frame.thumbnail;
                            });
                            const scale = Math.min(canvas.width / img.width, canvas.height / img.height);
                            const x = (canvas.width / 2) - (img.width / 2) * scale;
                            const y = (canvas.height / 2) - (img.height / 2) * scale;
                            ctx.drawImage(img, x, y, img.width * scale, img.height * scale);
                        } catch (e) {
                            console.warn("Could not load thumb for frame", i, e);
                        }
                    }

                    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
                    ctx.fillRect(20, 20, 300, 60);
                    ctx.font = 'bold 24px Inter, sans-serif';
                    ctx.fillStyle = '#38bdf8';
                    ctx.fillText(frame.date, 40, 58);

                    ctx.font = '12px Inter, sans-serif';
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
                    ctx.fillText('GeoDesigner PRO 12.5 | Video Construction', canvas.width - 280, canvas.height - 20);

                    await new Promise(r => setTimeout(r, playbackSpeed));
                }

                mediaRecorder.stop();
            } catch (err) {
                console.error("Export Error:", err);
                alert("Error: " + err.message);
                setIsExporting(false);
            }
        };

        useEffect(() => {
            return () => { if (playIntervalRef.current) clearInterval(playIntervalRef.current); };
        }, []);

        return (
            <>

                {/* Right Sidebar */}
                <div className={`video-builder-sidebar ${isOpen ? 'open' : ''} ${isLightTheme ? 'ui-theme-light' : ''}`}>
                    {/* Header */}
                    <div className="vbs-header">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-cyan-500/20 rounded-xl flex items-center justify-center border border-cyan-500/40">
                                <i className="bi bi-film text-cyan-400 text-xl"></i>
                            </div>
                            <div>
                                <h3 className={`text-[10px] font-black uppercase tracking-[0.3em] ${isLightTheme ? 'text-cyan-700' : 'text-white'}`}>Video Lab</h3>
                                <p className={`text-lg font-black tracking-tight leading-tight ${isLightTheme ? 'text-slate-900' : 'text-white'}`}>Constructor</p>
                            </div>
                        </div>
                        <button onClick={onToggleOpen} className={`btn btn-ghost btn-xs ${isLightTheme ? 'text-slate-400' : 'text-gray-400'} hover:text-cyan-500`}>
                            <i className="bi bi-x-large"></i>
                        </button>
                    </div>

                    <div className="vbs-content custom-scrollbar">
                        {/* Playback Preview Area (Horizontal Strip) */}
                        <div className="vbs-preview-belt">
                            <h4 className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-3 px-1">Secuencia Visual</h4>
                            <div className={`vbs-strip-container custom-scrollbar-h ${isLightTheme ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'}`}>
                                {timelineFrames.length === 0 ? (
                                    <div className={`vbs-strip-empty ${isLightTheme ? 'text-slate-300' : 'text-slate-700'}`}>Agregue imágenes para ver la secuencia</div>
                                ) : (
                                    <div className="vbs-strip">
                                        {timelineFrames.map((frame, index) => (
                                            <div
                                                key={`strip-${frame.id}`}
                                                className={`vbs-strip-item ${index === currentFrameIndex ? 'active' : ''}`}
                                                onClick={() => goToFrame(index)}
                                            >
                                                <div className={`vbs-strip-thumb ${isLightTheme ? 'bg-white' : 'bg-slate-950'}`}>
                                                    {frame.thumbnail ? <img src={frame.thumbnail} alt="" /> : <i className="bi bi-satellite"></i>}
                                                </div>
                                                <div className={`vbs-strip-label ${isLightTheme ? 'text-slate-400' : 'text-slate-600'}`}>{frame.date}</div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Control de Exportación */}
                        <div className={`card-vbs ${isLightTheme ? 'bg-cyan-50 border-cyan-100' : 'bg-cyan-500/5 border-cyan-500/20'}`}>
                            <div className="flex justify-between items-center mb-3">
                                <h4 className={`text-[9px] font-black uppercase tracking-widest ${isLightTheme ? 'text-cyan-600' : 'text-cyan-400'}`}>Controles</h4>
                                <button className="text-[8px] text-red-500 font-bold uppercase hover:underline" onClick={clearTimeline}>Borrar Todo</button>
                            </div>

                            <div className="space-y-3">
                                <button
                                    className={`btn btn-xs w-full font-black text-[9px] ${isExporting ? 'btn-disabled' : 'btn-primary bg-cyan-600 border-none'}`}
                                    onClick={exportMP4}
                                    disabled={timelineFrames.length < 2 || isExporting}
                                >
                                    {isExporting ? (
                                        <><span className="loading loading-spinner loading-xs"></span> {exportProgress}%</>
                                    ) : (
                                        <><i className="bi bi-download mr-1"></i> DESCARGAR MP4/WEBM</>
                                    )}
                                </button>

                                <div className="grid grid-cols-2 gap-2">
                                    <div className={`flex items-center gap-2 ${isLightTheme ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'} p-2 rounded-lg border`}>
                                        <i className="bi bi-speedometer2 text-cyan-400 text-xs"></i>
                                        <input
                                            type="range" min="100" max="2000" step="100"
                                            value={playbackSpeed}
                                            onChange={e => setPlaybackSpeed(Number(e.target.value))}
                                            className="range range-xs range-primary flex-1"
                                        />
                                    </div>
                                    <button
                                        className={`btn btn-xs ${isPlaying ? 'btn-warning' : (isLightTheme ? 'btn-info bg-cyan-500' : 'btn-info bg-cyan-500')} border-none text-[9px] font-black text-white`}
                                        onClick={togglePlayback}
                                    >
                                        <i className={`bi bi-${isPlaying ? 'pause' : 'play'}-fill mr-1`}></i>
                                        {isPlaying ? 'PAUSAR' : 'REPRODUCIR'}
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Imágenes Disponibles en el Proyecto */}
                        <div className="vbs-section">
                            <div className="flex justify-between items-center mb-4 px-1">
                                <h4 className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Imágenes del Proyecto</h4>
                                <button
                                    className="text-[8px] text-cyan-400 font-black uppercase hover:underline"
                                    onClick={addAllToTimeline}
                                >
                                    Agregar Todas
                                </button>
                            </div>

                            <div className="vbs-available-list space-y-2">
                                {availableImages.length === 0 ? (
                                    <div className={`text-[9px] ${isLightTheme ? 'text-slate-300' : 'text-slate-600'} text-center py-4`}>No hay imágenes TIFF cargadas</div>
                                ) : (
                                    availableImages.map(img => {
                                        const isInTimeline = timelineFrames.some(f => f.id === img.id);
                                        return (
                                            <div key={`avail-${img.id}`} className={`vbs-avail-item ${isLightTheme ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/60 border-slate-800'}`}>
                                                <div className={`vbs-avail-preview ${isLightTheme ? 'bg-white' : 'bg-slate-950'}`}>
                                                    {img.thumbnail ? <img src={img.thumbnail} alt="" /> : <i className="bi bi-image text-slate-700"></i>}
                                                </div>
                                                <div className="vbs-avail-info">
                                                    <span className={`text-[10px] font-bold block truncate ${isLightTheme ? 'text-slate-900' : 'text-white'}`}>{img.name}</span>
                                                    <span className={`text-[8px] font-black block ${isLightTheme ? 'text-cyan-600' : 'text-cyan-400'}`}>{img.date}</span>
                                                </div>
                                                <button
                                                    className={`vbs-add-btn ${isInTimeline ? 'active' : ''}`}
                                                    onClick={() => isInTimeline ? removeFromTimeline(img.id) : addToTimeline(img)}
                                                >
                                                    <i className={`bi bi-${isInTimeline ? 'check-lg' : 'plus-lg'}`}></i>
                                                </button>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Footer Info */}
                    <div className="vbs-footer">
                        <p className={`text-[8px] ${isLightTheme ? 'text-slate-400' : 'text-gray-700'} font-black uppercase tracking-widest italic leading-none`}>Video Core v1.3</p>
                    </div>
                </div>

                <style>{`
                    .video-builder-sidebar {
                        position: fixed;
                        top: 0;
                        right: 0;
                        width: 380px;
                        height: 100vh;
                        background: #020617;
                        border-left: 1px solid #1e293b;
                        z-index: 100;
                        transform: translateX(100%);
                        transition: transform 0.45s cubic-bezier(0.4, 0, 0.2, 1);
                        display: flex;
                        flex-direction: column;
                        box-shadow: -20px 0 50px rgba(0,0,0,0.3);
                    }
                    .video-builder-sidebar.open { transform: translateX(0); }
                    

                    .vbs-header {
                        padding: 2.5rem 1.5rem 1.5rem;
                        border-bottom: 1px solid #1e293b;
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                    }
                    .ui-theme-light .vbs-header { border-bottom-color: #f1f5f9; }

                    .vbs-content { flex: 1; overflow-y: auto; padding: 1.5rem; }
                    .vbs-footer { padding: 1rem; border-top: 1px solid #1e293b; text-align: center; }
                    .ui-theme-light .vbs-footer { border-top-color: #f1f5f9; }

                    .vbs-preview-belt { margin-bottom: 2rem; }
                    .vbs-strip-container {
                        background: #0f172a;
                        border: 1px solid #1e293b;
                        border-radius: 1rem;
                        padding: 1rem;
                        min-height: 120px;
                        overflow-x: auto;
                    }
                    .vbs-strip { display: flex; gap: 12px; }
                    .vbs-strip-item {
                        flex-shrink: 0;
                        width: 90px;
                        cursor: pointer;
                        transition: all 0.2s ease;
                    }
                    .vbs-strip-thumb {
                        width: 100%;
                        height: 60px;
                        background: #020617;
                        border-radius: 8px;
                        overflow: hidden;
                        border: 2px solid transparent;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                    }
                    .vbs-strip-item.active .vbs-strip-thumb { border-color: #22d3ee; box-shadow: 0 0 10px rgba(34, 211, 238, 0.3); }
                    .vbs-strip-thumb img { width: 100%; height: 100%; object-fit: cover; }
                    .vbs-strip-label { font-size: 8px; font-weight: 900; color: #64748b; text-align: center; margin-top: 6px; }
                    .vbs-strip-item.active .vbs-strip-label { color: #22d3ee; }

                    .vbs-strip-empty {
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        height: 80px;
                        color: #475569;
                        font-size: 9px;
                        text-transform: uppercase;
                        font-weight: 700;
                    }

                    .card-vbs {
                        background: #0f172a;
                        border-radius: 1.5rem;
                        padding: 1.25rem;
                        margin-bottom: 2rem;
                        border: 1px solid #1e293b;
                    }

                    .vbs-section { margin-bottom: 2rem; }
                    .vbs-avail-item {
                        display: flex;
                        align-items: center;
                        gap: 12px;
                        padding: 10px;
                        background: #0f172a;
                        border: 1px solid #1e293b;
                        border-radius: 12px;
                        transition: all 0.2s ease;
                    }
                    .vbs-avail-item:hover { border-color: #334155; }
                    .vbs-avail-preview {
                        width: 44px;
                        height: 32px;
                        background: #020617;
                        border-radius: 6px;
                        overflow: hidden;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        flex-shrink: 0;
                    }
                    .vbs-avail-preview img { width: 100%; height: 100%; object-fit: cover; }
                    .vbs-avail-info { flex: 1; min-width: 0; }
                    .vbs-add-btn {
                        width: 28px;
                        height: 28px;
                        border-radius: 8px;
                        background: #1e293b;
                        color: #94a3b8;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        transition: all 0.2s ease;
                    }
                    .vbs-add-btn:hover { background: #334155; color: #fff; }
                    .vbs-add-btn.active { background: #0ea5e9; color: #fff; }

                    .custom-scrollbar-h::-webkit-scrollbar { height: 4px; }
                    .custom-scrollbar-h::-webkit-scrollbar-track { background: transparent; }
                    .custom-scrollbar-h::-webkit-scrollbar-thumb { background: #1e293b; border-radius: 10px; }
                    .custom-scrollbar-h::-webkit-scrollbar-thumb:hover { background: #334155; }
                    .ui-theme-light .custom-scrollbar-h::-webkit-scrollbar-thumb { background: #cbd5e1; }
                `}</style>
            </>
        );
    });
})();
