-- Équipe Green World : saisie des BV par ajout. Chaque achat saisi devient une ligne datée ; le total du mois
-- (seneve.gw_equipe_achats, lu par la page et par l'espace membre) est toujours la somme de ces lignes.
-- Plus aucune saisie n'écrase un total : une erreur se corrige en retirant la ligne concernée.
-- Même protection que le reste du suivi : RLS activé, aucun droit direct, accès par fonctions réservées à l'administrateur.

create table seneve.gw_equipe_achat_lignes (
  ligne_id uuid primary key default gen_random_uuid(),
  membre_id uuid not null references seneve.gw_equipe_membres(membre_id) on delete cascade,
  periode date not null check (extract(day from periode) = 1),
  bv numeric(14,2) not null check (bv > 0 and bv < 10000000),
  -- true : total du mois saisi avant ce changement, repris tel quel comme premier achat.
  reprise boolean not null default false,
  cree_le timestamptz not null default clock_timestamp()
);
create index gw_equipe_achat_lignes_membre on seneve.gw_equipe_achat_lignes(membre_id, periode);
alter table seneve.gw_equipe_achat_lignes enable row level security;
revoke all on seneve.gw_equipe_achat_lignes from public, anon, authenticated;

-- Reprise des totaux existants : une ligne par membre et par mois, sans rien changer aux chiffres.
insert into seneve.gw_equipe_achat_lignes(membre_id, periode, bv, reprise, cree_le)
select a.membre_id, a.periode, a.bv, true, a.modifie_le from seneve.gw_equipe_achats a
where not exists (select 1 from seneve.gw_equipe_achat_lignes l where l.membre_id = a.membre_id and l.periode = a.periode);

-- Recalcule le total d'un membre pour un mois à partir de ses lignes.
create function seneve._gw_equipe_total_recalculer(p_membre_id uuid, p_periode date)
returns void language plpgsql volatile security definer set search_path = '' as $f$
declare v_total numeric;
begin
  select sum(l.bv) into v_total from seneve.gw_equipe_achat_lignes l where l.membre_id = p_membre_id and l.periode = p_periode;
  if v_total is null then
    delete from seneve.gw_equipe_achats where membre_id = p_membre_id and periode = p_periode;
  elsif v_total >= 10000000 then
    raise exception 'BV invalide.' using errcode = '22023';
  else
    insert into seneve.gw_equipe_achats(membre_id, periode, bv) values (p_membre_id, p_periode, v_total)
    on conflict (membre_id, periode) do update set bv = excluded.bv, modifie_le = clock_timestamp();
  end if;
end $f$;
revoke all on function seneve._gw_equipe_total_recalculer(uuid, date) from public, anon, authenticated;

-- Ajoute des achats pour une période : [{membre_id, bv}] ; une case vide ou 0 est ignorée. Renvoie le nombre d'achats ajoutés.
create function seneve.staff_gw_equipe_bv_ajouter(p_periode date, p_lignes jsonb)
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
    if v_bv is null or v_bv = 0 then continue; end if;
    if v_bv < 0 or v_bv >= 10000000 then
      raise exception 'BV invalide.' using errcode = '22023';
    end if;
    -- Verrou sur la fiche : deux saisies en même temps ne se perdent pas.
    perform 1 from seneve.gw_equipe_membres where membre_id = v_id for update;
    if not found then
      raise exception 'Un membre n’existe plus. Recharge la page.' using errcode = '22023';
    end if;
    insert into seneve.gw_equipe_achat_lignes(membre_id, periode, bv) values (v_id, p_periode, round(v_bv, 2));
    perform seneve._gw_equipe_total_recalculer(v_id, p_periode);
    n := n + 1;
  end loop;
  return n;
end $f$;

-- Retire un achat saisi par erreur ; le total du mois est recalculé.
create function seneve.staff_gw_equipe_achat_retirer(p_ligne_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $f$
declare v_membre uuid; v_periode date;
begin
  perform seneve._gw_exiger_admin();
  select l.membre_id, l.periode into v_membre, v_periode from seneve.gw_equipe_achat_lignes l where l.ligne_id = p_ligne_id;
  if v_membre is null then
    raise exception 'Cet achat n’existe plus. Recharge la page.' using errcode = '22023';
  end if;
  perform 1 from seneve.gw_equipe_membres where membre_id = v_membre for update;
  delete from seneve.gw_equipe_achat_lignes where ligne_id = p_ligne_id;
  perform seneve._gw_equipe_total_recalculer(v_membre, v_periode);
end $f$;

-- L'ancienne saisie remplaçait le total : elle est fermée. Une page pas encore actualisée reçoit ce message.
create or replace function seneve.staff_gw_equipe_bv_enregistrer(p_periode date, p_lignes jsonb)
returns integer language plpgsql volatile security definer set search_path = '' as $f$
begin
  perform seneve._gw_exiger_admin();
  raise exception 'La saisie des BV a changé : actualise SÉNEVÉ.' using errcode = '22023';
end $f$;

-- Lecture complète : ajoute les achats saisis (lignes) aux totaux.
create or replace function seneve.staff_gw_equipe()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
begin
  perform seneve._gw_exiger_admin();
  return jsonb_build_object(
    'membres', coalesce((select jsonb_agg(seneve._gw_equipe_membre_json(m) order by m.est_moi desc, m.nom) from seneve.gw_equipe_membres m), '[]'::jsonb),
    'achats', coalesce((select jsonb_agg(jsonb_build_object('membre_id', a.membre_id, 'periode', to_char(a.periode, 'YYYY-MM'), 'bv', a.bv)
                         order by a.periode, a.membre_id) from seneve.gw_equipe_achats a), '[]'::jsonb),
    'lignes', coalesce((select jsonb_agg(jsonb_build_object('ligne_id', l.ligne_id, 'membre_id', l.membre_id, 'periode', to_char(l.periode, 'YYYY-MM'),
                         'bv', l.bv, 'reprise', l.reprise, 'cree_le', l.cree_le) order by l.cree_le desc)
                        from seneve.gw_equipe_achat_lignes l), '[]'::jsonb),
    'reglages', jsonb_build_object('valeur_bv', coalesce((select r.valeur_bv from seneve.gw_equipe_reglages r where r.reglage_id = 1), 0.8)));
end $f$;

revoke all on function seneve.staff_gw_equipe_bv_ajouter(date, jsonb), seneve.staff_gw_equipe_achat_retirer(uuid) from public, anon;
grant execute on function seneve.staff_gw_equipe_bv_ajouter(date, jsonb), seneve.staff_gw_equipe_achat_retirer(uuid) to authenticated;
