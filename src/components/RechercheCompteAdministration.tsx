import {useRef,useState,type FormEvent} from 'react';
import {supabase} from '@/lib/supabase';
import {SuppressionCompte} from './SuppressionCompte';
type Compte={user_id:string;prenom:string|null;email:string|null;telephone:string|null};
/** Recherche exacte par identité Auth ; ne recherche pas une simple liaison de messages. */
export function RechercheCompteAdministration({onChanged}:{onChanged:()=>void}) {
 const [identite,setIdentite]=useState(''),[comptes,setComptes]=useState<Compte[]>([]);
 const [occupe,setOccupe]=useState(false),[erreur,setErreur]=useState(''),[message,setMessage]=useState('');
 const verrou=useRef(false);
 async function chercher(e:FormEvent){
  e.preventDefault();if(verrou.current)return;verrou.current=true;setOccupe(true);setComptes([]);setErreur('');setMessage('');
  try{const r=await supabase.rpc('staff_rechercher_compte',{p_identite:identite.trim()});
   if(r.error){setErreur('Impossible de rechercher ce compte. Vérifie ton accès et réessaie.');return;}
   setComptes(r.data??[]);if(!r.data?.length)setMessage('Aucun compte avec cet e-mail ou ce numéro de connexion.');
  }catch{setErreur('Recherche indisponible. Vérifie ta connexion et réessaie.');}
  finally{verrou.current=false;setOccupe(false);}
 }
 return <section className="card admin-recherche-compte" aria-labelledby="recherche-compte-titre">
  <h2 id="recherche-compte-titre">Rechercher un compte à supprimer</h2>
  <p>Saisis l’e-mail ou le numéro de connexion complet, avec l’indicatif du pays. Vérifie la personne avant de supprimer son compte.</p>
  <form onSubmit={e=>void chercher(e)}><label className="field">E-mail ou numéro WhatsApp<input type="text" autoComplete="off" value={identite} disabled={occupe} onChange={e=>{setIdentite(e.target.value);setComptes([]);setMessage('');}} placeholder="+243…" required/></label><button className="btn" disabled={occupe||identite.trim().length<5}>{occupe?'Recherche…':'Rechercher le compte'}</button></form>
  {erreur&&<p role="alert">{erreur}</p>}{message&&<p role="status">{message}</p>}
  {comptes.map(c=><article key={c.user_id}><h3>{c.prenom||'Sans prénom'}</h3><p>{c.email||'Sans e-mail'}{c.telephone&&<> · {c.telephone}</>}</p><SuppressionCompte email={c.email??''} telephone={c.telephone} userId={c.user_id} onSupprime={async()=>{setComptes([]);setIdentite('');setMessage('Compte supprimé.');onChanged();}}/></article>)}
 </section>;
}
