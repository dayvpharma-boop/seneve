import {afterEach,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,cleanup,within,waitFor} from '@testing-library/react';
import {MemoryRouter,Route,Routes} from 'react-router-dom';
import {Bibliotheque} from '@/routes/bibliotheque';
import {LIVRE} from '@/lib/livre';
// Aperçus gratuits du livre ; ici, un compte sans achat.
vi.mock('@/lib/livre-fichiers',async orig=>({...(await orig<typeof import('@/lib/livre-fichiers')>()),chargerMesLivres:async()=>({pdf_fr:false,pdf_en:false,audio_fr:false,audio_en:false}),lienLivre:vi.fn(),pistesAudio:vi.fn()}));
const etat=vi.hoisted(()=>({session:null as null|{user:{id:string}}}));
vi.mock('@/lib/supabase',()=>({supabase:{auth:{getSession:async()=>({data:{session:etat.session}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe:()=>undefined}}})}}}));
afterEach(()=>{cleanup();etat.session=null;});
// Depuis le 17/12/2026, l'extrait demande un compte SÉNEVÉ : les aperçus se testent avec un compte connecté sans achat.
const connecte=()=>{etat.session={user:{id:'u1'}};};
function afficher(chemin='/bibliotheque'){return render(<MemoryRouter initialEntries={[chemin]}><Routes><Route path="/bibliotheque" element={<Bibliotheque/>}/><Route path="/livre" element={<Bibliotheque detail/>}/><Route path="/livre/audio" element={<Bibliotheque detail format="audio"/>}/><Route path="/livre/pdf" element={<Bibliotheque detail format="pdf"/>}/></Routes></MemoryRouter>);}
it('le catalogue reste consultable sans compte et ne prétend pas à un achat',()=>{afficher();expect(screen.getByRole('heading',{name:'Ma bibliothèque'})).toBeTruthy();expect(screen.queryByText(/acheté|acquis|accès actif/i)).toBeNull();expect(screen.getByRole('link',{name:'Consulter mes accès'}).getAttribute('href')).toBe('/acces');});
it('les filtres changent réellement les formats présentés et gardent la langue',()=>{afficher('/bibliotheque?lang=en');fireEvent.click(screen.getByRole('button',{name:'Audio'}));expect(screen.getByRole('link',{name:/Listen to the excerpt Free: opening and Chapter 1/}).getAttribute('href')).toBe('/livre/audio?lang=en');expect(screen.queryByRole('link',{name:/Read the excerpt Free: the first pages/})).toBeNull();fireEvent.click(screen.getByRole('button',{name:'PDF'}));expect(screen.queryByRole('link',{name:/Listen to the excerpt Free: opening and Chapter 1/})).toBeNull();expect(screen.getByRole('button',{name:'PDF'}).getAttribute('aria-pressed')).toBe('true');});
it('le détail présente le sommaire complet, chaque partie ouvrant le livre à sa page',()=>{const{container}=afficher('/livre');expect(within(screen.getByRole('heading',{name:'Sommaire de l’enseignement'}).closest('section')!).getAllByRole('listitem')).toHaveLength(18);for(const c of LIVRE.chapitres)expect(screen.getByRole('heading',{name:new RegExp(`— ${c.titre}$`)})).toBeTruthy();expect(screen.getByRole('link',{name:/Chapitre 2 — La dîme/})).toHaveAttribute('href','/livre/pdf?page=41');expect(screen.getByRole('link',{name:/Annexe 4/})).toHaveAttribute('href','/livre/pdf?page=174');expect(container.querySelector('audio,iframe,object')).toBeNull();expect(screen.getByRole('link',{name:'Écouter le livre'})).toHaveAttribute('href','/livre/audio');expect(screen.getByRole('link',{name:'Lire le livre'})).toHaveAttribute('href','/livre/pdf');expect(screen.queryByText(/vos achats|acquis|abonnement confirmé/i)).toBeNull();});
it('sans compte, le PDF demande de créer un compte, sans lien public ni téléchargement',async()=>{const{container}=afficher('/livre/pdf');expect(await screen.findByRole('heading',{name:'Crée ton compte pour lire l’extrait'})).toBeTruthy();expect(screen.getByRole('link',{name:/Créer mon compte/})).toHaveAttribute('href','/connexion?suite=livre-pdf');expect(screen.getByRole('link',{name:'J’ai déjà un compte'})).toHaveAttribute('href','/connexion?mode=signin&suite=livre-pdf');expect(container.querySelector('[download],iframe,object')).toBeNull();expect(container.querySelector('a[href$=".pdf"]')).toBeNull();expect(screen.getByRole('link',{name:'Une question sur ce format ? →'}).getAttribute('href')).toBe('/aide?motif=livre-pdf');});
it('sans compte, le livre audio ne joue rien et demande de créer un compte',async()=>{const{container}=afficher('/livre/audio');expect(await screen.findByRole('heading',{name:'Crée ton compte pour écouter l’extrait'})).toBeTruthy();expect(container.querySelector('audio')).toBeNull();expect(screen.queryByRole('region',{name:'Extrait audio gratuit'})).toBeNull();expect(screen.getByRole('link',{name:/Créer mon compte/})).toHaveAttribute('href','/connexion?suite=livre-audio');});
it('compte sans achat : le livre audio propose l’ouverture et le chapitre 1 complet, puis verrouille les six suivants',async()=>{connecte();const{container}=afficher('/livre/audio');expect(await screen.findByRole('region',{name:'Extrait audio gratuit'})).toBeTruthy();expect(screen.getByRole('heading',{name:'Réservé aux acheteurs'})).toBeTruthy();expect(container.querySelectorAll('.la-pistes li')).toHaveLength(5);expect(container.querySelectorAll('.la-apercu-verrouille li')).toHaveLength(6);expect(screen.getByText(/Chapitre 1 — Chercher premièrement le Royaume de Dieu/)).toBeTruthy();expect(container.querySelectorAll('.la-pistes button')).toHaveLength(5);});
it('le lien du catalogue ouvre le détail approuvé',()=>{afficher();fireEvent.click(screen.getByRole('link',{name:/Découvrir le livre/}));expect(screen.getByRole('heading',{name:'Sommaire de l’enseignement'})).toBeTruthy();expect(screen.getByRole('link',{name:'Revenir à la bibliothèque'})).toBeTruthy();});
it('les anglophones voient l’édition anglaise et ses vrais chapitres',()=>{afficher('/livre?lang=en');expect(screen.getByRole('heading',{level:1,name:'Stop Begging for Miracles'})).toBeTruthy();const sommaire=within(screen.getByRole('heading',{name:'Contents'}).closest('section')!);expect(sommaire.getAllByRole('listitem')).toHaveLength(18);expect(sommaire.getByText('Chapter 1 — Seek First the Kingdom of God')).toBeTruthy();expect(sommaire.getByText('Chapter 7 — Led by the Spirit, Not by Urgency')).toBeTruthy();expect(sommaire.getByRole('link',{name:/Chapter 2 — Tithes/})).toHaveAttribute('href','/livre/pdf?page=38&lang=en');expect(screen.getByText('“God does not examine your dreams. He examines your habits.”')).toBeTruthy();expect(screen.queryByText(LIVRE.titre)).toBeNull();});

it('sans réseau, le catalogue et les filtres restent consultables sans activer de lecteur',()=>{
 Object.defineProperty(navigator,'onLine',{configurable:true,value:false});
 try{const {container}=afficher('/bibliotheque?lang=en');expect(screen.getByRole('status')).toHaveTextContent('Offline library');fireEvent.click(screen.getByRole('button',{name:'PDF'}));expect(screen.getByRole('link',{name:/Read the excerpt Free: the first pages/})).toHaveAttribute('href','/livre/pdf?lang=en');expect(container.querySelector('audio,iframe')).toBeNull();expect(screen.queryByText(/purchased|active access/i)).toBeNull();}finally{Object.defineProperty(navigator,'onLine',{configurable:true,value:true});}
});

it('la page audio anglaise conserve l’aide, ouvre le chapitre 1 et réserve les six suivants',async()=>{
 connecte();
 const {container}=afficher('/livre/audio?lang=en');
 expect(document.title).toBe('Audiobook · Stop Begging for Miracles — SÉNEVÉ');
 expect(screen.getByRole('link',{name:'Back to library'})).toHaveAttribute('href','/bibliotheque?lang=en');
 expect(screen.getByRole('link',{name:'A question about this format? →'})).toHaveAttribute('href','/aide?motif=livre-audio&lang=en');
 expect(await screen.findByRole('region',{name:'Free audio preview'})).toBeTruthy();
 expect(container.querySelectorAll('.la-pistes li')).toHaveLength(5);
 expect(container.querySelectorAll('.la-apercu-verrouille li')).toHaveLength(6);
 await waitFor(()=>expect(container.querySelector('audio')).toBeTruthy());
 expect(container.querySelector('[download]')).toBeNull();
 expect(screen.queryByText(/access confirmed|activity completed/i)).toBeNull();
});

it('sans compte, le PDF anglais demande un compte et invite aux offres sans exposer de fichier',async()=>{
 const {container}=afficher('/livre/pdf?lang=en');
 expect(document.title).toBe('Digital book · PDF · Stop Begging for Miracles — SÉNEVÉ');
 expect(await screen.findByRole('heading',{name:'Create your account to read the excerpt'})).toBeTruthy();
 expect(screen.getByRole('link',{name:/Create my account/})).toHaveAttribute('href','/connexion?suite=livre-pdf&lang=en');
 expect(screen.getByRole('link',{name:/View the offers/})).toHaveAttribute('href','/offres?lang=en');
 expect(screen.getByRole('link',{name:'A question about this format? →'})).toHaveAttribute('href','/aide?motif=livre-pdf&lang=en');
 expect(container.querySelector('iframe,object,embed,[download],a[href$=".pdf"]')).toBeNull();
 expect(screen.queryByRole('button',{name:/open pdf|resume reading/i})).toBeNull();
});

it('la couverture peinte du livre suit la langue, en petit dans le catalogue comme dans la fiche',()=>{
 afficher();expect(screen.getByRole('img',{name:'Couverture du livre Arrête de mendier des miracles, par Dr Justin Tshims'})).toHaveAttribute('src',expect.stringContaining('illustrations/couverture-livre-fr-v1-683.webp'));cleanup();
 afficher('/livre?lang=en');expect(screen.getByRole('img',{name:/^Cover of Stop Begging for Miracles/})).toHaveAttribute('srcset',expect.stringContaining('couverture-livre-en-v1-200.webp 200w'));
});
it('Habitudes & Défis apparaît dans la bibliothèque comme le livre, dans la langue choisie',()=>{
 afficher();expect(screen.getByRole('heading',{name:'De la graine à l’arbre'})).toBeTruthy();expect(screen.getByRole('img',{name:/^Couverture De la graine à l’arbre/})).toHaveAttribute('src',expect.stringContaining('illustrations/couverture-habitudes-fr-v1-683.webp'));expect(screen.getByRole('link',{name:/Découvrir le parcours/})).toHaveAttribute('href','/habitudes');
 fireEvent.click(screen.getByRole('button',{name:'Audio'}));expect(screen.queryByRole('heading',{name:'De la graine à l’arbre'})).toBeNull();cleanup();
 afficher('/bibliotheque?lang=en');expect(screen.getByRole('heading',{name:'From seed to tree'})).toBeTruthy();expect(screen.getByRole('link',{name:/Discover the journey/})).toHaveAttribute('href','/habitudes?lang=en');
});

it('le lecteur audio gratuit commence par introduction et offre le chapitre 1 dans les deux langues',async()=>{
 connecte();
 let view=afficher('/livre/audio');
 await screen.findByRole('region',{name:'Extrait audio gratuit'});
 let frenchTracks=[...view.container.querySelectorAll('.la-pistes li button')].map(x=>x.textContent);
 expect(frenchTracks.join(' ')).toContain('Introduction — Le problème que ce livre veut résoudre');
 expect(frenchTracks.join(' ')).toContain('Préface');
 expect(frenchTracks.join(' ')).toContain('Prologue — L’homme qui mendiait des miracles');
 expect(frenchTracks.join(' ')).toContain('Note de l’auteur');
 expect(frenchTracks.at(-1)).toContain('Chapitre 1 — Chercher premièrement le Royaume de Dieu');
 expect(view.container.querySelector('.la-apercu-verrouille')).not.toHaveTextContent('Chapitre 1 —');
 expect(view.container.querySelector('.la-apercu-verrouille')).toHaveTextContent('Chapitre 2 — La dîme');
 expect(view.container.querySelectorAll('.la-pistes li')).toHaveLength(5);
 expect(view.container.querySelectorAll('.la-apercu-verrouille li')).toHaveLength(6);
 cleanup();
 view=afficher('/livre/audio?lang=en');
 await screen.findByRole('region',{name:'Free audio preview'});
 const englishTracks=[...view.container.querySelectorAll('.la-pistes li button')].map(x=>x.textContent);
 expect(englishTracks.join(' ')).toContain('Introduction — The problem this book seeks to solve');
 expect(englishTracks.join(' ')).toContain('Preface');
 expect(englishTracks.join(' ')).toContain('Prologue — The Man Who Begged for Miracles');
 expect(englishTracks.join(' ')).toContain('Author’s Note');
 expect(englishTracks.at(-1)).toContain('Chapter 1 — Seek First the Kingdom of God');
 expect(view.container.querySelector('.la-apercu-verrouille')).not.toHaveTextContent('Chapter 1 —');
 expect(view.container.querySelector('.la-apercu-verrouille')).toHaveTextContent('Chapter 2 — Tithes');
 expect(view.container.querySelectorAll('.la-pistes li')).toHaveLength(5);
 expect(view.container.querySelectorAll('.la-apercu-verrouille li')).toHaveLength(6);
});

// Accueil des nouveaux venus (17/12/2026) : la bibliothèque montre l'extrait gratuit et invite à choisir.
it('sans compte, la bibliothèque souhaite la bienvenue et propose de créer un compte qui y ramène',async()=>{
 afficher('/bibliotheque');
 expect(await screen.findByRole('heading',{name:'Bienvenue dans SÉNEVÉ'})).toBeTruthy();
 expect(screen.getByRole('link',{name:/Créer mon compte/})).toHaveAttribute('href','/connexion?suite=bibliotheque');
 expect(screen.getByRole('link',{name:'J’ai déjà un compte'})).toHaveAttribute('href','/connexion?mode=signin&suite=bibliotheque');
 expect(screen.getByRole('link',{name:/Écouter l’extrait Gratuit : ouverture et chapitre 1 · avec un compte/})).toHaveAttribute('href','/livre/audio');
 expect(screen.getByText('Extrait gratuit offert')).toBeTruthy();
});
it('compte sans achat : choix entre écouter et lire l’extrait, et achat du livre complet',async()=>{
 connecte();afficher('/bibliotheque');
 expect(await screen.findByText(/Choisis par où commencer/)).toBeTruthy();
 expect(screen.queryByRole('link',{name:/Créer mon compte/})).toBeNull();
 expect(screen.getByRole('link',{name:/Lire l’extrait Gratuit : les premières pages$/})).toHaveAttribute('href','/livre/pdf');
 expect(screen.getByRole('link',{name:/Acheter le livre complet/})).toHaveAttribute('href','/offres');
});
