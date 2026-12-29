// Partage sur Facebook. Facebook ne lit pas le JavaScript : chaque article, concert ou morceau a donc
// une petite page (titre, résumé, image) dans partage/, qui renvoie le visiteur vers le site.
import { dateLongue, heure } from './outils.js';
import { enTexte, premier } from './texte.js';

const SITE = 'https://remyacoustique.fr/';

export const adressePartage = (x) => `${SITE}partage/${x.id}.html`;
export const versFacebook = (x) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(adressePartage(x))}`;

const proteger = (texte) => texte.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function resumer(x) {
  if (Array.isArray(x.texte)) return { titre: x.titre, resume: enTexte(x.texte).slice(0, 200), image: premier(x.texte, 'photo'), video: premier(x.texte, 'youtube'), suite: `../#${x.id}` };
  if (x.son) return { titre: `À écouter : ${x.titre}`, resume: x.info || 'Un morceau de Rémy en acoustique.', image: x.image, suite: `../#${x.id}` };
  const quand = dateLongue(x.date) + (x.heure ? `, ${heure(x.heure)}` : '');
  return { titre: `Concert : ${x.lieu}, ${x.ville}`, resume: [quand, x.info].filter(Boolean).join('. '), image: x.image, suite: '../#concerts' };
}

export function pagePartage(x) {
  const { titre, resume, image, video, suite } = resumer(x);
  const visuel = image ? SITE + image : video ? `https://i.ytimg.com/vi/${video}/hqdefault.jpg` : `${SITE}images/partage.jpg`;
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
