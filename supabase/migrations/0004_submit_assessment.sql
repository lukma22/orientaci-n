-- =============================================================================
-- Brújula · Guardado atómico de un test completado
--
-- El backend llama a esta función por la Data API (POST /rest/v1/rpc/submit_assessment)
-- con el id del participante ya autenticado. Todo ocurre en UNA transacción:
-- evaluación, respuestas y recomendaciones se guardan juntas o no se guarda nada.
--
-- La etapa académica y la ubicación se copian del perfil del participante en el
-- momento del test. Los puntajes llegan calculados por el servidor de Next.js.
--
-- Errores que el backend traduce:
--   23505 (unique_violation) en assessments_user_key → ya hizo el test
--   P0001 'user_not_found'                           → el perfil no existe
--   P0001 'incomplete_answers'                       → faltan respuestas
-- =============================================================================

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
  v_expected       integer;
  v_received       integer;
begin
  insert into public.assessments (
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
  returning id, created_at into v_assessment_id, v_created_at;

  if v_assessment_id is null then
    raise exception 'user_not_found';
  end if;

  insert into public.answers (assessment_id, question_id, instrument_id, value)
  select v_assessment_id, (a ->> 'question_id')::uuid, v_instrument_id, (a ->> 'value')::smallint
  from jsonb_array_elements(payload -> 'answers') as a;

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

-- Las funciones nuevas son ejecutables por PUBLIC por defecto: se restringe
-- para que solo el backend (service_role) pueda llamarla.
revoke all on function public.submit_assessment(jsonb) from public;
revoke all on function public.submit_assessment(jsonb) from anon, authenticated;
grant execute on function public.submit_assessment(jsonb) to service_role;
