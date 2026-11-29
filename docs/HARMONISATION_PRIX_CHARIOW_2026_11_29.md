# Harmonisation des prix Chariow — 29 novembre 2026

Décision de Dr Justin : reprendre les prix actuels de Chariow sur le site, dans l’application et dans Google Sheets. FR et EN : PDF 5 USD, audio 10 USD, Sénevé mensuel 1 USD. L’annuel Sénevé reste à 50 USD ; aucune économie annuelle ne doit être annoncée pour cette formule. Les autres prix restent inchangés. Valeur séparée PDF + audio + formations 30/90 jours : 143 USD.

## Sources et périmètre

- Montants lus au paiement Chariow en USD, pays RDC, sans achat.
- Application : `seneve.offers` sur seneve-prod et écran des abonnements.
- WordPress : pages 399, 402, 410 et 412, prix affichés, FAQ, liens WhatsApp et panier local.
- Sheets « Écosystème IA — Dr Justin Tshims » : `    CATALOGUE_OFFRES` et `PROGRAMMES`. Noms d’onglets et identifiants conservés.
- 14 offres ajoutées : 12 abonnements et les 2 offres gratuites Habitudes & Défis.
- 8 programmes ajoutés : Continuité mois 1, 2 et 3 FR/EN et Habitudes & Défis FR/EN. Import des métadonnées existantes de production ; aucun contenu rédigé ni publication déclenchée. Nouvelles lignes en brouillon, horaires inconnus laissés vides. Les offres d’abonnement sans programme_id restent sans programme_id.
- n8n : accès arrêté sur l’écran de connexion, configuration non modifiée et dépendances internes non vérifiées.

## Sauvegardes et retour arrière

Copie complète Sheets avant intervention : https://docs.google.com/spreadsheets/d/1-JyhWPvHVj4Q8XuSriKtbeUrKjz4VFBJcAH67XnbutQ/edit

Sauvegarde JSON du catalogue Supabase, des deux onglets et des quatre pages WordPress : `sauvegarde_prix_chariow_2026-11-29.json` remise avec l’intervention. Elle ne contient ni compte participant ni paiement.

Pour annuler les prix Supabase, vérifier d’abord les prix actuels puis restaurer uniquement les six lignes modifiées :

```sql
begin;
update seneve.offers set prix=2.99 where offre_id in ('LIVRE_PDF_FR','LIVRE_PDF_EN') and prix=5;
update seneve.offers set prix=4.99 where offre_id in ('LIVRE_AUDIO_FR','LIVRE_AUDIO_EN') and prix=10;
update seneve.offers set prix=5 where offre_id in ('ABONNEMENT_SENEVE_MOIS_FR','ABONNEMENT_SENEVE_MOIS_EN') and prix=1;
commit;
```

Sheets : restaurer les quatre prix concernés depuis la copie ; supprimer seulement les 14 offres et 8 programmes ajoutés après comparaison par ID. Ne pas remplacer le classeur entier si d’autres données ont changé. WordPress : restaurer le post_content des quatre pages depuis le JSON ou leurs révisions, puis vérifier les pages publiques. Code : annuler le commit d’harmonisation puis laisser les contrôles et le déploiement se terminer. Aucun achat, droit, inscription ou historique n’a été migré.
