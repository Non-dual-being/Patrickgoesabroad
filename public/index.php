<?php
declare(strict_types=1);
require __DIR__.'/../app/core.php';
umask(0077);
ini_set('display_errors','0');
header("Content-Security-Policy: default-src 'self'; img-src 'self' https://tile.openstreetmap.org data: blob:; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
header('Referrer-Policy: strict-origin-when-cross-origin');
header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow, noarchive');
header('Permissions-Policy: microphone=(self), geolocation=(), camera=()');
if(($_GET['do']??'')==='credits'&&in_array($_SERVER['REQUEST_METHOD'],['GET','HEAD'],true)){
    header('Content-Type: text/html; charset=utf-8');
    header('Referrer-Policy: no-referrer');
    readfile(__DIR__.'/samples.html');
    exit;
}
session_name('ph_session');
ini_set('session.gc_maxlifetime','86400');
ini_set('session.use_strict_mode','1');
// Een PHP-FPM-pool kan Secure en HttpOnly al onwijzigbaar aanzetten.
// Stel de overige opties afzonderlijk in zodat ook SameSite wordt toegepast.
$secure = !empty($_SERVER['HTTPS']) || (!localTest() && !str_starts_with($_SERVER['HTTP_HOST']??'','127.0.0.1:'));
ini_set('session.cookie_samesite','Strict');
ini_set('session.cookie_lifetime','0');
ini_set('session.cookie_path','/');
if(!ini_get('session.cookie_httponly'))ini_set('session.cookie_httponly','1');
if($secure && !ini_get('session.cookie_secure'))ini_set('session.cookie_secure','1');
session_start();
header('Cache-Control: no-store');
if(localTest())$_SESSION['person']??=array_key_last(PEOPLE);
$_SESSION['csrf']??=bin2hex(random_bytes(24));
$action=$_GET['do']??'';
$user=$_SESSION['person']??null;
$post=$_SERVER['REQUEST_METHOD']==='POST';
if(localTest()&&($_SERVER['HTTP_SEC_FETCH_SITE']??'')==='cross-site'&&($action!==''||$post))fail('Geen toegang',403);
if($post && (!is_string($_POST['csrf']??null)||!hash_equals($_SESSION['csrf'],$_POST['csrf'])))fail('Pagina verlopen of upload te groot. Vernieuw de pagina.',403);
set_exception_handler(function(Throwable $e){error_log((string)$e);fail('Opslaan of laden is niet gelukt. Probeer het nog eens.',500);});
if($action==='login'&&$post){
    $id=mb_strtolower(field('id'));$code=field('code',128);
    $key=hash('sha256',$_SERVER['REMOTE_ADDR']??'local');
    query('DELETE FROM limited WHERE at<?',[time()-300]);
    query('INSERT INTO limited(key,at,hits) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET hits=hits+1',[$key,time()]);
    if((int)query('SELECT hits FROM limited WHERE key=?',[$key])->fetchColumn()>15)fail('Probeer het over vijf minuten opnieuw.',429);
    $hash=query('SELECT hash FROM member WHERE id=?',[$id])->fetchColumn();
    if(!$hash||!password_verify($code,$hash))fail('Controleer je voornaam en toegangscode.',403);
    query('DELETE FROM limited WHERE key=?',[$key]);
    session_regenerate_id(true);$_SESSION=['person'=>$id];respond(['ok'=>true]);
}
if($action==='logout'&&$post){$_SESSION=[];session_destroy();setcookie('ph_session','',['expires'=>time()-3600,'path'=>'/','secure'=>$secure,'httponly'=>true,'samesite'=>'Strict']);respond(['ok'=>true]);}
if($action!==''&&!$user)fail('Log eerst in.',401);
if($action==='switch'&&$post&&localTest()&&isset(PEOPLE[field('id')]))$_SESSION['person']=$user=field('id');
$csrf=$_SESSION['csrf'];
session_write_close();
if($action==='journaal'){
    header('Content-Type: application/javascript; charset=utf-8');
    readfile(FAMILY.'/reisboek.js');
    echo "\n";
    readfile(ROOT.'/app/journaal.js');
    exit;
}
if($action==='cover')serve(FAMILY.'/bonnieux.png','image/png');
if($action==='sample'&&!$post){
    $id=$_GET['id']??'';
    if(!is_string($id)||!boardBuiltin('sample:'.$id))fail('Onbekend fragment',404);
    serve(__DIR__.'/assets/samples/'.$id.'.wav','audio/wav');
}
if($action==='media'){
    $id=$_GET['id']??'';
    if(!is_string($id))fail('Ongeldig bestand');
    if(ctype_digit($id)&&(int)$id>=1&&(int)$id<=20){
        $n=(int)$id;
        serve(FAMILY.'/album/'.$n.'.jpg','image/jpeg');
    }
    if(!preg_match('/^[a-f0-9]{32}$/D',$id))fail('Onbekend bestand',404);
    $type=query('SELECT mime FROM media WHERE id=? UNION ALL SELECT mime FROM board_clips WHERE id=?',[$id,$id])->fetchColumn();
    if(!$type)fail('Onbekend bestand',404);
    serve(DATA.'/uploads/'.$id,$type);
}
if($action!==''){
    if($post&&$action==='add')add($user);
    elseif($post&&$action==='board')$savedBoard=saveBoard($user);
    elseif($post&&$action==='photos')changePhotos($user);
    elseif($post&&$action==='geocode'){
        require ROOT.'/app/geocode.php';
        geocode(field('q',180));
    }
    elseif($post&&in_array($action,['linkSound','unlinkSound'],true))changeSound($user,$action==='unlinkSound');
    elseif($post&&$action==='remove')removeEntry($user);
    elseif($action!=='list'&& !($post&&$action==='switch'&&localTest()))fail('Onbekende actie.',404);
    db()->beginTransaction();
    $snapshot=['person'=>$user,'people'=>PEOPLE,'local'=>localTest(),'rows'=>listAll(),'photos'=>photoState(),'boards'=>boardState()];
    if(isset($savedBoard))$snapshot['savedBoard']=$savedBoard;
    db()->commit();
    respond($snapshot);
}
?><!DOCTYPE html>
<html lang="nl"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="csrf" content="<?=$csrf?>"><title>Patrick Holidays · Het familiealbum</title>
<meta name="theme-color" content="#fff8e9">
<link rel="icon" href="assets/patrick.svg"><link rel="stylesheet" href="assets/fonts.css">
<link rel="stylesheet" href="assets/leaflet.css"><link rel="stylesheet" href="site.css?v=3">
<link rel="stylesheet" href="welkom.css?v=3">
<?php if($user):?>
<link rel="stylesheet" href="atlas.css?v=6">
<link rel="stylesheet" href="radio.css?v=5">
<link rel="stylesheet" href="deck.css?v=3">
<link rel="stylesheet" href="samples.css?v=2">
<link rel="stylesheet" href="deck-trim.css?v=3">
<link rel="stylesheet" href="performance.css?v=1">
<?php endif;?>
<link rel="stylesheet" href="boeken.css?v=5">
<?php if($user):?><link rel="stylesheet" href="photos.css?v=6"><?php endif;?>
</head><body>
<?php if(!$user):?>
<main class="login"><form id="login" class="paper">
<img src="assets/zeester.svg" width="108" alt=""><h1 class="logo">Patrick Holidays</h1>
<p>Alleen voor Patricks. De rest mag aanbellen.</p>
<label>Voornaam<input name="id" autocomplete="username" required></label>
<label>Toegangscode<input type="password" name="code" autocomplete="current-password" required></label>
<button class="btn red">Inloggen</button><p role="alert"></p></form></main>
<?php else:?>
<header id="top"></header><main id="main"></main>
<footer><button class="logo" data-go="home"><img src="assets/patrick.svg" alt="">Patrick Holidays</button><p>Reisbureau voor mensen die elkaar toch al kennen.</p><button data-act="profile" id="footProfile"></button></footer>
<dialog id="pop"></dialog><div class="toast" role="status" hidden></div>
<script src="assets/leaflet.js" defer></script>
<script src="welkom.js?v=4" defer></script>
<script src="atlas.js?v=6" defer></script>
<script src="samplebank.js?v=1" defer></script>
<script src="drops.js?v=1" defer></script>
<script src="familysounds.js?v=1" defer></script>
<script src="samples.js?v=2" defer></script>
<script src="mixer.js?v=10" defer></script>
<script src="deck-audio.js?v=4" defer></script>
<script src="deck-clips.js?v=3" defer></script>
<script src="deck.js?v=4" defer></script>
<script src="radio.js?v=9" defer></script>
<script src="albums.js?v=5" defer></script>
<script src="photos.js?v=6" defer></script>
<?php endif;?><script src="<?=$user?'?do=journaal&amp;v=7':'site.js?v=2'?>" defer></script></body></html>
