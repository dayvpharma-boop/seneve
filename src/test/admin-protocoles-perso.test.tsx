import {cleanup,render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {bilan,calculLigne,heuresParDefaut,joursFr,ordonnancePerso,protocoleVierge,type ProduitPerso} from '@/protocoles/perso-calcul';
// Contenu FICTIF : les vrais protocoles ne sont jamais dans ce dépôt public.
const CONTENU={sections:[{title:'Cadre et règles de composition',intro:[],subs:[]},{title:'Estomac',intro:[{t:'p',text:'Introduction fictive'}],subs:[{title:'Profil A. Profil fictif',blocks:[{t:'p',text:'Signes : fictifs'}]}]},{title:'Tableau récapitulatif',intro:[],subs:[]}],catalogue:[{n:1,name:'Produit fictif',use:'essai',dose:'2 caps x2/j'}],catRules:[],durIntro:'',durations:[],qty:[],qtyIntro:'',qtyNote:''};
const PRODUIT={id:'p1',nom:'Gélule fictive',modifie_le:'2027-01-02T10:00:00Z',forme:'gelules',parBoite:60,parPrise:2,prisesParJour:2,heures:['07:00','19:00'],jours:[0,1,2,3,4,5,6],moment:'avant le repas'};
const m=vi.hoisted(()=>({appels:[] as {nom:string;args:Record<string,unknown>}[]}));
vi.mock('@/lib/supabase',()=>({supabase:{rpc:async(nom:string,args:Record<string,unknown>={})=>{m.appels.push({nom,args});
  if(nom==='staff_me')return{data:{admin:true,roles:['administrateur']},error:null};
  if(nom==='staff_gw_contenu')return{data:CONTENU,error:null};
  if(nom==='staff_gw_perso')return{data:{produits:[PRODUIT],protocoles:[]},error:null};
  if(nom==='staff_gw_protocole_perso_enregistrer')return{data:{...(args.p_donnees as object),id:'pr1',nom:args.p_nom,modifie_le:'2027-01-02T11:00:00Z'},error:null};
  return{data:null,error:null};},
 auth:{getSession:async()=>({data:{session:{user:{id:'FICTIF'}}},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe:()=>{}}}})}}}));
import {ProtocolesAdministrateur} from '@/routes/admin-protocoles';
beforeEach(()=>{m.appels=[];});afterEach(()=>{cleanup();window.location.hash='';});

const p=PRODUIT as ProduitPerso;
it('calcule doses, heures, jours et boîtes d’un produit',()=>{
 const c=calculLigne({produitId:'p1'},p,14);
 expect(c).toMatchObject({parJour:4,joursPrise:14,unites:56,boites:1,dureeBoite:15,dose:'2 gélules, 2 fois par jour',quand:'7 h, 19 h · tous les jours · avant le repas'});
 // 3 jours par semaine sur 30 jours : 13 jours de prise
 const c2=calculLigne({produitId:'p1',jours:[0,2,4],prisesParJour:1},p,30);
 expect(c2.joursPrise).toBe(13);expect(c2.unites).toBe(26);expect(c2.quand).toContain('lun, mer, ven');
 expect(heuresParDefaut(3)).toEqual(['07:00','13:00','19:00']);
 expect(joursFr([0,1,2,3,4])).toBe('du lundi au vendredi');
});
it('additionne les étapes et multiplie par le nombre de cures',()=>{
 const pr=protocoleVierge();expect(pr.etapes.map(e=>e.titre)).toEqual(['Détox','Attaque','Consolidation','Entretien']);
 pr.cures=2;const [e1,e2,e3]=pr.etapes;e1!.lignes.push({produitId:'p1'});e2!.lignes.push({produitId:'p1',prisesParJour:3});e3!.lignes.push({produitId:'absent',nom:'Ancien'});
 const b=bilan(pr,[p]);
 // (56 + 180) x 2 = 472 gélules = 8 boîtes de 60
 expect(b.produits).toEqual([expect.objectContaining({nom:'Gélule fictive',unites:472,boites:8})]);
 expect(b.dureeTotale).toBe(208);expect(b.manquants).toEqual(['Ancien']);
 const rx=ordonnancePerso(pr,[p]);
 expect(rx.perso).toBe(true);expect(rx.steps.map(s=>s.name)).toEqual(['Détox','Attaque']);
 expect(rx.boites[0]).toMatchObject({p:'Gélule fictive',n:8});expect(rx.total).toContain('2 cures');
});
it('le protocole vierge a ses étapes titrées et calcule les boîtes du produit choisi',async()=>{
 window.location.hash='#mon-protocole/nouveau';
 render(<MemoryRouter><ProtocolesAdministrateur/></MemoryRouter>);
 const hote=await screen.findByTestId('protocoles');
 await waitFor(()=>expect(hote.shadowRoot?.querySelectorAll('.pe-etape').length).toBe(4));
 const ombre=hote.shadowRoot!;
 expect([...ombre.querySelectorAll<HTMLInputElement>('.pe-titre')].map(i=>i.value)).toEqual(['Détox','Attaque','Consolidation','Entretien']);
 const choix=ombre.querySelector<HTMLSelectElement>('#pe-c0')!;choix.value='p1';choix.dispatchEvent(new Event('change',{bubbles:true}));
 await waitFor(()=>expect(ombre.querySelector('.pe-ligne .pe-dose')?.textContent).toBe('2 gélules, 2 fois par jour'));
 expect(ombre.querySelector('.pe-ligne .pe-bx')?.textContent).toBe('1 boîte pour l’étape');
 expect(ombre.querySelector('#pe-bilan')?.textContent).toContain('Gélule fictive');
 const nom=ombre.querySelector<HTMLInputElement>('#pe-nom')!;nom.value='Ulcère fictif';nom.dispatchEvent(new Event('input',{bubbles:true}));
 ombre.querySelector<HTMLButtonElement>('#pe-save')!.click();
 await waitFor(()=>expect(m.appels.some(a=>a.nom==='staff_gw_protocole_perso_enregistrer')).toBe(true));
 const envoi=m.appels.find(a=>a.nom==='staff_gw_protocole_perso_enregistrer')!.args;
 expect(envoi.p_nom).toBe('Ulcère fictif');expect(envoi.p_protocole_id).toBeNull();
 expect(JSON.stringify(envoi.p_donnees)).not.toContain('_ouvert');
 expect((envoi.p_donnees as {etapes:{lignes:unknown[]}[]}).etapes[0]?.lignes).toHaveLength(1);
});
it('l’accueil montre le protocole vierge à côté des protocoles Green World',async()=>{
 render(<MemoryRouter><ProtocolesAdministrateur/></MemoryRouter>);
 const hote=await screen.findByTestId('protocoles');
 await waitFor(()=>expect(hote.shadowRoot?.querySelectorAll('.tile').length).toBeGreaterThan(0));
 const t=hote.shadowRoot!.textContent||'';
 expect(t).toContain('Nouveau protocole vierge');expect(t).toContain('Mes produits');expect(t).toContain('Green World : les 1 problèmes');
 expect(hote.shadowRoot!.querySelector('.lbl')?.textContent).toBe('Cabinet Bethesda');
});
