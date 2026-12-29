// L'éditeur d'articles : ce qu'on voit en écrivant est ce qui s'affichera sur le site.
import { el, idYoutube, imageVideo, lienSur } from './outils.js';

const FORMATS = ['bold', 'italic', 'link', 'header', 'list', 'photo', 'youtube'];
let Quill = null;

async function preparer() {
  if (Quill) return;
  document.head.append(el('link', { rel: 'stylesheet', href: 'quill/quill.core.css' }));
  await new Promise((resolve, reject) => {
    document.head.append(el('script', { src: 'quill/quill.js', onload: resolve, onerror: () => reject(new Error('L’éditeur ne s’est pas chargé. Recharge la page.')) }));
  });
  Quill = window.Quill;
  const Bloc = Quill.import('blots/block/embed');

  Quill.register('formats/photo', class extends Bloc {
    static blotName = 'photo';
    static tagName = 'figure';
    static className = 'photo-article';
    static create(source) {
      const figure = super.create();
      figure.setAttribute('contenteditable', 'false');
      figure.append(el('img', { src: source, alt: '' }), croix('Retirer la photo'));
      return figure;
    }
    static value(figure) { return figure.querySelector('img').getAttribute('src'); }
  });

  Quill.register('formats/youtube', class extends Bloc {
    static blotName = 'youtube';
    static tagName = 'figure';
    static className = 'video-article';
    static create({ id, videos = [] }) {
      const figure = super.create();
      figure.setAttribute('contenteditable', 'false');
      figure.dataset.id = id;
      figure.append(el('span', { className: 'vignette' }, imageVideo(id, videos)), croix('Retirer la vidéo'));
      return figure;
    }
    static value(figure) { return { id: figure.dataset.id }; }
  });
}

const croix = (texte) => el('button', { type: 'button', className: 'croix', 'aria-label': texte, title: texte }, '×');

// `reduire` transforme un fichier image en adresse data: légère.
export async function creerEditeur({ depart, videos, reduire, signaler, change }) {
  await preparer();
  const zone = el('div', { className: 'corps' });
  const demande = el('div', { className: 'demande', hidden: true });
  const fichier = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async () => { await photos([...fichier.files]); fichier.value = ''; } });

  const quill = new Quill(zone, {
    formats: FORMATS,
    placeholder: 'Écris ici…',
    modules: { toolbar: false, history: { userOnly: true }, uploader: { mimetypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'], handler: (_, fichiers) => photos(fichiers) } },
  });
  quill.root.setAttribute('aria-label', 'Texte de l’article');
  quill.setContents(depart.map((op) => (op.insert?.youtube ? { insert: { youtube: { id: op.insert.youtube, videos } } } : op)), 'silent');
  quill.history.clear();

  function inserer(sorte, valeur) {
    const { index } = quill.getSelection(true);
    quill.insertEmbed(index, sorte, valeur, 'user');
    quill.setSelection(index + 1, 0, 'user');
  }
  async function photos(fichiers) {
    for (const f of fichiers) {
      try { inserer('photo', await reduire(f)); } catch { signaler('Cette image ne s’ouvre pas. Essaie avec une photo JPEG ou PNG.'); }
    }
  }

  // Un lien YouTube collé seul devient directement une vidéo.
  quill.root.addEventListener('paste', (e) => {
    const colle = e.clipboardData?.getData('text/plain').trim() || '';
    if (!/^https?:\/\/\S+$/.test(colle) || !idYoutube(colle)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    inserer('youtube', { id: idYoutube(colle), videos });
  }, true);

  quill.root.addEventListener('click', (e) => {
    const figure = e.target.closest('.croix')?.closest('figure');
    if (figure) quill.deleteText(quill.getIndex(Quill.find(figure)), 1, 'user');
  });

  // Petite question sous la barre d'outils (adresse d'un lien ou d'une vidéo).
  function demander(texte, valeur, valider) {
    const champ = el('input', { id: 'demande-lien', type: 'text', inputmode: 'url', autocapitalize: 'off', value: valeur });
    const fermer = () => { demande.hidden = true; quill.focus(); };
    const accepter = () => { const souci = valider(champ.value.trim()); if (souci) signaler(souci); else demande.hidden = true; };
    champ.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); accepter(); }
      if (e.key === 'Escape') fermer();
    });
    demande.replaceChildren(el('label', { htmlFor: 'demande-lien' }, texte), champ,
      el('button', { type: 'button', className: 'bouton', onclick: accepter }, 'Insérer'),
      el('button', { type: 'button', className: 'lien', onclick: fermer }, 'Annuler'));
    demande.hidden = false;
    champ.focus();
  }

  function lien() {
    const plage = quill.getSelection(true);
    demander('Adresse du lien (vide pour l’enlever)', quill.getFormat(plage).link || '', (saisie) => {
      const url = saisie && (/^https?:\/\//.test(saisie) ? saisie.replace(/^http:/, 'https:') : `https://${saisie}`);
      if (url && (!lienSur(url) || !URL.canParse(url) || !url.includes('.'))) return 'Ce lien n’est pas valable.';
      if (plage.length) quill.formatText(plage.index, plage.length, 'link', url || false, 'user');
      else if (url) quill.insertText(plage.index, url.replace(/^https:\/\/(www\.)?/, ''), 'link', url, 'user');
      return null;
    });
  }
  function video() {
    const plage = quill.getSelection(true);
    demander('Lien de la vidéo YouTube', '', (saisie) => {
      const id = idYoutube(saisie);
      if (!id) return 'Je ne reconnais pas ce lien YouTube. Copie-le depuis le bouton Partager de la vidéo.';
      quill.setSelection(plage.index, 0, 'silent');
      inserer('youtube', { id, videos });
      return null;
    });
  }

  const basculer = (format, valeur = true) => () => { const actif = quill.getFormat(quill.getSelection(true))[format]; quill.format(format, actif === valeur ? false : valeur, 'user'); };
  const outil = (texte, titre, action, format, contenu = texte) => el('button', {
    type: 'button', title: titre, 'aria-label': titre, 'data-format': format,
    onmousedown: (e) => e.preventDefault(), // garde la sélection dans le texte
    onclick: action,
  }, contenu);
  const barre = el('div', { className: 'outils-texte', role: 'toolbar', 'aria-label': 'Mise en forme' },
    outil('Titre', 'Titre de partie', basculer('header', 2), 'header'),
    outil('G', 'Gras', basculer('bold'), 'bold', el('strong', {}, 'G')),
    outil('I', 'Italique', basculer('italic'), 'italic', el('em', {}, 'I')),
    outil('Liste', 'Liste à puces', basculer('list', 'bullet'), 'list'),
    outil('Lien', 'Ajouter un lien', lien, 'link'),
    outil('Photo', 'Ajouter une photo', () => { quill.getSelection(true); fichier.click(); }),
    outil('Vidéo', 'Ajouter une vidéo YouTube', video),
    outil('↶', 'Annuler la dernière modification', () => quill.history.undo()),
    outil('↷', 'Rétablir', () => quill.history.redo()),
  );
  quill.on('editor-change', () => {
    const plage = quill.getSelection();
    const actifs = plage ? quill.getFormat(plage) : {};
    for (const b of barre.querySelectorAll('[data-format]')) b.setAttribute('aria-pressed', String(Boolean(actifs[b.dataset.format])));
  });
  quill.on('text-change', change);

  return {
    noeud: el('div', { className: 'editeur' }, barre, demande, zone, fichier),
    focus: () => quill.focus(),
    lire: () => quill.getContents().ops.map((op) => (op.insert?.youtube ? { insert: { youtube: op.insert.youtube.id } } : op)),
  };
}
