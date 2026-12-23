import { supabase } from './supabase';
import { WHATSAPP_NUMBER } from './liaison';

/** Activation uniquement après configuration et recette du fournisseur WhatsApp dans Supabase Auth. */
export function connexionWhatsAppActivee(): boolean {
  return import.meta.env.VITE_WHATSAPP_AUTH_ENABLED === 'true';
}

/** Mot envoyé par la personne pour recevoir son code (WHATSAPP BASE lui répond dans la conversation qu'elle ouvre). */
export const MOT_CODE = 'CODE';

/** Ouvre WhatsApp sur le numéro de SÉNEVÉ avec « CODE » déjà écrit. */
export function lienDemandeCode(): string {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(MOT_CODE)}`;
}

/** Pays où aucun numéro ne commence par 0 après l'indicatif : un 0 tapé par habitude (« +243 0812… »)
 *  est retiré, sinon le compte est créé sur un numéro qui n'est pas celui du WhatsApp qui envoie CODE.
 *  Côte d'Ivoire, Bénin, Congo-Brazzaville et Italie gardent leur 0 : ils ne sont pas dans la liste. */
const INDICATIFS_SANS_ZERO = ['243', '235', '257', '250', '224', '237', '226', '221', '223', '227', '228', '33', '32'];

export function normaliserTelephone(valeur: string): string | null {
  const numero = valeur.trim().replace(/[\s().-]/g, '');
  let international = numero.startsWith('00') ? '+' + numero.slice(2) : numero;
  const indicatif = INDICATIFS_SANS_ZERO.find(i => international.startsWith('+' + i + '0'));
  if (indicatif) international = '+' + indicatif + international.slice(indicatif.length + 2);
  return /^\+[1-9][0-9]{7,14}$/.test(international) ? international : null;
}

/** Demande de code en cours, gardée 10 min (durée du code côté SÉNEVÉ). Dans le navigateur intégré de WhatsApp,
 *  la page se recharge souvent au retour de la conversation : sans cette mémoire, la personne revenait à l'étape 1,
 *  touchait « Continuer » et un nouveau code remplaçait celui qu'elle venait de recevoir. */
const CLE_DEMANDE = 'seneve.whatsapp.demande';
const DUREE_DEMANDE_MS = 10 * 60 * 1000;

export function memoriserDemande(phone: string, creation: boolean): void {
  try { localStorage.setItem(CLE_DEMANDE, JSON.stringify({ phone, creation, le: Date.now() })); } catch { /* stockage indisponible */ }
}

export function lireDemande(creation: boolean): string | null {
  try {
    const d = JSON.parse(localStorage.getItem(CLE_DEMANDE) ?? 'null') as { phone?: unknown; creation?: unknown; le?: unknown } | null;
    if (!d || typeof d.phone !== 'string' || typeof d.le !== 'number' || d.creation !== creation) return null;
    if (Date.now() - d.le > DUREE_DEMANDE_MS) { localStorage.removeItem(CLE_DEMANDE); return null; }
    return normaliserTelephone(d.phone);
  } catch { return null; }
}

export function oublierDemande(): void {
  try { localStorage.removeItem(CLE_DEMANDE); } catch { /* stockage indisponible */ }
}

export async function demanderCodeWhatsApp(phone: string, creation: boolean, prenom: string, langue: 'fr' | 'en') {
  // Le serveur gère l'expiration, le nombre de tentatives et l'unicité du code.
  // Canal « sms » pour Supabase : le crochet « Send SMS » (fonction envoyer-code-whatsapp) dépose le code ;
  // la personne envoie ensuite « CODE » au WhatsApp de SÉNEVÉ, qui lui répond avec. Aucun SMS n'est envoyé.
  // Aucune session n'est créée par cet appel. Aucun consentement marketing n'est enregistré.
  return supabase.auth.signInWithOtp({
    phone,
    options: { channel: 'sms', shouldCreateUser: creation,
      ...(creation ? { data: { prenom: prenom.trim(), langue, accueil_whatsapp: 'compte_v1' } } : {}) },
  });
}

export async function verifierCodeWhatsApp(phone: string, token: string) {
  return supabase.auth.verifyOtp({ phone, token, type: 'sms' });
}

export function erreurWhatsApp(message: string | undefined, en: boolean): string {
  const m = (message ?? '').toLowerCase();
  if (/rate.limit|too many|for security|only request/.test(m)) return en ? 'Too many attempts. Please wait before trying again.' : 'Trop de tentatives. Patiente avant de réessayer.';
  if (/signups not allowed|otp_disabled|user not found/.test(m)) return en ? 'No account uses this number yet. Choose “Create an account”, or sign in with your email and add your number in My settings.' : 'Aucun compte n’utilise encore ce numéro. Choisis « Créer un compte », ou connecte-toi avec ton e-mail et ajoute ton numéro dans Mes réglages.';
  // Ne plus pousser à « demander un nouveau code » : chaque nouvelle demande annule le code déjà reçu.
  if (/expired|invalid.*otp|token.*invalid/.test(m)) return en ? 'This code no longer works: only the latest code is valid. Send CODE again on WhatsApp and type the code from the last reply.' : 'Ce code ne marche plus : seul le dernier code est valable. Renvoie CODE sur WhatsApp et tape le code de la dernière réponse.';
  if (/network|fetch/.test(m)) return en ? 'Check your connection and try again.' : 'Vérifie ta connexion et réessaie.';
  return en ? 'WhatsApp sign-in is unavailable. Try again later or use email.' : 'La connexion WhatsApp est indisponible. Réessaie plus tard ou utilise ton e-mail.';
}
