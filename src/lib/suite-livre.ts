/**
 * Retour vers l'extrait du livre après la création du compte (demande de Dr Justin du 17/12/2026 :
 * « il doit créer un compte avec WhatsApp ou un e-mail avant de pouvoir accéder à ces contenus gratuits »).
 * Intention fermée : seules les pages du livre ci-dessous peuvent servir de destination.
 */
export type FormatSuiteLivre = 'pdf' | 'audio' | 'bibliotheque';

const CLE = 'seneve:suite-livre:v1';
const DUREE_MS = 24 * 60 * 60 * 1000;
const CHEMIN_AUTORISE = /^\/(?:livre\/(?:pdf|audio)|bibliotheque)(?:\?lang=en)?$/;

/** Lit « suite=livre-pdf », « suite=livre-audio » ou « suite=bibliotheque » dans l'adresse de la page de connexion. */
export function formatSuiteLivre(valeur: string | null): FormatSuiteLivre | null {
  return valeur === 'livre-pdf' ? 'pdf' : valeur === 'livre-audio' ? 'audio' : valeur === 'bibliotheque' ? 'bibliotheque' : null;
}

export function cheminSuiteLivre(format: FormatSuiteLivre, langue: 'fr' | 'en'): string {
  return `${format === 'bibliotheque' ? '/bibliotheque' : `/livre/${format}`}${langue === 'en' ? '?lang=en' : ''}`;
}

/** Garde la page du livre pour la reprendre après la confirmation de l'e-mail (même appareil). */
export function retenirSuiteLivre(chemin: string): void {
  if (!CHEMIN_AUTORISE.test(chemin)) return;
  try { localStorage.setItem(CLE, JSON.stringify({ chemin, le: Date.now() })); } catch { /* stockage indisponible */ }
}

/** Rend la page du livre gardée (une seule fois), ou null. */
export function reprendreSuiteLivre(): string | null {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return null;
    localStorage.removeItem(CLE);
    const { chemin, le } = JSON.parse(brut) as { chemin?: unknown; le?: unknown };
    if (typeof chemin !== 'string' || typeof le !== 'number' || Date.now() - le > DUREE_MS || !CHEMIN_AUTORISE.test(chemin)) return null;
    return chemin;
  } catch { return null; }
}
