-- Comptes fictifs seulement. Aucun appel au fournisseur ; transaction annulée.
begin;
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
 d uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); admin uuid; j uuid; k uuid;
 r record; n integer; v_email text:='recette-'||gen_random_uuid()::text||'@example.invalid';
begin
 update seneve_private.suppression_whatsapp_config set actif=true;
 update seneve_private.accueil_whatsapp_config set actif=false;
 select auth_user_id into admin from seneve.staff_roles where role='administrateur' limit 1;
 if admin is null then raise exception 'Administrateur de recette absent';end if;
 perform set_config('request.jwt.claim.sub',admin::text,true);
 insert into auth.users(id,phone,phone_confirmed_at,created_at,raw_user_meta_data)
 values(a,'19995550301',now(),now()-interval '1 hour','{"langue":"fr"}'),
 (b,'19995550302',now(),now()-interval '1 hour','{"langue":"en"}'),
 (c,'19995550303',now(),now()-interval '2 days','{}'),
 (d,'19995550304',null,now()-interval '1 hour','{}'),
 (e,'19995550305',now(),now()-interval '1 hour','{}');
 insert into seneve.audit_events(acteur,action,objet,resultat,details)
 select 'recette','code_connexion_whatsapp',encode(sha256(convert_to('+'||p,'UTF8')),'hex'),'remis','{}'
 from unnest(array['19995550301','19995550302','19995550304','19995550305']) p;
 if exists(select 1 from seneve.jobs where cle_logique='compte_supprime_whatsapp:'||a::text) then raise exception 'Message avant suppression';end if;
 -- Une suppression annulée ne doit laisser aucune tâche.
 begin
  perform seneve.staff_supprimer_compte_identite(a,'+19995550301');
  raise exception using errcode='P1234',message='rollback de recette';
 exception when sqlstate 'P1234' then null;
 end;
 if not exists(select 1 from auth.users where id=a)
 or exists(select 1 from seneve.jobs where cle_logique='compte_supprime_whatsapp:'||a::text) then raise exception 'Notification malgré rollback';end if;
 perform seneve.staff_supprimer_compte_identite(a,'+19995550301');
 select job_id into j from seneve.jobs where cle_logique='compte_supprime_whatsapp:'||a::text;
 if j is null or exists(select 1 from auth.users where id=a) then raise exception 'Suppression ou notification absente';end if;
 if (select charge::text from seneve.jobs where job_id=j) like '%19995550301%' then raise exception 'Numéro exposé dans jobs';end if;
 select count(*) into n from seneve.claim_welcome_whatsapp() where job_id=j;
 if n<>1 then raise exception 'Réservation absente';end if;
 select * into r from seneve.prepare_welcome_whatsapp(j);
 if r.telephone is distinct from '+19995550301' or r.texte is distinct from 'Ton compte SÉNEVÉ a bien été supprimé. Tu ne peux plus te connecter avec ce compte.' then raise exception 'Confirmation FR incorrecte';end if;
 if exists(select 1 from seneve_private.suppression_whatsapp_destinations where job_id=j) then raise exception 'Contact conservé après préparation';end if;
 select count(*) into n from seneve.prepare_welcome_whatsapp(j);
 if n<>0 then raise exception 'Double tentative autorisée';end if;
 perform seneve.finish_welcome_whatsapp(j,'wamid.RECETTE_SUPPRESSION');
 if (select etat from seneve.jobs where job_id=j)<>'terminee'
 or (select charge from seneve.jobs where job_id=j) ? 'auth_user_id' then raise exception 'Clôture incorrecte';end if;
 perform seneve.staff_supprimer_compte_identite(b,'+19995550302');
 select job_id into j from seneve.jobs where cle_logique='compte_supprime_whatsapp:'||b::text;
 update seneve.jobs set etat='en_traitement',reserve_le=now() where job_id=j;
 select * into r from seneve.prepare_welcome_whatsapp(j);
 if r.texte is distinct from 'Your SÉNEVÉ account has been deleted. You can no longer sign in with this account.' then raise exception 'Confirmation EN incorrecte';end if;
 perform seneve.finish_welcome_whatsapp(j,null);
 if (select etat from seneve.jobs where job_id=j)<>'a_examiner' then raise exception 'Erreur non isolée';end if;
 select count(*) into n from seneve.claim_welcome_whatsapp() where job_id=j;
 if n<>0 then raise exception 'Reprise automatique incertaine';end if;
 -- E-mail existant : l'ancien canal reste le seul choisi.
 update auth.users set email=v_email, email_confirmed_at=now() where id=e;
 perform seneve.staff_supprimer_compte_identite(e,'+19995550305');
 if exists(select 1 from seneve.jobs where cle_logique='compte_supprime_whatsapp:'||e::text)
 or not exists(select 1 from seneve.jobs where cle_logique='compte_supprime:'||e::text) then raise exception 'Régression e-mail ou double canal';end if;
 perform seneve.staff_supprimer_compte_identite(c,'+19995550303');
 select job_id into j from seneve.jobs where cle_logique='compte_supprime_whatsapp:'||c::text;
 if (select etat from seneve.jobs where job_id=j) is distinct from 'annulee'
 or exists(select 1 from seneve_private.suppression_whatsapp_destinations where job_id=j) then raise exception 'Envoi hors fenêtre';end if;
 perform seneve.staff_supprimer_compte_identite(d,'+19995550304');
 if exists(select 1 from seneve.jobs where cle_logique='compte_supprime_whatsapp:'||d::text) then raise exception 'Numéro non confirmé accepté';end if;
 -- Réinscription avant envoi : ne pas annoncer la suppression au nouveau compte.
 d:=gen_random_uuid();
 insert into auth.users(id,phone,phone_confirmed_at,created_at) values(d,'19995550308',now(),now()-interval '1 hour');
 insert into seneve.audit_events(acteur,action,objet,resultat,details) values('recette','code_connexion_whatsapp',encode(sha256(convert_to('+19995550308','UTF8')),'hex'),'remis','{}');
 perform seneve.staff_supprimer_compte_identite(d,'+19995550308');
 select job_id into j from seneve.jobs where cle_logique='compte_supprime_whatsapp:'||d::text;
 insert into auth.users(id,phone,phone_confirmed_at) values(gen_random_uuid(),'19995550308',now());
 update seneve.jobs set etat='en_traitement' where job_id=j;
 select count(*) into n from seneve.prepare_welcome_whatsapp(j);
 if n<>0 or (select etat from seneve.jobs where job_id=j)<>'annulee' then raise exception 'Réinscription non protégée';end if;
 -- Expiration : effacement automatique du numéro avant toute réservation.
 e:=gen_random_uuid();
 insert into auth.users(id,phone,phone_confirmed_at,created_at) values(e,'19995550309',now(),now()-interval '1 hour');
 insert into seneve.audit_events(acteur,action,objet,resultat,details) values('recette','code_connexion_whatsapp',encode(sha256(convert_to('+19995550309','UTF8')),'hex'),'remis','{}');
 perform seneve.staff_supprimer_compte_identite(e,'+19995550309');
 select job_id into k from seneve.jobs where cle_logique='compte_supprime_whatsapp:'||e::text;
 update seneve_private.suppression_whatsapp_destinations set expire_le=now()-interval '1 second' where job_id=k;
 perform seneve.claim_welcome_whatsapp();
 if exists(select 1 from seneve_private.suppression_whatsapp_destinations where job_id=k)
 or (select etat from seneve.jobs where job_id=k)<>'annulee' then raise exception 'Destination expirée conservée';end if;
 if has_table_privilege('authenticated','seneve_private.suppression_whatsapp_destinations','select')
 or has_function_privilege('anon','seneve.prepare_welcome_whatsapp(uuid)','execute')
 or has_function_privilege('authenticated','seneve.claim_welcome_whatsapp(integer)','execute') then raise exception 'Privilèges excessifs';end if;
 update seneve_private.suppression_whatsapp_config set actif=false;
end $test$;
rollback;
select 'OK : suppression réelle, rollback, FR/EN, unicité, fenêtre, e-mail, réinscription, expiration et confidentialité' resultat;
