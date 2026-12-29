// Le texte d'un article est une suite de morceaux (format « Delta » de l'éditeur Quill) :
//   { insert: 'du texte', attributes: { bold, italic, link } }
//   { insert: '\n', attributes: { header | list } }        fin d'un titre ou d'un élément de liste
//   { insert: { photo: 'images/…' } }  { insert: { youtube: 'identifiant' } }
// Ce sont des données, jamais du HTML : rien d'autre que ce qui est prévu ici ne peut s'afficher.

import { el, lienSur } from './outils.js';

export const enTexte = (ops) => ops.map((op) => (typeof op.insert === 'string' ? op.insert : ' ')).join('').replace(/https:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
export const premier = (ops, sorte) => ops.find((op) => op.insert?.[sorte])?.insert[sorte];

export function rendre(ops, { photo, video }) {
  const blocs = [];
  let ligne = [];
  let liste = null;

  const finirLigne = (attributs = {}) => {
    if (attributs.list) {
      const balise = attributs.list === 'ordered' ? 'ol' : 'ul';
      if (liste?.localName !== balise) blocs.push(liste = el(balise));
      liste.append(el('li', {}, ligne));
    } else {
      liste = null;
      if (ligne.length) blocs.push(el(attributs.header ? 'h2' : 'p', {}, ligne));
    }
    ligne = [];
  };

  for (const { insert, attributes } of ops) {
    if (typeof insert === 'string') {
      insert.split('\n').forEach((bout, i) => {
        if (i) finirLigne(attributes);
        if (bout) ligne.push(...habiller(bout, attributes));
      });
    } else {
      if (ligne.length) finirLigne();
      liste = null;
      const bloc = insert.photo ? photo(insert.photo) : insert.youtube && video(insert.youtube);
      if (bloc) blocs.push(bloc);
    }
  }
  if (ligne.length) finirLigne();
  return blocs;
}

function habiller(texte, { bold, italic, link } = {}) {
  let noeuds = lienSur(link) ? [el('a', { href: link }, texte)] : liens(texte);
  if (italic) noeuds = [el('em', {}, noeuds)];
  if (bold) noeuds = [el('strong', {}, noeuds)];
  return noeuds;
}

// Une adresse collée telle quelle devient un lien.
export const liens = (texte) => texte.split(/(https:\/\/[^\s<>"]+)/).filter(Boolean).map((bout) => (
  /^https:\/\/\S/.test(bout) ? el('a', { href: bout }, bout.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '')) : bout));

// Texte simple : une ligne vide sépare les paragraphes.
export const paragraphes = (texte) => texte.split(/\n\s*\n/).filter((bloc) => bloc.trim()).map((bloc) => el('p', {}, liens(bloc.trim())));
