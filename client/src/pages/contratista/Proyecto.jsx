import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import { useSesion } from '../../sesion.jsx';
import { useCarga, Estatus, Cargando, ErrorMsg, FotosGrid, MaterialBox, EstadoForm } from '../../components/ui.jsx';
import VistaReporte from '../../components/VistaReporte.jsx';
import Icon from '../../components/Icon.jsx';
import { AREAS_FOTO } from '@shared/catalogo.js';

export default function Proyecto() {
  const { id } = useParams();
  const [sp, setSp] = useSearchParams();
  const { avisar } = useSesion();
  const { data, error, recargar } = useCarga(`/api/viviendas/${id}`);
  const [tab, setTab] = useState('formularios');
  const ver = sp.get('ver');
  const [mat, setMat] = useState({ lista: '', motivo: '' });

  useEffect(() => { if (ver) setTab('formularios'); }, [ver]);

  if (error) return <ErrorMsg msg={error} />;
  if (!data) return <Cargando />;
  const { vivienda: v, reportes, fotos, material } = data;
  const rec = reportes.recibido;
  const pre = reportes.preentrega;
  const cierre = v.cierre;
  const nombrePre = cierre.conEntrega ? 'Pre-entrega / Entrega a cliente' : 'Cierre / Terminado cascarón';

  if (ver && reportes[ver]) {
    return (
      <div style={{ maxWidth: 980 }}>
        <button className="btn fantasma chico" style={{ marginBottom: 12 }} onClick={() => setSp({})}><Icon n="atras" s={15} />{v.domicilio}</button>
        <VistaReporte tipo={ver} reporte={reportes[ver]} vivienda={v} fotos={fotos} material={material} />
      </div>
    );
  }

  const fotosRec = AREAS_FOTO.filter((a) => a.obligatoria && fotos.some((f) => f.reporte_tipo === 'recibido' && f.area === a.clave)).length;

  const pedir = async (e) => {
    e.preventDefault();
    try {
      await api(`/api/viviendas/${v.id}/material`, { method: 'POST', body: mat });
      setMat({ lista: '', motivo: '' }); recargar(); avisar('Solicitud enviada a Administración');
    } catch (err) { avisar(err.message, true); }
  };

  return (
    <div style={{ maxWidth: 980 }}>
      <Link to="/proyectos" className="btn fantasma chico" style={{ marginBottom: 12 }}><Icon n="atras" s={15} />Mis Proyectos</Link>
      <div className="card">
        <div className="exp-head">
          <div>
            <h2>{v.domicilio}</h2>
            <div className="row" style={{ gap: 6, marginTop: 8 }}>
              <span className="chip"><b>Contratista:</b> {v.contratista_nombre}</span>
              <span className="chip"><b>Tipo de obra:</b> {v.tipo_obra_texto} ({cierre.conEntrega ? 'con entrega a cliente' : 'sin entrega a cliente'})</span>
              <Estatus v={v} />
            </div>
          </div>
          <div className="aviso" style={{ maxWidth: 270, alignSelf: 'flex-start' }}><Icon n="candado" s={16} />La vivienda, el contratista y el tipo de obra ya vienen precargados.</div>
        </div>
        <div className="tabs" style={{ marginTop: 14, padding: '0 20px' }}>
          {[['formularios', 'Mis formularios'], ['fotos', 'Fotos'], ['material', 'Material extra']].map(([k, t]) => (
            <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{t}</button>
          ))}
        </div>
        <div className="exp-body">
          {tab === 'formularios' && (
            <div className="stack">
              <div className="grid2">
                <div className="card pad" style={rec?.estado !== 'enviado' ? { borderColor: 'var(--rojo)', borderWidth: 1.5 } : {}}>
                  <div className="row" style={{ justifyContent: 'space-between' }}><h3>1. Recibido de Obra</h3><EstadoForm estado={rec?.estado} enviado={rec?.enviado_en} /></div>
                  <p className="small muted">Checklist de Recibido de Obra – Casas 10X. Lo llenas al recibir la vivienda, antes de iniciar trabajos.</p>
                  {rec?.estado === 'enviado'
                    ? <Link className="btn" to={`?ver=recibido`}><Icon n="ojo" s={16} />Ver envío</Link>
                    : <Link className="btn primario" to={`/proyectos/${v.id}/recibido`}>{rec ? 'Continuar Recibido' : 'Llenar Recibido'} <Icon n="flecha" s={16} /></Link>}
                </div>
                <div className="card pad" style={rec?.estado === 'enviado' && pre?.estado !== 'enviado' ? { borderColor: 'var(--rojo)', borderWidth: 1.5 } : {}}>
                  <div className="row" style={{ justifyContent: 'space-between' }}><h3>2. {nombrePre}</h3><EstadoForm estado={pre?.estado} enviado={pre?.enviado_en} /></div>
                  <p className="small muted">{cierre.conEntrega
                    ? 'Checklist de Pre-entrega – Casas 10X. Se llena al concluir la obra, con las fotos de la casa terminada, antes de la entrega al cliente.'
                    : 'Checklist de Pre-entrega – Casas 10X como cierre de Terminado cascarón. Esta casa NO se entrega al cliente.'}</p>
                  {pre?.estado === 'enviado'
                    ? <Link className="btn" to={`?ver=preentrega`}><Icon n="ojo" s={16} />Ver envío</Link>
                    : rec?.estado === 'enviado'
                      ? <Link className="btn primario" to={`/proyectos/${v.id}/preentrega`}>{pre ? 'Continuar' : 'Llenar'} {cierre.conEntrega ? 'Pre-entrega' : 'Cierre'} <Icon n="flecha" s={16} /></Link>
                      : <span className="small muted">Disponible al enviar el Recibido de Obra.</span>}
                </div>
              </div>
              {rec && (
                <div className="card pad">
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}><h3>Fotos del Recibido de Obra</h3>
                    <span className="small" style={{ color: fotosRec === 7 ? 'var(--verde)' : undefined, fontWeight: 600 }}>{fotosRec} de 7 fotos obligatorias subidas · 1 opcional</span></div>
                  <div className="progress" style={{ marginBottom: 12 }}><div style={{ width: `${(fotosRec / 7) * 100}%` }} /></div>
                  <FotosGrid fotos={fotos} tipo="recibido" />
                </div>
              )}
              {material.slice(0, 1).map((m) => <MaterialBox key={m.id} m={m} />)}
            </div>
          )}
          {tab === 'fotos' && (
            <div className="stack">
              <h3>Recibido de Obra (antes)</h3>
              <FotosGrid fotos={fotos} tipo="recibido" />
              <h3 style={{ marginTop: 20 }}>{nombrePre} (después)</h3>
              <FotosGrid fotos={fotos} tipo="preentrega" />
            </div>
          )}
          {tab === 'material' && (
            <div className="stack">
              {material.length === 0 && <div className="muted small">No has solicitado material extra en esta vivienda.</div>}
              {material.map((m) => <MaterialBox key={m.id} m={m} />)}
              <form className="card pad stack" onSubmit={pedir}>
                <h3>Solicitar material extra adicional</h3>
                <label className="campo"><span>Lista de material (concepto y cantidad) <span className="req">*</span></span>
                  <textarea className="input" value={mat.lista} onChange={(e) => setMat({ ...mat, lista: e.target.value })} required /></label>
                <label className="campo"><span>Motivo o justificación</span>
                  <textarea className="input" value={mat.motivo} onChange={(e) => setMat({ ...mat, motivo: e.target.value })} /></label>
                <button className="btn primario">Enviar solicitud</button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
