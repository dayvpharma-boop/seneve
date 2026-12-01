# Accueil WhatsApp et e-mail d'achat

Décisions du 1er décembre 2026 : un seul message après confirmation d'un nouveau compte WhatsApp, dans la langue de l'inscription ; aucune mention du prestataire de paiement ; liens de vidéos française et anglaise ajoutés plus tard au même message. Pas de renvoi à chaque connexion.

## Préparation réalisée

- Réglages : rubrique « E-mail pour mes achats », ajout et confirmation au compte existant, sans création/fusion de comptes. Conservation du numéro WhatsApp et de la progression. Lien direct depuis Offres & Accès, y compris la page paiement.
- Réutilisation du même formulaire pour retirer ensuite le numéro WhatsApp. Relire le compte avant mutation protège contre un changement de session ou un e-mail confirmé dans un autre onglet.
- Inscription WhatsApp : notice d'un message de confirmation et de démarrage unique ; elle n'inscrit à aucun rappel de programme.
- Déclencheur sur la première confirmation effective du téléphone d'un nouveau compte sans e-mail. Les anciens comptes, les connexions suivantes et l'ajout d'un numéro à un compte e-mail ne reçoivent pas l'accueil.
- Configuration privée et accès service uniquement. Migration installée désactivée (`actif=false`) ; aucune reprise des anciens comptes. Vidéos nulles : aucune rubrique vide et aucun faux lien.
- Aucun second accueil e-mail pour le même événement déjà accueilli par WhatsApp.
- File unique par identifiant Auth. Réservation atomique, puis relecture juste avant l'envoi du téléphone confirmé et de la preuve de conversation WhatsApp dans les dernières 23 h 55. Un numéro retiré/remplacé ou un compte supprimé annule l'envoi.
- Le message contient un lien vers les réglages, dans la langue de l'inscription. Plus tard, les deux vidéos facultatives s'ajoutent dans ce même texte.
- Aucune reprise automatique d'un envoi incertain. Après un début d'envoi, une seconde préparation ne renvoie aucun destinataire. Un accusé API stocke son identifiant ; il ne constitue pas une preuve de livraison sur le téléphone.

## Flux n8n préparé, non publié

Nom : SÉNEVÉ — Accueil WhatsApp du compte.
Identifiant : o4EpQahtABjuP15X.
Vérification sans destinataire : exécution 118235, Succeeded, 526 ms. Configuration d'envoi désactivée ; seuls le déclencheur et la réservation ont été exécutés, aucun message WhatsApp envoyé.

Chaîne : Chaque minute / Vérification manuelle → Réserver les accueils → Préparer l’accueil → Envoyer l’accueil unique → Noter le résultat.

Les connexions Supabase et WhatsApp déjà configurées ont été réutilisées dans l'interface. Le modèle JSON dans scripts/n8n conserve uniquement des espaces réservés pour les références de connexion ; il ne contient aucun secret.

## Activation ultérieure

1. Publier l'interface avec la rubrique `#email-achats` et la notice d'inscription.
2. Publier le workflow dédié et activer `seneve_private.accueil_whatsapp_config.actif` lorsque l'ouverture est décidée. Aucun workflow existant ne doit être renommé ni remplacé.
4. Pour les vidéos, fournir des liens HTTPS, puis renseigner `video_fr` et `video_en`. Rien n'est renvoyé aux comptes déjà accueillis.

Retour arrière : désactiver le workflow, remettre `actif=false`, puis revenir au commit précédent de l'interface. Le fichier supabase/retours/accueil_whatsapp_unique.sql retire les nouvelles fonctions et le déclencheur. Conserver les preuves d'accueil déjà envoyé ; ne pas les supprimer pour éviter un renvoi lors d'une réinstallation.

## Limites

La réception effective d'un accueil sur un téléphone n'a pas été testée : aucun envoi réel n'a été autorisé ou déclenché pendant cette construction. Le parcours de confirmation e-mail utilise l'API Auth existante ; sa réception doit être vérifiée sur le compte pilote. Un paiement confirmé et ses droits restent distincts de la confirmation de l'e-mail.

## Résultats de validation

- Suite générale : 198 fichiers, 1 412 tests réussis.
- Après ajout de la reprise du lien e-mail à travers la connexion : 94 tests ciblés réussis (8 fichiers), dont reprise FR/EN et refus de changement de compte pendant l'ajout.
- TypeScript et construction de production vérifiés.
- SQL : recette avec données fictives, entièrement annulée ; déclenchement après confirmation, unicité, aucune répétition e-mail, textes FR/EN, vidéos absentes/présentes, changement de numéro, arrêt et permissions vérifiés.
- n8n : exécution sans destinataire 118235 réussie ; le workflow demeure non publié et la configuration d'envoi désactivée.
- Conseils sécurité consultés après installation : aucun accès direct participant au paramétrage privé ; l'absence de politique RLS sur cette table est volontaire. Les avertissements pg_net et mots de passe compromis existaient avant le changement.
