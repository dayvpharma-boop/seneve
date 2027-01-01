import type {ReactNode} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import {LogoSeneve} from '@/components/LogoSeneve';
import {IconeAdministration as I} from './IconeAdministration';
import {IconeConfidentialite as C} from './IconeConfidentialite';
import {IconeResultat as R} from './IconeResultat';
import {IconeNotification} from './IconeNotification';
import '@/styles-administration-tableau.css';
import '@/styles-administration-bureau.css';
import '@/styles-administration-sombre.css';
import '@/styles-securite-navigation.css';

/** Menus de l'administration, dans le même ordre que le tableau de bord (AdministrationBureau). */
const MENUS=[['tableau','Tableau de bord',<I key="i" nom="grid_view" taille={20}/>],['freins','Freins & Discernement',<I key="i" nom="self_improvement" taille={20}/>],['demandes',"Demandes d’aide",<I key="i" nom="inbox" taille={20}/>],['participants','Participants',<I key="i" nom="group" taille={20}/>],['achats','Achats et accès',<I key="i" nom="key" taille={20}/>],['places','Places financées',<I key="i" nom="volunteer_activism" taille={20}/>],['contenus','Contenus',<R key="i" nom="menu_book" taille={20}/>],['communications','Communications',<C key="i" nom="mail" taille={20}/>],['annonces','Annonces',<IconeNotification key="i" nom="campaign" taille={20}/>],['incidents','Incidents',<I key="i" nom="shield_with_heart" taille={20}/>]] as const;

/** Cadre ordinateur de l'administration (barre latérale et en-tête) autour d'une page séparée (protocoles, équipe Green World). */
export function CoqueBureauAdmin({prenom,children,actif='protocoles'}:{prenom:string;children:ReactNode;actif?:'protocoles'|'equipe'}){
 const naviguer=useNavigate();
 const aller=(id:string)=>naviguer(id==='places'?'/admin':'/admin?vue='+id);
 return <div className="admin-fidele af-tableau af-coque-protocoles">
  <aside className="af-menu"><div><div className="af-logo"><LogoSeneve taille={22}/><div><strong>SÉNEVÉ</strong><span>Un pas chaque jour</span></div></div><div className="af-registre">Registre de veille</div><nav aria-label="Administration SÉNEVÉ">{MENUS.map(([id,titre,icone])=><button key={id} type="button" onClick={()=>aller(id)}>{icone}<span>{titre}</span></button>)}<Link to="/admin/protocoles" className={`af-securite af-protocoles${actif==='protocoles'?' af-actif':''}`} aria-current={actif==='protocoles'?'page':undefined}><I nom="receipt_long" taille={20}/><span>Protocoles Green World</span></Link><Link to="/admin/equipe-gw" className={`af-securite af-equipe-gw${actif==='equipe'?' af-actif':''}`} aria-current={actif==='equipe'?'page':undefined}><I nom="groups" taille={20}/><span>Équipe Green World</span></Link><Link to="/admin/securite" className="af-securite"><C nom="verified_user" taille={20}/><span>Sécurité du compte</span></Link></nav></div><div className="af-menu-prive"><C nom="lock" taille={18}/><p>Journaux privés · extraits joints uniquement sur choix du participant.</p></div></aside>
  <header className="af-barre"><div className="af-barre-gauche"><strong>SÉNEVÉ</strong><span className="af-administration">Administration</span><i/><Link to="/espace"><C nom="arrow_back" taille={18}/>Mon espace</Link></div><button type="button" className="af-identite" aria-label="Revenir au tableau de bord" onClick={()=>naviguer('/admin')}><span><strong>{prenom||'Équipe SÉNEVÉ'}</strong><small>Administrateur</small></span><b><C nom="person" taille={18}/></b></button></header>
  <main className="af-page"><div className="af-limite">{children}</div></main>
 </div>;
}
