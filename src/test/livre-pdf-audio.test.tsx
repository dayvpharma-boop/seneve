import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {MemoryRouter,Link,Route,Routes} from 'react-router-dom';
import {AudioLivrePermanent} from '@/components/AudioLivrePermanent';
const m=vi.hoisted(()=>({droits:vi.fn(),lien:vi.fn(),pistes:vi.fn(),upload:vi.fn(),remove:vi.fn(),list:vi.fn()}));
vi.mock('@/lib/livre-fichiers',async orig=>({...(await orig<typeof import('@/lib/livre-fichiers')>()),chargerMesLivres:m.droits,lienLivre:m.lien,pistesAudio:m.pistes}));
const produits:Record<string,string>={LIVRE_PDF_FR:'prd_3e16utqk',LIVRE_AUDIO_FR:'prd_z1ghiuh1',LIVRE_PDF_EN:'prd_abo2elaa',LIVRE_AUDIO_EN:'prd_b9fr0kuw'};
vi.mock('@/lib/supabase',()=>({supabase:{from:(table:string)=>{
 let id='';const requete={select:()=>requete,eq:(colonne:string,valeur:string)=>{if(colonne==='offre_id')id=valeur;return requete;},maybeSingle:async()=>({data:produits[id]?{lien_achat:'https://mmkznvua.mychariow.com/'+produits[id],programme_id:id}:null,error:null}),limit:async()=>({data:table==='programme_versions'?[{}]:[],error:null})};return requete;
},auth:{getSession:async()=>({data:{session:{user:{id:'u1'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe:()=>{}}}})},storage:{from:()=>({upload:m.upload,remove:m.remove,list:m.list})}}}));
vi.mock('@/components/LecteurPdfLivre',()=>({LecteurPdfLivre:({url,pageDemandee}:{url:string;pageDemandee?:number})=><p>lecteur pdf {url} page {pageDemandee??'retenue'}</p>}));
import {LivreFormatAcces} from '@/components/LivreFormatAcces';
import {DepotLivresAdministration} from '@/components/DepotLivresAdministration';
const aucun={pdf_fr:false,pdf_en:false,audio_fr:false,audio_en:false};
beforeEach(()=>{vi.spyOn(HTMLMediaElement.prototype,'load').mockImplementation(()=>{});vi.spyOn(HTMLMediaElement.prototype,'play').mockResolvedValue();vi.spyOn(HTMLMediaElement.prototype,'pause').mockImplementation(()=>{});localStorage.removeItem('seneve:livre-audio:v1:u1:fr');localStorage.removeItem('seneve:livre-audio:v1:u1:en');Object.values(m).forEach(f=>f.mockReset());m.lien.mockImplementation(async(c:string)=>'https://coffre/'+c);});
afterEach(()=>{cleanup();vi.restoreAllMocks();});
const afficher=(format:'pdf'|'audio',langue:'fr'|'en',chemin='/')=>render(<MemoryRouter initialEntries={[chemin]}><LivreFormatAcces format={format} langue={langue}/></MemoryRouter>);

// Décision de Dr Justin du 04/11/2026 : le livre PDF et le livre audio, seulement pour les acheteurs.
it.each([
 ['pdf','fr','Acheter le PDF complet','prd_3e16utqk'],
 ['audio','fr','Acheter l’audio complet','prd_z1ghiuh1'],
 ['pdf','en','Buy the full PDF','prd_abo2elaa'],
 ['audio','en','Buy the full audiobook','prd_b9fr0kuw'],
] as const)('sans achat : lien de paiement %s %s, aucun lien privé demandé',async(format,langue,libelle,produit)=>{
 m.droits.mockResolvedValue(aucun);afficher(format,langue);
 expect(await screen.findByRole('link',{name:libelle},{timeout:4000})).toHaveAttribute('href',`https://mmkznvua.mychariow.com/${produit}/checkout`);
 expect(screen.getByRole('link',{name:/Déjà acheté|Already bought/})).toHaveAttribute('href',langue==='en'?'/acces?lang=en':'/acces');
 expect(m.lien).not.toHaveBeenCalled();
});
it('acheteur du PDF français : le livre s’ouvre dans l’application',async()=>{
 m.droits.mockResolvedValue({...aucun,pdf_fr:true});afficher('pdf','fr');
 expect(await screen.findByText('lecteur pdf https://coffre/pdf/fr/livre.pdf page retenue')).toBeInTheDocument();
 expect(m.lien).toHaveBeenCalledWith('pdf/fr/livre.pdf',3600);
});
it('depuis le sommaire, le livre s’ouvre à la page choisie',async()=>{
 m.droits.mockResolvedValue({...aucun,pdf_fr:true});afficher('pdf','fr','/livre/pdf?page=41');
 expect(await screen.findByText('lecteur pdf https://coffre/pdf/fr/livre.pdf page 41')).toBeInTheDocument();
});
it('acheteur de l’édition française qui regarde l’anglaise : lien vers son édition',async()=>{
 m.droits.mockResolvedValue({...aucun,pdf_fr:true});afficher('pdf','en');
 expect(await screen.findByRole('link',{name:/open it/})).toHaveAttribute('href','/livre/pdf');
});
it('acheteur de l’audio : introduction, préface, prologue, note et chapitre 1 dans cet ordre',async()=>{
 m.droits.mockResolvedValue({...aucun,audio_fr:true});m.pistes.mockResolvedValue(['01.mp3','02.mp3','03.mp3','04.mp3','05.mp3']);
 const r=afficher('audio','fr');
 expect(await within(await screen.findByRole('dialog',{name:'Chapitres'})).findByRole('button',{name:/Introduction/})).toBeInTheDocument();
 const titres=Array.from(r.container.querySelectorAll('.la-pistes button')).map(b=>b.textContent);
 expect(titres[0]).toContain('Introduction');expect(titres[1]).toContain('Préface');expect(titres[2]).toContain('Prologue');expect(titres[3]).toContain('Note de l’auteur');expect(titres[4]).toContain('Chapitre 1');
 for(const p of ['03','02','04','01','05']){
  await waitFor(()=>expect(r.container.querySelector('audio')).toHaveAttribute('src','https://coffre/audio/fr/'+p+'.mp3'));
  if(p!=='05')fireEvent.ended(r.container.querySelector('audio')!);
 }
});
it('la reprise conserve la piste physique malgré le changement d’ordre',async()=>{
 localStorage.setItem('seneve:livre-audio:v1:u1:fr',JSON.stringify({piste:'01.mp3',temps:42}));
 m.droits.mockResolvedValue({...aucun,audio_fr:true});m.pistes.mockResolvedValue(['01.mp3','02.mp3','03.mp3','04.mp3','05.mp3']);
 const r=afficher('audio','fr');await waitFor(()=>expect(r.container.querySelector('audio')).toHaveAttribute('src','https://coffre/audio/fr/01.mp3'));
 const a=r.container.querySelector('audio')!;Object.defineProperty(a,'duration',{configurable:true,value:120});fireEvent.loadedMetadata(a);expect(a.currentTime).toBe(42);
});
it('dépôt administrateur : les MP3 sont rangés dans l’ordre des noms, les pistes en trop retirées',async()=>{
 m.list.mockResolvedValue({data:[],error:null});m.pistes.mockResolvedValue(['01.mp3','02.mp3','03.mp3']);m.upload.mockResolvedValue({error:null});m.remove.mockResolvedValue({error:null});
 vi.spyOn(window,'confirm').mockReturnValue(true);
 render(<DepotLivresAdministration/>);
 const champ=(await screen.findAllByLabelText(/Remplacer toutes les pistes/))[0]!;
 const f=(n:string)=>new File(['x'],n,{type:'audio/mpeg'});
 fireEvent.change(champ,{target:{files:[f('Chapitre 10.mp3'),f('Chapitre 2.mp3')]}});
 await screen.findByText('2 pistes françaises déposées.');
 expect(m.upload.mock.calls.map(c=>[c[0],(c[1] as File).name])).toEqual([['audio/fr/01.mp3','Chapitre 2.mp3'],['audio/fr/02.mp3','Chapitre 10.mp3']]);
 expect(m.remove).toHaveBeenCalledWith(['audio/fr/03.mp3']);
});

it('lecteur premium : avance, retour et vitesse modifient réellement la piste',async()=>{
 m.droits.mockResolvedValue({...aucun,audio_fr:true});m.pistes.mockResolvedValue(['01.mp3','02.mp3']);
 const r=afficher('audio','fr');
 await waitFor(()=>expect(r.container.querySelector('audio')).toHaveAttribute('src','https://coffre/audio/fr/02.mp3'));
 const audio=r.container.querySelector('audio')!;
 Object.defineProperty(audio,'duration',{configurable:true,value:120});
 fireEvent.loadedMetadata(audio);audio.currentTime=40;fireEvent.timeUpdate(audio);
 fireEvent.click(screen.getByRole('button',{name:'Avancer de 30 secondes'}));expect(audio.currentTime).toBe(70);
 fireEvent.click(screen.getByRole('button',{name:'Reculer de 30 secondes'}));expect(audio.currentTime).toBe(40);
 fireEvent.change(screen.getByLabelText('Vitesse'),{target:{value:'1.5'}});expect(audio.playbackRate).toBe(1.5);
 fireEvent.click(screen.getByRole('button',{name:'Notes et signets'}));
 fireEvent.change(screen.getByLabelText('Note à la position actuelle'),{target:{value:'Passage important'}});
 fireEvent.click(screen.getByRole('button',{name:'Ajouter un signet'}));
 expect(screen.getByRole('button',{name:/Passage important/})).toBeInTheDocument();
 localStorage.removeItem('seneve:livre-audio:v1:u1:fr:signets');
 localStorage.removeItem('seneve:livre-audio:v1:u1:fr');
});

it('mini-lecteur : la navigation conserve le même élément audio et sa position',async()=>{
 localStorage.removeItem('seneve:livre-audio:v1:u1:fr');
 m.droits.mockResolvedValue({...aucun,audio_fr:true});m.pistes.mockResolvedValue(['01.mp3','02.mp3']);
 const r=render(<MemoryRouter initialEntries={['/livre/audio']}><AudioLivrePermanent><Link to="/bibliotheque">Bibliothèque</Link><Routes><Route path="/livre/audio" element={<LivreFormatAcces format="audio" langue="fr"/>}/><Route path="/bibliotheque" element={<h1>Bibliothèque</h1>}/></Routes></AudioLivrePermanent></MemoryRouter>);
 await screen.findByRole('button',{name:/Note de l’auteur/});
 await waitFor(()=>expect(r.container.querySelector('audio')).toHaveAttribute('src','https://coffre/audio/fr/02.mp3'));
 const a=r.container.querySelector('audio')!;
 Object.defineProperty(a,'duration',{configurable:true,value:120});fireEvent.loadedMetadata(a);a.currentTime=37;fireEvent.timeUpdate(a);
 fireEvent.click(screen.getByRole('link',{name:'Bibliothèque'}));
 expect(await screen.findByRole('complementary',{name:'Mini-lecteur du livre audio'})).toBeInTheDocument();
 expect(r.container.querySelector('audio')).toBe(a);expect(a.currentTime).toBe(37);
 fireEvent.click(screen.getByRole('link',{name:'Ouvrir le lecteur audio'}));
 await screen.findByRole('button',{name:/Note de l’auteur/});
 expect(r.container.querySelector('audio')).toBe(a);expect(a.currentTime).toBe(37);
 fireEvent.click(screen.getByRole('link',{name:'Bibliothèque'}));
 fireEvent.click(await screen.findByRole('button',{name:'Fermer le mini-lecteur'}));
 expect(r.container.querySelector('audio')).toBeNull();
 localStorage.removeItem('seneve:livre-audio:v1:u1:fr');
});
