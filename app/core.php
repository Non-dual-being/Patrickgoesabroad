<?php
declare(strict_types=1);

require_once __DIR__.'/audio.php';
require_once __DIR__.'/boards.php';
require_once __DIR__.'/photos.php';
const ROOT = __DIR__.'/..';
define('DATA', getenv('PH_DATA') ?: ROOT.'/runtime');
define('FAMILY', getenv('PH_FAMILY') ?: ROOT.'/private');
if (!is_file(FAMILY.'/familie.php')) {
    http_response_code(503);
    exit('Het reisboek wordt klaargezet.');
}
define('PEOPLE',require FAMILY.'/familie.php');
const SCOPE = ['fr','hr','family'];
const LOCAL_HOST = '127.0.0.42:8086';
function db(): PDO {
    static $db;
    if ($db) return $db;
    if (!is_dir(DATA)) mkdir(DATA,0700,true);
    $db = new PDO('sqlite:'.DATA.'/boek.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
    $db->exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;');
    $db->exec("CREATE TABLE IF NOT EXISTS member (id TEXT PRIMARY KEY, hash TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS entries(id INTEGER PRIMARY KEY AUTOINCREMENT, person TEXT NOT NULL, trip TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, place TEXT NOT NULL, lat REAL, lng REAL, parent TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
        CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY, entry INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE, mime TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS limited (key TEXT PRIMARY KEY, at INTEGER, hits INTEGER);
        CREATE TABLE IF NOT EXISTS boards (
            id INTEGER PRIMARY KEY AUTOINCREMENT, trip TEXT NOT NULL, person TEXT NOT NULL,
            title TEXT NOT NULL, parent INTEGER REFERENCES boards(id), beat TEXT NOT NULL,
            volume INTEGER NOT NULL, pads TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS board_mix (
            board INTEGER PRIMARY KEY REFERENCES boards(id) ON DELETE CASCADE,
            master INTEGER NOT NULL CHECK(master BETWEEN 0 AND 100),
            bass INTEGER NOT NULL CHECK(bass BETWEEN -12 AND 12),
            treble INTEGER NOT NULL CHECK(treble BETWEEN -12 AND 12)
        );
        CREATE TABLE IF NOT EXISTS board_live (
            board INTEGER PRIMARY KEY REFERENCES boards(id) ON DELETE CASCADE,
            tempo INTEGER NOT NULL CHECK(tempo=0 OR tempo BETWEEN 60 AND 190),
            quantize INTEGER NOT NULL CHECK(quantize IN (0,1)),
            filter INTEGER NOT NULL CHECK(filter BETWEEN -100 AND 100)
        );
        CREATE TABLE IF NOT EXISTS board_clips (
            id TEXT PRIMARY KEY, trip TEXT NOT NULL, mime TEXT NOT NULL, sha256 TEXT NOT NULL,
            UNIQUE(trip,sha256)
        );
        CREATE TABLE IF NOT EXISTS photo_edits (
            photo TEXT PRIMARY KEY, version INTEGER NOT NULL,
            albums TEXT, track INTEGER REFERENCES entries(id) ON DELETE SET NULL, location TEXT
        );
        CREATE TABLE IF NOT EXISTS album_audio (
            track INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
            album TEXT NOT NULL, person TEXT NOT NULL,
            PRIMARY KEY(track, album)
        );");
    if((int)$db->query('PRAGMA user_version')->fetchColumn()<1){
        $db->exec('BEGIN IMMEDIATE');
        if((int)$db->query('PRAGMA user_version')->fetchColumn()<1){
            $db->exec("ALTER TABLE entries ADD COLUMN genre TEXT NOT NULL DEFAULT '';
              ALTER TABLE entries ADD COLUMN duration REAL;
              ALTER TABLE entries ADD COLUMN album TEXT NOT NULL DEFAULT '';
              ALTER TABLE entries ADD COLUMN scenes TEXT NOT NULL DEFAULT '[]';
              ALTER TABLE entries ADD COLUMN refs TEXT NOT NULL DEFAULT '[]';
              ALTER TABLE media ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
              CREATE INDEX entries_trip ON entries(trip,kind);
              CREATE INDEX media_entry ON media(entry,position);
              PRAGMA user_version=1;");
        }
        $db->exec('COMMIT');
    }
    return $db;
}
function query(string $sql, array $params=[]): PDOStatement {
    $q=db()->prepare($sql);
    $q->execute($params);
    return $q;
}
function localTest(): bool {
    return PHP_SAPI==='apache2handler' && getenv('PATRICK_WAMP') === '1' &&
        ($_SERVER['HTTP_HOST']??'')===LOCAL_HOST && str_starts_with($_SERVER['REMOTE_ADDR']??'','127.');
}
function respond(array $object,int $status=200): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($object,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
    exit;
}
function fail(string $text,int $status=422): never {respond(['error'=>$text],$status);}
function field(string $key,int $max=100): string {
    $s=$_POST[$key]??'';
    if (!is_string($s) || !mb_check_encoding($s) || mb_strlen($s)>$max) fail('Kijk de lengte van je invoer even na.');
    return trim($s);
}
function listAll():array {
    $rows=query('SELECT * FROM entries ORDER BY id DESC')->fetchAll();
    $files=[];
    foreach(query('SELECT * FROM media ORDER BY position,rowid') as $m) $files[$m['entry']][]=$m;
    $links=[];
    foreach(query('SELECT track,album,person FROM album_audio ORDER BY rowid') as $link)
        $links[$link['track']][]=['album'=>$link['album'],'person'=>$link['person']];
    foreach($rows as &$row){
        $row['files']=$files[$row['id']]??[];
        if($row['kind']==='audio')$row['links']=$links[$row['id']]??[];
        foreach(['refs','scenes'] as $key)$row[$key]=json_decode($row[$key],true);
    }
    return $rows;
}
function serve(string $path,string $mime):never {
    if(!is_file($path)){http_response_code(404);exit;}
    header('Content-Type: '.$mime);
    header('Cache-Control: private, max-age=0, must-revalidate');
    $length=filesize($path);
    $from=0;$to=$length-1;
    header('Accept-Ranges: bytes');
    if(isset($_SERVER['HTTP_RANGE']) && preg_match('/^bytes=(\d+)-(\d*)$/D',$_SERVER['HTTP_RANGE'],$m)){
        $from=(int)$m[1]; if($m[2]!=='')$to=min((int)$m[2],$to);
        if($to<$from){http_response_code(416);exit;}
        http_response_code(206);
        header("Content-Range: bytes $from-$to/$length");
    }
    header('Content-Length: '.($to-$from+1));
    $f=fopen($path,'rb');fseek($f,$from);
    while(!feof($f) && ftell($f)<=$to) echo fread($f,min(65536,$to-ftell($f)+1));
    fclose($f);exit;
}
function filesFor(string $kind):array {
    $files=$_FILES['media']??null;
    $result=[];$sum=0;
    if(isset($files['tmp_name'])&&is_array($files['tmp_name'])){
        foreach($files['tmp_name'] as $k=>$path){
            if($files['error'][$k]===UPLOAD_ERR_NO_FILE)continue;
            if($files['error'][$k]!==UPLOAD_ERR_OK||!is_uploaded_file($path)||filesize($path)>16*1024*1024)fail('Een bestand is te groot of kwam niet helemaal aan.');
            $sum+=filesize($path);
            if(count($result)>=8||$sum>48*1024*1024)fail('Maximaal 8 bestanden, samen tot 48 MB.');
            $mime=(new finfo(FILEINFO_MIME_TYPE))->file($path);
            if($kind==='audio'){
                $mime=['audio/mpeg'=>'audio/mpeg','audio/x-wav'=>'audio/wav','audio/wav'=>'audio/wav','audio/ogg'=>'audio/ogg','application/ogg'=>'audio/ogg','video/webm'=>'audio/webm','audio/webm'=>'audio/webm','audio/mp4'=>'audio/mp4','audio/x-m4a'=>'audio/mp4','video/mp4'=>'audio/mp4','audio/aac'=>'audio/aac','audio/x-hx-aac-adts'=>'audio/aac','audio/x-aac'=>'audio/aac'][$mime]??null;
                if(!$mime||count($result)>0)fail('Kies één MP3, M4A, WAV, OGG of WebM.');
            }else{
                $size=@getimagesize($path);
                if(!$size||!in_array($mime,['image/png','image/jpeg','image/webp'],true)||$size['mime']!==$mime||$size[0]*$size[1]>50000000)fail('Gebruik een JPG, PNG of WebP tot 50 megapixels.');
            }
            $result[]=['path'=>$path,'id'=>bin2hex(random_bytes(16)),'mime'=>$mime];
        }
    }
    if(!$result&&in_array($kind,['photo','audio']))fail('Kies eerst een bestand.');
    return $result;
}
function photoInProject(string $id,string $trip):bool{
    if(preg_match('/^(?:[1-9]|1[0-9]|20)$/D',$id))return $trip===('16'===$id?'family':'fr');
    return (bool)query("SELECT 1 FROM media m JOIN entries e ON m.entry=e.id WHERE m.id=? AND e.trip=? AND m.mime LIKE 'image/%'",[$id,$trip])->fetchColumn();
}
function asList(string $key,int $max):array {
    $raw=field($key,80000);
    $v=json_decode($raw===''?'[]':$raw,true,5);
    if(!is_array($v)||!array_is_list($v)||count($v)>$max)fail('Controleer de inhoud van je album.');
    return $v;
}
// Ingebouwde albums hebben een vaste sleutel. Een eigen album heeft zijn rij-ID.
function validAlbum(string $trip,string $album,bool $forSound=false):bool {
    if($forSound && $album==='fotoboek')return true;
    if($trip==='fr' && in_array($album,['geel-beeld','oker','dorp','proost'],true))return true;
    return (bool)preg_match('/^[1-9][0-9]*$/D',$album) &&
        (bool)query("SELECT 1 FROM entries WHERE kind='album' AND id=? AND trip=?",[$album,$trip])->fetchColumn();
}
function linkSound(string $person,string $trip,string $album,string $track,bool $detach=false):void {
    if(!validAlbum($trip,$album,true))fail('Kies een album uit deze reis.');
    $owner=query("SELECT person FROM entries WHERE id=? AND kind='audio' AND trip=?",[$track,$trip])->fetchColumn();
    if(!$owner)fail('Kies een geluid uit dezelfde reis als het album.');
    if(!$detach){
        query('INSERT INTO album_audio(track,album,person) VALUES(?,?,?) ON CONFLICT(track,album) DO NOTHING',[$track,$album,$person]);
        return;
    }
    $linkedBy=query('SELECT person FROM album_audio WHERE track=? AND album=?',[$track,$album])->fetchColumn();
    $albumOwner=query("SELECT person FROM entries WHERE kind='album' AND id=? AND trip=?",[$album,$trip])->fetchColumn();
    if(!in_array($person,[$linkedBy,$owner,$albumOwner],true))fail('Vraag de maker om dit geluid los te koppelen.',403);
    query('DELETE FROM album_audio WHERE track=? AND album=?',[$track,$album]);
}
function changeSound(string $person,bool $detach):void {
    $trip=field('trip');$album=field('album');$track=field('track');
    db()->exec('BEGIN IMMEDIATE');
    linkSound($person,$trip,$album,$track,$detach);
    db()->exec('COMMIT');
}
function validTrip(string $trip):bool {
    return in_array($trip,SCOPE,true) ||
        (bool)query("SELECT 1 FROM entries WHERE kind='trip' AND ('reis-' || id)=?",[$trip])->fetchColumn();
}
function add(string $person):void{
    $trip=field('trip');$kind=field('kind');$parent=field('parent');
    $title=field('title',100);$body=field('body',6000);$place=field('place',120);
    if(!validTrip($trip))fail('Deze reis bestaat niet.');
    if(!in_array($kind,['story','photo','audio','trip','idea','reply','album'],true))fail('Kies een soort herinnering.');
    if($title===''||($body===''&&in_array($kind,['story','reply','idea'])))fail('Er ontbreekt nog tekst.');
    if($kind==='reply'){
        if(in_array($parent,['geel','auto'],true)){if($trip!=='fr') fail('Dit verhaal hoort bij een andere reis.');}
        elseif(!ctype_digit($parent)||!query("SELECT 1 FROM entries WHERE id=? AND trip=? AND kind IN ('story','idea')",[$parent,$trip])->fetchColumn())fail('Onbekend verhaal.');
    }else $parent='';
    $lat=field('lat');$lng=field('lng');
    if($lat===''&&$lng==='')$lat=$lng=null;
    elseif(!is_numeric($lat)||!is_numeric($lng)||abs((float)$lat)>90||abs((float)$lng)>180)fail('Ongeldige kaartlocatie.');
    if(in_array($kind,['trip','idea'],true)&&$lat===null)fail('Prik de bestemming op de kaart.');
    $files=filesFor($kind);
    if(($kind==='trip'&&count($files)>1)||($kind==='reply'&&$files))fail('Te veel bestanden.');
    $genre='';$duration=null;
    if($kind==='audio'){
        $genre=field('genre');
        if(!in_array($genre,['Uitspraak','Blooper','Muziek','Sfeer','Patrick','Overig'],true))fail('Kies een genre.');
        $duration=audioDuration($files[0]['path'],$files[0]['mime']);
    }
    $album=in_array($kind,['story','photo'],true)?field('album'):'';
    $soundAlbum=$kind==='audio'?field('album'):'';
    $forPhotos=$kind==='audio'?asList('forPhotos',80):[];
    $track=$kind==='album'?field('track'):'';
    $refs=$kind==='album'?asList('refs',80):[];
    $scenes=$kind==='story'?asList('scenes',80):[];
    if($kind==='album'&&!$files&&!$refs)fail('Kies ten minste één foto voor je album.');
    $db=db();$db->exec('BEGIN IMMEDIATE');$moved=[];
    try{
        if($album!==''&&!validAlbum($trip,$album))fail('Kies een album uit deze reis.');
        foreach($refs as $ref)if(!is_string($ref)||!photoInProject($ref,$trip))fail('Een foto hoort niet bij deze reis.');
        $refs=array_values(array_unique($refs));
        $pages=[];
        foreach($scenes as $s){
            if(!is_array($s)||!is_string($s['pic']??null)||!is_string($s['body']??null)||!is_string($s['title']??null)||
              mb_strlen($s['title'])>100||mb_strlen($s['body'])>700||!photoInProject($s['pic'],$trip))fail('Controleer de foto’s van je verhaal.');
            $pages[]=['pic'=>$s['pic'],'title'=>trim($s['title']),'body'=>trim($s['body'])];
        }
        query('INSERT INTO entries(person,trip,kind,title,body,place,lat,lng,parent,genre,duration,album,scenes,refs) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
          [$person,$trip,$kind,$title,$body,$place,$lat,$lng,$parent,$genre,$duration,$album,json_encode($pages),json_encode($refs)]);
        $id=(int)$db->lastInsertId();
        $seen=[];
        foreach($forPhotos as $photo){
            if(!is_array($photo)||!is_string($photo['id']??null)||isset($seen[$photo['id']]))fail('Controleer de fotokeuze.');
            $seen[$photo['id']]=true;
            editPhoto($trip,['id'=>$photo['id'],'version'=>$photo['version']??null,'track'=>(string)$id]);
        }
        if($kind==='album')includeAlbumRefs($refs,(string)$id);
        if($soundAlbum!=='')linkSound($person,$trip,$soundAlbum,(string)$id);
        if($track!=='')linkSound($person,$trip,(string)$id,$track);
        if($kind==='trip')query('UPDATE entries SET trip=? WHERE id=?',['reis-'.$id,$id]);
        if(!is_dir(DATA.'/uploads'))mkdir(DATA.'/uploads',0700,true);
        foreach($files as $position=>$item){
            $dest=DATA.'/uploads/'.$item['id'];
            if(!move_uploaded_file($item['path'],$dest))throw new RuntimeException('Upload');
            $moved[]=$dest;
            query('INSERT INTO media(id,entry,mime,position) VALUES(?,?,?,?)',[$item['id'],$id,$item['mime'],$position]);
        }
        $db->exec('COMMIT');
    }catch(Throwable $e){
        $db->exec('ROLLBACK');foreach($moved as $f)unlink($f);throw $e;
    }
}
function removeEntry(string $person):void{
    $id=field('id');
    if(!preg_match('/^[1-9][0-9]*$/D',$id))fail('Onbekende bijdrage.');
    $db=db();$db->exec('BEGIN IMMEDIATE');
    $row=query('SELECT * FROM entries WHERE id=? AND person=?',[$id,$person])->fetch();
    if(!$row)fail('Alleen de maker kan dit weghalen.',403);
    if($row['kind']==='trip'&&query('SELECT 1 FROM boards WHERE trip=? LIMIT 1',[$row['trip']])->fetchColumn()){
        $db->exec('ROLLBACK');fail('Deze reis bevat nog een bewaard mengpaneel.');
    }
    if(query("SELECT 1 FROM entries WHERE parent=? OR (album=? AND kind<>'photo') OR (?='trip' AND trip=? AND id<>?)",[$id,$id,$row['kind'],$row['trip'],$id])->fetchColumn()){
        $db->exec('ROLLBACK');fail('Er zijn nog bijdragen aan gekoppeld.');
    }
    $files=query('SELECT id FROM media WHERE entry=?',[$id])->fetchAll();
    if($row['kind']==='album'){
        detachAlbum($id,$row['trip'],json_decode($row['refs'],true));
        if($files){
            // De bestanden houden hun id en eigenaar. Bij een herhaald verwijderverzoek
            // mag het oude album-id nooit naar de overgebleven fotobijdrage wijzen.
            query("INSERT INTO entries(person,trip,kind,title,body,place,lat,lng,parent,created)
                SELECT person,trip,'photo',title,'',place,lat,lng,'',created FROM entries WHERE id=?",[$id]);
            query('UPDATE media SET entry=? WHERE entry=?',[$db->lastInsertId(),$id]);
            $files=[];
        }
    }
    if($row['kind']==='audio')query('UPDATE photo_edits SET track=NULL,version=version+1 WHERE track=?',[$id]);
    else foreach($files as $f)forgetPhoto($f['id']);
    query('DELETE FROM entries WHERE id=? AND person=?',[$id,$person]);
    $db->exec('COMMIT');
    foreach($files as $f)if(is_file(DATA.'/uploads/'.$f['id']))unlink(DATA.'/uploads/'.$f['id']);
}
