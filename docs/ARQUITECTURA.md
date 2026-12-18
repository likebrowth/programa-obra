# Casas 10X · Arquitectura, modelo de datos y mapa de pantallas

## 1. Arquitectura técnica

```
 Celular / PC (navegador)                         Servidor (Railway · Docker)
 ┌───────────────────────────────┐   HTTPS   ┌──────────────────────────────────────────┐
 │ React SPA (Vite) responsive   │ ───────▶ │ Node 22 + Express 5  (server/)            │
 │ · Vista Administración        │  cookie  │ · Auth JWT httpOnly + RBAC (admin/contr.) │
 │ · Vista Contratista (mobile)  │  sesión  │ · API REST /api/*                          │
 │ · Compresión de fotos (canvas)│ ◀─────── │ · sharp: re-compresión + miniaturas        │
 │ · Borrador local + cola       │          │ · pdfkit: 3 PDFs tamaño carta              │
 │   offline de fotos (IndexedDB)│          │ · exceljs: exportación Excel / CSV         │
 └───────────────────────────────┘          │ · nodemailer: avisos por correo            │
                                            └──────┬───────────────────────┬────────────┘
                                                   │                       │
                                       SQLite (WAL) en volumen      Fotos: volumen /data/uploads
                                       /data/casas10x.db            o S3 / Cloudflare R2 (opcional)
```

| Capa | Tecnología | Por qué |
|---|---|---|
| Frontend | React 19 + React Router, CSS propio (marca Casas 10X) | SPA ligera (~100 KB gzip), mobile-first, sin dependencias de UI pesadas |
| Backend | Node.js 22 + Express 5 | Un solo servicio, fácil de desplegar y mantener |
| Base de datos | SQLite (better-sqlite3, WAL) | Relacional, transaccional, cero administración; suficiente para decenas de usuarios concurrentes. Migrable a PostgreSQL si crece |
| Fotos | Disco persistente (volumen) o S3/R2 | Adaptador `server/storage.js`: se cambia con variables de entorno |
| Seguridad | bcrypt, JWT en cookie httpOnly/SameSite, helmet (CSP), rate-limit en login | Sesiones invalidables (token_version) al cambiar contraseña o desactivar usuario |
| PDFs | pdfkit en servidor | Control total de maquetación: sin cortes de tablas ni fotos |

**Una sola fuente de verdad:** `shared/catalogo.js` define checklists, áreas de foto, estatus por tipo de obra y la
validación de envío. Lo usan tanto el frontend (para avisar) como el backend (para bloquear).

## 2. Modelo de base de datos

```
usuarios (id, email UNIQUE, nombre, telefono, rol[admin|contratista], password_hash, activo, token_version, creado_en, ultimo_acceso)
   │1
   │                       ┌──────────────────────────── historial (INMUTABLE: triggers bloquean UPDATE/DELETE)
   │N                      │ id, vivienda_id, usuario_id, usuario_nombre, accion, campo, valor_anterior, valor_nuevo, detalle, creado_en
viviendas ─────────────────┤
 id, domicilio, domicilio_normalizado UNIQUE, colonia, contratista_id → usuarios,
 tipo_obra[cascaron|completa], observaciones_especiales,
 estatus[en_programacion|en_proceso|terminada|entregada|terminado_cascaron],
 fecha_inicio, fecha_termino, creado_por, creado_en, actualizado_en
 CHECK: cascarón nunca puede estar en 'terminada' ni 'entregada'
   │1                     │1                         │1                         │1
   │1                     │1                         │N                         │N
reportes_recibido     reportes_preentrega        fotos                      solicitudes_material_extra
 vivienda_id UNIQUE    vivienda_id UNIQUE         vivienda_id                vivienda_id
 estado[borrador|      estado[borrador|enviado]   reporte_tipo[recibido|     origen[recibido|adicional]
   enviado]            fecha_termino               preentrega]               lista, motivo
 fecha_recepcion       fecha_entrega (NULL en     area[3.1…3.8]              estatus[pendiente|aprobado|
 fecha_estimada_         cascarón)                archivo, miniatura,          rechazado|entregado]
   termino             respuestas JSON              ancho, alto, bytes       comentario_admin
 respuestas JSON         (CUMPLE/NO CUMPLE)       subido_por, creado_en      solicitado_por, revisado_por,
   (TIENE/FALTA)       observaciones                                          creado_en, revisado_en
 escombro, material_   tipo_obra_al_enviar
   extra, material_    capturado_por, enviado_en
   lista, material_
   motivo, observaciones
 tipo_obra_al_enviar, capturado_por, enviado_en

notificaciones (id, usuario_id, vivienda_id, tipo, mensaje, leida, creado_en)
```

Reglas de integridad clave:
- **Domicilio único** normalizado (sin acentos, mayúsculas, espacios ni guiones): “Asiria Sur 17-A” = “asiria sur 17a”.
- **Cambio de tipo de obra** nunca toca `reportes_recibido` ni `fotos`; solo cambia `viviendas.tipo_obra`, ajusta el
  estatus si es incompatible y registra en `historial` (usuario, fecha/hora, valor anterior → nuevo).
- **Envío** de un formulario es transaccional: valida campos + 7 fotos obligatorias, marca `enviado`, avanza estatus,
  crea solicitud de material extra (si 4.1 = Sí), escribe historial y notifica a Danna y Jennifer.
- Un formulario **enviado** no se puede editar ni borrar fotos; solo Administración puede “reabrirlo para corrección”
  (queda en historial con motivo).

## 3. Matriz de permisos (RBAC)

| Acción | Danna / Jennifer (admin) | Contratista |
|---|---|---|
| Ver Proyectos | Todos | Solo los asignados (filtro en SQL; URL ajena → 404) |
| Alta/edición de vivienda, asignar contratista, fechas | ✅ | ❌ |
| Cambiar tipo de obra / estatus | ✅ | Solo lectura |
| Crear/editar/desactivar contratistas, restablecer contraseñas | ✅ | ❌ |
| Llenar Recibido / Pre-entrega, subir/quitar fotos (borrador) | ❌ (solo consulta) | ✅ en sus viviendas |
| Solicitar material extra adicional | ❌ | ✅ en sus viviendas |
| Aprobar/rechazar/entregar material extra | ✅ | ❌ (recibe aviso) |
| Historial, alertas, PDFs, exportación Excel/CSV | ✅ | ❌ |
| Ver fotos | Todas | Solo de sus viviendas (endpoint autenticado, no hay URLs públicas) |

El rol `admin` solo es válido para los correos de `ADMIN_EMAILS` (por defecto danna@ y jennifer@casas10x.com): aunque
alguien manipulara la base de datos, el servidor degrada a contratista a cualquier otro correo.

## 4. Mapa de pantallas y flujo de navegación

### Versión Administración (escritorio)
```
Login ─▶ Proyectos ───────────────────────────────────────────────────────────────┐
         │ buscador domicilio/colonia · filtros estatus / contratista / tipo        │
         │ + Nueva vivienda (modal)                                                 │
         └▶ Expediente de vivienda (panel derecho)                                  │
             · Selector editable Tipo de obra (confirmación) · Estatus · Editar datos│
             · 3 botones PDF: Recibido · Pre-entrega/Cierre · Expediente completo   │
             · Pestañas: Recibido de Obra │ Pre-entrega o Cierre cascarón │          │
               Antes vs. Después (visor ampliado) │ Material Extra │ Historial       │
Alertas y reportes: Recibido pendiente · Pre-entrega pendiente · Material sin revisar│
                    · Fechas vencidas · Exportar CSV / Excel                         │
Expedientes PDF: tabla de todas las viviendas con sus 3 descargas                    │
Material Extra: bandeja consolidada (Pendiente/Aprobado/Rechazado/Entregado)         │
Contratistas: alta, restablecer contraseña, activar/desactivar                       │
Avisos: notificaciones en plataforma (también llegan por correo) ◀──────────────────┘
```

### Versión Contratista (celular primero)
```
Login ─▶ Mis Proyectos (solo asignados)
          │  tarjeta: [Recibido de Obra]  [Pre-entrega / Entrega a cliente | Cierre / Terminado cascarón]
          ▼
        Proyecto ─ pestañas: Mis formularios │ Fotos │ Material extra (+ solicitud adicional)
          │
          ├▶ Formulario Recibido de Obra (encabezado GUIA…, secciones 1–5, TIENE/FALTA,
          │    8 espacios de foto cámara/galería, material extra condicional, autoguardado)
          │      └─ Enviar ▶ validación ▶ notifica a Danna y Jennifer ▶ estatus “Obra en proceso”
          └▶ Formulario Pre-entrega / Cierre (se habilita tras enviar el Recibido; CUMPLE/NO CUMPLE;
               fecha de entrega solo en Obra completa)
                 └─ Enviar ▶ estatus “Terminada / lista para entrega” o “Terminado cascarón”
Barra inferior: Mis Proyectos · Estándar de obra · Avisos · Perfil (cambiar contraseña)
```

## 5. Ciclo de estatus

```
Obra completa:  En programación ─▶ Obra en proceso ─▶ Terminada / lista para entrega ─▶ Entregada al cliente
                 (alta)         (Recibido enviado)       (Pre-entrega enviada)            (Admin marca)
Cascarón:       En programación ─▶ Obra en proceso ─▶ Terminado cascarón   (nunca “Entregada”)
```
Cambio Obra completa → Cascarón: Terminada/Entregada pasan a Terminado cascarón.
Cambio Cascarón → Obra completa: Terminado cascarón pasa a Terminada / lista para entrega.

## 6. Campo: conectividad y fotos
- Las fotos se comprimen en el celular (máx. 1600 px, JPEG 80 %) antes de subir; el servidor vuelve a normalizar
  (orientación EXIF, 1600 px, miniatura de 420 px). Una foto típica de 4–8 MB queda en ~200–400 KB.
- Si no hay señal, la foto queda en una **cola local (IndexedDB)** y se sube sola al volver la conexión.
- El formulario se guarda en el dispositivo al instante y en el servidor cada 1.5 s (borrador). Si se cierra la app o
  se pierde la señal, al volver se recupera el avance.
