import { charger, enregistrer, enLigne, lectureIntegree, habitue } from './contenu.js';
import { appliquer, retenir, barre } from './apparence.js';
import { el, jour, dateLongue, dateSimple, heure, aujourdhui, lienSur, imageSure, imageVideo } from './outils.js';
import { rendre, enTexte, premier, liens } from './texte.js';
import { lecteur, bouton, trouver, pause } from './lecteur.js';

const $ = (id) => document.getElementById(id);
const PASSES_VISIBLES = 8;
const ARTICLES_VISIBLES = 4;

function image(url, texte) {
  const source = imageSure(url);
  return source && el('img', { src: source, alt: texte, loading: 'lazy' });
}

// Texte simple : une ligne vide sépare les paragraphes.
const paragraphes = (texte) => texte.split(/\n\s*\n/).filter((bloc) => bloc.trim()).map((bloc) => el('p', {}, liens(bloc.trim())));

// --- Concerts ---

function concerts(liste) {
  const auj = aujourdhui();
  const aVenir = liste.filter((c) => c.date >= auj).sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
  const passes = liste.filter((c) => c.date < auj).sort((a, b) => b.date.localeCompare(a.date));

  $('a-venir').replaceChildren(...(aVenir.length ? aVenir.map(annonce) : [
    el('p', { className: 'vide' }, 'Pas de date annoncée pour le moment. Les prochaines s’afficheront ici.'),
  ]));

  const [prochain] = aVenir;
  $('prochain').href = prochain ? '#concerts' : '#videos';
  $('prochain').textContent = prochain
    ? `Prochain concert : ${jour(prochain.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}, ${prochain.ville}`
    : 'Voir les vidéos';

  document.querySelector('.passe').hidden = !passes.length;
  replier($('passes'), $('plus-passes'), passes.map((c) => el('li', {},
    el('time', { datetime: c.date }, dateSimple(c.date)),
    el('b', {}, `${c.lieu}, ${c.ville}`),
    c.info && el('span', {}, c.info),
  )), PASSES_VISIBLES);
}

function annonce(c) {
  const d = jour(c.date);
  const lien = lienSur(c.lien);
  const plan = `https://www.openstreetmap.org/search?query=${encodeURIComponent(`${c.lieu}, ${c.ville}`)}`;
  return el('article', { className: 'date' },
    el('time', { className: 'jour', datetime: c.date }, String(d.getDate()), el('small', {}, d.toLocaleDateString('fr-FR', { month: 'long' }))),
    el('div', {},
      el('h3', {}, c.lieu, el('span', {}, `, ${c.ville}`)),
      el('p', {}, dateLongue(c.date) + (c.heure ? `, ${heure(c.heure)}` : '')),
      c.info && el('p', {}, c.info),
      el('p', {}, lien && el('a', { href: lien }, 'Réserver ou en savoir plus'), lien && ' · ', el('a', { href: plan }, 'Voir le plan')),
      image(c.image, `Affiche du concert à ${c.ville}`),
    ),
  );
}

function replier(conteneur, bouton, elements, combien) {
  conteneur.replaceChildren(...elements.slice(0, combien));
  bouton.hidden = elements.length <= combien;
  bouton.onclick = () => { conteneur.append(...elements.slice(combien)); bouton.hidden = true; };
}

// La route qui relie les concerts passés : un virage entre chaque étape.
function route() {
  const svg = document.querySelector('.route svg');
  const etapes = [...$('passes').children].map((li, i) => ({ x: i % 2 ? 26 : 66, y: li.offsetTop + 30 }));
  if (!etapes.length || !svg.clientHeight) return;
  const points = [{ x: 46, y: 0 }, ...etapes, { x: 46, y: svg.clientHeight }];
  const trace = points.slice(1).reduce((d, p, i) => {
    const milieu = (points[i].y + p.y) / 2;
    return `${d}C${points[i].x} ${milieu} ${p.x} ${milieu} ${p.x} ${p.y}`;
  }, `M${points[0].x} ${points[0].y}`);
  svg.innerHTML = `<path class="piste" d="${trace}"/><path class="axe" d="${trace}"/>${etapes.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="7"/>`).join('')}`;
}
const suivi = new ResizeObserver(route);
suivi.observe($('passes'));

// --- Nouvelles ---

function nouvelles(liste, videos) {
  const tries = [...liste].sort((a, b) => b.date.localeCompare(a.date));
  document.getElementById('nouvelles').hidden = !tries.length;
  replier($('articles'), $('plus-articles'), tries.map((a, i) => {
    const texte = enTexte(a.texte);
    const photo = premier(a.texte, 'photo');
    const video = premier(a.texte, 'youtube');
    const limite = i === 0 ? 300 : 170;
    const extrait = texte.length <= limite ? texte : `${texte.slice(0, limite).replace(/[\s,;:.]+\S*$/, '')}…`;
    return el('a', { className: `carte${i === 0 ? ` une${photo || video ? '' : ' sans-image'}` : tries.length === 2 ? ' seule' : tries.length === 3 ? ' double' : ''}`, href: `#${a.id}` },
      photo ? image(photo, '') : video && el('span', { className: 'vignette muette' }, imageVideo(video, videos)),
      el('div', {},
        el('time', { datetime: a.date }, dateSimple(a.date)),
        el('h3', {}, a.titre),
        el('p', {}, extrait),
        el('span', { className: 'lire' }, 'Lire la suite'),
      ),
    );
  }), ARTICLES_VISIBLES);
}

function article(a, liste) {
  const gerant = !enLigne || habitue();
  $('article').replaceChildren(
    el('p', { className: 'ligne' }, el('a', { className: 'retour', href: '#nouvelles' }, '← Toutes les nouvelles'),
      gerant && el('a', { className: 'retour', href: '#publier', onclick: async (e) => { e.preventDefault(); (await import('./publier.js')).preparerModification('articles', a.id); location.hash = 'publier'; } }, 'Modifier cet article')),
    el('h1', {}, a.titre),
    el('time', { datetime: a.date }, dateSimple(a.date)),
    el('div', { className: 'corps' }, rendre(a.texte, {
      photo: (source) => image(source, ''),
      video: (id) => vignette({ id, titre: liste.find((v) => v.id === id)?.titre || a.titre }, liste),
    })),
  );
}

// --- Vidéos : rien n'est chargé depuis YouTube avant le clic ---

function vignette(v, liste) {
  const cadre = el('span', { className: 'vignette' }, imageVideo(v.id, liste));
  return el('a', {
    className: 'video', href: `https://www.youtube.com/watch?v=${v.id}`, 'aria-label': `Lire la vidéo : ${v.titre}`,
    onclick: (e) => {
      if (!lectureIntegree || e.metaKey || e.ctrlKey || cadre.classList.contains('lecture')) return;
      e.preventDefault();
      pause();
      cadre.classList.add('lecture');
      cadre.replaceChildren(el('iframe', { src: `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1`, title: v.titre, allow: 'autoplay; fullscreen; picture-in-picture' }));
    },
  }, cadre);
}

function videos(liste) {
  $('videos').hidden = !liste.length;
  $('liste-videos').replaceChildren(...liste.map((v) => {
    const lien = vignette(v, liste);
    lien.append(el('b', {}, v.titre));
    return lien;
  }));
}

// --- Musique, albums, présentation, contact ---

function musiques(liste) {
  $('morceaux').hidden = !liste.length;
  $('morceaux').replaceChildren(...lecteur(liste));
}

// Dans un album, un titre s'écoute dès que le morceau du même nom est sur le site.
function piste(titre) {
  const morceau = trouver(titre);
  return el('li', {}, morceau ? bouton(morceau, titre) : titre);
}

function albums(liste) {
  $('liste-albums').replaceChildren(...liste.map((a) => el('article', { className: 'album' },
    image(a.image, `Pochette de l’album ${a.titre}`),
    el('div', {},
      el('h3', {}, a.titre),
      el('span', {}, String(a.annee)),
      el('p', {}, a.texte),
      el('ol', {}, a.pistes.map(piste)),
      lienSur(a.ecouter) && el('a', { href: a.ecouter }, 'Écouter sur Spotify'),
    ),
  )));
}

function moi({ bio, email, don, reseaux }) {
  for (const zone of document.querySelectorAll('.reseaux')) {
    zone.replaceChildren(...reseaux.filter((x) => lienSur(x.url)).map((x) => el('li', {}, el('a', { href: x.url }, x.nom))));
    zone.hidden = !zone.children.length;
  }
  $('bio').replaceChildren(...paragraphes(bio));
  $('email').hidden = !email;
  if (email) Object.assign($('email').firstElementChild, { href: `mailto:${email}`, textContent: email });
  $('don').hidden = !lienSur(don);
  if (lienSur(don)) $('don').firstElementChild.href = don;
}

function afficher(contenu) {
  document.querySelector('.bas a').hidden = enLigne && !habitue(); // les visiteurs ne voient pas « Publier »
  appliquer(contenu.apparence);
  retenir(contenu.apparence);
  concerts(contenu.concerts);
  nouvelles(contenu.articles, contenu.videos);
  videos(contenu.videos);
  musiques(contenu.musiques);
  albums(contenu.albums);
  moi(contenu.moi);
}

// --- Navigation : accueil, un article (#article-…) ou l'espace #publier ---

let vuePrecedente = 'accueil';

async function naviguer() {
  const ancre = decodeURIComponent(location.hash.slice(1));
  const contenu = await charger();
  const a = contenu.articles.find((x) => x.id === ancre);
  const acces = /^publier(?:-(\w+))?$/.exec(ancre); // le premier lien porte le code d'installation
  const vue = acces ? 'publier' : a ? 'article' : 'accueil';

  if (vue === 'publier') await (await import('./publier.js')).ouvrir(afficher, acces[1]);
  if (vue === 'article') article(a, contenu.videos);
  for (const nom of ['accueil', 'article', 'publier']) $(nom).hidden = nom !== vue;
  document.title = a ? `${a.titre} – Rémy en acoustique` : 'Rémy en acoustique';

  if (vue !== 'accueil') scrollTo({ top: 0, behavior: 'instant' });
  else if (vuePrecedente !== 'accueil') document.getElementById(ancre || 'accueil')?.scrollIntoView({ behavior: 'instant' });
  vuePrecedente = vue;
}

try {
  afficher(await charger());
  if (!enLigne) document.body.append(barre(async (choix) => {
    await enregistrer((contenu) => { Object.assign(contenu.apparence, choix); });
    const { apparence } = await charger();
    appliquer(apparence);
    retenir(apparence);
  }));
  addEventListener('hashchange', naviguer);
  if (location.hash) { vuePrecedente = ''; await naviguer(); }
} catch (erreur) {
  console.error(erreur);
  $('a-venir').replaceChildren(el('p', { className: 'vide' }, 'Les dates ne se sont pas chargées. Rechargez la page, ou retrouvez-les sur ma page Facebook.'));
}
