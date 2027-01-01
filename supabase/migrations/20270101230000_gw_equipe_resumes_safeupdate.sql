-- Correctif (1er janvier 2027, 23 h) : en production, les appels de l'application passent par PostgREST, où
-- l'extension pg_safeupdate refuse un DELETE sans WHERE (« DELETE requires a WHERE clause »). La publication
-- des résumés de l'espace membre échouait donc à chaque fois. Même fonction, avec une clause WHERE explicite.
create or replace function seneve.staff_gw_equipe_resumes_publier(p_resumes jsonb)
returns integer language plpgsql volatile security definer set search_path = '' as $f$
declare n integer;
begin
  perform seneve._gw_exiger_admin();
  if jsonb_typeof(p_resumes) <> 'array' or jsonb_array_length(p_resumes) > 5000 then
    raise exception 'Liste de résumés invalide.' using errcode = '22023';
  end if;
  delete from seneve.gw_equipe_resumes where membre_id is not null;
  insert into seneve.gw_equipe_resumes(membre_id, periode, resume)
  select (x->>'membre_id')::uuid, to_date(x->>'periode', 'YYYY-MM'), x->'resume'
  from jsonb_array_elements(p_resumes) x
  join seneve.gw_equipe_membres m on m.membre_id = (x->>'membre_id')::uuid and m.auth_user_id is not null
  where jsonb_typeof(x->'resume') = 'object';
  get diagnostics n = row_count;
  return n;
end $f$;
revoke all on function seneve.staff_gw_equipe_resumes_publier(jsonb) from public, anon;
grant execute on function seneve.staff_gw_equipe_resumes_publier(jsonb) to authenticated;
