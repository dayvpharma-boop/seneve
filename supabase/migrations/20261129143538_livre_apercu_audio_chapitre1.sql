-- Le chapitre 1 audio complet rejoint l’ouverture gratuite en français et en anglais.
-- Aucun changement au coffre privé, aux accès acheteurs ou aux aperçus PDF.
alter policy livres_apercus_deposer on storage.objects
with check (bucket_id = 'livres-apercus'
  and (select seneve.has_role('administrateur'))
  and name ~ '^audio/(fr|en)/0[1-5]\.mp3$');

alter policy livres_apercus_remplacer on storage.objects
with check (bucket_id = 'livres-apercus'
  and (select seneve.has_role('administrateur'))
  and name ~ '^audio/(fr|en)/0[1-5]\.mp3$');
