import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import { useCarga, Estatus, Cargando, ErrorMsg } from '../../components/ui.jsx';
import Icon from '../../components/Icon.jsx';
import ExpedienteAdmin from './ExpedienteAdmin.jsx';
import NuevaVivienda from './NuevaVivienda.jsx';
import { ESTATUS, TIPOS_OBRA } from '@shared/catalogo.js';

export default function Proyectos() {
  const { id } = useParams();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState(sp.get('q') || '');
  const [nueva, setNueva] = useState(false);
  const filtros = { q: sp.get('q') || '', estatus: sp.get('estatus') || '', contratista: sp.get('contratista') || '', tipo: sp.get('tipo') || '' };
  const qs = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v)).toString();
  const { data: vivs, error, recargar } = useCarga(`/api/viviendas?${qs}`);
  const { data: usuarios } = useCarga('/api/usuarios');
  const contratistas = (usuarios || []).filter((u) => u.rol === 'contratista');

  useEffect(() => {
    const t = setTimeout(() => setFiltro('q', q), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  function setFiltro(k, v) {
    const n = new URLSearchParams(sp);
    if (v) n.set(k, v); else n.delete(k);
    if (n.toString() !== sp.toString()) setSp(n, { replace: true });
  }

  useEffect(() => {
    if (!id && vivs?.length && window.innerWidth > 1150) nav(`/admin/proyectos/${vivs[0].id}?${sp}`, { replace: true });
  }, [id, vivs, nav, sp]);

  return (
    <div>
      <div className="pagehead">
        <div>
          <div className="eyebrow">Vista escritorio · Control administrativo</div>
          <h1>Proyectos</h1>
        </div>
        <div className="spacer" />
        <div className="filtros">
          <input className="input buscar" placeholder="Buscar vivienda o colonia" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
          <select className="input" value={filtros.estatus} onChange={(e) => setFiltro('estatus', e.target.value)} aria-label="Estatus">
            <option value="">Estatus</option>
            {Object.entries(ESTATUS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
          <select className="input" value={filtros.contratista} onChange={(e) => setFiltro('contratista', e.target.value)} aria-label="Contratista">
            <option value="">Contratista</option>
            {contratistas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
          <select className="input" value={filtros.tipo} onChange={(e) => setFiltro('tipo', e.target.value)} aria-label="Tipo de obra">
            <option value="">Tipo de obra</option>
            {Object.entries(TIPOS_OBRA).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
          <button className="btn negro" onClick={() => setNueva(true)}><Icon n="mas" s={16} />Nueva vivienda</button>
        </div>
      </div>
      {error && <ErrorMsg msg={error} />}
      <div className="split">
        <div className={id ? 'solo-escritorio' : ''}>
          <div className="small muted bold" style={{ marginBottom: 8 }}>Viviendas {vivs ? `(${vivs.length})` : ''}</div>
          {!vivs ? <Cargando /> : (
            <div className="lista-viv">
              {vivs.length === 0 && <div className="empty card">No hay viviendas con esos filtros.</div>}
              {vivs.map((v) => (
                <Link key={v.id} to={`/admin/proyectos/${v.id}?${sp}`} className={`viv-item ${String(v.id) === id ? 'activo' : ''}`}>
                  <div className="t"><b>{v.domicilio}</b><Estatus v={v} /></div>
                  <div className="m">Contratista: <b>{v.contratista_nombre || 'Sin asignar'}</b> &nbsp; Tipo: <b>{v.tipo_obra_texto}</b></div>
                  {v.colonia && <div className="m" style={{ marginTop: 2 }}>{v.colonia}</div>}
                  {v.tipo_obra === 'cascaron' && <div className="cierre-txt cascaron">Sin entrega a cliente</div>}
                  <div className="progreso-mini">
                    <span className={`badge ${v.recibido_estado === 'enviado' ? 'verde' : 'gris'}`}>Recibido {v.recibido_estado === 'enviado' ? '✓' : '·'}</span>
                    <span className={`badge ${v.preentrega_estado === 'enviado' ? 'verde' : 'gris'}`}>{v.tipo_obra === 'cascaron' ? 'Cierre' : 'Pre-entrega'} {v.preentrega_estado === 'enviado' ? '✓' : '·'}</span>
                    {v.material_pendiente > 0 && <span className="badge rojo">Material: {v.material_pendiente} pendiente</span>}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
        <div>
          {id ? (
            <>
              <Link to={`/admin/proyectos?${sp}`} className="btn fantasma chico solo-movil" style={{ marginBottom: 10 }}><Icon n="atras" s={15} />Proyectos</Link>
              <ExpedienteAdmin id={id} contratistas={contratistas} onCambio={recargar} />
            </>
          ) : <div className="card empty solo-escritorio">Selecciona una vivienda para ver su expediente.</div>}
        </div>
      </div>
      {nueva && <NuevaVivienda contratistas={contratistas} onClose={() => setNueva(false)}
        onCreada={(v) => { setNueva(false); recargar(); nav(`/admin/proyectos/${v.id}`); }} />}
    </div>
  );
}
