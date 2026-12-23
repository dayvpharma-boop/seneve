/** Arrivée par le bouton « Confirmer mon adresse » de l'e-mail (23/12/2026, demande de Dr Justin :
 *  « il faut une forme de lettre qui dit à la personne : maintenant vous pouvez vous connecter »).
 *  Supabase revient sur le site avec « type=signup » dans l'adresse ; on le lit au tout premier chargement,
 *  avant que la connexion ne nettoie l'adresse. Ce module doit être importé en premier dans main.tsx. */
const arrivee = typeof window !== 'undefined'
  && /(?:^[#?]|&)type=signup(?:&|$)/.test(window.location.hash);

let vue = false;

/** Vrai une seule fois par chargement, quand la page vient du lien de confirmation. */
export function arriveeConfirmationEmail(): boolean {
  return arrivee && !vue;
}

export function marquerConfirmationVue(): void {
  vue = true;
}
