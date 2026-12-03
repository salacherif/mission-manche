/*
 * Puzzle des Frontières — reconstituer la carte de la Manche
 * (Angleterre, tunnel, France). On touche une pièce, puis une autre :
 * elles s'échangent. Marche au doigt comme au clavier (Tab + Entrée).
 * Moussaillon : 6 pièces, numéros affichés. Capitaine : 9 pièces.
 */
(function () {
  'use strict';

  // Carte dessinée en SVG (300 × 200), découpée en pièces par CSS (background-position)
  const CARTE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200">
    <rect width="300" height="200" fill="#c9e2f8"/>
    <g fill="none" stroke="#9cc8ee" stroke-width="3" stroke-linecap="round">
      <path d="M128 52q8-5 16 0t16 0"/><path d="M30 118q8-5 16 0t16 0"/>
      <path d="M222 76q8-5 16 0t16 0"/><path d="M140 176q8-5 16 0t16 0"/>
    </g>
    <path d="M0 0H175C160 30 125 48 95 62S35 74 0 86Z" fill="#bfe9d6" stroke="#3d5a80" stroke-width="3"/>
    <path d="M300 200H85C115 172 158 152 200 142S272 112 300 100Z" fill="#ffd6c2" stroke="#3d5a80" stroke-width="3"/>
    <circle cx="262" cy="36" r="20" fill="#ffe08a"/>
    <g fill="#fff"><ellipse cx="200" cy="30" rx="22" ry="9"/><ellipse cx="214" cy="23" rx="13" ry="9"/></g>
    <path d="M97 60L203 142" stroke="#3d5a80" stroke-width="5" stroke-dasharray="10 7" stroke-linecap="round"/>
    <g transform="translate(150 101) rotate(37.7)">
      <rect x="-18" y="-8" width="36" height="16" rx="6" fill="#fff0bf" stroke="#3d5a80" stroke-width="3"/>
      <rect x="6" y="-4" width="8" height="8" rx="2" fill="#3d5a80"/>
    </g>
    <circle cx="97" cy="60" r="7" fill="#fff" stroke="#3d5a80" stroke-width="3"/>
    <circle cx="203" cy="142" r="7" fill="#fff" stroke="#3d5a80" stroke-width="3"/>
    <g font-family="system-ui,Segoe UI,sans-serif" font-weight="700" fill="#2b2d42">
      <text x="16" y="30" font-size="17">UK</text><text x="12" y="54" font-size="15">Folkestone</text>
      <text x="214" y="170" font-size="15">Calais</text><text x="258" y="190" font-size="17">FR</text>
    </g>
    <g transform="translate(55 158)">
      <path d="M-22 0H22L14 12H-14Z" fill="#fff" stroke="#3d5a80" stroke-width="3" stroke-linejoin="round"/>
      <path d="M0-2V-30L18-4Z" fill="#e6defb" stroke="#3d5a80" stroke-width="2.5" stroke-linejoin="round"/>
    </g>
  </svg>`;
  const IMAGE = 'data:image/svg+xml,' + encodeURIComponent(CARTE);

  Jeu.enregistrer({
    id: 'puzzle',
    emoji: '🧩',
    couleur: 'menthe',
    titre: 'jeux.puzzle.titre',
    desc: 'jeux.puzzle.desc',
    duree: { moussaillon: 3, capitaine: 5 },
    illustration: `<svg viewBox="0 0 160 100" xmlns="http://www.w3.org/2000/svg">
      <rect x="20" y="10" width="120" height="80" rx="10" fill="#bcdcf5" stroke="#3d5a80" stroke-width="3"/>
      <path d="M30 11.5h56C78 28 62 36 21.5 44V20a8.5 8.5 0 0 1 8.5-8.5z" fill="#bfe9d6"/>
      <path d="M130 88.5H72C84 70 104 62 138.5 56V80a8.5 8.5 0 0 1-8.5 8.5z" fill="#ffd6c2"/>
      <path d="M54 36l52 34" stroke="#3d5a80" stroke-width="3" stroke-dasharray="6 5"/>
      <path d="M80 11.5v77M21.5 50h117" stroke="#fff" stroke-width="3"/>
      <circle cx="80" cy="50" r="7" fill="#fff" stroke="#3d5a80" stroke-width="2"/>
    </svg>`,

    creer(ctx, sauve) {
      const { el, t } = ctx;
      const cols = 3;
      const lignes = ctx.profil === 'moussaillon' ? 2 : 3;
      const n = cols * lignes;

      function melangeNonResolu() {
        let p;
        do { p = ctx.melanger([...Array(n).keys()]); } while (p.every((v, i) => v === i));
        return p;
      }

      // pieces[position] = numéro de la pièce qui s'y trouve
      const etat = sauve || { pieces: melangeNonResolu(), selection: null, coups: 0, numeros: ctx.profil === 'moussaillon' };

      const bienPlacees = () => etat.pieces.filter((p, i) => p === i).length;
      const fini = () => bienPlacees() === n;

      function terminer() {
        ctx.terminer({
          score: etat.coups, max: n - 1,
          etoiles: etat.coups <= n ? 3 : etat.coups <= n * 2 ? 2 : 1,
          resume: { cle: 'resume.coups', vars: { n: etat.coups } }
        });
      }

      function toucher(pos) {
        if (fini()) return;
        if (etat.selection === null) {
          etat.selection = pos;
          ctx.annoncer(t('puzzle.selectionnee', { n: etat.pieces[pos] + 1 }));
        } else if (etat.selection === pos) {
          etat.selection = null;
        } else {
          const a = etat.selection;
          [etat.pieces[a], etat.pieces[pos]] = [etat.pieces[pos], etat.pieces[a]];
          etat.coups++;
          etat.selection = null;
          ctx.annoncer(t('puzzle.echange', { a: etat.pieces[pos] + 1, b: etat.pieces[a] + 1 }) + ' ' +
            t('puzzle.compteur', { n: etat.coups, ok: bienPlacees(), total: n }));
        }
        ctx.sauver(etat);
        ctx.avecFocus(rendre);
        if (fini()) setTimeout(terminer, 900);
      }

      function basculerNumeros() {
        etat.numeros = !etat.numeros;
        ctx.sauver(etat);
        ctx.avecFocus(rendre);
      }

      function rendre() {
        const grille = el('div', {
          class: 'puzzle-grille', role: 'group', 'aria-label': t('jeux.puzzle.titre'),
          style: `grid-template-columns:repeat(${cols},1fr)`
        }, etat.pieces.map((p, pos) => {
          const c = p % cols;
          const l = Math.floor(p / cols);
          const ok = p === pos;
          return el('button', {
            type: 'button',
            class: 'puzzle-piece' + (ok ? ' puzzle-bien' : ''),
            style: `background-image:url("${IMAGE}");background-size:${cols * 100}% ${lignes * 100}%;` +
              `background-position:${(c / (cols - 1)) * 100}% ${(l / (lignes - 1)) * 100}%`,
            'aria-pressed': String(etat.selection === pos),
            'aria-label': t('puzzle.piece', { n: p + 1, pos: pos + 1 }) + (ok ? t('puzzle.bienPlacee') : ''),
            'data-focus': 'pos-' + pos,
            onclick: () => toucher(pos)
          },
            etat.numeros ? el('span', { class: 'puzzle-num', 'aria-hidden': 'true' }, String(p + 1)) : null,
            ok ? el('span', { class: 'puzzle-ok', 'aria-hidden': 'true' }, '✓') : null);
        }));

        ctx.zone.replaceChildren(
          el('p', { class: 'jeu-consigne' }, t('puzzle.consigne')),
          el('p', { class: 'jeu-compteur' }, t('puzzle.compteur', { n: etat.coups, ok: bienPlacees(), total: n })),
          el('div', { class: 'puzzle-zone' },
            grille,
            el('figure', { class: 'puzzle-modele' },
              el('img', { src: IMAGE, alt: t('puzzle.modeleAlt') }),
              el('figcaption', null, t('puzzle.modele')))),
          el('div', { class: 'jeu-pied' },
            el('button', {
              type: 'button', class: 'traversee-lien', 'aria-pressed': String(etat.numeros),
              'data-focus': 'numeros', onclick: basculerNumeros
            }, t('puzzle.numeros')))
        );
      }

      ctx.sauver(etat);
      rendre();
      if (fini()) terminer();
      return { rendre };
    }
  });
})();
