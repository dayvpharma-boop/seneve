-- Accès HD offert de 30 jours réservé aux administrateurs. Offre non commercialisée ; aucune transaction fictive.
-- Les parcours et droits payants existants restent soumis aux mêmes règles.
insert into seneve.offers (offre_id,produit,type_offre,langue,programme_id,duree_acces_jours,actif)
 values ('HABITUDES_DEFIS_ADMIN_30J_FR_V1','Habitudes & Défis — accès administratif offert (30 jours)','acces_administratif_offert','fr','HABITUDES_DEFIS_30J_FR_V1',30,false)
 on conflict (offre_id) do nothing;

CREATE OR REPLACE FUNCTION seneve.hd_validate_access_period()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare e seneve.enrollments%rowtype; d seneve.entitlements%rowtype; o seneve.offers%rowtype; v_mens boolean;
begin
 select * into strict e from seneve.enrollments where enrollment_id=new.enrollment_id;
 select * into strict d from seneve.entitlements where entitlement_id=new.entitlement_id;
 select * into strict o from seneve.offers where offre_id=d.offre_id;
 if new.participant_id<>e.participant_id or d.participant_id<>e.participant_id
    or not seneve.hd_offre_acceptee(o.offre_id,e.programme_id,e.version,e.langue,new.mois) then
  raise exception 'Période et droit ne correspondent pas à cette inscription.' using errcode='23514';
 end if;
 if not exists(select 1 from seneve.hd_programme_links l where l.programme_id=e.programme_id and l.version=e.version and l.langue=e.langue)then
  raise exception 'Programme non déclaré pour Habitudes et Défis.' using errcode='23514';
 end if;
 v_mens := o.programme_id is distinct from e.programme_id or o.langue<>e.langue;
 if new.debut<d.debut or (not v_mens and (d.fin is null or new.fin_exclue>d.fin)) then
  raise exception 'La période dépasse le droit.' using errcode='23514';
 end if;
 if o.offre_id='HABITUDES_DEFIS_ADMIN_30J_FR_V1' then
  -- Accès interne offert, sans paiement, limité au titulaire administrateur.
  if d.origine<>'manuel' or d.etat<>'actif' or d.payment_event_id is not null or d.parent_entitlement_id is not null
     or o.actif or v_mens or new.mois not between 2 and 6 or new.cycle<>1
     or d.debut<>new.debut or d.fin is distinct from new.fin_exclue
     or new.fin_exclue-new.debut<>interval '720 hours'
     or not exists(select 1 from seneve.participants pt join seneve.staff_roles sr on sr.auth_user_id=pt.auth_user_id
          where pt.participant_id=e.participant_id and sr.role='administrateur') then
    raise exception 'Accès administratif offert invalide.' using errcode='23514';
  end if;
 elsif v_mens then
  if not ((d.origine='achat' and d.payment_event_id is not null) or (d.origine='abonnement' and d.parent_entitlement_id is not null)) or d.etat='revoque' then
   raise exception 'Origine du droit non autorisée pour ce mois.' using errcode='23514';
  end if;
  if new.mois=1 and (new.cycle<2 or not exists(select 1 from seneve.hd_access_periods x where x.participant_id=e.participant_id and x.mois=6
       and x.enrollment_id<>new.enrollment_id and x.fin_exclue<=new.debut)) then
   raise exception 'Un nouveau cycle commence seulement après les six mois du précédent.' using errcode='23514';
  end if;
 elsif (new.mois=1 and (d.origine<>'gratuit' or new.cycle<>1)) or (new.mois>1 and not ((d.origine='achat' and d.payment_event_id is not null) or (d.origine='abonnement' and d.parent_entitlement_id is not null))) then
  raise exception 'Origine du droit non autorisée pour ce mois.' using errcode='23514';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.enrollment_id::text,0));
 if exists(select 1 from seneve.hd_access_periods p where p.enrollment_id=new.enrollment_id and p.mois<>new.mois
   and tstzrange(p.debut,p.fin_exclue,'[)') && tstzrange(new.debut,new.fin_exclue,'[)'))then
  raise exception 'Périodes qui se chevauchent.' using errcode='23514';
 end if;
 return new;
end$function$;

CREATE OR REPLACE FUNCTION seneve.hd_droit_a(p_enrollment_id uuid, p_instant timestamp with time zone)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select seneve_private.hd_droit_a_hors_extension(p_enrollment_id,p_instant) or exists(
 select 1 from seneve.enrollments e
 join seneve.hd_access_periods ap on ap.enrollment_id=e.enrollment_id and ap.participant_id=e.participant_id
 join seneve.entitlements d on d.entitlement_id=ap.entitlement_id and d.participant_id=e.participant_id
 join seneve.abonnements a on a.entitlement_id=d.entitlement_id and a.participant_id=e.participant_id
 join seneve.payment_events pe on pe.payment_event_id=a.payment_event_id
 where e.enrollment_id=p_enrollment_id and e.etat='active' and a.periode='mois'
 and d.etat in ('actif','expire') and d.origine='achat'
 and pe.signature_verifiee and pe.controle='ok' and pe.statut_traitement='acces_ouvert'
 and p_instant>=a.fin and p_instant>=ap.debut and p_instant<ap.fin_exclue
 and (ap.mois between 2 and 6 or ap.cycle>1)
 and (auth.uid() is null or e.participant_id=seneve.current_participant_id())
 and seneve.hd_offre_mensuelle(d.offre_id,e.programme_id,e.version,e.langue,ap.mois)
 ) or exists(
 select 1 from seneve.enrollments e
 join seneve.hd_access_periods ap on ap.enrollment_id=e.enrollment_id and ap.participant_id=e.participant_id
 join seneve.entitlements d on d.entitlement_id=ap.entitlement_id and d.participant_id=e.participant_id
 join seneve.participants pt on pt.participant_id=e.participant_id
 join seneve.staff_roles sr on sr.auth_user_id=pt.auth_user_id and sr.role='administrateur'
 join seneve.offers o on o.offre_id=d.offre_id and o.programme_id=e.programme_id and o.langue=e.langue
 where e.enrollment_id=p_enrollment_id and e.etat='active'
 and d.offre_id='HABITUDES_DEFIS_ADMIN_30J_FR_V1' and not o.actif and d.origine='manuel' and d.etat='actif'
 and d.payment_event_id is null and d.parent_entitlement_id is null
 and ap.mois between 2 and 6 and ap.cycle=1 and ap.debut=d.debut and ap.fin_exclue=d.fin
 and ap.fin_exclue-ap.debut=interval '720 hours' and p_instant>=ap.debut and p_instant<ap.fin_exclue
 and (auth.uid() is null or e.participant_id=seneve.current_participant_id())
);
$function$;

