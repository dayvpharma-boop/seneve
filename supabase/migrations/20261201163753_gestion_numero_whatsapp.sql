-- 055 : la suppression d'un compte efface aussi ses données Habitudes & Défis
-- (054 refusait ces comptes avec un message ; ils peuvent maintenant être supprimés).
create or replace function seneve.staff_supprimer_compte_identite(p_user uuid, p_confirmation text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_phone text;
  v_saisie text := btrim(coalesce(p_confirmation, ''));
  v_user uuid;
  v_adresse text;
  v_participant uuid;
  v_prenom text;
  v_langue text;
  v_requests uuid[];
  v_enrollments uuid[];
  v_rappels uuid[];
  v_compte jsonb;
begin
  if v_uid is null then raise exception 'Session requise.' using errcode = '28000'; end if;
  if not seneve.has_role('administrateur') then
    raise exception 'Seul un administrateur peut supprimer un compte.' using errcode = '42501';
  end if;
  select id, email, phone into v_user, v_adresse, v_phone from auth.users
    where id = p_user and deleted_at is null for update;
  if v_user is null then raise exception 'Compte introuvable.' using errcode = 'P0002'; end if;
  v_email := lower(nullif(btrim(v_adresse), ''));
  if v_saisie = '' or not (
    coalesce(lower(v_saisie) = v_email, false) or
    (coalesce(v_phone, '') <> '' and regexp_replace(v_saisie, '[^0-9]', '', 'g') = regexp_replace(v_phone, '[^0-9]', '', 'g'))
  ) then raise exception 'La confirmation ne correspond pas au compte sélectionné.' using errcode = '22023'; end if;
  if v_user = v_uid then raise exception 'Tu ne peux pas supprimer ton propre compte ici.' using errcode = '42501'; end if;
  if exists (select 1 from seneve.staff_roles where auth_user_id = v_user) then
    raise exception 'Ce compte fait partie de l''équipe : retire d''abord son rôle.' using errcode = '42501';
  end if;
  select participant_id, prenom, langue into v_participant, v_prenom, v_langue from seneve.participants where auth_user_id = v_user;

  if v_participant is not null then
    select coalesce(array_agg(request_id), '{}') into v_requests from seneve.help_requests where participant_id = v_participant;
    select coalesce(array_agg(enrollment_id), '{}') into v_enrollments from seneve.enrollments where participant_id = v_participant;
    select coalesce(array_agg(reminder_id), '{}') into v_rappels from seneve.hd_activity_reminders where enrollment_id = any (v_enrollments);
    v_compte := jsonb_build_object('demandes_aide', cardinality(v_requests), 'parcours', cardinality(v_enrollments),
                                   'habitudes', (select count(*) from seneve.hd_habit_schedules where participant_id = v_participant));

    -- 055 : Habitudes & Défis (les tables liées en cascade partent avec le participant ou le parcours).
    delete from seneve_private.hd_push_delivery_attempts where reminder_id = any (v_rappels);
    delete from seneve.hd_reminder_reservations where reminder_id = any (v_rappels);
    delete from seneve.hd_activity_reminders where reminder_id = any (v_rappels);
    delete from seneve.hd_progress_corrections where enrollment_id = any (v_enrollments);
    delete from seneve.hd_reminder_skips where enrollment_id = any (v_enrollments);
    delete from seneve.hd_reading_logs where enrollment_id = any (v_enrollments);
    delete from seneve.hd_cycles_planifies
     where participant_id = v_participant or enrollment_id = any (v_enrollments) or enrollment_precedent = any (v_enrollments);
    delete from seneve.hd_access_periods where participant_id = v_participant or enrollment_id = any (v_enrollments);
    delete from seneve.hd_habit_schedules where participant_id = v_participant;
    delete from seneve.hd_period_plans where participant_id = v_participant;

    delete from seneve.jobs where charge->>'request_id' = any (select r::text from unnest(v_requests) r);
    delete from seneve.help_requests where participant_id = v_participant;
    delete from seneve.activity_state where enrollment_id = any (v_enrollments);
    delete from seneve.progress_events where enrollment_id = any (v_enrollments);
    delete from seneve.communications where enrollment_id = any (v_enrollments);
    delete from seneve.journal_entries where participant_id = v_participant;
    delete from seneve.goals where participant_id = v_participant;
    delete from seneve.obstacles where participant_id = v_participant;
    delete from seneve.coach_messages where participant_id = v_participant;
    delete from seneve.parcours_planifies where participant_id = v_participant;
    delete from seneve.enrollments where participant_id = v_participant;
    delete from seneve.entitlements where participant_id = v_participant;
    update seneve.payment_events
       set participant_id = null, email_acheteur = null,
           brut = jsonb_build_object('anonymise_le', now(), 'motif', 'compte supprimé')
     where participant_id = v_participant or (email_acheteur is not null and lower(email_acheteur) = v_email);
    update seneve.codes_places set participant_id = null where participant_id = v_participant;
    delete from seneve.codes_places_essais where participant_id = v_participant;
    delete from seneve.participants where participant_id = v_participant;
  end if;

  -- Retirer les codes non encore remis et les sessions avant de supprimer l'identité.
  delete from seneve.codes_connexion_whatsapp where telephone = '+' || ltrim(v_phone, '+');
  delete from auth.sessions where user_id = v_user;
  delete from auth.users where id = v_user;

  -- E-mail de confirmation à la personne (envoyé par n8n, puis l'adresse est effacée de la tâche).
  if v_email is not null then
  insert into seneve.jobs (type, cle_logique, charge)
  values ('compte_supprime_email', 'compte_supprime:' || v_user::text,
          jsonb_build_object('email', v_adresse, 'prenom', coalesce(v_prenom, ''), 'langue', coalesce(v_langue, 'fr'), 'supprime_le', now()))
  on conflict (cle_logique) do nothing;
  end if;

  insert into seneve.audit_events (acteur, action, objet, resultat, details)
  values ('equipe:' || v_uid::text, 'compte_supprime',
          case when v_participant is null then 'compte' else 'participant:' || v_participant::text end, 'ok',
          coalesce(v_compte, '{}'::jsonb));
  return jsonb_build_object('supprime', true, 'email_prevu', v_email is not null) || coalesce(v_compte, '{}'::jsonb);
end $function$;

revoke all on function seneve.staff_supprimer_compte_identite(uuid, text) from public, anon;
grant execute on function seneve.staff_supprimer_compte_identite(uuid, text) to authenticated;

-- Compatibilité : les écrans e-mail existants gardent leur signature.
create or replace function seneve.staff_supprimer_compte(p_email text, p_confirmation text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if auth.uid() is null or not seneve.has_role('administrateur') then
    raise exception 'Accès administrateur requis.' using errcode = '42501';
  end if;
  select id into v_user from auth.users where lower(email) = lower(btrim(p_email)) and deleted_at is null;
  if v_user is null then raise exception 'Compte introuvable.' using errcode = 'P0002'; end if;
  return seneve.staff_supprimer_compte_identite(v_user, p_confirmation);
end $$;
revoke all on function seneve.staff_supprimer_compte(text,text) from public, anon;
grant execute on function seneve.staff_supprimer_compte(text,text) to authenticated;

-- Recherche exacte, réservée à l'administrateur, sans lire le journal.
create or replace function seneve.staff_rechercher_compte(p_identite text)
returns table(user_id uuid, prenom text, email text, telephone text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not seneve.has_role('administrateur') then
    raise exception 'Accès administrateur requis.' using errcode = '42501';
  end if;
  if length(btrim(p_identite)) < 5 then raise exception 'Saisis un e-mail ou un numéro complet.'; end if;
  return query select u.id, p.prenom, u.email::text, case when nullif(u.phone,'') is not null then '+' || ltrim(u.phone,'+') end
  from auth.users u left join seneve.participants p on p.auth_user_id=u.id
  where u.deleted_at is null and (
    lower(u.email)=lower(btrim(p_identite)) or
    (btrim(p_identite) ~ '^\+?[0-9 ()_.-]+$' and nullif(u.phone,'') is not null and
     regexp_replace(u.phone,'[^0-9]','','g')=regexp_replace(p_identite,'[^0-9]','','g'))
  ) limit 2;
end $$;
revoke all on function seneve.staff_rechercher_compte(text) from public, anon;
grant execute on function seneve.staff_rechercher_compte(text) to authenticated;

-- Lors d'un remplacement validé OU d'un retrait, invalider l'ancien canal et les codes en attente.
-- Aucun consentement n'est transféré au nouveau numéro.
create or replace function seneve_private.nettoyer_ancien_whatsapp()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_participant uuid;
begin
  if nullif(old.phone,'') is null or old.phone is not distinct from new.phone then return new; end if;
  select participant_id into v_participant from seneve.participants where auth_user_id=new.id;
  update seneve.channel_links set etat='revoquee', revoquee_le=clock_timestamp()
    where participant_id=v_participant and canal='whatsapp' and etat='verifiee';
  delete from seneve.link_tokens where participant_id=v_participant and canal='whatsapp';
  insert into seneve.consents(participant_id,canal,finalite,etat,version_texte,preuve,decide_le)
    select v_participant,'whatsapp',c.finalite,'retire','retrait_numero_v1','retrait ou remplacement du numéro de connexion',clock_timestamp()
    from seneve.consents c where c.participant_id=v_participant and c.canal='whatsapp' group by c.finalite;
  update seneve.communications set etat='annule', motif='numero_whatsapp_retire',modifie_le=clock_timestamp()
    where canal='whatsapp' and etat in ('planifie','erreur') and enrollment_id in
      (select enrollment_id from seneve.enrollments where participant_id=v_participant);
  delete from seneve.codes_connexion_whatsapp where telephone='+' || ltrim(old.phone,'+');
  return new;
end $$;
revoke all on function seneve_private.nettoyer_ancien_whatsapp() from public,anon,authenticated;
create trigger nettoyer_ancien_whatsapp after update of phone on auth.users
for each row execute function seneve_private.nettoyer_ancien_whatsapp();

-- Retrait atomique : le verrou protège contre les changements simultanés d'identité.
create or replace function seneve.retirer_numero_whatsapp(p_confirmation text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u auth.users; v_uid uuid:=auth.uid();
begin
  if v_uid is null then raise exception 'Session requise.' using errcode='28000'; end if;
  select * into u from auth.users where id=v_uid and deleted_at is null for update;
  if not found then raise exception 'Compte introuvable.' using errcode='28000'; end if;
  if nullif(u.email,'') is null or u.email_confirmed_at is null or nullif(u.email_change,'') is not null then
    raise exception 'Ajoute et vérifie un e-mail avant de retirer ton numéro.' using errcode='22023';
  end if;
  if nullif(u.phone,'') is null then return jsonb_build_object('retire',true); end if;
  if regexp_replace(coalesce(p_confirmation,''),'[^0-9]','','g') <> regexp_replace(u.phone,'[^0-9]','','g') then
    raise exception 'Le numéro retapé ne correspond pas.' using errcode='22023';
  end if;
  if exists(select 1 from auth.mfa_factors where user_id=v_uid and factor_type::text='phone' and status::text='verified') then
    raise exception 'Retire d’abord le second facteur téléphonique depuis la sécurité du compte.' using errcode='22023';
  end if;
  delete from auth.identities where user_id=v_uid and provider='phone';
  delete from auth.one_time_tokens where user_id=v_uid and token_type::text='phone_change_token';
  update auth.users set phone=null,phone_confirmed_at=null,phone_change='',phone_change_token='',phone_change_sent_at=null,
    raw_user_meta_data=coalesce(raw_user_meta_data,'{}'::jsonb)-'phone'-'phone_verified',
    raw_app_meta_data=jsonb_set(jsonb_set(coalesce(raw_app_meta_data,'{}'::jsonb),'{providers}',
      coalesce((select jsonb_agg(provider) from auth.identities where user_id=v_uid),'[]'::jsonb)),
      '{provider}',to_jsonb(coalesce((select provider from auth.identities where user_id=v_uid order by created_at limit 1),'email'))),
    updated_at=clock_timestamp() where id=v_uid;
  insert into seneve.audit_events(acteur,action,objet,resultat,details)
    values('compte:'||v_uid::text,'numero_whatsapp_retire','compte','ok','{}');
  return jsonb_build_object('retire',true);
end $$;
revoke all on function seneve.retirer_numero_whatsapp(text) from public,anon;
grant execute on function seneve.retirer_numero_whatsapp(text) to authenticated;
