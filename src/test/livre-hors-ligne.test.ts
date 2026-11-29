import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {IDBFactory} from 'fake-indexeddb';
import {webcrypto} from 'node:crypto';
import {BASE_LIVRES,compteCopies,definirCompteCopies,enregistrerEditionLocale,lireEditionLocale,ouvrirCopieLocale,supprimerEditionLocale,fermerCopiesLocales} from '@/lib/livre-hors-ligne';
const contenu=(s:string)=>new TextEncoder().encode(s).buffer;
async function donnees(magasin:string):Promise<any[]>{return new Promise((resolve,reject)=>{const r=indexedDB.open(BASE_LIVRES,1);r.onsuccess=()=>{const db=r.result,q=db.transaction(magasin).objectStore(magasin).getAll();q.onsuccess=()=>{resolve(q.result);db.close();};q.onerror=()=>reject(q.error);};});}
beforeEach(()=>{localStorage.clear();vi.stubGlobal('indexedDB',new IDBFactory());vi.stubGlobal('crypto',webcrypto);vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:copie-privee');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});definirCompteCopies('A');});
afterEach(()=>vi.restoreAllMocks());
it('chiffre réellement le PDF et le manifeste avec une clé AES-GCM non exportable',async()=>{
 await enregistrerEditionLocale('A','pdf','fr',['pdf/fr/livre.pdf'],async()=>contenu('%PDF-1.7 TEXTE SECRET'),new AbortController().signal,()=>{});
 const [v]=await donnees('fichiers'),[k]=await donnees('cles'),[e]=await donnees('editions');
 expect(new TextDecoder().decode(v.contenu)).not.toContain('TEXTE SECRET');expect(e.chemins).toBeUndefined();expect(k.extractable).toBe(false);await expect(crypto.subtle.exportKey('raw',k)).rejects.toThrow();
 expect((await lireEditionLocale('A','pdf','fr'))?.chemins).toEqual(['pdf/fr/livre.pdf']);const copie=await ouvrirCopieLocale('A','pdf','fr','pdf/fr/livre.pdf');expect(copie?.url).toBe('blob:copie-privee');copie?.liberer();expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:copie-privee');
});
it('ne publie rien et nettoie les fichiers si une piste échoue',async()=>{
 await expect(enregistrerEditionLocale('A','audio','fr',['audio/fr/03.mp3','audio/fr/02.mp3'],async p=>{if(p.endsWith('02.mp3'))throw Error('réseau coupé');return contenu('audio');},new AbortController().signal,()=>{})).rejects.toThrow('réseau coupé');
 expect(await lireEditionLocale('A','audio','fr')).toBeNull();expect(await donnees('fichiers')).toHaveLength(0);
});
it('une mise à jour incomplète préserve la copie précédente',async()=>{
 const ancien=await enregistrerEditionLocale('A','audio','fr',['audio/fr/03.mp3'],async()=>contenu('ancienne'),new AbortController().signal,()=>{});
 await expect(enregistrerEditionLocale('A','audio','fr',['audio/fr/03.mp3','audio/fr/02.mp3'],async p=>{if(p.endsWith('02.mp3'))throw Error('quota');return contenu('nouvelle');},new AbortController().signal,()=>{})).rejects.toThrow();
 expect((await lireEditionLocale('A','audio','fr'))?.generation).toBe(ancien.generation);expect(await donnees('fichiers')).toHaveLength(1);
});
it('annule sans marquer la copie prête',async()=>{
 const c=new AbortController();await expect(enregistrerEditionLocale('A','pdf','fr',['pdf/fr/livre.pdf'],async()=>{c.abort();return contenu('pdf');},c.signal,()=>{})).rejects.toThrow();expect(await lireEditionLocale('A','pdf','fr')).toBeNull();expect(await donnees('fichiers')).toHaveLength(0);
});
it('isole les comptes, les formats et les langues',async()=>{
 await enregistrerEditionLocale('A','pdf','fr',['pdf/fr/livre.pdf'],async()=>contenu('pdf'),new AbortController().signal,()=>{});
 expect(await lireEditionLocale('B','pdf','fr')).toBeNull();expect(await lireEditionLocale('A','pdf','en')).toBeNull();expect(await lireEditionLocale('A','audio','fr')).toBeNull();
 definirCompteCopies('B');expect(await ouvrirCopieLocale('A','pdf','fr','pdf/fr/livre.pdf')).toBeNull();
});
it('refuse un chemin étranger au format acheté',async()=>{
 await expect(enregistrerEditionLocale('A','pdf','fr',['audio/fr/03.mp3'],async()=>contenu('audio'),new AbortController().signal,()=>{})).rejects.toThrow('catalogue_invalide');
});
it('détecte un fichier évincé et retire complètement une copie',async()=>{
 await enregistrerEditionLocale('A','pdf','fr',['pdf/fr/livre.pdf'],async()=>contenu('pdf'),new AbortController().signal,()=>{});
 await supprimerEditionLocale('A','pdf','fr');expect(await lireEditionLocale('A','pdf','fr')).toBeNull();expect(await donnees('fichiers')).toHaveLength(0);expect(await donnees('editions')).toHaveLength(0);
});
it('une déconnexion verrouille immédiatement puis efface clés et copies',async()=>{
 await enregistrerEditionLocale('A','pdf','fr',['pdf/fr/livre.pdf'],async()=>contenu('pdf'),new AbortController().signal,()=>{});fermerCopiesLocales();expect(compteCopies()).toBeNull();expect(await lireEditionLocale('A','pdf','fr')).toBeNull();
 await vi.waitFor(async()=>expect(await donnees('cles')).toHaveLength(0));expect(await donnees('fichiers')).toHaveLength(0);
});

it('un contenu chiffré altéré est refusé au déchiffrement',async()=>{
 await enregistrerEditionLocale('A','pdf','fr',['pdf/fr/livre.pdf'],async()=>contenu('pdf secret'),new AbortController().signal,()=>{});
 const [v]=await donnees('fichiers');const altere=new Uint8Array(v.contenu);altere[0]=(altere[0]??0)^1;
 await new Promise<void>((resolve,reject)=>{const r=indexedDB.open(BASE_LIVRES,1);r.onsuccess=()=>{const db=r.result,t=db.transaction('fichiers','readwrite');t.objectStore('fichiers').put(v);t.oncomplete=()=>{db.close();resolve();};t.onerror=()=>reject(t.error);};});
 await expect(ouvrirCopieLocale('A','pdf','fr','pdf/fr/livre.pdf')).rejects.toThrow();expect(URL.createObjectURL).not.toHaveBeenCalled();
});
