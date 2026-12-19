// Pruebas de integración: roles, aislamiento, validaciones, reglas de negocio, historial y PDFs.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import sharp from 'sharp';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'c10x-test-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = ':memory:';
process.env.ADMIN_PASSWORD = 'AdminPrueba123';

const { default: request } = await import('supertest');
const { crearApp } = await import('../server/app.js');
const { getDb } = await import('../server/db.js');
const { asegurarAdmins } = await import('../server/seed.js');
const { correosEnviados } = await import('../server/servicios.js');
const { RECIBIDO_SECCIONES, PREENTREGA_SECCIONES, AREAS_FOTO, itemsDe } = await import('../shared/catalogo.js');

const app = crearApp();
let danna, perla, isaac, casa, casaIsaac;
let jpg;

async function login(email, password) {
  const agent = request.agent(app);
  const r = await agent.post('/api/auth/login').send({ email, password });
  assert.equal(r.status, 200, `login ${email}: ${r.text}`);
  return agent;
}

before(async () => {
  getDb();
  asegurarAdmins();
  jpg = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#cc8844' } }).jpeg().toBuffer();
  danna = await login('danna@casas10x.com', 'AdminPrueba123');
  for (const [email, nombre] of [['perla@casas10x.com', 'Perla'], ['isaac@casas10x.com', 'Isaac']]) {
    const r = await danna.post('/api/usuarios').send({ email, nombre, password: 'Contratista123' });
    assert.equal(r.status, 201);
  }
  const cont = (await danna.get('/api/usuarios')).body.filter((u) => u.rol === 'contratista');
  const id = (n) => cont.find((c) => c.nombre === n).id;
  casa = (await danna.post('/api/viviendas').send({ domicilio: 'Asiria Sur 17A', colonia: 'Villa', tipo_obra: 'completa', contratista_id: id('Perla') })).body;
  casaIsaac = (await danna.post('/api/viviendas').send({ domicilio: 'Santa Marta 35', tipo_obra: 'cascaron', contratista_id: id('Isaac') })).body;
  perla = await login('perla@casas10x.com', 'Contratista123');
  isaac = await login('isaac@casas10x.com', 'Contratista123');
});

test('login rechaza contraseña incorrecta', async () => {
  const r = await request(app).post('/api/auth/login').send({ email: 'danna@casas10x.com', password: 'mal' });
  assert.equal(r.status, 401);
});

test('no se pueden crear administradores ni usar correos reservados', async () => {
  const r = await danna.post('/api/usuarios').send({ email: 'jennifer@casas10x.com', nombre: 'X', password: '12345678' });
  assert.equal(r.status, 400);
  const lista = (await danna.get('/api/usuarios')).body;
  assert.deepEqual(lista.filter((u) => u.rol === 'admin').map((u) => u.email).sort(), ['danna@casas10x.com', 'jennifer@casas10x.com']);
});

test('domicilio duplicado es rechazado (identificador único)', async () => {
  const r = await danna.post('/api/viviendas').send({ domicilio: 'asiria  sur 17-A', tipo_obra: 'completa' });
  assert.equal(r.status, 409);
});

test('contratista solo ve sus viviendas asignadas', async () => {
  const r = await perla.get('/api/viviendas');
  assert.deepEqual(r.body.map((v) => v.domicilio), ['Asiria Sur 17A']);
  assert.equal((await perla.get(`/api/viviendas/${casaIsaac.id}`)).status, 404);
  assert.equal((await perla.put(`/api/viviendas/${casaIsaac.id}/reportes/recibido`).send({})).status, 404);
});

test('contratista no accede a módulos de administración', async () => {
  for (const url of ['/api/usuarios', '/api/admin/alertas', `/api/admin/viviendas/${casa.id}/pdf/recibido`, '/api/admin/export.csv', `/api/viviendas/${casa.id}/historial`]) {
    assert.equal((await perla.get(url)).status, 403, url);
  }
  assert.equal((await perla.patch(`/api/viviendas/${casa.id}`).send({ tipo_obra: 'cascaron' })).status, 403);
  assert.equal((await perla.post('/api/viviendas').send({ domicilio: 'X', tipo_obra: 'completa' })).status, 403);
});

test('cascarón no admite estatus Entregada', async () => {
  const r = await danna.patch(`/api/viviendas/${casaIsaac.id}`).send({ estatus: 'entregada' });
  assert.equal(r.status, 400);
});

test('Pre-entrega bloqueada hasta enviar Recibido', async () => {
  const r = await perla.put(`/api/viviendas/${casa.id}/reportes/preentrega`).send({});
  assert.equal(r.status, 409);
});

test('envío de Recibido valida campos y 7 fotos obligatorias (3.7 opcional)', async () => {
  const respuestas = Object.fromEntries(itemsDe(RECIBIDO_SECCIONES).map((i) => [i.id, 'tiene']));
  const body = { fecha_recepcion: '2026-12-01', fecha_estimada_termino: '2027-01-10', respuestas, escombro: 'no', material_extra: 'si', material_lista: '' };
  let r = await perla.post(`/api/viviendas/${casa.id}/reportes/recibido/enviar`).send(body);
  assert.equal(r.status, 422);
  assert.ok(r.body.errores.some((e) => e.includes('4.2')));
  assert.ok(r.body.errores.some((e) => e.includes('3.1')));
  assert.ok(!r.body.errores.some((e) => e.includes('3.7')));

  // borrador se guarda
  r = await perla.put(`/api/viviendas/${casa.id}/reportes/recibido`).send({ observaciones: 'Borrador' });
  assert.equal(r.status, 200);
  assert.equal(r.body.estado, 'borrador');

  // Isaac no puede subir fotos a la casa de Perla
  assert.equal((await isaac.post(`/api/viviendas/${casa.id}/fotos`).field('reporte_tipo', 'recibido').field('area', '3.1').attach('foto', jpg, 'a.jpg')).status, 404);

  for (const a of AREAS_FOTO.filter((x) => x.obligatoria)) {
    const up = await perla.post(`/api/viviendas/${casa.id}/fotos`).field('reporte_tipo', 'recibido').field('area', a.clave).attach('foto', jpg, 'a.jpg');
    assert.equal(up.status, 201, up.text);
  }
  r = await perla.post(`/api/viviendas/${casa.id}/reportes/recibido/enviar`).send({ ...body, material_lista: '2 bultos de pega-azulejo' });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.estado, 'enviado');

  const v = (await danna.get(`/api/viviendas/${casa.id}`)).body;
  assert.equal(v.vivienda.estatus, 'en_proceso');
  assert.equal(v.material.length, 1);
  assert.equal(v.material[0].estatus, 'pendiente');
  assert.ok(correosEnviados.some((c) => c.subject.includes('Recibido de Obra')));
  assert.ok(correosEnviados.some((c) => c.subject.includes('material extra') && c.to.includes('jennifer@casas10x.com')));
  const notif = (await danna.get('/api/notificaciones')).body;
  assert.ok(notif.noLeidas >= 2);

  // no se puede reenviar ni borrar fotos de un reporte enviado
  assert.equal((await perla.post(`/api/viviendas/${casa.id}/reportes/recibido/enviar`).send(body)).status, 409);
  assert.equal((await perla.delete(`/api/fotos/${v.fotos[0].id}`)).status, 409);
});

test('cambio de tipo de obra conserva Recibido/fotos, ajusta cierre y queda en historial', async () => {
  const antes = (await danna.get(`/api/viviendas/${casa.id}`)).body;
  let r = await danna.patch(`/api/viviendas/${casa.id}`).send({ tipo_obra: 'cascaron' });
  assert.equal(r.status, 200);
  assert.equal(r.body.cierre.conEntrega, false);
  const despues = (await danna.get(`/api/viviendas/${casa.id}`)).body;
  assert.equal(despues.reportes.recibido.estado, 'enviado');
  assert.equal(despues.fotos.length, antes.fotos.length);
  const contr = (await perla.get(`/api/viviendas/${casa.id}`)).body;
  assert.equal(contr.vivienda.cierre.largo, 'Terminado cascarón (sin entrega al cliente)');
  r = await danna.patch(`/api/viviendas/${casa.id}`).send({ tipo_obra: 'completa' });
  const hist = (await danna.get(`/api/viviendas/${casa.id}/historial`)).body;
  const cambios = hist.filter((h) => h.accion === 'Cambio de tipo de obra');
  assert.equal(cambios.length, 2);
  assert.equal(cambios[1].valor_anterior, 'Obra completa');
  assert.equal(cambios[1].valor_nuevo, 'Cascarón');
  assert.match(cambios[0].usuario_nombre, /danna@casas10x.com/);
});

test('historial es inmutable', () => {
  assert.throws(() => getDb().prepare('UPDATE historial SET accion = ?').run('x'), /inmutable/);
  assert.throws(() => getDb().prepare('DELETE FROM historial').run(), /inmutable/);
});

test('cascarón: cierre sin fecha de entrega → Terminado cascarón', async () => {
  // Recibido de Isaac
  const respR = Object.fromEntries(itemsDe(RECIBIDO_SECCIONES).map((i) => [i.id, 'falta']));
  for (const tipo of ['recibido', 'preentrega']) {
    for (const a of AREAS_FOTO.filter((x) => x.obligatoria)) {
      await isaac.post(`/api/viviendas/${casaIsaac.id}/fotos`).field('reporte_tipo', tipo).field('area', a.clave).attach('foto', jpg, 'a.jpg');
      if (tipo === 'recibido' && a.clave === '3.8') {
        const r = await isaac.post(`/api/viviendas/${casaIsaac.id}/reportes/recibido/enviar`).send({ fecha_recepcion: '2026-12-01', fecha_estimada_termino: '2027-01-01', respuestas: respR, escombro: 'si', material_extra: 'no' });
        assert.equal(r.status, 200, r.text);
      }
    }
  }
  const respP = Object.fromEntries(itemsDe(PREENTREGA_SECCIONES).map((i) => [i.id, 'cumple']));
  const r = await isaac.post(`/api/viviendas/${casaIsaac.id}/reportes/preentrega/enviar`).send({ fecha_termino: '2026-12-15', respuestas: respP });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.fecha_entrega, null);
  const v = (await danna.get(`/api/viviendas/${casaIsaac.id}`)).body.vivienda;
  assert.equal(v.estatus, 'terminado_cascaron');
});

test('material extra: admin cambia estatus y contratista recibe aviso', async () => {
  const lista = (await danna.get('/api/material?estatus=pendiente')).body;
  assert.equal(lista.length, 1);
  const r = await danna.patch(`/api/material/${lista[0].id}`).send({ estatus: 'aprobado' });
  assert.equal(r.status, 200);
  const n = (await perla.get('/api/notificaciones')).body;
  assert.ok(n.items.some((x) => x.mensaje.includes('Aprobado')));
  assert.equal((await perla.patch(`/api/material/${lista[0].id}`).send({ estatus: 'entregado' })).status, 403);
});

test('PDFs (3 formatos) y exportaciones se generan', async () => {
  for (const t of ['recibido', 'preentrega', 'expediente']) {
    const r = await danna.get(`/api/admin/viviendas/${casaIsaac.id}/pdf/${t}`).buffer(true).parse((res, cb) => {
      const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    assert.equal(r.status, 200);
    assert.equal(r.headers['content-type'], 'application/pdf');
    assert.equal(r.body.subarray(0, 5).toString(), '%PDF-');
  }
  const csv = await danna.get('/api/admin/export.csv');
  assert.equal(csv.status, 200);
  assert.ok(csv.text.includes('Santa Marta 35'));
  const x = await danna.get('/api/admin/export.xlsx');
  assert.equal(x.status, 200);
  const a = (await danna.get('/api/admin/alertas')).body;
  assert.equal(a.total, 2);
});

test('fotos protegidas: contratista ajeno no puede verlas', async () => {
  const f = (await danna.get(`/api/viviendas/${casa.id}`)).body.fotos[0];
  assert.equal((await perla.get(`/api/fotos/${f.id}`)).status, 200);
  assert.equal((await isaac.get(`/api/fotos/${f.id}`)).status, 404);
  assert.equal((await request(app).get(`/api/fotos/${f.id}`)).status, 401);
});

test('correo: destinatarios editables y prueba a cualquier correo', async () => {
  let r = await danna.get('/api/admin/correo');
  assert.deepEqual(r.body.destinatarios, ['danna@casas10x.com', 'jennifer@casas10x.com']);
  r = await danna.put('/api/admin/correo').send({ destinatarios: ['danna@casas10x.com', 'jennifer@casas10x.com', 'Yo@Ejemplo.com'] });
  assert.equal(r.status, 200);
  assert.ok(r.body.destinatarios.includes('yo@ejemplo.com'));
  assert.equal((await danna.put('/api/admin/correo').send({ destinatarios: ['no-es-correo'] })).status, 400);
  assert.equal((await perla.get('/api/admin/correo')).status, 403);
  r = await danna.post('/api/admin/correo-prueba').send({ para: 'prueba@ejemplo.com' });
  assert.deepEqual(r.body.para, ['prueba@ejemplo.com']);
  assert.ok(correosEnviados.at(-1).to.includes('prueba@ejemplo.com'));
});
