// Petits outils partagés par le site et par l'espace Publier.

export function el(balise, attributs = {}, ...enfants) {
  const noeud = document.createElement(balise);
  for (const [nom, valeur] of Object.entries(attributs)) {
    if (nom.startsWith('on')) noeud.addEventListener(nom.slice(2), valeur);
    else if (nom === 'className' || nom === 'htmlFor' || typeof valeur === 'boolean') noeud[nom] = valeur;
    else if (valeur != null) noeud.setAttribute(nom, valeur);
  }
  noeud.append(...enfants.flat().filter((enfant) => enfant != null && enfant !== false && enfant !== ''));
  return noeud;
}

export const jour = (texte) => { const [a, m, j] = texte.split('-').map(Number); return new Date(a, m - 1, j); };
export const dateLongue = (texte) => majuscule(jour(texte).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
export const dateSimple = (texte) => jour(texte).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
export const heure = (texte) => texte.replace(/^0?(\d+):(\d\d)$/, (_, h, m) => `${h}\u00a0h${m === '00' ? '' : `\u00a0${m}`}`);
const majuscule = (texte) => texte[0].toUpperCase() + texte.slice(1);

export function aujourdhui() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Seules ces adresses peuvent devenir un lien, une image ou un son.
export const lienSur = (url) => (/^https:\/\//.test(url || '') ? url : null);
export const imageSure = (url) => (/^(images\/[\w.-]+|data:image\/jpeg;base64,[\w+/=]+)$/.test(url || '') ? url : null);

export const sonSur = (url) => (/^(musique\/[\w.-]+\.(mp3|m4a)|blob:.+)$/.test(url || '') ? url : null);

export const idYoutube = (lien) => lien.match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{11})/)?.[1];

// L'image d'une vidéo : la nôtre si elle existe, sinon celle de YouTube.
export const imageVideo = (id, videos) => el('img', {
  src: imageSure(videos.find((v) => v.id === id)?.image) || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  alt: '', loading: 'lazy', onerror: (e) => e.target.remove(),
});
