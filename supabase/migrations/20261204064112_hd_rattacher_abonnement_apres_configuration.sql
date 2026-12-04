create function seneve_private.hd_rattacher_abonnement_actif(p_participant uuid,p_enrollment uuid)
returns void language plpgsql set search_path to ''
as $$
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
 where a.participant_id=p_participant and a.formule in ('senev','plus','accompagnement') and a.debut<=now() and a.fin>now()
 and parent.etat='actif' and pe.signature_verifiee and pe.controle='ok' and pe.statut_traitement='acces_ouvert'
 order by a.debut desc,a.abonnement_id limit 1;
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
end $$;
revoke all on function seneve_private.hd_rattacher_abonnement_actif(uuid,uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION seneve_private.hd_start_free(p_programme_id text, p_version integer, p_langue text, p_offre_id text, p_horaires jsonb, p_confirmation boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare pid uuid;l seneve.hd_programme_links%rowtype;pr seneve.programmes%rowtype;e seneve.enrollments%rowtype;
 ancien seneve.hd_access_periods%rowtype;d seneve.entitlements%rowtype;t seneve.hd_habit_templates%rowtype;
 z text;j date;x jsonb;c jsonb;normalise jsonb:='[]';groupe jsonb;cles text[]:='{}';r jsonb;rev uuid;
begin
 if auth.uid()is null or p_confirmation is distinct from true then raise exception 'Confirmation et compte requis'using errcode='42501';end if;
 pid:=seneve.current_participant_id();
 if pid is null then raise exception 'Profil requis'using errcode='42501';end if;
 -- Même verrou que le paiement pour que l’achat et la configuration ne se manquent pas.
 perform pg_advisory_xact_lock(hashtext('participant:'||pid::text));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hd-gratuit|'||pid::text,0));
 select * into ancien from seneve.hd_access_periods where participant_id=pid and mois=1;
 if found then
  select * into e from seneve.enrollments where enrollment_id=ancien.enrollment_id and participant_id=pid;
  select * into d from seneve.entitlements where entitlement_id=ancien.entitlement_id and participant_id=pid;
  if e.programme_id is distinct from p_programme_id or e.version is distinct from p_version or e.langue is distinct from p_langue or d.offre_id is distinct from p_offre_id then
   return jsonb_build_object('cree',false,'motif','gratuite_deja_utilisee');
  end if;
  -- Une reprise ne modifie ni les dates, ni les horaires, ni l'état de l'inscription ou du droit.
  return jsonb_build_object('cree',false,'existant',true,'enrollment_id',e.enrollment_id,'entitlement_id',d.entitlement_id,'debut',ancien.debut,'fin_exclue',ancien.fin_exclue,'etat',d.etat,'horaires_appliques',false);
 end if;
 select * into l from seneve.hd_programme_links where programme_id=p_programme_id and version=p_version and langue=p_langue and actif;
 if not found or not exists(select 1 from seneve.programme_versions where programme_id=p_programme_id and version=p_version and etat='publiee')
  or not exists(select 1 from seneve.hd_modules where module_id=l.module_id and version=l.module_version and langue=p_langue and duree_gratuite_jours=30)then
  raise exception 'Programme non ouvert à l’inscription'using errcode='42501';end if;
 select * into pr from seneve.programmes where programme_id=p_programme_id and langue=p_langue and duree_jours>=30;
 if not found then raise exception 'Calendrier du programme non configuré'using errcode='22023';end if;
 if not exists(select 1 from seneve.offers where offre_id=p_offre_id and actif and programme_id=p_programme_id and langue=p_langue
  and type_offre='habitudes_defis_gratuit'and prix=0 and duree_acces_jours=30 and chariow_product_id is null and lien_achat is null)then
  raise exception 'Offre gratuite non configurée'using errcode='42501';end if;
 if exists(select 1 from seneve.enrollments where participant_id=pid and programme_id=p_programme_id)then raise exception 'Inscription déjà présente : vérifier le compte'using errcode='22023';end if;
 if exists(select 1 from seneve.hd_habit_schedules where participant_id=pid and module_id=l.module_id and version=l.module_version and langue=p_langue)
 or exists(select 1 from seneve_private.hd_schedule_heads where participant_id=pid and module_id=l.module_id and version=l.module_version and langue=p_langue)then
  raise exception 'Planning existant à préserver'using errcode='22023';end if;
 select coalesce(preferences#>>'{rappels,fuseau}',fuseau)into z from seneve.participants where participant_id=pid for share;
 if z is null or not exists(select 1 from pg_catalog.pg_timezone_names where name=z)then raise exception 'Fuseau invalide'using errcode='22023';end if;
 j:=(now()at time zone z)::date;
 if p_horaires is null or jsonb_typeof(p_horaires)<>'array'or octet_length(p_horaires::text)>65536 then raise exception 'Horaires invalides'using errcode='22023';end if;
 if jsonb_array_length(p_horaires)<>(select count(*)from seneve.hd_habit_templates where module_id=l.module_id and version=l.module_version and langue=p_langue)
  or jsonb_array_length(p_horaires)=0 then raise exception 'Planning incomplet'using errcode='22023';end if;
 for x in select value from jsonb_array_elements(p_horaires)loop
  if jsonb_typeof(x)<>'object'then raise exception 'Planning invalide'using errcode='22023';end if;
  if(select count(*)from jsonb_object_keys(x))<>2 or not(x?&array['habit_key','creneaux'])then raise exception 'Planning invalide'using errcode='22023';end if;
  if(x->>'habit_key')=any(cles)then raise exception 'Habitude répétée'using errcode='22023';end if;
  select * into t from seneve.hd_habit_templates where module_id=l.module_id and version=l.module_version and langue=p_langue and habit_key=x->>'habit_key';
  if not found then raise exception 'Habitude inconnue'using errcode='22023';end if;
  groupe:=seneve_private.hd_normalize_schedule(t.habit_key,x->'creneaux',t.jours_iso);
  cles:=array_append(cles,t.habit_key);normalise:=normalise||jsonb_build_array(jsonb_build_object('habit_key',t.habit_key,'creneaux',groupe));
 end loop;
 insert into seneve.enrollments(participant_id,programme_id,version,langue,date_debut,date_fin_prevue,etat)
 values(pid,p_programme_id,p_version,p_langue,j,j+pr.duree_jours-1,'active')returning * into e;
 r:=seneve.hd_open_free_period(e.enrollment_id,p_offre_id);
 if not coalesce((r->>'cree')::boolean,false)then raise exception 'Ouverture gratuite refusée'using errcode='42501';end if;
 update seneve.enrollments set entitlement_id=(r->>'entitlement_id')::uuid where enrollment_id=e.enrollment_id;
 for x in select value from jsonb_array_elements(normalise)loop
  for c in select value from jsonb_array_elements(x->'creneaux')loop
   insert into seneve.hd_habit_schedules(participant_id,module_id,version,langue,habit_key,creneau_id,heure_locale,fuseau,jours_iso,valide_du)
   values(pid,l.module_id,l.module_version,p_langue,x->>'habit_key',c->>'creneau_id',(c->>'heure_locale')::time,z,array(select value::text::smallint from jsonb_array_elements(c->'jours_iso')),j);
  end loop;
  rev:=gen_random_uuid();
  insert into seneve_private.hd_schedule_heads(participant_id,module_id,version,langue,habit_key,revision,empreinte,effectif_du)
  values(pid,l.module_id,l.module_version,p_langue,x->>'habit_key',rev,md5(jsonb_build_object('creneaux',x->'creneaux','effectif_du',j,'fuseau',z)::text),j);
 end loop;
 -- La confirmation a déjà créé le premier mois et enregistré le planning choisi.
 begin
  perform seneve_private.hd_rattacher_abonnement_actif(pid,e.enrollment_id);
 exception when others then
  insert into seneve.audit_events(acteur,action,objet,resultat,details)
  values('systeme','hd_rattachement_apres_configuration','enrollment:'||e.enrollment_id::text,'erreur',jsonb_build_object('code',sqlstate));
 end;
 return r||jsonb_build_object('horaires_appliques',true);
end$function$;
