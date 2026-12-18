import { Link } from 'react-router-dom';
import { useCarga, Estatus, Cargando, ErrorMsg, fmtFecha } from '../../components/ui.jsx';
import Icon from '../../components/Icon.jsx';

export default function MisProyectos() {
  const { data, error } = useCarga('/api/viviendas');
  return (
    <div style={{ maxWidth: 900 }}>
      <div className="pagehead">
        <div><div className="eyebrow solo-escritorio">Contratista</div><h1>Mis Proyectos</h1></div>
      </div>
      <div className="aviso" style={{ marginBottom: 14 }}><Icon n="info" s={16} />Solo aparecen los proyectos que tienes asignados.</div>
      {error && <ErrorMsg msg={error} />}
      {!data ? <Cargando /> : (
        <div className="lista-viv">
          {data.length === 0 && <div className="card empty">Aún no tienes viviendas asignadas. Administración te avisará cuando tengas una.</div>}
          {data.map((v) => {
            const recOk = v.recibido_estado === 'enviado';
            const preOk = v.preentrega_estado === 'enviado';
            return (
              <div key={v.id} className="card pad">
                <Link to={`/proyectos/${v.id}`} style={{ textDecoration: 'none' }}>
                  <div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ fontSize: 18 }}>{v.domicilio}</h3><Estatus v={v} /></div>
                  <div className="small muted" style={{ marginTop: 4 }}>Tipo de obra: <b style={{ color: 'var(--negro)' }}>{v.tipo_obra_texto}</b>{v.tipo_obra === 'cascaron' && <span className="cierre-txt cascaron" style={{ display: 'inline' }}> · Sin entrega a cliente</span>}{v.colonia && ` · ${v.colonia}`}</div>
                </Link>
                <div className="grid2" style={{ marginTop: 12, gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <Link className={`btn ${recOk ? '' : 'primario'}`} to={recOk ? `/proyectos/${v.id}?ver=recibido` : `/proyectos/${v.id}/recibido`} style={{ whiteSpace: 'normal', textAlign: 'center' }}>
                    {recOk ? 'Ver Recibido' : 'Recibido de Obra'}</Link>
                  <Link className={`btn ${recOk && !preOk ? 'primario' : ''}`} to={preOk ? `/proyectos/${v.id}?ver=preentrega` : `/proyectos/${v.id}/preentrega`}
                    style={{ whiteSpace: 'normal', textAlign: 'center', opacity: recOk ? 1 : 0.5, pointerEvents: recOk ? 'auto' : 'none' }}>
                    {preOk ? 'Ver cierre' : v.tipo_obra === 'cascaron' ? 'Cierre / Terminado cascarón' : 'Pre-entrega / Entrega a cliente'}</Link>
                </div>
                <div className="xs" style={{ marginTop: 10, color: recOk ? 'var(--verde)' : 'var(--gris-600)' }}>
                  ● Recibido de obra: {recOk ? `enviado · ${fmtFecha(v.recibido_enviado_en?.slice(0, 10))}` : v.recibido_estado === 'borrador' ? 'borrador guardado' : 'pendiente'}
                  {preOk && <> &nbsp;● Cierre: enviado · {fmtFecha(v.preentrega_enviado_en?.slice(0, 10))}</>}
                </div>
              </div>
            );
          })}
          <div className="card pad small">
            <b>Cierre según tipo de obra</b>
            <div className="row" style={{ marginTop: 8 }}><span className="badge azul">Obra completa</span>1. Recibido de Obra → 2. Pre-entrega / Entrega a cliente</div>
            <div className="row" style={{ marginTop: 6 }}><span className="badge" style={{ background: 'var(--morado-claro)', color: 'var(--morado)' }}>Cascarón</span>1. Recibido de Obra → 2. Cierre / Terminado cascarón <span className="cierre-txt cascaron" style={{ margin: 0 }}>Sin entrega a cliente</span></div>
          </div>
        </div>
      )}
    </div>
  );
}
