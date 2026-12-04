import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {MemoryRouter} from 'react-router-dom';
import {CarteTutoInstallation} from '@/components/TutoInstallation';
import {Installer} from '@/routes/installer';

beforeEach(()=>localStorage.clear());
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('met le bon tutoriel en français ou en anglais et ne précharge pas les vidéos',()=>{
 render(<MemoryRouter initialEntries={['/installer?lang=en']}><Installer/></MemoryRouter>);
 const video=()=>document.querySelector('video')!;
 expect(video().getAttribute('src')).toContain('SENEVE-installer-iphone-en-9x16.mp4');
 expect(video()).toHaveAttribute('preload','none');expect(video()).not.toHaveAttribute('autoplay');
 fireEvent.click(screen.getByRole('button',{name:'Android'}));
 expect(video().getAttribute('src')).toContain('SENEVE-installer-android-en-9x16.mp4');
 fireEvent.error(video());
 expect(screen.getByText(/follow the steps below/)).toBeVisible();
 expect(screen.getByRole('heading',{name:'Steps for Android'})).toBeVisible();
});
it('se masque seulement pour le compte de la visite et reste discret en mode installé',()=>{
 const carte=(compte:string)=>render(<MemoryRouter><CarteTutoInstallation langue="fr" compte={compte}/></MemoryRouter>);
 const premier=carte('A');
 fireEvent.click(screen.getByRole('button',{name:'Masquer le tuto d’installation'}));premier.unmount();
 const retour=carte('A');expect(screen.queryByText('Voir le tuto')).not.toBeInTheDocument();retour.unmount();
 const autre=carte('B');expect(screen.getByText('Voir le tuto')).toBeVisible();autre.unmount();
 vi.stubGlobal('matchMedia',vi.fn(()=>({matches:true})));
 carte('C');expect(screen.queryByText('Voir le tuto')).not.toBeInTheDocument();
});
