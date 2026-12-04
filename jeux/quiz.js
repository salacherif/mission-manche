/*
 * Quiz de la Manche — 5 questions par niveau, tirées de data/questions.json
 * selon le profil et le niveau (champ « niveau » : 1 Facile, 2 Moyen, 3 Expert).
 * Moussaillon : questions simples avec emojis. Capitaine : culture générale.
 */
(function () {
  'use strict';

  const NB_QUESTIONS = 5;

  Jeu.enregistrer({
    id: 'quiz',
    icone: 'question',
    couleur: 'ciel',
    titre: 'jeux.quiz.titre',
    desc: 'jeux.quiz.desc',
    duree: { moussaillon: 3, capitaine: 4 },
    illustration: `<svg viewBox="0 0 160 100" xmlns="http://www.w3.org/2000/svg">
      <rect y="64" width="160" height="36" fill="#BAE6FD"/>
      <path d="M0 70q10-6 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0" fill="none" stroke="#7DD3FC" stroke-width="3"/>
      <path d="M52 10h56a14 14 0 0 1 14 14v16a14 14 0 0 1-14 14H80l-14 12 2-12H52a14 14 0 0 1-14-14V24a14 14 0 0 1 14-14z" fill="#fff" stroke="#0E7490" stroke-width="3" stroke-linejoin="round"/>
      <text x="80" y="43" text-anchor="middle" font-family="system-ui,sans-serif" font-size="30" font-weight="700" fill="#0E7490">?</text>
      <circle cx="138" cy="22" r="10" fill="#FBBF24"/>
    </svg>`,

    creer(ctx, sauve) {
      const { el, t } = ctx;
      const tout = ctx.donnees.questions[ctx.profil];
      const duNiveau = tout.filter((q) => q.niveau === ctx.niveau);
      const pool = duNiveau.length ? duNiveau : tout; // données sans niveau : toutes les questions
      const etat = sauve || {
        ids: ctx.melanger(pool.map((q) => q.id)).slice(0, NB_QUESTIONS),
        i: 0, score: 0, ordre: null, choix: null
      };

      const question = () => tout.find((q) => q.id === etat.ids[etat.i]);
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
        etat.reponses = etat.reponses || [];
        etat.reponses[etat.i] = k === q.bonne; // barre de progression en couleurs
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

        const reponses = etat.reponses || [];
        // Barre de progression : une case par question (verte = juste, corail = raté)
        const progression = el('ol', { class: 'quiz-progression', 'aria-hidden': 'true' },
          etat.ids.map((_, n) => el('li', {
            class: n < etat.i || (n === etat.i && repondu)
              ? (reponses[n] === true ? 'quiz-ok' : reponses[n] === false ? 'quiz-ko' : 'quiz-fait')
              : n === etat.i ? 'quiz-actuel' : null
          })));

        const choix = etat.ordre.map((k, pos) => {
          let classe = 'jeu-choix quiz-c' + (pos % 4);
          let prefixe = null; // icône bonne / mauvaise réponse (pas seulement la couleur)
          if (repondu && k === q.bonne) { classe += ' jeu-choix-bon'; prefixe = ctx.ic('coche-rond'); }
          else if (repondu && k === etat.choix) { classe += ' jeu-choix-faux'; prefixe = ctx.ic('croix-rond'); }
          return el('button', {
            type: 'button', class: classe, 'data-focus': 'choix-' + k,
            'aria-disabled': repondu ? 'true' : null, onclick: () => repondre(k)
          },
            el('span', { class: 'quiz-lettre', 'aria-hidden': 'true' }, prefixe || 'ABCD'[pos]),
            el('span', { class: 'quiz-texte' }, tq.choix[k]));
        });

        ctx.remplir(
          el('div', { class: 'quiz-entete' },
            el('p', { class: 'jeu-compteur quiz-compteur' }, t('quiz.question', { n: etat.i + 1, total: etat.ids.length })),
            el('p', { class: 'quiz-score' + (repondu && bon ? ' quiz-score-plus' : ''), 'data-icone': 'etoile-pleine' },
              t('quiz.score', { n: etat.score }))),
          progression,
          el('div', { class: 'quiz-carte' + (enfant && q.emoji ? ' quiz-carte-emoji' : '') + (repondu ? ' quiz-carte-fixe' : '') },
            enfant && q.emoji ? el('div', { class: 'jeu-emoji quiz-emoji', 'aria-hidden': 'true' }, q.emoji) : null,
            el('h3', { id: 'quiz-question', class: 'jeu-question', tabindex: '-1', 'data-focus': 'question' }, tq.question)),
          el('div', { class: 'jeu-choix-liste' + (enfant ? ' jeu-enfant' : ''), role: 'group', 'aria-labelledby': 'quiz-question' }, choix),
          repondu ? el('div', { class: 'jeu-retour ' + (bon ? 'jeu-retour-bon' : 'jeu-retour-faux') },
            el('span', { class: 'quiz-retour-tuile tuile ' + (bon ? 'tuile-menthe' : 'tuile-corail'), 'aria-hidden': 'true' },
              ctx.ic(ctx.icone(bon ? 'quiz.bravo' : 'quiz.presque'))),
            el('div', { class: 'quiz-retour-textes' },
              el('p', { class: 'jeu-verdict' }, bon ? t('quiz.bravo') : t('quiz.presque', { reponse: tq.choix[q.bonne] })),
              el('p', { class: 'jeu-explication', 'data-icone': 'ampoule' }, tq.explication))) : null,
          repondu ? el('div', { class: 'jeu-pied' },
            el('button', {
              type: 'button', class: 'traversee-bouton', 'data-focus': 'suivant', onclick: suivant,
              'data-icone-fin': ctx.iconeFin(dernier() ? 'quiz.terminer' : 'quiz.suivante')
            }, t(dernier() ? 'quiz.terminer' : 'quiz.suivante'))) : null
        );
      }

      preparer();
      ctx.sauver(etat);
      rendre();
      return { rendre };
    }
  });
})();
