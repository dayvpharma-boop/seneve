import { useState } from 'react';
import { arriveeConfirmationEmail, marquerConfirmationVue } from '@/lib/arrivee-confirmation';
import './BandeauConfirmation.css';

/** Message « adresse confirmée » affiché sur la page d'arrivée après le lien de l'e-mail (espace ou livre). */
export function BandeauConfirmation() {
  const [ouvert, setOuvert] = useState(() => arriveeConfirmationEmail());
  if (!ouvert) return null;
  const en = document.documentElement.lang === 'en' || new URLSearchParams(window.location.search).get('lang') === 'en';
  const fermer = () => { marquerConfirmationVue(); setOuvert(false); };
  return <div className="bandeau-confirmation" role="status">
    <p><strong>{en ? 'Your email address is confirmed.' : 'Ton adresse e-mail est confirmée.'}</strong>{' '}
      {en ? 'Welcome to SÉNEVÉ: your account is open, you can continue.' : 'Bienvenue dans SÉNEVÉ : ton compte est ouvert, tu peux continuer.'}</p>
    <button type="button" onClick={fermer} aria-label={en ? 'Close' : 'Fermer'}>×</button>
  </div>;
}
