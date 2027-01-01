/** Équipe Green World (administration) : appels aux fonctions de la base réservées aux administrateurs.
 *  La base refuse tout appel d'un compte qui n'est pas administrateur (erreur 42501). */
import { supabase } from '@/lib/supabase';
import type { AchatGw, MembreGw, ResumeMembreGw } from '@/lib/equipe-gw';

/** Un achat saisi. reprise : total du mois saisi avant la saisie par ajout, repris tel quel. */
export type LigneAchatGw = { ligne_id: string; membre_id: string; periode: string; bv: number; reprise: boolean; cree_le: string };
export type DonneesEquipeGw = { membres: MembreGw[]; achats: AchatGw[]; lignes: LigneAchatGw[]; valeurBv: number };
export type FicheMembreGw = Omit<MembreGw, 'membre_id' | 'cree_le' | 'modifie_le' | 'auth_user_id' | 'compte' | 'compte_attendu'>;
export type MonSuiviGw = { lie: false } | { lie: true; periode: string | null; resume: ResumeMembreGw | null; maj_le: string | null };

const MESSAGES_CONNUS = [
  'Cette fiche a été modifiée entre-temps. Recharge la page.',
  'Ce parrain fait partie du groupe de ce membre : choisis quelqu’un au-dessus de lui.',
  'Ce parrain n’existe plus. Recharge la page.',
  'Ta propre fiche existe déjà.',
  'Le nom du membre est obligatoire.',
  'Ce membre a des filleuls : change d’abord leur parrain.',
  'Un membre n’existe plus. Recharge la page.',
  'BV invalide.',
  'Valeur du BV invalide.',
  'Accès réservé aux administrateurs.',
  'Indique l’adresse e-mail ou le numéro du compte SÉNEVÉ.',
  'Aucun compte SÉNEVÉ avec cette adresse ou ce numéro.',
  'Plusieurs comptes correspondent : utilise l’adresse e-mail.',
  'Ce compte est déjà relié à une autre fiche',
  'Cette fiche n’existe plus. Recharge la page.',
  'Cet achat n’existe plus. Recharge la page.',
  'La saisie des BV a changé : actualise SÉNEVÉ.',
];

export class ErreurEquipe extends Error { constructor(message: string, readonly code?: string) { super(message); } }

function lever(error: { message?: string; code?: string } | null): void {
  if (!error) return;
  const connu = MESSAGES_CONNUS.find(m => error.message?.includes(m));
  // « déjà relié à une autre fiche : Nom. » : on garde le nom, qui vient de la base de l'administrateur.
  if (connu === 'Ce compte est déjà relié à une autre fiche' && error.message) throw new ErreurEquipe(error.message.split('\n')[0]!, error.code);
  throw new ErreurEquipe(connu ?? 'L’opération n’a pas abouti. Vérifie ta connexion et réessaie.', error.code);
}

const nombre = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export function normaliserMembre(m: Record<string, unknown>): MembreGw {
  return {
    membre_id: String(m.membre_id), nom: String(m.nom ?? ''), telephone: String(m.telephone ?? ''),
    code_distributeur: String(m.code_distributeur ?? ''), parrain_id: m.parrain_id ? String(m.parrain_id) : null,
    date_entree: m.date_entree ? String(m.date_entree).slice(0, 10) : null, kit_achete: m.kit_achete !== false,
    rang_initial: nombre(m.rang_initial), bv_initial: nombre(m.bv_initial), notes: String(m.notes ?? ''), est_moi: m.est_moi === true,
    cree_le: m.cree_le ? String(m.cree_le) : undefined, modifie_le: m.modifie_le ? String(m.modifie_le) : undefined,
    auth_user_id: m.auth_user_id ? String(m.auth_user_id) : null, compte: m.compte ? String(m.compte) : null,
    compte_attendu: m.compte_attendu ? String(m.compte_attendu) : '',
  };
}

export const apiEquipeGw = {
  async lire(): Promise<DonneesEquipeGw> {
    const r = await supabase.rpc('staff_gw_equipe');
    lever(r.error);
    const d = (r.data ?? {}) as { membres?: Record<string, unknown>[]; achats?: { membre_id: string; periode: string; bv: unknown }[]; lignes?: Record<string, unknown>[]; reglages?: { valeur_bv?: unknown } };
    return {
      membres: (d.membres ?? []).map(normaliserMembre),
      achats: (d.achats ?? []).map(a => ({ membre_id: String(a.membre_id), periode: String(a.periode), bv: nombre(a.bv) })),
      lignes: (d.lignes ?? []).map(l => ({ ligne_id: String(l.ligne_id), membre_id: String(l.membre_id), periode: String(l.periode), bv: nombre(l.bv), reprise: l.reprise === true, cree_le: String(l.cree_le ?? '') })),
      valeurBv: nombre(d.reglages?.valeur_bv) || 0.8,
    };
  },
  async enregistrerMembre(id: string | null, modifieLe: string | null, f: FicheMembreGw): Promise<MembreGw> {
    const r = await supabase.rpc('staff_gw_equipe_membre_enregistrer', {
      p_membre_id: id, p_modifie_le: modifieLe, p_nom: f.nom, p_telephone: f.telephone, p_code_distributeur: f.code_distributeur,
      p_parrain_id: f.parrain_id, p_date_entree: f.date_entree, p_kit_achete: f.kit_achete, p_rang_initial: f.rang_initial,
      p_bv_initial: f.bv_initial, p_notes: f.notes, p_est_moi: f.est_moi,
    });
    lever(r.error);
    return normaliserMembre(r.data as Record<string, unknown>);
  },
  async supprimerMembre(id: string): Promise<void> {
    const r = await supabase.rpc('staff_gw_equipe_membre_supprimer', { p_membre_id: id });
    lever(r.error);
  },
  /** periode « AAAA-MM » : chaque BV est un nouvel achat, ajouté au total du mois (rien n'est remplacé). Renvoie le nombre d'achats ajoutés. */
  async ajouterBv(periode: string, lignes: { membre_id: string; bv: number }[]): Promise<number> {
    const r = await supabase.rpc('staff_gw_equipe_bv_ajouter', { p_periode: `${periode}-01`, p_lignes: lignes });
    lever(r.error);
    return Number(r.data) || 0;
  },
  /** Retire un achat saisi par erreur ; la base recalcule le total du mois. */
  async retirerAchat(ligneId: string): Promise<void> {
    const r = await supabase.rpc('staff_gw_equipe_achat_retirer', { p_ligne_id: ligneId });
    lever(r.error);
  },
  async lierCompte(id: string, compte: string): Promise<MembreGw> {
    const r = await supabase.rpc('staff_gw_equipe_membre_lier', { p_membre_id: id, p_compte: compte });
    lever(r.error);
    return normaliserMembre(r.data as Record<string, unknown>);
  },
  /** Adresse ou numéro SÉNEVÉ de la fiche : relie tout de suite si le compte existe, sinon le garde en attente. Vide : efface l'attente. */
  async compteAttendu(id: string, compte: string): Promise<MembreGw> {
    const r = await supabase.rpc('staff_gw_equipe_compte_attendu', { p_membre_id: id, p_compte: compte });
    lever(r.error);
    return normaliserMembre(r.data as Record<string, unknown>);
  },
  /** Relie les fiches en attente dont le compte existe maintenant. Renvoie le nombre de fiches reliées. */
  async rattacherAttendus(): Promise<number> {
    const r = await supabase.rpc('staff_gw_equipe_rattacher_attendus');
    lever(r.error);
    return Number(r.data) || 0;
  },
  async delierCompte(id: string): Promise<MembreGw> {
    const r = await supabase.rpc('staff_gw_equipe_membre_delier', { p_membre_id: id });
    lever(r.error);
    return normaliserMembre(r.data as Record<string, unknown>);
  },
  /** Résumés de l'espace membre (fiches reliées seulement ; la base ignore les autres). */
  async publierResumes(resumes: { membre_id: string; periode: string; resume: ResumeMembreGw }[]): Promise<void> {
    const r = await supabase.rpc('staff_gw_equipe_resumes_publier', { p_resumes: resumes });
    lever(r.error);
  },
  async enregistrerValeurBv(valeur: number): Promise<void> {
    const r = await supabase.rpc('staff_gw_equipe_reglages_enregistrer', { p_valeur_bv: valeur });
    lever(r.error);
  },
};

/** Espace membre : le résumé de la fiche reliée au compte connecté (la base ne renvoie rien d'autre). */
export async function lireMonSuivi(): Promise<MonSuiviGw> {
  const r = await supabase.rpc('gw_equipe_mon_suivi');
  if (r.error) throw new ErreurEquipe('Impossible d’ouvrir ton suivi pour le moment.', r.error.code);
  const d = (r.data ?? {}) as { lie?: boolean; periode?: string | null; resume?: ResumeMembreGw | null; maj_le?: string | null };
  if (d.lie !== true) return { lie: false };
  return { lie: true, periode: d.periode ?? null, resume: d.resume && typeof d.resume === 'object' ? d.resume : null, maj_le: d.maj_le ?? null };
}
