import {compteCopies} from '@/lib/livre-hors-ligne';
import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {useLocation,useSearchParams} from 'react-router-dom';
import {supabase} from '@/lib/supabase';
import {type LangueLivre} from '@/lib/livre-fichiers';
import {accesLivreAvecCopie} from '@/lib/livre-hors-ligne-service';
import {LecteurAudioLivre} from './LecteurAudioLivre';
import '../routes/livre-pdf.css';
import '../routes/livre-audio.css';

type Session={langue:LangueLivre;userId:string;preview:boolean;piste:string|null;cible:HTMLDivElement|null};
type Inscription=(s:Session)=>()=>void;
const CLE_SESSION='seneve:livre-audio:session:v1';
const Contexte=createContext<Inscription|null>(null);

/** Un seul lecteur monté au-dessus des routes. Les commandes changent de place, jamais l'élément audio. */
export function AudioLivrePermanent({children}:{children:ReactNode}){
 const [session,setSession]=useState<Session|null>(null);
 const {pathname}=useLocation();
 const inscriptionRecente=useRef(false);
 const inscrire=useCallback<Inscription>(s=>{
  inscriptionRecente.current=true;
  setSession(s);
  return()=>setSession(v=>v&&v.cible===s.cible?{...v,cible:null}:v);
 },[]);
 const fermer=useCallback(()=>{inscriptionRecente.current=true;setSession(null);try{sessionStorage.removeItem(CLE_SESSION);}catch{}},[]);
 // Une recharge recrée le document : restaurer le lecteur après vérification du compte et de ses achats.
 useEffect(()=>{let actif=true;void(async()=>{
  let copie:Partial<Session>|null=null;
  try{copie=JSON.parse(sessionStorage.getItem(CLE_SESSION)??'null');}catch{return;}
  if(!copie||(copie.langue!=='fr'&&copie.langue!=='en')||typeof copie.userId!=='string'||typeof copie.preview!=='boolean')return;
  const acces=await accesLivreAvecCopie();const attendu=acces.userId;
  // Depuis le 17/12/2026, l'extrait demande un compte : aucun lecteur n'est restauré sans compte connecté.
  if(!attendu||copie.userId!==attendu)return;
  // Ne jamais accorder le livre complet à partir d'une valeur stockée dans le navigateur.
  if(!copie.preview&&!acces.droits[`audio_${copie.langue}`])return;
  if(actif&&!inscriptionRecente.current)setSession({langue:copie.langue,userId:attendu,preview:copie.preview,piste:null,cible:null});
 })().catch(()=>undefined);return()=>{actif=false;};},[]);
 useEffect(()=>{if(!session)return;const {langue,userId,preview}=session;try{sessionStorage.setItem(CLE_SESSION,JSON.stringify({langue,userId,preview}));}catch{}},[session]);
 const userId=session?.userId;
 useEffect(()=>{
  if(!userId)return;
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,s)=>{
   if(event==='INITIAL_SESSION'&&!s&&(navigator.onLine===false||compteCopies()===userId))return;
   if((s?.user.id??'apercu-public')!==userId)fermer();
  });
  return()=>subscription.unsubscribe();
 },[userId,fermer]);
 useEffect(()=>{if(/^\/(connexion|admin(?:\/|$)|nouveau-mot-de-passe|mot-de-passe-oublie)/.test(pathname))fermer();},[pathname,fermer]);
 return <Contexte.Provider value={inscrire}>{children}{session&&<LecteurAudioLivre key={session.userId+':'+session.langue+':'+session.preview} langue={session.langue} userId={session.userId} preview={session.preview} permanent cible={session.cible} demande={session.piste} fermer={fermer}/>}</Contexte.Provider>;
}

/** Le contrôle d’accès choisit le catalogue complet ou les quatre rubriques gratuites. */
export function EmplacementAudioLivre({langue,userId,preview=false}:{langue:LangueLivre;userId:string;preview?:boolean}){
 const inscrire=useContext(Contexte),ref=useRef<HTMLDivElement>(null);
 const [params]=useSearchParams(),piste=params.get('piste');
 useEffect(()=>{if(inscrire&&ref.current&&userId)return inscrire({langue,userId,preview,piste,cible:ref.current});},[inscrire,langue,userId,preview,piste]);
 return inscrire?<div ref={ref}/>:<LecteurAudioLivre key={userId+':'+langue+':'+preview} langue={langue} userId={userId} preview={preview}/>;
}
