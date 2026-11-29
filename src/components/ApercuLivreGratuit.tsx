import {Link} from 'react-router-dom';
import {IconeBibliotheque as I} from './IconeBibliotheque';

type Bloc={titre?:string;texte:string};
type Rubrique={titre:string;blocs:Bloc[]};

const APERCUS:Record<'fr'|'en',Rubrique[]>={
 fr:[
  {titre:"Introduction — Le problème que ce livre veut résoudre",blocs:[
   {texte:"Il y a une crise silencieuse dans nos églises."},
   {texte:"Des milliers de croyants sincères, fidèles au culte, connaissant les révélations du Message — et qui vivent pourtant dans la stagnation, la dette, l'échec répété. Ils prient. Ils jeûnent. Et ils se demandent en secret : pourquoi Dieu ne bouge-t-Il pas pour moi ?"},
   {texte:"Ce livre répond à cette question. Et la réponse n'est pas que Dieu ne veut pas nous bénir. La réponse, c'est que trop souvent, nous avons cherché des prières là où Dieu nous appelait aussi à vivre selon Ses principes."},
   {texte:"Car le Message ne concerne pas seulement ton dimanche matin. Il touche ta cuisine, ton portefeuille, ton patron, ta facture — ou il ne touche rien du tout."},
   {titre:"Ce que tu trouveras dans ce livre",texte:"Sept clés bibliques et prophétiques pour prospérer sans trahir ta foi. Pour chaque clé : un enseignement fondé sur la Parole ; des histoires vraies et des témoignages concrets ; des tableaux pratiques ; une auto-évaluation honnête ; une prière et un engagement écrit ; et, pour finir, un moment de contemplation — « Regarde le Roi ». Parce que le but de ce livre n'est pas que tu retiennes des principes. C'est que tu tombes amoureux du Roi."},
   {titre:"Comment utiliser ce livre",texte:"Ne le lis pas en une nuit. Lis un chapitre. Arrête-toi. Réponds aux questions. Signe l'engagement. Applique — puis, seulement alors, passe au chapitre suivant."},
   {texte:"Ce livre ne te promet pas la richesse en trente jours. Il te promet quelque chose de plus précieux : une vie qui mérite la confiance de Dieu."},
  ]},
  {titre:"Préface",blocs:[
   {texte:"Bien-aimé lecteur,"},
   {texte:"Ce livre est né d'une conviction profonde — et d'une douleur personnelle."},
   {texte:"La conviction : les principes du Royaume de Dieu fonctionnent. Dans les finances, dans le travail, dans les relations, dans les décisions. Ce ne sont pas des théories — ce sont des lois spirituelles aussi réelles que les lois de la physique."},
   {texte:"La douleur : j'ai dû les apprendre à un prix élevé. Il y a eu dans ma vie une crise qui m'a brisé — et qui m'a transformé. Je ne t'en dis pas plus ici : tu la vivras avec moi dès le premier chapitre. Mais si j'ai choisi de publier cette douleur au lieu de l'enterrer, c'est parce que j'ai compris une chose : Dieu ne m'a pas relevé seulement pour moi. Il m'a relevé pour que ma chute serve d'escalier à d'autres. C'est cette transformation que je veux te transmettre — pour que toi, tu n'aies pas à payer le prix que j'ai payé."},
   {texte:"Ce livre n'est pas un guide de motivation moderne. Ce n'est pas une formule de prospérité rapide. C'est l'enseignement de la Parole de Dieu, confirmé par le Message prophétique de William Marrion Branham, appliqué aux réalités concrètes de la vie quotidienne."},
   {texte:"Les croyants de toutes les nations — de Kinshasa à Lagos, de São Paulo à Manille, de Paris à Montréal — méritent une vérité qui touche leur quotidien. Pas seulement leur dimanche. Ce livre parle de ta dîme, de ton travail, de ta gestion de l'argent, de ta compassion pour les pauvres, de ta manière de prendre des décisions. Il parle de tout ce que tu fais entre deux cultes."},
   {texte:"Lis-le lentement. Réponds honnêtement aux auto-évaluations. Signe chaque engagement. Et laisse le Saint-Esprit faire le travail que ce livre ne peut que commencer."},
   {texte:"Dans l'amour de la Vérité, Docteur Justin Tshims"},
  ]},
  {titre:"Prologue — L'homme qui mendiait des miracles",blocs:[
   {texte:"Il est arrivé après la fermeture du cabinet."},
   {texte:"J'éteignais les lumières quand on a frappé. Un homme d'une quarantaine d'années, la chemise soignée mais fatiguée — comme lui. Il s'est excusé pour l'heure, s'est assis au bord de la chaise, et il a dit la phrase que j'ai entendue des centaines de fois : « Docteur Justin, priez pour moi. Il me faut un miracle financier. »"},
   {texte:"Je l'ai écouté. Les dettes. Le loyer en retard. Les projets bloqués. Les promesses non tenues. Sept ans, m'a-t-il dit, qu'il courait les veillées de prière, les jeûnes de percée, les campagnes de délivrance. Sept ans qu'il mendiait son miracle."},
   {texte:"Alors je lui ai posé quelques questions. Doucement. « Ta dîme, frère ? » Il a baissé les yeux. « Quand je peux, docteur. Avec toutes mes charges… » « Ton travail ? » Il a haussé les épaules. « Je refuse les petits postes. J'attends ce que Dieu a de grand pour moi. » « Tes comptes ? Tu sais où va ton argent chaque mois ? » Un silence. Puis : « Docteur, je suis venu pour une prière, pas pour un audit. »"},
   {texte:"Je l'ai regardé longtemps. Et dans son visage, j'ai vu des centaines d'autres visages — des frères sincères, des sœurs ferventes, des croyants qui aiment Dieu de tout leur cœur et qui mendient depuis des années des miracles que leurs propres mains repoussent chaque jour."},
   {texte:"Et je me suis vu, moi. Car j'ai été cet homme. Assis dans un bureau plein de dettes, suppliant le Ciel d'effacer les conséquences de principes que je piétinais. Tu liras mon histoire au premier chapitre."},
   {texte:"Ce soir-là, j'ai prié avec lui — bien sûr que j'ai prié. Mais en refermant la porte derrière lui, j'ai su qu'une prière ne suffirait pas. Il ne lui manquait pas un miracle. Il lui manquait un Roi."},
   {texte:"Ce livre est né ce soir-là. Pas de sa visite — de la vérité qu'elle a mise en pleine lumière : trop souvent, nous avons appris aux croyants à demander, sans leur apprendre à régner. Ce soir-là, j'ai décidé d'écrire la réponse que je n'ai pas eu le temps de lui donner en entier — et que je te donne maintenant, à toi."},
   {texte:"Sept clés t'attendent dans ces pages. Aucune n'est magique. Toutes sont royales. Et si tu les tournes, une par une, tu découvriras ce que cet homme cherchait sans le savoir :"},
   {texte:"On ne mendie pas auprès d'un Père. On ne supplie pas un Roi qu'on refuse de servir. On Le cherche — et tout le reste est donné par-dessus."},
  ]},
  {titre:"Note de l'auteur",blocs:[
   {texte:"Les histoires racontées dans ce livre sont vraies. Certaines sont les miennes, et je les livre telles quelles. Pour les autres, j'ai changé les prénoms et, dans quelques cas, rassemblé en un seul personnage les traits de plusieurs personnes réelles que j'ai accompagnées — afin de protéger chacun tout en préservant la vérité de ce que Dieu a fait. Rien n'a été inventé pour embellir : tout a été vécu, ici ou là, par des croyants comme toi."},
   {texte:"Dr. Justin Tshims"},
  ]},
 ],
 en:[
  {titre:"Introduction — The problem this book seeks to solve",blocs:[
   {texte:"There is a silent crisis in our churches."},
   {texte:"Thousands of sincere believers — faithful in worship, familiar with the revelations of the Message — and yet living in stagnation, in debt, in repeated failure. They pray. They fast. And in secret they wonder: why does God not move for me?"},
   {texte:"This book answers that question. And the answer is not that God does not want to bless us. The answer is that too often we have sought prayers where God was also calling us to live by His principles."},
   {texte:"For the Message does not concern only your Sunday morning. It touches your kitchen, your wallet, your boss, your bill — or it touches nothing at all."},
   {titre:"What you will find in this book",texte:"Seven biblical and prophetic keys to prosper without betraying your faith. For each key: a teaching grounded in the Word; true stories and concrete testimonies; practical tables; an honest self-assessment; a prayer and a written commitment; and, to close, a moment of contemplation — “Behold the King.” Because the goal of this book is not for you to memorize principles. It is for you to fall in love with the King."},
   {titre:"How to use this book",texte:"Do not read it in one night. Read one chapter. Stop. Answer the questions. Sign each commitment. Apply it — and only then move on to the next chapter."},
   {texte:"This book does not promise you wealth in thirty days. It promises you something more precious: a life worthy of God’s trust."},
  ]},
  {titre:"Preface",blocs:[
   {texte:"Beloved reader,"},
   {texte:"This book was born of a deep conviction — and of a personal pain."},
   {texte:"The conviction: the principles of the Kingdom of God work. In finances, in work, in relationships, in decisions. These are not theories — they are spiritual laws as real as the laws of physics."},
   {texte:"The pain: I had to learn them at a high price. There was in my life a crisis that broke me — and that transformed me. I will say no more here: you will live it with me from the very first chapter. But if I have chosen to publish this pain rather than bury it, it is because I came to understand one thing: God did not raise me up for myself alone. He raised me up so that my fall might become a staircase for others. It is this transformation I want to pass on to you — so that you will not have to pay the price I paid."},
   {texte:"This book is not a modern motivational guide. It is not a formula for quick prosperity. It is the teaching of the Word of God, confirmed by the prophetic Message of William Marrion Branham, applied to the concrete realities of everyday life."},
   {texte:"Believers of every nation — from Kinshasa to Lagos, from São Paulo to Manila, from Paris to Montreal — deserve a truth that touches their daily lives. Not only their Sundays. This book speaks of your tithe, your work, your handling of money, your compassion for the poor, your way of making decisions. It speaks of everything you do between one service and the next."},
   {texte:"Read it slowly. Answer the self-assessments honestly. Sign each commitment. And let the Holy Spirit do the work that this book can only begin."},
   {texte:"In the love of the Truth, Dr. Justin Tshims"},
  ]},
  {titre:"Prologue — The Man Who Begged for Miracles",blocs:[
   {texte:"He came after the clinic had closed."},
   {texte:"I was turning off the lights when there was a knock. A man of about forty, his shirt neat but weary — like him. He apologized for the hour, sat on the edge of the chair, and said the sentence I have heard hundreds of times: “Doctor, pray for me. I need a financial miracle.”"},
   {texte:"I listened to him. The debts. The overdue rent. The stalled projects. The broken promises. Seven years, he told me, of running from one prayer vigil to the next, from breakthrough fast to breakthrough fast, from deliverance campaign to deliverance campaign. Seven years of begging for his miracle."},
   {texte:"So I asked him a few questions. Gently. “Your tithe, brother?” He lowered his eyes. “When I can, Doctor. With all my burdens…” “Your work?” He shrugged. “I turn down the small jobs. I’m waiting for what God has that is great for me.” “Your accounts? Do you know where your money goes each month?” A silence. Then: “Doctor, I came for a prayer, not for a financial audit.”"},
   {texte:"I looked at him a long while. And in his face I saw hundreds of other faces — sincere brothers, fervent sisters, believers who love God with all their heart and who have for years been begging for miracles that their own hands push away each day."},
   {texte:"And I saw myself. For I was that man. Seated in an office full of debts, begging Heaven to erase the consequences of principles I was trampling. You will read my story in the first chapter."},
   {texte:"That evening I prayed with him — of course I prayed. But as I closed the door behind him, I knew that a prayer would not be enough. He was not lacking a miracle. He was lacking a King."},
   {texte:"This book was born that evening. Not from his visit — from the truth it brought into full light: too often, we have taught believers to ask, without teaching them to reign. That night, I resolved to write the answer I did not have time to give him in full — and that I now give to you."},
   {texte:"Seven keys await you in these pages. None is magic. All are royal. And if you turn them, one by one, you will discover what that man was seeking without knowing it:"},
   {texte:"You do not beg from a Father. You do not plead with a King you refuse to serve. You seek Him — and everything else is given on top."},
  ]},
  {titre:"Author’s Note",blocs:[
   {texte:"The stories told in this book are true. Some are my own, and I give them to you just as they are. For the others, I have changed the names and, in a few cases, gathered into a single character the traits of several real people I have walked alongside — so as to protect each one while preserving the truth of what God did. Nothing has been invented to embellish: everything was lived, here or there, by believers like you."},
   {texte:"Dr. Justin Tshims"},
  ]},
 ],
};

export function ApercuLivreGratuit({en}:{en:boolean}){
 const lang=en?'en':'fr',rubriques=APERCUS[lang];
 const l=(fr:string,english:string)=>en?english:fr;
 const achat=en?'/offres?lang=en':'/offres';
 return <section className="bl-card lf-reserve lf-apercu" aria-label={l('Extrait gratuit du livre','Free book preview')}>
  <div className="lf-titre"><I nom="menu_book" taille={24}/><h2>{l('Extrait gratuit','Free preview')}</h2></div>
  <p>{l('Tu es connecté : découvre ces rubriques et le premier verset du chapitre 1. Pour lire la suite, choisis une offre du livre.','You’re signed in: preview these sections and the first verse of Chapter 1. Choose a book offer to continue reading.')}</p>
  <div className="lf-apercu-rubriques">{rubriques.map((r,i)=><section className="lf-apercu-rubrique" key={r.titre}>
   <h3>{r.titre}</h3>
   {r.blocs.map((b,j)=><div key={j}>{b.titre&&<h4>{b.titre}</h4>}<p>{b.texte}</p></div>)}
  </section>)}</div>
  <section className="lf-apercu-verset">
   <h3>{en?'Chapter 1 — Seek First the Kingdom of God':'Chapitre 1 — Chercher premièrement le Royaume de Dieu'}</h3>
   <blockquote>{en?'“But seek ye first the kingdom of God, and his righteousness; and all these things shall be added unto you.”':'« Cherchez premièrement le Royaume de Dieu et Sa justice, et toutes ces choses vous seront données par-dessus. »'}</blockquote>
   <p>{en?'Matthew 6:33':'Matthieu 6:33'}</p>
  </section>
  <div className="lf-actions"><Link className="bl-principal" to={achat}>{l('Continuer avec le livre complet','Continue with the full book')}<I nom="east" taille={20}/></Link></div>
 </section>;
}
