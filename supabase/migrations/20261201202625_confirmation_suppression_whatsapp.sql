-- Confirmation transactionnelle pour les comptes sans e-mail, après DELETE réussi.
-- Réutilise le worker existant, sans renommer ses workflows, nœuds ou RPC.
create table seneve_private.suppression_whatsapp_config (
 id boolean primary key default true check(id), actif boolean not null default false
);
alter table seneve_private.suppression_whatsapp_config enable row level security;
revoke all on seneve_private.suppression_whatsapp_config from public,anon,authenticated;
insert into seneve_private.suppression_whatsapp_config(id) values(true);

-- Le numéro n'est jamais stocké dans jobs. Il est détruit dès la préparation
-- de l'unique tentative ; après expiration (15 min), purge au prochain passage du worker.
create table seneve_private.suppression_whatsapp_destinations (
 job_id uuid primary key references seneve.jobs(job_id) on delete cascade,
 telephone text not null check(telephone ~ '^\+[1-9][0-9]{7,14}$'),
 expire_le timestamptz not null
);
alter table seneve_private.suppression_whatsapp_destinations enable row level security;
revoke all on seneve_private.suppression_whatsapp_destinations from public,anon,authenticated;

create function seneve_private.preparer_confirmation_suppression_whatsapp()
returns trigger language plpgsql security definer set search_path='' as $$
declare phone text; h text; ouvert_le timestamptz; j uuid;
begin
 if not coalesce((select actif from seneve_private.suppression_whatsapp_config where id),false)
 or nullif(btrim(old.email),'') is not null or old.phone_confirmed_at is null
 or nullif(old.phone,'') is null then return old; end if;
 phone:='+'||ltrim(old.phone,'+');
 h:=encode(sha256(convert_to(phone,'UTF8')),'hex');
 select max(cree_le) into ouvert_le from seneve.audit_events
 where action='code_connexion_whatsapp' and resultat='remis' and objet=h
 and cree_le>=old.created_at and cree_le>now()-interval '23 hours 55 minutes';
 insert into seneve.jobs(type,cle_logique,etat,charge,erreur)
 values('compte_supprime_whatsapp','compte_supprime_whatsapp:'||old.id::text,
 case when ouvert_le is null then 'annulee' else 'en_attente' end,
 jsonb_build_object('auth_user_id',old.id,'langue',case when old.raw_user_meta_data->>'langue'='en' then 'en' else 'fr' end,'version','suppression_v1'),
 case when ouvert_le is null then 'Conversation WhatsApp fermée : modèle approuvé requis' else null end)
 on conflict(cle_logique) do nothing returning job_id into j;
 if j is not null and ouvert_le is not null then
  insert into seneve_private.suppression_whatsapp_destinations(job_id,telephone,expire_le)
  values(j,phone,least(now()+interval '15 minutes',ouvert_le+interval '23 hours 55 minutes'));
 end if;
 return old;
end $$;
revoke all on function seneve_private.preparer_confirmation_suppression_whatsapp() from public,anon,authenticated;
create trigger confirmation_suppression_whatsapp after delete on auth.users
for each row execute function seneve_private.preparer_confirmation_suppression_whatsapp();

create or replace function seneve.claim_welcome_whatsapp(p_limite integer default 10)
returns table(job_id uuid) language plpgsql security definer set search_path='' as $$
begin
 -- Nettoyage, même quand les confirmations sont désactivées. Jamais de reprise automatique.
 with expires as (
  delete from seneve_private.suppression_whatsapp_destinations d
  where d.expire_le<=now() or not coalesce((select actif from seneve_private.suppression_whatsapp_config where id),false)
  returning d.job_id
 ) update seneve.jobs j set etat='annulee',charge='{}',erreur='Confirmation expirée ou désactivée'
 where j.job_id in(select e.job_id from expires e) and not j.charge ? 'envoi_commence_le';
 update seneve.jobs set etat='a_examiner',erreur='Envoi incertain : aucune reprise automatique'
 where type='compte_supprime_whatsapp' and etat='en_traitement' and charge ? 'envoi_commence_le'
 and reserve_le<now()-interval '15 minutes';
 return query update seneve.jobs j set etat='en_traitement',reserve_le=now(),tentatives=j.tentatives+1
 where j.job_id in(select x.job_id from seneve.jobs x where
 ((x.type='bienvenue_whatsapp' and coalesce((select actif from seneve_private.accueil_whatsapp_config where id),false))
 or (x.type='compte_supprime_whatsapp' and coalesce((select actif from seneve_private.suppression_whatsapp_config where id),false)))
 and x.etat='en_attente' and x.echeance<=now() order by x.cree_le
 limit greatest(1,least(p_limite,50)) for update skip locked) returning j.job_id;
end $$;

create or replace function seneve.prepare_welcome_whatsapp(p_job_id uuid)
returns table(job_id uuid,telephone text,texte text)
language plpgsql security definer set search_path='' as $$
declare j seneve.jobs; u auth.users; h text; d seneve_private.suppression_whatsapp_destinations;
begin
 select * into j from seneve.jobs where jobs.job_id=p_job_id and type in('bienvenue_whatsapp','compte_supprime_whatsapp') for update;
 if not found or j.etat<>'en_traitement' or j.charge ? 'envoi_commence_le' then return;end if;
 if j.type='compte_supprime_whatsapp' then
  select * into d from seneve_private.suppression_whatsapp_destinations where suppression_whatsapp_destinations.job_id=p_job_id for update;
  if not found or d.expire_le<=now()
  or not coalesce((select actif from seneve_private.suppression_whatsapp_config where id),false)
  or exists(select 1 from auth.users where id=(j.charge->>'auth_user_id')::uuid or phone=ltrim(d.telephone,'+')) then
   delete from seneve_private.suppression_whatsapp_destinations where suppression_whatsapp_destinations.job_id=p_job_id;
   update seneve.jobs set etat='annulee',charge='{}',erreur='Confirmation inéligible avant envoi' where jobs.job_id=p_job_id;
   return;
  end if;
  -- La destination est consommée avant de la remettre au worker : une seule tentative.
  delete from seneve_private.suppression_whatsapp_destinations where suppression_whatsapp_destinations.job_id=p_job_id;
  update seneve.jobs set charge=jsonb_build_object('version','suppression_v1','envoi_commence_le',now()) where jobs.job_id=p_job_id;
  return query select p_job_id,d.telephone,
   case when j.charge->>'langue'='en' then 'Your SÉNEVÉ account has been deleted. You can no longer sign in with this account.'
   else 'Ton compte SÉNEVÉ a bien été supprimé. Tu ne peux plus te connecter avec ce compte.' end;
  return;
 end if;
 -- Accueil existant conservé à l'identique.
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

create or replace function seneve.finish_welcome_whatsapp(p_job_id uuid,p_message_id text default null)
returns void language plpgsql security definer set search_path='' as $$
begin
 update seneve.jobs set etat=case when nullif(p_message_id,'') is not null then 'terminee' else 'a_examiner' end,
 charge=(case when type='compte_supprime_whatsapp' then jsonb_build_object('version','suppression_v1') else charge end)
 ||case when nullif(p_message_id,'') is not null then jsonb_build_object('accepte_le',now(),'message_id',left(p_message_id,500)) else '{}'::jsonb end,
 erreur=case when nullif(p_message_id,'') is null then 'Envoi incertain : vérifier avant toute reprise manuelle' else null end
 where job_id=p_job_id and type in('bienvenue_whatsapp','compte_supprime_whatsapp') and etat='en_traitement' and charge ? 'envoi_commence_le';
end $$;
revoke all on function seneve.claim_welcome_whatsapp(integer),seneve.prepare_welcome_whatsapp(uuid),seneve.finish_welcome_whatsapp(uuid,text) from public,anon,authenticated;
grant execute on function seneve.claim_welcome_whatsapp(integer),seneve.prepare_welcome_whatsapp(uuid),seneve.finish_welcome_whatsapp(uuid,text) to service_role;
