-- Le suivi financier (Caisse et répartition, Charges, Épargne, Dettes...) reconnaît aussi l'accès
-- administrateur offert HABITUDES_DEFIS_ADMIN_30J_FR_V1. Cause : la migration 20261228065127 n'a
-- élargi que seneve.hd_droit_a ; hd_finance_enrollment passe par hd_droit_a_hors_extension.
-- Le coach IA (hd_coach_excluded) n'est pas touché.

CREATE OR REPLACE FUNCTION seneve_private.hd_acces_admin_offert(p_enrollment_id uuid, p_instant timestamp with time zone)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select exists(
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
revoke all on function seneve_private.hd_acces_admin_offert(uuid, timestamp with time zone) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION seneve_private.hd_finance_enrollment(p_enrollment_id uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
with compte as materialized (
 select seneve.current_participant_id() as pid where (select auth.uid()) is not null
), abonnement as materialized (
 select coalesce(seneve_private.abonnement_valide(pid,now()),false) as valide from compte
), inscriptions as materialized (
 select e.enrollment_id,e.date_debut,e.cree_le,
   (e.programme_id in ('FINANCE_DOSSIER_FR','FINANCE_DOSSIER_EN')) as dossier_finance,
   exists(select 1 from seneve.hd_programme_links l
     where (l.programme_id,l.version,l.langue)=(e.programme_id,e.version,e.langue)
       and l.module_id='HABITUDES_DEFIS' and l.actif) as lien_actif
 from compte c join seneve.enrollments e on e.participant_id=c.pid
 where e.programme_id in ('FINANCE_DOSSIER_FR','FINANCE_DOSSIER_EN') or exists(select 1 from seneve.hd_programme_links l
     where (l.programme_id,l.version,l.langue)=(e.programme_id,e.version,e.langue)
       and l.module_id='HABITUDES_DEFIS')
), gratuit_ou_ancien as (
 select i.enrollment_id
 from inscriptions i cross join abonnement a
 where not a.valide and i.lien_actif
   and (p_enrollment_id is null or p_enrollment_id=i.enrollment_id)
   and seneve.hd_has_current_right(i.enrollment_id)
   and (seneve_private.hd_droit_a_hors_extension(i.enrollment_id,now())
        or seneve_private.hd_acces_admin_offert(i.enrollment_id,now()))
 order by i.date_debut desc,i.cree_le desc,i.enrollment_id
 limit 1
), dossiers as materialized (
 select i.*,
    exists(select 1 from seneve.hd_finance_allocations x where x.enrollment_id=i.enrollment_id
           union all select 1 from seneve.hd_finance_debt_accounts x where x.enrollment_id=i.enrollment_id
           union all select 1 from seneve.hd_finance_savings_goals x where x.enrollment_id=i.enrollment_id
           union all select 1 from seneve.hd_finance_receivables x where x.enrollment_id=i.enrollment_id
           union all select 1 from seneve.hd_finance_business_charges x where x.enrollment_id=i.enrollment_id
           union all select 1 from seneve.hd_finance_business_charge_blocks x where x.enrollment_id=i.enrollment_id
           union all select 1 from seneve.hd_finance_business_receipts x where x.enrollment_id=i.enrollment_id
           union all select 1 from seneve.hd_finance_envelope_moves x where x.enrollment_id=i.enrollment_id
           union all select 1 from seneve.hd_finance_expenses x where x.enrollment_id=i.enrollment_id
           union all select 1 from seneve.hd_finance_bilan_masques x where x.enrollment_id=i.enrollment_id) as avec_historique
 from inscriptions i cross join abonnement a
 where a.valide and (i.dossier_finance or exists(select 1 from seneve.hd_access_periods p where p.enrollment_id=i.enrollment_id))
   and (p_enrollment_id is null or exists(select 1 from inscriptions propre where propre.enrollment_id=p_enrollment_id))
), payant as (
 select d.enrollment_id from dossiers d
 order by (d.avec_historique and d.enrollment_id is not distinct from p_enrollment_id) desc,
          d.avec_historique desc,
          case when d.avec_historique then d.date_debut end desc nulls last,
          d.date_debut,d.cree_le,d.enrollment_id
 limit 1
)
select coalesce((select enrollment_id from payant),(select enrollment_id from gratuit_ou_ancien))
$function$;
