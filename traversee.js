/*
 * Module « Traversée sous la Manche »
 * Intégration dans un autre projet :
 *   <link rel="stylesheet" href="traversee.css">
 *   <div id="traversee-banniere" class="traversee-banniere" role="status" aria-live="polite" hidden></div>
 *   <script src="traversee.js"></script>
 *   <script>Traversee.init({ swPath: 'sw.js' });</script>
 */
(function () {
  'use strict';

  // Textes provisoires — seront remplacés par lang/fr.json et lang/en.json.
  const MESSAGES = {
    horsLigne: '📴 Réseau coupé. Pas d\'inquiétude : l\'application continue de fonctionner hors ligne.',
    enLigne: '📶 Réseau rétabli. Tout fonctionne normalement.'
  };

  const DUREE_MESSAGE_RETOUR = 4000; // ms avant de masquer « Réseau rétabli »

  let banniere = null;
  let minuterie = null;

  function afficherBanniere(texte, etat) {
    if (!banniere) return;
    clearTimeout(minuterie);
    banniere.textContent = texte;
    banniere.dataset.etat = etat; // "hors-ligne" | "en-ligne" (sert au style)
    banniere.hidden = false;
  }

  function masquerBanniere() {
    if (banniere) banniere.hidden = true;
  }

  function surHorsLigne() {
    document.documentElement.classList.add('traversee-hors-ligne');
    afficherBanniere(MESSAGES.horsLigne, 'hors-ligne'); // reste visible tant que c'est coupé
  }

  function surEnLigne() {
    document.documentElement.classList.remove('traversee-hors-ligne');
    afficherBanniere(MESSAGES.enLigne, 'en-ligne');
    minuterie = setTimeout(masquerBanniere, DUREE_MESSAGE_RETOUR);
  }

  function enregistrerServiceWorker(chemin) {
    if (!('serviceWorker' in navigator)) {
      console.warn('[Traversée] Service Worker non supporté : pas de mode hors ligne.');
      return;
    }
    window.addEventListener('load', () => {
      navigator.serviceWorker.register(chemin)
        .then((reg) => console.info('[Traversée] Service Worker actif, portée :', reg.scope))
        .catch((err) => console.error('[Traversée] Échec du Service Worker :', err));
    });
  }

  function init(options) {
    const config = Object.assign({ swPath: 'sw.js', banniereId: 'traversee-banniere' }, options);

    banniere = document.getElementById(config.banniereId);
    if (!banniere) {
      // Si le projet hôte n'a pas prévu la bannière, on la crée.
      banniere = document.createElement('div');
      banniere.id = config.banniereId;
      banniere.className = 'traversee-banniere';
      banniere.setAttribute('role', 'status');
      banniere.setAttribute('aria-live', 'polite');
      banniere.hidden = true;
      document.body.prepend(banniere);
    }

    window.addEventListener('offline', surHorsLigne);
    window.addEventListener('online', surEnLigne);

    // Page ouverte alors que le réseau est déjà coupé.
    if (!navigator.onLine) surHorsLigne();

    enregistrerServiceWorker(config.swPath);
  }

  window.Traversee = { init };
})();
