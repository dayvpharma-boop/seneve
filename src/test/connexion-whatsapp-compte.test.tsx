import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ getUser: vi.fn(), updateUser: vi.fn(), verifyOtp: vi.fn(), rpc: vi.fn(), refreshSession: vi.fn(), lien: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: {
  auth: { getUser: api.getUser, updateUser: api.updateUser, verifyOtp: api.verifyOtp, refreshSession: api.refreshSession }, rpc:api.rpc,
  from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: api.lien }) }) }) }),
},siteUrl:(p:string)=>'https://example.invalid/'+p }));
import { ConnexionWhatsAppCompte } from '@/components/ConnexionWhatsAppCompte';

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const sansNumero = (lie: string | null = null) => {
  api.getUser.mockResolvedValue({ data: { user: { id: 'u1', email: 'a@b.c', phone: '' } } });
  api.lien.mockResolvedValue({ data: lie ? { identite_canal: lie } : null, error: null });
};

describe('Profil : se connecter avec WhatsApp', () => {
  it('un compte qui a déjà son numéro le voit, masqué', async () => {
    api.getUser.mockResolvedValue({ data: { user: { id: 'u1', phone: '243844662826',email:'a@b.c',email_confirmed_at:'2026-01-01' } } });
    api.lien.mockResolvedValue({ data: null, error: null });
    const resume = vi.fn();
    render(<ConnexionWhatsAppCompte langue="fr" onResume={resume} />);
    expect(await screen.findByText('Tu peux te connecter avec ton WhatsApp +243 ••• ••• 826 ou avec ton e-mail.')).toBeInTheDocument();
    await waitFor(() => expect(resume).toHaveBeenLastCalledWith('+243 ••• ••• 826'));
    expect(screen.queryByRole('button', { name: 'Continuer' })).toBeNull();
  });

  it('propose le numéro déjà relié et prépare un code de changement de numéro', async () => {
    sansNumero('+243812345678');
    api.updateUser.mockResolvedValue({ data: {}, error: null });
    render(<ConnexionWhatsAppCompte langue="fr" />);
    const champ = await screen.findByLabelText(/Ton numéro WhatsApp/);
    await waitFor(() => expect(champ).toHaveValue('+243812345678'));
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    expect(await screen.findByRole('link', { name: 'Ouvrir WhatsApp et envoyer CODE' })).toHaveAttribute('href', 'https://wa.me/243844211119?text=CODE');
    expect(api.updateUser).toHaveBeenCalledWith({ phone: '+243812345678' });
  });

  it('confirme le numéro avec le code reçu (type changement de numéro)', async () => {
    sansNumero();
    api.updateUser.mockResolvedValue({ data: {}, error: null });
    api.verifyOtp.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    render(<ConnexionWhatsAppCompte langue="fr" />);
    fireEvent.change(await screen.findByLabelText(/Ton numéro WhatsApp/), { target: { value: '+243 812 345 678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    fireEvent.change(await screen.findByLabelText('Ton code à 6 chiffres, reçu sur WhatsApp'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer mon numéro' }));
    await screen.findByText(/C’est fait : ton numéro WhatsApp est ajouté à ton compte\./);
    expect(api.verifyOtp).toHaveBeenCalledWith({ phone: '+243812345678', token: '123456', type: 'phone_change' });
  });

  it('refuse un numéro déjà pris par un autre compte, sans rien changer', async () => {
    sansNumero();
    api.updateUser.mockResolvedValue({ data: {}, error: { message: 'A user with this phone number has already been registered', code: 'phone_exists' } });
    render(<ConnexionWhatsAppCompte langue="fr" />);
    fireEvent.change(await screen.findByLabelText(/Ton numéro WhatsApp/), { target: { value: '+243812345678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ce numéro est déjà utilisé par un autre compte SÉNEVÉ.');
    expect(screen.queryByLabelText('Ton code à 6 chiffres, reçu sur WhatsApp')).toBeNull();
  });
});

const avecNumero=(verifie=true)=>{
 api.getUser.mockResolvedValue({data:{user:{id:'u1',phone:'243812345678',email:verifie?'a@b.c':null,email_confirmed_at:verifie?'2026-01-01':null}}});
 api.lien.mockResolvedValue({data:null,error:null});
};
it('ne retire pas le seul moyen de connexion et propose un e-mail',async()=>{
 avecNumero(false);render(<ConnexionWhatsAppCompte langue="fr"/>);
 fireEvent.click(await screen.findByRole('button',{name:'Retirer mon numéro WhatsApp'}));
 expect(await screen.findByLabelText('Ton e-mail')).toBeInTheDocument();
 expect(screen.queryByRole('button',{name:'Confirmer le retrait'})).toBeNull();
 expect(api.rpc).not.toHaveBeenCalled();
});
it('confirme le numéro, conserve le compte et actualise la session après retrait',async()=>{
 avecNumero();api.rpc.mockResolvedValue({data:{retire:true},error:null});api.refreshSession.mockResolvedValue({data:{},error:null});
 render(<ConnexionWhatsAppCompte langue="fr"/>);
 fireEvent.click(await screen.findByRole('button',{name:'Retirer mon numéro WhatsApp'}));
 const c=screen.getByLabelText('Retape ton numéro WhatsApp complet');
 fireEvent.change(c,{target:{value:'+243811111111'}});expect(screen.getByRole('button',{name:'Confirmer le retrait'})).toBeDisabled();
 fireEvent.change(c,{target:{value:'+243 812 345 678'}});fireEvent.click(screen.getByRole('button',{name:'Confirmer le retrait'}));
 expect(await screen.findByText(/Ton numéro WhatsApp est retiré/)).toBeInTheDocument();
 expect(api.rpc).toHaveBeenCalledWith('retirer_numero_whatsapp',{p_confirmation:'+243 812 345 678'});
 expect(api.refreshSession).toHaveBeenCalled();
});
it('un refus serveur laisse le numéro et permet de réessayer',async()=>{
 avecNumero();api.rpc.mockResolvedValue({data:null,error:{message:'email requis'}});render(<ConnexionWhatsAppCompte langue="fr"/>);
 fireEvent.click(await screen.findByRole('button',{name:'Retirer mon numéro WhatsApp'}));
 fireEvent.change(screen.getByLabelText('Retape ton numéro WhatsApp complet'),{target:{value:'+243812345678'}});
 fireEvent.click(screen.getByRole('button',{name:'Confirmer le retrait'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('n’a pas pu être retiré');
 expect(screen.getByRole('button',{name:'Confirmer le retrait'})).toBeEnabled();
});
it('un compte existant change de numéro uniquement après validation OTP',async()=>{
 avecNumero();api.updateUser.mockResolvedValue({error:null});api.verifyOtp.mockResolvedValue({data:{user:{id:'u1'}},error:null});
 render(<ConnexionWhatsAppCompte langue="en"/>);
 fireEvent.click(await screen.findByRole('button',{name:'Change number'}));
 fireEvent.change(screen.getByLabelText(/Your WhatsApp number/),{target:{value:'+243822222222'}});
 fireEvent.click(screen.getByRole('button',{name:'Continue'}));
 fireEvent.change(await screen.findByLabelText('Your 6-digit code, received on WhatsApp'),{target:{value:'12a3456'}});
 expect(screen.getByLabelText('Your 6-digit code, received on WhatsApp')).toHaveValue('123456');
 fireEvent.click(screen.getByRole('button',{name:'Confirm my number'}));
 expect(await screen.findByText(/Done: your WhatsApp number/)).toBeInTheDocument();
 expect(api.verifyOtp).toHaveBeenCalledWith({phone:'+243822222222',token:'123456',type:'phone_change'});
});
it('hors connexion aucun changement ou retrait n’est proposé',async()=>{
 avecNumero();render(<ConnexionWhatsAppCompte langue="fr" enLigne={false}/>);
 expect(await screen.findByRole('button',{name:'Retirer mon numéro WhatsApp'})).toBeDisabled();
 expect(screen.getByRole('button',{name:'Changer de numéro'})).toBeDisabled();
});
it('ajoute un e-mail au même compte sans créer de nouveau compte',async()=>{
 avecNumero(false);api.updateUser.mockResolvedValue({error:null});render(<ConnexionWhatsAppCompte langue="fr"/>);
 fireEvent.click(await screen.findByRole('button',{name:'Retirer mon numéro WhatsApp'}));
 fireEvent.change(await screen.findByLabelText('Ton e-mail'),{target:{value:'essai@example.invalid'}});
 fireEvent.click(screen.getByRole('button',{name:'Envoyer l’e-mail de vérification'}));
 expect(await screen.findByText(/Ouvre le lien de confirmation/)).toBeInTheDocument();
 expect(api.updateUser).toHaveBeenCalledWith({email:'essai@example.invalid'},{emailRedirectTo:'https://example.invalid/reglages?rubrique=email-achats'});
});
