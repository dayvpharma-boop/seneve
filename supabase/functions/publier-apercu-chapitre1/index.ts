// Publication ponctuelle terminée le 29/11/2026 : les deux pistes complètes
// audio/{fr,en}/05.mp3 ont été copiées de « livres » vers « livres-apercus ».
// Fonction désactivée après copie ; aucun accès au coffre privé n’est exposé.
Deno.serve(() => new Response("Publication terminée", { status: 410 }));
