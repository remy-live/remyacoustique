# Rémy en acoustique

Le site de musique de Rémy DEVODDERE : concerts, nouvelles, vidéos, albums. Des fichiers statiques, sans serveur ni base de données, prévus pour `remyacoustique.fr`.

## Publier

Sur `remyacoustique.fr/#publier`, depuis un téléphone ou un ordinateur : concerts, articles, vidéos, réseaux sociaux, design et couleurs. Chaque publication est un commit dans ce dépôt.

L'accès demande une clé GitHub limitée à ce dépôt (« Contents : Read and write »), saisie une fois par appareil et chiffrée par un mot de passe. Aucune clé ne doit être ajoutée au dépôt.

Partout ailleurs que sur `remyacoustique.fr`, la zone est en mode essai : rien n'est publié.

## Les fichiers

| Fichier | Rôle |
| --- | --- |
| `contenu.json` | Tout le contenu : textes, concerts, articles, vidéos, réseaux, apparence |
| `images/` | Photos, affiches, pochettes et vignettes |
| `partage/` | Une petite page par article ou concert, pour l'aperçu sur Facebook (créée à la publication) |
| `index.html`, `site.js` | La page et son affichage |
| `style.css`, `designs.css`, `apparence.js` | Design de base et couleurs, autres designs, choix de l'apparence |
| `publier.js`, `editeur.js` | La zone Publier et l'éditeur d'articles |
| `contenu.js`, `texte.js`, `partage.js`, `outils.js` | Lecture et écriture du contenu, texte des articles, partage, fonctions communes |
| `quill/`, `polices/` | Éditeur Quill 2.0.3 et polices, avec leurs licences |

## Travailler en local

    python3 -m http.server

puis ouvrir `http://localhost:8000`.
