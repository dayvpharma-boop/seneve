# Équipe Green World (1er janvier 2027)

Page réservée aux administrateurs : `/admin/equipe-gw` (lien « Équipe Green World » dans le menu de l'administration, ordinateur et téléphone, affiché aux administrateurs seulement).

## Protection

- Noms, téléphones, codes et achats des membres sont dans `seneve.gw_equipe_membres`, `seneve.gw_equipe_achats` et `seneve.gw_equipe_reglages`. RLS activé, aucun droit direct pour `anon` ni `authenticated` : seules les fonctions `staff_gw_equipe*` (rôle administrateur vérifié à chaque appel par `seneve._gw_exiger_admin()`) lisent ou écrivent.
- La page vérifie aussi `staff_me()` avant d'appeler la base ; un membre simple voit « Cette page est réservée à l’administrateur ».

## Fonctions

- **Ce mois** : période avec clôture le 25 (du 26 du mois d'avant au 25), volume de l'équipe, membres actifs, nouveaux, bonus estimés, ton rang et ce qui manque pour le suivant, alertes (achat minimum du mois pas fait, 3 mois sans achat), qui monte, qui est à 70 % ou plus du rang suivant.
- **Membres** : recherche, fiche (nom, téléphone, code distributeur, parrain, date d'entrée, kit, rang déjà atteint, BV déjà cumulés, notes), filleuls, achats des 12 derniers mois, rang suivant avec chaque voie possible.
- **Arbre** : toute l'équipe par génération, avec BV du mois du membre et de son groupe.
- **Mes bonus** : estimation en BV et en dollars (valeur du BV réglable, 0,8 $ au départ).
- **Ajouter des BV** : les cases partent vides ; on tape seulement le nouvel achat, qui s'ajoute au total du mois (voir « Saisie par ajout »).

## Espace membre (ajouté le 1er janvier 2027, soir)

- L'administrateur relie une fiche au compte SÉNEVÉ du membre (fiche du membre > Espace membre > adresse e-mail ou numéro du compte). Un compte ne peut être relié qu'à une seule fiche.
- Le membre trouve « Mon suivi Green World » dans Mes réglages (le lien n'apparaît que si une fiche est reliée à son compte), adresse `/mon-suivi-gw`.
- Il y voit seulement sa fiche : rang, achats du mois et cumulés, total de son groupe, nombre de filleuls directs, ce qui lui manque pour le rang suivant, ses achats des 12 derniers mois. Jamais les noms des autres membres ni les bonus de l'administrateur.
- Le résumé est calculé par la page de l'administrateur (période en cours) à chaque ouverture ou changement, et rangé dans `seneve.gw_equipe_resumes`. Le membre le lit par `seneve.gw_equipe_mon_suivi()`, qui ne renvoie que la fiche reliée à son propre compte. Aucune table n'a de droit direct.
- Migration : `supabase/migrations/20270101220000_gw_equipe_espace_membre.sql`.
- Retour en arrière de cette partie : `drop function seneve.gw_equipe_mon_suivi(), seneve.staff_gw_equipe_resumes_publier(jsonb), seneve.staff_gw_equipe_membre_delier(uuid), seneve.staff_gw_equipe_membre_lier(uuid,text); drop table seneve.gw_equipe_resumes; alter table seneve.gw_equipe_membres drop column auth_user_id;` puis remettre `seneve._gw_equipe_membre_json` de la migration 20270101200000.

## Compte SÉNEVÉ dans la fiche (1er janvier 2027, nuit)

- Champ « E-mail ou numéro SÉNEVÉ (facultatif) » dans Nouveau membre et dans la modification d'une fiche pas encore reliée.
- Si un compte unique correspond, la fiche est reliée tout de suite. Sinon la valeur est gardée dans `compte_attendu` et la fiche se relie quand un compte avec cette adresse ou ce numéro **confirmé** existe : à l'ouverture de « Mon suivi » ou des réglages par la personne (`gw_equipe_mon_suivi()`), ou à l'ouverture de la page par l'administrateur (`staff_gw_equipe_rattacher_attendus()`).
- Migration : `supabase/migrations/20270101233000_gw_equipe_compte_attendu.sql`.
- Retour en arrière : `drop function seneve.staff_gw_equipe_rattacher_attendus(), seneve.staff_gw_equipe_compte_attendu(uuid,text), seneve._gw_equipe_compte_de(text,boolean); alter table seneve.gw_equipe_membres drop column compte_attendu;` puis remettre `_gw_equipe_membre_json` et `gw_equipe_mon_suivi` de la migration 20270101220000.

## Saisie par ajout (1er janvier 2027, nuit)

- Chaque achat saisi est une ligne datée de `seneve.gw_equipe_achat_lignes` ; le total du mois (`gw_equipe_achats`, lu par la page et l'espace membre) est toujours la somme des lignes, recalculée par la base.
- `staff_gw_equipe_bv_ajouter(periode, [{membre_id, bv}])` ajoute ; `staff_gw_equipe_achat_retirer(ligne_id)` retire un achat saisi par erreur (fiche du membre > Achats du mois > Retirer, avec confirmation). Aucune fonction ne remplace un total.
- Les totaux saisis avant ce changement sont repris comme une première ligne (`reprise = true`, « Total déjà enregistré »). L'ancienne `staff_gw_equipe_bv_enregistrer` répond « La saisie des BV a changé : actualise SÉNEVÉ. »
- Migration : `supabase/migrations/20270101234500_gw_equipe_achat_lignes.sql`.
- Retour en arrière (les totaux restent) : `drop function seneve.staff_gw_equipe_achat_retirer(uuid), seneve.staff_gw_equipe_bv_ajouter(date,jsonb), seneve._gw_equipe_total_recalculer(uuid,date); drop table seneve.gw_equipe_achat_lignes;` puis remettre `staff_gw_equipe()` et `staff_gw_equipe_bv_enregistrer` de la migration 20270101200000.

## Règles appliquées (src/lib/equipe-gw.ts)

- 1★ kit ; 2★ 80 BV personnels cumulés ; 3★ 250 ; 4★ à 8★ : 3 réseaux directs avec un (k-1)★ et CBV, ou 2 réseaux et CBV double, ou BV personnels cumulés (seuils de la brochure). Chaque rang suppose le précédent. Un rang n'est jamais retiré, et le « rang déjà atteint » saisi sert de plancher.
- Achat minimum du mois : 10 BV (3★, 4★), 20 (5★), 30 (6★), 40 (7★), 50 (8★). Sans lui, aucun bonus mensuel n'est estimé.
- Bonus direct : 5 / 20 / 25 / 30 / 35 / 40 / 45 % (2★ à 8★) des achats personnels du mois.
- Parrainage exceptionnel : premier achat d'un nouveau (1 à 80 BV), 20 % (2★) ou 41 % (3★ et plus) en 1re génération, puis 1 % par génération jusqu'à la limite du rang.

### Hypothèses (marquées « estimation » dans la page)

- CBV = BV personnels cumulés du membre plus ceux de tout son groupe. Un réseau « avec un 3★ » est une branche directe qui contient au moins un 3★ à n'importe quelle profondeur.
- Bonus indirect = différentiel : sur chaque achat de l'équipe, ton % moins le plus haut % placé entre toi et l'acheteur (lui compris).
- Leadership : GBV = BV du mois de tout ton groupe ; SSD = membre de ton aval de rang égal ou supérieur au tien ; GBV d'un SSD = BV du mois de son groupe jusqu'au SSD suivant. 6★ : au moins un département éligible (branche directe avec un 3★ et 2 000 BV dans le mois).
- Non estimés : marge de vente au détail, bonus d'honneur, prix spéciaux, écart TNBV.

Ces chiffres ne sont jamais ce que Green World paiera.

## Vérification

- `src/test/equipe-gw.test.ts` : cas calculés à la main, plus 40 équipes fictives recoupées avec une seconde implémentation écrite à part (`scripts/verification/equipe-gw-reference.py`, qui régénère `src/test/equipe-gw-reference.json`).
- `src/test/admin-equipe-gw.test.tsx` : accès (déconnecté, membre simple, refus de la base), première fiche, onglets, saisie, fiche membre, cadre ordinateur.

## Mise en place

1. Migration `supabase/migrations/20270101200000_gw_equipe.sql` sur seneve-prod (elle réutilise `seneve._gw_exiger_admin()` de la migration des protocoles).
2. Publier le site (fusion sur `main`).

## Retour en arrière

- Site : `git revert` du commit de fusion.
- Base (efface aussi les membres et achats saisis) :
  `drop function seneve.staff_gw_equipe_reglages_enregistrer(numeric), seneve.staff_gw_equipe_bv_enregistrer(date,jsonb), seneve.staff_gw_equipe_membre_supprimer(uuid), seneve.staff_gw_equipe_membre_enregistrer(uuid,timestamptz,text,text,text,uuid,date,boolean,integer,numeric,text,boolean), seneve.staff_gw_equipe(), seneve._gw_equipe_membre_json(seneve.gw_equipe_membres); drop table seneve.gw_equipe_achats, seneve.gw_equipe_reglages, seneve.gw_equipe_membres;`
