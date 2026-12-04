# 🚆 Mission sous la Manche — mode « Traversée »

Projet réalisé pour la **Nuit de l'Info 2026**, défi **« Mission sous la Manche »** proposé par **Getlink Eurotunnel**.

- 🌐 **Site en ligne** : https://mission-manche.vercel.app/
- 💻 **Dépôt GitHub** : https://github.com/salacherif/mission-manche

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

## Nos choix en bref

Un Shuttle, c'est 35 minutes sans réseau fiable, une famille assise dans sa voiture, souvent un téléphone tenu d'une main. Nos choix partent de là.

### Ergonomie
- **Un seul bouton pour commencer** : « Mode Traversée ». La page défile toute seule jusqu'au dessin « Votre trajet ».
- **On sait toujours où on en est** : la barre du bas donne l'étape, le temps restant et la position du train. Le dessin du trajet montre le Shuttle sous la mer, et un bandeau de suivi reste visible pendant les jeux.
- **Chaque changement automatique est expliqué** : à chaque étape (mode sombre, passage en anglais…), un message court apparaît en haut de l'écran, sous l'en-tête, puis disparaît seul. Une barre montre combien de temps il reste affiché.
- **Pensé pour jouer en famille dans un véhicule** :
  - de grands boutons, au doigt comme à la souris, sans glisser-déposer ;
  - un profil commun, 🧒 Moussaillon ou 🧑 Capitaine, pour adapter tous les jeux d'un coup ;
  - 3 niveaux par jeu qui se débloquent ;
  - le seul chronomètre (Défi Bilingue, Capitaine) ne fait que retirer une étoile : il ne bloque jamais la partie.
- **Rien ne se perd** : la partie en cours, les scores et la traversée sont sauvegardés et reprennent après une fermeture ou un rechargement.
- **Pas de mauvaise surprise** : effacer les scores demande une confirmation, et le bouton « Annuler » est sélectionné par défaut.
- **Interface sobre** : composants compacts et ombres légères, pour que l'écran reste lisible sur un petit téléphone.

### Accessibilité
- **Tout au clavier** : boutons natifs, fenêtres `<dialog>` (Échap pour fermer), focus toujours visible et placé au bon endroit (nouvelle question, retour après une fenêtre).
- **Lisible par tous** :
  - contraste d'au moins 4,5:1, en mode clair comme dans le tunnel (mode sombre) ;
  - les bonnes et mauvaises réponses sont aussi marquées par une icône, pas seulement par la couleur ;
  - zones à toucher d'au moins 44 px.
- **Lecteurs d'écran** :
  - `aria-live` sur la bannière réseau, les messages d'étape et chaque action des jeux ;
  - l'attribut `lang` de la page suit la langue active (FR ↔ EN) ;
  - les dessins décoratifs sont masqués aux lecteurs d'écran.
- **Mouvements réduits** : avec `prefers-reduced-motion`, plus de secousse ni d'animation, les changements deviennent instantanés.
- **Responsive**, testé de 320 px à 1920 px, téléphone couché compris.

Le détail est dans la section [Accessibilité](#accessibilité-1) plus bas.

### Gestion du mode dégradé
- **Hors ligne d'abord** :
  - le Service Worker met en cache tous les fichiers dès la première visite ;
  - ensuite, chaque fichier est servi **depuis le cache, tout de suite**, puis mis à jour en arrière-plan si le réseau répond (« stale-while-revalidate »).
  - Un réseau lent ne fait donc jamais attendre, et un réseau coupé ne provoque aucune erreur.
- **Aucune dépendance extérieure** : pas de CDN ni de bibliothèque, la police est embarquée, les icônes sont en SVG, et les textes et contenus des jeux sont des fichiers JSON mis en cache. La fenêtre de confirmation est faite maison pour la même raison.
- **L'état du réseau est visible sans gêner** :
  - une bannière « Réseau coupé » / « Réseau rétabli » pousse le contenu au lieu de le recouvrir, et une pastille « En ligne / Hors ligne » est dans l'en-tête ;
  - un bouton de démo simule une coupure.
- **Le voyage continue malgré tout** :
  - la traversée repose sur l'heure de départ enregistrée, donc elle reprend au bon endroit après un rechargement, même hors ligne ;
  - les deux langues sont chargées dès le départ, donc le passage en anglais marche sans réseau.
- **Des solutions de repli à chaque niveau** :
  - sans Service Worker (navigateur ancien), le site fonctionne normalement en ligne ;
  - sans `localStorage` (navigation privée), on joue sans sauvegarde ;
  - sans View Transitions, le mode sombre s'applique sans animation ;
  - si un texte manque en anglais, il s'affiche en français.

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
- Le bouton **Mode Traversée** affiche une barre en bas de l'écran : un train avance de **Folkestone (UK)** à **Calais (FR)**, avec le tunnel dessiné et le temps restant.
- La durée est **réglable** : 1 min 30 s pour la démo, `?duree=30` dans l'URL pour 30 secondes.
- **Étapes déclenchées selon la position du train** :

| Position | Étape | Effet |
|---|---|---|
| 0 % | Embarquement | message de départ |
| 10 % | Remous | secousse d'environ 3 s, les vagues du bas de page se lèvent (désactivé si `prefers-reduced-motion`) |
| 25 % | Entrée dans le tunnel | mode sombre (ouverture en cercle) + lampes et traits de vitesse qui défilent |
| 50 % | Contrôle britannique | un tampon « UK » s'imprime à l'écran, toute l'interface passe en anglais |
| 65 % | Pause en famille | le bouton du mini-jeu est mis en avant |
| 85 % | Sortie du tunnel | retour au mode clair et au français |
| 100 % | Arrivée à Calais | message d'arrivée + pluie de confettis |

- La barre montre un **repère par étape**, qui s'allume quand le train le dépasse. `<html data-etape="…">` indique l'étape en cours : le CSS peut y réagir.
- Dans la fenêtre des jeux, un **bandeau de suivi** montre l'étape, la progression et le petit Shuttle : on joue sans perdre le trajet de vue.
- Chaque étape affiche un **message court**, annoncé aux lecteurs d'écran, dans la bonne langue.
- La traversée **reprend où elle en était** après un rechargement de la page, même hors ligne.
- Un bouton **Arrêter** permet d'interrompre la traversée et de revenir à l'état normal.

### Espace « Pause en famille »
- Titre **« On joue pendant la traversée ? »**, dans un style pastel (version assombrie dans le tunnel).
- **Profil commun à tous les jeux** : 🧒 **Moussaillon** (enfant) ou 🧑 **Capitaine** (adulte).
- **5 jeux**, chacun sur une carte avec illustration SVG, durée, ses **3 niveaux** et un bouton **Jouer** :
- **3 niveaux par jeu** : 1 Facile, 2 Moyen, 3 Expert. Le niveau 1 est ouvert ; terminer un niveau **débloque le suivant** (cadenas qui s'ouvre). Chaque niveau garde ses étoiles, et la fin d'un niveau propose « Passer au niveau suivant ». Les contenus sont tirés au hasard : une partie ne ressemble jamais tout à fait à la précédente.

| Jeu | Fichier | Moussaillon (niveaux 1 → 3) | Capitaine (niveaux 1 → 3) |
|---|---|---|---|
| Quiz de la Manche | [jeux/quiz.js](jeux/quiz.js) | 5 questions par niveau, de plus en plus difficiles (champ `niveau` dans [data/questions.json](data/questions.json)) | 5 questions par niveau : culture générale, puis histoire et chiffres du tunnel |
| Memory Express | [jeux/memory.js](jeux/memory.js) | 4, 6 puis 8 paires | 6, 8 puis 10 paires |
| Le Voyageur Malin | [jeux/voyageur.js](jeux/voyageur.js) | 6, 9 puis 12 objets amusants | 6, 9 puis 12 objets pratiques, chacun expliqué |
| Puzzle des Frontières | [jeux/puzzle.js](jeux/puzzle.js) | 4, 6 puis 9 pièces, numéros affichés | 6, 9 puis 12 pièces |
| Défi Bilingue | [jeux/bilingue.js](jeux/bilingue.js) | 4 puis 6 mots avec dessin, puis 8 mots sans dessin | 6 mots, puis 8 et 10 mots avec chrono |

- Le puzzle change d'image à chaque niveau : la carte de la Manche, le Shuttle sous la mer, puis Calais la nuit.
- **Quiz** : la question s'affiche sur une carte en dégradé (avec l'emoji dans une bulle pour les enfants). Chaque réponse a sa lettre de couleur (A cyan, B indigo, C orange). Une barre en cases montre les réponses justes (vert) ou ratées (corail), et une pastille dorée compte les bonnes réponses.
- **Défi Bilingue** : une colonne indigo pour le français, une colonne orange pour l'anglais, et une barre qui se remplit. **Chaque paire trouvée prend sa propre couleur**, la même des deux côtés, en plus de la coche et du numéro.
- **Memory Express** : dos des cartes dans le dégradé du site (cyan → indigo) avec un filet blanc et un losange, carte retournée blanche cerclée d'indigo, une fine barre en dégradé par paire trouvée. Chaque paire trouvée garde un liseré de sa couleur.
- **Confirmation « SweetAlert »** (`Traversee.alerte()` dans [traversee.js](traversee.js), sans bibliothèque externe pour rester hors ligne) : « Tout recommencer » demande confirmation dans une fenêtre centrée avec un anneau d'icône animé, un titre et deux boutons (Annuler / Oui, effacer).
- **Mode Traversée** : le bouton fait défiler la page jusqu'à la section « Votre trajet ».
- **Messages d'événement** : affichés en haut de l'écran, sous l'en-tête (ou sous la bannière réseau), et non plus sur les vagues au-dessus de la barre de traversée.
- **Interface compacte** : boutons, titres, chiffres clés, cartes de jeux et profils un peu plus petits ; coins moins arrondis et ombres plus légères (variables `--tv-ombre`, `--tv-ombre-forte`, `--tv-ombre-bouton`, `--tv-rayon`).
- **Le Voyageur Malin** : les objets sont rangés dans une valise dessinée (poignée et sangles). En haut, des cases se remplissent avec l'emoji de chaque objet choisi (orange si on en prend trop). Le bilan s'affiche dans un bandeau en dégradé, vert si tout est juste.
- **Puzzle des Frontières** (style élégant) : le puzzle est présenté comme un tableau de galerie (cadre bleu nuit, filet doré), avec une fine barre dorée de progression et un modèle sur une petite carte. La pièce choisie est entourée d'or.

- **Train de la famille** : chaque niveau terminé fait avancer le train (15 niveaux en tout) et rapporte de 1 à 3 étoiles (45 au maximum). La gare d'un jeu s'allume quand ses 3 niveaux sont faits. On garde le meilleur résultat de chaque niveau, et tout le monde gagne ensemble. Les anciennes sauvegardes sont reprises comme « niveau 1 terminé ».
- **Sauvegarde dans `localStorage`** : les scores de chaque niveau, et la partie en cours (bouton **Continuer · Niveau n**).
- **FR et EN** : les jeux suivent la langue active et passent en anglais au contrôle britannique, même ouverts. Contenus dans [data/questions.json](data/questions.json) et [data/jeux.json](data/jeux.json).
- **Au doigt et au clavier** : de gros boutons, sans glisser-déposer. Le puzzle se joue en touchant deux pièces pour les échanger. Le seul chronomètre (Défi Bilingue, profil Capitaine, niveaux 2 et 3) retire au plus une étoile.

### Design « Lagon »
- **Couleurs** : dégradés cyan → indigo, accents corail et ambre, fond « aurore » qui dérive lentement. Dans le tunnel : bleu nuit et néon (cyan / violet). Tous les textes ont un contraste d'au moins 4,5:1.
- **Accueil** : grand titre en dégradé, deux boutons (« Mode Traversée », « Jeux en famille ») et 4 chiffres clés.
- **Police** Plus Jakarta Sans, enregistrée dans [polices/](polices/) (licence libre SIL OFL) et mise en cache : elle s'affiche aussi hors ligne.
- **Icônes dessinées** en SVG (même trait partout) à la place des emojis. Elles prennent la couleur du texte. Il suffit d'un attribut : `<button data-icone="train">`. Mises en valeur dans des **tuiles en dégradé** : `<span class="tuile tuile-violet"><span class="ic" data-icone="tunnel"></span></span>` (variantes : cyan, violet, corail, ambre, menthe).
- **Boutons** en pilule : dégradé animé avec halo coloré, reflet et effet « ressort » ; secondaire indigo clair ; « Arrêter » rose doux.
- **Cartes** très arrondies avec un fin liseré en dégradé ; barre du bas et messages en « verre dépoli » (fond flou).
- **Animations utiles** :
  - pastille « En ligne / Hors ligne » dans l'en-tête, avec un point qui pulse ;
  - entrée dans le tunnel : la nuit s'ouvre en cercle depuis le bas de l'écran (View Transitions) ;
  - changement de langue : les textes réapparaissent en fondu ;
  - nouvelle étape : l'icône et le texte arrivent avec un petit rebond ;
  - messages : une barre se vide pour montrer combien de temps ils restent affichés ;
  - « Votre trajet » : une coupe réaliste de la Manche. On y voit les falaises de craie et le phare de Folkestone, la mer (profondeur, rayons de lumière, banc de poissons, porte-conteneurs, ferry avec son sillage, voilier, bouée de la frontière) et Calais (plage, beffroi, phare). Le sous-sol montre trois couches de roche ; le tunnel est creusé dans celle du milieu. Le tunnel en béton a ses anneaux, son rail et ses lampes. Le Shuttle (locomotives aux deux bouts, voitures à deux niveaux) suit la courbe, et la partie parcourue s'éclaire. La nuit tombe dans le tunnel (lune, étoiles, phares, fenêtres allumées). Sur téléphone, les étiquettes grossissent ;
  - jeux : cartes qui se soulèvent au survol, bonne réponse qui rebondit, mauvaise qui tremble, étoiles qui apparaissent une à une.

### Accessibilité
- Tout se fait **au clavier** : boutons natifs, fenêtre `<dialog>` (Échap pour fermer), focus placé sur chaque nouvelle question.
- **Focus toujours visible** et contrasté : anneau sombre sur fond clair, jaune sur fond sombre.
- **Contrastes** d'au moins 4,5:1 pour les textes. Les bonnes et mauvaises réponses sont marquées par une icône (coche / croix), pas seulement par la couleur.
- **`aria-live`** sur la bannière réseau, les messages d'étape et chaque action des jeux (« Paire trouvée : poisson ! », « Pièces 3 et 5 échangées »…).
- **`prefers-reduced-motion`** : aucune secousse ni animation (les changements deviennent instantanés).
- **Gros boutons** : au moins 44 px.
- **Responsive, testé de 320 px à 1920 px** (petit téléphone, téléphone couché, tablette, ordinateur, grand écran) :
  - accueil sur deux colonnes à partir de 960 px, sur une colonne en dessous ;
  - sur téléphone, la barre du bas devient compacte (boutons ronds avec icône, le texte reste lu par les lecteurs d'écran) ;
  - téléphone couché : barre sur une seule ligne, fenêtre des jeux en plein écran avec un en-tête réduit ;
  - marges adaptées à l'encoche des iPhone (`viewport-fit=cover`) ;
  - sur écran tactile, pas d'effet de survol « collé » après un toucher.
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
polices/              police Plus Jakarta Sans (+ licence OFL.txt)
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
2. **F12 → onglet Application → Service workers** : `sw.js` doit être indiqué *activated and is running*. Dans **Cache storage**, le cache `traversee-v25` doit contenir les 16 fichiers.
3. **Onglet Network → menu « No throttling » → Offline**. La bannière corail s'affiche et la pastille passe à « Hors ligne ».
4. Recharger la page avec **F5** : elle s'affiche quand même (dans Network, la colonne *Size* indique « (ServiceWorker) »).
5. Lancer **Mode Traversée** puis **Pause en famille**, et jouer aux 5 jeux : tout fonctionne, y compris le passage en anglais.
6. Remettre **No throttling** : la bannière verte « Réseau rétabli » s'affiche.

**Astuces :**
- Pour une démo rapide, utilisez `index.html?duree=30`.
- Pendant le développement, cochez **Update on reload** dans *Application → Service workers*, ou utilisez **Ctrl+Maj+R**, pour voir vos modifications.
- Pour tester les mouvements réduits : **Ctrl+Maj+P** dans DevTools → *Emulate CSS prefers-reduced-motion: reduce*.
- Pour tester sur téléphone : **Ctrl+Maj+M** dans DevTools.

## Intégrer le module dans un autre projet

### 1. Copier les fichiers
`traversee.css`, `traversee.js`, `jeu.js`, `jeux/`, `sw.js`, `lang/`, `data/`, `polices/` et, si besoin, `favicon.svg`.

### 2. Ajouter dans la page
```html
<link rel="stylesheet" href="traversee.css">

<main>                                 <!-- zone qui tremble pendant les remous -->
  <button id="traversee-demarrer" class="traversee-bouton" type="button"
          data-i18n="traversee.demarrer" data-icone="train">Mode Traversée</button>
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
| `dureeMs` | `90000` | durée de la traversée (surchargée par `?duree=`) |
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
Créer `jeux/mon-jeu.js` (sur le modèle de [jeux/memory.js](jeux/memory.js)), qui appelle `Jeu.enregistrer({ id, icone, couleur, titre, desc, duree, illustration, creer })`. Dans `creer(ctx)`, `ctx.niveau` vaut 1, 2 ou 3 : le jeu adapte son contenu et sa difficulté. Les cadenas, les étoiles par niveau et le train sont gérés par [jeu.js](jeu.js). Ensuite, ajouter son `<script>` dans la page, ses textes dans `lang/*.json`, et le fichier dans la liste du cache de `sw.js`.
