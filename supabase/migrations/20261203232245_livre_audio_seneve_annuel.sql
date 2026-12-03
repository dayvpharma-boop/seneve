CREATE OR REPLACE FUNCTION seneve.livre_acces(p_offre text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_email text; v_part uuid;
begin
  if v_uid is null or p_offre is null or p_offre not in ('LIVRE_PDF_FR','LIVRE_PDF_EN','LIVRE_AUDIO_FR','LIVRE_AUDIO_EN') then return false; end if;
  if seneve.has_role('administrateur') then return true; end if;
  select lower(email) into v_email from auth.users where id = v_uid and email_confirmed_at is not null;
  v_part := seneve.current_participant_id();
  if v_part is not null and seneve_private.abonnement_valide(v_part,now()) and exists (select 1 from seneve.abonnements a where a.participant_id = v_part and a.debut <= now() and a.fin > now()
       and exists(select 1 from seneve.entitlements root join seneve.payment_events pe on pe.payment_event_id=a.payment_event_id where root.entitlement_id=a.entitlement_id and root.etat='actif' and pe.signature_verifiee and pe.controle='ok' and pe.statut_traitement='acces_ouvert')
       and (a.formule in ('plus','accompagnement') or (a.formule = 'senev' and a.periode = 'an'))) then
    return true;
  end if;
  return exists (select 1 from seneve.payment_events pe
    where pe.offre_id = p_offre and pe.signature_verifiee and pe.statut_traitement = 'acces_ouvert'
      and ((v_part is not null and pe.participant_id = v_part) or (v_email is not null and pe.email_acheteur = v_email)));
end $function$;
