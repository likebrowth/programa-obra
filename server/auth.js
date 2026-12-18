import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { config } from './config.js';
import { getDb } from './db.js';

export const COOKIE = 'c10x_sesion';

export const hashPassword = (p) => bcrypt.hashSync(p, 10);
export const checkPassword = (p, h) => bcrypt.compareSync(p, h);

export function emitirSesion(res, user) {
  const token = jwt.sign({ sub: user.id, v: user.token_version }, config.jwtSecret, { expiresIn: `${config.sessionHours}h` });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.env === 'production',
    maxAge: config.sessionHours * 3600 * 1000,
  });
}

export function publicUser(u) {
  return { id: u.id, email: u.email, nombre: u.nombre, telefono: u.telefono, rol: u.rol, activo: !!u.activo };
}

// Carga al usuario de la cookie (si es válida) en req.user.
export function cargarUsuario(req, _res, next) {
  const token = req.cookies?.[COOKIE];
  if (token) {
    try {
      const p = jwt.verify(token, config.jwtSecret);
      const u = getDb().prepare('SELECT * FROM usuarios WHERE id = ?').get(p.sub);
      if (u && u.activo && u.token_version === p.v) {
        // Defensa extra: el rol admin solo es válido para los correos autorizados.
        if (u.rol === 'admin' && !config.adminEmails.includes(u.email.toLowerCase())) u.rol = 'contratista';
        req.user = u;
      }
    } catch { /* token inválido o expirado */ }
  }
  next();
}

export function requiereSesion(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Inicia sesión para continuar' });
  next();
}

export function requiereAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Inicia sesión para continuar' });
  if (req.user.rol !== 'admin') return res.status(403).json({ error: 'Acceso exclusivo de Administración' });
  next();
}

// Devuelve la vivienda si el usuario tiene acceso (admin: todas; contratista: solo las asignadas).
export function viviendaConAcceso(req, id) {
  const v = getDb().prepare('SELECT * FROM viviendas WHERE id = ?').get(Number(id));
  if (!v) return null;
  if (req.user.rol === 'admin') return v;
  return v.contratista_id === req.user.id ? v : null;
}
