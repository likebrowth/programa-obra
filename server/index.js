import { crearApp } from './app.js';
import { config } from './config.js';
import { getDb } from './db.js';
import { asegurarAdmins, cargarDemo } from './seed.js';

getDb();
asegurarAdmins();
if (process.env.SEED_DEMO === 'true') await cargarDemo();

crearApp().listen(config.port, () => {
  console.log(`Casas 10X · Control de Obra escuchando en http://localhost:${config.port}`);
});
