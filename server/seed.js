// Alta de administradoras (siempre) y datos de ejemplo (opcional: SEED_DEMO=true o `npm run seed`).
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { getDb, now, normalizarDomicilio } from './db.js';
import { config } from './config.js';
import { hashPassword } from './auth.js';
import { registrarHistorial } from './servicios.js';
import * as storage from './storage.js';
import { RECIBIDO_SECCIONES, PREENTREGA_SECCIONES, AREAS_FOTO, itemsDe } from '../shared/catalogo.js';

const NOMBRES_ADMIN = { 'danna@casas10x.com': 'Danna Garcia', 'jennifer@casas10x.com': 'Jennifer' };

export function asegurarAdmins() {
  const db = getDb();
  const pass = process.env.ADMIN_PASSWORD || 'Casas10x2026!';
  for (const email of config.adminEmails) {
    const u = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
    if (!u) {
      db.prepare("INSERT INTO usuarios (email, nombre, rol, password_hash) VALUES (?,?,'admin',?)")
        .run(email, NOMBRES_ADMIN[email] || email.split('@')[0], hashPassword(pass));
      console.log(`[seed] Administradora creada: ${email}`);
    } else if (u.rol !== 'admin') {
      db.prepare("UPDATE usuarios SET rol = 'admin' WHERE id = ?").run(u.id);
    }
  }
  // Nadie fuera de la lista autorizada conserva el rol admin.
  const lista = config.adminEmails.map(() => '?').join(',');
  db.prepare(`UPDATE usuarios SET rol = 'contratista' WHERE rol = 'admin' AND lower(email) NOT IN (${lista})`).run(...config.adminEmails);
}

const COLORES = { '3.1': '#C9DDEB', '3.2': '#D7E8C9', '3.3': '#EDE3D6', '3.4': '#F2E1E1', '3.5': '#DCE6EE', '3.6': '#EDE5D8', '3.7': '#E6E0EC', '3.8': '#DADADA' };

async function fotoDemo(area, etapa) {
  const a = AREAS_FOTO.find((x) => x.clave === area);
  const fondo = etapa === 'recibido' ? COLORES[area] : '#FFFFFF';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900">
    <rect width="1200" height="900" fill="${fondo}"/>
    <rect x="0" y="620" width="1200" height="280" fill="${etapa === 'recibido' ? '#BFAE98' : '#D8CFC2'}"/>
    <rect x="380" y="260" width="440" height="360" fill="${etapa === 'recibido' ? '#E8DCC8' : '#F7F3EC'}" stroke="#8B6B4A" stroke-width="6"/>
    <polygon points="350,270 600,120 850,270" fill="${etapa === 'recibido' ? '#8E4B3A' : '#ED1C24'}"/>
    <rect x="560" y="450" width="80" height="170" fill="#6B4A2E"/>
    <text x="600" y="80" font-family="Arial" font-size="56" font-weight="bold" text-anchor="middle" fill="#141414">${a.clave} ${a.corto}</text>
    <text x="600" y="800" font-family="Arial" font-size="44" text-anchor="middle" fill="#141414">${etapa === 'recibido' ? 'ANTES · Recibido de Obra' : 'DESPUÉS · Casa terminada'} (foto de ejemplo)</text>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 75 }).toBuffer();
}

async function agregarFotos(viviendaId, tipo, userId, incluirOpcional = true) {
  const db = getDb();
  for (const a of AREAS_FOTO) {
    if (!a.obligatoria && !incluirOpcional) continue;
    const buf = await fotoDemo(a.clave, tipo);
    const thumb = await sharp(buf).resize(420).jpeg({ quality: 70 }).toBuffer();
    const key = `viviendas/${viviendaId}/${tipo}/${a.clave}-demo`;
    await storage.guardar(`${key}.jpg`, buf);
    await storage.guardar(`${key}_t.jpg`, thumb);
    db.prepare(`INSERT INTO fotos (vivienda_id, reporte_tipo, area, archivo, miniatura, ancho, alto, bytes, subido_por)
      VALUES (?,?,?,?,?,1200,900,?,?)`).run(viviendaId, tipo, a.clave, `${key}.jpg`, `${key}_t.jpg`, buf.length, userId);
  }
}

const todas = (secciones, v, excepciones = {}) => Object.fromEntries(itemsDe(secciones).map((i) => [i.id, excepciones[i.id] || v]));

export async function cargarDemo() {
  const db = getDb();
  if (db.prepare('SELECT COUNT(*) AS n FROM viviendas').get().n > 0) {
    console.log('[seed] Ya existen viviendas; no se cargan datos de ejemplo.');
    return;
  }
  const passC = process.env.DEMO_CONTRATISTA_PASSWORD || 'Contratista2026!';
  const contratistas = {};
  for (const [usuario, nombre] of [['perla@casas10x.com', 'Perla'], ['isaac@casas10x.com', 'Isaac'],
    ['vicente@casas10x.com', 'Vicente'], ['sergio@casas10x.com', 'Sergio']]) {
    const ex = db.prepare('SELECT id FROM usuarios WHERE email = ?').get(usuario);
    contratistas[nombre] = ex ? ex.id : db.prepare("INSERT INTO usuarios (email, nombre, rol, password_hash, telefono) VALUES (?,?,'contratista',?, '662 000 0000')")
      .run(usuario, nombre, hashPassword(passC)).lastInsertRowid;
  }
  const danna = db.prepare("SELECT * FROM usuarios WHERE email = 'danna@casas10x.com'").get();
  const viviendas = [
    { d: 'Asiria Sur 17A', c: 'Villa Bonita', k: 'Perla', t: 'completa', e: 'en_proceso', i: '2026-12-01', f: '2027-01-15', obs: 'Recámara extra' },
    { d: 'Zarandona 81', c: 'Las Minitas', k: 'Perla', t: 'cascaron', e: 'en_programacion', i: '2026-12-20', f: '2027-01-30', obs: '' },
    { d: 'Santa Marta 35', c: 'Santa Fe', k: 'Isaac', t: 'completa', e: 'en_proceso', i: '2026-11-01', f: '2026-12-10', obs: 'Banqueta' },
    { d: 'Flor de Canela 9A', c: 'Los Lagos', k: 'Vicente', t: 'completa', e: 'en_proceso', i: '2026-10-01', f: '2026-11-20', obs: '' },
    { d: 'Venado Bura 36', c: 'Real del Arco', k: 'Sergio', t: 'cascaron', e: 'en_proceso', i: '2026-10-15', f: '2026-11-30', obs: 'Casa quemada' },
  ];
  const ids = {};
  for (const x of viviendas) {
    ids[x.d] = db.prepare(`INSERT INTO viviendas (domicilio, domicilio_normalizado, colonia, contratista_id, tipo_obra, observaciones_especiales,
      estatus, fecha_inicio, fecha_termino, creado_por) VALUES (?,?,?,?,?,?,?,?,?,?)`)
      .run(x.d, normalizarDomicilio(x.d), x.c, contratistas[x.k], x.t, x.obs, x.e, x.i, x.f, danna.id).lastInsertRowid;
    registrarHistorial({ viviendaId: ids[x.d], user: danna, accion: 'Alta de vivienda', detalle: `${x.d} (datos de ejemplo)` });
  }

  const recibido = async (dom, k, extra) => {
    const id = ids[dom];
    const u = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(contratistas[k]);
    await agregarFotos(id, 'recibido', u.id);
    db.prepare(`INSERT INTO reportes_recibido (vivienda_id, estado, fecha_recepcion, fecha_estimada_termino, respuestas, escombro,
      material_extra, material_lista, material_motivo, observaciones, tipo_obra_al_enviar, capturado_por, enviado_en)
      VALUES (?, 'enviado', ?, ?, ?, 'si', ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, '2026-12-01', '2027-01-10', JSON.stringify(todas(RECIBIDO_SECCIONES, 'tiene', { plo_azulejo: 'falta', plo_inodoro: 'falta', int_muros: 'falta' })),
        extra ? 'si' : 'no', extra ? '2 bultos de pega-azulejo\n1 llave mezcladora' : '',
        extra ? 'El baño tiene piezas de azulejo rotas que se deben reponer y la mezcladora actual no funciona.' : '',
        'Se recibe con escombro en patio trasero.', db.prepare('SELECT tipo_obra FROM viviendas WHERE id = ?').get(id).tipo_obra, u.id, now());
    registrarHistorial({ viviendaId: id, user: u, accion: 'Envío de Recibido de Obra' });
    if (extra) {
      db.prepare("INSERT INTO solicitudes_material_extra (vivienda_id, origen, lista, motivo, solicitado_por) VALUES (?, 'recibido', ?, ?, ?)")
        .run(id, '2 bultos de pega-azulejo\n1 llave mezcladora', 'El baño tiene piezas de azulejo rotas que se deben reponer y la mezcladora actual no funciona.', u.id);
    }
  };
  const preentrega = async (dom, k, conEntrega) => {
    const id = ids[dom];
    const u = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(contratistas[k]);
    await agregarFotos(id, 'preentrega', u.id);
    db.prepare(`INSERT INTO reportes_preentrega (vivienda_id, estado, fecha_termino, fecha_entrega, respuestas, observaciones,
      tipo_obra_al_enviar, capturado_por, enviado_en) VALUES (?, 'enviado', ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, '2026-12-12', conEntrega ? '2026-12-15' : null, JSON.stringify(todas(PREENTREGA_SECCIONES, 'cumple')),
        'Casa terminada conforme al estándar.', conEntrega ? 'completa' : 'cascaron', u.id, now());
    registrarHistorial({ viviendaId: id, user: u, accion: conEntrega ? 'Envío de Pre-entrega / Entrega a cliente' : 'Envío de Cierre / Terminado cascarón' });
  };

  await recibido('Asiria Sur 17A', 'Perla', true);
  await recibido('Santa Marta 35', 'Isaac', false);
  await preentrega('Santa Marta 35', 'Isaac', true);
  await recibido('Flor de Canela 9A', 'Vicente', false);
  await preentrega('Flor de Canela 9A', 'Vicente', true);
  await recibido('Venado Bura 36', 'Sergio', false);
  await preentrega('Venado Bura 36', 'Sergio', false);
  db.prepare("UPDATE viviendas SET estatus = 'terminada' WHERE id = ?").run(ids['Santa Marta 35']);
  db.prepare("UPDATE viviendas SET estatus = 'entregada' WHERE id = ?").run(ids['Flor de Canela 9A']);
  db.prepare("UPDATE viviendas SET estatus = 'terminado_cascaron' WHERE id = ?").run(ids['Venado Bura 36']);
  console.log('[seed] Datos de ejemplo cargados (5 viviendas, 4 contratistas).');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  getDb();
  asegurarAdmins();
  await cargarDemo();
}
