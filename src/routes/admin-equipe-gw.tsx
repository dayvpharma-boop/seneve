import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { CoqueBureauAdmin } from '@/components/CoqueBureauAdmin';
import { apiEquipeGw, type DonneesEquipeGw, type FicheMembreGw, type LigneAchatGw } from '@/lib/equipe-gw-api';
import { dollars, fmt, meilleureOption as meilleure, OptionsRang, Progres, Rang, texteAlertes, texteManque, titreMaj } from '@/components/EquipeGwUi';
import {
  arrondir, bornesPeriode, calculerPeriode, dateCourte, estimerBonus, ETOILES, joursAvantCloture, nomPeriode,
  periodeDecalee, periodeDuJour, pbvMinimum, pourcentDirect, RANG_MAX, resumeMembre,
  type EtatMembreGw, type MembreGw, type ResultatPeriodeGw,
} from '@/lib/equipe-gw';
import './admin-equipe-gw.css';

type Etat = 'chargement' | 'connexion' | 'refuse' | 'erreur' | 'pret';
type Onglet = 'mois' | 'membres' | 'arbre' | 'bonus';
type Ecran = null | { type: 'fiche'; id: string | null; moi?: boolean; parrain?: string | null } | { type: 'detail'; id: string } | { type: 'saisie' };


/** Équipe Green World de l'administrateur (1er janvier 2027) : membres, rangs, BV du mois et bonus estimés.
 *  Réservé aux administrateurs : la base vérifie le rôle à chaque lecture et écriture (fonctions staff_gw_equipe*). */
export function EquipeGreenWorld() {
  const [etat, setEtat] = useState<Etat>('chargement');
  const [donnees, setDonnees] = useState<DonneesEquipeGw | null>(null);
  const [prenom, setPrenom] = useState('');
  const [ordinateur, setOrdinateur] = useState(() => window.matchMedia?.('(min-width:1024px)').matches ?? false);
  useEffect(() => { const m = window.matchMedia?.('(min-width:1024px)'); if (!m) return; const changer = () => setOrdinateur(m.matches); m.addEventListener('change', changer); return () => m.removeEventListener('change', changer); }, []);
  const generation = useRef(0);

  const charger = useCallback(async () => {
    const n = ++generation.current;
    setEtat('chargement');
    try {
      const session = await supabase.auth.getSession();
      if (n !== generation.current) return;
      if (session.error) throw session.error;
      if (!session.data.session) { setDonnees(null); setEtat('connexion'); return; }
      const meta = session.data.session.user?.user_metadata;
      setPrenom(typeof meta?.prenom === 'string' ? meta.prenom : '');
      const me = await supabase.rpc('staff_me');
      if (n !== generation.current) return;
      if (me.error) throw me.error;
      if ((me.data as { admin?: boolean } | null)?.admin !== true) { setDonnees(null); setEtat('refuse'); return; }
      const d = await apiEquipeGw.lire();
      if (n !== generation.current) return;
      setDonnees(d); setEtat('pret');
    } catch (e) {
      if (n !== generation.current) return;
      setDonnees(null);
      setEtat((e as { code?: string })?.code === '42501' ? 'refuse' : 'erreur');
    }
  }, []);

  useEffect(() => {
    document.title = 'Équipe Green World — SÉNEVÉ';
    document.documentElement.lang = 'fr';
    void charger();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(evenement => {
      if (evenement === 'SIGNED_OUT' || evenement === 'SIGNED_IN' || evenement === 'USER_UPDATED') queueMicrotask(() => void charger());
    });
    return () => { generation.current++; subscription.unsubscribe(); };
  }, [charger]);

  const recharger = useCallback(async () => { const d = await apiEquipeGw.lire(); setDonnees(d); }, []);

  if (etat === 'pret' && donnees) {
    const page = <Equipe donnees={donnees} recharger={recharger} />;
    return ordinateur ? <CoqueBureauAdmin prenom={prenom} actif="equipe">{page}</CoqueBureauAdmin> : page;
  }
  return <main className="gwe-etat" lang="fr">
    <p className="gwe-surtitre">Administration SÉNEVÉ</p>
    <h1>Équipe Green World</h1>
    {etat === 'chargement' ? <p role="status">Vérification de ton accès…</p>
      : etat === 'connexion' ? <><p>Connecte-toi avec ton compte administrateur pour ouvrir le suivi de ton équipe.</p><Link className="gwe-bouton" to="/connexion?mode=signin" state={{ retour: '/admin/equipe-gw' }}>Me connecter</Link></>
      : etat === 'refuse' ? <><p role="alert">Cette page est réservée à l’administrateur.</p><Link to="/espace">Revenir à mon espace</Link></>
      : <><p role="alert">Impossible d’ouvrir le suivi de l’équipe pour le moment.</p><button type="button" className="gwe-bouton" onClick={() => void charger()}>Réessayer</button><Link to="/admin">Revenir à l’administration</Link></>}
  </main>;
}

function Equipe({ donnees, recharger }: { donnees: DonneesEquipeGw; recharger: () => Promise<void> }) {
  const [periode, setPeriode] = useState(() => periodeDuJour(new Date()));
  const [onglet, setOnglet] = useState<Onglet>('mois');
  const [ecran, setEcran] = useState<Ecran>(null);
  const [annonce, setAnnonce] = useState('');
  const { membres, achats, lignes, valeurBv } = donnees;
  const res = useMemo(() => calculerPeriode(membres, achats, periode), [membres, achats, periode]);
  const bonus = useMemo(() => estimerBonus(res, valeurBv), [res, valeurBv]);
  const parId = useMemo(() => new Map(membres.map(m => [m.membre_id, m])), [membres]);
  const moi = membres.find(m => m.est_moi) ?? null;
  const nom = (id: string | null) => (id ? parId.get(id)?.nom ?? '—' : moi?.nom ?? 'Toi');
  useEffect(() => { if (!annonce) return; const t = setTimeout(() => setAnnonce(''), 3500); return () => clearTimeout(t); }, [annonce]);
  useEffect(() => { try { window.scrollTo?.({ top: 0 }); } catch { /* jsdom */ } }, [ecran, onglet]);

  const apres = async (message: string) => { await recharger(); setAnnonce(message); };
  // Fiches en attente d'un compte : reliées à l'ouverture si le compte existe maintenant (adresse ou numéro confirmé).
  const rattachementFait = useRef(false);
  useEffect(() => {
    if (rattachementFait.current || !membres.some(m => !m.auth_user_id && m.compte_attendu)) return;
    rattachementFait.current = true;
    apiEquipeGw.rattacherAttendus().then(n => { if (n > 0) void apres(n > 1 ? `${n} fiches viennent d’être reliées à leur compte.` : 'Une fiche vient d’être reliée à son compte.'); }, () => undefined);
  }, [membres]); // eslint-disable-line react-hooks/exhaustive-deps
  // Espace membre : chaque fiche reliée à un compte reçoit son résumé de la période en cours (sans les autres fiches ni tes bonus).
  const [publication, setPublication] = useState<'ok' | 'erreur'>('ok');
  useEffect(() => {
    const relies = membres.filter(m => m.auth_user_id);
    if (!relies.length) return;
    const courante = calculerPeriode(membres, achats, periodeDuJour(new Date()));
    const resumes = relies.flatMap(m => { const r = resumeMembre(courante, m, achats); return r ? [{ membre_id: m.membre_id, periode: courante.periode, resume: r }] : []; });
    let actif = true;
    apiEquipeGw.publierResumes(resumes).then(() => { if (actif) setPublication('ok'); }, () => { if (actif) setPublication('erreur'); });
    return () => { actif = false; };
  }, [membres, achats]);
  const ctx: Ctx = { res, parId, nom, periode, moi, ouvrir: setEcran };

  if (ecran?.type === 'fiche') {
    return <Cadre><FicheMembre membres={membres} id={ecran.id} moi={ecran.moi === true} parrainDefaut={ecran.parrain ?? null}
      fermer={() => setEcran(ecran.id ? { type: 'detail', id: ecran.id } : null)}
      enregistre={async (m, nouveau, message) => { await apres(message ?? (nouveau ? `${m.nom} ajouté.` : 'Fiche enregistrée.')); setEcran(m.est_moi ? null : { type: 'detail', id: m.membre_id }); }} /></Cadre>;
  }
  if (ecran?.type === 'detail' && parId.has(ecran.id)) {
    return <Cadre>{annonce && <p className="gwe-annonce" role="status">{annonce}</p>}<DetailMembre ctx={ctx} id={ecran.id} achats={achats} lignes={lignes} fermer={() => setEcran(null)} change={apres}
      supprime={async () => { await apres('Membre supprimé.'); setEcran(null); }} /></Cadre>;
  }
  if (ecran?.type === 'saisie') {
    return <Cadre><SaisieBv ctx={ctx} achats={achats} fermer={() => setEcran(null)} enregistre={async n => { await apres(`${n > 1 ? `${n} achats ajoutés` : 'Achat ajouté'} aux BV de ${nomPeriode(periode)}.`); setEcran(null); }} /></Cadre>;
  }

  const b = bornesPeriode(periode);
  const jours = joursAvantCloture(periode, new Date());
  return <Cadre>
    <header className="gwe-entete">
      <p className="gwe-surtitre">Administration SÉNEVÉ</p>
      <h1>Équipe Green World</h1>
      <div className="gwe-periode" role="group" aria-label="Période">
        <button type="button" aria-label="Mois précédent" onClick={() => setPeriode(p => periodeDecalee(p, -1))}>‹</button>
        <div><strong>{titreMaj(nomPeriode(periode))}</strong><small>du {dateCourte(b.debut)} au {dateCourte(b.fin)}{jours === null ? ' · clôturé' : jours === 0 ? ' · clôture aujourd’hui' : ` · clôture dans ${jours} jour${jours > 1 ? 's' : ''}`}</small></div>
        <button type="button" aria-label="Mois suivant" onClick={() => setPeriode(p => periodeDecalee(p, 1))}>›</button>
      </div>
      <nav className="gwe-onglets" aria-label="Rubriques">
        {([['mois', 'Ce mois'], ['membres', 'Membres'], ['arbre', 'Arbre'], ['bonus', 'Mes bonus']] as const).map(([id, t]) =>
          <button key={id} type="button" aria-current={onglet === id ? 'page' : undefined} className={onglet === id ? 'actif' : ''} onClick={() => setOnglet(id)}>{t}</button>)}
      </nav>
    </header>
    {annonce && <p className="gwe-annonce" role="status">{annonce}</p>}
    {publication === 'erreur' && <p className="gwe-alerte" role="alert">Les fiches de l’espace membre n’ont pas pu être mises à jour. Recharge la page pour réessayer.</p>}
    {!moi ? <section className="gwe-carte gwe-accueil">
      <h2>Commence par ta propre fiche</h2>
      <p>Ton équipe se range sous toi. Indique ton rang actuel chez Green World et tes achats déjà faits, puis ajoute tes filleuls.</p>
      <button type="button" className="gwe-bouton" onClick={() => setEcran({ type: 'fiche', id: null, moi: true })}>Créer ma fiche</button>
    </section>
      : onglet === 'mois' ? <CeMois ctx={ctx} bonusTotal={bonus ? bonus.totalDollars : null} allerBonus={() => setOnglet('bonus')} />
      : onglet === 'membres' ? <Membres ctx={ctx} />
      : onglet === 'arbre' ? <Arbre ctx={ctx} />
      : <Bonus ctx={ctx} valeurBv={valeurBv} enregistre={v => apres(`Valeur du BV : ${dollars(v)}.`)} />}
  </Cadre>;
}

type Ctx = { res: ResultatPeriodeGw; parId: Map<string, MembreGw>; nom: (id: string | null) => string; periode: string; moi: MembreGw | null; ouvrir: (e: Ecran) => void };

function Cadre({ children }: { children: ReactNode }) { return <div className="gwe" id="equipe-gw" lang="fr"><div className="gwe-page">{children}</div></div>; }

const meilleureOption = (e: EtatMembreGw) => meilleure(e.prochain?.options);
const texteAlerte = (e: EtatMembreGw) => texteAlertes(e.alertes, e.rang);

function LigneMembre({ ctx, id, droite, sous }: { ctx: Ctx; id: string; droite?: ReactNode; sous?: ReactNode }) {
  const e = ctx.res.membres.get(id);
  return <li><button type="button" className="gwe-ligne" onClick={() => ctx.ouvrir({ type: 'detail', id })}>
    <span className="gwe-ligne-txt"><strong>{ctx.nom(id)}{ctx.moi?.membre_id === id ? ' (toi)' : ''}</strong>{sous && <small>{sous}</small>}</span>
    <span className="gwe-ligne-droite">{droite ?? (e && <Rang r={e.rang} />)}</span>
  </button></li>;
}

function CeMois({ ctx, bonusTotal, allerBonus }: { ctx: Ctx; bonusTotal: number | null; allerBonus: () => void }) {
  const { res } = ctx;
  const t = res.tableau;
  const moiEtat = ctx.moi ? res.membres.get(ctx.moi.membre_id) : undefined;
  const opt = moiEtat ? meilleureOption(moiEtat) : null;
  return <>
    <section className="gwe-stats" aria-label="Chiffres du mois">
      <div><small>Volume de l’équipe</small><strong>{fmt(t.volumeEquipe)} BV</strong><span>avec toi : {fmt(t.volumeGroupe)} BV</span></div>
      <div><small>Membres actifs</small><strong>{t.actifs} sur {t.membres}</strong><span>ont acheté ce mois</span></div>
      <div><small>Nouveaux</small><strong>{t.nouveaux.length}</strong><span>entrés ce mois</span></div>
      <button type="button" onClick={allerBonus}><small>Tes bonus estimés</small><strong>{bonusTotal === null ? '—' : dollars(bonusTotal)}</strong><span>estimation, voir le détail</span></button>
    </section>
    <button type="button" className="gwe-bouton gwe-large" onClick={() => ctx.ouvrir({ type: 'saisie' })}>Ajouter des BV · {nomPeriode(ctx.periode)}</button>
    {moiEtat && <section className="gwe-carte">
      <h2>Ton rang : <Rang r={moiEtat.rang} /></h2>
      {moiEtat.prochain && opt ? <><p>Vers {ETOILES(moiEtat.prochain.rang)}, le plus proche : {opt.libelle.toLowerCase()}.</p><Progres valeur={opt.progression} /><p className="gwe-discret">{texteManque(opt)}</p></> : <p>Tu es au rang le plus haut du plan.</p>}
    </section>}
    <section className="gwe-carte">
      <h2>À surveiller</h2>
      {t.alertes.length === 0 ? <p className="gwe-discret">Aucune alerte ce mois-ci.</p> : <ul className="gwe-liste">{t.alertes.map(id => <LigneMembre key={id} ctx={ctx} id={id} sous={texteAlerte(res.membres.get(id)!).join(' · ')} />)}</ul>}
    </section>
    <section className="gwe-carte">
      <h2>Qui monte</h2>
      {t.montees.length === 0 ? <p className="gwe-discret">Personne n’a changé de rang ce mois-ci.</p> : <ul className="gwe-liste">{t.montees.map(id => { const e = res.membres.get(id)!; return <LigneMembre key={id} ctx={ctx} id={id} sous={`${ETOILES(e.rangAvant)} → ${ETOILES(e.rang)}`} />; })}</ul>}
    </section>
    <section className="gwe-carte">
      <h2>Proches du rang suivant</h2>
      {t.proches.length === 0 ? <p className="gwe-discret">Personne n’est encore à 70 % du rang suivant.</p> : <ul className="gwe-liste">{t.proches.map(id => { const e = res.membres.get(id)!; const o = meilleureOption(e)!; return <LigneMembre key={id} ctx={ctx} id={id} sous={<>{`Vers ${ETOILES(e.prochain!.rang)} · ${texteManque(o)}`}<Progres valeur={o.progression} /></>} />; })}</ul>}
    </section>
  </>;
}

function Membres({ ctx }: { ctx: Ctx }) {
  const [q, setQ] = useState('');
  const simple = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const tous = [...ctx.parId.values()].filter(m => !m.est_moi).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const liste = q.trim() ? tous.filter(m => simple(`${m.nom} ${m.code_distributeur} ${m.telephone}`).includes(simple(q.trim()))) : tous;
  return <>
    <div className="gwe-outils">
      <input type="search" aria-label="Chercher un membre" placeholder="Chercher un nom, un code" value={q} onChange={e => setQ(e.target.value)} />
      <button type="button" className="gwe-bouton" onClick={() => ctx.ouvrir({ type: 'fiche', id: null })}>Ajouter</button>
    </div>
    <section className="gwe-carte">
      <h2>{tous.length} membre{tous.length > 1 ? 's' : ''}</h2>
      {liste.length === 0 ? <p className="gwe-discret">{tous.length ? 'Aucun membre ne correspond.' : 'Ajoute ton premier filleul avec le bouton Ajouter.'}</p>
        : <ul className="gwe-liste">{liste.map(m => {
          const e = ctx.res.membres.get(m.membre_id);
          return <LigneMembre key={m.membre_id} ctx={ctx} id={m.membre_id}
            sous={e ? `${fmt(e.pbvMois)} BV ce mois · parrain : ${ctx.nom(e.parrainCalcul)}${m.auth_user_id ? ' · voit sa fiche' : ''}${e.alertes.length ? ' · ⚠' : ''}` : 'Pas encore entré à cette période'}
            droite={e ? <Rang r={e.rang} /> : <span className="gwe-discret">—</span>} />;
        })}</ul>}
    </section>
  </>;
}

function Arbre({ ctx }: { ctx: Ctx }) {
  const { res } = ctx;
  const racineSansMoi = !ctx.moi;
  return <section className="gwe-carte">
    <h2>Ton arbre</h2>
    <p className="gwe-discret">BV du mois du membre, puis du groupe entier sous lui.</p>
    <ul className="gwe-arbre">{res.ordre.map(id => {
      const e = res.membres.get(id)!;
      const niveau = Math.min(e.generation - (racineSansMoi ? 1 : 0), 8);
      return <li key={id} style={{ ['--niveau' as string]: niveau }}>
        <button type="button" onClick={() => ctx.ouvrir({ type: 'detail', id })}>
          <span className="gwe-ligne-txt"><strong>{ctx.nom(id)}{ctx.moi?.membre_id === id ? ' (toi)' : ''}</strong><small>{e.generation > 0 ? `Génération ${e.generation} · ` : ''}{fmt(e.pbvMois)} BV · groupe {fmt(e.gbvMois)} BV{e.alertes.length ? ' · ⚠' : ''}</small></span>
          <Rang r={e.rang} />
        </button>
      </li>;
    })}</ul>
  </section>;
}

function Bonus({ ctx, valeurBv, enregistre }: { ctx: Ctx; valeurBv: number; enregistre: (v: number) => Promise<void> }) {
  const b = estimerBonus(ctx.res, valeurBv);
  const [valeur, setValeur] = useState(String(valeurBv).replace('.', ','));
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [ouvert, setOuvert] = useState<string | null>(null);
  if (!b) return null;
  const sauver = async (ev: FormEvent) => {
    ev.preventDefault(); setErreur('');
    const v = Number(valeur.replace(',', '.').trim());
    if (!Number.isFinite(v) || v <= 0 || v >= 1000) { setErreur('Indique une valeur en dollars, par exemple 0,8.'); return; }
    setEnvoi(true);
    try { await apiEquipeGw.enregistrerValeurBv(v); await enregistre(v); } catch (e) { setErreur((e as Error).message); } finally { setEnvoi(false); }
  };
  return <>
    <p className="gwe-avertissement" role="note">Estimation seulement : Green World calcule et verse les bonus. Ce que la société paiera peut être différent.</p>
    <section className="gwe-carte gwe-total">
      <small>Tes bonus estimés pour {nomPeriode(ctx.periode)}</small>
      <strong>{dollars(b.totalDollars)}</strong>
      <span>{fmt(b.totalBv)} BV × {dollars(b.valeurBv)} le BV · rang {ETOILES(b.rang)}</span>
      {!b.minimumFait && <p role="alert" className="gwe-alerte">Ton achat du mois ({fmt(b.pbvMois)} BV) est sous les {b.minimum} BV demandés à {ETOILES(b.rang)} : pas de bonus mensuel tant qu’il n’est pas fait.</p>}
    </section>
    <section className="gwe-carte">
      <h2>Détail</h2>
      <ul className="gwe-bonus">{b.lignes.map(l => <li key={l.cle}>
        <button type="button" aria-expanded={ouvert === l.cle} onClick={() => setOuvert(o => o === l.cle ? null : l.cle)}>
          <span className="gwe-ligne-txt"><strong>{l.libelle}{l.estimation && <em> estimation</em>}</strong><small>{l.explication}</small></span>
          <span className="gwe-montant">{fmt(l.bv)} BV<small>{dollars(l.bv * b.valeurBv)}</small></span>
        </button>
        {ouvert === l.cle && <ul className="gwe-details">{l.details.length === 0 ? <li className="gwe-discret">Rien ce mois-ci.</li> : l.details.map(d => <li key={d.membre_id}><span>{ctx.nom(d.membre_id)} · {d.texte}</span><b>{fmt(d.bv)} BV</b></li>)}</ul>}
      </li>)}</ul>
      <p className="gwe-discret">Pas compté ici : {b.horsCalcul.join(', ')}.</p>
    </section>
    <section className="gwe-carte">
      <h2>Valeur du BV</h2>
      <form className="gwe-outils" onSubmit={sauver}>
        <label className="gwe-champ-court"><span>1 BV =</span><input inputMode="decimal" aria-label="Valeur d’un BV en dollars" value={valeur} onChange={e => setValeur(e.target.value)} /><span>$</span></label>
        <button type="submit" className="gwe-bouton" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer'}</button>
      </form>
      {erreur && <p role="alert" className="gwe-alerte">{erreur}</p>}
      <p className="gwe-discret">Tu as indiqué 0,8 $ le 1er janvier. Change-la dès que Green World te donne le chiffre exact.</p>
    </section>
    <section className="gwe-carte">
      <h2>Comment c’est calculé</h2>
      <ul className="gwe-puces">
        <li>Bonus direct : {pourcentDirect(b.rang)} % (ton rang) de tes achats personnels du mois.</li>
        <li>Bonus indirect (estimation) : sur chaque achat de ton équipe, la différence entre ton % et le plus haut % placé entre toi et l’acheteur. La brochure ne détaille pas ce calcul.</li>
        <li>Parrainage : sur le premier achat d’un nouveau, jusqu’à 80 BV, selon sa génération sous toi.</li>
        <li>Leadership (estimation, 5★ et plus) : SSD compris comme un membre de ton aval de rang égal ou supérieur au tien.</li>
        <li>Achat minimum du mois pour toucher le bonus : {pbvMinimum(b.rang) || 'aucun indiqué'}{pbvMinimum(b.rang) ? ' BV' : ''} à ton rang.</li>
        <li>Rangs : « volume cumulé du groupe » (CBV) compris comme tes BV cumulés plus ceux de tout ton groupe ; un réseau « avec un 3★ » est une branche directe où se trouve au moins un 3★.</li>
      </ul>
    </section>
  </>;
}

function CompteMembre({ m, change }: { m: MembreGw; change: (message: string) => Promise<void> }) {
  const [saisie, setSaisie] = useState('');
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const agir = async (ev?: FormEvent) => {
    ev?.preventDefault(); setErreur('');
    if (!m.auth_user_id && !saisie.trim()) { setErreur('Indique l’adresse e-mail ou le numéro de son compte SÉNEVÉ.'); return; }
    setEnvoi(true);
    try {
      if (m.auth_user_id) { await apiEquipeGw.delierCompte(m.membre_id); await change('Lien retiré : ce compte ne voit plus la fiche.'); }
      else { await apiEquipeGw.lierCompte(m.membre_id, saisie.trim()); setSaisie(''); await change(`${m.nom} peut maintenant voir sa fiche dans SÉNEVÉ.`); }
    } catch (e) { setErreur((e as Error).message); } finally { setEnvoi(false); }
  };
  return <section className="gwe-carte">
    <h2>Espace membre</h2>
    {m.auth_user_id ? <>
      <p>Relié au compte SÉNEVÉ <strong>{m.compte ?? 'sans adresse'}</strong>. {m.est_moi ? 'Tu vois' : 'Il voit'} seulement cette fiche : rang, achats, ce qui manque pour le rang suivant. Ni les autres membres, ni tes bonus.</p>
      <p className="gwe-discret">Dans SÉNEVÉ : Mes réglages, puis Mon suivi Green World.</p>
      <button type="button" className="gwe-bouton-second" disabled={envoi} onClick={() => void agir()}>{envoi ? 'Un instant…' : 'Retirer le lien'}</button>
    </> : <form className="gwe-fiche" onSubmit={agir} noValidate>
      {m.compte_attendu && <p className="gwe-annonce">En attente du compte <strong>{m.compte_attendu}</strong> : la fiche se reliera dès que ce compte existera dans SÉNEVÉ.</p>}
      <p className="gwe-discret">Relie cette fiche au compte SÉNEVÉ de {m.est_moi ? 'ton choix' : 'ce membre'} pour qu’il voie son rang et ce qui lui manque, sans voir les autres ni tes bonus.</p>
      <label><span>Adresse e-mail ou numéro de son compte SÉNEVÉ</span><input value={saisie} onChange={e => setSaisie(e.target.value)} autoComplete="off" inputMode="email" /></label>
      <button type="submit" className="gwe-bouton" disabled={envoi}>{envoi ? 'Un instant…' : 'Relier'}</button>
    </form>}
    {erreur && <p role="alert" className="gwe-alerte">{erreur}</p>}
  </section>;
}

function DetailMembre({ ctx, id, achats, lignes, fermer, supprime, change }: { ctx: Ctx; id: string; achats: DonneesEquipeGw['achats']; lignes: LigneAchatGw[]; fermer: () => void; supprime: () => Promise<void>; change: (message: string) => Promise<void> }) {
  const m = ctx.parId.get(id)!;
  const e = ctx.res.membres.get(id);
  const [erreur, setErreur] = useState('');
  const [confirmer, setConfirmer] = useState(false);
  const historique = achats.filter(a => a.membre_id === id).sort((a, b) => b.periode.localeCompare(a.periode)).slice(0, 12);
  const filleuls = [...ctx.parId.values()].filter(x => x.parrain_id === id || (!x.parrain_id && !x.est_moi && m.est_moi)).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const supprimer = async () => {
    setErreur('');
    try { await apiEquipeGw.supprimerMembre(id); await supprime(); } catch (err) { setErreur((err as Error).message); setConfirmer(false); }
  };
  return <>
    <div className="gwe-barre-retour"><button type="button" onClick={fermer}>‹ Retour</button><button type="button" onClick={() => ctx.ouvrir({ type: 'fiche', id, moi: m.est_moi })}>Modifier</button></div>
    <section className="gwe-carte">
      <p className="gwe-surtitre">{m.est_moi ? 'Ta fiche' : 'Membre'}</p>
      <h1 className="gwe-nom">{m.nom} {e && <Rang r={e.rang} />}</h1>
      <dl className="gwe-infos">
        {m.code_distributeur && <><dt>Code Green World</dt><dd>{m.code_distributeur}</dd></>}
        {m.telephone && <><dt>Téléphone</dt><dd><a href={`tel:${m.telephone.replace(/[^\d+]/g, '')}`}>{m.telephone}</a></dd></>}
        {!m.est_moi && <><dt>Parrain</dt><dd>{ctx.nom(m.parrain_id)}</dd></>}
        {m.date_entree && <><dt>Entrée</dt><dd>{new Date(`${m.date_entree}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</dd></>}
        {e && <><dt>BV de {nomPeriode(ctx.periode)}</dt><dd>{fmt(e.pbvMois)} BV</dd><dt>BV personnels cumulés</dt><dd>{fmt(e.pbvCumule)} BV</dd><dt>Volume cumulé du groupe</dt><dd>{fmt(e.cbv)} BV</dd><dt>Groupe ce mois</dt><dd>{fmt(e.gbvMois)} BV</dd></>}
      </dl>
      {m.notes && <p className="gwe-notes">{m.notes}</p>}
    </section>
    <CompteMembre m={m} change={change} />
    {e && e.alertes.length > 0 && <section className="gwe-carte"><h2>À surveiller</h2><ul className="gwe-puces">{texteAlerte(e).map(t => <li key={t}>{t}</li>)}</ul></section>}
    {!e && <p className="gwe-discret">Ce membre n’était pas encore entré en {nomPeriode(ctx.periode)}.</p>}
    {e?.prochain && <section className="gwe-carte">
      <h2>Vers {ETOILES(e.prochain.rang)}</h2>
      <OptionsRang options={e.prochain.options} />
    </section>}
    <section className="gwe-carte">
      <h2>{m.est_moi ? 'Tes filleuls directs' : 'Ses filleuls directs'}</h2>
      {filleuls.length === 0 ? <p className="gwe-discret">Aucun pour l’instant.</p> : <ul className="gwe-liste">{filleuls.map(f => <LigneMembre key={f.membre_id} ctx={ctx} id={f.membre_id} />)}</ul>}
      <button type="button" className="gwe-bouton-second" onClick={() => ctx.ouvrir({ type: 'fiche', id: null, parrain: m.est_moi ? null : id })}>Ajouter un filleul</button>
    </section>
    <AchatsDuMois ctx={ctx} lignes={lignes.filter(l => l.membre_id === id && l.periode === ctx.periode)} change={change} />
    <section className="gwe-carte">
      <h2>Totaux des derniers mois</h2>
      {historique.length === 0 ? <p className="gwe-discret">Aucun achat saisi.</p> : <ul className="gwe-criteres">{historique.map(a => <li key={a.periode}><span>{titreMaj(nomPeriode(a.periode))}</span><b>{fmt(a.bv)} BV</b></li>)}</ul>}
    </section>
    <section className="gwe-carte gwe-danger">
      {erreur && <p role="alert" className="gwe-alerte">{erreur}</p>}
      {!confirmer ? <button type="button" className="gwe-bouton-second gwe-rouge" onClick={() => setConfirmer(true)}>Supprimer {m.est_moi ? 'ma fiche' : 'ce membre'}</button>
        : <><p>Supprimer {m.nom} et tous ses achats saisis ? Cette action est définitive.</p><div className="gwe-outils"><button type="button" className="gwe-bouton gwe-fond-rouge" onClick={() => void supprimer()}>Oui, supprimer</button><button type="button" className="gwe-bouton-second" onClick={() => setConfirmer(false)}>Annuler</button></div></>}
    </section>
  </>;
}

function descendants(membres: MembreGw[], id: string): Set<string> {
  const d = new Set<string>([id]);
  let change = true;
  while (change) { change = false; for (const m of membres) if (m.parrain_id && d.has(m.parrain_id) && !d.has(m.membre_id)) { d.add(m.membre_id); change = true; } }
  return d;
}

function FicheMembre({ membres, id, moi, parrainDefaut, fermer, enregistre }: { membres: MembreGw[]; id: string | null; moi: boolean; parrainDefaut: string | null; fermer: () => void; enregistre: (m: MembreGw, nouveau: boolean, message?: string) => Promise<void> }) {
  const existant = id ? membres.find(m => m.membre_id === id) ?? null : null;
  const estMoi = existant ? existant.est_moi : moi;
  const [f, setF] = useState(() => ({
    nom: existant?.nom ?? (estMoi ? 'Justin Tshims' : ''), telephone: existant?.telephone ?? '', code_distributeur: existant?.code_distributeur ?? '',
    parrain_id: existant ? existant.parrain_id ?? '' : parrainDefaut ?? '', date_entree: existant?.date_entree ?? (estMoi ? '' : new Date().toLocaleDateString('sv-SE')),
    kit_achete: existant?.kit_achete ?? true, rang_initial: String(existant?.rang_initial ?? 0), bv_initial: existant?.bv_initial ? String(existant.bv_initial).replace('.', ',') : '', notes: existant?.notes ?? '', compte: existant?.compte_attendu ?? '',
  }));
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const exclus = id ? descendants(membres, id) : new Set<string>();
  const parrains = membres.filter(m => !m.est_moi && !exclus.has(m.membre_id)).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const moiNom = membres.find(m => m.est_moi)?.nom;
  const maj = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF(x => ({ ...x, [k]: v }));
  const valider = async (ev: FormEvent) => {
    ev.preventDefault(); setErreur('');
    if (!f.nom.trim()) { setErreur('Indique le nom.'); return; }
    const bv = f.bv_initial.trim() ? Number(f.bv_initial.replace(',', '.').replace(/\s/g, '')) : 0;
    if (!Number.isFinite(bv) || bv < 0) { setErreur('Les BV déjà cumulés doivent être un nombre positif.'); return; }
    const fiche: FicheMembreGw = { nom: f.nom.trim(), telephone: f.telephone.trim(), code_distributeur: f.code_distributeur.trim(), parrain_id: estMoi ? null : f.parrain_id || null,
      date_entree: f.date_entree || null, kit_achete: f.kit_achete, rang_initial: Number(f.rang_initial) || 0, bv_initial: bv, notes: f.notes.trim(), est_moi: estMoi };
    setEnvoi(true);
    try {
      const m = await apiEquipeGw.enregistrerMembre(id, existant?.modifie_le ?? null, fiche);
      // Compte SÉNEVÉ : relié tout de suite s'il existe, sinon gardé en attente (fiche pas encore reliée seulement).
      const compte = f.compte.trim();
      if (m.auth_user_id || compte === (existant?.compte_attendu ?? '')) { await enregistre(m, !id); return; }
      try {
        const c = await apiEquipeGw.compteAttendu(m.membre_id, compte);
        const base = !id ? `${m.nom} ajouté.` : 'Fiche enregistrée.';
        await enregistre(c, !id, c.auth_user_id ? `${base} Relié à son compte SÉNEVÉ : il voit déjà sa fiche.` : compte ? `${base} Sa fiche se reliera dès qu’il aura un compte SÉNEVÉ avec cette adresse ou ce numéro.` : base);
      } catch (e) { await enregistre(m, !id, `Fiche enregistrée, mais pas reliée : ${(e as Error).message}`); }
    }
    catch (e) { setErreur((e as Error).message); }
    finally { setEnvoi(false); }
  };
  return <form className="gwe-fiche" onSubmit={valider} noValidate>
    <div className="gwe-barre-retour"><button type="button" onClick={fermer}>‹ Annuler</button></div>
    <section className="gwe-carte">
      <h1>{estMoi ? (id ? 'Ta fiche' : 'Créer ta fiche') : id ? 'Modifier le membre' : 'Nouveau membre'}</h1>
      <label><span>Nom complet</span><input required value={f.nom} onChange={e => maj('nom', e.target.value)} maxLength={120} autoComplete="off" /></label>
      <label><span>Téléphone</span><input type="tel" value={f.telephone} onChange={e => maj('telephone', e.target.value)} maxLength={40} autoComplete="off" /></label>
      <label><span>Code distributeur Green World</span><input value={f.code_distributeur} onChange={e => maj('code_distributeur', e.target.value)} maxLength={40} autoComplete="off" /></label>
      {!existant?.auth_user_id && <label><span>E-mail ou numéro SÉNEVÉ (facultatif)</span><input value={f.compte} onChange={e => maj('compte', e.target.value)} maxLength={120} autoComplete="off" inputMode="email" /><small className="gwe-discret">{estMoi ? 'Pour voir ta propre fiche dans ton espace membre.' : 'Il verra seulement sa fiche. S’il n’a pas encore de compte, la fiche se reliera dès qu’il en créera un avec cette adresse ou ce numéro.'}</small></label>}
      {!estMoi && <label><span>Parrain</span><select value={f.parrain_id} onChange={e => maj('parrain_id', e.target.value)}>
        <option value="">{moiNom ? `${moiNom} (toi)` : 'Toi'}</option>
        {parrains.map(p => <option key={p.membre_id} value={p.membre_id}>{p.nom}</option>)}
      </select></label>}
      <label><span>Date d’entrée</span><input type="date" value={f.date_entree} onChange={e => maj('date_entree', e.target.value)} /></label>
      <label className="gwe-case"><input type="checkbox" checked={f.kit_achete} onChange={e => maj('kit_achete', e.target.checked)} /><span>Kit d’affaires acheté (1★)</span></label>
    </section>
    <section className="gwe-carte">
      <h2>Avant ce suivi</h2>
      <p className="gwe-discret">Pour que le rang soit juste dès le départ. Un rang n’est jamais retiré.</p>
      <label><span>Rang déjà atteint chez Green World</span><select value={f.rang_initial} onChange={e => maj('rang_initial', e.target.value)}>
        <option value="0">Aucun ou je ne sais pas</option>{Array.from({ length: RANG_MAX }, (_, i) => <option key={i + 1} value={String(i + 1)}>{i + 1}★</option>)}
      </select></label>
      <label><span>BV personnels déjà cumulés</span><input inputMode="decimal" value={f.bv_initial} onChange={e => maj('bv_initial', e.target.value)} placeholder="0" /></label>
      <label><span>Notes</span><textarea value={f.notes} onChange={e => maj('notes', e.target.value)} maxLength={2000} rows={3} /></label>
    </section>
    {erreur && <p role="alert" className="gwe-alerte">{erreur}</p>}
    <button type="submit" className="gwe-bouton gwe-large" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer'}</button>
  </form>;
}

const dateAchat = (l: LigneAchatGw) => {
  const d = new Date(l.cree_le);
  return Number.isNaN(d.getTime()) ? 'Achat' : d.toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

/** Achats saisis pour le mois affiché. Une erreur se corrige en retirant l'achat, jamais en réécrivant le total. */
function AchatsDuMois({ ctx, lignes, change }: { ctx: Ctx; lignes: LigneAchatGw[]; change: (message: string) => Promise<void> }) {
  const [aRetirer, setARetirer] = useState<string | null>(null);
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const total = lignes.reduce((s, l) => s + l.bv, 0);
  const retirer = async (l: LigneAchatGw) => {
    setErreur(''); setEnvoi(true);
    try { await apiEquipeGw.retirerAchat(l.ligne_id); setARetirer(null); await change(`Achat de ${fmt(l.bv)} BV retiré.`); }
    catch (e) { setErreur((e as Error).message); }
    finally { setEnvoi(false); }
  };
  return <section className="gwe-carte">
    <h2>Achats de {nomPeriode(ctx.periode)}</h2>
    {lignes.length === 0 ? <p className="gwe-discret">Aucun achat saisi ce mois.</p> : <>
      <ul className="gwe-achats">{lignes.map(l => <li key={l.ligne_id}>
        {aRetirer === l.ligne_id ? <div className="gwe-retrait">
          <p>Retirer cet achat de {fmt(l.bv)} BV ? Le total du mois passera à {fmt(arrondir(total - l.bv))} BV.</p>
          <div className="gwe-outils"><button type="button" className="gwe-bouton gwe-fond-rouge" disabled={envoi} onClick={() => void retirer(l)}>{envoi ? 'Un instant…' : 'Oui, retirer'}</button><button type="button" className="gwe-bouton-second" onClick={() => setARetirer(null)}>Annuler</button></div>
        </div> : <>
          <span>{l.reprise ? 'Total déjà enregistré' : dateAchat(l)}</span>
          <b>+ {fmt(l.bv)} BV</b>
          <button type="button" className="gwe-petit-lien" aria-label={`Retirer l’achat de ${fmt(l.bv)} BV`} onClick={() => { setErreur(''); setARetirer(l.ligne_id); }}>Retirer</button>
        </>}
      </li>)}</ul>
      <p className="gwe-total-saisie">Total du mois : <strong>{fmt(total)} BV</strong></p>
    </>}
    <p className="gwe-discret">« Retirer » sert seulement à corriger une erreur de saisie.</p>
    {erreur && <p role="alert" className="gwe-alerte">{erreur}</p>}
  </section>;
}

/** Saisie par ajout : les cases partent vides, chaque BV tapé est un nouvel achat ajouté au total du mois. */
function SaisieBv({ ctx, achats, fermer, enregistre }: { ctx: Ctx; achats: DonneesEquipeGw['achats']; fermer: () => void; enregistre: (n: number) => Promise<void> }) {
  const actuels = useMemo(() => new Map(achats.filter(a => a.periode === ctx.periode).map(a => [a.membre_id, a.bv])), [achats, ctx.periode]);
  const liste = ctx.res.ordre;
  const [valeurs, setValeurs] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const lire = (s: string | undefined) => { const t = (s ?? '').replace(',', '.').replace(/\s/g, ''); return t ? Number(t) : 0; };
  const total = liste.reduce((s, id) => s + (Number.isFinite(lire(valeurs[id])) && lire(valeurs[id]) > 0 ? lire(valeurs[id]) : 0), 0);
  const valider = async (ev: FormEvent) => {
    ev.preventDefault(); setErreur('');
    const lignes: { membre_id: string; bv: number }[] = [];
    for (const id of liste) {
      const v = lire(valeurs[id]);
      if (!Number.isFinite(v) || v < 0) { setErreur(`Le BV de ${ctx.nom(id)} n’est pas un nombre valable.`); return; }
      if (v > 0) lignes.push({ membre_id: id, bv: arrondir(v) });
    }
    if (!lignes.length) { setErreur('Tape le BV du nouvel achat en face du bon nom.'); return; }
    setEnvoi(true);
    try { const n = await apiEquipeGw.ajouterBv(ctx.periode, lignes); await enregistre(n || lignes.length); }
    catch (e) { setErreur((e as Error).message); }
    finally { setEnvoi(false); }
  };
  const b = bornesPeriode(ctx.periode);
  return <form className="gwe-fiche" onSubmit={valider} noValidate>
    <div className="gwe-barre-retour"><button type="button" onClick={fermer}>‹ Annuler</button></div>
    <section className="gwe-carte">
      <h1>Ajouter des BV · {nomPeriode(ctx.periode)}</h1>
      <p className="gwe-discret">Tape seulement le nouvel achat (du {dateCourte(b.debut)} au {dateCourte(b.fin)}). Il s’ajoute au total déjà enregistré : rien n’est effacé. Laisse vide pour les autres.</p>
      <ul className="gwe-saisie">{liste.map(id => {
        const e = ctx.res.membres.get(id)!;
        const deja = actuels.get(id) ?? 0;
        return <li key={id} style={{ ['--niveau' as string]: Math.min(e.generation, 6) }}>
          <label htmlFor={`bv-${id}`}><strong>{ctx.nom(id)}{ctx.moi?.membre_id === id ? ' (toi)' : ''}</strong><small>{ETOILES(e.rang)} · déjà {fmt(deja)} BV ce mois</small></label>
          <input id={`bv-${id}`} inputMode="decimal" placeholder="+ BV" aria-label={`Nouvel achat de ${ctx.nom(id)}, en BV`} value={valeurs[id] ?? ''} onChange={ev => setValeurs(v => ({ ...v, [id]: ev.target.value }))} />
        </li>;
      })}</ul>
      <p className="gwe-total-saisie">À ajouter : <strong>{fmt(total)} BV</strong></p>
    </section>
    {erreur && <p role="alert" className="gwe-alerte">{erreur}</p>}
    <button type="submit" className="gwe-bouton gwe-large" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Ajouter les BV'}</button>
  </form>;
}
