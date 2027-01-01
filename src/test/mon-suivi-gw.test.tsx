import {cleanup,render,screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
// Données FICTIVES.
const m=vi.hoisted(()=>({connecte:true,reponse:{lie:false} as Record<string,unknown>,erreur:false,appels:[] as string[]}));
vi.mock('@/lib/supabase',()=>({supabase:{rpc:async(nom:string)=>{m.appels.push(nom);if(m.erreur)return{data:null,error:{code:'XX000',message:'panne'}};return nom==='gw_equipe_mon_suivi'?{data:m.reponse,error:null}:{data:null,error:{code:'42501',message:'refus'}};},
 auth:{getSession:async()=>({data:{session:m.connecte?{user:{id:'FICTIF'}}:null},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe:()=>{}}}})}}}));
import {MonSuiviGreenWorld} from '@/routes/mon-suivi-gw';
const ouvrir=()=>render(<MemoryRouter><MonSuiviGreenWorld/></MemoryRouter>);
const RESUME={version:1,nom:'Alice Fictive',code:'GW-A',periode:'2027-01',rang:1,pbvMois:40,pbvCumule:70,cbv:90,gbvMois:60,minimum:0,filleulsDirects:1,alertes:[],
 prochain:{rang:2,options:[{libelle:'80 BV d’achats personnels cumulés',progression:0.875,criteres:[{libelle:'BV personnels cumulés',actuel:70,requis:80}]}]},historique:[{periode:'2027-01',bv:40},{periode:'2026-12',bv:30}]};
beforeEach(()=>{m.connecte=true;m.erreur=false;m.reponse={lie:false};m.appels=[];});afterEach(cleanup);

it('une personne déconnectée est invitée à se connecter, sans appel à la base',async()=>{m.connecte=false;ouvrir();expect(await screen.findByRole('link',{name:'Me connecter'})).toHaveAttribute('href','/connexion?mode=signin');expect(m.appels).toEqual([]);});
it('un compte sans fiche reliée le voit, sans aucune donnée',async()=>{ouvrir();expect(await screen.findByRole('heading',{name:'Ta fiche n’est pas encore reliée'})).toBeInTheDocument();expect(m.appels).toEqual(['gw_equipe_mon_suivi']);});
it('une fiche reliée sans chiffres encore',async()=>{m.reponse={lie:true,periode:null,resume:null,maj_le:null};ouvrir();expect(await screen.findByRole('heading',{name:'Pas encore de chiffres'})).toBeInTheDocument();});
it('le membre relié voit sa fiche, son rang et ce qui lui manque, rien d’autre',async()=>{m.reponse={lie:true,periode:'2027-01',resume:RESUME,maj_le:'2027-01-01T20:00:00Z'};ouvrir();
 expect(await screen.findByText('Alice Fictive')).toBeInTheDocument();
 expect(screen.getAllByText('40 BV').length).toBeGreaterThan(0);
 expect(screen.getByRole('heading',{name:'Vers 2★'})).toBeInTheDocument();
 expect(screen.getByText('70 / 80')).toBeInTheDocument();
 expect(document.body.textContent).not.toMatch(/bonus/i);
 expect(m.appels).toEqual(['gw_equipe_mon_suivi']);});
it('en cas de panne, propose de réessayer',async()=>{m.erreur=true;ouvrir();expect(await screen.findByRole('button',{name:'Réessayer'})).toBeInTheDocument();});
