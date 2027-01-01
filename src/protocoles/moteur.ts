// @ts-nocheck
/* Protocoles Green World — moteur de la page (repris de la page « Protocoles Green World » du 1er janvier 2027).
 * Réservé à l'administrateur : le contenu (D) vient du serveur par staff_gw_contenu() et n'est jamais dans ce dépôt.
 * demarrerProtocoles(racine, D, api) affiche la page dans « racine » et renvoie une fonction de nettoyage.
 * api : enregistrer(fiche), lister(recherche), lire(id), modifier(...), supprimer(id), statistiques(). */
import CSS from './protocoles.css?inline';
import {GABARIT} from './gabarit';
export function demarrerProtocoles(hote, D, api) {
const nettoyages = [];
/* Page isolée dans une ombre (shadow DOM) : ses styles ne touchent pas à SÉNEVÉ, et inversement */
const racine = hote.shadowRoot || hote.attachShadow({mode: 'open'});
racine.innerHTML = '<style>' + CSS + '</style>' + GABARIT;
const $ = id => racine.getElementById(id);
$('retour')?.addEventListener('click', e => { e.preventDefault(); api.retour?.(); });
const obsPile = new MutationObserver(() => { for (const c of racine.querySelectorAll('.stack td:not([data-l])')) { let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan; c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || ''; } });
obsPile.observe(racine, {childList: true, subtree: true}); nettoyages.push(() => obsPile.disconnect());
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’'`]/g, ' ').replace(/[^a-z0-9β]+/g, ' ').trim();

/* ---------- Sections et profils ---------- */
const SLUGS = {'Estomac':'estomac','Sexualité':'sexualite','Fertilité':'fertilite','Thyroïde':'thyroide','Troubles hormonaux, femme et homme':'hormones','Hémorroïdes':'hemorroides','Diabète et problème de sucre':'diabete','Reins':'reins','Prostate':'prostate','Infections urinaires':'infections-urinaires','Toxines et métaux lourds':'toxines','Empoisonnement':'empoisonnement'};
const SHORT = {'diabete':'Diabète','toxines':'Toxines et métaux lourds','hormones':'Troubles hormonaux'};
const secs = D.sections.filter(s => SLUGS[s.title]).map(s => {
  const slug = SLUGS[s.title];
  const sec = {slug, title: s.title, short: SHORT[slug] || s.title, intro: s.intro, detox: null, profiles: [], others: [], hygiene: null};
  for (const sub of s.subs) {
    const m = sub.title.match(/^Profil ([A-F])\. (.*)$/);
    if (m) sec.profiles.push({letter: m[1], name: m[2], blocks: sub.blocks, slug: slug + '-' + m[1].toLowerCase()});
    else if (/^Étape 1/.test(sub.title)) sec.detox = sub;
    else if (/^Hygiène/.test(sub.title)) sec.hygiene = sub;
    else sec.others.push(sub);
  }
  return sec;
});
const cadre = D.sections.find(s => s.title.startsWith('Cadre'));
const recap = D.sections.find(s => s.title.startsWith('Tableau'));
const bySlug = {};
secs.forEach(s => { bySlug[s.slug] = {sec: s}; s.profiles.forEach(p => bySlug[p.slug] = {sec: s, prof: p}); });

/* ---------- Signes d'alerte (liste du document, répartie par terrain) ---------- */
/* Textes des signes d'alerte : dans le contenu venu de la base (réservé à l'administrateur) */
const AL = D.alertes || {};
const ALERTS = D.alertesTerrains || {};
const urgent = k => /urgence|hôpital/.test(AL[k]) && !/^Homme|^Femme :/.test(AL[k]);

/* ---------- Mots de recherche (français courant, fautes tolérées) ---------- */
const KW = {
  'estomac': ['estomac','mal d estomac','mal au ventre','ventre'],
  'estomac-a': ['ulcere','ulcere gastrique','gastrite','brulures','brulure d estomac','estomac qui brule','ventre qui brule','aigreurs','acidite','reflux','remontees acides','helicobacter','pylori','creux de l estomac'],
  'estomac-b': ['digestion lente','ballonnement','ballonnements','lourdeur','rots','manque d appetit','pas d appetit','appetit','gaz','dyspepsie','estomac lent','mauvaise digestion'],
  'estomac-c': ['alcool','buveur','medicaments','anti inflammatoires','antidouleurs','malbouffe','estomac abime','gueule de bois'],
  'estomac-d': ['parasites','vers','vers intestinaux','amibes','amibiase','diarrhee','dysenterie','infection digestive','demangeaisons anales','oxyures','ascaris','enfant malnutri'],
  'sexualite': ['sexualite','sexe','faiblesse sexuelle','probleme sexuel','rapport sexuel','sante sexuelle','ist','mst','infection sexuellement transmissible','depistage','ecoulement'],
  'sexualite-a': ['libido','baisse de libido','manque de desir','desir','fatigue sexuelle','faiblesse sexuelle','faiblesse sexuelle homme'],
  'sexualite-b': ['impuissance','erection','dysfonction erectile','trouble de l erection','faiblesse sexuelle','panne','ne bande pas','bander'],
  'sexualite-c': ['ejaculation precoce','precoce','ejaculation','finit vite','vient vite'],
  'sexualite-d': ['prostate et sexualite'],
  'sexualite-e': ['femme','frigidite','secheresse vaginale','secheresse intime','desir feminin','baisse de desir femme','libido femme','menopause et desir'],
  'sexualite-f': ['douleur pendant les rapports','rapports douloureux','dyspareunie','pertes','pertes blanches','pertes vaginales','demangeaisons vaginales','infection gynecologique','inflammation gynecologique','vaginite','mycose'],
  'fertilite': ['fertilite','infertilite','sterilite','bebe','avoir un bebe','avoir un enfant','faire un enfant','concevoir','tomber enceinte','desir d enfant','ne tombe pas enceinte'],
  'fertilite-a': ['sperme','spermogramme','spermatozoides','valoriser le sperme','ameliorer le sperme','qualite du sperme','sperme faible','sperme liquide','oligospermie','asthenospermie','azoospermie','sterilite masculine','infertilite masculine','fertilite homme'],
  'fertilite-b': ['ovulation','pas d ovulation','ovulation difficile','cycles irreguliers','fertilite femme','infertilite feminine','sterilite feminine'],
  'fertilite-c': ['trompes','trompes bouchees','infection gynecologique ancienne','apres avortement','infection ancienne'],
  'fertilite-d': ['fertilite apres 35 ans','fertilite apres 40 ans','enfant apres 35 ans','enfant apres 40 ans'],
  'fertilite-e': ['couple sans enfant','infertilite du couple','infertilite inexpliquee','sans cause trouvee'],
  'thyroide': ['thyroide','tyroide','tiroide','thyroid','goitre','tsh','t4','t3','levothyroxine','levothyrox'],
  'thyroide-a': ['hypothyroidie','thyroide lente','hypothyroide'],
  'thyroide-b': ['hyperthyroidie','hyperthyroide','basedow','thyroide qui s emballe'],
  'thyroide-c': ['goitre','nodule thyroide','nodule de la thyroide','cou gonfle','boule au cou'],
  'hormones': ['hormones','hormone','troubles hormonaux','trouble hormonal','desequilibre hormonal','dereglement hormonal','regler les hormones','reguler les hormones','hormonal'],
  'hormones-a': ['regles irregulieres','regles douloureuses','dysmenorrhee','syndrome premenstruel','spm','regles','cycle menstruel','retard de regles'],
  'hormones-b': ['ovaires polykystiques','sopk','opk','kystes aux ovaires','kyste ovarien','acne','poils','hirsutisme'],
  'hormones-c': ['seins douloureux','seins gonfles','nodule du sein','nodules seins','fibrome','fibromes','myome','oestrogenes','regles abondantes'],
  'hormones-d': ['menopause','premenopause','preménopause','bouffees de chaleur','sueurs nocturnes','sueurs la nuit'],
  'hormones-e': ['testosterone','baisse de testosterone','andropause','hormones homme','hormone masculine'],
  'hemorroides': ['hemorroides','hemorroide','kokoro','anus'],
  'hemorroides-a': ['constipation','selles dures','hemorroides constipation'],
  'hemorroides-b': ['crise hemorroidaire','hemorroides externes','hemorroides sorties','gonflement anus','douleur anus'],
  'hemorroides-c': ['hemorroides qui saignent','saignement anal','sang dans les selles','sang anus','saigne'],
  'diabete': ['diabete','sucre','glycemie','trop de sucre','sucre dans le sang','hyperglycemie','diabetique','diabete type 2'],
  'diabete-a': ['glycemie limite','prediabete','debut de diabete','diabete debutant'],
  'diabete-b': ['diabete surpoids','surpoids','obesite','gros ventre','perdre du poids'],
  'diabete-c': ['diabete tension','tension','hypertension','cholesterol','triglycerides','lipides'],
  'diabete-d': ['complications du diabete','pied diabetique','plaie du pied','fourmillements','neuropathie','retinopathie','vue qui baisse'],
  'diabete-e': ['insuline','metformine','antidiabetiques','sous traitement diabete'],
  'reins': ['rein','reins','mal aux reins','creatinine','insuffisance renale','lombaires','calculs renaux','calcul renal','cailloux dans les reins','nephropathie'],
  'reins-a': ['reins fatigues','fatigue renale','douleurs lombaires','jambes lourdes'],
  'reins-b': ['reins tension','reins diabete','proteines dans les urines','urines mousseuses','chevilles gonflees','oedemes'],
  'prostate': ['prostate','adenome','hypertrophie de la prostate','psa'],
  'prostate-a': ['jet faible','uriner la nuit','se lever la nuit pour uriner','envies frequentes d uriner','vessie mal videe'],
  'prostate-b': ['prostatite','prostate enflammee','prostate infectee','douleur au perinee','douleur a l ejaculation'],
  'prostate-c': ['prostate libido'],
  'infections-urinaires': ['infection urinaire','infections urinaires','cystite','brulures en urinant','pipi qui brule','urine qui brule','urines troubles','infection urine'],
  'infections-urinaires-a': ['cystite simple'],
  'infections-urinaires-b': ['infection urinaire qui revient','infections urinaires a repetition','cystite recidivante','recidive'],
  'infections-urinaires-c': ['infection urinaire homme'],
  'toxines': ['toxines','detox','desintoxication','detoxification','nettoyer le corps','purifier','metaux lourds','purge'],
  'toxines-a': ['surcharge','malbouffe','teint terne','boutons','langue chargee','corps encrasse'],
  'toxines-b': ['plomb','mercure','pesticides','mines','batteries','produits chimiques','soudure','peinture','metaux'],
  'toxines-c': ['fumee','fumeur','tabac','cigarette','poussiere','pollution','charbon de bois','toux chronique'],
  'empoisonnement': ['poison','empoisonnement','empoisonne','intoxication','intoxique'],
  'empoisonnement-a': ['intoxication alimentaire','apres empoisonnement','sortie d hopital','recuperation'],
  'empoisonnement-b': ['se croit empoisonne','on m a empoisonne','m a empoisonne','j ai ete empoisonne','je crois qu on m a empoisonne','quelque chose qui bouge dans le ventre','poison mystique']
};
const URG = ['convulsion','convulsions','perte de connaissance','inconscient','vomit du sang','vomissement de sang','vomissements de sang','selles noires','ne respire','difficulte a respirer','levres bleues','a avale','avale du petrole','petrole','javel','raticide','plus d urine','ventre dur'];

function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let p = Array.from({length: b.length + 1}, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j-1] + 1, p[j-1] + (a[i-1] === b[j-1] ? 0 : 1));
    p = c;
  }
  return p[b.length];
}
const tokOk = (q, k) => q === k || (k.length >= 4 && (q.startsWith(k) || k.startsWith(q) && q.length >= 4)) || (k.length >= 5 && lev(q, k) <= (k.length >= 8 ? 2 : 1));
const STOP = new Set(['de','la','le','les','des','du','d','l','a','au','aux','et','en','un','une','qui','mal','j','ai','je','me','mon','ma','mes','pour','avec','sans','pas','protocole','traitement','probleme']);
const KWN = Object.entries(KW).map(([slug, list]) => [slug, list.map(k => norm(k))]);

function search(raw) {
  const q = norm(raw);
  if (!q) return [];
  const qt = q.split(' ').filter(t => !STOP.has(t));
  const scores = {};
  const add = (slug, n) => scores[slug] = (scores[slug] || 0) + n;
  for (const [slug, list] of KWN) {
    for (const k of list) {
      if ((' ' + q + ' ').includes(' ' + k + ' ')) { add(slug, 20 + k.length); continue; }
      const kt = k.split(' ').filter(t => !STOP.has(t));
      if (kt.length && kt.every(t => qt.some(x => tokOk(x, t)))) add(slug, 8 + k.length / 2);
    }
  }
  // titres et signes des profils, poids faible
  for (const s of secs) for (const p of s.profiles) {
    const txt = norm(p.name + ' ' + (p.blocks.find(b => b.t === 'p' && b.text.startsWith('Signes'))?.text || ''));
    const words = txt.split(' ');
    const hits = qt.filter(x => x.length >= 4 && words.some(w => w.length >= 4 && tokOk(x, w))).length;
    if (hits) add(p.slug, hits * 3);
  }
  // un terrain trouvé remonte aussi ses profils, et inversement
  for (const slug of Object.keys(scores)) {
    const sec = bySlug[slug]?.sec;
    if (sec && slug !== sec.slug) add(sec.slug, 0.1);
  }
  return Object.entries(scores).filter(([, v]) => v >= 6).sort((a, b) => b[1] - a[1]).map(([slug]) => slug);
}
const isUrgent = raw => { const q = ' ' + norm(raw) + ' '; return URG.some(k => q.includes(' ' + norm(k))); };

/* ---------- Rendu des blocs ---------- */
function inline(t) {
  let h = esc(t);
  h = h.replace(/(hôpital[^.;]*|urgence[^.;]*)/gi, m => '<b class="red">' + m + '</b>');
  h = h.replace(/\(proposé\)|« proposé »/g, m => '<span class="prop">' + m + '</span>');
  return h;
}
function table(rows, cls) {
  const [head, ...body] = rows;
  return '<div class="tw"><table class="stack ' + (cls || '') + '"><thead><tr>' + head.map(c => '<th>' + esc(c) + '</th>').join('') + '</tr></thead><tbody>' +
    body.map(r => '<tr>' + r.map(c => '<td>' + inline(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
}
function blocks(bs, opts = {}) {
  return bs.map(b => {
    if (b.t === 'p') {
      if (opts.skipSigns && b.text.startsWith('Signes')) return '';
      const warn = /hôpital|urgence|Avant tout|examen d’abord|Écartés|À éviter/.test(b.text);
      return '<p' + (warn ? ' class="warnp"' : '') + '>' + inline(b.text) + '</p>';
    }
    if (b.t === 'list') return '<ul>' + b.items.map(i => '<li>' + inline(i) + '</li>').join('') + '</ul>';
    if (b.t === 'table') return table(b.rows);
    return '';
  }).join('');
}
function alertBox(slug) {
  const keys = ALERTS[slug] || [];
  const u = keys.filter(urgent), o = keys.filter(k => !urgent(k));
  return '<section class="alert"><h3>Signes d’alerte, avant tout protocole</h3><ul>' +
    u.map(k => '<li class="u">' + inline(AL[k]) + '</li>').join('') +
    o.map(k => '<li>' + inline(AL[k]) + '</li>').join('') +
    '<li>Aucune amélioration après la phase d’attaque : revoir le patient et chercher la cause.</li></ul></section>';
}

/* Détox : ne garder que les lignes du profil */
function detoxGroups(rows) {
  const [head, ...body] = rows; const groups = [];
  for (const r of body) { if (r[0]) groups.push({label: r[0], rows: [r]}); else if (groups.length) groups[groups.length - 1].rows.push(r); }
  groups.forEach(g => {
    const l = g.label;
    g.letters = /^[A-F][.\s]/.test(l) && !/^[A-F], /.test(l) && !/^[A-F] et /.test(l) ? [l[0]] : (l.split('(')[0].match(/\b[A-F]\b/g) || []);
  });
  return {head, groups};
}
function pickGroups(groups, letter, pname) {
  let mine = letter ? groups.filter(g => g.letters.includes(letter)) : groups;
  const who = norm(pname || '').split(' ')[0];
  if (letter && !mine.length && /^(homme|femme)$/.test(who)) mine = groups.filter(g => norm(g.label).split(' ')[0] === who || /^femme et homme/.test(norm(g.label)));
  if (letter && !mine.length) mine = groups.filter(g => /^femme et homme/.test(norm(g.label)));
  return {mine, who};
}
/* Durée totale et quantités */
const durFor = slug => D.durations.find(x => x.slugs.includes(slug));
const QKEYS = {'Reins Soin Hommes ou Femmes': ['reins soin hommes', 'reins soin femmes'], 'Santé Hépatique ou Livergen': ['sante hepatique', 'livergen'], 'CJJ ou JQQ Boisson Fraîche': ['cjj', 'jqq']};
function durBox(slug) {
  const d = durFor(slug); if (!d) return '';
  return '<section class="durbox"><div class="dl">Durée totale du traitement</div><div class="dv">' + esc(d.total) + '</div><div class="dc">' + esc(d.calc) + '</div></section>';
}
function qtyTable(rows) {
  return '<div class="tw"><table class="stack"><thead><tr><th>Produit</th><th>Par jour (fiche)</th><th>Par semaine</th><th>Pour 4 semaines</th></tr></thead><tbody>' +
    rows.map(r => '<tr><td>' + esc(r.p) + '</td><td>' + esc(r.day) + '</td><td>' + esc(r.week) + '</td><td>' + esc(r.m4) + '</td></tr>').join('') + '</tbody></table></div>';
}
function qtyHtml(sec, p) {
  const pcol = rows => { const i = rows[0].findIndex(h => /^produit/.test(norm(h))); return rows.slice(1).map(r => r[i >= 0 ? i : 1] || ''); };
  const pt = p.blocks.find(PHASE_T);
  let txt = pt ? pcol(pt.rows).join(' | ') : '';
  const tb = sec.detox && sec.detox.blocks.find(b => b.t === 'table');
  if (tb && !(pt && pt.rows.slice(1).some(r => /^d[ée]tox/i.test(stripN(r[0]))))) {
    const {groups} = detoxGroups(tb.rows); const {mine} = pickGroups(groups, p.letter, p.name);
    txt += ' | ' + pcol([tb.rows[0]].concat((mine.length ? mine : groups).flatMap(g => g.rows))).join(' | ');
  }
  const t = ' ' + norm(txt) + ' ';
  const rows = D.qty.filter(r => (QKEYS[r.p] || [norm(r.p)]).some(k => t.includes(' ' + k + ' ')));
  const keys = D.qty.flatMap(r => QKEYS[r.p] || [norm(r.p)]);
  const missing = cat.filter(c => t.includes(' ' + norm(ALIAS[c.short] || c.short) + ' ') && !keys.some(k => norm(c.short).startsWith(k))).map(c => c.short);
  if (!rows.length && !missing.length) return '';
  return '<details class="more open-m" open><summary>Quantités par produit</summary><p class="note">' + esc(D.qtyIntro) + '</p>' + (rows.length ? qtyTable(rows) : '') +
    '<p class="note">' + esc(D.qtyNote) + ' Les chiffres suivent la plage de la fiche : pour une dose plus basse dans le protocole, prendre le bas de la plage.</p>' +
    (missing.length ? '<p class="note">Pas encore calculés dans le document : ' + missing.map(esc).join(', ') + '. Leur dose par jour est dans les étapes ci-dessus.</p>' : '') + '</details>';
}
function detoxHtml(sec, letter, pname) {
  if (!sec.detox) return '';
  const tb = sec.detox.blocks.find(b => b.t === 'table');
  const before = [], after = []; let seen = false;
  sec.detox.blocks.forEach(b => { if (b === tb) seen = true; else (seen ? after : before).push(b); });
  let tbl = '';
  if (tb) {
    const {head, groups} = detoxGroups(tb.rows);
    const {mine, who} = pickGroups(groups, letter, pname);
    const other = who === 'homme' ? 'femme' : who === 'femme' ? 'homme' : '';
    const rest = letter ? groups.filter(g => !g.letters.length && !mine.includes(g) && !/^(homme|femme)$/.test(norm(g.label)) && !(other && norm(g.label).split(' ')[0] === other)) : [];
    const show = mine.length ? mine : groups;
    tbl = products(head, show.flatMap(g => g.rows), true) +
      (rest.length ? '<p class="note"><b>Cas particulier</b></p>' + products(head, rest.flatMap(g => g.rows), true) : '') +
      (letter && mine.length ? '<details class="more"><summary>Voir la détox de tous les profils</summary>' + table(tb.rows) + '</details>' : '');
  }
  return '<section class="step s1"><div class="sh"><span class="num">1</span><div><h3>Détox</h3><p class="sub">Étape 1, 7 à 14 jours selon le profil</p></div></div>' +
    blocks(before) + tbl + blocks(after) + '</section>';
}
/* Lignes produit en cartes lisibles au téléphone */
function products(head, rows, detox) {
  const H = head.map(h => norm(h));
  const idx = n => H.findIndex(h => h.startsWith(n));
  const iP = detox ? (idx('produits') >= 0 ? idx('produits') : 1) : idx('produit');
  const iD = idx('dose'), iM = idx('moment'), iL = idx('logique'), iDu = idx('duree'), iR = idx('remarques');
  return '<div class="prods">' + rows.map(r => {
    const name = r[iP] || '';
    const bits = [];
    if (iD >= 0 && r[iD]) bits.push('<span class="dose">' + esc(r[iD]) + '</span>');
    if (iDu >= 0 && r[iDu]) bits.push('<span class="dur">' + esc(r[iDu]) + '</span>');
    const more = [iM, iR].filter(i => i >= 0 && r[i]).map(i => inline(r[i])).join(' · ');
    const why = iL >= 0 && r[iL] ? '<div class="why">' + inline(r[iL]) + '</div>' : '';
    return '<div class="prod"><div class="pn">' + inline(name) + '</div>' + (bits.length ? '<div class="pd">' + bits.join('') + '</div>' : '') +
      (more ? '<div class="pm">' + more + '</div>' : '') + why + '</div>';
  }).join('') + '</div>';
}
const STEP = [[/^d[ée]tox/i, 1, 'Détox'], [/^attaque/i, 2, 'Attaque'], [/^consolidation/i, 3, 'Consolidation'], [/^entretien/i, 4, 'Entretien']];
const PHASE_T = b => b.t === 'table' && /^(phase|complication|etape)/.test(norm(b.rows[0][0]));
const stripN = l => l.replace(/^\d+\.\s*/, '');
function profileSteps(p) {
  const tb = p.blocks.find(PHASE_T);
  if (!tb) return '';
  const [head, ...body] = tb.rows;
  const groups = [];
  for (const r of body) { if (r[0]) groups.push({label: r[0], rows: [r]}); else if (groups.length) groups[groups.length - 1].rows.push(r); }
  const byComplication = norm(head[0]).startsWith('complication');
  if (byComplication) {
    return '<section class="step"><div class="sh"><span class="num">2–4</span><div><h3>Selon la complication</h3><p class="sub">Attaque, consolidation, entretien</p></div></div>' +
      groups.map(g => '<h4>' + esc(g.label) + '</h4>' + products(head, g.rows)).join('') + '</section>';
  }
  return groups.map(g => {
    const lab = stripN(g.label);
    const st = STEP.find(s => s[0].test(lab));
    const dur = lab.split(',').slice(1).join(',').trim();
    const name = st ? st[2] : lab.split(',')[0];
    return '<section class="step s' + (st ? st[1] : 'x') + '"><div class="sh"><span class="num">' + (st ? st[1] : '•') + '</span><div><h3>' + esc(name) + '</h3>' +
      (dur ? '<p class="sub">' + esc(dur) + '</p>' : '') + '</div></div>' + products(head, g.rows) + '</section>';
  }).join('');
}

/* ---------- Vues ---------- */
const main = $('main');
function show(html) {
  setFab(null);
  main.innerHTML = html; window.scrollTo(0, 0);
  const sl = (bySlug[location.hash.slice(1)] || {}).sec;
  main.className = sl ? secCls(sl.slug) : location.hash === '#catalogue' ? 'co' : location.hash === '#regles' ? 'ci' : location.hash === '#reglages' ? 'cbr' : location.hash.startsWith('#historique') || location.hash.startsWith('#ordonnance') ? 'ct' : location.hash === '#recherche' ? 'cb' : 'cg';
  main.classList.remove('in'); void main.offsetWidth; main.classList.add('in');
  const h = location.hash.slice(1), tab = ['catalogue', 'regles', 'reglages', 'historique'].includes(h) ? h : h.startsWith('ordonnance/') ? 'historique' : 'home';
  racine.querySelectorAll('nav.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
}
const SB = $('sbar');
if (SB) { const surDefilement = () => SB.classList.toggle('stuck', SB.getBoundingClientRect().top <= 0 && scrollY > 60); addEventListener('scroll', surDefilement, {passive: true}); nettoyages.push(() => removeEventListener('scroll', surDefilement)); }
const COLORS = ['cg','cpk','cb','cpu','ci','co','ct','cr','cm','cc','cgo','cbr'];
/* Apparence : automatique, clair ou sombre, gardée sur cet appareil */
const AKEY = 'gw:apparence', mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : {matches: false};
const getA = () => { try { return localStorage.getItem(AKEY) || 'systeme'; } catch (e) { return 'systeme'; } };
function applyA(a) {
  const r = document.documentElement;
  const dark = a === 'sombre' || (a === 'systeme' && (r.dataset.theme ? r.dataset.theme === 'dark' : mq.matches));
  hote.dataset.apparence = dark ? 'sombre' : 'clair';
  const seg = $('seg'); if (seg) { const i = ['systeme', 'clair', 'sombre'].indexOf(a); seg.style.setProperty('--i', i); seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.a === a))); }
}
$('seg')?.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { try { localStorage.setItem(AKEY, b.dataset.a); } catch (e) {} applyA(b.dataset.a); }));
const surTheme = () => { if (getA() === 'systeme') applyA('systeme'); };
mq.addEventListener?.('change', surTheme); nettoyages.push(() => mq.removeEventListener?.('change', surTheme));
const obsTheme = new MutationObserver(surTheme); obsTheme.observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']}); nettoyages.push(() => obsTheme.disconnect());
applyA(getA());
const secCls = slug => COLORS[Math.max(0, secs.findIndex(x => x.slug === slug)) % COLORS.length];
function crumbs(parts) {
  const back = parts.filter(([h]) => h).pop();
  return '<nav class="crumb">' + (back ? '<a href="#' + back[0] + '">' + esc(back[1]) + '</a>' : '<a href="#">Protocoles</a>') + '</nav>';
}
function viewSection(sec) {
  show('<div class="hero">' + crumbs([[null, sec.short]]) + '<div class="hico">' + esc(sec.short[0]) + '</div><h2 class="vt">' + esc(sec.title) + '</h2><p class="kicker">' + sec.profiles.length + ' profils</p></div>' + alertBox(sec.slug) + blocks(sec.intro) +
    '<h3 class="pick">Quel profil ?</h3><p class="note" style="margin:-4px 6px 10px">Ouvrez un profil pour voir son protocole et imprimer l’ordonnance.</p><div class="plist">' + sec.profiles.map(p => {
      const sg = p.blocks.find(b => b.t === 'p' && b.text.startsWith('Signes'));
      const du = durFor(p.slug);
      return '<a class="pcard" href="#' + p.slug + '"><span class="ico">' + p.letter + '</span><div><b>' + esc(p.name) + '</b>' + (sg ? '<span>' + esc(sg.text.replace(/^Signes\s*:\s*/, '')) + '</span>' : '') + (du ? '<span class="pdur">Durée totale : ' + esc(du.total) + '</span>' : '') + '</div></a>';
    }).join('') + '</div>' +
    sec.others.map(o => '<h3>' + esc(o.title) + '</h3>' + blocks(o.blocks)).join('') +
    (sec.hygiene ? '<h3>' + esc(sec.hygiene.title) + '</h3>' + blocks(sec.hygiene.blocks) : ''));
}
function viewProfile(sec, p) {
  const tb = p.blocks.find(PHASE_T);
  const i = p.blocks.indexOf(tb);
  const ownDetox = tb && tb.rows.slice(1).some(r => /^d[ée]tox/i.test(stripN(r[0])));
  const before = i >= 0 ? p.blocks.slice(0, i) : p.blocks, after = i >= 0 ? p.blocks.slice(i + 1) : [];
  const sg = p.blocks.find(b => b.t === 'p' && b.text.startsWith('Signes'));
  const others = sec.profiles.filter(x => x !== p);
  show('<div class="hero">' + crumbs([[sec.slug, sec.short], [null, 'Profil ' + p.letter]]) +
    '<div class="hico">' + p.letter + '</div><h2 class="vt">' + esc(p.name) + '</h2><p class="kicker">' + esc(sec.title) + ', profil ' + p.letter + '</p></div>' +
    printPanel('prof') +
    (sg ? '<p class="signs">' + inline(sg.text) + '</p>' : '') +
    durBox(p.slug) +
    alertBox(sec.slug) +
    blocks(before, {skipSigns: true}) +
    '<div class="steps">' + (ownDetox ? '' : detoxHtml(sec, p.letter, p.name)) + profileSteps(p) + '</div>' +
    (after.length ? '<section class="notes"><h3>À savoir pour ce profil</h3>' + blocks(after) + '</section>' : '') +
    qtyHtml(sec, p) +
    (sec.hygiene ? '<details class="more open-m"><summary>' + esc(sec.hygiene.title) + '</summary>' + blocks(sec.hygiene.blocks) + '</details>' : '') +
    '<details class="more"><summary>Règles de combinaison et limites de la détox</summary>' + blocks(cadre.intro) + '</details>' +
    '<h3 class="pick">Autres profils : ' + esc(sec.short) + '</h3><div class="chips">' + others.map(o => '<a class="chip" href="#' + o.slug + '">' + o.letter + '. ' + esc(o.name) + '</a>').join('') + '</div>');
  bindPrint('prof', () => rxFromProfile(sec, p));
  setFab('prof');
}
function viewRules() {
  show(crumbs([[null, 'Règles']]) + '<h2 class="vt">Cadre et règles de composition</h2>' + blocks(cadre.intro) +
    '<h3>Durée totale des traitements</h3><p>' + esc(D.durIntro) + '</p>' + table([['Profil', 'Calcul (détox + attaque + consolidation + entretien)', 'Durée totale']].concat(D.durations.map(x => [x.label, x.calc, x.total]))) +
    '<h3>Quantités de produits</h3><p>' + esc(D.qtyIntro) + '</p>' + qtyTable(D.qty) + '<p class="note">' + esc(D.qtyNote) + '</p>' +
    '<h3>Tableau récapitulatif</h3>' + blocks(recap.intro) +
    '<h3>Tous les signes d’alerte</h3>' + blocks((D.sections.find(x => x.title.startsWith('Signes')) || {intro: []}).intro));
}

/* ---------- Catalogue ---------- */
const cat = D.catalogue.map(c => ({...c, short: c.name.split(' (')[0]}));
const ALIAS = {'Huile de Poisson de Mer Profonde': 'huile de poisson', 'Grain de Raisin Extrait Plus': 'grain de raisin', 'Poudre de Moelle Composée': 'moelle', 'Plâtre de Soin des Os': 'platre', 'Vitamines Multiples': 'vitamines multiples', 'Pollen de Pin comprimé': 'pollen de pin comprime'};
const profText = [];
secs.forEach(s => s.profiles.forEach(p => profText.push({slug: p.slug, label: s.short + ' ' + p.letter, txt: ' ' + norm(JSON.stringify(p.blocks)) + ' '})));
cat.forEach(c => {
  const k = ' ' + norm(ALIAS[c.short] || c.short) + ' ';
  c.usedIn = profText.filter(p => p.txt.includes(k));
});
function catHtml(list) {
  return list.map(c => '<details class="citem"><summary><span class="cn">' + c.n + '</span><span><b>' + esc(c.short) + '</b><small>' + esc(c.use) + '</small></span></summary>' +
    '<div class="cbody">' + (c.name !== c.short ? '<p class="ing">' + esc(c.name.slice(c.short.length).trim().replace(/^\(|\)$/g, '')) + '</p>' : '') +
    '<p><b>Dose de la fiche :</b> <span class="dose">' + esc(c.dose === '—' ? 'non donnée (voir l’emballage)' : c.dose) + '</span></p>' +
    '<p><b>Pour quoi (fiche) :</b> ' + esc(c.use) + '</p>' +
    (c.usedIn.length ? '<p><b>Utilisé dans :</b></p><div class="chips">' + c.usedIn.map(u => '<a class="chip" href="#' + u.slug + '">' + esc(u.label) + '</a>').join('') + '</div>' : '') +
    '</div></details>').join('');
}
function catSearch(q) {
  const n = norm(q); if (!n) return cat;
  const qt = n.split(' ').filter(t => !STOP.has(t) && t.length > 1);
  return cat.map(c => {
    const name = norm(c.name), use = norm(c.use);
    let s = 0;
    if (name.includes(n)) s += 20;
    for (const t of qt) {
      if (name.split(' ').some(w => tokOk(t, w))) s += 6;
      if (use.split(' ').some(w => w.length >= 3 && tokOk(t, w))) s += 3;
    }
    if (String(c.n) === n) s += 30;
    return [c, s];
  }).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).map(x => x[0]);
}
function viewCatalogue() {
  show(crumbs([[null, 'Catalogue']]) + '<h2 class="vt">Catalogue, ' + cat.length + ' produits</h2><p class="kicker">Doses des fiches du fabricant</p>' +
    '<label class="sr" for="cq">Chercher un produit</label><input id="cq" class="field" type="search" placeholder="Nom, numéro ou usage : zinc, 21, prostate…" autocomplete="off">' +
    '<div id="clist" class="clist">' + catHtml(cat) + '</div>' +
    '<details class="more"><summary>Points pratiques pour composer</summary><ul>' + D.catRules.map(r => '<li>' + esc(r) + '</li>').join('') + '</ul></details>');
  $('cq').addEventListener('input', e => { const r = catSearch(e.target.value); $('clist').innerHTML = r.length ? catHtml(r) : '<p class="note">Aucun produit trouvé.</p>'; });
}

/* ---------- Recherche et résultats ---------- */
function labelOf(slug) {
  const e = bySlug[slug] || {sec: {title: slug, short: ''}};
  return e.prof ? {t: e.prof.letter + '. ' + e.prof.name, s: e.sec.short} : {t: e.sec.title, s: 'Tous les profils'};
}
let lastQuery = '';
function viewResults(q) {
  lastQuery = q;
  const res = search(q);
  const urg = isUrgent(q);
  const catHits = catSearch(q).slice(0, 6);
  let h = crumbs([[null, 'Recherche']]) + '<h2 class="vt">« ' + esc(q) + ' »</h2>';
  if (urg) h += '<section class="alert big"><h3>Cela ressemble à une urgence</h3><p><b class="red">Hôpital tout de suite.</b> Aucun produit ne remplace ni ne retarde les soins. Empoisonnement : ne pas faire vomir, ne rien donner à boire pour « laver », emporter l’emballage du produit.</p></section>';
  if (res.length) {
    h += '<div class="plist">' + res.slice(0, 8).map(slug => { const l = labelOf(slug); const du = durFor(slug); const e = bySlug[slug]; return '<a class="pcard ' + (e ? secCls(e.sec.slug) : '') + '" href="#' + slug + '"><span class="ico">' + esc(e && e.prof ? e.prof.letter : (e ? e.sec.short[0] : '?')) + '</span><div><b>' + esc(l.t) + '</b><span>' + esc(l.s) + '</span>' + (du ? '<span class="pdur">Durée totale : ' + esc(du.total) + '</span>' : '') + '</div></a>'; }).join('') + '</div>';
  } else {
    h += '<p class="lead">Ce problème n’est pas encore dans vos protocoles.</p>';
  }
  if (catHits.length && !res.length) h += '<h3>Produits dont la fiche cite ces mots</h3><p class="note">Pistes seulement, pas un protocole.</p><div class="clist">' + catHtml(catHits) + '</div>';
  show(h);
}


/* ---------- Produit du catalogue à partir d’un nom ---------- */
function matchProduct(name) {
  const n = norm(name);
  let c = cat.find(x => norm(x.short) === n);
  if (!c) c = cat.find(x => n && (norm(x.short).includes(n) || n.includes(norm(x.short))));
  return c || null;
}

/* ---------- Ordonnance à imprimer (PDF A4, noir et blanc) ---------- */
const CKEY = 'gw:cabinet';
const CAB_DEF = {cabinet: 'Cabinet de la Médecine Douce Bethesda', adresse: 'Croisement Kabinda / Bokassa, Commune de Kinshasa, Ville de Kinshasa', tel: '+243 844 662 826', praticien: 'Justin Tshims', titre: 'Naturopathe et Phytothérapeute'};
/* Réglages enregistrés avant le 1er janvier 2027, 14 h : on remplace les anciennes valeurs par défaut */
(function () { try { const o = JSON.parse(localStorage.getItem(CKEY) || 'null'); if (!o || o.v === 2) return; if (o.praticien === 'Dr Justin Tshims') o.praticien = CAB_DEF.praticien; if (o.titre === 'Naturopathe') o.titre = CAB_DEF.titre; if (!o.adresse) o.adresse = CAB_DEF.adresse; if (!o.tel) o.tel = CAB_DEF.tel; o.v = 2; localStorage.setItem(CKEY, JSON.stringify(o)); } catch (e) {} })();
function getCab() { if (window.__cab) return Object.assign({}, CAB_DEF, window.__cab); try { return Object.assign({}, CAB_DEF, JSON.parse(localStorage.getItem(CKEY) || '{}')); } catch (e) { return Object.assign({}, CAB_DEF); } }
function setCab(c) { try { localStorage.setItem(CKEY, JSON.stringify(Object.assign({v: 2}, c))); return true; } catch (e) { return false; } }
const clean = t => String(t || '').replace(/\s*\((proposé|fiche)\)/g, '').replace(/\s*« proposé »/g, '').replace(/β-/g, 'Bêta-').replace(/β/g, 'bêta').replace(/[\u202f\u2009]/g, ' ').replace(/\s+/g, ' ').trim();
const today = () => { const d = new Date(); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear(); };

/* Rassembler le protocole d'un profil sous une forme simple */
function rxFromProfile(sec, p) {
  const steps = [];
  const pt = p.blocks.find(PHASE_T);
  const colIdx = (head, re, def) => { const i = head.findIndex(h => re.test(norm(h))); return i >= 0 ? i : def; };
  const dRow = pt && pt.rows.slice(1).find(r => /^d[ée]tox/i.test(stripN(r[0])));
  const refDetox = dRow && /^(d[ée]tox|comme)/i.test(clean(dRow[2] || ''));
  const ownDetox = dRow && !refDetox;
  const tb = sec.detox && sec.detox.blocks.find(b => b.t === 'table');
  if (tb && !ownDetox) {
    const head = tb.rows[0], {groups} = detoxGroups(tb.rows), {mine} = pickGroups(groups, p.letter, p.name);
    const g = mine.length ? mine : groups;
    const iP = colIdx(head, /^produits|^etape 1/, 1), iD = colIdx(head, /^dose/, -1), iDu = colIdx(head, /^duree/, -1), iM = colIdx(head, /^moment|^remarques/, -1);
    const rows = g.flatMap(x => x.rows);
    const dur = rows.map(r => iDu >= 0 ? r[iDu] : '').find(Boolean) || '';
    steps.push({name: 'Détox', dur, rows: rows.map(r => ({p: clean(r[iP]), dose: iD >= 0 ? clean(r[iD]) : '', m: iM >= 0 ? clean(r[iM]) : ''})).filter(r => r.p)});
  }
  if (pt) {
    const head = pt.rows[0];
    const iP = colIdx(head, /^produit/, 1), iD = colIdx(head, /^dose/, 2), iM = colIdx(head, /^moment/, 3);
    const groups = [];
    for (const r of pt.rows.slice(1)) { if (r[0]) groups.push({label: r[0], rows: [r]}); else if (groups.length) groups[groups.length - 1].rows.push(r); }
    if (norm(head[0]).startsWith('complication')) {
      steps.push({name: 'Attaque, consolidation et entretien', dur: 'selon la complication', rows: groups.flatMap(g => g.rows.map(r => ({p: clean(g.label + ' : ' + r[iP]), dose: clean(r[iD]), m: clean(r[iM])})))});
    } else groups.filter(g => !(refDetox && /^d[ée]tox/i.test(stripN(g.label)))).forEach(g => {
      const lab = stripN(g.label), st = STEP.find(s => s[0].test(lab));
      steps.push({name: st ? st[2] : lab.split(',')[0], dur: lab.split(',').slice(1).join(',').trim(), rows: g.rows.map(r => ({p: clean(r[iP]), dose: clean(r[iD]), m: clean(r[iM])})).filter(r => r.p)});
    });
  }
  /* Rendre chaque ligne lisible seule sur papier : « Idem » et « Doses des fiches » remplacés par la dose et le moment déjà donnés */
  const memo = {}, key = n => norm(n);
  const SAME = /^(idem|doses? des fiches|doses? ci-dessus|comme .*|doses? de la fiche)$/i;
  const fromCat = n => { const c = matchProduct(n); return c && c.dose !== '—' ? clean(c.dose) : ''; };
  let prev = [];
  steps.forEach(st => {
    const out = [];
    const push = r => { const k = key(r.p);
      const cm = r.m.match(/^comme (?:le )?profil ([A-F])$/i);
      if (cm) { const op = sec.profiles.find(x => x.letter === cm[1].toUpperCase()); const ot = op && op.blocks.find(PHASE_T); const orow = ot && ot.rows.find(x => key(x[1] || '') === k); r.m = orow ? clean(orow[3] || '') : ''; } if (SAME.test(r.dose) || !r.dose) r.dose = (memo[k] && memo[k].dose) || (SAME.test(r.dose) ? fromCat(r.p) : r.dose); if (/^idem$/i.test(r.m)) r.m = (memo[k] && memo[k].m) || ''; if (r.dose || r.m) memo[k] = {dose: r.dose || (memo[k] || {}).dose, m: r.m || (memo[k] || {}).m}; out.push(r); };
    st.rows.forEach(r => {
      const plus = r.p.match(/^Idem,? plus (.*)$/i);
      if (plus) { prev.forEach(x => out.push(Object.assign({}, x))); push({p: plus[1], dose: r.dose, m: r.m}); return; }
      if (/^profil [a-f]$/i.test(r.p)) { out.push({p: 'Comme le ' + r.p.toLowerCase(), dose: '', m: ''}); return; }
      if (SAME.test(r.dose) && /,| et /.test(r.p) && !/ ou /.test(r.p)) { r.p.split(/, | et /).map(x => x.trim()).filter(Boolean).forEach(n => push({p: n, dose: r.dose, m: r.m})); return; }
      push(Object.assign({}, r));
    });
    st.rows = out; prev = out;
  });
  const text = pt ? [] : p.blocks.filter(b => b.t === 'p' && !b.text.startsWith('Signes') && !/hôpital|urgence/i.test(b.text)).map(b => clean(b.text));
  const d = durFor(p.slug);
  return {
    problem: sec.title, profile: 'Profil ' + p.letter + ' : ' + clean(p.name), total: d ? clean(d.total) : '',
    steps, text,
    hygiene: sec.hygiene ? sec.hygiene.blocks.filter(b => b.t === 'list').flatMap(b => b.items).filter(t => { const m = t.match(/^(Profils? ([A-F](?:, | et )?)+|Tous profils|Homme|Femme)\s*:/); if (!m) return true; if (/^Tous/.test(m[1])) return true; if (/^(Homme|Femme)/.test(m[1])) return true; return new RegExp('\\b' + p.letter + '\\b').test(m[1]); }).map(t => t.replace(/^(Profils? ([A-F](?:, | et )?)+|Tous profils)\s*:\s*/, '')).slice(0, 5).map(t => clean(t.charAt(0).toUpperCase() + t.slice(1))) : [],
    alerts: (ALERTS[sec.slug] || []).filter(k => { const who = norm(p.name).split(' ')[0]; if (who === 'homme') return !['femme', 'enceinte'].includes(k); if (who === 'femme') return !['homme', 'erec', 'prost'].includes(k); return true; }).map(k => clean(AL[k]))
  };
}

/* Dessin du PDF : une seule page A4, réduite automatiquement si besoin */
function makePdf(rx, pat, cab) {
  let doc;
  for (let k = 1; k >= 0.56; k -= 0.04) { doc = drawPdf(rx, pat, cab, k); if (doc.getNumberOfPages() === 1) return doc; }
  return doc;
}
function drawPdf(rx, pat, cab, k) {
  const {jsPDF} = window.jspdf;
  const doc = new jsPDF({unit: 'mm', format: 'a4'});
  const W = 210, H = 297, L = 16, R = W - 16, CW = R - L;
  let y = 14, page = 1;
  const font = (st, sz) => { doc.setFont('helvetica', st); doc.setFontSize(sz * k); };
  const lh = sz => sz * 0.42 * k;
  const who = clean(cab.praticien) + (cab.titre ? ', ' + clean(cab.titre) : '');
  const header = first => {
    font('bold', first ? 14 : 10.5); doc.text(clean(cab.cabinet), L, y + 4 * k, {maxWidth: 104});
    font('normal', first ? 10.5 : 9); doc.text(who, L, y + (first ? 10 : 8.5) * k, {maxWidth: 104});
    let ry = y + 4 * k;
    if (first) {
      font('normal', 9.5);
      if (cab.adresse) doc.splitTextToSize(clean(cab.adresse), 72).forEach(t => { doc.text(t, R, ry, {align: 'right'}); ry += 4.2 * k; });
      if (cab.tel) { doc.text('Tél. : ' + clean(cab.tel), R, ry, {align: 'right'}); ry += 4.2 * k; }
    }
    y = Math.max(y + (first ? 13 : 11) * k, ry);
    doc.setLineWidth(first ? 0.6 : 0.3); doc.line(L, y, R, y); y += (first ? 7 : 5) * k;
  };
  const footer = () => { font('normal', 8); doc.setTextColor(90); doc.text('Produits Green World, aux doses des fiches du fabricant.', L, H - 9); if (page > 1 || doc.getNumberOfPages() > 1) doc.text('Page ' + page, R, H - 9, {align: 'right'}); doc.setTextColor(0); };
  const bottom = H - 15;
  const newPage = () => { footer(); doc.addPage(); page++; y = 12; header(false); };
  const need = h => { if (y + h > bottom) newPage(); };
  const para = (t, sz, st = 'normal') => { font(st, sz); doc.splitTextToSize(t, CW).forEach(line => { need(lh(sz) + 0.8 * k); doc.text(line, L, y); y += lh(sz) + 0.8 * k; }); };
  header(true);
  font('bold', 13.5); doc.text('PROTOCOLE NATUREL', W / 2, y, {align: 'center'}); y += 7.5 * k;
  const pl = (lab, val, x, xe) => { font('bold', 10.5); doc.text(lab, x, y); const lw = doc.getTextWidth(lab) + 2; font('normal', 10.5); if (val) doc.text(val, x + lw, y, {maxWidth: xe - x - lw}); else { doc.setLineWidth(0.2); doc.line(x + lw, y + 0.8, xe, y + 0.8); } };
  pl('Patient :', clean(pat.nom), L, L + 110); pl('Âge :', clean(pat.age) + (pat.age && /^\d+$/.test(pat.age.trim()) ? ' ans' : ''), L + 113, L + 142); pl('Poids :', clean(pat.poids || '') + (pat.poids && /^\d+([.,]\d+)?$/.test(String(pat.poids).trim()) ? ' kg' : ''), L + 145, R); y += 6.5 * k;
  pl('Date :', clean(pat.date) + (pat.date && pat.heure ? ' à ' + pat.heure : ''), L, L + 100); y += 8 * k;
  doc.setFillColor(238, 238, 238); doc.setDrawColor(0); doc.setLineWidth(0.3);
  font('bold', 11); const pls = doc.splitTextToSize(rx.problem + (rx.profile ? ' - ' + rx.profile : ''), CW - 8);
  font('normal', 10); const tls = rx.total ? doc.splitTextToSize('Durée totale du traitement : ' + rx.total, CW - 8) : [];
  const boxH = (4.5 + pls.length * 4.8 + tls.length * 4.4) * k;
  doc.rect(L, y - 3.8 * k, CW, boxH, 'FD');
  font('bold', 11); pls.forEach((t, i) => doc.text(t, L + 4, y + (0.9 + i * 4.8) * k));
  font('normal', 10); tls.forEach((t, i) => doc.text(t, L + 4, y + (0.9 + pls.length * 4.8 + i * 4.4) * k));
  y += boxH + 3.5 * k;
  const cols = [{k: 'p', w: 0.42, t: 'Produit'}, {k: 'dose', w: 0.25, t: 'Dose'}, {k: 'm', w: 0.33, t: 'Moment de prise'}];
  rx.steps.forEach((st, si) => {
    need(16 * k);
    font('bold', 11); doc.text((si + 1) + '. ' + st.name + (st.dur ? ' (' + st.dur + ')' : ''), L, y, {maxWidth: CW}); y += 2 * k;
    let x = L; doc.setFillColor(225, 225, 225); doc.rect(L, y, CW, 5.4 * k, 'F'); font('bold', 8.8);
    cols.forEach(c => { doc.text(c.t, x + 1.5, y + 3.9 * k); x += c.w * CW; }); y += 5.4 * k;
    st.rows.forEach(r => {
      const cells = cols.map((c, i) => { font(i === 0 ? 'bold' : 'normal', 9.3); return doc.splitTextToSize(r[c.k] || '', c.w * CW - 4); });
      const h = (Math.max(...cells.map(c => c.length)) * 3.8 + 2) * k;
      if (y + h > bottom) newPage();
      let xx = L; cells.forEach((c, i) => { font(i === 0 ? 'bold' : 'normal', 9.3); c.forEach((line, li) => doc.text(line, xx + 1.5, y + (3.6 + li * 3.8) * k)); xx += cols[i].w * CW; });
      y += h; doc.setLineWidth(0.15); doc.setDrawColor(150); doc.line(L, y, R, y); doc.setDrawColor(0);
    });
    y += 4 * k;
  });
  const extra = Array.isArray(rx.extra) ? rx.extra.filter(e => e && e.p) : [];
  if (extra.length) {
    need(16 * k);
    font('bold', 11); doc.text('Produits complémentaires', L, y, {maxWidth: CW}); y += 2 * k;
    const xc = [{k: 'p', w: 0.42, t: 'Produit'}, {k: 'dose', w: 0.33, t: 'Dose et moment'}, {k: 'dur', w: 0.25, t: 'Durée'}];
    let x = L; doc.setFillColor(225, 225, 225); doc.rect(L, y, CW, 5.4 * k, 'F'); font('bold', 8.8);
    xc.forEach(c => { doc.text(c.t, x + 1.5, y + 3.9 * k); x += c.w * CW; }); y += 5.4 * k;
    extra.forEach(r => {
      const cells = xc.map((c, i) => { font(i === 0 ? 'bold' : 'normal', 9.3); return doc.splitTextToSize(clean(r[c.k] || ''), c.w * CW - 4); });
      const h = (Math.max(...cells.map(c => c.length)) * 3.8 + 2) * k;
      if (y + h > bottom) newPage();
      let xx = L; cells.forEach((c, i) => { font(i === 0 ? 'bold' : 'normal', 9.3); c.forEach((line, li) => doc.text(line, xx + 1.5, y + (3.6 + li * 3.8) * k)); xx += xc[i].w * CW; });
      y += h; doc.setLineWidth(0.15); doc.setDrawColor(150); doc.line(L, y, R, y); doc.setDrawColor(0);
    });
    y += 4 * k;
  }
  if (rx.text.length) { need(10 * k); font('bold', 11); doc.text('Protocole', L, y); y += 4.5 * k; rx.text.forEach(t => { para(t, 9.8); y += 1 * k; }); y += 1.5 * k; }
  if (pat.rem) { need(10 * k); font('bold', 10.5); doc.text('Remarques du praticien', L, y); y += 4.5 * k; para(clean(pat.rem), 9.8); y += 2 * k; }
  if (rx.hygiene.length) { need(10 * k); font('bold', 10.5); doc.text('Conseils d’hygiène de vie', L, y); y += 4.5 * k; rx.hygiene.forEach(t => para('• ' + t, 9.2)); y += 2 * k; }
  need(26 * k);
  y = Math.max(y + 2 * k, Math.min(bottom - 24 * k, y + 2 * k));
  font('bold', 10.5); doc.text(clean(cab.praticien), R, y, {align: 'right'}); y += 4.6 * k;
  font('normal', 9.8); doc.text(clean(cab.titre || ''), R, y, {align: 'right'}); y += 12 * k;
  doc.setLineWidth(0.3); doc.line(R - 72, y, R, y); y += 4.2 * k;
  font('normal', 8.8); doc.text('Signature et cachet', R, y, {align: 'right'});
  footer();
  return doc;
}

/* Panneau à l'écran */
let fabId = null, lastUrl = null;
const PRN = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/><circle cx="17.5" cy="12" r=".6" fill="currentColor"/></svg>';
function printPanel(id) {
  const cab = getCab();
  const miss = !cab.tel;
  return '<section class="patient" id="pp-' + id + '"><h3 class="ph">' + PRN + ' Ordonnance à imprimer</h3>' +
    '<p class="note">Remplissez la fiche du patient, puis appuyez sur le bouton violet.</p>' +
    (miss ? '<p class="warnp">Le téléphone du cabinet manque sur l’ordonnance. Vous pouvez l’ajouter dans <a href="#reglages">Réglages</a>.</p>' : '') +
    '<label for="pn-' + id + '">Nom du patient</label><input class="field" id="pn-' + id + '" autocomplete="off" placeholder="Nom et prénom">' +
    '<div class="row3"><div><label for="pa-' + id + '">Âge</label><input class="field" id="pa-' + id + '" inputmode="numeric" autocomplete="off" placeholder="ans"></div><div><label for="pk-' + id + '">Poids</label><input class="field" id="pk-' + id + '" inputmode="decimal" autocomplete="off" placeholder="kg"></div>' +
    '<div><label for="pd-' + id + '">Date</label><input class="field" id="pd-' + id + '" value="' + today() + '"></div></div>' +
    '<label for="pr-' + id + '">Remarques (facultatif)</label><textarea class="field" id="pr-' + id + '" rows="2" placeholder="Une consigne en plus pour ce patient"></textarea>' +
    '<div class="extras"><label>Produits ajoutés (facultatif)</label><p class="note">En plus du protocole : ils seront imprimés dans « Produits complémentaires ».</p><div class="xlist" id="pxl-' + id + '"></div>' +
    '<button class="btn ghost xadd" type="button" id="pxa-' + id + '">+ Ajouter un produit</button><div class="warnp xwarn" id="pxw-' + id + '" role="status" hidden></div></div>' +
    '<button class="btn big" type="button" id="pg-' + id + '">' + PRN + '<span>Imprimer l’ordonnance</span></button>' +
    '<button class="btn ghost dl" type="button" id="pl-' + id + '">Télécharger l’ordonnance</button><p class="note pmsg" id="pm-' + id + '" role="status"></p></section>';
}
let fabObs = null;
function setFab(id) {
  fabId = id;
  const f = $('fab'); if (!f) return;
  f.hidden = !id; f.classList.remove('away'); hote.classList.toggle('hasfab', !!id);
  if (fabObs) { fabObs.disconnect(); fabObs = null; }
  const box = id && $('pp-' + id);
  if (box && 'IntersectionObserver' in window) {
    fabObs = new IntersectionObserver(es => es.forEach(e => f.classList.toggle('away', e.isIntersecting)), {threshold: 0.25});
    fabObs.observe(box);
  }
}
function goPanel(id) {
  const box = $('pp-' + id); if (!box) return;
  box.scrollIntoView({behavior: 'smooth', block: 'start'});
  box.classList.remove('flash'); void box.offsetWidth; box.classList.add('flash');
}
/* Produits ajoutés en plus du protocole */
const catCourt = () => cat.map(c => c.short);
function ligneExtra(id) {
  const r = document.createElement('div'); r.className = 'xrow';
  r.innerHTML = '<input class="field xp" list="gwcat-' + id + '" autocomplete="off" placeholder="Produit (catalogue ou autre)" aria-label="Produit">' +
    '<div class="xsub"><input class="field xd" autocomplete="off" placeholder="Dose et moment" aria-label="Dose et moment"><input class="field xt" autocomplete="off" placeholder="Durée" aria-label="Durée"></div>' +
    '<button class="xdel" type="button" aria-label="Retirer ce produit">Retirer</button>';
  return r;
}
function lireExtras(id) {
  const l = $('pxl-' + id); if (!l) return [];
  return [...l.querySelectorAll('.xrow')].map(r => ({p: r.querySelector('.xp').value.trim(), dose: r.querySelector('.xd').value.trim(), dur: r.querySelector('.xt').value.trim()})).filter(e => e.p);
}
/* Groupes tirés des règles du catalogue (« Contiennent du ginseng : A, B… En prendre un seul ») */
let groupesCache = null;
function groupes() {
  if (groupesCache) return groupesCache;
  groupesCache = (D.catRules || []).map(r => {
    const m = String(r).match(/^([^:]+):\s*(.+?)\.\s+(.+)$/); if (!m || !/cumuler|un seul|prudence/i.test(m[3])) return null;
    const items = m[2].split(/,\s*/).map(t => norm(t.replace(/\s*\(.*?\)/g, ''))).filter(Boolean);
    return items.length > 1 ? {nom: m[1].trim(), items, conseil: m[3].trim()} : null;
  }).filter(Boolean);
  return groupesCache;
}
const dansGroupe = (g, prod) => { const n = norm(String(prod).replace(/\s*\(.*?\)/g, '')); return n && g.items.some(it => n === it || n.startsWith(it + ' ') || it.startsWith(n + ' ')); };
function rappelsExtras(rx, extras) {
  const base = (rx && rx.steps || []).flatMap(st => (st.rows || []).map(r => r.p)).filter(Boolean);
  const out = [];
  extras.forEach((e, i) => {
    const ne = norm(e.p.replace(/\s*\(.*?\)/g, ''));
    if (base.some(b => norm(b.replace(/\s*\(.*?\)/g, '')) === ne) || extras.slice(0, i).some(o => norm(o.p) === norm(e.p))) { out.push(e.p + ' est déjà sur l’ordonnance.'); return; }
    groupes().forEach(g => {
      if (!dansGroupe(g, e.p)) return;
      const autres = [...new Set(base.concat(extras.slice(0, i).map(o => o.p)).filter(b => dansGroupe(g, b)))];
      if (autres.length) out.push(e.p + ' et ' + autres.join(', ') + ' : ' + g.nom.toLowerCase() + '. ' + g.conseil);
    });
  });
  return out;
}
function bindExtras(id, getRx) {
  const l = $('pxl-' + id), add = $('pxa-' + id), w = $('pxw-' + id); if (!l || !add) return;
  if (!$('gwcat-' + id)) { const dl = document.createElement('datalist'); dl.id = 'gwcat-' + id; dl.innerHTML = cat.map(c => '<option value="' + esc(c.short) + '">' + esc(c.use || '') + '</option>').join(''); l.parentNode.append(dl); }
  const maj = () => { let rx = null; try { rx = getRx(); } catch (e) {} const r = rappelsExtras(rx, lireExtras(id)); w.hidden = !r.length; w.innerHTML = r.length ? '<b>À vérifier</b><ul>' + r.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul>' : ''; };
  add.addEventListener('click', () => { const r = ligneExtra(id); l.append(r); r.querySelector('.xp').focus(); });
  l.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('.xdel'); if (b) { b.closest('.xrow').remove(); maj(); } });
  l.addEventListener('change', ev => {
    const inp = ev.target; if (!inp.classList || !inp.classList.contains('xp')) return;
    const c = cat.find(c => norm(c.short) === norm(inp.value)); const d = inp.closest('.xrow').querySelector('.xd');
    if (c && !d.value.trim()) d.value = c.dose || '';
    maj();
  });
  l.addEventListener('input', ev => { if (ev.target.classList && ev.target.classList.contains('xp')) maj(); });
}
function bindPrint(id, getRx) {
  bindExtras(id, getRx);
  const b = $('pg-' + id), bdl = $('pl-' + id); if (!b) return;
  let warnedName = false;
  $('pn-' + id).addEventListener('input', () => { warnedName = false; $('pn-' + id).classList.remove('need'); });
  const lancer = async mode => {
    const msg = $('pm-' + id);
    msg.className = 'note pmsg';
    if (!$('pn-' + id).value.trim() && !warnedName) {
      warnedName = true; $('pn-' + id).classList.add('need'); $('pn-' + id).focus();
      msg.textContent = 'Le nom du patient est vide. Écrivez-le, ou appuyez encore sur le bouton pour laisser la ligne vide et l’écrire à la main.';
      msg.className = 'warnp pmsg'; return;
    }
    if (!window.jspdf) { msg.textContent = 'Le module PDF n’a pas pu se charger. Fermez puis rouvrez la page.'; return; }
    const pat = {nom: $('pn-' + id).value, age: $('pa-' + id).value, poids: $('pk-' + id).value.trim(), date: $('pd-' + id).value, heure: heureFr(new Date()), rem: $('pr-' + id).value};
    let doc, rx;
    try { rx = Object.assign({}, getRx(), {extra: lireExtras(id), poids: pat.poids}); doc = makePdf(rx, pat, getCab()); } catch (e) { msg.textContent = 'Le PDF n’a pas pu être créé.'; return; }
    const fname = nomFichier(rx, pat);
    warnedName = false;
    /* Garder l'ordonnance dans l'historique avant tout (une seule fois pour la même fiche) */
    const cab = getCab();
    const fiche = {patient_nom: pat.nom.trim(), patient_age: pat.age.trim(), patient_poids: pat.poids, date: dateIso(pat.date), probleme: rx.problem, profil: rx.profile, protocole: rx, cabinet: cab, remarques: pat.rem.trim()};
    const sig = JSON.stringify([fiche.patient_nom, fiche.patient_age, pat.poids, fiche.date, fiche.profil, fiche.remarques, rx.extra]);
    const info = document.createElement('span');
    const garder = async () => {
      if (dejaGardees.has(sig)) { info.textContent = 'Elle est dans l’historique.'; return; }
      info.textContent = 'Enregistrement dans l’historique…';
      try { await api.enregistrer(fiche); dejaGardees.add(sig); info.innerHTML = 'Enregistrée dans l’<a href="#historique">historique</a>.'; }
      catch (e) {
        info.textContent = 'Elle n’a pas pu être enregistrée dans l’historique. ';
        const b2 = document.createElement('button'); b2.type = 'button'; b2.className = 'link'; b2.textContent = 'Réessayer l’enregistrement';
        b2.addEventListener('click', () => { b2.remove(); void garder(); }, {once: true}); info.append(b2);
      }
    };
    /* Le partage doit partir tout de suite après l'appui, avant l'attente du serveur */
    const sortie = mode === 'fichier' ? telechargerPdf(doc, fname) : Promise.resolve(ouvrirPdf(doc) ? 'ouvert' : 'bloque');
    const enreg = garder();
    const r = await sortie;
    msg.textContent = r === 'ouvert' ? 'Ordonnance ouverte : choisissez Imprimer (ou Partager). '
      : r === 'bloque' ? 'Le téléphone n’a pas ouvert le PDF. Appuyez sur « Télécharger l’ordonnance ». '
      : r === 'partage' ? 'Ordonnance prête : choisissez où l’enregistrer ou l’envoyer. '
      : r === 'annule' ? 'Partage annulé. '
      : r === 'fichier' ? 'Ordonnance téléchargée (dossier Téléchargements). '
      : 'Le téléchargement n’a pas pu se faire. ';
    msg.append(info);
    await enreg;
  };
  b.addEventListener('click', () => { void lancer('ouvrir'); });
  if (bdl) bdl.addEventListener('click', () => { void lancer('fichier'); });
}
const dejaGardees = new Set();
function nomFichier(rx, pat) {
  return ('Ordonnance ' + rx.problem + (pat.nom ? ' ' + pat.nom : '') + ' ' + pat.date).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120) + '.pdf';
}
/* Ouvre le PDF dans un nouvel onglet (le téléphone propose Imprimer ou Partager) */
function ouvrirPdf(doc) {
  try {
    const url = URL.createObjectURL(doc.output('blob'));
    if (lastUrl) URL.revokeObjectURL(lastUrl); lastUrl = url;
    return !!window.open(url, '_blank');
  } catch (e) { return false; }
}
/* Télécharger : sur téléphone, la feuille de partage (Enregistrer dans Fichiers, Drive, WhatsApp, Imprimer) ; sur ordinateur, un vrai fichier */
const surTelephone = () => { try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } };
async function telechargerPdf(doc, fname) {
  const blob = doc.output('blob');
  let fichier = null;
  try { fichier = new File([blob], fname, {type: 'application/pdf'}); } catch (e) {}
  const nav = navigator;
  const peutPartager = !!(fichier && nav.share && nav.canShare && (() => { try { return nav.canShare({files: [fichier]}); } catch (e) { return false; } })());
  if (peutPartager && surTelephone()) {
    try { await nav.share({files: [fichier], title: fname}); return 'partage'; }
    catch (e) { if (e && e.name === 'AbortError') return 'annule'; }
  }
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = fname; a.rel = 'noopener'; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return 'fichier';
  } catch (e) {}
  if (peutPartager) { try { await nav.share({files: [fichier], title: fname}); return 'partage'; } catch (e) { if (e && e.name === 'AbortError') return 'annule'; } }
  return 'echec';
}
/* « 01/01/2027 », « 1/1/27 » ou « 2027-01-01 » vers 2027-01-01 ; null si la date ne se lit pas */
function dateIso(t) {
  const v = String(t || '').trim();
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/), y, mo, d;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = v.match(/^(\d{1,2})[\/.\- ](\d{1,2})[\/.\- ](\d{2}|\d{4})$/))) { d = +m[1]; mo = +m[2]; y = +m[3]; if (y < 100) y += 2000; }
  else return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}
/* « 16 h 13 », à l'heure du téléphone */
const heureFr = d => { const t = d instanceof Date ? d : new Date(d); return d && !isNaN(t) ? t.getHours() + ' h ' + String(t.getMinutes()).padStart(2, '0') : ''; };
const poidsDe = o => String(o && (o.patient_poids || (o.protocole && o.protocole.poids)) || '').trim();
const avecHeure = o => dateFr(o.date_ordonnance) + (heureFr(o.cree_le) ? ' à ' + heureFr(o.cree_le) : '');
const dateFr = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };

/* ---------- Historique des ordonnances ---------- */
let vueJeton = 0, histQ = '';
const erreurLecture = 'Lecture impossible. Vérifiez la connexion, puis réessayez.';
const moisFr = ym => { const [y, m] = String(ym).split('-').map(Number); const t = new Date(y, m - 1, 1).toLocaleDateString('fr-FR', {month: 'long', year: 'numeric'}); return t.charAt(0).toUpperCase() + t.slice(1); };
function viewHistory() {
  const jeton = ++vueJeton;
  show(crumbs([[null, 'Historique']]) + '<h2 class="vt">Ordonnances et patients</h2>' +
    '<div id="h-stats"><p class="note">Chargement…</p></div>' +
    '<h3 class="pick">Ordonnances</h3><form class="hsearch" id="h-form" role="search"><label class="sr" for="h-q">Nom du patient</label><input class="field" id="h-q" type="search" autocomplete="off" placeholder="Chercher un patient" value="' + esc(histQ) + '"><button class="btn" type="submit">Chercher</button></form>' +
    '<div id="h-list"><p class="note">Chargement…</p></div>');
  $('h-form').addEventListener('submit', e => { e.preventDefault(); histQ = $('h-q').value.trim(); $('h-q').blur(); void chargerListe(jeton); });
  void chargerStats(jeton); void chargerListe(jeton);
}
async function chargerStats(jeton) {
  let st; try { st = await api.statistiques(); } catch (e) { if (jeton === vueJeton && $('h-stats')) $('h-stats').innerHTML = '<p class="warnp">' + erreurLecture + '</p>'; return; }
  if (jeton !== vueJeton || !$('h-stats')) return;
  const ce = (st.par_mois || []).find(x => x.mois === new Date().toISOString().slice(0, 7)) || {ordonnances: 0, patients: 0};
  $('h-stats').innerHTML = '<div class="hstats">' +
    '<div class="hstat"><b>' + Number(st.patients || 0) + '</b><span>Patients reçus</span></div>' +
    '<div class="hstat"><b>' + Number(st.ordonnances || 0) + '</b><span>Ordonnances</span></div>' +
    '<div class="hstat"><b>' + Number(ce.patients || 0) + '</b><span>Patients ce mois-ci</span></div></div>' +
    ((st.par_mois || []).length ? table([['Mois', 'Patients', 'Ordonnances']].concat(st.par_mois.map(x => [moisFr(x.mois), String(x.patients), String(x.ordonnances)]))) : '') +
    '<p class="note">Un même nom compte pour un seul patient.' + (st.sans_nom ? ' ' + Number(st.sans_nom) + ' ordonnance' + (st.sans_nom > 1 ? 's' : '') + ' sans nom ne ' + (st.sans_nom > 1 ? 'sont' : 'est') + ' pas comptée' + (st.sans_nom > 1 ? 's' : '') + ' comme patient.' : '') + '</p>';
}
async function chargerListe(jeton) {
  const box = $('h-list'); if (!box) return;
  box.innerHTML = '<p class="note">Chargement…</p>';
  let rows; try { rows = await api.lister(histQ); } catch (e) { if (jeton === vueJeton && $('h-list')) $('h-list').innerHTML = '<p class="warnp">' + erreurLecture + '</p>'; return; }
  if (jeton !== vueJeton || !$('h-list')) return;
  $('h-list').innerHTML = !rows.length ? '<p class="note">' + (histQ ? 'Aucune ordonnance pour « ' + esc(histQ) + ' ».' : 'Aucune ordonnance pour l’instant. Chaque ordonnance imprimée depuis un profil arrive ici.') + '</p>' :
    '<div class="plist">' + rows.map(o => '<a class="pcard" href="#ordonnance/' + encodeURIComponent(o.ordonnance_id) + '"><span class="ico">' + esc((o.patient_nom || '?').trim().charAt(0).toUpperCase() || '?') + '</span><div><b>' + esc(o.patient_nom || 'Sans nom') + '</b><span>' + esc(o.probleme + (o.profil ? ' · ' + o.profil : '')) + '</span><span class="pdur">' + esc(avecHeure(o) + (o.patient_age ? ' · ' + o.patient_age + ' ans' : '') + (poidsDe(o) ? ' · ' + poidsDe(o) + (/^\d+([.,]\d+)?$/.test(poidsDe(o)) ? ' kg' : '') : '')) + '</span></div></a>').join('') + '</div>' +
    (rows.length >= 200 ? '<p class="note">Seules les 200 plus récentes sont affichées : cherchez un nom pour les autres.</p>' : '');
}
function rxHtml(rx) {
  const ex = Array.isArray(rx && rx.extra) ? rx.extra.filter(e => e && e.p) : [];
  const exHtml = ex.length ? '<section class="notes"><h3>Produits complémentaires</h3><ul>' + ex.map(e => '<li><b>' + esc(e.p) + '</b>' + (e.dose ? ' : ' + esc(e.dose) : '') + (e.dur ? ' (' + esc(e.dur) + ')' : '') + '</li>').join('') + '</ul></section>' : '';
  const steps = Array.isArray(rx && rx.steps) ? rx.steps : [];
  return steps.map(st => '<section class="notes"><h3>' + esc(st.name) + (st.dur ? ' <span class="kicker">· ' + esc(st.dur) + '</span>' : '') + '</h3><ul>' +
    (st.rows || []).map(r => '<li><b>' + esc(r.p) + '</b>' + (r.dose ? ' : ' + esc(r.dose) : '') + (r.m ? ' (' + esc(r.m) + ')' : '') + '</li>').join('') + '</ul></section>').join('') +
    ((rx && rx.text || []).length ? '<section class="notes">' + rx.text.map(t => '<p>' + esc(t) + '</p>').join('') + '</section>' : '') + exHtml;
}
async function viewOrdonnance(id) {
  const jeton = ++vueJeton;
  show(crumbs([['historique', 'Historique'], [null, 'Ordonnance']]) + '<div id="o-box"><p class="note">Chargement…</p></div>');
  let o; try { o = await api.lire(id); } catch (e) { if (jeton === vueJeton && $('o-box')) $('o-box').innerHTML = '<p class="warnp">' + erreurLecture + '</p>'; return; }
  if (jeton !== vueJeton || !$('o-box')) return;
  if (!o) { $('o-box').innerHTML = '<p class="lead">Cette ordonnance n’existe plus.</p><p><a href="#historique">Retour à l’historique</a></p>'; return; }
  let rec = o;
  $('o-box').innerHTML = '<div class="hero"><div class="hico">' + esc((o.patient_nom || '?').charAt(0).toUpperCase()) + '</div><h2 class="vt">' + esc(o.patient_nom || 'Sans nom') + '</h2><p class="kicker">' + esc(o.probleme + (o.profil ? ' · ' + o.profil : '')) + '</p><p class="kicker">' + esc(avecHeure(o)) + '</p></div>' +
    '<section class="patient"><h3 class="ph">' + PRN + ' Fiche du patient</h3>' +
    '<label for="on">Nom du patient</label><input class="field" id="on" autocomplete="off" value="' + esc(o.patient_nom) + '">' +
    '<div class="row3"><div><label for="oa">Âge</label><input class="field" id="oa" inputmode="numeric" autocomplete="off" value="' + esc(o.patient_age) + '"></div><div><label for="ok">Poids</label><input class="field" id="ok" inputmode="decimal" autocomplete="off" value="' + esc(poidsDe(o)) + '" placeholder="kg"></div>' +
    '<div><label for="od">Date</label><input class="field" id="od" type="date" value="' + esc(String(o.date_ordonnance || '').slice(0, 10)) + '"></div></div>' +
    '<label for="or">Remarques</label><textarea class="field" id="or" rows="2">' + esc(o.remarques) + '</textarea>' +
    '<button class="btn big" type="button" id="o-print">' + PRN + '<span>Réimprimer l’ordonnance</span></button>' +
    '<button class="btn ghost" type="button" id="o-save">Enregistrer les changements</button>' +
    '<button class="btn ghost dl" type="button" id="o-dl">Télécharger l’ordonnance</button><p class="note pmsg" id="o-msg" role="status"></p></section>' +
    (o.protocole && o.protocole.total ? '<section class="durbox"><div class="dl">Durée totale du traitement</div><div class="dv">' + esc(o.protocole.total) + '</div></section>' : '') +
    '<h3 class="pick">Protocole prescrit</h3>' + rxHtml(o.protocole) +
    '<p class="note">Ordonnance faite le ' + esc(avecHeure(o)) + '.</p>' +
    '<button class="link danger" type="button" id="o-del">Supprimer cette ordonnance</button>';
  const msg = $('o-msg');
  const lirePat = () => ({nom: $('on').value, age: $('oa').value, poids: $('ok').value.trim(), date: dateFr($('od').value) || dateFr(rec.date_ordonnance), heure: heureFr(rec.cree_le), rem: $('or').value});
  const sortir = async mode => {
    msg.className = 'note pmsg';
    if (!window.jspdf) { msg.textContent = 'Le module PDF n’a pas pu se charger. Fermez puis rouvrez la page.'; return; }
    const pat = lirePat();
    const cab = rec.cabinet && Object.keys(rec.cabinet).length ? Object.assign({}, CAB_DEF, rec.cabinet) : getCab();
    let doc; try { doc = makePdf(rec.protocole, pat, cab); } catch (e) { msg.textContent = 'Le PDF n’a pas pu être créé.'; return; }
    if (mode === 'ouvrir') { msg.textContent = ouvrirPdf(doc) ? 'Ordonnance ouverte : choisissez Imprimer (ou Partager).' : 'Le téléphone n’a pas ouvert le PDF. Appuyez sur « Télécharger l’ordonnance ».'; return; }
    const r = await telechargerPdf(doc, nomFichier(rec.protocole, pat));
    msg.textContent = r === 'partage' ? 'Ordonnance prête : choisissez où l’enregistrer ou l’envoyer.' : r === 'annule' ? 'Partage annulé.' : r === 'fichier' ? 'Ordonnance téléchargée (dossier Téléchargements).' : 'Le téléchargement n’a pas pu se faire.';
  };
  $('o-print').addEventListener('click', () => { void sortir('ouvrir'); });
  $('o-dl').addEventListener('click', () => { void sortir('fichier'); });
  $('o-save').addEventListener('click', async () => {
    msg.className = 'note pmsg'; msg.textContent = 'Enregistrement…';
    try { rec = Object.assign({}, rec, await api.modifier(rec.ordonnance_id, rec.modifie_le, {patient_nom: $('on').value.trim(), patient_age: $('oa').value.trim(), patient_poids: $('ok').value.trim(), date: $('od').value || null, remarques: $('or').value.trim()})); msg.textContent = 'Changements enregistrés.'; }
    catch (e) { msg.className = 'warnp pmsg'; msg.textContent = e && e.message ? e.message : 'L’enregistrement n’a pas abouti.'; }
  });
  $('o-del').addEventListener('click', async () => {
    if (!window.confirm('Supprimer définitivement l’ordonnance de ' + (rec.patient_nom || 'ce patient') + ' ?')) return;
    try { await api.supprimer(rec.ordonnance_id); location.hash = 'historique'; }
    catch (e) { msg.className = 'warnp pmsg'; msg.textContent = 'La suppression n’a pas abouti.'; }
  });
}

function viewSettings() {
  const c = getCab();
  const f = (k, lab, ph) => '<label for="cf-' + k + '">' + lab + '</label><input class="field" id="cf-' + k + '" value="' + esc(c[k]) + '" placeholder="' + esc(ph) + '">';
  show(crumbs([[null, 'Réglages']]) + '<h2 class="vt">Réglages</h2>' +
    '<h3 class="pick">En-tête de l’ordonnance</h3><section class="notes" style="padding-top:12px">' +
    f('cabinet', 'Nom du cabinet', CAB_DEF.cabinet) + f('adresse', 'Adresse du cabinet', 'Avenue, numéro, commune, Kinshasa') + f('tel', 'Téléphone', '+243 …') +
    f('praticien', 'Nom du praticien', CAB_DEF.praticien) + f('titre', 'Titre', CAB_DEF.titre) +
    '<button class="btn" type="button" id="cf-save">Enregistrer</button><p class="note" id="cf-msg">Gardé sur ce téléphone.</p></section>' +
    '<h3 class="pick">Apparence</h3><p class="note" style="margin:0 6px">Le choix Auto, Clair ou Sombre est en haut de la page.</p>');
  $('cf-save').addEventListener('click', () => {
    const n = {}; Object.keys(CAB_DEF).forEach(k => n[k] = $('cf-' + k).value.trim() || CAB_DEF[k]);
    const ok = setCab(n); window.__cab = n;
    $('cf-msg').textContent = ok ? 'Enregistré sur ce téléphone.' : 'Ce navigateur ne garde pas les réglages : ils servent pour cette visite seulement.';
  });
}

/* ---------- Accueil ---------- */
function viewHome() {
  show('<h2 class="pick">Les ' + secs.length + ' problèmes</h2><div class="tiles">' + secs.map((s, i) => '<a class="tile ' + COLORS[i % COLORS.length] + '" href="#' + s.slug + '"><span class="ico">' + esc(s.short[0]) + '</span><div><b>' + esc(s.short) + '</b><span>' + s.profiles.length + ' profils</span></div></a>').join('') + '</div>' +
    '<h2 class="pick">Outils</h2><div class="tiles two"><a class="tile co" href="#catalogue"><span class="ico">' + cat.length + '</span><div><b>Catalogue</b><span>Produits et doses des fiches</span></div></a><a class="tile ci" href="#regles"><span class="ico">R</span><div><b>Règles</b><span>Combinaisons, durées, quantités</span></div></a></div>' +
    '<p class="note foot">Produits Green World uniquement, aux doses des fiches du fabricant. Les moments marqués « proposé » sont à valider par le praticien. Ces protocoles sont pour l’adulte.</p>');
}
function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (!h) return viewHome();
  if (h === 'catalogue') return viewCatalogue();
  if (h === 'regles') return viewRules();
  if (h === 'reglages') return viewSettings();
  if (h === 'historique') return viewHistory();
  if (h.startsWith('ordonnance/')) return viewOrdonnance(h.slice(11));
  if (h === 'recherche') return lastQuery ? viewResults(lastQuery) : viewHome();
  const e = bySlug[h];
  if (e) return e.prof ? viewProfile(e.sec, e.prof) : viewSection(e.sec);
  viewHome();
}
window.addEventListener('hashchange', route); nettoyages.push(() => window.removeEventListener('hashchange', route));
$('fab').addEventListener('click', () => { if (fabId) goPanel(fabId); });
$('sform').addEventListener('submit', e => {
  e.preventDefault();
  const q = $('q').value.trim(); if (!q) return;
  $('q').blur();
  lastQuery = q;
  if (location.hash === '#recherche') viewResults(q); else location.hash = 'recherche';
});
racine.querySelectorAll('[data-q]').forEach(b => b.addEventListener('click', () => { $('q').value = b.dataset.q; $('sform').requestSubmit(); }));
route();
return () => { nettoyages.forEach(f => { try { f(); } catch (e) {} }); if (fabObs) fabObs.disconnect(); if (lastUrl) try { URL.revokeObjectURL(lastUrl); } catch (e) {} vueJeton++; };
}
