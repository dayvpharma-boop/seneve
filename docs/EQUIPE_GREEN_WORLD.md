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
- **Saisie des BV** : un champ par membre pour la période affichée ; seuls les chiffres changés sont envoyés ; vide ou 0 efface.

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
