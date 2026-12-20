-- =============================================================================
-- Brújula · Rol administrador y panel de administración
--
--   1. users.role: 'user' (por defecto, todo el que se registra) o 'admin'.
--      El registro público nunca envía el rol: un administrador solo se crea con
--      scripts/create-admin.mjs. Un administrador no es participante, así que no
--      tiene etapa académica ni consentimiento y no aparece en las estadísticas.
--   2. Inicio del test (start_assessment) y momento real de cada respuesta, para
--      medir finalización, duración y correcciones.
--   3. Último fallo del correo (assessments.email_error).
--   4. Funciones admin_*: agregan en la base (la Data API corta en 1000 filas).
--      Solo las puede ejecutar service_role, es decir, el backend.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Roles
-- -----------------------------------------------------------------------------
alter table public.users
  add column role text not null default 'user' check (role in ('user', 'admin')),
  alter column academic_stage drop not null,
  alter column consent_at drop not null,
  alter column consent_version drop not null,
  -- Para un participante siguen siendo obligatorios (LOPDP).
  add constraint users_participant_data check (
    role = 'admin'
    or (academic_stage is not null and consent_at is not null and consent_version is not null)
  );

-- -----------------------------------------------------------------------------
-- 2. Correo: último fallo (null si el último intento salió bien o no hubo)
-- -----------------------------------------------------------------------------
alter table public.assessments
  add column email_error text check (email_error in ('not_configured', 'failed'));

-- -----------------------------------------------------------------------------
-- 3. Inicio y envío del test
-- -----------------------------------------------------------------------------

-- Registra que el participante abrió el test. Las respuestas no se guardan hasta
-- terminar, así que volver a abrirlo es empezar de nuevo y reinicia la hora.
-- No toca un test ya completado.
create or replace function public.start_assessment(p_user_id uuid, p_instrument_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.assessments (user_id, instrument_id, academic_stage, province, canton)
  select u.id, p_instrument_id, u.academic_stage, u.province, u.canton
  from public.users u
  where u.id = p_user_id and u.role = 'user'
  on conflict (user_id) do update
    set instrument_id = excluded.instrument_id, started_at = now(), status = 'in_progress'
    where public.assessments.status <> 'completed';
$$;

-- Igual que en 0004, pero completa la evaluación iniciada (si existe) y guarda
-- cuándo se respondió y se corrigió cada pregunta: answers[].first_ms y last_ms
-- son los milisegundos transcurridos hasta el envío (opcionales).
create or replace function public.submit_assessment(payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id        uuid := (payload ->> 'user_id')::uuid;
  v_instrument_id  uuid := (payload ->> 'instrument_id')::uuid;
  v_assessment_id  uuid;
  v_created_at     timestamptz;
  v_started_at     timestamptz;
  v_expected       integer;
  v_received       integer;
begin
  if not exists (select 1 from public.users where id = v_user_id and role = 'user') then
    raise exception 'user_not_found';
  end if;

  insert into public.assessments as a (
    user_id, instrument_id, status, academic_stage, province, canton,
    score_r, score_i, score_a, score_s, score_e, score_c,
    riasec_code, has_top_tie, completed_at
  )
  select
    u.id, v_instrument_id, 'completed', u.academic_stage, u.province, u.canton,
    (payload -> 'scores' ->> 'R')::smallint,
    (payload -> 'scores' ->> 'I')::smallint,
    (payload -> 'scores' ->> 'A')::smallint,
    (payload -> 'scores' ->> 'S')::smallint,
    (payload -> 'scores' ->> 'E')::smallint,
    (payload -> 'scores' ->> 'C')::smallint,
    payload ->> 'riasec_code',
    (payload ->> 'has_top_tie')::boolean,
    now()
  from public.users u
  where u.id = v_user_id
  on conflict (user_id) do update set
    instrument_id = excluded.instrument_id, status = 'completed',
    academic_stage = excluded.academic_stage, province = excluded.province, canton = excluded.canton,
    score_r = excluded.score_r, score_i = excluded.score_i, score_a = excluded.score_a,
    score_s = excluded.score_s, score_e = excluded.score_e, score_c = excluded.score_c,
    riasec_code = excluded.riasec_code, has_top_tie = excluded.has_top_tie,
    completed_at = excluded.completed_at
    where a.status <> 'completed'
  returning a.id, a.created_at, a.started_at into v_assessment_id, v_created_at, v_started_at;

  if v_assessment_id is null then
    raise exception 'assessments_user_key: el participante ya completó el test'
      using errcode = 'unique_violation';
  end if;

  insert into public.answers (assessment_id, question_id, instrument_id, value, answered_at, updated_at)
  select v_assessment_id, (x ->> 'question_id')::uuid, v_instrument_id, (x ->> 'value')::smallint,
    greatest(now() - coalesce((x ->> 'first_ms')::bigint, 0) * interval '1 millisecond', v_started_at),
    greatest(now() - coalesce((x ->> 'last_ms')::bigint, 0) * interval '1 millisecond', v_started_at)
  from jsonb_array_elements(payload -> 'answers') as x;

  -- Todas las preguntas activas del instrumento deben estar respondidas.
  select count(*) into v_expected
  from public.questions
  where instrument_id = v_instrument_id and is_active;

  select count(*) into v_received
  from public.answers ans
  join public.questions q on q.id = ans.question_id
  where ans.assessment_id = v_assessment_id and q.is_active;

  if v_expected = 0 or v_received <> v_expected then
    raise exception 'incomplete_answers'
      using detail = format('Se esperaban %s respuestas y llegaron %s.', v_expected, v_received);
  end if;

  insert into public.assessment_recommendations (assessment_id, rank, career_id)
  select v_assessment_id, r.ord, c.id
  from jsonb_array_elements_text(coalesce(payload -> 'recommended_slugs', '[]'::jsonb))
       with ordinality as r(slug, ord)
  join public.careers c on c.slug = r.slug;

  return jsonb_build_object('assessment_id', v_assessment_id, 'created_at', v_created_at);
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Panel de administración
-- -----------------------------------------------------------------------------

-- Una fila por participante con el estado de su test y de su correo.
--   status: not_started | in_progress | abandoned (más de 24 h sin terminar) | completed
--   email_status: sent | failed | pending (null si aún no completó el test)
-- La etapa y la ubicación son las del test cuando lo completó; si no, las del perfil.
create view public.admin_participants
with (security_invoker = true) as
select
  u.id, u.full_name, u.email, u.created_at as registered_at,
  a.id as assessment_id,
  case
    when a.id is null then 'not_started'
    when a.status = 'in_progress' and a.started_at < now() - interval '24 hours' then 'abandoned'
    else a.status
  end as status,
  case when a.status = 'completed' then a.academic_stage else u.academic_stage end as academic_stage,
  case when a.status = 'completed' then a.province else u.province end as province,
  case when a.status = 'completed' then a.canton else u.canton end as canton,
  a.score_r, a.score_i, a.score_a, a.score_s, a.score_e, a.score_c,
  a.riasec_code, a.has_top_tie, a.started_at, a.completed_at, a.email_sent_at,
  case
    when a.status is distinct from 'completed' then null
    when a.email_sent_at is not null then 'sent'
    when a.email_error is not null then 'failed'
    else 'pending'
  end as email_status
from public.users u
left join public.assessments a on a.user_id = u.id
where u.role = 'user';

-- Participantes que cumplen los filtros. Claves opcionales de p_filters:
-- q, stage, province, canton, code, status, email, from, to (fechas de registro, hora de Ecuador).
create or replace function public.admin_filter_participants(p_filters jsonb)
returns setof public.admin_participants
language sql
stable
security invoker
set search_path = ''
as $$
  select p.*
  from public.admin_participants p
  where (coalesce(p_filters ->> 'q', '') = ''
         or strpos(
              translate(lower(p.full_name || ' ' || p.email), 'áéíóúüñ', 'aeiouun'),
              translate(lower(p_filters ->> 'q'), 'áéíóúüñ', 'aeiouun')) > 0)
    and (coalesce(p_filters ->> 'stage', '') = '' or p.academic_stage = p_filters ->> 'stage')
    and (coalesce(p_filters ->> 'province', '') = '' or p.province = p_filters ->> 'province')
    and (coalesce(p_filters ->> 'canton', '') = '' or p.canton = p_filters ->> 'canton')
    -- Código completo o sus primeras letras: «S» = todos los que empiezan por S.
    and (coalesce(p_filters ->> 'code', '') = ''
         or left(p.riasec_code, length(p_filters ->> 'code')) = upper(p_filters ->> 'code'))
    and (coalesce(p_filters ->> 'status', '') = '' or p.status = p_filters ->> 'status')
    and (coalesce(p_filters ->> 'email', '') = ''
         or (p_filters ->> 'email' = 'unsent' and p.email_status in ('pending', 'failed'))
         or p.email_status = p_filters ->> 'email')
    and (coalesce(p_filters ->> 'from', '') = ''
         or (p.registered_at at time zone 'America/Guayaquil')::date >= (p_filters ->> 'from')::date)
    and (coalesce(p_filters ->> 'to', '') = ''
         or (p.registered_at at time zone 'America/Guayaquil')::date <= (p_filters ->> 'to')::date);
$$;

create or replace function public.admin_list_participants(p_filters jsonb, p_limit integer, p_offset integer)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with f as materialized (select * from public.admin_filter_participants(p_filters))
  select jsonb_build_object(
    'total', (select count(*) from f),
    'items', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.registered_at desc, x.id)
      from (select * from f order by registered_at desc, id limit p_limit offset p_offset) x
    ), '[]'::jsonb));
$$;

-- Exportación analítica: tests completados sin nombre, correo ni fechas exactas.
create or replace function public.admin_export_anonymous(p_filters jsonb, p_limit integer, p_offset integer)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', x.assessment_id, 'academic_stage', x.academic_stage, 'province', x.province, 'canton', x.canton,
    'completed_month', to_char(x.completed_at at time zone 'America/Guayaquil', 'YYYY-MM'),
    'score_r', x.score_r, 'score_i', x.score_i, 'score_a', x.score_a,
    'score_s', x.score_s, 'score_e', x.score_e, 'score_c', x.score_c,
    'riasec_code', x.riasec_code, 'has_top_tie', x.has_top_tie,
    'answers', (select jsonb_object_agg(q.key, ans.value)
                from public.answers ans join public.questions q on q.id = ans.question_id
                where ans.assessment_id = x.assessment_id)
  -- Ordenado por un id aleatorio: el orden no revela el de llegada.
  ) order by x.assessment_id), '[]'::jsonb)
  from (
    select * from public.admin_filter_participants(p_filters)
    where status = 'completed' order by assessment_id limit p_limit offset p_offset
  ) x;
$$;

create or replace function public.admin_overview()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with p as materialized (select * from public.admin_participants),
  today as (select (now() at time zone 'America/Guayaquil')::date as d),
  -- Los tests anteriores a esta versión no registraron su inicio: duración 0, no cuentan.
  durations as (
    select extract(epoch from completed_at - started_at) as s
    from p where status = 'completed' and completed_at > started_at
  ),
  regs as (
    select (registered_at at time zone 'America/Guayaquil')::date as d, count(*) as n from p group by 1
  )
  select jsonb_build_object(
    'users', (select count(*) from p),
    'notStarted', (select count(*) from p where status = 'not_started'),
    'inProgress', (select count(*) from p where status = 'in_progress'),
    'abandoned', (select count(*) from p where status = 'abandoned'),
    'completed', (select count(*) from p where status = 'completed'),
    'avgSeconds', (select round(avg(s)) from durations),
    'medianSeconds', (select round(percentile_cont(0.5) within group (order by s)) from durations),
    'timedTests', (select count(*) from durations),
    'emailsSent', (select count(*) from p where email_status = 'sent'),
    'emailsFailed', (select count(*) from p where email_status = 'failed'),
    'emailsPending', (select count(*) from p where email_status = 'pending'),
    'daily', (
      select jsonb_agg(jsonb_build_object('date', g::date, 'count', coalesce(r.n, 0)) order by g)
      from today, generate_series(today.d - 29, today.d, interval '1 day') g
      left join regs r on r.d = g::date),
    'weekly', (
      select jsonb_agg(jsonb_build_object('date', w::date, 'count',
        (select coalesce(sum(r.n), 0) from regs r where r.d >= w::date and r.d < w::date + 7)) order by w)
      from today, generate_series(date_trunc('week', today.d::timestamp) - interval '11 weeks',
                                  date_trunc('week', today.d::timestamp), interval '1 week') w)
  );
$$;

create or replace function public.admin_riasec_stats(p_filters jsonb)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with p as materialized (
    select * from public.admin_filter_participants(p_filters) where status = 'completed'
  ),
  s as (
    select d.dim, d.ord, d.score
    from p cross join lateral (values
      ('R', 1, p.score_r), ('I', 2, p.score_i), ('A', 3, p.score_a),
      ('S', 4, p.score_s), ('E', 5, p.score_e), ('C', 6, p.score_c)) as d(dim, ord, score)
  )
  select jsonb_build_object(
    'total', (select count(*) from p),
    'ties', (select count(*) from p where has_top_tie),
    'topCodes', coalesce((
      select jsonb_agg(jsonb_build_object('code', riasec_code, 'count', n) order by n desc, riasec_code)
      from (select riasec_code, count(*) as n from p group by 1 order by n desc, riasec_code limit 10) t
    ), '[]'::jsonb),
    'dimensions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'dimension', dim, 'average', average, 'median', median, 'min', lo, 'max', hi, 'buckets', buckets) order by ord)
      from (
        select dim, ord, round(avg(score), 1) as average,
          percentile_cont(0.5) within group (order by score) as median, min(score) as lo, max(score) as hi,
          -- Cinco tramos: 0–19, 20–39, 40–59, 60–79 y 80–100.
          jsonb_build_array(
            count(*) filter (where score < 20), count(*) filter (where score between 20 and 39),
            count(*) filter (where score between 40 and 59), count(*) filter (where score between 60 and 79),
            count(*) filter (where score >= 80)) as buckets
        from s group by dim, ord) t
    ), '[]'::jsonb)
  );
$$;

-- Distribución de respuestas de cada pregunta del instrumento activo.
create or replace function public.admin_question_stats(p_filters jsonb)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with p as materialized (
    select assessment_id from public.admin_filter_participants(p_filters) where status = 'completed'
  ),
  a as materialized (
    select ans.question_id, ans.value, ans.updated_at > ans.answered_at as corrected
    from public.answers ans join p on p.assessment_id = ans.assessment_id
  ),
  inst as (select id from public.instruments where code = 'riasec36' and is_active)
  select jsonb_build_object(
    'total', (select count(*) from p),
    'options', (select jsonb_agg(jsonb_build_object('value', o.value, 'label', o.label) order by o.position)
                from public.answer_options o join inst on inst.id = o.instrument_id),
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'position', q.position, 'dimension', q.dimension, 'text', q.text,
        'answers', st.n, 'average', st.average, 'deviation', st.deviation, 'corrected', st.corrected,
        'counts', (select jsonb_object_agg(o.value, (select count(*) from a where a.question_id = q.id and a.value = o.value))
                   from public.answer_options o where o.instrument_id = q.instrument_id)
      ) order by q.position)
      from public.questions q join inst on inst.id = q.instrument_id
      cross join lateral (
        select count(*) as n, round(avg(a.value), 2) as average, round(stddev_pop(a.value), 2) as deviation,
          count(*) filter (where a.corrected) as corrected
        from a where a.question_id = q.id) st
      where q.is_active
    ), '[]'::jsonb)
  );
$$;

-- -----------------------------------------------------------------------------
-- Permisos: solo el backend (service_role)
-- -----------------------------------------------------------------------------
revoke all on public.admin_participants from public, anon, authenticated;
grant select on public.admin_participants to service_role;

do $$
declare f text;
begin
  foreach f in array array[
    'start_assessment(uuid, uuid)', 'submit_assessment(jsonb)',
    'admin_filter_participants(jsonb)', 'admin_list_participants(jsonb, integer, integer)',
    'admin_export_anonymous(jsonb, integer, integer)', 'admin_overview()',
    'admin_riasec_stats(jsonb)', 'admin_question_stats(jsonb)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
