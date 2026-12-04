CREATE FUNCTION seneve_private.hd_droit_a_hors_extension(p_enrollment_id uuid, p_instant timestamp with time zone)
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

revoke all on function seneve_private.hd_droit_a_hors_extension(uuid,timestamptz) from public, anon, authenticated;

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
);
$function$;

CREATE OR REPLACE FUNCTION seneve._ouvrir_mois_habitudes(p_participant_id uuid, p_entitlement_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  d seneve.entitlements%rowtype; e seneve.enrollments%rowtype; v_max_mois int; v_mois int;
  v_debut timestamptz; v_fin timestamptz; z text; v_credit_mensuel boolean:=false; v_duree int; v_existant seneve.hd_access_periods%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hd-mois|'||p_participant_id::text,0));
  select * into d from seneve.entitlements where entitlement_id=p_entitlement_id and participant_id=p_participant_id;
  if not found then return jsonb_build_object('ouvert',false,'motif','droit_absent'); end if;
  select exists(select 1 from seneve.abonnements a join seneve.payment_events pe on pe.payment_event_id=a.payment_event_id
    where a.entitlement_id=d.entitlement_id and a.participant_id=d.participant_id and a.periode='mois'
    and a.cree_le>=timestamptz '2026-12-04T07:01:03.656Z' and a.debut<=now() and now()>=a.fin and d.etat in ('actif','expire')
    and pe.signature_verifiee and pe.controle='ok' and pe.statut_traitement='acces_ouvert') into v_credit_mensuel;
  if d.offre_id like 'ABONNEMENT_%' and not v_credit_mensuel and not exists(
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
  if (d.etat<>'actif' and not v_credit_mensuel) or not ((d.origine='achat' and d.payment_event_id is not null) or (d.origine='abonnement' and d.parent_entitlement_id is not null)) then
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
     where a.debut<=now() and
       ((c.etat='actif' and racine.etat='actif' and now()<a.fin)
        or (a.periode='mois' and c.entitlement_id=a.entitlement_id and c.etat in ('actif','expire')
         and a.cree_le>=timestamptz '2026-12-04T07:01:03.656Z' and now()>=a.fin))
       and pe.signature_verifiee and pe.controle='ok' and pe.statut_traitement='acces_ouvert'
       and not exists (select 1 from seneve.hd_access_periods p where p.entitlement_id=c.entitlement_id)
       and not exists (select 1 from seneve.hd_cycles_planifies q where q.entitlement_id=c.entitlement_id and q.etat<>'annule')
       and (a.periode='mois' or coalesce((select max(p.fin_exclue) from seneve.hd_access_periods p where p.participant_id=c.participant_id),now()) <= now()+interval '1 day')
     order by c.participant_id,a.debut,(c.entitlement_id=a.entitlement_id) desc,c.cree_le,c.entitlement_id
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

CREATE OR REPLACE FUNCTION seneve_private.hd_rattacher_abonnement_actif(p_participant uuid, p_enrollment uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare b record; c uuid; v_mois integer; v_result jsonb;
begin
 select a.entitlement_id,a.offre_id,a.periode,least(m.nombre_mois,o.mois_max) as mois_max into b
 from seneve.abonnements a
 join seneve.entitlements parent on parent.entitlement_id=a.entitlement_id and parent.participant_id=a.participant_id
 join seneve.payment_events pe on pe.payment_event_id=a.payment_event_id
 join seneve.enrollments e on e.enrollment_id=p_enrollment and e.participant_id=a.participant_id and e.etat='active'
 join seneve.hd_programme_links l on l.programme_id=e.programme_id and l.version=e.version and l.langue=e.langue and l.actif
 join seneve.hd_modules m on m.module_id=l.module_id and m.version=l.module_version and m.langue=l.langue
 join seneve.hd_offres_mensuelles o on o.module_id=l.module_id and o.module_version=l.module_version and o.langue=l.langue and o.offre_id=a.offre_id and o.actif
 where a.participant_id=p_participant and a.formule in ('senev','plus','accompagnement') and a.debut<=now()
 and ((a.fin>now() and parent.etat='actif') or (a.periode='mois' and a.fin<=now() and parent.etat in ('actif','expire') and a.cree_le>=timestamptz '2026-12-04T07:01:03.656Z'))
 and pe.signature_verifiee and pe.controle='ok' and pe.statut_traitement='acces_ouvert'
 order by a.debut,a.abonnement_id limit 1;
 if not found then return; end if;
 select max(mois) into v_mois from seneve.hd_access_periods where enrollment_id=p_enrollment;
 if v_mois is null or v_mois>=b.mois_max then return; end if;
 perform seneve._ouvrir_mois_habitudes(p_participant,b.entitlement_id);
 if b.periode<>'an' then return; end if;
 loop
  select max(mois) into v_mois from seneve.hd_access_periods where enrollment_id=p_enrollment;
  exit when v_mois is null or v_mois>=b.mois_max;
  select e.entitlement_id into c from seneve.entitlements e
   where e.parent_entitlement_id=b.entitlement_id and e.participant_id=p_participant and e.offre_id=b.offre_id
     and e.origine='abonnement' and e.etat='actif'
     and not exists (select 1 from seneve.hd_access_periods p where p.entitlement_id=e.entitlement_id)
     and not exists (select 1 from seneve.hd_cycles_planifies p where p.entitlement_id=e.entitlement_id)
   order by e.cree_le,e.entitlement_id limit 1;
  exit when c is null;
  v_result:=seneve._ouvrir_mois_habitudes(p_participant,c);
  exit when not coalesce((v_result->>'ouvert')::boolean,false)
      or v_result->>'enrollment_id' is distinct from p_enrollment::text;
 end loop;
end $function$;

CREATE OR REPLACE FUNCTION seneve_private.hd_finance_enrollment(p_enrollment_id uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select e.enrollment_id
 from seneve.enrollments e
 join seneve.hd_programme_links l using (programme_id,version,langue)
 where (select auth.uid()) is not null
   and e.participant_id=(select seneve.current_participant_id())
   and (p_enrollment_id is null or e.enrollment_id=p_enrollment_id)
   and l.module_id='HABITUDES_DEFIS' and l.actif
   and seneve.hd_has_current_right(e.enrollment_id)
   and seneve_private.hd_droit_a_hors_extension(e.enrollment_id, now())
 order by e.date_debut desc, e.cree_le desc, e.enrollment_id
 limit 1
$function$;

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
     and seneve_private.hd_droit_a_hors_extension(e.enrollment_id, now())
   ))
$function$;

CREATE OR REPLACE FUNCTION seneve.revoke_purchase(p_id_vente text, p_motif text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_pe seneve.payment_events%rowtype; v_ent seneve.entitlements%rowtype; v_prog text; v_autre uuid;
        v_res text := 'aucun_droit_actif';
begin
  if coalesce(btrim(p_motif), '') = '' then raise exception 'Motif obligatoire.' using errcode = '22023'; end if;
  select * into v_pe from seneve.payment_events where fournisseur = 'chariow' and id_evenement = btrim(coalesce(p_id_vente, '')) for update;
  if not found then return jsonb_build_object('resultat', 'introuvable'); end if;
  if v_pe.statut_traitement = 'revoque' then return jsonb_build_object('resultat', 'deja_revoque'); end if;
  select * into v_ent from seneve.entitlements where payment_event_id = v_pe.payment_event_id for update;
  if found and (v_ent.etat = 'actif' or (v_ent.etat = 'expire' and v_ent.offre_id like 'ABONNEMENT_%')) then
    update seneve.entitlements set etat = 'revoque', fin = now() where entitlement_id = v_ent.entitlement_id;
    -- Parcours planifié payé par ce paiement : retiré (décision « Accès retiré »).
    update seneve.parcours_planifies set etat = 'annule', modifie_le = now()
     where entitlement_id = v_ent.entitlement_id and etat = 'en_attente';
    select programme_id into v_prog from seneve.offers where offre_id = v_ent.offre_id;
    -- Un autre achat ne reprend le parcours que s'il n'a jamais eu le sien (ni en cours, ni terminé, ni planifié).
    select e.entitlement_id into v_autre from seneve.entitlements e join seneve.offers o on o.offre_id = e.offre_id
     where e.participant_id = v_ent.participant_id and e.etat = 'actif' and o.programme_id = v_prog
       and e.entitlement_id <> v_ent.entitlement_id
       and not exists (select 1 from seneve.enrollments x where x.entitlement_id = e.entitlement_id)
       and not exists (select 1 from seneve.parcours_planifies y where y.entitlement_id = e.entitlement_id)
     order by e.cree_le limit 1;
    if not exists (select 1 from seneve.enrollments where entitlement_id = v_ent.entitlement_id and etat in ('active', 'en_pause')) then
      v_res := 'droit_revoque';
    elsif v_autre is not null then
      update seneve.enrollments set entitlement_id = v_autre where entitlement_id = v_ent.entitlement_id and etat in ('active', 'en_pause');
      v_res := 'droit_revoque_inscription_conservee';
    else
      update seneve.communications set etat = 'annule', modifie_le = now()
       where etat = 'planifie' and enrollment_id in (select enrollment_id from seneve.enrollments
                                                      where entitlement_id = v_ent.entitlement_id and etat in ('active', 'en_pause'));
      update seneve.enrollments set etat = 'annulee' where entitlement_id = v_ent.entitlement_id and etat in ('active', 'en_pause');
      v_res := 'droit_revoque_inscription_annulee';
    end if;
  end if;
  update seneve.payment_events set statut_traitement = 'revoque', email_acheteur = null, traite_le = now() where payment_event_id = v_pe.payment_event_id;
  insert into seneve.audit_events (acteur, action, objet, resultat, details)
  values ('paiement', 'revocation_achat', 'payment_event:' || v_pe.payment_event_id, v_res,
          jsonb_build_object('motif', btrim(p_motif), 'entitlement_id', v_ent.entitlement_id));
  return jsonb_build_object('resultat', v_res);
end $function$;
