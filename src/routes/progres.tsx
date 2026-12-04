import './progres-moderne.css';
import { LogoSeneve } from '@/components/LogoSeneve';
import {calendrierHabitudes,dureeHabitudes,fuseauHabitudes} from '@/lib/habitudes-calendrier';
import {lignesPaginees,parPaquets} from '@/lib/lignes-paginees';
import {calendrierPeriodes,dateDuJourHabitudes,MOIS_HABITUDES,moisHabitudes,type PeriodeHabitudes} from '@/lib/habitudes-periodes';
import {habitudesActivees} from '@/lib/habitudes-configuration';
import {BilanHabitudes} from '@/components/BilanHabitudes';
import {CalendrierHabitudes} from '@/components/CalendrierHabitudes';
import {joursHabitudesLecture, type JourHabitudesLecture, type EtatLecture} from '@/lib/habitudes-lecture';
import {filtreCultesPrevus} from '@/lib/habitudes-cultes';
import {chargerHorairesHabitudes} from '@/lib/habitudes-horaires-api';
import { RaccourcisParcours } from '@/components/RaccourcisParcours';
import {AvatarParticipant} from '@/components/AvatarParticipant';
import { useCallback, useEffect, useState, type CSSProperties, type ReactNode, type KeyboardEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { BarreNav } from '@/components/BarreNav';
import { amenerOngletAuDebut, dateDuJour, hdDabord, pickDefault, placerOngletAujourdhui } from '@/lib/espace';
import { nomParcours } from '@/lib/espace-textes';
import { bilan, progresTextes, semaines, semaineTextes, type Bilan } from '@/lib/progres';
import { JardinCard } from '@/components/JardinCard';
import { IconeProgres } from '@/components/IconeProgres';
import { RepereParcours } from '@/components/RepereParcours';
import { useEnLigne } from '@/lib/hors-ligne';
import { CarteHorsConnexion } from '@/components/HorsConnexion';
import { IconeJournee } from '@/components/IconeJournee';
import { garderEnMemoire, lireEnMemoire } from '@/lib/memoire-pages';
import { enregistrerCopieProgres, lireCopieProgres, reduireBilan, semaineEnCours, type CopieProgres } from '@/lib/progres-copie';

type Parcours = { enrollment_id: string; programme_id: string; version: number | string; langue: string; date_debut: string; etat: string; date_fin_prevue?: string | null; duree: number; nom: string };
type Loaded = { userId: string; prenom: string; actions: Record<string, Record<number, string>>; langue: string; parcours: Parcours[]; bilans: Record<string, Bilan>; notes: number; habitudes: Record<string,JourHabitudesLecture[]> };

async function load(): Promise<Loaded | null> {
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return null;
  const ep = await supabase.rpc('ensure_participant', { p_prenom: (s.session.user.user_metadata?.['prenom'] as string | undefined) ?? '' });
  if (ep.error) throw ep.error;
  const [p, e, j] = await Promise.all([
    supabase.from('participants').select('langue, prenom, fuseau, preferences').maybeSingle(),
    supabase.from('enrollments').select('enrollment_id, programme_id, version, langue, date_debut, etat, date_fin_prevue').neq('etat', 'annulee'),
    supabase.from('journal_entries').select('entry_id'),
  ]);
  for (const r of [p, e, j]) if (r.error) throw r.error;
  const enr = (e.data ?? []) as Omit<Parcours, 'duree' | 'nom'>[];
  const langue = (p.data?.langue as string | undefined) ?? 'fr';
  const notes = (j.data ?? []).length;
  const prenom = typeof p.data?.prenom === 'string' ? p.data.prenom : (typeof s.session.user.user_metadata?.prenom === 'string' ? s.session.user.user_metadata.prenom : '');
  if (!enr.length) return { userId: s.session.user.id, prenom, actions: {}, langue, parcours: [], bilans: {}, notes, habitudes: {} };
  const progIds = [...new Set(enr.map(x => x.programme_id))];
  const [pr, c, st, hd, per] = await Promise.all([
    supabase.from('programmes').select('programme_id, nom, duree_jours').in('programme_id', progIds),
    supabase.from('contents').select('content_id, programme_id, version, langue, jour, numero_message, theme').in('programme_id', progIds),
    // Lecture complète : six mois d'Habitudes & Défis dépassent la limite de 1 000 lignes d'une réponse.
    lignesPaginees<{ enrollment_id: string; activity_id: string; etat: string; aide_demandee: boolean; realisee_le: string | null }>((de, fin) => supabase.from('activity_state').select('enrollment_id, activity_id, etat, aide_demandee, realisee_le').in('enrollment_id', enr.map(x => x.enrollment_id)).order('enrollment_id').order('activity_id').range(de, fin)).then(data => ({ data, error: null }), (error: unknown) => ({ data: null, error })),
    habitudesActivees() ? supabase.from('hd_programme_links').select('programme_id, version, langue').in('programme_id',progIds) : Promise.resolve({data:[],error:null}),
    // Périodes d'accès HD : le jour reprend où il était après un abonnement payé en retard.
    habitudesActivees() ? supabase.from('hd_access_periods').select('enrollment_id, mois, debut, fin_exclue').in('enrollment_id', enr.map(x => x.enrollment_id)) : Promise.resolve({data:[],error:null}),
  ]);
  for (const r of [pr, c, st, hd, per]) if (r.error) throw r.error;
  const periodes: Record<string, PeriodeHabitudes[]> = {};
  for (const x of (per.data ?? []) as (PeriodeHabitudes & {enrollment_id: string})[]) (periodes[x.enrollment_id] ??= []).push(x);
  const progs = (pr.data ?? []) as { programme_id: string; nom: string; duree_jours: number | null }[];
  const contents = (c.data ?? []) as { content_id: string; programme_id: string; version: number | string; langue: string; jour: number; numero_message: number; theme: string }[];
  const ids = contents.map(x => x.content_id);
  const activites = (await parPaquets(ids, paquet => lignesPaginees((de, fin) => supabase.from('activities').select('activity_id, content_id, type_activite, consigne, obligatoire, note_source').in('content_id', paquet).order('activity_id').range(de, fin)))) as { activity_id: string; content_id: string; type_activite: string; consigne?: string; obligatoire:boolean; note_source?: string | null }[];
  const etats = (st.data ?? []) as { enrollment_id: string; activity_id: string; etat: string; aide_demandee: boolean; realisee_le: string | null }[];
  const parcours: Parcours[] = enr.map(x => {
    const prog = progs.find(q => q.programme_id === x.programme_id);
    const dureeProgramme = prog?.duree_jours ?? 7;
    const estHd = (hd.data ?? []).some((h: {programme_id: string; version: number | string; langue: string}) => h.programme_id === x.programme_id && String(h.version) === String(x.version) && h.langue === x.langue);
    // Habitudes & Défis : jusqu'à la fin prévue par le serveur (mois payés) ; le nom garde la durée du programme.
    const fz = (() => { try { return fuseauHabitudes(p.data ?? {}); } catch { return 'Africa/Kinshasa'; } })();
    const duree = !estHd ? dureeProgramme : periodes[x.enrollment_id]?.length
      ? calendrierPeriodes(x.date_debut, periodes[x.enrollment_id]!, fz, dureeProgramme).total
      : dureeHabitudes(x.date_debut, x.date_fin_prevue, dureeProgramme);
    return { ...x, duree, nom: nomParcours(prog?.nom ?? x.programme_id, x.langue, dureeProgramme) };
  });
  const bilans: Record<string, Bilan> = {};
  const actions: Record<string, Record<number, string>> = {};
  const habitudes:Record<string,JourHabitudesLecture[]>={};
  // Planning personnel des inscriptions HD, pour ne compter que les cultes prévus chaque jour.
  // Refusé sans accès en cours : le suivi reste lisible avec les seuls cultes déjà déclarés.
  const estLienHd=(x:Parcours)=>(hd.data??[]).some((h:{programme_id:string;version:number|string;langue:string})=>h.programme_id===x.programme_id&&String(h.version)===String(x.version)&&h.langue===x.langue);
  const horairesHd=new Map(await Promise.all(parcours.filter(estLienHd).map(async x=>[x.enrollment_id,await chargerHorairesHabitudes(x.enrollment_id).catch(()=>null)] as const)));
  for (const x of parcours) {
    const cts = contents.filter(ct => ct.programme_id === x.programme_id && String(ct.version) === String(x.version));
    bilans[x.enrollment_id] = bilan(x.date_debut, x.duree, cts, activites, etats.filter(s2 => s2.enrollment_id === x.enrollment_id));
    if((hd.data??[]).some((h:{programme_id:string;version:number|string;langue:string})=>h.programme_id===x.programme_id&&String(h.version)===String(x.version)&&h.langue===x.langue)){
      const fz=fuseauHabitudes(p.data??{});
      const calendrierHd=periodes[x.enrollment_id]?.length?calendrierPeriodes(x.date_debut,periodes[x.enrollment_id]!,fz,x.duree):undefined;
      const calendrier=calendrierHd??calendrierHabitudes(x.date_debut,x.duree,fz);
      bilans[x.enrollment_id]={...bilans[x.enrollment_id]!,joursOuverts:calendrier.joursOuverts,termine:calendrier.finished,pasCommence:calendrier.notStarted};
      habitudes[x.enrollment_id]=joursHabitudesLecture({...x,version:Number(x.version)},bilans[x.enrollment_id]!.joursOuverts,
        cts.filter(c=>c.langue===x.langue).map(c=>({...c,version:Number(c.version)})),
        activites.map(a=>({...a,consigne:a.consigne??''})),etats as EtatLecture[],
        calendrierHd?(j:number)=>dateDuJourHabitudes(x.date_debut,calendrierHd.debuts,j):undefined,
        filtreCultesPrevus(horairesHd.get(x.enrollment_id)??null));
    }
    actions[x.enrollment_id] = {};
    for (const jour of bilans[x.enrollment_id]!.jours) {
      const ids = new Set(cts.filter(ct => ct.jour === jour.jour).map(ct => ct.content_id));
      const action = activites.find(a => a.type_activite === 'action' && ids.has(a.content_id));
      if (typeof action?.consigne === 'string') actions[x.enrollment_id]![jour.jour] = action.consigne;
    }
  }
  return { userId: s.session.user.id, prenom, actions, langue, parcours, bilans, notes, habitudes };
}

function dateCourte(iso: string, locale: string) {
  return new Intl.DateTimeFormat(locale, { timeZone: 'Africa/Kinshasa', day: 'numeric', month: 'long' }).format(new Date(iso));
}

/** Les flèches changent d’inscription et déplacent le focus sans rien enregistrer. */
function parcourirOnglets(e:KeyboardEvent<HTMLDivElement>){
 if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
 const onglets=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button[role=tab]'));
 const i=onglets.findIndex(x=>x===e.target);if(i<0)return;
 e.preventDefault();const n=e.key==='Home'?0:e.key==='End'?onglets.length-1:(i+(e.key==='ArrowRight'?1:-1)+onglets.length)%onglets.length;
 onglets[n]?.focus();onglets[n]?.click();
}

export function Progres() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [copie, setCopie] = useState<CopieProgres | null>(null);
  const enLigne = useEnLigne();

  const refresh = useCallback(async () => {
    setFailed(false);
    try {
      const loaded = await load();
      if (!loaded) { navigate('/connexion', { replace: true }); return; }
      setData(loaded); setCopie(null);
      garderEnMemoire('progres', loaded.userId, loaded);
      // Copie hors connexion (décision du 28/10/2026) : chiffres et état des jours seulement, hors Habitudes & Défis.
      enregistrerCopieProgres(loaded.userId, loaded.parcours.filter(x => !loaded.habitudes[x.enrollment_id] && loaded.bilans[x.enrollment_id]).map(x => reduireBilan(x, loaded.bilans[x.enrollment_id]!)));
    } catch {
      setFailed(true);
      try { const { data: s } = await supabase.auth.getSession(); setCopie(s.session ? lireCopieProgres(s.session.user.id) : null); } catch { setCopie(null); }
    }
  }, [navigate]);
  // Changement d'onglet (30/10/2026) : la page gardée en mémoire pendant la visite s'affiche tout de suite,
  // puis les progrès sont relus en arrière-plan (une action notée ailleurs doit apparaître).
  useEffect(() => {
    let actif = true;
    void supabase.auth.getSession().then(({ data: s }) => {
      const id = s.session?.user.id;
      const m = id ? lireEnMemoire<Loaded>('progres', id) : null;
      if (actif && m) setData(m.donnees);
      if (actif && id) setChosen(lireEnMemoire<string>('progres:selection',id)?.donnees??null);
    }).catch(() => undefined).finally(() => { if (actif) void refresh(); });
    return () => { actif = false; };
  }, [refresh]);

  const enr = data ? (data.parcours.find(x => x.enrollment_id === chosen) ?? pickDefault(data.parcours) ?? data.parcours[0] ?? null) : null;
  // Un choix explicite de langue prime ; sans choix, on suit le parcours, puis le profil.
  const demande = params.get('lang');
  const langue = demande === 'en' || demande === 'fr' ? demande : (enr?.langue ?? data?.langue ?? copie?.parcours[0]?.langue ?? 'fr');
  const T = progresTextes(langue);
  useEffect(() => { document.title = `${T.titre} — SÉNEVÉ`; document.documentElement.lang = langue === 'en' ? 'en' : 'fr'; }, [T, langue]);

  const back = <Link className="link" to={langue==='en'?'/espace?lang=en':'/espace'}>← {T.retour}</Link>;
  // En-tête commun à l'espace : marque puis grand titre ; style iPhone du 05/11/2026 sans la carte photo répétée sur chaque page.
  const en = langue === 'en';
  const tete = <><header className="parcours-marque"><span><LogoSeneve taille={26} /><strong>SÉNEVÉ</strong></span>{data && <Link className="parcours-avatar" to={en ? '/profil?lang=en' : '/profil'} aria-label={en ? 'My profile' : 'Mon profil'}><AvatarParticipant>{data.prenom ? data.prenom.charAt(0).toUpperCase() : 'S'}</AvatarParticipant></Link>}</header><header className="parcours-intro"><p className="parcours-repere"><span />{en ? 'Inner journey' : 'Cheminement intérieur'}</p><h1>{en ? 'My journey' : 'Mon parcours'}</h1></header><RaccourcisParcours langue={langue} /></>;
  if (failed && copie) return <ProgresHorsLigne copie={copie} langue={langue} tete={tete} reessayer={() => void refresh()} />;
  if (failed && !enLigne) return <main className="wrap avec-nav parcours-page ios">{tete}<CarteHorsConnexion langue={langue} texte={en ? 'There is no saved copy of your progress on this device.' : 'Aucune copie de tes progrès n’est disponible sur cet appareil.'} reessayer={() => void refresh()} /><BarreNav langue={langue} maquette iconesJournee /></main>;
  if (failed) return <main className="wrap avec-nav parcours-page ios">{tete}<div className="card"><p role="alert">{T.erreur}</p><button type="button" className="btn action-btn" onClick={() => void refresh()}>{T.reessayer}</button></div>{back}<BarreNav langue={langue} maquette iconesJournee /></main>;
  if (!data) return <main className="wrap avec-nav parcours-page ios">{tete}<section className="pc-etat pc-chargement" aria-busy="true"><p role="status">{T.chargement}</p><div aria-hidden="true" className="pc-squelette"><span/><span/><span/></div></section><BarreNav langue={langue} maquette iconesJournee /></main>;
  if (!enr) return <main className="wrap avec-nav parcours-page ios">{tete}<section className="card pc-etat"><p role="status">{T.aucun}</p></section>{back}<BarreNav langue={langue} maquette iconesJournee /></main>;

  const b = data.bilans[enr.enrollment_id]!;
  const tabs = <div className="prog-tabs" ref={placerOngletAujourdhui} role="tablist" aria-label={T.titre} onKeyDown={parcourirOnglets}>
    {hdDabord(data.parcours).map(x => {const bx=data.bilans[x.enrollment_id]!;const etat=x.etat === 'en_pause' ? 'pause' : x.etat==='terminee'||bx.termine ? 'termine' : bx.pasCommence ? 'avenir' : 'encours';const avancement=etat==='termine'?100:etat==='avenir'?0:Math.max(0,Math.min(100,Math.round(bx.joursOuverts/Math.max(1,bx.duree)*100)));return <button type="button" role="tab" id={`pc-inscription-${x.enrollment_id}`} aria-controls="pc-bilan" tabIndex={x.enrollment_id === enr.enrollment_id?0:-1} key={x.enrollment_id} className="prog-tab" data-etat={etat} style={{'--avancement':`${avancement}%`} as CSSProperties} aria-selected={x.enrollment_id === enr.enrollment_id} onClick={e => { amenerOngletAuDebut(e.currentTarget); setChosen(x.enrollment_id); garderEnMemoire('progres:selection',data.userId,x.enrollment_id); }}><span>{x.nom}</span><small>{data.habitudes[x.enrollment_id]&&etat==='encours'&&!bx.pasCommence?(en?`Day ${bx.joursOuverts} · Month ${moisHabitudes(bx.joursOuverts)} of ${MOIS_HABITUDES}`:`Jour ${bx.joursOuverts} · Mois ${moisHabitudes(bx.joursOuverts)} sur ${MOIS_HABITUDES}`):<>{etat === 'pause' ? (en ? 'Paused' : 'En pause') : etat === 'termine' ? (en ? 'Completed' : 'Terminé') : etat === 'avenir' ? (en ? 'Upcoming' : 'À venir') : (en ? 'In progress' : 'En cours')} · {data.habitudes[x.enrollment_id]?(bx.pasCommence?(en?`${MOIS_HABITUDES} months`:`${MOIS_HABITUDES} mois`):en?`Day ${bx.joursOuverts} · Month ${moisHabitudes(bx.joursOuverts)} of ${MOIS_HABITUDES}`:`Jour ${bx.joursOuverts} · Mois ${moisHabitudes(bx.joursOuverts)} sur ${MOIS_HABITUDES}`):bx.pasCommence?(en?`${bx.duree} days`:`${bx.duree} jours`):`${en?'Day':'Jour'} ${bx.joursOuverts} / ${bx.duree}`}</>}</small><span className="jn-tab-barre" aria-hidden="true"><i /></span></button>;})}
  </div>;
  if(data.habitudes[enr.enrollment_id]) return <main className="wrap avec-nav parcours-page ios">
    {tete}<p className="progres-intro">{T.intro}</p>{tabs}
    <div role="tabpanel" id="pc-bilan" aria-labelledby={`pc-inscription-${enr.enrollment_id}`}>{data.bilans[enr.enrollment_id]&&!data.bilans[enr.enrollment_id]!.pasCommence&&<CalendrierHabitudes jours={data.habitudes[enr.enrollment_id]!} b={data.bilans[enr.enrollment_id]!} langue={langue}/>}<BilanHabitudes jours={data.habitudes[enr.enrollment_id]!} langue={langue} inscription={enr.enrollment_id}/></div>
    {back}<BarreNav langue={langue} maquette iconesJournee/>
  </main>;
  const lienJour = (j: number) => `/espace?parcours=${enr.enrollment_id}&jour=${j}`;
  const aujourdhui = !b.termine && !b.pasCommence ? b.joursOuverts : null;
  const fermes = b.jours.filter(j => !j.ouvert);
  const symboleJour = (j: Bilan['jours'][number], taille = 18) => !j.ouvert ? <IconeProgres nom="lock" taille={taille} /> : j.etat === 'realisee' ? <IconeProgres nom="check" taille={taille} /> : j.etat === 'partielle' ? <IconeProgres nom="contrast" taille={taille} /> : j.etat === 'preparee' ? <IconeProgres nom="hourglass_top" taille={taille} /> : j.aide ? <IconeProgres nom="help" taille={taille} /> : <span>{j.jour}</span>;
  const carte = <div className={b.duree > 14 ? 'day-tiles progres-tuiles is-compact' : 'day-tiles progres-tuiles'} aria-hidden="true">
    {b.jours.map(j => <span key={j.jour} className={['day-tile',j.jour === aujourdhui && 'is-today',j.etat === 'realisee' && 'is-done',!j.ouvert && 'is-locked',j.etat === 'partielle' && 'is-partial',j.etat === 'preparee' && 'is-prepared'].filter(Boolean).join(' ')}><span className="parcours-rond">{symboleJour(j)}</span><span className="parcours-jour">{en ? "D" : "J"}{j.jour}</span></span>)}
  </div>;
  const semainesDuParcours = semaines(b);
  const declarees=b.jours.filter(j=>j.ouvert&&j.etat!==null&&(j.etat!=='non_commencee'||j.aide)).length;

  return <main className="wrap avec-nav parcours-page ios">
    {tete}<p className="progres-intro">{T.intro}</p>{tabs}
    <section className="card progres-carte" role="tabpanel" id="pc-bilan" aria-labelledby={`pc-inscription-${enr.enrollment_id}`}>
      {b.pasCommence ? <div className="pc-etat"><p>{T.pasCommence}</p><p>{en?'Planned start: ':'Début prévu : '}<time dateTime={enr.date_debut}>{dateCourte(enr.date_debut,T.locale)}</time></p></div> : <>
        <div className="parcours-synthese-titre"><h2>{b.actionsOuvertes>0?T.realisees(b.realisees, b.actionsOuvertes):(en?'Summary unavailable':'Bilan indisponible')}</h2><span>{en ? 'Week' : 'Semaine'} {Math.max(1, Math.ceil(b.joursOuverts / 7))}</span></div>
        <p className="progres-compte">{b.termine ? T.termine : T.joursOuverts(b.joursOuverts, b.duree)}</p>{carte}
        {b.actionsOuvertes>0&&<div className="pc-participation"><div><strong>{en?'My participation':'Ma participation'}</strong><span>{declarees} / {b.actionsOuvertes}</span></div><progress max={b.actionsOuvertes} value={declarees} aria-label={en?'Actions declared':'Actions déclarées'} aria-describedby="pc-participation-note"/><p id="pc-participation-note">{en?'This bar reflects only your declared actions.':'Cette barre décrit uniquement tes actions déclarées.'}</p></div>}
        {b.actionsOuvertes===0&&<p className="pc-indisponible" role="status">{en?'No action is currently available for the opened days. Your saved records are preserved.':'Aucune action n’est disponible pour les jours ouverts pour le moment. Tes enregistrements sont conservés.'}</p>}
        <ul className="progres-chiffres">
          <li><div><IconeProgres nom="check_circle" taille={16} /><strong>{b.realisees}</strong></div><span>{en ? 'Actions completed' : 'Actions réalisées'}</span></li>
          <li><div><IconeProgres nom="hourglass_bottom" taille={16} /><strong>{b.partielles}</strong></div><span>{en ? 'Partly done' : 'En partie'}</span></li>
          <li><div><IconeProgres nom="help" taille={16} /><strong>{b.aides}</strong></div><span>{en ? 'Help requested' : 'Aide demandée'}</span></li>
          {b.preparees > 0 && <li><div><IconeProgres nom="hourglass_top" taille={16} /><strong>{b.preparees}</strong></div><span>{en ? 'Prepared' : 'Préparées'}</span></li>}
        </ul>
        <p className="parcours-notes"><IconeProgres nom="edit_note" taille={18} />{T.notes(data.notes)}</p>
        {b.prochain !== null ? <div className="progres-suite"><p>{T.prochain(b.prochain)}</p><Link className="btn btn-link moment-btn" to={lienJour(b.prochain)}>{T.reprendre}<IconeProgres nom="arrow_forward" taille={18} /></Link></div> : b.actionsOuvertes > 0 && <p className="success">{T.toutFait}</p>}
      </>}
    </section>
    {!b.pasCommence && semainesDuParcours.length > 0 && <section className="card parcours-semaines"><h2><IconeProgres nom="eco" />{en ? 'Weekly summary' : 'Bilan de la semaine'}</h2><ul className="bilan-list">{semainesDuParcours.map(w => { const S = semaineTextes(langue); return <li key={w.numero}><strong>{S.titre(w.numero)}</strong>{w.complete ? '' : ` (${S.enCours})`} — {w.applicables === 0 ? S.nonEvalue : S.realisees(w.realisees, w.applicables)}{w.partielles > 0 ? ` · ${S.partielles(w.partielles)}` : ''}{w.aides > 0 ? ` · ${S.aides(w.aides)}` : ''}</li>; })}</ul><p>{semaineTextes(langue).note}</p></section>}
    <section className="parcours-etapes"><h2>{en ? 'Journey steps' : 'Les étapes du parcours'}</h2><ol className="bilan-jours">
      {b.jours.filter(j => j.ouvert).map(j => <li key={j.jour} className={`bilan-jour${j.jour === aujourdhui ? ' is-today' : ''}${j.etat === 'realisee' ? ' is-done' : ''}${j.etat === 'partielle' ? ' is-partial' : ''}`}>
        <span className="bilan-pastille" aria-hidden="true"><b>{en ? "D" : "J"}{j.jour}</b>{symboleJour(j,14)}</span>
        <div className="parcours-jour-contenu"><div className="parcours-jour-titre"><span className="bilan-num">{T.jour(j.jour)}</span>{j.jour === aujourdhui ? <small>{en ? 'Today' : 'Aujourd’hui'}</small> : <time dateTime={dateDuJour(enr.date_debut,j.jour).toISOString()}>{new Intl.DateTimeFormat(T.locale,{timeZone:'Africa/Kinshasa',day:'numeric',month:'short'}).format(dateDuJour(enr.date_debut,j.jour))}</time>}</div>
          {j.theme && <h3 className="bilan-theme">{j.theme}</h3>}
          <p className={`bilan-etat etat-${j.etat ?? 'aucune'}`}>{j.etat === null ? T.sansAction : <Link className="link" to={lienJour(j.jour)}>{T.etats[j.etat]}{j.etat === 'realisee' && j.realiseeLe ? `${T.le}${dateCourte(j.realiseeLe,T.locale)}` : ''}{j.aide ? ` · ${T.aide}` : ''}</Link>}</p>
          {data.actions[enr.enrollment_id]?.[j.jour] && <p className="parcours-consigne">{data.actions[enr.enrollment_id]![j.jour]}</p>}
          {j.jour === aujourdhui && <Link className="parcours-revoir" to={lienJour(j.jour)}>{en ? 'Review the day' : 'Revoir la journée'}<IconeProgres nom="arrow_forward" taille={18} /></Link>}
        </div>
      </li>)}
      {fermes.length > 0 && <li className="bilan-jour bilan-ferme"><span className="bilan-pastille" aria-hidden="true"><IconeProgres nom="lock" taille={16} /></span><div className="parcours-jour-contenu"><span className="bilan-num">{fermes.length === 1 ? T.jour(fermes[0]!.jour) : T.jours(fermes[0]!.jour,fermes[fermes.length-1]!.jour)}</span><p className="bilan-etat etat-aucune">{fermes.length === 1 ? T.ferme : T.fermes}</p></div></li>}
    </ol></section>
    {!b.pasCommence && <JardinCard realisees={b.realisees} total={b.jours.filter(j => j.etat !== null).length} langue={langue} />}
    <RepereParcours contexte="progres" langue={langue} />
    <footer className="parcours-confidentialite"><IconeProgres nom="verified_user" taille={16} /><Link to={en ? '/confidentialite?lang=en' : '/confidentialite'}>{en ? 'Your progress is recorded in your space.' : 'Tes progrès sont enregistrés dans ton espace.'}</Link></footer>
    <BarreNav langue={langue} maquette iconesJournee />
  </main>;
}



/** Maquette Stitch n° 4 (28/10/2026) : dernière copie des progrès, en lecture seule. */
function ProgresHorsLigne({ copie, langue, tete, reessayer }: { copie: CopieProgres; langue: string; tete: ReactNode; reessayer: () => void }) {
  const en = langue === 'en';
  const p = copie.parcours[0]!;
  const date = new Intl.DateTimeFormat(en ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Kinshasa' }).format(new Date(copie.le));
  const libelle = (e: string | null) => e === 'realisee' ? (en ? 'done' : 'réalisée') : e === 'partielle' ? (en ? 'partly done' : 'en partie') : (en ? 'not started' : 'pas commencée');
  return <main className="wrap avec-nav parcours-page ios progres-horsligne">{tete}
    <div className="hc-bandeau hc-bandeau-action" role="status"><IconeJournee nom="wifi_off" taille={20} /><p>{en ? 'Copy from ' : 'Copie du '}<time dateTime={copie.le}>{date}</time>. {en ? 'Reconnect to see your up-to-date progress.' : 'Reconnecte-toi pour voir tes progrès à jour.'}</p><button type="button" className="hc-lien-bouton" onClick={reessayer}>{en ? 'Try again' : 'Réessayer'}</button></div>
    <section className="hc-lecture-seule" aria-label={en ? 'Saved copy, read only' : 'Copie enregistrée, en lecture seule'}>
      {copie.parcours.length > 1 && <p className="hc-parcours">{p.nom}</p>}
      <article className="hc-carte hc-chiffre"><span>{en ? 'Actions done' : 'Actions réalisées'}</span><strong>{p.realisees}</strong><p>{en ? 'on the days already started' : 'sur les journées déjà commencées'}</p></article>
      <article className="hc-carte hc-semaine"><span>{en ? 'My week' : 'Ma semaine'}</span>
        <ol>{semaineEnCours(p).map(j => <li key={j.jour}><span className={`hc-rond is-${j.ouvert ? (j.etat ?? 'aucune') : 'a-venir'}`} aria-hidden="true" /><small>{en ? 'D' : 'J'}{j.jour}</small><span className="sr-only">{en ? `Day ${j.jour}: ` : `Jour ${j.jour} : `}{j.ouvert ? libelle(j.etat) : (en ? 'not open yet' : 'pas encore ouvert')}</span></li>)}</ol>
        <p className="hc-legende" aria-hidden="true"><span><i className="hc-rond is-realisee" />{en ? 'Done' : 'Réalisée'}</span><span><i className="hc-rond is-partielle" />{en ? 'Partly' : 'En partie'}</span><span><i className="hc-rond is-non_commencee" />{en ? 'Not started' : 'Pas commencée'}</span></p>
      </article>
    </section>
    <BarreNav langue={langue} maquette iconesJournee /></main>;
}
