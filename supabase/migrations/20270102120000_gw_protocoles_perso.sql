-- Protocoles Bethesda : produits et protocoles composés par le praticien lui-même (2 janvier 2027).
-- Les protocoles Green World existants (seneve.gw_contenu) ne changent pas.
-- Réservé aux administrateurs, comme les ordonnances : aucune politique RLS ne donne accès aux tables ;
-- seules les fonctions staff_gw_* (qui vérifient le rôle administrateur) les lisent ou les écrivent.

create table seneve.gw_produits_perso (
  produit_id uuid primary key default gen_random_uuid(),
  cree_le timestamptz not null default clock_timestamp(),
  modifie_le timestamptz not null default clock_timestamp(),
  cree_par uuid not null,
  nom text not null check (length(btrim(nom)) between 1 and 160),
  donnees jsonb not null check (jsonb_typeof(donnees) = 'object' and pg_column_size(donnees) < 20000)
);

create table seneve.gw_protocoles_perso (
  protocole_id uuid primary key default gen_random_uuid(),
  cree_le timestamptz not null default clock_timestamp(),
  modifie_le timestamptz not null default clock_timestamp(),
  cree_par uuid not null,
  nom text not null check (length(btrim(nom)) between 1 and 200),
  donnees jsonb not null check (jsonb_typeof(donnees) = 'object' and pg_column_size(donnees) < 200000)
);

alter table seneve.gw_produits_perso enable row level security;
alter table seneve.gw_protocoles_perso enable row level security;
revoke all on seneve.gw_produits_perso, seneve.gw_protocoles_perso from public, anon, authenticated;

-- Tout ce que le praticien a enregistré : ses produits et ses protocoles.
create function seneve.staff_gw_perso()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
begin
  perform seneve._gw_exiger_admin();
  return jsonb_build_object(
    'produits', coalesce((select jsonb_agg(p.donnees || jsonb_build_object('id', p.produit_id, 'nom', p.nom, 'modifie_le', p.modifie_le) order by lower(p.nom))
      from seneve.gw_produits_perso p), '[]'::jsonb),
    'protocoles', coalesce((select jsonb_agg(p.donnees || jsonb_build_object('id', p.protocole_id, 'nom', p.nom, 'modifie_le', p.modifie_le) order by p.modifie_le desc)
      from seneve.gw_protocoles_perso p), '[]'::jsonb));
end $f$;

-- Nouveau produit (p_produit_id vide) ou modification (p_modifie_le doit être celui qu'on a lu).
create function seneve.staff_gw_produit_perso_enregistrer(p_produit_id uuid, p_modifie_le timestamptz, p_nom text, p_donnees jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $f$
declare v_uid uuid := seneve._gw_exiger_admin(); v seneve.gw_produits_perso;
  v_d jsonb := coalesce(p_donnees, '{}'::jsonb) - 'id' - 'nom' - 'modifie_le';
begin
  if p_produit_id is null then
    insert into seneve.gw_produits_perso(cree_par, nom, donnees) values (v_uid, btrim(p_nom), v_d) returning * into v;
  else
    update seneve.gw_produits_perso set nom = btrim(p_nom), donnees = v_d, modifie_le = clock_timestamp()
    where produit_id = p_produit_id and modifie_le = p_modifie_le returning * into v;
    if v.produit_id is null then
      raise exception 'Ce produit a été modifié entre-temps. Recharge la page.' using errcode = '40001';
    end if;
  end if;
  return v.donnees || jsonb_build_object('id', v.produit_id, 'nom', v.nom, 'modifie_le', v.modifie_le);
end $f$;

create function seneve.staff_gw_produit_perso_supprimer(p_produit_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $f$
begin
  perform seneve._gw_exiger_admin();
  delete from seneve.gw_produits_perso where produit_id = p_produit_id;
end $f$;

create function seneve.staff_gw_protocole_perso_enregistrer(p_protocole_id uuid, p_modifie_le timestamptz, p_nom text, p_donnees jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $f$
declare v_uid uuid := seneve._gw_exiger_admin(); v seneve.gw_protocoles_perso;
  v_d jsonb := coalesce(p_donnees, '{}'::jsonb) - 'id' - 'nom' - 'modifie_le';
begin
  if p_protocole_id is null then
    insert into seneve.gw_protocoles_perso(cree_par, nom, donnees) values (v_uid, btrim(p_nom), v_d) returning * into v;
  else
    update seneve.gw_protocoles_perso set nom = btrim(p_nom), donnees = v_d, modifie_le = clock_timestamp()
    where protocole_id = p_protocole_id and modifie_le = p_modifie_le returning * into v;
    if v.protocole_id is null then
      raise exception 'Ce protocole a été modifié entre-temps. Recharge la page.' using errcode = '40001';
    end if;
  end if;
  return v.donnees || jsonb_build_object('id', v.protocole_id, 'nom', v.nom, 'modifie_le', v.modifie_le);
end $f$;

create function seneve.staff_gw_protocole_perso_supprimer(p_protocole_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $f$
begin
  perform seneve._gw_exiger_admin();
  delete from seneve.gw_protocoles_perso where protocole_id = p_protocole_id;
end $f$;

revoke all on function seneve.staff_gw_perso(), seneve.staff_gw_produit_perso_enregistrer(uuid, timestamptz, text, jsonb),
  seneve.staff_gw_produit_perso_supprimer(uuid), seneve.staff_gw_protocole_perso_enregistrer(uuid, timestamptz, text, jsonb),
  seneve.staff_gw_protocole_perso_supprimer(uuid) from public, anon;
grant execute on function seneve.staff_gw_perso(), seneve.staff_gw_produit_perso_enregistrer(uuid, timestamptz, text, jsonb),
  seneve.staff_gw_produit_perso_supprimer(uuid), seneve.staff_gw_protocole_perso_enregistrer(uuid, timestamptz, text, jsonb),
  seneve.staff_gw_protocole_perso_supprimer(uuid) to authenticated;
