import {useEffect,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {retourPrecedent} from '@/lib/retour-precedent';
import {useEnLigne} from '@/lib/hors-ligne';
import '@/components/TutoInstallation.css';

type Mobile='iphone'|'android';
export function Installer(){
 const [params]=useSearchParams(),en=params.get('lang')==='en',lang=en?'en':'fr';
 const l=(fr:string,english:string)=>en?english:fr;
 const [mobile,setMobile]=useState<Mobile>(()=>/Android/i.test(navigator.userAgent)?'android':'iphone');
 const [erreur,setErreur]=useState(false);
 const enLigne=useEnLigne();
 const titre=l('Installer Sénévé','Install Sénévé');
 const plateforme=mobile==='iphone'?'iPhone':'Android';
 const video=`${import.meta.env.BASE_URL}tutos-installation/SENEVE-installer-${mobile}-${lang}-9x16.mp4`;
 useEffect(()=>{document.title=`${titre} — SÉNEVÉ`;document.documentElement.lang=lang;},[titre,lang]);
 return <main className="tuto-install-page ios" lang={lang}>
  <Link onClick={retourPrecedent} to={en?'/espace?lang=en':'/espace'}>{l('← Retour','← Back')}</Link>
  <header><h1>{titre}</h1><p>{l('Ajoute l’icône Sénévé à ton écran d’accueil pour ouvrir ton espace d’un toucher.','Add the Sénévé icon to your home screen to open your space in one tap.')}</p></header>
  <section className="tuto-install-panel" aria-labelledby="tuto-video-titre">
   <h2 id="tuto-video-titre">{l('Regarder le tuto','Watch the tutorial')}</h2>
   <div className="tuto-install-choix" role="group" aria-label={l('Type de téléphone','Phone type')}>
    {(['iphone','android'] as const).map(m=><button key={m} type="button" aria-pressed={m===mobile} onClick={()=>{setMobile(m);setErreur(false);}}>{m==='iphone'?'iPhone':'Android'}</button>)}
   </div>
   {enLigne&&!erreur?<video key={video} controls playsInline preload="none" src={video} onError={()=>setErreur(true)} aria-label={l(`Installer Sénévé sur ${plateforme}`,`Install Sénévé on ${plateforme}`)}/>:<p role="status">{l('La vidéo n’est pas disponible pour le moment. Tu peux suivre les étapes ci-dessous.','The video isn’t available right now. You can follow the steps below instead.')}</p>}
  </section>
  <section className="tuto-install-panel" aria-labelledby="tuto-etapes">
   <h2 id="tuto-etapes">{l(`Les étapes sur ${plateforme}`,`Steps for ${plateforme}`)}</h2>
   {mobile==='iphone'?<ol>
    <li>{l('Ouvre Sénévé dans Safari.','Open Sénévé in Safari.')}</li>
    <li>{l('Touche Partager, puis Sur l’écran d’accueil.','Tap Share, then Add to Home Screen.')}</li>
    <li>{l('Garde « Ouvrir comme app web » activé si l’option apparaît, puis touche Ajouter.','Keep “Open as Web App” on if shown, then tap Add.')}</li>
   </ol>:<ol>
    <li>{l('Ouvre Sénévé dans Chrome.','Open Sénévé in Chrome.')}</li>
    <li>{l('Ouvre le menu ⋮ puis choisis « Ajouter à l’écran d’accueil » ou « Installer ».','Open the ⋮ menu and choose “Add to Home screen” or “Install”.')}</li>
    <li>{l('Confirme l’installation, puis ouvre Sénévé depuis son icône.','Confirm, then open Sénévé from its icon.')}</li>
   </ol>}
  </section>
 </main>;
}
