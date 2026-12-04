-- Les données financières gardent leur inscription de référence, indépendamment du cycle pédagogique.
-- Aucun parcours ni droit n'est créé ou prolongé ici.
CREATE OR REPLACE FUNCTION seneve_private.hd_finance_enrollment(p_enrollment_id uuid)
RETURNS uuid LANGUAGE sql STABLE SET search_path TO ''
AS $function$
with compte as materialized (
 select seneve.current_participant_id() as pid where (select auth.uid()) is not null
), abonnement as materialized (
 select coalesce(seneve_private.abonnement_valide(pid,now()),false) as valide from compte
), inscriptions as materialized (
 select e.enrollment_id,e.date_debut,e.cree_le,
   exists(select 1 from seneve.hd_programme_links l
     where (l.programme_id,l.version,l.langue)=(e.programme_id,e.version,e.langue)
       and l.module_id='HABITUDES_DEFIS' and l.actif) as lien_actif
 from compte c join seneve.enrollments e on e.participant_id=c.pid
 where exists(select 1 from seneve.hd_programme_links l
     where (l.programme_id,l.version,l.langue)=(e.programme_id,e.version,e.langue)
       and l.module_id='HABITUDES_DEFIS')
), gratuit_ou_ancien as (
 select i.enrollment_id
 from inscriptions i cross join abonnement a
 where not a.valide and i.lien_actif
   and (p_enrollment_id is null or p_enrollment_id=i.enrollment_id)
   and seneve.hd_has_current_right(i.enrollment_id)
   and seneve_private.hd_droit_a_hors_extension(i.enrollment_id,now())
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
 where a.valide and exists(select 1 from seneve.hd_access_periods p where p.enrollment_id=i.enrollment_id)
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
