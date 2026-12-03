-- Recette en base de test uniquement. Envelopper avec BEGIN/ROLLBACK et installer la fonction candidate dans la même transaction.
create temporary table recette_plus as
select gen_random_uuid() u,gen_random_uuid() p,gen_random_uuid() pay,gen_random_uuid() d,gen_random_uuid() a, x.*
from (values
 ('plus mensuel FR','ABONNEMENT_PLUS_MOIS_FR','plus','mois','fr',false,1),
 ('plus mensuel EN','ABONNEMENT_PLUS_MOIS_EN','plus','mois','en',false,1),
 ('plus mensuel FR avant bascule','ABONNEMENT_PLUS_MOIS_FR','plus','mois','fr',true,2),
 ('plus annuel FR','ABONNEMENT_PLUS_AN_FR','plus','an','fr',false,2),
 ('accompagnement mensuel EN','ABONNEMENT_ACCOMP_MOIS_EN','accompagnement','mois','en',false,2)
) x(cas,offre,formule,periode,langue,ancien,nombre_attendu);
insert into auth.users(id) select u from recette_plus;
insert into seneve.participants(participant_id,auth_user_id,prenom,langue)
select p,u,'Recette Plus mensuel',langue from recette_plus;
insert into seneve.payment_events(payment_event_id,fournisseur,id_evenement,type_evenement,signature_verifiee,participant_id,offre_id,brut,statut_traitement,controle,date_paiement)
select pay,'recette',pay::text,'successful.sale',true,p,offre,'{}','a_examiner','ok',
 case when ancien then timestamptz '2026-12-03 22:09:59+00' else timestamptz '2026-12-03 22:10:00+00' end from recette_plus;
insert into seneve.entitlements(entitlement_id,participant_id,offre_id,origine,etat,payment_event_id,debut,fin)
select d,p,offre,'achat','actif',pay,now()-interval '1 hour',now()+case when periode='an' then interval '365 days' else interval '30 days' end from recette_plus;
insert into seneve.abonnements(abonnement_id,participant_id,offre_id,formule,periode,payment_event_id,entitlement_id,debut,fin)
select a,p,offre,formule,periode,pay,d,now()-interval '1 hour',now()+case when periode='an' then interval '365 days' else interval '30 days' end from recette_plus;
update seneve.payment_events set statut_traitement='acces_ouvert' where payment_event_id in(select pay from recette_plus);
do $$declare r record; begin
for r in select * from recette_plus loop
 perform seneve_private.synchroniser_avantages_abonnement(r.a);
 perform seneve_private.synchroniser_avantages_abonnement(r.a);
 if (select count(*) from seneve.entitlements d where d.parent_entitlement_id=r.d and d.offre_id like 'FORMATION_%')<>r.nombre_attendu then
  raise exception 'Nombre de formations incorrect : %',r.cas;
 end if;
 if not exists(select 1 from seneve.entitlements d where d.parent_entitlement_id=r.d and lower(d.offre_id)='formation_30j_'||r.langue) then
  raise exception '30 jours absent : %',r.cas;
 end if;
 if (exists(select 1 from seneve.entitlements d where d.parent_entitlement_id=r.d and lower(d.offre_id)='formation_90j_'||r.langue))<>(r.nombre_attendu=2) then
  raise exception '90 jours inattendu ou absent : %',r.cas;
 end if;
end loop; end$$;
select cas,nombre_attendu from recette_plus order by cas;
