/*
 * Espace « Pause en famille » — regroupe les mini-jeux, 100 % hors ligne.
 *
 * - Titre « On joue pendant la traversée ? »
 * - Profil commun à tous les jeux : 🧒 Moussaillon (enfant) / 🧑 Capitaine (adulte)
 * - Une carte par jeu : illustration, durée, bouton Jouer, « Terminé · score »
 * - « Train de la famille » : chaque jeu terminé fait avancer le train
 *   et rapporte des étoiles (sauvegardé dans localStorage)
 *
 * Chaque jeu est dans son propre fichier (jeux/*.js) et s'enregistre ainsi :
 *   Jeu.enregistrer({
 *     id, emoji, couleur, titre, desc,        // titre/desc : clés de traduction
 *     duree: { moussaillon: 3, capitaine: 4 }, // minutes
 *     illustration: '<svg …>',
 *     creer(ctx, etatSauve) { …; return { rendre } }
 *   });
 * ctx : profil, zone, remplir(...enfants), t, el, melanger, texte, langue, donnees,
 *       annoncer(msg), sauver(etat), terminer({ score, max, etoiles, resume }), avecFocus(fn)
 *
 * Intégration (après traversee.js et les fichiers jeux/*.js) :
 *   Traversee.init({...}).then(() => Jeu.init());
 */
(function () {
  'use strict';

  const CLE_STOCKAGE = 'traversee-espace';
  const DUREE_ATTENTION = 10000; // bouton mis en avant à l'étape « pause-famille »
  const PROFILS = ['moussaillon', 'capitaine'];

  const definitions = [];             // jeux enregistrés, dans l'ordre des <script>
  const donnees = { questions: null, jeux: null };
  let config = null;
  let etat = null;                    // { profil, resultats: { id: {...} }, enCours: { id, profil, etat } }
  let vue = { nom: 'accueil' };       // accueil | jeu | fin
  let instance = null;                // jeu en cours d'affichage
  const ui = {};

  const t = (cle, vars) => (window.Traversee ? Traversee.t(cle, vars) : cle);
  const langue = () => (window.Traversee ? Traversee.langue() : 'fr');

  /* ------------------------------------------------------------------ */
  /* Outils partagés avec les jeux                                       */
  /* ------------------------------------------------------------------ */

  // el('button', { class: 'x', onclick: fn }, 'texte', autreElement)
  function el(balise, attrs, ...enfants) {
    const n = document.createElement(balise);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v === null || v === undefined || v === false) return;
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'class') n.className = v;
      else if (k === 'html') n.innerHTML = v; // uniquement pour nos illustrations SVG
      else n.setAttribute(k, v === true ? '' : v);
    });
    enfants.flat().forEach((c) => { if (c !== null && c !== undefined && c !== false) n.append(c); });
    return n;
  }

  // Remplace le contenu d'un élément en ignorant les null/false
  // (replaceChildren(null) afficherait le texte « null »).
  function remplir(noeud, ...enfants) {
    noeud.replaceChildren(...enfants.flat().filter((c) => c !== null && c !== undefined && c !== false));
  }

  function melanger(tableau) {
    const a = tableau.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Texte dans la langue active : { fr: …, en: … } → valeur
  function texte(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    return obj[langue()] !== undefined ? obj[langue()] : obj.fr;
  }

  // Ré-affiche puis remet le focus clavier sur le même élément (attribut data-focus).
  function avecFocus(fn) {
    const actif = document.activeElement;
    const cle = actif && ui.dialogue.contains(actif) && actif.dataset ? actif.dataset.focus : null;
    fn();
    if (cle) {
      const n = ui.dialogue.querySelector(`[data-focus="${CSS.escape(cle)}"]`);
      if (n) n.focus();
    }
  }

  function annoncer(message) {
    ui.annonce.textContent = '';
    setTimeout(() => { ui.annonce.textContent = message; }, 50); // relu même si identique
  }

  /* ------------------------------------------------------------------ */
  /* Sauvegarde                                                          */
  /* ------------------------------------------------------------------ */

  function etatInitial() {
    return { profil: 'moussaillon', resultats: {}, enCours: null };
  }

  function charger() {
    try {
      const e = JSON.parse(localStorage.getItem(CLE_STOCKAGE));
      if (e && e.resultats && PROFILS.includes(e.profil)) return Object.assign(etatInitial(), e);
    } catch (err) { /* sauvegarde illisible : on repart de zéro */ }
    return etatInitial();
  }

  function sauvegarder() {
    try { localStorage.setItem(CLE_STOCKAGE, JSON.stringify(etat)); } catch (e) { /* ignoré */ }
  }

  const definition = (id) => definitions.find((d) => d.id === id);
  const nbTermines = () => definitions.filter((d) => etat.resultats[d.id]).length;
  const etoilesTotal = () => definitions.reduce((s, d) => s + ((etat.resultats[d.id] || {}).etoiles || 0), 0);
  const etoilesTexte = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
  const resumeTexte = (r) => t(r.resume.cle, r.resume.vars);

  /* ------------------------------------------------------------------ */
  /* Fenêtre                                                             */
  /* ------------------------------------------------------------------ */

  function creerDialogue() {
    ui.dialogue = el('dialog', { class: 'espace', 'aria-labelledby': 'espace-titre' });

    ui.titre = el('h2', { id: 'espace-titre', tabindex: '-1' });
    ui.fermer = el('button', {
      class: 'espace-fermer', type: 'button', 'data-i18n-aria-label': 'espace.fermer',
      'aria-label': t('espace.fermer'), onclick: () => ui.dialogue.close()
    }, '✖');
    const entete = el('header', { class: 'espace-entete' }, ui.titre, ui.fermer);

    // Messages de la traversée relayés ici (la page derrière la fenêtre est inerte)
    ui.info = el('p', { class: 'espace-info', role: 'status', 'aria-live': 'polite' });
    // Annonces des jeux pour les lecteurs d'écran (invisible, toujours présente)
    ui.annonce = el('p', { class: 'sr-only', role: 'status', 'aria-live': 'polite' });
    ui.contenu = el('div', { class: 'espace-contenu' });

    // Train de la famille (éléments persistants → le train glisse en douceur)
    ui.trainTitre = el('p', { class: 'espace-train-titre' });
    ui.trainEtoiles = el('p', { class: 'espace-train-etoiles' });
    ui.voieFaite = el('div', { class: 'espace-voie-faite' });
    ui.gares = el('div', { class: 'espace-gares' });
    ui.loco = el('span', { class: 'espace-loco' }, '🚂');
    ui.train = el('footer', { class: 'espace-train' },
      el('div', { class: 'espace-train-textes' }, ui.trainTitre, ui.trainEtoiles),
      el('div', { class: 'espace-voie', 'aria-hidden': 'true' }, ui.voieFaite, ui.gares, ui.loco));

    ui.dialogue.append(entete, ui.info, ui.annonce, ui.contenu, ui.train);
    document.body.append(ui.dialogue);
  }

  function majTitre(cle) {
    ui.titre.dataset.i18n = cle;
    ui.titre.textContent = t(cle);
  }

  function majTrain() {
    const total = definitions.length;
    const n = nbTermines();
    const pct = total ? (n / total) * 100 : 0;
    ui.trainTitre.textContent = n === total ? t('espace.trainArrive') : t('espace.train', { n, total });
    ui.trainEtoiles.textContent = t('espace.trainEtoiles', { n: etoilesTotal(), max: total * 3 });
    ui.voieFaite.style.width = pct + '%';
    ui.loco.style.left = pct + '%';
    ui.gares.replaceChildren(...definitions.map((d, i) => el('span', {
      class: 'espace-gare' + (etat.resultats[d.id] ? ' espace-gare-faite' : ''),
      style: `left:${((i + 1) / total) * 100}%`
    }, d.emoji)));
  }

  /* ------------------------------------------------------------------ */
  /* Accueil : profil + cartes                                           */
  /* ------------------------------------------------------------------ */

  function rendreAccueil() {
    majTitre('espace.titre');

    const profils = el('fieldset', { class: 'espace-profils' },
      el('legend', null, t('espace.profilLegende')),
      PROFILS.map((p) => el('label', { class: 'espace-profil' },
        el('input', {
          type: 'radio', name: 'espace-profil', value: p, checked: etat.profil === p,
          'data-focus': 'profil-' + p,
          onchange: () => { etat.profil = p; sauvegarder(); avecFocus(rendreAccueil); }
        }),
        el('span', { class: 'espace-profil-nom' }, t('espace.' + p)),
        el('span', { class: 'espace-profil-desc' }, t('espace.' + p + 'Desc')))));

    const cartes = el('ul', { class: 'espace-cartes' }, definitions.map(carte));

    const raz = Object.keys(etat.resultats).length || etat.enCours
      ? el('button', { type: 'button', class: 'traversee-lien espace-raz', 'data-focus': 'raz', onclick: toutRecommencer }, t('espace.raz'))
      : null;

    remplir(ui.contenu, el('p', { class: 'espace-intro' }, t('espace.intro')), profils, cartes, raz);
  }

  function carte(d) {
    const r = etat.resultats[d.id];
    const enCours = etat.enCours && etat.enCours.id === d.id;
    const titre = t(d.titre);
    const action = enCours ? 'continuer' : r ? 'rejouer' : 'jouer';

    return el('li', { class: `espace-carte espace-couleur-${d.couleur}` + (r ? ' espace-carte-faite' : '') },
      el('div', { class: 'espace-illu', 'aria-hidden': 'true', html: d.illustration }),
      el('h3', null, titre),
      el('p', { class: 'espace-carte-desc' }, t(d.desc)),
      el('p', { class: 'espace-duree' }, t('espace.duree', { min: d.duree[etat.profil] })),
      r ? el('p', { class: 'espace-termine' },
        t('espace.termine', { resume: resumeTexte(r) }), ' ',
        el('span', { class: 'espace-etoiles', role: 'img', 'aria-label': t('espace.etoiles', { n: r.etoiles }) }, etoilesTexte(r.etoiles)))
        : null,
      el('button', {
        type: 'button', class: 'traversee-bouton espace-jouer', 'data-focus': 'jouer-' + d.id,
        'aria-label': t('espace.' + action + 'A', { jeu: titre }),
        onclick: () => (enCours ? lancerJeu(d.id, etat.enCours.etat) : lancerJeu(d.id))
      }, t('espace.' + action)));
  }

  function toutRecommencer() {
    if (!window.confirm(t('espace.confirmerRaz'))) return;
    etat = Object.assign(etatInitial(), { profil: etat.profil });
    sauvegarder();
    majTrain();
    rendreAccueil();
    ui.titre.focus();
  }

  /* ------------------------------------------------------------------ */
  /* Jeu en cours                                                        */
  /* ------------------------------------------------------------------ */

  function lancerJeu(id, etatSauve) {
    const d = definition(id);
    if (!etatSauve) etat.enCours = { id, profil: etat.profil, etat: null };
    sauvegarder();
    vue = { nom: 'jeu', id };

    ui.barreJeu = el('div', { class: 'espace-barre-jeu' });
    ui.zone = el('div', { class: 'espace-zone' });
    ui.contenu.replaceChildren(ui.barreJeu, ui.zone);
    rendreBarreJeu();

    const ctx = {
      profil: etat.enCours.profil,
      zone: ui.zone,
      t, el, melanger, texte, langue, donnees, annoncer, avecFocus,
      remplir: (...enfants) => remplir(ui.zone, ...enfants),
      sauver: (e) => {
        if (etat.enCours && etat.enCours.id === id) { etat.enCours.etat = e; sauvegarder(); }
      },
      // Si le joueur a déjà quitté ce jeu (fin différée), on enregistre sans changer d'écran.
      terminer: (res) => terminerJeu(d, res, vue.nom === 'jeu' && vue.id === id)
    };
    instance = d.creer(ctx, etatSauve || null);
    ui.titre.focus(); // le lecteur d'écran lit le nom du jeu, puis la consigne
  }

  function rendreBarreJeu() {
    const d = definition(vue.id);
    majTitre(d.titre);
    ui.barreJeu.replaceChildren(
      el('button', { type: 'button', class: 'traversee-lien espace-retour', 'data-focus': 'retour', onclick: retourAccueil }, t('espace.retour')),
      el('p', { class: 'espace-badge' }, t('espace.profilActuel', { profil: t('espace.' + etat.enCours.profil) })));
  }

  // La partie reste sauvegardée : la carte affichera « Continuer ».
  function retourAccueil() {
    vue = { nom: 'accueil' };
    instance = null;
    rendreAccueil();
    ui.titre.focus();
  }

  function terminerJeu(d, res, afficher) {
    const ancien = etat.resultats[d.id];
    if (!ancien || res.etoiles >= ancien.etoiles) { // on garde le meilleur résultat
      etat.resultats[d.id] = { score: res.score, max: res.max, etoiles: res.etoiles, resume: res.resume };
    }
    if (etat.enCours && etat.enCours.id === d.id) etat.enCours = null;
    sauvegarder();
    majTrain();
    if (afficher) {
      vue = { nom: 'fin', id: d.id, res, premiere: !ancien };
      instance = null;
      rendreFin();
    } else if (vue.nom === 'accueil' && ui.dialogue.open) {
      avecFocus(rendreAccueil);
    }
  }

  function rendreFin() {
    const d = definition(vue.id);
    const res = vue.res;
    majTitre(d.titre);
    const titre = el('h3', { class: 'espace-fin-titre', tabindex: '-1' }, t('espace.finTitre'));
    ui.contenu.replaceChildren(el('div', { class: `espace-fin espace-couleur-${d.couleur}` },
      el('div', { class: 'espace-illu', 'aria-hidden': 'true', html: d.illustration }),
      titre,
      el('p', { class: 'espace-fin-score' }, t('espace.termine', { resume: t(res.resume.cle, res.resume.vars) })),
      el('p', { class: 'espace-etoiles espace-etoiles-grandes', role: 'img', 'aria-label': t('espace.etoiles', { n: res.etoiles }) },
        etoilesTexte(res.etoiles)),
      el('p', null, t(vue.premiere ? 'espace.finTrain' : 'espace.finDejaFait')),
      el('div', { class: 'espace-fin-boutons' },
        el('button', { type: 'button', class: 'traversee-bouton', 'data-focus': 'fin-retour', onclick: retourAccueil }, t('espace.retour')),
        el('button', { type: 'button', class: 'traversee-bouton espace-secondaire', 'data-focus': 'fin-rejouer', onclick: () => lancerJeu(d.id) }, t('espace.rejouer')))));
    titre.focus();
  }

  /* ------------------------------------------------------------------ */
  /* Affichage selon la vue (ouverture, changement de langue)            */
  /* ------------------------------------------------------------------ */

  function rendreVue() {
    if (!donnees.questions || !donnees.jeux) {
      majTitre('espace.titre');
      ui.contenu.replaceChildren(el('p', null, t('espace.indisponible')));
      return;
    }
    majTrain();
    if (vue.nom === 'jeu' && instance) { rendreBarreJeu(); instance.rendre(); }
    else if (vue.nom === 'fin') rendreFin();
    else rendreAccueil();
  }

  function ouvrir() {
    ui.info.textContent = '';
    ui.ouvrir.classList.remove('jeu-attention');
    if (!ui.dialogue.open) ui.dialogue.showModal();
    rendreVue();
    ui.titre.focus();
  }

  /* ------------------------------------------------------------------ */
  /* Initialisation                                                      */
  /* ------------------------------------------------------------------ */

  async function chargerJSON(url) {
    const reponse = await fetch(url);
    if (!reponse.ok) throw new Error('HTTP ' + reponse.status + ' ' + url);
    return reponse.json();
  }

  async function init(options) {
    config = Object.assign({
      questions: 'data/questions.json',
      jeux: 'data/jeux.json'
    }, options);

    try {
      [donnees.questions, donnees.jeux] = await Promise.all([chargerJSON(config.questions), chargerJSON(config.jeux)]);
    } catch (err) {
      console.warn('[Jeu] Données non chargées :', err);
    }
    etat = charger();
    if (etat.enCours && !definition(etat.enCours.id)) etat.enCours = null;

    creerDialogue();

    // Bouton « 🎲 Pause en famille » dans la barre de traversée
    ui.ouvrir = el('button', {
      type: 'button', class: 'traversee-bouton jeu-bouton-ouvrir', 'data-i18n': 'espace.ouvrir', onclick: ouvrir
    }, t('espace.ouvrir'));
    if (window.Traversee && Traversee.ajouterAction) Traversee.ajouterAction(ui.ouvrir);
    else document.body.append(ui.ouvrir);

    // Contrôle britannique / retour en France : on retraduit l'écran ouvert.
    document.addEventListener('traversee:langue', () => {
      if (ui.dialogue.open) avecFocus(rendreVue);
    });

    document.addEventListener('traversee:etape', (e) => {
      if (e.detail.rattrapage) return;
      if (e.detail.id === 'pause-famille' && !ui.dialogue.open) {
        ui.ouvrir.classList.add('jeu-attention');
        setTimeout(() => ui.ouvrir.classList.remove('jeu-attention'), DUREE_ATTENTION);
      }
      if (ui.dialogue.open) {
        // petit délai : laisse l'effet (changement de langue) s'appliquer d'abord
        setTimeout(() => { ui.info.textContent = t('toast.' + e.detail.id); }, 50);
      }
    });
  }

  window.Jeu = {
    init,
    ouvrir,
    enregistrer: (def) => definitions.push(def)
  };
})();
