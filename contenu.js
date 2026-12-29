// Lecture et écriture du contenu du site.
// Sur remyacoustique.fr : le fichier contenu.json du dépôt GitHub.
// Ailleurs (aperçu, essai) : une copie gardée dans ce navigateur, rien n'est publié.
// Pas de publication depuis github.io : tous les projets y partagent le même stockage, donc la même clé.

export const DEPOT = 'remy-live/remyacoustique';
const BRANCHE = 'main';
const API = `https://api.github.com/repos/${DEPOT}/`;
const CLE_JETON = 'remy-jeton';
const CLE_ESSAI = 'remy-essai';
const LISTES = ['concerts', 'articles', 'videos', 'musiques'];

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

// --- Accès : la clé GitHub est rangée chiffrée par le mot de passe, et n'est lisible qu'une fois la zone ouverte ---

let jeton = null; // en mémoire seulement : tout rechargement referme la zone

export const relie = () => Boolean(memoire.lire(CLE_JETON));
export const ouvert = () => !enLigne || Boolean(jeton);
export const verrouiller = () => { jeton = null; };
export const delier = () => { jeton = null; memoire.effacer(CLE_JETON); };

export async function relier(cle, motDePasse) {
  // Un petit essai d'écriture (invisible dans le dépôt) : lire ne prouverait rien, le dépôt est public.
  const reponse = await github('git/blobs', { method: 'POST', corps: { content: 'essai', encoding: 'utf-8' }, cle });
  if (!reponse.ok) throw new Error(message(reponse.status));
  const sel = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const secret = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cleDepuis(motDePasse, sel), new TextEncoder().encode(cle));
  const coffre = JSON.stringify({ sel: [...sel], iv: [...iv], secret: [...new Uint8Array(secret)] });
  if (!memoire.ecrire(CLE_JETON, coffre)) throw new Error('Ce navigateur refuse de garder la clé (navigation privée ?).');
  jeton = cle;
}

export async function deverrouiller(motDePasse) {
  const { sel, iv, secret } = JSON.parse(memoire.lire(CLE_JETON));
  try {
    const clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(iv) }, await cleDepuis(motDePasse, new Uint8Array(sel)), new Uint8Array(secret));
    jeton = new TextDecoder().decode(clair);
  } catch {
    throw new Error('Ce n’est pas le bon mot de passe.');
  }
}

async function cleDepuis(motDePasse, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(motDePasse), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export function effacerEssai() {
  memoire.effacer(CLE_ESSAI);
  courant = null;
}

// Applique `modifier(contenu, adresses)` à la dernière version du contenu, puis l'enregistre.
// `depots` : les fichiers à déposer, { chemin, source }, où la source est une photo (adresse data:), un fichier
// choisi, ou { sha } pour remettre un fichier retiré juste avant. `retirer` : le chemin d'un fichier à enlever,
// dont le sha est rendu. `page()` peut rendre une page de partage { chemin, texte } à déposer avec le reste.
export async function enregistrer(modifier, intitule, { depots = [], retirer = null, page = null } = {}) {
  if (!enLigne) {
    const copie = structuredClone(await charger());
    modifier(copie, depots.map(({ source }) => (source instanceof File ? URL.createObjectURL(source) : source)));
    if (!memoire.ecrire(CLE_ESSAI, JSON.stringify(copie))) throw new Error('Plus de place pour l’essai : les photos y sont limitées. Sur le vrai site, il n’y a pas cette limite.');
    courant = copie;
    return null;
  }

  // Fichiers, contenu et page de partage partent dans un seul commit : une publication = une mise en ligne.
  const nouveaux = [];
  for (const { chemin, source } of depots) {
    const sha = source.sha || (await demander('git/blobs', 'POST', { content: await enBase64(source), encoding: 'base64' })).sha;
    nouveaux.push({ ...fichier(chemin), sha });
  }

  for (let essai = 0; ; essai++) {
    const parent = (await demander(`git/ref/heads/${BRANCHE}`)).object.sha;
    const contenu = JSON.parse(texteDepuis64((await demander(`contents/contenu.json?ref=${parent}`)).content));
    modifier(contenu, depots.map(({ chemin }) => chemin));
    const partage = page?.();
    const retire = retirer && await empreinte(retirer, parent);
    const { tree: base } = await demander(`git/commits/${parent}`);
    const arbre = await demander('git/trees', 'POST', { base_tree: base.sha, tree: [
      ...nouveaux,
      { ...fichier('contenu.json'), content: `${JSON.stringify(contenu, null, 2)}\n` },
      ...(partage ? [{ ...fichier(partage.chemin), content: partage.texte }] : []),
      ...(retire ? [{ ...fichier(retirer), sha: null }] : []),
    ] });
    const commit = await demander('git/commits', 'POST', { message: intitule, tree: arbre.sha, parents: [parent] });
    const reponse = await github(`git/refs/heads/${BRANCHE}`, { method: 'PATCH', corps: { sha: commit.sha } });
    if (reponse.ok) { courant = contenu; return retire; }
    // Le dépôt a changé entre-temps : on recommence à partir de la nouvelle version.
    if (![409, 422].includes(reponse.status) || essai >= 2) throw new Error(message(reponse.status));
  }
}

const enBase64 = async (source) => (source instanceof File ? await adresseData(source) : source).split(',')[1];

const adresseData = (fichier) => new Promise((ok, ko) => {
  const lecture = new FileReader();
  lecture.onload = () => ok(lecture.result);
  lecture.onerror = () => ko(new Error('Ce fichier ne se lit plus. Choisis-le à nouveau.'));
  lecture.readAsDataURL(fichier);
});

async function empreinte(chemin, version) {
  const voisins = await demander(`contents/${chemin.slice(0, chemin.lastIndexOf('/'))}?ref=${version}`);
  return voisins.find((f) => f.path === chemin)?.sha;
}

const fichier = (path) => ({ path, mode: '100644', type: 'blob' });

async function demander(chemin, method, corps) {
  const reponse = await github(chemin, { method, corps });
  if (!reponse.ok) throw new Error(message(reponse.status));
  return reponse.json();
}

function github(chemin, { method = 'GET', corps, cle = jeton } = {}) {
  return fetch(API + chemin, {
    method,
    cache: 'no-store',
    headers: { Authorization: `Bearer ${cle}`, Accept: 'application/vnd.github+json' },
    body: corps && JSON.stringify(corps),
  }).catch(() => { throw new Error('Pas de réseau. Ton texte est gardé, réessaie dans un instant.'); });
}

function message(code) {
  if (code === 401) return 'La clé GitHub n’est plus valable. Refais la liaison avec une nouvelle clé.';
  if (code === 403 || code === 404) return `La clé GitHub ne donne pas accès au dépôt ${DEPOT}. Vérifie le droit « Contents : Read and write ».`;
  if (code === 413) return 'Ce fichier est trop lourd pour GitHub.';
  if (code === 409 || code === 422) return 'Le contenu vient d’être modifié ailleurs. Réessaie.';
  return `GitHub a répondu une erreur (${code}). Réessaie dans un instant.`;
}

const texteDepuis64 = (base64) => new TextDecoder().decode(Uint8Array.from(atob(base64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
