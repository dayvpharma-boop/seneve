-- SÉNEVÉ 067 — Extraits audio gratuits du livre en français et en anglais.
-- Le bucket public ne reçoit que les quatre pistes d’ouverture (01 à 04) dans chaque langue.
-- Le livre complet reste dans le bucket privé « livres » et conserve ses règles d’achat.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('livres-apercus', 'livres-apercus', true, 52428800, array['audio/mpeg'])
on conflict (id) do update
set public = true, file_size_limit = 52428800, allowed_mime_types = array['audio/mpeg'];

drop policy if exists livres_apercus_lire_admin on storage.objects;
create policy livres_apercus_lire_admin on storage.objects for select to authenticated
using (bucket_id = 'livres-apercus' and (select seneve.has_role('administrateur')));

drop policy if exists livres_apercus_deposer on storage.objects;
create policy livres_apercus_deposer on storage.objects for insert to authenticated
with check (bucket_id = 'livres-apercus'
  and (select seneve.has_role('administrateur'))
  and name ~ '^audio/(fr|en)/0[1-4]\.mp3$');

drop policy if exists livres_apercus_remplacer on storage.objects;
create policy livres_apercus_remplacer on storage.objects for update to authenticated
using (bucket_id = 'livres-apercus' and (select seneve.has_role('administrateur')))
with check (bucket_id = 'livres-apercus'
  and (select seneve.has_role('administrateur'))
  and name ~ '^audio/(fr|en)/0[1-4]\.mp3$');

drop policy if exists livres_apercus_retirer on storage.objects;
create policy livres_apercus_retirer on storage.objects for delete to authenticated
using (bucket_id = 'livres-apercus' and (select seneve.has_role('administrateur')));