CREATE OR REPLACE FUNCTION seneve.attach_pending_purchases(p_limite integer DEFAULT 100)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r      record;
  n_ok   integer := 0;
  n_err  integer := 0;
  n_examen integer := 0;
begin
  for r in
    select distinct on (pe.payment_event_id) pe.payment_event_id, u.id as user_id, pe.recu_le
      from seneve.payment_events pe
      join auth.users u
        on lower(u.email) = pe.email_acheteur and u.email_confirmed_at is not null and u.deleted_at is null
     where pe.statut_traitement = 'en_attente_compte'
     order by pe.payment_event_id, u.created_at
     limit greatest(1, least(coalesce(p_limite, 100), 500))
  loop
    begin
      perform seneve._ouvrir_acces(r.payment_event_id, seneve._participant_du_compte(r.user_id));
      if exists (select 1 from seneve.payment_events where payment_event_id = r.payment_event_id and statut_traitement = 'acces_ouvert') then
        n_ok := n_ok + 1;
      else
        n_examen := n_examen + 1;
      end if;
    exception when others then
      n_err := n_err + 1;
      update seneve.payment_events
         set statut_traitement = 'a_examiner',
             controle = concat_ws(',', nullif(controle, 'ok'), 'erreur_rattachement'),
             traite_le = now()
       where payment_event_id = r.payment_event_id;
      insert into seneve.audit_events (acteur, action, objet, resultat, details)
      values ('paiement', 'acces_achat', 'payment_event:' || r.payment_event_id, 'erreur',
              jsonb_build_object('code', sqlstate));
    end;
  end loop;
  return jsonb_build_object('acces_ouverts', n_ok, 'erreurs', n_err, 'a_examiner', n_examen);
end
$function$;

CREATE OR REPLACE FUNCTION seneve.claim_my_purchases()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid   uuid := (select auth.uid());
  v_email text;
  v_part  uuid;
  r       record;
  n       integer := 0;
  n_examen integer := 0;
begin
  if v_uid is null then
    raise exception 'Session requise.' using errcode = '28000';
  end if;
  select lower(email) into v_email
    from auth.users
   where id = v_uid and email_confirmed_at is not null and deleted_at is null;
  if v_email is null then
    return jsonb_build_object('acces_ouverts', 0, 'motif', 'email_non_confirme');
  end if;

  for r in
    select payment_event_id from seneve.payment_events
     where statut_traitement = 'en_attente_compte' and email_acheteur = v_email
     order by recu_le
  loop
    if v_part is null then
      v_part := seneve._participant_du_compte(v_uid);
    end if;
    perform seneve._ouvrir_acces(r.payment_event_id, v_part);
    if exists (select 1 from seneve.payment_events where payment_event_id = r.payment_event_id and statut_traitement = 'acces_ouvert') then
      n := n + 1;
    else
      n_examen := n_examen + 1;
    end if;
  end loop;
  return jsonb_build_object('acces_ouverts', n, 'a_examiner', n_examen);
end
$function$;

CREATE OR REPLACE FUNCTION seneve.record_chariow_sale(p_id_vente text, p_type_evenement text, p_statut_vente text, p_produit_id text, p_montant numeric, p_devise text, p_email text, p_date_paiement timestamp with time zone, p_signature_verifiee boolean, p_livraison_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id          text := btrim(coalesce(p_id_vente, ''));
  v_email       text := lower(btrim(coalesce(p_email, '')));
  v_devise      text := upper(btrim(coalesce(p_devise, '')));
  v_produit     text := btrim(coalesce(p_produit_id, ''));
  v_exist       seneve.payment_events%rowtype;
  v_offre       seneve.offers%rowtype;
  v_controle    text;
  v_controle_initial text;
  v_essai boolean := false;
  v_pe          uuid;
  v_user        uuid;
  v_participant uuid;
begin
  if v_id = '' then
    raise exception 'Identifiant de vente absent.' using errcode = '22023';
  end if;
  if p_signature_verifiee is not true then
    raise exception 'Signature Chariow non vérifiée : vente refusée.' using errcode = '28000';
  end if;
  if p_type_evenement is distinct from 'successful.sale' or p_statut_vente is distinct from 'completed' then
    return jsonb_build_object('resultat', 'ignore', 'motif', 'evenement_non_pris_en_charge');
  end if;
  if starts_with(v_id, 'test_sale_') then
    return jsonb_build_object('resultat', 'ignore', 'motif', 'vente_de_test');
  end if;

  perform pg_advisory_xact_lock(hashtext('chariow:' || v_id));
  select * into v_exist from seneve.payment_events
   where fournisseur = 'chariow' and id_evenement = v_id;
  if found then
    return jsonb_build_object('resultat', 'deja_recu', 'statut', v_exist.statut_traitement,
                              'payment_event_id', v_exist.payment_event_id);
  end if;

  select * into v_offre from seneve.offers
   where chariow_product_id = v_produit and actif;

  v_controle := concat_ws(',',
    case when v_offre.offre_id is null then 'offre_inconnue' end,
    case when v_email = '' then 'email_absent' end,
    case when v_offre.offre_id is not null
          and v_devise is distinct from upper(coalesce(v_offre.devise, '')) then 'devise_differente' end,
    case when v_offre.offre_id is not null
          and p_montant is distinct from v_offre.prix then 'montant_different' end);
  if v_controle = '' then
    v_controle := 'ok';
  end if;

  v_controle_initial := v_controle;
  if v_controle = 'montant_different' and p_montant in (0,1) then
    select exists(
      select 1 from seneve_private.comptes_essai_achats t
      join auth.users u on u.id=t.auth_user_id
      where lower(u.email)=v_email and u.email_confirmed_at is not null and u.deleted_at is null
        and t.debut<=now() and t.fin>now() and t.actif
    ) into v_essai;
    if v_essai then v_controle := 'ok'; end if;
  end if;

  insert into seneve.payment_events (fournisseur, id_evenement, type_evenement, signature_verifiee,
                                     montant_observe, devise_observee, offre_id, produit_fournisseur,
                                     email_acheteur, date_paiement, controle, statut_traitement, brut)
  values ('chariow', v_id, p_type_evenement, true,
          p_montant, nullif(v_devise, ''), v_offre.offre_id, nullif(v_produit, ''),
          nullif(v_email, ''), coalesce(p_date_paiement, now()), v_controle, 'recu',
          jsonb_build_object('livraison_id', p_livraison_id, 'essai_autorise', v_essai,
            'controle_initial', v_controle_initial))
  returning payment_event_id into v_pe;

  if v_essai then
    insert into seneve.audit_events(acteur,action,objet,resultat,details)
    values('recette','achat_tarif_essai','payment_event:'||v_pe,'autorise',
      jsonb_build_object('montant_reel',p_montant,'prix_catalogue',v_offre.prix,'controle_initial',v_controle_initial));
  end if;
  if v_controle <> 'ok' then
    update seneve.payment_events
       set statut_traitement = 'a_examiner', traite_le = now()
     where payment_event_id = v_pe;
    insert into seneve.audit_events (acteur, action, objet, resultat, details)
    values ('paiement', 'paiement_recu', 'payment_event:' || v_pe, 'a_examiner',
            jsonb_build_object('controle', v_controle));
    return jsonb_build_object('resultat', 'a_examiner', 'controle', v_controle, 'payment_event_id', v_pe);
  end if;

  select u.id into v_user
    from auth.users u
   where lower(u.email) = v_email and u.email_confirmed_at is not null and u.deleted_at is null
   order by u.created_at
   limit 1;

  if v_user is null then
    update seneve.payment_events
       set statut_traitement = 'en_attente_compte', traite_le = now()
     where payment_event_id = v_pe;
    insert into seneve.audit_events (acteur, action, objet, resultat, details)
    values ('paiement', 'paiement_recu', 'payment_event:' || v_pe, 'en_attente_compte',
            jsonb_build_object('controle', v_controle, 'offre_id', v_offre.offre_id));
    return jsonb_build_object('resultat', 'en_attente_compte', 'controle', v_controle, 'payment_event_id', v_pe);
  end if;

  v_participant := seneve._participant_du_compte(v_user);
  return seneve._ouvrir_acces(v_pe, v_participant) || jsonb_build_object('payment_event_id', v_pe);
end
$function$;
