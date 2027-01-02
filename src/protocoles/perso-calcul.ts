/* Protocoles Bethesda : calculs des protocoles composés par le praticien (2 janvier 2027).
 * Pour chaque produit choisi dans une étape : quantité par jour, jours de prise, unités, boîtes.
 * Une « cure » = le protocole entier ; avec 2 cures, il faut deux fois plus de produit. */

export type ProduitPerso = {
  id?: string; nom: string; forme: string; parBoite: number; parPrise: number; prisesParJour: number;
  heures: string[]; jours: number[]; moment: string; remarque?: string; catalogue?: number | null; modifie_le?: string;
};
export type LignePerso = {
  produitId: string; nom?: string;
  /* Réglages propres à cette étape ; vides = ceux du produit */
  parPrise?: number | null; prisesParJour?: number | null; heures?: string[] | null; jours?: number[] | null; moment?: string | null;
};
export type EtapePerso = { titre: string; jours: number; lignes: LignePerso[] };
export type ProtocolePerso = {
  id?: string; nom: string; probleme: string; cures: number; etapes: EtapePerso[]; hygiene: string; remarques: string; modifie_le?: string;
};

export const FORMES: [string, string, string][] = [
  // [valeur, une unité, plusieurs unités]
  ['gelules', 'gélule', 'gélules'], ['capsules', 'capsule', 'capsules'], ['comprimes', 'comprimé', 'comprimés'],
  ['sachets', 'sachet', 'sachets'], ['cuilleres', 'cuillère', 'cuillères'], ['patchs', 'patch', 'patchs'],
  ['ml', 'ml', 'ml'], ['unites', 'unité', 'unités'],
];
export const JOURS_COURTS = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];
export const JOURS_LONGS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
export const TOUS_LES_JOURS = [0, 1, 2, 3, 4, 5, 6];
export const ETAPES_VIERGES: [string, number][] = [['Détox', 14], ['Attaque', 30], ['Consolidation', 30], ['Entretien', 30]];

/** Heures proposées selon le nombre de prises par jour. */
export function heuresParDefaut(n: number): string[] {
  const H: Record<number, string[]> = {
    1: ['07:00'], 2: ['07:00', '19:00'], 3: ['07:00', '13:00', '19:00'], 4: ['07:00', '12:00', '17:00', '21:00'],
    5: ['07:00', '10:00', '13:00', '17:00', '21:00'], 6: ['06:00', '09:00', '12:00', '15:00', '18:00', '21:00'],
  };
  return (H[Math.min(6, Math.max(1, Math.round(n) || 1))] ?? ['07:00']).slice();
}

const nombre = (v: unknown, def: number) => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : def; };
export const entier = (v: unknown, def: number) => Math.max(1, Math.round(nombre(v, def)));

export function produitVierge(): ProduitPerso {
  return { nom: '', forme: 'gelules', parBoite: 60, parPrise: 2, prisesParJour: 2, heures: heuresParDefaut(2), jours: TOUS_LES_JOURS.slice(), moment: '', remarque: '', catalogue: null };
}
export function protocoleVierge(): ProtocolePerso {
  return { nom: '', probleme: '', cures: 1, etapes: ETAPES_VIERGES.map(([titre, jours]) => ({ titre, jours, lignes: [] })), hygiene: '', remarques: '' };
}

/** « 60 gélules », « 1 sachet », « 0,5 cuillère » */
export function quantite(n: number, forme: string): string {
  const f = FORMES.find(x => x[0] === forme) ?? ['unites', 'unité', 'unités'];
  const t = Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100).replace('.', ',');
  return t + ' ' + (n > 1 ? f[2] : f[1]);
}
/** « 7 h », « 19 h 30 » */
export function heureFr(h: string): string {
  const m = String(h || '').match(/^(\d{1,2}):(\d{2})/);
  if (!m) return String(h || '').trim();
  return Number(m[1]) + ' h' + (m[2] !== '00' ? ' ' + m[2] : '');
}
export function joursFr(jours: number[]): string {
  const j = [...new Set(jours)].filter(x => x >= 0 && x <= 6).sort();
  if (j.length === 7 || !j.length) return 'tous les jours';
  if (j.length === 5 && !j.includes(5) && !j.includes(6)) return 'du lundi au vendredi';
  if (j.length === 6 && !j.includes(6)) return 'tous les jours sauf le dimanche';
  return j.map(x => JOURS_COURTS[x]).join(', ');
}

/** Réglages effectifs d'une ligne : ceux de l'étape s'ils sont remplis, sinon ceux du produit. */
export function reglages(l: LignePerso, p: ProduitPerso) {
  const prises = entier(l.prisesParJour ?? p.prisesParJour, 1);
  let heures = (l.heures && l.heures.length ? l.heures : p.heures) || [];
  heures = heures.filter(Boolean);
  if (heures.length !== prises) heures = heuresParDefaut(prises);
  const jours = (l.jours && l.jours.length ? l.jours : p.jours && p.jours.length ? p.jours : TOUS_LES_JOURS).slice().sort();
  return { parPrise: nombre(l.parPrise ?? p.parPrise, 1), prisesParJour: prises, heures, jours, moment: String((l.moment ?? p.moment) || '').trim() };
}

export type CalculLigne = {
  parJour: number; joursPrise: number; unites: number; boites: number; dureeBoite: number;
  dose: string; quand: string;
};
/** Calcul d'une ligne sur une étape de « duree » jours. */
export function calculLigne(l: LignePerso, p: ProduitPerso, duree: number): CalculLigne {
  const r = reglages(l, p);
  const d = entier(duree, 1);
  const parJour = r.parPrise * r.prisesParJour;
  const joursPrise = r.jours.length >= 7 ? d : Math.ceil(d * r.jours.length / 7);
  const unites = Math.ceil(parJour * joursPrise - 1e-9);
  const parBoite = nombre(p.parBoite, 1);
  const boites = Math.ceil(unites / parBoite - 1e-9);
  /* Une boîte dure combien de jours du calendrier */
  const dureeBoite = Math.floor(parBoite / (parJour * r.jours.length / 7) + 1e-9);
  const dose = quantite(r.parPrise, p.forme) + ', ' + (r.prisesParJour === 1 ? '1 fois' : r.prisesParJour + ' fois') + ' par jour';
  const quand = r.heures.map(heureFr).join(', ') + ' · ' + joursFr(r.jours) + (r.moment ? ' · ' + r.moment : '');
  return { parJour, joursPrise, unites, boites, dureeBoite, dose, quand };
}

export type Bilan = {
  dureeTotale: number; cures: number;
  produits: { id: string; nom: string; forme: string; parBoite: number; unites: number; boites: number }[];
  manquants: string[];
};
/** Boîtes à prévoir pour tout le protocole (toutes étapes, multiplié par le nombre de cures). */
export function bilan(pr: ProtocolePerso, produits: ProduitPerso[]): Bilan {
  const cures = entier(pr.cures, 1);
  const parId = new Map<string, { id: string; nom: string; forme: string; parBoite: number; unites: number; boites: number }>();
  const manquants: string[] = [];
  let duree = 0;
  for (const e of pr.etapes || []) {
    const d = entier(e.jours, 1); duree += d;
    for (const l of e.lignes || []) {
      const p = produits.find(x => x.id === l.produitId);
      if (!p) { manquants.push(l.nom || 'Produit retiré'); continue; }
      const c = calculLigne(l, p, d);
      const o = parId.get(p.id!) || { id: p.id!, nom: p.nom, forme: p.forme, parBoite: nombre(p.parBoite, 1), unites: 0, boites: 0 };
      o.unites += c.unites; parId.set(p.id!, o);
    }
  }
  const liste = [...parId.values()].map(o => ({ ...o, unites: o.unites * cures, boites: Math.ceil(o.unites * cures / o.parBoite - 1e-9) }));
  return { dureeTotale: duree * cures, cures, produits: liste, manquants };
}

/** « 104 jours (environ 15 semaines) » */
export function dureeFr(j: number): string {
  if (j < 14) return j + (j > 1 ? ' jours' : ' jour');
  const s = Math.round(j / 7), m = Math.round(j / 30);
  return j + ' jours (environ ' + (j >= 60 ? m + ' mois' : s + ' semaines') + ')';
}

/** Protocole mis sous la forme attendue par l'ordonnance (mêmes champs que les protocoles Green World). */
export function ordonnancePerso(pr: ProtocolePerso, produits: ProduitPerso[]) {
  const b = bilan(pr, produits);
  const cures = b.cures;
  const steps = (pr.etapes || []).map(e => {
    const d = entier(e.jours, 1);
    return {
      name: String(e.titre || '').trim() || 'Étape', dur: d + (d > 1 ? ' jours' : ' jour'),
      rows: (e.lignes || []).map(l => {
        const p = produits.find(x => x.id === l.produitId);
        if (!p) return null;
        const c = calculLigne(l, p, d);
        return { p: p.nom, dose: c.dose, m: c.quand, boites: c.boites };
      }).filter(Boolean) as { p: string; dose: string; m: string; boites: number }[],
    };
  }).filter(s => s.rows.length);
  return {
    perso: true,
    problem: String(pr.nom || '').trim() || 'Protocole du cabinet',
    profile: String(pr.probleme || '').trim(),
    total: dureeFr(b.dureeTotale) + (cures > 1 ? ', en ' + cures + ' cures' : ''),
    cures,
    steps,
    text: [] as string[],
    hygiene: String(pr.hygiene || '').split(/\n+/).map(t => t.replace(/^[-•*]\s*/, '').trim()).filter(Boolean).slice(0, 8),
    alerts: [] as string[],
    boites: b.produits.map(o => ({ p: o.nom, n: o.boites, detail: quantite(o.unites, o.forme) + ' en tout, ' + quantite(o.parBoite, o.forme) + ' par boîte' })),
  };
}
