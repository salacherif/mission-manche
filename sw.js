/*
 * Service Worker — Mode « Traversée sous la Manche »
 * Stratégie : on pré-cache tous les fichiers à l'installation, puis on répond
 * depuis le cache immédiatement (rapide même avec un réseau très dégradé)
 * tout en mettant le cache à jour en arrière-plan quand le réseau répond
 * (« stale-while-revalidate »).
 *
 * ⚠️ Changer CACHE_VERSION à chaque modification de la liste des fichiers.
 */
const CACHE_VERSION = 'v21';
const CACHE_NAME = 'traversee-' + CACHE_VERSION;

// Chemins relatifs au dossier de sw.js → le module reste portable.
const FICHIERS = [
  './',
  './index.html',
  './favicon.svg',
  './traversee.css',
  './polices/plus-jakarta-sans.woff2',
  './traversee.js',
  './jeu.js',
  './jeux/quiz.js',
  './jeux/memory.js',
  './jeux/voyageur.js',
  './jeux/puzzle.js',
  './jeux/bilingue.js',
  './lang/fr.json',
  './lang/en.json',
  './data/questions.json',
  './data/jeux.json'
];

// 1. Installation : on met tout en cache.
// Fichier par fichier : réseau si possible, sinon copie d'un ancien cache.
// Ainsi une (ré)installation hors ligne — ex. « Update on reload » dans
// DevTools — ne produit pas d'erreur « Failed to fetch ».
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(FICHIERS.map((url) => mettreEnCache(cache, url))))
      .then(() => self.skipWaiting())
  );
});

async function mettreEnCache(cache, url) {
  if (self.navigator.onLine) {
    try {
      const reponse = await fetch(url, { cache: 'reload' });
      if (reponse.ok) return cache.put(url, reponse);
    } catch (e) { /* réseau coupé ou dégradé : on essaie l'ancien cache */ }
  }
  const ancienne = await caches.match(url);
  if (ancienne) return cache.put(url, ancienne);
  // Seul cas d'échec : tout premier chargement sans réseau (rien à mettre en cache).
  throw new Error('[Traversée] Impossible de mettre en cache ' + url);
}

// 2. Activation : on supprime les anciens caches de ce module uniquement.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((noms) => Promise.all(
        noms
          .filter((nom) => nom.startsWith('traversee-') && nom !== CACHE_NAME)
          .map((nom) => caches.delete(nom))
      ))
      .then(() => self.clients.claim())
  );
});

// 3. Requêtes : cache d'abord, mise à jour en arrière-plan.
self.addEventListener('fetch', (event) => {
  const requete = event.request;

  // On ne gère que les GET du même site (pas les API externes, pas les POST).
  if (requete.method !== 'GET' || new URL(requete.url).origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      // ignoreSearch : « index.html?x=1 » retrouve « index.html »
      const enCache = await cache.match(requete, { ignoreSearch: true });

      // Hors ligne : on ne tente même pas le réseau (pas d'erreur en console).
      const depuisReseau = !self.navigator.onLine ? Promise.resolve(null) : fetch(requete)
        .then((reponse) => {
          if (reponse && reponse.ok) {
            // .catch : quota plein, etc. — la mise à jour est facultative
            cache.put(requete, reponse.clone()).catch(() => {});
          }
          return reponse;
        })
        .catch(() => null); // réseau coupé en cours de route : on garde le cache

      if (enCache) {
        event.waitUntil(depuisReseau); // mise à jour silencieuse
        return enCache;
      }

      const reponse = await depuisReseau;
      if (reponse) return reponse;

      // Hors ligne et pas en cache : pour une page, on renvoie l'accueil.
      if (requete.mode === 'navigate') {
        const accueil = await cache.match('./index.html');
        if (accueil) return accueil;
      }
      // Le Service Worker n'a pas accès aux fichiers de langue : message bilingue.
      return new Response('Contenu indisponible hors ligne. / Content unavailable offline.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    })
  );
});
