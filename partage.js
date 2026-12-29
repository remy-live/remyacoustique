// Partage sur Facebook. Facebook ne lit pas le JavaScript : chaque article, concert ou morceau a donc
// une petite page (titre, résumé, image) dans partage/, qui renvoie le visiteur vers le site.
import { dateLongue, heure } from './outils.js';
import { enTexte, premier } from './texte.js';

const SITE = 'https://remyacoustique.fr/';

const adressePartage = (x) => `${SITE}partage/${x.id}.html`;
export const versFacebook = (x) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(adressePartage(x))}`;

function resumer(x) {
  if (Array.isArray(x.texte)) return { titre: x.titre, resume: enTexte(x.texte).slice(0, 200), image: premier(x.texte, 'photo'), video: premier(x.texte, 'youtube'), suite: `../#${x.id}` };
  if (x.son) return { titre: `À écouter : ${x.titre}`, resume: x.info || x.texte?.slice(0, 200) || 'Un morceau de Rémy en acoustique.', image: x.image, suite: `../#${x.id}` };
  const quand = dateLongue(x.date) + (x.heure ? `, ${heure(x.heure)}` : '');
  return { titre: `Concert : ${x.lieu}, ${x.ville}`, resume: [quand, x.info].filter(Boolean).join('. '), image: x.image, suite: '../#concerts' };
}

// Ce que publier.php écrit dans partage/<id>.html.
export function pagePartage(x) {
  const { titre, resume, image, video, suite } = resumer(x);
  return { id: x.id, titre, resume, suite, image: image ? SITE + image : video ? `https://i.ytimg.com/vi/${video}/hqdefault.jpg` : `${SITE}images/partage.jpg` };
}
