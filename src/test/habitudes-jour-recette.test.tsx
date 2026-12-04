import {effacerMemoire,garderEnMemoire,lireEnMemoire} from '@/lib/memoire-pages';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({charger:vi.fn(),rpc:vi.fn()}));
vi.mock('@/lib/habitudes-jour-recette',()=>({chargerJourRecette:mocks.charger,chargerHistoriqueRecette:vi.fn()}));
vi.mock('@/lib/supabase',()=>({supabase:{rpc:mocks.rpc}}));
import {ActivitesJourRecette} from '@/components/ActivitesJourRecette';
const utilisateur='10000000-0000-4000-8000-000000000001',enrollment='20000000-0000-4000-8000-000000000001',activite='30000000-0000-4000-8000-000000000001';
const occurrence={occurrence_id:activite,enrollment_id:enrollment,version:1,date_locale:'2026-10-26',requise:true};
const jour={userId:utilisateur,date:'2026-10-26',jour:1,activites:[{occurrence,consigne:'Gratitude du matin',critere:'Déclaration volontaire',heure:'05:50'}]};
function ouvrir(){return render(<ActivitesJourRecette enrollmentId={enrollment} participantId="P1" dateLocale="2026-10-26" langue="fr"/>);}
beforeEach(()=>{effacerMemoire();sessionStorage.clear();mocks.charger.mockReset().mockResolvedValue(jour);mocks.rpc.mockReset();});afterEach(cleanup);
it('ne compte rien au chargement et ne propose aucune aide ou coach',async()=>{
 ouvrir();await screen.findByRole('heading',{name:'Gratitude du matin'});expect(screen.getByRole('progressbar')).toHaveAttribute('value','0');expect(screen.getByRole('heading',{name:'Commencer avec ce qui est possible'})).toBeVisible();expect(mocks.rpc).not.toHaveBeenCalled();expect(screen.queryByRole('button',{name:/aide|coach/i})).toBeNull();
});
it('attend une confirmation serveur avant de compter une activité',async()=>{
 let finir!:(r:unknown)=>void;mocks.rpc.mockReturnValue(new Promise(r=>{finir=r;}));ouvrir();fireEvent.click(await screen.findByRole('button',{name:'J’ai réalisé cette activité'}));expect(screen.getByRole('progressbar')).toHaveAttribute('value','0');
 await act(async()=>finir({data:{event_id:'40000000-0000-4000-8000-000000000001',etat:'realisee',aide_demandee:false,repetition:false},error:null}));expect(screen.getByRole('progressbar')).toHaveAttribute('value','1');expect(mocks.rpc.mock.calls[0]![1].p_activity_id).toBe(activite);
});
it('conserve le même événement après une erreur réseau sans annoncer une réussite',async()=>{
 mocks.rpc.mockRejectedValueOnce(Error('network')).mockResolvedValue({data:{event_id:'40000000-0000-4000-8000-000000000001',etat:'realisee',aide_demandee:false,repetition:true},error:null});ouvrir();fireEvent.click(await screen.findByRole('button',{name:'J’ai réalisé cette activité'}));await screen.findByRole('alert');expect(screen.getByRole('progressbar')).toHaveAttribute('value','0');fireEvent.click(screen.getByRole('button',{name:'Réessayer cette déclaration'}));await screen.findByText('Réalisée · Synchronisée');expect(mocks.rpc.mock.calls[0]![1].p_client_event_id).toBe(mocks.rpc.mock.calls[1]![1].p_client_event_id);
});
it('retrouve les déclarations enregistrées lors de la réouverture',async()=>{
 mocks.charger.mockResolvedValue({...jour,activites:[{...jour.activites[0],etat:{...occurrence,etat:'partielle',aide_demandee:false,synchronisation:'synchronise'}}]});ouvrir();await screen.findByText('Réalisée en partie · Synchronisée');expect(screen.getByRole('progressbar')).toHaveAttribute('value','0');expect(screen.getByText(/1 en partie/)).toBeVisible();
});
it('ferme les déclarations si la lecture échoue et permet de réessayer',async()=>{
 mocks.charger.mockRejectedValueOnce(Error('closed'));ouvrir();await screen.findByRole('alert');expect(screen.queryByRole('button',{name:'J’ai réalisé cette activité'})).toBeNull();fireEvent.click(screen.getByRole('button',{name:'Actualiser les activités'}));await screen.findByRole('heading',{name:'Gratitude du matin'});
});
it('mois 2 : le jour 31 affiche son propre texte validé le 27/10/2026 et annonce le mois',async()=>{
 mocks.charger.mockResolvedValue({...jour,jour:31});ouvrir();
 expect(await screen.findByRole('heading',{name:'Regarder qui est premier'})).toBeVisible();
 expect(screen.getByText(/Mois 2 sur 6/)).toBeInTheDocument();expect(screen.getByText(/Un temps pour réfléchir · Jour 31/)).toBeInTheDocument();
 expect(screen.queryByText(/reprise/)).toBeNull();expect(screen.queryByText(/30 jours gratuits/)).toBeNull();
});
it('mois 3 : le jour 61 affiche son propre texte validé le 27/10/2026',async()=>{
 mocks.charger.mockResolvedValue({...jour,jour:61});ouvrir();
 expect(await screen.findByRole('heading',{name:'Changer les causes'})).toBeVisible();
 expect(screen.getByText(/Mois 3 sur 6/)).toBeInTheDocument();expect(screen.getByText(/Un temps pour réfléchir · Jour 61/)).toBeInTheDocument();
 expect(screen.queryByText(/reprise/)).toBeNull();
});
it('mois 4 : le jour 91 affiche son propre texte validé le 27/10/2026',async()=>{
 mocks.charger.mockResolvedValue({...jour,jour:91});ouvrir();
 expect(await screen.findByRole('heading',{name:'Un Dieu qui travaille'})).toBeVisible();
 expect(screen.getByText(/Mois 4 sur 6/)).toBeInTheDocument();expect(screen.getByText(/Un temps pour réfléchir · Jour 91/)).toBeInTheDocument();
 expect(screen.queryByText(/reprise/)).toBeNull();
});
it('mois 5 : le jour 121 affiche son propre texte validé le 27/10/2026',async()=>{
 mocks.charger.mockResolvedValue({...jour,jour:121});ouvrir();
 expect(await screen.findByRole('heading',{name:'Relire la semaine : marcher vers la liberté'})).toBeVisible();
 expect(screen.getByText(/Mois 5 sur 6/)).toBeInTheDocument();expect(screen.getByText(/Un temps pour réfléchir · Jour 121/)).toBeInTheDocument();
 expect(screen.queryByText(/reprise/)).toBeNull();
});
it('mois 6 : le jour 151 affiche son propre texte validé le 28/10/2026, jusqu’au jour 180',async()=>{
 mocks.charger.mockResolvedValue({...jour,jour:151});ouvrir();
 expect(await screen.findByRole('heading',{name:"L'urgence fabriquée"})).toBeVisible();
 expect(screen.getByText(/Mois 6 sur 6/)).toBeInTheDocument();expect(screen.queryByText(/reprise/)).toBeNull();
 cleanup();mocks.charger.mockResolvedValue({...jour,jour:180});ouvrir();
 expect(await screen.findByRole('heading',{name:'Une lettre à Dieu'})).toBeVisible();
});
it('en anglais, le mois 6 affiche son propre texte validé et le jour 181 reprend la lecture du jour 1',async()=>{
 mocks.charger.mockResolvedValue({...jour,jour:151});
 const vue=render(<ActivitesJourRecette enrollmentId={enrollment} participantId="P1" dateLocale="2026-10-26" langue="en"/>);
 expect(await screen.findByRole('heading',{name:'Manufactured urgency'})).toBeVisible();
 vue.unmount();mocks.charger.mockResolvedValue({...jour,jour:181});
 render(<ActivitesJourRecette enrollmentId={enrollment} participantId="P1" dateLocale="2026-10-26" langue="en"/>);
 expect(await screen.findByRole('heading',{name:'Start with what is possible'})).toBeVisible();
 expect(screen.getByText(/Reading 1 again/)).toBeInTheDocument();
});
it('en anglais, affiche le défi validé de la semaine',async()=>{
 mocks.charger.mockResolvedValue({...jour,jour:9});
 render(<ActivitesJourRecette enrollmentId={enrollment} participantId="P1" dateLocale="2026-10-26" langue="en"/>);
 expect(await screen.findByRole('heading',{name:'Take care of a responsibility'})).toBeVisible();
 expect(screen.getByText(/Challenge of the week · Days 8 to 14 · optional/)).toBeInTheDocument();
});
it('affiche le défi approuvé de la semaine, et le même défi au mois 2 avec la reprise',async()=>{
 mocks.charger.mockResolvedValue({...jour,jour:9});ouvrir();
 expect(await screen.findByRole('heading',{name:'Prendre soin d’une responsabilité'})).toBeVisible();
 expect(screen.getByText(/Défi de la semaine · Jours 8 à 14 · facultatif/)).toBeInTheDocument();
 cleanup();mocks.charger.mockResolvedValue({...jour,jour:59});ouvrir();
 expect(await screen.findByRole('heading',{name:'Choisir la suite avec clarté'})).toBeVisible();
 expect(screen.getByText('De quelle aide as-tu encore besoin ?')).toBeInTheDocument();
});

it('montre un agenda en lecture seule au retour puis efface l’aperçu si la vérification échoue',async()=>{
 const props={compteId:utilisateur,enrollmentId:enrollment,participantId:'P1',dateLocale:'2026-10-26',langue:'fr',finExclue:new Date(Date.now()+60000).toISOString()};
 const premier=render(<ActivitesJourRecette {...props}/>);
 await screen.findByRole('button',{name:'J’ai réalisé cette activité'});
 premier.unmount();
 const cle='habitudes:lecture:'+enrollment+':P1:2026-10-26';
 const originale=lireEnMemoire(cle,utilisateur);
 expect(originale).not.toBeNull();
 garderEnMemoire(cle,utilisateur,originale!.donnees,Date.now()-50000);
 let refuser!:(erreur:Error)=>void;
 mocks.charger.mockReturnValueOnce(new Promise((_resolve,reject)=>{refuser=reject;}));
 render(<ActivitesJourRecette {...props}/>);
 expect(screen.getByText(/Gratitude du matin/)).toBeVisible();
 expect(screen.queryByText('Chargement des activités…')).not.toBeInTheDocument();
 expect(screen.queryByRole('button',{name:'J’ai réalisé cette activité'})).not.toBeInTheDocument();
 await act(async()=>refuser(new Error('accès non vérifié')));
 expect(screen.getByRole('alert')).toBeVisible();
 expect(screen.queryByText(/Gratitude du matin/)).not.toBeInTheDocument();
});

it('remplace un chargement bloqué par un bouton Réessayer',()=>{
 vi.useFakeTimers();
 try{
  mocks.charger.mockReturnValueOnce(new Promise(()=>{}));
  ouvrir();
  expect(screen.getByRole('status')).toHaveTextContent('Chargement des activités…');
  act(()=>vi.advanceTimersByTime(12000));
  expect(screen.getByRole('alert')).toHaveTextContent('Les activités ne peuvent pas être vérifiées');
  expect(screen.getByRole('button',{name:'Actualiser les activités'})).toBeVisible();
 }finally{cleanup();vi.useRealTimers();}
});

it('un retour immédiat réutilise uniquement la journée déjà confirmée du même compte',async()=>{
 const props={compteId:utilisateur,enrollmentId:enrollment,participantId:'P1',dateLocale:'2026-10-26',langue:'fr',finExclue:new Date(Date.now()+60000).toISOString()};
 const premier=render(<ActivitesJourRecette {...props}/>);
 await screen.findByRole('button',{name:'J’ai réalisé cette activité'});
 expect(mocks.charger).toHaveBeenCalledTimes(1);
 premier.unmount();
 const retour=render(<ActivitesJourRecette {...props}/>);
 expect(screen.getByRole('button',{name:'J’ai réalisé cette activité'})).toBeVisible();
 expect(screen.queryByText('Vérification des activités…')).not.toBeInTheDocument();
 expect(mocks.charger).toHaveBeenCalledTimes(1);
 retour.unmount();
 mocks.charger.mockReturnValueOnce(new Promise(()=>{}));
 render(<ActivitesJourRecette {...props} compteId="autre"/>);
 expect(screen.queryByText(/Gratitude du matin/)).not.toBeInTheDocument();
 expect(mocks.charger).toHaveBeenCalledTimes(2);
});

it('n’utilise pas une journée gardée si la période vient de se terminer',async()=>{
 const props={compteId:utilisateur,enrollmentId:enrollment,participantId:'P1',dateLocale:'2026-10-26',langue:'fr',finExclue:new Date(Date.now()+60000).toISOString()};
 const premier=render(<ActivitesJourRecette {...props}/>);
 await screen.findByRole('button',{name:'J’ai réalisé cette activité'});
 premier.unmount();
 mocks.charger.mockReturnValueOnce(new Promise(()=>{}));
 render(<ActivitesJourRecette {...props} finExclue={new Date(Date.now()-1000).toISOString()}/>);
 expect(screen.queryByText(/Gratitude du matin/)).not.toBeInTheDocument();
 expect(mocks.charger).toHaveBeenCalledTimes(2);
});
