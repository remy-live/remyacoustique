// L'apparence du site : un design (designs.css) et un jeu de couleurs (style.css).
import { el } from './outils.js';
import { memoire } from './contenu.js';

export const DESIGNS = {
  fil: 'Le fil',
  poster: 'Grande affiche',
  carnet: 'Carnet',
  scene: 'Scène',
  magazine: 'Magazine',
};

export const PALETTES = {
  papier: 'Noir et blanc',
  affiche: 'Affiche',
  lignes: 'Entre les lignes',
  littoral: 'Littoral',
  acajou: 'Acajou',
  soir: 'Soir',
};

const racine = document.documentElement;

export function appliquer({ design, couleurs }) {
  racine.dataset.design = design in DESIGNS ? design : 'fil';
  racine.dataset.couleurs = couleurs in PALETTES ? couleurs : 'papier';
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.querySelector('.menu')).backgroundColor;
  for (const cle of ['design', 'couleurs']) {
    for (const b of document.querySelectorAll(`button[data-choix=${cle}]`)) b.setAttribute('aria-pressed', String(b.value === racine.dataset[cle]));
  }
  const menu = document.querySelector('.nuancier select');
  if (menu) menu.value = racine.dataset.design;
}

// Évite un éclair à la visite suivante (relu par le petit script de index.html).
export const retenir = ({ design, couleurs }) => memoire.ecrire('remy-apparence', JSON.stringify({ design, couleurs }));

const bouton = (cle, valeur, texte, classe, choisir, ...contenu) => el('button', {
  type: 'button', className: classe, value: valeur, title: texte, 'aria-label': texte,
  'data-choix': cle, 'data-couleurs': cle === 'couleurs' ? valeur : null,
  'aria-pressed': String(racine.dataset[cle] === valeur), onclick: () => choisir({ [cle]: valeur }),
}, contenu);

// Dans Publier > Réglages.
export const choixDesign = (choisir) => el('div', { className: 'vignettes' }, Object.entries(DESIGNS).map(([valeur, texte]) =>
  bouton('design', valeur, texte, 'choix', choisir, el('img', { src: `images/design-${valeur}.jpg`, alt: '', width: 360, height: 420 }), el('b', {}, texte))));

export const choixCouleurs = (choisir) => el('div', { className: 'vignettes' }, Object.entries(PALETTES).map(([valeur, texte]) =>
  bouton('couleurs', valeur, texte, 'choix', choisir, el('span', { className: 'bandes' }, el('i'), el('i'), el('i'), el('i')), el('b', {}, texte))));

// Barre flottante, seulement dans l'aperçu.
export const barre = (choisir) => el('div', { className: 'nuancier', role: 'group', 'aria-label': 'Essayer une apparence' },
  el('select', { id: 'essai-design', 'aria-label': 'Design', onchange: (e) => choisir({ design: e.target.value }) },
    Object.entries(DESIGNS).map(([valeur, texte]) => el('option', { value: valeur, selected: racine.dataset.design === valeur }, texte))),
  Object.entries(PALETTES).map(([valeur, texte]) => bouton('couleurs', valeur, texte, '', choisir)));
