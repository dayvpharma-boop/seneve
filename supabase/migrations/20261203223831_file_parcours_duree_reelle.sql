alter table seneve.entitlements add column formation_duree_reelle boolean not null default false;
create function seneve_private.parcours_principal(p_programme text)
returns boolean language sql stable set search_path to ''
as $$ select p_programme not like 'ABONNE_CONTINUITE%' and not exists
 (select 1 from seneve.hd_programme_links where programme_id=p_programme) $$;
create function seneve_private.formation_parent_conforme(p_droit uuid)
returns boolean language sql stable security definer set search_path to ''
as $$
 select exists (
 select 1 from seneve.entitlements d
 join seneve.abonnements a on a.entitlement_id=d.parent_entitlement_id and a.participant_id=d.participant_id
 join seneve.entitlements parent on parent.entitlement_id=a.entitlement_id and parent.participant_id=d.participant_id
 join seneve.payment_events pe on pe.payment_event_id=a.payment_event_id and pe.participant_id=d.participant_id
 where d.entitlement_id=p_droit and d.etat='actif' and d.origine='abonnement' and d.offre_id like 'FORMATION_%'
 and a.formule in ('plus','accompagnement') and now()>=a.debut
 and ((parent.etat='actif' and (now()<a.fin or d.formation_duree_reelle))
      or (parent.etat='expire' and d.formation_duree_reelle and now()>=a.fin))
 and pe.signature_verifiee and pe.controle='ok' and pe.statut_traitement='acces_ouvert');
$$;
create function seneve_private.droit_file_principale(p_droit uuid)
returns boolean language sql stable security definer set search_path to ''
as $$
 select exists(select 1 from seneve.entitlements d where d.entitlement_id=p_droit and d.etat='actif'
 and (case when d.origine='abonnement' and d.offre_id like 'FORMATION_%' then seneve_private.formation_parent_conforme(d.entitlement_id)
 else d.fin is null or now()<d.fin end));
$$;
revoke all on function seneve_private.parcours_principal(text), seneve_private.formation_parent_conforme(uuid), seneve_private.droit_file_principale(uuid) from public, anon, authenticated;


CREATE OR REPLACE FUNCTION seneve_private.inscription_abonnement_autorisee(p_inscription uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select 1 from seneve.enrollments e left join seneve.entitlements d on d.entitlement_id=e.entitlement_id
 where e.enrollment_id=p_inscription and (auth.uid() is null or e.participant_id=seneve.current_participant_id())
 and (d.origine is distinct from 'abonnement' or d.offre_id not like 'FORMATION_%'
 or (d.etat='actif' and now()>=d.debut and now()<d.fin
 and (case when d.formation_duree_reelle then seneve_private.formation_parent_conforme(d.entitlement_id)
      else exists(select 1 from seneve.abonnements a where a.entitlement_id=d.parent_entitlement_id
       and a.participant_id=e.participant_id and now()>=a.debut and now()<a.fin)
       and seneve_private.abonnement_valide(e.participant_id,now(),array['plus','accompagnement']) end))));
$function$;

CREATE OR REPLACE FUNCTION seneve_private.synchroniser_avantages_abonnement(p_abonnement uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a seneve.abonnements%rowtype; o record; droit uuid; version_publiee int; v_debut date; hd uuid; enfant uuid; resultat jsonb; mois_actuel int; tentative int; v_duree_reelle boolean;
begin
 select * into a from seneve.abonnements where abonnement_id=p_abonnement for update;
 if not found then return; end if;
 if not exists(select 1 from seneve.entitlements d join seneve.payment_events pe using(payment_event_id)
 where d.entitlement_id=a.entitlement_id and d.participant_id=a.participant_id and d.etat='actif'
 and pe.signature_verifiee and pe.controle='ok' and pe.statut_traitement='acces_ouvert') then return; end if;
 update seneve.entitlements set debut=a.debut,fin=a.fin where entitlement_id=a.entitlement_id;
 if a.formule not in ('plus','accompagnement') or a.fin<=now() or a.debut>now() then return; end if;
 for o in select f.* from seneve.offers f join seneve.offers source on source.offre_id=a.offre_id
 where f.offre_id in ('FORMATION_30J_FR','FORMATION_90J_FR','FORMATION_30J_EN','FORMATION_90J_EN')
 and f.langue=source.langue and f.actif
 -- Préserver les anciens achats et toutes les autres formules : exception Plus mensuel FR/EN uniquement.
 and not (a.formule='plus' and a.periode='mois' and f.offre_id in ('FORMATION_90J_FR','FORMATION_90J_EN')
 and coalesce((select coalesce(pe.date_paiement,pe.recu_le) from seneve.payment_events pe where pe.payment_event_id=a.payment_event_id),a.cree_le)>=timestamptz '2026-12-03 22:10:00+00')
 order by (select duree_jours from seneve.programmes where programme_id=f.programme_id),f.offre_id
 loop
 select max(version) into version_publiee from seneve.programme_versions
 where programme_id=o.programme_id and etat='publiee';
 if version_publiee is null then raise exception 'Formation incluse non publiée : %',o.offre_id; end if;
   select entitlement_id, formation_duree_reelle into droit, v_duree_reelle from seneve.entitlements
 where parent_entitlement_id=a.entitlement_id and offre_id=o.offre_id and origine='abonnement'
 order by cree_le limit 1;
 if droit is null then
    v_duree_reelle := a.cree_le >= timestamptz '2026-12-03T22:38:27.324Z' and (a.periode='an' or o.offre_id in ('FORMATION_30J_FR','FORMATION_30J_EN'));
   insert into seneve.entitlements(participant_id,offre_id,origine,etat,debut,fin,parent_entitlement_id,formation_duree_reelle)
   values(a.participant_id,o.offre_id,'abonnement','actif',a.debut,a.fin,a.entitlement_id,v_duree_reelle) returning entitlement_id into droit;
 end if;
 if not exists(select 1 from seneve.enrollments where participant_id=a.participant_id and programme_id=o.programme_id and etat<>'annulee')
 and not exists(select 1 from seneve.parcours_planifies q where q.participant_id=a.participant_id and q.programme_id=o.programme_id
     and (q.entitlement_id=droit and q.etat='demarre' or q.etat='en_attente' and seneve_private.droit_file_principale(q.entitlement_id))) then
 select greatest((now() at time zone 'Africa/Kinshasa')::date,
 coalesce((select max(coalesce(e.date_fin_prevue,e.date_debut+coalesce(p.duree_jours,7)-1))+1
 from seneve.enrollments e join seneve.programmes p using(programme_id)
 where e.participant_id=a.participant_id and e.etat in('active','en_pause')
 and not exists(select 1 from seneve.hd_programme_links l where l.programme_id=e.programme_id)
 and e.programme_id not like 'ABONNE_CONTINUITE%'),current_date),
 coalesce((select max(q.date_debut+coalesce(p.duree_jours,7)-1)+1
 from seneve.parcours_planifies q join seneve.programmes p using(programme_id)
 where q.participant_id=a.participant_id and q.etat='en_attente'
 and seneve_private.parcours_principal(q.programme_id) and seneve_private.droit_file_principale(q.entitlement_id)),current_date)) into v_debut;
 if v_duree_reelle or v_debut<(a.fin at time zone 'Africa/Kinshasa')::date then
 insert into seneve.parcours_planifies(participant_id,programme_id,entitlement_id,date_debut)
 values(a.participant_id,o.programme_id,droit,v_debut)
 on conflict(entitlement_id) do nothing;
 end if;
 end if;
 end loop;
 -- Réserver les six mois du cycle HD existant, sans changer son début ni sa progression.
 if a.periode='an' then
 perform seneve._ouvrir_mois_habitudes(a.participant_id,a.entitlement_id);
 select e.enrollment_id into hd from seneve.enrollments e
 join seneve.hd_programme_links l using(programme_id,version,langue)
 where e.participant_id=a.participant_id and e.etat in('active','en_pause') and l.actif
 order by e.date_debut desc limit 1;
 if hd is not null then
 for tentative in 1..5 loop
 select max(mois) into mois_actuel from seneve.hd_access_periods where enrollment_id=hd;
 exit when mois_actuel is null or mois_actuel>=6;
 select d.entitlement_id into enfant from seneve.entitlements d
 where d.parent_entitlement_id=a.entitlement_id and d.offre_id=a.offre_id and d.origine='abonnement' and d.etat='actif'
 and not exists(select 1 from seneve.hd_access_periods p where p.entitlement_id=d.entitlement_id)
 and not exists(select 1 from seneve.hd_cycles_planifies q where q.entitlement_id=d.entitlement_id)
 order by d.cree_le,d.entitlement_id limit 1;
 exit when enfant is null;
 resultat:=seneve._ouvrir_mois_habitudes(a.participant_id,enfant);
 exit when not coalesce((resultat->>'ouvert')::boolean,false);
 end loop;
 end if;
 end if;
end$function$;

CREATE OR REPLACE FUNCTION seneve._ouvrir_acces(p_payment_event_id uuid, p_participant_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_pe seneve.payment_events%rowtype; v_offre seneve.offers%rowtype; v_prog seneve.programmes%rowtype;
  v_version integer; v_ent uuid; v_enr uuid; v_enr_ent uuid; v_enr_fin date; v_debut date; v_dernier date;
  v_plan uuid; v_paye_le timestamptz;
  v_auj date := (now() at time zone 'Africa/Kinshasa')::date;
  v_file boolean; v_n integer; v_prog_id text; v_hd jsonb; v_hd_jour date; v_enr2 uuid; v_plan2 uuid;
begin
  select * into v_pe from seneve.payment_events where payment_event_id = p_payment_event_id for update;
  if not found then raise exception 'Paiement introuvable.' using errcode = 'P0002'; end if;
  if v_pe.statut_traitement in ('acces_ouvert', 'revoque') then
    select entitlement_id into v_ent from seneve.entitlements where payment_event_id = p_payment_event_id;
    return jsonb_build_object('resultat', 'deja_' || v_pe.statut_traitement, 'entitlement_id', v_ent);
  end if;
  -- Même contrôle lors d'un rattachement différé ; aucun nouveau droit sans paiement conforme.
  -- Les accès déjà ouverts ont été retournés ci-dessus et restent inchangés.
  if v_pe.signature_verifiee is not true or coalesce(v_pe.controle, '') <> 'ok' then
    update seneve.payment_events
       set statut_traitement = 'a_examiner', traite_le = now()
     where payment_event_id = p_payment_event_id;
    insert into seneve.audit_events (acteur, action, objet, resultat, details)
    values ('paiement', 'ouverture_acces', 'payment_event:' || p_payment_event_id, 'a_examiner',
            jsonb_build_object('controle', v_pe.controle, 'signature_verifiee', v_pe.signature_verifiee));
    return jsonb_build_object('resultat', 'a_examiner', 'controle', v_pe.controle,
                             'payment_event_id', p_payment_event_id);
  end if;
  select * into v_offre from seneve.offers where offre_id = v_pe.offre_id;
  if not found then raise exception 'Aucune offre liée à ce paiement.' using errcode = 'P0002'; end if;
  perform pg_advisory_xact_lock(hashtext('participant:' || p_participant_id::text));
  v_paye_le := coalesce(v_pe.date_paiement, v_pe.recu_le);
  insert into seneve.entitlements (participant_id, offre_id, origine, payment_event_id, etat, debut, fin)
  values (p_participant_id, v_offre.offre_id, 'achat', p_payment_event_id, 'actif', v_paye_le,
          case when v_offre.duree_acces_jours is null then null else v_paye_le + make_interval(days => v_offre.duree_acces_jours) end)
  on conflict (payment_event_id) where payment_event_id is not null do nothing
  returning entitlement_id into v_ent;
  if v_ent is null then select entitlement_id into v_ent from seneve.entitlements where payment_event_id = p_payment_event_id; end if;

  if v_offre.offre_id like 'CONTINUITE_MENSUEL_%' then
    select count(*) into v_n from seneve.entitlements
     where participant_id = p_participant_id and offre_id = v_offre.offre_id and etat <> 'revoque';
    v_prog_id := case (v_n - 1) % 3 when 1 then 'ABONNE_CONTINUITE_M2_' when 2 then 'ABONNE_CONTINUITE_M3_' else 'ABONNE_CONTINUITE_' end
                 || upper(coalesce(nullif(v_offre.langue, ''), 'fr')) || '_V1';
    if not exists (select 1 from seneve.programme_versions where programme_id = v_prog_id and etat = 'publiee') then
      v_prog_id := v_offre.programme_id;
    end if;
    select max(coalesce(e.date_fin_prevue, e.date_debut + (coalesce(pr.duree_jours, 30) - 1))) into v_enr_fin
      from seneve.enrollments e join seneve.programmes pr on pr.programme_id = e.programme_id
     where e.participant_id = p_participant_id and e.programme_id like 'ABONNE_CONTINUITE%' and e.etat in ('active', 'en_pause');
    select max(p.date_debut + (coalesce(pr.duree_jours, 30) - 1)) into v_dernier
      from seneve.parcours_planifies p join seneve.programmes pr on pr.programme_id = p.programme_id
     where p.participant_id = p_participant_id and p.programme_id like 'ABONNE_CONTINUITE%' and p.etat = 'en_attente';
    v_debut := greatest(v_auj, coalesce(v_enr_fin + 1, v_auj), coalesce(v_dernier + 1, v_auj));
    select * into v_prog from seneve.programmes where programme_id = v_prog_id;
    if v_enr_fin is null and v_dernier is null then
      select version into v_version from seneve.programme_versions
       where programme_id = v_prog_id and etat = 'publiee' order by version desc limit 1;
      if v_version is null then
        update seneve.payment_events set participant_id = p_participant_id, statut_traitement = 'a_examiner',
               controle = concat_ws(',', nullif(controle, 'ok'), 'programme_non_publie'), email_acheteur = null, traite_le = now()
         where payment_event_id = p_payment_event_id;
        insert into seneve.audit_events (acteur, action, objet, resultat, details)
        values ('paiement', 'acces_achat', 'payment_event:' || p_payment_event_id, 'programme_non_publie',
                jsonb_build_object('entitlement_id', v_ent, 'programme_id', v_prog_id));
        return jsonb_build_object('resultat', 'programme_non_publie', 'entitlement_id', v_ent);
      end if;
      insert into seneve.enrollments (participant_id, programme_id, version, langue, date_debut, date_fin_prevue, etat, entitlement_id)
      values (p_participant_id, v_prog_id, v_version, v_prog.langue, v_debut,
              case when v_prog.duree_jours is null then null else v_debut + (v_prog.duree_jours - 1) end, 'active', v_ent)
      returning enrollment_id into v_enr;
    else
      insert into seneve.parcours_planifies (participant_id, programme_id, entitlement_id, date_debut)
      values (p_participant_id, v_prog_id, v_ent, v_debut)
      on conflict (entitlement_id) do nothing
      returning planifie_id into v_plan;
      v_enr := null;
    end if;

  elsif v_offre.programme_id is not null then
    select * into v_prog from seneve.programmes where programme_id = v_offre.programme_id;
    select enrollment_id, entitlement_id, coalesce(date_fin_prevue, date_debut + (coalesce(v_prog.duree_jours, 7) - 1))
      into v_enr, v_enr_ent, v_enr_fin
      from seneve.enrollments
     where participant_id = p_participant_id and programme_id = v_offre.programme_id and etat in ('active', 'en_pause')
     for update;

    v_file := seneve_private.parcours_principal(v_offre.programme_id);
    if v_enr is not null and v_enr_ent is null then
      update seneve.enrollments set entitlement_id = v_ent where enrollment_id = v_enr;
    elsif v_file then
      if v_enr is null and not exists(select 1 from seneve.programme_versions where programme_id=v_offre.programme_id and etat='publiee') then
        update seneve.payment_events set participant_id=p_participant_id, statut_traitement='a_examiner',
          controle=concat_ws(',',nullif(controle,'ok'),'programme_non_publie'), email_acheteur=null, traite_le=now()
          where payment_event_id=p_payment_event_id;
        insert into seneve.audit_events (acteur,action,objet,resultat,details)
          values ('paiement','acces_achat','payment_event:'||p_payment_event_id,'programme_non_publie',jsonb_build_object('entitlement_id',v_ent,'offre_id',v_offre.offre_id));
        return jsonb_build_object('resultat','programme_non_publie','entitlement_id',v_ent);
      end if;
      select max(coalesce(e.date_fin_prevue,e.date_debut+coalesce(p.duree_jours,7)-1)) into v_enr_fin
        from seneve.enrollments e join seneve.programmes p using(programme_id)
        where e.participant_id=p_participant_id and e.etat in ('active','en_pause') and seneve_private.parcours_principal(e.programme_id);
      select max(q.date_debut+coalesce(p.duree_jours,7)-1) into v_dernier
        from seneve.parcours_planifies q join seneve.programmes p using(programme_id)
        where q.participant_id=p_participant_id and q.etat='en_attente' and seneve_private.parcours_principal(q.programme_id)
         and seneve_private.droit_file_principale(q.entitlement_id);
      v_debut := greatest(v_auj, (v_paye_le at time zone 'Africa/Kinshasa')::date+coalesce(v_prog.delai_apres_achat_jours,0),v_enr_fin+1,v_dernier+1);
      if v_enr_fin is not null or v_dernier is not null then
        insert into seneve.parcours_planifies(participant_id,programme_id,entitlement_id,date_debut)
          values(p_participant_id,v_offre.programme_id,v_ent,v_debut) on conflict(entitlement_id) do nothing returning planifie_id into v_plan;
        v_enr:=null;
      else
        select max(version) into v_version from seneve.programme_versions where programme_id=v_offre.programme_id and etat='publiee';
        insert into seneve.enrollments(participant_id,programme_id,version,langue,date_debut,date_fin_prevue,etat,entitlement_id)
          values(p_participant_id,v_offre.programme_id,v_version,v_prog.langue,v_debut,v_debut+(v_prog.duree_jours-1),'active',v_ent)
          returning enrollment_id into v_enr;
      end if;
    elsif v_enr is not null then
      select max(p.date_debut + (coalesce(v_prog.duree_jours, 7) - 1)) into v_dernier
        from seneve.parcours_planifies p
       where p.participant_id = p_participant_id and p.programme_id = v_offre.programme_id and p.etat = 'en_attente';
      v_debut := greatest(v_auj, v_enr_fin + 1, coalesce(v_dernier + 1, v_auj));
      insert into seneve.parcours_planifies (participant_id, programme_id, entitlement_id, date_debut)
      values (p_participant_id, v_offre.programme_id, v_ent, v_debut)
      on conflict (entitlement_id) do nothing
      returning planifie_id into v_plan;
      v_enr := null;
    else
      select version into v_version from seneve.programme_versions
       where programme_id = v_offre.programme_id and etat = 'publiee' order by version desc limit 1;
      if v_version is null then
        update seneve.payment_events set participant_id = p_participant_id, statut_traitement = 'a_examiner',
               controle = concat_ws(',', nullif(controle, 'ok'), 'programme_non_publie'), email_acheteur = null, traite_le = now()
         where payment_event_id = p_payment_event_id;
        insert into seneve.audit_events (acteur, action, objet, resultat, details)
        values ('paiement', 'acces_achat', 'payment_event:' || p_payment_event_id, 'programme_non_publie',
                jsonb_build_object('entitlement_id', v_ent, 'programme_id', v_offre.programme_id));
        return jsonb_build_object('resultat', 'programme_non_publie', 'entitlement_id', v_ent);
      end if;
      v_debut := greatest(v_auj, (v_paye_le at time zone 'Africa/Kinshasa')::date + coalesce(v_prog.delai_apres_achat_jours, 0));
      insert into seneve.enrollments (participant_id, programme_id, version, langue, date_debut, date_fin_prevue, etat, entitlement_id)
      values (p_participant_id, v_offre.programme_id, v_version, v_prog.langue, v_debut,
              case when v_prog.duree_jours is null then null else v_debut + (v_prog.duree_jours - 1) end, 'active', v_ent)
      returning enrollment_id into v_enr;
    end if;
  end if;

  if v_offre.offre_id like 'CONTINUITE_MENSUEL_%'
     and v_offre.duree_acces_jours is not null then
    update seneve.entitlements
       set fin = greatest(
         now(),
         v_paye_le,
         v_debut::timestamp at time zone 'Africa/Kinshasa',
         (select max(e.fin) from seneve.entitlements e
           where e.participant_id = p_participant_id
             and e.offre_id = v_offre.offre_id
             and e.etat = 'actif' and e.entitlement_id <> v_ent)
       ) + make_interval(days => v_offre.duree_acces_jours)
     where entitlement_id = v_ent;
  end if;

  if v_offre.offre_id like 'CONTINUITE_MENSUEL_%' then
    begin
      v_hd := seneve._ouvrir_mois_habitudes(p_participant_id, v_ent);
      v_enr2 := v_enr; v_plan2 := v_plan;
      -- Choix B : les contenus Continuité commencent le jour où commence le mois HD.
      if coalesce((v_hd->>'ouvert')::boolean, false) or v_hd->>'nouveau_cycle' = 'planifie' then
        v_hd_jour := (coalesce(v_hd->>'debut', v_hd->>'debut_prevu')::timestamptz at time zone
                      (select coalesce(nullif(preferences#>>'{rappels,fuseau}',''), nullif(fuseau,''), 'Africa/Kinshasa')
                         from seneve.participants where participant_id = p_participant_id))::date;
        if v_enr2 is not null and v_hd_jour > v_auj then
          delete from seneve.enrollments where enrollment_id = v_enr2;
          insert into seneve.parcours_planifies (participant_id, programme_id, entitlement_id, date_debut)
          values (p_participant_id, v_prog_id, v_ent, v_hd_jour)
          on conflict (entitlement_id) do nothing returning planifie_id into v_plan2;
          v_enr2 := null;
        elsif v_plan2 is not null then
          update seneve.parcours_planifies set date_debut = greatest(date_debut, v_hd_jour), modifie_le = now()
           where planifie_id = v_plan2;
        end if;
      end if;
      v_enr := v_enr2; v_plan := v_plan2;
    exception when others then
      v_hd := jsonb_build_object('ouvert', false, 'motif', 'erreur', 'detail', sqlerrm);
    end;
  end if;

  -- seneve_063 : abonnements Sénevé / Plus / Accompagnement.
  if v_offre.offre_id like 'ABONNEMENT_%' then
    insert into seneve.abonnements (participant_id, offre_id, formule, periode, payment_event_id, entitlement_id, debut, fin)
    select p_participant_id, v_offre.offre_id,
           case split_part(v_offre.offre_id,'_',2) when 'SENEVE' then 'senev' when 'PLUS' then 'plus' else 'accompagnement' end,
           case split_part(v_offre.offre_id,'_',3) when 'AN' then 'an' else 'mois' end,
           p_payment_event_id, v_ent, x.debut, x.debut + make_interval(days => coalesce(v_offre.duree_acces_jours, 30))
      from (select greatest(now(), coalesce((select max(a.fin) from seneve.abonnements a where a.participant_id = p_participant_id), now())) debut) x
    on conflict (payment_event_id) do nothing;
    if split_part(v_offre.offre_id,'_',3) = 'AN' then
      insert into seneve.entitlements (participant_id, offre_id, origine, etat, debut, fin, parent_entitlement_id)
      select p_participant_id, v_offre.offre_id, 'abonnement', 'actif', v_paye_le, null, v_ent
        from generate_series(1, 11)
       where not exists (select 1 from seneve.entitlements c where c.parent_entitlement_id = v_ent);
    end if;
    begin
      v_hd := seneve._ouvrir_mois_habitudes(p_participant_id, v_ent);
    exception when others then
      v_hd := jsonb_build_object('ouvert', false, 'motif', 'erreur', 'detail', sqlerrm);
    end;
  end if;
  update seneve.payment_events set participant_id = p_participant_id, statut_traitement = 'acces_ouvert', email_acheteur = null, traite_le = now()
   where payment_event_id = p_payment_event_id;
  insert into seneve.audit_events (acteur, action, objet, resultat, details)
  values ('paiement', 'acces_achat', 'payment_event:' || p_payment_event_id, 'acces_ouvert',
          jsonb_build_object('entitlement_id', v_ent, 'enrollment_id', v_enr, 'parcours_planifie', v_plan,
                             'offre_id', v_offre.offre_id, 'controle', v_pe.controle, 'habitudes_defis', v_hd));
  return jsonb_build_object('resultat', 'acces_ouvert', 'entitlement_id', v_ent, 'enrollment_id', v_enr,
                            'parcours_planifie', v_plan, 'controle', v_pe.controle, 'habitudes_defis', v_hd);
end $function$;

CREATE OR REPLACE FUNCTION seneve.close_finished_enrollments()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_ids uuid[];
  v_demarres int := 0;
  r record;
  v_prog seneve.programmes%rowtype;
  v_version integer;
  v_debut date;
  v_enr uuid;
begin
  with fini as (
    update seneve.enrollments e set etat = 'terminee'
      from seneve.participants p, seneve.programmes pr
     where p.participant_id = e.participant_id and pr.programme_id = e.programme_id
       and e.etat in ('active', 'en_pause')
       and (now() at time zone coalesce(nullif(p.fuseau, ''), 'Africa/Kinshasa'))::date
           > coalesce(e.date_fin_prevue, e.date_debut + (coalesce(pr.duree_jours, 7) - 1)) and not exists (select 1 from seneve.hd_access_periods a where a.enrollment_id = e.enrollment_id and a.fin_exclue > now()) /* HD : jamais pendant une période d'accès en cours */
    returning e.enrollment_id)
  select coalesce(array_agg(enrollment_id), '{}') into v_ids from fini;
  if cardinality(v_ids) > 0 then
    update seneve.communications set etat = 'annule', modifie_le = now() where enrollment_id = any(v_ids) and etat = 'planifie';
    insert into seneve.audit_events (acteur, action, objet, resultat, details)
    select 'systeme', 'parcours_termine', 'enrollment:' || x::text, 'ok', jsonb_build_object('regle', 'fin_de_duree') from unnest(v_ids) x;
  end if;

  -- La file principale est partagée entre achats directs et formations incluses.
  for r in
    select distinct on (pp.participant_id, pp.programme_id) pp.*,
           (now() at time zone coalesce(nullif(pa.fuseau, ''), 'Africa/Kinshasa'))::date as auj
      from seneve.parcours_planifies pp
      join seneve.participants pa on pa.participant_id = pp.participant_id
      join seneve.entitlements en on en.entitlement_id = pp.entitlement_id and en.etat = 'actif'
     where pp.etat = 'en_attente'
       and (not seneve_private.parcours_principal(pp.programme_id) or seneve_private.droit_file_principale(pp.entitlement_id))
       and pp.date_debut <= (now() at time zone coalesce(nullif(pa.fuseau, ''), 'Africa/Kinshasa'))::date
       and not exists (select 1 from seneve.enrollments x
                        where x.participant_id = pp.participant_id and x.programme_id = pp.programme_id
                          and x.etat in ('active', 'en_pause'))
     order by pp.participant_id, pp.programme_id, pp.date_debut, pp.cree_le
  loop
    if seneve_private.parcours_principal(r.programme_id) then
      if not pg_try_advisory_xact_lock(hashtext('participant:'||r.participant_id::text)) then continue; end if;
      if not exists(select 1 from seneve.parcours_planifies pp where pp.planifie_id=r.planifie_id and pp.etat='en_attente')
        or not seneve_private.droit_file_principale(r.entitlement_id) then continue; end if;
      if exists(select 1 from seneve.enrollments x where x.participant_id=r.participant_id
        and x.etat in ('active','en_pause') and seneve_private.parcours_principal(x.programme_id))
      or exists(select 1 from seneve.parcours_planifies q where q.participant_id=r.participant_id
        and q.etat='en_attente' and seneve_private.parcours_principal(q.programme_id)
        and seneve_private.droit_file_principale(q.entitlement_id)
        and (q.date_debut,q.cree_le,q.programme_id,q.planifie_id)<(r.date_debut,r.cree_le,r.programme_id,r.planifie_id))
      then continue; end if;
    end if;
    select * into v_prog from seneve.programmes where programme_id = r.programme_id;
    select version into v_version from seneve.programme_versions
     where programme_id = r.programme_id and etat = 'publiee' order by version desc limit 1;
    continue when v_version is null;
    v_debut := greatest(r.date_debut, r.auj);
    if v_prog.duree_jours > 0 then
      update seneve.entitlements d set debut=now(),
        fin=(v_debut+v_prog.duree_jours)::timestamp at time zone
          (select coalesce(nullif(pa.fuseau,''),'Africa/Kinshasa') from seneve.participants pa where pa.participant_id=r.participant_id)
        where d.entitlement_id=r.entitlement_id and d.formation_duree_reelle;
    end if;
    insert into seneve.enrollments (participant_id, programme_id, version, langue, date_debut, date_fin_prevue, etat, entitlement_id)
    values (r.participant_id, r.programme_id, v_version, v_prog.langue, v_debut,
            case when v_prog.duree_jours is null then null else v_debut + (v_prog.duree_jours - 1) end, 'active', r.entitlement_id)
    returning enrollment_id into v_enr;
    update seneve.parcours_planifies set etat = 'demarre', enrollment_id = v_enr, modifie_le = now()
     where planifie_id = r.planifie_id;
    insert into seneve.audit_events (acteur, action, objet, resultat, details)
    values ('systeme', 'parcours_demarre', 'enrollment:' || v_enr::text, 'ok',
            jsonb_build_object('regle', 'parcours_planifie', 'planifie_id', r.planifie_id));
    v_demarres := v_demarres + 1;
  end loop;

  return jsonb_build_object('termines', cardinality(v_ids), 'demarres', v_demarres);
end $function$;

CREATE OR REPLACE FUNCTION seneve.mon_abonnement()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with moi as (select seneve.current_participant_id() p),
  ab as (select a.* from seneve.abonnements a, moi where a.participant_id = moi.p
          order by (a.debut <= now() and a.fin > now()) desc, a.fin desc limit 1),
  fin_totale as (select max(a.fin) f from seneve.abonnements a, moi where a.participant_id = moi.p),
  gratuit as (select p.debut, p.fin_exclue from seneve.hd_access_periods p, moi where p.participant_id = moi.p and p.mois = 1 order by p.cycle desc limit 1)
  select jsonb_build_object(
    'formule', coalesce((select formule from ab), 'graine'),
    'periode', (select periode from ab),
    'debut', coalesce((select debut from ab), (select debut from gratuit)),
    'fin', coalesce((select f from fin_totale where (select formule from ab) is not null), (select fin_exclue from gratuit)),
    'achats', coalesce((select jsonb_agg(jsonb_build_object('offre_id', e.offre_id, 'produit', o.produit, 'type_offre', o.type_offre, 'le', e.debut) order by e.debut desc)
       from seneve.entitlements e join seneve.offers o on o.offre_id = e.offre_id, moi
      where e.participant_id = moi.p and e.origine = 'achat' and e.etat <> 'revoque' and o.type_offre <> 'abonnement'
        and e.offre_id not like 'CONTINUITE_%'), '[]'::jsonb),
    'parcours_planifies',coalesce((select jsonb_agg(jsonb_build_object('programme_id',q.programme_id,'nom',pr.nom,'debut',q.date_debut,'fin',q.date_debut+pr.duree_jours-1) order by q.date_debut,q.cree_le,q.programme_id)
      from seneve.parcours_planifies q join seneve.programmes pr using(programme_id),moi
      where q.participant_id=moi.p and q.etat='en_attente'
        and (not seneve_private.parcours_principal(q.programme_id) or seneve_private.droit_file_principale(q.entitlement_id))),'[]'::jsonb),
    'hd_mois_programmes',(select max(h.mois) from seneve.hd_access_periods h,moi where h.participant_id=moi.p),
    'hd_mois_actuel',(select max(h.mois) from seneve.hd_access_periods h,moi where h.participant_id=moi.p and h.debut<=now() and h.fin_exclue>now()),
    'liens', coalesce((select jsonb_object_agg(o.offre_id, o.lien_achat) from seneve.offers o where o.offre_id like 'ABONNEMENT_%' and o.lien_achat is not null), '{}'::jsonb))
$function$;
