import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  session: vi.fn(),
  listener: null as null | ((event: string, session: { user: { id: string } } | null) => void),
}));
vi.mock('@/lib/supabase', () => ({ supabase: { auth: {
  getSession: () => m.session(),
  onAuthStateChange: (f: typeof m.listener) => { m.listener = f; return { data: { subscription: { unsubscribe: () => { m.listener = null; } } } }; },
} } }));
import { ComptePrive } from '@/components/ComptePrive';

beforeEach(() => { m.session.mockReset(); });
afterEach(cleanup);
function ouvrir(path = '/journal') {
  render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/journal" element={<ComptePrive enfants={id => <p>Compte {id}</p>} />} />
    <Route path="/connexion" element={<p>Connexion requise</p>} />
  </Routes></MemoryRouter>);
}
it('un chargement tardif de l’ancien compte ne remplace pas le nouveau', async () => {
  let terminer!: (v: unknown) => void;
  m.session.mockReturnValue(new Promise(resolve => { terminer = resolve; }));
  ouvrir();
  act(() => m.listener?.('SIGNED_IN', { user: { id: 'B' } }));
  expect(screen.getByText('Compte B')).toBeInTheDocument();
  await act(async () => { terminer({ data: { session: { user: { id: 'A' } } }, error: null }); });
  expect(screen.getByText('Compte B')).toBeInTheDocument();
  expect(screen.queryByText('Compte A')).toBeNull();
});
it('une déconnexion survenue pendant le chargement ne réaffiche pas le compte', async () => {
  let terminer!: (v: unknown) => void;
  m.session.mockReturnValue(new Promise(resolve => { terminer = resolve; }));
  ouvrir();
  act(() => m.listener?.('SIGNED_OUT', null));
  expect(screen.getByText('Connexion requise')).toBeInTheDocument();
  await act(async () => { terminer({ data: { session: { user: { id: 'A' } } }, error: null }); });
  expect(screen.queryByText('Compte A')).toBeNull();
});
it('un échec de session garde les écrans privés fermés et permet une nouvelle tentative', async () => {
  m.session.mockRejectedValueOnce(new Error('indisponible'));
  ouvrir();
  expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de vérifier ta connexion');
  expect(screen.queryByText(/Compte/)).toBeNull();
});
it.each(['fr', 'en'])('chargement, erreur et nouvelle tentative en %s sans ouvrir les données privées', async langue => {
  let terminer!: (v: unknown) => void;
  m.session.mockReturnValueOnce(new Promise(resolve => { terminer = resolve; }));
  m.session.mockResolvedValueOnce({ data: { session: { user: { id: 'A' } } }, error: null });
  ouvrir(`/journal?lang=${langue}`);
  expect(screen.getByRole('status')).toHaveTextContent(langue === 'en' ? 'Loading…' : 'Chargement…');
  expect(screen.getByRole('main')).toHaveAttribute('lang', langue);
  await act(async () => { terminer({ data: { session: null }, error: { message: 'network' } }); });
  expect(screen.getByRole('alert')).toHaveTextContent(langue === 'en' ? 'Unable to check your connection.' : 'Impossible de vérifier ta connexion.');
  expect(screen.queryByText('Compte A')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: langue === 'en' ? 'Try again' : 'Réessayer' }));
  expect(await screen.findByText('Compte A')).toBeInTheDocument();
});

function RetourEmail(){const l=useLocation();return <p>{l.search} {l.state?.retour}</p>;}
it.each(['fr','en'])('le lien e-mail reprend le même compte après connexion en %s',async langue=>{
 m.session.mockResolvedValue({data:{session:null},error:null});
 render(<MemoryRouter initialEntries={['/reglages?lang='+langue+'#email-achats']}><Routes>
 <Route path="/reglages" element={<ComptePrive enfants={()=> <p>Privé</p>}/>}/>
 <Route path="/connexion" element={<RetourEmail/>}/></Routes></MemoryRouter>);
 expect(await screen.findByText(langue==='en'?'?mode=signin&lang=en /reglages?lang=en#email-achats':'?mode=signin /reglages#email-achats')).toBeInTheDocument();
});
