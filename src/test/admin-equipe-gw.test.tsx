import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {periodeDuJour} from '@/lib/equipe-gw';
// Données FICTIVES.
const P=periodeDuJour(new Date());
const m=vi.hoisted(()=>({connecte:true,admin:true,refusBase:false,appels:[] as {nom:string;args?:Record<string,unknown>}[],donnees:{membres:[] as Record<string,unknown>[],achats:[] as Record<string,unknown>[],lignes:[] as Record<string,unknown>[],reglages:{valeur_bv:0.8}}}));
vi.mock('@/lib/supabase',()=>({supabase:{rpc:async(nom:string,args?:Record<string,unknown>)=>{m.appels.push({nom,args});
  if(nom==='staff_me')return{data:{admin:m.admin,roles:m.admin?['administrateur']:[]},error:null};
  if(m.refusBase)return{data:null,error:{code:'42501',message:'Accès réservé aux administrateurs.'}};
  if(nom==='staff_gw_equipe')return{data:m.donnees,error:null};
  if(nom==='staff_gw_equipe_membre_enregistrer'){const a=args!;const f={membre_id:a.p_membre_id??'nouveau-'+m.donnees.membres.length,modifie_le:'2027-01-01T00:00:00Z',nom:a.p_nom,telephone:a.p_telephone,code_distributeur:a.p_code_distributeur,parrain_id:a.p_parrain_id,date_entree:a.p_date_entree,kit_achete:a.p_kit_achete,rang_initial:a.p_rang_initial,bv_initial:a.p_bv_initial,notes:a.p_notes,est_moi:a.p_est_moi};m.donnees.membres=[...m.donnees.membres.filter(x=>x.membre_id!==f.membre_id),f];return{data:f,error:null};}
  if(nom==='staff_gw_equipe_membre_lier'){const x=m.donnees.membres.find(y=>y.membre_id===args!.p_membre_id)!;x.auth_user_id='compte-fictif';x.compte=args!.p_compte;return{data:x,error:null};}
  if(nom==='staff_gw_equipe_compte_attendu'){const x=m.donnees.membres.find(y=>y.membre_id===args!.p_membre_id)!;const c=String(args!.p_compte);if(c.includes('existe')){x.auth_user_id='compte-fictif';x.compte=c;x.compte_attendu='';}else{x.compte_attendu=c;}return{data:x,error:null};}
  if(nom==='staff_gw_equipe_rattacher_attendus')return{data:0,error:null};
  if(nom==='staff_gw_equipe_resumes_publier')return{data:(args!.p_resumes as unknown[]).length,error:null};
  // Comme la base : chaque achat est une ligne, le total du mois est leur somme.
  const recalculer=(id:string)=>{const t=m.donnees.lignes.filter(l=>l.membre_id===id&&l.periode===P).reduce((s,l)=>s+Number(l.bv),0);m.donnees.achats=m.donnees.achats.filter(a=>!(a.membre_id===id&&a.periode===P));if(t)m.donnees.achats.push({membre_id:id,periode:P,bv:t});};
  if(nom==='staff_gw_equipe_bv_ajouter'){const l=args!.p_lignes as {membre_id:string;bv:number}[];for(const x of l){m.donnees.lignes.unshift({ligne_id:'l'+m.donnees.lignes.length,membre_id:x.membre_id,periode:P,bv:x.bv,reprise:false,cree_le:'2027-01-01T22:00:00Z'});recalculer(x.membre_id);}return{data:l.length,error:null};}
  if(nom==='staff_gw_equipe_achat_retirer'){const x=m.donnees.lignes.find(l=>l.ligne_id===args!.p_ligne_id)!;m.donnees.lignes=m.donnees.lignes.filter(l=>l!==x);recalculer(String(x.membre_id));return{data:null,error:null};}
  return{data:null,error:null};},
 auth:{getSession:async()=>({data:{session:m.connecte?{user:{id:'FICTIF',user_metadata:{prenom:'Test'}}}:null},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe:()=>{}}}})}}}));
import {EquipeGreenWorld} from '@/routes/admin-equipe-gw';
const ouvrir=()=>render(<MemoryRouter><EquipeGreenWorld/></MemoryRouter>);
const EQUIPE=()=>({membres:[{membre_id:'moi',nom:'Moi Fictif',telephone:'',code_distributeur:'',parrain_id:null,date_entree:'2026-06-01',kit_achete:true,rang_initial:3,bv_initial:300,notes:'',est_moi:true,modifie_le:'x'},
 {membre_id:'a',nom:'Alice Fictive',telephone:'',code_distributeur:'GW-A',parrain_id:'moi',date_entree:'2026-06-01',kit_achete:true,rang_initial:0,bv_initial:10,notes:'',est_moi:false,modifie_le:'x'},
 {membre_id:'b',nom:'Bruno Fictif',telephone:'',code_distributeur:'',parrain_id:'a',date_entree:'2026-06-01',kit_achete:true,rang_initial:3,bv_initial:0,notes:'',est_moi:false,modifie_le:'x'}],
 achats:[{membre_id:'moi',periode:P,bv:'40.00'},{membre_id:'a',periode:P,bv:'60'}],
 lignes:[{ligne_id:'r1',membre_id:'moi',periode:P,bv:'40.00',reprise:true,cree_le:'2027-01-01T20:00:00Z'},{ligne_id:'r2',membre_id:'a',periode:P,bv:'60',reprise:true,cree_le:'2027-01-01T20:00:00Z'}],reglages:{valeur_bv:'0.8000'}});
beforeEach(()=>{m.connecte=true;m.admin=true;m.refusBase=false;m.appels=[];m.donnees=EQUIPE() as unknown as typeof m.donnees;});afterEach(cleanup);

it('un membre non administrateur ne reçoit aucune donnée de l’équipe',async()=>{m.admin=false;ouvrir();expect(await screen.findByRole('alert')).toHaveTextContent('réservée à l’administrateur');expect(m.appels.map(a=>a.nom)).not.toContain('staff_gw_equipe');expect(screen.queryByText('Alice Fictive')).toBeNull();});
it('une personne déconnectée est invitée à se connecter, sans appel à la base',async()=>{m.connecte=false;ouvrir();expect(await screen.findByRole('link',{name:'Me connecter'})).toHaveAttribute('href','/connexion?mode=signin');expect(m.appels).toEqual([]);});
it('si la base refuse, la page reste fermée',async()=>{m.refusBase=true;ouvrir();expect(await screen.findByRole('alert')).toHaveTextContent('réservée à l’administrateur');expect(screen.queryByText('Alice Fictive')).toBeNull();});
it('sans ta fiche, la page propose de la créer',async()=>{m.donnees={membres:[],achats:[],lignes:[],reglages:{valeur_bv:0.8}};ouvrir();fireEvent.click(await screen.findByRole('button',{name:'Créer ma fiche'}));
 const nom=screen.getByLabelText('Nom complet') as HTMLInputElement;expect(nom.value).toBe('Justin Tshims');expect(screen.queryByLabelText('Parrain')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Enregistrer'}));await waitFor(()=>expect(m.appels.some(a=>a.nom==='staff_gw_equipe_membre_enregistrer'&&a.args?.p_est_moi===true&&a.args?.p_parrain_id===null)).toBe(true));});
it('l’administrateur voit le mois, les membres, l’arbre et ses bonus estimés',async()=>{ouvrir();
 expect(await screen.findByRole('button',{name:'Ce mois'})).toBeInTheDocument();expect(screen.getByRole('heading',{name:'Équipe Green World'})).toBeInTheDocument();
 expect(screen.getByText('60 BV')).toBeInTheDocument();// volume de l'équipe sans toi
 expect(screen.getByText('1 sur 2')).toBeInTheDocument();// membres actifs
 fireEvent.click(screen.getByRole('button',{name:'Membres'}));expect(await screen.findByText('Alice Fictive')).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Arbre'}));const arbre=screen.getByRole('heading',{name:'Ton arbre'}).parentElement!;expect(within(arbre).getByText(/Moi Fictif/)).toBeInTheDocument();expect(within(arbre).getByText(/Génération 2/)).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Mes bonus'}));expect(screen.getByRole('note')).toHaveTextContent('Estimation seulement');
 // 3★ : direct 20 % × 40 = 8 ; indirect (20-0) % × 60 = 12 (Alice 1★, achats avant le suivi : pas de parrainage) ; total 20 BV × 0,8 = 16 $
 expect(screen.getByText('16,00 $')).toBeInTheDocument();});
it('la saisie des BV part de cases vides et ajoute l’achat au total, sans rien effacer',async()=>{ouvrir();fireEvent.click(await screen.findByRole('button',{name:/Ajouter des BV/}));
 for(const n of ['Moi Fictif','Alice Fictive','Bruno Fictif'])expect((screen.getByLabelText(new RegExp(n)) as HTMLInputElement).value).toBe('');
 expect(screen.getByText(/déjà 40 BV ce mois/)).toBeInTheDocument();expect(screen.getByText(/déjà 60 BV ce mois/)).toBeInTheDocument();
 fireEvent.change(screen.getByLabelText(/Moi Fictif/),{target:{value:'100'}});expect(screen.getByText('À ajouter :').textContent).toContain('100 BV');
 fireEvent.click(screen.getByRole('button',{name:'Ajouter les BV'}));
 await waitFor(()=>expect(m.appels.find(a=>a.nom==='staff_gw_equipe_bv_ajouter')?.args).toEqual({p_periode:`${P}-01`,p_lignes:[{membre_id:'moi',bv:100}]}));
 expect(m.appels.some(a=>a.nom==='staff_gw_equipe_bv_enregistrer')).toBe(false);
 expect(await screen.findByText(/Achat ajouté aux BV/)).toBeInTheDocument();
 expect(m.donnees.achats.find(a=>a.membre_id==='moi')?.bv).toBe(140);expect(m.donnees.achats.find(a=>a.membre_id==='a')?.bv).toBe('60');});
it('sans achat tapé, rien n’est envoyé',async()=>{ouvrir();fireEvent.click(await screen.findByRole('button',{name:/Ajouter des BV/}));
 fireEvent.click(screen.getByRole('button',{name:'Ajouter les BV'}));expect(await screen.findByRole('alert')).toHaveTextContent('Tape le BV du nouvel achat');
 expect(m.appels.some(a=>a.nom==='staff_gw_equipe_bv_ajouter')).toBe(false);});
it('la fiche liste les achats du mois et retire une erreur seulement après confirmation',async()=>{
 m.donnees.lignes.unshift({ligne_id:'e1',membre_id:'a',periode:P,bv:'25',reprise:false,cree_le:'2027-01-01T21:00:00Z'});m.donnees.achats=m.donnees.achats.map(a=>a.membre_id==='a'?{...a,bv:85}:a);
 ouvrir();fireEvent.click(await screen.findByRole('button',{name:'Membres'}));fireEvent.click(await screen.findByText('Alice Fictive'));
 const carte=(await screen.findByRole('heading',{name:/Achats de/})).parentElement!;
 expect(within(carte).getByText('Total déjà enregistré')).toBeInTheDocument();expect(within(carte).getByText('+ 25 BV')).toBeInTheDocument();expect(within(carte).getByText('85 BV')).toBeInTheDocument();
 fireEvent.click(within(carte).getByRole('button',{name:'Retirer l’achat de 25 BV'}));
 expect(within(carte).getByText(/Le total du mois passera à 60 BV/)).toBeInTheDocument();expect(m.appels.some(a=>a.nom==='staff_gw_equipe_achat_retirer')).toBe(false);
 fireEvent.click(within(carte).getByRole('button',{name:'Oui, retirer'}));
 await waitFor(()=>expect(m.appels.find(a=>a.nom==='staff_gw_equipe_achat_retirer')?.args).toEqual({p_ligne_id:'e1'}));
 expect(await screen.findByText('Achat de 25 BV retiré.')).toBeInTheDocument();expect(m.donnees.achats.find(a=>a.membre_id==='a')?.bv).toBe(60);});
it('la fiche d’un membre montre ce qui manque pour le rang suivant',async()=>{ouvrir();fireEvent.click(await screen.findByRole('button',{name:'Membres'}));fireEvent.click(await screen.findByText('Alice Fictive'));
 expect(await screen.findByRole('heading',{name:'Vers 2★'})).toBeInTheDocument();expect(screen.getByText('70 / 80')).toBeInTheDocument();});
it('sur ordinateur, la page est dans le cadre de l’administration avec le menu Équipe surligné',async()=>{
 const avant=window.matchMedia;
 window.matchMedia=((q:string)=>({matches:q.includes('1024'),media:q,addEventListener:()=>{},removeEventListener:()=>{},addListener:()=>{},removeListener:()=>{},onchange:null,dispatchEvent:()=>false})) as unknown as typeof window.matchMedia;
 try{ouvrir();expect(await screen.findByRole('link',{name:'Équipe Green World'})).toHaveAttribute('aria-current','page');expect(screen.getByRole('link',{name:'Protocoles Green World'})).not.toHaveAttribute('aria-current');}
 finally{window.matchMedia=avant;}
});
it('relier une fiche à un compte, puis ne publier que le résumé de cette fiche, sans bonus',async()=>{ouvrir();fireEvent.click(await screen.findByRole('button',{name:'Membres'}));fireEvent.click(await screen.findByText('Alice Fictive'));
 expect(await screen.findByRole('heading',{name:'Espace membre'})).toBeInTheDocument();
 expect(m.appels.some(a=>a.nom==='staff_gw_equipe_resumes_publier')).toBe(false);// aucune fiche reliée : rien à publier
 fireEvent.change(screen.getByLabelText('Adresse e-mail ou numéro de son compte SÉNEVÉ'),{target:{value:'alice@exemple.invalid'}});
 fireEvent.click(screen.getByRole('button',{name:'Relier'}));
 await waitFor(()=>expect(m.appels.find(a=>a.nom==='staff_gw_equipe_membre_lier')?.args).toEqual({p_membre_id:'a',p_compte:'alice@exemple.invalid'}));
 expect(await screen.findByText('alice@exemple.invalid')).toBeInTheDocument();
 await waitFor(()=>expect(m.appels.some(a=>a.nom==='staff_gw_equipe_resumes_publier')).toBe(true));
 const envoi=m.appels.filter(a=>a.nom==='staff_gw_equipe_resumes_publier').at(-1)!.args!.p_resumes as {membre_id:string;resume:Record<string,unknown>}[];
 expect(envoi.map(x=>x.membre_id)).toEqual(['a']);
 const texte=JSON.stringify(envoi);expect(texte).toContain('Alice Fictive');for(const interdit of ['Bruno','Moi Fictif','bonus'])expect(texte).not.toContain(interdit);
});
it('nouveau membre avec un compte SÉNEVÉ qui existe : relié tout de suite',async()=>{ouvrir();fireEvent.click(await screen.findByRole('button',{name:'Membres'}));fireEvent.click(screen.getByRole('button',{name:'Ajouter'}));
 fireEvent.change(screen.getByLabelText('Nom complet'),{target:{value:'Chloé Fictive'}});
 fireEvent.change(screen.getByLabelText(/E-mail ou numéro SÉNEVÉ/),{target:{value:'chloe-existe@exemple.invalid'}});
 fireEvent.click(screen.getByRole('button',{name:'Enregistrer'}));
 await waitFor(()=>expect(m.appels.find(a=>a.nom==='staff_gw_equipe_compte_attendu')?.args).toEqual({p_membre_id:'nouveau-3',p_compte:'chloe-existe@exemple.invalid'}));
 expect(await screen.findByText(/Relié à son compte SÉNEVÉ/)).toBeInTheDocument();});
it('nouveau membre sans compte encore : la fiche attend son compte',async()=>{ouvrir();fireEvent.click(await screen.findByRole('button',{name:'Membres'}));fireEvent.click(screen.getByRole('button',{name:'Ajouter'}));
 fireEvent.change(screen.getByLabelText('Nom complet'),{target:{value:'Denis Fictif'}});
 fireEvent.change(screen.getByLabelText(/E-mail ou numéro SÉNEVÉ/),{target:{value:'+243 800 000 001'}});
 fireEvent.click(screen.getByRole('button',{name:'Enregistrer'}));
 expect(await screen.findByText(/se reliera dès qu’il aura un compte/)).toBeInTheDocument();
 expect(await screen.findByText(/En attente du compte/)).toBeInTheDocument();});
it('sans saisie, aucun appel pour le compte',async()=>{ouvrir();fireEvent.click(await screen.findByRole('button',{name:'Membres'}));fireEvent.click(screen.getByRole('button',{name:'Ajouter'}));
 fireEvent.change(screen.getByLabelText('Nom complet'),{target:{value:'Eva Fictive'}});fireEvent.click(screen.getByRole('button',{name:'Enregistrer'}));
 expect(await screen.findByText('Eva Fictive ajouté.')).toBeInTheDocument();expect(m.appels.some(a=>a.nom==='staff_gw_equipe_compte_attendu')).toBe(false);});
it('à l’ouverture, les fiches en attente sont rattachées',async()=>{(m.donnees.membres[1] as Record<string,unknown>).compte_attendu='alice@exemple.invalid';ouvrir();await screen.findByRole('button',{name:'Ce mois'});
 await waitFor(()=>expect(m.appels.some(a=>a.nom==='staff_gw_equipe_rattacher_attendus')).toBe(true));});
