/** Aperçu de l'application entière avec un compte fictif (recette visuelle locale). Jamais importé par le site publié. */
const en = new URLSearchParams(location.search).get('lang') === 'en', langue = en ? 'en' : 'fr';
const p = en ? 'PROSPECT_LIVRE_7J_EN_V1' : 'PROSPECT_LIVRE_7J_FR_V1';
const debut = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
const tables: Record<string, unknown[]> = {
  participants: [{ participant_id: 'APERCU', prenom: 'Justin', langue, fuseau: 'Africa/Kinshasa', preferences: {} }],
  enrollments: [{ enrollment_id: 'APERCU', programme_id: p, version: 1, langue, date_debut: debut, etat: 'active' }],
  programmes: [{ programme_id: p, nom: en ? 'Discovery — 7 days' : 'Découverte — 7 jours', duree_jours: 7 }],
  contents: Array.from({ length: 7 }, (_, i) => ({ content_id: `C${i + 1}`, programme_id: p, version: 1, langue, jour: i + 1, numero_message: 1, theme: en ? 'Example teaching' : 'Enseignement d’exemple', texte_officiel: en ? 'Example text for visual checks.' : 'Texte d’exemple pour la vérification visuelle.', reference_livre: null, explication: null })),
  activities: [{ activity_id: 'A2', content_id: 'C2', type_activite: 'action', consigne: en ? 'Take a moment to reflect.' : 'Prends un moment pour réfléchir.', obligatoire: true }],
  goals: [{ goal_id: 'G1', texte: en ? 'Set aside the tithe every week' : 'Mettre de côté la dîme chaque semaine', racine: 2, confirme_le: '2026-10-20T10:00:00Z' }],
  journal_entries: [], help_requests: [], channel_links: [],
};
// ?apercu=journee : journée complète (trois moments Matin · Midi · Soir, action et question du journal) pour la recette d'Aujourd'hui.
if (new URLSearchParams(location.search).get('apercu') === 'journee') {
  (tables.programmes[0] as Record<string, unknown>).heures_messages = ['06:00', '12:00', '19:00'];
  for (let j = 1; j <= 7; j++) for (const n of [2, 3]) tables.contents.push({ content_id: `C${j}-${n}`, programme_id: p, version: 1, langue, jour: j, numero_message: n, theme: en ? `Example moment ${n}` : `Moment d’exemple ${n}`, texte_officiel: en ? 'Example text for visual checks.' : 'Texte d’exemple pour la vérification visuelle.', reference_livre: null, explication: null });
  tables.activities.push({ activity_id: 'Q2', content_id: 'C2', type_activite: 'question', consigne: en ? 'Example question for the journal.' : 'Question d’exemple pour le journal.', obligatoire: false },
    { activity_id: 'Q1', content_id: 'C1', type_activite: 'question', consigne: en ? 'Example question from yesterday.' : 'Question d’exemple de la veille.', obligatoire: false });
}
// ?parcours=2 : deux parcours suivis, pour voir les onglets de parcours sur Aujourd'hui.
if (new URLSearchParams(location.search).get('parcours') === '2') {
  const p2 = en ? 'ACHETEUR_LIVRE_14J_EN_V1' : 'ACHETEUR_LIVRE_14J_FR_V1';
  tables.enrollments.push({ enrollment_id: 'APERCU2', programme_id: p2, version: 1, langue, date_debut: debut, etat: 'active' });
  tables.programmes.push({ programme_id: p2, nom: en ? 'Book companion — 14 days' : 'Accompagnement du livre — 14 jours', duree_jours: 14 });
}
// ?parcours=hd : programme Habitudes & Défis réel, journée fictive (jour-fictif.ts), pour la recette d'Aujourd'hui.
if (new URLSearchParams(location.search).get('parcours') === 'hd') {
  const hd = en ? 'HABITUDES_DEFIS_30J_EN_V1' : 'HABITUDES_DEFIS_30J_FR_V1';
  Object.assign(tables.enrollments[0] as Record<string, unknown>, { programme_id: hd });
  Object.assign(tables.programmes[0] as Record<string, unknown>, { programme_id: hd, nom: en ? 'Habits & Challenges' : 'Habitudes & Défis', duree_jours: 181 });
  for (const c of tables.contents as Record<string, unknown>[]) c.programme_id = hd;
  tables.hd_programme_links = [{ programme_id: hd, version: 1, langue }];
  tables.activities = []; // la journée affichée vient de jour-fictif.ts
}
// ?parcours=4 : quatre parcours (en cours, en cours, terminé, à venir), comme le compte de Dr Justin le 30/10/2026.
if (new URLSearchParams(location.search).get('parcours') === '4') {
  const modele = tables.contents[0] as Record<string, unknown>;
  ([['P30', 'Formation 30 jours', 30, -17], ['P14', 'Accompagnement du livre — 14 jours', 14, -20], ['P90', 'Programme 90 jours', 90, 3]] as const).forEach(([id, nom, duree, decalage], k) => {
    tables.enrollments.push({ enrollment_id: `APERCU${k + 2}`, programme_id: id, version: 1, langue, date_debut: new Date(Date.now() + decalage * 864e5).toISOString().slice(0, 10), etat: 'active' });
    tables.programmes.push({ programme_id: id, nom, duree_jours: duree });
    for (let j = 1; j <= duree; j++) tables.contents.push({ ...modele, content_id: `${id}-${j}`, programme_id: id, jour: j });
  });
}
// ?parcours=fini / ?parcours=avenir : un second parcours terminé ou pas encore commencé, pour vérifier que le haut d'Aujourd'hui ne change pas.
{ const choix = new URLSearchParams(location.search).get('parcours');
  if (choix === 'fini' || choix === 'avenir') {
    const p2 = en ? 'ACHETEUR_LIVRE_14J_EN_V1' : 'ACHETEUR_LIVRE_14J_FR_V1';
    const debut2 = new Date(Date.now() + (choix === 'fini' ? -20 : 3) * 864e5).toISOString().slice(0, 10);
    tables.enrollments.push({ enrollment_id: 'APERCU2', programme_id: p2, version: 1, langue, date_debut: debut2, etat: 'active' });
    tables.programmes.push({ programme_id: p2, nom: en ? 'Book companion — 14 days' : 'Accompagnement du livre — 14 jours', duree_jours: 14 });
    const modele = tables.contents[0] as Record<string, unknown>;
    for (let j = 1; j <= 14; j++) tables.contents.push({ ...modele, content_id: `L${j}`, programme_id: p2, jour: j });
  } }
// Profil « Mes pas » (31/10/2026) : quelques actions déclarées, datées par rapport à aujourd'hui.
tables.activity_state = [0, 1, 2, 4, 6, 8, 11, 15].map((j, k) => ({ enrollment_id: 'APERCU', activity_id: `A${k}`, etat: k === 1 ? 'partielle' : 'realisee', aide_demandee: false, realisee_le: new Date(Date.now() - j * 864e5).toISOString() }));
// Équipe Green World FICTIVE (captures de vérification seulement).
const gwP = (() => { const d = new Date(); const m = d.getDate() > 25 ? d.getMonth() + 1 : d.getMonth(); const x = new Date(d.getFullYear(), m, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; })();
const gwAvant = (n: number) => { const [a, m] = gwP.split('-').map(Number); const x = new Date(a!, m! - 1 - n, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; };
const gwM = (id: string, nom: string, parrain: string | null, rang = 0, bv = 0, extra: Record<string, unknown> = {}) => ({ membre_id: id, nom, telephone: '+243 800 000 000', code_distributeur: 'GW-' + id.toUpperCase(), parrain_id: parrain, date_entree: '2026-09-10', kit_achete: true, rang_initial: rang, bv_initial: bv, notes: '', est_moi: false, modifie_le: 'x', ...extra });
const gwEquipe = { membres: [
  gwM('moi', 'Justin Tshims', null, 3, 900, { est_moi: true }), gwM('a', 'Aline Exemple', 'moi', 3, 260), gwM('b', 'Bruno Exemple', 'moi', 2, 90), gwM('c', 'Carine Exemple', 'moi', 0, 0, { date_entree: gwP + '-05' }),
  gwM('d', 'David Exemple', 'a', 1, 40), gwM('e', 'Esther Exemple', 'a'), gwM('f', 'Fabrice Exemple', 'd', 0, 0, { date_entree: '2026-08-01' }), gwM('g', 'Grâce Exemple', 'b', 1, 20),
], achats: [
  { membre_id: 'moi', periode: gwP, bv: 45 }, { membre_id: 'a', periode: gwP, bv: 30 }, { membre_id: 'b', periode: gwP, bv: 0.5 }, { membre_id: 'c', periode: gwP, bv: 60 },
  { membre_id: 'd', periode: gwP, bv: 35 }, { membre_id: 'e', periode: gwAvant(1), bv: 50 }, { membre_id: 'e', periode: gwP, bv: 25 }, { membre_id: 'f', periode: gwAvant(4), bv: 20 },
  { membre_id: 'g', periode: gwAvant(1), bv: 10 }, { membre_id: 'moi', periode: gwAvant(1), bv: 40 },
].filter(a => a.bv > 0), reglages: { valeur_bv: 0.8 } };
const rpc: Record<string, unknown> = {
  staff_gw_equipe: { ...gwEquipe, membres: gwEquipe.membres.map(m => m.membre_id === 'a' ? { ...m, auth_user_id: 'X', compte: 'aline@exemple.invalid' } : m) },
  gw_equipe_mon_suivi: { lie: true, periode: gwP, maj_le: new Date().toISOString(), resume: { version: 1, nom: 'Aline Exemple', code: 'GW-A', periode: gwP, rang: 3, pbvMois: 30, pbvCumule: 290, cbv: 460, gbvMois: 90, minimum: 10, filleulsDirects: 2, alertes: [],
    prochain: { rang: 4, options: [
      { libelle: '3 réseaux avec un 3★', progression: 0, criteres: [{ libelle: 'Réseaux directs avec un 3★', actuel: 0, requis: 3 }, { libelle: 'Volume cumulé du groupe', actuel: 460, requis: 1000 }] },
      { libelle: '2 réseaux avec un 3★', progression: 0, criteres: [{ libelle: 'Réseaux directs avec un 3★', actuel: 0, requis: 2 }, { libelle: 'Volume cumulé du groupe', actuel: 460, requis: 2000 }] },
      { libelle: 'Achats personnels cumulés', progression: 0.29, criteres: [{ libelle: 'BV personnels cumulés', actuel: 290, requis: 1000 }] } ] },
    historique: [{ periode: gwP, bv: 30 }] } },
  ensure_participant: 'APERCU', staff_me: { admin: true, roles: ['admin'] },
  mes_notifications: { vu_jusqu_a: null, non_lues: 2, elements: [
    { type: 'annonce', id: 'A1', date: new Date().toISOString(), titre: en ? 'Special service' : 'Culte spécial', texte: en ? 'Join us on Sunday.' : 'Rejoins-nous dimanche.', langue, nouveau: true, image: null, video: null },
    { type: 'rappel_moment', id: 'R1', date: new Date(Date.now() - 3600e3).toISOString(), moment: 'matin', nouveau: true },
  ] },
  rappels_etat: { actif: true, cet_appareil: false, appareils: 1, moments: { matin: '07:30', midi: null, soir: '19:30' }, fuseau: 'Africa/Kinshasa', annonces: true, cle_publique: 'CLE' },
  email_matin_etat: { concerne: true, actif: false, email: 'justin@exemple.com' },
  // Affiche à l'ouverture (01/11/2026) : seulement avec ?affiche=1, pour ne pas changer les autres captures.
  mon_affiche: new URLSearchParams(location.search).get('affiche') === '1' ? {
    id: 'AFF1', titre: en ? '7 days of gratitude (example)' : '7 jours de gratitude (exemple)',
    texte: en ? 'Each evening, write down three things you are thankful for. Optional, at your own pace.' : 'Chaque soir, note trois sujets de reconnaissance. Facultatif, à ton rythme.',
    langue, image: `${import.meta.env.BASE_URL}illustrations/lecture-aube-photo-v1-720.webp`, bouton_texte: en ? 'Join' : 'Je participe', bouton_lien: en ? '/bible?lang=en' : '/bible',
    debut: new Date().toISOString(), fin: new Date(Date.now() + 6 * 864e5).toISOString() } : null,
  staff_annonces: [
    { annonce_id: 'AN1', titre: '7 jours de gratitude (exemple)', texte: 'Chaque soir, note trois sujets de reconnaissance.', langue: 'fr', cible: 'tous', programme_id: null,
      publie_le: new Date(Date.now() + 2 * 864e5).toISOString(), fin_le: new Date(Date.now() + 9 * 864e5).toISOString(), retire_le: null, affiche: true,
      bouton_texte: 'Je participe', bouton_lien: '/bible', sonner: true, envois: { acceptes: 0, en_attente: 0, echecs: 0 }, affichages: { vues: 0, fermees: 0, bouton: 0 } },
    { annonce_id: 'AN0', titre: 'Culte spécial (exemple)', texte: 'Rejoins-nous dimanche.', langue: 'fr', cible: 'tous', programme_id: null,
      publie_le: new Date(Date.now() - 3 * 864e5).toISOString(), fin_le: null, retire_le: null, affiche: true, bouton_texte: null, bouton_lien: null,
      sonner: true, envois: { acceptes: 12, en_attente: 0, echecs: 1 }, affichages: { vues: 20, fermees: 15, bouton: 5 } },
  ],
};
function builder(table: string) {
  const b: any = {};
  for (const m of ['select', 'eq', 'neq', 'in', 'is', 'order', 'range', 'limit', 'gte', 'lte', 'gt', 'lt', 'not', 'or', 'filter', 'match', 'insert', 'update', 'upsert', 'delete']) b[m] = () => b;
  b.maybeSingle = async () => ({ data: tables[table]?.[0] ?? null, error: null });
  b.single = async () => ({ data: tables[table]?.[0] ?? null, error: null });
  b.then = (ok: any, ko: any) => Promise.resolve({ data: tables[table] ?? [], error: null }).then(ok, ko);
  return b;
}
const session = { user: { id: 'APERCU', email: 'justin@exemple.com', user_metadata: { prenom: 'Justin', langue } }, access_token: 'apercu' };
export const supabase: any = {
  from: builder,
  rpc: async (nom: string) => ({ data: rpc[nom] ?? null, error: null }),
  auth: { getSession: async () => ({ data: { session }, error: null }), getUser: async () => ({ data: { user: session.user }, error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: async () => ({ error: null }) },
  storage: { from: () => ({ download: async () => ({ data: null, error: { statusCode: '404' } }), upload: async () => ({ error: null }), remove: async () => ({ error: null }), getPublicUrl: (x: string) => ({ data: { publicUrl: x } }) }) },
  functions: { invoke: async () => ({ data: null, error: { message: 'aperçu hors réseau' } }) },
  channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {},
};
export function siteUrl(path: string): string { return path; }
