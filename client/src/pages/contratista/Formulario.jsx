import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api, fotoUrl } from '../../api.js';
import { useSesion } from '../../sesion.jsx';
import { subirFoto, pendientes as leerPendientes, borrarPendiente } from '../../fotosCola.js';
import { Cargando, ErrorMsg, fmtFechaHora } from '../../components/ui.jsx';
import Icon from '../../components/Icon.jsx';
import {
  ENCABEZADO_GUIA, RECIBIDO_SECCIONES, PREENTREGA_SECCIONES, OPCIONES, AREAS_FOTO, validarReporte,
} from '@shared/catalogo.js';

const VACIO = {
  recibido: { fecha_recepcion: '', fecha_estimada_termino: '', respuestas: {}, escombro: '', material_extra: '', material_lista: '', material_motivo: '', observaciones: '' },
  preentrega: { fecha_termino: '', fecha_entrega: '', respuestas: {}, observaciones: '' },
};

export default function Formulario() {
  const { id, tipo } = useParams();
  const { user, avisar } = useSesion();
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [form, setForm] = useState(null);
  const [estadoGuardado, setEstadoGuardado] = useState('');
  const [pend, setPend] = useState([]);
  const [subiendo, setSubiendo] = useState({});
  const [errores, setErrores] = useState([]);
  const [enviando, setEnviando] = useState(false);
  const [intento, setIntento] = useState(false);
  const llave = `c10x:borrador:${user.id}:${id}:${tipo}`;
  const timer = useRef();
  const sucio = useRef(false);

  const cargar = useCallback(async () => {
    try {
      const d = await api(`/api/viviendas/${id}`);
      setData(d);
      return d;
    } catch (e) { setError(e.message); return null; }
  }, [id]);

  const cargarPendientes = useCallback(async () => {
    const p = await leerPendientes(Number(id), tipo);
    setPend((prev) => { prev.forEach((x) => URL.revokeObjectURL(x.url)); return p.map((x) => ({ ...x, url: URL.createObjectURL(x.blob) })); });
  }, [id, tipo]);

  // Carga inicial: servidor + borrador local (gana el más reciente)
  useEffect(() => {
    if (!['recibido', 'preentrega'].includes(tipo)) return;
    (async () => {
      const d = await cargar();
      if (!d) return;
      const srv = d.reportes[tipo];
      let base = { ...VACIO[tipo] };
      if (srv) for (const k of Object.keys(base)) if (srv[k] != null) base[k] = srv[k];
      try {
        const local = JSON.parse(localStorage.getItem(llave) || 'null');
        if (local && (!srv || local.ts > Date.parse(srv.actualizado_en))) {
          base = { ...base, ...local.form, respuestas: { ...base.respuestas, ...local.form.respuestas } };
          setEstadoGuardado('Se recuperó tu borrador guardado en este dispositivo');
          sucio.current = true;
        }
      } catch { /* borrador dañado */ }
      setForm(base);
      cargarPendientes();
    })();
    const r = () => { cargar(); cargarPendientes(); };
    window.addEventListener('c10x:fotos-subidas', r);
    return () => window.removeEventListener('c10x:fotos-subidas', r);
  }, [cargar, cargarPendientes, llave, tipo]);

  // Autoguardado: inmediato en el dispositivo, con retraso en el servidor
  const guardarServidor = useCallback(async (f) => {
    try {
      await api(`/api/viviendas/${id}/reportes/${tipo}`, { method: 'PUT', body: f });
      sucio.current = false;
      setEstadoGuardado(`Borrador guardado en el servidor · ${new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`);
    } catch (e) {
      if (e.status === 409) setEstadoGuardado(e.message);
      else setEstadoGuardado('Sin conexión: tu avance está guardado en este dispositivo');
    }
  }, [id, tipo]);

  useEffect(() => {
    if (!form) return undefined;
    if (!sucio.current) return undefined;
    localStorage.setItem(llave, JSON.stringify({ ts: Date.now(), form }));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => guardarServidor(form), 1500);
    return () => clearTimeout(timer.current);
  }, [form, llave, guardarServidor]);

  useEffect(() => {
    const online = () => { if (sucio.current && form) guardarServidor(form); };
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, [form, guardarServidor]);

  const set = (k, v) => { sucio.current = true; setForm((f) => ({ ...f, [k]: v })); };
  const setResp = (k, v) => { sucio.current = true; setForm((f) => ({ ...f, respuestas: { ...f.respuestas, [k]: v } })); };

  const fotos = useMemo(() => (data?.fotos || []).filter((f) => f.reporte_tipo === tipo), [data, tipo]);
  const conteo = useMemo(() => {
    const c = {};
    for (const f of fotos) c[f.area] = (c[f.area] || 0) + 1;
    return c;
  }, [fotos]);

  if (!['recibido', 'preentrega'].includes(tipo)) return <Navigate to={`/proyectos/${id}`} replace />;
  if (error) return <ErrorMsg msg={error} />;
  if (!data || !form) return <Cargando />;
  const v = data.vivienda;
  const srv = data.reportes[tipo];
  if (srv?.estado === 'enviado') return <Navigate to={`/proyectos/${id}?ver=${tipo}`} replace />;
  if (tipo === 'preentrega' && data.reportes.recibido?.estado !== 'enviado') {
    return <div className="stack"><Link to={`/proyectos/${id}`} className="btn fantasma chico"><Icon n="atras" s={15} />Volver</Link>
      <div className="aviso">Primero debes enviar el Recibido de Obra de esta vivienda.</div></div>;
  }

  const secciones = tipo === 'recibido' ? RECIBIDO_SECCIONES : PREENTREGA_SECCIONES;
  const opciones = OPCIONES[tipo];
  const cierre = v.cierre;
  const titulo = tipo === 'recibido' ? 'Checklist de Recibido de Obra – Casas 10X' : 'Checklist de Pre-entrega – Casas 10X';
  const obligatoriasOk = AREAS_FOTO.filter((a) => a.obligatoria && conteo[a.clave] > 0).length;
  const faltaResp = (k) => intento && !form.respuestas[k];

  const onFotos = async (area, files) => {
    const lista = Array.from(files || []);
    if (!lista.length) return;
    setSubiendo((s) => ({ ...s, [area]: (s[area] || 0) + lista.length }));
    let offline = 0;
    for (const file of lista) {
      try {
        const r = await subirFoto(Number(id), tipo, area, file);
        if (r.pendiente) offline++;
      } catch (e) { avisar(e.message, true); }
      setSubiendo((s) => ({ ...s, [area]: s[area] - 1 }));
    }
    if (offline) avisar(`${offline} foto(s) sin señal: se subirán automáticamente al volver la conexión`);
    await cargar();
    await cargarPendientes();
  };

  const borrarFoto = async (f) => {
    if (!window.confirm('¿Quitar esta foto?')) return;
    try { await api(`/api/fotos/${f.id}`, { method: 'DELETE' }); await cargar(); } catch (e) { avisar(e.message, true); }
  };

  const enviar = async () => {
    setIntento(true);
    const errs = validarReporte(tipo, form, conteo, v.tipo_obra);
    if (pend.length) errs.push(`Tienes ${pend.length} foto(s) sin subir por falta de señal. Conéctate a internet para enviarlas.`);
    setErrores(errs);
    if (errs.length) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (!window.confirm('¿Enviar el formulario? Ya no podrás modificarlo (solo Administración puede reabrirlo).')) return;
    setEnviando(true);
    try {
      clearTimeout(timer.current);
      await api(`/api/viviendas/${id}/reportes/${tipo}/enviar`, { method: 'POST', body: form });
      localStorage.removeItem(llave);
      avisar('¡Formulario enviado! Administración ya fue notificada.');
      nav(`/proyectos/${id}`, { replace: true });
    } catch (e) {
      setErrores(e.data?.errores || [e.status ? e.message : 'Sin conexión: tu avance está guardado. Intenta enviar cuando tengas señal.']);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally { setEnviando(false); }
  };

  return (
    <div style={{ maxWidth: 860, margin: '0 auto' }}>
      <Link to={`/proyectos/${id}`} className="btn fantasma chico" style={{ marginBottom: 12 }}><Icon n="atras" s={15} />{v.domicilio}</Link>
      <div className="guia">
        <div className="g1">{ENCABEZADO_GUIA}</div>
        <div className="g2">{titulo}</div>
      </div>
      <h2 style={{ fontSize: 19, margin: '14px 0 8px' }}>
        {v.domicilio} — {tipo === 'recibido' ? 'Recibido de Obra' : cierre.conEntrega ? 'Pre-entrega / Entrega a cliente' : 'Cierre / Terminado cascarón'}
      </h2>
      {tipo === 'preentrega' && (
        <div className={`aviso ${cierre.conEntrega ? 'verde' : 'azul'}`} style={{ marginBottom: 10 }}>
          <Icon n="info" s={16} />{cierre.conEntrega ? 'Obra completa: este cierre incluye Pre-entrega y entrega al cliente.' : 'Cascarón: este cierre es Terminado cascarón, SIN entrega al cliente.'}
        </div>
      )}
      {errores.length > 0 && (
        <div className="aviso rojo" style={{ marginBottom: 12, display: 'block' }}>
          <b>No se puede enviar todavía. Revisa:</b>
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{errores.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}

      {/* Sección 1 */}
      <div className="seccion card pad">
        <h3>Sección 1. Datos de la vivienda</h3>
        <div className="stack">
          <label className="campo"><span><span className="num">1.1</span>Vivienda <span className="badge gris">Solo lectura</span></span>
            <div className="ficha-ro">
              <span className="chip"><b>{v.domicilio}</b>{v.colonia ? `, ${v.colonia}` : ''}</span>
              <span className="chip">Contratista: <b>{v.contratista_nombre}</b></span>
              <span className="chip">Tipo de obra: <b>{v.tipo_obra_texto}</b></span>
            </div>
          </label>
          {tipo === 'recibido' ? (
            <div className="grid2">
              <label className="campo"><span><span className="num">1.2</span>Fecha de recepción <span className="req">*</span></span>
                <input type="date" className="input" value={form.fecha_recepcion || ''} onChange={(e) => set('fecha_recepcion', e.target.value)} /></label>
              <label className="campo"><span><span className="num">1.3</span>Fecha estimada de término <span className="req">*</span></span>
                <input type="date" className="input" value={form.fecha_estimada_termino || ''} onChange={(e) => set('fecha_estimada_termino', e.target.value)} /></label>
            </div>
          ) : (
            <div className="grid2">
              <label className="campo"><span><span className="num">1.2</span>Fecha de término de obra <span className="req">*</span></span>
                <input type="date" className="input" value={form.fecha_termino || ''} onChange={(e) => set('fecha_termino', e.target.value)} /></label>
              {cierre.conEntrega && (
                <label className="campo"><span><span className="num">1.3</span>Fecha de entrega <span className="req">*</span></span>
                  <input type="date" className="input" value={form.fecha_entrega || ''} onChange={(e) => set('fecha_entrega', e.target.value)} /></label>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Sección 2 */}
      <div className="seccion card pad">
        <h3>Sección 2. {tipo === 'recibido' ? 'Revisión de la vivienda' : 'Revisión de la casa terminada'}</h3>
        <div className="small muted">Selecciona <b>{opciones[0].t}</b> o <b>{opciones[1].t}</b> en cada punto.</div>
        {secciones.map((s) => (
          <div key={s.clave}>
            <div className="subsec"><span className="num">{s.clave}</span>{s.titulo}</div>
            {s.items.map((it) => (
              <div key={it.id} className={`pregunta inline ${faltaResp(it.id) ? 'falta-resp' : ''}`}>
                <div className="txt">{it.texto}</div>
                <Toggle valor={form.respuestas[it.id]} opciones={opciones} onChange={(x) => setResp(it.id, x)} />
              </div>
            ))}
          </div>
        ))}
        {tipo === 'recibido' && (
          <>
            <div className="subsec"><span className="num">2.5</span>Retiro de escombro</div>
            <div className={`pregunta inline ${intento && !form.escombro ? 'falta-resp' : ''}`}>
              <div className="txt">¿Hay escombro por retirar? <span className="req">*</span></div>
              <Toggle valor={form.escombro} opciones={[{ v: 'si', t: 'Sí' }, { v: 'no', t: 'No' }]} neutro onChange={(x) => set('escombro', x)} />
            </div>
          </>
        )}
      </div>

      {/* Sección 3: fotos */}
      <div className="seccion card pad">
        <h3>Sección 3. {tipo === 'recibido' ? 'Fotos de cómo se recibe la casa' : 'Fotos de la casa terminada'}</h3>
        <div className="row small" style={{ marginBottom: 6 }}>
          <span className={obligatoriasOk === 7 ? 'bold' : ''} style={{ color: obligatoriasOk === 7 ? 'var(--verde)' : undefined }}>{obligatoriasOk} de 7 fotos obligatorias subidas</span>
          <span className="muted">· 3.7 Recámara 2 es opcional · puedes subir varias por espacio</span>
        </div>
        <div className="progress" style={{ marginBottom: 12 }}><div style={{ width: `${(obligatoriasOk / 7) * 100}%` }} /></div>
        <div className="fotos-grid">
          {AREAS_FOTO.map((a) => (
            <Slot key={a.clave} area={a} fotos={fotos.filter((f) => f.area === a.clave)} pend={pend.filter((p) => p.area === a.clave)}
              subiendo={subiendo[a.clave] || 0} marcarFalta={intento} onFiles={(fs) => onFotos(a.clave, fs)} onBorrar={borrarFoto}
              onBorrarPend={async (p) => { await borrarPendiente(p.id); cargarPendientes(); }} />
          ))}
        </div>
      </div>

      {/* Material extra (solo Recibido) */}
      {tipo === 'recibido' && (
        <div className="seccion card pad">
          <h3>Sección 4. Material extra</h3>
          <div className={`pregunta ${intento && !form.material_extra ? 'falta-resp' : ''}`} style={{ borderBottom: 0 }}>
            <div className="txt"><span className="num">4.1</span>¿Se requiere material extra para esta vivienda? <span className="req">*</span></div>
            <Toggle valor={form.material_extra} opciones={[{ v: 'si', t: 'Sí' }, { v: 'no', t: 'No' }]} rojoSi onChange={(x) => set('material_extra', x)} />
          </div>
          {form.material_extra === 'si' && (
            <div className="stack" style={{ marginTop: 10 }}>
              <label className="campo"><span><span className="num">4.2</span>Lista de material extra requerido (concepto y cantidad) <span className="req">*</span></span>
                <textarea className="input" value={form.material_lista} onChange={(e) => set('material_lista', e.target.value)} placeholder={'Ej.\n2 bultos de pega-azulejo\n1 llave mezcladora'} /></label>
              <label className="campo"><span><span className="num">4.3</span>Motivo o justificación del material extra</span>
                <textarea className="input" value={form.material_motivo} onChange={(e) => set('material_motivo', e.target.value)} /></label>
            </div>
          )}
        </div>
      )}

      <div className="seccion card pad">
        <h3>Sección {tipo === 'recibido' ? '5' : '4'}. Observaciones</h3>
        <label className="campo"><span><span className="num">{tipo === 'recibido' ? '5.1' : '4.1'}</span>Observaciones {tipo === 'recibido' && '(detalles particulares de la vivienda)'}</span>
          <textarea className="input" value={form.observaciones} onChange={(e) => set('observaciones', e.target.value)} /></label>
      </div>

      <div className="barra-envio">
        <button className="btn primario grande bloque" onClick={enviar} disabled={enviando}><Icon n="enviar" s={18} />{enviando ? 'Enviando…' : 'Enviar formulario'}</button>
        <div className="autosave">{estadoGuardado || (srv ? `Borrador · última edición ${fmtFechaHora(srv.actualizado_en)}` : 'Tu avance se guarda automáticamente')}</div>
      </div>
    </div>
  );
}

function Toggle({ valor, opciones, onChange, neutro, rojoSi }) {
  return (
    <div className="toggle" role="radiogroup">
      {opciones.map((o, i) => {
        const clase = neutro ? 'neutro' : rojoSi ? (o.v === 'si' ? 'neg' : 'neutro') : i === 0 ? 'pos' : 'neg';
        return (
          <button type="button" key={o.v} role="radio" aria-checked={valor === o.v} className={`${valor === o.v ? 'sel' : ''} ${clase}`} onClick={() => onChange(o.v)}>{o.t}</button>
        );
      })}
    </div>
  );
}

function Slot({ area, fotos, pend, subiendo, marcarFalta, onFiles, onBorrar, onBorrarPend }) {
  const ok = fotos.length > 0;
  const clase = ok ? 'ok' : marcarFalta && area.obligatoria ? 'falta' : '';
  return (
    <div className={`slot ${clase}`}>
      <div className="cab">
        <b>{area.clave} {area.corto}{!area.obligatoria && ' (opcional)'}</b>
        {ok ? <span className="estado ok">✓ Subida</span> : area.obligatoria ? <span className="estado req">Obligatoria</span> : <span className="estado opc">Opcional</span>}
      </div>
      {(fotos.length > 0 || pend.length > 0 || subiendo > 0) && (
        <div className="miniaturas">
          {fotos.map((f) => (
            <div className="mini" key={f.id}><img src={fotoUrl(f.id, true)} alt={area.corto} /><button className="x" aria-label="Quitar foto" onClick={() => onBorrar(f)}>✕</button></div>
          ))}
          {pend.map((p) => (
            <div className="mini pend" key={`p${p.id}`} title="Pendiente de subir (sin señal)"><img src={p.url} alt="Pendiente" /><button className="x" style={{ zIndex: 2 }} aria-label="Quitar" onClick={() => onBorrarPend(p)}>✕</button></div>
          ))}
          {Array.from({ length: subiendo }).map((_, i) => <div className="mini" key={`s${i}`} style={{ display: 'grid', placeItems: 'center', fontSize: 11 }}>Subiendo…</div>)}
        </div>
      )}
      <div className="acciones">
        <label className="cam"><Icon n="camara" s={16} />Cámara
          <input type="file" accept="image/*" capture="environment" onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} /></label>
        <label><Icon n="galeria" s={16} />Galería
          <input type="file" accept="image/*" multiple onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} /></label>
      </div>
    </div>
  );
}
