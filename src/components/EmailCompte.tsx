import {useEffect,useRef,useState,type FormEvent} from 'react';
import {supabase,siteUrl} from '@/lib/supabase';

type Etat={email:string|null;verifie:boolean;enAttente:boolean};
/** Ajout d'un e-mail au compte connecté : aucune création/fusion de compte. */
export function EmailCompte({langue='fr',enLigne=true,onVerifie}:{langue?:string|null;enLigne?:boolean;onVerifie?:()=>void}){
 const en=langue==='en';const [etat,setEtat]=useState<Etat|null>(null),[saisie,setSaisie]=useState('');
 const [occupe,setOccupe]=useState(false),[erreur,setErreur]=useState(''),[envoye,setEnvoye]=useState(false);
 const verrou=useRef(false),compte=useRef<string|null>(null);
 const reseau=en?'Check your connection and try again.':'Vérifie ta connexion et réessaie.';
 async function lire(){
  const r=await supabase.auth.getUser();if(r.error||!r.data.user)throw Error('session');
  const u=r.data.user;if(compte.current&&compte.current!==u.id)throw Error('compte');compte.current=u.id;
  const verifie=!!u.email&&!!u.email_confirmed_at&&!u.new_email;
  setEtat({email:u.email??null,verifie,enAttente:!!u.new_email});return verifie;
 }
 useEffect(()=>{let actif=true;void Promise.resolve().then(()=>supabase.auth.getUser()).then(r=>{if(!actif)return;if(r.error||!r.data.user)throw Error('session');const u=r.data.user;compte.current=u.id;setEtat({email:u.email??null,verifie:!!u.email&&!!u.email_confirmed_at&&!u.new_email,enAttente:!!u.new_email});}).catch(()=>{if(actif)setErreur(reseau);});return()=>{actif=false;};},[]);
 async function envoyer(e:FormEvent){
  e.preventDefault();if(!enLigne||verrou.current||!etat||etat.verifie)return;
  verrou.current=true;setOccupe(true);setErreur('');
  try{
   // Relire le compte avant mutation ; ne jamais remplacer un e-mail déjà confirmé depuis un autre onglet.
   if(await lire()){onVerifie?.();return;}
   const r=await supabase.auth.updateUser({email:saisie.trim()},{emailRedirectTo:siteUrl(`reglages?rubrique=email-achats${en?'&lang=en':''}`)});
   if(r.error){setErreur(en?'This email could not be added. If it belongs to another account, contact SÉNEVÉ support.':'Cet e-mail n’a pas pu être ajouté. S’il appartient à un autre compte, contacte l’aide SÉNEVÉ.');return;}
   setEnvoye(true);
  }catch{setErreur(reseau);}finally{verrou.current=false;setOccupe(false);}
 }
 async function verifier(){if(!enLigne||verrou.current)return;verrou.current=true;setOccupe(true);setErreur('');try{if(await lire())onVerifie?.();else setErreur(en?'Open the confirmation link in your email, then check again.':'Ouvre le lien de confirmation reçu par e-mail, puis vérifie à nouveau.');}catch{setErreur(reseau);}finally{verrou.current=false;setOccupe(false);}}
 const masque=etat?.email?.replace(/^(.{1,3})[^@]*@/,'$1•••@');
 return <section className="wa-email-compte" aria-label={en?'Email for my purchases':'E-mail pour mes achats'}>
  <p>{en?'Add and verify your email in this same account. Use that same email for your purchases to find your books, audiobooks and programmes. Your WhatsApp sign-in and progress stay.':'Ajoute et confirme ton e-mail dans ce même compte. Utilise cette même adresse lors de tes achats pour retrouver tes livres, audios et programmes. Ta connexion WhatsApp et ta progression restent.'}</p>
  {etat?.verifie?<p className="wa-succes" role="status">{en?'Verified email: ':'E-mail confirmé : '}{masque}</p>:etat?<>
   <form className="wa-formulaire" onSubmit={e=>void envoyer(e)}><label className="wa-champ">{en?'Your email':'Ton e-mail'}<input type="email" autoComplete="email" required value={saisie} disabled={occupe||!enLigne} onChange={e=>setSaisie(e.target.value)}/></label><button className="wa-principal" disabled={occupe||!enLigne||!saisie.trim()}>{en?'Send verification email':'Envoyer l’e-mail de vérification'}</button></form>
   {(envoye||etat.enAttente)&&<p role="status">{en?'Open the confirmation link in your email, then come back here.':'Ouvre le lien de confirmation reçu par e-mail, puis reviens ici.'}</p>}
   <button className="link" type="button" disabled={occupe||!enLigne} onClick={()=>void verifier()}>{en?'Check my email verification':'Vérifier la confirmation de mon e-mail'}</button>
  </>:!erreur&&<p role="status">{en?'Checking your email…':'Vérification de ton e-mail…'}</p>}
  {erreur&&<p role="alert" className="error">{erreur}</p>}
  {erreur&&!etat&&<button className="link" type="button" disabled={occupe||!enLigne} onClick={()=>void verifier()}>{en?'Try again':'Réessayer'}</button>}
  {etat?.verifie&&<a className="wa-principal" href={siteUrl(`acces${en?'?lang=en':''}`)}>{en?'Find my purchases':'Retrouver mes achats'}</a>}
 </section>;
}
