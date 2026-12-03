/*
 * Service Worker — Mode « Traversée sous la Manche »
 * Stratégie : on pré-cache tous les fichiers à l'installation, puis on répond
 * depuis le cache immédiatement (rapide même avec un réseau très dégradé)
 * tout en mettant le cache à jour en arrière-plan quand le réseau répond
 * (« stale-while-revalidate »).
 *
 * ⚠️ Changer CACHE_VERSION à chaque modification de la liste des fichiers.
 */
const CACHE_VERSION = 'v1';
const CACHE_NAME = 'traversee-' + CACHE_VERSION;

// Chemins relatifs au dossier de sw.js → le module reste portable.
const FICHIERS = [
  './',
  './index.html',
  './traversee.css',
  './traversee.js',
  './jeu.js',
  './lang/fr.json',
  './lang/en.json',
  './data/questions.json'
];

// 1. Installation : on met tout en cache.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(FICHIERS))
      .then(() => self.skipWaiting())
  );
});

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

      const depuisReseau = fetch(requete)
        .then((reponse) => {
          if (reponse && reponse.ok) {
            cache.put(requete, reponse.clone());
          }
          return reponse;
        })
        .catch(() => null);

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
      return new Response('Contenu indisponible hors ligne.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    })
  );
});
