/** Équipe Green World (administration) : calculs des rangs, de la progression et des bonus estimés.
 *  Règles reprises de la brochure du plan de compensation Green World Afrique (photos du 1er janvier 2027).
 *  Tout ce qui n'y est pas écrit clairement est marqué « estimation » avec son hypothèse.
 *  Ces chiffres ne sont jamais ce que Green World paiera : seule la société calcule et verse les bonus.
 *  Module pur (aucun appel réseau) : testé à part, et recoupé par une seconde implémentation indépendante. */

export type MembreGw = {
  membre_id: string;
  nom: string;
  telephone: string;
  code_distributeur: string;
  /** null : directement sous toi (ou toi-même). */
  parrain_id: string | null;
  /** AAAA-MM-JJ ou null si inconnue. */
  date_entree: string | null;
  kit_achete: boolean;
  /** Rang déjà donné par Green World avant le suivi ici (0 à 8). Un statut n'est jamais rétrogradé. */
  rang_initial: number;
  /** BV personnels cumulés avant le premier mois saisi ici. */
  bv_initial: number;
  notes: string;
  est_moi: boolean;
  cree_le?: string;
  modifie_le?: string;
  /** Compte SÉNEVÉ relié (espace membre) et son adresse ou numéro, vus par l'administrateur seulement. */
  auth_user_id?: string | null;
  compte?: string | null;
  /** Adresse ou numéro saisi, en attente d'un compte SÉNEVÉ (fiche pas encore reliée). */
  compte_attendu?: string;
};

/** Achat personnel (PBV) d'un membre pour une période. periode : « AAAA-MM » (clôture le 25 de ce mois). */
export type AchatGw = { membre_id: string; periode: string; bv: number };

export const JOUR_CLOTURE = 25;
export const RANG_MAX = 8;
/** % de bonus direct par rang (1★ : marge de vente au détail seulement). */
export const POURCENT_DIRECT: readonly number[] = [0, 0, 5, 20, 25, 30, 35, 40, 45];
export const pourcentDirect = (r: number) => POURCENT_DIRECT[r] ?? 0;
/** Achat personnel minimum du mois pour toucher le bonus mensuel (non précisé pour 1★ et 2★). */
export const PBV_MINIMUM: readonly number[] = [0, 0, 0, 10, 10, 20, 30, 40, 50];
export const pbvMinimum = (r: number) => PBV_MINIMUM[r] ?? 0;
/** 4★ à 8★ : option 1 (3 réseaux) CBV, option 2 (2 réseaux) CBV, option 3 PBV cumulé. */
export const SEUILS_RESEAUX: Record<number, { trois: number; deux: number; personnel: number }> = {
  4: { trois: 1_000, deux: 2_000, personnel: 1_000 },
  5: { trois: 4_000, deux: 8_000, personnel: 16_000 },
  6: { trois: 20_000, deux: 40_000, personnel: 80_000 },
  7: { trois: 80_000, deux: 160_000, personnel: 320_000 },
  8: { trois: 320_000, deux: 640_000, personnel: 1_280_000 },
};
/** Leadership : GBV du mois requis et % par génération de SSD. */
export const LEADERSHIP: Record<number, { gbv: number; generations: number[] }> = {
  5: { gbv: 500, generations: [1] },
  6: { gbv: 800, generations: [1, 0.5, 0.5] },
  7: { gbv: 1_600, generations: [1, 0.5, 0.5, 0.5, 0.5] },
  8: { gbv: 2_500, generations: [1, 1, 0.5, 0.5, 0.5, 0.3, 0.2, 0.2] },
};
/** Parrainage exceptionnel : dernière génération payée à 1 % (à partir de la 2e), selon le rang. */
export const PARRAINAGE_DERNIERE_GEN: readonly number[] = [0, 0, 1, 3, 5, 7, 8, 9, 10];
export const PARRAINAGE_BASE_MAX = 80;
export const DEPARTEMENT_BV = 2_000;

const EPS = 1e-9;
const atteint = (valeur: number, seuil: number) => valeur + EPS >= seuil;
export const arrondir = (n: number) => Math.round(n * 100) / 100;
/** Nombre écrit à la française (virgule), deux décimales au plus. */
export const enFr = (n: number) => arrondir(n).toLocaleString('fr-FR', { maximumFractionDigits: 2 });

// ---------- Périodes (clôture le 25) ----------

const pad = (n: number) => String(n).padStart(2, '0');
export function cleePeriode(annee: number, mois: number): string {
  const d = new Date(Date.UTC(annee, mois - 1, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}
function decouper(p: string): [number, number] {
  const m = /^(\d{4})-(\d{2})$/.exec(p);
  if (!m) throw new Error(`Période invalide : ${p}`);
  return [Number(m[1]), Number(m[2])];
}
export function periodeDecalee(p: string, n: number): string { const [a, m] = decouper(p); return cleePeriode(a, m + n); }
/** Période à laquelle appartient un jour : après le 25, c'est déjà la période du mois suivant. */
export function periodeDuJour(jour: string | Date): string {
  let a: number, m: number, j: number;
  if (typeof jour === 'string') { const x = /^(\d{4})-(\d{2})-(\d{2})/.exec(jour); if (!x) throw new Error(`Date invalide : ${jour}`); a = Number(x[1]); m = Number(x[2]); j = Number(x[3]); }
  else { a = jour.getFullYear(); m = jour.getMonth() + 1; j = jour.getDate(); }
  return j > JOUR_CLOTURE ? cleePeriode(a, m + 1) : cleePeriode(a, m);
}
/** Premier et dernier jour d'une période (AAAA-MM-JJ). */
export function bornesPeriode(p: string): { debut: string; fin: string } {
  const [a, m] = decouper(p);
  const avant = decouper(periodeDecalee(p, -1));
  return { debut: `${avant[0]}-${pad(avant[1])}-${pad(JOUR_CLOTURE + 1)}`, fin: `${a}-${pad(m)}-${pad(JOUR_CLOTURE)}` };
}
/** Jours restants avant la clôture (0 le jour même), ou null si la période est passée. */
export function joursAvantCloture(p: string, aujourdhui: Date): number | null {
  const [a, m] = decouper(p);
  const fin = Date.UTC(a, m - 1, JOUR_CLOTURE);
  const jour = Date.UTC(aujourdhui.getFullYear(), aujourdhui.getMonth(), aujourdhui.getDate());
  const n = Math.round((fin - jour) / 86_400_000);
  return n < 0 ? null : n;
}
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export function nomPeriode(p: string): string { const [a, m] = decouper(p); return `${MOIS[m - 1] ?? ''} ${a}`; }
export function dateCourte(iso: string): string { const [, m = 1, j = 1] = iso.split('-').map(Number); return `${j} ${MOIS[m - 1] ?? ''}`; }

// ---------- Calcul d'une période ----------

export type CritereGw = { libelle: string; actuel: number; requis: number };
export type OptionRangGw = { libelle: string; criteres: CritereGw[]; progression: number };
export type AlerteGw =
  | { type: 'minimum'; bv: number; requis: number }
  | { type: 'inactif'; mois: number };

export type EtatMembreGw = {
  membre_id: string;
  rang: number;
  /** Rang à la fin de la période précédente. */
  rangAvant: number;
  pbvMois: number;
  pbvCumule: number;
  /** Volume cumulé du membre et de tout son groupe (hypothèse pour le « CBV » de la brochure). */
  cbv: number;
  /** BV du mois du membre et de tout son groupe. */
  gbvMois: number;
  /** Génération sous toi : 1 = filleul direct. 0 pour toi. */
  generation: number;
  parrainCalcul: string | null;
  filleuls: string[];
  /** Plus haut rang présent dans ce membre et son groupe. */
  rangMaxGroupe: number;
  premierAchat: boolean;
  /** BV du premier achat, si ce mois est celui du premier achat. */
  bvPremierAchat: number;
  moisSansAchat: number;
  nouveau: boolean;
  prochain: { rang: number; options: OptionRangGw[] } | null;
  alertes: AlerteGw[];
};

export type ResultatPeriodeGw = {
  periode: string;
  moi: string | null;
  membres: Map<string, EtatMembreGw>;
  /** Ordre de l'arbre (parcours en profondeur), toi en premier. */
  ordre: string[];
  tableau: {
    volumeGroupe: number; volumeEquipe: number; membres: number; actifs: number; nouveaux: string[];
    montees: string[]; proches: string[]; alertes: string[];
  };
};

const RACINE = '__racine__';

function periodesDepuis(membres: MembreGw[], achats: AchatGw[], jusqua: string): string[] {
  let debut = jusqua;
  for (const a of achats) if (a.periode < debut) debut = a.periode;
  for (const m of membres) if (m.date_entree) { const p = periodeDuJour(m.date_entree); if (p < debut) debut = p; }
  const liste: string[] = [];
  for (let p = debut; p <= jusqua && liste.length < 600; p = periodeDecalee(p, 1)) liste.push(p);
  return liste;
}

function rangCalcule(kit: boolean, pbvCumule: number, cbv: number, rangsFilleuls: number[]): number {
  let r = 0;
  if (kit || pbvCumule > EPS) r = 1; else return 0;
  if (atteint(pbvCumule, 80)) r = 2; else return r;
  if (atteint(pbvCumule, 250)) r = 3; else return r;
  for (let k = 4; k <= RANG_MAX; k++) {
    const s = SEUILS_RESEAUX[k]!;
    const reseaux = rangsFilleuls.filter(x => x >= k - 1).length;
    const ok = (reseaux >= 3 && atteint(cbv, s.trois)) || (reseaux >= 2 && atteint(cbv, s.deux)) || atteint(pbvCumule, s.personnel);
    if (!ok) break; // chaque rang suppose le précédent
    r = k;
  }
  return r;
}

function progression(criteres: CritereGw[]): number {
  return Math.min(1, ...criteres.map(c => (c.requis <= 0 ? 1 : Math.max(0, c.actuel) / c.requis)));
}

export function optionsRangSuivant(rang: number, kit: boolean, pbvCumule: number, cbv: number, rangsFilleuls: number[]): { rang: number; options: OptionRangGw[] } | null {
  const k = rang + 1;
  if (k > RANG_MAX) return null;
  if (k === 1) return { rang: 1, options: [{ libelle: 'Acheter le kit d’affaires', criteres: [{ libelle: 'Kit d’affaires', actuel: kit ? 1 : 0, requis: 1 }], progression: kit ? 1 : 0 }] };
  if (k <= 3) {
    const requis = k === 2 ? 80 : 250;
    const c = [{ libelle: 'BV personnels cumulés', actuel: pbvCumule, requis }];
    return { rang: k, options: [{ libelle: `${requis} BV d’achats personnels cumulés`, criteres: c, progression: progression(c) }] };
  }
  const s = SEUILS_RESEAUX[k]!;
  const reseaux = rangsFilleuls.filter(x => x >= k - 1).length;
  const lib = `Réseaux directs avec un ${k - 1}★`;
  const o1 = [{ libelle: lib, actuel: reseaux, requis: 3 }, { libelle: 'Volume cumulé du groupe', actuel: cbv, requis: s.trois }];
  const o2 = [{ libelle: lib, actuel: reseaux, requis: 2 }, { libelle: 'Volume cumulé du groupe', actuel: cbv, requis: s.deux }];
  const o3 = [{ libelle: 'BV personnels cumulés', actuel: pbvCumule, requis: s.personnel }];
  const options = [
    { libelle: `3 réseaux avec un ${k - 1}★`, criteres: o1, progression: progression(o1) },
    { libelle: `2 réseaux avec un ${k - 1}★`, criteres: o2, progression: progression(o2) },
    { libelle: 'Achats personnels cumulés', criteres: o3, progression: progression(o3) },
  ];
  return { rang: k, options };
}

export function calculerPeriode(membres: MembreGw[], achats: AchatGw[], periode: string): ResultatPeriodeGw {
  const parId = new Map(membres.map(m => [m.membre_id, m]));
  const moi = membres.find(m => m.est_moi)?.membre_id ?? null;
  const entree = new Map(membres.map(m => [m.membre_id, m.date_entree ? periodeDuJour(m.date_entree) : null]));
  const bvPar = new Map<string, number>(); // clé membre|période
  for (const a of achats) { const c = `${a.membre_id}|${a.periode}`; bvPar.set(c, (bvPar.get(c) ?? 0) + (Number.isFinite(a.bv) ? a.bv : 0)); }
  const bv = (id: string, p: string) => bvPar.get(`${id}|${p}`) ?? 0;

  // Membres pris dans une boucle de parrains (impossible en base, mais on se protège) : rattachés à la racine.
  const dansBoucle = new Set<string>();
  for (const m of membres) {
    let x = m.parrain_id; let pas = 0;
    while (x && pas++ <= membres.length) { if (x === m.membre_id) { dansBoucle.add(m.membre_id); break; } x = parId.get(x)?.parrain_id ?? null; }
  }

  const periodes = periodesDepuis(membres, achats, periode);
  const cumul = new Map<string, number>(membres.map(m => [m.membre_id, Math.max(0, m.bv_initial || 0)]));
  const rangs = new Map<string, number>();
  const sansAchat = new Map<string, number>();
  const premierVu = new Map<string, string>(); // période du premier achat
  let rangsAvant = new Map<string, number>();

  // Structure de la période finale, gardée pour le résultat.
  let structure = { enfants: new Map<string, string[]>(), parent: new Map<string, string>(), ordre: [] as string[], inclus: new Set<string>() };
  let cbvFin = new Map<string, number>(), gbvFin = new Map<string, number>(), maxFin = new Map<string, number>();

  for (const p of periodes) {
    const inclus = new Set(membres.filter(m => m.est_moi || (entree.get(m.membre_id) ?? p) <= p || bv(m.membre_id, p) > 0).map(m => m.membre_id));
    const enfants = new Map<string, string[]>();
    const parent = new Map<string, string>();
    const racine = moi ?? RACINE;
    for (const m of membres) {
      if (!inclus.has(m.membre_id) || m.membre_id === moi) continue;
      const par = m.parrain_id && inclus.has(m.parrain_id) && !dansBoucle.has(m.membre_id) ? m.parrain_id : racine;
      parent.set(m.membre_id, par);
      if (!enfants.has(par)) enfants.set(par, []);
      enfants.get(par)!.push(m.membre_id);
    }
    // Parcours en profondeur depuis la racine (protégé contre les boucles).
    const ordre: string[] = [];
    const vus = new Set<string>();
    const pile = [racine];
    while (pile.length) {
      const n = pile.pop()!;
      if (vus.has(n)) continue;
      vus.add(n); ordre.push(n);
      const e = [...(enfants.get(n) ?? [])].sort((a, b) => (parId.get(a)?.nom ?? '').localeCompare(parId.get(b)?.nom ?? '', 'fr'));
      for (let i = e.length - 1; i >= 0; i--) pile.push(e[i]!);
    }
    for (const id of inclus) {
      const b = bv(id, p);
      cumul.set(id, (cumul.get(id) ?? 0) + b);
      if (b > EPS) { sansAchat.set(id, 0); if (!premierVu.has(id)) premierVu.set(id, p); }
      else sansAchat.set(id, (sansAchat.get(id) ?? 0) + 1);
    }
    const cbv = new Map<string, number>(), gbv = new Map<string, number>(), maxG = new Map<string, number>();
    const nouveauxRangs = new Map<string, number>();
    for (let i = ordre.length - 1; i >= 0; i--) {
      const n = ordre[i]!;
      if (n === RACINE) continue;
      const e = (enfants.get(n) ?? []).filter(x => vus.has(x));
      const m = parId.get(n)!;
      const pbvCum = cumul.get(n) ?? 0;
      const c = pbvCum + e.reduce((s, x) => s + (cbv.get(x) ?? 0), 0);
      const g = bv(n, p) + e.reduce((s, x) => s + (gbv.get(x) ?? 0), 0);
      cbv.set(n, c); gbv.set(n, g);
      const rangsF = e.map(x => maxG.get(x) ?? 0);
      const r = Math.max(rangs.get(n) ?? 0, Math.min(RANG_MAX, Math.max(0, m.rang_initial || 0)), rangCalcule(m.kit_achete, pbvCum, c, rangsF));
      nouveauxRangs.set(n, r);
      maxG.set(n, Math.max(r, ...rangsF));
    }
    rangsAvant = new Map(rangs);
    for (const [k, v] of nouveauxRangs) rangs.set(k, v);
    structure = { enfants, parent, ordre, inclus };
    cbvFin = cbv; gbvFin = gbv; maxFin = maxG;
  }

  const etats = new Map<string, EtatMembreGw>();
  const generation = new Map<string, number>();
  for (const n of structure.ordre) {
    if (n === RACINE) { generation.set(n, 0); continue; }
    const par = structure.parent.get(n);
    generation.set(n, par === undefined ? 0 : (generation.get(par) ?? 0) + 1);
  }
  for (const n of structure.ordre) {
    if (n === RACINE) continue;
    const m = parId.get(n)!;
    const e = (structure.enfants.get(n) ?? []);
    const rang = rangs.get(n) ?? 0;
    const pbvMois = bv(n, periode);
    const pbvCumule = cumul.get(n) ?? 0;
    const cbv = cbvFin.get(n) ?? 0;
    const rangsF = e.map(x => maxFin.get(x) ?? 0);
    const premierAchat = premierVu.get(n) === periode && !(m.bv_initial > EPS) && (m.rang_initial || 0) <= 1;
    const alertes: AlerteGw[] = [];
    if (pbvMinimum(rang) > 0 && pbvMois + EPS < pbvMinimum(rang)) alertes.push({ type: 'minimum', bv: pbvMois, requis: pbvMinimum(rang) });
    const sa = sansAchat.get(n) ?? 0;
    if (sa >= 3) alertes.push({ type: 'inactif', mois: sa });
    etats.set(n, {
      membre_id: n, rang, rangAvant: rangsAvant.get(n) ?? 0, pbvMois, pbvCumule, cbv, gbvMois: gbvFin.get(n) ?? 0,
      generation: generation.get(n) ?? 0, parrainCalcul: structure.parent.get(n) === RACINE ? null : structure.parent.get(n) ?? null,
      filleuls: e, rangMaxGroupe: maxFin.get(n) ?? rang, premierAchat, bvPremierAchat: premierAchat ? pbvMois : 0,
      moisSansAchat: sa, nouveau: entree.get(n) === periode,
      prochain: optionsRangSuivant(rang, m.kit_achete, pbvCumule, cbv, rangsF), alertes,
    });
  }

  const equipe = [...etats.values()].filter(e => e.membre_id !== moi);
  const meilleure = (e: EtatMembreGw) => Math.max(0, ...(e.prochain?.options.map(o => o.progression) ?? [0]));
  return {
    periode, moi, membres: etats, ordre: structure.ordre.filter(x => x !== RACINE),
    tableau: {
      volumeGroupe: arrondir([...etats.values()].reduce((s, e) => s + e.pbvMois, 0)),
      volumeEquipe: arrondir(equipe.reduce((s, e) => s + e.pbvMois, 0)),
      membres: equipe.length,
      actifs: equipe.filter(e => e.pbvMois > EPS).length,
      nouveaux: equipe.filter(e => e.nouveau).map(e => e.membre_id),
      montees: [...etats.values()].filter(e => e.rang > e.rangAvant && e.rang >= 2).map(e => e.membre_id),
      proches: [...etats.values()].filter(e => e.prochain && meilleure(e) >= 0.7 && meilleure(e) < 1).sort((a, b) => meilleure(b) - meilleure(a)).map(e => e.membre_id),
      alertes: [...etats.values()].filter(e => e.alertes.length).map(e => e.membre_id),
    },
  };
}

// ---------- Bonus estimés (pour toi) ----------

export type LigneBonusGw = { cle: 'direct' | 'indirect' | 'parrainage' | 'leadership'; libelle: string; bv: number; estimation: boolean; explication: string; details: { membre_id: string; bv: number; texte: string }[] };
export type BonusGw = { rang: number; minimumFait: boolean; pbvMois: number; minimum: number; lignes: LigneBonusGw[]; totalBv: number; valeurBv: number; totalDollars: number; horsCalcul: string[] };

export function estimerBonus(r: ResultatPeriodeGw, valeurBv: number): BonusGw | null {
  if (!r.moi) return null;
  const moi = r.membres.get(r.moi)!;
  const R = moi.rang;
  const pct = pourcentDirect(R);
  const minimum = pbvMinimum(R);
  const minimumFait = moi.pbvMois + EPS >= minimum;
  const get = (id: string) => r.membres.get(id)!;
  const lignes: LigneBonusGw[] = [];

  // 1. Bonus direct : % du rang sur tes achats personnels du mois.
  lignes.push({ cle: 'direct', libelle: `Bonus direct (${pct} %)`, bv: pct * moi.pbvMois / 100, estimation: false,
    explication: `${pct} % de tes achats personnels du mois (${enFr(moi.pbvMois)} BV).`, details: [] });

  // 2. Bonus indirect : différence entre ton % et le plus haut % entre toi et l'acheteur (estimation).
  const indirect: LigneBonusGw['details'] = [];
  if (R >= 3) {
    const pile: { id: string; max: number }[] = moi.filleuls.map(id => ({ id, max: 0 }));
    while (pile.length) {
      const { id, max } = pile.pop()!;
      const e = get(id);
      const m = Math.max(max, pourcentDirect(e.rang));
      const ecart = pct - m;
      if (ecart > 0 && e.pbvMois > EPS) indirect.push({ membre_id: id, bv: ecart * e.pbvMois / 100, texte: `${ecart} % de ${enFr(e.pbvMois)} BV` });
      for (const f of e.filleuls) pile.push({ id: f, max: m });
    }
  }
  lignes.push({ cle: 'indirect', libelle: 'Bonus indirect', bv: indirect.reduce((s, d) => s + d.bv, 0), estimation: true,
    explication: R >= 3 ? 'Estimation : sur chaque achat de ton équipe, la différence entre ton % et le plus haut % placé entre toi et l’acheteur (lui compris).' : 'À partir de 3★.', details: indirect });

  // 3. Parrainage exceptionnel sur le premier achat des nouveaux (1 à 80 BV).
  const parr: LigneBonusGw['details'] = [];
  for (const e of r.membres.values()) {
    if (e.membre_id === r.moi || !e.premierAchat || e.generation < 1) continue;
    const base = Math.min(e.bvPremierAchat, PARRAINAGE_BASE_MAX);
    let taux = 0;
    if (e.generation === 1) taux = R >= 3 ? 41 : R === 2 ? 20 : 0;
    else if (e.generation <= (PARRAINAGE_DERNIERE_GEN[R] ?? 0) && R >= 3) taux = 1;
    if (taux > 0 && base > EPS) parr.push({ membre_id: e.membre_id, bv: taux * base / 100, texte: `${taux} % de ${enFr(base)} BV (génération ${e.generation})` });
  }
  lignes.push({ cle: 'parrainage', libelle: 'Parrainage des nouveaux', bv: parr.reduce((s, d) => s + d.bv, 0), estimation: false,
    explication: 'Sur le premier achat d’un nouveau (jusqu’à 80 BV) : 20 % (2★) ou 41 % (3★ et plus) pour tes filleuls directs, puis 1 % par génération selon ton rang.', details: parr });

  // 4. Leadership (5★ et plus) sur le GBV des SSD (estimation).
  const lead: LigneBonusGw['details'] = [];
  let leadExpl = 'À partir de 5★.';
  const L = LEADERSHIP[R];
  if (L) {
    const departements = moi.filleuls.filter(id => get(id).gbvMois + EPS >= DEPARTEMENT_BV && get(id).rangMaxGroupe >= 3).length;
    const gbvOk = moi.gbvMois + EPS >= L.gbv;
    const depOk = R !== 6 || departements >= 1;
    if (!gbvOk) leadExpl = `Ton GBV du mois (${enFr(moi.gbvMois)} BV) est sous les ${L.gbv} BV demandés.`;
    else if (!depOk) leadExpl = 'Il faut au moins un département éligible (réseau direct avec un 3★ et 2 000 BV dans le mois).';
    else {
      leadExpl = 'Estimation : SSD = membre de ton aval de rang égal ou supérieur au tien ; son GBV = BV du mois de son groupe jusqu’au SSD suivant.';
      // GBV d'un SSD, arrêté aux SSD suivants.
      const gbvSsd = (id: string): number => { let s = 0; const p = [id]; while (p.length) { const x = p.pop()!; s += get(x).pbvMois; for (const f of get(x).filleuls) if (get(f).rang < R) p.push(f); } return s; };
      const pile: { id: string; gen: number }[] = moi.filleuls.map(id => ({ id, gen: 0 }));
      while (pile.length) {
        const { id, gen } = pile.pop()!;
        const e = get(id);
        let g = gen;
        if (e.rang >= R) {
          g = gen + 1;
          const taux = L.generations[g - 1];
          if (taux) { const v = gbvSsd(id); if (v > EPS) lead.push({ membre_id: id, bv: taux * v / 100, texte: `${taux} % de ${enFr(v)} BV (génération ${g})` }); }
        }
        for (const f of e.filleuls) pile.push({ id: f, gen: g });
      }
    }
  }
  lignes.push({ cle: 'leadership', libelle: 'Leadership', bv: lead.reduce((s, d) => s + d.bv, 0), estimation: true, explication: leadExpl, details: lead });

  if (!minimumFait) for (const l of lignes) l.bv = 0;
  for (const l of lignes) { l.bv = arrondir(l.bv); for (const d of l.details) d.bv = arrondir(d.bv); }
  const totalBv = arrondir(lignes.reduce((s, l) => s + l.bv, 0));
  return {
    rang: R, minimumFait, pbvMois: moi.pbvMois, minimum, lignes, totalBv, valeurBv, totalDollars: arrondir(totalBv * valeurBv),
    horsCalcul: ['la marge de vente au détail', 'le bonus d’honneur (Managers et plus)', 'les prix spéciaux (voyage, voiture, villa)', 'l’écart TNBV'],
  };
}

export const ETOILES = (r: number) => (r <= 0 ? 'Sans rang' : `${r}★`);

// ---------- Espace membre ----------

/** Ce qu'un membre voit de lui-même : sa fiche et des totaux de son groupe, jamais d'autres noms ni les bonus de l'administrateur. */
export type ResumeMembreGw = {
  version: 1;
  nom: string;
  code: string;
  periode: string;
  rang: number;
  pbvMois: number;
  pbvCumule: number;
  cbv: number;
  gbvMois: number;
  minimum: number;
  filleulsDirects: number;
  alertes: AlerteGw[];
  prochain: { rang: number; options: OptionRangGw[] } | null;
  historique: { periode: string; bv: number }[];
};

export function resumeMembre(r: ResultatPeriodeGw, membre: MembreGw, achats: AchatGw[]): ResumeMembreGw | null {
  const e = r.membres.get(membre.membre_id);
  if (!e) return null;
  const a = (n: number) => arrondir(n);
  return {
    version: 1, nom: membre.nom, code: membre.code_distributeur, periode: r.periode, rang: e.rang,
    pbvMois: a(e.pbvMois), pbvCumule: a(e.pbvCumule), cbv: a(e.cbv), gbvMois: a(e.gbvMois), minimum: pbvMinimum(e.rang),
    filleulsDirects: e.filleuls.length, alertes: e.alertes.map(x => ({ ...x })),
    prochain: e.prochain ? { rang: e.prochain.rang, options: e.prochain.options.map(o => ({ libelle: o.libelle, progression: o.progression, criteres: o.criteres.map(c => ({ libelle: c.libelle, actuel: a(c.actuel), requis: c.requis })) })) } : null,
    historique: achats.filter(x => x.membre_id === membre.membre_id && x.periode <= r.periode).sort((x, y) => y.periode.localeCompare(x.periode)).slice(0, 12).map(x => ({ periode: x.periode, bv: a(x.bv) })),
  };
}
