-- Désactiver d'abord le workflow n8n d'accueil. Aucun achat ni compte modifié.
update seneve_private.accueil_whatsapp_config set actif=false;
drop trigger if exists accueil_whatsapp_compte on auth.users;
drop function if exists seneve_private.preparer_accueil_whatsapp();
drop function if exists seneve.claim_welcome_whatsapp(integer);
drop function if exists seneve.prepare_welcome_whatsapp(uuid);
drop function if exists seneve.finish_welcome_whatsapp(uuid,text);
drop function if exists seneve_private.texte_accueil_whatsapp(text);
-- Garder la configuration et la preuve des accueils antérieurs pour éviter un renvoi après réinstallation.

create or replace function seneve.tg_bienvenue_email()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if new.auth_user_id is not null and (tg_op = 'INSERT' or old.auth_user_id is null) then
    insert into seneve.jobs (type, cle_logique, echeance, charge)
    values ('bienvenue_email', 'bienvenue:' || new.auth_user_id::text, now() + interval '5 minutes',
            jsonb_build_object('participant_id', new.participant_id))
    on conflict (cle_logique) do nothing;
  end if;
  return new;
end $function$;
revoke all on function seneve.tg_bienvenue_email() from public,anon,authenticated;
