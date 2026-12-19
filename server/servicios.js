import nodemailer from 'nodemailer';
import { config } from './config.js';
import { getDb, getConfig } from './db.js';

export function registrarHistorial({ viviendaId, user, accion, campo = null, anterior = null, nuevo = null, detalle = null }) {
  getDb().prepare(`INSERT INTO historial (vivienda_id, usuario_id, usuario_nombre, accion, campo, valor_anterior, valor_nuevo, detalle)
    VALUES (?,?,?,?,?,?,?,?)`).run(viviendaId, user?.id ?? null, user ? `${user.nombre} (${user.email})` : 'Sistema',
    accion, campo, anterior == null ? null : String(anterior), nuevo == null ? null : String(nuevo), detalle);
}

let transport;
function mailer() {
  if (!config.smtp.host) return null;
  if (!transport) {
    transport = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    });
  }
  return transport;
}

export const correosEnviados = []; // útil para pruebas / diagnóstico

export async function enviarCorreo(to, subject, text) {
  correosEnviados.push({ to, subject, text });
  if (correosEnviados.length > 50) correosEnviados.shift();
  if (config.resendKey) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: config.smtp.from, to, subject, text }),
      });
      if (!r.ok) {
        const detalle = `Resend ${r.status}: ${await r.text()}`;
        console.error('[correo]', detalle);
        return { ok: false, detalle };
      }
      return { ok: true, via: 'resend' };
    } catch (e) {
      console.error('[correo] Error al enviar con Resend:', e.message);
      return { ok: false, detalle: e.message };
    }
  }
  const t = mailer();
  if (!t) {
    console.log(`[correo:simulado] → ${to.join(', ')} | ${subject}`);
    return { ok: false, detalle: 'Correo no configurado (falta RESEND_API_KEY o SMTP_HOST)' };
  }
  try {
    await t.sendMail({ from: config.smtp.from, to: to.join(', '), subject, text });
    return { ok: true, via: 'smtp' };
  } catch (e) {
    console.error('[correo] Error al enviar:', e.message);
    return { ok: false, detalle: e.message };
  }
}

// Correos que reciben los avisos automáticos (editable en Alertas y reportes; por defecto Danna y Jennifer).
export function destinatariosAvisos() {
  return getConfig('correos_avisos', config.adminEmails);
}

// Aviso en plataforma + correo a administración (Danna y Jennifer).
export function notificarAdmins({ vivienda, tipo, mensaje }) {
  const db = getDb();
  const admins = db.prepare("SELECT id, email FROM usuarios WHERE rol = 'admin' AND activo = 1").all()
    .filter((a) => config.adminEmails.includes(a.email.toLowerCase()));
  const ins = db.prepare('INSERT INTO notificaciones (usuario_id, vivienda_id, tipo, mensaje) VALUES (?,?,?,?)');
  for (const a of admins) ins.run(a.id, vivienda?.id ?? null, tipo, mensaje);
  const link = config.appUrl && vivienda ? `\n\nAbrir expediente: ${config.appUrl}/admin/proyectos/${vivienda.id}` : '';
  enviarCorreo(destinatariosAvisos(), `[Casas 10X Obra] ${mensaje}`, `${mensaje}${link}\n\n— Sistema de Control de Obra Casas 10X`);
}

export function notificarUsuario(usuarioId, { vivienda, tipo, mensaje }) {
  if (!usuarioId) return;
  getDb().prepare('INSERT INTO notificaciones (usuario_id, vivienda_id, tipo, mensaje) VALUES (?,?,?,?)')
    .run(usuarioId, vivienda?.id ?? null, tipo, mensaje);
}
