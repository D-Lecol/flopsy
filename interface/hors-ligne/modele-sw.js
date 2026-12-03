/*
 * Flopsy hors ligne (service worker). Ce fichier est un modèle : vite.config.ts le recopie dans dist/jeu/sw.js en
 * remplaçant __VERSION__ et __FICHIERS__ (tous les fichiers du jeu construit).
 *
 * - Installation : télécharge tout le jeu (page, code, pack de données, modèles 3D) dans un cache propre à la version,
 *   en prévenant la page de l'avancée (« progression »), puis quand c'est prêt (« prete »).
 * - Le jeu est ensuite servi depuis ce cache : il marche sans réseau et démarre plus vite.
 * - Nouvelle version : elle se télécharge à côté et attend. La page propose « Mettre à jour » ; elle envoie alors
 *   « activer », et l'ancienne version laisse la place. Rien ne change pendant une partie sans l'accord du joueur.
 * - L'API (/prof, /jeu/…, /calculs/…) n'est jamais mise en cache : elle passe toujours par le réseau.
 */
const VERSION = __VERSION__;
const FICHIERS = __FICHIERS__;
const CACHE = `flopsy-${VERSION.numero}-${VERSION.commit}-${VERSION.date}`;
const CONNUS = new Set(FICHIERS);
const EN_MEME_TEMPS = 6;

const portee = () => new URL(self.registration.scope);
const adresse = (fichier) => new URL(fichier, portee());

async function prevenir(message) {
  for (const client of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) client.postMessage(message);
}

self.addEventListener('install', (evenement) => {
  evenement.waitUntil((async () => {
    const premiere = !self.registration.active;
    const cache = await caches.open(CACHE);
    const reste = [...FICHIERS];
    let fait = 0;
    const telecharger = async () => {
      while (reste.length) {
        const fichier = reste.shift();
        // Les fichiers de assets/ changent de nom quand leur contenu change : déjà en cache, inutile de les reprendre.
        const deja = fichier.startsWith('assets/') ? await caches.match(adresse(fichier)) : undefined;
        const reponse = deja ?? (await fetch(adresse(fichier), { cache: 'no-cache' }));
        if (!reponse.ok) throw new Error(`${fichier} : ${reponse.status}`);
        await cache.put(adresse(fichier), reponse);
        fait += 1;
        await prevenir({ type: 'progression', fait, total: FICHIERS.length, version: VERSION, premiere });
      }
    };
    try {
      await Promise.all(Array.from({ length: EN_MEME_TEMPS }, telecharger));
    } catch (erreur) {
      await caches.delete(CACHE);
      await prevenir({ type: 'echec', version: VERSION, premiere });
      throw erreur;
    }
    // Première visite : rien à remplacer, cette version prend la main tout de suite.
    if (premiere) await self.skipWaiting();
    await prevenir({ type: 'prete', version: VERSION, premiere });
  })());
});

self.addEventListener('activate', (evenement) => {
  evenement.waitUntil((async () => {
    for (const nom of await caches.keys()) if (nom.startsWith('flopsy-') && nom !== CACHE) await caches.delete(nom);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (evenement) => {
  if (evenement.data === 'activer') self.skipWaiting();
  // Une page qui s'ouvre alors qu'une nouvelle version attend déjà demande laquelle.
  if (evenement.data === 'version') evenement.source?.postMessage({ type: 'prete', version: VERSION, premiere: false });
});

self.addEventListener('fetch', (evenement) => {
  const requete = evenement.request;
  if (requete.method !== 'GET') return;
  const url = new URL(requete.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(portee().pathname)) return;
  const chemin = decodeURIComponent(url.pathname.slice(portee().pathname.length));
  const fichier = requete.mode === 'navigate' ? (chemin === '' || chemin === 'index.html' ? 'index.html' : null) : chemin;
  if (!fichier || !CONNUS.has(fichier)) return;
  evenement.respondWith((async () => (await (await caches.open(CACHE)).match(adresse(fichier))) ?? fetch(requete))());
});
