// En premier : lit l'arrivée par le lien de confirmation avant que la connexion ne nettoie l'adresse.
import './lib/arrivee-confirmation';
import {BandeauConfirmation} from '@/components/BandeauConfirmation';
import {AudioLivrePermanent} from '@/components/AudioLivrePermanent';
import {PhotosParticipant} from '@/components/AvatarParticipant';
import {suivrePreferencesVisuelles} from './lib/preferences-visuelles';
import {suivreApparence} from './lib/apparence';
import './styles-offres-acces.css';
import { StrictMode, Suspense, lazy, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
// Polices hébergées avec le site (et non chez Google) : elles restent disponibles hors connexion.
import '@fontsource/lora/latin-400.css';
import '@fontsource/lora/latin-500.css';
import '@fontsource/lora/latin-600.css';
import '@fontsource/lora/latin-500-italic.css';
import '@fontsource/poppins/latin-400.css';
import '@fontsource/poppins/latin-500.css';
import '@fontsource/poppins/latin-600.css';
import './styles.css';
import './styles-maquettes.css';
import './styles-journal.css';
import './styles-aujourdhui.css';
import './styles-lecture.css';
import './styles-accueil-couleurs.css';
import './styles-resultat.css';
import './styles-aujourdhui-suite.css';
import './styles-etats-espace.css';
import './styles-erreur-maquette.css';
import './styles-hors-connexion.css';
import './styles-notifications.css';
import './styles-auth-maquette.css';
import './styles-recuperation.css';
import './styles-decouverte-accueil.css';
import './styles-lecture-seance.css';
import './styles-parcours-maquette.css';
import './styles-journal-nouveau.css';
import './styles-aide-maquette.css';
import './styles-coach-maquette.css';
import './styles-fin-parcours.css';
import './styles-resultat-partage.css';
import './styles-confidentialite-maquette.css';
import './styles-polices-validees.css';
import { TestPage } from '@/routes/index';
import { GarderLangue } from '@/components/GarderLangue';
import { PositionNavigation } from '@/components/PositionNavigation';
import { pageAutorisee } from '@/lib/affiche-pages';
import './styles-introuvable.css';
import './styles-accents.css';
import './styles-ilots-clairs.css';
// Mélanges très doux sur les pages participant FR/EN, après les styles existants.
import './styles-harmonie-globale.css';
import { enregistrerServiceWorker } from '@/lib/hors-ligne';

// Pages chargées à la demande : seul le Test des 7 Racines (la page d'arrivée) reste dans le fichier principal.
// L'administration, que les participants n'ouvrent jamais, a son propre fichier avec ses styles.
const Connexion = lazy(() => import('@/routes/connexion').then(m => ({ default: m.Connexion })));
const NotFound = lazy(() => import('@/routes/introuvable').then(m => ({ default: m.NotFound })));
const Espace = lazy(() => import('@/routes/espace').then(m => ({ default: m.Espace })));
const Journal = lazy(() => import('@/routes/journal').then(m => ({ default: m.Journal })));
const Aide = lazy(() => import('@/routes/aide').then(m => ({ default: m.Aide })));
const Installer = lazy(() => import('@/routes/installer').then(m => ({ default: m.Installer })));
const Coach = lazy(() => import('@/routes/coach').then(m => ({ default: m.Coach })));
const Notifications = lazy(() => import('@/routes/notifications').then(m => ({ default: m.Notifications })));
const Progres = lazy(() => import('@/routes/progres').then(m => ({ default: m.Progres })));
const Profil = lazy(() => import('@/routes/profil').then(m => ({ default: m.Profil })));
const Reglages = lazy(() => import('@/routes/reglages').then(m => ({ default: m.Reglages })));
const Abonnement = lazy(() => import('@/routes/abonnement').then(m => ({ default: m.Abonnement })));
const Habitudes = lazy(() => import('@/routes/habitudes').then(m => ({ default: m.Habitudes })));
const HabitudesInscription = lazy(() => import('@/routes/habitudes-inscription').then(m => ({ default: m.HabitudesInscription })));
const HabitudesAujourdhui = lazy(() => import('@/routes/habitudes-aujourdhui').then(m => ({ default: m.HabitudesAujourdhui })));
const HabitudesEngagements = lazy(() => import('@/routes/habitudes-engagements').then(m => ({ default: m.HabitudesEngagements })));
const HabitudesAide = lazy(() => import('@/routes/habitudes-aide').then(m => ({ default: m.HabitudesAide })));
const HabitudesSimulateurEpargne = lazy(() => import('@/routes/habitudes-simulateur-epargne').then(m => ({ default: m.HabitudesSimulateurEpargne })));
const HabitudesCompteurs = lazy(() => import('@/routes/habitudes-compteurs').then(m => ({ default: m.RouteHabitudesCompteurs })));
const HabitudesDepenses = lazy(() => import('@/routes/habitudes-depenses').then(m => ({ default: m.RouteHabitudesDepenses })));
const HabitudesBenefices = lazy(() => import('@/routes/habitudes-benefices').then(m => ({ default: m.RouteHabitudesBenefices })));
const HabitudesRapport = lazy(() => import('@/routes/habitudes-rapport').then(m => ({ default: m.RouteHabitudesRapport })));
const HabitudesRepartition = lazy(() => import('@/routes/habitudes-repartition').then(m => ({ default: m.HabitudesRepartition })));
const OnMeDoit = lazy(() => import('@/components/OnMeDoit').then(m => ({ default: m.RouteOnMeDoit })));
const SuiviEpargneDettes = lazy(() => import('@/components/SuiviEpargneDettes').then(m => ({ default: m.RouteSuiviEpargneDettes })));
const Offres = lazy(() => import('@/routes/offres').then(m => ({ default: m.Offres })));
const Bibliotheque = lazy(() => import('@/routes/bibliotheque').then(m => ({ default: m.Bibliotheque })));
const Confidentialite = lazy(() => import('@/routes/confidentialite').then(m => ({ default: m.Confidentialite })));
const NewPassword = lazy(() => import('@/routes/nouveau-mot-de-passe').then(m => ({ default: m.NewPassword })));
const ForgotPassword = lazy(() => import('@/routes/mot-de-passe-oublie').then(m => ({ default: m.ForgotPassword })));
const Admin = lazy(() => import('@/routes/admin').then(m => ({ default: m.Admin })));
const SecuriteAdministrateur = lazy(() => import('@/routes/admin-securite').then(m => ({ default: m.SecuriteAdministrateur })));
// Protocoles Bethesda (protocoles Green World, protocoles du cabinet) et ordonnances (1er et 2 janvier 2027) : réservé aux administrateurs, contrôlé par la base.
const ProtocolesAdministrateur = lazy(() => import('@/routes/admin-protocoles').then(m => ({ default: m.ProtocolesAdministrateur })));
const EquipeGreenWorld = lazy(() => import('@/routes/admin-equipe-gw').then(m => ({ default: m.EquipeGreenWorld })));
const MonSuiviGreenWorld = lazy(() => import('@/routes/mon-suivi-gw').then(m => ({ default: m.MonSuiviGreenWorld })));
const bible = () => import('@/routes/bible');
const BibleAccueil = lazy(() => bible().then(m => ({ default: m.BibleAccueil })));
const BibleLivres = lazy(() => bible().then(m => ({ default: m.BibleLivres })));
const BibleLecture = lazy(() => bible().then(m => ({ default: m.BibleLecture })));
const BibleRecherche = lazy(() => bible().then(m => ({ default: m.BibleRecherche })));
const BibleAnnotations = lazy(() => bible().then(m => ({ default: m.BibleAnnotations })));

// L'affiche d'annonce utilise Supabase : elle n'est chargée que sur les pages où elle peut apparaître,
// jamais sur l'accueil public ni la connexion (allègement du démarrage, 11/11/2026).
const AfficheChargee = lazy(() => import('@/components/AfficheAnnonce').then(m => ({ default: m.AfficheAnnonce })));
function AfficheAnnonce() {
  const { pathname } = useLocation();
  const [vue, setVue] = useState(false);
  // Une fois chargée, elle reste montée : elle gère elle-même les pages exclues et sa vérification unique.
  if (!vue && pageAutorisee(pathname)) setVue(true);
  return vue ? <Suspense fallback={null}><AfficheChargee /></Suspense> : null;
}

/** Pendant le téléchargement d'une page : un indicateur discret au lieu d'un écran vide (11/11/2026).
 *  Il n'apparaît qu'après 250 ms, pour ne pas clignoter quand la page est déjà sur le téléphone. */
function Attente() {
  return <div className="seneve-attente" role="status" aria-live="polite"><img className="seneve-attente-logo" src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" width={56} height={56} /><span className="seneve-attente-rond" aria-hidden="true" /><span className="seneve-attente-texte">{document.documentElement.lang === 'en' ? 'Loading…' : 'Chargement…'}</span></div>;
}

suivreApparence();
suivrePreferencesVisuelles();
enregistrerServiceWorker();

const root = document.getElementById('root');
if (root) createRoot(root).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <AudioLivrePermanent><PhotosParticipant><GarderLangue /><PositionNavigation /><AfficheAnnonce /><BandeauConfirmation />
      <Suspense fallback={<Attente />}><Routes>
        <Route path="/" element={<TestPage />} />
        <Route path="/p" element={<TestPage defaultSource="partage" />} />
        <Route path="/en" element={<TestPage defaultLanguage="en" />} />
        <Route path="/connexion" element={<Connexion />} />
        <Route path="/habitudes/inscription" element={<HabitudesInscription />} />
        <Route path="/habitudes/aujourdhui" element={<HabitudesAujourdhui />} />
        <Route path="/habitudes/engagements" element={<HabitudesEngagements />} />
        <Route path="/habitudes/aide" element={<HabitudesAide />} />
        <Route path="/habitudes/simulateur-epargne" element={<HabitudesSimulateurEpargne />} />
        <Route path="/habitudes/repartition" element={<HabitudesRepartition />} />
        <Route path="/habitudes/compteurs" element={<HabitudesCompteurs />} />
        <Route path="/habitudes/depenses" element={<HabitudesDepenses />} />
        <Route path="/habitudes/benefices" element={<HabitudesBenefices />} />
        <Route path="/habitudes/rapport" element={<HabitudesRapport />} />
        <Route path="/habitudes/epargne" element={<SuiviEpargneDettes mode="epargne" />} />
        <Route path="/habitudes/creances" element={<OnMeDoit />} />
        <Route path="/habitudes/dettes" element={<SuiviEpargneDettes mode="dettes" />} />
        <Route path="/bibliotheque" element={<Bibliotheque/>}/>
        <Route path="/livre" element={<Bibliotheque detail/>}/>
        <Route path="/livre/audio" element={<Bibliotheque detail format="audio"/>}/>
        <Route path="/livre/pdf" element={<Bibliotheque detail format="pdf"/>}/>
        <Route path="/bible" element={<BibleAccueil/>}/>
        <Route path="/bible/livres" element={<BibleLivres/>}/>
        <Route path="/bible/recherche" element={<BibleRecherche/>}/>
        <Route path="/bible/annotations" element={<BibleAnnotations/>}/>
        <Route path="/bible/:livre/:chapitre" element={<BibleLecture/>}/>
        <Route path="/habitudes" element={<Habitudes/>}/>
        {/* Adresse anglaise à partager : sa page fixe porte l’aperçu en anglais, puis la page s’ouvre en anglais. */}
        <Route path="/habitudes/en" element={<Navigate to="/habitudes?lang=en" replace/>}/>
        <Route path="/offres" element={<Offres/>}/><Route path="/acces" element={<Offres mode="acces"/>}/><Route path="/paiement" element={<Offres mode="paiement"/>}/><Route path="/reglages" element={<Reglages/>}/><Route path="/reglages/abonnement" element={<Abonnement/>}/>
        <Route path="/profil" element={<Profil/>}/><Route path="/espace" element={<Espace />} />
        <Route path="/journal" element={<Journal />} />
        <Route path="/aide" element={<Aide />} />
        <Route path="/installer" element={<Installer />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/admin/securite" element={<SecuriteAdministrateur />} />
        <Route path="/admin/protocoles" element={<ProtocolesAdministrateur />} />
        <Route path="/admin/equipe-gw" element={<EquipeGreenWorld />} />
        <Route path="/mon-suivi-gw" element={<MonSuiviGreenWorld />} />
        <Route path="/coach" element={<Coach />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/progres" element={<Progres />} />
        <Route path="/confidentialite" element={<Confidentialite />} />
        <Route path="/nouveau-mot-de-passe" element={<NewPassword />} />
        <Route path="/mot-de-passe-oublie" element={<ForgotPassword />} />
        <Route path="*" element={<NotFound />} />
      </Routes></Suspense></PhotosParticipant></AudioLivrePermanent>
    </BrowserRouter>
  </StrictMode>,
);

import './styles-journee-nouvelle.css';

import './styles-profil.css';
import './styles-mode-sombre.css';
import './styles-bibliotheque.css';
import './styles-bible.css';

import './styles-resultat-stitch.css';

import './styles-profil-preferences.css';
import './styles-preferences.css';
import './styles-profil-moderne.css';

import './styles-avatar-participant.css';
import './styles-espace-vivant.css';

import './styles-illustrations-pages.css';
import './styles-habitudes-stitch.css';
import './styles-habitudes-polices.css';

import './styles-bleu-lavande.css';
import './styles-modele-lavande.css';

import './styles-test-accueil-moderne.css';
import './styles-aujourdhui-lavande.css';
import './styles-iphone.css';
import './styles-accents-iphone.css';
// Polissage « unslop » (12/11/2026) : toujours en dernier.
import './styles-unslop.css';
import './styles-sombre-doux.css';
// Lisibilité des textes, vérifiée page par page en mode sombre et clair (27/11/2026) : toujours tout à la fin.
import './styles-contrastes.css';
