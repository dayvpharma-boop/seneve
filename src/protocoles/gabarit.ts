// Squelette de la page Protocoles Green World (en-tête, recherche, onglets). Aucun contenu médical ici.
export const GABARIT = `<header><div class="wrap">
<a class="retour" id="retour" href="#"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Administration</a>
<p class="lbl">Green World · Cabinet Bethesda</p>
<h1 class="lt"><a href="#">Protocoles</a></h1>
<p class="sub0">Tape une maladie, le protocole s’affiche en 4 étapes.</p>
<div class="seg" id="seg" role="radiogroup" aria-label="Apparence"><span class="cur"></span>
<button type="button" role="radio" data-a="systeme"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="2.5" width="14" height="19" rx="3"/><path d="M10 18.5h4"/></svg>Auto</button>
<button type="button" role="radio" data-a="clair"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>Clair</button>
<button type="button" role="radio" data-a="sombre"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.5 14.6A8.6 8.6 0 0 1 9.4 3.5a8.6 8.6 0 1 0 11.1 11.1z"/></svg>Sombre</button>
</div>
</div></header>
<div class="sbar" id="sbar"><div class="wrap">
<form id="sform" role="search"><label class="sr" for="q">Maladie ou symptôme</label>
<div class="sf"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 20 20"/></svg><input id="q" type="search" placeholder="Ulcère, sperme, thyroïde…" autocomplete="off" enterkeyhint="search"></div>
<button class="go" type="submit">Chercher</button></form>
</div></div>
<div class="wrap">
<div class="qchips"><button type="button" data-q="ulcère">Ulcère</button><button type="button" data-q="faiblesse sexuelle">Faiblesse sexuelle</button><button type="button" data-q="sperme">Sperme</button><button type="button" data-q="thyroïde">Thyroïde</button><button type="button" data-q="hormones">Hormones</button><button type="button" data-q="diabète">Diabète</button><button type="button" data-q="hémorroïdes">Hémorroïdes</button><button type="button" data-q="prostate">Prostate</button><button type="button" data-q="infection urinaire">Infection urinaire</button><button type="button" data-q="métaux lourds">Métaux lourds</button><button type="button" data-q="empoisonnement">Empoisonnement</button></div>
<div class="urg"><b>Urgence : hôpital d’abord.</b> Empoisonnement aigu, sang vomi ou selles noires, convulsions, fièvre avec douleur au dos, plus d’urine. Aucun produit ne remplace les soins.</div>
</div>
<main id="main"></main>
<button class="fab" id="fab" type="button" hidden aria-label="Imprimer l’ordonnance"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/></svg>Imprimer</button>
<nav class="tabs" aria-label="Onglets">
<a href="#" data-tab="home"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3.2 2.8 11a1 1 0 0 0 1.3 1.5l.9-.8V20a1 1 0 0 0 1 1h4.5v-5.5h3V21H18a1 1 0 0 0 1-1v-8.3l.9.8a1 1 0 0 0 1.3-1.5z"/></svg>Protocoles</a>
<a href="#catalogue" data-tab="catalogue"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="6.5" r="1.7"/><circle cx="5" cy="12" r="1.7"/><circle cx="5" cy="17.5" r="1.7"/><rect x="9" y="5.4" width="12" height="2.2" rx="1.1"/><rect x="9" y="10.9" width="12" height="2.2" rx="1.1"/><rect x="9" y="16.4" width="12" height="2.2" rx="1.1"/></svg>Catalogue</a>
<a href="#regles" data-tab="regles"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 3h11a3 3 0 0 1 3 3v14a1 1 0 0 1-1 1H6.5A2.5 2.5 0 0 1 4 18.5V4a1 1 0 0 1 1-1zm1 2v11.05A2.5 2.5 0 0 1 6.5 16H17V6a1 1 0 0 0-1-1zm.5 13a.5.5 0 0 0 0 1H17v-1zM9 8h6v1.6H9zm0 3h4.5v1.6H9z"/></svg>Règles</a>
<a href="#historique" data-tab="historique"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>Historique</a>
<a href="#reglages" data-tab="reglages"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.7 2.5l.5 2.3c.6.2 1.2.5 1.7.9l2.2-.8 1.7 2.9-1.8 1.6c.1.6.1 1.2 0 1.8l1.8 1.6-1.7 2.9-2.2-.8c-.5.4-1.1.7-1.7.9l-.5 2.3h-3.4l-.5-2.3c-.6-.2-1.2-.5-1.7-.9l-2.2.8-1.7-2.9 1.8-1.6a5.5 5.5 0 0 1 0-1.8L4.2 7.8l1.7-2.9 2.2.8c.5-.4 1.1-.7 1.7-.9l.5-2.3zM12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z"/></svg>Réglages</a>
</nav>`;
