// Captures de vérification de la page Équipe Green World (aperçu fictif, sans réseau). Ne publie rien.
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright';
const [racineBrute, sortieBrute] = process.argv.slice(2);
const racine = path.resolve(racineBrute), sortie = path.resolve(sortieBrute);
await fs.mkdir(sortie, {recursive: true});
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.woff':'font/woff'};
const serveur = http.createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(racine, url);
  try { const st = await fs.stat(f); if (st.isDirectory()) f = path.join(f, 'index.html'); await fs.access(f); } catch { f = path.join(racine, 'seneve', 'index.html'); }
  try { res.writeHead(200, {'content-type': types[path.extname(f)] ?? 'application/octet-stream'}); res.end(await fs.readFile(f)); } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => serveur.listen(4181, r));
const b = await chromium.launch();
const etapes = [
  ['mois', async p => {}],
  ['membres', async p => p.getByRole('button', {name: 'Membres'}).click()],
  ['arbre', async p => p.getByRole('button', {name: 'Arbre'}).click()],
  ['bonus', async p => { await p.getByRole('button', {name: 'Mes bonus'}).click(); await p.getByRole('button', {name: /Bonus indirect/}).click(); }],
  ['fiche-membre', async p => { await p.getByRole('button', {name: 'Membres'}).click(); await p.getByRole('button', {name: /^Aline Exemple/}).first().click(); }],
  ['saisie', async p => p.getByRole('button', {name: /Saisir les BV/}).click()],
  ['espace-membre', async p => { await p.goto('http://localhost:4181/seneve/mon-suivi-gw', {waitUntil: 'networkidle'}); await p.waitForTimeout(3500); }],
  ['nouveau-membre', async p => { await p.getByRole('button', {name: 'Membres'}).click(); await p.getByRole('button', {name: 'Ajouter'}).click(); }],
];
const erreurs = [];
for (const [largeur, hauteur, nomTaille] of [[390, 844, 'telephone'], [1280, 900, 'ordinateur']]) for (const mode of ['light', 'dark']) for (const [nom, faire] of etapes) {
  if (nomTaille === 'ordinateur' && !['mois', 'espace-membre'].includes(nom)) continue;
  if (mode === 'dark' && !['mois', 'fiche-membre', 'espace-membre', 'bonus'].includes(nom)) continue;
  const ctx = await b.newContext({viewport: {width: largeur, height: hauteur}, colorScheme: mode, locale: 'fr-FR', serviceWorkers: 'block'});
  const p = await ctx.newPage();
  p.on('pageerror', x => erreurs.push(`${nom} ${nomTaille} ${mode} : ${x.message.slice(0, 200)}`));
  await p.goto('http://localhost:4181/seneve/admin/equipe-gw', {waitUntil: 'networkidle'});
  await p.waitForTimeout(3500);
  try { await faire(p); } catch (x) { erreurs.push(`${nom} : ${x.message.slice(0, 200)}`); }
  await p.waitForTimeout(600);
  await p.screenshot({path: path.join(sortie, `${nomTaille}-${mode}-${nom}.png`), fullPage: true});
  await ctx.close();
}
await fs.writeFile(path.join(sortie, 'erreurs.txt'), erreurs.join('\n') || 'aucune');
await b.close(); serveur.close();
console.log('erreurs :', erreurs.length ? erreurs : 'aucune');
