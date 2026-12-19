import { useState } from 'react';
import { api } from '../../api.js';
import { useSesion } from '../../sesion.jsx';
import { Link } from 'react-router-dom';
import { useCarga, Estatus, Cargando, fmtFecha } from '../../components/ui.jsx';
import Icon from '../../components/Icon.jsx';
import { ESTATUS } from '@shared/catalogo.js';

const TARJETAS = [
  ['recibido_pendiente', 'Recibido pendiente'],
  ['preentrega_pendiente', 'Pre-entrega / Cierre pendiente'],
  ['material_sin_revisar', 'Material extra sin revisar'],
  ['fechas_vencidas', 'Fechas de término vencidas'],
];

export default function Panel() {
  const { data } = useCarga('/api/admin/alertas');
  const [sel, setSel] = useState('recibido_pendiente');
  const { avisar } = useSesion();
  const probarCorreo = async () => {
    try { await api('/api/admin/correo-prueba', { method: 'POST' }); avisar('Correo de prueba enviado a Danna y Jennifer'); }
    catch (e) { avisar(e.data?.detalle || e.message, true); }
  };
  if (!data) return <Cargando />;
  const lista = data.alertas[sel];
  return (
    <div>
      <div className="pagehead">
        <div><div className="eyebrow">Administración</div><h1>Alertas y reportes</h1></div>
        <div className="spacer" />
        <button className="btn fantasma" onClick={probarCorreo}>Probar correo</button>
        <a className="btn" href="/api/admin/export.csv"><Icon n="descarga" s={16} />Exportar CSV</a>
        <a className="btn negro" href="/api/admin/export.xlsx"><Icon n="descarga" s={16} />Exportar Excel</a>
      </div>
      <div className="alertas">
        {TARJETAS.map(([k, t]) => (
          <button key={k} className={`alerta ${data.resumen[k] ? 'on' : ''} ${sel === k ? 'sel' : ''}`} onClick={() => setSel(k)}>
            <div className="n">{data.resumen[k]}</div><div className="l">{t}</div>
          </button>
        ))}
      </div>
      <div className="row small" style={{ marginBottom: 14 }}>
        <b>{data.total} viviendas:</b>
        {Object.entries(data.porEstatus).map(([k, n]) => <span key={k} className={`badge ${k}`}>{ESTATUS[k]}: {n}</span>)}
      </div>
      <div className="card tabla-wrap">
        <table className="tabla">
          <thead><tr><th>Vivienda</th><th>Contratista</th><th>Tipo</th><th>Estatus</th><th>Término</th><th>Formularios</th></tr></thead>
          <tbody>
            {lista.length === 0 && <tr><td colSpan="6" className="empty">Sin alertas en esta categoría 🎉</td></tr>}
            {lista.map((v) => (
              <tr key={v.id}>
                <td><Link to={`/admin/proyectos/${v.id}`} className="bold">{v.domicilio}</Link><div className="xs muted">{v.colonia}</div></td>
                <td>{v.contratista_nombre || 'Sin asignar'}</td>
                <td>{v.tipo_obra_texto}</td>
                <td><Estatus v={v} /></td>
                <td className="small">{fmtFecha(v.fecha_termino)}{v.fecha_estimada_termino && <div className="xs muted">Estimada: {fmtFecha(v.fecha_estimada_termino)}</div>}</td>
                <td className="small">Recibido: {v.recibido_estado || 'pendiente'}<br />{v.tipo_obra === 'cascaron' ? 'Cierre' : 'Pre-entrega'}: {v.preentrega_estado || 'pendiente'}{v.material_pendiente > 0 && <><br /><span className="badge rojo">{v.material_pendiente} material</span></>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
