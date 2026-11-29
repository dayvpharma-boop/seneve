-- Copies hors connexion : achats définitifs vérifiés uniquement, sans abonnement ni privilège administrateur.
-- Les fonctions de lecture en ligne et les règles du coffre existantes restent identiques.
create or replace function seneve_private.livre_achat_hors_ligne(p_offre text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_email text; v_part uuid;
begin
 if v_uid is null or p_offre is null or p_offre not in ('LIVRE_PDF_FR','LIVRE_PDF_EN','LIVRE_AUDIO_FR','LIVRE_AUDIO_EN') then return false; end if;
 select lower(email) into v_email from auth.users where id=v_uid and email_confirmed_at is not null;
 v_part := seneve.current_participant_id();
 return exists (select 1 from seneve.payment_events pe where pe.offre_id=p_offre
  and pe.signature_verifiee and pe.statut_traitement='acces_ouvert'
  and ((v_part is not null and pe.participant_id=v_part) or (v_email is not null and pe.email_acheteur=v_email)));
end $$;
revoke all on function seneve_private.livre_achat_hors_ligne(text) from public,anon,authenticated;
-- Interface limitée à quatre booléens propres au compte. SECURITY DEFINER nécessaire pour consulter le registre privé des paiements.
create or replace function seneve.mes_achats_livres()
returns jsonb language sql stable security definer set search_path = '' as $$
 select jsonb_build_object(
  'pdf_fr',seneve_private.livre_achat_hors_ligne('LIVRE_PDF_FR'),
  'pdf_en',seneve_private.livre_achat_hors_ligne('LIVRE_PDF_EN'),
  'audio_fr',seneve_private.livre_achat_hors_ligne('LIVRE_AUDIO_FR'),
  'audio_en',seneve_private.livre_achat_hors_ligne('LIVRE_AUDIO_EN'))
$$;
revoke all on function seneve.mes_achats_livres() from public,anon;
grant execute on function seneve.mes_achats_livres() to authenticated;
