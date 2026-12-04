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
  b record;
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

  -- Le paiement a déjà été validé, mais il a pu précéder le début du forfait.
  -- Réutiliser le moteur des droits, sans démarrer le forfait plus tôt ni modifier la continuité HD.
  for b in
    select a.abonnement_id,a.participant_id
      from seneve.abonnements a
      join seneve.entitlements parent on parent.entitlement_id=a.entitlement_id and parent.participant_id=a.participant_id
      join seneve.payment_events pe on pe.payment_event_id=a.payment_event_id
     where a.formule in ('plus','accompagnement') and a.debut<=now() and a.fin>now()
       and parent.etat='actif'
       and pe.signature_verifiee and pe.controle='ok' and pe.statut_traitement='acces_ouvert'
       and not exists(select 1 from seneve.entitlements enfant
         where enfant.parent_entitlement_id=a.entitlement_id and enfant.origine='abonnement'
           and enfant.offre_id in ('FORMATION_30J_FR','FORMATION_30J_EN'))
     order by a.participant_id,a.debut,a.abonnement_id
  loop
    if not pg_try_advisory_xact_lock(hashtext('participant:'||b.participant_id::text)) then continue; end if;
    begin
      perform seneve_private.synchroniser_avantages_abonnement(b.abonnement_id);
    exception when others then
      insert into seneve.audit_events(acteur,action,objet,resultat,details)
      values('systeme','activation_formations_abonnement','abonnement:'||b.abonnement_id::text,'erreur',jsonb_build_object('code',sqlstate));
    end;
  end loop;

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
