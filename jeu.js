/*
 * Espace « Pause en famille » — regroupe les mini-jeux, 100 % hors ligne.
 *
 * - Titre « On joue pendant la traversée ? »
 * - Profil commun à tous les jeux : Moussaillon (enfant) / Capitaine (adulte)
 * - Une carte par jeu : illustration, durée, 3 niveaux (Facile, Moyen, Expert)
 *   et bouton Jouer. Le niveau 1 est ouvert ; terminer un niveau débloque le suivant.
 * - « Train de la famille » : chaque niveau terminé fait avancer le train
 *   et rapporte des étoiles (sauvegardé dans localStorage)
 *
 * Chaque jeu est dans son propre fichier (jeux/*.js) et s'enregistre ainsi :
 *   Jeu.enregistrer({
 *     id, icone, couleur, titre, desc,        // icone : nom d'icône (traversee.css) ; titre/desc : clés
 *     duree: { moussaillon: 3, capitaine: 4 }, // minutes
 *     illustration: '<svg …>',
 *     creer(ctx, etatSauve) { …; return { rendre } }
 *   });
 * ctx : profil, niveau (1, 2 ou 3 : le jeu adapte son contenu et sa difficulté), zone, remplir(...enfants), t, el, melanger, texte, langue, donnees,
 *       annoncer(msg), sauver(etat), terminer({ score, max, etoiles, resume }), avecFocus(fn),
 *       ic(nom) → <span class="ic"> (icône seule), icone(cle) → nom d'icône d'un texte
 *
 * Intégration (après traversee.js et les fichiers jeux/*.js) :
 *   Traversee.init({...}).then(() => Jeu.init());
 */
(function () {
  'use strict';

  const CLE_STOCKAGE = 'traversee-espace';
  const DUREE_ATTENTION = 10000; // bouton mis en avant à l'étape « pause-famille »
  const PROFILS = ['moussaillon', 'capitaine'];
  const NIVEAUX = [1, 2, 3];          // Facile, Moyen, Expert

  const definitions = [];             // jeux enregistrés, dans l'ordre des <script>
  const donnees = { questions: null, jeux: null };
  let config = null;
  let etat = null;                    // { profil, resultats: { id: { niveaux: { 1: {...} } } }, enCours: { id, profil, niveau, etat } }
  let vue = { nom: 'accueil' };       // accueil | jeu | fin
  let instance = null;                // jeu en cours d'affichage
  const ui = {};

  const t = (cle, vars) => (window.Traversee ? Traversee.t(cle, vars) : cle);
  const langue = () => (window.Traversee ? Traversee.langue() : 'fr');
  // Icônes dessinées (traversee.css) : nom de l'icône d'un texte, icône seule
  const ico = (cle) => (window.Traversee && Traversee.icone ? Traversee.icone(cle) : null);
  const icoFin = (cle) => (window.Traversee && Traversee.iconeFin ? Traversee.iconeFin(cle) : null);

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
  function ic(nom) {
    return el('span', { class: 'ic', 'aria-hidden': 'true', 'data-icone': nom });
  }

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
      if (e && e.resultats && PROFILS.includes(e.profil)) {
        Object.keys(e.resultats).forEach((id) => {
          const r = e.resultats[id];
          if (r && !r.niveaux) e.resultats[id] = { niveaux: { 1: r } }; // ancienne sauvegarde
        });
        if (e.enCours && !e.enCours.niveau) e.enCours.niveau = 1;
        return Object.assign(etatInitial(), e);
      }
    } catch (err) { /* sauvegarde illisible : on repart de zéro */ }
    return etatInitial();
  }

  function sauvegarder() {
    try { localStorage.setItem(CLE_STOCKAGE, JSON.stringify(etat)); } catch (e) { /* ignoré */ }
  }

  const definition = (id) => definitions.find((d) => d.id === id);
  // Résultats par niveau
  const resultat = (id, n) => ((etat.resultats[id] || {}).niveaux || {})[n] || null;
  const debloque = (id, n) => n === 1 || !!resultat(id, n - 1);
  const niveauxFaits = (id) => NIVEAUX.filter((n) => resultat(id, n)).length;
  // Niveau proposé par le bouton principal : le premier pas encore réussi à 3 étoiles
  const niveauPropose = (id) => NIVEAUX.find((n) => debloque(id, n) && !resultat(id, n))
    || NIVEAUX.find((n) => resultat(id, n).etoiles < 3) || NIVEAUX[NIVEAUX.length - 1];
  const nbTermines = () => definitions.reduce((s, d) => s + niveauxFaits(d.id), 0);
  const nbNiveauxTotal = () => definitions.length * NIVEAUX.length;
  const etoilesTotal = () => definitions.reduce((s, d) =>
    s + NIVEAUX.reduce((x, n) => x + ((resultat(d.id, n) || {}).etoiles || 0), 0), 0);
  const nomNiveau = (n) => t('espace.niveau', { n }) + ' · ' + t('niveau.' + n);
  // 3 étoiles dessinées : pleines (gagnées) puis vides
  const etoiles = (n) => [0, 1, 2].map((i) => (i < n ? ic('etoile-pleine')
    : el('span', { class: 'ic espace-etoile-vide', 'aria-hidden': 'true', 'data-icone': 'etoile' })));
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
    }, ic('fermer'));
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
    ui.loco = el('span', { class: 'espace-loco', html: window.Traversee && Traversee.miniTrain ? Traversee.miniTrain() : '' });
    ui.train = el('footer', { class: 'espace-train' },
      el('div', { class: 'espace-train-textes' }, ui.trainTitre, ui.trainEtoiles),
      el('div', { class: 'espace-voie', 'aria-hidden': 'true' }, ui.voieFaite, ui.gares, ui.loco));

    // Suivi de la traversée en direct (étape, progression, petit Shuttle)
    ui.suiviIcone = el('span', { class: 'ic', 'aria-hidden': 'true', 'data-icone': 'train' });
    ui.suiviEtape = el('span', { class: 'espace-suivi-etape' });
    ui.suiviPct = el('span', { class: 'espace-suivi-pct' });
    ui.suiviFait = el('span', { class: 'espace-suivi-fait' });
    ui.suiviTrain = el('span', { class: 'espace-suivi-train', html: window.Traversee && Traversee.miniTrain ? Traversee.miniTrain() : '' });
    ui.suivi = el('div', { class: 'espace-suivi', hidden: '' },
      el('span', { class: 'espace-suivi-tuile tuile tuile-violet' }, ui.suiviIcone),
      el('div', { class: 'espace-suivi-textes' }, ui.suiviEtape,
        el('div', { class: 'espace-suivi-piste', 'aria-hidden': 'true' }, ui.suiviFait, ui.suiviTrain)),
      ui.suiviPct);

    ui.dialogue.append(entete, ui.suivi, ui.info, ui.annonce, ui.contenu, ui.train);
    document.body.append(ui.dialogue);
  }

  // Met à jour le bandeau de suivi (appelé par les événements de la traversée)
  function majSuivi(p) {
    if (!ui.suivi || !window.Traversee) return;
    const active = Traversee.estActive();
    ui.suivi.hidden = !active;
    if (!active) return;
    if (typeof p !== 'number') p = Traversee.progression();
    const etape = Traversee.etapeActuelle();
    const cle = 'etape.' + (etape ? etape.id : 'embarquement');
    if (ui.suivi.dataset.cle !== cle) {
      ui.suivi.dataset.cle = cle;
      ui.suiviIcone.dataset.icone = ico(cle) || 'train';
      // petit rebond quand l'étape change
      ui.suivi.classList.remove('espace-suivi-change');
      void ui.suivi.offsetWidth;
      ui.suivi.classList.add('espace-suivi-change');
    }
    ui.suiviEtape.textContent = t(cle);
    ui.suiviPct.textContent = Math.round(p) + ' %';
    ui.suiviFait.style.width = p + '%';
    ui.suiviTrain.style.left = p + '%';
  }

  function majTitre(cle) {
    ui.titre.dataset.i18n = cle;
    ui.titre.textContent = t(cle);
  }

  function majTrain() {
    const total = nbNiveauxTotal();
    const n = nbTermines();
    const pct = total ? (n / total) * 100 : 0;
    const cleTrain = n === total ? 'espace.trainArrive' : 'espace.train';
    ui.trainTitre.textContent = t(cleTrain, { n, total });
    ui.trainTitre.dataset.icone = ico(cleTrain);
    ui.trainEtoiles.textContent = t('espace.trainEtoiles', { n: etoilesTotal(), max: total * 3 });
    const nbJeux = definitions.length;
    ui.trainEtoiles.dataset.icone = ico('espace.trainEtoiles');
    ui.voieFaite.style.width = pct + '%';
    ui.loco.style.left = pct + '%';
    // Une gare par jeu : allumée quand ses 3 niveaux sont terminés
    ui.gares.replaceChildren(...definitions.map((d, i) => el('span', {
      class: 'espace-gare' + (niveauxFaits(d.id) === NIVEAUX.length ? ' espace-gare-faite'
        : niveauxFaits(d.id) ? ' espace-gare-entamee' : ''),
      style: `left:${((i + 1) / nbJeux) * 100}%`
    }, ic(d.icone))));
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
        el('span', { class: 'espace-profil-icone', 'aria-hidden': 'true' }, ic(ico('espace.' + p))),
        el('span', { class: 'espace-profil-nom' }, t('espace.' + p)),
        el('span', { class: 'espace-profil-desc' }, t('espace.' + p + 'Desc')))));

    const cartes = el('ul', { class: 'espace-cartes' }, definitions.map(carte));

    const raz = Object.keys(etat.resultats).length || etat.enCours
      ? el('button', { type: 'button', class: 'traversee-lien espace-raz', 'data-focus': 'raz', 'data-icone': ico('espace.raz'), onclick: toutRecommencer }, t('espace.raz'))
      : null;

    remplir(ui.contenu, el('p', { class: 'espace-intro' }, t('espace.intro')), profils, cartes, raz);
  }

  function carte(d) {
    const faits = niveauxFaits(d.id);
    const enCours = etat.enCours && etat.enCours.id === d.id;
    const titre = t(d.titre);
    const n = enCours ? etat.enCours.niveau : niveauPropose(d.id);
    const action = enCours ? 'continuer' : resultat(d.id, n) ? 'rejouer' : 'jouer';

    return el('li', { class: `espace-carte espace-couleur-${d.couleur}` + (faits === NIVEAUX.length ? ' espace-carte-faite' : '') },
      el('div', { class: 'espace-illu', 'aria-hidden': 'true', html: d.illustration }),
      el('h3', null, titre),
      el('p', { class: 'espace-carte-desc' }, t(d.desc)),
      el('div', { class: 'espace-carte-infos' },
        el('p', { class: 'espace-duree', 'data-icone': ico('espace.duree') }, t('espace.duree', { min: d.duree[etat.profil] })),
        faits ? el('p', { class: 'espace-termine', 'data-icone': ico('espace.termine') },
          t('espace.progresNiveaux', { n: faits, total: NIVEAUX.length })) : null),
      niveaux(d, titre, enCours ? n : null),
      el('button', {
        type: 'button', class: 'traversee-bouton espace-jouer', 'data-focus': 'jouer-' + d.id,
        'data-icone': ico('espace.' + action),
        'aria-label': t('espace.' + action + 'Niveau', { n }) + ' — ' + titre,
        onclick: () => (enCours ? lancerJeu(d.id, etat.enCours.etat, n) : lancerJeu(d.id, null, n))
      }, t('espace.' + action + 'Niveau', { n })));
  }

  // Les 3 niveaux d'un jeu : étoiles gagnées, ou cadenas tant que le précédent n'est pas fait
  function niveaux(d, titre, niveauEnCours) {
    return el('ul', { class: 'espace-niveaux', 'aria-label': t('espace.niveauxDe', { jeu: titre }) },
      NIVEAUX.map((n) => {
        const r = resultat(d.id, n);
        const ouvert = debloque(d.id, n);
        const label = !ouvert ? t('espace.niveauVerrou', { niveau: nomNiveau(n), p: n - 1 })
          : r ? t('espace.niveauFait', { niveau: nomNiveau(n), n: r.etoiles })
          : t('espace.niveauLibre', { niveau: nomNiveau(n) });
        return el('li', null, el('button', {
          type: 'button',
          class: 'espace-niveau' + (r ? ' espace-niveau-fait' : '') + (!ouvert ? ' espace-niveau-verrou' : '')
            + (niveauEnCours === n ? ' espace-niveau-encours' : ''),
          'data-focus': 'niveau-' + d.id + '-' + n,
          'aria-label': label,
          'aria-disabled': ouvert ? null : 'true',
          onclick: () => {
            if (!ouvert) { annoncer(t('espace.verrouAide', { n, p: n - 1 })); secouerNiveau(d.id, n); return; }
            const reprise = etat.enCours && etat.enCours.id === d.id && etat.enCours.niveau === n;
            lancerJeu(d.id, reprise ? etat.enCours.etat : null, n);
          }
        },
          el('span', { class: 'espace-niveau-num', 'aria-hidden': 'true' }, String(n)),
          el('span', { class: 'espace-niveau-nom', 'aria-hidden': 'true' }, t('niveau.' + n)),
          el('span', { class: 'espace-niveau-etat', 'aria-hidden': 'true' },
            !ouvert ? ic('cadenas') : etoiles(r ? r.etoiles : 0))));
      }));
  }

  // Niveau verrouillé : petit « non » de la tête (désactivé si mouvement réduit)
  function secouerNiveau(id, n) {
    const b = ui.contenu.querySelector(`[data-focus="niveau-${id}-${n}"]`);
    if (!b) return;
    b.classList.remove('espace-niveau-non');
    void b.offsetWidth;
    b.classList.add('espace-niveau-non');
  }

  // Confirmation dans une fenêtre « SweetAlert » (window.confirm en secours).
  function confirmer(options) {
    if (window.Traversee && Traversee.alerte) return Traversee.alerte(options).then((v) => v === true);
    return Promise.resolve(window.confirm(options.texte));
  }

  async function toutRecommencer() {
    const ok = await confirmer({
      type: 'danger',
      icone: 'relancer',
      titre: t('espace.razTitre'),
      texte: t('espace.confirmerRaz'),
      modal: true,
      boutons: [
        { texte: t('alerte.annuler'), valeur: false, focus: true },
        { texte: t('espace.razOui'), valeur: true, principal: true }
      ]
    });
    if (!ok) return;
    etat = Object.assign(etatInitial(), { profil: etat.profil });
    sauvegarder();
    majTrain();
    rendreAccueil();
    ui.titre.focus();
  }

  /* ------------------------------------------------------------------ */
  /* Jeu en cours                                                        */
  /* ------------------------------------------------------------------ */

  function lancerJeu(id, etatSauve, niveau) {
    const d = definition(id);
    if (!etatSauve) etat.enCours = { id, profil: etat.profil, niveau: niveau || 1, etat: null };
    sauvegarder();
    vue = { nom: 'jeu', id };

    ui.barreJeu = el('div', { class: 'espace-barre-jeu' });
    ui.zone = el('div', { class: 'espace-zone' });
    ui.contenu.replaceChildren(ui.barreJeu, ui.zone);
    rendreBarreJeu();

    const ctx = {
      profil: etat.enCours.profil,
      niveau: etat.enCours.niveau,
      zone: ui.zone,
      t, el, melanger, texte, langue, donnees, annoncer, avecFocus, ic, icone: ico, iconeFin: icoFin,
      remplir: (...enfants) => remplir(ui.zone, ...enfants),
      sauver: (e) => {
        if (etat.enCours && etat.enCours.id === id) { etat.enCours.etat = e; sauvegarder(); }
      },
      // Si le joueur a déjà quitté ce jeu (fin différée), on enregistre sans changer d'écran.
      terminer: (res) => terminerJeu(d, etat.enCours ? etat.enCours.niveau : 1, res, vue.nom === 'jeu' && vue.id === id)
    };
    instance = d.creer(ctx, etatSauve || null);
    ui.titre.focus(); // le lecteur d'écran lit le nom du jeu, puis la consigne
  }

  function rendreBarreJeu() {
    const d = definition(vue.id);
    majTitre(d.titre);
    ui.barreJeu.replaceChildren(
      el('button', { type: 'button', class: 'traversee-lien espace-retour', 'data-focus': 'retour', 'data-icone': ico('espace.retour'), onclick: retourAccueil }, t('espace.retour')),
      el('p', { class: 'espace-badge' },
        el('span', { class: 'espace-badge-niveau' }, nomNiveau(etat.enCours.niveau)),
        el('span', null, t('espace.profilActuel', { profil: t('espace.' + etat.enCours.profil) }))));
  }

  // La partie reste sauvegardée : la carte affichera « Continuer ».
  function retourAccueil() {
    vue = { nom: 'accueil' };
    instance = null;
    rendreAccueil();
    ui.titre.focus();
  }

  function terminerJeu(d, niveau, res, afficher) {
    if (!etat.resultats[d.id]) etat.resultats[d.id] = { niveaux: {} };
    const ancien = resultat(d.id, niveau);
    const suivantVerrouille = niveau < NIVEAUX.length && !debloque(d.id, niveau + 1);
    if (!ancien || res.etoiles >= ancien.etoiles) { // on garde le meilleur résultat du niveau
      etat.resultats[d.id].niveaux[niveau] = { score: res.score, max: res.max, etoiles: res.etoiles, resume: res.resume };
    }
    if (etat.enCours && etat.enCours.id === d.id) etat.enCours = null;
    sauvegarder();
    majTrain();
    if (afficher) {
      vue = { nom: 'fin', id: d.id, niveau, res, premiere: !ancien, debloque: suivantVerrouille ? niveau + 1 : null };
      instance = null;
      rendreFin();
    } else if (vue.nom === 'accueil' && ui.dialogue.open) {
      avecFocus(rendreAccueil);
    }
  }

  function rendreFin() {
    const d = definition(vue.id);
    const res = vue.res;
    const n = vue.niveau;
    const dernier = n >= NIVEAUX.length;
    majTitre(d.titre);
    const titre = el('h3', { class: 'espace-fin-titre', tabindex: '-1', 'data-icone': ico('espace.finTitre') },
      t('espace.finTitre', { n }));
    const message = dernier && niveauxFaits(d.id) === NIVEAUX.length ? t('espace.tousNiveaux')
      : t(vue.premiere ? 'espace.finTrain' : 'espace.finDejaFait');
    ui.contenu.replaceChildren(el('div', { class: `espace-fin espace-couleur-${d.couleur}` },
      el('div', { class: 'espace-illu', 'aria-hidden': 'true', html: d.illustration }),
      el('p', { class: 'espace-fin-niveau' }, nomNiveau(n)),
      titre,
      el('p', { class: 'espace-fin-score' }, t('espace.termine', { resume: t(res.resume.cle, res.resume.vars) })),
      el('p', { class: 'espace-etoiles espace-etoiles-grandes', role: 'img', 'aria-label': t('espace.etoiles', { n: res.etoiles }) },
        etoiles(res.etoiles)),
      vue.debloque ? el('p', { class: 'espace-debloque', 'data-icone': 'cadenas-ouvert' },
        t('espace.debloque', { niveau: nomNiveau(vue.debloque) })) : null,
      el('p', null, message),
      el('div', { class: 'espace-fin-boutons' },
        dernier ? null : el('button', {
          type: 'button', class: 'traversee-bouton', 'data-focus': 'fin-suivant',
          'data-icone-fin': 'fleche-droite', onclick: () => lancerJeu(d.id, null, n + 1)
        }, t('espace.niveauSuivant', { n: n + 1 })),
        el('button', { type: 'button', class: 'traversee-bouton espace-secondaire', 'data-focus': 'fin-rejouer', 'data-icone': ico('espace.rejouer'), onclick: () => lancerJeu(d.id, null, n) }, t('espace.rejouer')),
        el('button', { type: 'button', class: dernier ? 'traversee-bouton' : 'traversee-lien', 'data-focus': 'fin-retour', 'data-icone': ico('espace.retour'), onclick: retourAccueil }, t('espace.retour')))));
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
    majSuivi();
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

    // Bouton « Pause en famille » dans la barre de traversée
    ui.ouvrir = el('button', {
      type: 'button', class: 'traversee-bouton jeu-bouton-ouvrir', 'data-i18n': 'espace.ouvrir',
      'data-icone': ico('espace.ouvrir'), onclick: ouvrir
    }, t('espace.ouvrir'));
    if (window.Traversee && Traversee.ajouterAction) Traversee.ajouterAction(ui.ouvrir);
    else document.body.append(ui.ouvrir);

    // Contrôle britannique / retour en France : on retraduit l'écran ouvert.
    document.addEventListener('traversee:langue', () => {
      majSuivi();
      if (ui.dialogue.open) avecFocus(rendreVue);
    });
    document.addEventListener('traversee:progression', (e) => { if (ui.dialogue.open) majSuivi(e.detail.progression); });
    ['traversee:debut', 'traversee:etape', 'traversee:fin', 'traversee:arret']
      .forEach((nom) => document.addEventListener(nom, () => majSuivi()));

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
