import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ send: vi.fn(), verify: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { auth: { signInWithOtp: api.send, verifyOtp: api.verify } } }));
import { ConnexionWhatsApp } from '@/components/ConnexionWhatsApp';
import { normaliserTelephone, connexionWhatsAppActivee, erreurWhatsApp } from '@/lib/connexion-whatsapp';

afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllEnvs(); localStorage.clear(); });
const ouvrir = (creation = true, onConnexion = vi.fn()) => {
  api.send.mockResolvedValue({ data: {}, error: null });
  render(<ConnexionWhatsApp creation={creation} langue="fr" enLigne onConnexion={onConnexion} />);
  fireEvent.click(screen.getByRole('button', { name: 'Continuer avec WhatsApp' }));
  if (creation) fireEvent.change(screen.getByLabelText('Ton prénom'), { target: { value: 'Marie' } });
  fireEvent.change(screen.getByLabelText(/Ton numéro WhatsApp/), { target: { value: '+243 812 345 678' } });
  return onConnexion;
};

describe('Connexion WhatsApp', () => {
  it('reste masquée sans activation explicite après recette du fournisseur', () => {
    vi.stubEnv('VITE_WHATSAPP_AUTH_ENABLED', '');
    expect(connexionWhatsAppActivee()).toBe(false);
    vi.stubEnv('VITE_WHATSAPP_AUTH_ENABLED', 'true');
    expect(connexionWhatsAppActivee()).toBe(true);
  });

  it('exige un numéro international, sans deviner le pays', () => {
    expect(normaliserTelephone('0812345678')).toBeNull();
    expect(normaliserTelephone('+243 812 345 678')).toBe('+243812345678');
    expect(normaliserTelephone('00243 812 345 678')).toBe('+243812345678');
    expect(normaliserTelephone('+000012345')).toBeNull();
    expect(normaliserTelephone('+243abc812345678')).toBeNull();
    // 0 tapé par habitude après l'indicatif (vu le 23/12 : +235 0… et +235 … = deux comptes).
    expect(normaliserTelephone('+243 0812 345 678')).toBe('+243812345678');
    expect(normaliserTelephone('+235 0 65 68 50 16')).toBe('+23565685016');
    expect(normaliserTelephone('+225 07 12 34 56 78')).toBe('+2250712345678');
  });

  it('demande un code WhatsApp sans créer de session ni naviguer', async () => {
    const suite = ouvrir();
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    await screen.findByLabelText('Ton code à 6 chiffres, reçu sur WhatsApp');
    expect(api.send).toHaveBeenCalledWith({
      phone: '+243812345678',
      options: { channel: 'sms', shouldCreateUser: true, data: { prenom: 'Marie', langue: 'fr', accueil_whatsapp: 'compte_v1' } },
    });
    expect(suite).not.toHaveBeenCalled();
    expect(api.verify).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Nouveau code possible dans/ })).toBeDisabled();
  });

  it('invite à écrire « CODE » au WhatsApp de SÉNEVÉ pour recevoir le code', async () => {
    ouvrir(false);
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    const lien = await screen.findByRole('link', { name: 'Ouvrir WhatsApp et envoyer CODE' });
    expect(lien).toHaveAttribute('href', 'https://wa.me/243844211119?text=CODE');
    expect(screen.getByText(/envoie le mot/)).toHaveTextContent('Ouvre WhatsApp sur le +243 ••• ••• 678 et envoie le mot CODE à SÉNEVÉ. SÉNEVÉ te répond avec ton code à 6 chiffres : tape-le juste en dessous.');
    expect(screen.getByText(/Si tu as deux WhatsApp/)).toHaveTextContent('Si tu as deux WhatsApp, choisis celui du +243 ••• ••• 678.');
  });

  it('explique clairement qu’aucun compte n’utilise ce numéro', () => {
    expect(erreurWhatsApp('Signups not allowed for otp', false)).toBe('Aucun compte n’utilise encore ce numéro. Choisis « Créer un compte », ou connecte-toi avec ton e-mail et ajoute ton numéro dans Mes réglages.');
  });

  it('se connecter ne crée pas silencieusement un compte', async () => {
    ouvrir(false);
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    await screen.findByLabelText('Ton code à 6 chiffres, reçu sur WhatsApp');
    expect(api.send.mock.calls[0]?.[0].options.shouldCreateUser).toBe(false);
  });

  it('un code incorrect ne donne aucun accès', async () => {
    api.verify.mockResolvedValue({ data: { session: null }, error: { message: 'invalid otp' } });
    const suite = ouvrir();
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    fireEvent.change(await screen.findByLabelText('Ton code à 6 chiffres, reçu sur WhatsApp'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Créer mon compte' }));
    await screen.findByRole('alert');
    expect(suite).not.toHaveBeenCalled();
  });

  it('seule une session vérifiée ouvre la suite', async () => {
    api.verify.mockResolvedValue({ data: { session: { user: { id: 'verified-test' } } }, error: null });
    const suite = ouvrir();
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    fireEvent.change(await screen.findByLabelText('Ton code à 6 chiffres, reçu sur WhatsApp'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Créer mon compte' }));
    await waitFor(() => expect(suite).toHaveBeenCalledTimes(1));
    expect(api.verify).toHaveBeenCalledWith({ phone: '+243812345678', token: '123456', type: 'sms' });
  });

  it('conserve le code hors connexion et bloque la vérification', async () => {
    api.send.mockResolvedValue({ data: {}, error: null });
    const suite = vi.fn();
    const vue = render(<ConnexionWhatsApp creation={false} langue="fr" enLigne onConnexion={suite} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continuer avec WhatsApp' }));
    fireEvent.change(screen.getByLabelText(/Ton numéro WhatsApp/), { target: { value: '+243812345678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    fireEvent.change(await screen.findByLabelText('Ton code à 6 chiffres, reçu sur WhatsApp'), { target: { value: '123456' } });
    vue.rerender(<ConnexionWhatsApp creation={false} langue="fr" enLigne={false} onConnexion={suite} />);
    expect(screen.getByRole('button', { name: 'Me connecter' })).toBeDisabled();
    expect(screen.getByLabelText('Ton code à 6 chiffres, reçu sur WhatsApp')).toHaveValue('123456');
    expect(api.verify).not.toHaveBeenCalled();
  });

  it('sur « Se connecter », un numéro sans compte passe à la création au lieu d’afficher une erreur', async () => {
    api.send.mockResolvedValue({ data: {}, error: { message: 'Signups not allowed for otp' } });
    const pasDeCompte = vi.fn();
    render(<ConnexionWhatsApp creation={false} langue="fr" enLigne onConnexion={vi.fn()} onPasDeCompte={pasDeCompte} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continuer avec WhatsApp' }));
    fireEvent.change(screen.getByLabelText(/Ton numéro WhatsApp/), { target: { value: '+243 812 345 678' } });
    fireEvent.click(screen.getByRole('button', { name: /^Continuer/ }));
    await waitFor(() => expect(pasDeCompte).toHaveBeenCalledWith('+243812345678'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('au retour de WhatsApp (page rechargée), reste à l’étape du code sans remplacer le code reçu', async () => {
    ouvrir();
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    await waitFor(() => expect(api.send).toHaveBeenCalledTimes(1));
    cleanup();
    render(<ConnexionWhatsApp creation langue="fr" enLigne onConnexion={vi.fn()} />);
    expect(screen.getByLabelText('Ton code à 6 chiffres, reçu sur WhatsApp')).toBeInTheDocument();
    expect(api.send).toHaveBeenCalledTimes(1);
  });

  it('ouvre la création avec le numéro déjà saisi et un mot d’explication', () => {
    render(<ConnexionWhatsApp creation langue="fr" enLigne onConnexion={vi.fn()} numeroInitial="+243812345678" avis="Ce numéro n’a pas encore de compte. Ajoute ton prénom pour le créer." />);
    expect(screen.getByLabelText(/Ton numéro WhatsApp/)).toHaveValue('+243812345678');
    expect(screen.getByRole('status')).toHaveTextContent('Ajoute ton prénom pour le créer');
    expect(screen.getByLabelText('Ton prénom')).toBeInTheDocument();
  });
});
