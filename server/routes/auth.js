import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { getDb, now } from '../db.js';
import { emitirSesion, checkPassword, hashPassword, publicUser, requiereSesion, COOKIE } from '../auth.js';

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Demasiados intentos. Espera unos minutos e intenta de nuevo.' } });

r.post('/login', limiter, (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const u = getDb().prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
  if (!u || !checkPassword(password, u.password_hash)) return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
  if (!u.activo) return res.status(403).json({ error: 'Tu cuenta está desactivada. Contacta a Administración.' });
  getDb().prepare('UPDATE usuarios SET ultimo_acceso = ? WHERE id = ?').run(now(), u.id);
  emitirSesion(res, u);
  res.json({ user: publicUser(u) });
});

r.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE);
  res.json({ ok: true });
});

r.get('/me', requiereSesion, (req, res) => res.json({ user: publicUser(req.user) }));

r.post('/cambiar-password', requiereSesion, (req, res) => {
  const { actual, nueva } = req.body || {};
  if (!checkPassword(String(actual || ''), req.user.password_hash)) return res.status(400).json({ error: 'La contraseña actual no es correcta' });
  if (String(nueva || '').length < 8) return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 8 caracteres' });
  getDb().prepare('UPDATE usuarios SET password_hash = ?, token_version = token_version + 1 WHERE id = ?')
    .run(hashPassword(String(nueva)), req.user.id);
  const u = getDb().prepare('SELECT * FROM usuarios WHERE id = ?').get(req.user.id);
  emitirSesion(res, u);
  res.json({ ok: true });
});

export default r;
