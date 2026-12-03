/*
 * Memory Express — retrouver les paires de cartes cachées.
 * Moussaillon : 6 paires (12 cartes). Capitaine : 8 paires (16 cartes).
 * Sans chronomètre : deux cartes différentes restent visibles jusqu'au
 * prochain toucher (le temps de bien les regarder).
 */
(function () {
  'use strict';

  Jeu.enregistrer({
    id: 'memory',
    emoji: '🃏',
    couleur: 'lavande',
    titre: 'jeux.memory.titre',
    desc: 'jeux.memory.desc',
    duree: { moussaillon: 3, capitaine: 4 },
    illustration: `<svg viewBox="0 0 160 100" xmlns="http://www.w3.org/2000/svg">
      <g transform="rotate(-10 58 50)">
        <rect x="35" y="18" width="46" height="64" rx="8" fill="#e6defb" stroke="#3d5a80" stroke-width="3"/>
        <path d="M46 30l24 40M70 30L46 70" stroke="#b9a8ef" stroke-width="4" stroke-linecap="round"/>
      </g>
      <g transform="rotate(10 102 50)">
        <rect x="79" y="18" width="46" height="64" rx="8" fill="#fff" stroke="#3d5a80" stroke-width="3"/>
        <path d="M102 34l5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2z" fill="#ffd166" stroke="#3d5a80" stroke-width="2" stroke-linejoin="round"/>
      </g>
    </svg>`,

    creer(ctx, sauve) {
      const { el, t } = ctx;
      const defs = ctx.donnees.jeux.memory.cartes; // [{ emoji, fr, en }]
      const nbPaires = ctx.profil === 'moussaillon' ? 6 : 8;
      const etat = sauve || {
        cartes: ctx.melanger(ctx.melanger(defs.map((_, i) => i)).slice(0, nbPaires).flatMap((i) => [i, i])),
        trouvees: [], visibles: [], coups: 0
      };

      const nom = (c) => ctx.texte(defs[c]);
      const fini = () => etat.trouvees.length === etat.cartes.length;

      function terminer() {
        const n = etat.cartes.length / 2;
        ctx.terminer({
          score: etat.coups, max: n,
          etoiles: etat.coups <= Math.round(n * 1.5) ? 3 : etat.coups <= n * 2.5 ? 2 : 1,
          resume: { cle: 'resume.coups', vars: { n: etat.coups } }
        });
      }

      function toucher(pos) {
        if (fini()) return;
        // Deux cartes différentes étaient visibles : on les recache d'abord.
        if (etat.visibles.length === 2) etat.visibles = [];
        if (etat.trouvees.includes(pos) || etat.visibles.includes(pos)) { ctx.avecFocus(rendre); return; }

        etat.visibles.push(pos);
        if (etat.visibles.length === 2) {
          etat.coups++;
          const [a, b] = etat.visibles;
          if (etat.cartes[a] === etat.cartes[b]) {
            etat.trouvees.push(a, b);
            etat.visibles = [];
            ctx.annoncer(t('memory.paire', { nom: nom(etat.cartes[a]) }));
          } else {
            ctx.annoncer(t('memory.pasPareil', { a: nom(etat.cartes[a]), b: nom(etat.cartes[b]) }));
          }
        } else {
          ctx.annoncer(nom(etat.cartes[pos]));
        }
        ctx.sauver(etat);
        ctx.avecFocus(rendre);
        if (fini()) setTimeout(terminer, 900); // le temps de voir la grille complète
      }

      function rendre() {
        const grille = el('div', { class: 'memory-grille' }, etat.cartes.map((c, pos) => {
          const trouvee = etat.trouvees.includes(pos);
          const visible = trouvee || etat.visibles.includes(pos);
          const label = trouvee ? t('memory.carteTrouvee', { n: pos + 1, nom: nom(c) })
            : visible ? t('memory.carte', { n: pos + 1, nom: nom(c) })
            : t('memory.carteCachee', { n: pos + 1 });
          return el('button', {
            type: 'button',
            class: 'memory-carte' + (visible ? ' memory-visible' : '') + (trouvee ? ' memory-trouvee' : ''),
            'aria-label': label, 'data-focus': 'carte-' + pos,
            'aria-disabled': trouvee ? 'true' : null, // reste focusable : le focus ne saute pas
            onclick: () => toucher(pos)
          }, el('span', { 'aria-hidden': 'true' }, visible ? defs[c].emoji : '?'));
        }));

        ctx.zone.replaceChildren(
          el('p', { class: 'jeu-consigne' }, t('memory.consigne')),
          el('p', { class: 'jeu-compteur' }, t('memory.compteur', {
            n: etat.coups, trouvees: etat.trouvees.length / 2, total: etat.cartes.length / 2
          })),
          grille
        );
      }

      ctx.sauver(etat);
      rendre();
      if (fini()) terminer(); // partie reprise déjà gagnée
      return { rendre };
    }
  });
})();
