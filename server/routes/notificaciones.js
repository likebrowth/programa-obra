import { Router } from 'express';
import { getDb } from '../db.js';
import { requiereSesion } from '../auth.js';

const r = Router();
r.use(requiereSesion);

r.get('/', (req, res) => {
  const items = getDb().prepare(`SELECT n.*, v.domicilio FROM notificaciones n LEFT JOIN viviendas v ON v.id = n.vivienda_id
    WHERE n.usuario_id = ? ORDER BY n.id DESC LIMIT 100`).all(req.user.id);
  const noLeidas = getDb().prepare('SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND leida = 0').get(req.user.id).n;
  res.json({ items, noLeidas });
});

r.post('/leer', (req, res) => {
  getDb().prepare('UPDATE notificaciones SET leida = 1 WHERE usuario_id = ?').run(req.user.id);
  res.json({ ok: true });
});

export default r;
