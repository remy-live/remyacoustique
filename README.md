# Rémy en acoustique

Le site de musique de Rémy DEVODDERE : concerts, nouvelles, vidéos, albums. Des fichiers simples et un seul programme PHP, sans base de données, sur l'hébergement OVH de `remyacoustique.fr`.

## Publier

Sur `remyacoustique.fr/#publier`, depuis un téléphone ou un ordinateur : concerts, articles, morceaux, vidéos, réseaux sociaux, design et couleurs. C'est en ligne tout de suite.

L'accès demande un mot de passe. Il est choisi à la première visite, avec le code d'installation livré avec le paquet, et l'appareil reste ouvert 90 jours. Mot de passe oublié : supprimer `remyacoustique-prive/acces.json` sur l'hébergement, puis rouvrir le premier lien.

Ce qui est publié vit sur l'hébergement, pas dans ce dépôt : `contenu.json`, `images/`, `musique/` et `partage/` ne sont ici que la version de départ. **Une mise à jour du site ne doit pas les écraser.**

Partout ailleurs que sur `remyacoustique.fr`, la zone est en mode essai : rien n'est publié.

## Sur l'hébergement

| Dossier | Rôle |
| --- | --- |
| `www/` | Le site. `publier.php` pose lui-même le `.htaccess`, qui n'autorise aucun autre programme |
| `remyacoustique-prive/` | Créé tout seul à côté de `www/` : mot de passe (haché), sessions, 200 dernières versions du contenu, morceaux retirés depuis moins de 30 jours |

Il faut PHP 7.0 ou plus.

## Les fichiers

| Fichier | Rôle |
| --- | --- |
| `contenu.json` | Tout le contenu : textes, concerts, articles, vidéos, réseaux, apparence |
| `images/` | Photos, affiches, pochettes et vignettes |
| `musique/` | Les morceaux publiés, en MP3 ou M4A (60 Mo maximum chacun) |
| `partage/` | Une petite page par article, concert ou morceau, pour l'aperçu sur Facebook (créée à la publication) |
| `index.html`, `site.js`, `lecteur.js` | La page, son affichage et le lecteur de musique |
| `style.css`, `designs.css`, `apparence.js` | Design de base et couleurs, autres designs, choix de l'apparence |
| `publier.js`, `editeur.js` | La zone Publier et l'éditeur d'articles |
| `publier.php` | Reçoit les publications et les range : le seul programme du site |
| `contenu.js`, `texte.js`, `partage.js`, `outils.js` | Lecture et écriture du contenu, texte des articles, partage, fonctions communes |
| `quill/`, `polices/` | Éditeur Quill 2.0.3 et polices, avec leurs licences |

## Travailler en local

    python3 -m http.server

puis ouvrir `http://localhost:8000`.
