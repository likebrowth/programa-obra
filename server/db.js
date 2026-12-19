import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

let db;

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS usuarios (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  nombre        TEXT NOT NULL,
  telefono      TEXT,
  rol           TEXT NOT NULL CHECK (rol IN ('admin','contratista')),
  password_hash TEXT NOT NULL,
  activo        INTEGER NOT NULL DEFAULT 1,
  token_version INTEGER NOT NULL DEFAULT 0,
  creado_en     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ultimo_acceso TEXT
);

CREATE TABLE IF NOT EXISTS viviendas (
  id                     INTEGER PRIMARY KEY AUTOINCREMENT,
  domicilio              TEXT NOT NULL,
  domicilio_normalizado  TEXT NOT NULL UNIQUE,
  colonia                TEXT NOT NULL DEFAULT '',
  contratista_id         INTEGER REFERENCES usuarios(id),
  tipo_obra              TEXT NOT NULL CHECK (tipo_obra IN ('cascaron','completa')),
  observaciones_especiales TEXT NOT NULL DEFAULT '',
  estatus                TEXT NOT NULL DEFAULT 'en_programacion'
                         CHECK (estatus IN ('en_programacion','en_proceso','terminada','entregada','terminado_cascaron')),
  fecha_inicio           TEXT,
  fecha_termino          TEXT,
  creado_por             INTEGER REFERENCES usuarios(id),
  creado_en              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  actualizado_en         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  -- Regla crítica: una casa de cascarón nunca puede quedar como Entregada.
  CHECK (NOT (tipo_obra = 'cascaron' AND estatus IN ('terminada','entregada'))),
  CHECK (NOT (tipo_obra = 'completa' AND estatus = 'terminado_cascaron'))
);
CREATE INDEX IF NOT EXISTS ix_viv_contratista ON viviendas(contratista_id);

CREATE TABLE IF NOT EXISTS reportes_recibido (
  id                     INTEGER PRIMARY KEY AUTOINCREMENT,
  vivienda_id            INTEGER NOT NULL UNIQUE REFERENCES viviendas(id) ON DELETE CASCADE,
  estado                 TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','enviado')),
  fecha_recepcion        TEXT,
  fecha_estimada_termino TEXT,
  respuestas             TEXT NOT NULL DEFAULT '{}',
  escombro               TEXT CHECK (escombro IN ('si','no')),
  material_extra         TEXT CHECK (material_extra IN ('si','no')),
  material_lista         TEXT NOT NULL DEFAULT '',
  material_motivo        TEXT NOT NULL DEFAULT '',
  observaciones          TEXT NOT NULL DEFAULT '',
  tipo_obra_al_enviar    TEXT,
  capturado_por          INTEGER REFERENCES usuarios(id),
  enviado_en             TEXT,
  actualizado_en         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS reportes_preentrega (
  id                     INTEGER PRIMARY KEY AUTOINCREMENT,
  vivienda_id            INTEGER NOT NULL UNIQUE REFERENCES viviendas(id) ON DELETE CASCADE,
  estado                 TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','enviado')),
  fecha_termino          TEXT,
  fecha_entrega          TEXT,
  respuestas             TEXT NOT NULL DEFAULT '{}',
  observaciones          TEXT NOT NULL DEFAULT '',
  tipo_obra_al_enviar    TEXT,
  capturado_por          INTEGER REFERENCES usuarios(id),
  enviado_en             TEXT,
  actualizado_en         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS fotos (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  vivienda_id   INTEGER NOT NULL REFERENCES viviendas(id) ON DELETE CASCADE,
  reporte_tipo  TEXT NOT NULL CHECK (reporte_tipo IN ('recibido','preentrega')),
  area          TEXT NOT NULL CHECK (area IN ('3.1','3.2','3.3','3.4','3.5','3.6','3.7','3.8')),
  archivo       TEXT NOT NULL,
  miniatura     TEXT NOT NULL,
  ancho         INTEGER,
  alto          INTEGER,
  bytes         INTEGER,
  subido_por    INTEGER REFERENCES usuarios(id),
  creado_en     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS ix_fotos_viv ON fotos(vivienda_id, reporte_tipo, area);

CREATE TABLE IF NOT EXISTS solicitudes_material_extra (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  vivienda_id      INTEGER NOT NULL REFERENCES viviendas(id) ON DELETE CASCADE,
  origen           TEXT NOT NULL DEFAULT 'recibido' CHECK (origen IN ('recibido','adicional')),
  lista            TEXT NOT NULL,
  motivo           TEXT NOT NULL DEFAULT '',
  estatus          TEXT NOT NULL DEFAULT 'pendiente' CHECK (estatus IN ('pendiente','aprobado','rechazado','entregado')),
  comentario_admin TEXT NOT NULL DEFAULT '',
  solicitado_por   INTEGER REFERENCES usuarios(id),
  creado_en        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  revisado_por     INTEGER REFERENCES usuarios(id),
  revisado_en      TEXT
);

CREATE TABLE IF NOT EXISTS historial (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  vivienda_id     INTEGER REFERENCES viviendas(id) ON DELETE SET NULL,
  usuario_id      INTEGER REFERENCES usuarios(id),
  usuario_nombre  TEXT NOT NULL,
  accion          TEXT NOT NULL,
  campo           TEXT,
  valor_anterior  TEXT,
  valor_nuevo     TEXT,
  detalle         TEXT,
  creado_en       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS ix_hist_viv ON historial(vivienda_id, creado_en);

-- Bitácora inmutable: no se permite editar ni borrar registros.
CREATE TRIGGER IF NOT EXISTS historial_no_update BEFORE UPDATE ON historial
BEGIN SELECT RAISE(ABORT, 'El historial es inmutable'); END;
CREATE TRIGGER IF NOT EXISTS historial_no_delete BEFORE DELETE ON historial
BEGIN SELECT RAISE(ABORT, 'El historial es inmutable'); END;

CREATE TABLE IF NOT EXISTS configuracion (
  clave  TEXT PRIMARY KEY,
  valor  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notificaciones (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id   INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  vivienda_id  INTEGER REFERENCES viviendas(id) ON DELETE CASCADE,
  tipo         TEXT NOT NULL,
  mensaje      TEXT NOT NULL,
  leida        INTEGER NOT NULL DEFAULT 0,
  creado_en    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS ix_notif_user ON notificaciones(usuario_id, leida);
`;

export function getDb() {
  if (db) return db;
  if (config.dbPath !== ':memory:') fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
  db = new Database(config.dbPath);
  db.exec(SCHEMA);
  return db;
}

export function closeDb() {
  if (db) db.close();
  db = undefined;
}

export const now = () => new Date().toISOString();

export function normalizarDomicilio(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '');
}

export function getConfig(clave, porDefecto = null) {
  const r = getDb().prepare('SELECT valor FROM configuracion WHERE clave = ?').get(clave);
  return r ? JSON.parse(r.valor) : porDefecto;
}

export function setConfig(clave, valor) {
  getDb().prepare('INSERT INTO configuracion (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor')
    .run(clave, JSON.stringify(valor));
}
