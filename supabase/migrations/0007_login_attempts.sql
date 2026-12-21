-- =============================================================================
-- Brújula · Límite de intentos de inicio de sesión
--
--   Por correo: como máximo p_max intentos fallidos seguidos; al llegar al máximo,
--   la cuenta queda bloqueada p_lock_seconds (10 minutos) aunque la contraseña
--   sea correcta. Los fallos se olvidan p_window_seconds después del último.
--
--   El intento se RESERVA antes de comprobar la contraseña (login_attempt_begin):
--   así ni siquiera muchas peticiones simultáneas consiguen más de p_max pruebas.
--   Después el backend llama a login_attempt_fail (contraseña incorrecta),
--   login_attempt_success (correcta: borra el registro) o login_attempt_cancel
--   (no se pudo comprobar: devuelve el intento).
--
--   Se cuenta también para correos sin cuenta: la respuesta es la misma y no
--   revela qué correos están registrados.
-- =============================================================================

create table public.login_attempts (
  email          text primary key,
  attempts       smallint not null default 0,
  last_attempt_at timestamptz not null default now(),
  locked_until   timestamptz
);

alter table public.login_attempts enable row level security;
revoke all on public.login_attempts from public, anon, authenticated;
grant select, insert, update, delete on public.login_attempts to service_role;

-- { allowed, attempt, locked_until }. allowed = false → bloqueado hasta locked_until.
create or replace function public.login_attempt_begin(p_email text, p_max integer, p_window_seconds integer, p_lock_seconds integer)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r public.login_attempts;
begin
  insert into public.login_attempts (email) values (p_email) on conflict (email) do nothing;
  select * into r from public.login_attempts where email = p_email for update;

  if r.locked_until is not null and r.locked_until > now() then
    return jsonb_build_object('allowed', false, 'attempt', r.attempts, 'locked_until', r.locked_until);
  end if;

  -- Bloqueo vencido o fallos antiguos: se empieza de cero.
  if r.locked_until is not null or r.last_attempt_at < now() - make_interval(secs => p_window_seconds) then
    r.attempts := 0;
  end if;

  -- Ya hay p_max intentos en curso o fallidos: se bloquea sin probar la contraseña.
  if r.attempts >= p_max then
    update public.login_attempts
      set locked_until = now() + make_interval(secs => p_lock_seconds), attempts = r.attempts
      where email = p_email
      returning * into r;
    return jsonb_build_object('allowed', false, 'attempt', r.attempts, 'locked_until', r.locked_until);
  end if;

  update public.login_attempts
    set attempts = r.attempts + 1, last_attempt_at = now(), locked_until = null
    where email = p_email
    returning * into r;
  return jsonb_build_object('allowed', true, 'attempt', r.attempts, 'locked_until', null);
end;
$$;

-- Contraseña incorrecta. { remaining, locked_until }: al llegar a p_max se bloquea.
create or replace function public.login_attempt_fail(p_email text, p_max integer, p_lock_seconds integer)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r public.login_attempts;
begin
  select * into r from public.login_attempts where email = p_email for update;
  if not found then
    return jsonb_build_object('remaining', p_max, 'locked_until', null);
  end if;
  if r.attempts >= p_max then
    update public.login_attempts
      set locked_until = coalesce(r.locked_until, now() + make_interval(secs => p_lock_seconds))
      where email = p_email
      returning * into r;
  end if;
  return jsonb_build_object('remaining', greatest(p_max - r.attempts, 0), 'locked_until', r.locked_until);
end;
$$;

-- No se pudo comprobar la contraseña (fallo de red o del servicio): se devuelve el intento.
create or replace function public.login_attempt_cancel(p_email text)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.login_attempts set attempts = greatest(attempts - 1, 0)
  where email = p_email and locked_until is null;
$$;

-- Contraseña correcta: se olvidan los fallos.
create or replace function public.login_attempt_success(p_email text)
returns void
language sql
security invoker
set search_path = ''
as $$
  delete from public.login_attempts where email = p_email;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'login_attempt_begin(text, integer, integer, integer)',
    'login_attempt_fail(text, integer, integer)',
    'login_attempt_cancel(text)',
    'login_attempt_success(text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
