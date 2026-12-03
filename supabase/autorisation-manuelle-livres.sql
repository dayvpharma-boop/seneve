
-- Autorisation exceptionnelle d'un livre, sans modifier le montant ni le contrôle du paiement.
create or replace function seneve_private.staff_livre_acces_manuel(
 p_payment_event_id uuid, p_motif text default null, p_email_cible text default null, p_confirmer boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_pe seneve.payment_events%rowtype; v_o seneve.offers%rowtype;
 v_part uuid; v_email text; v_ent uuid; v_uid uuid := auth.uid(); v_eligible boolean;
begin
 if v_uid is null or not seneve.has_role('administrateur') then
  raise exception 'Accès réservé aux administrateurs.' using errcode='42501';
 end if;
 select * into v_pe from seneve.payment_events where payment_event_id=p_payment_event_id for update;
 if not found then raise exception 'Commande introuvable.'; end if;
 select * into v_o from seneve.offers where offre_id=v_pe.offre_id;
 if v_pe.participant_id is not null then
  select p.participant_id,lower(u.email) into v_part,v_email
   from seneve.participants p join auth.users u on u.id=p.auth_user_id
   where p.participant_id=v_pe.participant_id and u.email_confirmed_at is not null and u.deleted_at is null;
 else
  select p.participant_id,lower(u.email) into v_part,v_email
   from seneve.participants p join auth.users u on u.id=p.auth_user_id
   where lower(u.email)=lower(btrim(v_pe.email_acheteur)) and u.email_confirmed_at is not null and u.deleted_at is null;
 end if;
 v_eligible := coalesce(v_pe.signature_verifiee and v_o.actif
  and v_pe.offre_id in ('LIVRE_AUDIO_FR','LIVRE_AUDIO_EN','LIVRE_PDF_FR','LIVRE_PDF_EN')
  and v_pe.statut_traitement in ('a_examiner','en_attente_compte')
  and v_part is not null,false);
 if p_confirmer then
  if v_pe.statut_traitement='acces_ouvert' then
   return jsonb_build_object('resultat','deja_ouvert','statut','acces_ouvert');
  end if;
  if not v_eligible then raise exception 'Ouverture impossible : livre, signature ou compte confirmé à vérifier.'; end if;
  if length(btrim(coalesce(p_motif,''))) < 5 or length(p_motif)>500 then
   raise exception 'Indiquez un motif de 5 à 500 caractères.';
  end if;
  if lower(btrim(coalesce(p_email_cible,''))) is distinct from v_email then
   raise exception 'Le compte cible a changé. Rechargez la fiche avant de confirmer.';
  end if;
  if exists(select 1 from seneve.entitlements where payment_event_id=p_payment_event_id) then
   raise exception 'Un droit existe déjà pour cette commande. Vérifiez son état.';
  end if;
  insert into seneve.entitlements(participant_id,offre_id,origine,payment_event_id,etat,debut,fin)
   values(v_part,v_pe.offre_id,'manuel',p_payment_event_id,'actif',now(),
     case when v_o.duree_acces_jours is null then null else now()+make_interval(days=>v_o.duree_acces_jours) end)
   returning entitlement_id into v_ent;
  update seneve.payment_events set participant_id=v_part,statut_traitement='acces_ouvert',traite_le=now()
   where payment_event_id=p_payment_event_id;
  insert into seneve.audit_events(acteur,action,objet,resultat,details)
   values(v_uid::text,'ouverture_manuelle_livre','payment_event:'||p_payment_event_id,'acces_ouvert',
     jsonb_build_object('motif',btrim(p_motif),'participant_id',v_part,'entitlement_id',v_ent,
      'offre_id',v_pe.offre_id,'montant_observe',v_pe.montant_observe,'devise_observee',v_pe.devise_observee,
      'controle_original',v_pe.controle));
  return jsonb_build_object('resultat','acces_ouvert','statut','acces_ouvert','email',v_email);
 end if;
 return jsonb_build_object('email',v_email,'montant',v_pe.montant_observe,'devise',v_pe.devise_observee,
  'prix',v_o.prix,'devise_prix',v_o.devise,'controle',v_pe.controle,'statut',v_pe.statut_traitement,
  'eligible',v_eligible,'offre',v_pe.offre_id);
end $$;
revoke all on function seneve_private.staff_livre_acces_manuel(uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function seneve_private.staff_livre_acces_manuel(uuid,text,text,boolean) to authenticated;
create or replace function seneve.staff_livre_acces_manuel(
 p_payment_event_id uuid,p_motif text default null,p_email_cible text default null,p_confirmer boolean default false
) returns jsonb language sql security invoker set search_path='' as $$
 select seneve_private.staff_livre_acces_manuel(p_payment_event_id,p_motif,p_email_cible,p_confirmer)
$$;
revoke all on function seneve.staff_livre_acces_manuel(uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function seneve.staff_livre_acces_manuel(uuid,text,text,boolean) to authenticated;
notify pgrst,'reload schema';
