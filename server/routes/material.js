import { Router } from 'express';
import { getDb, now } from '../db.js';
import { requiereSesion, requiereAdmin } from '../auth.js';
import { registrarHistorial, notificarUsuario } from '../servicios.js';
import { ESTATUS_MATERIAL } from '../../shared/catalogo.js';

const r = Router();
r.use(requiereSesion);

r.get('/', (req, res) => {
  const cond = [];
  const params = [];
  if (req.user.rol !== 'admin') { cond.push('v.contratista_id = ?'); params.push(req.user.id); }
  if (req.query.estatus) { cond.push('m.estatus = ?'); params.push(String(req.query.estatus)); }
  const rows = getDb().prepare(`
    SELECT m.*, v.domicilio, v.colonia, v.tipo_obra, c.nombre AS contratista_nombre, s.nombre AS solicitado_por_nombre,
           a.nombre AS revisado_por_nombre
    FROM solicitudes_material_extra m
    JOIN viviendas v ON v.id = m.vivienda_id
    LEFT JOIN usuarios c ON c.id = v.contratista_id
    LEFT JOIN usuarios s ON s.id = m.solicitado_por
    LEFT JOIN usuarios a ON a.id = m.revisado_por
    WHERE ${cond.join(' AND ') || '1=1'}
    ORDER BY CASE m.estatus WHEN 'pendiente' THEN 0 ELSE 1 END, m.creado_en DESC`).all(...params);
  res.json(rows);
});

r.patch('/:id', requiereAdmin, (req, res) => {
  const db = getDb();
  const m = db.prepare('SELECT m.*, v.domicilio, v.contratista_id FROM solicitudes_material_extra m JOIN viviendas v ON v.id = m.vivienda_id WHERE m.id = ?')
    .get(Number(req.params.id));
  if (!m) return res.status(404).json({ error: 'Solicitud no encontrada' });
  const estatus = req.body?.estatus ?? m.estatus;
  if (!(estatus in ESTATUS_MATERIAL)) return res.status(400).json({ error: 'Estatus no válido' });
  const comentario = req.body?.comentario_admin != null ? String(req.body.comentario_admin).trim() : m.comentario_admin;
  db.prepare('UPDATE solicitudes_material_extra SET estatus = ?, comentario_admin = ?, revisado_por = ?, revisado_en = ? WHERE id = ?')
    .run(estatus, comentario, req.user.id, now(), m.id);
  if (estatus !== m.estatus) {
    registrarHistorial({ viviendaId: m.vivienda_id, user: req.user, accion: 'Cambio de estatus de material extra', campo: 'material_extra',
      anterior: ESTATUS_MATERIAL[m.estatus], nuevo: ESTATUS_MATERIAL[estatus], detalle: comentario || null });
    notificarUsuario(m.contratista_id, { vivienda: { id: m.vivienda_id }, tipo: 'material',
      mensaje: `Tu solicitud de material extra en ${m.domicilio} está: ${ESTATUS_MATERIAL[estatus]}` });
  }
  res.json(db.prepare('SELECT * FROM solicitudes_material_extra WHERE id = ?').get(m.id));
});

export default r;
