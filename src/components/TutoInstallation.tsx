import {useState} from 'react';
import {Link} from 'react-router-dom';
import {IconeJournee} from './IconeJournee';
import {MOBILE_TUTO,LANGUE_TUTO,urlVideoInstallation} from '@/lib/tutos-installation';
import './TutoInstallation.css';

export const lienInstallation=(langue:string)=>'/installer'+(langue==='en'?'?lang=en':'');

export function LienTutoInstallation({langue}:{langue:string}){
 return <Link className="tuto-install-lien" to={lienInstallation(langue)}>
  <IconeJournee nom="menu_book" taille={22}/>{langue==='en'?'How to install Sénévé':'Comment installer Sénévé'}
 </Link>;
}

export function TutosInstallationNotifications({langue}:{langue:string}){
 const en=langue==='en';
 const [ouverte,choisir]=useState<string|null>(null);
 const [erreur,setErreur]=useState(false);
 return <section className="nt-section tuto-install-panel" aria-labelledby="tutos-notifications">
  <h2 id="tutos-notifications">{en?'Install Sénévé on your phone':'Installer Sénévé sur ton téléphone'}</h2>
  <p>{en?'Choose your phone and language. The tutorials stay here for your first 30 days.':'Choisis ton téléphone et la langue. Les tutos restent ici pendant tes 30 premiers jours.'}</p>
  <ul className="tuto-install-notifs">
   {MOBILE_TUTO.flatMap(mobile=>LANGUE_TUTO.map(lang=>{
    const id=`${mobile}-${lang}`, active=ouverte===id;
    const titre=`${mobile==='iphone'?'iPhone':'Android'} · ${lang==='fr'?'Français':'English'}`;
    return <li key={id}>
     <button type="button" aria-expanded={active} onClick={()=>{choisir(active?null:id);setErreur(false);}}>
      <span aria-hidden="true">{active?'▾':'▶'}</span> {titre}
     </button>
     {active&&(erreur?<p role="status">{en?'This video is temporarily unavailable. See the written steps below.':'Cette vidéo est momentanément indisponible. Tu peux suivre les étapes écrites ci-dessous.'}</p>:
      <video controls playsInline preload="none" aria-label={titre} src={urlVideoInstallation(mobile,lang)} onError={()=>setErreur(true)}/>)}
    </li>;
   }))}
  </ul>
  <Link className="tuto-install-lien" to={lienInstallation(langue)}>{en?'Read the installation steps':'Lire les étapes d’installation'}</Link>
 </section>;
}
