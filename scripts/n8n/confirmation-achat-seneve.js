// Confirmation de commande et orientation vers l’application, 03/12/2026.
const webhook=$('Webhook').first().json;
const offre=$('Rechercher offre Chariow').first().json;
const email=String(webhook.body?.customer?.email??'').trim();
if(!email||(!offre?.offre_id&&!offre?.programme_id))return [];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const prenom=esc(String(webhook.body?.customer?.first_name??'').trim());
const produit=esc(webhook.body?.product?.name??offre.produit??'');
const en=String(offre.langue??'').trim().toLowerCase()==='en';
const langue=en?'en':'fr';
const id=String(offre.offre_id??'');
const base='https://dayvpharma-boop.github.io/seneve/';
const livre=/^LIVRE_(AUDIO|PDF)_/.test(id);
const cible=livre?'livre/'+(id.includes('_AUDIO_')?'audio':'pdf'):'acces';
const lien=base+cible+'?lang='+langue;
const connexion=base+'connexion?lang='+langue;
const sujet=en?'Your SÉNEVÉ order: access your purchase':'Votre commande SÉNEVÉ : accéder à votre achat';
const html='<p>'+(en?'Hello':'Bonjour')+(prenom?' '+prenom:'')+',</p><p>'+(en?'Thank you for your order: ':'Merci pour votre commande : ')+'<strong>'+produit+'</strong>.</p><p><a href="'+lien+'" style="display:inline-block;background:#151b36;color:#fff;padding:14px 20px;border-radius:8px;text-decoration:none">'+(en?'Open my purchase':'Ouvrir mon achat')+'</a></p><p>'+(en?'Use the same email address to sign in: ':'Connectez-vous avec la même adresse e-mail : ')+'<strong>'+esc(email)+'</strong>.</p><p>'+(en?'Already have an account? Sign in. Otherwise, create your account and confirm your email address.':'Vous avez déjà un compte ? Connectez-vous. Sinon, créez votre compte puis confirmez votre adresse e-mail.')+' <a href="'+connexion+'">'+(en?'Sign in or create an account':'Connexion ou création de compte')+'</a></p><p>'+(en?'Your access and any programme start date appear in the application. If the page was already open, reload it. If access remains pending, contact the SÉNEVÉ team before paying again.':'Vos accès et la date de début éventuelle du programme sont indiqués dans l’application. Si la page était déjà ouverte, rechargez-la. Si l’accès reste en attente, contactez l’équipe SÉNEVÉ avant de payer une seconde fois.')+'</p><p>Dr Justin Tshims · SÉNEVÉ</p>';
return [{json:{destinataire:email,sujet,html:'<!doctype html><html><body style="font:16px/1.6 Arial,sans-serif;background:#fcfaf5;color:#151b36;padding:24px;max-width:600px;margin:auto"><h1 style="font-size:22px">SÉNEVÉ</h1>'+html+'</body></html>'}}];