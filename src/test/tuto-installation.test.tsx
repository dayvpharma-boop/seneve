import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,expect,it} from 'vitest';
import {MemoryRouter} from 'react-router-dom';
import {TutosInstallationNotifications} from '@/components/TutoInstallation';
import {Installer} from '@/routes/installer';
import {dansMoisInstallation,doitVoirAnnonceInstallation,META_TUTO_VU} from '@/lib/tutos-installation';

afterEach(cleanup);
it('met le bon tutoriel en français ou en anglais et ne précharge pas les vidéos',()=>{
 render(<MemoryRouter initialEntries={['/installer?lang=en']}><Installer/></MemoryRouter>);
 const video=()=>document.querySelector('video')!;
 expect(video()).toHaveAttribute('src', expect.stringContaining('SENEVE-installer-iphone-en-9x16.mp4'));
 expect(video()).toHaveAttribute('preload','none');expect(video()).not.toHaveAttribute('autoplay');
 fireEvent.click(screen.getByRole('button',{name:'Android'}));
 expect(video()).toHaveAttribute('src', expect.stringContaining('SENEVE-installer-android-en-9x16.mp4'));
 fireEvent.error(video());
 expect(screen.getByText(/follow the steps below/)).toBeVisible();
 expect(screen.getByRole('heading',{name:'Steps for Android'})).toBeVisible();
});
it('propose les quatre combinaisons dans Notifications sans lancer ni télécharger les autres vidéos',()=>{
 render(<MemoryRouter><TutosInstallationNotifications langue="fr"/></MemoryRouter>);
 expect(document.querySelector('video')).toBeNull();
 for(const [titre,src] of [['iPhone · Français','iphone-fr'],['iPhone · English','iphone-en'],['Android · Français','android-fr'],['Android · English','android-en']]){
  const bouton=screen.getByRole('button',{name:titre});
  fireEvent.click(bouton);
  const videos=document.querySelectorAll('video');
  expect(videos).toHaveLength(1);
  expect(videos[0]).toHaveAttribute('src',expect.stringContaining(`SENEVE-installer-${src}-9x16.mp4`));
  expect(videos[0]).toHaveAttribute('preload','none');
  expect(videos[0]).not.toHaveAttribute('autoplay');
  expect(bouton).toHaveAttribute('aria-expanded','true');
 }
});
it('calcule 30 jours depuis la création et ne rejoue pas une bienvenue synchronisée ou antérieure au lancement',()=>{
 const date='2026-12-05T08:00:00Z', debut=Date.parse(date), fin=debut+30*86400000;
 expect(dansMoisInstallation(date,debut)).toBe(true);
 expect(dansMoisInstallation(date,fin-1)).toBe(true);
 expect(dansMoisInstallation(date,fin)).toBe(false);
 expect(dansMoisInstallation(date,debut-1)).toBe(false);
 expect(dansMoisInstallation(undefined,debut)).toBe(false);
 const compte={id:'test-dates',created_at:date};
 expect(doitVoirAnnonceInstallation(compte,debut)).toBe(true);
 expect(doitVoirAnnonceInstallation({...compte,user_metadata:{[META_TUTO_VU]:true}},debut)).toBe(false);
 expect(doitVoirAnnonceInstallation({...compte,created_at:'2026-12-01T08:00:00Z'},debut)).toBe(false);
});
