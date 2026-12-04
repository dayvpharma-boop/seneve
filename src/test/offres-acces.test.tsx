import {cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
const mock=vi.hoisted(()=>({session:true,rows:{} as Record<string,unknown[]>,error:false,rpc:vi.fn().mockResolvedValue({data:{},error:null})}));
vi.mock('@/lib/supabase',()=>({supabase:{auth:{getSession:async()=>({data:{session:mock.session?{user:{id:'test'}}:null},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe:vi.fn()}}})},rpc:mock.rpc,from:(table:string)=>{const q={select:()=>q,eq:()=>q,neq:()=>q,order:()=>q,then:(resolve:(v:unknown)=>unknown)=>Promise.resolve({data:mock.rows[table]??[],error:mock.error?{message:'indisponible'}:null}).then(resolve)};return q;}},siteUrl:(p:string)=>p}));
import {Offres,dureeDansNom} from '@/routes/offres';
import {effacerMemoire,memoriserCompte} from '@/lib/memoire-pages';
import {etatDroit,lienAchatSur,type DroitAcces} from '@/lib/offres-acces';
const droit:DroitAcces={entitlement_id:'d1',offre_id:'livre',etat:'actif',debut:'2020-01-01T00:00:00Z',fin:null};
beforeEach(()=>{effacerMemoire();mock.session=true;mock.rows={};mock.error=false;mock.rpc.mockClear();});afterEach(cleanup);
describe('Offres et accès réels',()=>{
 it('un visiteur voit la découverte et la connexion, sans tarif inventé',async()=>{mock.session=false;render(<MemoryRouter><Offres/></MemoryRouter>);expect(await screen.findByRole('heading',{name:'Découverte · 7 jours'})).toBeVisible();expect(screen.getByRole('link',{name:/Se connecter/})).toBeVisible();expect(screen.queryByText(/29 €/)).not.toBeInTheDocument();});
 it('un prix réel n’ouvre pas l’achat d’un programme sans version publiée',async()=>{mock.rows.offers=[{offre_id:'f30',produit:'Formation réelle',type_offre:'Formation',programme_id:'p30',prix:39,devise:'USD',actif:true,lien_achat:'https://example.invalid/vente'}];render(<MemoryRouter><Offres/></MemoryRouter>);await screen.findByRole('heading',{name:'Formation réelle'});fireEvent.click(screen.getByRole('button',{name:/Découvrir ce parcours/}));expect(screen.queryByRole('link',{name:/Voir l’offre auprès du vendeur/})).not.toBeInTheDocument();expect(screen.getByText(/Contenus en préparation/)).toBeVisible();});
 it('un abonnement (sans parcours rattaché) s’achète par son lien Chariow ; Accompagnement passe par une demande de place',async()=>{mock.rows.offers=[{offre_id:'ABONNEMENT_SENEVE_AN_FR',produit:'Sénevé',type_offre:'abonnement',programme_id:null,prix:50,devise:'USD',actif:true,lien_achat:'https://mmkznvua.mychariow.com/prd_qiurdmp9'},{offre_id:'ABONNEMENT_ACCOMP_MOIS_FR',produit:'Accompagnement',type_offre:'abonnement',programme_id:null,prix:200,devise:'USD',actif:true,lien_achat:''}];render(<MemoryRouter><Offres/></MemoryRouter>);await screen.findByRole('heading',{name:'Sénevé'});expect(screen.queryByText(/Contenus en préparation/)).toBeNull();expect(screen.getByText(/Places limitées · sur demande/)).toBeVisible();fireEvent.click(screen.getAllByRole('button',{name:/Découvrir ce parcours/})[0]!);expect(screen.getByRole('link',{name:/Voir l’offre auprès du vendeur/})).toHaveAttribute('href','https://mmkznvua.mychariow.com/prd_qiurdmp9');});
 it.each(['fr','en'])('les livres PDF et audio suivent immédiatement Sénevé mensuel (%s)',async(langue)=>{
 const suffixe=langue.toUpperCase();
 const offre=(id:string,produit:string,prix:number,type_offre:string)=>({offre_id:`${id}_${suffixe}`,produit,type_offre,programme_id:null,prix,devise:'USD',actif:true,lien_achat:''});
 mock.rows.offers=[offre('FORMATION_30J','Formation 30 jours',39,'Formation'),offre('LIVRE_AUDIO','Audio',10,'Audio MP3'),offre('ABONNEMENT_PLUS_AN','Sénevé Plus',200,'abonnement'),offre('LIVRE_PDF','PDF',5,'PDF'),offre('ABONNEMENT_SENEVE_MOIS','Sénevé',1,'abonnement'),offre('ABONNEMENT_SENEVE_AN','Sénevé annuel',50,'abonnement')];
 render(<MemoryRouter initialEntries={[`/offres?lang=${langue}`]}><Offres/></MemoryRouter>);
 await screen.findByRole('heading',{name:'Sénevé'});
 const titres=screen.getAllByRole('article').filter(a=>a.className.includes('oa-offer')).map(a=>within(a).getByRole('heading',{level:2}).textContent);
 expect(titres).toEqual(['Sénevé','PDF','Audio','Sénevé Plus','Sénevé annuel','Formation 30 jours']);
 expect(screen.getByRole('heading',{name:langue==='en'?'The book':'Le livre',level:3})).toBeInTheDocument();
 });
 it('une URL de retour réussie ne crée aucun accès',async()=>{render(<MemoryRouter initialEntries={['/paiement?etat=succes&offre=livre']}><Offres mode="paiement"/></MemoryRouter>);expect(await screen.findByRole('heading',{name:'Nous attendons la confirmation de ton paiement.'})).toBeVisible();expect(screen.queryByText(/Ton accès est ouvert/)).not.toBeInTheDocument();expect(mock.rpc).not.toHaveBeenCalled();});
 it('seul un droit du compte correspondant à l’offre confirme l’accès au retour',async()=>{mock.rows.entitlements=[droit];render(<MemoryRouter initialEntries={['/paiement?etat=succes&offre=autre']}><Offres mode="paiement"/></MemoryRouter>);expect(await screen.findByRole('heading',{name:'Nous attendons la confirmation de ton paiement.'})).toBeVisible();});
 it('sans retour du vendeur, la page n’annonce aucun paiement',async()=>{render(<MemoryRouter initialEntries={['/paiement']}><Offres mode="paiement"/></MemoryRouter>);expect(await screen.findByRole('heading',{name:'Aucun paiement à vérifier pour le moment.'})).toBeVisible();expect(screen.queryByText(/confirmation de ton paiement|en cours de vérification/)).not.toBeInTheDocument();expect(screen.getByRole('link',{name:/Découvrir les parcours/})).toHaveAttribute('href','/offres');});
 it('la page de paiement anglaise sans retour reste neutre',async()=>{render(<MemoryRouter initialEntries={['/paiement?lang=en']}><Offres mode="paiement"/></MemoryRouter>);expect(await screen.findByRole('heading',{name:'There is no payment to check right now.'})).toBeVisible();});
 it('un accès expiré conserve le journal et ne propose pas d’ouvrir une lecture',async()=>{mock.rows.entitlements=[{...droit,fin:'2020-02-01T00:00:00Z'}];render(<MemoryRouter><Offres mode="acces"/></MemoryRouter>);expect(await screen.findByRole('heading',{name:'Ton accès est terminé.'})).toBeVisible();expect(screen.getByRole('link',{name:/Consulter mes notes/})).toHaveAttribute('href','/journal');expect(screen.queryByRole('link',{name:/Ouvrir la lecture/})).not.toBeInTheDocument();});
 it('une panne n’est pas présentée comme un achat confirmé ou un catalogue vide',async()=>{mock.error=true;render(<MemoryRouter><Offres/></MemoryRouter>);expect(await screen.findByRole('alert')).toHaveTextContent('Les offres et tes accès ne peuvent pas être vérifiés');expect(screen.queryByText(/Aucune offre payante/)).not.toBeInTheDocument();});
 it('la durée déjà écrite dans le nom du parcours n’est pas répétée',()=>{expect(dureeDansNom('Book Companion — 14 days',14)).toBe(true);expect(dureeDansNom('30-Day Training',30)).toBe(true);expect(dureeDansNom('Accompagnement du livre — 14 jours',14)).toBe(true);expect(dureeDansNom('Sénevé Continuity',30)).toBe(false);expect(dureeDansNom('Formation 90 jours',30)).toBe(false);});
 it('les liens d’achat refusent les protocoles actifs et les identifiants intégrés',()=>{expect(lienAchatSur('javascript:alert(1)')).toBeNull();expect(lienAchatSur('https://user:pass@example.invalid')).toBeNull();expect(lienAchatSur('https://example.invalid/vente')).toBe('https://example.invalid/vente');});
 it('les dates et révocations priment sur le libellé actif',()=>{expect(etatDroit({...droit,fin:'2020-01-02'},Date.parse('2026-10-21'))).toBe('expire');expect(etatDroit({...droit,etat:'revoque'})).toBe('ferme');expect(etatDroit({...droit,debut:'incorrect'})).toBe('attente');expect(etatDroit({...droit,fin:'incorrect'})).toBe('attente');expect(etatDroit(droit)).toBe('actif');});
});
it('sans réseau, les offres disent qu’une connexion est nécessaire et qu’aucun achat n’est possible',async()=>{mock.error=true;Object.defineProperty(navigator,'onLine',{configurable:true,value:false});try{render(<MemoryRouter><Offres/></MemoryRouter>);expect(await screen.findByRole('heading',{name:'Tu es hors connexion'})).toBeVisible();expect(screen.getByText('Les offres et tes accès doivent être vérifiés en ligne. Aucun achat n’est possible sans connexion.')).toBeVisible();}finally{Object.defineProperty(navigator,'onLine',{configurable:true,value:true});}});

it('garde le catalogue visible au retour mais ne réutilise ni un lien d’achat ni les accès pendant la vérification',async()=>{
 memoriserCompte('test');
 mock.rows.offers=[{offre_id:'ABONNEMENT_SENEVE_AN_FR',produit:'Sénevé annuel',type_offre:'abonnement',programme_id:null,prix:50,devise:'USD',actif:true,lien_achat:'https://example.invalid/ancien'}];
 const vue=render(<MemoryRouter><Offres/></MemoryRouter>);await screen.findByRole('heading',{name:'Sénevé annuel'});vue.unmount();
 mock.error=true;
 render(<MemoryRouter><Offres/></MemoryRouter>);
 expect(screen.getByRole('heading',{name:'Sénevé annuel'})).toBeVisible();
 expect(screen.queryByText('Chargement des offres et des accès…')).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:/Découvrir ce parcours/}));
 expect(screen.queryByRole('link',{name:/Voir l’offre auprès du vendeur/})).not.toBeInTheDocument();
 await screen.findByRole('alert');
 expect(screen.queryByRole('link',{name:/Voir l’offre auprès du vendeur/})).not.toBeInTheDocument();
});
