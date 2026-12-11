# PHY321 — Tableau de progression

Application web pour suivre un plan de rattrapage de physique quantique (PHY321, chapitre 4) :
objectifs à cocher, chronomètres de séance, rappels et progression par jour.

- Progression sauvegardée automatiquement dans le navigateur (localStorage), sur chaque appareil.
- Installable sur l'écran d'accueil (PWA), utilisable hors connexion.
- Mode sombre automatique, version mobile, impression / PDF.

## En ligne

Publiée avec GitHub Pages : **https://axolut.github.io/phy321/**

Activation : *Settings → Pages → Build and deployment → Source : Deploy from a branch → `main` / `(root)`*.
Le dépôt doit être public (ou le compte GitHub Pro pour un dépôt privé).

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | contenu de la page (objectifs, séances) |
| `style.css` | design (clair / sombre / mobile / impression) |
| `app.js` | progression, chronomètres, rappels, installation |
| `sw.js` | service worker : installation, hors connexion, notifications Android |
| `manifest.webmanifest`, `icons/` | déclaration de l'application et icônes |

Tester en local : `python3 -m http.server 8000` puis http://localhost:8000
