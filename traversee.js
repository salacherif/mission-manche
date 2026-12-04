/*
 * Module « Traversée sous la Manche »
 *
 * Intégration dans un autre projet :
 *   <link rel="stylesheet" href="traversee.css">
 *   <main> … </main>   ← zone qui tremble pendant les remous (option cibleRemous)
 *   <button id="traversee-demarrer" class="traversee-bouton" type="button"
 *           data-i18n="traversee.demarrer">Mode Traversée</button>
 *   <script src="traversee.js"></script>
 *   <script>Traversee.init({ swPath: 'sw.js', dureeMs: 3 * 60 * 1000 });</script>
 *
 * Bannière réseau, barre de progression, toasts et lumières du tunnel
 * sont créés automatiquement.
 *
 * Traductions : tout élément portant data-i18n="cle" (ou data-i18n-aria-label)
 * est traduit à partir de lang/fr.json et lang/en.json.
 *
 * Événements émis sur `document` (CustomEvent, infos dans event.detail) :
 *   traversee:debut        { duree, reprise }
 *   traversee:etape        { id, index, progression, rattrapage }
 *   traversee:progression  { progression, restantMs }
 *   traversee:langue       { langue }
 *   traversee:reseau       { horsLigne, simule }
 *   (Traversee.init renvoie une promesse : attendre avant d'appeler ajouterAction)
 *   traversee:fin          {}
 *   traversee:arret        { progression }
 *
 * Démo : ajouter ?duree=60 à l'URL pour une traversée de 60 secondes.
 */
(function () {
  'use strict';

  // Étapes du trajet. `debut` = position du train en % (0 = Folkestone, 100 = Calais).
  // Textes : clés « etape.<id> » (barre) et « toast.<id> » (message) des fichiers de langue.
  const ETAPES_PAR_DEFAUT = [
    { id: 'embarquement',  debut: 0 },
    { id: 'remous',        debut: 10 },
    { id: 'entree-tunnel', debut: 25 },
    { id: 'controle-uk',   debut: 50 },
    { id: 'pause-famille', debut: 65 },
    { id: 'sortie-tunnel', debut: 85 },
    { id: 'arrivee',       debut: 100 }
  ];

  // Effet déclenché par chaque étape. Peut renvoyer une promesse :
  // le toast s'affiche une fois l'effet appliqué (donc dans la bonne langue).
  const EFFETS = {
    'remous': (detail) => { if (!detail.rattrapage) { secouer(); houle(); } },
    // Effet en cercle seulement en direct (pas pendant le rattrapage d'une reprise)
    'entree-tunnel': (detail) => modeSombre(true, !detail.rattrapage),
    'controle-uk': (detail) => { if (!detail.rattrapage) tamponner(); return changerLangue('en'); },
    'sortie-tunnel': (detail) => { modeSombre(false, !detail.rattrapage); return changerLangue(config.langue); },
    'arrivee': (detail) => { if (!detail.rattrapage) confettis(); }
  };

  // Icône dessinée (traversee.css, [data-icone]) associée à chaque texte.
  // Les textes des fichiers de langue n'ont plus d'emoji : l'icône est ajoutée ici.
  const ICONES = {
    'reseau.horsLigne': 'hors-ligne', 'reseau.enLigne': 'reseau',
    'traversee.demarrer': 'train', 'traversee.enCours': 'train',
    'traversee.arreter': 'stop', 'traversee.fermer': 'coche',
    'etape.embarquement': 'billet', 'etape.remous': 'vagues', 'etape.entree-tunnel': 'tunnel',
    'etape.controle-uk': 'passeport', 'etape.pause-famille': 'manette',
    'etape.sortie-tunnel': 'soleil', 'etape.arrivee': 'drapeau',
    'toast.embarquement': 'train', 'toast.remous': 'vagues', 'toast.entree-tunnel': 'tunnel',
    'toast.controle-uk': 'passeport', 'toast.pause-famille': 'manette',
    'toast.sortie-tunnel': 'soleil', 'toast.arrivee': 'drapeau', 'toast.arret': 'stop',
    'demo.simulerCoupure': 'antenne', 'demo.retablir': 'reseau',
    'espace.ouvrir': 'manette', 'espace.moussaillon': 'bouee', 'espace.capitaine': 'ancre',
    'espace.duree': 'horloge', 'espace.jouer': 'jouer-plein', 'espace.continuer': 'jouer-plein',
    'espace.rejouer': 'relancer', 'espace.termine': 'coche-rond', 'espace.retour': 'fleche-gauche',
    'espace.finTitre': 'trophee', 'espace.train': 'train', 'espace.trainEtoiles': 'etoile-pleine',
    'espace.trainArrive': 'etincelles', 'espace.raz': 'relancer',
    'quiz.bravo': 'coche-rond', 'quiz.presque': 'coeur',
    'voyageur.valider': 'valise', 'voyageur.bienVu': 'coche-rond', 'voyageur.oups': 'croix-rond',
    'puzzle.numeros': 'numeros',
    'hero.badge': 'etincelles', 'hero.jeux': 'manette'
  };
  // Icône placée après le texte (« Question suivante → »)
  const ICONES_FIN = {
    'quiz.suivante': 'fleche-droite', 'quiz.terminer': 'drapeau', 'voyageur.terminer': 'drapeau'
  };

  // Petit Shuttle vu de côté (barre du bas, train de la famille)
  const MINI_TRAIN_SVG = `
    <svg viewBox="0 0 64 26" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs><linearGradient id="mini-loco" x1="0" x2="1"><stop offset="0" stop-color="#0E7490"/><stop offset="1" stop-color="#4F46E5"/></linearGradient></defs>
      <rect x="2" y="5" width="22" height="14" rx="4" fill="#FFFFFF" stroke="#0E7490" stroke-width="2"/>
      <rect x="6" y="8" width="6" height="4" rx="1" fill="#BAE6FD"/><rect x="14" y="8" width="6" height="4" rx="1" fill="#BAE6FD"/>
      <rect x="3" y="14" width="20" height="2" fill="#FF7A59"/>
      <path d="M26 5h18c9 0 16 6 16 12v2H26z" fill="url(#mini-loco)"/>
      <path d="M46 8c5 .5 9 4 10 7H46z" fill="#BAE6FD"/>
      <circle cx="57" cy="17" r="1.8" fill="#FBBF24"/>
      <g fill="#1E293B"><circle cx="8" cy="21" r="2.6"/><circle cx="18" cy="21" r="2.6"/><circle cx="33" cy="21" r="2.6"/><circle cx="51" cy="21" r="2.6"/></g>
    </svg>`;

  const CLE_STOCKAGE = 'traversee-etat';
  const INTERVALLE_MS = 250;
  const DUREE_MESSAGE_RETOUR = 4000; // « Réseau rétabli »
  const DUREE_TOAST = 6000;
  const DUREE_REMOUS = 3000;

  let config = null;
  const ui = {};
  const etat = { actif: false, debut: 0, duree: 0, indexEtape: -1, minuterie: null };

  /* ------------------------------------------------------------------ */
  /* Utilitaires                                                         */
  /* ------------------------------------------------------------------ */

  function emettre(nom, detail) {
    document.dispatchEvent(new CustomEvent(nom, { detail: detail || {} }));
  }

  function creer(balise, classe, cleI18n) {
    const el = document.createElement(balise);
    if (classe) el.className = classe;
    if (cleI18n) el.dataset.i18n = cleI18n;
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

  function mouvementReduit() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  // Ajoute une classe le temps d'une animation CSS (relancée si déjà présente).
  function animerClasse(el, classe, dureeMs) {
    if (!el || mouvementReduit()) return;
    el.classList.remove(classe);
    void el.offsetWidth;
    el.classList.add(classe);
    clearTimeout(el['_minuterie_' + classe]);
    el['_minuterie_' + classe] = setTimeout(() => el.classList.remove(classe), dureeMs);
  }

  /* ------------------------------------------------------------------ */
  /* Traductions (lang/fr.json, lang/en.json — en cache via sw.js)       */
  /* ------------------------------------------------------------------ */

  const langues = {};   // dictionnaires déjà chargés, gardés en mémoire
  let langue = 'fr';
  let jetonLangue = 0;  // si deux changements se suivent, le dernier gagne

  async function chargerLangue(code) {
    if (langues[code]) return langues[code];
    const reponse = await fetch(config.dossierLangues + code + '.json');
    if (!reponse.ok) throw new Error('HTTP ' + reponse.status);
    langues[code] = await reponse.json();
    return langues[code];
  }

  function existe(cle) {
    return (langues[langue] && cle in langues[langue]) || (langues.fr && cle in langues.fr);
  }

  // t('traversee.arriveeDansMin', { min: 2, sec: 5 }) → « Arrivée dans 2 min 05 s »
  function t(cle, vars) {
    let texte = (langues[langue] && langues[langue][cle]) ||
                (langues[config.langue] && langues[config.langue][cle]) || cle;
    if (vars) texte = texte.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    return texte;
  }

  // Pose l'icône du texte (data-icone / data-icone-fin), sauf si l'élément
  // porte data-sans-icone (son icône est affichée à part, dans une bulle).
  function iconer(el, cle) {
    if ('sansIcone' in el.dataset) return;
    if (ICONES[cle]) el.dataset.icone = ICONES[cle]; else delete el.dataset.icone;
    if (ICONES_FIN[cle]) el.dataset.iconeFin = ICONES_FIN[cle]; else delete el.dataset.iconeFin;
  }

  // Écrit un texte traduit dans un élément (retraduit si la langue change).
  function traduire(el, cle) {
    el.dataset.i18n = cle;
    el.textContent = t(cle);
    iconer(el, cle);
  }

  // <span class="ic" data-icone="…"> : icône seule, décorative
  function icone(nom) {
    const s = document.createElement('span');
    s.className = 'ic';
    s.setAttribute('aria-hidden', 'true');
    if (nom) s.dataset.icone = nom;
    return s;
  }

  function appliquerTraductions() {
    document.querySelectorAll('[data-i18n]').forEach((el) => traduire(el, el.dataset.i18n));
    document.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
      el.setAttribute('aria-label', t(el.dataset.i18nAriaLabel));
    });
    document.documentElement.lang = langue;
    if (existe('page.titre')) document.title = t('page.titre');
    if (etat.actif) majBarre(progression(), restantMs()); // texte du temps restant
    else majCoupe(ui.coupeP || 0);                         // légende du trajet
  }

  async function changerLangue(code) {
    const jeton = ++jetonLangue;
    try {
      await chargerLangue(code);
    } catch (err) {
      console.warn('[Traversée] Langue « ' + code + ' » indisponible :', err);
      return;
    }
    if (jeton !== jetonLangue || code === langue) return;
    langue = code;
    appliquerTraductions();
    animerClasse(document.documentElement, 'traversee-langue-change', 600); // fondu des textes
    emettre('traversee:langue', { langue: code });
  }

  /* ------------------------------------------------------------------ */
  /* Toasts : messages courts annoncés aux lecteurs d'écran              */
  /* ------------------------------------------------------------------ */

  function creerToasts() {
    // La zone aria-live existe dès le départ (indispensable pour être lue).
    ui.toasts = creer('div', 'traversee-toasts');
    ui.toasts.setAttribute('role', 'status');
    ui.toasts.setAttribute('aria-live', 'polite');
    document.body.append(ui.toasts);
    window.addEventListener('scroll', () => { if (ui.toasts.firstChild) placerToasts(); }, { passive: true });
    window.addEventListener('resize', placerToasts);
  }

  // Les messages s'affichent en haut : sous l'en-tête tant qu'il est visible,
  // sinon sous la bannière réseau (ou en haut de l'écran).
  function placerToasts() {
    let haut = 0;
    const entete = document.querySelector('.traversee-nav');
    if (entete) haut = Math.max(haut, entete.getBoundingClientRect().bottom);
    if (ui.banniere && !ui.banniere.hidden) haut = Math.max(haut, ui.banniere.getBoundingClientRect().bottom);
    document.documentElement.style.setProperty('--traversee-haut-toasts', Math.max(0, Math.round(haut)) + 'px');
  }

  // Toast : [bulle avec icône] [texte], avec une barre qui montre le temps restant.
  function afficherToast(cle) {
    if (!existe(cle)) return;
    clearTimeout(ui.minuterieToast);
    clearTimeout(ui.minuterieToastSortie);
    ui.toasts.replaceChildren(); // un seul message à la fois : plus clair
    const toast = creer('p', 'traversee-toast');
    toast.style.setProperty('--tv-duree-toast', DUREE_TOAST + 'ms');
    const bulle = creer('span', 'tuile');
    bulle.setAttribute('aria-hidden', 'true');
    bulle.append(icone(ICONES[cle]));
    const texte = creer('span');
    texte.dataset.sansIcone = '';
    traduire(texte, cle);
    toast.append(bulle, texte);
    ui.toasts.append(toast);
    placerToasts();
    ui.minuterieToast = setTimeout(() => {
      toast.classList.add('traversee-toast-sortie'); // petite sortie en fondu
      ui.minuterieToastSortie = setTimeout(() => toast.remove(), mouvementReduit() ? 0 : 300);
    }, DUREE_TOAST);
  }

  /* ------------------------------------------------------------------ */
  /* Alertes « SweetAlert » (confirmations) : anneau, titre, boutons    */
  /* ------------------------------------------------------------------ */
  // alerte({ type, icone, titre, texte, boutons, duree, modal }) → Promise
  //   type    : 'info' | 'succes' | 'attention' | 'danger'
  //   boutons : [{ texte, valeur, principal, focus }]
  //   duree   : fermeture automatique (ms), avec une barre de temps
  //   modal   : true → bloque la page (pour une confirmation)
  // La promesse renvoie la valeur du bouton cliqué, ou null (Échap, temps écoulé).
  const alerteEnCours = { fermer: null };

  function alerte(o) {
    if (alerteEnCours.fermer) alerteEnCours.fermer(null, true);
    return new Promise((resolve) => {
      const modal = !!o.modal;
      const avecPopover = !modal && typeof HTMLElement.prototype.showPopover === 'function';
      const boite = creer(modal ? 'dialog' : 'div', 'alerte alerte-' + (o.type || 'info') + (modal ? ' alerte-modale' : ''));
      if (avecPopover) boite.setAttribute('popover', 'manual');
      const idTitre = 'alerte-titre-' + Date.now();

      const anneau = creer('div', 'alerte-anneau');
      anneau.setAttribute('aria-hidden', 'true');
      const nomIcone = o.icone || { succes: 'coche', attention: 'horloge', danger: 'relancer' }[o.type] || 'etincelles';
      anneau.append(icone(nomIcone));
      boite.append(anneau);

      if (o.titre) {
        const h = creer('h2', 'alerte-titre');
        h.id = idTitre;
        h.textContent = o.titre;
        boite.append(h);
        if (modal) boite.setAttribute('aria-labelledby', idTitre);
      }
      if (o.texte) {
        const p = creer('p', 'alerte-texte');
        p.textContent = o.texte;
        boite.append(p);
      }
      const actions = creer('div', 'alerte-actions');
      let aFocus = null;
      (o.boutons || []).forEach((b) => {
        const bouton = creer('button', 'traversee-bouton alerte-bouton' + (b.principal ? '' : ' traversee-bouton-secondaire'));
        bouton.type = 'button';
        bouton.textContent = b.texte;
        bouton.addEventListener('click', () => fermer(b.valeur));
        if (b.focus) aFocus = bouton;
        actions.append(bouton);
      });
      boite.append(actions);
      if (o.duree) {
        const temps = creer('span', 'alerte-temps');
        temps.style.setProperty('--alerte-duree', o.duree + 'ms');
        boite.append(temps);
      }

      const avant = document.activeElement;
      let minuterie = null;
      let fini = false;
      const surTouche = (e) => { if (e.key === 'Escape') fermer(null); };

      function fermer(valeur, immediat) {
        if (fini) return;
        fini = true;
        clearTimeout(minuterie);
        document.removeEventListener('keydown', surTouche);
        alerteEnCours.fermer = null;
        const retirer = () => {
          if (modal && boite.open) boite.close();
          if (avecPopover && boite.matches(':popover-open')) boite.hidePopover();
          boite.remove();
        };
        if (immediat || mouvementReduit()) retirer();
        else { boite.classList.add('alerte-sortie'); setTimeout(retirer, 220); }
        if (modal && avant && avant.focus && document.contains(avant)) avant.focus();
        resolve(valeur);
      }
      alerteEnCours.fermer = fermer;

      document.body.append(boite);
      if (modal) {
        boite.addEventListener('cancel', (e) => { e.preventDefault(); fermer(null); });
        boite.showModal();
        (aFocus || actions.querySelector('button') || boite).focus();
      } else {
        if (avecPopover) boite.showPopover();
        document.addEventListener('keydown', surTouche);
      }
      if (o.duree) minuterie = setTimeout(() => fermer(null), o.duree);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Effets : remous, tunnel                                             */
  /* ------------------------------------------------------------------ */

  function secouer() {
    if (mouvementReduit()) return; // prefers-reduced-motion : pas de secousse
    const cible = document.querySelector(config.cibleRemous);
    if (!cible) return;
    cible.classList.remove('traversee-secousse');
    void cible.offsetWidth; // relance l'animation si elle était déjà en cours
    cible.classList.add('traversee-secousse');
    clearTimeout(ui.minuterieRemous);
    ui.minuterieRemous = setTimeout(() => cible.classList.remove('traversee-secousse'), DUREE_REMOUS);
  }

  // Remous : les vagues du bas de page se lèvent un instant
  function houle() {
    animerClasse(document.documentElement, 'traversee-houle', DUREE_REMOUS + 600);
  }

  // Contrôle UK : un tampon « UK » s'imprime au milieu de l'écran (décoratif)
  function tamponner() {
    if (mouvementReduit()) return;
    const tampon = creer('div', 'tv-tampon');
    tampon.setAttribute('aria-hidden', 'true');
    tampon.innerHTML = '<span class="tv-tampon-ic ic" data-icone="passeport"></span>'
      + '<span class="tv-tampon-titre">UK</span><span class="tv-tampon-sous">BORDER · OK</span>';
    document.body.append(tampon);
    setTimeout(() => tampon.remove(), 2200);
  }

  // Arrivée : pluie de confettis aux couleurs de l'app (décoratif)
  function confettis() {
    if (mouvementReduit()) return;
    const couleurs = ['#22D3EE', '#4F46E5', '#FF7A59', '#FBBF24', '#10B981', '#C026D3'];
    const pluie = creer('div', 'tv-confettis');
    pluie.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 48; i++) {
      const c = creer('i');
      c.style.setProperty('--x', (Math.random() * 100).toFixed(1) + 'vw');
      c.style.setProperty('--derive', ((Math.random() - 0.5) * 30).toFixed(1) + 'vw');
      c.style.setProperty('--tour', Math.round(360 + Math.random() * 720) + 'deg');
      c.style.setProperty('--d', (2.2 + Math.random() * 1.6).toFixed(2) + 's');
      c.style.setProperty('--retard', (Math.random() * 0.6).toFixed(2) + 's');
      c.style.background = couleurs[i % couleurs.length];
      if (i % 3 === 0) c.style.borderRadius = '50%';
      pluie.append(c);
    }
    document.body.append(pluie);
    setTimeout(() => pluie.remove(), 4800);
  }

  // Entrée / sortie du tunnel : la nouvelle ambiance s'ouvre en cercle depuis le bas
  // (View Transitions). Sans cette API ou avec prefers-reduced-motion : bascule simple.
  function modeSombre(actif, anime) {
    const html = document.documentElement;
    if (html.classList.contains('traversee-sombre') === actif) return;
    const basculer = () => html.classList.toggle('traversee-sombre', actif);
    if (!anime || !document.startViewTransition || mouvementReduit() || document.hidden) {
      basculer();
      return;
    }
    html.classList.add('traversee-vt'); // pas de transitions CSS pendant le cercle
    try {
      const vt = document.startViewTransition(basculer);
      vt.finished.finally(() => html.classList.remove('traversee-vt'));
    } catch (e) {
      basculer();
      html.classList.remove('traversee-vt');
    }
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
    ui.banniereIcone = icone();
    const bulle = creer('span', 'traversee-bulle');
    bulle.append(ui.banniereIcone);
    ui.banniereTexte = creer('span');
    ui.banniereTexte.dataset.sansIcone = '';
    b.replaceChildren(bulle, ui.banniereTexte);
  }

  function afficherBanniere(cle, etatReseau) {
    clearTimeout(ui.minuterieBanniere);
    traduire(ui.banniereTexte, cle); // retraduite si la langue change
    ui.banniereIcone.dataset.icone = ICONES[cle];
    ui.banniere.dataset.etat = etatReseau; // "hors-ligne" | "en-ligne"
    ui.banniere.hidden = false;
  }

  // Pastille d'état dans l'en-tête (optionnelle : #traversee-statut)
  function majStatut() {
    const s = document.getElementById(config.statutId);
    if (!s) return;
    s.dataset.etat = reseau.horsLigne ? 'hors-ligne' : 'en-ligne';
    const texte = s.querySelector('[data-i18n]');
    if (texte) traduire(texte, reseau.horsLigne ? 'statut.horsLigne' : 'statut.enLigne');
  }

  // État du réseau = vraie détection (online/offline) OU coupure simulée (démo).
  const reseau = { horsLigne: false, simule: false };

  function majReseau() {
    const horsLigne = reseau.simule || !navigator.onLine;
    if (horsLigne === reseau.horsLigne) return;
    reseau.horsLigne = horsLigne;
    document.documentElement.classList.toggle('traversee-hors-ligne', horsLigne);
    majStatut();
    if (horsLigne) {
      afficherBanniere('reseau.horsLigne', 'hors-ligne'); // reste visible tant que c'est coupé
    } else {
      afficherBanniere('reseau.enLigne', 'en-ligne');
      ui.minuterieBanniere = setTimeout(() => { ui.banniere.hidden = true; }, DUREE_MESSAGE_RETOUR);
    }
    emettre('traversee:reseau', { horsLigne, simule: reseau.simule });
  }

  // Bouton discret « Simuler une coupure réseau » pour la démo devant le jury.
  function simulerCoupure(actif) {
    reseau.simule = typeof actif === 'boolean' ? actif : !reseau.simule;
    if (ui.simuler) {
      traduire(ui.simuler, reseau.simule ? 'demo.retablir' : 'demo.simulerCoupure');
    }
    majReseau();
  }

  /* ------------------------------------------------------------------ */
  /* Barre de traversée (fixée en bas) + lumières du tunnel              */
  /* ------------------------------------------------------------------ */

  function creerBarre() {
    const barre = creer('section', 'traversee-barre');
    barre.dataset.i18nAriaLabel = 'traversee.progression';
    barre.hidden = true;

    // Ligne 1 : [étape en cours / temps restant] [boutons]
    const infos = creer('div', 'traversee-barre-infos');
    ui.textes = creer('div', 'traversee-textes');
    // Icône de l'étape dans une bulle, à gauche du texte
    const bulle = creer('span', 'traversee-etape-icone tuile');
    bulle.setAttribute('aria-hidden', 'true');
    ui.etapeIcone = icone('train');
    bulle.append(ui.etapeIcone);
    ui.etape = creer('p', 'traversee-etape');
    ui.etape.dataset.sansIcone = '';
    ui.temps = creer('p', 'traversee-temps');
    ui.textes.append(bulle, ui.etape, ui.temps);
    ui.arret = creer('button', 'traversee-bouton traversee-bouton-arret', 'traversee.arreter');
    ui.arret.type = 'button';
    ui.arret.addEventListener('click', arreter);
    // Emplacement pour les boutons d'autres modules (ex. jeu.js) : Traversee.ajouterAction(el)
    ui.actions = creer('div', 'traversee-actions');
    ui.actions.append(ui.arret);
    infos.append(ui.textes, ui.actions);

    // Ligne 2 : UK Folkestone ——[train]—— Calais FR (noms propres : non traduits)
    const trajet = creer('div', 'traversee-trajet');
    const depart = creer('span', 'traversee-gare');
    depart.append(creer('span', 'traversee-pays', 'pays.depart'), ' ', creer('span', null, 'gare.depart'));
    const arrivee = creer('span', 'traversee-gare');
    arrivee.append(creer('span', null, 'gare.arrivee'), ' ', creer('span', 'traversee-pays', 'pays.arrivee'));

    ui.piste = creer('div', 'traversee-piste');
    ui.piste.setAttribute('role', 'progressbar');
    ui.piste.dataset.i18nAriaLabel = 'traversee.progression';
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
    // Un repère par étape intermédiaire : il s'allume quand le train le dépasse
    ui.reperesBarre = config.etapes
      .filter((e) => e.debut > 0 && e.debut < 100)
      .map((e) => {
        const r = creer('span', 'traversee-repere');
        r.style.left = e.debut + '%';
        r.setAttribute('aria-hidden', 'true');
        ui.piste.append(r);
        return { r, debut: e.debut };
      });
    ui.parcouru = creer('div', 'traversee-parcouru');
    ui.train = creer('span', 'traversee-train');
    ui.train.innerHTML = MINI_TRAIN_SVG;
    ui.train.setAttribute('aria-hidden', 'true');
    ui.piste.append(ui.parcouru, ui.train);

    trajet.append(depart, ui.piste, arrivee);
    barre.append(infos, trajet);
    document.body.append(barre);
    ui.barre = barre;

    // Lumières décoratives du tunnel (visibles seulement en mode sombre)
    const lumieres = creer('div', 'traversee-lumieres');
    lumieres.setAttribute('aria-hidden', 'true');
    // Traits de vitesse qui filent dans le tunnel
    const vitesse = creer('div', 'traversee-vitesse');
    for (let i = 0; i < 9; i++) {
      const trait = creer('i');
      trait.style.top = (8 + i * 10 + (i % 2) * 4) + '%';
      trait.style.animationDelay = (-(i * 0.37) % 1.4).toFixed(2) + 's';
      trait.style.animationDuration = (0.9 + (i % 3) * 0.35) + 's';
      vitesse.append(trait);
    }
    lumieres.append(vitesse);
    document.body.append(lumieres);

    // La page garde un espace en bas de la hauteur de la barre : rien n'est caché.
    if ('ResizeObserver' in window) {
      new ResizeObserver(majEspaceBas).observe(barre);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Carte « Votre trajet » : coupe animée de la Manche (optionnelle)    */
  /* Il suffit d'un élément #traversee-coupe dans la page.               */
  /* Couleurs : variables --tj-* (traversee.css), version nuit incluse.  */
  /* ------------------------------------------------------------------ */

  // Le tunnel (ligne suivie par le Shuttle)
  const TUNNEL_D = 'M118 300C300 362 660 362 842 292';
  const MARGE_TUNNEL = 106; // le Shuttle reste entièrement dans le tunnel

  // Vague répétée (période p) : glisse de -p en boucle, sans saut
  function vague(y, p, h, x0, x1) {
    let d = `M${x0} ${y}`;
    for (let x = x0; x < x1; x += p) d += `q${p / 4} ${-h} ${p / 2} 0t${p / 2} 0`;
    return d;
  }

  const COUPE_SVG = `
    <svg viewBox="0 0 960 420" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="coupe-titre">
      <title id="coupe-titre"></title>
      <defs>
        <linearGradient id="coupe-ciel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color:var(--tj-ciel-1)"/><stop offset="0.36" style="stop-color:var(--tj-ciel-2)"/>
        </linearGradient>
        <linearGradient id="coupe-brume" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color:var(--tj-brume)" stop-opacity="0"/>
          <stop offset="0.75" style="stop-color:var(--tj-brume)" stop-opacity="0.75"/>
          <stop offset="1" style="stop-color:var(--tj-brume)" stop-opacity="0"/>
        </linearGradient>
        <radialGradient id="coupe-soleil">
          <stop offset="0" stop-color="#FFFBEB"/><stop offset="0.25" stop-color="#FEF3C7" stop-opacity="0.9"/>
          <stop offset="1" stop-color="#FDE68A" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="coupe-nuage">
          <stop offset="0" style="stop-color:var(--tj-nuage)" stop-opacity="0.95"/>
          <stop offset="0.6" style="stop-color:var(--tj-nuage)" stop-opacity="0.75"/>
          <stop offset="1" style="stop-color:var(--tj-nuage)" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="coupe-mer" x1="0" y1="150" x2="0" y2="252" gradientUnits="userSpaceOnUse">
          <stop offset="0" style="stop-color:var(--tj-mer-1)"/><stop offset="0.45" style="stop-color:var(--tj-mer-2)"/>
          <stop offset="1" style="stop-color:var(--tj-mer-3)"/>
        </linearGradient>
        <linearGradient id="coupe-rayon" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.32"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="coupe-craie" x1="0" y1="90" x2="0" y2="300" gradientUnits="userSpaceOnUse">
          <stop offset="0" style="stop-color:var(--tj-craie-1)"/><stop offset="1" style="stop-color:var(--tj-craie-2)"/>
        </linearGradient>
        <linearGradient id="coupe-marne" x1="0" y1="240" x2="0" y2="400" gradientUnits="userSpaceOnUse">
          <stop offset="0" style="stop-color:var(--tj-marne-1)"/><stop offset="1" style="stop-color:var(--tj-marne-2)"/>
        </linearGradient>
        <linearGradient id="coupe-argile" x1="0" y1="320" x2="0" y2="420" gradientUnits="userSpaceOnUse">
          <stop offset="0" style="stop-color:var(--tj-argile-1)"/><stop offset="1" style="stop-color:var(--tj-argile-2)"/>
        </linearGradient>
        <linearGradient id="coupe-face" x1="0" x2="1">
          <stop offset="0" style="stop-color:var(--tj-craie-1)" stop-opacity="0"/>
          <stop offset="1" style="stop-color:var(--tj-face)"/>
        </linearGradient>
        <linearGradient id="coupe-herbe" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color:var(--tj-herbe-1)"/><stop offset="1" style="stop-color:var(--tj-herbe-2)"/>
        </linearGradient>
        <linearGradient id="coupe-ville" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color:var(--tj-ville-1)"/><stop offset="1" style="stop-color:var(--tj-ville-2)"/>
        </linearGradient>
        <pattern id="coupe-silex" width="137" height="47" patternUnits="userSpaceOnUse">
          <ellipse cx="9" cy="7" rx="3.2" ry="1.3" style="fill:var(--tj-silex)"/>
          <ellipse cx="58" cy="31" rx="2.4" ry="1.1" style="fill:var(--tj-silex)"/>
          <ellipse cx="104" cy="14" rx="2.8" ry="1.2" style="fill:var(--tj-silex)"/>
          <ellipse cx="121" cy="40" rx="1.8" ry="0.9" style="fill:var(--tj-silex)"/>
          <circle cx="33" cy="20" r="0.8" style="fill:var(--tj-silex)"/><circle cx="80" cy="6" r="0.7" style="fill:var(--tj-silex)"/>
          <circle cx="24" cy="41" r="0.6" style="fill:var(--tj-silex)"/>
        </pattern>
        <pattern id="coupe-grain" width="18" height="12" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="0.7" fill="#000" fill-opacity="0.12"/><circle cx="12" cy="9" r="0.6" fill="#000" fill-opacity="0.1"/>
          <circle cx="15" cy="2" r="0.5" fill="#FFF" fill-opacity="0.18"/>
        </pattern>
        <linearGradient id="coupe-lumiere" x1="0" x2="1">
          <stop offset="0" stop-color="#FEF3C7" stop-opacity="0.9"/><stop offset="1" stop-color="#FEF3C7" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="coupe-faisceau" x1="0" x2="1">
          <stop offset="0" stop-color="#FDE68A" stop-opacity="0.7"/><stop offset="1" stop-color="#FDE68A" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="coupe-faisceau-g" x1="1" x2="0">
          <stop offset="0" stop-color="#FDE68A" stop-opacity="0.7"/><stop offset="1" stop-color="#FDE68A" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="coupe-fait" gradientUnits="userSpaceOnUse" x1="118" y1="0" x2="842" y2="0">
          <stop offset="0" stop-color="#22D3EE"/><stop offset="0.5" stop-color="#6366F1"/><stop offset="1" stop-color="#A855F7"/>
        </linearGradient>
        <linearGradient id="coupe-loco" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#06B6D4"/><stop offset="1" stop-color="#4F46E5"/>
        </linearGradient>
        <linearGradient id="coupe-metal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#FFFFFF"/><stop offset="0.55" stop-color="#E2E8F0"/><stop offset="1" stop-color="#94A3B8"/>
        </linearGradient>
        <linearGradient id="coupe-vitre" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#475569"/><stop offset="0.6" stop-color="#1E293B"/><stop offset="1" stop-color="#38BDF8"/>
        </linearGradient>
        <linearGradient id="coupe-coque" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#CBD5E1"/>
        </linearGradient>
        <filter id="coupe-ombre" x="-20%" y="-40%" width="140%" height="200%">
          <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#0F172A" flood-opacity="0.25"/>
        </filter>
        <clipPath id="coupe-clip-mer">
          <path d="M150 150H800L792 152C712 210 610 250 480 248C360 246 262 200 178 156Z"/>
        </clipPath>
      </defs>

      <!-- Ciel : dégradé, brume à l'horizon, soleil / lune, étoiles, nuages doux -->
      <rect class="tj-ciel" width="960" height="190"/>
      <g class="tj-etoiles">
        <circle cx="90" cy="30" r="1.2"/><circle cx="190" cy="56" r="0.9"/><circle cx="260" cy="22" r="1.4"/>
        <circle cx="350" cy="74" r="0.9"/><circle cx="420" cy="28" r="1.2"/><circle cx="540" cy="54" r="1.4"/>
        <circle cx="610" cy="18" r="0.9"/><circle cx="660" cy="92" r="1.1"/><circle cx="880" cy="34" r="1.2"/>
        <circle cx="915" cy="82" r="0.9"/><circle cx="310" cy="110" r="0.8"/><circle cx="470" cy="96" r="1"/>
        <circle cx="130" cy="70" r="0.8"/><circle cx="720" cy="26" r="1"/>
      </g>
      <g transform="translate(780 64)">
        <g class="tj-soleil-groupe"><circle class="tj-soleil-halo" r="66" fill="url(#coupe-soleil)"/><circle r="15" fill="#FFFBEB"/></g>
        <g class="tj-lune"><circle r="13" fill="#E2E8F0"/><circle cx="-4" cy="-3" r="2.6" fill="#CBD5E1"/><circle cx="4" cy="4" r="1.8" fill="#CBD5E1"/></g>
      </g>
      <g class="tj-nuages">
        <g class="tj-nuage-1">
          <ellipse cx="250" cy="64" rx="70" ry="16" fill="url(#coupe-nuage)"/>
          <ellipse cx="276" cy="54" rx="42" ry="18" fill="url(#coupe-nuage)"/>
          <ellipse cx="222" cy="58" rx="34" ry="14" fill="url(#coupe-nuage)"/>
        </g>
        <g class="tj-nuage-2">
          <ellipse cx="560" cy="42" rx="56" ry="11" fill="url(#coupe-nuage)"/>
          <ellipse cx="584" cy="35" rx="30" ry="13" fill="url(#coupe-nuage)"/>
        </g>
        <ellipse cx="480" cy="136" rx="330" ry="5" fill="url(#coupe-nuage)" opacity="0.55"/>
      </g>
      <rect class="tj-brume" y="112" width="960" height="46" fill="url(#coupe-brume)"/>

      <!-- Mer : dégradé de profondeur, rayons de lumière, petites rides en surface -->
      <path class="tj-mer" d="M150 150H800L792 152C712 210 610 250 480 248C360 246 262 200 178 156Z"/>
      <g clip-path="url(#coupe-clip-mer)">
        <g class="tj-rayons">
          <path d="M250 150h26l-34 90h-18z" fill="url(#coupe-rayon)"/>
          <path d="M390 150h18l-24 100h-14z" fill="url(#coupe-rayon)"/>
          <path d="M560 150h30l-30 100h-22z" fill="url(#coupe-rayon)"/>
          <path d="M690 150h20l-22 70h-14z" fill="url(#coupe-rayon)"/>
        </g>
        <path class="tj-ride tj-ride-1" d="${vague(152, 30, 2.4, 120, 860)}"/>
        <path class="tj-ride tj-ride-2" d="${vague(159, 46, 2, 100, 860)}"/>
        <g class="tj-poissons">
          <path d="M420 200l7-2.6 0 5.2zm7 0l3-2v4z"/><path d="M436 205l7-2.6 0 5.2zm7 0l3-2v4z"/>
          <path d="M428 211l7-2.6 0 5.2zm7 0l3-2v4z"/><path d="M446 196l6-2.2 0 4.4zm6 0l2.6-1.8v3.6z"/>
          <path d="M450 210l6-2.2 0 4.4zm6 0l2.6-1.8v3.6z"/>
        </g>
      </g>
      <path class="tj-surface" d="M150 150H800"/>

      <!-- Sous-sol en coupe : trois couches de roche (le tunnel est creusé dans celle du milieu) -->
      <path class="tj-craie" d="M0 92C40 88 100 90 150 96L156 102L161 118L157 132L165 148L178 156C262 200 360 246 480 248C610 250 712 210 792 152C840 146 900 140 960 138V420H0Z"/>
      <path class="tj-silex" d="M0 92C40 88 100 90 150 96L156 102L161 118L157 132L165 148L178 156C262 200 360 246 480 248C610 250 712 210 792 152C840 146 900 140 960 138V260H0Z"/>
      <path class="tj-face" d="M120 94L150 96L156 102L161 118L157 132L165 148L178 156H120Z"/>
      <path class="tj-face-ligne" d="M138 104l2 40M150 108l-2 38M128 112l1 30"/>
      <path class="tj-marne" d="M0 250C300 312 660 312 960 240V322C660 410 300 410 0 330Z"/>
      <path class="tj-argile" d="M0 330C300 410 660 410 960 322V420H0Z"/>
      <rect class="tj-argile tj-socle" y="418" width="960" height="150"/>
      <path class="tj-grain" d="M0 250C300 312 660 312 960 240V420H0Z"/>
      <path class="tj-limite" d="M0 250C300 312 660 312 960 240M0 330C300 410 660 410 960 322"/>
      <path class="tj-sediment" d="M178 156C262 200 360 246 480 248C610 250 712 210 792 152"/>
      <g class="tj-cailloux">
        <ellipse cx="300" cy="226" rx="6" ry="2.6"/><ellipse cx="560" cy="246" rx="8" ry="3"/><ellipse cx="690" cy="222" rx="5" ry="2.4"/>
        <ellipse cx="420" cy="245" rx="4" ry="2"/>
      </g>

      <!-- Tunnel : anneaux de béton, intérieur, rail, partie éclairée, lampes -->
      <path class="tj-tunnel-bord" d="${TUNNEL_D}"/>
      <path class="tj-anneaux" d="${TUNNEL_D}"/>
      <path class="tj-tunnel" d="${TUNNEL_D}"/>
      <path class="tj-tunnel-fait" id="coupe-chemin" d="${TUNNEL_D}" style="stroke-dasharray:0 2000"/>
      <path class="tj-rail" d="${TUNNEL_D}" transform="translate(0 11)"/>
      <path class="tj-lampes" d="${TUNNEL_D}" transform="translate(0 -15)"/>
      <circle class="tj-portail" cx="118" cy="300" r="18"/><circle class="tj-portail" cx="842" cy="292" r="18"/>
      <g id="coupe-reperes"></g>

      <!-- Frontière : ligne pointillée de la surface jusqu'au tunnel -->
      <path class="tj-frontiere" d="M480 160V318"/>
      <g class="tj-pastille-frontiere" transform="translate(480 268)" filter="url(#coupe-ombre)"><g class="tj-decale" id="coupe-frontiere"><g class="tj-zoom">
        <rect x="-38" y="-14" width="76" height="28" rx="14"/>
        <text y="5.5" text-anchor="middle">UK | FR</text>
      </g></g></g>
      <g class="tj-profondeur" transform="translate(480 394)"><g class="tj-zoom">
        <rect x="-34" y="-13" width="68" height="26" rx="13"/>
        <text y="5" text-anchor="middle">−75 m</text>
      </g></g>

      <!-- Le Shuttle : locomotives aux deux bouts, voitures à deux niveaux (centré sur 0,0) -->
      <g class="tj-train" id="coupe-train">
        <g class="tj-traits"><path d="M-104-5h-26M-100 2h-36M-104 9h-20"/></g>
        <path class="tj-phare" d="M93 2L190-20V24Z" fill="url(#coupe-lumiere)"/>
        <g class="tj-caisse" filter="url(#coupe-ombre)">
          <g fill="url(#coupe-metal)" stroke="#64748B" stroke-width="0.8">
            <rect x="-72" y="-10" width="32" height="18" rx="2.5"/><rect x="-38" y="-10" width="32" height="18" rx="2.5"/>
            <rect x="-4" y="-10" width="32" height="18" rx="2.5"/><rect x="30" y="-10" width="32" height="18" rx="2.5"/>
          </g>
          <g fill="url(#coupe-vitre)">
            <rect x="-69" y="-7.5" width="26" height="3" rx="1"/><rect x="-35" y="-7.5" width="26" height="3" rx="1"/>
            <rect x="-1" y="-7.5" width="26" height="3" rx="1"/><rect x="33" y="-7.5" width="26" height="3" rx="1"/>
            <rect x="-69" y="-1.5" width="26" height="3" rx="1"/><rect x="-35" y="-1.5" width="26" height="3" rx="1"/>
            <rect x="-1" y="-1.5" width="26" height="3" rx="1"/><rect x="33" y="-1.5" width="26" height="3" rx="1"/>
          </g>
          <g fill="#0E7490">
            <rect x="-72" y="4" width="32" height="1.6"/><rect x="-38" y="4" width="32" height="1.6"/>
            <rect x="-4" y="4" width="32" height="1.6"/><rect x="30" y="4" width="32" height="1.6"/>
          </g>
          <g fill="#334155"><rect x="-40.5" y="-3" width="3" height="6"/><rect x="-6.5" y="-3" width="3" height="6"/><rect x="27.5" y="-3" width="3" height="6"/><rect x="61.5" y="-3" width="3" height="6"/><rect x="-74.5" y="-3" width="3" height="6"/></g>
          <path d="M64-10H82C88-10 93-4 94 4V8H64Z" fill="url(#coupe-loco)" stroke="#312E81" stroke-width="0.6"/>
          <path d="M83-8C87.5-7 90.5-3.5 91.8 1H83Z" fill="url(#coupe-vitre)"/>
          <rect x="66" y="-6" width="10" height="5" rx="1" fill="#FFFFFF" fill-opacity="0.25"/>
          <path d="M-74-10H-92C-97-10-100-5-100 1V8H-74Z" fill="url(#coupe-loco)" stroke="#312E81" stroke-width="0.6"/>
          <path d="M-92-8C-95.5-7-97.5-4-98.2 0H-92Z" fill="url(#coupe-vitre)"/>
          <path d="M70-10l4-5h8l3 5M-80-10l-4-5h-8l-2 5" fill="none" stroke="#475569" stroke-width="1"/>
          <circle class="tj-feu" cx="92.5" cy="5" r="1.8" fill="#FEF3C7"/>
          <circle cx="-99" cy="5" r="1.5" fill="#EF4444"/>
        </g>
        <g fill="#1E293B">
          <rect x="-96" y="8" width="20" height="2.4" rx="1"/><rect x="-70" y="8" width="28" height="2.4" rx="1"/>
          <rect x="-36" y="8" width="28" height="2.4" rx="1"/><rect x="-2" y="8" width="28" height="2.4" rx="1"/>
          <rect x="32" y="8" width="28" height="2.4" rx="1"/><rect x="68" y="8" width="20" height="2.4" rx="1"/>
          <circle cx="-92" cy="11" r="2.1"/><circle cx="-80" cy="11" r="2.1"/><circle cx="-66" cy="11" r="2.1"/><circle cx="-46" cy="11" r="2.1"/>
          <circle cx="-32" cy="11" r="2.1"/><circle cx="-12" cy="11" r="2.1"/><circle cx="2" cy="11" r="2.1"/><circle cx="22" cy="11" r="2.1"/>
          <circle cx="36" cy="11" r="2.1"/><circle cx="56" cy="11" r="2.1"/><circle cx="72" cy="11" r="2.1"/><circle cx="84" cy="11" r="2.1"/>
        </g>
      </g>

      <!-- Folkestone : herbe sur les falaises blanches, phare -->
      <path class="tj-herbe" d="M0 88C40 84 100 86 152 94L154 100C100 93 40 92 0 96Z"/>
      <path class="tj-faisceau" d="M64 54L230 30V80Z" fill="url(#coupe-faisceau)"/>
      <g class="tj-phare-tour">
        <path d="M55 91L57.5 60H66.5L69 91Z" fill="url(#coupe-coque)" stroke="#94A3B8" stroke-width="0.8"/>
        <rect x="56" y="58" width="12" height="2.5" fill="#334155"/>
        <rect x="57.5" y="50" width="9" height="8" fill="#1E293B"/>
        <rect class="tj-phare-feu" x="59" y="51.5" width="6" height="5" rx="1" fill="#FDE68A"/>
        <path d="M56.5 50L62 44.5L67.5 50Z" fill="#1E293B"/>
        <rect x="52" y="86" width="20" height="6" rx="1" fill="url(#coupe-coque)" stroke="#94A3B8" stroke-width="0.8"/>
      </g>

      <!-- Calais : plage, dunes, ville avec beffroi et phare -->
      <path class="tj-plage" d="M792 152C820 149 846 146 872 144L872 149C846 151 820 154 794 157Z"/>
      <path class="tj-faisceau tj-faisceau-fr" d="M868 76L720 50V104Z" fill="url(#coupe-faisceau-g)"/>
      <g class="tj-ville">
        <path d="M884 142V118h14v24zM900 142V110h12v32zM914 142V122h16v20zM932 142V114h12v28zM946 142V120h14v22z" fill="url(#coupe-ville)"/>
        <path d="M918 122V84h8v38z" fill="url(#coupe-ville)"/>
        <path d="M917 84h10l-5-16z" fill="url(#coupe-ville)"/>
        <path d="M916 92h12v3h-12z" class="tj-ville-trait"/>
        <path d="M862 146V82l2-2h8l2 2v64z" fill="url(#coupe-coque)" stroke="#94A3B8" stroke-width="0.8"/>
        <rect x="863" y="72" width="10" height="9" fill="#1E293B"/>
        <rect class="tj-phare-feu" x="865" y="74" width="6" height="5" rx="1" fill="#FDE68A"/>
        <path d="M862.5 72L868 66L873.5 72Z" fill="#1E293B"/>
      </g>
      <g class="tj-fenetres">
        <rect x="887" y="122" width="3" height="3"/><rect x="892" y="130" width="3" height="3"/><rect x="903" y="114" width="3" height="3"/>
        <rect x="907" y="124" width="3" height="3"/><rect x="918" y="127" width="3" height="3"/><rect x="924" y="133" width="3" height="3"/>
        <rect x="935" y="118" width="3" height="3"/><rect x="939" y="128" width="3" height="3"/><rect x="950" y="124" width="3" height="3"/>
        <rect x="954" y="132" width="3" height="3"/><rect x="920.5" y="98" width="3" height="4"/>
      </g>
      <path class="tj-herbe" d="M872 144C900 141 930 139 960 138V145C930 146 900 148 872 150Z"/>
      <path class="tj-dune" d="M820 150C836 140 850 140 862 146C872 140 878 140 884 142V148H820Z"/>

      <!-- Bateaux : porte-conteneurs, ferry (avec son sillage), voilier ; bouée de la frontière -->
      <g transform="translate(320 150)"><g class="tj-cargo">
        <g fill="#2563EB"><rect x="-44" y="-12" width="13" height="8"/><rect x="-2" y="-20" width="13" height="8"/><rect x="26" y="-12" width="13" height="8"/></g>
        <g fill="#F59E0B"><rect x="-30" y="-12" width="13" height="8"/><rect x="12" y="-12" width="13" height="8"/><rect x="-30" y="-20" width="13" height="8"/></g>
        <g fill="#16A34A"><rect x="-16" y="-12" width="13" height="8"/><rect x="12" y="-20" width="13" height="8"/></g>
        <g fill="#DC2626"><rect x="-2" y="-12" width="13" height="8"/><rect x="-16" y="-20" width="13" height="8"/><rect x="40" y="-12" width="11" height="8"/></g>
        <path d="M-56-24h12v20h-12z" fill="url(#coupe-coque)" stroke="#94A3B8" stroke-width="0.6"/>
        <rect x="-54" y="-21" width="8" height="2" fill="#1E293B"/>
        <path d="M-54-24v-6h5v6z" fill="#334155"/>
        <path d="M-62-4H56L66-9L60 7H-58Z" fill="#7F1D1D"/>
        <path d="M-60 3H61L60 7H-58Z" fill="#450A0A"/>
      </g></g>
      <g transform="translate(640 150)"><g class="tj-ferry">
        <path class="tj-sillage" d="M60 4q24 3 60 1M58 7q30 4 70 3" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M-50-4V-17H34L44-4Z" fill="url(#coupe-coque)" stroke="#94A3B8" stroke-width="0.6"/>
        <path d="M-40-17V-26H16L24-17Z" fill="url(#coupe-coque)" stroke="#94A3B8" stroke-width="0.6"/>
        <g fill="#1E293B">
          <rect x="-46" y="-12" width="84" height="2.6" rx="1"/><rect x="-36" y="-22" width="50" height="2.6" rx="1"/>
          <path d="M-40-25l-3 4h4z"/>
        </g>
        <path d="M-16-26l2-10h10l2 10z" fill="#E2E8F0" stroke="#94A3B8" stroke-width="0.6"/>
        <rect x="-15" y="-34" width="12" height="3" fill="#0E7490"/>
        <path d="M-64-4H62L56 9H-54Z" fill="#1E3A5F"/>
        <path d="M-62-1H61L60 2H-60Z" fill="#FFFFFF" fill-opacity="0.9"/>
        <path d="M-56 6H57L56 9H-54Z" fill="#B91C1C"/>
      </g></g>
      <g transform="translate(748 150)"><g class="tj-voilier">
        <path d="M-12-2H12L8 5H-8Z" fill="url(#coupe-coque)" stroke="#64748B" stroke-width="0.8"/>
        <path d="M0-3V-30" stroke="#475569" stroke-width="1"/>
        <path d="M1-4V-29L14-5Z" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="0.6"/>
        <path d="M-1-5V-24L-10-6Z" fill="#E2E8F0" stroke="#CBD5E1" stroke-width="0.6"/>
      </g></g>
      <g transform="translate(480 152)"><g class="tj-bouee">
        <path d="M-6 4L-4-12H4L6 4Z" fill="#FBBF24" stroke="#B45309" stroke-width="0.8"/>
        <path d="M-6 4H6" stroke="#B45309" stroke-width="1.5"/>
        <path d="M0-12V-17" stroke="#334155" stroke-width="1.2"/>
        <path d="M-3.5-17L3.5-23M3.5-17L-3.5-23" stroke="#FBBF24" stroke-width="1.8" stroke-linecap="round"/>
        <circle class="tj-balise" cy="-26" r="2.2" fill="#FDE68A"/>
      </g></g>

      <!-- Mouettes -->
      <g class="tj-mouettes">
        <path class="tj-mouette" d="M410 66q5-4 9 0q4-4 9 0"/>
        <path class="tj-mouette tj-mouette-2" d="M440 80q4-3 7 0q3-3 7 0"/>
        <path class="tj-mouette" d="M640 100q3-3 6 0q3-3 6 0"/>
      </g>

      <!-- Étiquettes (noms propres) -->
      <g class="tj-etiquettes" filter="url(#coupe-ombre)">
        <g class="tj-lieu tj-lieu-uk" transform="translate(16 402)"><g class="tj-zoom">
          <rect class="tj-pilule" y="-40" width="176" height="40" rx="20"/>
          <rect class="tj-etiquette" x="8" y="-32" width="38" height="24" rx="12"/>
          <text class="tj-etiquette-texte" x="27" y="-15" text-anchor="middle">UK</text>
          <text class="tj-texte" x="56" y="-13">Folkestone</text>
        </g></g>
        <g class="tj-lieu tj-lieu-fr" transform="translate(944 402)"><g class="tj-zoom">
          <rect class="tj-pilule" x="-154" y="-40" width="154" height="40" rx="20"/>
          <rect class="tj-etiquette" x="-46" y="-32" width="38" height="24" rx="12"/>
          <text class="tj-etiquette-texte" x="-27" y="-15" text-anchor="middle">FR</text>
          <text class="tj-texte" x="-140" y="-13">Calais</text>
        </g></g>
      </g>

      <!-- Pastille de progression qui suit le Shuttle -->
      <g class="tj-progression" id="coupe-pastille"><g class="tj-zoom">
        <rect x="-34" y="-70" width="68" height="30" rx="15" fill="url(#coupe-loco)" filter="url(#coupe-ombre)"/>
        <path d="M-6-41l6 7 6-7z" fill="#4F46E5"/>
        <text id="coupe-pourcent" y="-49" text-anchor="middle">0 %</text>
      </g></g>
    </svg>`;

  function creerCoupe() {
    const hote = document.getElementById(config.coupeId);
    if (!hote) return;
    hote.innerHTML = COUPE_SVG;
    ui.coupe = hote;
    ui.coupeCarte = hote.closest('.trajet') || hote;
    ui.coupeTitre = hote.querySelector('#coupe-titre');
    ui.coupeChemin = hote.querySelector('#coupe-chemin');
    ui.coupeTrain = hote.querySelector('#coupe-train');
    ui.coupePastille = hote.querySelector('#coupe-pastille');
    ui.coupePourcent = hote.querySelector('#coupe-pourcent');
    ui.coupeFrontiere = hote.querySelector('#coupe-frontiere');
    ui.coupeSvg = hote.querySelector('svg');
    // Téléphone : dessin plus haut (les étiquettes passent sous la scène) et
    // --tj-k = taille d'une unité du dessin → étiquettes d'au moins 12 px.
    const petit = window.matchMedia('(max-width: 31.25rem)');
    const ajuster = () => {
      ui.coupeSvg.setAttribute('viewBox', petit.matches ? '0 0 960 560' : '0 0 960 420');
      const w = ui.coupeSvg.getBoundingClientRect().width;
      if (w) hote.style.setProperty('--tj-k', (960 / w).toFixed(3));
      if (typeof ui.coupeP === 'number') majCoupe(ui.coupeP);
    };
    if (window.ResizeObserver) new ResizeObserver(ajuster).observe(hote);
    petit.addEventListener('change', ajuster);
    ajuster();
    ui.coupeLegende = document.getElementById(config.coupeLegendeId);
    ui.coupeTextes = [...hote.querySelectorAll('[data-cle]')]; // textes de la scène (traduits)

    // Un repère par étape, placé sur le tunnel : il s'allume quand le Shuttle le dépasse
    const groupe = hote.querySelector('#coupe-reperes');
    const L = ui.coupeChemin.getTotalLength();
    ui.coupeReperes = config.etapes.map((e) => {
      const pt = ui.coupeChemin.getPointAtLength(MARGE_TUNNEL + (L - 2 * MARGE_TUNNEL) * (e.debut / 100));
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'tj-repere');
      g.setAttribute('transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`);
      g.innerHTML = '<circle class="tj-repere-halo" r="9"/><circle class="tj-repere-point" r="4.5"/>';
      groupe.append(g);
      return { g, debut: e.debut };
    });
    majCoupe(0);
  }

  // Place le Shuttle sur la courbe du tunnel selon la progression (0-100)
  function majCoupe(p) {
    if (!ui.coupe) return;
    ui.coupeP = p;
    const L = ui.coupeChemin.getTotalLength();
    if (L) {
      const d = MARGE_TUNNEL + (L - 2 * MARGE_TUNNEL) * (p / 100);
      const a = ui.coupeChemin.getPointAtLength(d);
      const b = ui.coupeChemin.getPointAtLength(Math.min(L, d + 1));
      const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      ui.coupeTrain.style.transform = `translate(${a.x.toFixed(1)}px, ${(a.y - 1).toFixed(1)}px) rotate(${angle.toFixed(2)}deg)`;
      ui.coupePastille.style.transform = `translate(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px)`;
      eviterFrontiere(a);
      ui.coupeChemin.style.strokeDasharray = `${p > 0 ? d.toFixed(1) : 0} ${Math.ceil(L)}`;
    }
    ui.coupePourcent.textContent = Math.round(p) + ' %';
    const actuelle = etat.actif ? etat.indexEtape : -1;
    ui.coupeReperes.forEach((r, i) => {
      r.g.classList.toggle('passe', (etat.actif || p >= 100) && p >= r.debut);
      r.g.classList.toggle('actuel', i === actuelle);
    });
    ui.coupeCarte.classList.toggle('trajet-en-route', etat.actif && p < 100); // le Shuttle roule
    ui.coupeCarte.classList.toggle('trajet-arrive', p >= 100);
    if (ui.coupeLangue !== langue) { // textes de la scène : seulement quand la langue change
      ui.coupeLangue = langue;
      ui.coupeTitre.textContent = t('trajet.description');
      ui.coupeTextes.forEach((el) => { el.textContent = t(el.dataset.cle); });
    }
    if (ui.coupeLegende) {
      ui.coupeLegende.textContent = p >= 100 ? t('trajet.arrive')
        : etat.actif ? t('trajet.enCours', { p: Math.round(p) })
        : t('trajet.attente');
    }
  }

  // La bulle du % (au-dessus du train) ne doit jamais toucher l'étiquette « UK | FR » :
  // quand elles se rapprochent, l'étiquette monte juste au-dessus de la bulle.
  function echelle(el) {
    const m = getComputedStyle(el).transform;
    return m && m !== 'none' ? new DOMMatrix(m).a : 1;
  }
  function eviterFrontiere(a) {
    if (!ui.coupeFrontiere) return;
    const zB = echelle(ui.coupePastille.querySelector('.tj-zoom'));
    const zF = echelle(ui.coupeFrontiere.querySelector('.tj-zoom'));
    const proche = Math.abs(a.x - 480) < 38 * zF + 34 * zB + 12;
    let decalage = 0;
    if (proche) {
      const hautBulle = a.y - 70 * zB;                       // haut de la bulle
      const centre = Math.max(14 * zF + 6, hautBulle - 6 - 20 * zF);
      decalage = Math.min(0, centre - 268);
    }
    ui.coupeFrontiere.style.transform = decalage ? `translateY(${decalage.toFixed(1)}px)` : '';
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

  function majBarre(p, restant) {
    majCoupe(p);
    ui.parcouru.style.width = p + '%';
    ui.train.style.left = p + '%';
    ui.reperesBarre.forEach((x) => x.r.classList.toggle('passe', etat.actif && p >= x.debut));
    ui.piste.setAttribute('aria-valuenow', String(Math.round(p)));

    if (restant > 0) {
      const total = Math.ceil(restant / 1000);
      const min = Math.floor(total / 60);
      const sec = total % 60;
      ui.temps.textContent = min > 0
        ? t('traversee.arriveeDansMin', { min, sec: String(sec).padStart(2, '0') })
        : t('traversee.arriveeDansSec', { sec });
    } else {
      ui.temps.textContent = t('traversee.arrive');
    }
    ui.piste.setAttribute('aria-valuetext',
      t('traversee.valeur', { p: Math.round(p), temps: ui.temps.textContent }));
  }

  function majBoutonDemarrer() {
    if (!ui.demarrer) return;
    ui.demarrer.disabled = etat.actif;
    traduire(ui.demarrer, etat.actif ? 'traversee.enCours' : 'traversee.demarrer');
  }

  function majBoutonArret(cle) {
    traduire(ui.arret, cle);
  }

  /* ------------------------------------------------------------------ */
  /* Moteur de la traversée                                              */
  /* ------------------------------------------------------------------ */

  function progression() {
    if (!etat.actif) return 0;
    return Math.min(100, ((Date.now() - etat.debut) / etat.duree) * 100);
  }

  function restantMs() {
    return Math.max(0, etat.debut + etat.duree - Date.now());
  }

  // Index de la dernière étape atteinte pour une position donnée.
  function indexEtapePour(p) {
    let index = -1;
    config.etapes.forEach((e, i) => { if (p >= e.debut) index = i; });
    return index;
  }

  function declencherEtape(index, p, rattrapage) {
    const e = config.etapes[index];
    const detail = { id: e.id, index, progression: p, rattrapage };

    traduire(ui.etape, 'etape.' + e.id);
    document.documentElement.dataset.etape = e.id; // le décor réagit (traversee.css)
    ui.etapeIcone.dataset.icone = ICONES['etape.' + e.id] || 'train';
    if (!rattrapage) animerClasse(ui.textes, 'traversee-change', 700); // petit rebond

    // Effet (langue, mode sombre…), puis toast — sauf pour les étapes
    // rejouées en rattrapage (reprise après rechargement, onglet en veille).
    const effet = EFFETS[e.id];
    Promise.resolve(effet ? effet(detail) : null)
      .catch((err) => console.error('[Traversée] Effet « ' + e.id + ' » :', err))
      .then(() => { if (!rattrapage) afficherToast('toast.' + e.id); });

    emettre('traversee:etape', detail);
  }

  function tick() {
    const p = progression();
    const restant = restantMs();
    majBarre(p, restant);
    emettre('traversee:progression', { progression: p, restantMs: restant });

    // Si l'onglet était en arrière-plan, plusieurs étapes ont pu être franchies :
    // on les rejoue toutes, dans l'ordre, pour que l'état final soit juste.
    const cible = indexEtapePour(p);
    while (etat.indexEtape < cible) {
      etat.indexEtape++;
      declencherEtape(etat.indexEtape, p, etat.indexEtape < cible);
    }

    if (p >= 100) terminer();
  }

  function lancer(reprise) {
    etat.actif = true;
    etat.indexEtape = -1;
    afficherBarre(true);
    majBoutonArret('traversee.arreter');
    majBoutonDemarrer();
    emettre('traversee:debut', { duree: etat.duree, reprise });
    tick();
    etat.minuterie = setInterval(tick, INTERVALLE_MS);
  }

  // Fait défiler la page jusqu'à la section « Votre trajet ».
  function allerAuTrajet() {
    const coupe = document.getElementById(config.coupeId);
    const section = coupe && (coupe.closest('section') || coupe);
    if (section) section.scrollIntoView({ behavior: mouvementReduit() ? 'auto' : 'smooth', block: 'start' });
  }

  function demarrer() {
    if (etat.actif) return;
    etat.debut = Date.now();
    etat.duree = config.dureeMs;
    ecrireStockage({ debut: etat.debut, duree: etat.duree });
    lancer(false);
  }

  // Retour à l'état normal : mode clair, langue d'origine.
  function retablir() {
    modeSombre(false);
    delete document.documentElement.dataset.etape;
    return changerLangue(config.langue);
  }

  function terminer() {
    clearInterval(etat.minuterie);
    etat.actif = false;
    ecrireStockage(null);
    retablir();
    majBoutonArret('traversee.fermer'); // la barre reste visible pour l'arrivée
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
      retablir().then(() => afficherToast('toast.arret'));
      emettre('traversee:arret', { progression: p });
    }
    afficherBarre(false);
    majBoutonDemarrer();
    majCoupe(0); // le Shuttle revient au départ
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
    const enregistrer = () => navigator.serviceWorker.register(chemin)
      .then((reg) => console.info('[Traversée] Service Worker actif, portée :', reg.scope))
      .catch((err) => console.error('[Traversée] Échec du Service Worker :', err));
    if (document.readyState === 'complete') enregistrer();
    else window.addEventListener('load', enregistrer);
  }

  /* ------------------------------------------------------------------ */
  /* Initialisation                                                      */
  /* ------------------------------------------------------------------ */

  async function init(options) {
    config = Object.assign({
      swPath: 'sw.js',
      banniereId: 'traversee-banniere',
      boutonId: 'traversee-demarrer',
      boutonSimulationId: 'traversee-simuler', // optionnel : bouton de démo
      statutId: 'traversee-statut',            // optionnel : pastille « En ligne / Hors ligne »
      coupeId: 'traversee-coupe',              // optionnel : dessin « Votre trajet »
      coupeLegendeId: 'traversee-coupe-legende',
      cibleRemous: 'main',          // zone qui tremble (jamais <body> : la barre fixe bougerait)
      dossierLangues: 'lang/',
      langue: 'fr',                 // langue de l'interface hors contrôle britannique
      langues: ['fr', 'en'],        // préchargées : bascule instantanée, même hors ligne
      dureeMs: 3 * 60 * 1000,
      etapes: ETAPES_PAR_DEFAUT
    }, options);
    config.dureeMs = lireDuree(config.dureeMs);
    config.etapes = config.etapes.slice().sort((a, b) => a.debut - b.debut);
    langue = config.langue;

    enregistrerServiceWorker(config.swPath);

    // Les deux langues sont chargées tout de suite et gardées en mémoire.
    const resultats = await Promise.allSettled(config.langues.map(chargerLangue));
    resultats.forEach((r, i) => {
      if (r.status === 'rejected') console.warn('[Traversée] Langue « ' + config.langues[i] + ' » non chargée :', r.reason);
    });

    creerBanniere();
    creerBarre();
    creerCoupe();
    creerToasts();
    window.addEventListener('offline', majReseau);
    window.addEventListener('online', majReseau);
    majReseau(); // page ouverte sans réseau → bannière tout de suite

    ui.demarrer = document.getElementById(config.boutonId);
    if (ui.demarrer) ui.demarrer.addEventListener('click', () => { demarrer(); allerAuTrajet(); });
    ui.simuler = document.getElementById(config.boutonSimulationId);
    if (ui.simuler) ui.simuler.addEventListener('click', () => simulerCoupure());
    majBoutonDemarrer();
    appliquerTraductions();
    reprendreSiBesoin();
  }

  window.Traversee = {
    init,
    demarrer,
    arreter,
    progression,
    changerLangue,
    t,
    icone: (cle) => ICONES[cle] || null,      // nom de l'icône d'un texte (ou null)
    iconeFin: (cle) => ICONES_FIN[cle] || null,
    creerIcone: icone,                        // <span class="ic" data-icone="…">
    miniTrain: () => MINI_TRAIN_SVG,          // dessin du petit Shuttle (SVG)
    ajouterAction: (el) => ui.actions.prepend(el), // bouton visible pendant la traversée
    simulerCoupure,
    alerte,
    estHorsLigne: () => reseau.horsLigne,
    langue: () => langue,
    etapes: () => config.etapes.slice(),
    etapeActuelle: () => (etat.indexEtape >= 0 ? config.etapes[etat.indexEtape] : null),
    estActive: () => etat.actif
  };
})();
