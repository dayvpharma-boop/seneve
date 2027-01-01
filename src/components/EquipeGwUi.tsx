/** Petits éléments communs à l'équipe Green World (page de l'administrateur et espace membre). */
import { arrondir, ETOILES, RANG_MAX, type AlerteGw, type OptionRangGw } from '@/lib/equipe-gw';

export const fmt = (n: number) => arrondir(n).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
export const dollars = (n: number) => `${arrondir(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;
export const titreMaj = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function Rang({ r }: { r: number }) { return <span className={`gwe-rang r${Math.min(RANG_MAX, Math.max(0, r))}`}>{ETOILES(r)}</span>; }

export function Progres({ valeur }: { valeur: number }) {
  const p = Math.round(Math.min(1, Math.max(0, valeur)) * 100);
  return <span className="gwe-progres" role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${p}%` }} /></span>;
}

export const meilleureOption = (options: OptionRangGw[] | undefined): OptionRangGw | null => options ? [...options].sort((a, b) => b.progression - a.progression)[0] ?? null : null;

export function texteManque(o: OptionRangGw): string {
  const manques = o.criteres.filter(c => c.actuel + 1e-9 < c.requis).map(c => {
    const reste = c.requis - c.actuel;
    if (c.libelle === 'Kit d’affaires') return 'le kit d’affaires';
    if (c.libelle.startsWith('Réseaux')) return `${reste} réseau${reste > 1 ? 'x' : ''} ${c.libelle.slice(c.libelle.indexOf('avec'))} de plus`;
    if (c.libelle === 'Volume cumulé du groupe') return `${fmt(reste)} BV de plus dans le groupe`;
    return `${fmt(reste)} BV personnels de plus`;
  });
  return manques.length ? `Manque : ${manques.join(' et ')}` : 'Conditions remplies';
}

export function texteAlertes(alertes: AlerteGw[], rang: number): string[] {
  return alertes.map(a => a.type === 'minimum' ? `Achat du mois : ${fmt(a.bv)} BV sur les ${a.requis} demandés à ${ETOILES(rang)}` : `${a.mois} mois sans achat : risque de suspension`);
}

export function OptionsRang({ options }: { options: OptionRangGw[] }) {
  return <>
    {options.length > 1 && <p className="gwe-discret">Une seule de ces voies suffit.</p>}
    {options.map(o => <div key={o.libelle} className="gwe-option">
      <p><strong>{o.libelle}</strong></p><Progres valeur={o.progression} />
      <ul className="gwe-criteres">{o.criteres.map(c => <li key={c.libelle}><span>{c.libelle}</span><b>{c.libelle === 'Kit d’affaires' ? (c.actuel >= 1 ? 'fait' : 'à faire') : `${fmt(c.actuel)} / ${fmt(c.requis)}`}</b></li>)}</ul>
    </div>)}
  </>;
}
