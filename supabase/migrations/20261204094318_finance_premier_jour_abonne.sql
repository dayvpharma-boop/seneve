-- Un dossier technique n'est ni un parcours, ni une offre, ni un droit pédagogique.
INSERT INTO seneve.programmes(programme_id,nom,type_parcours,langue,duree_jours,messages_par_jour,quota_coach_jour)
VALUES ('FINANCE_DOSSIER_FR','Dossier Sénévé Finance','recette','fr',1,1,0),
       ('FINANCE_DOSSIER_EN','Sénévé Finance workspace','recette','en',1,1,0)
ON CONFLICT (programme_id) DO NOTHING;
INSERT INTO seneve.programme_versions(programme_id,version,etat)
VALUES ('FINANCE_DOSSIER_FR',1,'archivee'),('FINANCE_DOSSIER_EN',1,'archivee')
ON CONFLICT (programme_id,version) DO NOTHING;
CREATE UNIQUE INDEX IF NOT EXISTS enrollments_dossier_finance_unique
ON seneve.enrollments(participant_id)
WHERE programme_id IN ('FINANCE_DOSSIER_FR','FINANCE_DOSSIER_EN');

CREATE POLICY dossier_finance_hors_parcours ON seneve.enrollments
 AS RESTRICTIVE FOR SELECT TO authenticated
 USING (programme_id NOT IN ('FINANCE_DOSSIER_FR','FINANCE_DOSSIER_EN'));

CREATE OR REPLACE FUNCTION seneve_private.hd_finance_enrollment(p_enrollment_id uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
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

-- La première ouverture de Finance prépare ce dossier seulement si le paiement est déjà valable.
CREATE FUNCTION seneve_private.hd_finance_preparer_dossier()
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO ''
AS $function$
declare p uuid:=seneve.current_participant_id(); l text;
begin
 if auth.uid() is null or p is null or not seneve_private.abonnement_valide(p,now()) then return; end if;
 if seneve_private.hd_finance_enrollment(null) is not null then return; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('finance-dossier|'||p::text,0));
 if seneve_private.hd_finance_enrollment(null) is not null then return; end if;
 select case when pa.langue='en' then 'en' else 'fr' end into strict l
 from seneve.participants pa where pa.participant_id=p;
 insert into seneve.enrollments(participant_id,programme_id,version,langue,date_debut,date_fin_prevue,etat)
 values(p,'FINANCE_DOSSIER_'||upper(l),1,l,(now() at time zone 'Africa/Kinshasa')::date,
        (now() at time zone 'Africa/Kinshasa')::date,'annulee')
 on conflict (participant_id) where programme_id in ('FINANCE_DOSSIER_FR','FINANCE_DOSSIER_EN') do nothing;
end
$function$;
REVOKE ALL ON FUNCTION seneve_private.hd_finance_preparer_dossier() FROM public,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION seneve_private.hd_finance_preparer_dossier() TO authenticated;

CREATE OR REPLACE FUNCTION seneve.hd_finance_tracker_get(p_enrollment_id uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SET search_path TO ''
AS $function$
begin
 if p_enrollment_id is null then perform seneve_private.hd_finance_preparer_dossier(); end if;
 return seneve_private.hd_finance_tracker_get(p_enrollment_id);
end
$function$;

CREATE OR REPLACE FUNCTION seneve.hd_finance_receivables_get(p_enrollment_id uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SET search_path TO ''
AS $function$
begin
 if p_enrollment_id is null then perform seneve_private.hd_finance_preparer_dossier(); end if;
 return seneve_private.hd_finance_receivables_get(p_enrollment_id);
end
$function$;

CREATE OR REPLACE FUNCTION seneve.hd_finance_business_charges_get(p_enrollment_id uuid, p_date date, p_currency text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SET search_path TO ''
AS $function$
begin
 if p_enrollment_id is null then perform seneve_private.hd_finance_preparer_dossier(); end if;
 return seneve_private.hd_finance_business_charges_get(p_enrollment_id,p_date,p_currency);
end
$function$;
