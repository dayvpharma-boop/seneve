# Confirmation WhatsApp après suppression du compte

Décision du 01/12/2026 : ajouter la confirmation manquante pour les comptes WhatsApp sans e-mail. La suppression elle-même reste soumise aux contrôles administratifs existants. Aucune suppression réelle n'est nécessaire pour déployer cette fonction.

## Comportement

- Déclencheur AFTER DELETE sur auth.users : la tâche et la suppression sont dans la même transaction. Un échec ou retour arrière ne laisse aucun message à envoyer.
- Un compte possédant une adresse e-mail conserve la confirmation e-mail existante ; aucun second message WhatsApp.
- Seul un numéro confirmé est utilisé. Une remise de code prouvée par le webhook WhatsApp dans les 23 h 55 précédentes est requise et doit être postérieure à la création du compte. Aucune extrapolation depuis une simple saisie de numéro.
- FR : « Ton compte SÉNEVÉ a bien été supprimé. Tu ne peux plus te connecter avec ce compte. »
- EN : « Your SÉNEVÉ account has been deleted. You can no longer sign in with this account. »
- Une seule tentative par suppression : réservation atomique, préparation consommable une seule fois, aucun nouvel essai automatique si le résultat est incertain.
- Une nouvelle inscription avec le même numéro avant préparation annule la confirmation devenue ambiguë.

## Limite actuelle du canal

Hors conversation récente, la tâche est annulée avec la raison « Conversation WhatsApp fermée : modèle approuvé requis ». Aucun envoi libre interdit n'est tenté. La prise en charge hors fenêtre reste à réaliser après disponibilité d'un modèle transactionnel approuvé dans les deux langues ; aucun modèle approuvé n'a été présumé. Les textes ci-dessus sont prêts pour cette soumission.

## Exécution et confidentialité

Le workflow existant `SÉNEVÉ — Accueil WhatsApp du compte` (o4EpQahtABjuP15X) est réutilisé, sans renommage de workflow, nœud ou RPC. Ses trois RPC existants traitent désormais également le type `compte_supprime_whatsapp`. L'accueil reste inchangé et possède toujours son propre interrupteur.

Le numéro est dans `seneve_private.suppression_whatsapp_destinations`, inaccessible à anon/authenticated, jamais dans `seneve.jobs.charge`. Il expire après 15 minutes ou avant fermeture de fenêtre. Il est effacé dès la préparation, à la désactivation ou au prochain passage de nettoyage après expiration. Une panne du worker peut retarder cette purge physique. Les données de sortie n8n suivent sa politique de conservation existante ; cette extension n'efface pas les anciennes exécutions.

`terminee` signifie accepté par l'API WhatsApp (identifiant fournisseur obtenu), pas preuve de réception sur le téléphone. `a_examiner` n'entraîne aucune nouvelle tentative automatique. Aucune notification rétroactive des suppressions antérieures.

## Vérification et retour arrière

Les définitions des trois RPC de production ont été sauvegardées dans `supabase/retours/confirmation_suppression_whatsapp.sql` avant modification. Le retour arrière désactive le déclencheur, restaure le worker précédent et purge les destinations en attente ; il ne restaure aucun compte supprimé.

Recettes SQL sous transaction annulée : suppression administrative d'identités fictives, annulation transactionnelle, FR/EN, préparation unique, maintien de l'e-mail seul, numéro non confirmé, fenêtre fermée, réinscription, expiration et droits. Les recettes préexistantes d'accueil et de gestion de numéro doivent également passer.

Activation après installation et recette :

```sql
update seneve_private.suppression_whatsapp_config set actif=true where id;
```

Arrêt réversible des nouveaux départs : même requête avec `actif=false`. Les contrôles avant envoi l'appliquent aux tâches en attente ; un appel déjà remis au fournisseur ne peut pas être rappelé.
