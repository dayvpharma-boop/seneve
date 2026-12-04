import type {SymboleTrait} from '@/components/IconeTrait';
import {supabase} from './supabase';

/** Formules SÉNEVÉ : prix alignés sur Chariow le 29/11/2026, à la demande de Dr Justin.
 * De la graine à l'arbre : chaque formule comprend la précédente. Aucun prélèvement automatique :
 * on renouvelle soi-même (cahier Habitudes & Défis, « aucun paiement automatique sans accord »). */
export type IdFormule='graine'|'senev'|'plus'|'accompagnement';
export type Formule={id:IdFormule;icone:SymboleTrait;nom:[string,string];accroche:[string,string];mois:number;an:number|null;avantages:[string,string][];badge?:[string,string];places?:[string,string];
 /** Avantages réservés à l'abonnement annuel, selon la formule (proposition du 04/11/2026). */
 bonusAn?:[string,string][]};
const FORMATION_90_ANNUELLE: [string,string]=['Formation 90 jours incluse','90-day training included'];
const FORMATION_90_ACCOMP: [string,string]=['Formation de 90 jours incluse','Includes the 90-day training'];
export const FORMULES:readonly Formule[]=[
 {id:'graine',icone:'graine',nom:['Graine','Seed'],accroche:['Pour commencer, sans payer','To begin, free of charge'],mois:0,an:null,
  avantages:[['Habitudes & Défis : le 1er mois','Habits & Challenges: the 1st month'],['SÉNEVÉ Finance pendant ce mois : épargne, dettes et répartition de tes revenus','SÉNEVÉ Finance during this month: savings, debts and allocation of your income'],['Test des 7 Racines','The 7 Roots Test'],['Bible, journal privé et rappels','Bible, private journal and reminders']]},
 {id:'senev',icone:'pousse',nom:['Sénevé','Sénevé'],accroche:['Pour avancer chaque jour','To grow every day'],mois:1,an:50,bonusAn:[['Le livre PDF à lire dans l’application','The PDF book to read in the app'],['Le livre audio à écouter dans l’application','The audiobook to listen to in the app'],['1 mois à offrir à un proche (contacter l’équipe)','1 month to give to someone (contact the team)'],['Prix garanti pendant 12 mois','Price locked for 12 months']],
  // Liste détaillée (demande de Dr Justin du 04/11/2026), plus courte que Sénevé Plus pour que l'écart reste visible.
  avantages:[['Habitudes & Défis, un mois à la fois : chaque mois payé ouvre le mois suivant (6 mois en tout)','Habits & Challenges, one month at a time: each paid month opens the next one (6 months in all)'],['Une habitude et un défi chaque jour, avec un rappel à ton heure','A habit and a challenge every day, with a reminder at your time'],['Coach pour comprendre tes habitudes et reprendre après un écart','Coach to understand your habits and start again after a slip'],['Bilans de la semaine et du mois pour voir ton chemin','Weekly and monthly reviews to see your progress'],['SÉNEVÉ Finance : tes objectifs d’épargne, ton suivi des dettes et la répartition de chaque revenu (dîme, offrande, épargne, pour vivre)','SÉNEVÉ Finance: your savings goals, your debt tracker and the allocation of each income (tithe, offering, savings, living)'],['SÉNEVÉ Compte : tes caisses et ton bilan de la semaine, du mois et de l’année','SÉNEVÉ Account: your counters and your weekly, monthly and yearly summary'],['Ta progression gardée, même si tu fais une pause','Your progress kept, even if you take a break'],['Bible, journal privé, rappels et Test des 7 Racines','Bible, private journal, reminders and the 7 Roots Test']]},
 {id:'plus',icone:'tige',nom:['Sénevé Plus','Sénevé Plus'],accroche:['Tout le contenu, en un seul abonnement','All the content, in one subscription'],mois:20,an:200,bonusAn:[['2 mois à offrir à des proches (contacter l’équipe)','2 months to give to others (contact the team)'],['Bilan annuel personnalisé','Personal yearly review'],['Prix garanti pendant 12 mois','Price locked for 12 months']],badge:['Le plus choisi','Most chosen'],
  // Liste détaillée à la demande de Dr Justin (04/11/2026) : à 20 $, chaque service est nommé, coach compris.
  avantages:[['Habitudes & Défis, un mois à la fois : chaque mois payé ouvre le mois suivant (6 mois en tout)','Habits & Challenges, one month at a time: each paid month opens the next one (6 months in all)'],['Coach personnel : comprendre ses habitudes et reprendre après un écart','Personal coach: understand your habits and start again after a slip'],['Bilans de la semaine et du mois','Weekly and monthly reviews'],['SÉNEVÉ Finance : tes objectifs d’épargne, ton suivi des dettes et la répartition de chaque revenu (dîme, offrande, épargne, pour vivre)','SÉNEVÉ Finance: your savings goals, your debt tracker and the allocation of each income (tithe, offering, savings, living)'],['SÉNEVÉ Compte : tes caisses et ton bilan de la semaine, du mois et de l’année','SÉNEVÉ Account: your counters and your weekly, monthly and yearly summary'],['Le livre « Arrête de mendier des miracles » en PDF, à lire dans l’application','The book “Stop Begging for Miracles” as a PDF, to read in the app'],['Le même livre en audio, à écouter partout','The same book as audio, to listen to anywhere'],['Formation 30 jours incluse','30-day training included'],FORMATION_90_ANNUELLE,['Livres et prédications recommandés chaque mois','Recommended books and sermons every month'],['Bible, journal privé, rappels et Test des 7 Racines','Bible, private journal, reminders and the 7 Roots Test']]},
 {id:'accompagnement',icone:'arbre',nom:['Accompagnement','Mentoring'],accroche:['Un suivi humain, personnel','Personal, human follow-up'],mois:200,an:2000,bonusAn:[['3 mois à offrir à des proches (contacter l’équipe)','3 months to give to others (contact the team)'],['Prix garanti pendant 12 mois','Price locked for 12 months']],places:['Places limitées','Limited places'],
  // Liste plus détaillée que Sénevé Plus (demande de Dr Justin du 04/11/2026) : la différence avec 20 $ doit se voir.
  avantages:[['Tout Sénevé Plus pour la même durée','Everything in Sénevé Plus for the same subscription period'],['Formation de 30 jours incluse','Includes the 30-day training'],FORMATION_90_ACCOMP,['Un accompagnateur attitré qui suit ton parcours','A dedicated mentor who follows your journey'],['Un plan de croissance personnel, construit ensemble au départ','A personal growth plan, built together at the start'],['Des habitudes et des défis adaptés à ta situation','Habits and challenges adapted to your situation'],['Un appel personnel chaque mois (téléphone ou vidéo)','A personal call every month (phone or video)'],['Un échange WhatsApp direct avec ton accompagnateur','Direct WhatsApp contact with your mentor'],['Réponses prioritaires de l’équipe, sous 24 heures','Priority answers from the team, within 24 hours'],['Un bilan mensuel écrit pour toi, avec les prochains pas','A monthly review written for you, with the next steps'],['Prière pour tes sujets personnels','Prayer for your personal requests'],['Encouragements personnels quand tu traverses un moment difficile','Personal encouragement when you go through a hard time'],['Nouveaux contenus et formations en avant-première','New content and trainings before everyone else']]},
];
/** Valeur des contenus compris dans Sénevé Plus s'ils étaient achetés séparément (catalogue actuel, en USD). */
export const VALEUR_SEPAREE_PLUS=89+39+5+10;
export const VALEUR_SEPAREE_PLUS_MENSUEL=39+5+10;
/** Le parcours de 90 jours n'est pas compris dans les nouveaux achats mensuels. */
export const avantagesFormule=(f:Formule,annuel:boolean)=>(f.id==='plus'||f.id==='accompagnement')&&!annuel
 ?f.avantages.filter(a=>a!==FORMATION_90_ANNUELLE&&a!==FORMATION_90_ACCOMP):f.avantages;
/** Économie de l'année par rapport à 12 mois payés au mois. */
export const economieAn=(f:Formule)=>f.an?Math.max(0,f.mois*12-f.an):0;
export const prixAnnuelMensualise=(f:Formule)=>f.an?Math.round(f.an/12*100)/100:null;

/** Ce que renvoie seneve.mon_abonnement() (seneve_063) : formule en cours ou la dernière, période payée
 * (ou le mois gratuit), achats hors abonnement, et liens Chariow déjà créés par Dr Justin. */
export type AchatAbonnement={offre_id:string;produit:string;type_offre:string;le:string};
export type ParcoursPlanifie={programme_id:string;nom:string;debut:string;fin:string};
export type MonAbonnement={formule:IdFormule;periode:'mois'|'an'|null;debut:string|null;fin:string|null;prochain_debut_achat?:string|null;achats:AchatAbonnement[];liens:Record<string,string>;parcours_planifies?:ParcoursPlanifie[];hd_mois_programmes?:number;hd_mois_actuel?:number};
const CODES:Record<Exclude<IdFormule,'graine'>,string>={senev:'SENEVE',plus:'PLUS',accompagnement:'ACCOMP'};
/** Offre Chariow d'une formule : ABONNEMENT_PLUS_AN_FR… */
export const offreAbonnement=(f:Exclude<IdFormule,'graine'>,periode:'mois'|'an',langue:'fr'|'en')=>`ABONNEMENT_${CODES[f]}_${periode==='an'?'AN':'MOIS'}_${langue.toUpperCase()}`;
export function lireMonAbonnement(d:unknown):MonAbonnement{
 const o=(d&&typeof d==='object'?d:{}) as Record<string,unknown>;
 const formule=FORMULES.some(f=>f.id===o.formule)?o.formule as IdFormule:'graine';
 const texte=(v:unknown)=>typeof v==='string'&&v?v:null;
 const achats=Array.isArray(o.achats)?o.achats.filter((a):a is AchatAbonnement=>!!a&&typeof a.offre_id==='string'&&typeof a.produit==='string'):[];
 const liens=o.liens&&typeof o.liens==='object'?Object.fromEntries(Object.entries(o.liens as Record<string,unknown>).filter((e):e is [string,string]=>typeof e[1]==='string'&&/^https:\/\//.test(e[1]))):{};
 const parcours=Array.isArray(o.parcours_planifies)?o.parcours_planifies.filter((v):v is ParcoursPlanifie=>!!v&&typeof v.programme_id==='string'&&typeof v.nom==='string'&&typeof v.debut==='string'&&typeof v.fin==='string'&&Number.isFinite(Date.parse(v.debut))&&Number.isFinite(Date.parse(v.fin))):undefined;
 const prochainDebut=o.prochain_debut_achat===null?null:typeof o.prochain_debut_achat==='string'&&Number.isFinite(Date.parse(o.prochain_debut_achat))?o.prochain_debut_achat:undefined;
 return {formule,periode:o.periode==='an'||o.periode==='mois'?o.periode:null,debut:texte(o.debut),fin:texte(o.fin),achats,liens,...(prochainDebut!==undefined?{prochain_debut_achat:prochainDebut}:{}),...(parcours?{parcours_planifies:parcours}:{}),...(typeof o.hd_mois_programmes==='number'?{hd_mois_programmes:o.hd_mois_programmes}:{}),...(typeof o.hd_mois_actuel==='number'?{hd_mois_actuel:o.hd_mois_actuel}:{})};
}
export async function chargerMonAbonnement():Promise<MonAbonnement>{
 const r=await supabase.rpc('mon_abonnement');
 if(r.error)throw r.error;
 return lireMonAbonnement(r.data);
}
