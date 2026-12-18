import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCarga, Estatus, Cargando, EstadoForm } from '../../components/ui.jsx';
import Icon from '../../components/Icon.jsx';

export default function ExpedientesPdf() {
  const [q, setQ] = useState('');
  const { data } = useCarga(`/api/viviendas?q=${encodeURIComponent(q)}`);
  return (
    <div>
      <div className="pagehead">
        <div><div className="eyebrow">Descargas</div><h1>Expedientes PDF</h1></div>
        <div className="spacer" />
        <input className="input" style={{ width: 280 }} placeholder="Buscar vivienda o colonia" value={q} onChange={(e) => setQ(e.target.value)} />
        <a className="btn" href="/api/admin/export.xlsx"><Icon n="descarga" s={16} />Concentrado Excel</a>
      </div>
      {!data ? <Cargando /> : (
        <div className="card tabla-wrap">
          <table className="tabla">
            <thead><tr><th>Vivienda</th><th>Contratista · Tipo</th><th>Formularios</th><th>Descargas PDF (tamaño carta)</th></tr></thead>
            <tbody>
              {data.map((v) => (
                <tr key={v.id}>
                  <td><Link className="bold" to={`/admin/proyectos/${v.id}`}>{v.domicilio}</Link><div className="xs muted">{v.colonia}</div><div style={{ marginTop: 4 }}><Estatus v={v} /></div></td>
                  <td className="small">{v.contratista_nombre || 'Sin asignar'}<br /><span className="muted">{v.tipo_obra_texto}</span></td>
                  <td><div className="stack" style={{ display: 'grid', gap: 4 }}>
                    <EstadoForm estado={v.recibido_estado} enviado={v.recibido_enviado_en} etiqueta="Recibido" />
                    <EstadoForm estado={v.preentrega_estado} enviado={v.preentrega_enviado_en} etiqueta={v.tipo_obra === 'cascaron' ? 'Cierre' : 'Pre-entrega'} />
                  </div></td>
                  <td><div className="pdfs">
                    <a className="btn chico" href={`/api/admin/viviendas/${v.id}/pdf/recibido`}><Icon n="descarga" s={14} />Recibido</a>
                    <a className="btn chico" href={`/api/admin/viviendas/${v.id}/pdf/preentrega`}><Icon n="descarga" s={14} />{v.tipo_obra === 'cascaron' ? 'Cierre' : 'Pre-entrega'}</a>
                    <a className="btn chico primario" href={`/api/admin/viviendas/${v.id}/pdf/expediente`}><Icon n="descarga" s={14} />Expediente completo</a>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
