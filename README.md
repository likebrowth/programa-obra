# CASAS 10X · Sistema Web de Control de Obra y Expedientes Digitales por Vivienda

Plataforma interna para Casas 10X (Hermosillo, Sonora) que reemplaza Google Forms y archivos sueltos: cada vivienda
tiene un **expediente digital único** con su Recibido de Obra, Pre-entrega / Cierre, fotos antes y después,
solicitudes de material extra, historial inmutable y descargas en PDF tamaño carta.

- **Administración (Danna y Jennifer):** control total, Proyectos, cambio de tipo de obra, alertas, material extra,
  contratistas, 3 PDFs por vivienda y exportación Excel/CSV.
- **Contratista:** solo ve sus viviendas asignadas, llena los formularios desde el celular y sube fotos desde cámara
  o galería (con compresión y modo sin señal).

Arquitectura, modelo de datos, matriz de permisos y mapa de pantallas: [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md).

## Estructura

```
shared/catalogo.js     Checklists, áreas de foto, estatus, validación (fuente única front + back)
server/                API Express: auth/roles, viviendas, reportes, fotos, material, alertas, PDFs, export
  pdf.js               Generador de los 3 PDFs (Recibido · Pre-entrega/Cierre · Expediente completo)
  seed.js              Alta de administradoras + datos de ejemplo
client/                React (Vite) — vistas de Administración y Contratista
test/api.test.js       Pruebas de integración (roles, aislamiento, validaciones, reglas, PDFs)
Dockerfile, railway.json
```

## Correr en local

Requisitos: Node.js 20+.

```bash
npm install
```

```bash
npm run build && SEED_DEMO=true npm start
```

Abre http://localhost:3000. Para desarrollo con recarga en caliente: `npm run dev` (API en :3000, web en :5173).

## Usuarios de prueba

| Usuario | Contraseña | Rol | Qué ve |
|---|---|---|---|
| danna@casas10x.com | `Casas10x2026!` (o `ADMIN_PASSWORD`) | Administración | Todo |
| jennifer@casas10x.com | `Casas10x2026!` (o `ADMIN_PASSWORD`) | Administración | Todo |
| perla@casas10x.com | `Contratista2026!` | Contratista | Asiria Sur 17A (Obra completa, Recibido enviado + material extra) y Zarandona 81 (Cascarón, pendiente) |
| isaac@casas10x.com | `Contratista2026!` | Contratista | Santa Marta 35 (completa, terminada) |
| vicente@casas10x.com | `Contratista2026!` | Contratista | Flor de Canela 9A (entregada al cliente) |
| sergio@casas10x.com | `Contratista2026!` | Contratista | Venado Bura 36 (Terminado cascarón) |

Las administradoras se crean siempre al arrancar. Los contratistas y viviendas de ejemplo solo se cargan con
`SEED_DEMO=true` **y si la base está vacía** (las fotos de ejemplo son ilustraciones generadas).

> ⚠️ En producción define `ADMIN_PASSWORD` antes del primer arranque y pide a Danna y Jennifer cambiarla en *Mi cuenta*.

## Guion de pruebas sugerido

1. **Aislamiento:** entra como `perla@` → solo ve sus 2 casas. Abre `/proyectos/3` (casa de Isaac) → “no encontrado”.
2. **Recibido en celular:** como Perla abre *Zarandona 81 → Recibido de Obra*. Intenta enviar vacío → lista de faltantes.
   Llena fechas, TIENE/FALTA, sube 7 fotos (3.7 opcional), material extra = Sí → exige 4.2. Recarga la página a mitad:
   el borrador se recupera. Envía.
3. **Avisos:** como `danna@` → *Avisos* muestra el nuevo Recibido y la solicitud de material; el estatus pasó a
   “Obra en proceso”. *Material Extra* → Aprobar; Perla recibe el aviso.
4. **Cambio de tipo:** en *Santa Marta 35* cambia Obra completa → Cascarón: el cierre cambia a “Terminado cascarón (sin
   entrega al cliente)”, el estatus se ajusta, Recibido y fotos siguen ahí y queda en *Historial*.
5. **PDFs:** en cualquier expediente descarga PDF Recibido, PDF Pre-entrega/Cierre y Expediente completo.
6. **Alertas y exportación:** *Alertas y reportes* → Exportar Excel / CSV.

Pruebas automáticas (14 casos):

```bash
npm test
```

## Despliegue en Railway

1. **New Project → Deploy from GitHub repo** → selecciona este repositorio (rama a desplegar). Railway detecta
   `railway.json` y construye con el `Dockerfile`.
2. En el servicio: **Settings → Volumes → Add Volume** con *Mount path* `/data` (aquí viven la base de datos y las fotos;
   sin volumen se pierden en cada deploy).
3. **Variables** (ver `.env.example`):
   - `JWT_SECRET` = cadena aleatoria larga (obligatoria)
   - `ADMIN_PASSWORD` = contraseña inicial de Danna y Jennifer
   - `DATA_DIR=/data`
   - `SEED_DEMO=true` solo si quieres los datos de ejemplo en el primer arranque (después cámbiala a `false`)
   - `APP_URL` = URL pública (para los enlaces de los correos)
   - Correo (avisos a Danna y Jennifer): **`RESEND_API_KEY`** + `EMAIL_FROM` (API por HTTPS, funciona en cualquier plan
     de Railway; el dominio del remitente debe estar verificado en Resend). Alternativa: `SMTP_HOST`, `SMTP_PORT`,
     `SMTP_USER`, `SMTP_PASS` (Railway solo permite SMTP saliente en plan Pro). Sin ninguno, los avisos quedan solo
     dentro de la plataforma. Verifica con el botón **Probar correo** en *Alertas y reportes*.
4. **Settings → Networking → Generate Domain** (o conecta `obra.casas10x.com` con un CNAME).
5. Verifica `https://<dominio>/api/salud` → `{"ok":true}`.

**Respaldos:** la base es un solo archivo (`/data/casas10x.db`). Para fotos en la nube en vez del volumen, define
`S3_BUCKET`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` (compatible con Cloudflare R2 / AWS S3).

Cualquier otro host con Docker funciona igual: `docker build -t casas10x . && docker run -p 3000:3000 -v casas10x:/data -e JWT_SECRET=... casas10x`.

## Mejoras propuestas (siguiente fase)
- Firma digital en pantalla del contratista y supervisión dentro del PDF.
- Fotos con sello de fecha/hora y geolocalización para evidencia.
- Recordatorios automáticos por correo/WhatsApp cuando una fecha estimada de término vence.
- Tablero de costos de material extra por vivienda y por contratista.
- PWA instalable con modo totalmente offline (Service Worker).
