// Generador de PDFs tamaño carta con diseño Casas 10X.
import PDFDocument from 'pdfkit';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getDb } from './db.js';
import { config } from './config.js';
import * as storage from './storage.js';
import {
  TIPOS_OBRA, ESTATUS, tipoCierre, RECIBIDO_SECCIONES, PREENTREGA_SECCIONES, AREAS_FOTO, ENCABEZADO_GUIA,
  ESTATUS_MATERIAL, fmtFecha,
} from '../shared/catalogo.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOGO = fs.readFileSync(path.join(__dirname, 'assets', 'logo.png'));

const ROJO = '#ED1C24';
const NEGRO = '#141414';
const GRIS = '#6B7280';
const GRIS_CLARO = '#F3F4F6';
const BORDE = '#E5E7EB';
const VERDE = '#15803D';

const M = 40; // margen
const W = 612 - M * 2; // ancho útil
const TOP = 92; // inicio de contenido bajo el encabezado
const BOTTOM = 792 - 52; // límite inferior antes del pie

export function fmtFechaHora(iso) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: config.timezone, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true,
  }).format(new Date(iso));
}

async function cargarDatos(viviendaId) {
  const db = getDb();
  const v = db.prepare(`SELECT v.*, u.nombre AS contratista_nombre, u.email AS contratista_email
    FROM viviendas v LEFT JOIN usuarios u ON u.id = v.contratista_id WHERE v.id = ?`).get(viviendaId);
  if (!v) return null;
  const rep = (t) => {
    const r = db.prepare(`SELECT r.*, u.nombre AS capturado_por_nombre, u.email AS capturado_por_email
      FROM ${t === 'recibido' ? 'reportes_recibido' : 'reportes_preentrega'} r LEFT JOIN usuarios u ON u.id = r.capturado_por
      WHERE r.vivienda_id = ?`).get(viviendaId);
    return r ? { ...r, respuestas: JSON.parse(r.respuestas || '{}') } : null;
  };
  const fotosRows = db.prepare('SELECT * FROM fotos WHERE vivienda_id = ? ORDER BY area, id').all(viviendaId);
  const fotos = { recibido: {}, preentrega: {} };
  for (const f of fotosRows) {
    try { f.buffer = await storage.leer(f.archivo); } catch { f.buffer = null; }
    (fotos[f.reporte_tipo][f.area] ||= []).push(f);
  }
  const material = db.prepare(`SELECT m.*, u.nombre AS solicitado_por_nombre FROM solicitudes_material_extra m
    LEFT JOIN usuarios u ON u.id = m.solicitado_por WHERE m.vivienda_id = ? ORDER BY m.id`).all(viviendaId);
  const admins = db.prepare("SELECT nombre FROM usuarios WHERE rol = 'admin' ORDER BY id").all().map((a) => a.nombre);
  return { v, recibido: rep('recibido'), preentrega: rep('preentrega'), fotos, material, admins };
}

class Doc {
  constructor(titulo, subtitulo) {
    this.doc = new PDFDocument({ size: 'LETTER', margins: { top: TOP, bottom: 40, left: M, right: M }, bufferPages: true,
      info: { Title: titulo, Author: 'Casas 10X', Creator: 'Sistema de Control de Obra Casas 10X' } });
    this.titulo = titulo;
    this.subtitulo = subtitulo;
    this.generado = new Date().toISOString();
    this.doc.on('pageAdded', () => this.encabezado());
    this.encabezado();
    this.y = TOP;
  }

  encabezado() {
    const d = this.doc;
    d.save();
    d.rect(0, 0, 612, 5).fill(ROJO);
    d.image(LOGO, M, 30, { width: 150 });
    d.fillColor(NEGRO).font('Helvetica-Bold').fontSize(12).text(this.titulo, M + 180, 28, { width: W - 180, align: 'right' });
    d.fillColor(GRIS).font('Helvetica').fontSize(8.5).text(this.subtitulo, M + 180, 44, { width: W - 180, align: 'right' });
    d.moveTo(M, 70).lineTo(M + W, 70).lineWidth(1.5).strokeColor(ROJO).stroke();
    d.restore();
    this.y = TOP;
  }

  pies() {
    const d = this.doc;
    const range = d.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      d.switchToPage(range.start + i);
      d.save();
      d.moveTo(M, 792 - 40).lineTo(M + W, 792 - 40).lineWidth(0.5).strokeColor(BORDE).stroke();
      d.font('Helvetica').fontSize(7.5).fillColor(GRIS);
      d.text(`Casas 10X — Control de Obra y Expedientes · Generado el ${fmtFechaHora(this.generado)}`, M, 792 - 32,
        { width: W - 80, lineBreak: false, height: 10 });
      d.font('Helvetica-Bold').text(`Página ${i + 1} de ${range.count}`, M + W - 80, 792 - 32, { width: 80, align: 'right', lineBreak: false, height: 10 });
      d.restore();
    }
  }

  espacio(h) {
    if (this.y + h > BOTTOM) { this.doc.addPage(); return true; }
    return false;
  }

  tituloSeccion(texto, reservar = 110) {
    this.espacio(reservar); // evita títulos huérfanos al pie de página
    const d = this.doc;
    d.rect(M, this.y + 1, 3.5, 13).fill(ROJO);
    d.fillColor(NEGRO).font('Helvetica-Bold').fontSize(11).text(texto, M + 10, this.y + 2, { width: W - 10 });
    this.y = d.y + 6;
  }

  banner(titulo, subtitulo) {
    this.espacio(70);
    const d = this.doc;
    d.roundedRect(M, this.y, W, 52, 5).fill(NEGRO);
    d.rect(M, this.y, 5, 52).fill(ROJO);
    d.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(13).text(ENCABEZADO_GUIA, M + 16, this.y + 11, { width: W - 30 });
    d.fillColor('#D1D5DB').font('Helvetica').fontSize(10).text(subtitulo, M + 16, this.y + 31, { width: W - 30 });
    this.y += 52 + 10;
    if (titulo) { /* reservado */ }
  }

  // Tabla clave/valor en 2 columnas.
  ficha(pares, cols = 2) {
    const d = this.doc;
    const colW = W / cols;
    const filas = [];
    for (let i = 0; i < pares.length; i += cols) filas.push(pares.slice(i, i + cols));
    for (const fila of filas) {
      d.font('Helvetica').fontSize(9);
      const alto = Math.max(...fila.map(([, val]) => d.heightOfString(String(val ?? '—'), { width: colW - 16 }))) + 22;
      this.espacio(alto);
      d.rect(M, this.y, W, alto).fill(GRIS_CLARO);
      fila.forEach(([k, val], i) => {
        const x = M + i * colW + 8;
        d.fillColor(GRIS).font('Helvetica-Bold').fontSize(7).text(String(k).toUpperCase(), x, this.y + 5, { width: colW - 16, characterSpacing: 0.4 });
        d.fillColor(NEGRO).font('Helvetica').fontSize(9).text(String(val ?? '—'), x, this.y + 15, { width: colW - 16 });
      });
      d.moveTo(M, this.y + alto).lineTo(M + W, this.y + alto).lineWidth(0.5).strokeColor('#FFFFFF').stroke();
      this.y += alto;
    }
    this.y += 10;
  }

  cabeceraTabla(cols) {
    const d = this.doc;
    d.rect(M, this.y, W, 18).fill(NEGRO);
    let x = M;
    for (const c of cols) {
      d.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(7.5).text(c.t.toUpperCase(), x + 8, this.y + 6, { width: c.w - 16, align: c.align || 'left', characterSpacing: 0.4 });
      x += c.w;
    }
    this.y += 18;
  }

  // Checklist con respuestas tipo TIENE/FALTA o CUMPLE/NO CUMPLE
  checklist(secciones, respuestas, positivo, etiquetas, encabezadoCols) {
    const d = this.doc;
    const cols = [{ t: encabezadoCols[0], w: W - 120 }, { t: encabezadoCols[1], w: 120, align: 'center' }];
    this.espacio(60);
    this.cabeceraTabla(cols);
    for (const s of secciones) {
      if (this.espacio(18 + 20)) this.cabeceraTabla(cols);
      d.rect(M, this.y, W, 18).fill('#FDECEC');
      d.fillColor(ROJO).font('Helvetica-Bold').fontSize(9).text(s.clave, M + 8, this.y + 5);
      d.fillColor(NEGRO).text(s.titulo, M + 32, this.y + 5);
      this.y += 18;
      s.items.forEach((it, i) => {
        d.font('Helvetica').fontSize(9);
        const alto = Math.max(20, d.heightOfString(it.texto, { width: W - 136 }) + 10);
        if (this.espacio(alto)) this.cabeceraTabla(cols);
        if (i % 2) d.rect(M, this.y, W, alto).fill('#FAFAFA');
        d.fillColor(NEGRO).font('Helvetica').fontSize(9).text(it.texto, M + 8, this.y + 5, { width: W - 136 });
        this.badge(respuestas[it.id], positivo, etiquetas, M + W - 120, this.y + (alto - 14) / 2, 120);
        d.moveTo(M, this.y + alto).lineTo(M + W, this.y + alto).lineWidth(0.5).strokeColor(BORDE).stroke();
        this.y += alto;
      });
    }
    this.y += 10;
  }

  badge(valor, positivo, etiquetas, x, y, w) {
    const d = this.doc;
    const texto = etiquetas[valor] || 'SIN RESPUESTA';
    const color = !valor ? GRIS : valor === positivo ? VERDE : ROJO;
    d.font('Helvetica-Bold').fontSize(8);
    const bw = d.widthOfString(texto) + 16;
    const bx = x + (w - bw) / 2;
    d.roundedRect(bx, y, bw, 14, 3).fill(color);
    d.fillColor('#FFFFFF').text(texto, bx, y + 3.5, { width: bw, align: 'center' });
  }

  parrafo(etiqueta, texto) {
    const d = this.doc;
    d.font('Helvetica').fontSize(9);
    const t = String(texto || '').trim() || 'Sin observaciones.';
    const alto = d.heightOfString(t, { width: W - 20 }) + 28;
    this.espacio(Math.min(alto, 200));
    d.roundedRect(M, this.y, W, alto, 4).lineWidth(0.7).strokeColor(BORDE).stroke();
    d.fillColor(GRIS).font('Helvetica-Bold').fontSize(7).text(etiqueta.toUpperCase(), M + 10, this.y + 7, { characterSpacing: 0.4 });
    d.fillColor(NEGRO).font('Helvetica').fontSize(9).text(t, M + 10, this.y + 18, { width: W - 20 });
    this.y = Math.max(this.y + alto, d.y) + 8;
  }

  imagenEn(buffer, x, y, w, h, etiqueta, sub) {
    const d = this.doc;
    d.rect(x, y, w, h).fill(GRIS_CLARO);
    if (buffer) {
      try { d.image(buffer, x, y, { fit: [w, h], align: 'center', valign: 'center' }); } catch { /* imagen corrupta */ }
    } else {
      d.fillColor(GRIS).font('Helvetica').fontSize(8).text(sub || 'Sin foto', x, y + h / 2 - 4, { width: w, align: 'center' });
    }
    d.rect(x, y, w, h).lineWidth(0.5).strokeColor(BORDE).stroke();
    d.fillColor(NEGRO).font('Helvetica-Bold').fontSize(8).text(etiqueta, x, y + h + 3, { width: w, lineBreak: false, height: 10, ellipsis: true });
  }

  // Cuadrícula etiquetada de fotos (todas las fotos de las 8 áreas)
  gridFotos(fotosTipo) {
    const celdas = [];
    for (const a of AREAS_FOTO) {
      const lista = fotosTipo[a.clave] || [];
      if (!lista.length) celdas.push({ buffer: null, etiqueta: `${a.clave} ${a.corto}`, sub: a.obligatoria ? 'Sin foto' : 'Opcional · no aplica' });
      lista.forEach((f, i) => celdas.push({ buffer: f.buffer, etiqueta: `${a.clave} ${a.corto}${lista.length > 1 ? ` (${i + 1}/${lista.length})` : ''}` }));
    }
    const cols = 3;
    const gap = 10;
    const cw = (W - gap * (cols - 1)) / cols;
    const ch = cw * 0.75;
    for (let i = 0; i < celdas.length; i += cols) {
      this.espacio(ch + 18);
      celdas.slice(i, i + cols).forEach((c, j) => this.imagenEn(c.buffer, M + j * (cw + gap), this.y, cw, ch, c.etiqueta, c.sub));
      this.y += ch + 20;
    }
    this.y += 4;
  }

  comparativo(fotos) {
    const d = this.doc;
    const gap = 12;
    const cw = (W - gap) / 2;
    const ch = cw * 0.62;
    for (const a of AREAS_FOTO) {
      const antes = fotos.recibido[a.clave]?.[0];
      const despues = fotos.preentrega[a.clave]?.[0];
      this.espacio(ch + 40);
      d.fillColor(ROJO).font('Helvetica-Bold').fontSize(9).text(a.clave, M, this.y);
      d.fillColor(NEGRO).text(a.nombre, M + 22, this.y);
      this.y += 14;
      const sub = a.obligatoria ? 'Sin foto' : 'Opcional · no aplica';
      this.imagenEn(antes?.buffer, M, this.y, cw, ch, 'ANTES · Recibido de Obra', sub);
      this.imagenEn(despues?.buffer, M + cw + gap, this.y, cw, ch, 'DESPUÉS · Pre-entrega / Cierre', sub);
      this.y += ch + 24;
    }
  }

  firmas(contratista, admins) {
    const d = this.doc;
    this.espacio(110);
    this.y += 30;
    const colW = (W - 40) / 2;
    const bloques = [
      ['Contratista', contratista || '________________'],
      ['Supervisión / Administración', admins.length ? admins.join(' / ') : 'Danna Garcia / Jennifer'],
    ];
    bloques.forEach(([rol, nombre], i) => {
      const x = M + i * (colW + 40);
      d.moveTo(x, this.y + 40).lineTo(x + colW, this.y + 40).lineWidth(0.8).strokeColor(NEGRO).stroke();
      d.fillColor(NEGRO).font('Helvetica-Bold').fontSize(9).text(nombre, x, this.y + 46, { width: colW, align: 'center' });
      d.fillColor(GRIS).font('Helvetica').fontSize(8).text(`Firma · ${rol}`, x, this.y + 58, { width: colW, align: 'center' });
    });
    this.y += 80;
  }
}

function fichaGeneral(p, datos) {
  const { v } = datos;
  p.tituloSeccion('Datos generales de la vivienda');
  p.ficha([
    ['Domicilio', v.domicilio],
    ['Colonia', v.colonia || '—'],
    ['Contratista asignado', v.contratista_nombre ? `${v.contratista_nombre} (${v.contratista_email})` : 'Sin asignar'],
    ['Tipo de obra', TIPOS_OBRA[v.tipo_obra]],
    ['Estatus de obra', ESTATUS[v.estatus]],
    ['Tipo de cierre', tipoCierre(v.tipo_obra).largo],
    ['Fecha de inicio de obra', fmtFecha(v.fecha_inicio)],
    ['Fecha de término de obra', fmtFecha(v.fecha_termino)],
    ['Observaciones especiales', v.observaciones_especiales || '—'],
    ['Folio de expediente', `C10X-${String(v.id).padStart(5, '0')}`],
  ]);
}

function metaEnvio(p, rep) {
  p.ficha([
    ['Estado del formulario', rep?.estado === 'enviado' ? 'Enviado' : rep ? 'Borrador (no enviado)' : 'No capturado'],
    ['Fecha y hora de envío', fmtFechaHora(rep?.enviado_en)],
    ['Usuario que capturó', rep?.capturado_por_nombre ? `${rep.capturado_por_nombre} (${rep.capturado_por_email})` : '—'],
    ['Tipo de obra al enviar', rep?.tipo_obra_al_enviar ? TIPOS_OBRA[rep.tipo_obra_al_enviar] : '—'],
  ]);
}

function seccionRecibido(p, datos) {
  const r = datos.recibido;
  p.banner(null, 'Checklist de Recibido de Obra – Casas 10X');
  metaEnvio(p, r);
  if (!r) { p.parrafo('Aviso', 'El contratista aún no ha capturado el Recibido de Obra.'); return; }
  p.tituloSeccion('Sección 1. Datos de la vivienda');
  p.ficha([
    ['1.1 Vivienda', `${datos.v.domicilio}${datos.v.colonia ? `, ${datos.v.colonia}` : ''}`],
    ['1.2 Fecha de recepción', fmtFecha(r.fecha_recepcion)],
    ['1.3 Fecha estimada de término', fmtFecha(r.fecha_estimada_termino)],
    ['2.5 ¿Hay escombro por retirar?', r.escombro === 'si' ? 'Sí' : r.escombro === 'no' ? 'No' : '—'],
  ]);
  p.tituloSeccion('Sección 2. Revisión de la vivienda');
  p.checklist(RECIBIDO_SECCIONES, r.respuestas, 'tiene', { tiene: 'TIENE', falta: 'FALTA' }, ['Concepto a revisar', 'Resultado']);
  p.tituloSeccion('Sección 3. Fotos de cómo se recibe la casa (7 obligatorias + 1 opcional)');
  p.gridFotos(datos.fotos.recibido);
  p.tituloSeccion('Sección 4. Material extra');
  p.ficha([['4.1 ¿Se requiere material extra?', r.material_extra === 'si' ? 'Sí' : r.material_extra === 'no' ? 'No' : '—'],
    ['Estatus de solicitud', estatusMaterialRecibido(datos)]]);
  if (r.material_extra === 'si') {
    p.parrafo('4.2 Lista de material extra requerido (concepto y cantidad)', r.material_lista);
    p.parrafo('4.3 Motivo o justificación', r.material_motivo);
  }
  p.tituloSeccion('Sección 5. Observaciones');
  p.parrafo('5.1 Observaciones', r.observaciones);
}

function estatusMaterialRecibido(datos) {
  const m = datos.material.find((x) => x.origen === 'recibido');
  return m ? ESTATUS_MATERIAL[m.estatus] + (m.comentario_admin ? ` — ${m.comentario_admin}` : '') : '—';
}

function seccionPreentrega(p, datos) {
  const r = datos.preentrega;
  const cierre = tipoCierre(datos.v.tipo_obra);
  p.banner(null, `Checklist de Pre-entrega – Casas 10X · ${cierre.largo}`);
  p.ficha([['Tipo de cierre', cierre.largo],
    ['Entrega al cliente', cierre.conEntrega ? 'Sí — Obra completa con entrega al cliente' : 'NO — Cascarón sin entrega al cliente']]);
  metaEnvio(p, r);
  if (!r) { p.parrafo('Aviso', 'El contratista aún no ha capturado la Pre-entrega / Cierre.'); return; }
  p.tituloSeccion('Sección 1. Datos de la vivienda');
  const pares = [
    ['1.1 Vivienda', `${datos.v.domicilio}${datos.v.colonia ? `, ${datos.v.colonia}` : ''}`],
    ['1.2 Fecha de término de obra', fmtFecha(r.fecha_termino)],
  ];
  pares.push(['1.3 Fecha de entrega', cierre.conEntrega ? fmtFecha(r.fecha_entrega) : 'No aplica (Terminado cascarón sin entrega al cliente)']);
  p.ficha(pares, 3);
  p.tituloSeccion('Sección 2. Revisión de la casa terminada');
  p.checklist(PREENTREGA_SECCIONES, r.respuestas, 'cumple', { cumple: 'CUMPLE', no_cumple: 'NO CUMPLE' }, ['Concepto a verificar', 'Resultado']);
  p.tituloSeccion('Sección 3. Fotos de la casa terminada (7 obligatorias + 1 opcional)');
  p.gridFotos(datos.fotos.preentrega);
  p.tituloSeccion('Sección 4. Observaciones');
  p.parrafo('4.1 Observaciones', r.observaciones);
}

function seccionMaterial(p, datos) {
  p.tituloSeccion('Solicitudes de material extra');
  if (!datos.material.length) { p.parrafo('Material extra', 'No hay solicitudes de material extra para esta vivienda.'); return; }
  datos.material.forEach((m, i) => {
    p.ficha([
      [`Solicitud ${i + 1} · ${m.origen === 'recibido' ? 'Recibido de Obra' : 'Adicional'}`, fmtFechaHora(m.creado_en)],
      ['Estatus', ESTATUS_MATERIAL[m.estatus] + (m.comentario_admin ? ` — ${m.comentario_admin}` : '')],
      ['Lista (concepto y cantidad)', m.lista],
      ['Motivo o justificación', m.motivo || '—'],
    ]);
  });
}

export async function generarPdf(viviendaId, tipo, stream) {
  const datos = await cargarDatos(viviendaId);
  if (!datos) return false;
  const cierre = tipoCierre(datos.v.tipo_obra);
  const titulos = {
    recibido: 'Reporte de Recibido de Obra',
    preentrega: cierre.conEntrega ? 'Reporte de Pre-entrega y entrega al cliente' : 'Reporte de Cierre · Terminado cascarón',
    expediente: 'Expediente completo de vivienda',
  };
  const p = new Doc(titulos[tipo], `${datos.v.domicilio}${datos.v.colonia ? ` · ${datos.v.colonia}` : ''} · ${TIPOS_OBRA[datos.v.tipo_obra]}`);
  p.doc.pipe(stream);
  fichaGeneral(p, datos);

  let contratistaFirma = datos.v.contratista_nombre;
  if (tipo === 'recibido') {
    seccionRecibido(p, datos);
    contratistaFirma = datos.recibido?.capturado_por_nombre || contratistaFirma;
  } else if (tipo === 'preentrega') {
    seccionPreentrega(p, datos);
    contratistaFirma = datos.preentrega?.capturado_por_nombre || contratistaFirma;
  } else {
    p.tituloSeccion('Parte 1 · Recibido de Obra');
    seccionRecibido(p, datos);
    p.y += 8;
    p.tituloSeccion('Parte 2 · Material extra');
    seccionMaterial(p, datos);
    p.doc.addPage();
    p.tituloSeccion(`Parte 3 · ${cierre.largo}`);
    seccionPreentrega(p, datos);
    p.doc.addPage();
    p.tituloSeccion('Parte 4 · Comparativo visual: antes y después');
    p.comparativo(datos.fotos);
  }
  p.firmas(contratistaFirma, datos.admins);
  p.pies();
  p.doc.end();
  return true;
}

export function nombreArchivo(v, tipo) {
  const base = String(v.domicilio).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '_');
  return `Casas10X_${base}_${{ recibido: 'Recibido', preentrega: 'PreEntrega_Cierre', expediente: 'Expediente_Completo' }[tipo]}.pdf`;
}
