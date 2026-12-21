import { access, readFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Fuente del PDF. El proceso puede arrancar en apps/web (`npm start`) o en la raíz
 * del repo (`next start apps/web`, como en Railway): se prueban las dos rutas.
 */
export async function readPdfFont(): Promise<Buffer> {
  const candidates = [
    path.join(process.cwd(), 'public', 'fonts', 'figtree.ttf'),
    path.join(process.cwd(), 'apps', 'web', 'public', 'fonts', 'figtree.ttf'),
  ];
  for (const file of candidates) {
    if (await access(file).then(() => true, () => false)) return readFile(file);
  }
  throw new Error(`No se encontró la fuente del PDF (figtree.ttf) desde ${process.cwd()}.`);
}
