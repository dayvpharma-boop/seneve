import {statutSuiviAide,type StaffRequest} from '@/lib/admin';

export function SuiviDemandeAide({demande,bref=false}:{demande:StaffRequest;bref?:boolean}){
 const s=demande.suivi;
 if(!s)return null;
 const etat=statutSuiviAide(demande);
 const date=(v:string)=>new Intl.DateTimeFormat('fr-FR',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Kinshasa'}).format(new Date(v));
 if(bref)return <span className="ar-sujet">{[s.bilan_annuel?'Bilan annuel':null,etat].filter(Boolean).join(' · ')}</span>;
 return <section className="ar-information" aria-label="Suivi des avantages">
  {s.echeance&&<p><strong>Accompagnement · {etat}</strong><br/>Échéance : {date(s.echeance)} (Kinshasa). {s.premiere_reponse&&<>Première réponse enregistrée : {date(s.premiere_reponse)}.</>}</p>}
  {s.bilan_annuel&&<details><summary>Trame du bilan annuel personnalisé</summary><ol><li>Reprendre les objectifs fixés et les progrès dont la personne souhaite parler.</li><li>Noter les habitudes acquises et les difficultés rencontrées.</li><li>Proposer deux actions réalistes pour les 30 prochains jours.</li></ol><p>Rédige et relis la réponse avant enregistrement. Ne consulte que les éléments que la personne a choisi de partager.</p></details>}
 </section>;
}
