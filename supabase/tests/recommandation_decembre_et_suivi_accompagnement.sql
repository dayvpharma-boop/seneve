-- Stage only; run in a transaction that is rolled back.
set local session_replication_role=replica;
create temp table suivi_avantages_test as
select gen_random_uuid() a,gen_random_uuid() coach,gen_random_uuid() client,gen_random_uuid() client2,gen_random_uuid() client3,
gen_random_uuid() p1,gen_random_uuid() p2,gen_random_uuid() p3,
gen_random_uuid() ev1,gen_random_uuid() ev2,gen_random_uuid() d1,gen_random_uuid() d2,
gen_random_uuid() r1,gen_random_uuid() r2,gen_random_uuid() r3,gen_random_uuid() r4;
insert into auth.users(id) select a from suivi_avantages_test union all select coach from suivi_avantages_test union all select client from suivi_avantages_test union all select client2 from suivi_avantages_test union all select client3 from suivi_avantages_test;
insert into seneve.staff_roles(auth_user_id,role)
select a,'administrateur' from suivi_avantages_test union all select coach,'accompagnateur' from suivi_avantages_test;
insert into seneve.participants(participant_id,auth_user_id,prenom)
select p1,client,'Recette 1' from suivi_avantages_test union all select p2,client2,'Recette 2' from suivi_avantages_test union all select p3,client3,'Recette 3' from suivi_avantages_test;
insert into seneve.payment_events(payment_event_id,fournisseur,id_evenement,type_evenement,signature_verifiee,participant_id,offre_id,brut,statut_traitement,controle)
select ev1,'recette',ev1::text,'successful.sale',true,p1,'ABONNEMENT_ACCOMP_MOIS_FR','{}'::jsonb,'acces_ouvert','ok' from suivi_avantages_test
union all select ev2,'recette',ev2::text,'successful.sale',true,p2,'ABONNEMENT_PLUS_AN_EN','{}'::jsonb,'acces_ouvert','ok' from suivi_avantages_test;
insert into seneve.entitlements(entitlement_id,participant_id,offre_id,origine,etat,payment_event_id,debut,fin)
select d1,p1,'ABONNEMENT_ACCOMP_MOIS_FR','achat','actif',ev1,now()-interval '5 days',now()+interval '25 days' from suivi_avantages_test
union all select d2,p2,'ABONNEMENT_PLUS_AN_EN','achat','actif',ev2,now()-interval '5 days',now()+interval '360 days' from suivi_avantages_test;
insert into seneve.abonnements(participant_id,offre_id,formule,periode,payment_event_id,entitlement_id,debut,fin)
select p1,'ABONNEMENT_ACCOMP_MOIS_FR','accompagnement','mois',ev1,d1,now()-interval '5 days',now()+interval '25 days' from suivi_avantages_test
union all select p2,'ABONNEMENT_PLUS_AN_EN','plus','an',ev2,d2,now()-interval '5 days',now()+interval '360 days' from suivi_avantages_test;
insert into seneve.help_requests(request_id,participant_id,motif,affecte_a,cree_le)
select r1,p1,'Mon suivi Accompagnement',coach,now()-interval '3 days' from suivi_avantages_test
union all select r2,p2,E'Subject : Yearly review\n\nMy request',null,now()-interval '1 day' from suivi_avantages_test
union all select r3,p3,E'Sujet : Bilan annuel\n\nMon message',null,now()-interval '1 day' from suivi_avantages_test
union all select r4,p1,'Avant le debut du forfait',null,now()-interval '8 days' from suivi_avantages_test;
insert into seneve.help_messages(request_id,auteur,texte,cree_le)
select r1,'participant','Relance du client',now()-interval '2 days' from suivi_avantages_test
union all select r1,'equipe','Réponse de recette',now()-interval '36 hours' from suivi_avantages_test;
grant select on suivi_avantages_test to authenticated;
do $$begin execute format('grant usage on schema %I to authenticated',(select nspname from pg_namespace where oid=pg_my_temp_schema()));end$$;
set local session_replication_role=origin;
set local role authenticated;
select set_config('request.jwt.claim.sub',(select a::text from suivi_avantages_test),true);
do $test$
declare fixture suivi_avantages_test%rowtype;
begin
 select * into fixture from suivi_avantages_test;
 if not exists(select 1 from seneve.staff_suivi_avantages_aide() s where s.request_id=fixture.r1 and s.echeance=now()-interval '48 hours' and s.premiere_reponse=now()-interval '36 hours' and not s.bilan_annuel) then raise exception 'Délai ou première réponse incorrecte';end if;
 if not exists(select 1 from seneve.staff_suivi_avantages_aide() s where s.request_id=fixture.r2 and s.echeance is null and s.bilan_annuel) then raise exception 'Bilan Plus annuel non classé';end if;
 if exists(select 1 from seneve.staff_suivi_avantages_aide() s where s.request_id in(fixture.r3,fixture.r4)) then raise exception 'Avantage attribué sans paiement valide à la date de demande';end if;
end
$test$;
select set_config('request.jwt.claim.sub',(select coach::text from suivi_avantages_test),true);
do $test$begin
 if not exists(select 1 from seneve.staff_suivi_avantages_aide() where request_id=(select r1 from suivi_avantages_test)) then raise exception 'Dossier confié masqué';end if;
 if exists(select 1 from seneve.staff_suivi_avantages_aide() where request_id=(select r2 from suivi_avantages_test)) then raise exception 'Dossier non confié exposé';end if;
end$test$;
select set_config('request.jwt.claim.sub',(select client::text from suivi_avantages_test),true);
do $test$begin
 begin
  perform seneve.staff_suivi_avantages_aide();
  raise exception 'Client autorisé à voir la file';
 exception when insufficient_privilege then null;end;
 if not exists(select 1 from jsonb_array_elements(seneve.hd_recommandations('fr')) f where f->>'id'='e3af6652-24a6-4594-bc36-797f035cdb31') then raise exception 'Sélection FR absente';end if;
 if not exists(select 1 from jsonb_array_elements(seneve.hd_recommandations('en')) e where e->>'id'='00b6c8e3-ee88-418b-8fc1-82cac90f80b6') then raise exception 'Sélection EN absente';end if;
end$test$;
reset role;
select 'OK: sélection FR/EN, première réponse et délai, bilan Plus annuel, vérification du paiement et accès équipe' as resultat;
