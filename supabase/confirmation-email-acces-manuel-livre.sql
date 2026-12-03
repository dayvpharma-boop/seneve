
create or replace function seneve_private.tg_confirmation_acces_livre_email()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.statut_traitement='acces_ouvert' and old.statut_traitement is distinct from 'acces_ouvert'
  and new.offre_id in ('LIVRE_AUDIO_FR','LIVRE_AUDIO_EN','LIVRE_PDF_FR','LIVRE_PDF_EN')
  and new.signature_verifiee and new.participant_id is not null
  and exists(select 1 from seneve.entitlements e where e.payment_event_id=new.payment_event_id and e.origine='manuel' and e.etat='actif') then
  insert into seneve.jobs(type,cle_logique,echeance,charge)
   values('acces_livre_email','acces-livre:'||new.payment_event_id,now(),
    jsonb_build_object('payment_event_id',new.payment_event_id,'participant_id',new.participant_id))
   on conflict(cle_logique) do nothing;
 end if;
 return new;
end $$;
revoke all on function seneve_private.tg_confirmation_acces_livre_email() from public,anon,authenticated;
create trigger confirmation_acces_livre_email after update of statut_traitement on seneve.payment_events
for each row execute function seneve_private.tg_confirmation_acces_livre_email();

create or replace function seneve.claim_book_access_emails(p_limite integer default 10)
returns table(job_id uuid,email text,prenom text,langue text,offre_id text,tentatives integer)
language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
begin
 update seneve.jobs j set etat='annulee',erreur='Compte ou accès au livre indisponible'
 where j.type='acces_livre_email' and j.etat in ('en_attente','en_traitement')
 and not exists(
 select 1 from seneve.payment_events pe
 join seneve.participants p on p.participant_id=pe.participant_id
 join auth.users u on u.id=p.auth_user_id
 join seneve.entitlements e on e.payment_event_id=pe.payment_event_id and e.participant_id=p.participant_id
 where pe.payment_event_id=(j.charge->>'payment_event_id')::uuid
 and p.participant_id=(j.charge->>'participant_id')::uuid
 and pe.statut_traitement='acces_ouvert' and pe.signature_verifiee
 and e.etat='actif' and e.debut<=now() and (e.fin is null or e.fin>now())
 and u.email_confirmed_at is not null and u.deleted_at is null and coalesce(u.email,'')<>'');
 return query
 with pris as (
 update seneve.jobs j set etat='en_traitement',reserve_le=now(),tentatives=j.tentatives+1
 where j.job_id in (
 select x.job_id from seneve.jobs x where x.type='acces_livre_email'
 and (x.etat='en_attente' or (x.etat='en_traitement' and x.reserve_le<now()-interval '15 minutes'))
 and x.echeance<=now() and x.tentatives<3
 order by x.cree_le limit greatest(1,least(p_limite,50)) for update skip locked)
 returning j.job_id,j.charge,j.tentatives)
 select pris.job_id,u.email::text,p.prenom,p.langue,pe.offre_id,pris.tentatives
 from pris join seneve.payment_events pe on pe.payment_event_id=(pris.charge->>'payment_event_id')::uuid
 join seneve.participants p on p.participant_id=pe.participant_id
 join auth.users u on u.id=p.auth_user_id;
end $$;
create or replace function seneve.finish_book_access_email(p_job_id uuid,p_ok boolean,p_erreur text default null)
returns void language plpgsql security definer set search_path='' as $$
begin
 update seneve.jobs set
 etat=case when p_ok then 'terminee' when tentatives>=3 then 'a_examiner' else 'en_attente' end,
 charge=case when p_ok then charge||jsonb_build_object('envoye_le',now()) else charge end,
 erreur=case when p_ok then null else left(coalesce(p_erreur,'Envoi non confirmé'),500) end,
 echeance=case when p_ok then echeance else now()+interval '10 minutes' end
 where job_id=p_job_id and type='acces_livre_email' and etat='en_traitement';
end $$;
revoke all on function seneve.claim_book_access_emails(integer) from public,anon,authenticated;
revoke all on function seneve.finish_book_access_email(uuid,boolean,text) from public,anon,authenticated;
grant execute on function seneve.claim_book_access_emails(integer) to service_role;
grant execute on function seneve.finish_book_access_email(uuid,boolean,text) to service_role;
notify pgrst,'reload schema';
