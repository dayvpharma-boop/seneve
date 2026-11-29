import {useEffect,useRef,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {createPortal} from 'react-dom';
import {cheminPiste,lienApercuAudio,lienLivre,pistesAudio,PISTES_APERCU_AUDIO,type LangueLivre} from '@/lib/livre-fichiers';
import {BOOK,LIVRE,ordonnerAudio} from '@/lib/livre';
import {IconeBibliotheque as I} from './IconeBibliotheque';

const VITESSES=[0.75,1,1.25,1.5,1.75,2] as const;
type Signet={piste:string;temps:number;note:string};
function chrono(s:number){const n=Math.max(0,Math.floor(Number.isFinite(s)?s:0));return `${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`;}
function lireSignets(cle:string):Signet[]{try{const v=JSON.parse(localStorage.getItem(cle)??'[]');return Array.isArray(v)?v.filter(x=>typeof x?.piste==='string'&&Number.isFinite(x.temps)&&typeof x.note==='string'):[];}catch{return [];}}
/** Livre audio par pistes (décision du 04/11/2026) : piste en cours et position retenues sur l'appareil,
 * passage automatique à la piste suivante, vitesse réglable. Les liens temporaires durent 3 heures. */
export function LecteurAudioLivre({langue,userId,permanent=false,preview=false,cible,demande,fermer}:{langue:LangueLivre;userId:string;permanent?:boolean;preview?:boolean;cible?:HTMLDivElement|null;demande?:string|null;fermer?:()=>void}){
 const en=langue==='en',l=(fr:string,english:string)=>en?english:fr;
 const [params]=useSearchParams(),pisteDemandee=permanent?demande:params.get('piste');
 const cle=preview?`seneve:livre-audio:apercu:v1:${userId}:${langue}`:`seneve:livre-audio:v1:${userId}:${langue}`;
 const [memoire]=useState(()=>{try{const m=JSON.parse(localStorage.getItem(cle)??'null');const valide=typeof m?.piste==='string'&&/^\d{2}\.mp3$/.test(m.piste)&&(!preview||(PISTES_APERCU_AUDIO as readonly string[]).includes(m.piste));return {piste:valide?m.piste as string:null,temps:valide&&Number.isFinite(m?.temps)?Math.max(0,m.temps):0,lecture:valide&&m?.lecture===true,vitesse:VITESSES.includes(m?.vitesse)?m.vitesse as number:1};}catch{return {piste:null,temps:0,lecture:false,vitesse:1};}});
 const [pistes,setPistes]=useState<string[]|null>(null),[erreur,setErreur]=useState(false);
 const [courante,setCourante]=useState<string|null>(memoire.piste),[url,setUrl]=useState<string|null>(null),[vitesse,setVitesse]=useState(memoire.vitesse);
 const audio=useRef<HTMLAudioElement>(null),reprise=useRef(memoire.temps),lecture=useRef(memoire.lecture);
 const [temps,setTemps]=useState(0),[duree,setDuree]=useState(0),[joue,setJoue]=useState(false);
 const [sommaire,setSommaire]=useState(true),[notes,setNotes]=useState(false);
 const [signets,setSignets]=useState<Signet[]>(()=>lireSignets(cle+':signets')),[note,setNote]=useState('');
 const [minuteur,setMinuteur]=useState(0),[finPiste,setFinPiste]=useState(false),[message,setMessage]=useState('');
 const [durees,setDurees]=useState<Record<string,number>>({});
 useEffect(()=>{setSignets(lireSignets(cle+':signets'));},[cle]);
 useEffect(()=>{if(!minuteur)return;const t=window.setTimeout(()=>{audio.current?.pause();lecture.current=false;setMinuteur(0);},Math.max(0,minuteur-Date.now()));return()=>window.clearTimeout(t);},[minuteur]);
 useEffect(()=>{const sauver=()=>{const a=audio.current;if(a&&courante){try{localStorage.setItem(cle,JSON.stringify({piste:courante,temps:Math.floor(a.currentTime),lecture:!a.paused&&!a.ended,vitesse:a.playbackRate}));}catch{}}};window.addEventListener('pagehide',sauver);return()=>window.removeEventListener('pagehide',sauver);},[cle,courante]);
 function saut(delta:number){const a=audio.current;if(a&&Number.isFinite(a.duration)){a.currentTime=Math.max(0,Math.min(a.duration,a.currentTime+delta));setTemps(a.currentTime);retenir();}}
 function basculer(){const a=audio.current;if(!a)return;if(a.paused){setMessage('');void a.play().catch(()=>setMessage(l('Impossible de démarrer la lecture. Réessaie.','Unable to start playback. Try again.')));}else a.pause();}
 function sauverSignets(s:Signet[]){setSignets(s);try{localStorage.setItem(cle+':signets',JSON.stringify(s));}catch{setMessage(l('Impossible de conserver les notes sur cet appareil.','Unable to save notes on this device.'));}}
 function ajouterSignet(){if(!courante||!audio.current)return;sauverSignets([...signets,{piste:courante,temps:audio.current.currentTime,note:note.trim()}]);setNote('');setNotes(true);}
 function ouvrirSignet(s:Signet){if(!pistes?.includes(s.piste))return;if(s.piste===courante&&audio.current){audio.current.currentTime=Math.min(s.temps,audio.current.duration||s.temps);setTemps(audio.current.currentTime);retenir();}else choisir(s.piste,true,s.temps);}
 useEffect(()=>{if(!('mediaSession' in navigator)||!courante||!url)return;const m=navigator.mediaSession;const livre=en?BOOK:LIVRE;
 if(typeof MediaMetadata!=='undefined')m.metadata=new MediaMetadata({title:livre.titre,artist:livre.auteur,artwork:[{src:new URL(import.meta.env.BASE_URL+'illustrations/couverture-livre-'+langue+'-v1-683.webp',location.origin).href,type:'image/webp'}]});
 const actions:[MediaSessionAction,MediaSessionActionHandler][]=[['play',()=>{void audio.current?.play().catch(()=>undefined);}],['pause',()=>audio.current?.pause()],['seekbackward',()=>saut(-30)],['seekforward',()=>saut(30)]];
 for(const [a,h] of actions){try{m.setActionHandler(a,h);}catch{}}
 return()=>{for(const [a] of actions){try{m.setActionHandler(a,null);}catch{}}m.metadata=null;};
 },[courante,url,langue]);
 useEffect(()=>{let actif=true;if(preview){const p:string[]=[...PISTES_APERCU_AUDIO];setPistes(p);const demandee=pisteDemandee&&p.includes(pisteDemandee)?pisteDemandee:null;setCourante(c=>{if(demandee){reprise.current=0;return demandee;}return c&&p.includes(c)?c:p[0]??null;});return()=>{actif=false;};}void pistesAudio(langue).then(fichiers=>{if(!actif)return;const p=ordonnerAudio(fichiers,f=>Number(f.slice(0,2)));setPistes(p);const demandee=pisteDemandee&&/^\d{2}\.mp3$/.test(pisteDemandee)?pisteDemandee:null;setCourante(c=>{if(demandee&&p.includes(demandee)){reprise.current=0;return demandee;}return c&&p.includes(c)?c:p[0]??null;});},()=>{if(actif)setErreur(true);});return()=>{actif=false;};},[langue,pisteDemandee,preview]);
 useEffect(()=>{if(!courante)return;let actif=true;setUrl(null);const lien=preview?Promise.resolve(lienApercuAudio(langue,courante)):lienLivre(cheminPiste(langue,courante),10800);void lien.then(u=>{if(actif)setUrl(u);},()=>{if(actif)setErreur(true);});return()=>{actif=false;};},[courante,langue,preview]);
 useEffect(()=>{if(audio.current)audio.current.playbackRate=vitesse;},[vitesse,url]);
 function retenir(){const a=audio.current;if(!a||!courante)return;try{localStorage.setItem(cle,JSON.stringify({piste:courante,temps:Math.floor(a.currentTime),lecture:!a.paused&&!a.ended,vitesse:a.playbackRate}));}catch{/* position non retenue */}}
 function choisir(p:string,jouer:boolean,position=0){if(p===courante){if(jouer&&audio.current)void audio.current.play().catch(()=>undefined);return;}retenir();audio.current?.pause();reprise.current=position;lecture.current=jouer;setTemps(0);setDuree(0);setJoue(false);setUrl(null);setCourante(p);}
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
   {preview&&<p className="bl-label la-apercu-label">{l('Extrait audio gratuit · ouverture du livre','Free audio preview · book opening')}</p>}
   <p className="la-titre"><I nom="headphones" taille={20}/>{courante?titre(courante):''}<span>{rang+1}/{pistes.length}</span></p>
   {!url&&<p role="status" className="la-chargement">{l('Préparation de la piste…','Preparing the track…')}</p>}
   <input className="la-progression" type="range" min={0} max={duree||1} step={1} value={Math.min(temps,duree||1)} disabled={!duree} aria-label={l('Position de lecture','Playback position')} onChange={e=>{if(audio.current){audio.current.currentTime=Number(e.target.value);setTemps(audio.current.currentTime);retenir();}}}/>
   <div className="la-temps"><span>{chrono(temps)}</span><span>{restant===null?l('Temps restant de la piste','Track time remaining'):(preview?l('Extrait : ','Preview: '):l('Livre : ','Book: '))+chrono(restant/vitesse)}</span><span>−{chrono(Math.max(0,duree-temps)/vitesse)}</span></div>
   <div className="la-commandes">
    <button type="button" disabled={rang<=0} onClick={()=>choisir(pistes[rang-1]!,true)} aria-label={l('Piste précédente','Previous track')}><I nom="arrow_back" taille={20}/></button>
    <button type="button" disabled={!url} onClick={()=>saut(-30)} aria-label={l('Reculer de 30 secondes','Back 30 seconds')}>↶30</button>
    <button type="button" className="la-play" disabled={!url} onClick={basculer} aria-label={joue?l('Pause','Pause'):l('Lecture','Play')}>{joue?'Ⅱ':'▶'}</button>
    <button type="button" disabled={!url} onClick={()=>saut(30)} aria-label={l('Avancer de 30 secondes','Forward 30 seconds')}>30↷</button>
    <button type="button" disabled={rang>=pistes.length-1} onClick={()=>choisir(pistes[rang+1]!,true)} aria-label={l('Piste suivante','Next track')}><I nom="east" taille={20}/></button>
   </div>
   <div className="la-outils">
    <label>{l('Vitesse','Speed')}<select value={vitesse} onChange={e=>setVitesse(Number(e.target.value))}>{VITESSES.map(v=><option key={v} value={v}>{v}×</option>)}</select></label>
    <label>{l('Minuteur','Sleep timer')}<select value={finPiste?'end':minuteur?'active':'off'} onChange={e=>{const v=e.target.value;setFinPiste(v==='end');setMinuteur(Number(v)>0?Date.now()+Number(v)*60000:0);}}><option value="off">{l('Désactivé','Off')}</option>{minuteur>0&&<option value="active" disabled>{l('Actif','Active')}</option>}{[5,15,30,45,60].map(m=><option key={m} value={m}>{m} min</option>)}<option value="end">{l('Fin de piste','End of track')}</option></select></label>
    <button type="button" onClick={()=>setNotes(v=>!v)} aria-expanded={notes}>{l('Notes et signets','Notes & bookmarks')}</button>
   </div>
   {message&&<p role="status">{message}</p>}
   {notes&&<div className="la-notes"><label>{l('Note à la position actuelle','Note at current position')}<textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={1000}/></label><button type="button" disabled={!url} onClick={ajouterSignet}>{l('Ajouter un signet','Add bookmark')}</button>
   <ul>{signets.map((s,i)=><li key={i}><button type="button" onClick={()=>ouvrirSignet(s)}>{s.piste.slice(0,2)} · {chrono(s.temps)}{s.note?' — '+s.note:''}</button><button type="button" onClick={()=>sauverSignets(signets.filter((_,j)=>j!==i))} aria-label={l('Supprimer le signet','Delete bookmark')}>×</button></li>)}</ul></div>}
  </div>
  <button type="button" className="la-sommaire" aria-expanded={sommaire} onClick={()=>setSommaire(v=>!v)}>{l('Sommaire','Chapters')} · {pistes.length} {sommaire?'▴':'▾'}</button>
  {sommaire&&<ol className="la-pistes">{pistes.map((p,i)=><li key={p}><button type="button" aria-current={p===courante?'true':undefined} onClick={()=>choisir(p,true)}><span className="la-numero">{String(i+1).padStart(2,'0')}</span>{titre(p)}<I nom={p===courante?'headphones':'chevron_right'} taille={18}/></button></li>)}</ol>}
  {preview&&<div className="la-apercu-verrouille"><p>{l('La suite du livre audio est réservée aux acheteurs.','The rest of the audiobook is for buyers.')}</p><ol>{(en?BOOK:LIVRE).chapitres.map((c,i)=><li key={i}><I nom="lock" taille={18}/><span>{l(`Chapitre ${i+1} — ${c.titre}`,`Chapter ${i+1} — ${c.titre}`)}</span></li>)}</ol></div>}
 </section>;
 const mini=<aside className="la-mini" aria-label={l('Mini-lecteur du livre audio','Audiobook mini player')}>
  <div className="la-mini-contenu">
   <Link className="la-mini-lien" to={'/livre/audio'+(en?'?lang=en':'')} aria-label={l('Ouvrir le lecteur audio','Open audiobook player')}>
    <img src={import.meta.env.BASE_URL+'illustrations/couverture-livre-'+langue+'-v1-200.webp'} alt="" width={40} height={56}/>
    <span><strong>{(en?BOOK:LIVRE).titre}</strong><small>{courante?titre(courante):''} · {chrono(temps)}</small></span>
   </Link>
   <button type="button" disabled={!url} onClick={()=>saut(-30)} aria-label={l('Reculer de 30 secondes','Back 30 seconds')}>↶30</button>
   <button type="button" disabled={!url} onClick={basculer} aria-label={joue?l('Pause','Pause'):l('Lecture','Play')}>{joue?'Ⅱ':'▶'}</button>
   <button type="button" onClick={()=>{retenir();audio.current?.pause();fermer?.();}} aria-label={l('Fermer le mini-lecteur','Close mini player')}>×</button>
  </div>
  <progress aria-label={l('Progression de la piste','Track progress')} value={Math.min(temps,duree||1)} max={duree||1}/>
 </aside>;
 return <><div hidden>{url?<audio ref={audio} key={courante} controlsList="nodownload" preload="metadata" src={url}
     onLoadedMetadata={e=>{const a=e.currentTarget;a.playbackRate=vitesse;const d=Number.isFinite(a.duration)?a.duration:0;setDuree(d);if(courante&&d>0)setDurees(v=>({...v,[courante]:d}));if(reprise.current>0&&reprise.current<d)a.currentTime=reprise.current;setTemps(a.currentTime);reprise.current=0;if(lecture.current){lecture.current=false;void a.play().catch(()=>setMessage(l('Appuie sur Lecture pour continuer.','Press Play to continue.')));}}}
     onPlay={()=>{setJoue(true);setMessage('');retenir();}} onPause={()=>{setJoue(false);retenir();}} onTimeUpdate={e=>{setTemps(e.currentTarget.currentTime);retenir();}}
     onError={()=>setMessage(l('La piste ne se charge pas. Vérifie la connexion et recharge la page.','Unable to load the track. Check the connection and reload.'))}
     onEnded={()=>{retenir();setJoue(false);const suivante=pistes[rang+1];if(finPiste){setFinPiste(false);return;}if(suivante)choisir(suivante,true);}}/>
    :null}</div>{permanent?(cible?createPortal(lecteur,cible):mini):lecteur}</>;
}
