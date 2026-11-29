import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {useLocation,useSearchParams} from 'react-router-dom';
import {supabase} from '@/lib/supabase';
import type {LangueLivre} from '@/lib/livre-fichiers';
import {LecteurAudioLivre} from './LecteurAudioLivre';
import '../routes/livre-pdf.css';
import '../routes/livre-audio.css';

type Session={langue:LangueLivre;userId:string;piste:string|null;cible:HTMLDivElement|null};
type Inscription=(s:Session)=>()=>void;
const Contexte=createContext<Inscription|null>(null);

/** Un seul lecteur monté au-dessus des routes. Les commandes changent de place, jamais l'élément audio. */
export function AudioLivrePermanent({children}:{children:ReactNode}){
 const [session,setSession]=useState<Session|null>(null);
 const {pathname}=useLocation();
 const inscrire=useCallback<Inscription>(s=>{
  setSession(s);
  return()=>setSession(v=>v&&v.cible===s.cible?{...v,cible:null}:v);
 },[]);
 const fermer=useCallback(()=>setSession(null),[]);
 const userId=session?.userId;
 useEffect(()=>{
  if(!userId)return;
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,s)=>{
   if(s?.user.id!==userId)fermer();
  });
  return()=>subscription.unsubscribe();
 },[userId,fermer]);
 useEffect(()=>{if(/^\/(connexion|admin(?:\/|$)|nouveau-mot-de-passe|mot-de-passe-oublie)/.test(pathname))fermer();},[pathname,fermer]);
 return <Contexte.Provider value={inscrire}>{children}{session&&<LecteurAudioLivre key={session.userId+':'+session.langue} langue={session.langue} userId={session.userId} permanent cible={session.cible} demande={session.piste} fermer={fermer}/>}</Contexte.Provider>;
}

/** Le point d'entrée reste placé derrière le contrôle d'achat existant. */
export function EmplacementAudioLivre({langue,userId}:{langue:LangueLivre;userId:string}){
 const inscrire=useContext(Contexte),ref=useRef<HTMLDivElement>(null);
 const [params]=useSearchParams(),piste=params.get('piste');
 useEffect(()=>{if(inscrire&&ref.current&&userId)return inscrire({langue,userId,piste,cible:ref.current});},[inscrire,langue,userId,piste]);
 return inscrire?<div ref={ref}/>:<LecteurAudioLivre key={userId+':'+langue} langue={langue} userId={userId}/>;
}
