import {useEffect,useRef,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {createPortal} from 'react-dom';
import {cheminPiste,lienApercuAudio,lienLivre,pistesAudio,PISTES_APERCU_AUDIO,type LangueLivre} from '@/lib/livre-fichiers';
import {compteCopies,lireEditionLocale,ouvrirCopieLocale} from '@/lib/livre-hors-ligne';
import {BOOK,LIVRE,ordonnerAudio} from '@/lib/livre';
import {IconeBibliotheque as I} from './IconeBibliotheque';

const VITESSES=[0.75,1,1.25,1.5,1.75,2] as const;
type Signet={piste:string;temps:number;note:string};
function chrono(s:number){const n=Math.max(0,Math.floor(Number.isFinite(s)?s:0));return `${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`;}
function lireSignets(cle:string):Signet[]{try{const v=JSON.parse(localStorage.getItem(cle)??'[]');return Array.isArray(v)?v.filter(x=>typeof x?.piste==='string'&&Number.isFinite(x.temps)&&typeof x.note==='string'):[];}catch{return [];}}
/** Livre audio par pistes (décision du 04/11/2026) : piste en cours et position retenues sur l'appareil,
 * Un seul élément audio pour toute la file, y compris les passages de piste en arrière-plan. */
export function LecteurAudioLivre({langue,userId,permanent=false,preview=false,cible,demande,fermer}:{langue:LangueLivre;userId:string;permanent?:boolean;preview?:boolean;cible?:HTMLDivElement|null;demande?:string|null;fermer?:()=>void}){
 const en=langue==='en',l=(fr:string,english:string)=>en?english:fr;
 const [params]=useSearchParams(),pisteDemandee=permanent?demande:params.get('piste');
 const cle=preview?`seneve:livre-audio:apercu:v1:${userId}:${langue}`:`seneve:livre-audio:v1:${userId}:${langue}`;
 const [memoire]=useState(()=>{try{const m=JSON.parse(localStorage.getItem(cle)??'null');const valide=typeof m?.piste==='string'&&/^\d{2}\.mp3$/.test(m.piste)&&(!preview||(PISTES_APERCU_AUDIO as readonly string[]).includes(m.piste));return {piste:valide?m.piste as string:null,temps:valide&&Number.isFinite(m?.temps)?Math.max(0,m.temps):0,lecture:valide&&m?.lecture===true,vitesse:VITESSES.includes(m?.vitesse)?m.vitesse as number:1};}catch{return {piste:null,temps:0,lecture:false,vitesse:1};}});
 const [pistes,setPistes]=useState<string[]|null>(null),[erreur,setErreur]=useState(false);
 const [courante,setCourante]=useState<string|null>(memoire.piste),[url,setUrl]=useState<string|null>(null),[vitesse,setVitesse]=useState(memoire.vitesse);
 const audio=useRef<HTMLAudioElement>(null),reprise=useRef(memoire.temps),lecture=useRef(memoire.lecture);
 const active=useRef(courante),sourcePiste=useRef<string|null>(null),catalogue=useRef<string[]>([]),requete=useRef(0),pisteEnPreparation=useRef<string|null>(null),finPisteRef=useRef(false),vitesseRef=useRef(memoire.vitesse);
 const cache=useRef(new Map<string,{url:string;expire:number;liberer?:()=>void}>()),attentes=useRef(new Map<string,Promise<string>>());
 const versionLiens=useRef(0),copieAudio=useRef(false),liberations=useRef<(()=>void)[]>([]);
 const [preparation,setPreparation]=useState(false);
 useEffect(()=>()=>{requete.current++;pisteEnPreparation.current=null;for(const v of cache.current.values())v.liberer?.();for(const f of liberations.current)f();},[]);
 // Les liens sont préparés pendant la piste en cours, sans télécharger les MP3 en entier.
 function lireLien(p:string){if(preview)return lienApercuAudio(langue,p);const v=cache.current.get(p);return v&&v.expire>Date.now()+60000&&(!(navigator.onLine===false||copieAudio.current)||v.url.startsWith('blob:'))?v.url:null;}
 function obtenirLien(p:string):Promise<string>{const connu=lireLien(p);if(connu)return Promise.resolve(connu);const attente=attentes.current.get(p);if(attente)return attente;
  const debut=Date.now(),version=versionLiens.current;const demande=(async()=>{if(compteCopies()===userId){const locale=await ouvrirCopieLocale(userId,'audio',langue,cheminPiste(langue,p));if(locale){if(version!==versionLiens.current||!audio.current){locale.liberer();throw Error('lecture_annulee');}cache.current.set(p,{url:locale.url,expire:Infinity,liberer:locale.liberer});return locale.url;}}
   if(navigator.onLine===false)throw Error('copie_absente');const url=await lienLivre(cheminPiste(langue,p),10800);if(version!==versionLiens.current)throw Error('lecture_annulee');cache.current.set(p,{url,expire:debut+10800000});return url;})().finally(()=>{if(attentes.current.get(p)===demande)attentes.current.delete(p);});attentes.current.set(p,demande);return demande;
 }
 function preparerSuite(p:string){const liste=catalogue.current,rang=liste.indexOf(p),garder=new Set(liste.slice(rang,rang+3));for(const [nom,v] of cache.current)if(v.liberer&&!garder.has(nom)){v.liberer();cache.current.delete(nom);}for(const suivante of liste.slice(rang+1,rang+3))void obtenirLien(suivante).catch(()=>undefined);}
 function demarrer(a:HTMLAudioElement){const p=sourcePiste.current,numero=requete.current;void a.play().catch(e=>{if(numero===requete.current&&a===audio.current&&active.current===p&&e?.name!=='AbortError')setMessage(l('Appuie sur Lecture pour continuer.','Press Play to continue.'));});}
 function charger(p:string){const a=audio.current;if(!a)return;const numero=++requete.current;pisteEnPreparation.current=p;setPreparation(true);setMessage('');
  const appliquer=(u:string)=>{if(numero!==requete.current||active.current!==p||audio.current!==a)return;
   sourcePiste.current=p;pisteEnPreparation.current=null;setUrl(u);setPreparation(false);
   // Important sur iPhone : changer src, charger et jouer sur le même élément, dès l'événement ended.
   a.src=u;a.load();a.playbackRate=vitesseRef.current;for(const f of liberations.current)f();liberations.current=[];
   if(lecture.current){lecture.current=false;demarrer(a);}preparerSuite(p);
  };
  const connu=lireLien(p);if(connu)appliquer(connu);else void obtenirLien(p).then(appliquer,()=>{if(numero===requete.current){pisteEnPreparation.current=null;setPreparation(false);setMessage(l('La piste suivante ne se charge pas. Vérifie la connexion puis appuie sur Lecture.','The next track could not load. Check your connection, then press Play.'));}});
 }
 const [temps,setTemps]=useState(0),[duree,setDuree]=useState(0),[joue,setJoue]=useState(false);
 const [sommaire,setSommaire]=useState(true),[notes,setNotes]=useState(false);
 const [signets,setSignets]=useState<Signet[]>(()=>lireSignets(cle+':signets')),[note,setNote]=useState('');
 const [minuteur,setMinuteur]=useState(0),[finPiste,setFinPiste]=useState(false),[message,setMessage]=useState('');
 const [durees,setDurees]=useState<Record<string,number>>({});
 useEffect(()=>{setSignets(lireSignets(cle+':signets'));},[cle]);
 useEffect(()=>{if(!minuteur)return;const t=window.setTimeout(()=>{audio.current?.pause();lecture.current=false;setMinuteur(0);},Math.max(0,minuteur-Date.now()));return()=>window.clearTimeout(t);},[minuteur]);
 useEffect(()=>{const sauver=()=>retenir();window.addEventListener('pagehide',sauver);return()=>window.removeEventListener('pagehide',sauver);},[cle]);
 function saut(delta:number){const a=audio.current;if(a&&Number.isFinite(a.duration)){a.currentTime=Math.max(0,Math.min(a.duration,a.currentTime+delta));setTemps(a.currentTime);retenir();}}
 function basculer(){const a=audio.current;if(!a)return;if(a.paused){setMessage('');if(active.current&&(sourcePiste.current!==active.current||a.error)){lecture.current=true;charger(active.current);}else demarrer(a);}else{lecture.current=false;a.pause();}}
 function sauverSignets(s:Signet[]){setSignets(s);try{localStorage.setItem(cle+':signets',JSON.stringify(s));}catch{setMessage(l('Impossible de conserver les notes sur cet appareil.','Unable to save notes on this device.'));}}
 function ajouterSignet(){if(!courante||!audio.current)return;sauverSignets([...signets,{piste:courante,temps:audio.current.currentTime,note:note.trim()}]);setNote('');setNotes(true);}
 function ouvrirSignet(s:Signet){if(!pistes?.includes(s.piste))return;if(s.piste===courante&&audio.current){audio.current.currentTime=Math.min(s.temps,audio.current.duration||s.temps);setTemps(audio.current.currentTime);retenir();}else choisir(s.piste,true,s.temps);}
 useEffect(()=>{if(!('mediaSession' in navigator)||!courante||!url)return;const m=navigator.mediaSession;const livre=en?BOOK:LIVRE;
 if(typeof MediaMetadata!=='undefined')m.metadata=new MediaMetadata({title:livre.titre,artist:livre.auteur,artwork:[{src:new URL(import.meta.env.BASE_URL+'illustrations/couverture-livre-'+langue+'-v1-683.webp',location.origin).href,type:'image/webp'}]});
 const actions:[MediaSessionAction,MediaSessionActionHandler][]=[['play',()=>{if(audio.current?.paused)basculer();}],['pause',()=>{lecture.current=false;audio.current?.pause();}],['seekbackward',()=>saut(-30)],['seekforward',()=>saut(30)]];
 for(const [a,h] of actions){try{m.setActionHandler(a,h);}catch{}}
 return()=>{for(const [a] of actions){try{m.setActionHandler(a,null);}catch{}}m.metadata=null;};
 },[!!url,langue]);
 useEffect(()=>{let actif=true;
  const appliquer=(p:string[])=>{if(!actif)return;catalogue.current=p;setPistes(p);
   const demandee=pisteDemandee&&p.includes(pisteDemandee)?pisteDemandee:null;
   const cible=demandee??(active.current&&p.includes(active.current)?active.current:p[0]??null);
   if(cible!==active.current){reprise.current=0;lecture.current=audio.current?!audio.current.paused:lecture.current;active.current=cible;setCourante(cible);}
  };
  if(preview)appliquer([...PISTES_APERCU_AUDIO]);else void (async()=>{const locale=compteCopies()===userId?await lireEditionLocale(userId,'audio',langue):null;if(locale){copieAudio.current=true;return locale.chemins.map(p=>p.split('/').at(-1)!);}if(navigator.onLine===false)throw Error('copie_absente');return pistesAudio(langue);})().then(fichiers=>appliquer(ordonnerAudio(fichiers,f=>Number(f.slice(0,2)))),()=>{if(actif)setErreur(true);});
  return()=>{actif=false;};
 },[langue,pisteDemandee,preview]);
 useEffect(()=>{if(courante&&pistes&&active.current===courante&&sourcePiste.current!==courante&&pisteEnPreparation.current!==courante)charger(courante);},[courante,pistes]);
 useEffect(()=>{if(audio.current)audio.current.playbackRate=vitesse;},[vitesse,url]);
 useEffect(()=>{if(preview)return;const suivre=(event:Event)=>{const d=(event as CustomEvent).detail;if(d?.compte!==userId||d.format!=='audio'||d.langue!==langue)return;
  const a=audio.current,p=active.current;if(!a||!p)return;retenir();reprise.current=a.currentTime;lecture.current=!a.paused;copieAudio.current=true;versionLiens.current++;for(const v of cache.current.values())if(v.liberer)liberations.current.push(v.liberer);cache.current.clear();attentes.current.clear();charger(p);
 };window.addEventListener('seneve:livre-copie',suivre);return()=>window.removeEventListener('seneve:livre-copie',suivre);},[preview,userId,langue]);
 function retenir(){const a=audio.current;if(!a||!sourcePiste.current)return;try{localStorage.setItem(cle,JSON.stringify({piste:sourcePiste.current,temps:Math.floor(reprise.current>0?reprise.current:a.currentTime),lecture:!a.paused&&!a.ended,vitesse:a.playbackRate}));}catch{/* position non retenue */}}
 function choisir(p:string,jouer:boolean,position=0){if(!catalogue.current.includes(p))return;if(p===active.current){if(jouer&&audio.current)demarrer(audio.current);return;}
  retenir();audio.current?.pause();active.current=p;reprise.current=position;lecture.current=jouer;setTemps(0);setDuree(0);setJoue(false);setCourante(p);charger(p);
 }
 function terminer(){retenir();setJoue(false);const liste=catalogue.current,rang=liste.indexOf(active.current??''),suivante=liste[rang+1];if(finPisteRef.current){finPisteRef.current=false;setFinPiste(false);lecture.current=false;return;}if(suivante)choisir(suivante,true);}

 if(erreur)return <p role="alert" className="la-erreur">{l('Le livre audio ne peut pas s’ouvrir pour le moment. Vérifie ta connexion puis réessaie.','The audiobook cannot open right now. Check your connection and try again.')}</p>;
 if(!pistes)return <p role="status" className="la-chargement">{l('Chargement du livre audio…','Loading the audiobook…')}</p>;
 if(!pistes.length)return <p role="status" className="la-chargement">{l('Les enregistrements arrivent bientôt dans l’application.','The recordings will be available in the app soon.')}</p>;
 const rang=courante?pistes.indexOf(courante):-1;
 const titre=(p:string)=>{
  const rang=Number(p.slice(0,2));
  if(rang===1)return l('Note de l’auteur · p. 1','Author’s Note · p. 1');
  if(rang===2)return l('Préface · p. 2','Preface · p. 2');
  if(rang===3)return l('Introduction — Le problème que ce livre veut résoudre · p. 4','Introduction — The problem this book seeks to solve · p. 4');
  if(rang===4)return l('Prologue — L’homme qui mendiait des miracles · p. 6','Prologue — The Man Who Begged for Miracles · p. 6');
  if(rang>=5&&rang<=11){const chapitre=(en?BOOK:LIVRE).chapitres[rang-5];return chapitre?l(`Chapitre ${rang-4} — ${chapitre.titre} · p. ${chapitre.page}`,`Chapter ${rang-4} — ${chapitre.titre} · p. ${chapitre.page}`):l(`Chapitre ${rang-4}`,`Chapter ${rang-4}`);}
  if(rang===12)return l('Conclusion générale · p. 149','General conclusion · p. 139');
  if(rang===13)return l('Engagement solennel de consécration · p. 155','Solemn covenant of consecration · p. 145');
  if(rang===14)return l('Mot de l’auteur · p. 176','A word from the author · p. 164');
  return l(`Piste ${rang}`,`Track ${rang}`);
 };
 const totalConnu=pistes.every(p=>Number.isFinite(durees[p])&&(durees[p]??0)>0);
 const restant=totalConnu?Math.max(0,pistes.slice(rang).reduce((s,p)=>s+(durees[p]??0),0)-temps):null;
 const lecteur=<section className="la-lecteur la-premium" aria-label={preview?l('Extrait audio gratuit','Free audio preview'):l('Écouter le livre','Listen to the book')}>
  <div className="la-en-cours">
   {preview&&<p className="bl-label la-apercu-label">{l('Audio gratuit · ouverture et chapitre 1 complet','Free audio · opening and full chapter 1')}</p>}
   <p className="la-titre"><I nom="headphones" taille={20}/>{courante?titre(courante):''}<span>{rang+1}/{pistes.length}</span></p>
   {(!url||preparation)&&<p role="status" className="la-chargement">{l('Préparation de la piste…','Preparing the track…')}</p>}
   <input className="la-progression" type="range" min={0} max={duree||1} step={1} value={Math.min(temps,duree||1)} disabled={!duree} aria-label={l('Position de lecture','Playback position')} onChange={e=>{if(audio.current){audio.current.currentTime=Number(e.target.value);setTemps(audio.current.currentTime);retenir();}}}/>
   <div className="la-temps"><span>{chrono(temps)}</span><span>{restant===null?l('Temps restant de la piste','Track time remaining'):(preview?l('Extrait : ','Preview: '):l('Livre : ','Book: '))+chrono(restant/vitesse)}</span><span>−{chrono(Math.max(0,duree-temps)/vitesse)}</span></div>
   <div className="la-commandes">
    <button type="button" disabled={rang<=0} onClick={()=>choisir(pistes[rang-1]!,true)} aria-label={l('Piste précédente','Previous track')}><I nom="arrow_back" taille={20}/></button>
    <button type="button" disabled={!url||preparation} onClick={()=>saut(-30)} aria-label={l('Reculer de 30 secondes','Back 30 seconds')}>↶30</button>
    <button type="button" className="la-play" disabled={!courante||preparation} onClick={basculer} aria-label={joue?l('Pause','Pause'):l('Lecture','Play')}>{joue?'Ⅱ':'▶'}</button>
    <button type="button" disabled={!url||preparation} onClick={()=>saut(30)} aria-label={l('Avancer de 30 secondes','Forward 30 seconds')}>30↷</button>
    <button type="button" disabled={rang>=pistes.length-1} onClick={()=>choisir(pistes[rang+1]!,true)} aria-label={l('Piste suivante','Next track')}><I nom="east" taille={20}/></button>
   </div>
   <div className="la-outils">
    <label>{l('Vitesse','Speed')}<select value={vitesse} onChange={e=>{vitesseRef.current=Number(e.target.value);setVitesse(vitesseRef.current);}}>{VITESSES.map(v=><option key={v} value={v}>{v}×</option>)}</select></label>
    <label>{l('Minuteur','Sleep timer')}<select value={finPiste?'end':minuteur?'active':'off'} onChange={e=>{const v=e.target.value;finPisteRef.current=v==='end';setFinPiste(v==='end');setMinuteur(Number(v)>0?Date.now()+Number(v)*60000:0);}}><option value="off">{l('Désactivé','Off')}</option>{minuteur>0&&<option value="active" disabled>{l('Actif','Active')}</option>}{[5,15,30,45,60].map(m=><option key={m} value={m}>{m} min</option>)}<option value="end">{l('Fin de piste','End of track')}</option></select></label>
    <button type="button" onClick={()=>setNotes(v=>!v)} aria-expanded={notes}>{l('Notes et signets','Notes & bookmarks')}</button>
   </div>
   {message&&<p role="status">{message}</p>}
   {notes&&<div className="la-notes"><label>{l('Note à la position actuelle','Note at current position')}<textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={1000}/></label><button type="button" disabled={!url||preparation} onClick={ajouterSignet}>{l('Ajouter un signet','Add bookmark')}</button>
   <ul>{signets.map((s,i)=><li key={i}><button type="button" onClick={()=>ouvrirSignet(s)}>{s.piste.slice(0,2)} · {chrono(s.temps)}{s.note?' — '+s.note:''}</button><button type="button" onClick={()=>sauverSignets(signets.filter((_,j)=>j!==i))} aria-label={l('Supprimer le signet','Delete bookmark')}>×</button></li>)}</ul></div>}
  </div>
  <button type="button" className="la-sommaire" aria-expanded={sommaire} onClick={()=>setSommaire(v=>!v)}>{l('Sommaire','Chapters')} · {pistes.length} {sommaire?'▴':'▾'}</button>
  {sommaire&&<ol className="la-pistes">{pistes.map((p,i)=><li key={p}><button type="button" aria-current={p===courante?'true':undefined} onClick={()=>choisir(p,true)}><span className="la-numero">{String(i+1).padStart(2,'0')}</span>{titre(p)}<I nom={p===courante?'headphones':'chevron_right'} taille={18}/></button></li>)}</ol>}
  {preview&&<div className="la-apercu-verrouille"><p>{l('La suite du livre audio est réservée aux acheteurs.','The rest of the audiobook is for buyers.')}</p><ol>{(en?BOOK:LIVRE).chapitres.slice(1).map((c,i)=><li key={i}><I nom="lock" taille={18}/><span>{l(`Chapitre ${i+2} — ${c.titre}`,`Chapter ${i+2} — ${c.titre}`)}</span></li>)}</ol></div>}
 </section>;
 const mini=<aside className="la-mini" aria-label={l('Mini-lecteur du livre audio','Audiobook mini player')}>
  <div className="la-mini-contenu">
   <Link className="la-mini-lien" to={'/livre/audio'+(en?'?lang=en':'')} aria-label={l('Ouvrir le lecteur audio','Open audiobook player')}>
    <img src={import.meta.env.BASE_URL+'illustrations/couverture-livre-'+langue+'-v1-200.webp'} alt="" width={40} height={56}/>
    <span><strong>{(en?BOOK:LIVRE).titre}</strong><small role={message?'status':undefined}>{message||((courante?titre(courante):'')+' · '+chrono(temps))}</small></span>
   </Link>
   <button type="button" disabled={!url||preparation} onClick={()=>saut(-30)} aria-label={l('Reculer de 30 secondes','Back 30 seconds')}>↶30</button>
   <button type="button" disabled={!courante||preparation} onClick={basculer} aria-label={joue?l('Pause','Pause'):l('Lecture','Play')}>{joue?'Ⅱ':'▶'}</button>
   <button type="button" onClick={()=>{retenir();audio.current?.pause();fermer?.();}} aria-label={l('Fermer le mini-lecteur','Close mini player')}>×</button>
  </div>
  <progress aria-label={l('Progression de la piste','Track progress')} value={Math.min(temps,duree||1)} max={duree||1}/>
 </aside>;
 return <><div hidden><audio ref={audio} controlsList="nodownload" preload="auto"
     onLoadedMetadata={e=>{const a=e.currentTarget;a.playbackRate=vitesse;const d=Number.isFinite(a.duration)?a.duration:0;setDuree(d);if(sourcePiste.current&&d>0){const p=sourcePiste.current;setDurees(v=>({...v,[p]:d}));}if(reprise.current>0&&reprise.current<d)a.currentTime=reprise.current;setTemps(a.currentTime);reprise.current=0;}}
     onPlay={e=>{setJoue(!e.currentTarget.paused);setMessage('');retenir();}} onPause={e=>{if(e.currentTarget.paused)setJoue(false);retenir();}} onTimeUpdate={e=>{setTemps(e.currentTarget.currentTime);retenir();if(Math.floor(e.currentTarget.currentTime)%30===0&&active.current)preparerSuite(active.current);}}
     onError={()=>setMessage(l('La piste ne se charge pas. Vérifie la connexion et recharge la page.','Unable to load the track. Check the connection and reload.'))}
     onEnded={terminer}/></div>{permanent?(cible?createPortal(lecteur,cible):mini):lecteur}</>;
}
