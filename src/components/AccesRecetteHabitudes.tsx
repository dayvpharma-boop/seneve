import {useEffect,useRef,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {ActivitesJourRecette} from './ActivitesJourRecette';
import {PlanningJourHabitudes} from './PlanningJourHabitudes';
import {calendrierHabitudes} from '@/lib/habitudes-calendrier';
import {supabase} from '@/lib/supabase';
import {chargerCatalogueAcces,etatDroit,type CatalogueAcces,type DroitAcces,type PeriodeGratuiteHabitudes} from '@/lib/offres-acces';
import {CadreHabitudes} from './CadreHabitudes';
import {IconeHD} from './IconeHabitudes';
import {estProgrammeHdReel,PROGRAMME_HD_RECETTE} from '@/lib/habitudes-programmes';
import {useEnLigne} from '@/lib/hors-ligne';
import {IconeJournee} from './IconeJournee';
import {copiesJourHdValides} from '@/lib/habitudes-copie-jour';
import {entreesFile,envoyerFile,type TransportFile} from '@/lib/file-actions';
import {compteMemorise,garderEnMemoire,lireEnMemoire,memoireFraiche} from '@/lib/memoire-pages';

const cleApercu=(langue:string)=>'habitudes-apercu:'+langue;
function lireApercu(langue:string){
 const compte=compteMemorise();
 const e=compte?lireEnMemoire<boolean>(cleApercu(langue),compte):null;
 return !!e&&memoireFraiche(e.le);
}
const moisSeneve=(d?:DroitAcces)=>/^ABONNEMENT_(SENEVE|PLUS|ACCOMP)_MOIS_(FR|EN)$/.test(d?.offre_id??'');
const controleMoisPayes=(p:PeriodeGratuiteHabitudes,d:DroitAcces|undefined,maintenant:number)=>
 (p.mois??1)>1&&moisSeneve(d)&&(d?.etat==='actif'||d?.etat==='expire')
 &&Date.parse(p.fin_exclue)-Date.parse(p.debut)===720*3600000
 &&Date.parse(p.debut)<=maintenant&&maintenant<Date.parse(p.fin_exclue);

/** Lecture des droits existants seulement : aucune création ou reprise de période.
 * `reel` : écran du site réel, pour les programmes publiés en français et en anglais (sinon : essai technique de la recette). */
export function AccesRecetteHabitudes({reel=false}:{reel?:boolean}={}){
 const [q]=useSearchParams(),en=q.get('lang')==='en',langue=en?'en':'fr';
 const l=(fr:string,english:string)=>en?english:fr;
 const m=(testFr:string,testEn:string,reelFr:string,reelEn:string)=>reel?l(reelFr,reelEn):l(testFr,testEn);
 const [data,setData]=useState<CatalogueAcces|null>(null),[erreur,setErreur]=useState(false),[tour,setTour]=useState(0);
 const [apercu,setApercu]=useState(()=>reel&&lireApercu(langue));
 const [droitsPayes,setDroitsPayes]=useState<{source:CatalogueAcces;jour:number;valides:Record<string,boolean>}|null>(null);
 const [maintenant,setMaintenant]=useState(Date.now);
 const sequence=useRef(0);
 const enLigne=useEnLigne();
 // Compte de la session (lu sur l'appareil, aussi sans réseau) : copies et file d'actions sont rangées par compte.
 const [userId,setUserId]=useState<string|null>(null);
 const compteCourant=useRef<string|null>(null);
 useEffect(()=>{let vivant=true;void Promise.resolve(supabase.auth.getSession?.()).then(r=>{if(vivant){const id=r?.data?.session?.user?.id??null;compteCourant.current=id;setUserId(id);if(!id)setApercu(false);}}).catch(()=>undefined);return()=>{vivant=false;};},[tour]);
 // Retour du réseau : les habitudes notées sans réseau partent d'abord (même identifiant), puis l'écran est relu.
 useEffect(()=>{if(!reel||!enLigne||!userId||!entreesFile(userId).some(e=>e.statut!=='refuse'))return;void envoyerFile(userId,supabase as unknown as TransportFile).finally(()=>setTour(t=>t+1));},[reel,enLigne,userId]);
 useEffect(()=>{
  const actualiser=()=>setMaintenant(Date.now());
  const auRetour=()=>{actualiser();setTour(t=>t+1);};
  const t=window.setInterval(actualiser,60000);
  window.addEventListener('focus',auRetour);
  return()=>{window.clearInterval(t);window.removeEventListener('focus',auRetour);};
 },[]);
 useEffect(()=>{
  const auth=supabase.auth.onAuthStateChange((evenement,session)=>{
   if(evenement==='INITIAL_SESSION'||evenement==='TOKEN_REFRESHED')return;
   const suivant=session?.user.id??null;
   if(evenement==='SIGNED_IN'&&suivant&&suivant===compteCourant.current)return;
   compteCourant.current=suivant;setApercu(false);sequence.current++;setData(null);setErreur(false);setTour(t=>t+1);
  });
  return()=>{sequence.current++;auth.data.subscription.unsubscribe();};
 },[]);
 useEffect(()=>{const n=++sequence.current;setErreur(false);
  void chargerCatalogueAcces(langue).then(d=>{if(n===sequence.current){setData(d);if(reel&&d.compteSession)garderEnMemoire(cleApercu(langue),d.compteSession,true);}}).catch(()=>{if(n===sequence.current){setData(null);setErreur(true);}});
  return()=>{sequence.current++;};
 },[langue,tour,reel]);
 useEffect(()=>{
  if(!reel||!data?.connecte)return;
  let courant=true;
  const actifs=new Set((data.periodesGratuitesHabitudes??[])
   .filter(p=>controleMoisPayes(p,data.droits.find(d=>d.entitlement_id===p.entitlement_id),maintenant)
    &&data.inscriptions.some(e=>e.enrollment_id===p.enrollment_id&&e.etat==='active'&&estProgrammeHdReel(e.programme_id)))
   .map(p=>p.enrollment_id));
  if(actifs.size)void Promise.all([...actifs].map(async id=>{
   try{const r=await supabase.rpc('hd_droit_a',{p_enrollment_id:id,p_instant:new Date(maintenant).toISOString()});return [id,!r.error&&r.data===true] as const;}
   catch{return [id,false] as const;}
  })).then(valides=>{if(courant)setDroitsPayes({source:data,jour:maintenant,valides:Object.fromEntries(valides)});});
  return()=>{courant=false;};
 },[data,maintenant,reel]);
 useEffect(()=>{document.title=m('Mes accès de test','My test access','Habitudes & Défis','Habits & Challenges')+' — SÉNEVÉ';document.documentElement.lang=langue;},[langue]);
 const inscriptions=data?.inscriptions.filter(e=>(reel?estProgrammeHdReel(e.programme_id):e.programme_id===PROGRAMME_HD_RECETTE))??[];
 const carte='bg-hd-surface-container-lowest rounded-2xl p-hd-space-md shadow-[0_2px_10px_rgba(29,28,19,0.04)] flex flex-col gap-hd-space-sm';
 const bouton='min-h-[48px] w-full bg-hd-secondary text-hd-on-secondary font-hd-label-lg text-hd-label-lg font-medium rounded-xl flex items-center justify-center gap-2';
 return <CadreHabitudes cloche={reel} titre={l('Aujourd’hui','Today')} langue={langue} actif="aujourdhui" liens={{aujourdhui:reel?`/habitudes/aujourdhui?lang=${langue}`:`/acces?lang=${langue}`}}>
 <h1 className="sr-only">{m('Mes accès de test','My test access','Habitudes & Défis','Habits & Challenges')}</h1>
 {erreur&&reel&&!enLigne&&userId&&copiesJourHdValides(userId,maintenant).length?<div className="flex flex-col">{copiesJourHdValides(userId,maintenant).map(c=><ActivitesJourRecette key={`${c.enrollmentId}:${c.dateLocale}`} enrollmentId={c.enrollmentId} participantId={c.participantId} dateLocale={c.dateLocale} langue={langue} fuseau={c.fuseau} finExclue={c.finExclue} copie={c}/>)}</div>
 :erreur&&reel&&!enLigne?<section className="px-hd-margin py-hd-space-md flex flex-col gap-hd-space-lg" aria-labelledby="hd-hors-ligne-titre">
  {/* Maquette Stitch n° 5 (28/10/2026) : les habitudes ne sont pas gardées sur l’appareil. */}
  <div className="bg-hd-surface-container-lowest rounded-2xl p-hd-space-lg shadow-[0_2px_10px_rgba(29,28,19,0.04)] flex flex-col items-center text-center">
   <span className="w-16 h-16 rounded-full bg-hd-surface-container-low flex items-center justify-center text-hd-secondary mb-hd-space-md" aria-hidden="true"><IconeJournee nom="wifi_off" taille={30}/></span>
   <h2 id="hd-hors-ligne-titre" className="font-hd-headline-sm text-hd-headline-sm text-hd-on-surface mb-hd-space-sm">{l('Tes habitudes du jour demandent une connexion','Your habits for today need a connection')}</h2>
   <p role="status" className="font-hd-body-md text-hd-body-md text-hd-tertiary mb-hd-space-lg max-w-[290px]">{l('Pour protéger tes données, les habitudes ne sont pas gardées sur cet appareil. Tu pourras noter ce que tu as fait dès que le réseau reviendra.','To protect your data, habits are not kept on this device. You can record what you did as soon as the network is back.')}</p>
   <button className={bouton} onClick={()=>setTour(t=>t+1)}><IconeHD nom="refresh" className="text-[20px]"/>{l('Réessayer','Try again')}</button>
  </div>
  <nav className="bg-hd-surface-container-low rounded-2xl p-hd-space-md flex flex-col gap-hd-space-sm" aria-labelledby="hd-en-attendant">
   <h3 id="hd-en-attendant" className="font-hd-label-lg text-hd-label-lg text-hd-on-surface font-semibold px-hd-space-xs">{l('En attendant','Meanwhile')}</h3>
   <Link className="min-h-[48px] bg-hd-surface-container-lowest/80 rounded-xl p-hd-space-md flex items-center justify-between gap-hd-space-sm text-hd-on-surface" to={en?'/bible?lang=en':'/bible'}><span className="flex items-center gap-hd-space-md"><IconeHD nom="menu_book" className="text-hd-secondary text-[24px]"/><span className="font-hd-body-md text-hd-body-md">{l('Lire la Bible','Read the Bible')}</span></span><IconeHD nom="chevron_right" className="text-hd-outline-variant text-[20px]"/></Link>
   <Link className="min-h-[48px] bg-hd-surface-container-lowest/80 rounded-xl p-hd-space-md flex items-center justify-between gap-hd-space-sm text-hd-on-surface" to="/espace"><span className="flex items-center gap-hd-space-md"><IconeHD nom="wb_sunny" className="text-hd-secondary text-[24px]"/><span className="font-hd-body-md text-hd-body-md">{l('Relire ma journée','Reread my day')}</span></span><IconeHD nom="chevron_right" className="text-hd-outline-variant text-[20px]"/></Link>
  </nav>
 </section>
 :erreur?<section className="px-hd-margin py-hd-space-md"><div className={carte}><p role="alert" className="font-hd-body-md text-hd-body-md">{l('Tes accès ne peuvent pas être vérifiés pour le moment.','Your access cannot be verified right now.')}</p><button className={bouton} onClick={()=>setTour(t=>t+1)}><IconeHD nom="refresh" className="text-[20px]"/>{l('Réessayer','Try again')}</button></div></section>
 :!data?(apercu?<section className="px-hd-margin pt-hd-space-md"><div className={carte}><h2 className="font-hd-headline-sm">{l('Habitudes & Défis','Habits & Challenges')}</h2><p role="status" className="font-hd-label-md text-hd-on-surface-variant">{l('Actualisation…','Updating…')}</p></div></section>:<p role="status" className="px-hd-margin py-hd-space-md font-hd-body-md text-hd-body-md text-hd-on-surface-variant">{l('Vérification de ton accès…','Checking your access…')}</p>)
 :!data.connecte?<section className="px-hd-margin py-hd-space-md"><div className={carte}><p className="font-hd-body-md text-hd-body-md">{m('Connecte-toi pour consulter ton accès de test.','Sign in to view your test access.','Connecte-toi pour retrouver ton parcours.','Sign in to view your journey.')}</p><Link className={bouton} to={`/connexion?mode=signin&suite=habitudes&lang=${langue}`}>{l('Se connecter','Sign in')}</Link></div></section>:<>
 {inscriptions.length===0&&<p className="px-hd-margin py-hd-space-md font-hd-body-md text-hd-body-md">{m('Aucune inscription à cet essai n’est enregistrée pour ton compte.','No enrollment in this test is recorded for your account.','Aucune inscription à Habitudes & Défis n’est enregistrée pour ton compte.','No Habits & Challenges enrollment is recorded for your account.')}</p>}
 {inscriptions.map(e=>{
  const periodes=data.periodesGratuitesHabitudes?.filter(x=>x.enrollment_id===e.enrollment_id)??[];
  // Site réel : le dernier mois payé déjà commencé (mois 2 à 6, abonnement Continuité) prime sur le mois gratuit.
  const payant=reel?periodes.filter(x=>(x.mois??1)>1&&Date.parse(x.debut)<=maintenant).sort((a,b)=>Date.parse(b.debut)-Date.parse(a.debut))[0]:undefined;
  const p=payant??periodes.find(x=>(x.mois??1)===1&&x.entitlement_id===e.entitlement_id);
  const mois=payant?.mois??1;
  const d=p?data.droits.find(d=>d.entitlement_id===p.entitlement_id):undefined;
  let fin:string|null=null;
  const coherent=p&&d&&Date.parse(p.fin_exclue)-Date.parse(p.debut)===720*3600000&&(
   d.offre_id.startsWith('ABONNEMENT_')
    ?Date.parse(p.debut)>=Date.parse(d.debut)&&d.fin!==null&&(moisSeneve(d)||Date.parse(p.debut)<Date.parse(d.fin))
    :p.debut===d.debut&&p.fin_exclue===d.fin);
  try{if(coherent&&data.fuseauHabitudes)fin=new Intl.DateTimeFormat(en?'en-GB':'fr-FR',{timeZone:data.fuseauHabitudes,dateStyle:'long',timeStyle:'short'}).format(new Date(p.fin_exclue));}catch{/* Ne pas annoncer de date trompeuse. */}
  let dateLocale:string|null=null;
  try{if(data.fuseauHabitudes)dateLocale=calendrierHabitudes('2000-01-01',1,data.fuseauHabitudes,new Date(maintenant)).date_locale;}catch{/* Planning fermé si le fuseau est invalide. */}
  let etat=coherent&&fin&&d?etatDroit(d,maintenant):'attente';
  if(reel&&coherent&&fin&&p&&d&&moisSeneve(d)){
   if(d.etat==='revoque'||d.etat==='annule')etat='ferme';
   else if(Date.parse(p.fin_exclue)<=maintenant)etat='expire';
   else if(controleMoisPayes(p,d,maintenant))
    etat=droitsPayes?.source===data&&droitsPayes.jour===maintenant&&droitsPayes.valides[e.enrollment_id]?'actif':'attente';
  }
  const actif=etat==='actif'&&e.etat==='active';
  return <div key={e.enrollment_id} className="flex flex-col">
   {actif&&data.participantIdHabitudes&&dateLocale&&<div><h2 className="sr-only">{l('Ma journée','My day')}</h2><ActivitesJourRecette key={`${e.enrollment_id}:${data.participantIdHabitudes}:${dateLocale}`} enrollmentId={e.enrollment_id} participantId={data.participantIdHabitudes} compteId={data.compteSession} dateLocale={dateLocale} langue={langue} fuseau={data.fuseauHabitudes} finExclue={reel&&p?p.fin_exclue:null}/></div>}
   <section className="px-hd-margin pb-hd-space-lg flex flex-col gap-hd-space-sm" aria-label={l('Mon accès','My access')}>
    <div className="relative bg-hd-surface-container-lowest rounded-xl p-hd-space-md shadow-sm overflow-hidden flex flex-col gap-1">
     <div className="flex items-center justify-between gap-2 mb-1"><span className="font-hd-label-sm text-hd-label-sm text-hd-secondary tracking-wide uppercase">{m('Habitudes & Défis — essai technique','Habits & Challenges — technical test','Habitudes & Défis','Habits & Challenges')}</span>{actif&&<span className="font-hd-label-sm text-hd-label-sm text-hd-secondary bg-hd-secondary-container/40 px-2 py-0.5 rounded-full">{l('Actif','Active')}</span>}</div>
     <p className="font-hd-headline-sm text-hd-headline-sm text-hd-on-surface">{mois>1&&actif?l(`Ton mois ${mois} sur 6 est en cours.`,`Month ${mois} of 6 is in progress.`):mois===6&&etat==='expire'?l('Ton parcours de six mois est terminé.','Your six-month journey is complete.'):mois>1&&etat==='expire'?l(`Ton mois ${mois} est terminé. Le mois suivant nécessite un accès payant compatible.`,`Month ${mois} has ended. The next month requires eligible paid access.`):mois>1&&etat==='ferme'?l(`Ton mois ${mois} est fermé.`,`Month ${mois} is closed.`):actif?m('Tes 30 jours de test sont en cours.','Your 30 test days are in progress.','Tes 30 jours gratuits sont en cours.','Your 30 free days are in progress.'):etat==='expire'?m('Tes 30 jours de test sont terminés.','Your 30 test days have ended.','Tes 30 jours gratuits sont terminés.','Your 30 free days have ended.'):etat==='ferme'?m('Cet accès de test est fermé.','This test access is closed.','Cet accès gratuit est fermé.','This free access is closed.'):e.etat==='en_pause'?m('Ton inscription de test est en pause.','Your test enrollment is paused.','Ton parcours est en pause.','Your journey is paused.'):l('Ton accès doit être vérifié.','Your access needs verification.')}</p>
     {fin&&p&&<p className="font-hd-body-sm text-hd-body-sm text-hd-on-surface-variant flex items-start gap-1"><IconeHD nom="schedule" className="text-[16px] text-hd-secondary mt-0.5"/><span>{l('Fin de la période :','Period ends:')} <time dateTime={p.fin_exclue}>{fin}</time> ({data.fuseauHabitudes}).</span></p>}
     <p className="font-hd-body-sm text-hd-body-sm text-hd-on-surface-variant">{mois>1?(d?.offre_id==='HABITUDES_DEFIS_ADMIN_30J_FR_V1'&&d.origine==='manuel'?l('Ce mois est offert à ton compte administrateur.','This month is complimentary for your administrator account.'):l('Ce mois est inclus dans ton accès payant.','This month is included in your paid access.')):m('Cet essai ne comprend pas de coach IA et ne déclenche aucun paiement automatique.','This test does not include an AI coach and does not trigger an automatic payment.','Les 30 jours gratuits ne comprennent pas de coach IA. Aucun paiement automatique.','The 30 free days do not include the AI coach. No automatic payment.')}</p>
     <p className="font-hd-body-sm text-hd-body-sm text-hd-on-surface-variant">{actif?l('Tu peux déclarer tes habitudes quotidiennes et les cultes prévus dans ton planning personnel.','You can record your daily habits and the worship appointments in your personal schedule.'):l('Les nouvelles déclarations nécessitent un accès actif confirmé. Tu peux retrouver ton parcours depuis ton espace.','New records require confirmed active access. You can return to your journey from your space.')}</p>
     {reel&&etat==='expire'&&mois<6&&!periodes.some(x=>Date.parse(x.fin_exclue)>maintenant)&&<><p className="font-hd-body-sm text-hd-body-sm text-hd-on-surface-variant">{l('Pour continuer tes habitudes et défis, renouvelle ton accès ou choisis un abonnement. Ta progression est conservée.','To continue your habits and challenges, renew your access or choose a subscription. Your progress is saved.')}</p><Link className={bouton} to={en?'/reglages/abonnement?lang=en':'/reglages/abonnement'}>{l('Voir les abonnements','View subscriptions')}</Link><Link className="oa-link" to={en?'/acces?lang=en':'/acces'}>{l('Déjà renouvelé ? Vérifier mes accès','Already renewed? Check my access')}</Link></>}
     {!actif&&reel&&<Link className="min-h-[48px] mt-2 px-3 rounded-xl bg-hd-surface-container text-hd-secondary font-hd-label-lg text-hd-label-lg flex items-center justify-center text-center" to={`/espace?parcours=${encodeURIComponent(e.enrollment_id)}${en?'&lang=en':''}`}>{l('Retrouver mon parcours dans mon espace','View my journey in my space')}</Link>}
    </div>
    {actif&&data.participantIdHabitudes&&dateLocale&&<details className="bg-hd-surface-container-lowest rounded-xl shadow-sm"><summary className="min-h-[48px] px-hd-space-md flex items-center gap-2 font-hd-label-lg text-hd-label-lg text-hd-on-surface cursor-pointer"><IconeHD nom="calendar_month" className="text-[18px] text-hd-secondary"/>{l('Mes repères horaires','My schedule')}</summary><div className="hd-classique px-4 pb-4"><PlanningJourHabitudes key={`${e.enrollment_id}:${data.participantIdHabitudes}`} enrollmentId={e.enrollment_id} participantId={data.participantIdHabitudes} dateLocale={dateLocale} langue={langue}/></div></details>}
   </section>
  </div>;
 })}</>}
 <div className="px-hd-margin pb-hd-space-lg"><Link className="font-hd-label-md text-hd-label-md text-hd-secondary underline underline-offset-4" to={reel?`/espace${en?'?lang=en':''}`:`/habitudes/inscription?lang=${langue}`}>{m('Revenir à l’inscription de test','Back to test enrollment','Revenir à mon espace','Back to my space')}</Link></div>
 </CadreHabitudes>;
}
