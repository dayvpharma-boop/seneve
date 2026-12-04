import {useRef,useState,type FormEvent} from 'react';
import {Link,useInRouterContext} from 'react-router-dom';
import {inscrireHabitudesGratuit,type DemandeInscription,type PlanningInscription,type ResultatInscription} from '@/lib/habitudes-inscription-api';
import {creneauxRespectentFrequence} from '@/lib/habitudes-creneaux';
import {SemaineAvantInscription} from '@/components/SemaineAvantInscription';
import {invaliderEnMemoire} from '@/lib/memoire-pages';
import './HorairesHabitudes.css';
import {IconeHD} from './IconeHabitudes';
import {ENGAGEMENTS,ETAPES} from '@/lib/habitudes-engagements';
import {reglerRythmeDime} from '@/lib/habitudes-horaires-api';
import type {RythmeDime} from '@/lib/habitudes-planning';
import {ChoixRythmeDime} from './ChoixRythmeDime';
import {creneauxDepuisJours,heuresDifferentes,heuresParJour} from '@/lib/habitudes-heures-jour';
import {activerRappelsDepuisInscription,rappelsHabitudesActifs,type ResultatRappelsInscription} from '@/lib/habitudes-rappels';

// Le parent doit fournir le catalogue autorisé par le serveur, jamais une offre de démonstration.
// La clé inclut le compte pour ne pas réutiliser un formulaire après un changement de session.
export type ConfigurationInscriptionHabitudes={compteId:string;programmeId:string;version:number;langue:string;offreId:string;fuseau:string;planning:PlanningInscription};
export function InscriptionHabitudes({configuration}:{configuration:ConfigurationInscriptionHabitudes}){
 const c=configuration;
 return <FormulaireInscription key={JSON.stringify([c.compteId,c.programmeId,c.version,c.langue,c.offreId,c.fuseau,c.planning])} configuration={c}/>;
}
function FormulaireInscription({configuration:c}:{configuration:ConfigurationInscriptionHabitudes}){
 const avecRouteur=useInRouterContext();
 const en=c.langue==='en',l=(fr:string,english:string)=>en?english:fr;
 const [planning,setPlanning]=useState(()=>c.planning.map(h=>({...h,creneaux:h.creneaux.map(s=>({...s,jours_iso:[...s.jours_iso]}))})));
 // Demande de Dr Justin (03/11/2026) : lire les engagements, puis les accepter, avant de pouvoir s'inscrire.
 const [engagementsLus,setEngagementsLus]=useState(false),[engagementsAcceptes,setEngagementsAcceptes]=useState(false);
 const [accord,setAccord]=useState(false),[occupe,setOccupe]=useState(false),[attente,setAttente]=useState(false),[erreur,setErreur]=useState(''),[resultat,setResultat]=useState<ResultatInscription|null>(null),[refus,setRefus]=useState(false);
 // Dîme (décision du 03/11/2026) : commerçant chaque semaine, salarié une fois par mois.
 const [rythmeDime,setRythmeDime]=useState<RythmeDime>({rythme:'semaine'}),[dimeARegler,setDimeARegler]=useState(false);
 // Demande de Dr Justin (04/11/2026) : dès l'inscription, une heure différente selon le jour (comme dans les réglages).
 const [parJour,setParJour]=useState<Record<string,boolean>>(()=>Object.fromEntries(c.planning.map(h=>[h.habit_key,heuresDifferentes(h.creneaux)])));
 // Demande de Dr Justin (06/11/2026) : choisir ses rappels dès l'inscription (allumés au départ, toutes les habitudes cochées).
 const avecRappels=rappelsHabitudesActifs();
 const [rappels,setRappels]=useState(true),[sansRappel,setSansRappel]=useState<string[]>([]),[rappelsResultat,setRappelsResultat]=useState<ResultatRappelsInscription|null>(null);
 const verrou=useRef(false),demande=useRef<DemandeInscription|null>(null);
 const jours=en?['Mon','Tue','Wed','Thu','Fri','Sat','Sun']:['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'];
 const frequence=(i:number)=>c.planning[i]!.creneaux.reduce((n,s)=>n+s.jours_iso.length,0);
 function modifier(i:number,creneaux:PlanningInscription[number]['creneaux']){setAccord(false);setErreur('');setPlanning(p=>p.map((h,n)=>n===i?{...h,creneaux}:h));}
 function basculerParJour(i:number,h:PlanningInscription[number],actif:boolean){
  const heures=heuresParJour(h.creneaux),premiere=[...heures.values()].find(Boolean)??'';
  setParJour(p=>({...p,[h.habit_key]:actif}));
  modifier(i,creneauxDepuisJours(actif?heures:new Map([...heures.keys()].map(j=>[j,premiere])),actif));
 }
 async function soumettre(e:FormEvent){
  e.preventDefault();if(verrou.current||resultat||refus||!accord||!engagementsAcceptes)return;
  if(!demande.current){
   if(!planning.length||planning.some((h,i)=>!creneauxRespectentFrequence(h.habit_key,h.creneaux,frequence(i)))){setErreur(l('Vérifie les jours et les heures : conserve la fréquence proposée pour chaque habitude.','Check days and times: keep the suggested frequency for each habit.'));return;}
   demande.current={p_programme_id:c.programmeId,p_version:c.version,p_langue:c.langue,p_offre_id:c.offreId,p_confirmation:true,p_horaires:planning.map(h=>({habit_key:h.habit_key,creneaux:h.creneaux.map(s=>({...s,jours_iso:[...s.jours_iso]}))}))};
  }
  verrou.current=true;setOccupe(true);setAttente(true);setErreur('');
  // Demander l’autorisation au moment du geste, sans bloquer l’inscription derrière les notifications.
  const veutRappels=avecRappels&&rappels;
  let permission:Promise<NotificationPermission|undefined>=Promise.resolve(undefined);
  if(veutRappels)try{if('Notification'in window&&Notification.permission==='default')permission=Promise.resolve(Notification.requestPermission()).catch(()=>undefined);}catch{/* rappels facultatifs */}
  try{
   const r=await inscrireHabitudesGratuit(demande.current);
   if('enrollment_id'in r&&r.etat==='actif'){
    invaliderEnMemoire('espace',c.compteId);
    invaliderEnMemoire('progres',c.compteId);
   }
   setResultat(r);
   if(veutRappels&&'enrollment_id'in r&&r.etat==='actif')void permission.then(()=>activerRappelsDepuisInscription(sansRappel)).then(setRappelsResultat,()=>setRappelsResultat('erreur'));
   if('enrollment_id'in r&&r.cree&&rythmeDime.rythme==='mois')void reglerRythmeDime(rythmeDime).catch(()=>setDimeARegler(true));
  }
  catch(e){const code=e&&typeof e==='object'&&'code'in e?String(e.code):'';
   if(code==='42501'||code==='22023'){setRefus(true);setErreur(l('L’inscription a été refusée. Recharge la page pour vérifier ton compte et la disponibilité du parcours.','Enrollment was declined. Reload the page to check your account and journey availability.'));}
   else setErreur(l('Inscription non confirmée. Réessaie pour vérifier le résultat de la même demande.','Enrollment is not confirmed. Retry to verify the result of the same request.'));
  }finally{verrou.current=false;setOccupe(false);}
 }
 const accesConfirme=!!resultat&&'enrollment_id'in resultat&&resultat.etat==='actif'&&(resultat.cree||Date.parse(resultat.fin_exclue)>Date.now());
 const suite=`/${accesConfirme?'habitudes/aujourdhui':'acces'}?lang=${en?'en':'fr'}`;
 const libelleSuite=accesConfirme?l('Ouvrir ma journée','Open my day'):l('Consulter mes accès','View my access');
 const priere=(k:string)=>k.startsWith('priere_');
 const ville=c.fuseau.split('/').pop()!.replaceAll('_',' ');
 const joursLongs=en?['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']:['Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche'];
 const sousTitre:Record<string,[string,string]>={priere_matin:['Temps réservé','Set-apart time'],priere_midi:['Pause sanctifiée','Midday pause'],priere_soir:['Repose en Dieu','Rest in God']};
 const culte=(k:string)=>k.startsWith('culte_');
 const resume=(h:PlanningInscription[number])=>h.creneaux.map(s=>s.heure_locale||'--:--').join(' · ');
 const carteHabitude=(h:PlanningInscription[number],i:number)=>{const fort=priere(h.habit_key);
  return <details key={h.habit_key} className={`group w-full bg-hd-surface-container-lowest rounded-xl ${fort?'shadow-[0_2px_8px_rgba(117,91,0,0.06)] relative overflow-hidden':'shadow-[0_1px_4px_rgba(29,28,19,0.03)]'}`}>
   <summary className={`relative list-none [&::-webkit-details-marker]:hidden cursor-pointer p-3 flex items-center justify-between gap-3 min-h-[56px] ${fort?'pl-4.5':''}`}>
    {fort&&<span aria-hidden="true" className="absolute left-0 top-0 bottom-0 w-1 bg-hd-secondary rounded-l-xl"/>}
    <span className="flex items-center gap-3 min-w-0">
     <span className={`px-2.5 py-1.5 rounded-lg ${fort?'bg-hd-surface-container text-hd-secondary':'bg-hd-surface-container-low text-hd-on-surface'} font-hd-label-md text-hd-label-md tracking-wide flex items-center gap-1.5 shrink-0`}><span className={fort?'font-semibold':''}>{culte(h.habit_key)?h.creneaux.map(s=>s.jours_iso.map(j=>jours[j-1]).join(', ')).join(' · '):resume(h)}</span><IconeHD nom="edit" className={`text-[14px] ${fort?'text-hd-secondary':'text-hd-outline'}`}/></span>
     <span className="flex flex-col min-w-0"><span className={`font-hd-label-lg text-hd-label-lg text-hd-on-surface truncate ${fort?'font-medium':''}`}>{h.libelle}</span>{culte(h.habit_key)?<span className="font-hd-label-sm text-hd-label-sm text-hd-on-surface-variant">{resume(h)}</span>:sousTitre[h.habit_key]&&<span className="font-hd-label-sm text-[10px] text-hd-secondary tracking-wider uppercase">{l(...sousTitre[h.habit_key]!)}</span>}</span>
    </span>
    <IconeHD nom="chevron_right" className="text-[20px] text-hd-outline transition-transform group-open:rotate-90"/>
   </summary>
   <div className="px-3 pb-3 flex flex-col gap-2.5">
    {h.habit_key==='dime'&&<ChoixRythmeDime langue={c.langue} valeur={rythmeDime} onChange={v=>{setAccord(false);setRythmeDime(v);}}/>}
    <p className="font-hd-body-sm text-hd-body-sm text-hd-on-surface-variant">{h.habit_key==='dime'&&rythmeDime.rythme==='mois'?l(`Une fois par mois, le ${rythmeDime.jour_mois}.`,`Once a month, on day ${rythmeDime.jour_mois}.`):h.habit_key==='dime'?l('Choisis un ou plusieurs jours par semaine.','Choose one or more days per week.'):l(`Rendez-vous par semaine : ${frequence(i)}.`,`Weekly appointments: ${frequence(i)}.`)}</p>
    {!culte(h.habit_key)&&!(h.habit_key==='dime'&&rythmeDime.rythme==='mois')&&<label className="flex items-center gap-2.5 min-h-[44px] font-hd-label-md text-hd-label-md text-hd-on-surface cursor-pointer"><input type="checkbox" className="w-5 h-5 shrink-0 accent-current text-hd-secondary" checked={!!parJour[h.habit_key]} onChange={e=>basculerParJour(i,h,e.target.checked)}/>{l('Une heure différente selon le jour','A different time for each day')}</label>}
    {parJour[h.habit_key]&&!culte(h.habit_key)&&!(h.habit_key==='dime'&&rythmeDime.rythme==='mois')?(()=>{const heures=heuresParJour(h.creneaux),premiere=[...heures.values()].find(Boolean)??'';const changer=(m:Map<number,string>)=>modifier(i,creneauxDepuisJours(m,true));
     return <fieldset className="border border-hd-outline-variant/60 rounded-xl p-3 flex flex-col gap-2.5 min-w-0"><legend className="px-1 font-hd-label-sm text-hd-label-sm text-hd-secondary uppercase tracking-wider">{l(`${h.libelle} — jours et heures`,`${h.libelle} — days and times`)}</legend>
      <div className="flex flex-wrap gap-1.5">{jours.map((j,n)=><label key={j} className="relative cursor-pointer"><input type="checkbox" className="peer sr-only" checked={heures.has(n+1)} onChange={e=>{const m=new Map(heures);if(e.target.checked)m.set(n+1,premiere);else m.delete(n+1);changer(m);}}/><span className="flex items-center justify-center min-w-[44px] min-h-[40px] px-2 rounded-lg border border-hd-outline-variant/60 bg-hd-surface-container-lowest text-hd-on-surface-variant font-hd-label-md text-hd-label-md peer-checked:bg-hd-secondary-container/40 peer-checked:border-hd-secondary peer-checked:text-hd-secondary peer-focus-visible:outline-2 peer-focus-visible:outline-hd-secondary">{j}</span></label>)}</div>
      {[...heures].map(([j,heure])=><label key={j} className="flex items-center justify-between gap-3 font-hd-label-md text-hd-label-md text-hd-on-surface">{joursLongs[j-1]}<input type="time" required aria-label={l(`${h.libelle} — ${joursLongs[j-1]}`,`${h.libelle} — ${joursLongs[j-1]}`)} value={heure} onChange={e=>{const m=new Map(heures);m.set(j,e.target.value);changer(m);}} className="min-h-[44px] w-[8.5rem] rounded-lg bg-hd-surface-container-low px-3 text-hd-on-surface font-hd-label-lg text-hd-label-lg font-semibold tracking-wide tabular-nums border border-hd-outline-variant/60 focus:outline-2 focus:outline-hd-secondary"/></label>)}
     </fieldset>;})():<>
    {h.creneaux.map((s,k)=><fieldset className="border border-hd-outline-variant/60 rounded-xl p-3 flex flex-col gap-2.5 min-w-0" key={s.creneau_id}><legend className="px-1 font-hd-label-sm text-hd-label-sm text-hd-secondary uppercase tracking-wider">{l(`${h.libelle} — créneau ${k+1}`,`${h.libelle} — slot ${k+1}`)}</legend>
     <label className="flex flex-col gap-1.5 font-hd-label-md text-hd-label-md text-hd-on-surface-variant">{h.libelle} — {s.jours_iso.map(j=>jours[j-1]).join(', ')}<input type="time" required value={s.heure_locale} onChange={e=>modifier(i,h.creneaux.map((t,m)=>m===k?{...t,heure_locale:e.target.value}:t))} className="min-h-[44px] w-full rounded-lg bg-hd-surface-container-low px-3 text-hd-on-surface font-hd-label-lg text-hd-label-lg font-semibold tracking-wide border border-hd-outline-variant/60 focus:outline-2 focus:outline-hd-secondary"/></label>
     {!(h.habit_key==='dime'&&rythmeDime.rythme==='mois')&&<div className="flex flex-wrap gap-1.5">{jours.map((j,n)=><label key={j} className="relative cursor-pointer"><input type="checkbox" className="peer sr-only" checked={s.jours_iso.includes(n+1)} onChange={e=>modifier(i,h.creneaux.map((t,m)=>m===k?{...t,jours_iso:e.target.checked?[...t.jours_iso,n+1].sort((a,b)=>a-b):t.jours_iso.filter(v=>v!==n+1)}:t))}/><span className="flex items-center justify-center min-w-[44px] min-h-[40px] px-2 rounded-lg border border-hd-outline-variant/60 bg-hd-surface-container-lowest text-hd-on-surface-variant font-hd-label-md text-hd-label-md peer-checked:bg-hd-secondary-container/40 peer-checked:border-hd-secondary peer-checked:text-hd-secondary peer-focus-visible:outline-2 peer-focus-visible:outline-hd-secondary">{j}</span></label>)}</div>}
     {h.creneaux.length>1&&<button type="button" className="self-start min-h-[44px] px-3 rounded-lg bg-hd-surface-container text-hd-on-surface font-hd-label-md text-hd-label-md" onClick={()=>modifier(i,h.creneaux.filter((_,n)=>n!==k))}>{l(`Retirer le créneau ${k+1}`,`Remove slot ${k+1}`)}</button>}
    </fieldset>)}
    {h.creneaux.length<Math.min(7,frequence(i))&&<button type="button" className="self-start min-h-[44px] px-3 rounded-lg bg-hd-surface-container-low text-hd-secondary font-hd-label-md text-hd-label-md flex items-center gap-1.5" onClick={()=>modifier(i,[...h.creneaux,{creneau_id:'c_'+crypto.randomUUID().replaceAll('-','').slice(0,16),heure_locale:'',jours_iso:[]}])}><IconeHD nom="schedule" className="text-[16px]"/>{l('Ajouter un créneau','Add a time slot')}</button>}
    </>}
   </div>
  </details>;};
 const bouton='w-full min-h-[52px] bg-hd-secondary hover:bg-hd-on-secondary-fixed-variant text-hd-on-secondary font-hd-label-lg text-hd-label-lg font-medium rounded-xl flex items-center justify-center gap-2 transition-colors disabled:opacity-55';
 return <section className="hd-inscription-stitch flex flex-col w-full">
  <div className="flex flex-col mb-5">
   <div className="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-full bg-hd-surface-container-high text-hd-secondary mb-2"><IconeHD nom="schedule" className="text-[14px]"/><span className="font-hd-label-sm text-hd-label-sm uppercase tracking-wider">{l('Rythme quotidien','Daily rhythm')}</span></div>
   <h2 className="font-hd-headline-md text-hd-headline-md text-hd-on-surface tracking-tight mb-1.5">{l('Tes horaires','Your schedule')}</h2>
   <div className="flex items-start gap-1.5 text-hd-on-surface-variant font-hd-body-sm text-hd-body-sm"><IconeHD nom="public" className="text-[16px] text-hd-outline mt-0.5"/><span>{l(`Proposés par défaut, modifiables à tout moment. Fuseau : ${ville}.`,`Suggested by default, editable at any time. Time zone: ${ville}.`)}</span></div>
  </div>
  <div className="p-3.5 mb-3 rounded-xl bg-hd-surface-container-low flex items-start gap-3"><IconeHD nom="spa" className="text-hd-secondary text-[20px] mt-0.5 shrink-0"/><p className="font-hd-body-md text-hd-body-md text-hd-on-surface-variant italic leading-relaxed">{l('Un cadre pour organiser ta journée. Adapte-le à ta santé, à ton travail et à tes disponibilités.','A framework to organise your day. Adapt it to your health, work and availability.')}</p></div>
  <div className="p-3.5 mb-4 rounded-xl bg-hd-secondary-container/25 flex items-start gap-3"><IconeHD nom="info" className="text-hd-secondary text-[20px] mt-0.5 shrink-0"/><div className="flex flex-col gap-2">
   <p className="font-hd-body-sm text-hd-body-sm text-hd-on-surface font-medium">{l('Les 30 jours gratuits n’incluent pas de coach IA. Il est prévu dans les mois d’abonnement payants, selon les conditions de l’offre.','The 30 free days do not include an AI coach. It is planned for paid subscription months, under the offer’s terms.')}</p>
   <p className="font-hd-body-sm text-hd-body-sm text-hd-on-surface-variant">{l('Les 30 jours commencent dès la confirmation de ton inscription par le serveur. Cet accès gratuit est accordé une seule fois par participant. Aucun paiement automatique ne suit cette période.','The 30 days begin when the server confirms your enrollment. This free access is granted once per participant. No automatic payment follows this period.')}</p>
  </div></div>
  {resultat?<div role="status" className="bg-hd-surface-container-lowest rounded-2xl p-hd-space-md shadow-[0_2px_10px_rgba(29,28,19,0.04)] flex flex-col gap-hd-space-sm">{'motif'in resultat?<p className="font-hd-body-md text-hd-body-md">{l('Ton accès gratuit a déjà été utilisé. Consulte tes accès pour retrouver ton parcours.','Your free access has already been used. Check your access page to find your journey.')}</p>:<>
   <div className="flex items-center gap-2"><span className="w-8 h-8 rounded-full bg-hd-secondary-container/40 text-hd-secondary flex items-center justify-center"><IconeHD nom="check_circle" className="text-[20px]"/></span><p className="font-hd-headline-sm text-hd-headline-sm text-hd-on-surface">{resultat.cree?l('Inscription confirmée. Tes horaires ont été enregistrés.','Enrollment confirmed. Your schedule has been saved.'):l('Une inscription existe déjà. Ses dates et ses horaires ont été conservés.','An enrollment already exists. Its dates and schedule have been preserved.')}</p></div>
   <p className="font-hd-body-sm text-hd-body-sm text-hd-on-surface-variant">{l('Fin de la période gratuite :','Free period ends:')} <time dateTime={resultat.fin_exclue}>{new Intl.DateTimeFormat(en?'en-GB':'fr-FR',{timeZone:c.fuseau,dateStyle:'long',timeStyle:'short'}).format(new Date(resultat.fin_exclue))}</time> ({c.fuseau}).</p>
   <p className="font-hd-body-sm text-hd-body-sm text-hd-on-surface-variant">{accesConfirme?l('Tes 30 jours gratuits sont activés. Ta journée est prête.','Your 30 free days are active. Your day is ready.'):l('Consulte tes accès pour vérifier l’état actuel du parcours.','Check your access page for the current journey status.')}</p>
   {rappelsResultat&&<p className="hd-rappels-inscription-resultat" data-etat={rappelsResultat}><IconeHD nom={rappelsResultat==='actifs'?'notifications_active':'notifications_off'} className="text-[18px] shrink-0"/><span>{rappelsResultat==='actifs'?l('Tes rappels sont activés. Tu peux les régler à tout moment dans Mes réglages.','Your reminders are on. You can adjust them anytime in My settings.'):rappelsResultat==='refus'?l('Les notifications sont bloquées sur ce téléphone. Tu pourras activer tes rappels plus tard dans Mes réglages.','Notifications are blocked on this phone. You can turn on your reminders later in My settings.'):rappelsResultat==='iphone'?l('Sur iPhone, ajoute SÉNEVÉ à l’écran d’accueil, puis active tes rappels dans Mes réglages.','On iPhone, add SÉNEVÉ to your Home Screen, then turn on your reminders in My settings.'):l('Tes rappels n’ont pas pu être activés maintenant. Active-les dans Mes réglages.','Your reminders could not be turned on now. Turn them on in My settings.')}</span></p>}
   {dimeARegler&&<p role="alert" className="font-hd-body-sm text-hd-body-sm text-hd-on-surface">{l('Le rythme mensuel de ta dîme n’a pas pu être enregistré : choisis-le à nouveau dans tes horaires. En attendant, elle revient chaque semaine.','Your monthly tithe rhythm could not be saved: choose it again in your schedule. Until then, it comes every week.')}</p>}
  </>}{avecRouteur?<Link className={bouton} to={suite}>{libelleSuite}<IconeHD nom="arrow_forward" className="text-[20px]"/></Link>:<a className={bouton} href={import.meta.env.BASE_URL+suite.slice(1)}>{libelleSuite}<IconeHD nom="arrow_forward" className="text-[20px]"/></a>}</div>:<form onSubmit={e=>void soumettre(e)} className="flex flex-col">
   <fieldset disabled={occupe||attente||refus} className="min-w-0 border-0 p-0 m-0 flex flex-col disabled:opacity-70"><legend className="mb-2 font-hd-label-sm text-hd-label-sm text-hd-on-surface-variant uppercase tracking-wider">{l('Mes horaires','My schedule')} ({c.fuseau})</legend>
    <div className="flex flex-col gap-2.5 mb-5">{planning.map((h,i)=>culte(h.habit_key)?null:carteHabitude(h,i))}</div>
    {planning.some(h=>culte(h.habit_key))&&<details className="group bg-hd-surface-container-lowest rounded-2xl shadow-[0_2px_10px_rgba(29,28,19,0.04)] mb-5">
     <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer p-4 flex flex-col gap-3">
      <span className="flex items-center justify-between gap-2"><span className="flex items-center gap-2.5"><span className="w-7 h-7 rounded-full bg-hd-secondary-container/40 text-hd-secondary flex items-center justify-center"><IconeHD nom="church" className="text-[18px]"/></span><span className="font-hd-headline-sm text-hd-headline-sm text-hd-on-surface">{l('Mes cultes','My worship services')}</span></span><span className="inline-flex items-center gap-1 font-hd-label-sm text-hd-label-sm text-hd-secondary"><IconeHD nom="edit" className="text-[14px]"/>{l('Modifier','Edit')}</span></span>
      <span className="grid grid-cols-3 gap-2">{planning.filter(h=>culte(h.habit_key)).flatMap(h=>h.creneaux.flatMap(s=>s.jours_iso.map(j=>({j,h:s.heure_locale,k:h.habit_key+s.creneau_id+j})))).sort((a,b)=>a.j-b.j).map(t=><span key={t.k} className="flex flex-col items-center justify-center gap-0.5 py-2.5 rounded-xl bg-hd-surface-container-low"><span className="font-hd-label-sm text-hd-label-sm uppercase tracking-wider text-hd-on-surface-variant">{joursLongs[t.j-1]}</span><span className="font-hd-label-lg text-hd-label-lg text-hd-on-surface font-semibold">{t.h||'--:--'}</span></span>)}</span>
      <span className="flex items-center justify-center gap-1.5 font-hd-body-sm text-hd-body-sm text-hd-on-surface-variant italic"><IconeHD nom="menu_book" className="text-[16px] text-hd-secondary"/>{l('Selon les horaires de ton église.','Following your church’s times.')}</span>
     </summary>
     <div className="px-3 pb-3 flex flex-col gap-2.5">{planning.map((h,i)=>culte(h.habit_key)?carteHabitude(h,i):null)}</div>
    </details>}
    {avecRappels?<section className="hd-rappels-inscription" aria-labelledby="hd-rappels-inscription-titre">
     <div className="hd-rappels-inscription-tete"><span className="hd-rappels-inscription-icone" aria-hidden="true"><IconeHD nom="notifications_active" className="text-[20px]"/></span><span className="flex flex-col"><span id="hd-rappels-inscription-titre" className="hd-rappels-inscription-titre">{l('Mes rappels','My reminders')}</span><span className="hd-rappels-inscription-badge">{l('Recommandé','Recommended')}</span></span></div>
     <p className="hd-rappels-inscription-texte">{l('Un petit rappel au bon moment t’aide à tenir tes habitudes jour après jour. Ce n’est pas une obligation : tu peux les arrêter quand tu veux dans tes réglages.','A small reminder at the right time helps you keep your habits day after day. It is not an obligation: you can stop them whenever you like in your settings.')}</p>
     <label className="hd-rappels-inscription-interrupteur"><span>{l('Recevoir les rappels de mes habitudes','Get reminders for my habits')}</span><input type="checkbox" role="switch" checked={rappels} onChange={e=>setRappels(e.target.checked)}/></label>
     {rappels&&<details className="hd-rappels-inscription-choix"><summary><span>{l('Habitudes rappelées','Habits reminded')}</span><span className="hd-rappels-inscription-compte">{sansRappel.length?l(`${planning.length-sansRappel.length} sur ${planning.length}`,`${planning.length-sansRappel.length} of ${planning.length}`):l(`Toutes (${planning.length})`,`All (${planning.length})`)}<IconeHD nom="expand_more" className="text-[20px]"/></span></summary><fieldset className="hd-rappels-inscription-liste"><legend className="sr-only">{l('Habitudes rappelées','Habits reminded')}</legend>
      <ul>{planning.map(h=><li key={h.habit_key}><label><input type="checkbox" checked={!sansRappel.includes(h.habit_key)} onChange={e=>setSansRappel(x=>e.target.checked?x.filter(k=>k!==h.habit_key):[...x,h.habit_key])}/><span>{h.libelle}</span></label></li>)}</ul>
     </fieldset></details>}
     {rappels&&<p className="hd-rappels-inscription-note">{l('Au moment de confirmer, ton téléphone te demandera l’autorisation d’afficher les notifications.','When you confirm, your phone will ask permission to show notifications.')}</p>}
    </section>:<p className="font-hd-body-sm text-hd-body-sm text-hd-on-surface-variant flex items-start gap-1.5 mb-4"><IconeHD nom="notifications_off" className="text-[16px] text-hd-outline mt-0.5"/>{l('Adapte les jours et les heures à ton rythme. Ces horaires n’activent aucun rappel.','Adjust days and times to your rhythm. These times do not enable reminders.')}</p>}
    <div className="mb-4"><SemaineAvantInscription planning={planning} frequences={Object.fromEntries(c.planning.map((h,i)=>[h.habit_key,frequence(i)]))} fuseau={c.fuseau} langue={c.langue}/></div>
    <details className="hd-volet group bg-hd-surface-container-lowest rounded-2xl shadow-[0_2px_10px_rgba(29,28,19,0.04)] mb-3" onToggle={e=>{if(e.currentTarget.open)setEngagementsLus(true);}}>
     <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer p-4 min-h-[44px] flex items-center justify-between gap-2"><span className="flex items-center gap-2.5"><span className="w-7 h-7 rounded-full bg-hd-secondary-container/40 text-hd-secondary flex items-center justify-center"><IconeHD nom="spa" className="text-[18px]"/></span><span className="font-hd-headline-sm text-hd-headline-sm text-hd-on-surface">{l('Lire mes engagements','Read my commitments')}</span></span><IconeHD nom="expand_more" className="hd-volet-chevron text-[22px] text-hd-secondary"/></summary>
     <div className="px-4 pb-4 flex flex-col gap-3">
      <p className="font-hd-body-sm text-hd-body-sm text-hd-on-surface-variant">{l('Des repères posés devant Dieu pour garder le cœur libre et la conscience paisible. En t’inscrivant, tu t’engages à les respecter.','Markers set before God to keep a free heart and a peaceful conscience. By enrolling, you commit to keeping them.')}</p>
      <ul className="flex flex-col gap-2">{ENGAGEMENTS.map(x=><li key={x.icone} className="bg-hd-surface-container-low rounded-xl p-3 flex items-start gap-3"><IconeHD nom={x.icone} className="text-[18px] text-hd-secondary mt-0.5 shrink-0"/><span className="flex flex-col"><span className="font-hd-label-lg text-hd-label-lg text-hd-on-surface">{(en?x.en:x.fr)[0]}</span><span className="font-hd-body-sm text-hd-body-sm text-hd-on-surface-variant">{(en?x.en:x.fr)[1]}</span></span></li>)}</ul>
      <p className="font-hd-label-md text-hd-label-md text-hd-on-surface">{l('Si je manque à un engagement','If I fall short of a commitment')}</p>
      <ol className="flex flex-col gap-2 pl-1">{ETAPES.map((x,i)=><li key={x.icone} className="flex items-start gap-2.5"><span className="w-6 h-6 rounded-full bg-hd-surface-container-high flex items-center justify-center text-hd-secondary shrink-0 text-xs font-hd-label-sm">{i+1}</span><span className="font-hd-body-sm text-hd-body-sm text-hd-on-surface-variant"><span className="text-hd-on-surface font-medium">{(en?x.en:x.fr)[0]}</span> · {(en?x.en:x.fr)[1]}</span></li>)}</ol>
     </div>
    </details>
    <label className={`flex items-start gap-3 p-3.5 mb-3 rounded-xl bg-hd-secondary-container/30 min-h-[44px] ${engagementsLus?'cursor-pointer':'opacity-70'}`}><input type="checkbox" className="mt-0.5 w-5 h-5 accent-hd-secondary shrink-0" disabled={!engagementsLus} checked={engagementsAcceptes} onChange={e=>setEngagementsAcceptes(e.target.checked)}/><span className="flex flex-col gap-0.5"><span className="font-hd-body-sm text-hd-body-sm text-hd-on-surface">{l('J’ai lu mes engagements et je m’engage à les respecter.','I have read my commitments and I commit to keeping them.')}</span>{!engagementsLus&&<span className="font-hd-body-sm text-hd-body-sm text-hd-on-surface-variant">{l('Ouvre d’abord « Lire mes engagements ».','First open “Read my commitments”.')}</span>}</span></label>
    <label className="flex items-start gap-3 p-3.5 rounded-xl bg-hd-secondary-container/30 cursor-pointer min-h-[44px]"><input type="checkbox" className="mt-0.5 w-5 h-5 accent-hd-secondary shrink-0" checked={accord} onChange={e=>setAccord(e.target.checked)}/><span className="font-hd-body-sm text-hd-body-sm text-hd-on-surface">{l('Je confirme mon inscription aux 30 jours gratuits à partir de maintenant.','I confirm my enrollment in the 30 free days starting now.')}</span></label>
   </fieldset>
   {erreur&&<p role="alert" className="mt-3 font-hd-body-sm text-hd-body-sm text-hd-error">{erreur}</p>}
   <div className="sticky bottom-0 -mx-hd-margin px-hd-margin pt-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] mt-4 bg-gradient-to-t from-hd-surface via-hd-surface/95 to-transparent">
    <button type="submit" className={bouton} disabled={!accord||!engagementsAcceptes||occupe||refus}>{occupe?l('Vérification…','Checking…'):attente?l('Vérifier mon inscription','Verify my enrollment'):l('Commencer mes 30 jours gratuits','Start my 30 free days')}<IconeHD nom="arrow_forward" className="text-[20px]"/></button>
   </div>
  </form>}
 </section>;
}
