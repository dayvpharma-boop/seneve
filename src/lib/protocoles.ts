/** Protocoles Green World (administration) : appels aux fonctions de la base réservées aux administrateurs.
 *  La base refuse tout appel d'un compte qui n'est pas administrateur (erreur 42501). */
import { supabase } from '@/lib/supabase';

export type FicheOrdonnance = {
  patient_nom: string; patient_age: string; patient_poids?: string; date: string | null; probleme: string; profil: string;
  protocole: Record<string, unknown>; cabinet: Record<string, unknown>; remarques: string;
};
export type ResumeOrdonnance = {
  ordonnance_id: string; cree_le: string; modifie_le: string; patient_nom: string; patient_age: string; patient_poids?: string;
  date_ordonnance: string; probleme: string; profil: string; remarques: string;
};
export type Ordonnance = ResumeOrdonnance & { protocole: Record<string, unknown>; cabinet: Record<string, unknown> };
export type StatistiquesOrdonnances = {
  ordonnances: number; patients: number; sans_nom: number;
  par_mois: { mois: string; ordonnances: number; patients: number }[];
};

const MESSAGES_CONNUS = ['Cette ordonnance a été modifiée entre-temps. Recharge la page.', 'Accès réservé aux administrateurs.'];

function lever(error: { message?: string } | null): void {
  if (!error) return;
  const connu = MESSAGES_CONNUS.find(m => error.message?.includes(m));
  throw new Error(connu ?? 'L’opération n’a pas abouti. Vérifie ta connexion et réessaie.');
}

export function apiProtocoles(retour: () => void) {
  return {
    retour,
    async enregistrer(f: FicheOrdonnance): Promise<ResumeOrdonnance> {
      const r = await supabase.rpc('staff_gw_ordonnance_enregistrer', {
        p_patient_nom: f.patient_nom, p_patient_age: f.patient_age, p_date: f.date, p_probleme: f.probleme,
        p_profil: f.profil, p_protocole: f.protocole, p_cabinet: f.cabinet, p_remarques: f.remarques, p_patient_poids: f.patient_poids ?? '',
      });
      lever(r.error);
      return r.data as ResumeOrdonnance;
    },
    async lister(recherche: string): Promise<ResumeOrdonnance[]> {
      const r = await supabase.rpc('staff_gw_ordonnances', { p_recherche: recherche || null, p_limite: 200 });
      lever(r.error);
      return (r.data ?? []) as ResumeOrdonnance[];
    },
    async lire(id: string): Promise<Ordonnance | null> {
      const r = await supabase.rpc('staff_gw_ordonnance', { p_ordonnance_id: id });
      lever(r.error);
      return (r.data ?? null) as Ordonnance | null;
    },
    async modifier(id: string, modifieLe: string, c: { patient_nom: string; patient_age: string; patient_poids?: string; date: string | null; remarques: string }): Promise<ResumeOrdonnance> {
      const r = await supabase.rpc('staff_gw_ordonnance_modifier', {
        p_ordonnance_id: id, p_modifie_le: modifieLe, p_patient_nom: c.patient_nom, p_patient_age: c.patient_age,
        p_date: c.date, p_remarques: c.remarques, p_patient_poids: c.patient_poids ?? null,
      });
      lever(r.error);
      return r.data as ResumeOrdonnance;
    },
    async supprimer(id: string): Promise<void> {
      const r = await supabase.rpc('staff_gw_ordonnance_supprimer', { p_ordonnance_id: id });
      lever(r.error);
    },
    async statistiques(): Promise<StatistiquesOrdonnances> {
      const r = await supabase.rpc('staff_gw_statistiques');
      lever(r.error);
      return r.data as StatistiquesOrdonnances;
    },
  };
}

/** Module PDF (jsPDF 2.5.1, licence MIT) : chargé seulement sur cette page. Ne bloque jamais l'affichage. */
export function chargerModulePdf(): Promise<void> {
  const w = window as unknown as { jspdf?: unknown };
  if (w.jspdf) return Promise.resolve();
  const src = `${import.meta.env.BASE_URL}vendor/jspdf-2.5.1.umd.min.js`;
  return new Promise(resolve => {
    const deja = document.querySelector<HTMLScriptElement>(`script[data-module-pdf]`);
    if (deja) { deja.addEventListener('load', () => resolve()); deja.addEventListener('error', () => resolve()); return; }
    const s = document.createElement('script');
    s.src = src; s.async = true; s.dataset.modulePdf = '1';
    s.onload = () => resolve(); s.onerror = () => resolve();
    document.head.appendChild(s);
  });
}
