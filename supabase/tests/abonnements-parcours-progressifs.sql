begin;
create temporary table abo_test as select gen_random_uuid() u,gen_random_uuid() p,gen_random_uuid() e,gen_random_uuid() pay,gen_random_uuid() d,gen_random_uuid() a,'ABO_TEST_'||replace(gen_random_uuid()::text,'-','') pr;
insert into auth.users(id) select u from abo_test;
insert into seneve.participants(participant_id,auth_user_id,prenom) select p,u,'Essai abonnement' from abo_test;
insert into seneve.programmes(programme_id,nom,type_parcours,langue,duree_jours,messages_par_jour,quota_coach_jour)
select pr,'Essai abonnement','recette','fr',180,3,17 from abo_test;
insert into seneve.programme_versions(programme_id,version,etat) select pr,1,'archivee' from abo_test;
insert into seneve.hd_programme_links(programme_id,version,langue,module_id,module_version,actif) select pr,1,'fr','HABITUDES_DEFIS',1,true from abo_test;
insert into seneve.offers(offre_id,produit,type_offre,langue,programme_id,actif) select pr,'Essai','recette','fr',pr,true from abo_test;
insert into seneve.enrollments(enrollment_id,participant_id,programme_id,version,langue,date_debut,date_fin_prevue,etat)
select e,p,pr,1,'fr',current_date-1,current_date+179,'active' from abo_test;
insert into seneve.entitlements(participant_id,offre_id,origine,etat,debut,fin)
select p,pr,'gratuit','actif',now()-interval '1 day',now()+interval '29 days' from abo_test;
insert into seneve.hd_access_periods(enrollment_id,participant_id,mois,entitlement_id,debut,fin_exclue)
select t.e,t.p,1,d.entitlement_id,d.debut,d.fin from abo_test t join seneve.entitlements d on d.participant_id=t.p;
insert into seneve.programmes(programme_id,nom,type_parcours,langue,duree_jours,messages_par_jour) select pr||'_MAIN','Pilote 7 jours','recette','fr',7,3 from abo_test;
insert into seneve.programme_versions(programme_id,version,etat) select pr||'_MAIN',1,'archivee' from abo_test;
insert into seneve.enrollments(participant_id,programme_id,version,langue,date_debut,date_fin_prevue,etat)
select p,pr||'_MAIN',1,'fr',current_date,current_date+6,'active' from abo_test;
select set_config('request.jwt.claim.sub',(select u::text from abo_test),true);
do $$begin if not seneve_private.hd_coach_excluded((select e from abo_test)) then raise exception 'Gratuit accepte';end if;end$$;
insert into seneve.payment_events(payment_event_id,fournisseur,id_evenement,type_evenement,signature_verifiee,participant_id,offre_id,brut,statut_traitement,controle)
select pay,'recette',pay::text,'successful.sale',true,p,'ABONNEMENT_ACCOMP_AN_FR','{}','a_examiner','ok' from abo_test;
insert into seneve.entitlements(entitlement_id,participant_id,offre_id,origine,etat,payment_event_id,debut,fin)
select d,p,'ABONNEMENT_ACCOMP_AN_FR','achat','actif',pay,now()-interval '1 hour',now()+interval '365 days' from abo_test;
insert into seneve.abonnements(abonnement_id,participant_id,offre_id,formule,periode,payment_event_id,entitlement_id,debut,fin)
select a,p,'ABONNEMENT_ACCOMP_AN_FR','accompagnement','an',pay,d,now()-interval '1 hour',now()+interval '365 days' from abo_test;
insert into seneve.entitlements(participant_id,offre_id,origine,etat,debut,parent_entitlement_id)
select p,'ABONNEMENT_ACCOMP_AN_FR','abonnement','actif',now(),d from abo_test cross join generate_series(1,11);
update seneve.payment_events set statut_traitement='acces_ouvert' where payment_event_id in(select pay from abo_test);
do $$begin
 if seneve_private.hd_coach_excluded((select e from abo_test)) then raise exception 'Coach payant refuse';end if;
 if not seneve.livre_acces('LIVRE_AUDIO_FR') or not seneve.livre_acces('LIVRE_PDF_EN') then raise exception 'Livres refuses';end if;
 if (select count(*) from seneve.entitlements where parent_entitlement_id=(select d from abo_test) and offre_id like 'FORMATION_%')<>2 then raise exception 'Formations absentes';end if;
 perform seneve_private.synchroniser_avantages_abonnement((select a from abo_test));
 if (select count(*) from seneve.parcours_planifies where participant_id=(select p from abo_test) and etat='en_attente')<>2 then raise exception 'File formations incorrecte';end if;
 if exists(select 1 from seneve.enrollments where participant_id=(select p from abo_test) and programme_id like 'ACHETEUR_FORMATION%' and etat='active') then raise exception 'Demarrage simultane';end if;
 if (select count(*) from seneve.hd_access_periods where enrollment_id=(select e from abo_test))<>6 then raise exception 'Six mois HD absents';end if;
 perform seneve._ouvrir_mois_habitudes((select p from abo_test),(select d from abo_test));
 if (select fin from seneve.entitlements where entitlement_id=(select d from abo_test))<>(select fin from seneve.abonnements where abonnement_id=(select a from abo_test)) then raise exception 'Droit annuel ecrase';end if;
end$$;
-- Même si deux échéances sont dues, la file attend le parcours actif.
update seneve.parcours_planifies set date_debut=current_date where participant_id=(select p from abo_test);
select seneve.close_finished_enrollments();
do $$begin if exists(select 1 from seneve.enrollments where participant_id=(select p from abo_test) and programme_id like 'ACHETEUR_FORMATION%' and etat='active')then raise exception 'Le pilote ne bloque pas la file';end if;end$$;
update seneve.enrollments set etat='terminee' where programme_id=(select pr||'_MAIN' from abo_test);
select seneve.close_finished_enrollments();
do $$begin
 if (select count(*) from seneve.enrollments where participant_id=(select p from abo_test) and programme_id like 'ACHETEUR_FORMATION%' and etat='active')<>1 then raise exception 'Plusieurs formations demarrees';end if;
 if not exists(select 1 from seneve.enrollments where participant_id=(select p from abo_test) and programme_id='ACHETEUR_FORMATION30_30J_FR_V1' and etat='active')then raise exception 'Ordre 30 puis 90 inverse';end if;
end$$;
update seneve.enrollments set etat='terminee' where participant_id=(select p from abo_test) and programme_id='ACHETEUR_FORMATION30_30J_FR_V1';
select seneve.close_finished_enrollments();
do $$begin
 if not exists(select 1 from seneve.enrollments where participant_id=(select p from abo_test) and programme_id='ACHETEUR_FORMATION90_90J_FR_V1' and etat='active')then raise exception 'Formation90 ne demarre pas apres30';end if;
 if not seneve.hd_droit_a((select e from abo_test),now()+interval '61 days')then raise exception 'Mois HD enfant refuse';end if;
end$$;
do $$begin execute format('grant usage on schema %I to authenticated',(select nspname from pg_namespace where oid=pg_my_temp_schema()));end$$;
grant select on abo_test to authenticated;
set local role authenticated;
do $$begin
 if (select count(*) from seneve.enrollments where programme_id like 'ACHETEUR_FORMATION%')<>2 then raise exception 'RLS formations refusees';end if;
 if not(seneve.coach_eligible_enrollments() @> jsonb_build_array((select e from abo_test)))then raise exception 'Coach catalogue absent';end if;
end$$;
reset role;
update seneve.abonnements set fin=now() where abonnement_id in(select a from abo_test);
set local role authenticated;
do $$begin
 if exists(select 1 from seneve.enrollments where programme_id like 'ACHETEUR_FORMATION%')then raise exception 'RLS formations expirees ouvertes';end if;
 if seneve.livre_acces('LIVRE_AUDIO_FR') then raise exception 'Livre expire ouvert';end if;
end$$;
reset role;
update seneve.abonnements set fin=now()+interval '365 days' where abonnement_id in(select a from abo_test);
update seneve.payment_events set statut_traitement='revoque' where payment_event_id in(select pay from abo_test);
do $$begin
 if not seneve_private.hd_coach_excluded((select e from abo_test)) then raise exception 'Coach revoque ouvert';end if;
 if seneve.livre_acces('LIVRE_AUDIO_FR') then raise exception 'Livre revoque ouvert';end if;
 if seneve.hd_droit_a((select e from abo_test),now()+interval '61 days') then raise exception 'Mois annuel revoque ouvert';end if;
end$$;
select 'abonnement: coach, livres, formations, dates annuelles, idempotence, expiration et révocation OK' resultat;
rollback;
