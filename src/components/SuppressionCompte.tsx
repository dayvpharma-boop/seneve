import { useEffect, useId, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

/** Suppression d'un compte par un administrateur (règle validée par Dr Justin le 23/10/2026) :
 *  confirmation en retapant l'adresse e-mail de la personne ; les achats restent, sans nom ni e-mail. */
export function SuppressionCompte({ email, telephone, userId, onSupprime }: { email: string; telephone?:string|null; userId?:string; onSupprime: () => Promise<void> }) {
  const identite=email||telephone||'';
  const id=useId();
  const verrou=useRef(false);
  const [ouvert, setOuvert] = useState(false);
  const [saisie, setSaisie] = useState('');
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState('');
  const champ = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ouvert) champ.current?.focus(); }, [ouvert]);
  const identique = !!identite && (email ? saisie.trim().toLowerCase() === email.trim().toLowerCase() : saisie.replace(/[^0-9]/g,'') === identite.replace(/[^0-9]/g,''));

  async function supprimer() {
    if (!identique || verrou.current) return;
    verrou.current=true;
    setBusy(true); setErreur('');
    try {
      const r = userId
        ? await supabase.rpc('staff_supprimer_compte_identite', {p_user:userId,p_confirmation:saisie})
        : await supabase.rpc('staff_supprimer_compte', {p_email:email,p_confirmation:saisie});
      if(r.error || r.data?.supprime!==true) {setErreur(r.error?.message || 'La suppression n’a pas abouti. Réessaie.');return;}
      await onSupprime();
    } catch {setErreur('La suppression n’a pas abouti. Vérifie ta connexion et réessaie.');}
    finally {verrou.current=false;setBusy(false);}
  }

  if (!ouvert) return <button type="button" className="link admin-suppression-ouvrir" onClick={() => setOuvert(true)}>Supprimer ce compte</button>;
  return <div className="admin-suppression" role="group" aria-labelledby={id}>
    <p className="admin-suppression-titre" id={id}>Supprimer définitivement ce compte ?</p>
    <p>Seront effacés : le compte de connexion, le prénom, le journal, le coach, l’objectif, la progression, les demandes d’aide, les rappels et la liaison WhatsApp. Les achats restent pour la comptabilité, sans nom ni e-mail.</p>
    <p className="muted">Cette action est définitive. Les éventuelles copies externes doivent être traitées séparément.</p>
    <label className="field"><span>{email?'Pour confirmer, tape l’adresse e-mail de la personne':'Pour confirmer, tape le numéro WhatsApp de la personne'}</span>
      <input ref={champ} type={email?'email':'tel'} value={saisie} onChange={e => setSaisie(e.target.value)} autoComplete="off" placeholder={identite} />
    </label>
    <button type="button" className="btn admin-suppression-confirmer" disabled={!identique || busy} onClick={() => void supprimer()}>{busy ? 'Suppression…' : 'Supprimer définitivement'}</button>
    <button type="button" className="link" disabled={busy} onClick={() => { setOuvert(false); setSaisie(''); setErreur(''); }}>Annuler</button>
    {erreur && <p className="error" role="alert">{erreur}</p>}
  </div>;
}
