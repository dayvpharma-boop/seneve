import {supabase} from './supabase';
import {chargerMesLivres,cheminPdf,lienLivre,pistesAudio,type MesLivres} from './livre-fichiers';
import {compteCopies,definirCompteCopies,fermerCopiesLocales,lireEditionLocale,ouvrirCopieLocale,enregistrerEditionLocale,supprimerEditionLocale,type FormatLivre,type LangueCopie} from './livre-hors-ligne';
const aucun=():MesLivres=>({pdf_fr:false,pdf_en:false,audio_fr:false,audio_en:false});
export async function mesAchatsLivres():Promise<MesLivres>{const r=await supabase.rpc('mes_achats_livres');if(r.error||!r.data)throw r.error??Error('achats_indisponibles');const d=r.data as Partial<MesLivres>;return {pdf_fr:d.pdf_fr===true,pdf_en:d.pdf_en===true,audio_fr:d.audio_fr===true,audio_en:d.audio_en===true};}
async function accesLocal(){const userId=compteCopies(),droits=aucun();if(userId)for(const f of ['pdf','audio'] as const)for(const l of ['fr','en'] as const)droits[`${f}_${l}`]=!!(await lireEditionLocale(userId,f,l));return {userId:userId??'',droits,horsLigne:true};}
export async function accesLivreAvecCopie(){
 if(navigator.onLine===false)return accesLocal();
 try{const {data,error}=await supabase.auth.getSession();if(error)throw error;if(!data.session)return {userId:'',droits:aucun(),horsLigne:false};const userId=data.session.user.id;
  if(compteCopies()&&compteCopies()!==userId)fermerCopiesLocales();
  const droits=await chargerMesLivres();
  if(compteCopies()===userId){for(const f of ['pdf','audio'] as const)for(const l of ['fr','en'] as const)if(!droits[`${f}_${l}`])await supprimerEditionLocale(userId,f,l);const achats=await mesAchatsLivres();for(const f of ['pdf','audio'] as const)for(const l of ['fr','en'] as const)if(!achats[`${f}_${l}`])await supprimerEditionLocale(userId,f,l);}
  return {userId,droits,horsLigne:false};
 }catch(e){const statut=(e as {status?:number})?.status;if(statut===401||statut===403){fermerCopiesLocales();throw e;}const locale=await accesLocal();if(Object.values(locale.droits).some(Boolean))return locale;throw e;}
}
/** Préparer les JS, CSS, polices et le worker PDF avant d'annoncer la copie prête. */
export async function preparerApplicationHorsLigne(signal?:AbortSignal):Promise<void>{
 if(!('serviceWorker' in navigator)||typeof MessageChannel==='undefined')throw Error('application_non_preparee');
 signal?.throwIfAborted();
 const inscription=await new Promise<ServiceWorkerRegistration>((resolve,reject)=>{const fin=()=>{clearTimeout(t);signal?.removeEventListener('abort',annuler);};const annuler=()=>{fin();reject(signal?.reason??Error('annule'));};const t=setTimeout(()=>{fin();reject(Error('application_non_preparee'));},120000);signal?.addEventListener('abort',annuler,{once:true});navigator.serviceWorker.ready.then(v=>{fin();resolve(v);},e=>{fin();reject(e);});});
 signal?.throwIfAborted();if(!inscription.active)throw Error('application_non_preparee');
 await new Promise<void>((resolve,reject)=>{const canal=new MessageChannel(),fin=()=>{clearTimeout(t);canal.port1.close();signal?.removeEventListener('abort',annuler);};const annuler=()=>{fin();reject(signal?.reason??Error('annule'));};const t=setTimeout(()=>{fin();reject(Error('application_non_preparee'));},120000);signal?.addEventListener('abort',annuler,{once:true});canal.port1.onmessage=e=>{fin();if(e.data?.ok===true)resolve();else reject(Error('application_non_preparee'));};inscription.active!.postMessage({type:'seneve-preparer-livres'},[canal.port2]);});
}
export async function garderLivreSurAppareil(compte:string,format:FormatLivre,langue:LangueCopie,signal:AbortSignal,progres:(n:number,total:number)=>void){
 if(navigator.onLine===false)throw Error('connexion_requise');const {data,error}=await supabase.auth.getSession();if(error||data.session?.user.id!==compte)throw Error('compte_change');
 const achats=await mesAchatsLivres();if(!achats[`${format}_${langue}`])throw Error('achat_requis');signal.throwIfAborted();const actuelle=await supabase.auth.getSession();if(actuelle.error||actuelle.data.session?.user.id!==compte)throw Error('compte_change');
 if(compteCopies()&&compteCopies()!==compte)fermerCopiesLocales();definirCompteCopies(compte);
 await preparerApplicationHorsLigne(signal);signal.throwIfAborted();
 // Le navigateur peut refuser la persistance ; IndexedDB reste utilisable, le résultat n'est pas garanti indéfiniment.
 await navigator.storage?.persist?.().catch(()=>false);
 const chemins=format==='pdf'?[cheminPdf(langue)]:(await pistesAudio(langue)).map(p=>`audio/${langue}/${p}`);
 progres(0,chemins.length);
 return enregistrerEditionLocale(compte,format,langue,chemins,async p=>{signal.throwIfAborted();const url=await lienLivre(p,3600);const r=await fetch(url,{signal,cache:'no-store',credentials:'omit'});if(!r.ok)throw Error('fichier_indisponible');return r.arrayBuffer();},signal,progres);
}
export async function urlPdfAvecCopie(compte:string,langue:LangueCopie){const copie=await ouvrirCopieLocale(compte,'pdf',langue,cheminPdf(langue));if(copie)return copie;if(navigator.onLine===false)throw Error('copie_absente');return {url:await lienLivre(cheminPdf(langue),3600),liberer:()=>{}};}
