import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { compteMemorise, memoriserCompte } from '@/lib/memoire-pages';
import {creerNettoyageSession} from '@/lib/confidentialite-session';

/** Remonte les écrans privés quand le compte change, y compris dans un autre onglet. */
export function ComptePrive({ enfants }: { enfants: (userId: string, dateCreation?: string) => ReactNode }) {
  // Changement d'onglet (30/10/2026) : le dernier compte vérifié s'affiche tout de suite, sans « Chargement… » ;
  // la session est quand même relue, et un autre compte remonte l'écran.
  const [compte, setCompteEtat] = useState<string | null | undefined>(compteMemorise);
  const setCompte = (c: string | null) => { memoriserCompte(c); setCompteEtat(c); };
  const [identite, setIdentite] = useState<{id:string; created_at?:string} | null>(null);
  const [erreur, setErreur] = useState(false);
  const [essai, setEssai] = useState(0);
  const revision = useRef(0);
  const location = useLocation();
  const en = new URLSearchParams(location.search).get('lang') === 'en';
  useEffect(() => {
    let actif = true;
    const nettoyer = creerNettoyageSession();
    const abonnement = supabase.auth.onAuthStateChange?.((evenement, session) => {
      revision.current++;
      if (actif) { nettoyer(evenement, session); setErreur(false); setCompte(session?.user.id ?? null); setIdentite(session?.user ?? null); }
    });
    const auDepart = revision.current;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!actif || revision.current !== auDepart) return;
      if (error) { setErreur(true); return; }
      nettoyer('INITIAL_SESSION', data.session);
      setCompte(data.session?.user.id ?? null);
      setIdentite(data.session?.user ?? null);
    }).catch(() => { if (actif && revision.current === auDepart) setErreur(true); });
    return () => { actif = false; abonnement?.data.subscription.unsubscribe(); };
  }, [essai]);
  if (erreur) return <main className="wrap" lang={en ? 'en' : 'fr'}><p role="alert">{en ? 'Unable to check your connection.' : 'Impossible de vérifier ta connexion.'}</p><button className="btn" onClick={() => { setErreur(false); setEssai(n => n + 1); }}>{en ? 'Try again' : 'Réessayer'}</button></main>;
  if (compte === undefined) return <main className="wrap" lang={en ? 'en' : 'fr'}><p role="status">{en ? 'Loading…' : 'Chargement…'}</p></main>;
  // Une page privée ouverte en anglais (?lang=en) mène à la page de connexion anglaise.
  const retourEmail=location.pathname==='/reglages'&&(location.hash==='#email-achats'||new URLSearchParams(location.search).get('rubrique')==='email-achats');
  if (!compte) return <Navigate to={retourEmail?(en?'/connexion?mode=signin&lang=en':'/connexion?mode=signin'):(en ? '/connexion?lang=en' : '/connexion')} replace state={retourEmail?{retour:en?'/reglages?lang=en#email-achats':'/reglages#email-achats'}:location.pathname === '/journal' ? { retourJournal: location.pathname + location.search, citationBiblique: location.state?.citationBiblique } : null} />;
  return <div key={compte} style={{ display: 'contents' }}>{enfants(compte, identite?.id === compte ? identite.created_at : undefined)}</div>;
}
