/*
 * Puzzle des Frontières — reconstituer la carte de la Manche
 * (Angleterre, tunnel, France). On touche une pièce, puis une autre :
 * elles s'échangent. Marche au doigt comme au clavier (Tab + Entrée).
 * Une image différente par niveau : la carte, le Shuttle sous la mer, Calais la nuit.
 * Moussaillon : 4, 6 puis 9 pièces (numéros affichés). Capitaine : 6, 9 puis 12 pièces.
 */
(function () {
  'use strict';

  // Carte dessinée en SVG (300 × 200), découpée en pièces par CSS (background-position)
  const CARTE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200">
    <rect width="300" height="200" fill="#BAE6FD"/>
    <g fill="none" stroke="#7DD3FC" stroke-width="3" stroke-linecap="round">
      <path d="M128 52q8-5 16 0t16 0"/><path d="M30 118q8-5 16 0t16 0"/>
      <path d="M222 76q8-5 16 0t16 0"/><path d="M140 176q8-5 16 0t16 0"/>
    </g>
    <path d="M0 0H175C160 30 125 48 95 62S35 74 0 86Z" fill="#8FD0A3" stroke="#0E7490" stroke-width="3"/>
    <path d="M300 200H85C115 172 158 152 200 142S272 112 300 100Z" fill="#BDE5CB" stroke="#0E7490" stroke-width="3"/>
    <circle cx="262" cy="36" r="20" fill="#FBBF24"/>
    <g fill="#fff"><ellipse cx="200" cy="30" rx="22" ry="9"/><ellipse cx="214" cy="23" rx="13" ry="9"/></g>
    <path d="M97 60L203 142" stroke="#0E7490" stroke-width="5" stroke-dasharray="10 7" stroke-linecap="round"/>
    <g transform="translate(150 101) rotate(37.7)">
      <rect x="-18" y="-8" width="36" height="16" rx="6" fill="#FED7AA" stroke="#0E7490" stroke-width="3"/>
      <rect x="6" y="-4" width="8" height="8" rx="2" fill="#0E7490"/>
    </g>
    <circle cx="97" cy="60" r="7" fill="#fff" stroke="#0E7490" stroke-width="3"/>
    <circle cx="203" cy="142" r="7" fill="#fff" stroke="#0E7490" stroke-width="3"/>
    <g font-family="system-ui,Segoe UI,sans-serif" font-weight="700" fill="#1E293B">
      <text x="16" y="30" font-size="17">UK</text><text x="12" y="54" font-size="15">Folkestone</text>
      <text x="214" y="170" font-size="15">Calais</text><text x="258" y="190" font-size="17">FR</text>
    </g>
    <g transform="translate(55 158)">
      <path d="M-22 0H22L14 12H-14Z" fill="#fff" stroke="#0E7490" stroke-width="3" stroke-linejoin="round"/>
      <path d="M0-2V-30L18-4Z" fill="#CFFAFE" stroke="#0E7490" stroke-width="2.5" stroke-linejoin="round"/>
    </g>
  </svg>`;

  // Niveau 2 : le Shuttle dans son tunnel, sous la mer
  const SHUTTLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200">
    <rect width="300" height="60" fill="#E0F2FE"/>
    <circle cx="250" cy="26" r="15" fill="#FBBF24"/>
    <g fill="#fff"><ellipse cx="70" cy="24" rx="24" ry="9"/><ellipse cx="86" cy="17" rx="14" ry="10"/></g>
    <rect y="56" width="300" height="70" fill="#7DD3FC"/>
    <path d="M0 58q12-6 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0" fill="none" stroke="#fff" stroke-width="3"/>
    <g transform="translate(150 56)">
      <path d="M-40-4H42L34 8H-32Z" fill="#fff" stroke="#0E7490" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="-26" y="-16" width="44" height="12" rx="3" fill="#fff" stroke="#0E7490" stroke-width="2.5"/>
      <path d="M-12-16v-8h8v8" fill="#FF7A59" stroke="#0E7490" stroke-width="2"/>
    </g>
    <g fill="#FF7A59"><path d="M50 96c9-7 20-7 27 0c-7 7-18 7-27 0z"/><path d="M50 96l-8-6v12z"/></g>
    <g fill="#FBBF24"><path d="M236 104c-8-6-17-6-23 0c6 6 15 6 23 0z"/><path d="M236 104l7-5v10z"/></g>
    <g fill="none" stroke="#fff" stroke-width="2"><circle cx="118" cy="92" r="3"/><circle cx="124" cy="82" r="2"/><circle cx="190" cy="98" r="2.5"/></g>
    <rect y="122" width="300" height="78" fill="#FDE68A"/>
    <path d="M0 122q30 8 60 0t60 0 60 0 60 0 60 0" fill="#FCD34D"/>
    <path d="M14 112q-6-8 0-16t0-16M262 116q6-8 0-14t0-14" fill="none" stroke="#10B981" stroke-width="4" stroke-linecap="round"/>
    <rect x="-10" y="140" width="320" height="42" rx="21" fill="#334155" stroke="#0E7490" stroke-width="3"/>
    <path d="M10 146h280" stroke="#FCD34D" stroke-width="3" stroke-dasharray="2 16" stroke-linecap="round"/>
    <g transform="translate(150 161)">
      <rect x="-118" y="-12" width="60" height="24" rx="6" fill="#fff" stroke="#0E7490" stroke-width="2.5"/>
      <rect x="-54" y="-12" width="60" height="24" rx="6" fill="#fff" stroke="#0E7490" stroke-width="2.5"/>
      <rect x="-112" y="-7" width="48" height="7" rx="2" fill="#1E293B"/>
      <rect x="-48" y="-7" width="48" height="7" rx="2" fill="#1E293B"/>
      <rect x="-118" y="4" width="60" height="3" fill="#FF7A59"/><rect x="-54" y="4" width="60" height="3" fill="#FF7A59"/>
      <path d="M10-12H58C72-12 84-2 86 10V12H10Z" fill="#4F46E5" stroke="#0E7490" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M58-9C68-8 76-3 79 4H58Z" fill="#22D3EE"/>
      <circle cx="82" cy="8" r="2.6" fill="#FEF3C7"/>
      <path d="M90 2L140-14V22Z" fill="#FEF3C7" fill-opacity="0.55"/>
    </g>
    <g font-family="system-ui,Segoe UI,sans-serif" font-weight="700" fill="#0E7490" font-size="13">
      <text x="12" y="196">UK</text><text x="268" y="196">FR</text>
    </g>
  </svg>`;

  // Niveau 3 : Calais la nuit (beffroi, phare, maisons éclairées)
  const CALAIS = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200">
    <rect width="300" height="200" fill="#1E1B4B"/>
    <rect y="70" width="300" height="80" fill="#312E81"/>
    <circle cx="246" cy="34" r="16" fill="#FEF3C7"/><circle cx="240" cy="30" r="3" fill="#FDE68A"/>
    <g fill="#fff"><circle cx="30" cy="20" r="1.6"/><circle cx="80" cy="40" r="1.2"/><circle cx="120" cy="16" r="1.8"/>
      <circle cx="170" cy="34" r="1.2"/><circle cx="206" cy="12" r="1.5"/><circle cx="286" cy="66" r="1.2"/><circle cx="56" cy="62" r="1"/></g>
    <path d="M44 56L-10 30V84Z" fill="#FDE68A" fill-opacity="0.5"/>
    <path d="M38 140V60h12v80z" fill="#fff" stroke="#94A3B8" stroke-width="1.5"/>
    <rect x="36" y="48" width="16" height="12" fill="#0F172A"/><rect x="39" y="50" width="10" height="8" rx="1.5" fill="#FDE68A"/>
    <path d="M36 48l8-8 8 8z" fill="#0F172A"/>
    <path d="M146 140V58h20v82z" fill="#7C2D12"/><path d="M144 58h24l-12-30z" fill="#9A3412"/>
    <circle cx="156" cy="74" r="6" fill="#FEF3C7" stroke="#7C2D12" stroke-width="2"/>
    <g fill="#C2410C"><path d="M70 140v-36h26v36zM100 140v-28h24v28zM172 140v-40h24v40zM200 140v-30h28v30zM232 140v-44h22v44zM258 140v-26h30v26z"/></g>
    <g fill="#7C2D12"><path d="M68 104l15-12 15 12zM98 112l14-11 14 11zM170 100l14-12 14 12zM198 110l16-12 16 12zM230 96l13-12 13 12zM256 114l17-12 17 12z"/></g>
    <g fill="#FDE68A"><rect x="76" y="112" width="6" height="7" rx="1"/><rect x="86" y="124" width="6" height="7" rx="1"/>
      <rect x="106" y="120" width="6" height="7" rx="1"/><rect x="178" y="108" width="6" height="7" rx="1"/><rect x="186" y="124" width="6" height="7" rx="1"/>
      <rect x="208" y="118" width="6" height="7" rx="1"/><rect x="218" y="126" width="6" height="7" rx="1"/><rect x="238" y="104" width="6" height="7" rx="1"/>
      <rect x="240" y="122" width="6" height="7" rx="1"/><rect x="266" y="122" width="6" height="7" rx="1"/><rect x="152" y="96" width="8" height="10" rx="4"/></g>
    <rect y="140" width="300" height="20" fill="#A16207"/>
    <rect y="158" width="300" height="42" fill="#0C4A6E"/>
    <path d="M0 162q12-5 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0" fill="none" stroke="#38BDF8" stroke-width="2"/>
    <path d="M0 178q12-5 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0" fill="none" stroke="#0EA5E9" stroke-width="2" opacity="0.6"/>
    <g fill="#FDE68A" opacity="0.5"><rect x="152" y="166" width="8" height="2" rx="1"/><rect x="150" y="174" width="12" height="2" rx="1"/><rect x="153" y="182" width="6" height="2" rx="1"/></g>
    <g transform="translate(232 166)"><path d="M-20 0H20L14 9H-14Z" fill="#fff" stroke="#0E7490" stroke-width="2"/><path d="M1-2V-26L16-3Z" fill="#E0F2FE" stroke="#0E7490" stroke-width="2"/></g>
    <text x="14" y="192" font-family="system-ui,Segoe UI,sans-serif" font-weight="700" fill="#fff" font-size="15">Calais</text>
  </svg>`;

  const vers = (svg) => 'data:image/svg+xml,' + encodeURIComponent(svg);
  const IMAGES = [vers(CARTE), vers(SHUTTLE), vers(CALAIS)]; // une image par niveau
  // Grille (colonnes × lignes) selon le profil et le niveau
  const GRILLES = {
    moussaillon: [[2, 2], [3, 2], [3, 3]],
    capitaine: [[3, 2], [3, 3], [4, 3]]
  };

  Jeu.enregistrer({
    id: 'puzzle',
    icone: 'puzzle',
    couleur: 'menthe',
    titre: 'jeux.puzzle.titre',
    desc: 'jeux.puzzle.desc',
    duree: { moussaillon: 3, capitaine: 5 },
    illustration: `<svg viewBox="0 0 160 100" xmlns="http://www.w3.org/2000/svg">
      <rect x="20" y="10" width="120" height="80" rx="10" fill="#BAE6FD" stroke="#0E7490" stroke-width="3"/>
      <path d="M30 11.5h56C78 28 62 36 21.5 44V20a8.5 8.5 0 0 1 8.5-8.5z" fill="#8FD0A3"/>
      <path d="M130 88.5H72C84 70 104 62 138.5 56V80a8.5 8.5 0 0 1-8.5 8.5z" fill="#BDE5CB"/>
      <path d="M54 36l52 34" stroke="#0E7490" stroke-width="3" stroke-dasharray="6 5"/>
      <path d="M80 11.5v77M21.5 50h117" stroke="#fff" stroke-width="3"/>
      <circle cx="80" cy="50" r="7" fill="#fff" stroke="#0E7490" stroke-width="2"/>
    </svg>`,

    creer(ctx, sauve) {
      const { el, t } = ctx;
      const [cols, lignes] = (GRILLES[ctx.profil] || GRILLES.capitaine)[ctx.niveau - 1] || [3, 3];
      const n = cols * lignes;
      const IMAGE = IMAGES[ctx.niveau - 1] || IMAGES[0];
      const alt = ['puzzle.modeleAlt', 'puzzle.modeleAlt2', 'puzzle.modeleAlt3'][ctx.niveau - 1] || 'puzzle.modeleAlt';

      function melangeNonResolu() {
        let p;
        do { p = ctx.melanger([...Array(n).keys()]); } while (p.every((v, i) => v === i));
        return p;
      }

      // pieces[position] = numéro de la pièce qui s'y trouve
      const etat = sauve && sauve.pieces && sauve.pieces.length === n ? sauve
        : { pieces: melangeNonResolu(), selection: null, coups: 0, numeros: ctx.profil === 'moussaillon' };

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
          class: 'puzzle-grille' + (fini() ? ' puzzle-fini' : ''), role: 'group', 'aria-label': t('jeux.puzzle.titre'),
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
            ok ? el('span', { class: 'puzzle-ok', 'aria-hidden': 'true' }, ctx.ic('coche')) : null);
        }));

        ctx.remplir(
          el('p', { class: 'jeu-consigne' }, t(ctx.niveau === 1 ? 'puzzle.consigne' : 'puzzle.consigneImage')),
          el('p', { class: 'jeu-compteur' }, t('puzzle.compteur', { n: etat.coups, ok: bienPlacees(), total: n })),
          el('div', { class: 'puzzle-barre', 'aria-hidden': 'true' },
            el('span', { style: `width:${(bienPlacees() / n) * 100}%` })),
          el('div', { class: 'puzzle-zone' },
            el('div', { class: 'puzzle-cadre' }, grille),
            el('figure', { class: 'puzzle-modele' },
              el('img', { src: IMAGE, alt: t(alt) }),
              el('figcaption', null, t('puzzle.modele')))),
          el('div', { class: 'jeu-pied' },
            el('button', {
              type: 'button', class: 'traversee-lien', 'aria-pressed': String(etat.numeros),
              'data-focus': 'numeros', 'data-icone': ctx.icone('puzzle.numeros'), onclick: basculerNumeros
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
