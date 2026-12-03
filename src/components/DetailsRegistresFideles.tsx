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
export function FicheAchatFidele({a,aide}:{a:Dashboard['achats'][number];aide:(id?:string)=>void}){return <div className="fa-fiche">
 <p className="fa-surtitre">Détail transactionnel</p><header><div><h2>Fiche achat {a.id_evenement}</h2><p>Effectué le {formatDateHeure(a.recu_le,'fr-FR')}</p></div><b>{a.statut_traitement==='en_attente_compte'?'En attente de compte':'À examiner'}</b></header>
 <section className="fa-compte"><header><span>Statut du compte lié</span><b>Non fourni</b></header><div><b className="fp-avatar"><M nom="person_off"/></b><div><strong>Acheteur non renseigné</strong><p>E-mail non fourni par ce registre</p></div><small>Inscription : —</small></div></section>
 <section className="fa-produit"><h3>Produit souscrit</h3><strong>{a.offre_id||'Offre à identifier'}</strong><p>Accès au parcours SÉNEVÉ</p></section><div className="fa-montants"><div><span>Montant</span><strong>—</strong><small>Non fourni</small></div><div><span>Mode de règlement</span><strong>Non fourni</strong><small>Signature vérifiée</small></div></div>
 <p className="fa-motif"><M nom="info" taille={18}/><span>{a.statut_traitement==='en_attente_compte'?'En attente de rattachement à un compte.':'Achat vérifié sans accès ouvert, à examiner.'} Le motif détaillé n’est pas fourni par ce registre.</span></p>
 <div className="fa-commandes"><details><summary><I nom="key" taille={18}/>Ouvrir l’accès</summary><div className="fa-confirmation"><h3>Confirmer l’ouverture des droits</h3><p>Commande {a.id_evenement} · {a.offre_id||'Offre à identifier'}</p><OuvertureManuelleLivre key={a.payment_event_id} paiementId={a.payment_event_id}/></div></details><details className="fa-revoquer"><summary><M nom="block" taille={18}/>Révoquer l’accès</summary><div className="fa-confirmation"><h3><M nom="warning" taille={18}/>Confirmation de révocation</h3><p>Cette action nécessite un service de gestion des accès qui reste à connecter.</p><label>Motif obligatoire de révocation<select defaultValue=""><option value="" disabled>Sélectionner un motif formel…</option><option>Remboursement demandé</option><option>Erreur de doublon de commande</option><option>Signalement bancaire</option><option>Demande explicite du participant</option></select></label><label>Commentaire d’archive interne (facultatif)<textarea rows={3}/></label><button disabled><M nom="gavel" taille={18}/>Confirmer la révocation</button><p>Aucun accès révoqué. Formulaire de présentation uniquement.</p></div></details></div>
 <button className="fa-aide" onClick={()=>aide()}><I nom="support_agent" taille={18}/>Traiter une demande d’accès</button>
 <section className="fa-cloisonnement"><h3><R nom="menu_book" taille={18}/>Rappel de confidentialité</h3><p>Les transactions et les droits d’accès restent séparés du journal personnel.</p></section><section className="fa-evenements"><h3>Journal des événements {a.id_evenement}</h3><ul><li>Réception : {formatDateHeure(a.recu_le,'fr-FR')}</li><li>Signature : vérifiée selon les critères du registre</li><li>Traitement : {a.statut_traitement}</li></ul><p>Les événements techniques détaillés ne sont pas fournis.</p></section>
 </div>;}

type ApercuAccesLivre={email:string|null;montant:number|null;devise:string|null;prix:number|null;devise_prix:string|null;controle:string|null;statut:string;eligible:boolean;offre:string};
function OuvertureManuelleLivre({paiementId}:{paiementId:string}){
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
   setSucces('Accès ouvert. La personne peut recharger son application pour écouter le livre.');
   setApercu({...apercu,eligible:false,statut:'acces_ouvert'});
  }catch(e){setErreur(e instanceof Error?e.message:(e as {message?:string})?.message||'Ouverture impossible. Réessayez.');}
  finally{verrou.current=false;setBusy(false);}
 }
 if(succes)return <p role="status" className="success">{succes}</p>;
 return <div>
  {!apercu&&!erreur&&<p role="status">Vérification de la commande…</p>}
  {apercu&&<>
   <p><strong>Compte bénéficiaire :</strong> {apercu.email||'Aucun compte confirmé correspondant.'}</p>
   <p><strong>Montant reçu :</strong> {apercu.montant??'Non fourni'} {apercu.devise} · <strong>Prix attendu :</strong> {apercu.prix??'Non fourni'} {apercu.devise_prix}</p>
   <p><strong>Contrôle :</strong> {apercu.controle==='montant_different'?'Montant différent du prix prévu':apercu.controle||'À vérifier'}</p>
   {apercu.statut==='acces_ouvert'?<p role="status">L’accès est déjà ouvert.</p>:apercu.eligible?<>
    <p>Cette autorisation exceptionnelle ouvre uniquement ce livre au compte indiqué. Le montant reçu reste enregistré tel quel.</p>
    <label className="field"><span>Motif obligatoire</span><textarea value={motif} maxLength={500} rows={3} onChange={e=>{setMotif(e.target.value);setConfirme(false);}} placeholder="Exemple : exemplaire offert pour essai"/></label>
    <label><input type="checkbox" checked={confirme} onChange={e=>setConfirme(e.target.checked)} disabled={busy}/> Je confirme l’ouverture de cet accès pour {apercu.email}.</label>
    <button type="button" onClick={()=>void ouvrir()} disabled={busy||!confirme||motif.trim().length<5}><C nom="check" taille={18}/>{busy?'Ouverture…':'Délivrer les droits'}</button>
   </>:<p>Cette ouverture manuelle concerne les livres PDF et audio avec une commande vérifiée et un compte confirmé. Vérifiez le compte et l’offre.</p>}
  </>}
  {erreur&&<><p role="alert" className="error">{erreur}</p>{!apercu&&<button type="button" onClick={()=>setTentative(x=>x+1)}>Réessayer la vérification</button>}</>}
 </div>;
}
