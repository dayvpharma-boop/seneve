-- Équipe Green World, espace membre (1er janvier 2027).
-- L'administrateur relie une fiche à un compte SÉNEVÉ. Le membre ne lit ensuite que SON résumé
-- (rang, BV du mois, ce qui lui manque), jamais les autres fiches ni les bonus de l'administrateur.
-- Le résumé est calculé par la page de l'administrateur (src/lib/equipe-gw.ts) et rangé ici ; aucune table n'a de droit direct.

alter table seneve.gw_equipe_membres
  add column auth_user_id uuid unique references auth.users(id) on delete set null;

create table seneve.gw_equipe_resumes (
  membre_id uuid primary key references seneve.gw_equipe_membres(membre_id) on delete cascade,
  periode date not null check (extract(day from periode) = 1),
  resume jsonb not null check (jsonb_typeof(resume) = 'object' and pg_column_size(resume) < 20000),
  maj_le timestamptz not null default clock_timestamp()
);
alter table seneve.gw_equipe_resumes enable row level security;
revoke all on seneve.gw_equipe_resumes from public, anon, authenticated;

-- La fiche vue par l'administrateur porte maintenant le compte relié (adresse ou numéro).
create or replace function seneve._gw_equipe_membre_json(m seneve.gw_equipe_membres)
returns jsonb language sql stable set search_path = '' as $f$
  select jsonb_build_object('membre_id', m.membre_id, 'cree_le', m.cree_le, 'modifie_le', m.modifie_le, 'nom', m.nom,
    'telephone', m.telephone, 'code_distributeur', m.code_distributeur, 'parrain_id', m.parrain_id, 'date_entree', m.date_entree,
    'kit_achete', m.kit_achete, 'rang_initial', m.rang_initial, 'bv_initial', m.bv_initial, 'notes', m.notes, 'est_moi', m.est_moi,
    'auth_user_id', m.auth_user_id,
    'compte', (select coalesce(nullif(u.email, ''), u.phone) from auth.users u where u.id = m.auth_user_id))
$f$;
revoke all on function seneve._gw_equipe_membre_json(seneve.gw_equipe_membres) from public, anon, authenticated;

-- Relier une fiche au compte SÉNEVÉ qui a cette adresse e-mail ou ce numéro.
create function seneve.staff_gw_equipe_membre_lier(p_membre_id uuid, p_compte text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $f$
declare v_saisie text := btrim(coalesce(p_compte, '')); v_chiffres text; v_user uuid; v_n integer; v_autre text; v seneve.gw_equipe_membres;
begin
  perform seneve._gw_exiger_admin();
  lock table seneve.gw_equipe_membres in share row exclusive mode;
  v_chiffres := regexp_replace(v_saisie, '[^0-9]', '', 'g');
  if position('@' in v_saisie) > 0 then
    select count(*), min(id::text)::uuid into v_n, v_user from auth.users where deleted_at is null and lower(btrim(email)) = lower(v_saisie);
  elsif length(v_chiffres) >= 8 then
    select count(*), min(id::text)::uuid into v_n, v_user from auth.users
      where deleted_at is null and coalesce(phone, '') <> '' and regexp_replace(phone, '[^0-9]', '', 'g') = v_chiffres;
  else
    raise exception 'Indique l’adresse e-mail ou le numéro du compte SÉNEVÉ.' using errcode = '22023';
  end if;
  if v_n = 0 then
    raise exception 'Aucun compte SÉNEVÉ avec cette adresse ou ce numéro.' using errcode = 'P0002';
  elsif v_n > 1 then
    raise exception 'Plusieurs comptes correspondent : utilise l’adresse e-mail.' using errcode = '22023';
  end if;
  select nom into v_autre from seneve.gw_equipe_membres where auth_user_id = v_user and membre_id <> p_membre_id;
  if v_autre is not null then
    raise exception 'Ce compte est déjà relié à une autre fiche : %.', v_autre using errcode = '23505';
  end if;
  update seneve.gw_equipe_membres set auth_user_id = v_user, modifie_le = clock_timestamp()
  where membre_id = p_membre_id returning * into v;
  if v.membre_id is null then
    raise exception 'Cette fiche n’existe plus. Recharge la page.' using errcode = 'P0002';
  end if;
  return seneve._gw_equipe_membre_json(v);
end $f$;

create function seneve.staff_gw_equipe_membre_delier(p_membre_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $f$
declare v seneve.gw_equipe_membres;
begin
  perform seneve._gw_exiger_admin();
  delete from seneve.gw_equipe_resumes where membre_id = p_membre_id;
  update seneve.gw_equipe_membres set auth_user_id = null, modifie_le = clock_timestamp()
  where membre_id = p_membre_id returning * into v;
  if v.membre_id is null then
    raise exception 'Cette fiche n’existe plus. Recharge la page.' using errcode = 'P0002';
  end if;
  return seneve._gw_equipe_membre_json(v);
end $f$;

-- Résumés calculés par la page de l'administrateur : [{membre_id, periode: 'AAAA-MM', resume: {...}}].
-- Remplace tous les résumés ; seules les fiches reliées à un compte sont gardées.
create function seneve.staff_gw_equipe_resumes_publier(p_resumes jsonb)
returns integer language plpgsql volatile security definer set search_path = '' as $f$
declare n integer;
begin
  perform seneve._gw_exiger_admin();
  if jsonb_typeof(p_resumes) <> 'array' or jsonb_array_length(p_resumes) > 5000 then
    raise exception 'Liste de résumés invalide.' using errcode = '22023';
  end if;
  delete from seneve.gw_equipe_resumes where membre_id is not null; -- pg_safeupdate exige un WHERE (voir 20270101230000)
  insert into seneve.gw_equipe_resumes(membre_id, periode, resume)
  select (x->>'membre_id')::uuid, to_date(x->>'periode', 'YYYY-MM'), x->'resume'
  from jsonb_array_elements(p_resumes) x
  join seneve.gw_equipe_membres m on m.membre_id = (x->>'membre_id')::uuid and m.auth_user_id is not null
  where jsonb_typeof(x->'resume') = 'object';
  get diagnostics n = row_count;
  return n;
end $f$;

-- Espace membre : le résumé de la fiche reliée au compte connecté, et rien d'autre.
create function seneve.gw_equipe_mon_suivi()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare v_uid uuid := (select auth.uid()); v_membre uuid; r seneve.gw_equipe_resumes;
begin
  if v_uid is null then
    raise exception 'Session requise.' using errcode = '42501';
  end if;
  select membre_id into v_membre from seneve.gw_equipe_membres where auth_user_id = v_uid;
  if v_membre is null then
    return jsonb_build_object('lie', false);
  end if;
  select * into r from seneve.gw_equipe_resumes where membre_id = v_membre;
  return jsonb_build_object('lie', true, 'periode', to_char(r.periode, 'YYYY-MM'), 'resume', r.resume, 'maj_le', r.maj_le);
end $f$;

revoke all on function seneve.staff_gw_equipe_membre_lier(uuid,text), seneve.staff_gw_equipe_membre_delier(uuid),
  seneve.staff_gw_equipe_resumes_publier(jsonb), seneve.gw_equipe_mon_suivi() from public, anon;
grant execute on function seneve.staff_gw_equipe_membre_lier(uuid,text), seneve.staff_gw_equipe_membre_delier(uuid),
  seneve.staff_gw_equipe_resumes_publier(jsonb), seneve.gw_equipe_mon_suivi() to authenticated;
