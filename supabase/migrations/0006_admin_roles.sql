-- =============================================================================
-- Brújula · Gestión de roles desde el panel
--
--   Cualquiera se registra como participante (role = 'user'). Un administrador
--   puede darle el rol 'admin' desde el panel, o quitárselo. Reglas, aplicadas
--   aquí en la base (no solo en el backend) y en una sola transacción:
--     · quien hace el cambio debe ser administrador en ese momento;
--     · nadie cambia su propio rol (así nunca se queda el panel sin dueño);
--     · nunca queda cero administradores;
--     · solo vuelve a participante quien tiene datos de participante (etapa y
--       consentimiento): una cuenta creada con scripts/create-admin.mjs no.
--   Cada cambio queda registrado en role_changes (quién, a quién, cuándo).
-- =============================================================================

create table public.role_changes (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.users (id) on delete cascade,
  changed_by  uuid references public.users (id) on delete set null,
  from_role   text not null check (from_role in ('user', 'admin')),
  to_role     text not null check (to_role in ('user', 'admin')),
  changed_at  timestamptz not null default now()
);
create index role_changes_changed_at_idx on public.role_changes (changed_at desc);

alter table public.role_changes enable row level security;
revoke all on public.role_changes from public, anon, authenticated;
grant select, insert on public.role_changes to service_role;

-- Cambia el rol de p_user_id. Errores (mensaje = código que traduce el backend):
--   not_admin, self_change, user_not_found, no_participant_data, last_admin.
create or replace function public.admin_set_role(p_actor_id uuid, p_user_id uuid, p_role text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_from   text;
  v_stage  text;
  v_admins integer;
begin
  if p_role not in ('user', 'admin') then
    raise exception 'invalid_role';
  end if;

  -- Bloquea las filas de administradores: dos cambios simultáneos se ejecutan
  -- uno tras otro, así el recuento de administradores es fiable.
  perform 1 from public.users where role = 'admin' order by id for update;

  if not exists (select 1 from public.users where id = p_actor_id and role = 'admin') then
    raise exception 'not_admin';
  end if;
  if p_actor_id = p_user_id then
    raise exception 'self_change';
  end if;

  select role, academic_stage into v_from, v_stage
  from public.users where id = p_user_id
  for update;
  if not found then
    raise exception 'user_not_found';
  end if;

  if v_from = p_role then
    return jsonb_build_object('changed', false, 'role', v_from);
  end if;

  if p_role = 'user' then
    if v_stage is null then
      raise exception 'no_participant_data';
    end if;
    select count(*) into v_admins from public.users where role = 'admin';
    if v_admins <= 1 then
      raise exception 'last_admin';
    end if;
  end if;

  update public.users set role = p_role where id = p_user_id;
  insert into public.role_changes (user_id, changed_by, from_role, to_role)
  values (p_user_id, p_actor_id, v_from, p_role);

  return jsonb_build_object('changed', true, 'role', p_role);
end;
$$;

-- Cuentas (participantes y administradores) con búsqueda por nombre o correo,
-- más los últimos 10 cambios de rol. p_role: '' (todas), 'user' o 'admin'.
create or replace function public.admin_list_accounts(p_q text, p_role text, p_limit integer, p_offset integer)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with filtered as (
    select u.id, u.full_name, u.email, u.role, u.created_at, u.academic_stage is not null as has_participant_data
    from public.users u
    where (coalesce(p_role, '') = '' or u.role = p_role)
      and (coalesce(p_q, '') = ''
           or strpos(
                translate(lower(u.full_name || ' ' || u.email), 'áéíóúüñ', 'aeiouun'),
                translate(lower(p_q), 'áéíóúüñ', 'aeiouun')) > 0)
  )
  select jsonb_build_object(
    'total', (select count(*) from filtered),
    'admins', (select count(*) from public.users where role = 'admin'),
    'items', coalesce((
      select jsonb_agg(to_jsonb(f) order by f.role = 'admin' desc, f.created_at desc, f.id)
      from (select * from filtered order by role = 'admin' desc, created_at desc, id limit p_limit offset p_offset) f
    ), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_name', t.full_name, 'user_email', t.email,
        'by_name', b.full_name, 'from_role', c.from_role, 'to_role', c.to_role, 'changed_at', c.changed_at
      ) order by c.changed_at desc)
      from (select * from public.role_changes order by changed_at desc limit 10) c
      join public.users t on t.id = c.user_id
      left join public.users b on b.id = c.changed_by
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.admin_set_role(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_set_role(uuid, uuid, text) to service_role;
revoke all on function public.admin_list_accounts(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.admin_list_accounts(text, text, integer, integer) to service_role;

notify pgrst, 'reload schema';
