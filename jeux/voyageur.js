/*
 * Le Voyageur Malin — préparer la valise idéale pour la traversée.
 * On coche les objets utiles, on ferme la valise, puis chaque objet
 * est expliqué (✅ bien vu / ❌ oups).
 * Moussaillon : 8 objets amusants. Capitaine : 12 objets pratiques (passeport, adaptateur…).
 */
(function () {
  'use strict';

  Jeu.enregistrer({
    id: 'voyageur',
    emoji: '🧳',
    couleur: 'peche',
    titre: 'jeux.voyageur.titre',
    desc: 'jeux.voyageur.desc',
    duree: { moussaillon: 2, capitaine: 3 },
    illustration: `<svg viewBox="0 0 160 100" xmlns="http://www.w3.org/2000/svg">
      <rect x="62" y="14" width="36" height="18" rx="7" fill="none" stroke="#3d5a80" stroke-width="4"/>
      <rect x="34" y="28" width="92" height="60" rx="12" fill="#ffc9b0" stroke="#3d5a80" stroke-width="3"/>
      <path d="M58 28v60M102 28v60" stroke="#3d5a80" stroke-width="3"/>
      <circle cx="80" cy="50" r="10" fill="#d4f1e4" stroke="#3d5a80" stroke-width="2"/>
      <rect x="106" y="58" width="15" height="11" rx="2" fill="#fff0bf" stroke="#3d5a80" stroke-width="2"/>
      <rect x="39" y="38" width="14" height="10" rx="2" fill="#e6defb" stroke="#3d5a80" stroke-width="2"/>
      <circle cx="50" cy="93" r="4" fill="#3d5a80"/><circle cx="110" cy="93" r="4" fill="#3d5a80"/>
    </svg>`,

    creer(ctx, sauve) {
      const { el, t } = ctx;
      const objets = ctx.donnees.jeux.voyageur[ctx.profil]; // [{ emoji, bon, fr: { nom, explication }, en: {…} }]
      const nbBons = objets.filter((o) => o.bon).length;
      const etat = sauve || { ordre: ctx.melanger(objets.map((_, i) => i)), choisis: [], valide: false };

      // Un point par objet bien classé (pris s'il est utile, laissé s'il ne l'est pas)
      const score = () => objets.reduce((s, o, i) => s + (o.bon === etat.choisis.includes(i) ? 1 : 0), 0);

      function basculer(i) {
        if (etat.valide) return;
        etat.choisis = etat.choisis.includes(i) ? etat.choisis.filter((x) => x !== i) : etat.choisis.concat(i);
        ctx.sauver(etat);
        ctx.avecFocus(rendre);
      }

      function valider() {
        if (!etat.choisis.length) return;
        etat.valide = true;
        ctx.sauver(etat);
        rendre();
        ctx.annoncer(t('voyageur.resultat', { score: score(), max: objets.length }));
        ctx.zone.querySelector('[data-focus="resultat"]').focus();
      }

      function terminer() {
        const s = score();
        const ratio = s / objets.length;
        ctx.terminer({
          score: s, max: objets.length,
          etoiles: ratio === 1 ? 3 : ratio >= 0.75 ? 2 : 1,
          resume: { cle: 'resume.objets', vars: { score: s, max: objets.length } }
        });
      }

      function rendre() {
        const liste = el('ul', { class: 'voyageur-liste' }, etat.ordre.map((i) => {
          const o = objets[i];
          const tx = ctx.texte(o);
          const choisi = etat.choisis.includes(i);
          if (!etat.valide) {
            return el('li', null, el('button', {
              type: 'button', class: 'voyageur-objet', 'aria-pressed': String(choisi),
              'data-focus': 'objet-' + i, onclick: () => basculer(i)
            },
              el('span', { class: 'voyageur-emoji', 'aria-hidden': 'true' }, o.emoji),
              el('span', { class: 'voyageur-nom' }, tx.nom)));
          }
          // Après validation : chaque objet est expliqué
          const juste = o.bon === choisi;
          return el('li', { class: 'voyageur-objet ' + (juste ? 'voyageur-juste' : 'voyageur-faux') },
            el('span', { class: 'voyageur-emoji', 'aria-hidden': 'true' }, o.emoji),
            el('span', { class: 'voyageur-nom' }, tx.nom),
            el('span', { class: 'voyageur-verdict' },
              (juste ? t('voyageur.bienVu') : t('voyageur.oups')) + ' · ' + t(choisi ? 'voyageur.pris' : 'voyageur.laisse')),
            el('span', { class: 'voyageur-explication' }, tx.explication));
        }));

        ctx.zone.replaceChildren(
          el('p', { class: 'jeu-consigne' }, t('voyageur.consigne', { n: nbBons })),
          etat.valide
            ? el('h3', { class: 'jeu-question', tabindex: '-1', 'data-focus': 'resultat' },
              t('voyageur.resultat', { score: score(), max: objets.length }))
            : el('p', { class: 'jeu-compteur' }, t('voyageur.compteur', { n: etat.choisis.length })),
          liste,
          el('div', { class: 'jeu-pied' }, etat.valide
            ? el('button', { type: 'button', class: 'traversee-bouton', 'data-focus': 'terminer', onclick: terminer }, t('voyageur.terminer'))
            : el('button', {
              type: 'button', class: 'traversee-bouton', 'data-focus': 'valider',
              'aria-disabled': etat.choisis.length ? null : 'true', onclick: valider
            }, t('voyageur.valider')))
        );
      }

      ctx.sauver(etat);
      rendre();
      return { rendre };
    }
  });
})();
