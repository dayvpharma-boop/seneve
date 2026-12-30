# SÉNEVÉ Focus — pilote natif 0.1.0

Application complémentaire à Habitudes & Défis, **hors production**. Le site React/Vite installé en PWA ne peut pas bloquer les autres apps. Le pilote est autonome, sans compte, sans abonnement, sans backend, ni modifications de la base ou du site. La page de retour ouvre SÉNEVÉ ; un véritable raccordement au module pourra être ajouté après les essais mobiles.

## Fonctionnement prévu

* Choisir les distractions (YouTube, Facebook, TikTok, Instagram, Snapchat, X).
* Démarrer une séance de 30 min, 1 h, 2 h ou 4 h, ou définir une plage quotidienne.
* Déblocage à la fin. Arrêt volontaire immédiat en cas de besoin.
* Android : liste fermée de paquets d'applications connues ; WhatsApp, Messenger, SMS, appels, paramètres et SÉNEVÉ ne sont jamais ciblés. Pas de blocage de sites dans le navigateur, ni garantie sur PiP, écran partagé, variantes d'application ou système ayant arrêté le service. Le compteur mesure le temps observé de fonctionnement de Focus, pas les activités réellement effectuées.
* iPhone : le sélecteur système privé permet de choisir les apps/sites individuels. Ne sélectionner ni les messageries, ni les appels, ni SÉNEVÉ. Les identifiants opaques ne permettent pas d'imposer une liste d'exceptions nominative ; les catégories entières sont interdites dans le pilote pour limiter les erreurs.
* Aucune lecture de messages, captures d'écran, réseau, publicité ou télémétrie. Paramètres locaux. Permission facultative et révocable.

## Android — test

Android 8 (API 26) minimum. Projet Gradle avec compile/target SDK 35. Compiler via Android Studio ou Gradle 8.11.1 avec JDK 17 et Android SDK 35. Exécuter `gradle -p android :app:assembleDebug`. Ne pas publier cette signature de test. L'autorisation d'accessibilité s'active volontairement au moyen du réglage Android après la boîte de consentement. Si Android refuse cette autorisation pour une app installée hors Play Store, ne pas contourner les protections : utiliser une distribution de test approuvée et le parcours de consentement système.

Test des règles locales : `javac -d /tmp/focus-tests android/app/src/main/java/com/seneve/focus/FocusRules.java android/tests/FocusRulesTest.java && java -cp /tmp/focus-tests com.seneve.focus.FocusRulesTest`.

Google Play exige une déclaration du service d'accessibilité et un examen avant diffusion (cette application n'est pas un outil d'accessibilité pour handicap) : https://support.google.com/googleplay/android-developer/answer/10964491?hl=fr . Aucun automatisme décisionnel, aucune désactivation forcée des réglages du système.

## iPhone — étapes nécessaires

Source SwiftUI, iOS 16+, FamilyControls (autorisation individuelle), ManagedSettings (écran système de pause), DeviceActivity (horaires et retrait de la restriction). Projet XcodeGen :
1. Sur Mac : installer Xcode et XcodeGen, puis `cd ios && xcodegen generate`.
2. Utiliser le compte Apple Developer du propriétaire. Enregistrer les identifiants app et extension, et le groupe d'applications (les valeurs proposées dans project.yml sont provisoires, à réserver sous son compte).
3. Configurer la signature pour les deux cibles et les capacités Family Controls / App Groups, tester sur iPhone réel avec une autorisation individuelle.
4. Demander le droit Family Controls pour l'app ET l'extension, avant distribution TestFlight/App Store : https://developer.apple.com/documentation/familycontrols/requesting-the-family-controls-entitlement .
   Apple réserve ce framework aux apps dont la concentration, la productivité ou la gestion personnelle de l'appareil constitue une finalité principale : https://developer.apple.com/support/terms/apple-developer-program-license-agreement/ . C'est pourquoi Focus est une app distincte et non une restriction intégrée fictivement au site web.

## Recette obligatoire sur appareil réel avant ouverture publique

- Autorisation refusée/révoquée : aucun faux état « bloqué », aucun blocage hors consentement.
- Lancer une séance de 30 min puis ouvrir YouTube/TikTok/Facebook/Instagram ; afficher la pause.
- Ouvrir WhatsApp, Messenger, appels, SMS, SÉNEVÉ pendant la séance. Tester un appel entrant et la sortie d'urgence. Aucun écran des autres apps ne doit être bloqué.
- Tester retour à l'accueil, arrêt immédiat, expiration automatique sans rouvrir Focus, redémarrage et longue veille. Tester le passage de minuit et ajustement du fuseau.
- Tester les horaires quotidiens et la reprise le lendemain après interruption.
- Android : vérifier Android 8, 13, 15+, Samsung et restrictions de batterie ; écran partagé et PiP.
- iOS : vérifier que les deux cibles portent les droits, que le blocage commence et expire en arrière-plan, et qu'une autorisation révoquée libère effectivement les restrictions.
- Vérifier les variantes des apps et l'absence de collecte (le service Android ne lit pas la hiérarchie ni les textes des fenêtres).
- Connexion à Habitudes & Défis : seulement après validation native, via lien vers le compagnon, sans changement des accès et paiements existants.

## État au 30 décembre 2026
30 tests JVM des règles Android réussis ; APK expérimental compilé en local avec les outils Android 35, bytecode et signature vérifiés. Aucun essai sur téléphone réel. Projet iOS préparé ; compilation, signature, droit Apple et tests réels à confirmer. Pas de publication dans une boutique ni changement en production.
