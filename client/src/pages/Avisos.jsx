import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useSesion } from '../sesion.jsx';
import { useCarga, Cargando, fmtFechaHora } from '../components/ui.jsx';

export default function Avisos() {
  const { user } = useSesion();
  const { data } = useCarga('/api/notificaciones');
  useEffect(() => { if (data?.noLeidas) api('/api/notificaciones/leer', { method: 'POST' }).catch(() => {}); }, [data]);
  const base = user.rol === 'admin' ? '/admin/proyectos' : '/proyectos';
  return (
    <div style={{ maxWidth: 760 }}>
      <div className="pagehead"><div><div className="eyebrow">Notificaciones</div><h1>Avisos</h1></div></div>
      {!data ? <Cargando /> : (
        <div className="card">
          {data.items.length === 0 && <div className="empty">No tienes avisos.</div>}
          {data.items.map((n) => (
            <div key={n.id} style={{ padding: '14px 18px', borderBottom: '1px solid var(--gris-200)', background: n.leida ? undefined : '#FFF8F8' }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <b className="small">{n.mensaje}</b>
                {!n.leida && <span className="badge rojo">Nuevo</span>}
              </div>
              <div className="xs muted" style={{ marginTop: 4 }}>{fmtFechaHora(n.creado_en)}{n.vivienda_id && <> · <Link to={`${base}/${n.vivienda_id}`}>Abrir expediente</Link></>}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
