-- Recette isolée seneve-test : aucune donnée conservée, aucune transaction fictive.
begin;
do $test$
declare u uuid:=gen_random_uuid(); u2 uuid:=gen_random_uuid(); p uuid; p2 uuid; e uuid; e2 uuid; d uuid; d2 uuid; d0 uuid; t timestamptz:=now(); 
begin
 insert into auth.users(id,email) values(u,'hd-admin-test-'||u||'@example.invalid'),(u2,'hd-nonadmin-test-'||u2||'@example.invalid');
 insert into seneve.participants(auth_user_id,prenom) values(u,'Recette administrateur') returning participant_id into p;
 insert into seneve.participants(auth_user_id,prenom) values(u2,'Recette sans rôle') returning participant_id into p2;
 insert into seneve.staff_roles(auth_user_id,role) values(u,'administrateur');
 insert into seneve.entitlements(participant_id,offre_id,origine,debut,fin)
 values(p,'HABITUDES_DEFIS_30J_FR_V1_GRATUIT_30J','gratuit',t-interval '1440 hours',t-interval '720 hours') returning entitlement_id into d0;
 insert into seneve.enrollments(participant_id,programme_id,version,langue,date_debut,date_fin_prevue,etat,entitlement_id)
 values(p,'HABITUDES_DEFIS_30J_FR_V1',1,'fr',current_date-60,current_date+29,'active',d0) returning enrollment_id into e;
 insert into seneve.hd_access_periods(enrollment_id,participant_id,mois,entitlement_id,debut,fin_exclue)
 values(e,p,1,d0,t-interval '1440 hours',t-interval '720 hours');
 insert into seneve.entitlements(participant_id,offre_id,origine,debut,fin)
 values(p,'HABITUDES_DEFIS_ADMIN_30J_FR_V1','manuel',t,t+interval '720 hours') returning entitlement_id into d;
 insert into seneve.hd_access_periods(enrollment_id,participant_id,mois,entitlement_id,debut,fin_exclue)
 values(e,p,2,d,t,t+interval '720 hours');
 if not seneve.hd_droit_a(e,t) then raise exception 'Échec accès administrateur'; end if;
 if seneve.hd_droit_a(e,t+interval '720 hours') then raise exception 'Échec expiration'; end if;
 if not seneve.hd_droit_a(e,t-interval '1000 hours') then raise exception 'Régression autorisation gratuite'; end if;
 insert into seneve.entitlements(participant_id,offre_id,origine,debut,fin)
 values(p2,'HABITUDES_DEFIS_ADMIN_30J_FR_V1','manuel',t,t+interval '720 hours') returning entitlement_id into d2;
 insert into seneve.enrollments(participant_id,programme_id,version,langue,date_debut,date_fin_prevue,etat,entitlement_id)
 values(p2,'HABITUDES_DEFIS_30J_FR_V1',1,'fr',current_date-60,current_date+29,'active',d2) returning enrollment_id into e2;
 begin
   insert into seneve.hd_access_periods(enrollment_id,participant_id,mois,entitlement_id,debut,fin_exclue)
   values(e2,p2,2,d2,t,t+interval '720 hours');
   raise exception 'Échec: droit accepté sans rôle';
 exception when check_violation then
   if sqlerrm<>'Accès administratif offert invalide.' then raise; end if;
 end;
 if seneve.hd_droit_a(e2,t) then raise exception 'Échec: tiers autorisé'; end if;
 delete from seneve.staff_roles where auth_user_id=u and role='administrateur';
 if seneve.hd_droit_a(e,t) then raise exception 'Échec: ancien administrateur autorisé'; end if;
end $test$;
rollback;
select 'administrateur autorisé, expiration exacte, gratuit préservé, non-admin et ancien admin refusés; données de test annulées' as resultat;
