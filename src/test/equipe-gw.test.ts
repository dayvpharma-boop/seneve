import { describe, expect, it } from 'vitest';
import reference from './equipe-gw-reference.json';
import { bornesPeriode, calculerPeriode, estimerBonus, joursAvantCloture, periodeDuJour, resumeMembre, type AchatGw, type MembreGw } from '@/lib/equipe-gw';

// Données FICTIVES. Les valeurs attendues sont calculées à la main depuis la brochure (voir docs/EQUIPE_GREEN_WORLD.md).
const M = (id: string, parrain: string | null, extra: Partial<MembreGw> = {}): MembreGw => ({
  membre_id: id, nom: id, telephone: '', code_distributeur: '', parrain_id: parrain, date_entree: '2026-12-27', kit_achete: true,
  rang_initial: 0, bv_initial: 0, notes: '', est_moi: false, ...extra,
});
const A = (membre_id: string, periode: string, bv: number): AchatGw => ({ membre_id, periode, bv });
const lignes = (b: ReturnType<typeof estimerBonus>) => Object.fromEntries(b!.lignes.map(l => [l.cle, l.bv]));

describe('périodes (clôture le 25)', () => {
  it('range chaque jour dans la bonne période', () => {
    expect(periodeDuJour('2027-01-25')).toBe('2027-01');
    expect(periodeDuJour('2027-01-26')).toBe('2027-02');
    expect(periodeDuJour('2026-12-31')).toBe('2027-01');
    expect(periodeDuJour('2026-12-26')).toBe('2027-01');
    expect(bornesPeriode('2027-01')).toEqual({ debut: '2026-12-26', fin: '2027-01-25' });
    expect(bornesPeriode('2027-03')).toEqual({ debut: '2027-02-26', fin: '2027-03-25' });
  });
  it('compte les jours avant la clôture', () => {
    expect(joursAvantCloture('2027-01', new Date(2027, 0, 1))).toBe(24);
    expect(joursAvantCloture('2027-01', new Date(2027, 0, 25))).toBe(0);
    expect(joursAvantCloture('2027-01', new Date(2027, 0, 26))).toBeNull();
  });
});

describe('rangs', () => {
  const moi = M('moi', null, { est_moi: true });
  it('1★ au kit, 2★ à 80 BV cumulés, 3★ à 250, jamais rétrogradé, minimum du mois signalé', () => {
    const m = [moi, M('x', 'moi', { date_entree: '2026-10-10' })];
    const achats = [A('x', '2026-11', 50), A('x', '2026-12', 40), A('x', '2027-01', 170), A('x', '2027-02', 5)];
    expect(calculerPeriode(m, achats, '2026-11').membres.get('x')!.rang).toBe(1);
    expect(calculerPeriode(m, achats, '2026-12').membres.get('x')!.rang).toBe(2);
    const jan = calculerPeriode(m, achats, '2027-01');
    expect(jan.membres.get('x')).toMatchObject({ rang: 3, rangAvant: 2, pbvCumule: 260 });
    expect(jan.tableau.montees).toEqual(['x']);
    const fev = calculerPeriode(m, achats, '2027-02').membres.get('x')!;
    expect(fev.rang).toBe(3);
    expect(fev.alertes).toEqual([{ type: 'minimum', bv: 5, requis: 10 }]);
    expect(fev.prochain!.rang).toBe(4);
    expect(fev.prochain!.options.map(o => o.libelle)).toEqual(['3 réseaux avec un 3★', '2 réseaux avec un 3★', 'Achats personnels cumulés']);
  });
  it('sans kit ni achat : aucun rang', () => {
    const r = calculerPeriode([moi, M('x', 'moi', { kit_achete: false })], [], '2027-01');
    expect(r.membres.get('x')!.rang).toBe(0);
    expect(r.membres.get('x')!.prochain!.options[0]!.libelle).toBe('Acheter le kit d’affaires');
  });
  it('4★ avec 3 réseaux ayant un 3★ et 1 000 BV cumulés, pas avec 2 réseaux sous 2 000', () => {
    const base = [M('moi', null, { est_moi: true, bv_initial: 300 }), M('a', 'moi'), M('b', 'moi'), M('c', 'moi')];
    const achats = [A('a', '2027-01', 250), A('b', '2027-01', 250), A('c', '2027-01', 250)];
    const trois = calculerPeriode(base, achats, '2027-01').membres.get('moi')!;
    expect(trois.cbv).toBe(1050);
    expect(trois.rang).toBe(4);
    const deux = calculerPeriode(base.slice(0, 3), achats.slice(0, 2), '2027-01').membres.get('moi')!;
    expect(deux.rang).toBe(3);
    const o2 = deux.prochain!.options[1]!;
    expect(o2.criteres).toEqual([{ libelle: 'Réseaux directs avec un 3★', actuel: 2, requis: 2 }, { libelle: 'Volume cumulé du groupe', actuel: 800, requis: 2000 }]);
    expect(o2.progression).toBeCloseTo(0.4);
  });
  it('un 3★ plus bas dans une branche compte pour cette branche', () => {
    const m = [M('moi', null, { est_moi: true, bv_initial: 300 }), M('a', 'moi'), M('a1', 'a'), M('b', 'moi'), M('b1', 'b'), M('c', 'moi'), M('c1', 'c')];
    const achats = ['a1', 'b1', 'c1'].map(id => A(id, '2027-01', 300));
    expect(calculerPeriode(m, achats, '2027-01').membres.get('moi')!.rang).toBe(4);
  });
  it('3 mois sans achat : alerte de suspension', () => {
    const m = [moi, M('x', 'moi', { date_entree: '2026-09-30' })];
    const r = calculerPeriode(m, [A('x', '2026-10', 100)], '2027-01').membres.get('x')!;
    expect(r.alertes).toContainEqual({ type: 'inactif', mois: 3 });
  });
  it('un membre entré plus tard n’apparaît pas dans les mois d’avant', () => {
    const m = [moi, M('x', 'moi', { date_entree: '2027-02-01' })];
    expect(calculerPeriode(m, [], '2027-01').membres.has('x')).toBe(false);
    expect(calculerPeriode(m, [], '2027-02').tableau.nouveaux).toEqual(['x']);
  });
  it('une boucle de parrains ne bloque pas le calcul', () => {
    const m = [moi, M('a', 'b'), M('b', 'a')];
    const r = calculerPeriode(m, [A('a', '2027-01', 10)], '2027-01');
    expect(r.membres.get('a')!.generation).toBe(1);
    expect(r.membres.get('b')!.generation).toBe(1);
    expect(r.membres.get('moi')!.gbvMois).toBe(10);
  });
});

describe('bonus estimés', () => {
  it('direct, indirect (différentiel) et parrainage pour un 4★', () => {
    const m = [M('moi', null, { est_moi: true, rang_initial: 4 }), M('a', 'moi', { rang_initial: 2, bv_initial: 100 }), M('b', 'a'), M('c', 'moi')];
    const achats = [A('moi', '2027-01', 20), A('a', '2027-01', 100), A('b', '2027-01', 50), A('c', '2027-01', 300)];
    const b = estimerBonus(calculerPeriode(m, achats, '2027-01'), 0.8)!;
    // direct 25 % × 20 ; indirect (25-5) % × 100 + (25-5) % × 50 + (25-20) % × 300 ; parrainage 41 % × 80 (c) + 1 % × 50 (b, génération 2)
    expect(lignes(b)).toEqual({ direct: 5, indirect: 45, parrainage: 33.3, leadership: 0 });
    expect(b.totalBv).toBe(83.3);
    expect(b.totalDollars).toBe(66.64);
  });
  it('achat minimum pas fait : aucun bonus', () => {
    const m = [M('moi', null, { est_moi: true, rang_initial: 4 }), M('c', 'moi')];
    const b = estimerBonus(calculerPeriode(m, [A('moi', '2027-01', 5), A('c', '2027-01', 300)], '2027-01'), 0.8)!;
    expect(b.minimumFait).toBe(false);
    expect(b.totalBv).toBe(0);
  });
  it('leadership d’un 5★ : 1 % du GBV de la 1re génération de SSD, arrêté au SSD suivant', () => {
    const m = [M('moi', null, { est_moi: true, rang_initial: 5 }), M('a', 'moi', { rang_initial: 5 }), M('a1', 'a'), M('a2', 'a1', { rang_initial: 5 }), M('b', 'moi')];
    const achats = [A('moi', '2027-01', 100), A('a', '2027-01', 300), A('a1', '2027-01', 200), A('a2', '2027-01', 100), A('b', '2027-01', 150)];
    const r = calculerPeriode(m, achats, '2027-01');
    expect(r.membres.get('moi')!.gbvMois).toBe(850);
    // direct 30 % × 100 ; indirect (30-5) % × 150 (b, 2★) ; parrainage 1 % × 80 (a1) + 41 % × 80 (b) ; leadership 1 % × (300 + 200)
    expect(lignes(estimerBonus(r, 0.8))).toEqual({ direct: 30, indirect: 37.5, parrainage: 33.6, leadership: 5 });
  });
  it('sans ta fiche, pas d’estimation', () => {
    expect(estimerBonus(calculerPeriode([M('a', null)], [], '2027-01'), 0.8)).toBeNull();
  });
});

// Recoupement : 40 équipes fictives tirées au hasard, résultats calculés par une seconde implémentation écrite à part
// (scripts/verification/equipe-gw-reference.py).
type CasReference = { membres: MembreGw[]; achats: AchatGw[]; periode: string;
  attendu: { membres: Record<string, { rang: number; avant: number; cbv: number; gbv: number }>; bonus: Record<string, number> | null } };
describe('recoupement avec la seconde implémentation', () => {
  (reference as unknown as CasReference[]).forEach((cas, i) => it(`équipe fictive ${i + 1}`, () => {
    const r = calculerPeriode(cas.membres, cas.achats, cas.periode);
    const obtenu = Object.fromEntries([...r.membres.values()].map(e => [e.membre_id, { rang: e.rang, avant: e.rangAvant, cbv: Math.round(e.cbv * 1e4) / 1e4, gbv: Math.round(e.gbvMois * 1e4) / 1e4 }]));
    expect(obtenu).toEqual(cas.attendu.membres);
    const b = estimerBonus(r, 0.8);
    if (cas.attendu.bonus === null) { expect(b).toBeNull(); return; }
    for (const [cle, v] of Object.entries(cas.attendu.bonus)) expect(Math.abs(lignes(b)[cle]! - v)).toBeLessThan(0.011);
  }));
});

describe('espace membre', () => {
  it('le résumé d’un membre ne contient que sa fiche et des totaux, sans autre nom ni bonus', () => {
    const m = [M('moi', null, { est_moi: true, rang_initial: 4, nom: 'Administrateur Fictif' }), M('a', 'moi', { nom: 'Alice Fictive', code_distributeur: 'GW-A' }), M('b', 'a', { nom: 'Bruno Fictif' })];
    const achats = [A('moi', '2027-01', 50), A('a', '2026-12', 30), A('a', '2027-01', 40), A('b', '2027-01', 20)];
    const r = calculerPeriode(m, achats, '2027-01');
    const resume = resumeMembre(r, m[1]!, achats)!;
    expect(resume).toMatchObject({ nom: 'Alice Fictive', code: 'GW-A', periode: '2027-01', rang: 1, pbvMois: 40, pbvCumule: 70, gbvMois: 60, filleulsDirects: 1 });
    expect(resume.historique).toEqual([{ periode: '2027-01', bv: 40 }, { periode: '2026-12', bv: 30 }]);
    expect(resume.prochain!.rang).toBe(2);
    const texte = JSON.stringify(resume);
    for (const interdit of ['Bruno', 'Administrateur', 'bonus', 'membre_id', '"b"', 'moi']) expect(texte).not.toContain(interdit);
  });
  it('pas de résumé pour un membre pas encore entré à cette période', () => {
    const m = [M('moi', null, { est_moi: true }), M('x', 'moi', { date_entree: '2027-03-01' })];
    expect(resumeMembre(calculerPeriode(m, [], '2027-01'), m[1]!, [])).toBeNull();
  });
});
