/*
 * Le Voyageur Malin — préparer la valise idéale pour la traversée.
 * On coche les objets utiles, on ferme la valise, puis chaque objet
 * est expliqué (bien vu / oups, avec une icône).
 * Moussaillon : objets amusants. Capitaine : objets pratiques (passeport, adaptateur…).
 * Niveaux : 6, 9 puis 12 objets tirés au hasard (moitié utiles, moitié inutiles).
 */
(function () {
  'use strict';

  const NB_OBJETS = [6, 9, 12]; // selon le niveau

  Jeu.enregistrer({
    id: 'voyageur',
    icone: 'valise',
    couleur: 'peche',
    titre: 'jeux.voyageur.titre',
    desc: 'jeux.voyageur.desc',
    duree: { moussaillon: 2, capitaine: 3 },
    illustration: `<svg viewBox="0 0 160 100" xmlns="http://www.w3.org/2000/svg">
      <rect x="62" y="14" width="36" height="18" rx="7" fill="none" stroke="#0E7490" stroke-width="4"/>
      <rect x="34" y="28" width="92" height="60" rx="12" fill="#FED7AA" stroke="#0E7490" stroke-width="3"/>
      <path d="M58 28v60M102 28v60" stroke="#0E7490" stroke-width="3"/>
      <circle cx="80" cy="50" r="10" fill="#D5F2E4" stroke="#0E7490" stroke-width="2"/>
      <rect x="106" y="58" width="15" height="11" rx="2" fill="#FED7AA" stroke="#0E7490" stroke-width="2"/>
      <rect x="39" y="38" width="14" height="10" rx="2" fill="#CFFAFE" stroke="#0E7490" stroke-width="2"/>
      <circle cx="50" cy="93" r="4" fill="#0E7490"/><circle cx="110" cy="93" r="4" fill="#0E7490"/>
    </svg>`,

    creer(ctx, sauve) {
      const { el, t } = ctx;
      const tous = ctx.donnees.jeux.voyageur[ctx.profil]; // [{ emoji, bon, fr: { nom, explication }, en: {…} }]

      // Tirage des objets du niveau : autant d'utiles que d'inutiles (à un près)
      function tirer() {
        const n = Math.min(tous.length, NB_OBJETS[ctx.niveau - 1] || tous.length);
        const idx = tous.map((_, i) => i);
        const bons = ctx.melanger(idx.filter((i) => tous[i].bon));
        const mauvais = ctx.melanger(idx.filter((i) => !tous[i].bon));
        const nbBons = Math.min(bons.length, Math.ceil(n / 2));
        return ctx.melanger(bons.slice(0, nbBons).concat(mauvais.slice(0, n - nbBons)));
      }

      // v: 2 → les parties sauvegardées par l'ancienne version (sans niveaux) sont ignorées
      const etat = sauve && sauve.v === 2 ? sauve : { v: 2, ids: tirer(), choisis: [], valide: false };
      const objets = tous; // les index restent ceux des données
      const nbBons = etat.ids.filter((i) => objets[i].bon).length;

      // Un point par objet bien classé (pris s'il est utile, laissé s'il ne l'est pas)
      const score = () => etat.ids.reduce((s, i) => s + (objets[i].bon === etat.choisis.includes(i) ? 1 : 0), 0);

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
        ctx.annoncer(t('voyageur.resultat', { score: score(), max: etat.ids.length }));
        ctx.zone.querySelector('[data-focus="resultat"]').focus();
      }

      function terminer() {
        const s = score();
        const max = etat.ids.length;
        const ratio = s / max;
        ctx.terminer({
          score: s, max,
          etoiles: ratio === 1 ? 3 : ratio >= 0.75 ? 2 : 1,
          resume: { cle: 'resume.objets', vars: { score: s, max } }
        });
      }

      function rendre() {
        const liste = el('ul', { class: 'voyageur-liste' }, etat.ids.map((i, k) => {
          const o = objets[i];
          const teinte = ' voyageur-teinte-' + (k % 5); // bulle de couleur derrière l'emoji
          const tx = ctx.texte(o);
          const choisi = etat.choisis.includes(i);
          if (!etat.valide) {
            return el('li', null, el('button', {
              type: 'button', class: 'voyageur-objet' + teinte, 'aria-pressed': String(choisi),
              'data-focus': 'objet-' + i, onclick: () => basculer(i)
            },
              el('span', { class: 'voyageur-emoji', 'aria-hidden': 'true' }, o.emoji),
              el('span', { class: 'voyageur-nom' }, tx.nom)));
          }
          // Après validation : chaque objet est expliqué
          const juste = o.bon === choisi;
          return el('li', { class: 'voyageur-objet' + teinte + ' ' + (juste ? 'voyageur-juste' : 'voyageur-faux') },
            el('span', { class: 'voyageur-emoji', 'aria-hidden': 'true' }, o.emoji),
            el('span', { class: 'voyageur-nom' }, tx.nom),
            el('span', { class: 'voyageur-verdict', 'data-icone': ctx.icone(juste ? 'voyageur.bienVu' : 'voyageur.oups') },
              (juste ? t('voyageur.bienVu') : t('voyageur.oups')) + ' · ' + t(choisi ? 'voyageur.pris' : 'voyageur.laisse')),
            el('span', { class: 'voyageur-explication' }, tx.explication));
        }));

        // Emplacements de la valise : un par objet utile, rempli par les objets choisis
        const places = Math.max(nbBons, etat.choisis.length);
        const emplacements = el('div', { class: 'voyageur-places', 'aria-hidden': 'true' },
          Array.from({ length: places }, (_, k) => {
            const i = etat.choisis[k];
            return el('span', { class: 'voyageur-place' + (i !== undefined ? ' voyageur-place-pleine' : '') + (k >= nbBons ? ' voyageur-place-trop' : '') },
              i !== undefined ? objets[i].emoji : '');
          }));

        const s = score();
        ctx.remplir(
          el('p', { class: 'jeu-consigne' }, t('voyageur.consigne', { n: nbBons })),
          etat.valide
            ? el('div', { class: 'voyageur-bilan' + (s === etat.ids.length ? ' voyageur-bilan-parfait' : '') },
              el('span', { class: 'tuile tuile-ambre voyageur-bilan-tuile', 'aria-hidden': 'true' }, ctx.ic('valise')),
              el('h3', { class: 'jeu-question', tabindex: '-1', 'data-focus': 'resultat' },
                t('voyageur.resultat', { score: s, max: etat.ids.length })))
            : el('div', { class: 'voyageur-entete' },
              el('p', { class: 'jeu-compteur' }, t('voyageur.compteur', { n: etat.choisis.length })),
              emplacements),
          el('div', { class: 'voyageur-valise' }, liste),
          el('div', { class: 'jeu-pied' }, etat.valide
            ? el('button', { type: 'button', class: 'traversee-bouton', 'data-focus': 'terminer', 'data-icone-fin': ctx.iconeFin('voyageur.terminer'), onclick: terminer }, t('voyageur.terminer'))
            : el('button', {
              type: 'button', class: 'traversee-bouton', 'data-focus': 'valider', 'data-icone': ctx.icone('voyageur.valider'),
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
