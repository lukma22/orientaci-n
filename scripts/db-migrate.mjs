// Aplica las migraciones de supabase/migrations a la base de datos de Supabase.
//
// Lee SUPABASE_DB_URL de apps/web/.env.local (o del entorno) sin mostrarla, y usa
// la CLI de Supabase, que registra lo aplicado en supabase_migrations.schema_migrations
// (volver a ejecutarlo solo aplica las migraciones nuevas).
//
// Uso (desde la raíz del repo):
//   node scripts/db-migrate.mjs           → aplica
//   node scripts/db-migrate.mjs --dry-run → solo muestra qué aplicaría

import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const envFile = join(rootDir, 'apps', 'web', '.env.local');

let dbUrl = process.env.SUPABASE_DB_URL?.trim();
if (!dbUrl && existsSync(envFile)) {
  const line = readFileSync(envFile, 'utf8').split(/\r?\n/).find((l) => l.startsWith('SUPABASE_DB_URL='));
  dbUrl = line?.slice('SUPABASE_DB_URL='.length).trim().replace(/^["']|["']$/g, '');
}
if (!dbUrl) {
  console.error('Falta SUPABASE_DB_URL en apps/web/.env.local (Project Settings → Database → Connection string).');
  process.exit(1);
}

// CLI 3.x: la base remota se indica con --remote=<url>. Los cambios en un proyecto
// alojado exigen --yes (este script solo se ejecuta cuando se quiere aplicar).
const dryRun = process.argv.includes('--dry-run');
const args = ['db', 'push', `--remote=${dbUrl}`, '--include-all', dryRun ? '--dry-run' : '--yes'];

// Se ejecuta la CLI del proyecto (devDependency «supabase») con Node, sin pasar
// por una consola: así la contraseña no se interpreta aunque tenga & % ! etc.
const cli = join(rootDir, 'node_modules', 'supabase', 'dist', 'supabase.js');
const result = spawnSync(process.execPath, [cli, ...args], {
  cwd: rootDir,
  stdio: ['ignore', 'pipe', 'pipe'],
  encoding: 'utf8',
});
// La CLI no imprime la cadena de conexión, pero se filtra por si acaso.
const hide = (text) => (text ?? '').split(dbUrl).join('<SUPABASE_DB_URL>').replace(/postgres(ql)?:\/\/[^\s]+/g, '<SUPABASE_DB_URL>');
process.stdout.write(hide(result.stdout));
process.stderr.write(hide(result.stderr));
process.exit(result.status ?? 1);
