import { RECIBIDO_SECCIONES, PREENTREGA_SECCIONES, ENCABEZADO_GUIA } from '@shared/catalogo.js';
import { FotosGrid, MaterialBox, fmtFecha, fmtFechaHora, EstadoForm } from './ui.jsx';

const ETQ = { tiene: ['TIENE', 'pos'], falta: ['FALTA', 'neg'], cumple: ['CUMPLE', 'pos'], no_cumple: ['NO CUMPLE', 'neg'] };

export default function VistaReporte({ tipo, reporte, vivienda, fotos, material, acciones }) {
  const secciones = tipo === 'recibido' ? RECIBIDO_SECCIONES : PREENTREGA_SECCIONES;
  const cierre = vivienda.cierre;
  const nombre = tipo === 'recibido' ? 'Checklist de Recibido de Obra – Casas 10X' : `Checklist de Pre-entrega – Casas 10X · ${cierre.largo}`;
  const fotosTipo = fotos.filter((f) => f.reporte_tipo === tipo);
  const r = reporte;
  const matRecibido = material?.find((m) => m.origen === 'recibido');

  return (
    <div>
      <div className="guia">
        <div className="g1">{ENCABEZADO_GUIA}</div>
        <div className="g2">{nombre}</div>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <EstadoForm estado={r?.estado} enviado={r?.enviado_en} />
        {r?.enviado_en && <span className="small muted">Enviado el {fmtFechaHora(r.enviado_en)} por <b>{r.capturado_por_nombre}</b></span>}
        <div className="spacer" />
        {acciones}
      </div>
      {!r && <div className="empty">El contratista aún no ha capturado este formulario.</div>}
      {r && (
        <>
          <div className="seccion">
            <h3>Sección 1. Datos de la vivienda</h3>
            <div className="grid2">
              <Dato k="1.1 Vivienda" v={`${vivienda.domicilio}${vivienda.colonia ? `, ${vivienda.colonia}` : ''}`} />
              {tipo === 'recibido' ? (
                <>
                  <Dato k="1.2 Fecha de recepción" v={fmtFecha(r.fecha_recepcion)} />
                  <Dato k="1.3 Fecha estimada de término" v={fmtFecha(r.fecha_estimada_termino)} />
                </>
              ) : (
                <>
                  <Dato k="1.2 Fecha de término de obra" v={fmtFecha(r.fecha_termino)} />
                  <Dato k="1.3 Fecha de entrega" v={cierre.conEntrega ? fmtFecha(r.fecha_entrega) : 'No aplica · sin entrega al cliente'} />
                </>
              )}
            </div>
          </div>
          <div className="seccion">
            <h3>Sección 2. {tipo === 'recibido' ? 'Revisión de la vivienda' : 'Revisión de la casa terminada'}</h3>
            {secciones.map((s) => (
              <div key={s.clave}>
                <div className="subsec"><span className="num">{s.clave}</span>{s.titulo}</div>
                {s.items.map((it) => {
                  const [t, c] = ETQ[r.respuestas[it.id]] || ['SIN RESPUESTA', 'nd'];
                  return <div className="resp" key={it.id}><span>{it.texto}</span><span className={`v ${c}`}>{t}</span></div>;
                })}
              </div>
            ))}
            {tipo === 'recibido' && (
              <>
                <div className="subsec"><span className="num">2.5</span>Retiro de escombro</div>
                <div className="resp"><span>¿Hay escombro por retirar?</span><b>{{ si: 'Sí', no: 'No' }[r.escombro] || '—'}</b></div>
              </>
            )}
          </div>
          <div className="seccion">
            <h3>Sección 3. {tipo === 'recibido' ? 'Fotos de cómo se recibe la casa' : 'Fotos de la casa terminada'} <span className="xs muted" style={{ fontWeight: 400 }}>7 obligatorias · 1 opcional (3.7)</span></h3>
            <FotosGrid fotos={fotosTipo} tipo={tipo} />
          </div>
          {tipo === 'recibido' && (
            <div className="seccion">
              <h3>Sección 4. Material extra</h3>
              <div className="resp"><span>4.1 ¿Se requiere material extra para esta vivienda?</span>
                <span className={`v ${r.material_extra === 'si' ? 'neg' : r.material_extra === 'no' ? 'pos' : 'nd'}`}>{{ si: 'SÍ', no: 'NO' }[r.material_extra] || '—'}</span></div>
              {r.material_extra === 'si' && (
                <div style={{ marginTop: 10 }}>
                  {matRecibido ? <MaterialBox m={matRecibido} /> : (
                    <MaterialBox m={{ lista: r.material_lista, motivo: r.material_motivo, estatus: 'pendiente', origen: 'recibido' }} />
                  )}
                </div>
              )}
            </div>
          )}
          <div className="seccion">
            <h3>Sección {tipo === 'recibido' ? '5' : '4'}. Observaciones</h3>
            <div className="card pad small pre">{r.observaciones || <span className="muted">Sin observaciones.</span>}</div>
          </div>
        </>
      )}
    </div>
  );
}

function Dato({ k, v }) {
  return (
    <div className="card pad" style={{ padding: 12, background: 'var(--gris-100)', boxShadow: 'none' }}>
      <div className="xs muted bold" style={{ textTransform: 'uppercase', letterSpacing: '.05em' }}>{k}</div>
      <div style={{ marginTop: 4 }}>{v}</div>
    </div>
  );
}
