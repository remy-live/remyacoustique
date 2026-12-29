import { charger, enregistrer, enLigne, verifierAcces, ouvert, motChoisi, entrer, sortir, effacerEssai, memoire } from './contenu.js';
import { el, aujourdhui, dateSimple, idYoutube, lienSur } from './outils.js';
import { appliquer, choixDesign, choixCouleurs, DESIGNS, PALETTES } from './apparence.js';
import { creerEditeur } from './editeur.js';
import { pagePartage, versFacebook } from './partage.js';

const page = document.getElementById('publier');

// Chaque rubrique décrit ses champs ; le formulaire et la liste en découlent.
const RUBRIQUES = {
  concerts: {
    partageable: true, onglet: 'Concert', nouveau: 'Annoncer un concert', ancre: () => 'concerts',
    champs: [
      { nom: 'date', texte: 'Date', type: 'date', requis: true, moitie: true },
      { nom: 'heure', texte: 'Heure', type: 'time', moitie: true },
      { nom: 'lieu', texte: 'Lieu', requis: true, moitie: true, exemple: 'Le Stan' },
      { nom: 'ville', texte: 'Ville', requis: true, moitie: true, exemple: 'Commercy' },
      { nom: 'info', texte: 'À savoir', aide: 'entrée libre, réservation…' },
      { nom: 'lien', texte: 'Lien', type: 'url', aide: 'réservation ou événement Facebook' },
      { nom: 'image', texte: 'Ajouter l’affiche', type: 'photo' },
    ],
    resume: (c) => [`${c.lieu}, ${c.ville}`, dateSimple(c.date)],
    trier: (a, b) => b.date.localeCompare(a.date),
    creer: (v) => ({ id: identifiant('concert', `${v.date} ${v.ville}`), ...v }),
  },
  articles: {
    partageable: true, onglet: 'Article', nouveau: 'Écrire un article', ancre: (a) => a.id,
    champs: [
      { nom: 'titre', texte: 'Titre', requis: true, grand: true },
      { nom: 'texte', texte: 'Texte', type: 'riche', requis: true },
      { nom: 'date', texte: 'Date', type: 'date', requis: true, defaut: aujourdhui },
    ],
    resume: (a) => [a.titre, dateSimple(a.date)],
    trier: (a, b) => b.date.localeCompare(a.date),
    creer: (v) => ({ id: identifiant('article', v.titre), ...v }),
  },
  musiques: {
    partageable: true, onglet: 'Musique', nouveau: 'Ajouter un morceau', ancre: (m) => m.id,
    champs: [
      { nom: 'son', texte: 'Choisir le morceau', type: 'son' },
      { nom: 'titre', texte: 'Titre', requis: true },
      { nom: 'info', texte: 'À savoir', aide: 'album, année, musiciens…' },
      { nom: 'texte', texte: 'Petit texte qui se déplie', type: 'long', aide: 'facultatif : l’histoire du morceau, les paroles…' },
      { nom: 'image', texte: 'Ajouter une pochette', type: 'photo' },
    ],
    resume: (m) => [m.titre, m.info],
    creer: (v) => ({ id: identifiant('morceau', v.titre), date: aujourdhui(), ...v }),
  },
  videos: {
    onglet: 'Vidéo', nouveau: 'Ajouter une vidéo', ancre: () => 'videos',
    champs: [
      { nom: 'id', texte: 'Lien YouTube', type: 'youtube', requis: true },
      { nom: 'titre', texte: 'Titre', requis: true },
    ],
    resume: (v) => [v.titre, ''],
    creer: (v) => ({ ...v, image: '' }),
  },
  moi: {
    onglet: 'Réglages', nouveau: 'Mes infos', ancre: () => 'contact', unique: true,
    champs: [
      { nom: 'reseaux', texte: 'Mes réseaux sociaux', type: 'reseaux' },
      { nom: 'email', texte: 'E-mail affiché sur le site', type: 'email' },
      { nom: 'don', texte: 'Lien pour me soutenir', type: 'url', aide: 'PayPal ou autre' },
      { nom: 'bio', texte: 'Présentation', type: 'long', requis: true },
    ],
  },
};

let rubrique = 'concerts';
let enModification = null; // identifiant de l'élément modifié
let etat = null;           // dernier message affiché
let afficher;              // redessine le site après une publication, fourni par site.js
let codeRecu = '';         // code d'installation porté par le premier lien

export async function ouvrir(redessiner, code) {
  afficher = redessiner;
  codeRecu = code || codeRecu;
  if (code) history.replaceState(null, '', '#publier');
  etat = null;
  try {
    await verifierAcces();
    await dessiner();
  } catch (erreur) {
    page.replaceChildren(el('a', { className: 'retour', href: '#accueil' }, '← Retour au site'), el('h1', {}, 'Publier'), message(erreur.message, true));
  }
}

export function preparerModification(cle, id) {
  rubrique = cle;
  enModification = id;
}

const cleBrouillon = () => `remy-brouillon-${rubrique}`;

async function dessiner() {
  const contenu = await charger();
  const corps = ouvert()
    ? [onglets(), ...(rubrique === 'moi' ? [apparence(contenu), await formulaire(contenu)] : [await formulaire(contenu), liste(contenu)]), pied()]
    : [serrure()];
  page.replaceChildren(
    el('a', { className: 'retour', href: '#accueil' }, '← Retour au site'),
    el('h1', {}, 'Publier'),
    enLigne ? '' : el('p', { className: 'essai' }, 'Mode essai : ce que tu publies ici s’affiche seulement dans ton navigateur. Rien n’est mis en ligne. Pour publier, passe par ', el('a', { href: 'https://remyacoustique.fr/#publier' }, 'remyacoustique.fr'), '.'),
    ...corps,
  );
}

async function allerAuFormulaire() {
  await dessiner();
  page.querySelector('form').scrollIntoView({ block: 'start' });
}

function onglets() {
  return el('div', { className: 'onglets' }, Object.entries(RUBRIQUES).map(([cle, r]) => el('button', {
    type: 'button', 'aria-pressed': String(cle === rubrique),
    onclick: () => { rubrique = cle; enModification = null; etat = null; dessiner(); },
  }, r.onglet)));
}

// --- Formulaire ---

const message = (texte, souci = false) => el('p', { className: souci ? 'etat souci' : 'etat' }, texte);

async function formulaire(contenu) {
  const r = RUBRIQUES[rubrique];
  const existant = r.unique ? contenu.moi : contenu[rubrique].find((x) => x.id === enModification);
  const brouillon = JSON.parse(memoire.lire(cleBrouillon()) || 'null');
  const reprise = brouillon?.id === enModification ? brouillon.valeurs : {};

  const zoneEtat = el('div', { role: 'status' }, etat);
  const signaler = (texte) => zoneEtat.replaceChildren(...(texte ? [message(texte, true)] : []));
  const champs = [];
  const change = () => {
    const valeurs = Object.fromEntries(champs.map((c) => [c.nom, c.brut()]));
    memoire.ecrire(cleBrouillon(), JSON.stringify({ id: enModification, valeurs }))
      || memoire.ecrire(cleBrouillon(), JSON.stringify({ id: enModification, valeurs }, (cle, v) => (typeof v === 'string' && v.startsWith('data:') ? undefined : v)));
  };
  for (const champ of r.champs) {
    const valeur = reprise[champ.nom] ?? existant?.[champ.nom] ?? champ.defaut?.();
    champs.push({ ...champ, ...await (CHAMPS[champ.type] || CHAMPS.simple)(champ, valeur, { contenu, signaler, change }) });
  }

  const libelle = existant ? 'Enregistrer' : 'Publier';
  const bouton = el('button', { className: 'bouton', type: 'submit' }, libelle);
  return el('form', {
    novalidate: '',
    oninput: change,
    onsubmit: async (e) => {
      e.preventDefault();
      if (bouton.disabled) return;
      try {
        const lot = champs.find((c) => c.lot)?.lot();
        const valeurs = Object.fromEntries(champs.filter((c) => !lot?.length || !PROPRES.includes(c.nom)).map((c) => [c.nom, c.valeur()]));
        bouton.disabled = true;
        bouton.textContent = 'Envoi…';
        const suivre = (debut) => (fraction) => { bouton.textContent = fraction < 1 ? `${debut} ${Math.floor(fraction * 100)} %` : debut; };
        await (lot?.length ? publierLot(r, valeurs, lot, suivre) : publier(r, valeurs, suivre('Envoi…')));
      } catch (erreur) {
        bouton.disabled = false;
        bouton.textContent = libelle;
        signaler(erreur.message);
        zoneEtat.scrollIntoView({ block: 'center' });
      }
    },
  },
    el('h2', {}, existant && !r.unique ? 'Modifier' : r.nouveau),
    zoneEtat,
    champs.map((c) => c.noeud),
    el('div', { className: 'actions' }, bouton,
      existant && !r.unique && el('button', { type: 'button', className: 'lien', onclick: () => { memoire.effacer(cleBrouillon()); enModification = null; etat = null; dessiner(); } }, 'Annuler'),
      existant && !r.unique && boutonSupprimer(existant, r.resume(existant)[0])),
  );
}

// Quand plusieurs morceaux partent ensemble, ces champs sont propres à chacun ; les autres valent pour tous.
const PROPRES = ['son', 'titre', 'texte'];

// Une sorte de champ rend : son nœud, sa valeur brute (brouillon) et sa valeur vérifiée.
const CHAMPS = {
  simple(champ, depart = '') {
    const long = champ.type === 'long';
    const entree = el(long ? 'textarea' : 'input', {
      id: `champ-${champ.nom}`, required: Boolean(champ.requis), placeholder: champ.exemple, className: champ.grand ? 'grand' : '',
      type: long ? null : { url: 'text', youtube: 'text' }[champ.type] || champ.type || 'text',
      inputmode: { url: 'url', youtube: 'url' }[champ.type],
      autocapitalize: { url: 'off', youtube: 'off', email: 'off' }[champ.type],
    });
    entree.value = champ.type === 'youtube' && /^[\w-]{11}$/.test(depart) ? `https://youtu.be/${depart}` : depart;
    const refuser = (texte) => { entree.focus(); throw new Error(texte); };
    return {
      noeud: el('div', { className: champ.moitie ? 'moitie' : '' }, etiquette(champ, entree.id), entree),
      brut: () => entree.value,
      valeur() {
        const saisie = entree.value.trim();
        if (!saisie) return champ.requis ? refuser(`Il manque : ${champ.texte.toLowerCase()}.`) : '';
        if (champ.type === 'url') return adresse(saisie) || refuser('Ce lien n’est pas valable.');
        if (champ.type === 'youtube') return idYoutube(saisie) || refuser('Je ne reconnais pas ce lien YouTube. Copie-le depuis le bouton Partager de la vidéo.');
        if (champ.type === 'email' && !entree.checkValidity()) refuser('Cette adresse e-mail n’est pas valable.');
        return saisie;
      },
    };
  },

  async riche(champ, depart = [], { contenu, signaler, change }) {
    const editeur = await creerEditeur({ depart, videos: contenu.videos, reduire, signaler, change });
    return {
      noeud: el('div', {}, el('label', { onclick: editeur.focus }, champ.texte), editeur.noeud),
      brut: editeur.lire,
      valeur() {
        const ops = editeur.lire();
        if (!ops.some((op) => typeof op.insert !== 'string' || op.insert.trim())) { editeur.focus(); throw new Error('Il manque : le texte.'); }
        return ops;
      },
    };
  },

  photo(champ, depart = '', { signaler, change }) {
    let source = depart;
    const apercu = el('span');
    const retirer = el('button', { type: 'button', className: 'lien', onclick: () => { montrer(''); change(); } }, 'Retirer');
    const montrer = (nouvelle) => {
      source = nouvelle;
      apercu.replaceChildren(...(source ? [el('img', { src: source, alt: 'Image choisie' })] : []));
      retirer.hidden = !source;
    };
    montrer(source);
    const entree = el('input', { id: `champ-${champ.nom}`, type: 'file', accept: 'image/*', onchange: async () => {
      const [fichier] = entree.files;
      if (!fichier) return;
      try { montrer(await reduire(fichier)); signaler(''); change(); } catch { signaler('Cette image ne s’ouvre pas. Essaie avec une photo JPEG ou PNG.'); }
      entree.value = '';
    } });
    return { noeud: el('div', { className: 'photo' }, entree, el('label', { htmlFor: entree.id }, champ.texte), apercu, retirer), brut: () => source, valeur: () => source };
  },

  // Le fichier choisi reste sur l'appareil jusqu'à la publication : il est trop lourd pour le brouillon.
  son(champ, depart = null, { signaler, change }) {
    let choix = depart;
    let lot = [];
    const lignes = el('div', { className: 'lot' });
    const ecoute = el('audio', { controls: true });
    const montrer = () => {
      ecoute.hidden = !choix;
      if (choix) ecoute.src = estNouvelle(choix.fichier) ? URL.createObjectURL(choix.fichier) : choix.fichier;
    };
    montrer();
    const entree = el('input', { id: `champ-${champ.nom}`, type: 'file', accept: '.mp3,.m4a,audio/mpeg,audio/mp4,audio/x-m4a', multiple: !enModification, onchange: async () => {
      const fichiers = [...entree.files].sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }));
      const [fichier] = fichiers;
      if (!fichier) return;
      try {
        if (fichiers.length > 1) {
          await choisirLot(fichiers);
          entree.value = '';
          return;
        }
        choix = await lireSon(fichier);
        montrerLot([]);
        signaler('');
        montrer();
        const titre = page.querySelector('#champ-titre');
        titre.value ||= titreDe(fichier);
        change();
      } catch (erreur) {
        signaler(erreur.message);
      }
      entree.value = '';
    } });
    const montrerLot = (nouveau) => {
      lot = nouveau;
      lignes.replaceChildren(...(lot.length ? [el('p', {}, `${lot.length} morceaux. Vérifie les titres ; « À savoir » et la pochette iront sur tous.`)] : []), ...lot.map((m) => m.ligne));
      for (const nom of ['titre', 'texte']) page.querySelector(`#champ-${nom}`).parentElement.hidden = lot.length > 0;
    };
    const choisirLot = async (fichiers) => {
      const nouveau = [];
      const refus = [];
      for (const fichier of fichiers) {
        try {
          const m = { son: await lireSon(fichier), titre: el('input', { type: 'text', 'aria-label': `Titre de ${fichier.name}`, value: titreDe(fichier) }) };
          m.ligne = el('div', { className: 'reseau' }, m.titre, el('button', { type: 'button', className: 'lien supprimer', onclick: () => montrerLot(lot.filter((x) => x !== m)) }, 'Retirer'));
          nouveau.push(m);
        } catch (erreur) {
          refus.push(`${fichier.name} : ${erreur.message}`);
        }
      }
      choix = null;
      montrer();
      montrerLot(nouveau);
      signaler(refus.join(' '));
    };
    return {
      lot: () => lot,
      noeud: el('div', {}, el('div', { className: 'photo' }, entree, el('label', { htmlFor: entree.id }, enModification ? champ.texte : 'Choisir un ou plusieurs morceaux'), el('small', {}, 'MP3 ou M4A, 60 Mo maximum chacun'), ecoute), lignes),
      brut: () => (choix && !estNouvelle(choix.fichier) ? choix : undefined),
      valeur() {
        if (!choix) { entree.focus(); throw new Error('Il manque : le morceau.'); }
        return choix;
      },
    };
  },

  reseaux(champ, depart = [], { change }) {
    const lignes = el('div');
    let numero = 0;
    const ajouter = ({ nom = '', url = '' } = {}) => {
      const n = ++numero;
      const lien = el('input', { id: `reseau-url-${n}`, type: 'text', inputmode: 'url', autocapitalize: 'off', placeholder: 'https://www.instagram.com/…', 'aria-label': 'Adresse du réseau', oninput: () => { if (!nomChoisi) titre.value = nomReseau(lien.value); } });
      const titre = el('input', { id: `reseau-nom-${n}`, type: 'text', placeholder: 'Nom affiché', 'aria-label': 'Nom affiché', oninput: () => { nomChoisi = titre.value !== ''; } });
      let nomChoisi = Boolean(nom);
      lien.value = url;
      titre.value = nom;
      const ligne = el('div', { className: 'reseau' }, lien, titre, el('button', { type: 'button', className: 'lien supprimer', onclick: () => { ligne.remove(); change(); } }, 'Retirer'));
      lignes.append(ligne);
      return lien;
    };
    depart.forEach(ajouter);
    const lire = () => [...lignes.children].map((ligne) => { const [lien, titre] = ligne.querySelectorAll('input'); return { lien, nom: titre.value.trim(), url: lien.value.trim() }; });
    return {
      noeud: el('div', {}, el('label', {}, champ.texte), lignes, el('button', { type: 'button', className: 'lien', onclick: () => ajouter().focus() }, 'Ajouter un réseau')),
      brut: () => lire().map(({ nom, url }) => ({ nom, url })),
      valeur: () => lire().filter((x) => x.url).map(({ lien, nom, url }) => {
        const sure = adresse(url);
        if (!sure) { lien.focus(); throw new Error(`Cette adresse n’est pas valable : ${url}`); }
        return { nom: nom || nomReseau(sure), url: sure };
      }),
    };
  },
};

const etiquette = (champ, id) => el('label', { htmlFor: id }, champ.texte,
  champ.aide ? el('small', {}, ` (${champ.aide})`) : !champ.requis && el('small', {}, ' (facultatif)'));

function adresse(saisie) {
  const url = /^https?:\/\//.test(saisie) ? saisie.replace(/^http:/, 'https:') : `https://${saisie}`;
  return lienSur(url) && URL.canParse(url) && new URL(url).hostname.includes('.') ? url : null;
}

const RESEAUX = { 'facebook.com': 'Facebook', 'instagram.com': 'Instagram', 'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'tiktok.com': 'TikTok', 'spotify.com': 'Spotify', 'deezer.com': 'Deezer', 'soundcloud.com': 'SoundCloud', 'bandcamp.com': 'Bandcamp', 'music.apple.com': 'Apple Music', 'suno.com': 'Suno', 'threads.net': 'Threads', 'bsky.app': 'Bluesky', 'x.com': 'X' };
function nomReseau(saisie) {
  const url = adresse(saisie);
  if (!url) return '';
  const hote = new URL(url).hostname;
  return Object.entries(RESEAUX).find(([domaine]) => hote === domaine || hote.endsWith(`.${domaine}`))?.[1] || hote.replace(/^www\./, '');
}

// --- Publication ---

const estNouvelle = (source) => source instanceof File || (typeof source === 'string' && source.startsWith('data:'));

async function publier(r, valeurs, avancee) {
  const resultat = await mettreEnLigne(r, valeurs, avancee);
  etat = message(enLigne ? 'C’est en ligne. ' : 'C’est affiché, dans ton navigateur seulement. ');
  etat.append(el('a', { href: `#${r.ancre(resultat)}` }, 'Voir sur le site'));
  if (r.partageable) etat.append(el('br'), partager(resultat));
  await terminer();
}

// Du dernier au premier : le plus récent s'affiche en haut, la liste garde donc l'ordre choisi.
// Un morceau publié sort du lot : après une panne, « Publier » reprend avec ceux qui restent.
async function publierLot(r, communs, lot, suivre) {
  if (lot.some((m) => !m.titre.value.trim())) throw new Error('Il manque un titre.');
  const total = lot.length;
  while (lot.length) {
    const m = lot[lot.length - 1];
    const debut = `Envoi ${total - lot.length + 1} sur ${total}…`;
    suivre(debut)(1);
    await mettreEnLigne(r, { ...communs, son: m.son, titre: m.titre.value.trim(), texte: '' }, suivre(debut));
    lot.pop();
    m.ligne.remove();
  }
  etat = message(`${total} morceaux ${enLigne ? 'sont en ligne' : 'sont affichés, dans ton navigateur seulement'}. `);
  etat.append(el('a', { href: '#musique' }, 'Voir sur le site'));
  await terminer();
}

async function terminer() {
  memoire.effacer(cleBrouillon());
  enModification = null;
  afficher(await charger());
  await allerAuFormulaire();
}

async function mettreEnLigne(r, valeurs, avancee) {
  const id = enModification;
  const intitule = r.unique ? 'Mes infos' : r.resume(r.creer(valeurs)).filter(Boolean).join(', ');

  // Les nouveaux fichiers partent d'abord, puis leur adresse prend leur place dans le contenu.
  const sources = [valeurs.image, valeurs.son?.fichier, ...(Array.isArray(valeurs.texte) ? valeurs.texte.map((op) => op.insert?.photo) : [])].filter(estNouvelle);
  const depots = sources.map((source, i) => ({ source, chemin: nommer(source, intitule, `${Date.now().toString(36)}${i || ''}`) }));
  const remplace = estNouvelle(valeurs.son?.fichier) && (await charger()).musiques.find((m) => m.id === id)?.son.fichier;

  let resultat;
  await enregistrer((contenu, adresses) => {
    const ranger = (source) => (estNouvelle(source) ? adresses[sources.indexOf(source)] : source);
    const pretes = { ...valeurs };
    if (valeurs.image) pretes.image = ranger(valeurs.image);
    if (valeurs.son) pretes.son = { ...valeurs.son, fichier: ranger(valeurs.son.fichier) };
    if (Array.isArray(valeurs.texte)) pretes.texte = valeurs.texte.map((op) => (op.insert?.photo ? { insert: { photo: ranger(op.insert.photo) } } : op));

    if (r.unique) { Object.assign(contenu.moi, pretes); return; }
    const elements = contenu[rubrique];
    resultat = elements.find((x) => x.id === id);
    if (resultat) { Object.assign(resultat, pretes); return; }
    resultat = r.creer(pretes);
    if (elements.some((x) => x.id === resultat.id)) {
      if (rubrique === 'videos') throw new Error('Cette vidéo est déjà sur le site.');
      let n = 2;
      while (elements.some((x) => x.id === `${resultat.id}-${n}`)) n++;
      resultat.id += `-${n}`;
    }
    elements.unshift(resultat);
  }, { depots, avancee, retirer: remplace || null, page: r.partageable && (() => pagePartage(resultat)) });

  return resultat;
}

const partager = (x) => (enLigne
  ? el('a', { className: 'bouton', href: versFacebook(x), target: '_blank', rel: 'noopener' }, 'Partager sur Facebook')
  : 'Sur le vrai site, un bouton « Partager sur Facebook » apparaît ici.');

// --- Liste de ce qui est en ligne ---

function liste(contenu) {
  const r = RUBRIQUES[rubrique];
  const elements = r.trier ? [...contenu[rubrique]].sort(r.trier) : contenu[rubrique];
  return el('section', { className: 'en-ligne' }, el('h3', {}, 'Déjà sur le site'), el('ul', {}, elements.map((x) => {
    const [titre, detail] = r.resume(x);
    return el('li', {},
      el('div', {}, el('b', {}, titre), detail && el('span', {}, detail)),
      el('div', {},
        el('button', { type: 'button', className: 'lien', 'aria-label': `Modifier ${titre}`, onclick: () => { enModification = x.id; etat = null; allerAuFormulaire(); } }, 'Modifier'),
        boutonSupprimer(x, titre),
      ),
    );
  })));
}

// Deux touches pour supprimer, et une pour revenir en arrière.
function boutonSupprimer(x, titre) {
  const cle = rubrique;
  let arme = false;
  const changer = async (modifier, options, suite) => {
    try {
      await enregistrer(modifier, options);
      etat = suite();
      afficher(await charger());
    } catch (erreur) {
      etat = message(erreur.message, true);
    }
    allerAuFormulaire();
  };
  const bouton = el('button', { type: 'button', className: 'lien supprimer', 'aria-label': `Supprimer ${titre}`, onclick: () => {
    if (!arme) {
      arme = true;
      bouton.textContent = 'Confirmer';
      setTimeout(() => { arme = false; if (!bouton.disabled) bouton.textContent = 'Supprimer'; }, 4000);
      return;
    }
    bouton.disabled = true;
    const chemin = x.son?.fichier; // la musique est retirée du site avec son annonce ; les photos restent
    changer((contenu) => { contenu[cle] = contenu[cle].filter((y) => y.id !== x.id); }, { retirer: chemin }, () => {
      if (enModification === x.id) { enModification = null; memoire.effacer(cleBrouillon()); }
      const fait = message(`Supprimé : ${titre}. `);
      fait.append(el('button', { type: 'button', className: 'lien', onclick: () => changer((contenu) => { if (!contenu[cle].some((y) => y.id === x.id)) contenu[cle].unshift(x); }, { retablir: chemin }, () => message(`Rétabli : ${titre}.`)) }, 'Annuler la suppression'));
      return fait;
    });
  } }, 'Supprimer');
  return bouton;
}

// --- Apparence : on essaie librement, puis on garde ---

function apparence(contenu) {
  const choix = { ...contenu.apparence };
  const change = () => choix.design !== contenu.apparence.design || choix.couleurs !== contenu.apparence.couleurs;
  const zoneEtat = el('div', { role: 'status' });
  const garder = el('button', { type: 'button', className: 'bouton', onclick: async () => {
    garder.disabled = true;
    try {
      await enregistrer((c) => { c.apparence = { ...choix }; });
      contenu = await charger();
      afficher(contenu);
      zoneEtat.replaceChildren(message(`${enLigne ? 'C’est en ligne' : 'C’est gardé, dans ton navigateur'} : ${DESIGNS[choix.design]}, ${PALETTES[choix.couleurs]}.`));
    } catch (erreur) {
      zoneEtat.replaceChildren(message(erreur.message, true));
    }
    garder.disabled = false;
    actions.hidden = !change();
  } }, 'Garder cette apparence');
  const actions = el('div', { className: 'actions', hidden: true }, garder,
    el('a', { href: '#accueil' }, 'Voir le site avec'),
    el('button', { type: 'button', className: 'lien', onclick: () => essayer(contenu.apparence) }, 'Annuler'));
  const essayer = (nouveau) => {
    Object.assign(choix, nouveau);
    appliquer(choix);
    zoneEtat.replaceChildren();
    actions.hidden = !change();
  };
  return el('section', { className: 'apparence' },
    el('h2', {}, 'Apparence du site'),
    el('h3', {}, 'Design'), choixDesign(essayer),
    el('h3', {}, 'Couleurs'), choixCouleurs(essayer),
    actions, zoneEtat);
}

// --- Accès ---

function serrure() {
  const premiere = !motChoisi();
  const champ = (id, texte, attributs) => { const entree = el('input', { id, required: true, ...attributs }); return { entree, noeud: el('div', {}, el('label', { htmlFor: id }, texte), entree) }; };
  const code = premiere && champ('code', 'Code d’installation', { type: 'text', autocomplete: 'off', autocapitalize: 'off', value: codeRecu });
  const mot = champ('mot-de-passe', premiere ? 'Mot de passe (10 caractères minimum)' : 'Mot de passe', { type: 'password', autocomplete: premiere ? 'new-password' : 'current-password' });
  const encore = premiere && champ('encore', 'Le même, encore une fois', { type: 'password', autocomplete: 'new-password' });
  const souci = el('div', { role: 'status' });
  const bouton = el('button', { className: 'bouton', type: 'submit' }, premiere ? 'Choisir ce mot de passe' : 'Ouvrir');
  return el('div', { className: 'serrure' }, el('h3', {}, premiere ? 'Choisis ton mot de passe' : 'Zone réservée'),
    el('form', { novalidate: '', onsubmit: async (e) => {
      e.preventDefault();
      if (!mot.entree.value) { mot.entree.focus(); return; }
      bouton.disabled = true;
      try {
        if (premiere && mot.entree.value !== encore.entree.value) throw new Error('Les deux mots de passe ne sont pas les mêmes.');
        await entrer(mot.entree.value, premiere ? code.entree.value.trim() : undefined);
        afficher(await charger());
        await dessiner();
      } catch (erreur) {
        souci.replaceChildren(message(erreur.message, true));
        bouton.disabled = false;
      }
    } },
      // Un nom caché aide le trousseau (Face ID) à retrouver le bon mot de passe.
      el('input', { type: 'text', name: 'username', autocomplete: 'username', value: 'Publier', hidden: true, readonly: '' }),
      code && code.noeud, mot.noeud, encore && encore.noeud, souci,
      el('div', { className: 'actions' }, bouton)));
}

function pied() {
  const action = enLigne
    ? el('button', { type: 'button', className: 'lien', onclick: async () => { await sortir(); dessiner(); } }, 'Fermer la zone sur cet appareil')
    : el('button', { type: 'button', className: 'lien', onclick: async () => { effacerEssai(); enModification = null; etat = null; afficher(await charger()); dessiner(); } }, 'Revenir au contenu de départ');
  return el('p', { className: 'pied-publier actions' }, action);
}

// --- Outils ---

// « 03 - Hypersensible.mp3 » devient « Hypersensible ».
const titreDe = (fichier) => fichier.name.replace(/\.\w+$/, '').replace(/^\d+[\s._-]+/, '').replace(/_/g, ' ').trim();

function identifiant(prefixe, texte) {
  const mots = texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${prefixe}-${mots.slice(0, 60).replace(/-$/, '')}`;
}

const nommer = (source, intitule, suffixe) => (source instanceof File
  ? `musique/${identifiant('morceau', intitule)}-${suffixe}.${source.name.split('.').pop().toLowerCase()}`
  : `images/${identifiant('photo', intitule)}-${suffixe}.jpg`);

const POIDS_SON = 60e6;

// Vérifie que le navigateur sait lire ce fichier, et mesure sa durée.
async function lireSon(fichier) {
  if (!/\.(mp3|m4a)$/i.test(fichier.name)) throw new Error('Il me faut un fichier MP3 ou M4A. Sur Mac, l’application Musique sait convertir les autres formats.');
  if (fichier.size > POIDS_SON) throw new Error(`Ce fichier pèse ${Math.round(fichier.size / 1e6)} Mo, la limite est de 60 Mo. Exporte-le en MP3 à 192 ou 256 kb/s.`);
  const url = URL.createObjectURL(fichier);
  try {
    const duree = await new Promise((ok, ko) => {
      const essai = new Audio();
      essai.onloadedmetadata = () => ok(essai.duration);
      essai.onerror = () => ko(new Error('Ce fichier ne se lit pas. Exporte-le à nouveau en MP3.'));
      setTimeout(ok, 8000, 0); // certains téléphones attendent un appui pour lire : la durée s'affichera à l'écoute
      essai.preload = 'metadata';
      essai.src = url;
    });
    return { fichier, duree: Number.isFinite(duree) ? Math.round(duree) : 0 };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Réduit la photo avant l'envoi : une photo d'iPhone passe de 4 Mo à environ 300 Ko.
async function reduire(fichier) {
  const url = URL.createObjectURL(fichier);
  try {
    const source = new Image();
    source.src = url;
    await source.decode();
    const max = enLigne ? 1600 : 800;
    const echelle = Math.min(1, max / Math.max(source.naturalWidth, source.naturalHeight));
    const toile = el('canvas', { width: Math.round(source.naturalWidth * echelle), height: Math.round(source.naturalHeight * echelle) });
    const dessin = toile.getContext('2d');
    dessin.fillStyle = '#fff';
    dessin.fillRect(0, 0, toile.width, toile.height);
    dessin.drawImage(source, 0, 0, toile.width, toile.height);
    return toile.toDataURL('image/jpeg', 0.84);
  } finally {
    URL.revokeObjectURL(url);
  }
}
