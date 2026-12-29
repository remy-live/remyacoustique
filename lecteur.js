// La musique du site : un seul son à la fois, et le morceau suivant s'enchaîne.
// Rien n'est téléchargé avant le premier appui.
import { el, imageSure, sonSur } from './outils.js';
import { paragraphes } from './texte.js';

const son = new Audio();
son.preload = 'none';
let liste = [];
let courant = null;
let souci = false;

const minutes = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export const pause = () => son.pause();

export function lecteur(morceaux) {
  liste = morceaux.filter((m) => sonSur(m.son.fichier));
  if (courant && !liste.some((m) => m.id === courant.id)) { son.pause(); courant = null; }
  const lignes = liste.map(ligne);
  queueMicrotask(actualiser);
  return lignes;
}

function ligne(m) {
  return el('li', { id: m.id, className: 'morceau' },
    bouton(m),
    imageSure(m.image) && el('img', { src: m.image, alt: '', loading: 'lazy' }),
    el('div', {}, el('b', {}, m.titre), m.info && el('span', {}, m.info),
      el('input', { type: 'range', min: 0, max: m.son.duree || 1, value: 0, 'aria-label': `Position dans ${m.titre}`, hidden: true, oninput: (e) => { son.currentTime = Number(e.target.value); } })),
    el('span', { className: 'duree' }),
    m.texte && el('details', {}, el('summary', {}, 'Lire le texte'), paragraphes(m.texte)),
  );
}

// Le même bouton sert dans la liste des morceaux et dans les titres d'un album.
export const bouton = (m, ...contenu) => el('button', { type: 'button', className: 'jouer', 'data-morceau': m.id, onclick: () => basculer(m) }, contenu);

const plier = (texte) => texte.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
export const trouver = (titre) => liste.find((m) => plier(m.titre) === plier(titre));

function basculer(m) {
  if (courant?.id === m.id && !son.paused) son.pause();
  else jouer(m);
}

function jouer(m) {
  if (courant?.id !== m.id || souci) {
    courant = m;
    souci = false;
    son.src = m.son.fichier;
    annoncer(m);
  }
  son.play().catch(() => { /* l'événement « error » ou « pause » dit déjà ce qui se passe */ });
}

function voisin(ecart) {
  const m = liste[liste.findIndex((x) => x.id === courant?.id) + ecart];
  if (m) jouer(m);
}

// Titre et pochette sur l'écran verrouillé du téléphone.
function annoncer(m) {
  if (!('mediaSession' in navigator)) return;
  const image = new URL(imageSure(m.image) || 'images/partage.jpg', document.baseURI).href;
  navigator.mediaSession.metadata = new MediaMetadata({ title: m.titre, artist: 'Rémy en acoustique', artwork: [{ src: image }] });
  navigator.mediaSession.setActionHandler('previoustrack', () => voisin(-1));
  navigator.mediaSession.setActionHandler('nexttrack', () => voisin(1));
}

function actualiser() {
  const joue = courant && !son.paused && !souci;
  for (const b of document.querySelectorAll('[data-morceau]')) {
    const m = liste.find((x) => x.id === b.dataset.morceau);
    const actif = joue && m.id === courant.id;
    b.classList.toggle('en-lecture', actif);
    b.setAttribute('aria-label', `${actif ? 'Mettre en pause' : 'Écouter'} ${m.titre}`);
  }
  for (const m of liste) {
    const noeud = document.getElementById(m.id);
    if (!noeud) continue;
    const ici = courant?.id === m.id;
    const curseur = noeud.querySelector('input');
    const total = ici && Number.isFinite(son.duration) ? son.duration : m.son.duree;
    curseur.hidden = !ici || souci || !total;
    curseur.max = Math.floor(total) || 1;
    curseur.value = ici ? son.currentTime : 0;
    curseur.setAttribute('aria-valuetext', `${minutes(son.currentTime)} sur ${minutes(total || 0)}`);
    noeud.querySelector('.duree').textContent = ici && souci ? 'Pas disponible pour l’instant'
      : ici && total ? `${minutes(son.currentTime)} / ${minutes(total)}`
        : total ? minutes(total) : '';
  }
}

for (const signal of ['play', 'playing', 'pause', 'timeupdate', 'loadedmetadata']) son.addEventListener(signal, actualiser);
son.addEventListener('error', () => { souci = true; actualiser(); });
son.addEventListener('ended', () => voisin(1));
