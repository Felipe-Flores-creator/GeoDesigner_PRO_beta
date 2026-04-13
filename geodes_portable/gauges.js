// ========================================================================
// COMPONENTE: GAUGES (Estadísticas Globales de Alta Fidelidad)
// ========================================================================
window.Gauges = function Gauges({ data, isVisible, isLightTheme }) {
    if (!isVisible) return null;
    if (!data || data.length === 0) return null;

    const stats = {
        crit: data.filter(d => d.estado_ejecutivo === '🔴 Crítico').length || 0,
        warn: data.filter(d => d.estado_ejecutivo === '🟡 Advertencia').length || 0,
        ok: data.filter(d => d.estado_ejecutivo === '🟢 Conforme').length || 0,
        total: data.length
    };

    const textColor = isLightTheme ? 'text-slate-800' : 'text-white';
    const cardBg = isLightTheme ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800';

    const Gauge = ({ label, count, total, color, icon }) => (
        <div className={`card group relative overflow-hidden border shadow-xl transition-all hover:scale-[1.02] ${cardBg}`}>
            <div className={`absolute top-0 right-0 w-32 h-32 rounded-full -mr-16 -mt-16 transition-transform group-hover:scale-110 ${isLightTheme ? 'bg-slate-50' : 'bg-white/5'}`}></div>

            <div className="relative z-10 flex flex-col items-center py-6">
                <div className="flex items-center gap-2 mb-6">
                    <i className={`bi ${icon} text-lg ${color}`}></i>
                    <span className={`text-[10px] font-black uppercase tracking-[0.3em] ${isLightTheme ? 'text-slate-500' : 'text-slate-400'}`}>{label}</span>
                </div>

                <div className={`radial-progress ${color} shadow-2xl ${isLightTheme ? 'shadow-slate-200/50' : 'shadow-black/40'}`}
                    style={{
                        '--value': total > 0 ? (count / total) * 100 : 0,
                        '--size': '8.5rem',
                        '--thickness': '10px'
                    }}>
                    <div className="flex flex-col items-center">
                        <span className={`${textColor} font-black text-3xl leading-none`}>{total > 0 ? Math.round((count / total) * 100) : 0}%</span>
                        <span className={`text-[9px] font-bold mt-1 uppercase ${isLightTheme ? 'text-slate-400' : 'text-slate-500'}`}>Relativo</span>
                    </div>
                </div>

                <div className="mt-6 flex flex-col items-center">
                    <div className={`${textColor} font-bold text-xl`}>{count}</div>
                    <div className={`text-[9px] font-bold uppercase tracking-widest ${isLightTheme ? 'text-slate-400' : 'text-slate-500'}`}>Registros Detectados</div>
                </div>
            </div>
        </div>
    );

    return (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
            <Gauge label="Riesgo Crítico" count={stats.crit} total={stats.total} color="text-red-500" icon="bi-exclamation-triangle-fill" />
            <Gauge label="Zona Advertencia" count={stats.warn} total={stats.total} color="text-amber-500" icon="bi-lightning-charge-fill" />
            <Gauge label="Conformidad SEIA" count={stats.ok} total={stats.total} color="text-emerald-500" icon="bi-check-circle-fill" />
        </div>
    );
}
