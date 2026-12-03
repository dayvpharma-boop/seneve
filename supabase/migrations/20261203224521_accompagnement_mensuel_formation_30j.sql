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
 -- Accompagnement mensuel : les paiements déjà effectués gardent leurs droits.
 and not (a.formule='accompagnement' and a.periode='mois' and f.offre_id in ('FORMATION_90J_FR','FORMATION_90J_EN')
 and coalesce((select coalesce(pe.date_paiement,pe.recu_le) from seneve.payment_events pe where pe.payment_event_id=a.payment_event_id),a.cree_le)>=timestamptz '2026-12-03T22:45:18.446Z')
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
