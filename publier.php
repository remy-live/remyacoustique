<?php
// Reçoit les publications de l'espace Publier et les range sur l'hébergement.
// C'est le seul programme du site. Ce qui est privé (mot de passe, sessions, anciennes versions,
// morceaux retirés) vit dans remyacoustique-prive/, à côté du site et hors d'atteinte des visiteurs.
// Écrit pour PHP 7.0 et plus.

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const SITE = __DIR__;
define('PRIVE', dirname(__DIR__) . '/remyacoustique-prive');
const CODE_INSTALLATION = ''; // empreinte du code du premier lien, remplie à la livraison
const COOKIE = 'remy-publier';
const JOURS_OUVERTS = 90;
const POIDS_FICHIER = 60000000;
const POIDS_CONTENU = 4000000;
const FICHIER = '~^(musique/[a-z0-9-]{1,90}\.(mp3|m4a)|images/[a-z0-9-]{1,90}\.jpg)$~D';
const NOM = '~^[a-z0-9-]{1,90}$~D';
const RUBRIQUES = ['apparence', 'moi', 'concerts', 'articles', 'videos', 'musiques', 'albums'];

class Refus extends Exception {}

function refuser($code, $texte)
{
    throw new Refus($texte, $code);
}

function repondre(array $donnees, $code = 200)
{
    http_response_code($code);
    echo json_encode($donnees, JSON_UNESCAPED_UNICODE);
    exit;
}

// Les réglages du serveur pour ce site. Un fichier dont le nom commence par un point est caché sur un Mac et
// s'oublie dans un transfert : ce programme le pose lui-même.
const REGLAGES = <<<'HTACCESS'
# Posé par publier.php, le seul programme qui a le droit de tourner ici.
Options -Indexes
ErrorDocument 404 /404.html

<FilesMatch "(?i)\.(php\d*|phtml|phar|pl|py|cgi|sh)$">
  Require all denied
</FilesMatch>
<Files "publier.php">
  Require all granted
</Files>
<FilesMatch "^\.">
  Require all denied
</FilesMatch>

# Le navigateur demande à chaque visite si ces fichiers ont changé : une mise à jour se voit tout de suite.
<IfModule mod_headers.c>
  <FilesMatch "\.(html|js|css|json)$">
    Header set Cache-Control "no-cache"
  </FilesMatch>
</IfModule>

RewriteEngine On
RewriteCond %{SERVER_PORT} 80
RewriteRule ^ https://remyacoustique.fr%{REQUEST_URI} [R=301,L,NE]

HTACCESS;

function preparer()
{
    try {
        dossier_prive();
        if (@file_get_contents(SITE . '/.htaccess') !== REGLAGES) ecrire(SITE . '/.htaccess', REGLAGES, 0644);
    } catch (Refus $refus) {
        // La première écriture dira ce qui bloque, dans le formulaire.
    }
}

// --- Fichiers privés ---

// Créé tout seul à la première demande.
function dossier_prive($nom = '')
{
    $dossier = PRIVE . '/' . $nom;
    if (!is_dir($dossier) && !@mkdir($dossier, 0700, true) && !is_dir($dossier)) {
        refuser(500, 'Je n’arrive pas à créer le dossier privé. Avec FileZilla, crée un dossier « remyacoustique-prive » à côté de « www », puis recharge la page.');
    }
    if (!is_file(PRIVE . '/.htaccess')) file_put_contents(PRIVE . '/.htaccess', "Require all denied\n");
    return $dossier;
}

// Écrit à côté puis remplace d'un coup : un visiteur ne voit jamais un fichier à moitié écrit.
function ecrire($chemin, $texte, $droits)
{
    $brouillon = tempnam(dossier_prive('envois'), 'e');
    if (file_put_contents($brouillon, $texte) !== strlen($texte)) { @unlink($brouillon); refuser(507, 'Il n’y a plus de place sur l’hébergement.'); }
    chmod($brouillon, $droits);
    deplacer($brouillon, $chemin);
}

function deplacer($source, $cible)
{
    $dossier = dirname($cible);
    if (!is_dir($dossier)) mkdir($dossier, 0755);
    if (!rename($source, $cible)) refuser(500, 'Un fichier n’a pas pu être rangé sur l’hébergement.');
}

// Lit puis réécrit un petit fichier JSON privé, une demande à la fois.
function modifier_json($nom, callable $changer)
{
    $fichier = fopen(dossier_prive() . $nom, 'c+');
    if (!$fichier || !flock($fichier, LOCK_EX)) refuser(500, 'Le dossier privé du site n’est pas accessible.');
    $donnees = json_decode((string) stream_get_contents($fichier), true) ?: [];
    $donnees = $changer($donnees);
    ftruncate($fichier, 0);
    rewind($fichier);
    fwrite($fichier, json_encode($donnees));
    fclose($fichier);
}

// --- Accès ---

function mot_enregistre()
{
    $acces = json_decode((string) @file_get_contents(PRIVE . '/acces.json'), true);
    return isset($acces['mot']) ? $acces['mot'] : null;
}

function empreinte_session()
{
    return isset($_COOKIE[COOKIE]) && is_string($_COOKIE[COOKIE]) ? hash('sha256', $_COOKIE[COOKIE]) : '';
}

// Une session ne vaut que pour le mot de passe avec lequel elle a été ouverte : le changer ferme tous les appareils.
function est_ouvert()
{
    $sessions = json_decode((string) @file_get_contents(PRIVE . '/sessions.json'), true) ?: [];
    $empreinte = empreinte_session();
    return isset($sessions[$empreinte]) && $sessions[$empreinte]['fin'] > time()
        && hash_equals($sessions[$empreinte]['mot'], hash('sha256', (string) mot_enregistre()));
}

function poser_cookie($valeur, $duree)
{
    header('Set-Cookie: ' . COOKIE . "=$valeur; Max-Age=$duree; Path=/; Secure; HttpOnly; SameSite=Strict", false);
}

// Huit essais par quart d'heure et par adresse, soixante en tout.
function compter_essai()
{
    $trop = false;
    $ip = adresse_visiteur();
    modifier_json('essais.json', function ($essais) use ($ip, &$trop) {
        $essais = array_values(array_filter($essais, function ($e) { return $e[1] > time() - 900; }));
        $miens = count(array_filter($essais, function ($e) use ($ip) { return $e[0] === $ip; }));
        $trop = $miens >= 8 || count($essais) >= 60;
        if (!$trop) $essais[] = [$ip, time()];
        return $essais;
    });
    if ($trop) refuser(429, 'Trop d’essais. Attends un quart d’heure.');
}

function adresse_visiteur()
{
    return hash('sha256', $_SERVER['REMOTE_ADDR']);
}

function champ($cle)
{
    $corps = corps_json(2000);
    return isset($corps[$cle]) && is_string($corps[$cle]) ? $corps[$cle] : '';
}

function entrer()
{
    compter_essai();
    $connu = mot_enregistre();
    if (!$connu) refuser(403, 'Le mot de passe n’est pas encore choisi. Recharge la page.');
    if (!password_verify(champ('mot'), $connu)) refuser(403, 'Ce n’est pas le bon mot de passe.');
    return ouvrir_session($connu);
}

// Première fois : le code reçu avec les fichiers du site prouve que c'est bien Rémy qui choisit le mot de passe.
// Il ne sert plus ensuite, sauf si acces.json est supprimé (mot de passe oublié).
function choisir()
{
    compter_essai();
    if (mot_enregistre()) refuser(403, 'Le mot de passe est déjà choisi. Recharge la page.');
    if (!CODE_INSTALLATION || !hash_equals(CODE_INSTALLATION, hash('sha256', champ('code')))) refuser(403, 'Ce n’est pas le bon code d’installation.');
    $longueur = strlen(champ('mot'));
    if ($longueur < 10 || $longueur > 72) refuser(400, 'Le mot de passe doit avoir entre 10 et 72 caractères.');
    $empreinte = password_hash(champ('mot'), PASSWORD_BCRYPT, ['cost' => 12]);
    ecrire(dossier_prive() . 'acces.json', json_encode(['mot' => $empreinte]), 0600);
    return ouvrir_session($empreinte);
}

function ouvrir_session($connu)
{
    $ip = adresse_visiteur();
    modifier_json('essais.json', function ($essais) use ($ip) {
        return array_values(array_filter($essais, function ($e) use ($ip) { return $e[0] !== $ip; }));
    });
    $jeton = bin2hex(random_bytes(32));
    $duree = JOURS_OUVERTS * 86400;
    modifier_json('sessions.json', function ($sessions) use ($jeton, $duree, $connu) {
        $sessions = array_filter($sessions, function ($s) { return $s['fin'] > time(); });
        $sessions[hash('sha256', $jeton)] = ['fin' => time() + $duree, 'mot' => hash('sha256', $connu)];
        return $sessions;
    });
    poser_cookie($jeton, $duree);
    return ['ouvert' => true];
}

function sortir()
{
    modifier_json('sessions.json', function ($sessions) {
        unset($sessions[empreinte_session()]);
        return $sessions;
    });
    poser_cookie('', 0);
    return ['ouvert' => false];
}

// --- Publication ---

function corps_json($limite)
{
    static $corps = null;
    if ($corps === null) {
        $texte = (string) file_get_contents('php://input', false, null, 0, $limite + 1);
        if (strlen($texte) > $limite) refuser(413, 'Cette publication est trop longue.');
        $corps = json_decode($texte, true);
        if (!is_array($corps)) refuser(400, 'Demande incomplète. Réessaie.');
    }
    return $corps;
}

function en_attente($nom)
{
    return dossier_prive('envois') . '/' . hash('sha256', $nom);
}

// Les fichiers arrivent par tranches, et attendent hors du site jusqu'à la publication.
function recevoir()
{
    $nom = isset($_GET['nom']) ? $_GET['nom'] : '';
    $debut = isset($_GET['debut']) ? (int) $_GET['debut'] : -1;
    if (!is_string($nom) || !preg_match(FICHIER, $nom)) refuser(400, 'Je n’accepte que les MP3, les M4A et les photos.');
    if (file_exists(SITE . '/' . $nom)) refuser(409, 'Un fichier porte déjà ce nom. Réessaie.');

    $attente = en_attente($nom);
    clearstatcache();
    $recu = $debut === 0 || !file_exists($attente) ? 0 : filesize($attente);
    if ($debut !== $recu) return ['recu' => $recu]; // le navigateur repart du bon endroit
    $tranche = (string) file_get_contents('php://input', false, null, 0, POIDS_FICHIER + 1);
    if ($recu + strlen($tranche) > POIDS_FICHIER) refuser(413, 'Ce fichier est trop lourd.');
    if (file_put_contents($attente, $tranche, $debut === 0 ? 0 : FILE_APPEND) !== strlen($tranche)) refuser(507, 'Il n’y a plus de place sur l’hébergement.');
    return ['recu' => $recu + strlen($tranche)];
}

function est_un_media($chemin, $nom)
{
    $debut = (string) file_get_contents($chemin, false, null, 0, 12);
    switch (pathinfo($nom, PATHINFO_EXTENSION)) {
        case 'jpg': return strncmp($debut, "\xFF\xD8\xFF", 3) === 0;
        case 'm4a': return substr($debut, 4, 4) === 'ftyp';
        case 'mp3': return strncmp($debut, 'ID3', 3) === 0 || (strlen($debut) > 1 && $debut[0] === "\xFF" && (ord($debut[1]) & 0xE0) === 0xE0);
    }
    return false;
}

// Facebook ne lit pas le JavaScript du site : cette petite page lui donne le titre, le résumé et l'image,
// puis renvoie le visiteur au bon endroit.
function page_partage($p)
{
    foreach (['id', 'titre', 'resume', 'image', 'suite'] as $cle) {
        if (!isset($p[$cle]) || !is_string($p[$cle])) refuser(400, 'Demande incomplète. Réessaie.');
    }
    if (!preg_match(NOM, $p['id']) || strncmp($p['suite'], '../#', 4) || !preg_match(NOM, substr($p['suite'], 4)) || strncmp($p['image'], 'https://', 8)) refuser(400, 'Demande incomplète. Réessaie.');
    $h = array_map(function ($texte) { return htmlspecialchars($texte, ENT_QUOTES, 'UTF-8'); }, $p);
    $page = <<<HTML
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>{$h['titre']} – Rémy en acoustique</title>
<meta property="og:type" content="article">
<meta property="og:site_name" content="Rémy en acoustique">
<meta property="og:title" content="{$h['titre']}">
<meta property="og:description" content="{$h['resume']}">
<meta property="og:image" content="{$h['image']}">
<meta property="og:url" content="https://remyacoustique.fr/partage/{$h['id']}.html">
<script>location.replace("{$h['suite']}");</script>
</head>
<body><a href="{$h['suite']}">{$h['titre']}</a></body>
</html>

HTML;
    return ['id' => $p['id'], 'page' => $page];
}

function enregistrer()
{
    $corps = corps_json(POIDS_CONTENU);
    $lire = function ($cle) use ($corps) { return isset($corps[$cle]) ? $corps[$cle] : null; };

    $texte = $lire('contenu');
    $contenu = is_string($texte) ? json_decode($texte, true) : null;
    foreach (RUBRIQUES as $rubrique) {
        if (!isset($contenu[$rubrique]) || !is_array($contenu[$rubrique])) refuser(400, 'Demande incomplète. Réessaie.');
    }
    $depots = $lire('depots') ?: [];
    foreach ($depots as $nom) {
        if (!is_string($nom) || !preg_match(FICHIER, $nom) || !is_file(en_attente($nom))) refuser(400, 'Un fichier n’est pas arrivé en entier. Réessaie.');
        if (!est_un_media(en_attente($nom), $nom)) refuser(400, 'Ce fichier n’est pas un vrai morceau ou une vraie photo.');
    }
    $partage = $lire('partage');
    if ($partage) $partage = page_partage($partage);
    foreach (['retirer', 'retablir'] as $cle) {
        $nom = $lire($cle);
        if ($nom && (!is_string($nom) || !preg_match(FICHIER, $nom))) refuser(400, 'Demande incomplète. Réessaie.');
    }

    $verrou = fopen(dossier_prive() . 'verrou', 'c');
    if (!$verrou || !flock($verrou, LOCK_EX)) refuser(500, 'Le dossier privé du site n’est pas accessible.');
    $page = SITE . '/contenu.json';
    if ($lire('version') !== hash_file('sha256', $page)) refuser(409, 'Le contenu vient d’être modifié ailleurs. Réessaie.');

    foreach ($depots as $nom) {
        chmod(en_attente($nom), 0644);
        deplacer(en_attente($nom), SITE . '/' . $nom);
    }
    $corbeille = dossier_prive('corbeille');
    if ($lire('retablir') && is_file($corbeille . '/' . basename($lire('retablir')))) deplacer($corbeille . '/' . basename($lire('retablir')), SITE . '/' . $lire('retablir'));
    if ($partage) ecrire(SITE . '/partage/' . $partage['id'] . '.html', $partage['page'], 0644);
    copy($page, dossier_prive('versions') . '/' . date('Y-m-d-His') . '-' . substr($lire('version'), 0, 8) . '.json');
    ecrire($page, $texte, 0644);
    if ($lire('retirer') && is_file(SITE . '/' . $lire('retirer'))) {
        touch(SITE . '/' . $lire('retirer')); // la corbeille compte ses 30 jours à partir de maintenant
        deplacer(SITE . '/' . $lire('retirer'), $corbeille . '/' . basename($lire('retirer')));
    }
    ranger();
    return ['version' => hash('sha256', $texte)];
}

// Garde 30 jours les fichiers retirés, un jour les envois abandonnés, et les 200 dernières versions du contenu.
function ranger()
{
    foreach (['corbeille' => 30, 'envois' => 1] as $nom => $jours) {
        foreach (glob(dossier_prive($nom) . '/*') as $fichier) {
            if (filemtime($fichier) < time() - $jours * 86400) @unlink($fichier);
        }
    }
    foreach (array_slice(array_reverse(glob(dossier_prive('versions') . '/*.json')), 200) as $vieille) @unlink($vieille);
}

// --- Aiguillage ---

try {
    $geste = isset($_GET['geste']) ? $_GET['geste'] : '';
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        if ($geste !== 'etat') refuser(404, 'Rien ici.');
        preparer();
        $choisi = mot_enregistre() !== null;
        repondre(['ouvert' => est_ouvert(), 'choisi' => $choisi, 'pret' => $choisi && is_writable(PRIVE) && is_writable(SITE)]);
    }

    // Une autre page web ne peut pas agir à la place de Rémy : ni cet en-tête, ni cette origine, ni le cookie.
    $origine = isset($_SERVER['HTTP_ORIGIN']) ? $_SERVER['HTTP_ORIGIN'] : '';
    if (!isset($_SERVER['HTTP_X_PUBLIER']) || $origine !== 'https://' . $_SERVER['HTTP_HOST']) refuser(403, 'Demande refusée.');

    if ($geste === 'entrer') repondre(entrer());
    if ($geste === 'choisir') repondre(choisir());
    if (!est_ouvert()) refuser(401, 'La zone s’est refermée. Recharge la page et redonne ton mot de passe : ton texte est gardé.');
    if ($geste === 'sortir') repondre(sortir());
    if ($geste === 'recevoir') repondre(recevoir());
    if ($geste === 'enregistrer') repondre(enregistrer());
    refuser(404, 'Rien ici.');
} catch (Refus $refus) {
    repondre(['souci' => $refus->getMessage()], $refus->getCode());
} catch (Throwable $erreur) {
    error_log('publier.php : ' . $erreur->getMessage());
    repondre(['souci' => 'L’hébergement a eu un problème. Réessaie dans un instant.'], 500);
}
