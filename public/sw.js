self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',ev=>ev.waitUntil(self.clients.claim()));
// Nessuna cache di chat, allegati o chiamate alle API.
self.addEventListener('fetch',ev=>{
  if(ev.request.mode==='navigate')ev.respondWith(fetch(ev.request).catch(()=>new Response('<meta charset="utf-8"><h1>LamaDesk</h1><p>Apri Avvia.cmd sul computer, poi ricarica questa pagina.</p><a href="/">Riprova</a>',{headers:{'Content-Type':'text/html'}})))
});
