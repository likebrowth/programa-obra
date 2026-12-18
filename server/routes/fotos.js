import { Router } from 'express';
import { getDb } from '../db.js';
import { requiereSesion, viviendaConAcceso } from '../auth.js';
import * as storage from '../storage.js';

const r = Router();
r.use(requiereSesion);

function fotoConAcceso(req) {
  const f = getDb().prepare('SELECT * FROM fotos WHERE id = ?').get(Number(req.params.id));
  if (!f) return null;
  const v = viviendaConAcceso(req, f.vivienda_id);
  return v ? { f, v } : null;
}

r.get('/:id', async (req, res) => {
  const x = fotoConAcceso(req);
  if (!x) return res.status(404).end();
  try {
    const buf = await storage.leer(req.query.t ? x.f.miniatura : x.f.archivo);
    res.set('Content-Type', 'image/jpeg').set('Cache-Control', 'private, max-age=86400').send(buf);
  } catch {
    res.status(404).end();
  }
});

r.delete('/:id', async (req, res) => {
  const x = fotoConAcceso(req);
  if (!x) return res.status(404).json({ error: 'Foto no encontrada' });
  if (req.user.rol !== 'contratista' || x.v.contratista_id !== req.user.id) return res.status(403).json({ error: 'Sin permiso' });
  const tabla = x.f.reporte_tipo === 'recibido' ? 'reportes_recibido' : 'reportes_preentrega';
  const rep = getDb().prepare(`SELECT estado FROM ${tabla} WHERE vivienda_id = ?`).get(x.v.id);
  if (rep?.estado === 'enviado') return res.status(409).json({ error: 'El formulario ya fue enviado; las fotos no se pueden borrar' });
  getDb().prepare('DELETE FROM fotos WHERE id = ?').run(x.f.id);
  await storage.borrar(x.f.archivo);
  await storage.borrar(x.f.miniatura);
  res.json({ ok: true });
});

export default r;
