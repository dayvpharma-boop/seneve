import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { lireMonSuivi, type MonSuiviGw } from '@/lib/equipe-gw-api';
import { bornesPeriode, dateCourte, ETOILES, joursAvantCloture, nomPeriode } from '@/lib/equipe-gw';
import { fmt, OptionsRang, Rang, texteAlertes, titreMaj } from '@/components/EquipeGwUi';
import './admin-equipe-gw.css';

type Etat = 'chargement' | 'connexion' | 'erreur' | 'pret';

/** Espace membre Green World (1er janvier 2027) : le membre connecté voit SA fiche seulement.
 *  La base ne renvoie que le résumé de la fiche reliée à son compte (fonction gw_equipe_mon_suivi). */
export function MonSuiviGreenWorld() {
  const [etat, setEtat] = useState<Etat>('chargement');
  const [suivi, setSuivi] = useState<MonSuiviGw | null>(null);
  const generation = useRef(0);

  const charger = useCallback(async () => {
    const n = ++generation.current;
    setEtat('chargement');
    try {
      const session = await supabase.auth.getSession();
      if (n !== generation.current) return;
      if (session.error) throw session.error;
      if (!session.data.session) { setSuivi(null); setEtat('connexion'); return; }
      const s = await lireMonSuivi();
      if (n !== generation.current) return;
      setSuivi(s); setEtat('pret');
    } catch {
      if (n === generation.current) { setSuivi(null); setEtat('erreur'); }
    }
  }, []);

  useEffect(() => {
    document.title = 'Mon suivi Green World — SÉNEVÉ';
    document.documentElement.lang = 'fr';
    void charger();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(evenement => {
      if (evenement === 'SIGNED_OUT' || evenement === 'SIGNED_IN' || evenement === 'USER_UPDATED') queueMicrotask(() => void charger());
    });
    return () => { generation.current++; subscription.unsubscribe(); };
  }, [charger]);

  const r = suivi?.lie ? suivi.resume : null;
  return <div className="gwe" id="equipe-gw" lang="fr"><div className="gwe-page">
    <header className="gwe-entete">
      <p className="gwe-surtitre">SÉNEVÉ</p>
      <h1>Mon suivi Green World</h1>
    </header>
    {etat === 'chargement' ? <p role="status">Chargement de ton suivi…</p>
      : etat === 'connexion' ? <section className="gwe-carte"><p>Connecte-toi pour voir ton suivi.</p><Link className="gwe-bouton" to="/connexion?mode=signin" state={{ retour: '/mon-suivi-gw' }}>Me connecter</Link></section>
      : etat === 'erreur' ? <section className="gwe-carte"><p role="alert">Impossible d’ouvrir ton suivi pour le moment.</p><button type="button" className="gwe-bouton" onClick={() => void charger()}>Réessayer</button></section>
      : !suivi?.lie ? <section className="gwe-carte"><h2>Ta fiche n’est pas encore reliée</h2><p>Demande à ton responsable Green World de relier ta fiche à ce compte SÉNEVÉ. Tu verras ensuite ici ton rang, tes achats du mois et ce qui te manque pour le rang suivant.</p><Link to="/espace">Revenir à mon espace</Link></section>
      : !r ? <section className="gwe-carte"><h2>Pas encore de chiffres</h2><p>Ta fiche est bien reliée. Tes chiffres apparaîtront dès que ton responsable aura ouvert le suivi de l’équipe.</p></section>
      : <Resume suivi={suivi} />}
  </div></div>;

  function Resume({ suivi }: { suivi: Extract<MonSuiviGw, { lie: true }> }) {
    const r = suivi.resume!;
    const b = bornesPeriode(r.periode);
    const jours = joursAvantCloture(r.periode, new Date());
    const maj = suivi.maj_le ? new Date(suivi.maj_le) : null;
    return <>
      <section className="gwe-carte">
        <h2 className="gwe-nom">{r.nom} <Rang r={r.rang} /></h2>
        {r.code && <p className="gwe-discret">Code Green World : {r.code}</p>}
        <p>{titreMaj(nomPeriode(r.periode))}, du {dateCourte(b.debut)} au {dateCourte(b.fin)}{jours === null ? ' (clôturé)' : jours === 0 ? ', clôture aujourd’hui' : `, clôture dans ${jours} jour${jours > 1 ? 's' : ''}`}.</p>
      </section>
      <section className="gwe-stats" aria-label="Mes chiffres">
        <div><small>Mes achats du mois</small><strong>{fmt(r.pbvMois)} BV</strong><span>{r.minimum ? `minimum ${r.minimum} BV à ${ETOILES(r.rang)}` : 'pas de minimum à ce rang'}</span></div>
        <div><small>Mes achats cumulés</small><strong>{fmt(r.pbvCumule)} BV</strong><span>depuis le début</span></div>
        <div><small>Mon groupe ce mois</small><strong>{fmt(r.gbvMois)} BV</strong><span>moi et mon équipe</span></div>
        <div><small>Filleuls directs</small><strong>{r.filleulsDirects}</strong><span>parrainés par moi</span></div>
      </section>
      {r.alertes.length > 0 && <section className="gwe-carte"><h2>À faire</h2><ul className="gwe-puces">{texteAlertes(r.alertes, r.rang).map(t => <li key={t}>{t}</li>)}</ul></section>}
      {r.prochain ? <section className="gwe-carte"><h2>Vers {ETOILES(r.prochain.rang)}</h2><OptionsRang options={r.prochain.options} /></section>
        : <section className="gwe-carte"><h2>Rang le plus haut</h2><p>Tu as atteint le rang le plus haut du plan.</p></section>}
      <section className="gwe-carte">
        <h2>Mes achats des derniers mois</h2>
        {r.historique.length === 0 ? <p className="gwe-discret">Aucun achat noté.</p> : <ul className="gwe-criteres">{r.historique.map(a => <li key={a.periode}><span>{titreMaj(nomPeriode(a.periode))}</span><b>{fmt(a.bv)} BV</b></li>)}</ul>}
      </section>
      <p className="gwe-discret">Chiffres notés par ton responsable{maj ? `, mis à jour le ${maj.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${maj.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''}. C’est un suivi : seul Green World fait foi pour les rangs.</p>
    </>;
  }
}
