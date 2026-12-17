import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cheminSuiteLivre, formatSuiteLivre, reprendreSuiteLivre, retenirSuiteLivre } from '@/lib/suite-livre';

// Extrait du livre réservé aux comptes SÉNEVÉ (17/12/2026) : retour à l'extrait après l'inscription.
const m = vi.hoisted(() => ({ session: null as null | { user: { id: string } } }));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      signUp: () => Promise.resolve({ data: { user: { identities: [{}] }, session: m.session }, error: null }),
      signInWithPassword: () => Promise.resolve({ error: null }),
      resetPasswordForEmail: () => Promise.resolve({ error: null }),
      resend: () => Promise.resolve({ error: null }),
    },
  },
  siteUrl: (p: string) => p,
}));
import { Connexion } from '@/routes/connexion';

beforeEach(() => { localStorage.clear(); m.session = null; });
afterEach(cleanup);

describe('suite-livre', () => {
  it('ne connaît que les deux formats du livre', () => {
    expect(formatSuiteLivre('livre-pdf')).toBe('pdf');
    expect(formatSuiteLivre('livre-audio')).toBe('audio');
    expect(formatSuiteLivre('habitudes')).toBeNull();
    expect(formatSuiteLivre(null)).toBeNull();
    expect(cheminSuiteLivre('audio', 'en')).toBe('/livre/audio?lang=en');
    expect(formatSuiteLivre('bibliotheque')).toBe('bibliotheque');
    expect(cheminSuiteLivre('bibliotheque', 'fr')).toBe('/bibliotheque');
  });
  it('garde la page du livre une seule fois et refuse toute autre adresse', () => {
    retenirSuiteLivre('/livre/pdf');
    expect(reprendreSuiteLivre()).toBe('/livre/pdf');
    expect(reprendreSuiteLivre()).toBeNull();
    retenirSuiteLivre('https://exemple.com/livre/pdf');
    expect(reprendreSuiteLivre()).toBeNull();
    localStorage.setItem('seneve:suite-livre:v1', JSON.stringify({ chemin: '/admin', le: Date.now() }));
    expect(reprendreSuiteLivre()).toBeNull();
  });
  it('oublie la page après 24 heures', () => {
    localStorage.setItem('seneve:suite-livre:v1', JSON.stringify({ chemin: '/livre/pdf', le: Date.now() - 25 * 3600 * 1000 }));
    expect(reprendreSuiteLivre()).toBeNull();
  });
});

const ouvrir = (chemin: string) => render(<MemoryRouter initialEntries={[chemin]}><Routes>
  <Route path="/connexion" element={<Connexion />} />
  <Route path="/livre/pdf" element={<h1>Extrait PDF</h1>} />
  <Route path="/livre/audio" element={<h1>Extrait audio</h1>} />
  <Route path="/espace" element={<h1>Espace</h1>} />
  <Route path="/bibliotheque" element={<h1>Bibliothèque</h1>} />
</Routes></MemoryRouter>);

function remplir(prenom = true) {
  if (prenom) fireEvent.change(screen.getByLabelText('Ton prénom'), { target: { value: 'Marie' } });
  fireEvent.change(screen.getByLabelText(/E-mail/), { target: { value: 'marie@example.com' } });
  fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: 'motdepasse1' } });
}

describe('Connexion venue de la page du livre', () => {
  it('après la connexion, ouvre l’extrait demandé et ne garde rien pour plus tard', async () => {
    ouvrir('/connexion?mode=signin&suite=livre-pdf');
    remplir(false);
    fireEvent.click(screen.getByRole('button', { name: /Se connecter/ }));
    expect(await screen.findByRole('heading', { name: 'Extrait PDF' })).toBeTruthy();
    expect(localStorage.getItem('seneve:suite-livre:v1')).toBeNull();
  });
  it('dès l’arrivée, garde l’extrait pour un retour par Google ou par le lien de confirmation', () => {
    ouvrir('/connexion?suite=livre-audio&lang=en');
    expect(reprendreSuiteLivre()).toBe('/livre/audio?lang=en');
  });
  it('inscription avec e-mail à confirmer : garde l’extrait pour le retour', async () => {
    ouvrir('/connexion?suite=livre-audio');
    remplir();
    fireEvent.click(screen.getByRole('button', { name: /Créer un compte/ }));
    await waitFor(() => expect(localStorage.getItem('seneve:suite-livre:v1')).toContain('/livre/audio'));
  });
  it('inscription ouverte tout de suite : va directement à l’extrait', async () => {
    m.session = { user: { id: 'u1' } };
    ouvrir('/connexion?suite=livre-pdf');
    remplir();
    fireEvent.click(screen.getByRole('button', { name: /Créer un compte/ }));
    expect(await screen.findByRole('heading', { name: 'Extrait PDF' })).toBeTruthy();
  });
  it('sans suite, la connexion mène toujours à l’espace', async () => {
    ouvrir('/connexion?mode=signin&suite=autre');
    remplir(false);
    fireEvent.click(screen.getByRole('button', { name: /Se connecter/ }));
    expect(await screen.findByRole('heading', { name: 'Espace' })).toBeTruthy();
  });  it('venu de la bibliothèque : après la connexion, retour à la bibliothèque', async () => {
    ouvrir('/connexion?mode=signin&suite=bibliotheque');
    remplir(false);
    fireEvent.click(screen.getByRole('button', { name: /Se connecter/ }));
    expect(await screen.findByRole('heading', { name: 'Bibliothèque' })).toBeTruthy();
  });
});
