import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {Link,Route,Routes,MemoryRouter} from 'react-router-dom';
import {IDBFactory} from 'fake-indexeddb';
import {webcrypto} from 'node:crypto';
import {MessageChannel as Canal} from 'node:worker_threads';
const m=vi.hoisted(()=>({session:vi.fn(),rpc:vi.fn(),droits:vi.fn(),lien:vi.fn(),pistes:vi.fn()}));
vi.mock('@/lib/supabase',()=>({supabase:{auth:{getSession:m.session,onAuthStateChange:()=>({data:{subscription:{unsubscribe:vi.fn()}}})},rpc:m.rpc}}));
vi.mock('@/lib/livre-fichiers',async orig=>({...await orig<typeof import('@/lib/livre-fichiers')>(),chargerMesLivres:m.droits,lienLivre:m.lien,pistesAudio:m.pistes}));
vi.mock('@/components/LecteurPdfLivre',()=>({LecteurPdfLivre:({url}:{url:string})=><p>Lecture PDF locale {url}</p>}));
import {accesLivreAvecCopie,garderLivreSurAppareil} from '@/lib/livre-hors-ligne-service';
import {definirCompteCopies,enregistrerEditionLocale,lireEditionLocale} from '@/lib/livre-hors-ligne';
import {LivreHorsLigne} from '@/components/LivreHorsLigne';
import {Bibliotheque} from '@/routes/bibliotheque';
import {AudioLivrePermanent} from '@/components/AudioLivrePermanent';
import {LivreFormatAcces} from '@/components/LivreFormatAcces';
const aucun={pdf_fr:false,pdf_en:false,audio_fr:false,audio_en:false};
const bytes=(s='secret')=>new TextEncoder().encode(s).buffer;
async function copie(format:'pdf'|'audio'='pdf',langue:'fr'|'en'='fr'){definirCompteCopies('A');return enregistrerEditionLocale('A',format,langue,format==='pdf'?[`pdf/${langue}/livre.pdf`]:['03','02','04','01','05','06'].map(p=>`audio/${langue}/${p}.mp3`),async()=>bytes(),new AbortController().signal,()=>{});}
beforeEach(()=>{
 localStorage.clear();sessionStorage.clear();Object.values(m).forEach(f=>f.mockReset());vi.stubGlobal('indexedDB',new IDBFactory());vi.stubGlobal('crypto',webcrypto);vi.stubGlobal('MessageChannel',Canal);
 Object.defineProperty(navigator,'onLine',{configurable:true,value:true});Object.defineProperty(navigator,'serviceWorker',{configurable:true,value:{ready:Promise.resolve({active:{postMessage:(_data:unknown,ports:MessagePort[])=>ports[0]!.postMessage({ok:true})}})}});
 m.session.mockResolvedValue({data:{session:{user:{id:'A'}}}});m.rpc.mockResolvedValue({data:aucun});m.droits.mockResolvedValue({...aucun,pdf_fr:true,audio_fr:true});m.lien.mockImplementation(async p=>'https://coffre/'+p);m.pistes.mockResolvedValue(['03.mp3','02.mp3','04.mp3','01.mp3','05.mp3','06.mp3']);
 vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:copie-locale');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});vi.spyOn(HTMLMediaElement.prototype,'load').mockImplementation(()=>{});vi.spyOn(HTMLMediaElement.prototype,'play').mockResolvedValue();vi.spyOn(HTMLMediaElement.prototype,'pause').mockImplementation(()=>{});
});
afterEach(()=>{cleanup();vi.restoreAllMocks();Reflect.deleteProperty(navigator,'serviceWorker');Object.defineProperty(navigator,'onLine',{configurable:true,value:true});});
it('un abonnement ouvre la lecture en ligne mais aucun bouton de copie ni téléchargement',async()=>{
 render(<LivreHorsLigne compte="A" format="pdf" langue="fr"/>);await waitFor(()=>expect(m.rpc).toHaveBeenCalledWith('mes_achats_livres'));expect(screen.queryByRole('button',{name:'Garder dans SÉNEVÉ'})).toBeNull();
 await expect(garderLivreSurAppareil('A','pdf','fr',new AbortController().signal,()=>{})).rejects.toThrow('achat_requis');expect(m.lien).not.toHaveBeenCalled();expect(fetch).not.toHaveBeenCalled();
});
it('un acheteur garde le PDF chiffré dans l’application puis voit le statut prêt, sans lien d’export',async()=>{
 m.rpc.mockResolvedValue({data:{...aucun,pdf_fr:true}});vi.stubGlobal('fetch',vi.fn(async()=>new Response(bytes('%PDF-1.7 contenu'))));
 const view=render(<LivreHorsLigne compte="A" format="pdf" langue="fr"/>);fireEvent.click(await screen.findByRole('button',{name:'Garder dans SÉNEVÉ'}));
 expect(await screen.findByRole('heading',{name:'Disponible sans Internet'})).toBeInTheDocument();expect((await lireEditionLocale('A','pdf','fr'))?.chemins).toEqual(['pdf/fr/livre.pdf']);expect(view.container.querySelector('a[download]')).toBeNull();
 expect(m.lien).toHaveBeenCalledWith('pdf/fr/livre.pdf',3600);expect(fetch).toHaveBeenCalledWith('https://coffre/pdf/fr/livre.pdf',expect.objectContaining({cache:'no-store',credentials:'omit'}));
 fireEvent.click(screen.getByRole('button',{name:'Retirer de cet appareil'}));await waitFor(()=>expect(screen.queryByRole('heading',{name:'Disponible sans Internet'})).toBeNull());expect(await lireEditionLocale('A','pdf','fr')).toBeNull();
});
it('sans Internet et même avec une session JWT expirée, relit le PDF copié sans requête Auth ou réseau',async()=>{
 await copie();Object.defineProperty(navigator,'onLine',{configurable:true,value:false});m.session.mockRejectedValue(Error('ne doit pas être appelé'));
 render(<MemoryRouter><LivreFormatAcces format="pdf" langue="fr"/></MemoryRouter>);expect(await screen.findByText('Lecture PDF locale blob:copie-locale')).toBeInTheDocument();expect(m.session).not.toHaveBeenCalled();expect(m.rpc).not.toHaveBeenCalled();expect(m.lien).not.toHaveBeenCalled();expect(fetch).not.toHaveBeenCalled();
});
it('sans Internet, ouvre et enchaîne aussi les MP3 achetés à partir des copies chiffrées',async()=>{
 await copie('audio');Object.defineProperty(navigator,'onLine',{configurable:true,value:false});const view=render(<MemoryRouter><LivreFormatAcces format="audio" langue="fr"/></MemoryRouter>);
 await screen.findByRole('region',{name:'Écouter le livre'});await waitFor(()=>expect(view.container.querySelector('audio')).toHaveAttribute('src','blob:copie-locale'));const a=view.container.querySelector('audio')!;
 await act(async()=>{fireEvent.ended(a);});await waitFor(()=>expect(view.container.querySelector('.la-titre')).toHaveTextContent('Préface'));
 expect(m.session).not.toHaveBeenCalled();expect(m.lien).not.toHaveBeenCalled();expect(m.pistes).not.toHaveBeenCalled();expect(fetch).not.toHaveBeenCalled();
});
it('une copie française ne donne pas accès à l’anglais ni à un autre format',async()=>{
 await copie();Object.defineProperty(navigator,'onLine',{configurable:true,value:false});const a=await accesLivreAvecCopie();expect(a.droits).toEqual({...aucun,pdf_fr:true});
});
it('si le réseau est annoncé disponible mais ne répond pas, utilise une copie existante',async()=>{
 await copie();m.session.mockRejectedValue(new TypeError('Failed to fetch'));expect((await accesLivreAvecCopie()).droits.pdf_fr).toBe(true);
});
it('au retour du réseau, un achat révoqué retire la copie et ne garde que l’accès en ligne',async()=>{
 await copie();expect(await lireEditionLocale('A','pdf','fr')).toBeTruthy();const a=await accesLivreAvecCopie();expect(a.droits.pdf_fr).toBe(true);expect(await lireEditionLocale('A','pdf','fr')).toBeNull();
});
it('une réponse Auth interdite ne réactive pas une ancienne copie',async()=>{
 await copie();m.session.mockRejectedValue({status:401});await expect(accesLivreAvecCopie()).rejects.toEqual({status:401});
});
it('ne garde pas l’anglais quand seul le PDF français a été acheté',async()=>{
 m.rpc.mockResolvedValue({data:{...aucun,pdf_fr:true}});await expect(garderLivreSurAppareil('A','pdf','en',new AbortController().signal,()=>{})).rejects.toThrow('achat_requis');expect(fetch).not.toHaveBeenCalled();
});

it('le lecteur PDF bascule immédiatement vers la copie prête sans recharger la page',async()=>{
 m.rpc.mockResolvedValue({data:{...aucun,pdf_fr:true}});vi.stubGlobal('fetch',vi.fn(async()=>new Response(bytes('%PDF-1.7 contenu'))));
 render(<MemoryRouter><LivreFormatAcces format="pdf" langue="fr"/></MemoryRouter>);expect(await screen.findByText('Lecture PDF locale https://coffre/pdf/fr/livre.pdf')).toBeInTheDocument();
 fireEvent.click(await screen.findByRole('button',{name:'Garder dans SÉNEVÉ'}));expect(await screen.findByText('Lecture PDF locale blob:copie-locale')).toBeInTheDocument();
});

it('l’audio déjà en lecture bascule vers la copie prête sur le même élément et conserve la position',async()=>{
 m.rpc.mockResolvedValue({data:{...aucun,audio_fr:true}});vi.stubGlobal('fetch',vi.fn(async()=>new Response(bytes('MP3 contenu'))));
 const view=render(<MemoryRouter><LivreFormatAcces format="audio" langue="fr"/></MemoryRouter>);await screen.findByRole('region',{name:'Écouter le livre'});await waitFor(()=>expect(view.container.querySelector('audio')).toHaveAttribute('src','https://coffre/audio/fr/03.mp3'));
 const a=view.container.querySelector('audio')!;Object.defineProperty(a,'duration',{configurable:true,value:120});fireEvent.loadedMetadata(a);a.currentTime=37;Object.defineProperty(a,'paused',{configurable:true,value:false});fireEvent.play(a);
 fireEvent.click(await screen.findByRole('button',{name:'Garder dans SÉNEVÉ'}));await waitFor(()=>expect(a).toHaveAttribute('src','blob:copie-locale'));a.currentTime=0;fireEvent.loadedMetadata(a);
 expect(a.currentTime).toBe(37);expect(view.container.querySelector('audio')).toBe(a);
 Object.defineProperty(navigator,'onLine',{configurable:true,value:false});const nombre=vi.mocked(fetch).mock.calls.length;await act(async()=>{fireEvent.ended(a);});await waitFor(()=>expect(view.container.querySelector('.la-titre')).toHaveTextContent('Préface'));expect(fetch).toHaveBeenCalledTimes(nombre);
});

it('Annuler interrompt aussi la préparation de l’application sans attendre son délai',async()=>{
 m.rpc.mockResolvedValue({data:{...aucun,pdf_fr:true}});Object.defineProperty(navigator,'serviceWorker',{configurable:true,value:{ready:new Promise(()=>{})}});
 const c=new AbortController(),travail=garderLivreSurAppareil('A','pdf','fr',c.signal,()=>{});await act(async()=>{});c.abort();await expect(travail).rejects.toThrow();expect(await lireEditionLocale('A','pdf','fr')).toBeNull();expect(fetch).not.toHaveBeenCalled();
});

it('un refus d’accès confirmé ne retombe pas sur une ancienne copie si la seconde vérification échoue',async()=>{
 await copie();m.droits.mockResolvedValue(aucun);m.rpc.mockRejectedValue(Error('serveur indisponible'));await expect(accesLivreAvecCopie()).rejects.toThrow();expect(await lireEditionLocale('A','pdf','fr')).toBeNull();
});

it('une déconnexion pendant la vérification de l’achat empêche de préparer une copie',async()=>{
 m.rpc.mockResolvedValue({data:{...aucun,pdf_fr:true}});m.session.mockResolvedValueOnce({data:{session:{user:{id:'A'}}}}).mockResolvedValueOnce({data:{session:null}});
 await expect(garderLivreSurAppareil('A','pdf','fr',new AbortController().signal,()=>{})).rejects.toThrow('compte_change');expect(fetch).not.toHaveBeenCalled();
});

it('la vraie page Bibliothèque ouvre le PDF sans réseau',async()=>{
 await copie();Object.defineProperty(navigator,'onLine',{configurable:true,value:false});render(<MemoryRouter><Bibliotheque detail format="pdf"/></MemoryRouter>);
 expect(await screen.findByText('Lecture PDF locale blob:copie-locale')).toBeInTheDocument();expect(m.session).not.toHaveBeenCalled();expect(m.rpc).not.toHaveBeenCalled();
});

it('la vraie page audio et le lecteur permanent se restaurent hors connexion après navigation et redémarrage',async()=>{
 await copie('audio');Object.defineProperty(navigator,'onLine',{configurable:true,value:false});
 const app=(chemin:string)=><MemoryRouter initialEntries={[chemin]}><AudioLivrePermanent><Routes><Route path="/livre/audio" element={<Bibliotheque detail format="audio"/>}/><Route path="/bibliotheque" element={<Link to="/livre/audio">Livre audio</Link>}/></Routes></AudioLivrePermanent></MemoryRouter>;
 const view=render(app('/livre/audio'));await screen.findByRole('region',{name:'Écouter le livre'});await waitFor(()=>expect(view.container.querySelector('audio')).toHaveAttribute('src','blob:copie-locale'));const a=view.container.querySelector('audio')!;
 Object.defineProperty(a,'duration',{configurable:true,value:120});fireEvent.loadedMetadata(a);a.currentTime=37;fireEvent.timeUpdate(a);fireEvent.click(screen.getByRole('link',{name:'Bibliothèque',exact:true}));await screen.findByRole('complementary',{name:'Mini-lecteur du livre audio'});expect(view.container.querySelector('audio')).toBe(a);view.unmount();
 const retour=render(app('/bibliotheque'));await screen.findByRole('complementary',{name:'Mini-lecteur du livre audio'});await waitFor(()=>expect(retour.container.querySelector('audio')).toHaveAttribute('src','blob:copie-locale'));const nouveau=retour.container.querySelector('audio')!;Object.defineProperty(nouveau,'duration',{configurable:true,value:120});fireEvent.loadedMetadata(nouveau);expect(nouveau.currentTime).toBe(37);
 expect(m.session).not.toHaveBeenCalled();expect(m.rpc).not.toHaveBeenCalled();expect(m.lien).not.toHaveBeenCalled();expect(fetch).not.toHaveBeenCalled();
});
