import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { demanderCodeWhatsApp, erreurWhatsApp, lienDemandeCode, lireDemande, memoriserDemande, normaliserTelephone, oublierDemande, verifierCodeWhatsApp } from '@/lib/connexion-whatsapp';
import { maskPhone } from '@/lib/liaison';
import { LogoWhatsApp } from './LogoWhatsApp';
import './connexion-whatsapp.css';

/** « Continuer avec WhatsApp » (21/11/2026) : un seul bouton, comme Google, qui ouvre un panneau en deux étapes.
 *  1. Prénom (création) et numéro → Supabase Auth prépare le code.
 *  2. La personne envoie « CODE » à SÉNEVÉ sur WhatsApp, reçoit son code et le saisit ici. */
const TEXTES = {
  fr: {
    bouton: 'Continuer avec WhatsApp', fermer: 'Fermer',
    titre: 'Avec ton numéro WhatsApp', sousTitre: 'Ni e-mail ni mot de passe : un code suffit.',
    etapes: ['Ton numéro', 'Ton code'],
    prenom: 'Ton prénom', prenomExemple: 'ex. Marie',
    numero: 'Ton numéro WhatsApp', numeroAide: 'Celui de ton WhatsApp, avec l’indicatif',
    recevoir: 'Continuer', envoi: 'Un instant…',
    titre2: 'Envoie CODE depuis ce numéro',
    explication: (n: string) => <>Ouvre WhatsApp sur le <strong>{n}</strong> et envoie le mot <strong>CODE</strong> à SÉNEVÉ. SÉNEVÉ te répond avec ton code à 6 chiffres : tape-le juste en dessous.</>,
    deuxApplis: (n: string) => <>Si tu as deux WhatsApp, choisis celui du <strong>{n}</strong>.</>,
    envoyerCode: 'Ouvrir WhatsApp et envoyer CODE',
    code: 'Ton code à 6 chiffres, reçu sur WhatsApp', valider: 'Me connecter', validerCreation: 'Créer mon compte', verification: 'Vérification…',
    renvoyer: 'Recevoir un nouveau code (l’ancien ne marchera plus)', renvoyerDans: (s: number) => `Nouveau code possible dans ${s} s`, changer: 'Changer de numéro',
    formatNumero: 'Indique ton numéro avec son indicatif, en commençant par +.', formatCode: 'Saisis les 6 chiffres reçus sur WhatsApp.',
    note: 'Ton numéro sert seulement à te connecter : il ne t’inscrit à aucun message WhatsApp.',
    noteEmail: 'Tu as déjà un compte avec ton e-mail ? Connecte-toi avec lui, puis ajoute ton numéro dans Mes réglages.',
  },
  en: {
    bouton: 'Continue with WhatsApp', fermer: 'Close',
    titre: 'With your WhatsApp number', sousTitre: 'No email, no password: a code is enough.',
    etapes: ['Your number', 'Your code'],
    prenom: 'Your first name', prenomExemple: 'e.g. Mary',
    numero: 'Your WhatsApp number', numeroAide: 'Your WhatsApp number, with the country code',
    recevoir: 'Continue', envoi: 'One moment…',
    titre2: 'Send CODE from this number',
    explication: (n: string) => <>Open WhatsApp on <strong>{n}</strong> and send the word <strong>CODE</strong> to SÉNEVÉ. SÉNEVÉ replies with your 6-digit code: type it just below.</>,
    deuxApplis: (n: string) => <>If you have two WhatsApp apps, choose the one for <strong>{n}</strong>.</>,
    envoyerCode: 'Open WhatsApp and send CODE',
    code: 'Your 6-digit code, received on WhatsApp', valider: 'Sign in', validerCreation: 'Create my account', verification: 'Checking…',
    renvoyer: 'Get a new code (the old one will stop working)', renvoyerDans: (s: number) => `New code in ${s} s`, changer: 'Change number',
    formatNumero: 'Enter your number with its country code, starting with +.', formatCode: 'Enter the 6 digits received on WhatsApp.',
    note: 'Your number is only used to sign in: it does not sign you up for any WhatsApp message.',
    noteEmail: 'Already have an account with your email? Sign in with it, then add your number in My settings.',
  },
} as const;

export function ConnexionWhatsApp({ creation, langue, enLigne, onConnexion, numeroInitial, avis, onPasDeCompte }: {
  creation: boolean; langue: 'fr' | 'en'; enLigne: boolean; onConnexion: () => void;
  /** Numéro déjà saisi sur l'autre onglet (passage automatique « Se connecter » → « Créer un compte »). */
  numeroInitial?: string; avis?: string;
  /** Appelé quand on demande un code pour se connecter avec un numéro qui n'a pas encore de compte. */
  onPasDeCompte?: (numero: string) => void;
}) {
  const en = langue === 'en';
  const T = TEXTES[en ? 'en' : 'fr'];
  const ids = useId();
  // Demande en cours retrouvée après un rechargement (retour depuis WhatsApp) : on reste à l'étape 2.
  const [demandeEnCours] = useState(() => lireDemande(creation));
  const [ouvert, setOuvert] = useState(Boolean(numeroInitial || demandeEnCours));
  const [telephone, setTelephone] = useState(numeroInitial ?? demandeEnCours ?? '');
  const [prenom, setPrenom] = useState('');
  const [destination, setDestination] = useState<string | null>(demandeEnCours);
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [prochainEnvoi, setProchainEnvoi] = useState(0);
  const [maintenant, setMaintenant] = useState(Date.now());
  // Garde synchrone contre le double appui, avant le prochain rendu React.
  const verrou = useRef(false);
  const revision = useRef(0);
  useEffect(() => () => { revision.current++; }, []);
  useEffect(() => {
    if (!prochainEnvoi) return;
    const t = window.setInterval(() => setMaintenant(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [prochainEnvoi]);
  const attente = Math.max(0, Math.ceil((prochainEnvoi - maintenant) / 1000));

  async function envoyer(e?: FormEvent, nouveauCode = false) {
    e?.preventDefault();
    if (!enLigne || verrou.current || Date.now() < prochainEnvoi) return;
    const phone = normaliserTelephone(telephone);
    if (!phone) { setErreur(T.formatNumero); return; }
    // Même numéro, code demandé il y a moins de 10 min : on ne le remplace pas, on retourne à l'étape 2.
    if (!nouveauCode && lireDemande(creation) === phone) { setDestination(phone); setCode(''); setErreur(''); return; }
    if (creation && !prenom.trim()) return;
    verrou.current = true; setOccupe(true); setErreur('');
    const courant = revision.current;
    // Délai appliqué aussi après une erreur ambiguë pour éviter une rafale.
    const fin = Date.now() + 60000; setMaintenant(Date.now()); setProchainEnvoi(fin);
    try {
      const { error } = await demanderCodeWhatsApp(phone, creation, prenom, langue);
      if (courant !== revision.current) return;
      if (error) {
        // Numéro inconnu sur l'onglet « Se connecter » : on passe directement à la création, numéro gardé.
        if (!creation && onPasDeCompte && /signups not allowed|otp_disabled/i.test(error.message ?? '')) { setProchainEnvoi(0); onPasDeCompte(phone); return; }
        setErreur(erreurWhatsApp(error.message, en)); return;
      }
      memoriserDemande(phone, creation); setDestination(phone); setCode('');
    } catch { if (courant === revision.current) setErreur(erreurWhatsApp('network', en)); }
    finally { verrou.current = false; if (courant === revision.current) setOccupe(false); }
  }

  async function verifier(e: FormEvent) {
    e.preventDefault();
    if (!destination || !enLigne || verrou.current) return;
    if (!/^[0-9]{6}$/.test(code)) { setErreur(T.formatCode); return; }
    verrou.current = true; setOccupe(true); setErreur('');
    const courant = revision.current;
    try {
      const { data, error } = await verifierCodeWhatsApp(destination, code);
      if (courant !== revision.current) return;
      if (error || !data.session) { setErreur(erreurWhatsApp(error?.message ?? 'invalid otp', en)); return; }
      oublierDemande(); setCode(''); onConnexion();
    } catch { if (courant === revision.current) setErreur(erreurWhatsApp('network', en)); }
    finally { verrou.current = false; if (courant === revision.current) setOccupe(false); }
  }

  if (!ouvert) return <div className="wa-entree">
    <button type="button" className="auth-social-bouton wa-bouton" disabled={!enLigne} aria-expanded={false} onClick={() => setOuvert(true)}>
      <LogoWhatsApp /><span>{T.bouton}</span>
    </button>
  </div>;

  const etape = destination ? 2 : 1;
  return <section className="wa-panneau connexion-whatsapp wa-dans-connexion" aria-label={T.bouton}>
    <header className="wa-tete">
      <span className="wa-pastille"><LogoWhatsApp taille={22} blanc /></span>
      <div><h2>{T.titre}</h2><p>{T.sousTitre}</p></div>
      <button type="button" className="wa-fermer" aria-label={T.fermer} onClick={() => { revision.current++; setOuvert(false); setErreur(''); }}>×</button>
    </header>
    <ol className="wa-progression" aria-label={en ? 'Steps' : 'Étapes'}>
      {T.etapes.map((nom, i) => <li key={nom} className={i + 1 < etape ? 'fait' : i + 1 === etape ? 'actuelle' : undefined} aria-current={i + 1 === etape ? 'step' : undefined}><span>{i + 1 < etape ? '✓' : i + 1}</span>{nom}</li>)}
    </ol>
    {avis && !erreur && !destination && <p role="status" className="wa-avis">{avis}</p>}
    {erreur && <p role="alert" className="error wa-erreur">{erreur}</p>}
    {!destination ? <form className="wa-formulaire" onSubmit={e => void envoyer(e)} aria-busy={occupe}>
      {creation && <div className="auth-field wa-champ-auth"><label className="field" htmlFor={ids + 'prenom'}>{T.prenom}</label><div className="auth-input"><input id={ids + 'prenom'} value={prenom} placeholder={T.prenomExemple} onChange={e => setPrenom(e.target.value)} autoComplete="given-name" required disabled={occupe} /></div></div>}
      <div className="auth-field wa-champ-auth"><label className="field" htmlFor={ids + 'numero'}>{T.numero}</label><span className="auth-hint">{T.numeroAide}</span><div className="auth-input"><input id={ids + 'numero'} type="tel" autoComplete="tel" inputMode="tel" placeholder="+243 81 234 5678" value={telephone} onChange={e => setTelephone(e.target.value)} required disabled={occupe} /></div></div>
      <button className="btn moment-btn wa-principal-auth" disabled={occupe || !enLigne || attente > 0}>{occupe ? T.envoi : attente ? T.renvoyerDans(attente) : T.recevoir}</button>
    </form> : <>
      <div className="wa-etape2" role="status">
        <h3>{T.titre2}</h3>
        <p>{T.explication(maskPhone(destination))}</p>
        <p className="wa-astuce">{T.deuxApplis(maskPhone(destination))}</p>
        <div className="wa-bulle" aria-hidden="true"><span>CODE</span><small>✓✓</small></div>
        <a className="wa-ouvrir" href={lienDemandeCode()} target="_blank" rel="noopener noreferrer"><LogoWhatsApp taille={20} blanc /><span>{T.envoyerCode}</span></a>
      </div>
      <form className="wa-formulaire" onSubmit={verifier} aria-busy={occupe}>
        <div className="auth-field wa-champ-auth"><label className="field" htmlFor={ids + 'code'}>{T.code}</label><div className="auth-input"><input id={ids + 'code'} className="wa-code" type="text" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} placeholder="······" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} required disabled={occupe} /></div></div>
        <button className="btn moment-btn wa-principal-auth" disabled={occupe || !enLigne}>{occupe ? T.verification : creation ? T.validerCreation : T.valider}</button>
      </form>
      <div className="wa-liens">
        <button type="button" className="link" disabled={occupe || !enLigne || attente > 0} onClick={() => void envoyer(undefined, true)}>{attente ? T.renvoyerDans(attente) : T.renvoyer}</button>
        <button type="button" className="link" disabled={occupe} onClick={() => { oublierDemande(); setDestination(null); setCode(''); setErreur(''); }}>{T.changer}</button>
      </div>
    </>}
    <p className="wa-note">{creation ? (en ? 'After your code is verified, you will receive one WhatsApp welcome message with your account guide. This does not subscribe you to programme reminders.' : 'Après validation du code, tu recevras un seul message WhatsApp de bienvenue avec le guide de ton compte. Cela ne t’inscrit à aucun rappel de programme.') : T.note}{!creation && <> {T.noteEmail}</>}</p>
  </section>;
}
