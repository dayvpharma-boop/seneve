import {describe, expect, it, vi} from 'vitest';
import {FORMULES, avantagesFormule} from './abonnements';

vi.mock('./supabase', () => ({ supabase: {} }));

describe('Formations de l’Accompagnement', () => {
 const plan=FORMULES.find(f=>f.id==='accompagnement')!;
 it('conserve le tarif et le suivi humain dans les deux durées', () => {
  expect([plan.mois,plan.an]).toEqual([200,2000]);
  for (const annuel of [false,true]) {
   const avantages=avantagesFormule(plan,annuel);
   expect(avantages).toContainEqual(['Formation de 30 jours incluse','Includes the 30-day training']);
   expect(avantages).toContainEqual(['Un accompagnateur attitré qui suit ton parcours','A dedicated mentor who follows your journey']);
  }
 });
 it('annonce le 90 jours en français et en anglais uniquement dans l’annuel', () => {
  const formation=['Formation de 90 jours incluse','Includes the 90-day training'];
  expect(avantagesFormule(plan,false)).not.toContainEqual(formation);
  expect(avantagesFormule(plan,true)).toContainEqual(formation);
 });
});
