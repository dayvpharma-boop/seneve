import {useLayoutEffect,useRef} from 'react';
import {useLocation,useNavigationType} from 'react-router-dom';

const horsParcours=(path:string)=>/^\/(?:admin(?:\/|$)|connexion(?:\/|$)|(?:mot-de-passe-oublie|nouveau-mot-de-passe|paiement)(?:\/|$))/.test(path);

/** Restaure la position d'une entrée d'historique, jamais le contenu ni un droit d'accès. */
export function PositionNavigation(){
 const {key,pathname,hash}=useLocation(),type=useNavigationType();
 const positions=useRef(new Map<string,number>());
 useLayoutEffect(()=>{
  if(horsParcours(pathname))return;
  const historique=window.history;
  const precedent=historique.scrollRestoration;
  historique.scrollRestoration='manual';
  const y=type==='POP'?positions.current.get(key):undefined;
  let dernierePosition=y??window.scrollY;
  let enReprise=y!==undefined,annule=false;
  let observateur:ResizeObserver|undefined;
  function arreter(){annule=true;enReprise=false;observateur?.disconnect();}
  function remettre(){
   if(annule||y===undefined)return;
   window.scrollTo({top:y,behavior:'instant'});
   if(Math.abs(window.scrollY-y)<=2)arreter();
  }
  if(enReprise){
   remettre();
   if(enReprise&&typeof ResizeObserver!=='undefined'){
    observateur=new ResizeObserver(remettre);
    if(document.body)observateur.observe(document.body);
   }
  }else if(type==='PUSH'&&!hash){window.scrollTo({top:0,behavior:'instant'});dernierePosition=0;}
  const delai=enReprise?window.setTimeout(arreter,2200):undefined;
  const interventions=['wheel','touchstart','pointerdown','keydown'] as const;
  for(const evenement of interventions)window.addEventListener(evenement,arreter,{passive:true});
  const noter=()=>{if(!enReprise)dernierePosition=window.scrollY;};
  window.addEventListener('scroll',noter,{passive:true});
  return()=>{
   if(!enReprise||!positions.current.has(key)){
    positions.current.delete(key);positions.current.set(key,dernierePosition);
    if(positions.current.size>50){const premiere=positions.current.keys().next().value;if(premiere!==undefined)positions.current.delete(premiere);}
   }
   arreter();if(delai!==undefined)window.clearTimeout(delai);
   for(const evenement of interventions)window.removeEventListener(evenement,arreter);
   window.removeEventListener('scroll',noter);
   historique.scrollRestoration=precedent;
  };
 },[key,pathname,hash,type]);
 return null;
}
