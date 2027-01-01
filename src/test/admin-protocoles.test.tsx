import {cleanup,render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
// Contenu FICTIF : les vrais protocoles ne sont jamais dans ce dépôt public.
const CONTENU={sections:[{title:'Cadre et règles de composition',intro:[],subs:[]},{title:'Estomac',intro:[{t:'p',text:'Introduction fictive'}],subs:[{title:'Profil A. Profil fictif',blocks:[{t:'p',text:'Signes : fictifs'}]}]},{title:'Tableau récapitulatif',intro:[],subs:[]}],catalogue:[{n:1,name:'Produit fictif',use:'essai',dose:'1/j'}],catRules:[],durIntro:'',durations:[],qty:[],qtyIntro:'',qtyNote:''};
const m=vi.hoisted(()=>({connecte:true,admin:true,contenu:'ok' as 'ok'|'vide'|'refus',appels:[] as string[]}));
vi.mock('@/lib/supabase',()=>({supabase:{rpc:async(nom:string)=>{m.appels.push(nom);
  if(nom==='staff_me')return{data:{admin:m.admin,roles:m.admin?['administrateur']:[]},error:null};
  if(nom==='staff_gw_contenu')return m.contenu==='ok'?{data:CONTENU,error:null}:{data:null,error:m.contenu==='vide'?{code:'P0002',message:'Les protocoles ne sont pas encore chargés.'}:{code:'42501',message:'Accès réservé aux administrateurs.'}};
  return{data:null,error:null};},
 auth:{getSession:async()=>({data:{session:m.connecte?{user:{id:'FICTIF'}}:null},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe:()=>{}}}})}}}));
import {ProtocolesAdministrateur} from '@/routes/admin-protocoles';
const ouvrir=()=>render(<MemoryRouter><ProtocolesAdministrateur/></MemoryRouter>);
beforeEach(()=>{m.connecte=true;m.admin=true;m.contenu='ok';m.appels=[];});afterEach(cleanup);

it('un membre non administrateur ne reçoit pas les protocoles',async()=>{m.admin=false;ouvrir();expect(await screen.findByRole('alert')).toHaveTextContent('réservée à l’administrateur');expect(m.appels).not.toContain('staff_gw_contenu');expect(screen.queryByTestId('protocoles')).toBeNull();});
it('une personne déconnectée est invitée à se connecter',async()=>{m.connecte=false;ouvrir();const lien=await screen.findByRole('link',{name:'Me connecter'});expect(lien).toHaveAttribute('href','/connexion?mode=signin');expect(m.appels).toEqual([]);});
it('si la base refuse le contenu, la page reste fermée',async()=>{m.contenu='refus';ouvrir();expect(await screen.findByRole('alert')).toHaveTextContent('réservée à l’administrateur');expect(screen.queryByTestId('protocoles')).toBeNull();});
it('signale des protocoles pas encore installés',async()=>{m.contenu='vide';ouvrir();expect(await screen.findByRole('alert')).toHaveTextContent('pas encore installés');});
it('l’administrateur voit les problèmes, les onglets et l’historique, sans bouton Composer',async()=>{ouvrir();const hote=await screen.findByTestId('protocoles');
 await waitFor(()=>expect(hote.shadowRoot?.querySelectorAll('.tile').length).toBeGreaterThan(0));
 const ombre=hote.shadowRoot!;expect(ombre.textContent).toContain('Estomac');expect([...ombre.querySelectorAll('nav.tabs a')].map(a=>a.textContent?.trim())).toEqual(['Protocoles','Catalogue','Règles','Historique','Réglages']);
 expect(ombre.innerHTML).not.toContain('Composer');});
it('sur ordinateur, la page est dans le cadre de l’administration avec le menu Protocoles surligné',async()=>{
 const avant=window.matchMedia;
 window.matchMedia=((q:string)=>({matches:q.includes('1024'),media:q,addEventListener:()=>{},removeEventListener:()=>{},addListener:()=>{},removeListener:()=>{},onchange:null,dispatchEvent:()=>false})) as unknown as typeof window.matchMedia;
 try{ouvrir();const hote=await screen.findByTestId('protocoles');expect(hote).toHaveClass('bureau');
  const actif=screen.getByRole('link',{name:'Protocoles Green World'});expect(actif).toHaveAttribute('aria-current','page');
  expect(screen.getByRole('button',{name:'Tableau de bord'})).toBeInTheDocument();expect(screen.getByRole('link',{name:'Mon espace'})).toBeInTheDocument();
  await waitFor(()=>expect(hote.shadowRoot?.querySelectorAll('.tile').length).toBeGreaterThan(0));}
 finally{window.matchMedia=avant;}
});
