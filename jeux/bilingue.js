/*
 * Défi Bilingue — associer des mots de voyage français (à gauche)
 * à leur traduction anglaise (à droite).
 *
 * - On touche un mot à gauche, puis sa traduction à droite.
 * - Bonne paire : les deux mots passent en menthe (avec ✓ et un numéro).
 * - Erreur : petite secousse douce des deux mots (aucun mouvement si
 *   prefers-reduced-motion : seule la couleur change un instant).
 * - Moussaillon : 6 paires, un petit dessin SVG à côté du mot français.
 * - Capitaine : 10 paires, sans dessin, avec un chrono (en pause quand
 *   la fenêtre est fermée).
 */
(function () {
  'use strict';

  const DUREE_SECOUSSE = 600;   // ms
  const DUREE_INDICE = 3000;    // ms
  const BONUS_TEMPS_S = 120;    // Capitaine : au-delà de 2 min, une étoile de moins

  // Petits dessins pastel (40 × 40) pour le profil Moussaillon
  const T = 'stroke="#3d5a80" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"';
  const DESSINS = {
    valise: `<svg viewBox="0 0 40 40"><rect x="14" y="5" width="12" height="7" rx="3" fill="none" ${T}/><rect x="6" y="11" width="28" height="22" rx="5" fill="#ffc9b0" ${T}/><path d="M14 11v22M26 11v22" ${T}/><circle cx="12" cy="36" r="2" fill="#3d5a80"/><circle cx="28" cy="36" r="2" fill="#3d5a80"/></svg>`,
    billet: `<svg viewBox="0 0 40 40"><path d="M4 11h32v6a3 3 0 0 0 0 6v6H4v-6a3 3 0 0 0 0-6z" fill="#fff0bf" ${T}/><path d="M26 11v18" stroke="#3d5a80" stroke-width="2" stroke-dasharray="3 3"/><path d="M9 17h12M9 23h8" ${T}/></svg>`,
    train: `<svg viewBox="0 0 40 40"><rect x="9" y="4" width="22" height="27" rx="7" fill="#d6e9fb" ${T}/><rect x="13" y="9" width="14" height="9" rx="2" fill="#fff" ${T}/><circle cx="15" cy="24" r="2" fill="#ffd166" stroke="#3d5a80" stroke-width="1.5"/><circle cx="25" cy="24" r="2" fill="#ffd166" stroke="#3d5a80" stroke-width="1.5"/><path d="M12 31l-4 6M28 31l4 6M7 37h26" ${T}/></svg>`,
    tunnel: `<svg viewBox="0 0 40 40"><path d="M3 36V22a17 17 0 0 1 34 0v14z" fill="#bfe9d6" ${T}/><path d="M10 36V24a10 10 0 0 1 20 0v12z" fill="#2b2d42"/><path d="M14 36l2-10M26 36l-2-10M13 32h14" stroke="#ffd166" stroke-width="2" stroke-linecap="round"/></svg>`,
    mer: `<svg viewBox="0 0 40 40"><rect x="3" y="18" width="34" height="18" rx="4" fill="#bcdcf5"/><path d="M4 18q4-4 8 0t8 0 8 0 8 0M4 26q4-4 8 0t8 0 8 0 8 0" fill="none" ${T}/><circle cx="31" cy="9" r="5" fill="#ffe08a"/></svg>`,
    voiture: `<svg viewBox="0 0 40 40"><path d="M5 27v-6l4-1 5-7h12l5 7 4 1v6z" fill="#bfe9d6" ${T}/><path d="M15 15h10l3 5H12z" fill="#fff" ${T}/><circle cx="12" cy="28" r="4" fill="#fff" ${T}/><circle cx="28" cy="28" r="4" fill="#fff" ${T}/></svg>`
  };

  Jeu.enregistrer({
    id: 'bilingue',
    emoji: '💬',
    couleur: 'beurre',
    titre: 'jeux.bilingue.titre',
    desc: 'jeux.bilingue.desc',
    duree: { moussaillon: 2, capitaine: 4 },
    illustration: `<svg viewBox="0 0 160 100" xmlns="http://www.w3.org/2000/svg">
      <path d="M24 12h56a14 14 0 0 1 14 14v8a14 14 0 0 1-14 14H40l-12 10 2-10h-6a14 14 0 0 1-14-14v-8a14 14 0 0 1 14-14z" fill="#fff" stroke="#3d5a80" stroke-width="3" stroke-linejoin="round"/>
      <text x="52" y="36" text-anchor="middle" font-family="system-ui,sans-serif" font-size="15" font-weight="700" fill="#3d5a80">Valise</text>
      <path d="M80 50h56a14 14 0 0 1 14 14v8a14 14 0 0 1-14 14h-6l2 10-12-10H80a14 14 0 0 1-14-14v-8a14 14 0 0 1 14-14z" fill="#d4f1e4" stroke="#3d5a80" stroke-width="3" stroke-linejoin="round"/>
      <text x="108" y="74" text-anchor="middle" font-family="system-ui,sans-serif" font-size="15" font-weight="700" fill="#3d5a80">Suitcase</text>
    </svg>`,

    creer(ctx, sauve) {
      const { el, t } = ctx;
      const enfant = ctx.profil === 'moussaillon';
      const paires = ctx.donnees.jeux.bilingue[ctx.profil]; // [{ id, fr, en }]
      const ids = paires.map((_, i) => i);

      // v: 2 → les parties sauvegardées par l'ancienne version sont ignorées
      const etat = sauve && sauve.v === 2 ? sauve : {
        v: 2,
        gauche: ctx.melanger(ids),   // ordre des mots français
        droite: ctx.melanger(ids),   // ordre des mots anglais
        trouvees: [],
        selection: null,             // mot français choisi (index)
        erreurs: 0,
        tempsMs: 0
      };
      let indice = false;
      let minuteurIndice = null;

      const fini = () => etat.trouvees.length === paires.length;
      const formatTemps = (ms) => {
        const s = Math.floor(ms / 1000);
        return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      };

      /* ---- Chrono (Capitaine) ---- */
      let dernier = Date.now();
      const minuteur = enfant ? null : setInterval(() => {
        const maintenant = Date.now();
        const delta = Math.min(maintenant - dernier, 2000); // pas de saut après une mise en veille
        dernier = maintenant;
        if (!ctx.zone.isConnected) { clearInterval(minuteur); return; } // on a quitté le jeu
        const fenetre = ctx.zone.closest('dialog');
        if ((fenetre && !fenetre.open) || fini()) return;             // en pause
        etat.tempsMs += delta;
        const valeur = ctx.zone.querySelector('.bilingue-chrono-valeur');
        if (valeur) valeur.textContent = formatTemps(etat.tempsMs);
        ctx.sauver(etat);
      }, 1000);

      function terminer() {
        if (minuteur) clearInterval(minuteur);
        let etoiles = etat.erreurs === 0 ? 3 : etat.erreurs <= 2 ? 2 : 1;
        if (!enfant && etat.tempsMs / 1000 > BONUS_TEMPS_S) etoiles = Math.max(1, etoiles - 1);
        ctx.terminer({
          score: etat.erreurs, max: paires.length, etoiles,
          resume: enfant
            ? { cle: 'resume.erreurs', vars: { n: etat.erreurs } }
            : { cle: 'resume.erreursTemps', vars: { n: etat.erreurs, temps: formatTemps(etat.tempsMs) } }
        });
      }

      // Erreur : les deux mots tremblent doucement (CSS, désactivé si mouvement réduit)
      function secouer(cles) {
        cles.forEach((cle) => {
          const bouton = ctx.zone.querySelector(`[data-focus="${cle}"]`);
          if (!bouton) return;
          bouton.classList.add('bilingue-erreur');
          setTimeout(() => bouton.classList.remove('bilingue-erreur'), DUREE_SECOUSSE);
        });
      }

      function toucherGauche(id) {
        if (fini() || etat.trouvees.includes(id)) return;
        etat.selection = etat.selection === id ? null : id;
        indice = false;
        if (etat.selection !== null) ctx.annoncer(t('bilingue.choisi', { mot: paires[id].fr }));
        ctx.sauver(etat);
        ctx.avecFocus(rendre);
      }

      function toucherDroite(id) {
        if (fini() || etat.trouvees.includes(id)) return;
        if (etat.selection === null) { // il faut d'abord un mot à gauche
          indice = true;
          ctx.annoncer(t('bilingue.dabord'));
          ctx.avecFocus(rendre);
          clearTimeout(minuteurIndice);
          minuteurIndice = setTimeout(() => { indice = false; if (ctx.zone.isConnected) ctx.avecFocus(rendre); }, DUREE_INDICE);
          return;
        }
        const g = etat.selection;
        etat.selection = null;
        const a = paires[g].fr;
        const b = paires[id].en;
        if (g === id) {
          etat.trouvees.push(id);
          ctx.annoncer(t('bilingue.bravo', { a, b }));
          ctx.sauver(etat);
          ctx.avecFocus(rendre);
          if (fini()) setTimeout(terminer, 900); // le temps de voir toutes les paires en menthe
        } else {
          etat.erreurs++;
          ctx.annoncer(t('bilingue.essaie', { a, b }));
          ctx.sauver(etat);
          ctx.avecFocus(rendre);
          secouer(['g-' + g, 'd-' + id]);
        }
      }

      function mot(cote, id) {
        const p = paires[id];
        const langueMot = cote === 'g' ? 'fr' : 'en';
        const trouve = etat.trouvees.includes(id);
        const choisi = cote === 'g' && etat.selection === id;
        const dessin = enfant && cote === 'g' ? DESSINS[p.id] : null;
        return el('li', null, el('button', {
          type: 'button',
          lang: langueMot, // bonne prononciation par les lecteurs d'écran
          class: 'bilingue-mot' + (trouve ? ' bilingue-trouve' : '') + (dessin ? ' bilingue-avec-dessin' : ''),
          'aria-pressed': cote === 'g' ? String(choisi) : null,
          'aria-disabled': trouve ? 'true' : null,
          'data-focus': cote + '-' + id,
          onclick: () => (cote === 'g' ? toucherGauche(id) : toucherDroite(id))
        },
          dessin ? el('span', { class: 'bilingue-dessin', 'aria-hidden': 'true', html: dessin }) : null,
          el('span', { class: 'bilingue-texte' }, p[langueMot]),
          trouve ? el('span', { class: 'bilingue-num', 'aria-hidden': 'true' }, '✓ ' + (etat.trouvees.indexOf(id) + 1)) : null,
          trouve ? el('span', { class: 'sr-only', lang: ctx.langue() }, ' — ' + t('bilingue.trouve')) : null));
      }

      function rendre() {
        const colonne = (cote, ordre, cleTitre) => el('div', { class: 'bilingue-colonne' },
          el('p', { class: 'bilingue-titre' }, t(cleTitre)),
          el('ul', { class: 'bilingue-liste' }, ordre.map((id) => mot(cote, id))));

        ctx.remplir(
          el('p', { class: 'jeu-consigne' }, t('bilingue.consigne')),
          el('div', { class: 'bilingue-infos' },
            el('p', { class: 'jeu-compteur' }, t('bilingue.compteur', { ok: etat.trouvees.length, total: paires.length, n: etat.erreurs })),
            enfant ? null : el('p', { class: 'bilingue-chrono', role: 'timer', 'aria-label': t('bilingue.chronoLabel') },
              '⏱ ', el('span', { class: 'bilingue-chrono-valeur' }, formatTemps(etat.tempsMs)))),
          indice ? el('p', { class: 'bilingue-indice' }, '👈 ' + t('bilingue.dabord')) : null,
          el('div', { class: 'bilingue-colonnes' },
            colonne('g', etat.gauche, 'bilingue.colonne.fr'),
            colonne('d', etat.droite, 'bilingue.colonne.en'))
        );
      }

      ctx.sauver(etat);
      rendre();
      if (fini()) terminer(); // partie reprise déjà gagnée
      return { rendre };
    }
  });
})();
