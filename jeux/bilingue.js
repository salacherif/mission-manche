/*
 * Défi Bilingue — associer des mots de voyage français (à gauche)
 * à leur traduction anglaise (à droite).
 *
 * - On touche un mot à gauche, puis sa traduction à droite.
 * - Bonne paire : les deux mots passent en menthe (avec une coche et un numéro).
 * - Erreur : petite secousse douce des deux mots (aucun mouvement si
 *   prefers-reduced-motion : seule la couleur change un instant).
 * - Moussaillon : 4 puis 6 paires avec un petit dessin à côté du mot français,
 *   puis 8 paires sans dessin au niveau 3.
 * - Capitaine : 6 paires (sans chrono), puis 8 et 10 paires avec un chrono
 *   (en pause quand la fenêtre est fermée).
 * Les mots sont tirés au hasard : chaque partie est différente.
 */
(function () {
  'use strict';

  const DUREE_SECOUSSE = 600;   // ms
  const DUREE_INDICE = 3000;    // ms
  // Réglages par profil et par niveau : paires, dessins, chrono (secondes avant de perdre une étoile)
  const NIVEAUX = {
    moussaillon: [{ paires: 4, dessins: true }, { paires: 6, dessins: true }, { paires: 8, dessins: false }],
    capitaine: [{ paires: 6 }, { paires: 8, chrono: 100 }, { paires: 10, chrono: 120 }]
  };

  // Petits dessins pastel (40 × 40) pour le profil Moussaillon
  const T = 'stroke="#0E7490" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"';
  const DESSINS = {
    valise: `<svg viewBox="0 0 40 40"><rect x="14" y="5" width="12" height="7" rx="3" fill="none" ${T}/><rect x="6" y="11" width="28" height="22" rx="5" fill="#FED7AA" ${T}/><path d="M14 11v22M26 11v22" ${T}/><circle cx="12" cy="36" r="2" fill="#0E7490"/><circle cx="28" cy="36" r="2" fill="#0E7490"/></svg>`,
    billet: `<svg viewBox="0 0 40 40"><path d="M4 11h32v6a3 3 0 0 0 0 6v6H4v-6a3 3 0 0 0 0-6z" fill="#FED7AA" ${T}/><path d="M26 11v18" stroke="#0E7490" stroke-width="2" stroke-dasharray="3 3"/><path d="M9 17h12M9 23h8" ${T}/></svg>`,
    train: `<svg viewBox="0 0 40 40"><rect x="9" y="4" width="22" height="27" rx="7" fill="#BAE6FD" ${T}/><rect x="13" y="9" width="14" height="9" rx="2" fill="#fff" ${T}/><circle cx="15" cy="24" r="2" fill="#FBBF24" stroke="#0E7490" stroke-width="1.5"/><circle cx="25" cy="24" r="2" fill="#FBBF24" stroke="#0E7490" stroke-width="1.5"/><path d="M12 31l-4 6M28 31l4 6M7 37h26" ${T}/></svg>`,
    tunnel: `<svg viewBox="0 0 40 40"><path d="M3 36V22a17 17 0 0 1 34 0v14z" fill="#8FD0A3" ${T}/><path d="M10 36V24a10 10 0 0 1 20 0v12z" fill="#1E293B"/><path d="M14 36l2-10M26 36l-2-10M13 32h14" stroke="#FBBF24" stroke-width="2" stroke-linecap="round"/></svg>`,
    mer: `<svg viewBox="0 0 40 40"><rect x="3" y="18" width="34" height="18" rx="4" fill="#BAE6FD"/><path d="M4 18q4-4 8 0t8 0 8 0 8 0M4 26q4-4 8 0t8 0 8 0 8 0" fill="none" ${T}/><circle cx="31" cy="9" r="5" fill="#FBBF24"/></svg>`,
    bateau: `<svg viewBox="0 0 40 40"><path d="M5 25h30l-5 8H10z" fill="#fff" ${T}/><path d="M20 23V5l11 18z" fill="#BAE6FD" ${T}/><path d="M18 23V10l-8 13z" fill="#FED7AA" ${T}/><path d="M3 37q4-3 8 0t8 0 8 0 8 0" fill="none" ${T}/></svg>`,
    soleil: `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="8" fill="#FBBF24" ${T}/><path d="M20 3v5M20 32v5M3 20h5M32 20h5M8 8l3.5 3.5M28.5 28.5L32 32M8 32l3.5-3.5M28.5 11.5L32 8" ${T}/></svg>`,
    voiture: `<svg viewBox="0 0 40 40"><path d="M5 27v-6l4-1 5-7h12l5 7 4 1v6z" fill="#8FD0A3" ${T}/><path d="M15 15h10l3 5H12z" fill="#fff" ${T}/><circle cx="12" cy="28" r="4" fill="#fff" ${T}/><circle cx="28" cy="28" r="4" fill="#fff" ${T}/></svg>`
  };

  Jeu.enregistrer({
    id: 'bilingue',
    icone: 'bulle',
    couleur: 'beurre',
    titre: 'jeux.bilingue.titre',
    desc: 'jeux.bilingue.desc',
    duree: { moussaillon: 2, capitaine: 4 },
    illustration: `<svg viewBox="0 0 160 100" xmlns="http://www.w3.org/2000/svg">
      <path d="M24 12h56a14 14 0 0 1 14 14v8a14 14 0 0 1-14 14H40l-12 10 2-10h-6a14 14 0 0 1-14-14v-8a14 14 0 0 1 14-14z" fill="#fff" stroke="#0E7490" stroke-width="3" stroke-linejoin="round"/>
      <text x="52" y="36" text-anchor="middle" font-family="system-ui,sans-serif" font-size="15" font-weight="700" fill="#0E7490">Valise</text>
      <path d="M80 50h56a14 14 0 0 1 14 14v8a14 14 0 0 1-14 14h-6l2 10-12-10H80a14 14 0 0 1-14-14v-8a14 14 0 0 1 14-14z" fill="#D5F2E4" stroke="#0E7490" stroke-width="3" stroke-linejoin="round"/>
      <text x="108" y="74" text-anchor="middle" font-family="system-ui,sans-serif" font-size="15" font-weight="700" fill="#0E7490">Suitcase</text>
    </svg>`,

    creer(ctx, sauve) {
      const { el, t } = ctx;
      const reglage = (NIVEAUX[ctx.profil] || NIVEAUX.capitaine)[ctx.niveau - 1] || NIVEAUX.capitaine[0];
      const avecChrono = !!reglage.chrono;
      const paires = ctx.donnees.jeux.bilingue[ctx.profil]; // [{ id, fr, en }]

      // v: 3 → les parties sauvegardées par les anciennes versions (sans niveaux) sont ignorées
      const ids = sauve && sauve.v === 3 ? sauve.gauche
        : ctx.melanger(paires.map((_, i) => i)).slice(0, Math.min(paires.length, reglage.paires));
      const etat = sauve && sauve.v === 3 ? sauve : {
        v: 3,
        gauche: ids,                 // ordre des mots français (tirés au hasard)
        droite: ctx.melanger(ids),   // ordre des mots anglais
        trouvees: [],
        selection: null,             // mot français choisi (index)
        erreurs: 0,
        tempsMs: 0
      };
      let indice = false;
      let minuteurIndice = null;

      const fini = () => etat.trouvees.length === etat.gauche.length;
      const formatTemps = (ms) => {
        const s = Math.floor(ms / 1000);
        return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      };

      /* ---- Chrono (Capitaine) ---- */
      let dernier = Date.now();
      const minuteur = !avecChrono ? null : setInterval(() => {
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
        if (avecChrono && etat.tempsMs / 1000 > reglage.chrono) etoiles = Math.max(1, etoiles - 1);
        ctx.terminer({
          score: etat.erreurs, max: etat.gauche.length, etoiles,
          resume: !avecChrono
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
        const dessin = reglage.dessins && cote === 'g' ? DESSINS[p.id] : null;
        return el('li', null, el('button', {
          type: 'button',
          lang: langueMot, // bonne prononciation par les lecteurs d'écran
          // chaque paire trouvée a sa couleur, la même des deux côtés
          class: 'bilingue-mot' + (trouve ? ' bilingue-trouve bilingue-paire-' + ((etat.trouvees.indexOf(id) % 6) + 1) : '')
            + (dessin ? ' bilingue-avec-dessin' : ''),
          'aria-pressed': cote === 'g' ? String(choisi) : null,
          'aria-disabled': trouve ? 'true' : null,
          'data-focus': cote + '-' + id,
          onclick: () => (cote === 'g' ? toucherGauche(id) : toucherDroite(id))
        },
          dessin ? el('span', { class: 'bilingue-dessin', 'aria-hidden': 'true', html: dessin }) : null,
          el('span', { class: 'bilingue-texte' }, p[langueMot]),
          trouve ? el('span', { class: 'bilingue-num', 'aria-hidden': 'true' }, ctx.ic('coche'), String(etat.trouvees.indexOf(id) + 1)) : null,
          trouve ? el('span', { class: 'sr-only', lang: ctx.langue() }, ' — ' + t('bilingue.trouve')) : null));
      }

      function rendre() {
        const colonne = (cote, ordre, cleTitre) => el('div', { class: 'bilingue-colonne bilingue-colonne-' + (cote === 'g' ? 'fr' : 'en') },
          el('p', { class: 'bilingue-titre' },
            el('span', { class: 'bilingue-code', 'aria-hidden': 'true' }, cote === 'g' ? 'FR' : 'EN'), t(cleTitre)),
          el('ul', { class: 'bilingue-liste' }, ordre.map((id) => mot(cote, id))));

        ctx.remplir(
          el('p', { class: 'jeu-consigne' }, t('bilingue.consigne')),
          el('div', { class: 'bilingue-infos' },
            el('p', { class: 'jeu-compteur' }, t('bilingue.compteur', { ok: etat.trouvees.length, total: etat.gauche.length, n: etat.erreurs })),
            !avecChrono ? null : el('p', { class: 'bilingue-chrono', role: 'timer', 'aria-label': t('bilingue.chronoLabel') },
              ctx.ic('horloge'), el('span', { class: 'bilingue-chrono-valeur' }, formatTemps(etat.tempsMs)))),
          el('div', { class: 'bilingue-barre', 'aria-hidden': 'true' },
            el('span', { style: `width:${(etat.trouvees.length / etat.gauche.length) * 100}%` })),
          indice ? el('p', { class: 'bilingue-indice' }, ctx.ic('fleche-gauche'), t('bilingue.dabord')) : null,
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
