import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {Link,MemoryRouter,Route,Routes} from 'react-router-dom';
import {AudioLivrePermanent} from '@/components/AudioLivrePermanent';
import {LivreFormatAcces} from '@/components/LivreFormatAcces';
const m=vi.hoisted(()=>({session:vi.fn(),droits:vi.fn(),lien:vi.fn(),pistes:vi.fn(),auth:vi.fn()}));
vi.mock('@/lib/livre-fichiers',async orig=>({...(await orig<typeof import('@/lib/livre-fichiers')>()),chargerMesLivres:m.droits,lienLivre:m.lien,pistesAudio:m.pistes}));
vi.mock('@/lib/supabase',()=>({supabase:{auth:{getSession:m.session,onAuthStateChange:m.auth}}}));
const aucun={pdf_fr:false,pdf_en:false,audio_fr:false,audio_en:false};
const cleSession='seneve:livre-audio:session:v1';
const afficher=(chemin='/livre/audio',langue:'fr'|'en'='fr')=>render(<MemoryRouter initialEntries={[chemin]}><AudioLivrePermanent><Link to="/bibliotheque">Bibliothèque</Link><Routes><Route path="/livre/audio" element={<LivreFormatAcces format="audio" langue={langue}/>}/><Route path="/bibliotheque" element={<h1>Bibliothèque</h1>}/></Routes></AudioLivrePermanent></MemoryRouter>);
beforeEach(()=>{
 localStorage.clear();sessionStorage.clear();Object.values(m).forEach(f=>f.mockReset());
 // Depuis le 17/12/2026, l'extrait demande un compte : par défaut, un compte connecté sans achat.
 m.session.mockResolvedValue({data:{session:{user:{id:'u1'}}}});m.droits.mockResolvedValue(aucun);
 m.auth.mockReturnValue({data:{subscription:{unsubscribe:vi.fn()}}});
 m.lien.mockImplementation(async(c:string)=>'https://coffre/'+c);m.pistes.mockResolvedValue(['01.mp3','02.mp3','03.mp3','04.mp3','05.mp3']);
 vi.spyOn(HTMLMediaElement.prototype,'load').mockImplementation(function(this:HTMLMediaElement){this.currentTime=0;Object.defineProperty(this,'paused',{configurable:true,value:true});});
 vi.spyOn(HTMLMediaElement.prototype,'play').mockImplementation(function(this:HTMLMediaElement){Object.defineProperty(this,'paused',{configurable:true,value:false});return Promise.resolve().then(()=>{fireEvent.play(this);});});
 vi.spyOn(HTMLMediaElement.prototype,'pause').mockImplementation(function(this:HTMLMediaElement){Object.defineProperty(this,'paused',{configurable:true,value:true});queueMicrotask(()=>fireEvent.pause(this));});
});
afterEach(()=>{cleanup();vi.restoreAllMocks();});
async function audioPret(container:HTMLElement){await waitFor(()=>expect(container.querySelector('audio')).toHaveAttribute('src'));const a=container.querySelector('audio')!;Object.defineProperty(a,'duration',{configurable:true,value:120});fireEvent.loadedMetadata(a);return a;}

for(const compte of [true])it(`extrait ${compte?'connecté':'public'} : navigation aller-retour sans interrompre le même audio`,async()=>{
 if(compte)m.session.mockResolvedValue({data:{session:{user:{id:'u1'}}}});
 const view=afficher();await screen.findByRole('region',{name:'Extrait audio gratuit'});const a=await audioPret(view.container);
 fireEvent.click(screen.getByRole('button',{name:'Lecture'}));a.currentTime=37;fireEvent.timeUpdate(a);
 await act(async()=>fireEvent.click(screen.getByRole('link',{name:'Bibliothèque'})));await screen.findByRole('complementary',{name:'Mini-lecteur du livre audio'});
 expect(view.container.querySelector('audio')).toBe(a);expect(a.currentTime).toBe(37);expect(a.paused).toBe(false);
 fireEvent.click(screen.getByRole('link',{name:'Ouvrir le lecteur audio'}));await screen.findByRole('region',{name:'Extrait audio gratuit'});
 expect(view.container.querySelector('audio')).toBe(a);expect(a.currentTime).toBe(37);expect(a.paused).toBe(false);
 expect(view.container.querySelectorAll('.la-pistes button')).toHaveLength(5);expect(m.lien).not.toHaveBeenCalled();expect(m.pistes).not.toHaveBeenCalled();
 // La déconnexion initiale d'un visiteur anonyme ne doit pas fermer son extrait.
 if(!compte){act(()=>m.auth.mock.calls.at(-1)![0]('INITIAL_SESSION',null));expect(view.container.querySelector('audio')).toBe(a);}
});

it('après rechargement sur une autre page, retrouve piste, position, vitesse et lecture de l’extrait',async()=>{
 const view=afficher();await screen.findByRole('region',{name:'Extrait audio gratuit'});
 fireEvent.click(screen.getByRole('button',{name:/02 Préface/}));const a=await audioPret(view.container);
 fireEvent.change(screen.getByLabelText('Vitesse'),{target:{value:'1.5'}});a.currentTime=43;fireEvent.timeUpdate(a);
 fireEvent.click(screen.getByRole('link',{name:'Bibliothèque'}));fireEvent(window,new Event('pagehide'));view.unmount();
 const retour=afficher('/bibliotheque');await screen.findByRole('complementary',{name:'Mini-lecteur du livre audio'});const nouveau=await audioPret(retour.container);
 expect(nouveau.src).toContain('/livres-apercus/audio/fr/02.mp3');expect(nouveau.currentTime).toBe(43);expect(nouveau.playbackRate).toBe(1.5);
 await waitFor(()=>expect(nouveau.paused).toBe(false));expect(m.lien).not.toHaveBeenCalled();
 await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Fermer le mini-lecteur'})));expect(retour.container.querySelector('audio')).toBeNull();expect(sessionStorage.getItem(cleSession)).toBeNull();
 retour.unmount();const ferme=afficher('/bibliotheque');await act(async()=>{});expect(ferme.container.querySelector('audio')).toBeNull();
});

it('si le navigateur refuse la reprise automatique, conserve la position et permet Lecture',async()=>{
 sessionStorage.setItem(cleSession,JSON.stringify({userId:'u1',langue:'en',preview:true}));
 localStorage.setItem('seneve:livre-audio:apercu:v1:u1:en',JSON.stringify({piste:'04.mp3',temps:29,lecture:true}));
 vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(new DOMException('Gesture required','NotAllowedError'));
 const view=afficher('/bibliotheque','en');await screen.findByRole('complementary',{name:'Audiobook mini player'});const a=await audioPret(view.container);
 expect(a.currentTime).toBe(29);expect(a.src).toContain('/audio/en/04.mp3');
 await act(async()=>{});fireEvent.click(screen.getByRole('button',{name:'Play'}));await waitFor(()=>expect(a.paused).toBe(false));
});

it('un état local falsifié ne permet pas de lancer une piste payante dans l’extrait',async()=>{
 sessionStorage.setItem(cleSession,JSON.stringify({userId:'u1',langue:'fr',preview:true}));
 localStorage.setItem('seneve:livre-audio:apercu:v1:u1:fr',JSON.stringify({piste:'06.mp3',temps:45,lecture:true}));
 const view=afficher('/bibliotheque');await screen.findByRole('complementary',{name:'Mini-lecteur du livre audio'});const a=await audioPret(view.container);
 expect(a.src).toContain('/audio/fr/03.mp3');expect(a.currentTime).toBe(0);expect(m.lien).not.toHaveBeenCalled();
});

it('la restauration du livre complet revérifie les achats avant tout lien privé',async()=>{
 m.session.mockResolvedValue({data:{session:{user:{id:'u1'}}}});
 sessionStorage.setItem(cleSession,JSON.stringify({userId:'u1',langue:'fr',preview:false}));
 const view=afficher('/bibliotheque');await waitFor(()=>expect(m.droits).toHaveBeenCalled());await act(async()=>{});
 expect(view.container.querySelector('audio')).toBeNull();expect(m.lien).not.toHaveBeenCalled();
});

it('un acheteur retrouve le mini-lecteur complet après actualisation, un autre compte ne le récupère pas',async()=>{
 m.session.mockResolvedValue({data:{session:{user:{id:'u1'}}}});m.droits.mockResolvedValue({...aucun,audio_fr:true});
 sessionStorage.setItem(cleSession,JSON.stringify({userId:'u1',langue:'fr',preview:false}));
 localStorage.setItem('seneve:livre-audio:v1:u1:fr',JSON.stringify({piste:'05.mp3',temps:51,lecture:false}));
 const view=afficher('/bibliotheque');await screen.findByRole('complementary',{name:'Mini-lecteur du livre audio'});const a=await audioPret(view.container);
 expect(a.src).toBe('https://coffre/audio/fr/05.mp3');expect(a.currentTime).toBe(51);expect(a.paused).toBe(true);view.unmount();
 m.session.mockResolvedValue({data:{session:{user:{id:'u2'}}}});m.lien.mockClear();const autre=afficher('/bibliotheque');await act(async()=>{});
 expect(autre.container.querySelector('audio')).toBeNull();expect(m.lien).not.toHaveBeenCalled();
});

it('la fin du chapitre 1 gratuit ne lance pas le chapitre 2 payant',async()=>{
 const view=afficher();await screen.findByRole('region',{name:'Extrait audio gratuit'});
 fireEvent.click(screen.getByRole('button',{name:/05 Chapitre 1/}));const a=await audioPret(view.container);fireEvent.ended(a);
 expect(view.container.querySelector('audio')).toBe(a);expect(a.src).toContain('/audio/fr/05.mp3');expect(m.lien).not.toHaveBeenCalled();expect(m.pistes).not.toHaveBeenCalled();
});

it('une déconnexion arrête le lecteur du compte et efface sa restauration',async()=>{
 m.session.mockResolvedValue({data:{session:{user:{id:'u1'}}}});m.droits.mockResolvedValue({...aucun,audio_fr:true});
 const view=afficher();await screen.findByRole('region',{name:'Écouter le livre'});await audioPret(view.container);
 expect(sessionStorage.getItem(cleSession)).toBeTruthy();
 act(()=>m.auth.mock.calls.at(-1)![0]('SIGNED_OUT',null));expect(view.container.querySelector('audio')).toBeNull();expect(sessionStorage.getItem(cleSession)).toBeNull();
});

it('en arrière-plan, les 14 pistes s’enchaînent sur le même audio sans attendre loadedmetadata',async()=>{
 m.session.mockResolvedValue({data:{session:{user:{id:'u1'}}}});m.droits.mockResolvedValue({...aucun,audio_fr:true});
 m.pistes.mockResolvedValue(Array.from({length:14},(_,i)=>String(i+1).padStart(2,'0')+'.mp3'));
 const view=afficher();await screen.findByRole('region',{name:'Écouter le livre'});const a=await audioPret(view.container);
 fireEvent.click(screen.getByRole('button',{name:'Lecture'}));
 await act(async()=>fireEvent.click(screen.getByRole('link',{name:'Bibliothèque'})));await screen.findByRole('complementary',{name:'Mini-lecteur du livre audio'});
 const visibilite=Object.getOwnPropertyDescriptor(document,'visibilityState');Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});
 try{
  fireEvent(document,new Event('visibilitychange'));await act(async()=>{});
  // Deux fins sans laisser React rendre entre les deux : la file doit avancer grâce à ses références.
  act(()=>{fireEvent.ended(a);expect(a.src).toBe('https://coffre/audio/fr/02.mp3');fireEvent.ended(a);expect(a.src).toBe('https://coffre/audio/fr/04.mp3');});
  const suite=['01','05','06','07','08','09','10','11','12','13','14'];
  for(const p of suite){await act(async()=>{});expect(m.lien).toHaveBeenCalledWith('audio/fr/'+p+'.mp3',10800);const lectures=vi.mocked(a.play).mock.calls.length;
   fireEvent.ended(a);expect(view.container.querySelector('audio')).toBe(a);expect(a.src).toBe('https://coffre/audio/fr/'+p+'.mp3');expect(a.play).toHaveBeenCalledTimes(lectures+1);expect(a.paused).toBe(false);
  }
  const lectures=vi.mocked(a.play).mock.calls.length;fireEvent.ended(a);expect(a.play).toHaveBeenCalledTimes(lectures);expect(view.container.querySelector('audio')).toBe(a);
 }finally{if(visibilite)Object.defineProperty(document,'visibilityState',visibilite);else Reflect.deleteProperty(document,'visibilityState');}
});

for(const langue of ['fr','en'] as const)it(`l’extrait ${langue} enchaîne l’ouverture et le chapitre 1 complet, sans lien payant`,async()=>{
 const view=afficher('/livre/audio',langue);await screen.findByRole('region',{name:langue==='en'?'Free audio preview':'Extrait audio gratuit'});const a=await audioPret(view.container);fireEvent.click(screen.getByRole('button',{name:langue==='en'?'Play':'Lecture'}));
 for(const p of ['02','04','01','05']){const lectures=vi.mocked(a.play).mock.calls.length;fireEvent.ended(a);expect(view.container.querySelector('audio')).toBe(a);expect(a.src).toContain('/audio/'+langue+'/'+p+'.mp3');expect(a.play).toHaveBeenCalledTimes(lectures+1);}
 const lectures=vi.mocked(a.play).mock.calls.length;fireEvent.ended(a);expect(a.play).toHaveBeenCalledTimes(lectures);expect(m.lien).not.toHaveBeenCalled();
});

it('la préparation renouvelle les liens suivants avant leur expiration pendant une longue écoute',async()=>{
 const debut=Date.now();vi.spyOn(Date,'now').mockReturnValue(debut);
 m.session.mockResolvedValue({data:{session:{user:{id:'u1'}}}});m.droits.mockResolvedValue({...aucun,audio_fr:true});
 let numero=0;m.lien.mockImplementation(async(c:string)=>'https://coffre/'+c+'?lien='+ ++numero);
 const view=afficher();await screen.findByRole('region',{name:'Écouter le livre'});const a=await audioPret(view.container);await act(async()=>{});
 expect(m.lien.mock.calls.filter(c=>c[0]==='audio/fr/02.mp3')).toHaveLength(1);
 vi.mocked(Date.now).mockReturnValue(debut+10800000);a.currentTime=60;fireEvent.timeUpdate(a);await act(async()=>{});
 expect(m.lien.mock.calls.filter(c=>c[0]==='audio/fr/02.mp3')).toHaveLength(2);
 const appels=m.lien.mock.calls.length;fireEvent.ended(a);expect(a.src).toContain('/audio/fr/02.mp3?lien=');expect(m.lien.mock.calls.filter(c=>c[0]==='audio/fr/02.mp3')).toHaveLength(2);expect(m.lien.mock.calls.length).toBeGreaterThanOrEqual(appels);
});

it('un lien arrivé en retard ne remplace pas une piste choisie plus récemment',async()=>{
 m.session.mockResolvedValue({data:{session:{user:{id:'u1'}}}});m.droits.mockResolvedValue({...aucun,audio_fr:true});m.pistes.mockResolvedValue(['01.mp3','02.mp3','03.mp3','04.mp3','05.mp3','06.mp3']);
 let terminer!: (url:string)=>void;const retard=new Promise<string>(resolve=>{terminer=resolve;});m.lien.mockImplementation((c:string)=>c==='audio/fr/05.mp3'?retard:Promise.resolve('https://coffre/'+c));
 const view=afficher();await screen.findByRole('region',{name:'Écouter le livre'});const a=await audioPret(view.container);
 fireEvent.click(screen.getByRole('button',{name:/05 Chapitre 1/}));fireEvent.click(screen.getByRole('button',{name:/06 Chapitre 2/}));
 await waitFor(()=>expect(a.src).toBe('https://coffre/audio/fr/06.mp3'));await act(async()=>terminer('https://coffre/audio/fr/05.mp3'));
 expect(a.src).toBe('https://coffre/audio/fr/06.mp3');expect(view.container.querySelector('audio')).toBe(a);
});

it('le minuteur Fin de piste conserve volontairement l’arrêt à la fin du chapitre',async()=>{
 const view=afficher();await screen.findByRole('region',{name:'Extrait audio gratuit'});const a=await audioPret(view.container);fireEvent.click(screen.getByRole('button',{name:'Lecture'}));
 await act(async()=>fireEvent.change(screen.getByLabelText('Minuteur'),{target:{value:'end'}}));const lectures=vi.mocked(a.play).mock.calls.length;fireEvent.ended(a);
 expect(a.src).toContain('/audio/fr/03.mp3');expect(a.play).toHaveBeenCalledTimes(lectures);
});

it('les commandes et métadonnées système restent actives entre les pistes',async()=>{
 const avant=Object.getOwnPropertyDescriptor(navigator,'mediaSession'),metadataAvant=globalThis.MediaMetadata;
 const systeme={metadata:null as unknown,setActionHandler:vi.fn()};Object.defineProperty(navigator,'mediaSession',{configurable:true,value:systeme});
 vi.stubGlobal('MediaMetadata',class {constructor(public donnees:unknown){}});
 try{
  const view=afficher();await screen.findByRole('region',{name:'Extrait audio gratuit'});const a=await audioPret(view.container);await waitFor(()=>expect(systeme.metadata).toBeTruthy());const metadata=systeme.metadata;
  fireEvent.click(screen.getByRole('button',{name:'Lecture'}));fireEvent.ended(a);fireEvent.ended(a);await act(async()=>{});
  expect(systeme.metadata).toBe(metadata);expect(systeme.setActionHandler.mock.calls.filter(c=>c[1]===null)).toHaveLength(0);
 }finally{cleanup();if(avant)Object.defineProperty(navigator,'mediaSession',avant);else Reflect.deleteProperty(navigator,'mediaSession');if(metadataAvant)vi.stubGlobal('MediaMetadata',metadataAvant);else Reflect.deleteProperty(globalThis,'MediaMetadata');}
});

it('sans compte, un extrait gardé dans le navigateur ne se relance pas (compte requis depuis le 17/12/2026)',async()=>{
 m.session.mockResolvedValue({data:{session:null}});
 sessionStorage.setItem(cleSession,JSON.stringify({userId:'apercu-public',langue:'fr',preview:true}));
 const view=afficher('/bibliotheque');await act(async()=>{await new Promise(r=>setTimeout(r,50));});
 expect(screen.queryByRole('complementary',{name:'Mini-lecteur du livre audio'})).toBeNull();expect(view.container.querySelector('audio')).toBeNull();
});
