/** Copies privées sur cet appareil. Aucun PDF/MP3 en clair dans IndexedDB ou CacheStorage.
 * La clé AES-GCM non exportable reste dans le stockage de cette origine. Ceci n'est pas un DRM inviolable. */
export type FormatLivre='pdf'|'audio';
export type LangueCopie='fr'|'en';
export type EditionLocale={compte:string;format:FormatLivre;langue:LangueCopie;generation:string;chemins:string[];octets:number;enregistre:string};
type Chiffre={iv:Uint8Array<ArrayBuffer>;contenu:ArrayBuffer};
type LigneEdition=Chiffre&{id:string;compte:string};
type LigneFichier=Chiffre&{id:string;compte:string;generation:string};
export const BASE_LIVRES='seneve-livres-proteges-v1';
const CLE_COMPTE='seneve:livres:appareil:v1';
const editions=(u:string,f:FormatLivre,l:LangueCopie)=>`${u}:${f}:${l}`;
const fichier=(u:string,g:string,p:string)=>`${u}:${g}:${p}`;
const enc=new TextEncoder();
export function compteCopies():string|null{try{return localStorage.getItem(CLE_COMPTE);}catch{return null;}}
export function definirCompteCopies(compte:string){localStorage.setItem(CLE_COMPTE,compte);}
export function supportCopies(){return typeof indexedDB!=='undefined'&&!!globalThis.crypto?.subtle;}
function ouvrir():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{if(!supportCopies()){reject(Error('stockage_indisponible'));return;}const r=indexedDB.open(BASE_LIVRES,1);r.onupgradeneeded=()=>{const db=r.result;db.createObjectStore('cles');db.createObjectStore('editions',{keyPath:'id'});db.createObjectStore('fichiers',{keyPath:'id'});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('stockage_occupe'));});}
async function lire<T>(magasin:string,id:string):Promise<T|undefined>{const db=await ouvrir();try{return await new Promise((resolve,reject)=>{const r=db.transaction(magasin).objectStore(magasin).get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}finally{db.close();}}
async function ecrire(magasin:string,valeur:unknown,id?:string,ajouter=false){const db=await ouvrir();try{await new Promise<void>((resolve,reject)=>{const t=db.transaction(magasin,'readwrite'),s=t.objectStore(magasin);if(ajouter)s.add(valeur,id);else s.put(valeur,id);t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error??Error('stockage_annule'));});}finally{db.close();}}
async function cle(compte:string,creer=false):Promise<CryptoKey|null>{const c=await lire<CryptoKey>('cles',compte);if(c)return c;if(!creer)return null;const nouvelle=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);try{await ecrire('cles',nouvelle,compte,true);return nouvelle;}catch(e){const concurrente=await lire<CryptoKey>('cles',compte);if(concurrente)return concurrente;throw e;}}
async function chiffrer(c:CryptoKey,id:string,clair:ArrayBuffer):Promise<Chiffre>{const iv=crypto.getRandomValues(new Uint8Array(12));return {iv,contenu:await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(id)},c,clair)};}
async function dechiffrer(c:CryptoKey,id:string,v:Chiffre){return crypto.subtle.decrypt({name:'AES-GCM',iv:v.iv,additionalData:enc.encode(id)},c,v.contenu);}
function cheminValide(f:FormatLivre,l:LangueCopie,p:string){return f==='pdf'?p===`pdf/${l}/livre.pdf`:new RegExp(`^audio/${l}/[0-9]{2}\\.mp3$`).test(p);}
function autoriser(compte:string){if(compteCopies()!==compte)throw Error('compte_change');}
export async function lireEditionLocale(compte:string,format:FormatLivre,langue:LangueCopie):Promise<EditionLocale|null>{
 if(!supportCopies()||compteCopies()!==compte)return null;
 try{const id=editions(compte,format,langue),[v,c]=await Promise.all([lire<LigneEdition>('editions',id),cle(compte)]);if(!v||!c)return null;
  const e=JSON.parse(new TextDecoder().decode(await dechiffrer(c,id,v))) as EditionLocale;
  if(e.compte!==compte||e.format!==format||e.langue!==langue||!e.generation||!Array.isArray(e.chemins)||!e.chemins.length||e.chemins.some(p=>!cheminValide(format,langue,p)))return null;
  // Une copie partielle ou évincée ne doit jamais apparaître comme prête.
  for(const p of e.chemins)if(!(await lire<LigneFichier>('fichiers',fichier(compte,e.generation,p))))return null;
  autoriser(compte);return e;
 }catch{return null;}
}
export async function ouvrirCopieLocale(compte:string,format:FormatLivre,langue:LangueCopie,chemin:string):Promise<{url:string;liberer:()=>void}|null>{
 const e=await lireEditionLocale(compte,format,langue);if(!e||!e.chemins.includes(chemin))return null;
 const id=fichier(compte,e.generation,chemin),[v,c]=await Promise.all([lire<LigneFichier>('fichiers',id),cle(compte)]);if(!v||!c)return null;
 const clair=await dechiffrer(c,id,v);autoriser(compte);const url=URL.createObjectURL(new Blob([clair],{type:format==='pdf'?'application/pdf':'audio/mpeg'}));return {url,liberer:()=>URL.revokeObjectURL(url)};
}
async function effacerLignes(magasin:string,filtre:(v:Record<string,unknown>)=>boolean){const db=await ouvrir();try{await new Promise<void>((resolve,reject)=>{const t=db.transaction(magasin,'readwrite'),r=t.objectStore(magasin).openCursor();r.onsuccess=()=>{const c=r.result;if(c){if(filtre(c.value))c.delete();c.continue();}};t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);});}finally{db.close();}}
export async function supprimerEditionLocale(compte:string,format:FormatLivre,langue:LangueCopie){if(!supportCopies())return;const e=await lireEditionLocale(compte,format,langue);await effacerLignes('editions',v=>v.id===editions(compte,format,langue));if(e)await effacerLignes('fichiers',v=>v.compte===compte&&v.generation===e.generation);}
export function fermerCopiesLocales(){try{localStorage.removeItem(CLE_COMPTE);}catch{}if(!supportCopies())return;void(async()=>{const db=await ouvrir();try{await new Promise<void>((resolve,reject)=>{const t=db.transaction(['cles','editions','fichiers'],'readwrite');for(const n of ['cles','editions','fichiers'])t.objectStore(n).clear();t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);});}finally{db.close();}})().catch(()=>undefined);}
/** Publication atomique : aucune édition visible avant que tous ses fichiers soient chiffrés et enregistrés. */
export async function enregistrerEditionLocale(compte:string,format:FormatLivre,langue:LangueCopie,chemins:string[],charger:(p:string)=>Promise<ArrayBuffer>,signal:AbortSignal,progres:(n:number,total:number)=>void){
 if(!chemins.length||chemins.some(p=>!cheminValide(format,langue,p))||new Set(chemins).size!==chemins.length)throw Error('catalogue_invalide');
 autoriser(compte);const ancienne=await lireEditionLocale(compte,format,langue),c=await cle(compte,true);if(!c)throw Error('cle_indisponible');const generation=crypto.randomUUID();let octets=0;
 try{for(const [i,p] of chemins.entries()){signal.throwIfAborted();autoriser(compte);const clair=await charger(p);signal.throwIfAborted();autoriser(compte);if(!clair.byteLength)throw Error('fichier_vide');const id=fichier(compte,generation,p),v=await chiffrer(c,id,clair);signal.throwIfAborted();autoriser(compte);await ecrire('fichiers',{id,compte,generation,...v});octets+=clair.byteLength;progres(i+1,chemins.length);}
  signal.throwIfAborted();autoriser(compte);const e:EditionLocale={compte,format,langue,generation,chemins,octets,enregistre:new Date().toISOString()},id=editions(compte,format,langue);const v=await chiffrer(c,id,enc.encode(JSON.stringify(e)).buffer);signal.throwIfAborted();autoriser(compte);await ecrire('editions',{id,compte,...v});
  if(ancienne)await effacerLignes('fichiers',v=>v.compte===compte&&v.generation===ancienne.generation).catch(()=>undefined);if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('seneve:livre-copie',{detail:{compte,format,langue}}));return e;
 }catch(e){await effacerLignes('fichiers',v=>v.compte===compte&&v.generation===generation).catch(()=>undefined);throw e;}
}
