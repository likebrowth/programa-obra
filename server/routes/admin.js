import { Router } from 'express';
import ExcelJS from 'exceljs';
import { getDb } from '../db.js';
import { requiereAdmin } from '../auth.js';
import { enviarCorreo, destinatariosAvisos } from '../servicios.js';
import { setConfig } from '../db.js';
import { config } from '../config.js';
import { generarPdf, nombreArchivo, fmtFechaHora } from '../pdf.js';
import { resumenSQL, decorar } from './viviendas.js';
import { TIPOS_OBRA, ESTATUS, tipoCierre, RECIBIDO_SECCIONES, PREENTREGA_SECCIONES, itemsDe } from '../../shared/catalogo.js';

const r = Router();
r.use(requiereAdmin);

const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Hermosillo' }).format(new Date());

const esCorreo = (x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x);
const limpiar = (lista) => [...new Set((Array.isArray(lista) ? lista : String(lista || '').split(/[,;\s]+/))
  .map((x) => String(x).trim().toLowerCase()).filter(Boolean))];

// Configuración de correo: a quién llegan los avisos y cómo está configurado el envío
r.get('/correo', (_req, res) => {
  res.json({
    destinatarios: destinatariosAvisos(),
    remitente: config.smtp.from,
    proveedor: config.resendKey ? 'Resend' : config.smtp.host ? 'SMTP' : null,
  });
});

r.put('/correo', (req, res) => {
  const lista = limpiar(req.body?.destinatarios);
  const malos = lista.filter((x) => !esCorreo(x));
  if (malos.length) return res.status(400).json({ error: `Correo no válido: ${malos.join(', ')}` });
  if (!lista.length) return res.status(400).json({ error: 'Agrega al menos un correo' });
  setConfig('correos_avisos', lista);
  res.json({ destinatarios: lista });
});

// Prueba de envío: a los correos que se escriban (o a los destinatarios de avisos si se deja vacío)
r.post('/correo-prueba', async (req, res) => {
  const para = limpiar(req.body?.para);
  const destino = para.length ? para : destinatariosAvisos();
  const malos = destino.filter((x) => !esCorreo(x));
  if (malos.length) return res.status(400).json({ ok: false, detalle: `Correo no válido: ${malos.join(', ')}` });
  const r2 = await enviarCorreo(destino, '[Casas 10X Obra] Correo de prueba',
    `Correo de prueba enviado por ${req.user.nombre} desde el Sistema de Control de Obra Casas 10X.\n\nSi lo recibes, las notificaciones automáticas ya funcionan.`);
  res.status(r2.ok ? 200 : 502).json({ ...r2, para: destino });
});

// Panel de alertas
r.get('/alertas', (_req, res) => {
  const vivs = getDb().prepare(resumenSQL()).all().map(decorar);
  const h = hoy();
  const cerrada = (v) => ['entregada', 'terminado_cascaron'].includes(v.estatus) || v.preentrega_estado === 'enviado';
  const alertas = {
    recibido_pendiente: vivs.filter((v) => v.recibido_estado !== 'enviado' && !cerrada(v)),
    preentrega_pendiente: vivs.filter((v) => v.recibido_estado === 'enviado' && v.preentrega_estado !== 'enviado'),
    material_sin_revisar: vivs.filter((v) => v.material_pendiente > 0),
    fechas_vencidas: vivs.filter((v) => !cerrada(v) && (
      (v.fecha_termino && v.fecha_termino < h) || (v.fecha_estimada_termino && v.fecha_estimada_termino < h))),
  };
  const resumen = Object.fromEntries(Object.entries(alertas).map(([k, l]) => [k, l.length]));
  const porEstatus = {};
  for (const v of vivs) porEstatus[v.estatus] = (porEstatus[v.estatus] || 0) + 1;
  res.json({ resumen, alertas, total: vivs.length, porEstatus });
});

// PDFs: recibido | preentrega | expediente
r.get('/viviendas/:id/pdf/:tipo', async (req, res, next) => {
  const tipo = req.params.tipo;
  if (!['recibido', 'preentrega', 'expediente'].includes(tipo)) return res.status(404).json({ error: 'Tipo de PDF no válido' });
  const v = getDb().prepare('SELECT * FROM viviendas WHERE id = ?').get(Number(req.params.id));
  if (!v) return res.status(404).json({ error: 'Vivienda no encontrada' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${req.query.ver ? 'inline' : 'attachment'}; filename="${nombreArchivo(v, tipo)}"`);
  try { await generarPdf(v.id, tipo, res); } catch (e) { next(e); }
});

// Exportación del concentrado general
function filasConcentrado() {
  const db = getDb();
  const vivs = db.prepare(resumenSQL() + ' ORDER BY v.domicilio').all();
  const rr = Object.fromEntries(db.prepare('SELECT * FROM reportes_recibido').all().map((x) => [x.vivienda_id, { ...x, respuestas: JSON.parse(x.respuestas) }]));
  const rp = Object.fromEntries(db.prepare('SELECT * FROM reportes_preentrega').all().map((x) => [x.vivienda_id, { ...x, respuestas: JSON.parse(x.respuestas) }]));
  const itemsR = itemsDe(RECIBIDO_SECCIONES);
  const itemsP = itemsDe(PREENTREGA_SECCIONES);
  const cols = [
    ['Folio', (v) => `C10X-${String(v.id).padStart(5, '0')}`],
    ['Domicilio', (v) => v.domicilio],
    ['Colonia', (v) => v.colonia],
    ['Contratista', (v) => v.contratista_nombre || 'Sin asignar'],
    ['Tipo de obra', (v) => TIPOS_OBRA[v.tipo_obra]],
    ['Tipo de cierre', (v) => tipoCierre(v.tipo_obra).largo],
    ['Observaciones especiales', (v) => v.observaciones_especiales],
    ['Estatus', (v) => ESTATUS[v.estatus]],
    ['Fecha inicio', (v) => v.fecha_inicio || ''],
    ['Fecha término', (v) => v.fecha_termino || ''],
    ['Recibido', (v) => (rr[v.id]?.estado === 'enviado' ? 'Enviado' : rr[v.id] ? 'Borrador' : 'Pendiente')],
    ['Recibido enviado el', (v) => (rr[v.id]?.enviado_en ? fmtFechaHora(rr[v.id].enviado_en) : '')],
    ['Fecha recepción', (v) => rr[v.id]?.fecha_recepcion || ''],
    ['Fecha estimada término', (v) => rr[v.id]?.fecha_estimada_termino || ''],
    ['Fotos obligatorias Recibido (de 7)', (v) => v.fotos_recibido],
    ['Escombro por retirar', (v) => ({ si: 'Sí', no: 'No' }[rr[v.id]?.escombro] || '')],
    ['Material extra', (v) => ({ si: 'Sí', no: 'No' }[rr[v.id]?.material_extra] || '')],
    ['Solicitudes material pendientes', (v) => v.material_pendiente],
    ['Pre-entrega / Cierre', (v) => (rp[v.id]?.estado === 'enviado' ? 'Enviado' : rp[v.id] ? 'Borrador' : 'Pendiente')],
    ['Pre-entrega enviada el', (v) => (rp[v.id]?.enviado_en ? fmtFechaHora(rp[v.id].enviado_en) : '')],
    ['Fecha término (Pre-entrega)', (v) => rp[v.id]?.fecha_termino || ''],
    ['Fecha entrega', (v) => rp[v.id]?.fecha_entrega || ''],
    ['Fotos obligatorias Pre-entrega (de 7)', (v) => v.fotos_preentrega],
    ['Recibido: conceptos FALTA', (v) => itemsR.filter((i) => rr[v.id]?.respuestas[i.id] === 'falta').length],
    ['Pre-entrega: conceptos NO CUMPLE', (v) => itemsP.filter((i) => rp[v.id]?.respuestas[i.id] === 'no_cumple').length],
    ...itemsR.map((i) => [`R · ${i.texto}`, (v) => ({ tiene: 'TIENE', falta: 'FALTA' }[rr[v.id]?.respuestas[i.id]] || '')]),
    ...itemsP.map((i) => [`P · ${i.texto}`, (v) => ({ cumple: 'CUMPLE', no_cumple: 'NO CUMPLE' }[rp[v.id]?.respuestas[i.id]] || '')]),
  ];
  return { encabezados: cols.map((c) => c[0]), filas: vivs.map((v) => cols.map((c) => c[1](v) ?? '')) };
}

r.get('/export.csv', (_req, res) => {
  const { encabezados, filas } = filasConcentrado();
  const esc = (x) => `"${String(x).replace(/"/g, '""')}"`;
  const csv = '\uFEFF' + [encabezados, ...filas].map((f) => f.map(esc).join(',')).join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="Casas10X_Concentrado_${hoy()}.csv"`);
  res.send(csv);
});

r.get('/export.xlsx', async (_req, res) => {
  const { encabezados, filas } = filasConcentrado();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Casas 10X';
  const ws = wb.addWorksheet('Concentrado', { views: [{ state: 'frozen', xSplit: 2, ySplit: 1 }] });
  ws.addRow(encabezados);
  filas.forEach((f) => ws.addRow(f));
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF141414' } };
  ws.getRow(1).alignment = { wrapText: true, vertical: 'middle' };
  ws.getRow(1).height = 42;
  ws.columns.forEach((c, i) => { c.width = i < 2 ? 28 : 18; });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: encabezados.length } };
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="Casas10X_Concentrado_${hoy()}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

export default r;
