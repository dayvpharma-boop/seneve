import {cleanup,render,screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import type {CatalogueAcces,DroitAcces} from '@/lib/offres-acces';
const mock=vi.hoisted(()=>({catalogue:vi.fn(),rpc:vi.fn(),session:vi.fn()}));
vi.mock('@/lib/supabase',()=>({supabase:{auth:{getSession:mock.session,onAuthStateChange:()=>({data:{subscription:{unsubscribe:vi.fn()}}})},rpc:mock.rpc}}));
vi.mock('@/lib/offres-acces',async(original)=>({...await original<typeof import('@/lib/offres-acces')>(),chargerCatalogueAcces:mock.catalogue}));
import {Offres} from '@/routes/offres';
const iso=(jours:number)=>new Date(Date.now()+jours*86400000).toISOString();
const catalogue=(droits:DroitAcces[]=[]):CatalogueAcces=>({connecte:true,droits,offres:[],programmes:[],inscriptions:[],publies:[]});
const droit=(offreId:string,options:Partial<DroitAcces>={}):DroitAcces=>({entitlement_id:offreId,offre_id:offreId,origine:'achat',etat:'actif',debut:iso(5),fin:iso(35),...options});
const ouvrir=(parametres:string)=>render(<MemoryRouter initialEntries={['/paiement?'+parametres]}><Offres mode="paiement"/></MemoryRouter>);
beforeEach(()=>{
 mock.catalogue.mockReset().mockResolvedValue(catalogue());
 mock.rpc.mockReset().mockResolvedValue({data:{acces_ouverts:0},error:null});
 mock.session.mockReset().mockResolvedValue({data:{session:{user:{id:'a'}}},error:null});
});
afterEach(cleanup);

it.each(['fr','en'])('un nouvel abonnement placé en file montre la date même si la même offre est déjà active (%s)',async(langue)=>{
 const en=langue==='en',offre=en?'ABONNEMENT_PLUS_MOIS_EN':'ABONNEMENT_PLUS_MOIS_FR',next=droit(offre);
 mock.catalogue.mockResolvedValue(catalogue([next,droit(offre,{entitlement_id:'precedent',debut:iso(-25),fin:iso(5)})]));
 ouvrir('offre='+offre+'&lang='+langue);
 expect(await screen.findByRole('heading',{name:en?'Your next plan is scheduled.':'Ton prochain forfait est programmé.'})).toBeInTheDocument();
 expect(screen.getByText(new Intl.DateTimeFormat(en?'en-GB':'fr-FR',{dateStyle:'long',timeStyle:'short'}).format(new Date(next.debut)))).toHaveAttribute('datetime',next.debut);
 expect(screen.getByRole('link',{name:en?'View my subscriptions':'Voir mes abonnements'})).toHaveAttribute('href',en?'/reglages/abonnement?lang=en':'/reglages/abonnement');
 expect(mock.rpc).toHaveBeenCalledWith('claim_my_purchases');
});
it('un paramètre de retour ne peut jamais ouvrir un droit absent ou révoqué',async()=>{
 const id='ABONNEMENT_PLUS_MOIS_FR';
 mock.catalogue.mockResolvedValue(catalogue([droit(id,{etat:'revoque'})]));
 ouvrir('offre='+id+'&etat=success');
 expect(await screen.findByRole('heading',{name:'Nous attendons la confirmation de ton paiement.'})).toBeInTheDocument();
 expect(screen.queryByText('Activation programmée')).not.toBeInTheDocument();
});
it('oriente le compte sans e-mail confirmé vers la vérification, sans annoncer le paiement',async()=>{
 mock.rpc.mockResolvedValue({data:{acces_ouverts:0,motif:'email_non_confirme'},error:null});
 ouvrir('offre=ABONNEMENT_PLUS_MOIS_FR');
 expect(await screen.findByText('Il faut confirmer ton e-mail pour retrouver un achat sur ce compte.')).toBeInTheDocument();
 expect(screen.getByRole('link',{name:'Vérifier mon e-mail d’achat'})).toHaveAttribute('href','/reglages#email-achats');
});
it('un accès audio existant ouvre le lecteur sans confirmer un nouveau débit',async()=>{
 const id='LIVRE_AUDIO_EN';
 mock.catalogue.mockResolvedValue(catalogue([droit(id,{debut:iso(-1),fin:null})]));
 ouvrir('offre='+id+'&lang=en');
 expect(await screen.findByText('A matching access is active on your account. This does not confirm a new charge.')).toBeInTheDocument();
 expect(screen.getByRole('link',{name:'Listen to the audiobook'})).toHaveAttribute('href','/livre/audio?lang=en');
});
it('pas de rattachement pour une visite de la page sans retour de paiement',async()=>{
 ouvrir('lang=fr');
 expect(await screen.findByRole('heading',{name:'Aucun paiement à vérifier pour le moment.'})).toBeInTheDocument();
 expect(mock.rpc).not.toHaveBeenCalled();
});
