import {cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {MemoryRouter} from 'react-router-dom';
const m=vi.hoisted(()=>({rpc:vi.fn(),session:vi.fn()}));
vi.mock('@/lib/supabase',()=>({supabase:{rpc:m.rpc,auth:{getSession:m.session}}}));
vi.mock('@/components/BarreNav',()=>({BarreNav:()=>null}));
import {Abonnement} from '@/routes/abonnement';
import {lireMonAbonnement,offreAbonnement} from '@/lib/abonnements';
const jour=864e5,iso=(d:number)=>new Date(Date.now()+d*jour).toISOString();
beforeEach(()=>{m.rpc.mockReset();m.session.mockReset();m.session.mockResolvedValue({data:{session:{user:{id:'u1'}}}});});
afterEach(cleanup);
const afficher=(chemin='/reglages/abonnement')=>render(<MemoryRouter initialEntries={[chemin]}><Abonnement/></MemoryRouter>);

it.each(['fr','en'])('Accompagnement actif : accès direct aux services inclus (%s)',async(langue)=>{
 m.rpc.mockResolvedValue({data:{formule:'accompagnement',periode:'an',debut:iso(-1),fin:iso(364),achats:[],liens:{}},error:null});
 afficher('/reglages/abonnement?lang='+langue);
 expect(await screen.findByRole('heading',{name:langue==='fr'?'Mes services inclus':'My included services'})).toBeInTheDocument();
 const suffixe=langue==='en'?'?lang=en':'';
 expect(screen.getByRole('link',{name:langue==='fr'?'Mon coach':'My coach'})).toHaveAttribute('href','/coach'+suffixe);
 expect(screen.getByRole('link',{name:/30 (et|and) 90/})).toHaveAttribute('href','/acces'+suffixe);
 expect(screen.getByRole('link',{name:langue==='fr'?'Organiser mon accompagnement personnel':'Arrange my personal mentoring'})).toHaveAttribute('href','/aide?motif=suivi_abonnement'+(langue==='en'?'&lang=en':''));
});
it('un abonnement expiré ne présente pas les services comme inclus',async()=>{
 m.rpc.mockResolvedValue({data:{formule:'accompagnement',periode:'an',debut:iso(-370),fin:iso(-5),achats:[],liens:{}},error:null});
 afficher();await screen.findByText('Terminée');
 expect(screen.queryByRole('heading',{name:'Mes services inclus'})).toBeNull();
});

it('affiche la file 30 puis 90 jours et la continuité des six mois HD',async()=>{
 m.rpc.mockResolvedValue({data:{formule:'accompagnement',periode:'an',debut:iso(-1),fin:iso(364),achats:[],liens:{},parcours_planifies:[{programme_id:'FORMATION30',nom:'Formation 30 jours',debut:'2026-12-31',fin:'2027-01-29'},{programme_id:'FORMATION90',nom:'Formation 90 jours',debut:'2027-01-30',fin:'2027-04-29'}],hd_mois_programmes:6,hd_mois_actuel:1},error:null});
 afficher();
 expect(await screen.findByRole('heading',{name:'Mes prochains parcours'})).toBeInTheDocument();
 expect(screen.getByText('En attente · début prévu le 31 décembre 2026')).toBeInTheDocument();
 expect(screen.getByText('En attente · début prévu le 30 janvier 2027')).toBeInTheDocument();
 expect(screen.getByText('Habitudes & Défis : 6 mois programmés, un mois à la fois. Mois en cours : 1.')).toBeInTheDocument();
});

// Maquette « Mon abonnement » validée par Dr Justin le 04/11/2026, reliée à seneve.mon_abonnement() (seneve_063).
it('offres Chariow : nom stable par formule, durée et langue',()=>{
 expect(offreAbonnement('plus','an','fr')).toBe('ABONNEMENT_PLUS_AN_FR');
 expect(offreAbonnement('senev','mois','en')).toBe('ABONNEMENT_SENEVE_MOIS_EN');
 expect(offreAbonnement('accompagnement','an','fr')).toBe('ABONNEMENT_ACCOMP_AN_FR');
});
it('réponse du serveur abîmée : Graine par défaut, liens non https ignorés',()=>{
 expect(lireMonAbonnement({formule:'inconnue',liens:{A:'javascript:alert(1)',B:'https://chariow.com/x'},achats:[{offre_id:1}]}))
  .toEqual({formule:'graine',periode:null,debut:null,fin:null,achats:[],liens:{B:'https://chariow.com/x'}});
});
it('mois gratuit en cours : jours restants, aucun produit Chariow encore créé → « Bientôt disponible »',async()=>{
 m.rpc.mockResolvedValue({data:{formule:'graine',periode:null,debut:iso(-20),fin:iso(10),achats:[],liens:{}},error:null});
 afficher();
 expect(await screen.findByRole('heading',{level:2,name:'Graine'})).toBeInTheDocument();
 expect(screen.getByText('Encore 10 jours')).toBeInTheDocument();
 expect(screen.getAllByText('Bientôt disponible')).toHaveLength(1);
 fireEvent.click(screen.getByRole('radio',{name:/^Accompagnement/}));
 expect(screen.getByRole('link',{name:'Demander une place'})).toHaveAttribute('href','/aide?motif=accompagnement');
 expect(m.rpc).toHaveBeenCalledWith('mon_abonnement');
});
it('lien Chariow présent : le bouton suit la durée choisie',async()=>{
 m.rpc.mockResolvedValue({data:{formule:'graine',debut:iso(-1),fin:iso(29),achats:[],liens:{ABONNEMENT_PLUS_MOIS_FR:'https://chariow/plus-mois',ABONNEMENT_PLUS_AN_FR:'https://chariow/plus-an'}},error:null});
 afficher();
 expect(await screen.findByRole('link',{name:'Choisir Sénevé Plus'})).toHaveAttribute('href','https://chariow/plus-mois');
 fireEvent.click(screen.getByRole('radio',{name:/À l’année/}));
 expect(screen.getByRole('link',{name:'Choisir Sénevé Plus'})).toHaveAttribute('href','https://chariow/plus-an');
 expect(screen.getByText('Tu économises 40 $ par an')).toBeInTheDocument();
 fireEvent.click(screen.getByRole('radio',{name:/^Sénevé Pour avancer/}));
 expect(screen.queryByText(/Tu économises/)).not.toBeInTheDocument();
 expect(screen.getByText(/Sénevé coûte 1 \$ par mois ou 50 \$ par an/)).toBeInTheDocument();
});
it('Sénevé Plus à l’année bientôt fini : alerte, renouveler, achats listés',async()=>{
 m.rpc.mockResolvedValue({data:{formule:'plus',periode:'an',debut:iso(-360),fin:iso(5),achats:[{offre_id:'LIVRE_PDF_FR',produit:'Livre PDF',type_offre:'livre',le:'2026-10-16T10:00:00Z'}],liens:{ABONNEMENT_PLUS_MOIS_FR:'https://chariow/plus-mois'}},error:null});
 afficher();
 expect(await screen.findByRole('heading',{level:2,name:'Sénevé Plus'})).toBeInTheDocument();
 expect(screen.getByText('À l’année',{selector:'.ab-duree'})).toBeInTheDocument();
 expect(screen.getByText(/se termine bientôt/)).toBeInTheDocument();
 expect(screen.getAllByRole('link',{name:'Renouveler'}).map(a=>a.getAttribute('href'))).toEqual(['#formules','https://chariow/plus-mois']);
 expect(screen.getByText('Acheté le 16 octobre 2026')).toBeInTheDocument();
});
it('formule terminée : message et choix d’une formule',async()=>{
 m.rpc.mockResolvedValue({data:{formule:'senev',periode:'mois',debut:iso(-40),fin:iso(-10),achats:[],liens:{}},error:null});
 afficher();
 expect(await screen.findByText('Terminée')).toBeInTheDocument();
 expect(screen.getByText(/Tout ce que tu as vécu est gardé/)).toBeInTheDocument();
});
it('sans session : invitation à se connecter, rien n’est demandé au serveur',async()=>{
 m.session.mockResolvedValue({data:{session:null}});
 afficher('/reglages/abonnement?lang=en');
 expect(await screen.findByRole('link',{name:'Sign in'})).toHaveAttribute('href','/connexion?lang=en');
 expect(m.rpc).not.toHaveBeenCalled();
});
it('erreur réseau : réessayer recharge',async()=>{
 m.rpc.mockResolvedValueOnce({data:null,error:{message:'x'}}).mockResolvedValueOnce({data:{formule:'graine',liens:{}},error:null});
 afficher();
 fireEvent.click(await screen.findByRole('button',{name:'Réessayer'}));
 expect(await screen.findByRole('heading',{level:2,name:'Graine'})).toBeInTheDocument();
});

it('chaque formule payante présente SÉNEVÉ Finance et SÉNEVÉ Compte ; Graine les donne pour son mois (08/11/2026)',async()=>{
 const {FORMULES}=await import('@/lib/abonnements');
 const textes=(id:string)=>FORMULES.find(f=>f.id===id)!.avantages.map(a=>a[0]).join(' | ');
 expect(textes('graine')).toMatch(/SÉNEVÉ Finance pendant ce mois/);
 for(const id of ['senev','plus']){expect(textes(id)).toMatch(/SÉNEVÉ Finance : tes objectifs d’épargne, ton suivi des dettes/);expect(textes(id)).toMatch(/SÉNEVÉ Compte/);}
 expect(textes('accompagnement')).toMatch(/Tout Sénevé Plus/);
 // L'anglais suit
 expect(FORMULES.find(f=>f.id==='plus')!.avantages.map(a=>a[1]).join(' ')).toMatch(/SÉNEVÉ Finance: your savings goals/);
});

it.each(['fr','en'])('Plus mensuel : 30 jours uniquement, sans changer le Plus annuel (%s)',async(langue)=>{
 const en=langue==='en';
 m.rpc.mockResolvedValue({data:{formule:'plus',periode:'mois',debut:iso(-1),fin:iso(29),achats:[],liens:{}},error:null});
 afficher('/reglages/abonnement?lang='+langue);
 expect(await screen.findByRole('link',{name:en?'My included training':'Mes formations incluses'})).toHaveAttribute('href',en?'/acces?lang=en':'/acces');
 fireEvent.click(screen.getByRole('button',{name:en?'See all 10 benefits':'Voir les 10 avantages'}));
 expect(screen.getByText(en?'30-day training included':'Formation 30 jours incluse')).toBeInTheDocument();
 expect(screen.queryByText(en?'90-day training included':'Formation 90 jours incluse')).toBeNull();
 fireEvent.click(screen.getByRole('radio',{name:en?/Yearly benefits/:/Avantages annuels/}));
 expect(screen.getByText(en?'90-day training included':'Formation 90 jours incluse')).toBeInTheDocument();
});

it.each(['fr','en'])('Le PDF et l’audio standard sont inclus dans le comparatif annuel (%s)', async(langue)=>{
 const en=langue==='en';
 m.rpc.mockResolvedValue({data:{formule:'senev',periode:'an',debut:iso(-5),fin:iso(360),achats:[],liens:{}},error:null});
 afficher('/reglages/abonnement?lang='+langue);
 expect(await screen.findByRole('link',{name:en?'Read my PDF book':'Lire mon livre PDF'})).toHaveAttribute('href',en?'/livre/pdf?lang=en':'/livre/pdf');
 expect(screen.getByRole('link',{name:en?'Listen to my audiobook':'Écouter mon livre audio'})).toHaveAttribute('href',en?'/livre/audio?lang=en':'/livre/audio');
 const lire=(an:boolean,titre:string)=>{
  const table=screen.getByRole('table',{name:en?(an?'Compare yearly plans':'Compare monthly plans'):(an?'Comparatif des formules annuelles':'Comparatif des formules mensuelles')});
  const ligne=within(table).getAllByRole('row').find(row=>within(row).queryByRole('rowheader',{name:titre}))!;
  const cellule=within(ligne).getAllByRole('cell')[1];
  if(!cellule)throw new Error('Colonne Sénevé standard introuvable');
  return within(cellule);
 };
 const pdf=en?'PDF book':'Livre PDF', audio=en?'Audiobook':'Livre audio', non=en?'Not included':'Non inclus';
 expect(lire(false,pdf).getByLabelText(non)).toBeInTheDocument();
 expect(lire(false,audio).getByLabelText(non)).toBeInTheDocument();
 fireEvent.click(screen.getByRole('radio',{name:en?/Yearly benefits/:/Avantages annuels/}));
 expect(lire(true,pdf).getByLabelText(en?'Included':'Inclus')).toBeInTheDocument();
 expect(lire(true,audio).getByLabelText(en?'Included':'Inclus')).toBeInTheDocument();
 expect(screen.getByText(en?'Extra benefits with yearly Sénevé':'En plus avec Sénevé à l’année')).toBeInTheDocument();
 expect(screen.getByText(en?'The PDF book to read in the app':'Le livre PDF à lire dans l’application')).toBeInTheDocument();
 expect(screen.getByText(en?'The audiobook to listen to in the app':'Le livre audio à écouter dans l’application')).toBeInTheDocument();
});

it.each(['fr','en'])('affiche la date du changement de forfait avant le lien de paiement (%s)',async(langue)=>{
 const en=langue==='en';
 const suffixe=en?'EN':'FR';
 const choix=iso(59);
 m.rpc.mockResolvedValue({data:{formule:'senev',periode:'mois',debut:iso(-1),fin:iso(29),prochain_debut_achat:choix,achats:[],liens:{['ABONNEMENT_PLUS_MOIS_'+suffixe]:'https://chariow/plus'}},error:null});
 afficher('/reglages/abonnement?lang='+langue);
 const plus=await screen.findByRole('radio',{name:/^Sénevé Plus/});
 fireEvent.click(plus);
 const d=new Intl.DateTimeFormat(en?'en-GB':'fr-FR',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit',timeZoneName:'short'}).format(new Date(choix));
 expect(screen.getByText(en?'Expected start: '+d:'Début prévu le '+d)).toBeInTheDocument();
 const lien=screen.getByRole('link',{name:en?'Choose Sénevé Plus':'Choisir Sénevé Plus'});
 expect(lien).toHaveAttribute('href','https://chariow/plus');
 expect(lien).toHaveAttribute('aria-describedby','ab-debut-achat');
});
it('annonce un démarrage après validation s’il n’y a aucune période payée',async()=>{
 m.rpc.mockResolvedValue({data:{formule:'graine',prochain_debut_achat:null,liens:{ABONNEMENT_PLUS_MOIS_FR:'https://chariow/plus'}},error:null});
 afficher();
 expect(await screen.findByText('Début après validation du paiement')).toBeInTheDocument();
});

it.each(['fr','en'])('affiche la durée du mois HD et distingue les autres droits (%s)',async(langue)=>{
 m.rpc.mockResolvedValue({data:{formule:'plus',periode:'mois',debut:iso(-1),fin:iso(29),achats:[],liens:{}},error:null});
 afficher('/reglages/abonnement?lang='+langue);
 const note=langue==='en'?'Each paid month of Habits & Challenges lasts 30 days from its start, even if your subscription ends in the meantime. Your other benefits are not extended.':'Chaque mois payé d’Habitudes & Défis dure 30 jours à compter de son démarrage, même si ton abonnement se termine entre-temps. Tes autres avantages ne sont pas prolongés.';
 expect(await screen.findByText(note)).toBeInTheDocument();
 fireEvent.click(screen.getByRole('radio',{name:langue==='en'?/Yearly benefits/:/Avantages annuels/}));
 expect(screen.queryByText(note)).not.toBeInTheDocument();
});

it.each(['fr','en'])('Les cadeaux ouvrent une demande, sans activation immédiate (%s)',async(langue)=>{
 const en=langue==='en';
 m.rpc.mockResolvedValue({data:{formule:'graine',liens:{},achats:[]},error:null});
 afficher('/reglages/abonnement?lang='+langue);
 expect(await screen.findByRole('link',{name:en?'Ask about giving access':'Demander à offrir un accès'}))
  .toHaveAttribute('href','/aide?motif=offrir'+(en?'&lang=en':''));
 expect(screen.getByText(en?/No access is activated at this step/:/Aucun accès n’est activé à cette étape/)).toBeInTheDocument();
 expect(screen.queryByText(en?/receive a code and start right away/:/reçoit un code et commence aussitôt/)).toBeNull();
});

it.each(['fr','en'])('Le prix annuel couvre les 12 mois payés, pas le renouvellement (%s)',async(langue)=>{
 const en=langue==='en';
 const info=en?/What you pay covers your 12 months.*If you renew/:/Le prix payé couvre tes 12 mois.*Si tu renouvelles/;
 m.rpc.mockResolvedValue({data:{formule:'graine',liens:{},achats:[]},error:null});
 afficher('/reglages/abonnement?lang='+langue);
 await screen.findByRole('heading',{level:2,name:en?'Seed':'Graine'});
 expect(screen.queryByText(info)).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole('radio',{name:en?/Yearly benefits/:/Avantages annuels/}));
 expect(screen.getByText(info)).toBeInTheDocument();
 fireEvent.click(screen.getByRole('radio',{name:en?/^Sénevé To grow/:/^Sénevé Pour avancer/}));
 expect(screen.getByText(info)).toBeInTheDocument();
 fireEvent.click(screen.getByRole('radio',{name:en?/^Mentoring/:/^Accompagnement/}));
 expect(screen.getByText(info)).toBeInTheDocument();
 expect(screen.queryByText(en?/Price locked/:/Prix garanti/)).not.toBeInTheDocument();
});

it.each(['fr','en'])('Bilan personnalisé : raccourci réservé au forfait annuel actif (%s)',async(langue)=>{
 const en=langue==='en';
 m.rpc.mockResolvedValue({data:{formule:'plus',periode:'an',debut:iso(-3),fin:iso(340),liens:{}},error:null});
 afficher('/reglages/abonnement?lang='+langue);
 expect(await screen.findByRole('link',{name:en?'Request my yearly review':'Demander mon bilan annuel'}))
  .toHaveAttribute('href','/aide?motif=bilan_annuel'+(en?'&lang=en':''));
});
