/*
 * Memory Express — retrouver les paires de cartes cachées.
 * Niveaux : Moussaillon 4, 6 puis 8 paires ; Capitaine 6, 8 puis 10 paires.
 * Sans chronomètre : deux cartes différentes restent visibles jusqu'au
 * prochain toucher (le temps de bien les regarder).
 */
(function () {
  'use strict';

  // Nombre de paires selon le profil et le niveau (1, 2, 3)
  const PAIRES = { moussaillon: [4, 6, 8], capitaine: [6, 8, 10] };

  Jeu.enregistrer({
    id: 'memory',
    icone: 'cartes',
    couleur: 'lavande',
    titre: 'jeux.memory.titre',
    desc: 'jeux.memory.desc',
    duree: { moussaillon: 3, capitaine: 4 },
    illustration: `<svg viewBox="0 0 160 100" xmlns="http://www.w3.org/2000/svg">
      <g transform="rotate(-10 58 50)">
        <rect x="35" y="18" width="46" height="64" rx="8" fill="#CFFAFE" stroke="#0E7490" stroke-width="3"/>
        <path d="M46 30l24 40M70 30L46 70" stroke="#22D3EE" stroke-width="4" stroke-linecap="round"/>
      </g>
      <g transform="rotate(10 102 50)">
        <rect x="79" y="18" width="46" height="64" rx="8" fill="#fff" stroke="#0E7490" stroke-width="3"/>
        <path d="M102 34l5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2z" fill="#FBBF24" stroke="#0E7490" stroke-width="2" stroke-linejoin="round"/>
      </g>
    </svg>`,

    creer(ctx, sauve) {
      const { el, t } = ctx;
      const defs = ctx.donnees.jeux.memory.cartes; // [{ emoji, fr, en }]
      const nbPaires = Math.min(defs.length, PAIRES[ctx.profil][ctx.niveau - 1] || 6);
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
        const grille = el('div', { class: 'memory-grille memory-' + etat.cartes.length }, etat.cartes.map((c, pos) => {
          const trouvee = etat.trouvees.includes(pos);
          const visible = trouvee || etat.visibles.includes(pos);
          const label = trouvee ? t('memory.carteTrouvee', { n: pos + 1, nom: nom(c) })
            : visible ? t('memory.carte', { n: pos + 1, nom: nom(c) })
            : t('memory.carteCachee', { n: pos + 1 });
          // Dos de carte en 4 couleurs ; chaque paire trouvée prend sa propre couleur
          const paire = trouvee ? Math.floor(etat.trouvees.indexOf(pos) / 2) % 6 + 1 : 0;
          return el('button', {
            type: 'button',
            class: 'memory-carte memory-dos-' + (pos % 4) + (visible ? ' memory-visible' : '')
              + (trouvee ? ' memory-trouvee memory-paire-' + paire : ''),
            'aria-label': label, 'data-focus': 'carte-' + pos,
            'aria-disabled': trouvee ? 'true' : null, // reste focusable : le focus ne saute pas
            onclick: () => toucher(pos)
          }, el('span', { class: visible ? 'memory-face' : 'memory-dos', 'aria-hidden': 'true' }, visible ? defs[c].emoji : ''));
        }));

        ctx.remplir(
          el('p', { class: 'jeu-consigne' }, t('memory.consigne')),
          el('div', { class: 'memory-entete' },
            el('p', { class: 'jeu-compteur' }, t('memory.compteur', {
              n: etat.coups, trouvees: etat.trouvees.length / 2, total: etat.cartes.length / 2
            })),
            // une pastille par paire : elle se colore quand la paire est trouvée
            el('div', { class: 'memory-pastilles', 'aria-hidden': 'true' },
              Array.from({ length: etat.cartes.length / 2 }, (_, k) => el('span', {
                class: 'memory-pastille' + (k < etat.trouvees.length / 2 ? ' memory-paire-' + (k % 6 + 1) : '')
              })))),
          el('div', { class: 'memory-tapis' }, grille)
        );
      }

      ctx.sauver(etat);
      rendre();
      if (fini()) terminer(); // partie reprise déjà gagnée
      return { rendre };
    }
  });
})();
