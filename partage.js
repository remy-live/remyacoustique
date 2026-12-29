// Partage sur Facebook. Facebook ne lit pas le JavaScript : chaque article et chaque concert a donc
// une petite page (titre, résumé, image) dans partage/, qui renvoie le visiteur vers le site.
import { dateLongue, heure } from './outils.js';
import { enTexte, premier } from './texte.js';

const SITE = 'https://remyacoustique.fr/';

export const adressePartage = (x) => `${SITE}partage/${x.id}.html`;
export const versFacebook = (x) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(adressePartage(x))}`;

const proteger = (texte) => texte.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function pagePartage(x) {
  const article = Array.isArray(x.texte);
  const video = article && premier(x.texte, 'youtube');
  const image = article ? premier(x.texte, 'photo') : x.image;
  const titre = article ? x.titre : `Concert : ${x.lieu}, ${x.ville}`;
  const resume = article ? enTexte(x.texte).slice(0, 200) : [dateLongue(x.date) + (x.heure ? `, ${heure(x.heure)}` : ''), x.info].filter(Boolean).join('. ');
  const visuel = image ? SITE + image : video ? `https://i.ytimg.com/vi/${video}/hqdefault.jpg` : `${SITE}images/partage.jpg`;
  const suite = article ? `../#${x.id}` : '../#concerts';
  return {
    chemin: `partage/${x.id}.html`,
    texte: `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>${proteger(titre)} – Rémy en acoustique</title>
<meta property="og:type" content="article">
<meta property="og:site_name" content="Rémy en acoustique">
<meta property="og:title" content="${proteger(titre)}">
<meta property="og:description" content="${proteger(resume)}">
<meta property="og:image" content="${proteger(visuel)}">
<meta property="og:url" content="${proteger(adressePartage(x))}">
<script>location.replace(${JSON.stringify(suite)});</script>
</head>
<body><a href="${proteger(suite)}">${proteger(titre)}</a></body>
</html>
`,
  };
}

// La page met une à deux minutes à arriver en ligne : on attend qu'elle réponde.
export async function attendre(x, encoreUtile) {
  for (let essai = 0; essai < 60 && encoreUtile(); essai++) {
    const reponse = await fetch(adressePartage(x), { method: 'HEAD', cache: 'no-store' }).catch(() => null);
    if (reponse?.ok) return true;
    await new Promise((suite) => { setTimeout(suite, 5000); });
  }
  return false;
}
