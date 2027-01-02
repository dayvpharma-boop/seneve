import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { apiProtocoles, chargerModulePdf } from '@/lib/protocoles';
import { demarrerProtocoles } from '@/protocoles/moteur';
import { CoqueBureauAdmin } from '@/components/CoqueBureauAdmin';
import './admin-protocoles.css';

type Etat = 'chargement' | 'connexion' | 'refuse' | 'vide' | 'erreur' | 'pret';

/** Protocoles Bethesda : protocoles Green World, protocoles composés par le cabinet, ordonnances (1er et 2 janvier 2027).
 *  Réservé aux administrateurs : la base vérifie le rôle à chaque lecture et écriture (fonctions staff_gw_*).
 *  Le contenu des protocoles n'est pas dans le site : il arrive de la base seulement pour un administrateur. */
export function ProtocolesAdministrateur() {
  const [etat, setEtat] = useState<Etat>('chargement');
  const [contenu, setContenu] = useState<Record<string, unknown> | null>(null);
  const [prenom, setPrenom] = useState('');
  // Ordinateur : même cadre que les autres menus de l'administration (même seuil que /admin).
  const [ordinateur, setOrdinateur] = useState(() => window.matchMedia?.('(min-width:1024px)').matches ?? false);
  useEffect(() => { const m = window.matchMedia?.('(min-width:1024px)'); if (!m) return; const changer = () => setOrdinateur(m.matches); m.addEventListener('change', changer); return () => m.removeEventListener('change', changer); }, []);
  const hote = useRef<HTMLDivElement>(null);
  const generation = useRef(0);
  const naviguer = useNavigate();

  const charger = useCallback(async () => {
    const n = ++generation.current;
    setEtat('chargement');
    try {
      const session = await supabase.auth.getSession();
      if (n !== generation.current) return;
      if (session.error) throw session.error;
      if (!session.data.session) { setContenu(null); setEtat('connexion'); return; }
      const meta = session.data.session.user?.user_metadata;
      setPrenom(typeof meta?.prenom === 'string' ? meta.prenom : '');
      const me = await supabase.rpc('staff_me');
      if (n !== generation.current) return;
      if (me.error) throw me.error;
      if ((me.data as { admin?: boolean } | null)?.admin !== true) { setContenu(null); setEtat('refuse'); return; }
      void chargerModulePdf(); // en parallèle, sans bloquer l'affichage
      const c = await supabase.rpc('staff_gw_contenu');
      if (n !== generation.current) return;
      if (c.error) {
        if (c.error.code === '42501') { setContenu(null); setEtat('refuse'); return; }
        if (c.error.code === 'P0002') { setContenu(null); setEtat('vide'); return; }
        throw c.error;
      }
      setContenu(c.data as Record<string, unknown>);
      setEtat('pret');
    } catch {
      if (n === generation.current) { setContenu(null); setEtat('erreur'); }
    }
  }, []);

  useEffect(() => {
    document.title = 'Protocoles Bethesda — SÉNEVÉ';
    document.documentElement.lang = 'fr';
    void charger();
    // Déconnexion ou changement de compte : on efface la page et on revérifie le rôle.
    const { data: { subscription } } = supabase.auth.onAuthStateChange(evenement => {
      if (evenement === 'SIGNED_OUT' || evenement === 'SIGNED_IN' || evenement === 'USER_UPDATED') queueMicrotask(() => void charger());
    });
    return () => { generation.current++; subscription.unsubscribe(); };
  }, [charger]);

  useEffect(() => {
    if (etat !== 'pret' || !contenu || !hote.current) return;
    return demarrerProtocoles(hote.current, contenu, apiProtocoles(() => naviguer('/admin')));
  }, [etat, contenu, naviguer, ordinateur]);

  if (etat === 'pret') {
    if (ordinateur) return <CoqueBureauAdmin prenom={prenom}><div ref={hote} className="protocoles-hote bureau" data-testid="protocoles" /></CoqueBureauAdmin>;
    return <div ref={hote} className="protocoles-hote" data-testid="protocoles" />;
  }

  return <main className="protocoles-etat" lang="fr">
    <p className="protocoles-surtitre">Administration SÉNEVÉ</p>
    <h1>Protocoles Bethesda</h1>
    {etat === 'chargement' ? <p role="status">Vérification de ton accès…</p>
      : etat === 'connexion' ? <><p>Connecte-toi avec ton compte administrateur pour ouvrir les protocoles.</p><Link className="protocoles-action" to="/connexion?mode=signin" state={{ retour: '/admin/protocoles' }}>Me connecter</Link></>
      : etat === 'refuse' ? <><p role="alert">Cette page est réservée à l’administrateur.</p><Link to="/espace">Revenir à mon espace</Link></>
      : etat === 'vide' ? <><p role="alert">Les protocoles ne sont pas encore installés dans SÉNEVÉ.</p><Link to="/admin">Revenir à l’administration</Link></>
      : <><p role="alert">Impossible d’ouvrir les protocoles pour le moment.</p><button type="button" className="protocoles-action" onClick={() => void charger()}>Réessayer</button><Link to="/admin">Revenir à l’administration</Link></>}
  </main>;
}
