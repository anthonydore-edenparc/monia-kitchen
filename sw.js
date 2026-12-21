/* Kitchen by (téléphone) — 37066859408f */
const CACHE = 'kitchen-37066859408f';
const FICHIERS = ['./', './index.html', './manifest.webmanifest', './style.css', './coeur.js', './catalogue.js', './saisie.js', './app.js', './pdf.js', './pdf.worker.js', './icone.png', './grande.png', './kitchen.js', './inspiration.js', './signature.woff2', './partage-coeur.js', './partage.js', './import-coeur.js', './import.js', './tickets-coeur.js', './tickets.js', './points.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((k) => k.startsWith('kitchen-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// MONIA V0.28 : « Partager » vers Kitchen. Android envoie le lien ou les images ici ; on les range sur le téléphone
// (IndexedDB « monia-kitchen », magasin « partages »), puis on ouvre Kitchen, qui les reprend. Rien ne part ailleurs.
function base () {
  return new Promise((ok, ko) => {
    const r = indexedDB.open('monia-kitchen', 1);
    r.onupgradeneeded = () => { const d = r.result; ['originaux', 'partages'].forEach((n) => { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n); }); };
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  });
}
async function recevoirPartage (r) {
  const vers = (q) => Response.redirect(new URL('./?partage=' + q, self.registration.scope).href, 303);
  try {
    const f = await r.formData();
    const images = f.getAll('images').filter((x) => x && typeof x === 'object' && (((String(x.type || '').startsWith('image/') || x.type === 'application/pdf') && x.size <= 40e6) || (String(x.type || '').startsWith('video/') && x.size <= 200e6))).slice(0, 40);   // (V0.35) une vidéo : 200 Mo au plus
    const id = 'pa_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8).replace(/[^a-z0-9]/g, '');
    const entree = { id, le: new Date().toISOString(), titre: String(f.get('title') || '').slice(0, 500), texte: String(f.get('text') || '').slice(0, 5000), url: String(f.get('url') || '').slice(0, 2000), images };
    const d = await base();
    await new Promise((ok, ko) => { const t = d.transaction('partages', 'readwrite'); t.objectStore('partages').put(entree, id); t.oncomplete = ok; t.onerror = () => ko(t.error); });
    d.close();
    return vers(id);
  } catch (x) { return vers('erreur'); }
}
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method === 'POST' && new URL(r.url).origin === location.origin && new URL(r.url).pathname.endsWith('/partager')) { e.respondWith(recevoirPartage(r)); return; }
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r, { cache: 'no-cache' }).then((rep) => { const copie = rep.clone(); caches.open(CACHE).then((c) => c.put(r, copie)); return rep; }).catch(() => caches.match(r, { ignoreSearch: true }).then((m) => m || caches.match('./index.html'))));
});
