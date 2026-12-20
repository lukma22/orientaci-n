// Crea la cuenta con rol administrador (Supabase Auth + perfil en public.users).
//
// Es la única forma de crear un administrador: el registro de la web siempre crea
// participantes. La contraseña se lee del entorno para no dejarla en el código.
// Necesita la migración 0005_admin_panel.sql (node scripts/db-migrate.mjs).
//
// PowerShell:
//   $env:ADMIN_EMAIL='correo@ejemplo.com'; $env:ADMIN_PASSWORD='…'; node scripts/create-admin.mjs
// Bash:
//   ADMIN_EMAIL=correo@ejemplo.com ADMIN_PASSWORD='…' node scripts/create-admin.mjs

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envFile = fileURLToPath(new URL('../apps/web/.env.local', import.meta.url));
const lines = existsSync(envFile) ? readFileSync(envFile, 'utf8').split(/\r?\n/) : [];
const read = (name) => {
  const line = lines.find((l) => l.startsWith(`${name}=`));
  return process.env[name]?.trim() || line?.slice(name.length + 1).trim().replace(/^["']|["']$/g, '') || '';
};
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const url = read('SUPABASE_URL').replace(/\/+$/, '');
const key = read('SUPABASE_SECRET_KEY') || read('SUPABASE_SERVICE_ROLE_KEY');
const email = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD ?? '';
const name = process.env.ADMIN_NAME?.trim() || 'Administrador';
if (!url || !key) fail('Faltan SUPABASE_URL y SUPABASE_SECRET_KEY en apps/web/.env.local.');
if (!email.includes('@')) fail('Falta ADMIN_EMAIL.');
if (password.length < 8 || password.length > 72) fail('ADMIN_PASSWORD debe tener entre 8 y 72 caracteres.');

async function call(path, method = 'GET', body) {
  const response = await fetch(`${url}/${path}`, {
    method,
    headers: {
      apikey: key,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(key.startsWith('sb_') ? {} : { Authorization: `Bearer ${key}` }),
    },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) throw new Error(`${response.status} ${data?.msg ?? data?.message ?? response.statusText}`);
  return data;
}

try {
  const [existing] = await call(`rest/v1/users?email=eq.${encodeURIComponent(email)}&select=role`);
  if (existing?.role === 'admin') fail('Esa cuenta ya es administradora. No se cambió nada.');
  if (existing) fail('Ese correo ya pertenece a un participante. Usa otro correo para el administrador.');

  const account = await call('auth/v1/admin/users', 'POST', {
    email, password, email_confirm: true, user_metadata: { full_name: name },
  });
  try {
    await call('rest/v1/users', 'POST', { auth_user_id: account.id, email, full_name: name, role: 'admin' });
  } catch (error) {
    await call(`auth/v1/admin/users/${account.id}`, 'DELETE').catch(() => {}); // no dejar la cuenta sin perfil
    throw error;
  }
  console.log(`Administrador creado: ${email}`);
} catch (error) {
  fail(`No se pudo crear el administrador: ${error.message}`);
}
