(function () {
    'use strict';
    const { useState, useEffect, useRef, useMemo } = React;

    /**
     * TRUCK TRACKING SYSTEM v1.5
     * -------------------------------------------
     * Monitor trucks in real-time from Trackzi links.
     * Geolocated field photos support.
     */

    window.TruckTrackerSidebar = React.memo(function TruckTrackerSidebar(props) {
        const {
            isOpen,
            onToggleOpen,
            truckData,
            setTruckData,
            truckPhotos,
            setTruckPhotos,
            onFlyTo,
            isLightTheme = false,
            layout = 'sidebar'
        } = props;

        const [newUrl, setNewUrl] = useState('');
        const [logs, setLogs] = useState([]);
        const [isRecordingHistory, setIsRecordingHistory] = useState(false);
        const [isPlacingPhoto, setIsPlacingPhoto] = useState(null); // ID of photo being placed
        const fileInputRef = useRef(null);

        // Fetching logic for MULTIPLE trucks
        useEffect(() => {
            const activeTrucks = (truckData || []).filter(t => t.isActive && t.url);
            if (activeTrucks.length === 0) return;

            const performAllFetches = async () => {
                const updatedTruckData = await Promise.all(truckData.map(async (truck) => {
                    if (!truck.isActive || !truck.url) return truck;

                    try {
                        const response = await fetch(truck.url);
                        if (!response.ok) throw new Error(`HTTP ${response.status}`);
                        const jsonData = await response.json();

                        if (jsonData) {
                            let data = jsonData;
                            if (Array.isArray(jsonData) && jsonData.length > 0) {
                                data = jsonData[0];
                            }

                            if (data && typeof data.lat === 'number' && typeof data.lon === 'number') {
                                const now = new Date();
                                const newPoint = { lat: data.lat, lon: data.lon, time: now.toISOString() };

                                return {
                                    ...truck,
                                    lat: data.lat,
                                    lon: data.lon,
                                    lastUpdate: now.toLocaleTimeString(),
                                    lastError: null,
                                    history: isRecordingHistory ? [...(truck.history || []), newPoint] : (truck.history || [])
                                };
                            }
                        }
                        return { ...truck, lastError: 'Datos no encontrados' };
                    } catch (err) {
                        return { ...truck, lastError: 'Error de conexin' };
                    }
                }));

                setTruckData(updatedTruckData);
            };

            const interval = setInterval(performAllFetches, 2000);
            return () => clearInterval(interval);
        }, [truckData.length, isRecordingHistory]);

        const handleAddTruck = () => {
            if (!newUrl) return;
            if (truckData.some(t => t.url === newUrl)) {
                alert("Esta URL ya est en seguimiento");
                return;
            }

            const newTruck = {
                id: `T${truckData.length + 1}`,
                url: newUrl,
                lat: null,
                lon: null,
                lastUpdate: null,
                history: [],
                isActive: true,
                lastError: null
            };

            setTruckData(prev => [...prev, newTruck]);
            setNewUrl('');
            setLogs(prev => [...prev, { time: new Date().toLocaleTimeString(), type: 'info', text: `Nuevo camión añadido: ${newTruck.id}` }]);
        };

        const handleRemoveTruck = (index) => {
            setTruckData(prev => prev.filter((_, i) => i !== index));
            setLogs(prev => [...prev, { time: new Date().toLocaleTimeString(), type: 'warn', text: `Camión eliminado` }]);
        };

        const toggleTruckActive = (index) => {
            setTruckData(prev => prev.map((t, i) => i === index ? { ...t, isActive: !t.isActive } : t));
        };

        const handleRegisterPoint = (truck, index) => {
            if (!truck.lat || !truck.lon) return;
            const now = new Date();
            setTruckData(prev => prev.map((t, i) => i === index ? {
                ...t,
                history: [...(t.history || []), { lat: t.lat, lon: t.lon, time: now.toISOString(), type: 'manual' }]
            } : t));
            setLogs(prev => [...prev, { time: now.toLocaleTimeString(), type: 'success', text: `Punto manual: ${truck.id}` }]);
        };

        const handleMarkStop = (truckId) => {
            const now = new Date();
            setTruckData(prev => prev.map(truck =>
                truck.id === truckId
                    ? { ...truck, history: [...(truck.history || []), { lat: truck.lat, lon: truck.lon, time: now.toISOString(), type: 'stop' }] }
                    : truck
            ));
            setLogs(prev => [...prev, { time: now.toLocaleTimeString(), type: 'warn', text: `Parada del camión ${truckId} marcada` }]);
        };

        const handlePhotoUpload = (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = (event) => {
                const newPhoto = {
                    id: `IMG_${Date.now()}`,
                    src: event.target.result,
                    lat: null,
                    lon: null,
                    timestamp: new Date().toISOString(),
                    name: file.name
                };
                setTruckPhotos(prev => [...prev, newPhoto]);
                setLogs(prev => [...prev, { time: new Date().toLocaleTimeString(), type: 'info', text: `Imagen cargada: ${file.name}` }]);
            };
            reader.readAsDataURL(file);
        };

        const startPlacingPhoto = (id) => {
            setIsPlacingPhoto(id);
            setLogs(prev => [...prev, { time: new Date().toLocaleTimeString(), type: 'info', text: "Haz clic en el mapa para ubicar la imagen" }]);
            if (window.TruckPhotoPlacementMode) {
                window.TruckPhotoPlacementMode.start(id);
            }
        };

        // This effect waits for the photo coordinates to be updated and resets the placing UI
        useEffect(() => {
            if (isPlacingPhoto) {
                const photo = truckPhotos.find(p => p.id === isPlacingPhoto);
                if (photo && photo.lat !== null) {
                    setIsPlacingPhoto(null);
                    setLogs(prev => [...prev, { time: new Date().toLocaleTimeString(), type: 'success', text: "Geolocalización completada" }]);
                }
            }
        }, [truckPhotos, isPlacingPhoto]);

        const removePhoto = (id) => {
            setTruckPhotos(prev => prev.filter(p => p.id !== id));
            setLogs(prev => [...prev, { time: new Date().toLocaleTimeString(), type: 'warn', text: "Imagen eliminada" }]);
        };

        if (layout === 'ribbon') {
            return (
                <div className={`flex items-stretch gap-6 h-[220px] p-4 ${isOpen ? '' : 'hidden'}`}>
                    {/* Grupo 1: Gestión de Flota */}
                    <div className="flex flex-col border-r border-slate-800/50 pr-6 shrink-0 min-w-[220px]">
                        <div className="flex-1 space-y-2">
                            <div className="flex gap-1">
                                <input 
                                    type="text" 
                                    className="input input-xs flex-1 bg-slate-950 border-slate-800 text-[10px] font-mono h-7" 
                                    placeholder="URL Trackzi..."
                                    value={newUrl}
                                    onChange={(e) => setNewUrl(e.target.value)}
                                />
                                <button className="btn btn-xs bg-rose-600 hover:bg-rose-500 border-none text-white h-7 px-2" onClick={handleAddTruck}>
                                    <i className="bi bi-plus-lg"></i>
                                </button>
                            </div>
                            <div className="flex flex-wrap gap-1 overflow-y-auto max-h-[80px] custom-scrollbar">
                                {truckData.map((t, idx) => (
                                    <button 
                                        key={idx}
                                        onClick={() => onFlyTo([t.lat, t.lon])}
                                        className={`w-7 h-7 rounded border flex items-center justify-center transition-all ${t.isActive ? 'border-rose-500/50 bg-rose-500/10 text-rose-400' : 'border-slate-800 bg-slate-900 text-slate-600'}`}
                                        title={t.id}
                                    >
                                        <i className="bi bi-truck text-xs"></i>
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="mt-2 text-[8px] font-black text-slate-600 uppercase tracking-widest text-center">Gestión de Unidades</div>
                    </div>

                    {/* Grupo 2: Multimedia Campo */}
                    <div className="flex flex-col border-r border-slate-800/50 pr-6 shrink-0 min-w-[180px]">
                        <div className="flex-1 space-y-2">
                            <button className="btn btn-xs btn-outline border-rose-500/30 text-rose-400 w-full h-7 gap-2" onClick={() => fileInputRef.current.click()}>
                                <i className="bi bi-camera-fill"></i> SUBIR FOTO
                                <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handlePhotoUpload} />
                            </button>
                            <div className="flex gap-1 overflow-x-auto pb-2 custom-scrollbar no-scrollbar">
                                {truckPhotos.map(p => (
                                    <div key={p.id} className="relative shrink-0 w-10 h-10 rounded-lg overflow-hidden border border-slate-800 bg-slate-950 cursor-pointer" onClick={() => p.lat && onFlyTo([p.lat, p.lon])}>
                                        <img src={p.src} className="w-full h-full object-cover" />
                                        {!p.lat && <div className="absolute inset-0 bg-black/60 flex items-center justify-center"><i className="bi bi-geo-alt-fill text-[10px] text-rose-500 animate-pulse"></i></div>}
                                    </div>
                                ))}
                            </div>
                        </div>
                        <div className="mt-2 text-[8px] font-black text-slate-600 uppercase tracking-widest text-center">Multimedia SIG</div>
                    </div>

                    {/* Grupo 3: Comando Central */}
                    <div className="flex flex-col shrink-0 min-w-[140px]">
                        <div className="flex-1 flex flex-col justify-center gap-2">
                             <button className={`btn btn-xs h-8 gap-2 ${isRecordingHistory ? 'bg-rose-600 text-white' : 'btn-outline border-slate-700 text-slate-400'}`} onClick={() => setIsRecordingHistory(!isRecordingHistory)}>
                                <i className={`bi bi-record-circle ${isRecordingHistory ? 'animate-pulse text-white' : ''}`}></i>
                                {isRecordingHistory ? 'REC OK' : 'GRAVAR RUTA'}
                             </button>
                             <button className="btn btn-xs btn-outline border-slate-700 text-slate-400 h-8 gap-2" onClick={() => setLogs([])}>
                                <i className="bi bi-trash3"></i> LIMPIAR LOGS
                             </button>
                        </div>
                        <div className="mt-2 text-[8px] font-black text-slate-600 uppercase tracking-widest text-center">Logística Lab</div>
                    </div>
                </div>
            );
        }

        return (
            <>
                <div className={`truck-sidebar ${isOpen ? '' : 'collapsed'} ${isLightTheme ? 'ui-theme-light' : ''}`}>
                    <div className="truck-sidebar-header">
                        <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-pink-600 to-rose-700 flex items-center justify-center shadow-xl shadow-rose-700/20">
                                <i className="bi bi-truck text-white text-xl"></i>
                            </div>
                            <div>
                                <h3 className={`text-[10px] uppercase tracking-[0.35em] font-black ${isLightTheme ? 'text-rose-600' : 'text-rose-400'}`}>Logistics Lab</h3>
                                <p className={`text-lg font-black tracking-tight ${isLightTheme ? 'text-slate-900' : 'text-white'} leading-tight`}>Truck Tracker</p>
                            </div>
                        </div>
                        <button className={`btn btn-xs btn-ghost ${isLightTheme ? 'text-slate-500' : 'text-slate-400'}`} onClick={onToggleOpen}>
                            <i className={`bi bi-chevron-${isOpen ? 'right' : 'left'}`}></i>
                        </button>
                    </div>

                    <div className="space-y-4 flex-1 overflow-y-auto pr-1 flex flex-col custom-scrollbar">

                        {/* ADD TRUCK PANEL */}
                        <div className={`card ${isLightTheme ? 'border-slate-200 bg-slate-50' : 'border-slate-800/70 bg-slate-900/40'}`}>
                            <h4 className={`text-[9px] uppercase tracking-widest font-black ${isLightTheme ? 'text-slate-500' : 'text-slate-500'} mb-3 flex items-center gap-2`}>
                                <i className="bi bi-plus-circle-fill text-pink-500"></i> Añadir Nuevo Camión (Trackzi)
                            </h4>
                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    className={`input input-xs flex-1 ${isLightTheme ? 'bg-white border-slate-300 text-slate-800' : 'bg-slate-950 border-slate-700 text-slate-300'} text-[10px] font-mono`}
                                    placeholder="https://trackzi.com/tracker/..."
                                    value={newUrl}
                                    onChange={(e) => setNewUrl(e.target.value)}
                                    onKeyPress={(e) => e.key === 'Enter' && handleAddTruck()}
                                />
                                <button
                                    className="btn btn-xs btn-primary text-[11px]"
                                    onClick={handleAddTruck}
                                >
                                    <i className="bi bi-plus-lg"></i>
                                </button>
                            </div>
                        </div>

                        {/* TRUCKS LIST */}
                        <div className="space-y-3">
                            <h4 className={`text-[10px] uppercase tracking-[0.2em] font-black ${isLightTheme ? 'text-pink-600' : 'text-pink-400'} mb-2 flex items-center justify-between`}>
                                <span className="flex items-center gap-2"><i className="bi bi-broadcast"></i> Flota Activa</span>
                                <span className={`text-[8px] ${isLightTheme ? 'bg-slate-200 text-slate-700' : 'bg-slate-800 text-white'} px-2 py-0.5 rounded-full`}>{truckData.length} UNIDADES</span>
                            </h4>

                            {truckData.length === 0 ? (
                                <div className={`p-8 text-center ${isLightTheme ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/40 border-slate-800'} rounded-xl border border-dashed`}>
                                    <i className={`bi bi-truck text-3xl ${isLightTheme ? 'text-slate-300' : 'text-slate-800'} mb-2 block`}></i>
                                    <p className={`text-[10px] ${isLightTheme ? 'text-slate-400' : 'text-slate-600'} font-bold uppercase italic`}>Sin unidades registradas</p>
                                </div>
                            ) : (
                                truckData.map((truck, idx) => (
                                    <div key={idx} className={`card ${isLightTheme ? 'border-slate-200' : 'border-slate-800/70'} ${truck.isActive ? (isLightTheme ? 'bg-white' : 'bg-slate-900/60') : (isLightTheme ? 'bg-slate-50 opacity-60' : 'bg-slate-900/20 opacity-60')} transition-all hover:border-pink-500/30 overflow-hidden group shadow-sm`}>
                                        <div className="flex items-start gap-3">
                                            <div className="flex flex-col items-center gap-1">
                                                <div className={`w-10 h-10 rounded-lg flex items-center justify-center border-2 ${truck.isActive ? 'border-pink-500/50 bg-pink-500/10' : (isLightTheme ? 'border-slate-200 bg-slate-100' : 'border-slate-800 bg-slate-950')} shadow-lg shadow-pink-500/10`}>
                                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1px' }}>
                                                        <i className={`bi bi-truck-front-fill ${truck.isActive ? 'text-pink-500' : (isLightTheme ? 'text-slate-400' : 'text-slate-600')} text-lg`}></i>
                                                        <div style={{ display: 'flex', gap: '1px', transform: 'scale(0.8)' }}>
                                                            <span style={{ width: '8px', height: '3px', background: truck.isActive ? '#ec4899' : '#475569', borderRadius: '1px' }}></span>
                                                            <span style={{ width: '5px', height: '3px', background: truck.isActive ? '#22d3ee' : '#334155', borderRadius: '1px', opacity: 0.8 }}></span>
                                                        </div>
                                                    </div>
                                                </div>
                                                <span className={`text-[8px] font-black ${isLightTheme ? 'text-slate-400' : 'text-slate-500'}`}>{truck.id}</span>
                                            </div>

                                            <div className="flex-1 space-y-2">
                                                <div className="flex justify-between items-start">
                                                    <div>
                                                        <div className={`text-[8px] ${isLightTheme ? 'text-slate-500' : 'text-slate-500'} uppercase font-black truncate max-w-[140px]`} title={truck.url}>{truck.url.split('://')[1] || truck.url}</div>
                                                        <div className={`text-[10px] font-mono ${isLightTheme ? 'text-cyan-700' : 'text-cyan-300'}`}>
                                                            {truck.lat ? `${truck.lat.toFixed(5)}, ${truck.lon.toFixed(5)}` : 'Buscando seal...'}
                                                        </div>
                                                    </div>
                                                    <div className="flex gap-1">
                                                        <button
                                                            className={`btn btn-xs btn-ghost btn-circle ${truck.isActive ? 'text-pink-500' : 'text-slate-400'}`}
                                                            onClick={() => toggleTruckActive(idx)}
                                                            title={truck.isActive ? 'Desactivar' : 'Activar'}
                                                        >
                                                            <i className={`bi bi-${truck.isActive ? 'pause-fill' : 'play-fill'}`}></i>
                                                        </button>
                                                        <button
                                                            className="btn btn-xs btn-ghost btn-circle text-slate-400 hover:text-rose-500"
                                                            onClick={() => handleRemoveTruck(idx)}
                                                            title="Eliminar"
                                                        >
                                                            <i className="bi bi-trash"></i>
                                                        </button>
                                                    </div>
                                                </div>

                                                <div className="flex justify-between items-center text-[8px] uppercase font-black tracking-tighter">
                                                    <span className={`${truck.lastError ? 'text-rose-500' : (isLightTheme ? 'text-slate-400' : 'text-slate-600')}`}>
                                                        {truck.lastError || (truck.isActive ? (isLightTheme ? 'Conectado' : 'Conectado') : 'Fuera de lnea')}
                                                    </span>
                                                    <span className={`${isLightTheme ? 'text-slate-400' : 'text-slate-400'}`}>{truck.lastUpdate || '--:--:--'}</span>
                                                </div>

                                                <div className="flex gap-1 pt-1">
                                                    <button
                                                        disabled={!truck.lat}
                                                        className={`btn btn-[8px] h-6 min-h-0 ${isLightTheme ? 'bg-slate-100 border-slate-200 text-slate-600' : 'bg-slate-950 border-slate-800 text-slate-400'} flex-1 hover:bg-pink-500/10 hover:text-pink-400`}
                                                        onClick={() => onFlyTo([truck.lat, truck.lon])}
                                                    >
                                                        MAPA
                                                    </button>
                                                    <button
                                                        className={`btn btn-[8px] h-6 min-h-0 ${isLightTheme ? 'bg-slate-100 border-slate-200 text-slate-600' : 'bg-slate-950 border-slate-800 text-slate-400'} flex-1 hover:bg-rose-500/10 hover:text-rose-500`}
                                                        onClick={() => handleMarkStop(truck.id)}
                                                    >
                                                        PARO
                                                    </button>
                                                    <button
                                                        disabled={!truck.lat}
                                                        className={`btn btn-[8px] h-6 min-h-0 ${isLightTheme ? 'bg-slate-100 border-slate-200 text-slate-600' : 'bg-slate-950 border-slate-800 text-slate-400'} flex-1 hover:bg-emerald-500/10 hover:text-emerald-400`}
                                                        onClick={() => handleRegisterPoint(truck, idx)}
                                                    >
                                                        LOG
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        {/* PHOTO GALLERY PANEL */}
                        <div className={`card ${isLightTheme ? 'border-slate-200 bg-slate-50' : 'border-slate-800/70 bg-slate-900/40'}`}>
                            <div className="flex justify-between items-center mb-3">
                                <h4 className={`text-[10px] uppercase tracking-[0.2em] font-black ${isLightTheme ? 'text-pink-600' : 'text-pink-400'} flex items-center gap-2`}>
                                    <i className="bi bi-camera-fill"></i> Galería de Campo
                                </h4>
                                <button
                                    className="btn btn-xs btn-primary gap-1 px-2"
                                    onClick={() => fileInputRef.current.click()}
                                >
                                    <i className="bi bi-upload"></i> SUBIR
                                </button>
                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    className="hidden"
                                    accept="image/*"
                                    onChange={handlePhotoUpload}
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                {truckPhotos.length === 0 ? (
                                    <div className={`col-span-2 py-4 border border-dashed ${isLightTheme ? 'border-slate-300' : 'border-slate-800'} rounded-lg text-center`}>
                                        <p className={`text-[8px] ${isLightTheme ? 'text-slate-400' : 'text-slate-600'} font-bold uppercase italic`}>Sin fotografías</p>
                                    </div>
                                ) : (
                                    truckPhotos.map((photo) => (
                                        <div key={photo.id} className={`relative group rounded-lg overflow-hidden border ${isLightTheme ? 'border-slate-200 bg-slate-200' : 'border-slate-800 bg-slate-950'} aspect-video`}>
                                            <img src={photo.src} className="w-full h-full object-cover opacity-60 group-hover:opacity-100 transition-opacity" />

                                            <div className="absolute inset-0 flex flex-col justify-end p-1 bg-gradient-to-t from-slate-950/80 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                                                <div className="flex gap-1">
                                                    {!photo.lat ? (
                                                        <button
                                                            className={`btn btn-[8px] h-5 min-h-0 flex-1 ${isPlacingPhoto === photo.id ? 'btn-warning animate-pulse' : 'btn-info'} text-white border-none`}
                                                            onClick={() => startPlacingPhoto(photo.id)}
                                                        >
                                                            {isPlacingPhoto === photo.id ? 'UBICANDO...' : 'UBICAR'}
                                                        </button>
                                                    ) : (
                                                        <button
                                                            className="btn btn-[6px] h-5 min-h-0 flex-1 btn-success text-white border-none flex items-center justify-center"
                                                            onClick={() => onFlyTo([photo.lat, photo.lon])}
                                                        >
                                                            VER
                                                        </button>
                                                    )}
                                                    <button
                                                        className="btn btn-[8px] h-5 min-h-0 btn-ghost text-rose-500 bg-slate-900/50 hover:bg-rose-500 hover:text-white border-none p-0 w-6"
                                                        onClick={() => removePhoto(photo.id)}
                                                    >
                                                        <i className="bi bi-trash"></i>
                                                    </button>
                                                </div>
                                            </div>

                                            {!photo.lat && (
                                                <div className="absolute top-1 right-1">
                                                    <span className="flex h-2 w-2">
                                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                                                        <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>

                        {/* LOGS PANEL */}
                        <div className={`card ${isLightTheme ? 'border-slate-200 bg-slate-50' : 'border-slate-800/70 bg-slate-900/40'} flex-1 flex flex-col min-h-[150px]`}>
                            <h4 className={`text-[10px] uppercase tracking-[0.2em] font-black ${isLightTheme ? 'text-pink-600' : 'text-pink-400'} mb-3 flex items-center gap-2`}>
                                <i className="bi bi-list-ul"></i> Eventos de Logstica
                            </h4>
                            <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                                {logs.length === 0 ? (
                                    <p className={`text-[9px] ${isLightTheme ? 'text-slate-400' : 'text-slate-600'} italic text-center py-4`}>Sin eventos registrados</p>
                                ) : (
                                    logs.slice().reverse().map((log, i) => (
                                        <div key={i} className={`text-[9px] border-b ${isLightTheme ? 'border-slate-200' : 'border-slate-800/50'} pb-2 flex gap-2`}>
                                            <span className={`${isLightTheme ? 'text-slate-500' : 'text-slate-600'} font-mono`}>[{log.time}]</span>
                                            <span className={`${log.type === 'info' ? (isLightTheme ? 'text-blue-600' : 'text-blue-400') :
                                                log.type === 'success' ? (isLightTheme ? 'text-emerald-600' : 'text-emerald-400') :
                                                    log.type === 'warn' ? (isLightTheme ? 'text-rose-600' : 'text-rose-400') :
                                                        log.type === 'note' ? (isLightTheme ? 'text-amber-600' : 'text-amber-400') : (isLightTheme ? 'text-slate-700' : 'text-slate-300')
                                                } font-bold`}>{log.text}</span>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>

                    <div className={`pt-4 border-t ${isLightTheme ? 'border-slate-200' : 'border-slate-800/60'} mt-4 text-center`}>
                        <p className={`text-[9px] ${isLightTheme ? 'text-slate-400' : 'text-slate-600'} font-black uppercase tracking-[0.3em] italic`}>
                            GEODESIGNER TRUCK TRACKER v1.5
                        </p>
                    </div>
                </div>

            </>
        );
    });

    const style = document.createElement('style');
    style.innerHTML = `
        .truck-sidebar {
            background: #020617;
            border-left: 1px solid #1e293b;
            padding: 1.6rem 1.2rem;
            height: 100vh;
            position: fixed;
            right: 0;
            top: 0;
            width: 360px;
            transition: transform 0.45s cubic-bezier(0.4, 0, 0.2, 1);
            z-index: 1000;
            overflow-y: hidden;
            box-shadow: -20px 0 50px rgba(0, 0, 0, 0.35);
            display: flex;
            flex-direction: column;
        }
        .truck-sidebar.collapsed { transform: translateX(360px); }
        .truck-sidebar-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 1rem;
            padding-bottom: 1rem;
            border-bottom: 1px solid rgba(30, 41, 59, 0.7);
        }
        
        .truck-sidebar .card { border-radius: 1rem; padding: 0.9rem; }
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #1e293b; border-radius: 10px; }
        .ui-theme-light .custom-scrollbar::-webkit-scrollbar-thumb { background: #cbd5e1; }
    `;
    document.head.appendChild(style);
})();
