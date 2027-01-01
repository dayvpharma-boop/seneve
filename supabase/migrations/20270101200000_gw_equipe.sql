-- Équipe Green World de l'administrateur (1er janvier 2027) : membres, parrains, BV achetés par mois, valeur du BV.
-- Données personnelles (noms, téléphones, achats) : réservées aux administrateurs. RLS activé et aucun droit direct ;
-- seules les fonctions staff_gw_equipe_* (qui vérifient le rôle administrateur à chaque appel) lisent ou écrivent.
-- Les rangs et bonus estimés sont calculés dans la page (src/lib/equipe-gw.ts), pas ici.

create table seneve.gw_equipe_membres (
  membre_id uuid primary key default gen_random_uuid(),
  cree_le timestamptz not null default clock_timestamp(),
  modifie_le timestamptz not null default clock_timestamp(),
  cree_par uuid not null,
  nom text not null check (length(nom) between 1 and 120),
  telephone text not null default '' check (length(telephone) <= 40),
  code_distributeur text not null default '' check (length(code_distributeur) <= 40),
  parrain_id uuid references seneve.gw_equipe_membres(membre_id) on delete restrict,
  date_entree date,
  kit_achete boolean not null default true,
  rang_initial smallint not null default 0 check (rang_initial between 0 and 8),
  bv_initial numeric(14,2) not null default 0 check (bv_initial >= 0 and bv_initial < 100000000),
  notes text not null default '' check (length(notes) <= 2000),
  est_moi boolean not null default false,
  check (parrain_id is null or parrain_id <> membre_id),
  check (not est_moi or parrain_id is null)
);
create unique index gw_equipe_un_seul_moi on seneve.gw_equipe_membres(est_moi) where est_moi;
create index gw_equipe_parrain on seneve.gw_equipe_membres(parrain_id);

-- Achats personnels (PBV) d'un membre pour une période. periode = 1er jour du mois de clôture (clôture le 25).
create table seneve.gw_equipe_achats (
  membre_id uuid not null references seneve.gw_equipe_membres(membre_id) on delete cascade,
  periode date not null check (extract(day from periode) = 1),
  bv numeric(14,2) not null check (bv > 0 and bv < 10000000),
  modifie_le timestamptz not null default clock_timestamp(),
  primary key (membre_id, periode)
);

create table seneve.gw_equipe_reglages (
  reglage_id smallint primary key default 1 check (reglage_id = 1),
  valeur_bv numeric(10,4) not null default 0.8 check (valeur_bv > 0 and valeur_bv < 1000),
  modifie_le timestamptz not null default clock_timestamp()
);

alter table seneve.gw_equipe_membres enable row level security;
alter table seneve.gw_equipe_achats enable row level security;
alter table seneve.gw_equipe_reglages enable row level security;
revoke all on seneve.gw_equipe_membres, seneve.gw_equipe_achats, seneve.gw_equipe_reglages from public, anon, authenticated;

create function seneve._gw_equipe_membre_json(m seneve.gw_equipe_membres)
returns jsonb language sql stable set search_path = '' as $f$
  select jsonb_build_object('membre_id', m.membre_id, 'cree_le', m.cree_le, 'modifie_le', m.modifie_le, 'nom', m.nom,
    'telephone', m.telephone, 'code_distributeur', m.code_distributeur, 'parrain_id', m.parrain_id, 'date_entree', m.date_entree,
    'kit_achete', m.kit_achete, 'rang_initial', m.rang_initial, 'bv_initial', m.bv_initial, 'notes', m.notes, 'est_moi', m.est_moi)
$f$;
revoke all on function seneve._gw_equipe_membre_json(seneve.gw_equipe_membres) from public, anon, authenticated;

-- Tout le suivi en une lecture (l'équipe d'une personne reste petite).
create function seneve.staff_gw_equipe()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
begin
  perform seneve._gw_exiger_admin();
  return jsonb_build_object(
    'membres', coalesce((select jsonb_agg(seneve._gw_equipe_membre_json(m) order by m.est_moi desc, m.nom) from seneve.gw_equipe_membres m), '[]'::jsonb),
    'achats', coalesce((select jsonb_agg(jsonb_build_object('membre_id', a.membre_id, 'periode', to_char(a.periode, 'YYYY-MM'), 'bv', a.bv)
                         order by a.periode, a.membre_id) from seneve.gw_equipe_achats a), '[]'::jsonb),
    'reglages', jsonb_build_object('valeur_bv', coalesce((select r.valeur_bv from seneve.gw_equipe_reglages r where r.reglage_id = 1), 0.8)));
end $f$;

-- Ajouter (p_membre_id null) ou modifier un membre. Refuse une boucle de parrains et un second « moi ».
create function seneve.staff_gw_equipe_membre_enregistrer(
  p_membre_id uuid, p_modifie_le timestamptz, p_nom text, p_telephone text, p_code_distributeur text, p_parrain_id uuid,
  p_date_entree date, p_kit_achete boolean, p_rang_initial integer, p_bv_initial numeric, p_notes text, p_est_moi boolean)
returns jsonb language plpgsql volatile security definer set search_path = '' as $f$
declare v_uid uuid := seneve._gw_exiger_admin(); v seneve.gw_equipe_membres; v_x uuid; v_pas integer := 0;
  v_moi boolean := coalesce(p_est_moi, false); v_parrain uuid := case when coalesce(p_est_moi, false) then null else p_parrain_id end;
begin
  -- Une écriture à la fois : la vérification des boucles reste juste.
  lock table seneve.gw_equipe_membres in share row exclusive mode;
  if length(btrim(coalesce(p_nom, ''))) = 0 then
    raise exception 'Le nom du membre est obligatoire.' using errcode = '22023';
  end if;
  if v_parrain is not null then
    if not exists (select 1 from seneve.gw_equipe_membres where membre_id = v_parrain) then
      raise exception 'Ce parrain n’existe plus. Recharge la page.' using errcode = '22023';
    end if;
    if p_membre_id is not null then
      v_x := v_parrain;
      while v_x is not null and v_pas < 100000 loop
        if v_x = p_membre_id then
          raise exception 'Ce parrain fait partie du groupe de ce membre : choisis quelqu’un au-dessus de lui.' using errcode = '22023';
        end if;
        select parrain_id into v_x from seneve.gw_equipe_membres where membre_id = v_x;
        v_pas := v_pas + 1;
      end loop;
    end if;
  end if;
  if v_moi and exists (select 1 from seneve.gw_equipe_membres where est_moi and membre_id is distinct from p_membre_id) then
    raise exception 'Ta propre fiche existe déjà.' using errcode = '23505';
  end if;
  if p_membre_id is null then
    insert into seneve.gw_equipe_membres(cree_par, nom, telephone, code_distributeur, parrain_id, date_entree, kit_achete,
      rang_initial, bv_initial, notes, est_moi)
    values (v_uid, btrim(p_nom), btrim(coalesce(p_telephone, '')), btrim(coalesce(p_code_distributeur, '')), v_parrain, p_date_entree,
      coalesce(p_kit_achete, true), coalesce(p_rang_initial, 0), coalesce(p_bv_initial, 0), btrim(coalesce(p_notes, '')), v_moi)
    returning * into v;
  else
    update seneve.gw_equipe_membres set nom = btrim(p_nom), telephone = btrim(coalesce(p_telephone, '')),
      code_distributeur = btrim(coalesce(p_code_distributeur, '')), parrain_id = v_parrain, date_entree = p_date_entree,
      kit_achete = coalesce(p_kit_achete, true), rang_initial = coalesce(p_rang_initial, 0), bv_initial = coalesce(p_bv_initial, 0),
      notes = btrim(coalesce(p_notes, '')), est_moi = v_moi, modifie_le = clock_timestamp()
    where membre_id = p_membre_id and modifie_le = p_modifie_le
    returning * into v;
    if v.membre_id is null then
      raise exception 'Cette fiche a été modifiée entre-temps. Recharge la page.' using errcode = '40001';
    end if;
  end if;
  return seneve._gw_equipe_membre_json(v);
end $f$;

create function seneve.staff_gw_equipe_membre_supprimer(p_membre_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $f$
begin
  perform seneve._gw_exiger_admin();
  lock table seneve.gw_equipe_membres in share row exclusive mode;
  if exists (select 1 from seneve.gw_equipe_membres where parrain_id = p_membre_id) then
    raise exception 'Ce membre a des filleuls : change d’abord leur parrain.' using errcode = '23503';
  end if;
  delete from seneve.gw_equipe_membres where membre_id = p_membre_id;
end $f$;

-- BV d'une période pour plusieurs membres : [{membre_id, bv}] ; bv vide ou 0 efface la ligne.
create function seneve.staff_gw_equipe_bv_enregistrer(p_periode date, p_lignes jsonb)
returns integer language plpgsql volatile security definer set search_path = '' as $f$
declare l jsonb; v_id uuid; v_bv numeric; n integer := 0;
begin
  perform seneve._gw_exiger_admin();
  if p_periode is null or extract(day from p_periode) <> 1 then
    raise exception 'Période invalide.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_lignes) <> 'array' or jsonb_array_length(p_lignes) > 5000 then
    raise exception 'Liste de BV invalide.' using errcode = '22023';
  end if;
  for l in select * from jsonb_array_elements(p_lignes) loop
    v_id := (l->>'membre_id')::uuid;
    v_bv := nullif(l->>'bv', '')::numeric;
    if v_bv is not null and (v_bv < 0 or v_bv >= 10000000) then
      raise exception 'BV invalide.' using errcode = '22023';
    end if;
    if not exists (select 1 from seneve.gw_equipe_membres where membre_id = v_id) then
      raise exception 'Un membre n’existe plus. Recharge la page.' using errcode = '22023';
    end if;
    if v_bv is null or v_bv = 0 then
      delete from seneve.gw_equipe_achats where membre_id = v_id and periode = p_periode;
    else
      insert into seneve.gw_equipe_achats(membre_id, periode, bv) values (v_id, p_periode, round(v_bv, 2))
      on conflict (membre_id, periode) do update set bv = excluded.bv, modifie_le = clock_timestamp();
    end if;
    n := n + 1;
  end loop;
  return n;
end $f$;

create function seneve.staff_gw_equipe_reglages_enregistrer(p_valeur_bv numeric)
returns jsonb language plpgsql volatile security definer set search_path = '' as $f$
begin
  perform seneve._gw_exiger_admin();
  if p_valeur_bv is null or p_valeur_bv <= 0 or p_valeur_bv >= 1000 then
    raise exception 'Valeur du BV invalide.' using errcode = '22023';
  end if;
  insert into seneve.gw_equipe_reglages(reglage_id, valeur_bv) values (1, p_valeur_bv)
  on conflict (reglage_id) do update set valeur_bv = excluded.valeur_bv, modifie_le = clock_timestamp();
  return jsonb_build_object('valeur_bv', p_valeur_bv);
end $f$;

revoke all on function seneve.staff_gw_equipe(),
  seneve.staff_gw_equipe_membre_enregistrer(uuid,timestamptz,text,text,text,uuid,date,boolean,integer,numeric,text,boolean),
  seneve.staff_gw_equipe_membre_supprimer(uuid), seneve.staff_gw_equipe_bv_enregistrer(date,jsonb),
  seneve.staff_gw_equipe_reglages_enregistrer(numeric)
  from public, anon;
grant execute on function seneve.staff_gw_equipe(),
  seneve.staff_gw_equipe_membre_enregistrer(uuid,timestamptz,text,text,text,uuid,date,boolean,integer,numeric,text,boolean),
  seneve.staff_gw_equipe_membre_supprimer(uuid), seneve.staff_gw_equipe_bv_enregistrer(date,jsonb),
  seneve.staff_gw_equipe_reglages_enregistrer(numeric)
  to authenticated;
