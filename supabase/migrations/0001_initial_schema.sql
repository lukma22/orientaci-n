-- =============================================================================
-- Brújula · Esquema inicial (PostgreSQL / Supabase)
--
-- Dominios:
--   1. Instrumentos y preguntas  (instruments, answer_options, questions, question_revisions)
--   2. Participantes             (users)
--   3. Evaluaciones y respuestas (assessments, answers, assessment_recommendations)
--   4. Catálogo académico        (careers, institutions, income_sources, career_offerings)
--   5. Opiniones                 (feedback)
--
-- Reglas de negocio:
--   · Cada usuario hace UN solo test (assessments.user_id es único).
--   · Preguntas y opciones de respuesta se pueden editar; cada cambio de una
--     pregunta queda registrado en question_revisions.
--   · Una evaluación 'completed' exige sus 6 puntajes y el código RIASEC.
--   · No se guarda ningún usuario sin consentimiento (LOPDP).
--   · Cada participante tiene una cuenta de Supabase Auth (users.auth_user_id);
--     si se borra la cuenta, se borran su perfil, su test y sus respuestas.
--
-- Acceso: el backend de Next.js usa la service_role key (se salta RLS).
-- RLS queda activado y SIN políticas: anon/authenticated no ven nada.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Utilidad: mantener updated_at
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- =============================================================================
-- 1. INSTRUMENTOS Y PREGUNTAS
-- =============================================================================

-- Un instrumento es un cuestionario (p. ej. riasec36 v1). Sus preguntas y
-- opciones se pueden editar en el sitio; para un rediseño completo del test
-- se puede crear una versión nueva y activarla.
create table public.instruments (
  id          uuid primary key default gen_random_uuid(),
  code        text not null check (code ~ '^[a-z0-9_]+$'),
  version     smallint not null check (version > 0),
  name        text not null,
  description text not null default '',
  is_active   boolean not null default false,
  created_at  timestamptz not null default now(),
  constraint instruments_code_version_key unique (code, version)
);

-- Solo una versión activa por código de instrumento.
create unique index instruments_one_active_per_code
  on public.instruments (code) where is_active;

-- Opciones de respuesta de cada instrumento (Nada, Poco, Neutral…).
-- La etiqueta (label) y el orden se pueden editar libremente.
-- El valor (value) son los puntos que suma la opción: no se puede cambiar
-- mientras haya respuestas que lo usen, para no alterar puntajes ya calculados.
create table public.answer_options (
  instrument_id  uuid not null references public.instruments (id) on delete cascade,
  value          smallint not null check (value between 1 and 10),
  label          text not null check (char_length(btrim(label)) between 1 and 80),
  position       smallint not null check (position > 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (instrument_id, value),
  constraint answer_options_instrument_position_key
    unique (instrument_id, position) deferrable initially deferred
);

create trigger answer_options_set_updated_at
  before update on public.answer_options
  for each row execute function public.set_updated_at();

create table public.questions (
  id            uuid primary key default gen_random_uuid(),
  instrument_id uuid not null references public.instruments (id) on delete restrict,
  -- Orden de aparición. Diferible: permite intercambiar posiciones en una transacción.
  position      smallint not null check (position > 0),
  -- Clave estable usada por el frontend (riasec_01 … riasec_36). No cambia al editar.
  key           text not null,
  dimension     char(1) not null check (dimension in ('R', 'I', 'A', 'S', 'E', 'C')),
  text          text not null check (char_length(btrim(text)) > 0),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint questions_instrument_position_key
    unique (instrument_id, position) deferrable initially deferred,
  constraint questions_instrument_key_key unique (instrument_id, key),
  -- Necesaria para la FK compuesta de answers (garantiza mismo instrumento).
  constraint questions_id_instrument_key unique (id, instrument_id)
);

create trigger questions_set_updated_at
  before update on public.questions
  for each row execute function public.set_updated_at();

-- Historial de ediciones: guarda cómo era la pregunta antes de cada cambio,
-- para saber qué texto vio realmente cada participante.
create table public.question_revisions (
  id           bigint generated always as identity primary key,
  question_id  uuid not null references public.questions (id) on delete cascade,
  position     smallint not null,
  dimension    char(1) not null,
  text         text not null,
  valid_from   timestamptz not null,
  valid_to     timestamptz not null default now()
);

create index question_revisions_question_idx
  on public.question_revisions (question_id, valid_to desc);

create or replace function public.log_question_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (old.text, old.dimension, old.position) is distinct from
     (new.text, new.dimension, new.position) then
    insert into public.question_revisions (question_id, position, dimension, text, valid_from)
    values (old.id, old.position, old.dimension, old.text, old.updated_at);
  end if;
  return new;
end;
$$;

create trigger questions_log_revision
  after update on public.questions
  for each row execute function public.log_question_revision();

create or replace function public.prevent_question_key_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.key is distinct from old.key or new.instrument_id is distinct from old.instrument_id then
    raise exception 'La clave y el instrumento de una pregunta no se pueden modificar (pregunta %).', old.id;
  end if;
  return new;
end;
$$;

create trigger questions_immutable_key
  before update on public.questions
  for each row execute function public.prevent_question_key_change();

-- =============================================================================
-- 2. PARTICIPANTES
-- =============================================================================

create table public.users (
  id               uuid primary key default gen_random_uuid(),
  -- Cuenta de Supabase Auth (correo + contraseña). Obligatoria: el registro
  -- crea la cuenta y este perfil. Borrar la cuenta borra todos sus datos.
  auth_user_id     uuid not null references auth.users (id) on delete cascade,
  email            text not null check (email = lower(btrim(email)) and email like '%_@_%'),
  full_name        text not null check (char_length(btrim(full_name)) between 1 and 120),
  academic_stage   text not null check (
    academic_stage in ('Bachillerato', 'Educación superior', 'Reorientación profesional')
  ),
  province         text,
  canton           text,
  -- Consentimiento de tratamiento de datos (LOPDP Ecuador). Obligatorio:
  -- no se guarda a nadie que no haya aceptado. consent_version identifica
  -- el texto legal aceptado (p. ej. '2026-12-v1').
  consent_at       timestamptz not null,
  consent_version  text not null check (char_length(btrim(consent_version)) > 0),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint users_email_key unique (email),
  constraint users_auth_user_id_key unique (auth_user_id),
  constraint users_canton_requires_province check (canton is null or province is not null)
);

create trigger users_set_updated_at
  before update on public.users
  for each row execute function public.set_updated_at();

-- =============================================================================
-- 3. EVALUACIONES Y RESPUESTAS
-- =============================================================================

create table public.assessments (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.users (id) on delete cascade,
  instrument_id   uuid not null references public.instruments (id) on delete restrict,
  status          text not null default 'in_progress'
                  check (status in ('in_progress', 'completed', 'abandoned')),

  -- Contexto del participante en el momento del test (puede cambiar después).
  academic_stage  text not null check (
    academic_stage in ('Bachillerato', 'Educación superior', 'Reorientación profesional')
  ),
  province        text,
  canton          text,

  -- Resultados (0–100), calculados SIEMPRE en el servidor.
  score_r         smallint check (score_r between 0 and 100),
  score_i         smallint check (score_i between 0 and 100),
  score_a         smallint check (score_a between 0 and 100),
  score_s         smallint check (score_s between 0 and 100),
  score_e         smallint check (score_e between 0 and 100),
  score_c         smallint check (score_c between 0 and 100),
  riasec_code     char(3) check (riasec_code ~ '^[RIASEC]{3}$'),
  has_top_tie     boolean,

  started_at      timestamptz not null default now(),
  completed_at    timestamptz,
  email_sent_at   timestamptz,
  created_at      timestamptz not null default now(),

  -- Regla de negocio: un usuario solo puede hacer UN test.
  constraint assessments_user_key unique (user_id),
  constraint assessments_id_instrument_key unique (id, instrument_id),
  -- Una evaluación completada debe tener todos sus resultados.
  constraint assessments_completed_has_results check (
    status <> 'completed' or (
      completed_at is not null
      and score_r is not null and score_i is not null and score_a is not null
      and score_s is not null and score_e is not null and score_c is not null
      and riasec_code is not null and has_top_tie is not null
    )
  )
);

create index assessments_completed_idx on public.assessments (completed_at desc) where status = 'completed';
create index assessments_riasec_code_idx on public.assessments (riasec_code) where status = 'completed';
create index assessments_instrument_idx on public.assessments (instrument_id);

-- Una fila por pregunta respondida. Permite análisis por ítem.
-- Las FK compuestas impiden responder preguntas u opciones de otro instrumento.
-- Una respuesta se puede corregir (update); updated_at registra cuándo.
create table public.answers (
  assessment_id  uuid not null,
  question_id    uuid not null,
  instrument_id  uuid not null,
  value          smallint not null,
  answered_at    timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (assessment_id, question_id),
  foreign key (assessment_id, instrument_id)
    references public.assessments (id, instrument_id) on delete cascade,
  foreign key (question_id, instrument_id)
    references public.questions (id, instrument_id) on delete restrict,
  foreign key (instrument_id, value)
    references public.answer_options (instrument_id, value) on update restrict on delete restrict
);

create trigger answers_set_updated_at
  before update on public.answers
  for each row execute function public.set_updated_at();

create index answers_question_idx on public.answers (question_id);

-- =============================================================================
-- 4. CATÁLOGO ACADÉMICO
-- =============================================================================

-- Carrera "abstracta" (p. ej. Derecho). Base del matching con el perfil RIASEC.
create table public.careers (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name         text not null,
  description  text not null default '',
  -- Perfil RIASEC de la carrera (0–100). Vacío hasta definir el matching.
  profile_r    smallint check (profile_r between 0 and 100),
  profile_i    smallint check (profile_i between 0 and 100),
  profile_a    smallint check (profile_a between 0 and 100),
  profile_s    smallint check (profile_s between 0 and 100),
  profile_e    smallint check (profile_e between 0 and 100),
  profile_c    smallint check (profile_c between 0 and 100),
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint careers_slug_key unique (slug),
  constraint careers_name_key unique (name)
);

create trigger careers_set_updated_at
  before update on public.careers
  for each row execute function public.set_updated_at();

create table public.institutions (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  created_at  timestamptz not null default now(),
  constraint institutions_name_key unique (name)
);

-- Fuentes de los datos de ingresos (columna "Fuente" del Excel).
create table public.income_sources (
  id     smallint primary key,
  label  text not null
);

-- Oferta concreta: carrera × institución × nivel × ubicación, con ingresos.
create table public.career_offerings (
  id                 uuid primary key default gen_random_uuid(),
  career_id          uuid not null references public.careers (id) on delete cascade,
  institution_id     uuid not null references public.institutions (id) on delete restrict,
  level              text not null,
  province           text not null,
  canton             text not null,

  -- Profesión asociada (provisional según el Excel) y su código CIUO.
  occupation_name    text,
  ciuo_code          text,

  -- Ingresos mensuales de referencia (USD).
  income_p25         numeric(10, 2),
  income_p50         numeric(10, 2),
  income_p75         numeric(10, 2),
  income_source_id   smallint references public.income_sources (id),
  income_zone        text check (income_zone in ('Cantón', 'Provincia', 'País')),
  income_records     integer check (income_records >= 0),
  n_canton           integer check (n_canton >= 0),
  n_web              integer check (n_web >= 0),
  n_enemdu           integer check (n_enemdu >= 0),
  n_iess             integer check (n_iess >= 0),

  is_active          boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  constraint career_offerings_natural_key
    unique (career_id, institution_id, level, province, canton),
  constraint career_offerings_income_order check (
    income_p25 is null or income_p50 is null or income_p75 is null
    or (income_p25 <= income_p50 and income_p50 <= income_p75)
  )
);

create index career_offerings_career_idx on public.career_offerings (career_id);
create index career_offerings_location_idx on public.career_offerings (province, canton);
create index career_offerings_institution_idx on public.career_offerings (institution_id);

create trigger career_offerings_set_updated_at
  before update on public.career_offerings
  for each row execute function public.set_updated_at();

-- Carreras recomendadas a cada evaluación (ordenadas).
create table public.assessment_recommendations (
  assessment_id  uuid not null references public.assessments (id) on delete cascade,
  rank           smallint not null check (rank > 0),
  career_id      uuid not null references public.careers (id) on delete restrict,
  match_score    numeric(5, 2),
  primary key (assessment_id, rank),
  constraint assessment_recommendations_unique_career unique (assessment_id, career_id)
);

create index assessment_recommendations_career_idx
  on public.assessment_recommendations (career_id);

-- =============================================================================
-- 5. OPINIONES
-- =============================================================================

create table public.feedback (
  id             uuid primary key default gen_random_uuid(),
  assessment_id  uuid references public.assessments (id) on delete set null,
  rating         smallint check (rating between 1 and 5),
  message        text not null check (char_length(message) between 1 and 1200),
  created_at     timestamptz not null default now()
);

create index feedback_assessment_idx on public.feedback (assessment_id);

-- =============================================================================
-- SEGURIDAD
-- =============================================================================

alter table public.instruments                enable row level security;
alter table public.answer_options             enable row level security;
alter table public.questions                  enable row level security;
alter table public.question_revisions         enable row level security;
alter table public.users                      enable row level security;
alter table public.assessments                enable row level security;
alter table public.answers                    enable row level security;
alter table public.careers                    enable row level security;
alter table public.institutions               enable row level security;
alter table public.income_sources             enable row level security;
alter table public.career_offerings           enable row level security;
alter table public.assessment_recommendations enable row level security;
alter table public.feedback                   enable row level security;

-- Sin políticas => anon y authenticated no acceden.
-- Permisos explícitos para el backend (por si "auto grant" está desactivado).
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
