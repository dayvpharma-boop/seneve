import {compteCopies} from '@/lib/livre-hors-ligne';
import {lazy,Suspense,useEffect,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {supabase} from '@/lib/supabase';
import {chargerMesLivres,cheminPdf,lienLivre,type LangueLivre,type MesLivres} from '@/lib/livre-fichiers';
import {accesLivreAvecCopie,urlPdfAvecCopie} from '@/lib/livre-hors-ligne-service';
import {LivreHorsLigne} from './LivreHorsLigne';
import {IconeBibliotheque as I} from './IconeBibliotheque';
import {cleCarnet} from '@/lib/livre-annotations';
import {SOMMAIRE_BOOK,SOMMAIRE_LIVRE,DECALAGE_PAGES_PDF} from '@/lib/livre';
const LecteurPdfLivre=lazy(()=>import('./LecteurPdfLivre').then(m=>({default:m.LecteurPdfLivre})));
const LecteurAudioLivre=lazy(()=>import('./AudioLivrePermanent').then(m=>({default:m.EmplacementAudioLivre})));


function SommairePdf({en,autorise}:{en:boolean;autorise:boolean}){
 const sections=en?SOMMAIRE_BOOK:SOMMAIRE_LIVRE;
 const l=(fr:string,english:string)=>en?english:fr;
 return <section className="bl-sommaire"><div><h2>{l('Sommaire de l’enseignement','Contents')}</h2><span className="bl-statut">{autorise?l('7 chapitres · 4 annexes','7 chapters · 4 appendices'):l('Extrait gratuit · 12 pages','Free preview · 12 pages')}</span></div>
  <p>{l('Touche une partie accessible pour ouvrir le PDF à cette page. Les cadenas indiquent les parties incluses après achat.','Tap an available section to open the PDF at that page. Locked sections become available after purchase.')}</p>
  <ol>{sections.map((c,i)=>{const verrouille=!autorise&&i>4;const contenu=<><span className="bl-numero">{String(i+1).padStart(2,'0')}</span><div><h3>{c.titre}</h3><p>{l('Page imprimée','Printed page')} {c.page}{verrouille?l(' · Accessible après achat',' · Available after purchase'):''}</p></div><I nom={verrouille?'lock':'menu_book'} taille={20}/></>;return <li key={i+'-'+c.page} className={verrouille?'bl-sommaire-verrouille':''}>{verrouille?<button type="button" className="bl-sommaire-lien bl-sommaire-bloque" disabled aria-label={l(`Verrouillé : ${c.titre}`,`Locked: ${c.titre}`)}>{contenu}</button>:<Link className="bl-sommaire-lien" to={`/livre/pdf?page=${c.page+DECALAGE_PAGES_PDF}${en?'&lang=en':''}`} aria-label={l(`Ouvrir le livre : ${c.titre}, page ${c.page}`,`Open the book: ${c.titre}, page ${c.page}`)}>{contenu}</Link>}</li>;})}</ol>
 </section>;
}

/** Page d'un format du livre : le lecteur pour un acheteur de ce format et de cette langue,
 * sinon l'invitation à l'acheter (décision de Dr Justin du 04/11/2026 : « seulement les acheteurs »). */
export function LivreFormatAcces({format,langue}:{format:'pdf'|'audio';langue:LangueLivre}){
 const en=langue==='en',l=(fr:string,english:string)=>en?english:fr,suffixe=en?'?lang=en':'';
 const pageDemandee=Number(useSearchParams()[0].get('page'))||undefined;
 const [droits,setDroits]=useState<MesLivres|null>(null),[userId,setUserId]=useState(''),[erreur,setErreur]=useState(false),[pdfUrl,setPdfUrl]=useState<string|null>(null),[revisionLocale,setRevisionLocale]=useState(0);
 useEffect(()=>{let actif=true;void accesLivreAvecCopie().then(a=>{if(actif){setUserId(a.userId);setDroits(a.droits);}},()=>{if(actif)setErreur(true);});return()=>{actif=false;};},[]);
 const autorise=!!droits?.[`${format}_${langue}`],autreLangue:LangueLivre=en?'fr':'en',autre=!!droits?.[`${format}_${autreLangue}`];
 useEffect(()=>{if(!autorise||format!=='pdf')return;let actif=true,liberer=()=>{};void urlPdfAvecCopie(userId,langue).then(v=>{if(actif){liberer=v.liberer;setPdfUrl(v.url);}else v.liberer();},()=>{if(actif)setErreur(true);});return()=>{actif=false;liberer();};},[autorise,format,langue,userId,revisionLocale]);
 useEffect(()=>{if(!userId||typeof supabase.auth.onAuthStateChange!=='function')return;const {data:{subscription}}=supabase.auth.onAuthStateChange((event,s)=>{if(event==='INITIAL_SESSION'&&!s&&(navigator.onLine===false||compteCopies()===userId))return;if(s?.user.id!==userId){setPdfUrl(null);setUserId('');setDroits({pdf_fr:false,pdf_en:false,audio_fr:false,audio_en:false});}});return()=>subscription.unsubscribe();},[userId]);
 useEffect(()=>{const suivre=(event:Event)=>{const d=(event as CustomEvent).detail;if(d?.compte===userId&&d.format===format&&d.langue===langue)setRevisionLocale(v=>v+1);};window.addEventListener('seneve:livre-copie',suivre);return()=>window.removeEventListener('seneve:livre-copie',suivre);},[userId,format,langue]);
 if(erreur)return <><p role="alert" className="lf-message">{l('Le livre ne peut pas s’ouvrir pour le moment. Vérifie la connexion ou actualise la copie gardée sur cet appareil.','The book cannot open right now. Check your connection or update this device’s offline copy.')}</p>{userId&&<LivreHorsLigne compte={userId} format={format} langue={langue}/>}</>;
 if(!droits)return <p role="status" className="lf-message">{l('Vérification de ton accès…','Checking your access…')}</p>;
 if(!autorise&&navigator.onLine===false)return <p className="lf-message" role="status">{l('Aucune copie de cette édition sur cet appareil. Connecte-toi à Internet pour préparer le format acheté dans SÉNEVÉ.','No copy of this edition on this device. Connect to the Internet to prepare your purchased format in SÉNEVÉ.')}</p>;
 if(autorise)return <>
  <LivreHorsLigne key={userId+':'+format+':'+langue} compte={userId} format={format} langue={langue}/>
  <Suspense fallback={<p role="status" className="lf-message">{l('Ouverture…','Opening…')}</p>}>
   {format==='pdf'?(pdfUrl?<LecteurPdfLivre url={pdfUrl} cleMemoire={`seneve:livre-pdf:v1:${userId}:${langue}`} cleAnnotations={cleCarnet(userId,langue)} en={en} pageDemandee={pageDemandee&&pageDemandee>0?Math.floor(pageDemandee):undefined}/>:<p role="status" className="lf-message">{l('Ouverture du livre…','Opening the book…')}</p>)
    :<LecteurAudioLivre langue={langue} userId={userId}/>}
  </Suspense>
  {format==='pdf'&&<SommairePdf en={en} autorise/>}
 </>;
 const nom=format==='pdf'?l('le livre numérique (PDF)','the digital book (PDF)'):l('le livre audio','the audiobook');
 if(!userId&&format==='audio')return <><Suspense fallback={<p role="status" className="lf-message">{l('Ouverture de l’aperçu…','Opening the preview…')}</p>}><LecteurAudioLivre langue={langue} userId="apercu-public" preview/></Suspense><section className="bl-card lf-reserve" aria-label={l('Suite du livre','The rest of the book')}><div className="lf-titre"><I nom="lock" taille={24}/><h2>{l('Réservé aux acheteurs','For buyers only')}</h2></div><p>{l('Écoute gratuitement les rubriques d’ouverture et le chapitre 1 complet. Le reste du livre audio est réservé aux acheteurs.','Listen to the opening sections and the full first chapter for free. The rest of the audiobook is for buyers.')}</p><div className="lf-actions"><Link className="bl-principal" to={`/connexion?mode=signin${suffixe?'&lang=en':''}`}>{l('Se connecter','Sign in')}<I nom="east" taille={20}/></Link><Link to={`/offres${suffixe}`}>{l('Voir les offres','View the offers')}</Link></div></section></>;
 if(!userId)return <section className="bl-card lf-reserve" aria-label={l('Connexion requise','Sign-in required')}>
  <div className="lf-titre"><I nom="lock" taille={24}/><h2>{l('Réservé aux acheteurs','For buyers only')}</h2></div>
  <p>{l('Le livre complet est réservé aux acheteurs. Connecte-toi pour lire l’aperçu gratuit, puis choisis une offre si tu veux continuer.','The full book is for buyers. Sign in to read the free preview, then choose an offer if you want to continue.')}</p>
  <div className="lf-actions"><Link className="bl-principal" to={`/connexion?mode=signin${suffixe?'&lang=en':''}`}>{l('Se connecter','Sign in')}<I nom="east" taille={20}/></Link><Link to={`/offres${suffixe}`}>{l('Voir les offres','View the offers')}</Link></div>
 </section>;
 const urlApercuPdf=`${import.meta.env.BASE_URL}pdf/livre-apercu-${en?'en':'fr'}.pdf`;
 return <>{format==='pdf'?<>
   <Suspense fallback={<p role="status" className="lf-message">{l('Ouverture de l’aperçu…','Opening the preview…')}</p>}>
    <LecteurPdfLivre url={urlApercuPdf} cleMemoire={`seneve:livre-pdf:apercu:v1:${userId}:${langue}`} cleAnnotations={cleCarnet(userId,langue)} en={en} pageDemandee={pageDemandee&&pageDemandee>0?Math.floor(pageDemandee):undefined}/>
   </Suspense>
   <SommairePdf en={en} autorise={false}/>
  </>:<Suspense fallback={<p role="status" className="lf-message">{l('Ouverture de l’aperçu audio…','Opening the audio preview…')}</p>}><LecteurAudioLivre langue={langue} userId={userId} preview/></Suspense>}
  <section className="bl-card lf-reserve" aria-label={l('Suite du livre','The rest of the book')}>
   <div className="lf-titre"><I nom="lock" taille={24}/><h2>{l('Réservé aux acheteurs','For buyers only')}</h2></div>
   <p>{format==='audio'?l('Les rubriques d’ouverture et le chapitre 1 complet sont gratuits. Pour écouter la suite, achète le livre avec la même adresse e-mail que ton compte SÉNEVÉ.','The opening sections and the full first chapter are free. To listen to the rest, buy the book with the same email address as your SÉNEVÉ account.'):l('L’aperçu ci-dessus est gratuit. Pour lire le livre complet, achète-le avec la même adresse e-mail que ton compte SÉNEVÉ.','The preview above is free. To read the full book, buy it with the same email address as your SÉNEVÉ account.')}</p>
   {autre&&<p className="lf-autre"><Link to={`/livre/${format}${en?'':'?lang=en'}`}>{en?'You bought the French edition: open it →':'Tu as acheté l’édition anglaise : l’ouvrir →'}</Link></p>}
   <div className="lf-actions"><Link className="bl-principal" to={`/offres${suffixe}`}>{l('Voir les offres','View the offers')}<I nom="east" taille={20}/></Link><Link to={`/acces${suffixe}`}>{l('Déjà acheté ? Consulter mes accès','Already bought? View my access')}</Link></div>
  </section>
 </>;
}
