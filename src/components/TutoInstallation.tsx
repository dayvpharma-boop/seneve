import {useState} from 'react';
import {Link} from 'react-router-dom';
import {IconeJournee} from './IconeJournee';
import './TutoInstallation.css';

export const lienInstallation=(langue:string)=>'/installer'+(langue==='en'?'?lang=en':'');
const marque=(compte:string)=>'seneve:tuto-installation:v1:'+compte;

export function estInstalle(){
 return window.matchMedia?.('(display-mode: standalone)').matches===true
   || (navigator as Navigator&{standalone?:boolean}).standalone===true;
}
export function LienTutoInstallation({langue}:{langue:string}){
 return <Link className="tuto-install-lien" to={lienInstallation(langue)}>
  <IconeJournee nom="menu_book" taille={22}/>{langue==='en'?'How to install Sénévé':'Comment installer Sénévé'}
 </Link>;
}
export function CarteTutoInstallation({compte,langue}:{compte:string;langue:string}){
 const en=langue==='en';
 const [masque,setMasque]=useState(()=>{try{return localStorage.getItem(marque(compte))==='oui';}catch{return false;}});
 function masquer(){
  setMasque(true);
  try{localStorage.setItem(marque(compte),'oui');}catch{/* l'état de la visite suffit */}
 }
 if(masque||estInstalle())return null;
 return <aside className="tuto-install-carte" aria-labelledby="tuto-install-accueil">
  <div><strong id="tuto-install-accueil">{en?'Install Sénévé':'Installer Sénévé'}</strong>
   <p>{en?'Add Sénévé to your home screen.':'Ajoute Sénévé à ton écran d’accueil.'}</p>
   <Link to={lienInstallation(langue)} onClick={masquer}>{en?'Watch the tutorial':'Voir le tuto'}</Link></div>
  <button type="button" className="tuto-install-fermer" onClick={masquer} aria-label={en?'Dismiss installation guide':'Masquer le tuto d’installation'}>×</button>
 </aside>;
}
