-- Équipe Green World : adresse e-mail ou numéro SÉNEVÉ saisi dans la fiche (1er janvier 2027, soir).
-- Si le compte existe déjà, la fiche est reliée tout de suite. Sinon l'adresse attend : la fiche se relie
-- dès que le compte existe (adresse ou numéro confirmé), quand la personne ouvre son suivi ou ses réglages,
-- ou quand l'administrateur ouvre l'équipe. Aucun droit direct sur les tables, comme avant.

alter table seneve.gw_equipe_membres
  add column compte_attendu text not null default '' check (length(compte_attendu) <= 120);

create or replace function seneve._gw_equipe_membre_json(m seneve.gw_equipe_membres)
returns jsonb language sql stable set search_path = '' as $f$
  select jsonb_build_object('membre_id', m.membre_id, 'cree_le', m.cree_le, 'modifie_le', m.modifie_le, 'nom', m.nom,
    'telephone', m.telephone, 'code_distributeur', m.code_distributeur, 'parrain_id', m.parrain_id, 'date_entree', m.date_entree,
    'kit_achete', m.kit_achete, 'rang_initial', m.rang_initial, 'bv_initial', m.bv_initial, 'notes', m.notes, 'est_moi', m.est_moi,
    'auth_user_id', m.auth_user_id, 'compte_attendu', m.compte_attendu,
    'compte', (select coalesce(nullif(u.email, ''), u.phone) from auth.users u where u.id = m.auth_user_id))
$f$;
revoke all on function seneve._gw_equipe_membre_json(seneve.gw_equipe_membres) from public, anon, authenticated;

-- Le compte (id) qui porte cette adresse ou ce numéro : null s'il n'y en a aucun ou plusieurs.
-- p_confirme : ne retenir qu'une adresse ou un numéro confirmé (liaison automatique).
create function seneve._gw_equipe_compte_de(p_compte text, p_confirme boolean)
returns uuid language sql stable security definer set search_path = '' as $f$
  with c as (select btrim(coalesce(p_compte, '')) as s, regexp_replace(coalesce(p_compte, ''), '[^0-9]', '', 'g') as d),
  t as (
    select u.id from auth.users u, c
    where u.deleted_at is null and (
      (position('@' in c.s) > 0 and lower(btrim(u.email)) = lower(c.s) and (not p_confirme or u.email_confirmed_at is not null))
      or (position('@' in c.s) = 0 and length(c.d) >= 8 and coalesce(u.phone, '') <> ''
          and regexp_replace(u.phone, '[^0-9]', '', 'g') = c.d and (not p_confirme or u.phone_confirmed_at is not null))))
  select case when (select count(*) from t) = 1 then (select id from t) end
$f$;
revoke all on function seneve._gw_equipe_compte_de(text, boolean) from public, anon, authenticated;

-- Fiche : garder l'adresse ou le numéro ; relier tout de suite si le compte existe et n'est relié à aucune autre fiche.
create function seneve.staff_gw_equipe_compte_attendu(p_membre_id uuid, p_compte text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $f$
declare v_saisie text := btrim(coalesce(p_compte, '')); v_user uuid; v_autre text; v seneve.gw_equipe_membres;
begin
  perform seneve._gw_exiger_admin();
  lock table seneve.gw_equipe_membres in share row exclusive mode;
  if v_saisie <> '' and position('@' in v_saisie) = 0 and length(regexp_replace(v_saisie, '[^0-9]', '', 'g')) < 8 then
    raise exception 'Indique l’adresse e-mail ou le numéro du compte SÉNEVÉ.' using errcode = '22023';
  end if;
  if length(v_saisie) > 120 then
    raise exception 'Indique l’adresse e-mail ou le numéro du compte SÉNEVÉ.' using errcode = '22023';
  end if;
  select * into v from seneve.gw_equipe_membres where membre_id = p_membre_id;
  if v.membre_id is null then
    raise exception 'Cette fiche n’existe plus. Recharge la page.' using errcode = 'P0002';
  end if;
  if v.auth_user_id is not null then
    return seneve._gw_equipe_membre_json(v); -- déjà reliée : on ne change rien
  end if;
  if v_saisie <> '' then
    v_user := seneve._gw_equipe_compte_de(v_saisie, false);
    if v_user is not null then
      select nom into v_autre from seneve.gw_equipe_membres where auth_user_id = v_user;
      if v_autre is not null then
        raise exception 'Ce compte est déjà relié à une autre fiche : %.', v_autre using errcode = '23505';
      end if;
    end if;
  end if;
  update seneve.gw_equipe_membres
    set auth_user_id = v_user, compte_attendu = case when v_user is null then v_saisie else '' end, modifie_le = clock_timestamp()
  where membre_id = p_membre_id returning * into v;
  return seneve._gw_equipe_membre_json(v);
end $f$;

-- Ouverture de l'équipe par l'administrateur : relier les fiches en attente dont le compte existe maintenant (confirmé).
create function seneve.staff_gw_equipe_rattacher_attendus()
returns integer language plpgsql volatile security definer set search_path = '' as $f$
declare f record; v_user uuid; n integer := 0;
begin
  perform seneve._gw_exiger_admin();
  lock table seneve.gw_equipe_membres in share row exclusive mode;
  for f in select membre_id, compte_attendu from seneve.gw_equipe_membres where auth_user_id is null and compte_attendu <> '' loop
    v_user := seneve._gw_equipe_compte_de(f.compte_attendu, true);
    if v_user is not null and not exists (select 1 from seneve.gw_equipe_membres where auth_user_id = v_user) then
      update seneve.gw_equipe_membres set auth_user_id = v_user, compte_attendu = '', modifie_le = clock_timestamp() where membre_id = f.membre_id;
      n := n + 1;
    end if;
  end loop;
  return n;
end $f$;

-- Espace membre : si aucune fiche n'est encore reliée à ce compte, il prend la fiche qui l'attend
-- (une seule, avec son adresse ou son numéro confirmé). Puis, comme avant, seulement son propre résumé.
create or replace function seneve.gw_equipe_mon_suivi()
returns jsonb language plpgsql volatile security definer set search_path = '' as $f$
declare v_uid uuid := (select auth.uid()); v_membre uuid; v_attente uuid[]; r seneve.gw_equipe_resumes;
begin
  if v_uid is null then
    raise exception 'Session requise.' using errcode = '42501';
  end if;
  select membre_id into v_membre from seneve.gw_equipe_membres where auth_user_id = v_uid;
  if v_membre is null then
    select array_agg(m.membre_id) into v_attente from seneve.gw_equipe_membres m
    where m.auth_user_id is null and m.compte_attendu <> '' and seneve._gw_equipe_compte_de(m.compte_attendu, true) = v_uid;
    if coalesce(array_length(v_attente, 1), 0) = 1 then
      update seneve.gw_equipe_membres set auth_user_id = v_uid, compte_attendu = '', modifie_le = clock_timestamp()
      where membre_id = v_attente[1] and auth_user_id is null;
      v_membre := v_attente[1];
    end if;
  end if;
  if v_membre is null then
    return jsonb_build_object('lie', false);
  end if;
  select * into r from seneve.gw_equipe_resumes where membre_id = v_membre;
  return jsonb_build_object('lie', true, 'periode', to_char(r.periode, 'YYYY-MM'), 'resume', r.resume, 'maj_le', r.maj_le);
end $f$;

revoke all on function seneve.staff_gw_equipe_compte_attendu(uuid,text), seneve.staff_gw_equipe_rattacher_attendus(),
  seneve.gw_equipe_mon_suivi() from public, anon;
grant execute on function seneve.staff_gw_equipe_compte_attendu(uuid,text), seneve.staff_gw_equipe_rattacher_attendus(),
  seneve.gw_equipe_mon_suivi() to authenticated;
