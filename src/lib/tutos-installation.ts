// La période est calculée depuis la création du compte authentifié, pas depuis la visite.
const duree = 30 * 24 * 60 * 60 * 1000;
const lancement = Date.parse('2026-12-04T13:28:00Z');
export const META_TUTO_VU = 'seneve_tuto_installation_vu';
const vusIci = new Set<string>();
const cle = (id: string) => 'seneve:tuto-installation:annonce:v1:' + id;

export function dansMoisInstallation(creation?: string | null, maintenant = Date.now()) {
  const date = creation ? Date.parse(creation) : NaN;
  return date <= maintenant && maintenant - date < duree;
}

type Compte = {id: string; created_at?: string; user_metadata?: Record<string, unknown>};
export function doitVoirAnnonceInstallation(compte: Compte, maintenant = Date.now()) {
  if (!dansMoisInstallation(compte.created_at, maintenant) || Date.parse(compte.created_at ?? '') < lancement
      || compte.user_metadata?.[META_TUTO_VU] === true || vusIci.has(compte.id)) return false;
  try { return localStorage.getItem(cle(compte.id)) !== 'oui'; } catch { return true; }
}
export function noterAnnonceInstallation(id: string) {
  vusIci.add(id);
  try { localStorage.setItem(cle(id), 'oui'); } catch { /* la visite garde quand même la marque */ }
}

export const MOBILE_TUTO = ['iphone', 'android'] as const;
export const LANGUE_TUTO = ['fr', 'en'] as const;
export type MobileTuto = typeof MOBILE_TUTO[number];
export type LangueTuto = typeof LANGUE_TUTO[number];
export function urlVideoInstallation(mobile: MobileTuto, langue: LangueTuto) {
  return `${import.meta.env.BASE_URL}tutos-installation/SENEVE-installer-${mobile}-${langue}-9x16.mp4`;
}
