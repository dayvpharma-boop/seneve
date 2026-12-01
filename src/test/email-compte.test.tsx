import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
const api=vi.hoisted(()=>({getUser:vi.fn(),updateUser:vi.fn()}));
vi.mock('@/lib/supabase',()=>({supabase:{auth:api},siteUrl:(p:string)=>'https://example.invalid/'+p}));
import {EmailCompte} from '@/components/EmailCompte';
afterEach(()=>{cleanup();vi.resetAllMocks();});
const user=(email:string|null=null,verified=false)=>({data:{user:{id:'U1',email,email_confirmed_at:verified?'2026-01-01':null}},error:null});
it('ajoute l’e-mail au même compte et garde la langue du lien de confirmation',async()=>{
 api.getUser.mockResolvedValue(user());api.updateUser.mockResolvedValue({error:null});render(<EmailCompte langue="en"/>);
 fireEvent.change(await screen.findByLabelText('Your email'),{target:{value:'one@example.invalid'}});
 fireEvent.click(screen.getByRole('button',{name:'Send verification email'}));
 expect(await screen.findByText(/Open the confirmation link/)).toBeInTheDocument();
 expect(api.updateUser).toHaveBeenCalledWith({email:'one@example.invalid'},{emailRedirectTo:'https://example.invalid/reglages?rubrique=email-achats&lang=en'});
});
it('ne remplace pas un e-mail confirmé entre deux onglets',async()=>{
 api.getUser.mockResolvedValueOnce(user()).mockResolvedValue(user('existing@example.invalid',true));render(<EmailCompte/>);
 fireEvent.change(await screen.findByLabelText('Ton e-mail'),{target:{value:'another@example.invalid'}});
 fireEvent.click(screen.getByRole('button',{name:'Envoyer l’e-mail de vérification'}));
 expect(await screen.findByText(/E-mail confirmé/)).toBeInTheDocument();expect(api.updateUser).not.toHaveBeenCalled();
});
it('ne confirme pas un e-mail simplement parce que le lien a été demandé',async()=>{
 api.getUser.mockResolvedValue(user());const done=vi.fn();render(<EmailCompte onVerifie={done}/>);
 fireEvent.click(await screen.findByRole('button',{name:'Vérifier la confirmation de mon e-mail'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('Ouvre le lien');expect(done).not.toHaveBeenCalled();
});
it('affiche un refus sans changer le compte ni annoncer une confirmation',async()=>{
 api.getUser.mockResolvedValue(user());api.updateUser.mockResolvedValue({error:{message:'email_exists'}});render(<EmailCompte/>);
 fireEvent.change(await screen.findByLabelText('Ton e-mail'),{target:{value:'used@example.invalid'}});fireEvent.click(screen.getByRole('button',{name:'Envoyer l’e-mail de vérification'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('aide SÉNEVÉ');expect(screen.queryByText(/E-mail confirmé/)).toBeNull();
});
it('bloque la mutation si le compte change avant l’envoi',async()=>{
 api.getUser.mockResolvedValueOnce(user()).mockResolvedValue({data:{user:{id:'U2'}},error:null});render(<EmailCompte/>);
 fireEvent.change(await screen.findByLabelText('Ton e-mail'),{target:{value:'one@example.invalid'}});fireEvent.click(screen.getByRole('button',{name:'Envoyer l’e-mail de vérification'}));
 await screen.findByRole('alert');expect(api.updateUser).not.toHaveBeenCalled();
});
it('hors connexion les actions sont désactivées',async()=>{
 api.getUser.mockResolvedValue(user());render(<EmailCompte enLigne={false}/>);
 expect(await screen.findByLabelText('Ton e-mail')).toBeDisabled();expect(screen.getByRole('button',{name:'Vérifier la confirmation de mon e-mail'})).toBeDisabled();
});
