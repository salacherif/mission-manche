/*
 * Mini-jeu « Pause en famille » — quiz coopératif, 100 % hors ligne.
 *
 * - Pour chaque question, la famille choisit qui répond :
 *   🧒 Moussaillon (enfant) ou 🧑 Capitaine (adulte).
 * - Chaque bonne réponse accroche un wagon au « train de la famille » :
 *   tout le monde gagne ensemble, il n'y a pas de perdant.
 * - Questions dans data/questions.json (FR + EN, en cache via sw.js).
 * - Suit la langue active de Traversee (anglais au contrôle britannique).
 * - Partie sauvegardée dans localStorage : on reprend où on s'était arrêté.
 *
 * Intégration (après traversee.js) :
 *   Traversee.init({...}).then(() => Jeu.init({ questions: 'data/questions.json' }));
 */
(function () {
  'use strict';

  const CLE_STOCKAGE = 'traversee-jeu';
  const DUREE_ATTENTION = 10000; // le bouton est mis en avant à l'étape « pause-famille »

  let config = null;
  let questions = null;       // { moussaillon: [...], capitaine: [...] }
  let etat = null;            // partie en cours (sauvegardée)
  const ui = {};

  const t = (cle, vars) => (window.Traversee ? Traversee.t(cle, vars) : cle);
  const langue = () => (window.Traversee ? Traversee.langue() : 'fr');

  /* ------------------------------------------------------------------ */
  /* État de la partie                                                   */
  /* ------------------------------------------------------------------ */

  function nouvellePartie(utilisees) {
    return {
      numero: 1,               // question en cours (1 … nbQuestions)
      score: 0,                // nombre de wagons accrochés
      phase: 'profil',         // profil → question → reponse → … → fin
      profil: null,            // 'moussaillon' | 'capitaine'
      questionId: null,
      ordre: null,             // ordre d'affichage des choix (mélangés)
      choix: null,             // index (d'origine) choisi
      utilisees: utilisees || { moussaillon: [], capitaine: [] } // évite les répétitions
    };
  }

  function sauvegarder() {
    try { localStorage.setItem(CLE_STOCKAGE, JSON.stringify(etat)); } catch (e) { /* ignoré */ }
  }

  function charger() {
    try {
      const e = JSON.parse(localStorage.getItem(CLE_STOCKAGE));
      if (e && e.phase && (e.phase === 'profil' || e.phase === 'fin' || trouver(e.questionId))) return e;
    } catch (err) { /* sauvegarde illisible : nouvelle partie */ }
    return nouvellePartie();
  }

  function trouver(id) {
    for (const niveau of Object.keys(questions)) {
      const q = questions[niveau].find((x) => x.id === id);
      if (q) return q;
    }
    return null;
  }

  function texte(q) {
    return q[langue()] || q.fr;
  }

  function melanger(n) {
    const a = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function tirerQuestion(profil) {
    const pool = questions[profil];
    let dispo = pool.filter((q) => !etat.utilisees[profil].includes(q.id));
    if (!dispo.length) { // toutes posées : on recommence le paquet
      etat.utilisees[profil] = [];
      dispo = pool.slice();
    }
    const q = dispo[Math.floor(Math.random() * dispo.length)];
    etat.utilisees[profil].push(q.id);
    return q;
  }

  /* ------------------------------------------------------------------ */
  /* Actions du joueur                                                   */
  /* ------------------------------------------------------------------ */

  function choisirProfil(profil) {
    const q = tirerQuestion(profil);
    Object.assign(etat, {
      profil, questionId: q.id, ordre: melanger(texte(q).choix.length), choix: null, phase: 'question'
    });
    sauvegarder();
    rendre('titre');
  }

  function repondre(index) {
    if (etat.phase !== 'question') return;
    const q = trouver(etat.questionId);
    etat.choix = index;
    if (index === q.bonne) etat.score++;
    etat.phase = 'reponse';
    sauvegarder();
    rendre('suivant');
  }

  function suivant() {
    if (etat.numero >= config.nbQuestions) {
      etat.phase = 'fin';
    } else {
      etat.numero++;
      Object.assign(etat, { phase: 'profil', profil: null, questionId: null, ordre: null, choix: null });
    }
    sauvegarder();
    rendre('titre');
  }

  function rejouer() {
    etat = nouvellePartie(etat.utilisees);
    sauvegarder();
    rendre('titre');
  }

  /* ------------------------------------------------------------------ */
  /* Affichage                                                           */
  /* ------------------------------------------------------------------ */

  // el('button', { class: 'x', onclick: fn }, 'texte', autreElement)
  function el(balise, attrs, ...enfants) {
    const n = document.createElement(balise);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v === null || v === undefined || v === false) return;
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'class') n.className = v;
      else n.setAttribute(k, v === true ? '' : v);
    });
    enfants.flat().forEach((c) => { if (c !== null && c !== undefined) n.append(c); });
    return n;
  }

  function creerDialogue() {
    ui.dialogue = el('dialog', { class: 'jeu', 'aria-labelledby': 'jeu-titre' });

    ui.fermer = el('button', {
      class: 'jeu-fermer', type: 'button', 'data-i18n-aria-label': 'jeu.fermer',
      'aria-label': t('jeu.fermer'), onclick: () => ui.dialogue.close()
    }, '✖');
    ui.titre = el('h2', { id: 'jeu-titre', 'data-i18n': 'jeu.titre' }, t('jeu.titre'));
    const entete = el('div', { class: 'jeu-entete' }, ui.titre, ui.fermer);

    // Annonces de la traversée pendant le jeu (la page derrière est inerte)
    ui.info = el('p', { class: 'jeu-info', role: 'status', 'aria-live': 'polite' });
    ui.train = el('div', { class: 'jeu-train-zone' });
    ui.corps = el('div', { class: 'jeu-corps' });
    // Résultat de chaque réponse : lu par les lecteurs d'écran
    ui.retour = el('div', { class: 'jeu-retour', role: 'status', 'aria-live': 'polite' });
    ui.pied = el('div', { class: 'jeu-pied' });

    ui.dialogue.append(entete, ui.info, ui.train, ui.corps, ui.retour, ui.pied);
    document.body.append(ui.dialogue);
  }

  function rendreTrain() {
    const total = config.nbQuestions;
    const wagons = [];
    for (let i = 0; i < total; i++) {
      wagons.push(el('span', { class: i < etat.score ? 'jeu-wagon jeu-wagon-plein' : 'jeu-wagon' },
        i < etat.score ? '🚃' : ''));
    }
    ui.train.replaceChildren(
      el('div', { class: 'jeu-train', 'aria-hidden': 'true' },
        el('span', { class: 'jeu-loco' }, '🚂'), wagons, el('span', { class: 'jeu-drapeau' }, '🏁')),
      el('p', { class: 'jeu-train-texte' }, t('jeu.train', { score: etat.score, total }))
    );
  }

  function rendreProfil() {
    const titre = el('h3', { tabindex: '-1' }, t('jeu.choisirProfil', { n: etat.numero, total: config.nbQuestions }));
    const bouton = (profil) => el('button', {
      type: 'button', class: 'jeu-profil jeu-profil-' + profil, onclick: () => choisirProfil(profil)
    },
      el('span', { class: 'jeu-profil-nom' }, t('jeu.' + profil)),
      el('span', { class: 'jeu-profil-desc' }, t('jeu.' + profil + 'Desc')));
    ui.corps.replaceChildren(titre, el('div', { class: 'jeu-profils' }, bouton('moussaillon'), bouton('capitaine')));
    return titre;
  }

  function rendreQuestion() {
    const q = trouver(etat.questionId);
    const tq = texte(q);
    const repondu = etat.phase === 'reponse';
    const enfant = etat.profil === 'moussaillon';

    const info = el('p', { class: 'jeu-numero' },
      t('jeu.question', { n: etat.numero, total: config.nbQuestions }) + ' · ' + t('jeu.' + etat.profil));
    const titre = el('h3', { id: 'jeu-question', class: 'jeu-question', tabindex: '-1' }, tq.question);

    const choix = etat.ordre.map((i) => {
      let classe = 'jeu-choix';
      let prefixe = '';
      if (repondu && i === q.bonne) { classe += ' jeu-choix-bon'; prefixe = '✅ '; }
      else if (repondu && i === etat.choix) { classe += ' jeu-choix-faux'; prefixe = '❌ '; }
      return el('button', {
        type: 'button', class: classe, disabled: repondu,
        onclick: () => repondre(i)
      }, prefixe + tq.choix[i]);
    });

    ui.corps.replaceChildren(
      info,
      enfant && q.emoji ? el('div', { class: 'jeu-emoji', 'aria-hidden': 'true' }, q.emoji) : null,
      titre,
      el('div', { class: 'jeu-choix-liste' + (enfant ? ' jeu-enfant' : ''), role: 'group', 'aria-labelledby': 'jeu-question' }, choix)
    );
    return titre;
  }

  function rendreFin() {
    const total = config.nbQuestions;
    const ratio = etat.score / total;
    const message = ratio === 1 ? 'jeu.msgParfait' : ratio >= 0.6 ? 'jeu.msgBravo' : 'jeu.msgEncourage';
    const titre = el('h3', { tabindex: '-1' }, t('jeu.finTitre'));
    ui.corps.replaceChildren(
      titre,
      el('p', { class: 'jeu-score' }, t('jeu.score', { score: etat.score, total })),
      el('p', { class: 'jeu-message' }, t(message))
    );
    return titre;
  }

  // focus : 'titre' (nouvel écran) | 'suivant' (après une réponse) | null (simple re-traduction)
  function rendre(focus) {
    if (!questions) {
      ui.corps.replaceChildren(el('p', null, t('jeu.indisponible')));
      return;
    }
    rendreTrain();
    let titre;
    if (etat.phase === 'profil') titre = rendreProfil();
    else if (etat.phase === 'fin') titre = rendreFin();
    else titre = rendreQuestion();

    // Retour après une réponse : bravo / presque + explication
    if (etat.phase === 'reponse') {
      const q = trouver(etat.questionId);
      const tq = texte(q);
      const bon = etat.choix === q.bonne;
      ui.retour.className = 'jeu-retour ' + (bon ? 'jeu-retour-bon' : 'jeu-retour-faux');
      ui.retour.replaceChildren(
        el('p', { class: 'jeu-verdict' }, bon ? t('jeu.bravo') : t('jeu.presque', { reponse: tq.choix[q.bonne] })),
        el('p', { class: 'jeu-explication' }, '💡 ' + tq.explication)
      );
    } else {
      ui.retour.className = 'jeu-retour';
      ui.retour.replaceChildren();
    }

    // Boutons du bas
    let bouton = null;
    if (etat.phase === 'reponse') {
      const dernier = etat.numero >= config.nbQuestions;
      bouton = el('button', { type: 'button', class: 'traversee-bouton', onclick: suivant },
        t(dernier ? 'jeu.voirScore' : 'jeu.suivante'));
      ui.pied.replaceChildren(bouton);
    } else if (etat.phase === 'fin') {
      bouton = el('button', { type: 'button', class: 'traversee-bouton', onclick: rejouer }, t('jeu.rejouer'));
      ui.pied.replaceChildren(bouton,
        el('button', { type: 'button', class: 'traversee-bouton jeu-bouton-secondaire', onclick: () => ui.dialogue.close() },
          t('jeu.retourVoyage')));
    } else {
      ui.pied.replaceChildren();
    }

    if (focus === 'titre' && titre) titre.focus();
    if (focus === 'suivant' && bouton) bouton.focus();
  }

  function ouvrir() {
    ui.info.textContent = '';
    if (!ui.dialogue.open) ui.dialogue.showModal();
    ui.ouvrir.classList.remove('jeu-attention');
    rendre('titre');
  }

  /* ------------------------------------------------------------------ */
  /* Initialisation                                                      */
  /* ------------------------------------------------------------------ */

  async function init(options) {
    config = Object.assign({
      questions: 'data/questions.json',
      nbQuestions: 8
    }, options);

    try {
      const reponse = await fetch(config.questions);
      if (!reponse.ok) throw new Error('HTTP ' + reponse.status);
      questions = await reponse.json();
      etat = charger();
    } catch (err) {
      console.warn('[Jeu] Questions non chargées :', err);
    }

    creerDialogue();

    // Bouton « 🎲 Pause en famille » : dans la barre de traversée (visible pendant le trajet)
    ui.ouvrir = el('button', {
      type: 'button', class: 'traversee-bouton jeu-bouton-ouvrir', 'data-i18n': 'jeu.ouvrir', onclick: ouvrir
    }, t('jeu.ouvrir'));
    if (window.Traversee && Traversee.ajouterAction) Traversee.ajouterAction(ui.ouvrir);
    else document.body.append(ui.ouvrir);

    // Changement de langue (contrôle britannique…) : on retraduit l'écran ouvert.
    document.addEventListener('traversee:langue', () => {
      if (ui.dialogue.open) rendre(null);
    });

    document.addEventListener('traversee:etape', (e) => {
      if (e.detail.rattrapage) return;
      // Étape « pause en famille » : le bouton est mis en avant quelques secondes.
      if (e.detail.id === 'pause-famille' && !ui.dialogue.open) {
        ui.ouvrir.classList.add('jeu-attention');
        setTimeout(() => ui.ouvrir.classList.remove('jeu-attention'), DUREE_ATTENTION);
      }
      // Pendant le jeu, la page derrière est inerte : on relaie le message ici.
      if (ui.dialogue.open) {
        // petit délai : laisse l'effet (changement de langue) s'appliquer d'abord
        setTimeout(() => { ui.info.textContent = t('toast.' + e.detail.id); }, 50);
      }
    });
  }

  window.Jeu = { init, ouvrir };
})();
