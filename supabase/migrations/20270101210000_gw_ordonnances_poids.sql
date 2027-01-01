-- Poids du patient sur les ordonnances Green World (1er janvier 2027, demandé par l'administrateur).
-- Colonne à part pour pouvoir le corriger depuis l'historique. Les anciennes ordonnances reprennent
-- le poids gardé jusqu'ici dans le protocole enregistré (protocole.poids).
alter table seneve.gw_ordonnances add column if not exists patient_poids text not null default '';
update seneve.gw_ordonnances set patient_poids = btrim(protocole->>'poids')
  where patient_poids = '' and coalesce(btrim(protocole->>'poids'), '') <> '';

create or replace function seneve._gw_resume(o seneve.gw_ordonnances)
returns jsonb language sql stable set search_path = '' as $f$
  select jsonb_build_object('ordonnance_id', o.ordonnance_id, 'cree_le', o.cree_le, 'modifie_le', o.modifie_le,
    'patient_nom', o.patient_nom, 'patient_age', o.patient_age, 'patient_poids', o.patient_poids, 'date_ordonnance', o.date_ordonnance,
    'probleme', o.probleme, 'profil', o.profil, 'remarques', o.remarques)
$f$;
revoke all on function seneve._gw_resume(seneve.gw_ordonnances) from public, anon, authenticated;

drop function seneve.staff_gw_ordonnance_enregistrer(text,text,date,text,text,jsonb,jsonb,text);
create function seneve.staff_gw_ordonnance_enregistrer(
  p_patient_nom text, p_patient_age text, p_date date, p_probleme text, p_profil text,
  p_protocole jsonb, p_cabinet jsonb, p_remarques text, p_patient_poids text default '')
returns jsonb language plpgsql volatile security definer set search_path = '' as $f$
declare v_uid uuid := seneve._gw_exiger_admin(); v seneve.gw_ordonnances;
begin
  insert into seneve.gw_ordonnances(cree_par, patient_nom, patient_age, patient_poids, date_ordonnance, probleme, profil, protocole, cabinet, remarques)
  values (v_uid, btrim(coalesce(p_patient_nom,'')), btrim(coalesce(p_patient_age,'')), btrim(coalesce(p_patient_poids,'')), coalesce(p_date, current_date),
    btrim(p_probleme), btrim(coalesce(p_profil,'')), p_protocole, coalesce(p_cabinet,'{}'::jsonb), btrim(coalesce(p_remarques,'')))
  returning * into v;
  return seneve._gw_resume(v);
end $f$;

drop function seneve.staff_gw_ordonnance_modifier(uuid,timestamptz,text,text,date,text);
create function seneve.staff_gw_ordonnance_modifier(
  p_ordonnance_id uuid, p_modifie_le timestamptz, p_patient_nom text, p_patient_age text, p_date date, p_remarques text,
  p_patient_poids text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $f$
declare v seneve.gw_ordonnances;
begin
  perform seneve._gw_exiger_admin();
  update seneve.gw_ordonnances set patient_nom = btrim(coalesce(p_patient_nom,'')), patient_age = btrim(coalesce(p_patient_age,'')),
    patient_poids = coalesce(btrim(p_patient_poids), patient_poids),
    date_ordonnance = coalesce(p_date, date_ordonnance), remarques = btrim(coalesce(p_remarques,'')), modifie_le = clock_timestamp()
  where ordonnance_id = p_ordonnance_id and modifie_le = p_modifie_le
  returning * into v;
  if v.ordonnance_id is null then
    raise exception 'Cette ordonnance a été modifiée entre-temps. Recharge la page.' using errcode = '40001';
  end if;
  return seneve._gw_resume(v);
end $f$;

revoke all on function seneve.staff_gw_ordonnance_enregistrer(text,text,date,text,text,jsonb,jsonb,text,text),
  seneve.staff_gw_ordonnance_modifier(uuid,timestamptz,text,text,date,text,text) from public, anon;
grant execute on function seneve.staff_gw_ordonnance_enregistrer(text,text,date,text,text,jsonb,jsonb,text,text),
  seneve.staff_gw_ordonnance_modifier(uuid,timestamptz,text,text,date,text,text) to authenticated;
