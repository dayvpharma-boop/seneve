-- Protocoles Green World et ordonnances du cabinet (1er janvier 2027).
-- Réservé aux administrateurs : aucune politique RLS ne donne accès aux tables ; seules les fonctions
-- staff_gw_* (qui vérifient le rôle administrateur) les lisent ou les écrivent.
-- Le contenu des protocoles n'est PAS dans ce dépôt public : il est chargé à part dans seneve.gw_contenu.
-- Les ordonnances contiennent des données de santé : jamais visibles des participants ni du public.

create table seneve.gw_contenu (
  contenu_id smallint primary key default 1 check (contenu_id = 1),
  donnees jsonb not null check (jsonb_typeof(donnees) = 'object'),
  version text not null,
  modifie_le timestamptz not null default clock_timestamp()
);

create table seneve.gw_ordonnances (
  ordonnance_id uuid primary key default gen_random_uuid(),
  cree_le timestamptz not null default clock_timestamp(),
  modifie_le timestamptz not null default clock_timestamp(),
  cree_par uuid not null,
  patient_nom text not null default '' check (length(patient_nom) <= 120),
  patient_age text not null default '' check (length(patient_age) <= 20),
  date_ordonnance date not null,
  probleme text not null check (length(probleme) between 1 and 200),
  profil text not null default '' check (length(profil) <= 300),
  protocole jsonb not null check (jsonb_typeof(protocole) = 'object' and pg_column_size(protocole) < 200000),
  cabinet jsonb not null default '{}'::jsonb check (jsonb_typeof(cabinet) = 'object' and pg_column_size(cabinet) < 4000),
  remarques text not null default '' check (length(remarques) <= 2000)
);
create index gw_ordonnances_date on seneve.gw_ordonnances(date_ordonnance desc, cree_le desc);

alter table seneve.gw_contenu enable row level security;
alter table seneve.gw_ordonnances enable row level security;
revoke all on seneve.gw_contenu, seneve.gw_ordonnances from public, anon, authenticated;

-- Nom ramené à une forme simple pour compter les patients distincts (casse, accents, espaces).
create function seneve._gw_nom_patient(p_nom text)
returns text language sql immutable set search_path = '' as $f$
  select nullif(regexp_replace(lower(translate(btrim(coalesce(p_nom,'')),
    'ÀÁÂÃÄÅàáâãäåÇçÈÉÊËèéêëÌÍÎÏìíîïÑñÒÓÔÕÖòóôõöÙÚÛÜùúûüÝýÿ',
    'AAAAAAaaaaaaCcEEEEeeeeIIIIiiiiNnOOOOOoooooUUUUuuuuYyy')), '\s+', ' ', 'g'), '')
$f$;
revoke all on function seneve._gw_nom_patient(text) from public, anon, authenticated;

create function seneve._gw_exiger_admin()
returns uuid language plpgsql stable security definer set search_path = '' as $f$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not seneve.has_role('administrateur') then
    raise exception 'Accès réservé aux administrateurs.' using errcode = '42501';
  end if;
  return v_uid;
end $f$;
revoke all on function seneve._gw_exiger_admin() from public, anon, authenticated;

create function seneve.staff_gw_contenu()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare v jsonb;
begin
  perform seneve._gw_exiger_admin();
  select donnees into v from seneve.gw_contenu where contenu_id = 1;
  if v is null then
    raise exception 'Les protocoles ne sont pas encore chargés.' using errcode = 'P0002';
  end if;
  return v;
end $f$;

create function seneve._gw_resume(o seneve.gw_ordonnances)
returns jsonb language sql stable set search_path = '' as $f$
  select jsonb_build_object('ordonnance_id', o.ordonnance_id, 'cree_le', o.cree_le, 'modifie_le', o.modifie_le,
    'patient_nom', o.patient_nom, 'patient_age', o.patient_age, 'date_ordonnance', o.date_ordonnance,
    'probleme', o.probleme, 'profil', o.profil, 'remarques', o.remarques)
$f$;
revoke all on function seneve._gw_resume(seneve.gw_ordonnances) from public, anon, authenticated;

create function seneve.staff_gw_ordonnance_enregistrer(
  p_patient_nom text, p_patient_age text, p_date date, p_probleme text, p_profil text,
  p_protocole jsonb, p_cabinet jsonb, p_remarques text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $f$
declare v_uid uuid := seneve._gw_exiger_admin(); v seneve.gw_ordonnances;
begin
  insert into seneve.gw_ordonnances(cree_par, patient_nom, patient_age, date_ordonnance, probleme, profil, protocole, cabinet, remarques)
  values (v_uid, btrim(coalesce(p_patient_nom,'')), btrim(coalesce(p_patient_age,'')), coalesce(p_date, current_date),
    btrim(p_probleme), btrim(coalesce(p_profil,'')), p_protocole, coalesce(p_cabinet,'{}'::jsonb), btrim(coalesce(p_remarques,'')))
  returning * into v;
  return seneve._gw_resume(v);
end $f$;

create function seneve.staff_gw_ordonnance_modifier(
  p_ordonnance_id uuid, p_modifie_le timestamptz, p_patient_nom text, p_patient_age text, p_date date, p_remarques text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $f$
declare v seneve.gw_ordonnances;
begin
  perform seneve._gw_exiger_admin();
  update seneve.gw_ordonnances set patient_nom = btrim(coalesce(p_patient_nom,'')), patient_age = btrim(coalesce(p_patient_age,'')),
    date_ordonnance = coalesce(p_date, date_ordonnance), remarques = btrim(coalesce(p_remarques,'')), modifie_le = clock_timestamp()
  where ordonnance_id = p_ordonnance_id and modifie_le = p_modifie_le
  returning * into v;
  if v.ordonnance_id is null then
    raise exception 'Cette ordonnance a été modifiée entre-temps. Recharge la page.' using errcode = '40001';
  end if;
  return seneve._gw_resume(v);
end $f$;

create function seneve.staff_gw_ordonnance_supprimer(p_ordonnance_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $f$
begin
  perform seneve._gw_exiger_admin();
  delete from seneve.gw_ordonnances where ordonnance_id = p_ordonnance_id;
end $f$;

create function seneve.staff_gw_ordonnance(p_ordonnance_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare v seneve.gw_ordonnances;
begin
  perform seneve._gw_exiger_admin();
  select * into v from seneve.gw_ordonnances where ordonnance_id = p_ordonnance_id;
  if v.ordonnance_id is null then return null; end if;
  return seneve._gw_resume(v) || jsonb_build_object('protocole', v.protocole, 'cabinet', v.cabinet);
end $f$;

-- Liste (200 au plus, les plus récentes d'abord), avec recherche par nom de patient.
create function seneve.staff_gw_ordonnances(p_recherche text default null, p_limite integer default 200)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare v_q text := seneve._gw_nom_patient(p_recherche); v_lim integer := greatest(1, least(coalesce(p_limite,200), 500));
begin
  perform seneve._gw_exiger_admin();
  return coalesce((select jsonb_agg(seneve._gw_resume(o) order by o.date_ordonnance desc, o.cree_le desc)
    from (select * from seneve.gw_ordonnances o
          where v_q is null or position(v_q in coalesce(seneve._gw_nom_patient(o.patient_nom),'')) > 0
          order by o.date_ordonnance desc, o.cree_le desc limit v_lim) o), '[]'::jsonb);
end $f$;

-- Compteurs : ordonnances, patients distincts (même nom = même patient), par mois (12 derniers mois avec activité).
create function seneve.staff_gw_statistiques()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
begin
  perform seneve._gw_exiger_admin();
  return jsonb_build_object(
    'ordonnances', (select count(*) from seneve.gw_ordonnances),
    'patients', (select count(distinct seneve._gw_nom_patient(patient_nom)) from seneve.gw_ordonnances),
    'sans_nom', (select count(*) from seneve.gw_ordonnances where seneve._gw_nom_patient(patient_nom) is null),
    'par_mois', coalesce((select jsonb_agg(jsonb_build_object('mois', m.mois, 'ordonnances', m.n, 'patients', m.p) order by m.mois desc)
      from (select to_char(date_trunc('month', date_ordonnance), 'YYYY-MM') as mois, count(*) as n,
                   count(distinct seneve._gw_nom_patient(patient_nom)) as p
            from seneve.gw_ordonnances group by 1 order by 1 desc limit 12) m), '[]'::jsonb));
end $f$;

revoke all on function seneve.staff_gw_contenu(), seneve.staff_gw_ordonnance_enregistrer(text,text,date,text,text,jsonb,jsonb,text),
  seneve.staff_gw_ordonnance_modifier(uuid,timestamptz,text,text,date,text), seneve.staff_gw_ordonnance_supprimer(uuid),
  seneve.staff_gw_ordonnance(uuid), seneve.staff_gw_ordonnances(text,integer), seneve.staff_gw_statistiques()
  from public, anon;
grant execute on function seneve.staff_gw_contenu(), seneve.staff_gw_ordonnance_enregistrer(text,text,date,text,text,jsonb,jsonb,text),
  seneve.staff_gw_ordonnance_modifier(uuid,timestamptz,text,text,date,text), seneve.staff_gw_ordonnance_supprimer(uuid),
  seneve.staff_gw_ordonnance(uuid), seneve.staff_gw_ordonnances(text,integer), seneve.staff_gw_statistiques()
  to authenticated;
