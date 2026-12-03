/*
 * Défi Bilingue — relier chaque mot français à sa traduction anglaise.
 * On touche un mot dans une colonne, puis sa traduction dans l'autre.
 * La colonne de gauche est dans la langue de l'interface.
 * Moussaillon : 5 mots avec emojis. Capitaine : 6 phrases utiles en voyage.
 */
(function () {
  'use strict';

  Jeu.enregistrer({
    id: 'bilingue',
    emoji: '💬',
    couleur: 'beurre',
    titre: 'jeux.bilingue.titre',
    desc: 'jeux.bilingue.desc',
    duree: { moussaillon: 2, capitaine: 3 },
    illustration: `<svg viewBox="0 0 160 100" xmlns="http://www.w3.org/2000/svg">
      <path d="M24 12h56a14 14 0 0 1 14 14v8a14 14 0 0 1-14 14H40l-12 10 2-10h-6a14 14 0 0 1-14-14v-8a14 14 0 0 1 14-14z" fill="#fff" stroke="#3d5a80" stroke-width="3" stroke-linejoin="round"/>
      <text x="52" y="36" text-anchor="middle" font-family="system-ui,sans-serif" font-size="15" font-weight="700" fill="#3d5a80">Bonjour</text>
      <path d="M80 50h56a14 14 0 0 1 14 14v8a14 14 0 0 1-14 14h-6l2 10-12-10H80a14 14 0 0 1-14-14v-8a14 14 0 0 1 14-14z" fill="#fff0bf" stroke="#3d5a80" stroke-width="3" stroke-linejoin="round"/>
      <text x="108" y="74" text-anchor="middle" font-family="system-ui,sans-serif" font-size="15" font-weight="700" fill="#3d5a80">Hello</text>
    </svg>`,

    creer(ctx, sauve) {
      const { el, t } = ctx;
      const paires = ctx.donnees.jeux.bilingue[ctx.profil]; // [{ emoji?, fr, en }]
      const ids = paires.map((_, i) => i);
      const etat = sauve || {
        ordre: { fr: ctx.melanger(ids), en: ctx.melanger(ids) },
        trouvees: [], selection: null, erreurs: 0
      };

      const fini = () => etat.trouvees.length === paires.length;

      function terminer() {
        ctx.terminer({
          score: etat.erreurs, max: paires.length,
          etoiles: etat.erreurs === 0 ? 3 : etat.erreurs <= 2 ? 2 : 1,
          resume: { cle: 'resume.erreurs', vars: { n: etat.erreurs } }
        });
      }

      function toucher(cote, id) {
        if (fini() || etat.trouvees.includes(id)) return;
        const sel = etat.selection;
        if (!sel || sel.cote === cote) {
          etat.selection = sel && sel.cote === cote && sel.id === id ? null : { cote, id };
          if (etat.selection) ctx.annoncer(t('bilingue.choisi', { mot: paires[id][cote] }));
        } else {
          etat.selection = null;
          const a = paires[sel.id][sel.cote];
          const b = paires[id][cote];
          if (sel.id === id) {
            etat.trouvees.push(id);
            ctx.annoncer(t('bilingue.bravo', { a, b }));
          } else {
            etat.erreurs++;
            ctx.annoncer(t('bilingue.essaie', { a, b }));
          }
        }
        ctx.sauver(etat);
        ctx.avecFocus(rendre);
        if (fini()) setTimeout(terminer, 900);
      }

      function colonne(cote, avecEmoji) {
        return el('div', { class: 'bilingue-colonne' },
          el('p', { class: 'bilingue-titre' }, t('bilingue.colonne.' + cote)),
          el('ul', { class: 'bilingue-liste' }, etat.ordre[cote].map((id) => {
            const p = paires[id];
            const trouve = etat.trouvees.includes(id);
            const choisi = etat.selection && etat.selection.cote === cote && etat.selection.id === id;
            return el('li', null, el('button', {
              type: 'button', lang: cote,
              class: 'bilingue-mot' + (trouve ? ' bilingue-trouve' : ''),
              'aria-pressed': String(!!choisi),
              'aria-disabled': trouve ? 'true' : null,
              'data-focus': cote + '-' + id,
              onclick: () => toucher(cote, id)
            },
              trouve ? el('span', { class: 'bilingue-num', 'aria-hidden': 'true' }, String(etat.trouvees.indexOf(id) + 1)) : null,
              avecEmoji && p.emoji ? el('span', { 'aria-hidden': 'true' }, p.emoji + ' ') : null,
              p[cote],
              trouve ? el('span', { class: 'sr-only', lang: ctx.langue() }, ' — ' + t('bilingue.trouve')) : null));
          })));
      }

      function rendre() {
        const gauche = ctx.langue() === 'en' ? 'en' : 'fr';
        const droite = gauche === 'fr' ? 'en' : 'fr';
        ctx.zone.replaceChildren(
          el('p', { class: 'jeu-consigne' }, t('bilingue.consigne')),
          el('p', { class: 'jeu-compteur' }, t('bilingue.compteur', { ok: etat.trouvees.length, total: paires.length, n: etat.erreurs })),
          el('div', { class: 'bilingue-colonnes' }, colonne(gauche, true), colonne(droite, false))
        );
      }

      ctx.sauver(etat);
      rendre();
      if (fini()) terminer();
      return { rendre };
    }
  });
})();
