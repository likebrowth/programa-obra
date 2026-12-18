// Catálogos y definición de formularios compartidos entre backend y frontend.
// Una sola fuente de verdad: si cambia un concepto del checklist, se cambia aquí.

export const ADMIN_EMAILS_DEFAULT = ['danna@casas10x.com', 'jennifer@casas10x.com'];

export const TIPOS_OBRA = {
  cascaron: 'Cascarón',
  completa: 'Obra completa',
};

// Estatus controlado según tipo de obra.
export const ESTATUS = {
  en_programacion: 'En programación',
  en_proceso: 'Obra en proceso',
  terminada: 'Terminada / lista para entrega',
  entregada: 'Entregada al cliente',
  terminado_cascaron: 'Terminado cascarón',
};

export const ESTATUS_POR_TIPO = {
  completa: ['en_programacion', 'en_proceso', 'terminada', 'entregada'],
  cascaron: ['en_programacion', 'en_proceso', 'terminado_cascaron'],
};

// Ajuste automático de estatus al cambiar el tipo de obra.
export function estatusCompatible(tipo, estatus) {
  if (ESTATUS_POR_TIPO[tipo].includes(estatus)) return estatus;
  if (tipo === 'cascaron') return 'terminado_cascaron'; // terminada/entregada -> terminado cascarón
  return 'terminada'; // terminado_cascaron -> terminada / lista para entrega
}

export function tipoCierre(tipo) {
  return tipo === 'cascaron'
    ? { corto: 'Cierre / Terminado cascarón', largo: 'Terminado cascarón (sin entrega al cliente)', conEntrega: false }
    : { corto: 'Pre-entrega / Entrega a cliente', largo: 'Pre-entrega y entrega al cliente', conEntrega: true };
}

export const ENCABEZADO_GUIA = 'GUIA PARA PROTEGER TU TRABAJO Y AHORRAR TIEMPO Y DINERO';

export const RECIBIDO_SECCIONES = [
  {
    clave: '2.1', titulo: 'Exterior', items: [
      { id: 'ext_fachada', texto: 'Fachada y pintura exterior' },
      { id: 'ext_porton', texto: 'Portón, rejas y protecciones en ventanas' },
      { id: 'ext_numero', texto: 'Número oficial y llave de jardín' },
    ],
  },
  {
    clave: '2.2', titulo: 'Eléctrico', items: [
      { id: 'ele_medidor', texto: 'Base para medidor, quinta terminal y centro de carga' },
      { id: 'ele_contactos', texto: 'Contactos, apagadores, placas y focos' },
    ],
  },
  {
    clave: '2.3', titulo: 'Plomería y baño', items: [
      { id: 'plo_toma', texto: 'Toma de agua, tinaco y llaves de control' },
      { id: 'plo_drenajes', texto: 'Drenajes, registros, céspol y lavadero' },
      { id: 'plo_inodoro', texto: 'Inodoro, lavabo, mezcladora y regadera' },
      { id: 'plo_azulejo', texto: 'Azulejo y accesorios de baño' },
    ],
  },
  {
    clave: '2.4', titulo: 'Interior', items: [
      { id: 'int_pisos', texto: 'Pisos y vitropiso sin piezas rotas' },
      { id: 'int_muros', texto: 'Muros sin orificios ni grietas, y pintura interior' },
      { id: 'int_techo', texto: 'Techo e impermeabilizante' },
      { id: 'int_puertas', texto: 'Puertas, cerraduras, ventanas y vidrios' },
    ],
  },
];

export const PREENTREGA_SECCIONES = [
  {
    clave: '2.1', titulo: 'Acabados', items: [
      { id: 'aca_pintura', texto: 'Pintura interior y exterior bien terminada, sin manchas' },
      { id: 'aca_pisos', texto: 'Pisos y azulejo completos, sin piezas rotas o flojas' },
      { id: 'aca_muros', texto: 'Muros y techo sin grietas ni orificios' },
      { id: 'aca_techo', texto: 'Techo limpio antes de poner el impermeabilizante, e impermeabilizante bien aplicado' },
      { id: 'aca_limpieza', texto: 'Casa limpia y sin escombro' },
    ],
  },
  {
    clave: '2.2', titulo: 'Funcionamiento (plomería y puertas)', items: [
      { id: 'fun_agua', texto: 'Agua funcionando en toda la casa, con buena presión en llaves, regadera e inodoro' },
      { id: 'fun_fugas', texto: 'Llaves, mezcladoras, regadera, tinaco y toma de agua sin fugas' },
      { id: 'fun_drenajes', texto: 'Inodoro, lavabo, lavadero y drenajes funcionan sin fugas' },
      { id: 'fun_puertas', texto: 'Puertas, ventanas y cerraduras abren y cierran bien, con llaves completas' },
    ],
  },
  {
    clave: '2.3', titulo: 'Eléctrico', items: [
      { id: 'ele_contactos', texto: 'Contactos, apagadores y focos funcionan, con placas puestas' },
      { id: 'ele_centro', texto: 'Centro de carga, interruptores y base para medidor completos' },
    ],
  },
];

export const OPCIONES = {
  recibido: [{ v: 'tiene', t: 'TIENE' }, { v: 'falta', t: 'FALTA' }],
  preentrega: [{ v: 'cumple', t: 'CUMPLE' }, { v: 'no_cumple', t: 'NO CUMPLE' }],
};

export const AREAS_FOTO = [
  { clave: '3.1', nombre: 'Foto de fachada', corto: 'Fachada', obligatoria: true },
  { clave: '3.2', nombre: 'Foto de fachada posterior (patio)', corto: 'Fachada posterior (patio)', obligatoria: true },
  { clave: '3.3', nombre: 'Foto de estancia/comedor', corto: 'Estancia / comedor', obligatoria: true },
  { clave: '3.4', nombre: 'Foto de cocina', corto: 'Cocina', obligatoria: true },
  { clave: '3.5', nombre: 'Foto de baño', corto: 'Baño', obligatoria: true },
  { clave: '3.6', nombre: 'Foto de recámara 1', corto: 'Recámara 1', obligatoria: true },
  { clave: '3.7', nombre: 'Foto de recámara 2 (opcional)', corto: 'Recámara 2', obligatoria: false },
  { clave: '3.8', nombre: 'Foto de techo', corto: 'Techo', obligatoria: true },
];

export const ESTATUS_MATERIAL = {
  pendiente: 'Pendiente',
  aprobado: 'Aprobado',
  rechazado: 'Rechazado',
  entregado: 'Entregado',
};

export const ESTANDAR_OBRA = [
  'Inodoro', 'Asiento de inodoro', 'Accesorios de baño', 'Lavabo', 'Mezcladora', 'Llaves',
  'Regadera', 'Céspol', 'Azulejo de regadera', 'Placas', 'Contactos', 'Apagadores',
  'Rosetas y focos', 'Centro de carga', 'Interruptores', 'Base para medidor y quinta terminal',
  'Cableado', 'Mangueras', 'Lavadero', 'Marcos de puertas', 'Pintura interior y exterior',
  'Rejas y protecciones en ventanas', 'Limpieza de techo, malla e impermeabilización',
  'Tirol interior', 'Limpieza final sin escombro', 'Llaves completas',
];

export const itemsDe = (secciones) => secciones.flatMap((s) => s.items);

// Validación común (frontend la usa para avisar, backend la aplica para bloquear).
// datos: { fechas..., respuestas: {id: valor}, ... }, fotosPorArea: { '3.1': n, ... }
export function validarReporte(tipo, datos, fotosPorArea, tipoObra) {
  const errores = [];
  const r = datos.respuestas || {};
  if (tipo === 'recibido') {
    if (!datos.fecha_recepcion) errores.push('1.2 Fecha de recepción es obligatoria');
    if (!datos.fecha_estimada_termino) errores.push('1.3 Fecha estimada de término es obligatoria');
    for (const it of itemsDe(RECIBIDO_SECCIONES)) {
      if (!['tiene', 'falta'].includes(r[it.id])) errores.push(`Sección 2: falta responder "${it.texto}"`);
    }
    if (!['si', 'no'].includes(datos.escombro)) errores.push('2.5 ¿Hay escombro por retirar? es obligatorio');
    if (!['si', 'no'].includes(datos.material_extra)) errores.push('4.1 ¿Se requiere material extra? es obligatorio');
    if (datos.material_extra === 'si' && !String(datos.material_lista || '').trim()) {
      errores.push('4.2 Lista de material extra es obligatoria cuando 4.1 es Sí');
    }
  } else {
    if (!datos.fecha_termino) errores.push('1.2 Fecha de término de obra es obligatoria');
    if (tipoObra === 'completa' && !datos.fecha_entrega) errores.push('1.3 Fecha de entrega es obligatoria en Obra completa');
    for (const it of itemsDe(PREENTREGA_SECCIONES)) {
      if (!['cumple', 'no_cumple'].includes(r[it.id])) errores.push(`Sección 2: falta responder "${it.texto}"`);
    }
  }
  for (const a of AREAS_FOTO) {
    if (a.obligatoria && !(fotosPorArea[a.clave] > 0)) errores.push(`Falta ${a.clave} ${a.nombre}`);
  }
  return errores;
}

export const fmtFecha = (iso) => {
  if (!iso) return '—';
  const d = String(iso).slice(0, 10).split('-');
  if (d.length !== 3) return iso;
  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${Number(d[2])} ${meses[Number(d[1]) - 1]} ${d[0]}`;
};
