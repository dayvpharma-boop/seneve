-- Sénévé-test only: the caller runs this together with the migration inside BEGIN / ROLLBACK.
set local session_replication_role = replica;
do $test$
declare
 u uuid:=gen_random_uuid(); pid uuid:=gen_random_uuid();
 other_u uuid:=gen_random_uuid(); other_pid uuid:=gen_random_uuid(); other_e uuid:=gen_random_uuid();
 e1 uuid:=gen_random_uuid(); e2 uuid:=gen_random_uuid(); pay uuid:=gen_random_uuid();
 d uuid:=gen_random_uuid(); d1 uuid:=gen_random_uuid(); d2 uuid:=gen_random_uuid(); loan uuid:=gen_random_uuid();
 l record; offre text; j jsonb;
begin
 select h.* into strict l from seneve.hd_programme_links h
  where h.actif and h.module_id='HABITUDES_DEFIS' and h.langue='fr' limit 1;
 offre:='ABONNEMENT_ACCOMP_AN_FR';
 insert into auth.users(id) values(u),(other_u);
 insert into seneve.participants(participant_id,auth_user_id,prenom)
 values(pid,u,'Recette Finance'),(other_pid,other_u,'Recette autre');
 insert into seneve.enrollments(enrollment_id,participant_id,programme_id,version,langue,date_debut,etat)
 values(e1,pid,l.programme_id,l.version,l.langue,current_date-181,'terminee'),
 (other_e,other_pid,l.programme_id,l.version,l.langue,current_date-181,'terminee');
 insert into seneve.payment_events(payment_event_id,fournisseur,id_evenement,type_evenement,signature_verifiee,participant_id,offre_id,brut,statut_traitement,controle)
 values(pay,'recette',pay::text,'successful.sale',true,pid,offre,'{}','acces_ouvert','ok');
 insert into seneve.entitlements(entitlement_id,participant_id,offre_id,origine,etat,payment_event_id,debut,fin)
 values(d,pid,offre,'achat','actif',pay,now()-interval '190 days',now()+interval '170 days');
 insert into seneve.abonnements(participant_id,offre_id,formule,periode,payment_event_id,entitlement_id,debut,fin)
 values(pid,offre,'accompagnement','an',pay,d,now()-interval '190 days',now()+interval '170 days');
 insert into seneve.entitlements(entitlement_id,participant_id,offre_id,origine,etat,parent_entitlement_id,debut,fin)
 values(d1,pid,offre,'abonnement','actif',d,now()-interval '31 days',now()-interval '1 day'),
       (d2,pid,offre,'abonnement','actif',d,now(),now()+interval '30 days');
 insert into seneve.hd_access_periods(enrollment_id,participant_id,mois,entitlement_id,debut,fin_exclue,cycle)
 values(e1,pid,6,d1,now()-interval '31 days',now()-interval '1 day',1);
 perform set_config('request.jwt.claim.sub',u::text,true);
 if seneve_private.hd_finance_enrollment(null) is distinct from e1 then raise exception 'Abonnement valide apres M6: finance indisponible'; end if;
 if seneve.hd_has_current_right(e1) then raise exception 'Finance rouvre le parcours termine'; end if;
 perform seneve.hd_finance_receivable_add(e1,loan,'Recette uniquement',100,'USD',current_date,null);
 j:=seneve._ouvrir_mois_habitudes(pid,d2);
 if (j->>'nouveau_cycle')::boolean is distinct from true or (j->>'mois')::int is distinct from 1 then raise exception 'Retour au mois 1 absent: %',j; end if;
 e2:=(j->>'enrollment_id')::uuid;
 if not exists(select 1 from seneve.hd_access_periods where enrollment_id=e2 and cycle=2 and mois=1) then raise exception 'Periode du nouveau cycle absente'; end if;
 j:=seneve.hd_finance_receivables_get(e2);
 if (j->>'enrollment_id')::uuid is distinct from e1 or not (j->'loans' @> jsonb_build_array(jsonb_build_object('loan_id',loan))) then raise exception 'Historique absent du cycle 2'; end if;
 if seneve_private.hd_finance_enrollment(other_e) is not null then raise exception 'Inscription etrangere acceptee'; end if;
 perform set_config('request.jwt.claim.sub',other_u::text,true);
 if seneve_private.hd_finance_enrollment(e1) is not null then raise exception 'Acces autre compte'; end if;
 perform set_config('request.jwt.claim.sub',u::text,true);
 update seneve.abonnements set fin=now() where entitlement_id=d;
 if seneve_private.hd_finance_enrollment(null) is not null then raise exception 'Finance prolongee apres echeance'; end if;
 update seneve.abonnements set fin=now()+interval '170 days',debut=now()+interval '1 day' where entitlement_id=d;
 if seneve_private.hd_finance_enrollment(null) is not null then raise exception 'Finance ouverte avant abonnement'; end if;
 update seneve.abonnements set debut=now()-interval '190 days' where entitlement_id=d;
 update seneve.payment_events set statut_traitement='revoque' where payment_event_id=pay;
 if seneve_private.hd_finance_enrollment(null) is not null then raise exception 'Finance maintenue apres revocation'; end if;
 if has_function_privilege('anon','seneve_private.hd_finance_enrollment(uuid)','EXECUTE') then raise exception 'Fonction privee ouverte'; end if;
end
$test$;
select 'OK: apres M6; historique au cycle 2; sans acces au parcours termine; autres comptes, echeance, abonnement differe et revocation refuses' as resultat;
