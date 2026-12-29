// Lecture et écriture du contenu du site.
// Sur remyacoustique.fr : le fichier contenu.json de l'hébergement, écrit par publier.php.
// Ailleurs (aperçu, essai) : une copie gardée dans ce navigateur, rien n'est publié.

const CLE_ESSAI = 'remy-essai';
const CLE_HABITUE = 'remy-publie'; // cet appareil a déjà ouvert la zone : le lien « Publier » s'y affiche
const LISTES = ['concerts', 'articles', 'videos', 'musiques'];
const TRANCHE = 2e6; // les fichiers partent par morceaux de 2 Mo

export const enLigne = /^(www\.)?remyacoustique\.fr$/.test(location.hostname);

// Les aperçus Claude bloquent les lecteurs intégrés : la vidéo s'ouvre alors sur YouTube.
export const lectureIntegree = !location.hostname.includes('claude');

const memoire = {
  lire(cle) { try { return localStorage.getItem(cle); } catch { return null; } },
  ecrire(cle, valeur) { try { localStorage.setItem(cle, valeur); return true; } catch { return false; } },
  effacer(cle) { try { localStorage.removeItem(cle); } catch { /* navigation privée */ } },
};
export { memoire };

let courant = null;

export async function charger() {
  if (courant) return courant;
  const reponse = await fetch('contenu.json', { cache: 'no-cache' });
  if (!reponse.ok) throw new Error('Contenu introuvable');
  courant = await reponse.json();
  const essai = !enLigne && memoire.lire(CLE_ESSAI);
  if (!enLigne) courant = reprendreEssai(essai ? JSON.parse(essai) : structuredClone(courant), courant);
  return courant;
}

// Un essai plus ancien que l'aperçu reste lisible, et reçoit ce qui a été ajouté au site depuis.
function reprendreEssai(essai, base) {
  essai.apparence ??= { ...base.apparence, ...(essai.couleurs && { couleurs: essai.couleurs }) };
  essai.moi.email ||= base.moi.email;
  essai.moi.reseaux ??= base.moi.reseaux;
  for (const a of essai.articles) {
    if (typeof a.texte !== 'string') continue;
    a.texte = base.articles.find((b) => b.id === a.id)?.texte ?? [
      ...(a.image ? [{ insert: { photo: a.image } }] : []),
      { insert: `${a.texte.trim().replace(/\n\s*\n/g, '\n')}\n` },
      ...(a.video ? [{ insert: { youtube: a.video } }] : []),
    ];
  }
  // Un morceau essayé ne vit que le temps de la page : son fichier est trop lourd pour ce stockage.
  essai.musiques = (essai.musiques || []).filter((m) => !m.son.fichier.startsWith('blob:'));
  for (const cle of LISTES) {
    const connus = new Set([...(essai.connus || []), ...essai[cle].map((x) => x.id)]);
    essai[cle].unshift(...base[cle].filter((x) => !connus.has(x.id)));
  }
  essai.connus = LISTES.flatMap((cle) => base[cle].map((x) => x.id));
  return essai;
}

// --- Accès : un mot de passe, puis un cookie que le site ne peut pas lire ---

let ouverte = false;
let choisi = true;

export const ouvert = () => !enLigne || ouverte;
export const motChoisi = () => choisi;
export const habitue = () => Boolean(memoire.lire(CLE_HABITUE));

export async function verifierAcces() {
  memoire.effacer('remy-jeton'); // l'ancienne clé GitHub ne sert plus
  if (enLigne) ({ ouvert: ouverte, choisi } = await demander('etat'));
}

// Avec un code d'installation, `mot` devient le mot de passe de la zone.
export async function entrer(mot, code) {
  await (code == null ? demander('entrer', JSON.stringify({ mot })) : demander('choisir', JSON.stringify({ mot, code })));
  ouverte = choisi = true;
  memoire.ecrire(CLE_HABITUE, '1');
}

export async function sortir() {
  await demander('sortir', '{}');
  ouverte = false;
}

export function effacerEssai() {
  memoire.effacer(CLE_ESSAI);
  courant = null;
}

// Applique `modifier(contenu, adresses)` à la dernière version du contenu, puis l'enregistre.
// `depots` : les fichiers à déposer, { chemin, source }, où la source est une photo (adresse data:) ou un fichier choisi.
// `retirer`, `retablir` : le chemin d'un morceau à enlever, ou à remettre. `page()` peut décrire la page de
// partage à créer. `avancee(fraction)` suit l'envoi des fichiers.
export async function enregistrer(modifier, { depots = [], retirer = null, retablir = null, page = null, avancee = () => {} } = {}) {
  if (!enLigne) {
    const copie = structuredClone(await charger());
    modifier(copie, depots.map(({ source }) => (source instanceof File ? URL.createObjectURL(source) : source)));
    if (!memoire.ecrire(CLE_ESSAI, JSON.stringify(copie))) throw new Error('Plus de place pour l’essai : les photos y sont limitées. Sur le vrai site, il n’y a pas cette limite.');
    courant = copie;
    return;
  }

  const fichiers = await Promise.all(depots.map(async ({ chemin, source }) => ({ chemin, donnees: source instanceof File ? source : await (await fetch(source)).blob() })));
  const total = fichiers.reduce((somme, { donnees }) => somme + donnees.size, 0);
  let envoye = 0;
  for (const { chemin, donnees } of fichiers) {
    await envoyer(chemin, donnees, (recu) => avancee((envoye + recu) / total));
    envoye += donnees.size;
  }

  for (let essai = 0; ; essai++) {
    const { texte: avant, version } = await derniereVersion();
    const contenu = JSON.parse(avant);
    modifier(contenu, depots.map(({ chemin }) => chemin));
    const texte = `${JSON.stringify(contenu, null, 2)}\n`;
    try {
      await demander('enregistrer', JSON.stringify({ version, contenu: texte, depots: depots.map(({ chemin }) => chemin), partage: page?.(), retirer, retablir }));
    } catch (erreur) {
      // Le contenu a changé entre-temps (autre appareil) : on recommence à partir de la nouvelle version.
      if (erreur.code === 409 && essai < 2) continue;
      // Réseau perdu : la publication est peut-être passée, et seule la réponse s'est perdue.
      const passee = !erreur.code && await derniereVersion().then((v) => v.texte === texte, () => false);
      if (!passee) throw erreur;
    }
    courant = contenu;
    return;
  }
}

async function derniereVersion() {
  const reponse = await fetch('contenu.json', { cache: 'no-store' }).catch(horsLigne);
  if (!reponse.ok) throw new Error('Le contenu du site ne se charge pas. Réessaie dans un instant.');
  const octets = await reponse.arrayBuffer();
  const empreinte = await crypto.subtle.digest('SHA-256', octets);
  return { texte: new TextDecoder().decode(octets), version: [...new Uint8Array(empreinte)].map((o) => o.toString(16).padStart(2, '0')).join('') };
}

// Envoie un fichier par tranches. Le serveur dit ce qu'il a reçu : après une coupure, on repart de là.
async function envoyer(chemin, donnees, suivi) {
  let debut = 0;
  let pannes = 0;
  while (debut < donnees.size) {
    try {
      const { recu } = await demander(`recevoir&nom=${encodeURIComponent(chemin)}&debut=${debut}`, donnees.slice(debut, debut + TRANCHE));
      debut = recu;
      pannes = 0;
      suivi(debut);
    } catch (erreur) {
      if (erreur.code || ++pannes > 3) throw erreur;
      await new Promise((suite) => { setTimeout(suite, 2000 * pannes); });
    }
  }
}

const horsLigne = () => { throw new Error('Pas de réseau. Ton texte est gardé, réessaie dans un instant.'); };

// Un corps en fait une demande d'écriture. Les erreurs du serveur portent son explication et leur code.
async function demander(geste, corps) {
  const reponse = await fetch(`publier.php?geste=${geste}`, {
    method: corps == null ? 'GET' : 'POST',
    cache: 'no-store',
    headers: corps == null ? {} : { 'X-Publier': '1', 'Content-Type': 'application/octet-stream' },
    body: corps,
  }).catch(horsLigne);
  const donnees = await reponse.json().catch(() => null);
  if (reponse.ok && donnees) return donnees;
  if (reponse.status === 401) ouverte = false;
  throw Object.assign(new Error(donnees?.souci || `L’hébergement a répondu une erreur (${reponse.status}). Réessaie dans un instant.`), { code: reponse.status });
}
