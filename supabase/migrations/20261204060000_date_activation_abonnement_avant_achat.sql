create or replace function seneve_private.fin_file_abonnements(p_participant uuid,p_instant timestamptz)
returns timestamptz language sql stable security definer set search_path to ''
as $$
 select max(a.fin)
 from seneve.abonnements a
 join seneve.entitlements d on d.entitlement_id=a.entitlement_id and d.participant_id=a.participant_id
 join seneve.payment_events pe on pe.payment_event_id=a.payment_event_id
 where a.participant_id=p_participant and a.fin>p_instant and d.etat='actif'
 and pe.signature_verifiee and pe.controle='ok' and pe.statut_traitement='acces_ouvert';
$$;
revoke all on function seneve_private.fin_file_abonnements(uuid,timestamptz) from public, anon, authenticated;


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
      from (select greatest(now(), coalesce(seneve_private.fin_file_abonnements(p_participant_id, now()), now())) debut) x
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

CREATE OR REPLACE FUNCTION seneve.mon_abonnement()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with moi as (select seneve.current_participant_id() p),
  ab as (select a.* from seneve.abonnements a join seneve.entitlements d
          on d.entitlement_id=a.entitlement_id and d.participant_id=a.participant_id
          join seneve.payment_events pe on pe.payment_event_id=a.payment_event_id, moi
          where a.participant_id=moi.p and a.debut<=now() and (d.etat='actif' or (d.etat='expire' and a.fin<=now()))
          and pe.signature_verifiee and pe.controle='ok' and pe.statut_traitement='acces_ouvert'
          order by (a.fin>now() and d.etat='actif') desc, a.fin desc, a.cree_le desc limit 1),
  gratuit as (select p.debut, p.fin_exclue from seneve.hd_access_periods p, moi where p.participant_id = moi.p and p.mois = 1 order by p.cycle desc limit 1)
  select jsonb_build_object(
    'formule', coalesce((select formule from ab), 'graine'),
    'periode', (select periode from ab),
    'debut', coalesce((select debut from ab), (select debut from gratuit)),
    'fin', coalesce((select fin from ab), (select fin_exclue from gratuit)),
    'prochain_debut_achat',(select seneve_private.fin_file_abonnements(moi.p,now()) from moi),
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
