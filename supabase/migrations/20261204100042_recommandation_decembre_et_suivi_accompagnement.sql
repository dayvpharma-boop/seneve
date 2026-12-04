-- Première recommandation éditoriale, bilingue. Les modifications ultérieures de l'équipe sont préservées.
insert into seneve.hd_recommendations(id,categorie,titre,auteur,langue,url,description,acces,etat,validee_le)
values
 ('e3af6652-24a6-4594-bc36-797f035cdb31','lecture_personnelle',
  'La priorité au Royaume : écouter le chapitre 1','Dr Justin Tshims','fr',
  'https://dayvpharma-boop.github.io/seneve/livre/audio?lang=fr',
  'Sélection de décembre : écoute l’ouverture et le premier chapitre d’« Arrête de mendier des miracles ». Ensuite, note un choix concret par lequel tu peux donner la priorité au Royaume cette semaine.',
  'gratuit','publie',clock_timestamp()),
 ('00b6c8e3-ee88-418b-8fc1-82cac90f80b6','lecture_personnelle',
  'Putting the Kingdom first: listen to chapter 1','Dr Justin Tshims','en',
  'https://dayvpharma-boop.github.io/seneve/livre/audio?lang=en',
  'December pick: listen to the opening and chapter one of “Stop Begging for Miracles.” Then write down one concrete choice you can make to put the Kingdom first this week.',
  'gratuit','publie',clock_timestamp())
on conflict (id) do nothing;

-- Échéance administrative de première réponse, sans envoyer de message.
create function seneve.staff_suivi_avantages_aide()
returns table(request_id uuid, echeance timestamptz, premiere_reponse timestamptz, bilan_annuel boolean)
language plpgsql stable security definer set search_path to ''
as $$
declare
 v_user uuid:=auth.uid();
 v_admin boolean:=seneve.has_role('administrateur');
begin
 if v_user is null or (not coalesce(v_admin,false) and not coalesce(seneve.has_role('accompagnateur'),false)) then
   raise exception 'Accès réservé à l''équipe d''accompagnement.' using errcode='42501';
 end if;
 return query
 with demandes as materialized (
  select h.request_id, h.participant_id, h.cree_le,
    split_part(h.motif,chr(10),1) in ('Sujet : Bilan annuel','Subject : Yearly review') as demande_bilan
  from seneve.help_requests h
  where coalesce(v_admin,false) or h.affecte_a=v_user
  order by h.cree_le desc
  limit 500
 ), avantages as (
  select h.*, x.accompagnement, x.annuel
  from demandes h
  cross join lateral (
   select coalesce(bool_or(a.formule='accompagnement'),false) as accompagnement,
          coalesce(bool_or(a.formule in ('plus','accompagnement') and a.periode='an'),false) as annuel
   from seneve.abonnements a
   join seneve.entitlements d on d.entitlement_id=a.entitlement_id and d.participant_id=a.participant_id
   join seneve.payment_events p on p.payment_event_id=a.payment_event_id
   where a.participant_id=h.participant_id and a.debut<=h.cree_le and h.cree_le<a.fin
     and d.etat in ('actif','expire') and p.signature_verifiee and p.controle='ok' and p.statut_traitement='acces_ouvert'
  ) x
 )
 select h.request_id,
        case when h.accompagnement then h.cree_le+interval '24 hours' end,
        (select min(m.cree_le) from seneve.help_messages m
         where m.request_id=h.request_id and m.auteur='equipe' and m.cree_le>=h.cree_le),
        h.annuel and h.demande_bilan
 from avantages h
 where h.accompagnement or (h.annuel and h.demande_bilan);
end
$$;
revoke all on function seneve.staff_suivi_avantages_aide() from public,anon,authenticated,service_role;
grant execute on function seneve.staff_suivi_avantages_aide() to authenticated;
