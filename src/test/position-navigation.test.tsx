import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {Link,MemoryRouter,useLocation,useNavigate} from 'react-router-dom';
import {PositionNavigation} from '@/components/PositionNavigation';

function Ecrans(){
 const {pathname}=useLocation(),navigate=useNavigate();
 return <><PositionNavigation/><h1>{pathname}</h1><Link to="/habitudes/depenses">Ouvrir Dépenses</Link>
 <Link to="/admin">Ouvrir administration</Link><button onClick={()=>navigate(-1)}>Retour</button></>;
}
afterEach(()=>{cleanup();vi.restoreAllMocks();delete (window as unknown as {scrollY?:number}).scrollY;});
it('restaure la position au retour en arrière et ne la transmet pas à une nouvelle page',()=>{
 let y=0;Object.defineProperty(window,'scrollY',{get:()=>y,configurable:true});
 const scroll=vi.spyOn(window,'scrollTo').mockImplementation((o:ScrollToOptions|number)=>{y=typeof o==='number'?0:o.top??0;});
 render(<MemoryRouter initialEntries={['/habitudes/rapport']}><Ecrans/></MemoryRouter>);
 y=530;fireEvent.scroll(window);
 fireEvent.click(screen.getByRole('link',{name:'Ouvrir Dépenses'}));expect(y).toBe(0);
 y=95;fireEvent.scroll(window);
 fireEvent.click(screen.getByRole('button',{name:'Retour'}));
 expect(screen.getByRole('heading')).toHaveTextContent('/habitudes/rapport');
 expect(scroll).toHaveBeenLastCalledWith({top:530,behavior:'instant'});
});
it('ne change pas la position de l’administration',()=>{
 const scroll=vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
 render(<MemoryRouter initialEntries={['/habitudes/rapport']}><Ecrans/></MemoryRouter>);
 fireEvent.click(screen.getByRole('link',{name:'Ouvrir administration'}));
 expect(screen.getByRole('heading')).toHaveTextContent('/admin');
 expect(scroll).not.toHaveBeenCalled();
});
