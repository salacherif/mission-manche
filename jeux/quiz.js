/*
 * Quiz de la Manche — 6 questions tirées de data/questions.json selon le profil.
 * Moussaillon : questions simples avec emojis. Capitaine : culture générale.
 */
(function () {
  'use strict';

  const NB_QUESTIONS = 6;

  Jeu.enregistrer({
    id: 'quiz',
    emoji: '❓',
    couleur: 'ciel',
    titre: 'jeux.quiz.titre',
    desc: 'jeux.quiz.desc',
    duree: { moussaillon: 3, capitaine: 4 },
    illustration: `<svg viewBox="0 0 160 100" xmlns="http://www.w3.org/2000/svg">
      <rect y="64" width="160" height="36" fill="#bcdcf5"/>
      <path d="M0 70q10-6 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0" fill="none" stroke="#8fbfe6" stroke-width="3"/>
      <path d="M52 10h56a14 14 0 0 1 14 14v16a14 14 0 0 1-14 14H80l-14 12 2-12H52a14 14 0 0 1-14-14V24a14 14 0 0 1 14-14z" fill="#fff" stroke="#3d5a80" stroke-width="3" stroke-linejoin="round"/>
      <text x="80" y="43" text-anchor="middle" font-family="system-ui,sans-serif" font-size="30" font-weight="700" fill="#3d5a80">?</text>
      <circle cx="138" cy="22" r="10" fill="#ffe08a"/>
    </svg>`,

    creer(ctx, sauve) {
      const { el, t } = ctx;
      const pool = ctx.donnees.questions[ctx.profil];
      const etat = sauve || {
        ids: ctx.melanger(pool.map((q) => q.id)).slice(0, NB_QUESTIONS),
        i: 0, score: 0, ordre: null, choix: null
      };

      const question = () => pool.find((q) => q.id === etat.ids[etat.i]);
      const dernier = () => etat.i + 1 >= etat.ids.length;

      function preparer() {
        if (!etat.ordre) etat.ordre = ctx.melanger(ctx.texte(question()).choix.map((_, k) => k));
      }

      function repondre(k) {
        if (etat.choix !== null) return;
        const q = question();
        const tq = ctx.texte(q);
        etat.choix = k;
        if (k === q.bonne) etat.score++;
        ctx.sauver(etat);
        rendre();
        ctx.annoncer((k === q.bonne ? t('quiz.bravo') : t('quiz.presque', { reponse: tq.choix[q.bonne] })) + ' ' + tq.explication);
        ctx.zone.querySelector('[data-focus="suivant"]').focus();
      }

      function suivant() {
        if (dernier()) {
          const max = etat.ids.length;
          ctx.terminer({
            score: etat.score, max,
            etoiles: etat.score >= max - 1 ? 3 : etat.score >= max / 2 ? 2 : 1,
            resume: { cle: 'resume.points', vars: { score: etat.score, max } }
          });
          return;
        }
        etat.i++;
        etat.ordre = null;
        etat.choix = null;
        preparer();
        ctx.sauver(etat);
        rendre();
        ctx.zone.querySelector('[data-focus="question"]').focus();
      }

      function rendre() {
        preparer();
        const q = question();
        const tq = ctx.texte(q);
        const repondu = etat.choix !== null;
        const bon = etat.choix === q.bonne;
        const enfant = ctx.profil === 'moussaillon';

        const choix = etat.ordre.map((k) => {
          let classe = 'jeu-choix';
          let prefixe = '';
          if (repondu && k === q.bonne) { classe += ' jeu-choix-bon'; prefixe = '✅ '; }
          else if (repondu && k === etat.choix) { classe += ' jeu-choix-faux'; prefixe = '❌ '; }
          return el('button', {
            type: 'button', class: classe, 'data-focus': 'choix-' + k,
            'aria-disabled': repondu ? 'true' : null, onclick: () => repondre(k)
          }, prefixe + tq.choix[k]);
        });

        ctx.zone.replaceChildren(
          el('p', { class: 'jeu-compteur' }, t('quiz.question', { n: etat.i + 1, total: etat.ids.length })),
          enfant && q.emoji ? el('div', { class: 'jeu-emoji', 'aria-hidden': 'true' }, q.emoji) : null,
          el('h3', { id: 'quiz-question', class: 'jeu-question', tabindex: '-1', 'data-focus': 'question' }, tq.question),
          el('div', { class: 'jeu-choix-liste' + (enfant ? ' jeu-enfant' : ''), role: 'group', 'aria-labelledby': 'quiz-question' }, choix),
          repondu ? el('div', { class: 'jeu-retour ' + (bon ? 'jeu-retour-bon' : 'jeu-retour-faux') },
            el('p', { class: 'jeu-verdict' }, bon ? t('quiz.bravo') : t('quiz.presque', { reponse: tq.choix[q.bonne] })),
            el('p', null, '💡 ' + tq.explication)) : null,
          repondu ? el('div', { class: 'jeu-pied' },
            el('button', { type: 'button', class: 'traversee-bouton', 'data-focus': 'suivant', onclick: suivant },
              t(dernier() ? 'quiz.terminer' : 'quiz.suivante'))) : null
        );
      }

      preparer();
      ctx.sauver(etat);
      rendre();
      return { rendre };
    }
  });
})();
