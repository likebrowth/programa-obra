import { Router } from 'express';
import { getDb } from '../db.js';
import { config } from '../config.js';
import { requiereAdmin, hashPassword, publicUser } from '../auth.js';

const r = Router();
r.use(requiereAdmin);

r.get('/', (_req, res) => {
  const rows = getDb().prepare(`
    SELECT u.*, (SELECT COUNT(*) FROM viviendas v WHERE v.contratista_id = u.id) AS viviendas
    FROM usuarios u ORDER BY u.rol, u.nombre`).all();
  res.json(rows.map((u) => ({ ...publicUser(u), viviendas: u.viviendas, ultimo_acceso: u.ultimo_acceso, creado_en: u.creado_en })));
});

// Solo se crean cuentas de contratista: el rol de Administración es exclusivo de Danna y Jennifer.
r.post('/', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const nombre = String(req.body?.nombre || '').trim();
  const telefono = String(req.body?.telefono || '').trim();
  const password = String(req.body?.password || '');
  if (!/^\S+@\S+\.\S+$/.test(email) && !/^[a-z0-9._-]{3,}$/.test(email)) return res.status(400).json({ error: 'Usuario/correo inválido' });
  if (!nombre) return res.status(400).json({ error: 'El nombre es obligatorio' });
  if (password.length < 8) return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres' });
  if (config.adminEmails.includes(email)) return res.status(400).json({ error: 'Ese usuario está reservado para Administración' });
  try {
    const info = getDb().prepare("INSERT INTO usuarios (email, nombre, telefono, rol, password_hash) VALUES (?,?,?,'contratista',?)")
      .run(email, nombre, telefono, hashPassword(password));
    res.status(201).json(publicUser(getDb().prepare('SELECT * FROM usuarios WHERE id = ?').get(info.lastInsertRowid)));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(409).json({ error: 'Ya existe un usuario con ese correo' });
    throw e;
  }
});

r.patch('/:id', (req, res) => {
  const db = getDb();
  const u = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(Number(req.params.id));
  if (!u) return res.status(404).json({ error: 'Usuario no encontrado' });
  if (u.rol === 'admin' && u.id !== req.user.id && req.body?.activo === false) {
    return res.status(400).json({ error: 'No se puede desactivar a otra administradora' });
  }
  const sets = [];
  const vals = [];
  if (req.body?.nombre != null) { sets.push('nombre = ?'); vals.push(String(req.body.nombre).trim()); }
  if (req.body?.telefono != null) { sets.push('telefono = ?'); vals.push(String(req.body.telefono).trim()); }
  if (req.body?.activo != null && u.rol === 'contratista') {
    sets.push('activo = ?', 'token_version = token_version + 1'); vals.push(req.body.activo ? 1 : 0);
  }
  if (req.body?.password) {
    if (String(req.body.password).length < 8) return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres' });
    sets.push('password_hash = ?', 'token_version = token_version + 1'); vals.push(hashPassword(String(req.body.password)));
  }
  if (sets.length) db.prepare(`UPDATE usuarios SET ${sets.join(', ')} WHERE id = ?`).run(...vals, u.id);
  res.json(publicUser(db.prepare('SELECT * FROM usuarios WHERE id = ?').get(u.id)));
});

export default r;
