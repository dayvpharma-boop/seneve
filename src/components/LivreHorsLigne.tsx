import {useEffect,useRef,useState} from 'react';
import {useEnLigne} from '@/lib/hors-ligne';
import {garderLivreSurAppareil,mesAchatsLivres} from '@/lib/livre-hors-ligne-service';
import {lireEditionLocale,supprimerEditionLocale,supportCopies,type FormatLivre,type LangueCopie,type EditionLocale} from '@/lib/livre-hors-ligne';
import './livre-hors-ligne.css';
export function LivreHorsLigne({compte,format,langue}:{compte:string;format:FormatLivre;langue:LangueCopie}){
 const en=langue==='en',l=(fr:string,english:string)=>en?english:fr,enLigne=useEnLigne();
 const [achat,setAchat]=useState(false),[copie,setCopie]=useState<EditionLocale|null>(null),[travail,setTravail]=useState(false),[progres,setProgres]=useState<[number,number]>([0,0]),[erreur,setErreur]=useState('');const controle=useRef<AbortController|null>(null);
 useEffect(()=>{let actif=true;void lireEditionLocale(compte,format,langue).then(e=>{if(actif)setCopie(e);});if(enLigne)void mesAchatsLivres().then(a=>{if(actif)setAchat(a[`${format}_${langue}`]);}).catch(()=>{if(actif)setAchat(false);});return()=>{actif=false;controle.current?.abort();};},[compte,format,langue,enLigne]);
 if(!achat&&!copie)return null;
 async function garder(){const c=new AbortController();controle.current=c;setTravail(true);setErreur('');try{const e=await garderLivreSurAppareil(compte,format,langue,c.signal,(n,t)=>setProgres([n,t]));if(!c.signal.aborted)setCopie(e);}catch(e){if(!c.signal.aborted)setErreur(e instanceof DOMException&&e.name==='QuotaExceededError'?l('Il manque de la place sur cet appareil. Libère de l’espace puis réessaie.','This device is low on storage. Free some space and try again.'):l('La copie n’a pas été terminée. Vérifie la connexion et l’espace disponible, puis réessaie.','The copy was not completed. Check your connection and available storage, then try again.'));}finally{setTravail(false);controle.current=null;}}
 async function retirer(){setErreur('');try{await supprimerEditionLocale(compte,format,langue);setCopie(null);}catch{setErreur(l('Impossible de retirer cette copie pour le moment.','Unable to remove this copy right now.'));}}
 return <section className="lh-carte" aria-label={l('Lecture sans Internet','Offline reading')}>
  <h2>{copie?l('Disponible sans Internet','Available offline'):(format==='pdf'?l('Lire sans Internet','Read offline'):l('Écouter sans Internet','Listen offline'))}</h2>
  <p>{copie?l('Cette copie est gardée dans SÉNEVÉ sur cet appareil.','This copy is kept in SÉNEVÉ on this device.'):l('Garde le format acheté dans SÉNEVÉ pour le retrouver sans connexion, sur cet appareil.','Keep your purchased format in SÉNEVÉ for offline use on this device.')}</p>
  <p className="lh-detail">{l('Copie chiffrée, liée à ton compte. Aucun fichier à exporter. Une déconnexion du compte retire les copies de cet appareil.','Encrypted copy linked to your account. No file export. Signing out removes copies from this device.')}</p>
  {!supportCopies()?<p role="status">{l('Ce navigateur ne permet pas de garder une copie protégée.','This browser cannot keep a protected copy.')}</p>:travail?<div role="status" aria-live="polite"><p>{l('Enregistrement dans SÉNEVÉ…','Saving in SÉNEVÉ…')} {progres[1]>0?`${progres[0]}/${progres[1]}`:''}</p><progress max={progres[1]||1} value={progres[0]}/><button type="button" onClick={()=>controle.current?.abort()}>{l('Annuler','Cancel')}</button></div>:<div className="lh-actions">
   {achat&&enLigne&&<button type="button" className="lh-principal" onClick={()=>void garder()}>{copie?l('Actualiser la copie','Update offline copy'):l('Garder dans SÉNEVÉ','Keep in SÉNEVÉ')}</button>}
   {copie&&<button type="button" onClick={()=>void retirer()}>{l('Retirer de cet appareil','Remove from this device')}</button>}
   {!enLigne&&!copie&&<p>{l('Connecte-toi à Internet une première fois pour préparer la copie.','Connect to the Internet once to prepare the copy.')}</p>}
  </div>}
  {erreur&&<p role="alert">{erreur}</p>}
 </section>;
}
