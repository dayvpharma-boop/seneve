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
  if d.offre_id like 'ABONNEMENT_%' and not exists(
    select 1 from seneve.abonnements a
    join seneve.entitlements racine on racine.entitlement_id=a.entitlement_id and racine.participant_id=d.participant_id
    join seneve.payment_events pe on pe.payment_event_id=a.payment_event_id
    where a.entitlement_id=coalesce(d.parent_entitlement_id,d.entitlement_id) and a.participant_id=d.participant_id
      and a.debut<=now() and now()<a.fin and racine.etat='actif'
      and pe.signature_verifiee and pe.controle='ok' and pe.statut_traitement<>'revoque') then
    return jsonb_build_object('ouvert',false,'motif','abonnement_hors_periode_ou_invalide');
  end if;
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
      from seneve.abonnements a
      join seneve.entitlements racine on racine.entitlement_id=a.entitlement_id and racine.participant_id=a.participant_id
      join seneve.payment_events pe on pe.payment_event_id=a.payment_event_id
      join seneve.entitlements c on c.participant_id=a.participant_id and c.offre_id=a.offre_id
        and (c.entitlement_id=a.entitlement_id or (a.periode='an' and c.origine='abonnement' and c.parent_entitlement_id=a.entitlement_id))
     where c.etat='actif' and racine.etat='actif' and a.debut<=now() and now()<a.fin
       and pe.signature_verifiee and pe.controle='ok' and pe.statut_traitement='acces_ouvert'
       and not exists (select 1 from seneve.hd_access_periods p where p.entitlement_id=c.entitlement_id)
       and not exists (select 1 from seneve.hd_cycles_planifies q where q.entitlement_id=c.entitlement_id and q.etat<>'annule')
       and coalesce((select max(p.fin_exclue) from seneve.hd_access_periods p where p.participant_id=c.participant_id),now()) <= now()+interval '1 day'
     order by c.participant_id,(c.entitlement_id=a.entitlement_id) desc,c.cree_le,c.entitlement_id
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
end $function$;

CREATE OR REPLACE FUNCTION seneve.hd_retirer_mois_revoque()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r record; z text; v_abo boolean:=new.offre_id like 'ABONNEMENT_%';
begin
  update seneve.hd_cycles_planifies set etat='annule', modifie_le=now() where entitlement_id=new.entitlement_id and etat='en_attente';
  if new.origine='achat' and v_abo then
    update seneve.entitlements
       set etat='revoque',fin=least(coalesce(fin,now()),now())
     where parent_entitlement_id=new.entitlement_id and participant_id=new.participant_id and etat<>'revoque';
  end if;
  if new.origine='abonnement' and new.offre_id like 'FORMATION_%' then
    update seneve.parcours_planifies set etat='annule', modifie_le=now()
      where entitlement_id=new.entitlement_id and etat='en_attente';
    update seneve.communications set etat='annule',modifie_le=now()
      where etat='planifie' and enrollment_id in (select enrollment_id from seneve.enrollments
        where entitlement_id=new.entitlement_id and etat in ('active','en_pause'));
    update seneve.enrollments set etat='annulee'
      where entitlement_id=new.entitlement_id and etat in ('active','en_pause');
    return new;
  end if;
  if new.origine<>'achat' and not (new.origine='abonnement' and v_abo) then return new; end if;
  -- Ne retirer du calendrier que les périodes d’abonnement encore à utiliser. Garder l’historique et les données de progression.
  for r in delete from seneve.hd_access_periods
    where entitlement_id=new.entitlement_id and (not v_abo or fin_exclue>now()) returning * loop
    select coalesce(nullif(preferences#>>'{rappels,fuseau}',''),nullif(fuseau,''),'Africa/Kinshasa') into z
      from seneve.participants where participant_id=r.participant_id;
    if exists(select 1 from seneve.hd_access_periods p join seneve.entitlements x on x.entitlement_id=p.entitlement_id where p.enrollment_id=r.enrollment_id and x.etat<>'revoque') then
      -- L'inscription reste portée par un autre mois encore payé : elle n'est pas annulée par le remboursement.
      update seneve.enrollments set entitlement_id=(select p.entitlement_id from seneve.hd_access_periods p join seneve.entitlements x on x.entitlement_id=p.entitlement_id
               where p.enrollment_id=r.enrollment_id and x.etat<>'revoque' order by p.mois limit 1)
       where enrollment_id=r.enrollment_id and entitlement_id=new.entitlement_id;
      update seneve.enrollments e
         set date_fin_prevue = greatest(
               e.date_debut + (coalesce((select duree_jours from seneve.programmes where programme_id=e.programme_id),30) - 1),
               (select max(((p.fin_exclue - interval '1 microsecond') at time zone z)::date)
                  from seneve.hd_access_periods p join seneve.entitlements x on x.entitlement_id=p.entitlement_id
                 where p.enrollment_id=e.enrollment_id and x.etat<>'revoque'))
       where e.enrollment_id=r.enrollment_id;
    else
      update seneve.communications set etat='annule', modifie_le=now() where enrollment_id=r.enrollment_id and etat='planifie';
      update seneve.enrollments set etat='annulee' where enrollment_id=r.enrollment_id and etat in ('active','en_pause');
    end if;
    insert into seneve.audit_events (acteur, action, objet, resultat, details)
    values ('paiement','hd_mois_retire','enrollment:'||r.enrollment_id,'ok',
            jsonb_build_object('mois',r.mois,'entitlement_id',r.entitlement_id,'debut',r.debut,'fin_exclue',r.fin_exclue));
  end loop;
  return new;
end $function$;
