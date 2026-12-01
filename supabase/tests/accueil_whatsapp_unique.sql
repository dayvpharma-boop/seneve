begin;
do $test$
declare uid uuid:=gen_random_uuid(); autre uuid:=gen_random_uuid(); mail uuid:=gen_random_uuid(); j uuid; r record; n integer; t text;
begin
 update seneve_private.accueil_whatsapp_config set actif=true,video_fr=null,video_en=null;
 insert into auth.users(id,phone,created_at,raw_user_meta_data)values(uid,'19995550201',now(),'{"langue":"fr","accueil_whatsapp":"compte_v1"}');
 if exists(select 1 from seneve.jobs where cle_logique='bienvenue_whatsapp:'||uid::text)then raise exception 'Accueil avant confirmation';end if;
 insert into seneve.audit_events(acteur,action,objet,resultat,details)values('recette','code_connexion_whatsapp',encode(sha256(convert_to('+19995550201','UTF8')),'hex'),'remis','{}');
 update auth.users set phone_confirmed_at=now()where id=uid;
 select job_id into j from seneve.jobs where cle_logique='bienvenue_whatsapp:'||uid::text;
 if j is null then raise exception 'Accueil absent';end if;
 insert into seneve.participants(auth_user_id,prenom) values(uid,'RECETTE_ACCUEIL');
 if exists(select 1 from seneve.jobs where cle_logique='bienvenue:'||uid::text)then raise exception 'Accueil e-mail doublonné';end if;
 update auth.users set last_sign_in_at=now(),phone_confirmed_at=now()where id=uid;
 if(select count(*)from seneve.jobs where cle_logique='bienvenue_whatsapp:'||uid::text)<>1 then raise exception 'Accueil doublonné';end if;
 -- Ne réclamer que les fixtures ; aucun traitement réel n'est lancé.
 update seneve.jobs set etat='en_traitement',reserve_le=now()where job_id=j;
 select * into r from seneve.prepare_welcome_whatsapp(j);
 if r.telephone<>'+19995550201' or r.texte not like 'Bienvenue dans SÉNEVÉ%' or r.texte not like '%#email-achats%'
 or r.texte ilike '%chariow%' or r.texte like '%Tutoriel%' or r.texte like '%[lien%' then raise exception 'Message français incorrect';end if;
 select count(*)into n from seneve.prepare_welcome_whatsapp(j);if n<>0 then raise exception 'Double envoi autorisé';end if;
 perform seneve.finish_welcome_whatsapp(j,'wamid.RECETTE');
 if(select etat from seneve.jobs where job_id=j)<>'terminee'then raise exception 'Accusé non enregistré';end if;
 update seneve_private.accueil_whatsapp_config set video_en='https://example.invalid/en',video_fr='https://example.invalid/fr';
 t:=seneve_private.texte_accueil_whatsapp('en');
 if t not like 'Welcome to SÉNEVÉ%' or t not like '%lang=en#email-achats%' or t not like '%https://example.invalid/fr%' or t not like '%https://example.invalid/en%' then raise exception 'Message anglais/vidéos incorrect';end if;
 -- Aucun accueil sur un compte e-mail auquel on ajoute le téléphone.
 insert into auth.users(id,phone,email,created_at,raw_user_meta_data)values(mail,'19995550202','recette-'||mail::text||'@example.invalid',now(),'{"accueil_whatsapp":"compte_v1"}');
 update auth.users set phone_confirmed_at=now()where id=mail;
 if exists(select 1 from seneve.jobs where cle_logique='bienvenue_whatsapp:'||mail::text)then raise exception 'Accueil envoyé à un compte e-mail';end if;
 -- Pas d'accueil sans preuve d'une conversation ouverte.
 insert into auth.users(id,phone,phone_confirmed_at,created_at,raw_user_meta_data)values(autre,'19995550203',now(),now(),'{"accueil_whatsapp":"compte_v1"}');
 if exists(select 1 from seneve.jobs where cle_logique='bienvenue_whatsapp:'||autre::text)then raise exception 'Conversation non vérifiée';end if;
 -- Retrait/changement du numéro avant l'envoi annule le message.
 update seneve.jobs set etat='en_traitement',charge=charge-'envoi_commence_le'where job_id=j;
 update auth.users set phone='19995550204' where id=uid;
 select count(*)into n from seneve.prepare_welcome_whatsapp(j);
 if n<>0 or(select etat from seneve.jobs where job_id=j)<>'annulee'then raise exception 'Ancien numéro accepté';end if;
 update seneve_private.accueil_whatsapp_config set actif=false;
 select count(*)into n from seneve.claim_welcome_whatsapp();if n<>0 then raise exception 'Envoi malgré désactivation';end if;
 if has_function_privilege('authenticated','seneve.claim_welcome_whatsapp(integer)','execute') or has_function_privilege('anon','seneve.prepare_welcome_whatsapp(uuid)','execute') or has_table_privilege('authenticated','seneve_private.accueil_whatsapp_config','select') then raise exception 'Privilèges trop larges';end if;
end $test$;
rollback;
select 'OK : confirmation, unicité, FR/EN, vidéos facultatives, identité, conversation, arrêt et confidentialité' resultat;
