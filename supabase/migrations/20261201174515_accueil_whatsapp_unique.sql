-- Accueil transactionnel après confirmation d'un NOUVEAU compte WhatsApp.
-- Désactivé par défaut ; aucun rattrapage des anciens comptes.
create table if not exists seneve_private.accueil_whatsapp_config (
 id boolean primary key default true check(id), actif boolean not null default false,
 video_fr text, video_en text,
 check(video_fr is null or video_fr ~ '^https://[^[:space:]]+$'),
 check(video_en is null or video_en ~ '^https://[^[:space:]]+$')
);
alter table seneve_private.accueil_whatsapp_config enable row level security;
revoke all on seneve_private.accueil_whatsapp_config from public,anon,authenticated;
insert into seneve_private.accueil_whatsapp_config(id) values(true) on conflict(id) do nothing;

create function seneve_private.texte_accueil_whatsapp(p_langue text)
returns text language plpgsql stable security definer set search_path='' as $$
declare c seneve_private.accueil_whatsapp_config; t text;
begin
 select * into c from seneve_private.accueil_whatsapp_config where id;
 if p_langue='en' then
  t:=E'Welcome to SÉNEVÉ 🌱\nYour account is created. You can now sign in with your WhatsApp number.\n\nTo find your books, audiobooks and programmes, add and verify an email address in this same account. Use that same email for your purchases. You keep one account and all your progress.\n\nAdd my email:\nhttps://dayvpharma-boop.github.io/seneve/reglages?lang=en#email-achats';
 else
  t:=E'Bienvenue dans SÉNEVÉ 🌱\nTon compte est créé. Tu peux désormais te connecter avec ton numéro WhatsApp.\n\nPour retrouver tes achats de livres, audios et programmes, ajoute et confirme ton adresse e-mail dans ce même compte. Utilise cette même adresse lors de tes achats. Tu conserves ainsi un seul compte et toute ta progression.\n\nAjouter mon e-mail :\nhttps://dayvpharma-boop.github.io/seneve/reglages#email-achats';
 end if;
 -- Les deux vidéos sont facultatives ; aucun faux lien ni rubrique vide n'est envoyé.
 if nullif(c.video_fr,'') is not null or nullif(c.video_en,'') is not null then
  t:=t||case when p_langue='en' then E'\n\n📲 Install SÉNEVÉ on your phone' else E'\n\n📲 Installer SÉNEVÉ sur ton téléphone' end;
  if nullif(c.video_fr,'') is not null then t:=t||E'\n🎥 Tutoriel en français : '||c.video_fr;end if;
  if nullif(c.video_en,'') is not null then t:=t||E'\n🎥 Tutorial in English: '||c.video_en;end if;
 end if;
 return t;
end $$;
revoke all on function seneve_private.texte_accueil_whatsapp(text) from public,anon,authenticated;

create function seneve_private.preparer_accueil_whatsapp()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not (select actif from seneve_private.accueil_whatsapp_config where id) then return new;end if;
 if new.phone_confirmed_at is null or nullif(new.phone,'') is null or nullif(new.email,'') is not null then return new;end if;
 if tg_op='UPDATE' then
  if old.phone_confirmed_at is not null then return new;end if;
 end if;
 -- Une création confirmée ancienne ou un compte ajouté par une autre méthode n'est pas une inscription WhatsApp.
 if new.created_at is null or new.created_at < now()-interval '30 minutes'
 or coalesce(new.raw_user_meta_data->>'accueil_whatsapp','')<>'compte_v1' then return new;end if;
 if not exists(select 1 from seneve.audit_events where action='code_connexion_whatsapp' and resultat='remis'
  and objet=encode(sha256(convert_to('+'||ltrim(new.phone,'+'),'UTF8')),'hex')
  and cree_le>now()-interval '23 hours 55 minutes') then return new;end if;
 insert into seneve.jobs(type,cle_logique,charge)
 values('bienvenue_whatsapp','bienvenue_whatsapp:'||new.id::text,
  jsonb_build_object('auth_user_id',new.id,'langue',case when new.raw_user_meta_data->>'langue'='en' then 'en' else 'fr' end,
  'phone_hash',encode(sha256(convert_to('+'||ltrim(new.phone,'+'),'UTF8')),'hex'),'version','compte_v1'))
 on conflict(cle_logique) do nothing;
 return new;
end $$;
revoke all on function seneve_private.preparer_accueil_whatsapp() from public,anon,authenticated;
create trigger accueil_whatsapp_compte after insert or update of phone_confirmed_at on auth.users
for each row execute function seneve_private.preparer_accueil_whatsapp();

create function seneve.claim_welcome_whatsapp(p_limite integer default 10)
returns table(job_id uuid) language plpgsql security definer set search_path='' as $$
begin
 if not (select actif from seneve_private.accueil_whatsapp_config where id) then return;end if;
 -- Pas de reprise automatique des envois incertains : priorité à l'absence de doublons.
 return query update seneve.jobs j set etat='en_traitement',reserve_le=now(),tentatives=j.tentatives+1
 where j.job_id in(select x.job_id from seneve.jobs x where x.type='bienvenue_whatsapp'
 and x.etat='en_attente' and x.echeance<=now() order by x.cree_le
 limit greatest(1,least(p_limite,50)) for update skip locked) returning j.job_id;
end $$;

create function seneve.prepare_welcome_whatsapp(p_job_id uuid)
returns table(job_id uuid,telephone text,texte text)
language plpgsql security definer set search_path='' as $$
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
end $$;

create function seneve.finish_welcome_whatsapp(p_job_id uuid,p_message_id text default null)
returns void language plpgsql security definer set search_path='' as $$
begin
 update seneve.jobs set etat=case when nullif(p_message_id,'') is not null then 'terminee' else 'a_examiner' end,
 charge=charge||case when nullif(p_message_id,'') is not null then jsonb_build_object('accepte_le',now(),'message_id',left(p_message_id,500)) else '{}'::jsonb end,
 erreur=case when nullif(p_message_id,'') is null then 'Envoi incertain : vérifier avant toute reprise manuelle' else null end
 where job_id=p_job_id and type='bienvenue_whatsapp' and etat='en_traitement' and charge ? 'envoi_commence_le';
end $$;
revoke all on function seneve.claim_welcome_whatsapp(integer),seneve.prepare_welcome_whatsapp(uuid),seneve.finish_welcome_whatsapp(uuid,text) from public,anon,authenticated;
grant execute on function seneve.claim_welcome_whatsapp(integer),seneve.prepare_welcome_whatsapp(uuid),seneve.finish_welcome_whatsapp(uuid,text) to service_role;
