/*
 * Module « Traversée sous la Manche »
 *
 * Intégration dans un autre projet :
 *   <link rel="stylesheet" href="traversee.css">
 *   <main> … </main>   ← zone qui tremble pendant les remous (option cibleRemous)
 *   <button id="traversee-demarrer" class="traversee-bouton" type="button"
 *           data-i18n="traversee.demarrer">🚆 Mode Traversée</button>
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
    'remous': (detail) => { if (!detail.rattrapage) secouer(); },
    'entree-tunnel': () => modeSombre(true),
    'controle-uk': () => changerLangue('en'),
    'sortie-tunnel': () => { modeSombre(false); return changerLangue(config.langue); }
  };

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

  function appliquerTraductions() {
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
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
  }

  function afficherToast(cle) {
    if (!existe(cle)) return;
    clearTimeout(ui.minuterieToast);
    ui.toasts.replaceChildren(); // un seul message à la fois : plus clair
    const toast = creer('p', 'traversee-toast', cle);
    toast.textContent = t(cle);
    ui.toasts.append(toast);
    ui.minuterieToast = setTimeout(() => toast.remove(), DUREE_TOAST);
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

  function modeSombre(actif) {
    document.documentElement.classList.toggle('traversee-sombre', actif);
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

  function afficherBanniere(cle, etatReseau) {
    clearTimeout(ui.minuterieBanniere);
    ui.banniere.dataset.i18n = cle; // retraduite si la langue change
    ui.banniere.textContent = t(cle);
    ui.banniere.dataset.etat = etatReseau; // "hors-ligne" | "en-ligne"
    ui.banniere.hidden = false;
  }

  // État du réseau = vraie détection (online/offline) OU coupure simulée (démo).
  const reseau = { horsLigne: false, simule: false };

  function majReseau() {
    const horsLigne = reseau.simule || !navigator.onLine;
    if (horsLigne === reseau.horsLigne) return;
    reseau.horsLigne = horsLigne;
    document.documentElement.classList.toggle('traversee-hors-ligne', horsLigne);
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
      ui.simuler.dataset.i18n = reseau.simule ? 'demo.retablir' : 'demo.simulerCoupure';
      ui.simuler.textContent = t(ui.simuler.dataset.i18n);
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
    const textes = creer('div', 'traversee-textes');
    ui.etape = creer('p', 'traversee-etape');
    ui.temps = creer('p', 'traversee-temps');
    textes.append(ui.etape, ui.temps);
    ui.arret = creer('button', 'traversee-bouton traversee-bouton-arret', 'traversee.arreter');
    ui.arret.type = 'button';
    ui.arret.addEventListener('click', arreter);
    // Emplacement pour les boutons d'autres modules (ex. jeu.js) : Traversee.ajouterAction(el)
    ui.actions = creer('div', 'traversee-actions');
    ui.actions.append(ui.arret);
    infos.append(textes, ui.actions);

    // Ligne 2 : UK Folkestone ——🚆—— Calais FR (noms propres : non traduits)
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
    ui.parcouru = creer('div', 'traversee-parcouru');
    ui.train = creer('span', 'traversee-train');
    ui.train.textContent = '🚆';
    ui.train.setAttribute('aria-hidden', 'true');
    ui.piste.append(ui.parcouru, ui.train);

    trajet.append(depart, ui.piste, arrivee);
    barre.append(infos, trajet);
    document.body.append(barre);
    ui.barre = barre;

    // Lumières décoratives du tunnel (visibles seulement en mode sombre)
    const lumieres = creer('div', 'traversee-lumieres');
    lumieres.setAttribute('aria-hidden', 'true');
    document.body.append(lumieres);

    // La page garde un espace en bas de la hauteur de la barre : rien n'est caché.
    if ('ResizeObserver' in window) {
      new ResizeObserver(majEspaceBas).observe(barre);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Carte « Votre trajet » : coupe de la Manche (optionnelle)           */
  /* Il suffit d'un élément #traversee-coupe dans la page.               */
  /* Couleurs : classes .tj-* (traversee.css), version nuit incluse.     */
  /* ------------------------------------------------------------------ */

  const COUPE_SVG = `
    <svg viewBox="0 0 800 330" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="coupe-titre">
      <title id="coupe-titre"></title>
      <defs>
        <linearGradient id="coupe-lumiere" x1="0" x2="1">
          <stop offset="0" stop-color="#FFD873" stop-opacity="0.9"/>
          <stop offset="1" stop-color="#FFD873" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <rect class="tj-ciel" width="800" height="330"/>
      <circle class="tj-soleil" cx="560" cy="58" r="30"/>

      <!-- Fond marin et sous-sol (sable) -->
      <path class="tj-fond-marin" d="M0 165L150 192C260 214 520 214 640 182L800 152V330H0Z"/>
      <!-- Mer -->
      <path class="tj-mer" d="M140 130H648V182C520 214 260 214 150 192Z"/>
      <path class="tj-vague" d="M170 132q12-8 24 0t24 0 24 0M290 146q12-8 24 0t24 0M420 134q12-8 24 0t24 0 24 0M560 148q12-8 24 0t24 0"/>

      <!-- Falaises blanches de Folkestone (UK) -->
      <path class="tj-falaise" d="M0 76H122L132 96L140 132L150 192L0 165Z"/>
      <path class="tj-falaise-ligne" d="M40 100l6 30M78 96l-4 34M108 104l6 28"/>
      <path class="tj-herbe" d="M0 66Q62 58 124 68L133 82Q70 76 0 82Z"/>
      <!-- Côte de Calais (FR) -->
      <path class="tj-cote" d="M640 132C690 122 742 108 800 102V152L640 182Z"/>

      <!-- Petit voilier -->
      <g>
        <path d="M276 125H326L316 138H286Z" fill="#FFFFFF" stroke="#127A93" stroke-width="3" stroke-linejoin="round"/>
        <path d="M301 123V84L330 120Z" fill="#FFFFFF" stroke="#127A93" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M298 123V94L279 120Z" fill="#F6D9A8" stroke="#127A93" stroke-width="2.5" stroke-linejoin="round"/>
      </g>
      <!-- Poissons corail -->
      <g fill="#F59E6B">
        <ellipse cx="420" cy="168" rx="13" ry="7"/><path d="M406 168l-10-7v14z"/>
        <ellipse cx="520" cy="158" rx="10" ry="5.5"/><path d="M531 158l8-5v10z"/>
      </g>

      <!-- Tunnel sous le fond marin -->
      <path class="tj-tunnel-bord" d="M60 248C210 292 590 292 740 238"/>
      <path class="tj-tunnel" d="M60 248C210 292 590 292 740 238"/>
      <path class="tj-tunnel-fait" id="coupe-chemin" d="M60 248C210 292 590 292 740 238" style="stroke-dasharray:0 2000"/>

      <!-- Le Shuttle (dessiné horizontalement, centré sur 0,0, il avance vers la droite) -->
      <g class="tj-train" id="coupe-train">
        <path d="M62 1L130-18V20Z" fill="url(#coupe-lumiere)"/>
        <g stroke="#127A93" stroke-width="2.5">
          <rect x="-64" y="-12" width="40" height="22" rx="5" fill="#FFFFFF"/>
          <rect x="-20" y="-12" width="40" height="22" rx="5" fill="#FFFFFF"/>
        </g>
        <g fill="#BEE0F5" stroke="#127A93" stroke-width="1.5">
          <rect x="-58" y="-8" width="11" height="7" rx="1.5"/><rect x="-41" y="-8" width="11" height="7" rx="1.5"/>
          <rect x="-14" y="-8" width="11" height="7" rx="1.5"/><rect x="3" y="-8" width="11" height="7" rx="1.5"/>
        </g>
        <g fill="#F59E6B">
          <rect x="-62.5" y="2" width="37" height="3.5"/><rect x="-18.5" y="2" width="37" height="3.5"/>
        </g>
        <path d="M-24-1H-20M20-1H24" stroke="#127A93" stroke-width="3"/>
        <!-- Locomotive : nez arrondi, pare-brise, phare -->
        <path d="M24-12H44C56-12 63-3 63 4V10H24Z" fill="#127A93"/>
        <path d="M46-9C53-8 58-3 59 1H46Z" fill="#BEE0F5"/>
        <rect x="24" y="2" width="26" height="3.5" fill="#F59E6B"/>
        <circle cx="59" cy="6" r="2.8" fill="#FFD873"/>
        <g fill="#1F3A4D">
          <circle cx="-54" cy="12" r="3.2"/><circle cx="-34" cy="12" r="3.2"/>
          <circle cx="-10" cy="12" r="3.2"/><circle cx="10" cy="12" r="3.2"/>
          <circle cx="32" cy="12" r="3.2"/><circle cx="52" cy="12" r="3.2"/>
        </g>
      </g>

      <!-- Étiquettes (noms propres) -->
      <g class="tj-texte">
        <rect x="12" y="20" width="34" height="22" rx="11" fill="#F6D9A8"/>
        <text x="29" y="36" font-size="13" text-anchor="middle" fill="#6E4515">UK</text>
        <text x="54" y="37" font-size="17">Folkestone</text>
        <rect x="754" y="56" width="34" height="22" rx="11" fill="#F6D9A8"/>
        <text x="771" y="72" font-size="13" text-anchor="middle" fill="#6E4515">FR</text>
        <text x="746" y="73" font-size="17" text-anchor="end">Calais</text>
      </g>
    </svg>`;

  function creerCoupe() {
    const hote = document.getElementById(config.coupeId);
    if (!hote) return;
    hote.innerHTML = COUPE_SVG;
    ui.coupe = hote;
    ui.coupeTitre = hote.querySelector('#coupe-titre');
    ui.coupeChemin = hote.querySelector('#coupe-chemin');
    ui.coupeTrain = hote.querySelector('#coupe-train');
    ui.coupeLegende = document.getElementById(config.coupeLegendeId);
    majCoupe(0);
  }

  // Place le Shuttle sur la courbe du tunnel selon la progression (0-100)
  function majCoupe(p) {
    if (!ui.coupe) return;
    ui.coupeP = p;
    const L = ui.coupeChemin.getTotalLength();
    if (L) {
      const marge = 66; // le Shuttle reste entièrement dans le tunnel
      const d = marge + (L - 2 * marge) * (p / 100);
      const a = ui.coupeChemin.getPointAtLength(d);
      const b = ui.coupeChemin.getPointAtLength(Math.min(L, d + 1));
      const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      ui.coupeTrain.style.transform = `translate(${a.x.toFixed(1)}px, ${(a.y - 1).toFixed(1)}px) rotate(${angle.toFixed(2)}deg)`;
      ui.coupeChemin.style.strokeDasharray = `${p > 0 ? d.toFixed(1) : 0} ${Math.ceil(L)}`;
    }
    ui.coupeTitre.textContent = t('trajet.description');
    if (ui.coupeLegende) {
      ui.coupeLegende.textContent = p >= 100 ? t('trajet.arrive')
        : etat.actif ? t('trajet.enCours', { p: Math.round(p) })
        : t('trajet.attente');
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

  function majBarre(p, restant) {
    majCoupe(p);
    ui.parcouru.style.width = p + '%';
    ui.train.style.left = p + '%';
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
    ui.demarrer.dataset.i18n = etat.actif ? 'traversee.enCours' : 'traversee.demarrer';
    ui.demarrer.textContent = t(ui.demarrer.dataset.i18n);
  }

  function majBoutonArret(cle) {
    ui.arret.dataset.i18n = cle;
    ui.arret.textContent = t(cle);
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

    ui.etape.dataset.i18n = 'etape.' + e.id;
    ui.etape.textContent = t('etape.' + e.id);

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
    if (ui.demarrer) ui.demarrer.addEventListener('click', demarrer);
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
    ajouterAction: (el) => ui.actions.prepend(el), // bouton visible pendant la traversée
    simulerCoupure,
    estHorsLigne: () => reseau.horsLigne,
    langue: () => langue,
    etapes: () => config.etapes.slice(),
    etapeActuelle: () => (etat.indexEtape >= 0 ? config.etapes[etat.indexEtape] : null),
    estActive: () => etat.actif
  };
})();
