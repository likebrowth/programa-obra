import { useCallback, useEffect, useState } from 'react';
import { api, fotoUrl } from '../api.js';
import { AREAS_FOTO, ESTATUS_MATERIAL, fmtFecha } from '@shared/catalogo.js';
import Icon from './Icon.jsx';

export function useCarga(url, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const recargar = useCallback(() => {
    if (!url) return Promise.resolve();
    return api(url).then((d) => { setData(d); setError(null); }).catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, ...deps]);
  useEffect(() => { recargar(); }, [recargar]);
  return { data, error, recargar, setData };
}

export const fmtFechaHora = (iso) => (iso ? new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Hermosillo', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
}).format(new Date(iso)) : '—');
export { fmtFecha };

export function Estatus({ v }) {
  return <span className={`badge ${v.estatus}`}>{v.estatus_texto}</span>;
}

export function Cierre({ v }) {
  return <div className={`cierre-txt ${v.tipo_obra}`}>Cierre: {v.cierre.largo}</div>;
}

export function EstadoForm({ estado, enviado, etiqueta }) {
  if (estado === 'enviado') return <span className="badge verde">{etiqueta ? `${etiqueta} · ` : ''}Enviado · {fmtFecha(enviado?.slice(0, 10))}</span>;
  if (estado === 'borrador') return <span className="badge azul">{etiqueta ? `${etiqueta} · ` : ''}Borrador</span>;
  return <span className="badge ambar">{etiqueta ? `${etiqueta} · ` : ''}Pendiente</span>;
}

export function EstatusMaterial({ e }) {
  const c = { pendiente: 'ambar', aprobado: 'azul', rechazado: 'rojo', entregado: 'verde' }[e];
  return <span className={`badge ${c}`}>{ESTATUS_MATERIAL[e]}</span>;
}

export function Modal({ titulo, onClose, children }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-fondo" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-label={titulo}>
        <h2>{titulo}</h2>
        {children}
      </div>
    </div>
  );
}

// Visor ampliado: muestra 1 o 2 imágenes (antes/después) lado a lado
export function Lightbox({ items, titulo, onClose }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="lightbox" onClick={onClose}>
      <div className="lb-top"><b>{titulo}</b><button className="cerrar" aria-label="Cerrar" onClick={onClose}>✕</button></div>
      <div className="lb-body">
        {items.map((it, i) => (
          <figure key={i} onClick={(e) => e.stopPropagation()}>
            {it.id ? <img src={fotoUrl(it.id)} alt={it.label} /> : <div className="vacio" style={{ margin: 'auto' }}>Sin foto</div>}
            <figcaption>{it.label}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

// Cuadrícula de fotos por área (solo lectura)
export function FotosGrid({ fotos, tipo }) {
  const [lb, setLb] = useState(null);
  const porArea = (a) => fotos.filter((f) => f.reporte_tipo === tipo && f.area === a);
  return (
    <>
      <div className="fotos-grid">
        {AREAS_FOTO.map((a) => {
          const fs = porArea(a.clave);
          return (
            <div className="foto-card" key={a.clave}>
              {!a.obligatoria && <span className="opc">Opcional</span>}
              <div className="img" onClick={() => fs.length && setLb({ titulo: `${a.clave} ${a.corto}`, items: fs.map((f, i) => ({ id: f.id, label: `${a.clave} ${a.corto} · ${i + 1} de ${fs.length}` })) })}>
                {fs[0] ? <img src={fotoUrl(fs[0].id, true)} alt={a.nombre} loading="lazy" /> : <span className="vacio">{a.obligatoria ? 'Sin foto' : 'No aplica'}</span>}
                {fs.length > 1 && <span className="mas">+{fs.length - 1}</span>}
              </div>
              <div className="pie"><span>{a.clave} {a.corto}</span>{fs.length > 0 && <span className="check">✓</span>}</div>
            </div>
          );
        })}
      </div>
      {lb && <Lightbox {...lb} onClose={() => setLb(null)} />}
    </>
  );
}

export function Comparador({ fotos }) {
  const [lb, setLb] = useState(null);
  const primera = (t, a) => fotos.find((f) => f.reporte_tipo === t && f.area === a);
  return (
    <div>
      {AREAS_FOTO.map((a) => {
        const antes = primera('recibido', a.clave);
        const desp = primera('preentrega', a.clave);
        const abrir = () => setLb({ titulo: `${a.clave} ${a.nombre}`, items: [
          { id: antes?.id, label: 'ANTES · Recibido de Obra' }, { id: desp?.id, label: 'DESPUÉS · Pre-entrega / Cierre' }] });
        return (
          <div className="comp-row" key={a.clave}>
            <div className="area"><span className="num">{a.clave}</span><b>{a.corto}</b>{!a.obligatoria && <div className="xs muted">Opcional</div>}</div>
            <div className="lado" onClick={abrir}>
              <span className="tag">ANTES</span>
              {antes ? <img src={fotoUrl(antes.id, true)} alt="Antes" loading="lazy" /> : <span className="vacio">Sin foto</span>}
            </div>
            <div className="lado" onClick={abrir}>
              <span className="tag d">DESPUÉS</span>
              {desp ? <img src={fotoUrl(desp.id, true)} alt="Después" loading="lazy" /> : <span className="vacio">Sin foto</span>}
            </div>
          </div>
        );
      })}
      {lb && <Lightbox {...lb} onClose={() => setLb(null)} />}
    </div>
  );
}

export function MaterialBox({ m, tituloExtra }) {
  const items = String(m.lista || '').split(/\n|,(?![^(]*\))/).map((s) => s.trim()).filter(Boolean);
  return (
    <div className="material-box">
      <div>
        <h4>{tituloExtra || 'Material extra'}</h4>
        <div className="xs muted" style={{ margin: '4px 0 8px' }}>{m.origen === 'adicional' ? 'Solicitud adicional' : 'Desde Recibido de Obra'} · {fmtFechaHora(m.creado_en)}</div>
        <EstatusMaterial e={m.estatus} />
        {m.comentario_admin && <div className="xs" style={{ marginTop: 8 }}><b>Admin:</b> {m.comentario_admin}</div>}
      </div>
      <div>
        <div className="lbl">4.2 Lista de material extra</div>
        <ul>{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
      </div>
      <div>
        <div className="lbl">4.3 Motivo o justificación</div>
        <div className="small pre">{m.motivo || '—'}</div>
      </div>
    </div>
  );
}

export function Cargando() { return <div className="empty">Cargando…</div>; }
export function ErrorMsg({ msg }) { return <div className="aviso rojo"><Icon n="alerta" s={16} />{msg}</div>; }
