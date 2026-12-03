import {useEffect,useRef,useState} from 'react';
import {supabase} from '@/lib/supabase';
import type {Dashboard} from './PilotageAdmin';
import {lienWhatsApp,type StaffRequest} from '@/lib/admin';
import {formatDateHeure} from '@/lib/journal';
import {IconeRegistre as M} from './IconeRegistre';
import {IconeConfidentialite as C} from './IconeConfidentialite';
import {IconeAdministration as I} from './IconeAdministration';
import {IconeResultat as R} from './IconeResultat';
type Parcours=Dashboard['relances'][number];
export function FicheParticipantFidele({r,requests,communications,aide}:{r:Parcours;requests:StaffRequest[];communications:()=>void;aide:(id?:string)=>void}){
 const demandes=r.email?requests.filter(d=>d.email?.trim().toLowerCase()===r.email?.trim().toLowerCase()):[];
 return <div className="fp-fiche">
 <header className="fp-identite"><b className="fp-avatar">{r.prenom?.slice(0,2).toUpperCase()||'—'}</b><div><h2>{r.prenom||'Sans prénom'}</h2><p>Parcours en cours · J{r.jour}/{r.duree}</p><small>{r.email||'E-mail non renseigné'}</small></div></header>
 <div className="fp-actions fp-actions-haut"><button disabled title="Le service de pause n’est pas encore connecté"><M nom="pause_circle" taille={18}/>Mettre en pause</button><button disabled title="Le renvoi du lien de connexion n’est pas encore connecté"><M nom="forward_to_inbox" taille={18}/>Renvoyer l’e-mail de connexion</button>{r.whatsapp&&<a href={lienWhatsApp(r.whatsapp)} target="_blank" rel="noopener noreferrer"><M nom="chat" taille={18}/>Contacter sur WhatsApp</a>}</div>
 <section className="fp-inscription"><header><h3>Accès &amp; inscription</h3><small>Inscription : non fournie</small></header><div className="fp-infos"><div><span>E-mail lié</span><strong>{r.email||'Non renseigné'}</strong></div><div><span>Canal préféré</span><strong>Non renseigné</strong></div></div><h3>Parcours {r.programme||r.programme_id} ({r.duree} jours)</h3><div className="fp-jours">{Array.from({length:Math.min(7,r.duree)},(_,i)=>{const j=r.jour>7?Math.max(1,Math.min(r.jour-3,r.duree-6))+i:i+1;return <div className={j===r.jour?'fp-jour-actuel':''} key={j} title={j===r.jour?'Jour atteint':'Réalisation de l’action non fournie'}><span>J{j}</span>{j===r.jour?<C nom="hourglass_empty" taille={14}/>:<span>—</span>}</div>;})}</div><p className="fp-note">Jour atteint : {r.jour}/{r.duree}. Les actions de chaque jour ne sont pas fournies par ce registre.</p>
 <div className="fp-audio"><header><h4><M nom="record_voice_over" taille={18}/>Message vocal d’aide</h4><small>Non disponible</small></header><div><button disabled aria-label="Lire le message vocal" title="Aucun enregistrement audio fourni"><M nom="play_arrow" taille={18}/></button><div className="fp-onde" aria-hidden="true">{[8,16,12,22,10,18,24,14,8,20,12,16].map((h,i)=><i key={i} style={{height:h}}/>)}</div><span>— / —</span></div></div>
 </section>
 <section className="fp-parcours"><h3>Inscriptions aux parcours</h3><div><R nom="menu_book" taille={20}/><div><strong>{r.programme||r.programme_id}</strong><p>Parcours en cours · {r.duree} jours</p></div><b>En cours</b></div><h3>Progression au jour le jour</h3><p>Dernière activité déclarée : {formatDateHeure(r.derniere_activite,'fr-FR')}</p><div className="fp-progression" role="progressbar" aria-label="Jour atteint dans le parcours" aria-valuenow={r.jour} aria-valuemin={0} aria-valuemax={r.duree}><span style={{width:`${r.duree?Math.min(100,r.jour/r.duree*100):0}%`}}/></div><p>{r.jours_sans_activite} jours sans activité déclarée.</p></section>
 <section className="fp-assistance"><header><h3>Demandes d’aide &amp; assistance</h3><b>{demandes.length}</b></header>{demandes.length?demandes.map(d=><div key={d.request_id}><strong>{d.motif.slice(0,80)}</strong><p>{formatDateHeure(d.cree_le,'fr-FR')} · {d.affecte_email||'Non confiée'}</p><button onClick={()=>aide(d.request_id)}>Voir la demande<I nom="east" taille={16}/></button></div>):<p>Aucune demande liée dans la liste disponible.</p>}</section>
 <section className="fp-controle"><h3>Contrôle des accès &amp; confidentialité</h3><p><C nom="lock" taille={16}/>Journal privé · extraits joints uniquement au choix du participant.</p></section>
 <div className="fp-actions"><button disabled title="Fonction à connecter"><M nom="forward_to_inbox" taille={18}/>Renvoyer l’e-mail de connexion</button><button disabled title="Fonction à connecter"><M nom="pause_circle" taille={18}/>Mettre en pause</button><button onClick={()=>aide(demandes.find(d=>d.etat!=='annulee'&&d.etat!=='resolue')?.request_id)}><M nom="chat" taille={18}/>Répondre à l’aide</button>{r.email?<a href={'mailto:'+r.email}><C nom="mail" taille={18}/>Contacter par e-mail</a>:<button onClick={communications}><C nom="mail" taille={18}/>Communications</button>}</div>
 <p className="fp-note">La pause, le renvoi du lien et l’audio restent à connecter. Aucun envoi ou changement d’accès n’est simulé.</p>
 </div>;
}
export function FicheAchatFidele({a,aide}:{a:Dashboard['achats'][number];aide:(id?:string)=>void}){
 const [ouvert,setOuvert]=useState(a.statut_traitement==='acces_ouvert');
 return <section className="fa-fiche achat-formulaire">
  <header><div><p className="fa-surtitre">Commande sélectionnée</p><h2>Fiche achat {a.id_evenement}</h2><p>{formatDateHeure(a.recu_le,'fr-FR')}</p></div><b className={ouvert?'achat-ouvert':''}>{ouvert?'Accès ouvert':a.statut_traitement==='en_attente_compte'?'En attente de compte':'À examiner'}</b></header>
  <h3>2. Vérifiez et ouvrez l’accès</h3>
  <p>Vérifiez l’adresse et le livre avant de confirmer. Cette action concerne uniquement la commande sélectionnée.</p>
  <div className="fa-confirmation"><OuvertureManuelleLivre key={a.payment_event_id} paiementId={a.payment_event_id} onOpened={()=>setOuvert(true)}/></div>
  <button type="button" className="fa-aide" onClick={()=>aide()}><I nom="support_agent" taille={18}/>Traiter une demande d’accès</button>
 </section>;
}

type ApercuAccesLivre={email:string|null;montant:number|null;devise:string|null;prix:number|null;devise_prix:string|null;controle:string|null;statut:string;eligible:boolean;offre:string};
function OuvertureManuelleLivre({paiementId,onOpened}:{paiementId:string;onOpened:()=>void}){
 const [apercu,setApercu]=useState<ApercuAccesLivre|null>(null);
 const [motif,setMotif]=useState('');
 const [confirme,setConfirme]=useState(false);
 const [busy,setBusy]=useState(false);
 const [erreur,setErreur]=useState('');
 const [succes,setSucces]=useState('');
 const verrou=useRef(false);
 const [tentative,setTentative]=useState(0);
 useEffect(()=>{
  let actif=true;
  setErreur('');
  void supabase.rpc('staff_livre_acces_manuel',{p_payment_event_id:paiementId}).then(({data,error})=>{
   if(!actif)return;
   if(error){setErreur(error.message);return;}
   setApercu(data as ApercuAccesLivre);
  });
  return()=>{actif=false;};
 },[paiementId,tentative]);
 async function ouvrir(){
  if(verrou.current||!apercu?.eligible||!confirme||motif.trim().length<5)return;
  verrou.current=true;setBusy(true);setErreur('');
  try{
   const {data,error}=await supabase.rpc('staff_livre_acces_manuel',{
    p_payment_event_id:paiementId,p_motif:motif.trim(),p_email_cible:apercu.email,p_confirmer:true
   });
   if(error)throw error;
   if(data?.resultat!=='acces_ouvert'&&data?.resultat!=='deja_ouvert')throw new Error('Ouverture non confirmée.');
   setSucces('Accès ouvert. La personne peut recharger son application pour accéder au livre.');
   onOpened();
   setApercu({...apercu,eligible:false,statut:'acces_ouvert'});
  }catch(e){setErreur(e instanceof Error?e.message:(e as {message?:string})?.message||'Ouverture impossible. Réessayez.');}
  finally{verrou.current=false;setBusy(false);}
 }
 if(succes)return <p role="status" className="success">{succes}</p>;
 return <div className="achat-ouverture">
  {!apercu&&!erreur&&<p role="status">Vérification de la commande…</p>}
  {apercu&&<>
   <p><strong>Livre :</strong> {apercu.offre==='LIVRE_AUDIO_EN'?'Audio · Anglais':apercu.offre==='LIVRE_AUDIO_FR'?'Audio · Français':apercu.offre==='LIVRE_PDF_EN'?'PDF · Anglais':apercu.offre==='LIVRE_PDF_FR'?'PDF · Français':apercu.offre}</p>
   <p><strong>Compte bénéficiaire :</strong> {apercu.email||'Aucun compte confirmé correspondant.'}</p>
   <p><strong>Montant reçu :</strong> {apercu.montant??'Non fourni'} {apercu.devise} · <strong>Prix attendu :</strong> {apercu.prix??'Non fourni'} {apercu.devise_prix}</p>
   <p><strong>Contrôle :</strong> {apercu.controle==='montant_different'?'Montant différent du prix prévu':apercu.controle||'À vérifier'}</p>
   {apercu.statut==='acces_ouvert'?<p role="status">L’accès est déjà ouvert.</p>:apercu.eligible?<>
    <p>L’accès sera immédiat. L’e-mail de confirmation est pris en charge toutes les 5 minutes.</p>
    <label className="field"><span>Motif obligatoire</span><textarea value={motif} maxLength={500} rows={3} onChange={e=>{setMotif(e.target.value);setConfirme(false);}} placeholder="Exemple : exemplaire offert pour essai"/></label>
    <label className="achat-confirmation-case"><input type="checkbox" checked={confirme} onChange={e=>setConfirme(e.target.checked)} disabled={busy}/> Je confirme l’ouverture de cet accès pour {apercu.email}.</label>
    {(!confirme||motif.trim().length<5)&&<p className="achat-instruction">Pour activer le bouton, écrivez un motif d’au moins 5 caractères puis cochez la confirmation.</p>}
    <button className="achat-activer" type="button" onClick={()=>void ouvrir()} disabled={busy||!confirme||motif.trim().length<5}><C nom="check" taille={18}/>{busy?'Ouverture…':'Délivrer les droits'}</button>
   </>:<p>Cette ouverture manuelle concerne les livres PDF et audio avec une commande vérifiée et un compte confirmé. Vérifiez le compte et l’offre.</p>}
  </>}
  {erreur&&<><p role="alert" className="error">{erreur}</p>{!apercu&&<button type="button" onClick={()=>setTentative(x=>x+1)}>Réessayer la vérification</button>}</>}
 </div>;
}
