// Compresión de imágenes en el dispositivo + cola offline (IndexedDB) para no perder fotos sin señal.
import { api } from './api.js';

const MAX = 1600;

export async function comprimir(file) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const escala = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * escala);
    const h = Math.round(bmp.height * escala);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.8));
    return blob || file;
  } catch {
    return file; // el servidor también comprime
  }
}

function idb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('c10x-obra', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('pendientes', { keyPath: 'id', autoIncrement: true });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const t = db.transaction('pendientes', mode);
    const out = fn(t.objectStore('pendientes'));
    t.oncomplete = () => resolve(out?.result ?? out);
    t.onerror = () => reject(t.error);
  });
}

export const pendientes = async (viviendaId, tipo) => {
  try {
    const all = await tx('readonly', (s) => s.getAll());
    return all.filter((p) => p.viviendaId === viviendaId && p.tipo === tipo);
  } catch { return []; }
};

async function subir(p) {
  const fd = new FormData();
  fd.append('reporte_tipo', p.tipo);
  fd.append('area', p.area);
  fd.append('foto', p.blob, 'foto.jpg');
  return api(`/api/viviendas/${p.viviendaId}/fotos`, { method: 'POST', form: fd });
}

// Intenta subir; si no hay red, la guarda en la cola local y devuelve { pendiente: true }.
export async function subirFoto(viviendaId, tipo, area, file) {
  const blob = await comprimir(file);
  const p = { viviendaId, tipo, area, blob, creado: Date.now() };
  try {
    return await subir(p);
  } catch (e) {
    if (e.status && e.status < 500) throw e; // error de validación: no reintentar
    await tx('readwrite', (s) => s.add(p));
    return { pendiente: true };
  }
}

export async function reintentarPendientes() {
  let subidas = 0;
  let all = [];
  try { all = await tx('readonly', (s) => s.getAll()); } catch { return 0; }
  for (const p of all) {
    try {
      await subir(p);
      await tx('readwrite', (s) => s.delete(p.id));
      subidas++;
    } catch (e) {
      if (e.status && e.status < 500) await tx('readwrite', (s) => s.delete(p.id));
    }
  }
  return subidas;
}

export async function borrarPendiente(id) {
  await tx('readwrite', (s) => s.delete(id));
}
