import { Router } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import crypto from 'node:crypto';
import { getDb, now, normalizarDomicilio } from '../db.js';
import { requiereSesion, requiereAdmin, viviendaConAcceso } from '../auth.js';
import { registrarHistorial, notificarAdmins } from '../servicios.js';
import * as storage from '../storage.js';
import {
  TIPOS_OBRA, ESTATUS, ESTATUS_POR_TIPO, estatusCompatible, tipoCierre, AREAS_FOTO, validarReporte,
} from '../../shared/catalogo.js';

const r = Router();
r.use(requiereSesion);

const TIPOS_REPORTE = ['recibido', 'preentrega'];
const tabla = (t) => (t === 'recibido' ? 'reportes_recibido' : 'reportes_preentrega');

export function resumenSQL(where = '1=1') {
  return `
  SELECT v.*, u.nombre AS contratista_nombre, u.email AS contratista_email,
    rr.estado AS recibido_estado, rr.enviado_en AS recibido_enviado_en, rr.fecha_estimada_termino,
    rp.estado AS preentrega_estado, rp.enviado_en AS preentrega_enviado_en,
    (SELECT COUNT(*) FROM solicitudes_material_extra m WHERE m.vivienda_id = v.id AND m.estatus = 'pendiente') AS material_pendiente,
    (SELECT COUNT(*) FROM solicitudes_material_extra m WHERE m.vivienda_id = v.id) AS material_total,
    (SELECT COUNT(DISTINCT area) FROM fotos f WHERE f.vivienda_id = v.id AND f.reporte_tipo='recibido' AND area <> '3.7') AS fotos_recibido,
    (SELECT COUNT(DISTINCT area) FROM fotos f WHERE f.vivienda_id = v.id AND f.reporte_tipo='preentrega' AND area <> '3.7') AS fotos_preentrega
  FROM viviendas v
  LEFT JOIN usuarios u ON u.id = v.contratista_id
  LEFT JOIN reportes_recibido rr ON rr.vivienda_id = v.id
  LEFT JOIN reportes_preentrega rp ON rp.vivienda_id = v.id
  WHERE ${where}`;
}

export function decorar(v) {
  return {
    ...v,
    tipo_obra_texto: TIPOS_OBRA[v.tipo_obra],
    estatus_texto: ESTATUS[v.estatus],
    cierre: tipoCierre(v.tipo_obra),
  };
}

// ---------- Listado (Proyectos) ----------
r.get('/', (req, res) => {
  const cond = [];
  const params = [];
  if (req.user.rol !== 'admin') { cond.push('v.contratista_id = ?'); params.push(req.user.id); }
  if (req.query.q) {
    cond.push('(v.domicilio LIKE ? OR v.colonia LIKE ?)');
    params.push(`%${req.query.q}%`, `%${req.query.q}%`);
  }
  if (req.query.estatus) { cond.push('v.estatus = ?'); params.push(String(req.query.estatus)); }
  if (req.query.tipo) { cond.push('v.tipo_obra = ?'); params.push(String(req.query.tipo)); }
  if (req.query.contratista && req.user.rol === 'admin') { cond.push('v.contratista_id = ?'); params.push(Number(req.query.contratista)); }
  const rows = getDb().prepare(resumenSQL(cond.join(' AND ') || '1=1') + ' ORDER BY v.actualizado_en DESC').all(...params);
  res.json(rows.map(decorar));
});

// ---------- Alta de vivienda (Admin) ----------
r.post('/', requiereAdmin, (req, res) => {
  const b = req.body || {};
  const domicilio = String(b.domicilio || '').trim();
  if (!domicilio) return res.status(400).json({ error: 'El domicilio es obligatorio' });
  const tipo = b.tipo_obra in TIPOS_OBRA ? b.tipo_obra : null;
  if (!tipo) return res.status(400).json({ error: 'Selecciona el tipo de obra' });
  const estatus = b.estatus || 'en_programacion';
  if (!ESTATUS_POR_TIPO[tipo].includes(estatus)) return res.status(400).json({ error: 'Estatus no válido para el tipo de obra' });
  const contratistaId = b.contratista_id ? Number(b.contratista_id) : null;
  if (contratistaId && !getDb().prepare("SELECT 1 FROM usuarios WHERE id = ? AND rol = 'contratista'").get(contratistaId)) {
    return res.status(400).json({ error: 'Contratista no válido' });
  }
  try {
    const info = getDb().prepare(`INSERT INTO viviendas (domicilio, domicilio_normalizado, colonia, contratista_id, tipo_obra,
      observaciones_especiales, estatus, fecha_inicio, fecha_termino, creado_por) VALUES (?,?,?,?,?,?,?,?,?,?)`)
      .run(domicilio, normalizarDomicilio(domicilio), String(b.colonia || '').trim(), contratistaId, tipo,
        String(b.observaciones_especiales || '').trim(), estatus, b.fecha_inicio || null, b.fecha_termino || null, req.user.id);
    const id = info.lastInsertRowid;
    registrarHistorial({ viviendaId: id, user: req.user, accion: 'Alta de vivienda',
      detalle: `${domicilio} · ${TIPOS_OBRA[tipo]} · ${ESTATUS[estatus]}` });
    res.status(201).json(decorar(getDb().prepare(resumenSQL('v.id = ?')).get(id)));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(409).json({ error: 'Ya existe una vivienda con ese domicilio' });
    throw e;
  }
});

// ---------- Expediente ----------
r.get('/:id', (req, res) => {
  const v = viviendaConAcceso(req, req.params.id);
  if (!v) return res.status(404).json({ error: 'Proyecto no encontrado o sin acceso' });
  const db = getDb();
  const viv = decorar(db.prepare(resumenSQL('v.id = ?')).get(v.id));
  const reportes = {};
  for (const t of TIPOS_REPORTE) reportes[t] = cargarReporte(t, v.id);
  const fotos = db.prepare('SELECT id, reporte_tipo, area, ancho, alto, creado_en FROM fotos WHERE vivienda_id = ? ORDER BY id').all(v.id);
  const material = db.prepare(`SELECT m.*, u.nombre AS solicitado_por_nombre, a.nombre AS revisado_por_nombre
    FROM solicitudes_material_extra m LEFT JOIN usuarios u ON u.id = m.solicitado_por LEFT JOIN usuarios a ON a.id = m.revisado_por
    WHERE m.vivienda_id = ? ORDER BY m.id DESC`).all(v.id);
  res.json({ vivienda: viv, reportes, fotos, material });
});

r.get('/:id/historial', requiereAdmin, (req, res) => {
  res.json(getDb().prepare('SELECT * FROM historial WHERE vivienda_id = ? ORDER BY id DESC').all(Number(req.params.id)));
});

// ---------- Edición de datos base (Admin) ----------
r.patch('/:id', requiereAdmin, (req, res) => {
  const db = getDb();
  const v = db.prepare('SELECT * FROM viviendas WHERE id = ?').get(Number(req.params.id));
  if (!v) return res.status(404).json({ error: 'Vivienda no encontrada' });
  const b = req.body || {};
  const nuevo = { ...v };
  const cambios = [];

  if (b.domicilio != null && String(b.domicilio).trim() !== v.domicilio) {
    nuevo.domicilio = String(b.domicilio).trim();
    if (!nuevo.domicilio) return res.status(400).json({ error: 'El domicilio es obligatorio' });
    nuevo.domicilio_normalizado = normalizarDomicilio(nuevo.domicilio);
    cambios.push(['Cambio de domicilio', 'domicilio', v.domicilio, nuevo.domicilio]);
  }
  for (const [campo, etiqueta] of [['colonia', 'colonia'], ['observaciones_especiales', 'observaciones especiales'],
    ['fecha_inicio', 'fecha de inicio'], ['fecha_termino', 'fecha de término']]) {
    if (b[campo] !== undefined && (b[campo] || '') !== (v[campo] || '')) {
      nuevo[campo] = campo.startsWith('fecha') ? (b[campo] || null) : String(b[campo]).trim();
      cambios.push([`Cambio de ${etiqueta}`, campo, v[campo] || '—', nuevo[campo] || '—']);
    }
  }
  if (b.contratista_id !== undefined && (Number(b.contratista_id) || null) !== v.contratista_id) {
    const cid = Number(b.contratista_id) || null;
    if (cid && !db.prepare("SELECT 1 FROM usuarios WHERE id = ? AND rol = 'contratista'").get(cid)) {
      return res.status(400).json({ error: 'Contratista no válido' });
    }
    const nom = (id) => (id ? db.prepare('SELECT nombre FROM usuarios WHERE id = ?').get(id)?.nombre : 'Sin asignar');
    nuevo.contratista_id = cid;
    cambios.push(['Cambio de contratista', 'contratista', nom(v.contratista_id), nom(cid)]);
  }
  if (b.tipo_obra !== undefined && b.tipo_obra !== v.tipo_obra) {
    if (!(b.tipo_obra in TIPOS_OBRA)) return res.status(400).json({ error: 'Tipo de obra no válido' });
    nuevo.tipo_obra = b.tipo_obra;
    cambios.push(['Cambio de tipo de obra', 'tipo_obra', TIPOS_OBRA[v.tipo_obra], TIPOS_OBRA[b.tipo_obra]]);
    cambios.push(['Ajuste automático de tipo de cierre', 'cierre', tipoCierre(v.tipo_obra).largo, tipoCierre(b.tipo_obra).largo]);
  }
  let estatusPedido = b.estatus !== undefined ? b.estatus : nuevo.estatus;
  if (!(estatusPedido in ESTATUS)) return res.status(400).json({ error: 'Estatus no válido' });
  if (!ESTATUS_POR_TIPO[nuevo.tipo_obra].includes(estatusPedido)) {
    if (b.estatus !== undefined && b.tipo_obra === undefined) {
      return res.status(400).json({ error: `El estatus "${ESTATUS[estatusPedido]}" no aplica para ${TIPOS_OBRA[nuevo.tipo_obra]}` });
    }
    estatusPedido = estatusCompatible(nuevo.tipo_obra, estatusPedido);
  }
  if (estatusPedido !== v.estatus) {
    nuevo.estatus = estatusPedido;
    cambios.push(['Cambio de estatus', 'estatus', ESTATUS[v.estatus], ESTATUS[estatusPedido]]);
  }
  if (!cambios.length) return res.json(decorar(db.prepare(resumenSQL('v.id = ?')).get(v.id)));

  const tx = db.transaction(() => {
    db.prepare(`UPDATE viviendas SET domicilio=?, domicilio_normalizado=?, colonia=?, contratista_id=?, tipo_obra=?,
      observaciones_especiales=?, estatus=?, fecha_inicio=?, fecha_termino=?, actualizado_en=? WHERE id=?`)
      .run(nuevo.domicilio, nuevo.domicilio_normalizado, nuevo.colonia, nuevo.contratista_id, nuevo.tipo_obra,
        nuevo.observaciones_especiales, nuevo.estatus, nuevo.fecha_inicio, nuevo.fecha_termino, now(), v.id);
    for (const [accion, campo, anterior, valor] of cambios) {
      registrarHistorial({ viviendaId: v.id, user: req.user, accion, campo, anterior, nuevo: valor });
    }
  });
  try { tx(); } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(409).json({ error: 'Ya existe una vivienda con ese domicilio' });
    throw e;
  }
  res.json(decorar(db.prepare(resumenSQL('v.id = ?')).get(v.id)));
});

// ---------- Reportes (Recibido / Pre-entrega) ----------
function cargarReporte(tipo, viviendaId) {
  const rep = getDb().prepare(`SELECT r.*, u.nombre AS capturado_por_nombre, u.email AS capturado_por_email
    FROM ${tabla(tipo)} r LEFT JOIN usuarios u ON u.id = r.capturado_por WHERE r.vivienda_id = ?`).get(viviendaId);
  if (!rep) return null;
  return { ...rep, respuestas: JSON.parse(rep.respuestas || '{}') };
}

function puedeCapturar(req, v) {
  return req.user.rol === 'contratista' && v.contratista_id === req.user.id;
}

const CAMPOS = {
  recibido: ['fecha_recepcion', 'fecha_estimada_termino', 'escombro', 'material_extra', 'material_lista', 'material_motivo', 'observaciones'],
  preentrega: ['fecha_termino', 'fecha_entrega', 'observaciones'],
};

function guardarBorrador(tipo, v, user, body) {
  const db = getDb();
  const actual = cargarReporte(tipo, v.id);
  const datos = {};
  for (const c of CAMPOS[tipo]) {
    let val = body[c] ?? (actual ? actual[c] : null);
    if (['escombro', 'material_extra'].includes(c) && !['si', 'no'].includes(val)) val = null;
    if (['material_lista', 'material_motivo', 'observaciones'].includes(c)) val = String(val ?? '').slice(0, 5000);
    datos[c] = val || (['material_lista', 'material_motivo', 'observaciones'].includes(c) ? '' : null);
  }
  const respuestas = { ...(actual?.respuestas || {}), ...(body.respuestas || {}) };
  const cols = CAMPOS[tipo];
  if (actual) {
    db.prepare(`UPDATE ${tabla(tipo)} SET ${cols.map((c) => `${c} = ?`).join(', ')}, respuestas = ?, capturado_por = ?, actualizado_en = ? WHERE id = ?`)
      .run(...cols.map((c) => datos[c]), JSON.stringify(respuestas), user.id, now(), actual.id);
  } else {
    db.prepare(`INSERT INTO ${tabla(tipo)} (vivienda_id, ${cols.join(', ')}, respuestas, capturado_por) VALUES (?, ${cols.map(() => '?').join(', ')}, ?, ?)`)
      .run(v.id, ...cols.map((c) => datos[c]), JSON.stringify(respuestas), user.id);
  }
  return cargarReporte(tipo, v.id);
}

function validarRuta(req, res) {
  if (!TIPOS_REPORTE.includes(req.params.tipo)) { res.status(404).json({ error: 'Formulario no válido' }); return null; }
  const v = viviendaConAcceso(req, req.params.id);
  if (!v) { res.status(404).json({ error: 'Proyecto no encontrado o sin acceso' }); return null; }
  return v;
}

r.put('/:id/reportes/:tipo', (req, res) => {
  const v = validarRuta(req, res); if (!v) return;
  if (!puedeCapturar(req, v)) return res.status(403).json({ error: 'Solo el contratista asignado puede llenar este formulario' });
  const actual = cargarReporte(req.params.tipo, v.id);
  if (actual?.estado === 'enviado') return res.status(409).json({ error: 'Este formulario ya fue enviado' });
  if (req.params.tipo === 'preentrega' && cargarReporte('recibido', v.id)?.estado !== 'enviado') {
    return res.status(409).json({ error: 'Primero envía el Recibido de Obra' });
  }
  res.json(guardarBorrador(req.params.tipo, v, req.user, req.body || {}));
});

function conteoFotos(viviendaId, tipo) {
  const rows = getDb().prepare('SELECT area, COUNT(*) AS n FROM fotos WHERE vivienda_id = ? AND reporte_tipo = ? GROUP BY area').all(viviendaId, tipo);
  return Object.fromEntries(rows.map((x) => [x.area, x.n]));
}

r.post('/:id/reportes/:tipo/enviar', (req, res) => {
  const v = validarRuta(req, res); if (!v) return;
  const tipo = req.params.tipo;
  if (!puedeCapturar(req, v)) return res.status(403).json({ error: 'Solo el contratista asignado puede enviar este formulario' });
  if (cargarReporte(tipo, v.id)?.estado === 'enviado') return res.status(409).json({ error: 'Este formulario ya fue enviado' });
  if (tipo === 'preentrega' && cargarReporte('recibido', v.id)?.estado !== 'enviado') {
    return res.status(409).json({ error: 'Primero envía el Recibido de Obra' });
  }
  const db = getDb();
  let rep;
  const tx = db.transaction(() => {
    rep = guardarBorrador(tipo, v, req.user, req.body || {});
    const errores = validarReporte(tipo, rep, conteoFotos(v.id, tipo), v.tipo_obra);
    if (errores.length) { const e = new Error('validacion'); e.errores = errores; throw e; }
    if (tipo === 'preentrega' && v.tipo_obra === 'cascaron') {
      db.prepare('UPDATE reportes_preentrega SET fecha_entrega = NULL WHERE id = ?').run(rep.id);
    }
    db.prepare(`UPDATE ${tabla(tipo)} SET estado = 'enviado', enviado_en = ?, capturado_por = ?, tipo_obra_al_enviar = ? WHERE id = ?`)
      .run(now(), req.user.id, v.tipo_obra, rep.id);

    const nombreForm = tipo === 'recibido' ? 'Recibido de Obra' : tipoCierre(v.tipo_obra).corto;
    registrarHistorial({ viviendaId: v.id, user: req.user, accion: `Envío de ${nombreForm}` });

    // Avance automático de estatus
    let nuevoEstatus = null;
    if (tipo === 'recibido' && v.estatus === 'en_programacion') nuevoEstatus = 'en_proceso';
    if (tipo === 'preentrega') nuevoEstatus = v.tipo_obra === 'cascaron' ? 'terminado_cascaron' : (v.estatus === 'entregada' ? null : 'terminada');
    if (nuevoEstatus && nuevoEstatus !== v.estatus) {
      db.prepare('UPDATE viviendas SET estatus = ?, actualizado_en = ? WHERE id = ?').run(nuevoEstatus, now(), v.id);
      registrarHistorial({ viviendaId: v.id, user: req.user, accion: 'Cambio de estatus (automático por envío)', campo: 'estatus',
        anterior: ESTATUS[v.estatus], nuevo: ESTATUS[nuevoEstatus] });
    }
    if (tipo === 'recibido' && !v.fecha_inicio) {
      db.prepare('UPDATE viviendas SET fecha_inicio = ? WHERE id = ?').run(rep.fecha_recepcion, v.id);
    }
    if (tipo === 'preentrega' && !v.fecha_termino) {
      db.prepare('UPDATE viviendas SET fecha_termino = ? WHERE id = ?').run(rep.fecha_termino, v.id);
    }

    notificarAdmins({ vivienda: v, tipo, mensaje: `Nuevo ${nombreForm}: ${v.domicilio} (por ${req.user.nombre})` });

    if (tipo === 'recibido' && rep.material_extra === 'si') {
      db.prepare("INSERT INTO solicitudes_material_extra (vivienda_id, origen, lista, motivo, solicitado_por) VALUES (?, 'recibido', ?, ?, ?)")
        .run(v.id, rep.material_lista, rep.material_motivo || '', req.user.id);
      registrarHistorial({ viviendaId: v.id, user: req.user, accion: 'Solicitud de material extra', detalle: rep.material_lista });
      notificarAdmins({ vivienda: v, tipo: 'material', mensaje: `Solicitud de material extra: ${v.domicilio} (por ${req.user.nombre})` });
    }
  });
  try { tx(); } catch (e) {
    if (e.errores) return res.status(422).json({ error: 'Faltan datos obligatorios', errores: e.errores });
    throw e;
  }
  res.json(cargarReporte(tipo, v.id));
});

// Admin: reabrir un formulario enviado para corrección (no borra respuestas ni fotos).
r.post('/:id/reportes/:tipo/reabrir', requiereAdmin, (req, res) => {
  const v = validarRuta(req, res); if (!v) return;
  const rep = cargarReporte(req.params.tipo, v.id);
  if (rep?.estado !== 'enviado') return res.status(409).json({ error: 'El formulario no está enviado' });
  getDb().prepare(`UPDATE ${tabla(req.params.tipo)} SET estado = 'borrador', actualizado_en = ? WHERE id = ?`).run(now(), rep.id);
  registrarHistorial({ viviendaId: v.id, user: req.user, accion: `Reapertura de ${req.params.tipo === 'recibido' ? 'Recibido de Obra' : 'Pre-entrega / Cierre'} para corrección`,
    detalle: String(req.body?.motivo || '') || null });
  res.json(cargarReporte(req.params.tipo, v.id));
});

// ---------- Fotos ----------
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 1 } });

r.post('/:id/fotos', upload.single('foto'), async (req, res) => {
  const v = viviendaConAcceso(req, req.params.id);
  if (!v) return res.status(404).json({ error: 'Proyecto no encontrado o sin acceso' });
  if (!puedeCapturar(req, v)) return res.status(403).json({ error: 'Solo el contratista asignado puede subir fotos' });
  const tipo = req.body?.reporte_tipo;
  const area = req.body?.area;
  if (!TIPOS_REPORTE.includes(tipo) || !AREAS_FOTO.some((a) => a.clave === area)) return res.status(400).json({ error: 'Área de foto no válida' });
  if (cargarReporte(tipo, v.id)?.estado === 'enviado') return res.status(409).json({ error: 'El formulario ya fue enviado' });
  if (!req.file) return res.status(400).json({ error: 'No se recibió la foto' });
  let full, thumb, meta;
  try {
    const base = sharp(req.file.buffer, { failOn: 'none' }).rotate();
    full = await base.clone().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 78, mozjpeg: true }).toBuffer({ resolveWithObject: true });
    thumb = await base.clone().resize({ width: 420, height: 420, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 70 }).toBuffer();
    meta = full.info;
  } catch {
    return res.status(400).json({ error: 'El archivo no es una imagen válida (usa JPG o PNG)' });
  }
  const key = `viviendas/${v.id}/${tipo}/${area}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  await storage.guardar(`${key}.jpg`, full.data);
  await storage.guardar(`${key}_t.jpg`, thumb);
  const info = getDb().prepare(`INSERT INTO fotos (vivienda_id, reporte_tipo, area, archivo, miniatura, ancho, alto, bytes, subido_por)
    VALUES (?,?,?,?,?,?,?,?,?)`).run(v.id, tipo, area, `${key}.jpg`, `${key}_t.jpg`, meta.width, meta.height, full.data.length, req.user.id);
  res.status(201).json({ id: info.lastInsertRowid, reporte_tipo: tipo, area, ancho: meta.width, alto: meta.height });
});

// ---------- Material extra adicional (contratista) ----------
r.post('/:id/material', (req, res) => {
  const v = viviendaConAcceso(req, req.params.id);
  if (!v) return res.status(404).json({ error: 'Proyecto no encontrado o sin acceso' });
  if (!puedeCapturar(req, v)) return res.status(403).json({ error: 'Solo el contratista asignado puede solicitar material' });
  const lista = String(req.body?.lista || '').trim();
  if (!lista) return res.status(400).json({ error: 'Escribe la lista de material (concepto y cantidad)' });
  const motivo = String(req.body?.motivo || '').trim();
  const info = getDb().prepare("INSERT INTO solicitudes_material_extra (vivienda_id, origen, lista, motivo, solicitado_por) VALUES (?, 'adicional', ?, ?, ?)")
    .run(v.id, lista, motivo, req.user.id);
  registrarHistorial({ viviendaId: v.id, user: req.user, accion: 'Solicitud de material extra (adicional)', detalle: lista });
  notificarAdmins({ vivienda: v, tipo: 'material', mensaje: `Solicitud de material extra: ${v.domicilio} (por ${req.user.nombre})` });
  res.status(201).json(getDb().prepare('SELECT * FROM solicitudes_material_extra WHERE id = ?').get(info.lastInsertRowid));
});

export default r;
