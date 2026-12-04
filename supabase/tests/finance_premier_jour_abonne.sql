-- Recette transactionnelle : uniquement seneve-test, BEGIN et ROLLBACK chez l'appelant.
set local session_replication_role=replica;
create temp table finance_j1 as
select gen_random_uuid() u,gen_random_uuid() p,gen_random_uuid() ev,gen_random_uuid() d,
       gen_random_uuid() u2,gen_random_uuid() p2,gen_random_uuid() ev2,gen_random_uuid() d2,
       gen_random_uuid() loan;
insert into auth.users(id) select u from finance_j1 union all select u2 from finance_j1;
insert into seneve.participants(participant_id,auth_user_id,prenom,langue)
select p,u,'Recette J1','fr' from finance_j1 union all select p2,u2,'Recette J1 EN','en' from finance_j1;
insert into seneve.payment_events(payment_event_id,fournisseur,id_evenement,type_evenement,signature_verifiee,participant_id,offre_id,brut,statut_traitement,controle)
select ev,'recette',ev::text,'successful.sale',true,p,'ABONNEMENT_ACCOMP_AN_FR','{}'::jsonb,'acces_ouvert','ok' from finance_j1
union all select ev2,'recette',ev2::text,'successful.sale',true,p2,'ABONNEMENT_ACCOMP_AN_EN','{}'::jsonb,'acces_ouvert','ok' from finance_j1;
insert into seneve.entitlements(entitlement_id,participant_id,offre_id,origine,etat,payment_event_id,debut,fin)
select d,p,'ABONNEMENT_ACCOMP_AN_FR','achat','actif',ev,now()-interval '1 hour',now()+interval '365 days' from finance_j1
union all select d2,p2,'ABONNEMENT_ACCOMP_AN_EN','achat','actif',ev2,now()+interval '1 day',now()+interval '365 days' from finance_j1;
insert into seneve.abonnements(participant_id,offre_id,formule,periode,payment_event_id,entitlement_id,debut,fin)
select p,'ABONNEMENT_ACCOMP_AN_FR','accompagnement','an',ev,d,now()-interval '1 hour',now()+interval '365 days' from finance_j1
union all select p2,'ABONNEMENT_ACCOMP_AN_EN','accompagnement','an',ev2,d2,now()+interval '1 day',now()+interval '365 days' from finance_j1;
grant select on finance_j1 to authenticated;
do $$begin execute format('grant usage on schema %I to authenticated',(select nspname from pg_namespace where oid=pg_my_temp_schema()));end$$;
create temp table finance_dossier_test (e uuid);
grant select,insert on finance_dossier_test to authenticated;
set local session_replication_role=origin;
set local role authenticated;
select set_config('request.jwt.claim.sub',(select u from finance_j1)::text,true);
do $test$
declare e uuid; result jsonb; l uuid:=(select loan from finance_j1);
begin
 if exists(select 1 from seneve.enrollments where participant_id=(select p from finance_j1)) then raise exception 'Fixture parcours non vide'; end if;
 result:=seneve.hd_finance_tracker_get(null);
 e:=(result->>'enrollment_id')::uuid;
 if e is null then raise exception 'Finance ne s ouvre pas avant Habitudes: %',result; end if;
 insert into finance_dossier_test values(e);
 if (seneve.hd_finance_receivables_get(null)->>'enrollment_id')::uuid is distinct from e then raise exception 'Dossier duplique'; end if;
 result:=seneve.hd_finance_business_charges_get(null,current_date,'USD');
 if result is null then raise exception 'Charges indisponibles'; end if;
 if exists(select 1 from seneve.enrollments where enrollment_id=e) then raise exception 'Dossier Finance visible dans les parcours'; end if;
 if seneve.hd_has_current_right(e) then raise exception 'Droit HD cree';end if;
 perform seneve.hd_finance_receivable_add(e,l,'Facture de test',100,'USD',current_date,null);
 if not (seneve.hd_finance_receivables_get(null)->'loans' @> jsonb_build_array(jsonb_build_object('loan_id',l))) then raise exception 'Finance donnee perdue'; end if;
end
$test$;
select set_config('request.jwt.claim.sub',(select u2 from finance_j1)::text,true);
do $test$
begin
 if seneve.hd_finance_tracker_get(null) is not null then raise exception 'Abonnement futur ouvert'; end if;
 begin
  perform seneve.hd_finance_receivables_get((select e from finance_dossier_test));
  raise exception 'Dossier autre compte ouvert';
 exception when insufficient_privilege then null;end;
end
$test$;
reset role;
do $test$
declare e uuid:=(select finance_dossier_test.e from finance_dossier_test);
begin
 if (select count(*) from seneve.enrollments where participant_id=(select p from finance_j1) and programme_id='FINANCE_DOSSIER_FR')<>1 then raise exception 'Plusieurs dossiers'; end if;
 if exists(select 1 from seneve.hd_access_periods where enrollment_id=e) or exists(select 1 from seneve.communications where enrollment_id=e) then
  raise exception 'Periode Habitudes ou message cree'; end if;
 if exists(select 1 from seneve.enrollments where participant_id=(select p2 from finance_j1)) then raise exception 'Dossier anticipe';end if;
end
$test$;
do $test$
declare l record; e uuid:=gen_random_uuid(); hdright uuid:=gen_random_uuid(); offre_gratuite text; dossier uuid:=(select f.e from finance_dossier_test f);
begin
 select h.* into strict l from seneve.hd_programme_links h where h.actif and h.module_id='HABITUDES_DEFIS' and h.langue='fr' limit 1;
 insert into seneve.enrollments(enrollment_id,participant_id,programme_id,version,langue,date_debut,etat)
 select e,p,l.programme_id,l.version,l.langue,current_date,'active' from finance_j1;
 select o.offre_id into strict offre_gratuite from seneve.offers o where o.actif and o.programme_id=l.programme_id and o.langue=l.langue and seneve.hd_offre_acceptee(o.offre_id,l.programme_id,l.version,l.langue,1) limit 1;
 insert into seneve.entitlements(entitlement_id,participant_id,offre_id,origine,etat,debut,fin)
 select hdright,p,offre_gratuite,'gratuit','actif',now(),now()+interval '30 days' from finance_j1;
 insert into seneve.hd_access_periods(enrollment_id,participant_id,mois,entitlement_id,debut,fin_exclue,cycle)
 select e,p,1,hdright,now(),now()+interval '30 days',1 from finance_j1;
 perform set_config('request.jwt.claim.sub',(select u from finance_j1)::text,true);
 if seneve_private.hd_finance_enrollment(e) is distinct from dossier then raise exception 'Dossier Finance perdu apres activation HD';end if;
end
$test$;
update seneve.abonnements set debut=now()-interval '1 hour' where entitlement_id=(select d2 from finance_j1);
set local role authenticated;
do $test$
declare result jsonb;
begin
 result:=seneve.hd_finance_receivables_get(null);
 if (result->>'enrollment_id') is null then raise exception 'Pret premier acces EN refuse';end if;
end
$test$;
reset role;
set local session_replication_role=replica;
update seneve.enrollments set etat='terminee' where participant_id=(select p from finance_j1) and etat='active';
update seneve.payment_events set statut_traitement='revoque' where payment_event_id=(select ev from finance_j1);
set local role authenticated;
select set_config('request.jwt.claim.sub',(select u from finance_j1)::text,true);
do $test$begin
 if seneve.hd_finance_tracker_get(null) is not null then raise exception 'Finance revoquee ouverte';end if;
end$test$;
reset role;
select 'OK: Finance jour 1 FR/EN, compteurs, charges et creances, sans ouvrir HD ni envoyer de message; acces anticipe, intercompte et revoque refuses' as resultat;
