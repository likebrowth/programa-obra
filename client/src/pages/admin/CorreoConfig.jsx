import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { useSesion } from '../../sesion.jsx';

export default function CorreoConfig() {
  const { avisar } = useSesion();
  const [cfg, setCfg] = useState(null);
  const [nuevo, setNuevo] = useState('');
  const [para, setPara] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState(null);

  useEffect(() => { api('/api/admin/correo').then(setCfg).catch(() => {}); }, []);

  const guardar = async (lista) => {
    try {
      const r = await api('/api/admin/correo', { method: 'PUT', body: { destinatarios: lista } });
      setCfg({ ...cfg, destinatarios: r.destinatarios }); avisar('Destinatarios actualizados');
      return true;
    } catch (e) { avisar(e.message, true); return false; }
  };
  const agregar = async (e) => {
    e.preventDefault();
    if (!nuevo.trim()) return;
    if (await guardar([...cfg.destinatarios, nuevo.trim()])) setNuevo('');
  };
  const probar = async (e) => {
    e.preventDefault();
    setEnviando(true); setResultado(null);
    try {
      const r = await api('/api/admin/correo-prueba', { method: 'POST', body: { para } });
      setResultado({ ok: true, txt: `Enviado a ${r.para.join(', ')}. Revisa la bandeja (y spam).` });
    } catch (err) {
      setResultado({ ok: false, txt: err.data?.detalle || err.message });
    } finally { setEnviando(false); }
  };

  if (!cfg) return null;
  return (
    <div className="card pad" style={{ marginBottom: 18 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h3>Correo de avisos</h3>
        <span className={`badge ${cfg.proveedor ? 'verde' : 'ambar'}`}>
          {cfg.proveedor ? `Envío activo · ${cfg.proveedor}` : 'Envío de correo no configurado'}
        </span>
      </div>
      <p className="small muted" style={{ margin: '6px 0 12px' }}>
        Cuando entra un Recibido, una Pre-entrega/Cierre o una solicitud de Material extra se manda aviso a estos correos.
        Remitente: <b>{cfg.remitente}</b>
      </p>
      <div className="grid2">
        <div>
          <div className="small bold" style={{ marginBottom: 6 }}>¿A quién le llegan los avisos?</div>
          <div className="row" style={{ gap: 6, marginBottom: 8 }}>
            {cfg.destinatarios.map((c) => (
              <span key={c} className="chip" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                {c}
                {cfg.destinatarios.length > 1 && (
                  <button aria-label={`Quitar ${c}`} onClick={() => guardar(cfg.destinatarios.filter((x) => x !== c))}
                    style={{ border: 0, background: 'none', cursor: 'pointer', color: 'var(--rojo)', fontWeight: 700, padding: 0 }}>✕</button>
                )}
              </span>
            ))}
          </div>
          <form className="row" onSubmit={agregar} style={{ flexWrap: 'nowrap' }}>
            <input className="input" type="email" placeholder="Agregar correo" value={nuevo} onChange={(e) => setNuevo(e.target.value)} />
            <button className="btn negro">Agregar</button>
          </form>
        </div>
        <div>
          <div className="small bold" style={{ marginBottom: 6 }}>Mandar correo de prueba</div>
          <form className="row" onSubmit={probar} style={{ flexWrap: 'nowrap' }}>
            <input className="input" type="text" placeholder="Tu correo (vacío = a los destinatarios)" value={para} onChange={(e) => setPara(e.target.value)} />
            <button className="btn primario" disabled={enviando}>{enviando ? 'Enviando…' : 'Probar'}</button>
          </form>
          {resultado && <div className={`aviso ${resultado.ok ? 'verde' : 'rojo'}`} style={{ marginTop: 8 }}>{resultado.txt}</div>}
        </div>
      </div>
    </div>
  );
}
