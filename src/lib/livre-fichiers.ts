import {supabase} from './supabase';

/** Livre PDF et livre audio (décision de Dr Justin du 04/11/2026) : coffre privé « livres », lisible
 * seulement par les acheteurs du format et de la langue (règle serveur seneve_061), ou un administrateur.
 * Chemins : pdf/<langue>/livre.pdf et audio/<langue>/<nn>.mp3. */
export type LangueLivre='fr'|'en';
export type MesLivres={pdf_fr:boolean;pdf_en:boolean;audio_fr:boolean;audio_en:boolean};
export const COFFRE_LIVRES='livres';
export const COFFRE_APERCUS='livres-apercus';
export const PISTES_APERCU_AUDIO=['03.mp3','02.mp3','04.mp3','01.mp3','05.mp3'] as const;
export const cheminPdf=(langue:LangueLivre)=>`pdf/${langue}/livre.pdf`;
export const cheminPiste=(langue:LangueLivre,nom:string)=>`audio/${langue}/${nom}`;
/** Nom de piste rangé dans le coffre : 01.mp3, 02.mp3… dans l'ordre choisi. */
export const nomPiste=(rang:number)=>`${String(rang).padStart(2,'0')}.mp3`;

export function lienApercuAudio(langue:LangueLivre,nom:string):string{
 if(!(PISTES_APERCU_AUDIO as readonly string[]).includes(nom))throw new Error('Piste d’aperçu non autorisée');
 const base=import.meta.env.VITE_SUPABASE_URL??'https://lclquncbhrmpwxgsthhk.supabase.co';
 return `${base}/storage/v1/object/public/${COFFRE_APERCUS}/audio/${langue}/${nom}`;
}

export async function chargerMesLivres():Promise<MesLivres>{
 const r=await supabase.rpc('mes_livres');
 const d=r.data as Partial<MesLivres>|null;
 if(r.error||!d)throw r.error??Error('Accès indisponible');
 return {pdf_fr:d.pdf_fr===true,pdf_en:d.pdf_en===true,audio_fr:d.audio_fr===true,audio_en:d.audio_en===true};
}
/** Lien temporaire vers un fichier du coffre ; le serveur refuse si le compte n'a pas acheté ce format. */
export async function lienLivre(chemin:string,secondes:number):Promise<string>{
 const r=await supabase.storage.from(COFFRE_LIVRES).createSignedUrl(chemin,secondes);
 if(r.error||!r.data?.signedUrl)throw r.error??Error('Lien indisponible');
 return r.data.signedUrl;
}
export async function pistesAudio(langue:LangueLivre):Promise<string[]>{
 const r=await supabase.storage.from(COFFRE_LIVRES).list(`audio/${langue}`,{limit:200,sortBy:{column:'name',order:'asc'}});
 if(r.error)throw r.error;
 const noms=(r.data??[]).map(f=>f.name).filter(n=>/^\d{2}\.mp3$/.test(n));
 const priorite=(n:number)=>n===3?1:n===2?2:n===4?3:n===1?4:n;
 return noms.sort((a,b)=>priorite(Number(a.slice(0,2)))-priorite(Number(b.slice(0,2))));
}
