# 🚆 Mission sous la Manche — mode « Traversée »

Projet réalisé pour la **Nuit de l'Info 2026**, défi **« Mission sous la Manche »** proposé par **Getlink Eurotunnel**.

## Le défi

Pendant une traversée en Shuttle (environ 35 minutes), le réseau mobile disparaît ou devient très lent. Le défi demande d'ajouter à une application un mode **« Traversée sous la Manche »** qui lui permet de continuer à fonctionner **hors ligne**, en réagissant aux moments du voyage :

| Événement | Réaction de l'interface |
|---|---|
| Remous | l'écran tremble légèrement |
| Passage dans le tunnel | passage en mode sombre |
| Contrôle britannique | l'interface passe en anglais |
| Retour côté français | retour au français |
| Pause en famille | mini-jeu hors connexion, pour les enfants et les adultes |

Contraintes : frontend uniquement (HTML, CSS, JavaScript sans framework), aucun backend, et un module facile à intégrer dans un autre projet.

## Fonctionnalités

### Hors ligne
- Un **Service Worker** ([sw.js](sw.js)) met en cache tous les fichiers dès la première visite. L'application s'ouvre et fonctionne ensuite sans réseau.
- Stratégie **« stale-while-revalidate »** : la réponse vient du cache **immédiatement** (rien à attendre sur un réseau dégradé), puis le cache est mis à jour en arrière-plan quand le réseau répond.
- **Pas d'erreur hors ligne** : sans réseau, le Service Worker ne tente aucune requête. S'il est réinstallé hors ligne, il reprend les fichiers de l'ancien cache.
- **Bannière réseau** en haut de l'écran, sur toute la largeur. Elle ne recouvre jamais le contenu.
  - « 📴 Réseau coupé… » : rouge, reste affichée tant que le réseau est coupé.
  - « 📶 Réseau rétabli » : verte, disparaît après 4 s.
- Bouton discret **« 📡 Simuler une coupure réseau (démo) »**, qui s'ajoute à la vraie détection `online`/`offline`.

### La traversée
- Le bouton **🚆 Mode Traversée** affiche une barre en bas de l'écran : un train avance de **Folkestone (UK)** à **Calais (FR)**, avec le tunnel dessiné et le temps restant.
- La durée est **réglable** : 3 minutes pour la démo, `?duree=30` dans l'URL pour 30 secondes.
- **Étapes déclenchées selon la position du train** :

| Position | Étape | Effet |
|---|---|---|
| 0 % | Embarquement | message de départ |
| 10 % | Remous | secousse d'environ 3 s (désactivée si `prefers-reduced-motion`) |
| 25 % | Entrée dans le tunnel | mode sombre + lumières de tunnel qui défilent |
| 50 % | Contrôle britannique | toute l'interface passe en anglais |
| 65 % | Pause en famille | le bouton du mini-jeu est mis en avant |
| 85 % | Sortie du tunnel | retour au mode clair et au français |
| 100 % | Arrivée à Calais | message d'arrivée |

- Chaque étape affiche un **message court**, annoncé aux lecteurs d'écran, dans la bonne langue.
- La traversée **reprend où elle en était** après un rechargement de la page, même hors ligne.
- Un bouton **Arrêter** permet d'interrompre la traversée et de revenir à l'état normal.

### Espace « Pause en famille »
- Titre **« On joue pendant la traversée ? »**, dans un style pastel (version assombrie dans le tunnel).
- **Profil commun à tous les jeux** : 🧒 **Moussaillon** (enfant) ou 🧑 **Capitaine** (adulte).
- **5 jeux**, chacun sur une carte avec illustration SVG, durée, bouton **Jouer**, puis **« Terminé · score »** et ses étoiles :

| Jeu | Fichier | Moussaillon | Capitaine |
|---|---|---|---|
| ❓ Quiz de la Manche | [jeux/quiz.js](jeux/quiz.js) | questions simples avec emojis | culture générale sur le tunnel, la Manche, la France et l'Angleterre |
| 🃏 Memory Express | [jeux/memory.js](jeux/memory.js) | 6 paires | 8 paires |
| 🧳 Le Voyageur Malin | [jeux/voyageur.js](jeux/voyageur.js) | 8 objets amusants | 12 objets pratiques, chacun expliqué |
| 🧩 Puzzle des Frontières | [jeux/puzzle.js](jeux/puzzle.js) | 6 pièces, numéros affichés | 9 pièces |
| 💬 Défi Bilingue | [jeux/bilingue.js](jeux/bilingue.js) | 6 mots de voyage avec un dessin SVG | 10 mots de voyage, sans dessin, avec chrono |

- **Train de la famille** : chaque jeu terminé fait avancer le train d'une gare et rapporte de 1 à 3 étoiles. On garde le meilleur résultat de chaque jeu, et tout le monde gagne ensemble.
- **Sauvegarde dans `localStorage`** : les scores, et la partie en cours de chaque jeu (bouton **▶ Continuer**).
- **FR et EN** : les jeux suivent la langue active et passent en anglais au contrôle britannique, même ouverts. Contenus dans [data/questions.json](data/questions.json) et [data/jeux.json](data/jeux.json).
- **Au doigt et au clavier** : de gros boutons, sans glisser-déposer ni chronomètre. Le puzzle se joue en touchant deux pièces pour les échanger.

### Accessibilité
- Tout se fait **au clavier** : boutons natifs, fenêtre `<dialog>` (Échap pour fermer), focus placé sur chaque nouvelle question.
- **Focus toujours visible** et contrasté : anneau sombre sur fond clair, jaune sur fond sombre.
- **Contrastes** d'au moins 4,5:1 pour les textes. Les bonnes et mauvaises réponses sont marquées par ✅/❌, pas seulement par la couleur.
- **`aria-live`** sur la bannière réseau, les messages d'étape et chaque action des jeux (« Paire trouvée : poisson ! », « Pièces 3 et 5 échangées »…).
- **`prefers-reduced-motion`** : aucune secousse ni animation.
- **Gros boutons** : au moins 44 px.
- **Adapté au téléphone** : la barre et le jeu se réorganisent sur petit écran.
- **Bilingue** : tous les textes viennent de [lang/fr.json](lang/fr.json) et [lang/en.json](lang/en.json), et l'attribut `lang` de la page suit la langue active.

## Structure

```
index.html            page de démonstration
traversee.css         styles (classes préfixées .traversee- et .jeu-)
traversee.js          module : réseau, traversée, étapes, traductions
jeu.js                espace « Pause en famille » (cartes, profil, train)
jeux/*.js             un fichier par jeu (quiz, memory, voyageur, puzzle, bilingue)
sw.js                 Service Worker (cache hors ligne)
favicon.svg           icône
lang/fr.json          textes en français
lang/en.json          textes en anglais
data/questions.json   questions du quiz (FR + EN)
data/jeux.json        contenus des autres jeux (FR + EN)
```

## Lancer le projet

Les Service Workers ne fonctionnent pas si on ouvre le fichier en double-cliquant dessus (`file://`). Il faut un petit serveur local :

- **VS Code** : extension **Live Server** → clic droit sur `index.html` → *Open with Live Server*.
- **Ou en ligne de commande** : `python -m http.server 8000`, puis ouvrir `http://localhost:8000`.

## Tester le mode hors ligne (Chrome)

1. Ouvrir la page une première fois avec le réseau. Le cache se remplit.
2. **F12 → onglet Application → Service workers** : `sw.js` doit être indiqué *activated and is running*. Dans **Cache storage**, le cache `traversee-v8` doit contenir les 15 fichiers.
3. **Onglet Network → menu « No throttling » → Offline**. La bannière rouge s'affiche.
4. Recharger la page avec **F5** : elle s'affiche quand même (dans Network, la colonne *Size* indique « (ServiceWorker) »).
5. Lancer **🚆 Mode Traversée** puis **🎲 Pause en famille**, et jouer aux 5 jeux : tout fonctionne, y compris le passage en anglais.
6. Remettre **No throttling** : la bannière verte « Réseau rétabli » s'affiche.

**Astuces :**
- Pour une démo rapide, utilisez `index.html?duree=30`.
- Pendant le développement, cochez **Update on reload** dans *Application → Service workers*, ou utilisez **Ctrl+Maj+R**, pour voir vos modifications.
- Pour tester les mouvements réduits : **Ctrl+Maj+P** dans DevTools → *Emulate CSS prefers-reduced-motion: reduce*.
- Pour tester sur téléphone : **Ctrl+Maj+M** dans DevTools.

## Intégrer le module dans un autre projet

### 1. Copier les fichiers
`traversee.css`, `traversee.js`, `jeu.js`, `jeux/`, `sw.js`, `lang/`, `data/` et, si besoin, `favicon.svg`.

### 2. Ajouter dans la page
```html
<link rel="stylesheet" href="traversee.css">

<main>                                 <!-- zone qui tremble pendant les remous -->
  <button id="traversee-demarrer" class="traversee-bouton" type="button"
          data-i18n="traversee.demarrer">🚆 Mode Traversée</button>
  <!-- facultatif, pour la démo -->
  <button id="traversee-simuler" class="traversee-lien" type="button"
          data-i18n="demo.simulerCoupure">📡 Simuler une coupure réseau (démo)</button>
</main>

<script src="traversee.js"></script>
<script src="jeu.js"></script>
<script src="jeux/quiz.js"></script>
<script src="jeux/memory.js"></script>
<script src="jeux/voyageur.js"></script>
<script src="jeux/puzzle.js"></script>
<script src="jeux/bilingue.js"></script>
<script>
  Traversee.init({ swPath: 'sw.js', dureeMs: 35 * 60 * 1000 })
    .then(() => Jeu.init({ questions: 'data/questions.json', jeux: 'data/jeux.json' }));
</script>
```
La bannière réseau, la barre de traversée, les messages, les lumières du tunnel et la fenêtre du jeu sont **créés automatiquement**.

### 3. Mettre à jour la liste du cache
Dans [sw.js](sw.js), ajouter **les fichiers du projet hôte** à `FICHIERS` (pages, CSS, JS, images…), puis **changer `CACHE_VERSION`**.

### 4. Traduire les textes du projet hôte
Ajouter `data-i18n="ma.cle"` sur chaque texte (ou `data-i18n-aria-label`), et la clé dans `lang/fr.json` **et** `lang/en.json`.

### Options de `Traversee.init`
| Option | Par défaut | Rôle |
|---|---|---|
| `swPath` | `'sw.js'` | chemin du Service Worker |
| `dureeMs` | `180000` | durée de la traversée (surchargée par `?duree=`) |
| `cibleRemous` | `'main'` | zone qui tremble (jamais `body`, sinon la barre fixe bougerait) |
| `dossierLangues` | `'lang/'` | dossier des fichiers de langue |
| `langue` | `'fr'` | langue normale de l'interface |
| `etapes` | voir le tableau | liste `{ id, debut }` (position en %) |
| `boutonId` / `boutonSimulationId` | `'traversee-demarrer'` / `'traversee-simuler'` | identifiants des boutons |

### Réagir aux événements (API)
Le module envoie des `CustomEvent` sur `document` :

```js
document.addEventListener('traversee:etape', (e) => {
  // e.detail : { id, index, progression, rattrapage }
  if (e.detail.id === 'entree-tunnel') { /* … */ }
});
```
- **Événements** : `traversee:debut`, `traversee:etape`, `traversee:progression`, `traversee:langue`, `traversee:reseau`, `traversee:fin`, `traversee:arret`.
- **Méthodes** : `Traversee.demarrer()`, `arreter()`, `changerLangue('en')`, `t('cle')`, `langue()`, `simulerCoupure(true)`, `estHorsLigne()`, `ajouterAction(bouton)` (ajoute un bouton dans la barre du bas).

### Ajouter un jeu
Créer `jeux/mon-jeu.js` (sur le modèle de [jeux/memory.js](jeux/memory.js)), qui appelle `Jeu.enregistrer({ id, emoji, couleur, titre, desc, duree, illustration, creer })`. Ensuite, ajouter son `<script>` dans la page, ses textes dans `lang/*.json`, et le fichier dans la liste du cache de `sw.js`.
