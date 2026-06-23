# ✂️ ClipStudio — Montage vidéo dans le navigateur

Un éditeur vidéo « maison » façon CapCut / Canva, 100 % côté navigateur :
import par glisser-déposer, timeline réordonnable, transitions et animations,
texte et stickers, et **export MP4** — sans rien installer côté serveur.

## Démarrer

```bash
cd montage-video
npm start
```

Puis ouvrez **http://localhost:5174** dans Chrome, Edge ou Firefox récent.

> Le petit serveur Node (`server.js`, zéro dépendance) sert les fichiers avec
> les en-têtes `Cross-Origin-Opener-Policy` / `Embedder-Policy` requis par
> `ffmpeg.wasm` (conversion MP4). **Ouvrir `index.html` en `file://` ne
> fonctionne pas** (les modules JS et l'export ont besoin du serveur).

## Utilisation

1. **Importer** — bouton « Importer » ou glissez vos photos/vidéos n'importe où.
2. **Timeline** — chaque média devient un clip. Glissez-les pour les réordonner.
3. **Durée / animation** — cliquez un clip : réglez sa durée et son mouvement
   (Ken Burns, travelling, zoom…).
4. **Transitions** — cliquez le rond `⇄` entre deux clips, puis choisissez
   (fondu, glissé, balayage, zoom, cercle…) et sa durée.
5. **Texte** — onglet « Texte » : titre, sous-titre ou légende. Réglez police,
   couleur, position, timing et animation d'apparition.
6. **Stickers** — onglet « Stickers » : emoji animés.
7. **Audio** — onglet « Audio » : ajoutez une musique de fond.
8. **Exporter** — bouton « Exporter MP4 ». La vidéo est rendue puis convertie
   en MP4 et téléchargée automatiquement.
   - Raccourci : **Barre d'espace** = lecture / pause.

## Notes sur l'export

- L'export se fait par capture temps réel de l'aperçu (qualité élevée, ~12 %
  du débit pixel·s).
- Si le navigateur sait déjà produire du MP4 (Safari), il est utilisé tel quel.
  Sinon, la vidéo (WebM) est **transcodée en MP4** via `ffmpeg.wasm`
  (téléchargé depuis le CDN au premier export — connexion requise).
- Sans connexion au CDN, l'export bascule automatiquement en **WebM**
  (lisible partout) avec un message d'avertissement.

## Architecture

```
server.js              Serveur statique + en-têtes COOP/COEP
public/
  index.html           Interface
  css/style.css        Styles
  js/
    project.js         Modèle de données + calculs de timeline (pur)
    transitions.js     Registre des transitions (pur)
    animations.js      Effets de mouvement par clip (pur)
    renderer.js        Moteur de rendu canvas
    overlays.js        Texte & stickers
    media.js           Import & vignettes
    export.js          Pipeline d'export MP4
    app.js             Câblage de l'UI
test/
  logic.test.js        Tests unitaires de la logique pure
```

## Tests

```bash
npm test     # 10 tests : layout timeline, transitions, animations
```

## Limites connues (MVP)

- L'export est en temps réel : compter ~la durée de la vidéo + la conversion.
- L'audio des clips vidéo n'est pas mixé (seule la musique de fond l'est) ;
  les vidéos sont muettes à l'aperçu.
- Le découpage (trim) fin des vidéos n'est pas encore dans l'UI (prévu).

## Déploiement (Netlify)

L'app est 100 % statique : aucun serveur n'est nécessaire en production
(`server.js` sert uniquement au développement local).

**Méthode 1 — glisser-déposer (la plus simple)**

1. Allez sur https://app.netlify.com/drop
2. Déposez le dossier **`public/`** (et non le dossier racine).
3. ⚠️ Avec cette méthode, ajoutez les en-têtes : le fichier `public/_headers`
   est déjà fourni et sera pris en compte automatiquement.

**Méthode 2 — dépôt Git (recommandée)**

1. Poussez ce dossier sur GitHub/GitLab.
2. Sur Netlify : « Add new site » → « Import from Git ».
3. Netlify lit `netlify.toml` : dossier publié = `public/`, pas de build.

**Indispensable :** les en-têtes `Cross-Origin-Opener-Policy` /
`Embedder-Policy` (déjà configurés dans `netlify.toml` **et** `public/_headers`)
sont requis pour l'export MP4. Pour vérifier après déploiement, ouvrez la
console du navigateur et tapez `crossOriginIsolated` → doit renvoyer `true`.

À savoir : tout se passe dans le navigateur du visiteur (encodage compris),
donc zéro coût serveur, mais la vitesse d'export dépend de sa machine.
`ffmpeg.wasm` (~30 Mo) est téléchargé depuis un CDN au premier export.

## Pistes d'évolution

Comptes & sauvegarde de projets (Supabase), trim vidéo, pistes multiples,
filtres/LUT, sous-titres automatiques, bibliothèque de musiques.
