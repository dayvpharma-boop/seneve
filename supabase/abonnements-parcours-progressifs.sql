CREATE OR REPLACE FUNCTION seneve_private.synchroniser_avantages_abonnement(p_abonnement uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a seneve.abonnements%rowtype; o record; droit uuid; version_publiee int; v_debut date; hd uuid; enfant uuid; resultat jsonb; mois_actuel int; tentative int;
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
 select entitlement_id into droit from seneve.entitlements
 where parent_entitlement_id=a.entitlement_id and offre_id=o.offre_id and origine='abonnement'
 order by cree_le limit 1;
 if droit is null then
 insert into seneve.entitlements(participant_id,offre_id,origine,etat,debut,fin,parent_entitlement_id)
 values(a.participant_id,o.offre_id,'abonnement','actif',a.debut,a.fin,a.entitlement_id) returning entitlement_id into droit;
 end if;
 if not exists(select 1 from seneve.enrollments where participant_id=a.participant_id and programme_id=o.programme_id and etat<>'annulee')
 and not exists(select 1 from seneve.parcours_planifies where entitlement_id=droit and etat in('en_attente','demarre')) then
 select greatest((now() at time zone 'Africa/Kinshasa')::date,
 coalesce((select max(coalesce(e.date_fin_prevue,e.date_debut+coalesce(p.duree_jours,7)-1))+1
 from seneve.enrollments e join seneve.programmes p using(programme_id)
 where e.participant_id=a.participant_id and e.etat in('active','en_pause')
 and not exists(select 1 from seneve.hd_programme_links l where l.programme_id=e.programme_id)
 and e.programme_id not like 'ABONNE_CONTINUITE%'),current_date),
 coalesce((select max(q.date_debut+coalesce(p.duree_jours,7)-1)+1
 from seneve.parcours_planifies q join seneve.programmes p using(programme_id)
 where q.participant_id=a.participant_id and q.etat='en_attente'
 and q.programme_id not like 'ABONNE_CONTINUITE%'),current_date)) into v_debut;
 if v_debut<(a.fin at time zone 'Africa/Kinshasa')::date then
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
end$function$
;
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

  -- Parcours planifiés : le plus ancien de chaque programme démarre à sa date, si aucun autre n'est en cours.
  for r in
    select distinct on (pp.participant_id, pp.programme_id) pp.*,
           (now() at time zone coalesce(nullif(pa.fuseau, ''), 'Africa/Kinshasa'))::date as auj
      from seneve.parcours_planifies pp
      join seneve.participants pa on pa.participant_id = pp.participant_id
      join seneve.entitlements en on en.entitlement_id = pp.entitlement_id and en.etat = 'actif'
     where pp.etat = 'en_attente'
       and pp.date_debut <= (now() at time zone coalesce(nullif(pa.fuseau, ''), 'Africa/Kinshasa'))::date
       and not exists (select 1 from seneve.enrollments x
                        where x.participant_id = pp.participant_id and x.programme_id = pp.programme_id
                          and x.etat in ('active', 'en_pause'))
     order by pp.participant_id, pp.programme_id, pp.date_debut, pp.cree_le
  loop
    -- Les formations comprises dans un abonnement suivent la file du parcours principal.
    -- Nouvelle lecture à chaque tour : deux formations dues ne démarrent jamais ensemble.
    if exists(select 1 from seneve.entitlements d where d.entitlement_id=r.entitlement_id
      and d.origine='abonnement' and d.offre_id like 'FORMATION_%') then
      perform pg_advisory_xact_lock(hashtext('participant:'||r.participant_id::text));
      if not exists(select 1 from seneve.entitlements d
        join seneve.abonnements a on a.entitlement_id=d.parent_entitlement_id
        join seneve.entitlements parent on parent.entitlement_id=a.entitlement_id
        join seneve.payment_events pe on pe.payment_event_id=a.payment_event_id
        where d.entitlement_id=r.entitlement_id and d.etat='actif' and parent.etat='actif'
        and now()>=a.debut and now()<a.fin and pe.signature_verifiee
        and pe.controle='ok' and pe.statut_traitement='acces_ouvert') then continue; end if;
      if exists(select 1 from seneve.enrollments x where x.participant_id=r.participant_id
        and x.etat in('active','en_pause')
        and x.programme_id not like 'ABONNE_CONTINUITE%'
        and not exists(select 1 from seneve.hd_programme_links l where l.programme_id=x.programme_id))
      or exists(select 1 from seneve.parcours_planifies q where q.participant_id=r.participant_id
        and q.etat='en_attente' and q.programme_id not like 'ABONNE_CONTINUITE%'
        and (q.date_debut,q.cree_le,q.programme_id,q.planifie_id)<(r.date_debut,r.cree_le,r.programme_id,r.planifie_id))
      then continue;end if;
    end if;
    select * into v_prog from seneve.programmes where programme_id = r.programme_id;
    select version into v_version from seneve.programme_versions
     where programme_id = r.programme_id and etat = 'publiee' order by version desc limit 1;
    continue when v_version is null;
    v_debut := greatest(r.date_debut, r.auj);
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
end $function$
;
-- Réparer exclusivement les formations ajoutées par l'activation précédente, jamais un parcours pratiqué.
do $$ declare e record; a record; begin
 for e in select x.* from seneve.enrollments x join seneve.entitlements d using(entitlement_id)
 where d.origine='abonnement' and d.offre_id like 'FORMATION_%' and d.parent_entitlement_id is not null
 and x.etat='active'
 and not exists(select 1 from seneve.progress_events p where p.enrollment_id=x.enrollment_id)
 and not exists(select 1 from seneve.journal_entries j where j.enrollment_id=x.enrollment_id)
 and not exists(select 1 from seneve.coach_messages c where c.enrollment_id=x.enrollment_id)
 loop
 update seneve.communications set etat='annule',modifie_le=now()
 where enrollment_id=e.enrollment_id and etat='planifie';
 update seneve.enrollments set etat='annulee' where enrollment_id=e.enrollment_id;
 insert into seneve.audit_events(acteur,action,objet,resultat,details)
 values('systeme','formation_replacee_en_file','enrollment:'||e.enrollment_id,'ok',
 jsonb_build_object('entitlement_id',e.entitlement_id,'motif','progression_sequentielle'));
 end loop;
 for a in select abonnement_id from seneve.abonnements where fin>now() loop
 perform seneve_private.synchroniser_avantages_abonnement(a.abonnement_id);
 end loop;
end$$;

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
      where q.participant_id=moi.p and q.etat='en_attente'),'[]'::jsonb),
    'hd_mois_programmes',(select max(h.mois) from seneve.hd_access_periods h,moi where h.participant_id=moi.p),
    'hd_mois_actuel',(select max(h.mois) from seneve.hd_access_periods h,moi where h.participant_id=moi.p and h.debut<=now() and h.fin_exclue>now()),
    'liens', coalesce((select jsonb_object_agg(o.offre_id, o.lien_achat) from seneve.offers o where o.offre_id like 'ABONNEMENT_%' and o.lien_achat is not null), '{}'::jsonb))
$function$
;