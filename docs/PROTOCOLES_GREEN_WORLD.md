# Protocoles Green World et ordonnances (1er janvier 2027)

Page réservée aux administrateurs : `/admin/protocoles` (liens « Protocoles Bethesda », nom depuis le 2 janvier 2027, dans le menu de l'administration, ordinateur et téléphone, affichés aux administrateurs seulement).

## Protection

- Le contenu des protocoles n'est **pas** dans ce dépôt public ni dans le site publié. Il est rangé dans la table `seneve.gw_contenu` et n'en sort que par `seneve.staff_gw_contenu()`, qui refuse tout compte non administrateur (erreur 42501).
- Les ordonnances (données de santé) sont dans `seneve.gw_ordonnances`. RLS activé, aucun droit direct pour `anon` ni `authenticated` : seules les fonctions `staff_gw_*` (rôle administrateur vérifié à chaque appel) lisent ou écrivent.
- La page vérifie aussi `staff_me()` avant d'afficher quoi que ce soit ; un membre simple voit « Cette page est réservée à l'administrateur ».

## Fonctions

- Recherche, 12 problèmes et leurs profils en 4 étapes, durées, quantités, catalogue, règles, choix Auto / Clair / Sombre (repris de la page du 1er janvier, isolés dans une ombre « shadow DOM » pour ne pas toucher aux styles de SÉNEVÉ).
- Impression : ordonnance A4 d'une page (jsPDF 2.5.1, licence MIT, `public/vendor/`, chargé seulement sur cette page), ouverte dans un nouvel onglet pour Imprimer ou Partager, avec un lien « Télécharger » de secours.
- Chaque ordonnance imprimée est enregistrée (patient, âge, date, problème, profil, protocole complet, en-tête du cabinet, remarques). Onglet **Historique** : patients reçus (même nom = même patient), ordonnances, patients du mois, tableau par mois, recherche par nom, fiche modifiable, réimpression, suppression.
- Le bouton « Composer » de la page d'origine (qui demandait à Claude) n'existe pas ici.

## Mise en place

1. Migration `supabase/migrations/20270101150000_gw_protocoles_ordonnances.sql` sur seneve-prod.
2. Charger le contenu (fichier privé, hors dépôt) dans `seneve.gw_contenu`.
3. Publier le site (fusion sur `main`).

Sans l'étape 2, la page affiche « Les protocoles ne sont pas encore installés dans SÉNEVÉ ».

## Retour en arrière

- Site : `git revert` du commit de fusion.
- Base (efface aussi les ordonnances enregistrées) :
  `drop function seneve.staff_gw_statistiques(), seneve.staff_gw_ordonnances(text,integer), seneve.staff_gw_ordonnance(uuid), seneve.staff_gw_ordonnance_supprimer(uuid), seneve.staff_gw_ordonnance_modifier(uuid,timestamptz,text,text,date,text), seneve.staff_gw_ordonnance_enregistrer(text,text,date,text,text,jsonb,jsonb,text), seneve.staff_gw_contenu(), seneve._gw_resume(seneve.gw_ordonnances), seneve._gw_exiger_admin(), seneve._gw_nom_patient(text); drop table seneve.gw_ordonnances, seneve.gw_contenu;`

## Poids du patient (1er janvier 2027)
Migration `20270101210000_gw_ordonnances_poids.sql` : colonne `patient_poids` (texte, vide par défaut), reprise du poids déjà gardé dans `protocole.poids`, et paramètre `p_patient_poids` ajouté à `staff_gw_ordonnance_enregistrer` et `staff_gw_ordonnance_modifier` (avec une valeur par défaut, donc les anciens appels marchent encore). Retour en arrière : recréer les deux fonctions sans ce paramètre, puis `alter table seneve.gw_ordonnances drop column patient_poids;`.

## Protocoles du cabinet (2 janvier 2027)
Nom de la page : « Protocoles Bethesda ». Les protocoles Green World ne changent pas.
- **Mes produits** (`#mes-produits`, `#produit/<id>`) : nom, forme, contenu d'une boîte, quantité par prise, prises par jour, heures, jours de la semaine, moment ; reprise possible d'un produit du catalogue (dose de la fiche lue, à vérifier).
- **Protocole vierge** (`#mon-protocole/nouveau`) : étapes Détox 14 j, Attaque 30 j, Consolidation 30 j, Entretien 30 j (titres et durées modifiables, étapes ajoutées ou retirées). Chaque produit choisi donne sa dose, ses heures, ses jours et ses boîtes ; réglages modifiables pour une étape seulement. « Boîtes à prévoir » additionne les étapes et multiplie par le nombre de cures (une cure = tout le protocole).
- Calculs dans `src/protocoles/perso-calcul.ts` : jours de prise = durée × jours cochés / 7 (arrondi au-dessus) ; boîtes = unités / contenu d'une boîte (arrondi au-dessus).
- Impression et historique comme les autres ordonnances (`protocole.perso = true`, section « Boîtes à prévoir » au PDF).
- Base : migration `20270102120000_gw_protocoles_perso.sql`, tables `seneve.gw_produits_perso` et `seneve.gw_protocoles_perso` (RLS, aucun droit direct), fonctions `staff_gw_perso`, `staff_gw_produit_perso_enregistrer/_supprimer`, `staff_gw_protocole_perso_enregistrer/_supprimer` (rôle administrateur vérifié).
- Retour en arrière : `drop function seneve.staff_gw_perso(), seneve.staff_gw_produit_perso_enregistrer(uuid,timestamptz,text,jsonb), seneve.staff_gw_produit_perso_supprimer(uuid), seneve.staff_gw_protocole_perso_enregistrer(uuid,timestamptz,text,jsonb), seneve.staff_gw_protocole_perso_supprimer(uuid); drop table seneve.gw_protocoles_perso, seneve.gw_produits_perso;`
