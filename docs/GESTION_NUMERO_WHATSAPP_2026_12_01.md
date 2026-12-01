# Gestion du numéro de connexion WhatsApp

Décision : Dr Justin a accepté le 01/12/2026 l'ajout du changement et du retrait du numéro dans les réglages, ainsi que la suppression administrative des comptes créés avec un numéro.

## Réalisé

- Réglages → Se connecter avec WhatsApp : changer le numéro avec le parcours OTP existant ; annulation sans changer le numéro actuel.
- Retrait : confirmation du numéro complet ; e-mail vérifié et sans changement en attente obligatoire côté serveur. Le participant, ses droits et sa progression restent identiques.
- Un compte sans e-mail peut en ajouter un au même compte. Il suit le lien de confirmation puis revient vérifier le statut.
- Ancienne liaison révoquée et codes de liaison supprimés lors du retrait ou du remplacement effectif du numéro. Consentements WhatsApp retirés sans transfert au nouveau numéro. Communications WhatsApp planifiées/en erreur annulées. Un message déjà remis au fournisseur ne peut pas être rappelé.
- Administration → Participants : recherche exacte par e-mail ou numéro de connexion, puis suppression du compte identifié par UUID après confirmation. Contrôle administrateur et interdiction de supprimer son propre compte ou un membre de l'équipe conservés.
- Compatibilité de la fonction administrative par e-mail préservée. Aucun e-mail de suppression créé si le compte n'a pas d'adresse.
- Aucun prix, contenu, workflow ou ID de programme renommé.

## Vérifications

- TypeScript sans erreur ; construction de production réussie.
- Suite générale : 196 fichiers / 1404 tests réussis, puis 2 tests dédiés à la nouvelle recherche administrative réussis.
- Service hors connexion : 17 tests réussis.
- SQL : fonctions installées temporairement dans une transaction sur le schéma réel de seneve-prod ; fixtures uniquement, rollback intégral. Vérifiés : refus sans e-mail, refus e-mail non vérifié, confirmation erronée, maintien du participant et de l'identité e-mail, retrait idempotent, révocation de l'ancien canal après changement, recherche administrateur uniquement, suppression téléphone sans e-mail, compatibilité suppression e-mail et droits anonymes.
- Les garde-fous sont côté serveur ; les appels ne contiennent aucun identifiant cible pour le retrait personnel.
- Conseils sécurité Supabase consultés avant installation : notifications préexistantes sur pg_net dans public et protection contre mots de passe compromis ; aucune nouvelle table exposée.

## Limites à vérifier en réel

Le contrôle visuel par navigateur local est bloqué : Chromium n'est pas installé et son téléchargement est refusé par le réseau (403). Le parcours réel de réception du code WhatsApp et du lien e-mail n'a pas été exécuté sur un compte personnel. Les changements de numéro utilisent l'API OTP existante. Aucune personne réelle ni aucun message sortant n'ont été utilisés pour les tests.

Les copies dans Sheets, n8n ou les sauvegardes externes ne sont pas effacées par cette fonction. Les communications déjà en cours d'envoi nécessitent le contrôle d'éligibilité juste avant envoi prévu dans le projet ; ce correctif ne modifie pas ces workflows externes.

## Sauvegarde et restauration

Point de départ Git : 623b3379741d6effbcbed6db22e235720a528b3a. La définition de suppression en production a été relue et correspond au fichier seneve_055_suppression_compte_hd.sql. Le fichier supabase/retours/gestion_numero_whatsapp.sql restaure cette fonction et retire les nouvelles fonctions et le déclencheur. Revenir au code précédent avant ce SQL. Ce retour arrière restaure le comportement, pas les comptes que des administrateurs auraient supprimés volontairement.
