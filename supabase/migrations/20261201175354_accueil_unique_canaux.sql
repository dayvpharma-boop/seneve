-- Un seul accueil pour un compte déjà accueilli sur WhatsApp.

create or replace function seneve.tg_bienvenue_email()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  -- Un seul accueil pour cet événement : un compte accueilli sur WhatsApp ne reçoit pas un second accueil e-mail.
  if exists(select 1 from seneve.jobs where cle_logique='bienvenue_whatsapp:'||new.auth_user_id::text) then return new;end if;
  if new.auth_user_id is not null and (tg_op = 'INSERT' or old.auth_user_id is null) then
    insert into seneve.jobs (type, cle_logique, echeance, charge)
    values ('bienvenue_email', 'bienvenue:' || new.auth_user_id::text, now() + interval '5 minutes',
            jsonb_build_object('participant_id', new.participant_id))
    on conflict (cle_logique) do nothing;
  end if;
  return new;
end $function$;
revoke all on function seneve.tg_bienvenue_email() from public,anon,authenticated;
