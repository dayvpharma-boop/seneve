-- Désactiver les nouveaux départs puis restaurer les trois RPC du worker.
update seneve_private.suppression_whatsapp_config set actif=false where id;
drop trigger if exists confirmation_suppression_whatsapp on auth.users;
CREATE OR REPLACE FUNCTION seneve.claim_welcome_whatsapp(p_limite integer DEFAULT 10)
 RETURNS TABLE(job_id uuid)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not (select actif from seneve_private.accueil_whatsapp_config where id) then return;end if;
 -- Pas de reprise automatique des envois incertains : priorité à l'absence de doublons.
 return query update seneve.jobs j set etat='en_traitement',reserve_le=now(),tentatives=j.tentatives+1
 where j.job_id in(select x.job_id from seneve.jobs x where x.type='bienvenue_whatsapp'
 and x.etat='en_attente' and x.echeance<=now() order by x.cree_le
 limit greatest(1,least(p_limite,50)) for update skip locked) returning j.job_id;
end $function$

CREATE OR REPLACE FUNCTION seneve.finish_welcome_whatsapp(p_job_id uuid, p_message_id text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 update seneve.jobs set etat=case when nullif(p_message_id,'') is not null then 'terminee' else 'a_examiner' end,
 charge=charge||case when nullif(p_message_id,'') is not null then jsonb_build_object('accepte_le',now(),'message_id',left(p_message_id,500)) else '{}'::jsonb end,
 erreur=case when nullif(p_message_id,'') is null then 'Envoi incertain : vérifier avant toute reprise manuelle' else null end
 where job_id=p_job_id and type='bienvenue_whatsapp' and etat='en_traitement' and charge ? 'envoi_commence_le';
end $function$

CREATE OR REPLACE FUNCTION seneve.prepare_welcome_whatsapp(p_job_id uuid)
 RETURNS TABLE(job_id uuid, telephone text, texte text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j seneve.jobs; u auth.users; h text;
begin
 select * into j from seneve.jobs where jobs.job_id=p_job_id and type='bienvenue_whatsapp' for update;
 if not found or j.etat<>'en_traitement' or j.charge ? 'envoi_commence_le' then return;end if;
 select * into u from auth.users where id=(j.charge->>'auth_user_id')::uuid and deleted_at is null;
 h:=encode(sha256(convert_to('+'||ltrim(u.phone,'+'),'UTF8')),'hex');
 if not found or not (select actif from seneve_private.accueil_whatsapp_config where id)
 or u.phone_confirmed_at is null or h is distinct from j.charge->>'phone_hash'
 or not exists(select 1 from seneve.audit_events where action='code_connexion_whatsapp' and resultat='remis'
  and objet=h and cree_le>now()-interval '23 hours 55 minutes') then
  update seneve.jobs set etat='annulee',charge='{}',erreur='Accueil inéligible avant envoi' where jobs.job_id=p_job_id;return;
 end if;
 update seneve.jobs set charge=charge||jsonb_build_object('envoi_commence_le',now()) where jobs.job_id=p_job_id;
 return query select p_job_id,'+'||ltrim(u.phone,'+'),seneve_private.texte_accueil_whatsapp(j.charge->>'langue');
end $function$

-- Les contacts déjà réservés sont effacés au retour arrière ; pas de rattrapage.
delete from seneve_private.suppression_whatsapp_destinations;
update seneve.jobs set etat='annulee',charge='{}',erreur='Confirmation désactivée au retour arrière'
where type='compte_supprime_whatsapp' and etat in ('en_attente','en_traitement');
