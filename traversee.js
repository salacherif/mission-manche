/*
 * Module « Traversée sous la Manche »
 *
 * Intégration dans un autre projet :
 *   <link rel="stylesheet" href="traversee.css">
 *   <button id="traversee-demarrer" class="traversee-bouton" type="button">🚆 Mode Traversée</button>
 *   <script src="traversee.js"></script>
 *   <script>Traversee.init({ swPath: 'sw.js', dureeMs: 3 * 60 * 1000 });</script>
 *
 * La bannière réseau et la barre de progression sont créées automatiquement.
 *
 * Événements émis sur `document` (CustomEvent, infos dans event.detail) :
 *   traversee:debut        { duree, reprise }
 *   traversee:etape        { id, index, texte, progression, rattrapage }
 *   traversee:progression  { progression, restantMs }
 *   traversee:fin          {}
 *   traversee:arret        { progression }
 *
 * Exemple (étape suivante) :
 *   document.addEventListener('traversee:etape', (e) => {
 *     if (e.detail.id === 'entree-tunnel') { ... }
 *   });
 *
 * Démo : ajouter ?duree=60 à l'URL pour une traversée de 60 secondes.
 */
(function () {
  'use strict';

  // Textes provisoires — seront remplacés par lang/fr.json et lang/en.json.
  const MESSAGES = {
    horsLigne: '📴 Réseau coupé. Pas d\'inquiétude : l\'application continue de fonctionner hors ligne.',
    enLigne: '📶 Réseau rétabli. Tout fonctionne normalement.',
    demarrer: '🚆 Mode Traversée',
    enCours: '🚆 Traversée en cours…',
    arreter: '⏹ Arrêter la traversée',
    fermer: '✔ Fermer',
    gareDepart: 'Folkestone',
    gareArrivee: 'Calais',
    progressionLabel: 'Progression du train entre Folkestone et Calais',
    arriveeDans: (min, sec) => min > 0 ? `Arrivée dans ${min} min ${String(sec).padStart(2, '0')} s` : `Arrivée dans ${sec} s`,
    arrive: 'Vous êtes arrivés !'
  };

  // Étapes du trajet. `debut` = position du train en % (0 = Folkestone, 100 = Calais).
  // Les ids serviront à brancher les événements (tunnel, remous, langue, jeu…).
  const ETAPES_PAR_DEFAUT = [
    { id: 'embarquement',   debut: 0,   texte: '🚏 Embarquement à Folkestone' },
    { id: 'controle-uk',    debut: 5,   texte: '🛂 Contrôle britannique' },
    { id: 'entree-tunnel',  debut: 15,  texte: '🚇 Entrée dans le tunnel sous la Manche' },
    { id: 'remous',         debut: 35,  texte: '〰️ Zone de remous' },
    { id: 'pause-famille',  debut: 50,  texte: '🎲 Pause en famille' },
    { id: 'sortie-tunnel',  debut: 85,  texte: '🌤️ Sortie du tunnel' },
    { id: 'cote-francais',  debut: 90,  texte: '🥖 Retour côté français' },
    { id: 'arrivee',        debut: 100, texte: '🏁 Arrivée à Calais' }
  ];

  const CLE_STOCKAGE = 'traversee-etat';
  const INTERVALLE_MS = 250;
  const DUREE_MESSAGE_RETOUR = 4000; // ms avant de masquer « Réseau rétabli »

  let config = null;
  const ui = {};
  const etat = { actif: false, debut: 0, duree: 0, indexEtape: -1, minuterie: null };

  /* ------------------------------------------------------------------ */
  /* Utilitaires                                                         */
  /* ------------------------------------------------------------------ */

  function emettre(nom, detail) {
    document.dispatchEvent(new CustomEvent(nom, { detail: detail || {} }));
  }

  function creer(balise, classe, texte) {
    const el = document.createElement(balise);
    if (classe) el.className = classe;
    if (texte) el.textContent = texte;
    return el;
  }

  function lireStockage() {
    try { return JSON.parse(localStorage.getItem(CLE_STOCKAGE)); } catch (e) { return null; }
  }
  function ecrireStockage(valeur) {
    try {
      if (valeur) localStorage.setItem(CLE_STOCKAGE, JSON.stringify(valeur));
      else localStorage.removeItem(CLE_STOCKAGE);
    } catch (e) { /* stockage indisponible (navigation privée) : on continue sans */ }
  }

  // Durée : option dureeMs, surchargeable par ?duree=<secondes> pour la démo.
  function lireDuree(dureeMs) {
    const param = Number(new URLSearchParams(location.search).get('duree'));
    return param > 0 ? param * 1000 : dureeMs;
  }

  /* ------------------------------------------------------------------ */
  /* Bannière réseau                                                     */
  /* ------------------------------------------------------------------ */

  function creerBanniere() {
    let b = document.getElementById(config.banniereId);
    if (!b) {
      b = creer('div', 'traversee-banniere');
      b.id = config.banniereId;
      b.setAttribute('role', 'status');
      b.setAttribute('aria-live', 'polite');
      b.hidden = true;
    }
    // Toujours en premier dans <body> : elle prend sa place dans la page
    // (position sticky) et pousse le contenu au lieu de le recouvrir.
    document.body.prepend(b);
    ui.banniere = b;
  }

  function afficherBanniere(texte, etatReseau) {
    clearTimeout(ui.minuterieBanniere);
    ui.banniere.textContent = texte;
    ui.banniere.dataset.etat = etatReseau; // "hors-ligne" | "en-ligne"
    ui.banniere.hidden = false;
  }

  function surHorsLigne() {
    document.documentElement.classList.add('traversee-hors-ligne');
    afficherBanniere(MESSAGES.horsLigne, 'hors-ligne'); // reste visible tant que c'est coupé
  }

  function surEnLigne() {
    document.documentElement.classList.remove('traversee-hors-ligne');
    afficherBanniere(MESSAGES.enLigne, 'en-ligne');
    ui.minuterieBanniere = setTimeout(() => { ui.banniere.hidden = true; }, DUREE_MESSAGE_RETOUR);
  }

  /* ------------------------------------------------------------------ */
  /* Barre de traversée (fixée en bas)                                   */
  /* ------------------------------------------------------------------ */

  function creerBarre() {
    const barre = creer('section', 'traversee-barre');
    barre.setAttribute('aria-label', MESSAGES.progressionLabel);
    barre.hidden = true;

    // Ligne 1 : étape en cours + temps restant + bouton Arrêter
    const infos = creer('div', 'traversee-barre-infos');
    ui.etape = creer('p', 'traversee-etape');
    ui.etape.setAttribute('aria-live', 'polite'); // annonce chaque nouvelle étape
    ui.temps = creer('p', 'traversee-temps');
    ui.arret = creer('button', 'traversee-bouton traversee-bouton-arret', MESSAGES.arreter);
    ui.arret.type = 'button';
    ui.arret.addEventListener('click', arreter);
    infos.append(ui.etape, ui.temps, ui.arret);

    // Ligne 2 : UK Folkestone ——🚆—— Calais FR
    const trajet = creer('div', 'traversee-trajet');
    const depart = creer('span', 'traversee-gare');
    depart.append(creer('span', 'traversee-pays', 'UK'), ' ' + MESSAGES.gareDepart);
    const arrivee = creer('span', 'traversee-gare');
    arrivee.append(MESSAGES.gareArrivee + ' ', creer('span', 'traversee-pays', 'FR'));

    ui.piste = creer('div', 'traversee-piste');
    ui.piste.setAttribute('role', 'progressbar');
    ui.piste.setAttribute('aria-label', MESSAGES.progressionLabel);
    ui.piste.setAttribute('aria-valuemin', '0');
    ui.piste.setAttribute('aria-valuemax', '100');

    // Portion « tunnel » dessinée d'après les étapes entree-tunnel / sortie-tunnel
    const entree = config.etapes.find((e) => e.id === 'entree-tunnel');
    const sortie = config.etapes.find((e) => e.id === 'sortie-tunnel');
    if (entree && sortie) {
      const tunnel = creer('div', 'traversee-tunnel');
      tunnel.style.left = entree.debut + '%';
      tunnel.style.width = (sortie.debut - entree.debut) + '%';
      ui.piste.append(tunnel);
    }
    ui.parcouru = creer('div', 'traversee-parcouru');
    ui.train = creer('span', 'traversee-train', '🚆');
    ui.train.setAttribute('aria-hidden', 'true');
    ui.piste.append(ui.parcouru, ui.train);

    trajet.append(depart, ui.piste, arrivee);
    barre.append(infos, trajet);
    document.body.append(barre);
    ui.barre = barre;

    // La page garde un espace en bas de la hauteur de la barre : rien n'est caché.
    if ('ResizeObserver' in window) {
      new ResizeObserver(majEspaceBas).observe(barre);
    }
  }

  function majEspaceBas() {
    const h = ui.barre.hidden ? 0 : ui.barre.offsetHeight;
    document.documentElement.style.setProperty('--traversee-hauteur-barre', h + 'px');
  }

  function afficherBarre(visible) {
    ui.barre.hidden = !visible;
    document.documentElement.classList.toggle('traversee-active', visible);
    majEspaceBas();
  }

  function majBarre(p, restantMs) {
    ui.parcouru.style.width = p + '%';
    ui.train.style.left = p + '%';
    ui.piste.setAttribute('aria-valuenow', String(Math.round(p)));

    if (restantMs > 0) {
      const total = Math.ceil(restantMs / 1000);
      ui.temps.textContent = MESSAGES.arriveeDans(Math.floor(total / 60), total % 60);
    } else {
      ui.temps.textContent = MESSAGES.arrive;
    }
    ui.piste.setAttribute('aria-valuetext', `${Math.round(p)} % — ${ui.temps.textContent}`);
  }

  function majBoutonDemarrer() {
    if (!ui.demarrer) return;
    ui.demarrer.disabled = etat.actif;
    ui.demarrer.textContent = etat.actif ? MESSAGES.enCours : MESSAGES.demarrer;
  }

  /* ------------------------------------------------------------------ */
  /* Moteur de la traversée                                              */
  /* ------------------------------------------------------------------ */

  function progression() {
    if (!etat.actif) return 0;
    return Math.min(100, ((Date.now() - etat.debut) / etat.duree) * 100);
  }

  // Index de la dernière étape atteinte pour une position donnée.
  function indexEtapePour(p) {
    let index = -1;
    config.etapes.forEach((e, i) => { if (p >= e.debut) index = i; });
    return index;
  }

  function tick() {
    const p = progression();
    const restantMs = Math.max(0, etat.debut + etat.duree - Date.now());
    majBarre(p, restantMs);
    emettre('traversee:progression', { progression: p, restantMs });

    // Si l'onglet était en arrière-plan, plusieurs étapes ont pu être franchies :
    // on les émet toutes, dans l'ordre (rattrapage = true pour les intermédiaires).
    const cible = indexEtapePour(p);
    while (etat.indexEtape < cible) {
      etat.indexEtape++;
      const e = config.etapes[etat.indexEtape];
      ui.etape.textContent = e.texte;
      emettre('traversee:etape', {
        id: e.id, index: etat.indexEtape, texte: e.texte, progression: p,
        rattrapage: etat.indexEtape < cible
      });
    }

    if (p >= 100) terminer();
  }

  function lancer(reprise) {
    etat.actif = true;
    etat.indexEtape = -1;
    afficherBarre(true);
    ui.arret.textContent = MESSAGES.arreter;
    majBoutonDemarrer();
    emettre('traversee:debut', { duree: etat.duree, reprise });
    tick();
    etat.minuterie = setInterval(tick, INTERVALLE_MS);
  }

  function demarrer() {
    if (etat.actif) return;
    etat.debut = Date.now();
    etat.duree = config.dureeMs;
    ecrireStockage({ debut: etat.debut, duree: etat.duree });
    lancer(false);
  }

  function terminer() {
    clearInterval(etat.minuterie);
    etat.actif = false;
    ecrireStockage(null);
    ui.arret.textContent = MESSAGES.fermer; // la barre reste visible pour l'arrivée
    majBoutonDemarrer();
    emettre('traversee:fin');
  }

  // Bouton du bas : « Arrêter » pendant le trajet, « Fermer » à l'arrivée.
  function arreter() {
    if (etat.actif) {
      const p = progression();
      clearInterval(etat.minuterie);
      etat.actif = false;
      ecrireStockage(null);
      emettre('traversee:arret', { progression: p });
    }
    afficherBarre(false);
    majBoutonDemarrer();
    if (ui.demarrer) ui.demarrer.focus();
  }

  // Après un rechargement de page (même hors ligne), on reprend où on en était.
  function reprendreSiBesoin() {
    const sauvegarde = lireStockage();
    if (!sauvegarde || !(sauvegarde.duree > 0)) return;
    if (Date.now() >= sauvegarde.debut + sauvegarde.duree) {
      ecrireStockage(null);
      return;
    }
    etat.debut = sauvegarde.debut;
    etat.duree = sauvegarde.duree;
    lancer(true);
  }

  /* ------------------------------------------------------------------ */
  /* Service Worker                                                      */
  /* ------------------------------------------------------------------ */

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

  /* ------------------------------------------------------------------ */
  /* Initialisation                                                      */
  /* ------------------------------------------------------------------ */

  function init(options) {
    config = Object.assign({
      swPath: 'sw.js',
      banniereId: 'traversee-banniere',
      boutonId: 'traversee-demarrer',
      dureeMs: 3 * 60 * 1000,
      etapes: ETAPES_PAR_DEFAUT
    }, options);
    config.dureeMs = lireDuree(config.dureeMs);
    config.etapes = config.etapes.slice().sort((a, b) => a.debut - b.debut);

    creerBanniere();
    window.addEventListener('offline', surHorsLigne);
    window.addEventListener('online', surEnLigne);
    if (!navigator.onLine) surHorsLigne(); // page ouverte sans réseau

    creerBarre();
    ui.demarrer = document.getElementById(config.boutonId);
    if (ui.demarrer) ui.demarrer.addEventListener('click', demarrer);
    majBoutonDemarrer();
    reprendreSiBesoin();

    enregistrerServiceWorker(config.swPath);
  }

  window.Traversee = {
    init,
    demarrer,
    arreter,
    progression,
    etapes: () => config.etapes.slice(),
    etapeActuelle: () => (etat.indexEtape >= 0 ? config.etapes[etat.indexEtape] : null),
    estActive: () => etat.actif
  };
})();
