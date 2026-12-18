// Almacenamiento de fotos: disco local (volumen persistente) o S3/R2 si se configura S3_BUCKET.
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';

let s3;
async function s3Client() {
  if (!s3) {
    const { S3Client } = await import('@aws-sdk/client-s3');
    s3 = new S3Client({
      region: config.s3.region,
      endpoint: config.s3.endpoint,
      forcePathStyle: !!config.s3.endpoint,
      credentials: { accessKeyId: config.s3.accessKeyId, secretAccessKey: config.s3.secretAccessKey },
    });
  }
  return s3;
}

const usaS3 = () => !!config.s3.bucket;

export async function guardar(key, buffer, contentType = 'image/jpeg') {
  if (usaS3()) {
    const { PutObjectCommand } = await import('@aws-sdk/client-s3');
    await (await s3Client()).send(new PutObjectCommand({ Bucket: config.s3.bucket, Key: key, Body: buffer, ContentType: contentType }));
    return;
  }
  const full = path.join(config.uploadDir, key);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, buffer);
}

export async function leer(key) {
  if (usaS3()) {
    const { GetObjectCommand } = await import('@aws-sdk/client-s3');
    const r = await (await s3Client()).send(new GetObjectCommand({ Bucket: config.s3.bucket, Key: key }));
    return Buffer.from(await r.Body.transformToByteArray());
  }
  return fs.readFile(path.join(config.uploadDir, key));
}

export async function borrar(key) {
  try {
    if (usaS3()) {
      const { DeleteObjectCommand } = await import('@aws-sdk/client-s3');
      await (await s3Client()).send(new DeleteObjectCommand({ Bucket: config.s3.bucket, Key: key }));
    } else {
      await fs.unlink(path.join(config.uploadDir, key));
    }
  } catch { /* ya no existe */ }
}
