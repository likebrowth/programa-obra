import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cargarUsuario } from './auth.js';
import authRoutes from './routes/auth.js';
import usuariosRoutes from './routes/usuarios.js';
import viviendasRoutes from './routes/viviendas.js';
import fotosRoutes from './routes/fotos.js';
import materialRoutes from './routes/material.js';
import notifRoutes from './routes/notificaciones.js';
import adminRoutes from './routes/admin.js';
import { ESTATUS, ESTATUS_POR_TIPO, TIPOS_OBRA } from '../shared/catalogo.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function crearApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"], imgSrc: ["'self'", 'data:', 'blob:'], styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"], connectSrc: ["'self'"], frameSrc: ["'self'", 'blob:'], objectSrc: ["'self'", 'blob:'],
      },
    },
  }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(cargarUsuario);

  app.get('/api/salud', (_req, res) => res.json({ ok: true }));
  app.get('/api/catalogos', (_req, res) => res.json({ ESTATUS, ESTATUS_POR_TIPO, TIPOS_OBRA }));
  app.use('/api/auth', authRoutes);
  app.use('/api/usuarios', usuariosRoutes);
  app.use('/api/viviendas', viviendasRoutes);
  app.use('/api/fotos', fotosRoutes);
  app.use('/api/material', materialRoutes);
  app.use('/api/notificaciones', notifRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

  // Frontend compilado (SPA)
  const dist = path.resolve(__dirname, '..', 'dist');
  if (fs.existsSync(dist)) {
    // Los assets llevan hash en el nombre: caché larga. index.html nunca se cachea para que cada deploy se vea al instante.
    app.use('/assets', express.static(path.join(dist, 'assets'), { maxAge: '30d', immutable: true }));
    app.use(express.static(dist, { index: false, maxAge: 0 }));
    app.get('/{*splat}', (_req, res) => {
      res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(dist, 'index.html'));
    });
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'La foto es demasiado grande (máx. 15 MB)' });
    console.error(err);
    if (!res.headersSent) res.status(500).json({ error: 'Error interno del servidor' });
  });
  return app;
}
