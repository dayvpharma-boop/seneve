import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
const api=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock('@/lib/supabase',()=>({supabase:{rpc:api.rpc}}));
import {RechercheCompteAdministration} from '@/components/RechercheCompteAdministration';
afterEach(()=>{cleanup();vi.resetAllMocks();});
it('recherche un compte sans e-mail et confirme son ID avant suppression',async()=>{
 const refresh=vi.fn();api.rpc.mockResolvedValueOnce({data:[{user_id:'phone-user',prenom:'EXEMPLE',email:null,telephone:'+243812345678'}],error:null}).mockResolvedValueOnce({data:{supprime:true},error:null});
 render(<RechercheCompteAdministration onChanged={refresh}/>);
 fireEvent.change(screen.getByLabelText('E-mail ou numéro WhatsApp'),{target:{value:'+243812345678'}});
 fireEvent.click(screen.getByRole('button',{name:'Rechercher le compte'}));
 expect(await screen.findByText('EXEMPLE')).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Supprimer ce compte'}));
 fireEvent.change(screen.getByLabelText(/tape le numéro WhatsApp/),{target:{value:'+243812345678'}});
 fireEvent.click(screen.getByRole('button',{name:'Supprimer définitivement'}));
 await waitFor(()=>expect(refresh).toHaveBeenCalled());
 expect(api.rpc).toHaveBeenNthCalledWith(2,'staff_supprimer_compte_identite',{p_user:'phone-user',p_confirmation:'+243812345678'});
 expect(screen.queryByText('EXEMPLE')).toBeNull();
});
it('ne propose aucune suppression si la recherche échoue',async()=>{
 api.rpc.mockRejectedValue(Error('network'));render(<RechercheCompteAdministration onChanged={()=>{}}/>);
 fireEvent.change(screen.getByLabelText('E-mail ou numéro WhatsApp'),{target:{value:'a@example.invalid'}});
 fireEvent.click(screen.getByRole('button',{name:'Rechercher le compte'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('Recherche indisponible');
 expect(screen.queryByRole('button',{name:'Supprimer ce compte'})).toBeNull();
});
