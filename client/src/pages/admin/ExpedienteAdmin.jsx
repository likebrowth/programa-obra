import { useState } from 'react';
import { api } from '../../api.js';
import { useSesion } from '../../sesion.jsx';
import { useCarga, Estatus, Cargando, ErrorMsg, Comparador, MaterialBox, EstatusMaterial, fmtFechaHora, fmtFecha, Modal } from '../../components/ui.jsx';
import VistaReporte from '../../components/VistaReporte.jsx';
import Icon from '../../components/Icon.jsx';
import { ESTATUS, ESTATUS_POR_TIPO, TIPOS_OBRA, ESTATUS_MATERIAL } from '@shared/catalogo.js';

export default function ExpedienteAdmin({ id, contratistas, onCambio }) {
  const { avisar } = useSesion();
  const { data, error, recargar } = useCarga(`/api/viviendas/${id}`);
  const [tab, setTab] = useState('recibido');
  const [editar, setEditar] = useState(false);
  const [confirmTipo, setConfirmTipo] = useState(null);
  const hist = useCarga(tab === 'historial' ? `/api/viviendas/${id}/historial` : null, [data]);

  if (error) return <ErrorMsg msg={error} />;
  if (!data) return <div className="card"><Cargando /></div>;
  const { vivienda: v, reportes, fotos, material } = data;

  const patch = async (body, msg) => {
    try {
      await api(`/api/viviendas/${v.id}`, { method: 'PATCH', body });
      await recargar(); onCambio?.(); avisar(msg || 'Cambios guardados');
    } catch (e) { avisar(e.message, true); }
  };
  const reabrir = async (tipo) => {
    const motivo = window.prompt('Motivo de la reapertura (queda en el historial):');
    if (motivo === null) return;
    try {
      await api(`/api/viviendas/${v.id}/reportes/${tipo}/reabrir`, { method: 'POST', body: { motivo } });
      await recargar(); onCambio?.(); avisar('Formulario reabierto para corrección del contratista');
    } catch (e) { avisar(e.message, true); }
  };

  const pdf = (t) => `/api/admin/viviendas/${v.id}/pdf/${t}`;
  const nombrePre = v.tipo_obra === 'cascaron' ? 'Cierre / Terminado cascarón' : 'Pre-entrega';

  return (
    <div className="card">
      <div className="exp-head">
        <div className="stack" style={{ minWidth: 260 }}>
          <div>
            <h2>{v.domicilio}</h2>
            <div className="small muted">{v.colonia || 'Sin colonia'} · Folio C10X-{String(v.id).padStart(5, '0')}</div>
          </div>
          <div className="row" style={{ gap: 6 }}>
            <span className="chip"><b>Contratista:</b> {v.contratista_nombre || 'Sin asignar'}</span>
            <label className="selector-tipo" title="Editable · Solo Danna y Jennifer">
              Tipo de obra:
              <select value={v.tipo_obra} onChange={(e) => setConfirmTipo(e.target.value)} aria-label="Tipo de obra">
                {Object.entries(TIPOS_OBRA).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
              </select>
            </label>
            <span className="badge borde">Editable · Solo Danna y Jennifer</span>
          </div>
          <div className="row" style={{ gap: 6 }}>
            <Estatus v={v} />
            <select className="input" style={{ width: 'auto', minHeight: 32, fontSize: 13, padding: '4px 8px' }} value={v.estatus}
              onChange={(e) => patch({ estatus: e.target.value }, 'Estatus actualizado')} aria-label="Cambiar estatus">
              {ESTATUS_POR_TIPO[v.tipo_obra].map((k) => <option key={k} value={k}>{ESTATUS[k]}</option>)}
            </select>
            <span className={`cierre-txt ${v.tipo_obra}`} style={{ marginTop: 0 }}>Cierre: <b>{v.cierre.largo}</b></span>
          </div>
          <div className="small muted">
            Inicio: <b>{fmtFecha(v.fecha_inicio)}</b> · Término: <b>{fmtFecha(v.fecha_termino)}</b>
            {v.observaciones_especiales && <> · Obs.: <b>{v.observaciones_especiales}</b></>}
            {' '}<button className="btn fantasma chico" onClick={() => setEditar(true)}>Editar datos</button>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="xs muted" style={{ marginBottom: 6 }}>Descargas PDF de esta vivienda</div>
          <div className="pdfs" style={{ justifyContent: 'flex-end' }}>
            <a className="btn" href={pdf('recibido')}><Icon n="descarga" s={16} />PDF Recibido</a>
            <a className="btn" href={pdf('preentrega')}><Icon n="descarga" s={16} />PDF {v.tipo_obra === 'cascaron' ? 'Cierre' : 'Pre-entrega'}</a>
            <a className="btn primario" href={pdf('expediente')}><Icon n="descarga" s={16} />Expediente Completo PDF</a>
          </div>
        </div>
      </div>
      <div className="tabs" style={{ marginTop: 16, padding: '0 20px' }}>
        {[['recibido', 'Recibido de Obra'], ['preentrega', nombrePre], ['comparativo', 'Antes vs. Después'],
          ['material', `Material Extra${material.length ? ` (${material.length})` : ''}`], ['historial', 'Historial']].map(([k, t]) => (
          <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{t}</button>
        ))}
      </div>
      <div className="exp-body">
        {tab === 'recibido' && (
          <VistaReporte tipo="recibido" reporte={reportes.recibido} vivienda={v} fotos={fotos} material={material}
            acciones={reportes.recibido?.estado === 'enviado' && <button className="btn fantasma chico" onClick={() => reabrir('recibido')}>Reabrir para corrección</button>} />
        )}
        {tab === 'preentrega' && (
          <>
            <div className={`aviso ${v.tipo_obra === 'cascaron' ? 'azul' : 'verde'}`} style={{ marginBottom: 12 }}>
              <Icon n="info" s={16} />
              {v.tipo_obra === 'cascaron'
                ? 'Vivienda en modalidad Cascarón: el cierre es Terminado cascarón, SIN entrega al cliente (nunca se marca como Entregada).'
                : 'Vivienda en modalidad Obra completa: el cierre incluye Pre-entrega y entrega al cliente.'}
            </div>
            <VistaReporte tipo="preentrega" reporte={reportes.preentrega} vivienda={v} fotos={fotos}
              acciones={reportes.preentrega?.estado === 'enviado' && <button className="btn fantasma chico" onClick={() => reabrir('preentrega')}>Reabrir para corrección</button>} />
          </>
        )}
        {tab === 'comparativo' && (
          <>
            <p className="small muted" style={{ marginTop: 0 }}>Comparativo de las 8 áreas: foto de Recibido de Obra (antes) vs. foto de {nombrePre} (después). Toca una foto para ampliarla.</p>
            <Comparador fotos={fotos} />
          </>
        )}
        {tab === 'material' && <MaterialAdmin material={material} onCambio={() => { recargar(); onCambio?.(); }} />}
        {tab === 'historial' && <Historial items={hist.data} />}
      </div>

      {confirmTipo && (
        <Modal titulo="Cambiar tipo de obra" onClose={() => setConfirmTipo(null)}>
          <p>Vas a cambiar <b>{v.domicilio}</b> de <b>{TIPOS_OBRA[v.tipo_obra]}</b> a <b>{TIPOS_OBRA[confirmTipo]}</b>.</p>
          <ul className="small">
            <li>El cierre cambia automáticamente a: <b>{confirmTipo === 'cascaron' ? 'Terminado cascarón (sin entrega al cliente)' : 'Pre-entrega y entrega al cliente'}</b>, en el expediente y en la vista del contratista.</li>
            <li>No se borra el Recibido de Obra ni las fotos ya cargadas.</li>
            {confirmTipo === 'cascaron' && ['terminada', 'entregada'].includes(v.estatus) && <li>El estatus se ajustará a <b>Terminado cascarón</b>.</li>}
            {confirmTipo === 'completa' && v.estatus === 'terminado_cascaron' && <li>El estatus se ajustará a <b>Terminada / lista para entrega</b>.</li>}
            <li>El cambio queda registrado en el Historial (usuario, fecha, hora, valor anterior y nuevo).</li>
          </ul>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn fantasma" onClick={() => setConfirmTipo(null)}>Cancelar</button>
            <button className="btn primario" onClick={() => { const t = confirmTipo; setConfirmTipo(null); patch({ tipo_obra: t }, 'Tipo de obra actualizado'); }}>Confirmar cambio</button>
          </div>
        </Modal>
      )}
      {editar && <EditarVivienda v={v} contratistas={contratistas} onClose={() => setEditar(false)}
        onGuardar={async (body) => { setEditar(false); await patch(body); }} />}
    </div>
  );
}

function EditarVivienda({ v, contratistas, onClose, onGuardar }) {
  const [f, setF] = useState({ domicilio: v.domicilio, colonia: v.colonia, contratista_id: v.contratista_id || '', observaciones_especiales: v.observaciones_especiales,
    fecha_inicio: v.fecha_inicio || '', fecha_termino: v.fecha_termino || '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal titulo="Editar datos base de la vivienda" onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); onGuardar({ ...f, contratista_id: f.contratista_id || null }); }}>
        <label className="campo"><span>Domicilio</span><input className="input" value={f.domicilio} onChange={set('domicilio')} required /></label>
        <label className="campo"><span>Colonia</span><input className="input" value={f.colonia} onChange={set('colonia')} /></label>
        <label className="campo"><span>Contratista asignado</span>
          <select className="input" value={f.contratista_id} onChange={set('contratista_id')}>
            <option value="">Sin asignar</option>
            {contratistas.map((c) => <option key={c.id} value={c.id}>{c.nombre}{c.activo ? '' : ' (inactivo)'}</option>)}
          </select></label>
        <div className="grid2">
          <label className="campo"><span>Fecha de inicio</span><input type="date" className="input" value={f.fecha_inicio} onChange={set('fecha_inicio')} /></label>
          <label className="campo"><span>Fecha de término</span><input type="date" className="input" value={f.fecha_termino} onChange={set('fecha_termino')} /></label>
        </div>
        <label className="campo"><span>Observaciones especiales</span><input className="input" value={f.observaciones_especiales} onChange={set('observaciones_especiales')} /></label>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn fantasma" onClick={onClose}>Cancelar</button>
          <button className="btn primario">Guardar</button>
        </div>
      </form>
    </Modal>
  );
}

export function MaterialAdmin({ material, onCambio, mostrarVivienda }) {
  const { avisar } = useSesion();
  if (!material.length) return <div className="empty">No hay solicitudes de material extra.</div>;
  const cambiar = async (m, estatus) => {
    const comentario = estatus === 'rechazado' ? window.prompt('Motivo del rechazo (lo verá el contratista):', m.comentario_admin || '') : m.comentario_admin;
    if (comentario === null) return;
    try {
      await api(`/api/material/${m.id}`, { method: 'PATCH', body: { estatus, comentario_admin: comentario } });
      avisar(`Solicitud marcada como ${ESTATUS_MATERIAL[estatus]}`); onCambio();
    } catch (e) { avisar(e.message, true); }
  };
  return (
    <div className="stack">
      {material.map((m) => (
        <div key={m.id}>
          {mostrarVivienda && <div className="row small" style={{ marginBottom: 6 }}><b>{m.domicilio}</b><span className="muted">{m.colonia} · Contratista: {m.contratista_nombre}</span></div>}
          <MaterialBox m={m} />
          <div className="row" style={{ marginTop: 8, justifyContent: 'flex-end' }}>
            <span className="xs muted">{m.revisado_por_nombre ? `Revisado por ${m.revisado_por_nombre} · ${fmtFechaHora(m.revisado_en)}` : 'Sin revisar'}</span>
            {Object.keys(ESTATUS_MATERIAL).filter((e) => e !== m.estatus).map((e) => (
              <button key={e} className={`btn chico ${e === 'aprobado' ? 'negro' : 'fantasma'}`} onClick={() => cambiar(m, e)}>Marcar {ESTATUS_MATERIAL[e]}</button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Historial({ items }) {
  if (!items) return <Cargando />;
  if (!items.length) return <div className="empty">Sin movimientos.</div>;
  return (
    <>
      <p className="small muted" style={{ marginTop: 0 }}>Bitácora automática e inmutable de la vivienda.</p>
      <ul className="timeline">
        {items.map((h) => (
          <li key={h.id}>
            <div className="cuando">{fmtFechaHora(h.creado_en)} · {h.usuario_nombre}</div>
            <div className="que">{h.accion}</div>
            {(h.valor_anterior || h.valor_nuevo) && <div className="cambio"><span className="ant">{h.valor_anterior}</span> → <b>{h.valor_nuevo}</b></div>}
            {h.detalle && <div className="cambio muted pre">{h.detalle}</div>}
          </li>
        ))}
      </ul>
    </>
  );
}

export { EstatusMaterial };
