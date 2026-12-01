-- Données fictives seulement, aucun message envoyé ; tout est annulé.
begin;
do $test$
declare
 ua uuid:=gen_random_uuid(); ub uuid:=gen_random_uuid(); uc uuid:=gen_random_uuid();
 pa uuid:=gen_random_uuid(); pb uuid:=gen_random_uuid(); admin uuid; r jsonb;
 email_a text:='recette-'||ua::text||'@example.invalid';
 email_b text:='recette-'||ub::text||'@example.invalid';
 n integer;
begin
 insert into auth.users(id,email,phone,email_confirmed_at,phone_confirmed_at)
 values(ua,email_a,'19995550111',now(),now()),(ub,null,'19995550112',null,now()),(uc,email_b,'19995550113',null,now());
 insert into seneve.participants(participant_id,auth_user_id,prenom) values(pa,ua,'RECETTE_FICTIVE_A'),(pb,ub,'RECETTE_FICTIVE_B');
 insert into auth.identities(user_id,provider_id,provider,identity_data)
 values(ua,ua::text,'phone',jsonb_build_object('sub',ua,'phone','19995550111')),
       (ua,ua::text,'email',jsonb_build_object('sub',ua,'email',email_a));
 insert into seneve.channel_links(participant_id,canal,identite_canal,etat,preuve,verifiee_le)
 values(pa,'whatsapp','+19995550111','verifiee','recette',now());
 insert into seneve.consents(participant_id,canal,finalite,etat,version_texte,preuve)
 values(pa,'whatsapp','rappels','accorde','test','recette');
 perform set_config('request.jwt.claim.sub',ub::text,true);
 begin perform seneve.retirer_numero_whatsapp('+19995550112');raise exception 'Numéro unique retiré';exception when invalid_parameter_value then null;end;
 perform set_config('request.jwt.claim.sub',uc::text,true);
 begin perform seneve.retirer_numero_whatsapp('+19995550113');raise exception 'E-mail non vérifié accepté';exception when invalid_parameter_value then null;end;
 perform set_config('request.jwt.claim.sub',ua::text,true);
 begin perform seneve.retirer_numero_whatsapp('+19995550112');raise exception 'Autre numéro accepté';exception when invalid_parameter_value then null;end;
 begin perform seneve.staff_rechercher_compte('+19995550112');raise exception 'Recherche autorisée au participant';exception when insufficient_privilege then null;end;
 begin perform seneve.staff_supprimer_compte_identite(ub,'+19995550112');raise exception 'Suppression autorisée au participant';exception when insufficient_privilege then null;end;
 r:=seneve.retirer_numero_whatsapp('+1 999 555 0111');
 if r->>'retire'<>'true' or exists(select 1 from auth.users where id=ua and phone is not null)
 or exists(select 1 from auth.identities where user_id=ua and provider='phone')
 or not exists(select 1 from auth.identities where user_id=ua and provider='email')
 or not exists(select 1 from seneve.participants where participant_id=pa and auth_user_id=ua)
 or exists(select 1 from seneve.channel_links where participant_id=pa and etat='verifiee')
 or not exists(select 1 from seneve.consents where participant_id=pa and canal='whatsapp' and etat='retire')
 then raise exception 'Retrait incomplet ou compte perdu';end if;
 r:=seneve.retirer_numero_whatsapp('+19995550111'); -- répétition sans doublon
 if (select count(*) from seneve.consents where participant_id=pa and etat='retire')<>1 then raise exception 'Retrait doublonné';end if;
 -- Changement vérifié : ne pas conserver l'ancien canal ni déplacer le consentement.
 insert into seneve.channel_links(participant_id,canal,identite_canal,etat,preuve,verifiee_le)
 values(pb,'whatsapp','+19995550112','verifiee','recette',now());
 update auth.users set phone='19995550114' where id=ub;
 if exists(select 1 from seneve.channel_links where participant_id=pb and etat='verifiee') then raise exception 'Ancien canal conservé';end if;
 select auth_user_id into admin from seneve.staff_roles where role='administrateur' limit 1;
 if admin is null then raise exception 'Administrateur de recette absent';end if;
 perform set_config('request.jwt.claim.sub',admin::text,true);
 select count(*) into n from seneve.staff_rechercher_compte('+1 999 555 0114') where user_id=ub;
 if n<>1 then raise exception 'Recherche téléphone incorrecte';end if;
 begin perform seneve.staff_supprimer_compte_identite(ub,'+19995550112');raise exception 'Ancienne confirmation acceptée';exception when invalid_parameter_value then null;end;
 r:=seneve.staff_supprimer_compte_identite(ub,'+19995550114');
 if r->>'supprime'<>'true' or r->>'email_prevu'<>'false'
 or exists(select 1 from auth.users where id=ub)
 or exists(select 1 from seneve.jobs where cle_logique='compte_supprime:'||ub::text)
 then raise exception 'Suppression téléphone incorrecte';end if;
 r:=seneve.staff_supprimer_compte(email_a,email_a);
 if r->>'supprime'<>'true' or r->>'email_prevu'<>'true' then raise exception 'Régression suppression e-mail';end if;
 if has_function_privilege('anon','seneve.retirer_numero_whatsapp(text)','execute')
 or has_function_privilege('anon','seneve.staff_rechercher_compte(text)','execute') then raise exception 'Droit anonyme excessif';end if;
end $test$;
rollback;
select 'OK : retrait, e-mail requis, changement, autorisations, recherche et suppression téléphone/e-mail ; rollback intégral' resultat;
