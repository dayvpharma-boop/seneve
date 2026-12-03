-- Droits inclus : le paiement signé, son statut et la période payée restent l’autorité.
create or replace function seneve_private.abonnement_valide(p_participant uuid,p_instant timestamptz,p_formules text[] default array['senev','plus','accompagnement'])
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from seneve.abonnements a
 join seneve.entitlements d on d.entitlement_id=a.entitlement_id and d.participant_id=a.participant_id
 join seneve.payment_events pe on pe.payment_event_id=a.payment_event_id
 where a.participant_id=p_participant and a.formule=any(p_formules)
 and p_instant>=a.debut and p_instant<a.fin and d.etat='actif'
 and pe.signature_verifiee and pe.controle='ok' and pe.statut_traitement='acces_ouvert'
 and (auth.uid() is null or p_participant=seneve.current_participant_id()));
$$;
revoke all on function seneve_private.abonnement_valide(uuid,timestamptz,text[]) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION seneve._ouvrir_mois_habitudes(p_participant_id uuid, p_entitlement_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  d seneve.entitlements%rowtype; e seneve.enrollments%rowtype; v_max_mois int; v_mois int;
  v_debut timestamptz; v_fin timestamptz; z text; v_duree int; v_existant seneve.hd_access_periods%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hd-mois|'||p_participant_id::text,0));
  select * into d from seneve.entitlements where entitlement_id=p_entitlement_id and participant_id=p_participant_id;
  if not found then return jsonb_build_object('ouvert',false,'motif','droit_absent'); end if;
  select * into v_existant from seneve.hd_access_periods where entitlement_id=p_entitlement_id;
  if found then
    return jsonb_build_object('ouvert',false,'existant',true,'enrollment_id',v_existant.enrollment_id,'mois',v_existant.mois,'debut',v_existant.debut,'fin_exclue',v_existant.fin_exclue);
  end if;
  if exists(select 1 from seneve.hd_cycles_planifies where entitlement_id=p_entitlement_id and etat='en_attente') then
    return jsonb_build_object('ouvert',false,'existant',true,'nouveau_cycle','planifie');
  end if;
  if d.etat<>'actif' or not ((d.origine='achat' and d.payment_event_id is not null) or (d.origine='abonnement' and d.parent_entitlement_id is not null)) then
    return jsonb_build_object('ouvert',false,'motif','droit_non_achat_actif');
  end if;

  select e2.* into e
    from seneve.enrollments e2
    join seneve.hd_programme_links l on l.programme_id=e2.programme_id and l.version=e2.version and l.langue=e2.langue and l.actif
    join seneve.hd_offres_mensuelles a on a.module_id=l.module_id and a.module_version=l.module_version and a.langue=l.langue
                                       and a.offre_id=d.offre_id and a.actif
   where e2.participant_id=p_participant_id and e2.etat in ('active','en_pause','terminee')
     and exists(select 1 from seneve.hd_access_periods p1 where p1.enrollment_id=e2.enrollment_id)
   order by e2.date_debut desc, e2.enrollment_id desc limit 1
   for update of e2;
  if not found then return jsonb_build_object('ouvert',false,'motif','aucune_inscription_hd'); end if;

  select least(m.nombre_mois, a.mois_max) into v_max_mois
    from seneve.hd_programme_links l
    join seneve.hd_modules m on m.module_id=l.module_id and m.version=l.module_version and m.langue=l.langue
    join seneve.hd_offres_mensuelles a on a.module_id=l.module_id and a.module_version=l.module_version and a.langue=l.langue and a.offre_id=d.offre_id
   where l.programme_id=e.programme_id and l.version=e.version and l.langue=e.langue;
  select max(mois), max(fin_exclue) into v_mois, v_debut from seneve.hd_access_periods where enrollment_id=e.enrollment_id;

  if v_mois < v_max_mois then
    if e.etat='terminee' then
      -- Reprise après retard (décision du 26/10/2026, 23h40) : seulement si le parcours s'est arrêté à la fin de sa durée.
      if coalesce((select a.details->>'regle' from seneve.audit_events a
                    where a.objet='enrollment:'||e.enrollment_id and a.action='parcours_termine'
                    order by a.cree_le desc limit 1),'')<>'fin_de_duree' then
        return jsonb_build_object('ouvert',false,'motif','inscription_hd_terminee','enrollment_id',e.enrollment_id);
      end if;
      update seneve.enrollments set etat='active' where enrollment_id=e.enrollment_id;
      insert into seneve.audit_events (acteur, action, objet, resultat, details)
      values ('paiement','hd_parcours_repris','enrollment:'||e.enrollment_id,'ok',
              jsonb_build_object('mois',v_mois+1,'entitlement_id',d.entitlement_id,'regle','reprise_apres_retard'));
    end if;
    v_mois := v_mois + 1;
    v_debut := greatest(now(), v_debut);
    v_fin := v_debut + interval '720 hours';
    insert into seneve.hd_access_periods(enrollment_id,participant_id,mois,entitlement_id,debut,fin_exclue)
    values(e.enrollment_id,p_participant_id,v_mois,d.entitlement_id,v_debut,v_fin);
    -- Abonnement aligné sur le mois HD (choix B).
    update seneve.entitlements set debut=v_debut, fin=v_fin where entitlement_id=d.entitlement_id
       and not (d.origine='achat' and d.offre_id like 'ABONNEMENT_%');
    select coalesce(nullif(preferences#>>'{rappels,fuseau}',''),nullif(fuseau,''),'Africa/Kinshasa') into z
      from seneve.participants where participant_id=p_participant_id;
    select duree_jours into v_duree from seneve.programmes where programme_id=e.programme_id;
    update seneve.enrollments
       set date_fin_prevue=greatest(coalesce(date_fin_prevue, date_debut + (coalesce(v_duree,30) - 1)),
                                    ((v_fin - interval '1 microsecond') at time zone z)::date)
     where enrollment_id=e.enrollment_id;
    insert into seneve.audit_events (acteur, action, objet, resultat, details)
    values ('paiement','hd_mois_ouvert','enrollment:'||e.enrollment_id,'ok',
            jsonb_build_object('mois',v_mois,'entitlement_id',d.entitlement_id,'offre_id',d.offre_id,'debut',v_debut,'fin_exclue',v_fin));
    return jsonb_build_object('ouvert',true,'enrollment_id',e.enrollment_id,'mois',v_mois,'debut',v_debut,'fin_exclue',v_fin);
  end if;

  if e.etat in ('active','en_pause') and now() < v_debut then
    insert into seneve.hd_cycles_planifies(entitlement_id, participant_id, enrollment_precedent, debut_prevu)
    values (d.entitlement_id, p_participant_id, e.enrollment_id, v_debut);
    update seneve.entitlements set debut=v_debut, fin=v_debut + interval '720 hours' where entitlement_id=d.entitlement_id
       and not (d.origine='achat' and d.offre_id like 'ABONNEMENT_%');
    insert into seneve.audit_events (acteur, action, objet, resultat, details)
    values ('paiement','hd_nouveau_cycle_planifie','enrollment:'||e.enrollment_id,'ok',
            jsonb_build_object('entitlement_id',d.entitlement_id,'debut_prevu',v_debut));
    return jsonb_build_object('ouvert',false,'nouveau_cycle','planifie','debut_prevu',v_debut,'enrollment_precedent',e.enrollment_id);
  end if;
  if e.etat in ('active','en_pause') then
    update seneve.communications set etat='annule', modifie_le=now() where enrollment_id=e.enrollment_id and etat='planifie';
    update seneve.enrollments set etat='terminee' where enrollment_id=e.enrollment_id;
    insert into seneve.audit_events (acteur, action, objet, resultat, details)
    values ('systeme','parcours_termine','enrollment:'||e.enrollment_id,'ok',jsonb_build_object('regle','six_mois_termines'));
    return seneve._ouvrir_mois_habitudes(p_participant_id, p_entitlement_id);
  end if;
  return seneve._hd_demarrer_cycle(p_participant_id, d.entitlement_id, e.enrollment_id);
end $function$;


-- Les formations incluses restent liées à la validité de l’abonnement qui les porte.
create or replace function seneve_private.inscription_abonnement_autorisee(p_inscription uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from seneve.enrollments e left join seneve.entitlements d on d.entitlement_id=e.entitlement_id
 where e.enrollment_id=p_inscription and (auth.uid() is null or e.participant_id=seneve.current_participant_id())
 and (d.origine is distinct from 'abonnement' or d.offre_id not like 'FORMATION_%'
 or (d.etat='actif' and now()>=d.debut and now()<d.fin
 and exists(select 1 from seneve.abonnements a where a.entitlement_id=d.parent_entitlement_id
 and a.participant_id=e.participant_id and now()>=a.debut and now()<a.fin)
 and seneve_private.abonnement_valide(e.participant_id,now(),array['plus','accompagnement']))));
$$;
revoke all on function seneve_private.inscription_abonnement_autorisee(uuid) from public,anon;
grant execute on function seneve_private.inscription_abonnement_autorisee(uuid) to authenticated;
drop policy if exists inscription_abonnement_valide on seneve.enrollments;
create policy inscription_abonnement_valide on seneve.enrollments as restrictive for select to authenticated
using (seneve_private.inscription_abonnement_autorisee(enrollment_id));

CREATE OR REPLACE FUNCTION seneve_private.hd_coach_excluded(p_enrollment_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select not seneve_private.inscription_abonnement_autorisee(p_enrollment_id) or exists(select 1 from seneve.enrollments e
  where e.enrollment_id=p_enrollment_id
   and exists(select 1 from seneve.hd_programme_links known where known.programme_id=e.programme_id)
   and not seneve_private.abonnement_valide(e.participant_id,now())
   and not exists(
    select 1 from seneve.hd_programme_links l
    join seneve.programme_versions v on v.programme_id=l.programme_id and v.version=l.version and v.etat in('publiee','archivee')
    join seneve.programmes pr on pr.programme_id=l.programme_id and pr.quota_coach_jour>0
    join seneve.hd_access_periods ap on ap.enrollment_id=e.enrollment_id and ap.participant_id=e.participant_id
     and (ap.mois between 2 and 6 or ap.cycle>1) and now()>=ap.debut and now()<ap.fin_exclue
    where l.programme_id=e.programme_id and l.version=e.version and l.langue=e.langue and l.actif and e.etat='active'
     and seneve.hd_droit_a(e.enrollment_id, now())
   ))
$function$;

CREATE OR REPLACE FUNCTION seneve.hd_droit_a(p_enrollment_id uuid, p_instant timestamp with time zone)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select exists(select 1 from seneve.enrollments e
   join seneve.hd_access_periods p on p.enrollment_id=e.enrollment_id and p.participant_id=e.participant_id
   join seneve.entitlements d on d.entitlement_id=p.entitlement_id and d.participant_id=e.participant_id
   join seneve.offers o on o.offre_id=d.offre_id
  where d.offre_id not like 'ABONNEMENT_%' and e.enrollment_id=p_enrollment_id and p_instant>=p.debut and p_instant<p.fin_exclue and p.debut>=d.debut
    and ((select auth.uid()) is null or e.participant_id=(select seneve.current_participant_id()))
    and (
      -- Droit propre au programme HD (mois gratuit) : la période doit tenir dans le droit.
      (o.programme_id=e.programme_id and o.langue=e.langue and d.etat='actif' and d.fin is not null
       and p_instant>=d.debut and p_instant<d.fin and p.fin_exclue<=d.fin
       and ((p.mois=1 and d.origine='gratuit') or (p.mois>1 and d.origine='achat' and d.payment_event_id is not null)))
      -- Mois ouvert par Continuité : achat non remboursé ET abonnement Continuité actif à cet instant.
   or ((o.programme_id is distinct from e.programme_id or o.langue<>e.langue)
       and d.etat<>'revoque' and d.origine='achat' and d.payment_event_id is not null
       and seneve.hd_offre_mensuelle(o.offre_id,e.programme_id,e.version,e.langue,p.mois)
       and exists(select 1 from seneve.entitlements x
                   where x.participant_id=e.participant_id and x.etat='actif' and x.origine='achat'
                     and x.payment_event_id is not null and x.fin is not null
                     and p_instant>=x.debut and p_instant<x.fin
                     and seneve.hd_offre_mensuelle(x.offre_id,e.programme_id,e.version,e.langue,p.mois)))))
 or exists(
 select 1 from seneve.enrollments e
 join seneve.hd_access_periods ap on ap.enrollment_id=e.enrollment_id and ap.participant_id=e.participant_id
 join seneve.entitlements d on d.entitlement_id=ap.entitlement_id and d.participant_id=e.participant_id
 join seneve.abonnements a on a.entitlement_id=coalesce(d.parent_entitlement_id,d.entitlement_id) and a.participant_id=e.participant_id
 where e.enrollment_id=p_enrollment_id and e.etat='active'
 and exists(select 1 from seneve.entitlements root join seneve.payment_events pe on pe.payment_event_id=a.payment_event_id where root.entitlement_id=a.entitlement_id and root.etat='actif' and pe.signature_verifiee and pe.controle='ok' and pe.statut_traitement='acces_ouvert')
 and p_instant>=ap.debut and p_instant<ap.fin_exclue and d.etat='actif'
 and (auth.uid() is null or e.participant_id=seneve.current_participant_id())
 and seneve.hd_offre_mensuelle(d.offre_id,e.programme_id,e.version,e.langue,ap.mois)
 and seneve_private.abonnement_valide(e.participant_id,p_instant)
 and p_instant>=a.debut and p_instant<a.fin
 );
$function$;


-- Répare les dates du droit parent et ouvre les formations publiées, sans nouvelle vente.
create or replace function seneve_private.synchroniser_avantages_abonnement(p_abonnement uuid)
returns void language plpgsql security definer set search_path='' as $$
declare a seneve.abonnements%rowtype; o record; droit uuid; version_publiee int;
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
 loop
 select max(version) into version_publiee from seneve.programme_versions
 where programme_id=o.programme_id and etat='publiee';
 if version_publiee is null then raise exception 'Formation incluse non publiée : %',o.offre_id; end if;
 select entitlement_id into droit from seneve.entitlements
 where parent_entitlement_id=a.entitlement_id and offre_id=o.offre_id and origine='abonnement'
 order by cree_le limit 1;
 if droit is null then
 insert into seneve.entitlements(participant_id,offre_id,origine,etat,debut,fin,parent_entitlement_id)
 values(a.participant_id,o.offre_id,'abonnement','actif',a.debut,a.fin,a.entitlement_id) returning entitlement_id into droit;
 end if;
 if not exists(select 1 from seneve.enrollments where participant_id=a.participant_id and programme_id=o.programme_id and etat<>'annulee') then
 insert into seneve.enrollments(participant_id,programme_id,version,langue,date_debut,date_fin_prevue,etat,entitlement_id)
 values(a.participant_id,o.programme_id,version_publiee,o.langue,
 (now() at time zone 'Africa/Kinshasa')::date,
 (now() at time zone 'Africa/Kinshasa')::date+(select duree_jours-1 from seneve.programmes where programme_id=o.programme_id),'active',droit);
 end if;
 end loop;
end$$;
revoke all on function seneve_private.synchroniser_avantages_abonnement(uuid) from public,anon,authenticated;
create or replace function seneve_private.tg_avantages_abonnement()
returns trigger language plpgsql security definer set search_path='' as $$
declare a record;
begin
 for a in select abonnement_id from seneve.abonnements where payment_event_id=new.payment_event_id loop
 perform seneve_private.synchroniser_avantages_abonnement(a.abonnement_id);
 end loop;
 return new;
end$$;
revoke all on function seneve_private.tg_avantages_abonnement() from public,anon,authenticated;
drop trigger if exists avantages_abonnement_apres_paiement on seneve.payment_events;
create trigger avantages_abonnement_apres_paiement after update of statut_traitement on seneve.payment_events
for each row when (new.statut_traitement='acces_ouvert' and old.statut_traitement is distinct from new.statut_traitement)
execute function seneve_private.tg_avantages_abonnement();
do $$ declare a record; begin
 for a in select abonnement_id from seneve.abonnements loop
 perform seneve_private.synchroniser_avantages_abonnement(a.abonnement_id);
 end loop;
end$$;

CREATE OR REPLACE FUNCTION seneve.record_progress(p_enrollment_id uuid, p_activity_id uuid, p_client_event_id uuid, p_etat text, p_canal text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_participant uuid := seneve.current_participant_id();
  v_enr   seneve.enrollments%rowtype;
  v_empreinte text;
  v_existant  seneve.progress_events%rowtype;
  v_event_id  uuid;
  v_etat  seneve.activity_state%rowtype;
  v_rang_nouveau int;
  v_aide_avant boolean;
  v_jour int;
  v_consigne text;
  v_recentes int;
  v_request_id uuid;
begin
  if v_participant is null then
    raise exception 'Session requise.' using errcode = '28000';
  end if;
  if p_etat not in ('preparee','partielle','realisee','aide_demandee') then
    raise exception 'État inconnu.' using errcode = '22023';
  end if;
  if p_canal not in ('web','whatsapp','mobile') then
    raise exception 'Canal inconnu.' using errcode = '22023';
  end if;

  select * into v_enr from seneve.enrollments
   where enrollment_id = p_enrollment_id and participant_id = v_participant;
  if not found then
    raise exception 'Inscription introuvable pour ce compte.' using errcode = '42501';
  end if;
  if v_enr.etat <> 'active' then
    raise exception 'Cette inscription n''est pas active.' using errcode = '42501';
  end if;
  if not seneve_private.inscription_abonnement_autorisee(p_enrollment_id) then
    raise exception 'Abonnement expiré ou accès fermé.' using errcode='42501';
  end if;
  select c.jour, a.consigne into v_jour, v_consigne
    from seneve.activities a join seneve.contents c using (content_id)
   where a.activity_id = p_activity_id
     and c.programme_id = v_enr.programme_id and c.version = v_enr.version;
  if not found then
    raise exception 'Activité non autorisée pour cette inscription.' using errcode = '42501';
  end if;

  v_empreinte := md5(p_enrollment_id::text || '|' || p_activity_id::text || '|' || p_etat || '|' || p_canal);

  insert into seneve.progress_events (client_event_id, enrollment_id, activity_id, nouvel_etat, canal, empreinte)
  values (p_client_event_id, p_enrollment_id, p_activity_id, p_etat, p_canal, v_empreinte)
  on conflict (client_event_id) do nothing
  returning event_id into v_event_id;

  if v_event_id is null then
    select * into v_existant from seneve.progress_events where client_event_id = p_client_event_id;
    if v_existant.empreinte <> v_empreinte then
      raise exception 'Cet identifiant d''événement a déjà servi pour une autre action.' using errcode = '23505';
    end if;
    select * into v_etat from seneve.activity_state
     where enrollment_id = p_enrollment_id and activity_id = p_activity_id;
    return jsonb_build_object('event_id', v_existant.event_id, 'etat', v_etat.etat,
                              'aide_demandee', v_etat.aide_demandee, 'repetition', true);
  end if;

  select s.aide_demandee into v_aide_avant from seneve.activity_state s
   where s.enrollment_id = p_enrollment_id and s.activity_id = p_activity_id;
  v_aide_avant := coalesce(v_aide_avant, false);

  v_rang_nouveau := case p_etat when 'preparee' then 1 when 'partielle' then 2 when 'realisee' then 3 else 0 end;
  insert into seneve.activity_state as s (enrollment_id, activity_id, etat, aide_demandee, realisee_le)
  values (p_enrollment_id, p_activity_id,
          case when p_etat = 'aide_demandee' then 'non_commencee' else p_etat end,
          p_etat = 'aide_demandee',
          case when p_etat = 'realisee' then now() end)
  on conflict (enrollment_id, activity_id) do update set
    etat = case when v_rang_nouveau >
                     (case s.etat when 'preparee' then 1 when 'partielle' then 2 when 'realisee' then 3 else 0 end)
                then excluded.etat else s.etat end,
    aide_demandee = s.aide_demandee or excluded.aide_demandee,
    realisee_le = coalesce(s.realisee_le, excluded.realisee_le),
    modifie_le = now()
  returning * into v_etat;

  insert into seneve.jobs (type, cle_logique, charge)
  values ('reevaluer_rappels', 'progress:' || v_event_id::text,
          jsonb_build_object('enrollment_id', p_enrollment_id, 'activity_id', p_activity_id, 'event_id', v_event_id));

  if p_etat = 'aide_demandee' and not v_aide_avant then
    select count(*) into v_recentes from seneve.help_requests
     where participant_id = v_participant and cree_le > now() - interval '24 hours';
    if v_recentes < 10 then
      insert into seneve.help_requests (client_request_id, participant_id, enrollment_id, motif)
      values (p_client_event_id, v_participant, p_enrollment_id,
              left('A appuyé sur « J''ai besoin d''aide » pour l''action du jour ' || v_jour || ' : ' || btrim(v_consigne), 2000))
      on conflict do nothing
      returning request_id into v_request_id;
      if v_request_id is not null then
        insert into seneve.jobs (type, cle_logique, charge)
        values ('aide_demandee', 'aide:' || v_request_id::text, jsonb_build_object('request_id', v_request_id));
        insert into seneve.audit_events (acteur, action, objet, resultat, details)
        values ('participant:' || v_participant::text, 'demande_aide_creee', 'help_request:' || v_request_id::text, 'ok',
                jsonb_build_object('origine', 'bouton_action', 'activity_id', p_activity_id, 'canal', p_canal));
      end if;
    end if;
  end if;

  return jsonb_build_object('event_id', v_event_id, 'etat', v_etat.etat,
                            'aide_demandee', v_etat.aide_demandee, 'repetition', false,
                            'demande_aide', v_request_id);
end $function$;

CREATE OR REPLACE FUNCTION seneve.livre_acces(p_offre text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_email text; v_part uuid;
begin
  if v_uid is null or p_offre is null or p_offre not in ('LIVRE_PDF_FR','LIVRE_PDF_EN','LIVRE_AUDIO_FR','LIVRE_AUDIO_EN') then return false; end if;
  if seneve.has_role('administrateur') then return true; end if;
  select lower(email) into v_email from auth.users where id = v_uid and email_confirmed_at is not null;
  v_part := seneve.current_participant_id();
  if v_part is not null and seneve_private.abonnement_valide(v_part,now()) and exists (select 1 from seneve.abonnements a where a.participant_id = v_part and a.debut <= now() and a.fin > now()
       and exists(select 1 from seneve.entitlements root join seneve.payment_events pe on pe.payment_event_id=a.payment_event_id where root.entitlement_id=a.entitlement_id and root.etat='actif' and pe.signature_verifiee and pe.controle='ok' and pe.statut_traitement='acces_ouvert')
       and (a.formule in ('plus','accompagnement') or (a.formule = 'senev' and a.periode = 'an' and p_offre like 'LIVRE_PDF_%'))) then
    return true;
  end if;
  return exists (select 1 from seneve.payment_events pe
    where pe.offre_id = p_offre and pe.signature_verifiee and pe.statut_traitement = 'acces_ouvert'
      and ((v_part is not null and pe.participant_id = v_part) or (v_email is not null and pe.email_acheteur = v_email)));
end $function$;
;

CREATE OR REPLACE FUNCTION seneve_private.abonnements_ouvrir_mois_suivants()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r record; n integer := 0; v jsonb;
begin
  for r in
    select distinct on (c.participant_id) c.participant_id, c.entitlement_id
      from seneve.entitlements c
      join seneve.abonnements a on a.entitlement_id = c.parent_entitlement_id
     where c.origine = 'abonnement' and c.etat = 'actif' and a.fin > now()
       and c.offre_id=a.offre_id
       and not exists (select 1 from seneve.hd_access_periods p where p.entitlement_id = c.entitlement_id)
       and not exists (select 1 from seneve.hd_cycles_planifies q where q.entitlement_id = c.entitlement_id)
       and coalesce((select max(p.fin_exclue) from seneve.hd_access_periods p where p.participant_id = c.participant_id), now()) <= now() + interval '1 day'
     order by c.participant_id, c.cree_le, c.entitlement_id
  loop
    begin
      v := seneve._ouvrir_mois_habitudes(r.participant_id, r.entitlement_id);
      if coalesce((v->>'ouvert')::boolean, false) or v->>'nouveau_cycle' = 'planifie' then n := n + 1; end if;
    exception when others then
      insert into seneve.audit_events (acteur, action, objet, resultat, details)
      values ('systeme', 'abonnement_mois_suivant', 'entitlement:' || r.entitlement_id, 'erreur', jsonb_build_object('code', sqlstate));
    end;
  end loop;
  return n;
end $function$
;