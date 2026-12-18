<?php
declare(strict_types=1);

const BOARD_BEATS=[
    'none','disco','chill','party','hiphop','house','reggae','techno','dnb','reggaeton',
    'billie','barbra','baby','uptown','seven','rockyou','shape','despacito','lights',
    'everything','yeah','allido','thriller','partyrock','macarena','ymca','gangnam','cotton'
];
const BOARD_MIX_DEFAULT=['master'=>85,'bass'=>0,'treble'=>0,'tempo'=>0,'quantize'=>false,'filter'=>0];

function boardState():array {
    // Oudere versies hebben geen menginstellingen en klinken met de neutrale stand als voorheen.
    $rows=query('SELECT b.*,m.master,m.bass,m.treble,l.tempo,l.quantize,l.filter FROM boards b
        LEFT JOIN board_mix m ON m.board=b.id
        LEFT JOIN board_live l ON l.board=b.id ORDER BY b.id DESC')->fetchAll();
    foreach($rows as &$row){
        $row['pads']=json_decode($row['pads'],true,5,JSON_THROW_ON_ERROR);
        foreach(BOARD_MIX_DEFAULT as $key=>$default){
            $row['mix'][$key]=$row[$key]??$default;
            unset($row[$key]);
        }
        $row['mix']['quantize']=(bool)$row['mix']['quantize'];
    }
    return $rows;
}

function boardVolume(mixed $value):bool {
    return is_int($value)&&$value>=0&&$value<=100;
}

// Ingebouwde geluiden hebben een vaste sleutel en gebruiken geen upload.
function boardBuiltin(string $source):bool {
    return preg_match('/^fx:(?:toot|horn|boing|clap|kick|hat|whistle|bubbles|siren)$/D',$source)===1
        ||preg_match('/^sample:(?:0[1-9]|[1-4][0-9]|50)$/D',$source)===1
        ||preg_match('/^drop:(?:0[1-9]|[1-3][0-9]|4[0-5])$/D',$source)===1;
}

// Lokale tegelopnames worden door de studio zelf als mono PCM16 op 32 kHz gemaakt.
// Controleer ook het aantal echte samples, ongeacht MIME-type of opgegeven duur.
function validBoardWav(string $path):bool {
    $size=filesize($path);
    if($size<46||$size>44+30.25*64000||$size%2!==0)return false;
    $header='RIFF'.pack('V',$size-8).'WAVEfmt '.pack('VvvVVvv',16,1,1,32000,64000,2,16).'data'.pack('V',$size-44);
    return file_get_contents($path,false,null,0,44)===$header;
}

function readBoard():array {
    $board=json_decode(field('board',16000),false,6);
    if(!in_array($board->beat??null,BOARD_BEATS,true)||
        !boardVolume($board->volume??null)||!is_array($board->pads??null)||count($board->pads)!==9)
        fail('Kies een beat en controleer de negen tegels.');
    $mix=property_exists($board,'mix')?$board->mix:(object)BOARD_MIX_DEFAULT;
    if(!is_object($mix)||!boardVolume($mix->master??null)||
        !is_int($mix->bass??null)||abs($mix->bass)>12||
        !is_int($mix->treble??null)||abs($mix->treble)>12)
        fail('Kies een hoofdvolume van 0 tot 100 en lage en hoge tonen tussen -12 en +12 dB.');
    $mix=(object)((array)$mix+BOARD_MIX_DEFAULT);
    if(!is_int($mix->tempo)||($mix->tempo!==0&&($mix->tempo<60||$mix->tempo>190)))
        fail('Kies het originele tempo of een tempo van 60 tot 190 bpm.');
    if(!is_bool($mix->quantize)||!is_int($mix->filter)||abs($mix->filter)>100)
        fail('Controleer de maatinstelling en kies een filterwaarde tussen -100 en +100.');
    $pads=[];$uploads=[];
    foreach($board->pads as $i=>$pad){
        if(!is_string($pad->name??null)||mb_strlen($pad->name)>40||preg_match('/[\x00-\x1f\x7f]/',$pad->name)||
            !is_string($pad->source??null)||!is_bool($pad->loop??null)||!boardVolume($pad->volume??null)||
            !in_array($pad->effect??null,['none','echo','phone','robot','chipmunk','giant','reverse'],true))
            fail('Controleer de instellingen van tegel '.($i+1).'.');
        $source=$pad->source;
        if($source==='local:'.$i){
            $path=$_FILES['clips']['tmp_name'][$i]??null;
            if(($_FILES['clips']['error'][$i]??null)!==UPLOAD_ERR_OK||!is_string($path)||!is_uploaded_file($path)||
                !validBoardWav($path))fail('Controleer de opname van tegel '.($i+1).'. Kies maximaal 30 seconden.');
            $uploads[$source]=$path;
        }elseif($source!==''&&!boardBuiltin($source)&&!preg_match('/^(?:clip|radio):[a-f0-9]{32}$/D',$source)){
            fail('Kies een geldig geluid voor tegel '.($i+1).'.');
        }
        $pads[]=['name'=>trim($pad->name),'source'=>$source,'loop'=>$pad->loop,'effect'=>$pad->effect,'volume'=>$pad->volume];
    }
    $files=$_FILES['clips']['tmp_name']??[];
    if(!is_array($files)||count($files)!==count($uploads))fail('Controleer de bestanden bij de tegels.');
    return [$board->beat,$board->volume,$pads,$uploads,$mix];
}

// Radio-opnames krijgen bij de eerste koppeling een eigen exemplaar. Het origineel
// op de radio kan daarna weg. Volgende versies delen dezelfde clip binnen de reis.
function snapshotClip(string $source,string $trip,array $uploads,array &$created):string {
    [$kind,$id]=explode(':',$source,2);
    $missing='Dit geluid is niet meer beschikbaar in deze reis. Kies een ander geluid.';
    if($kind==='clip'){
        if(!query('SELECT 1 FROM board_clips WHERE id=? AND trip=?',[$id,$trip])->fetchColumn()||
            !is_file(DATA.'/uploads/'.$id))throw new InvalidArgumentException($missing);
        return $source;
    }
    if($kind==='radio'){
        $mime=query("SELECT m.mime FROM media m JOIN entries e ON e.id=m.entry
            WHERE m.id=? AND e.kind='audio' AND e.trip=? AND m.mime LIKE 'audio/%'",[$id,$trip])->fetchColumn();
        $path=DATA.'/uploads/'.$id;
        if(!$mime||!is_file($path))throw new InvalidArgumentException($missing);
    }else{
        $mime='audio/wav';
        $path=$uploads[$source];
    }
    $hash=hash_file('sha256',$path);
    if(!$hash)throw new RuntimeException('Geluid lezen mislukt.');
    $old=query('SELECT id FROM board_clips WHERE trip=? AND sha256=?',[$trip,$hash])->fetchColumn();
    if($old&&is_file(DATA.'/uploads/'.$old))return 'clip:'.$old;
    $clip=$old?:bin2hex(random_bytes(16));
    $target=DATA.'/uploads/'.$clip;
    if(!is_dir(DATA.'/uploads'))mkdir(DATA.'/uploads',0700,true);
    if(file_exists($target))throw new RuntimeException('Bestand bestaat al.');
    $created[]=$target;
    if(!copy($path,$target)||hash_file('sha256',$target)!==$hash)throw new RuntimeException('Geluid kopiëren mislukt.');
    if(!$old)query('INSERT INTO board_clips(id,trip,mime,sha256) VALUES(?,?,?,?)',[$clip,$trip,$mime,$hash]);
    return 'clip:'.$clip;
}

function saveBoard(string $person):int {
    if(!isset(PEOPLE[$person]))fail('Log eerst in.',401);
    $trip=field('trip');$title=field('title',80);$parent=field('parent');
    if($title===''||preg_match('/[\x00-\x1f\x7f]/',$title))fail('Geef je mengpaneel een naam.');
    [$beat,$volume,$pads,$uploads,$mix]=readBoard();
    $created=[];$sounds=[];
    $db=db();
    $db->exec('BEGIN IMMEDIATE');
    try{
        if(!validTrip($trip))throw new InvalidArgumentException('Deze reis bestaat niet.');
        if($parent!==''&&(!preg_match('/^[1-9][0-9]*$/D',$parent)||
            !query('SELECT 1 FROM boards WHERE id=? AND trip=?',[$parent,$trip])->fetchColumn()))
            throw new InvalidArgumentException('Kies een mengpaneel uit deze reis.');
        foreach($pads as $i=>$pad){
            $source=$pad['source'];
            if($source===''||boardBuiltin($source))continue;
            $sounds[$source]??=snapshotClip($source,$trip,$uploads,$created);
            $pads[$i]['source']=$sounds[$source];
        }
        // Iedere opslag is een nieuwe momentopname, ook voor de oorspronkelijke maker.
        query('INSERT INTO boards(trip,person,title,parent,beat,volume,pads) VALUES(?,?,?,?,?,?,?)',
            [$trip,$person,$title,$parent===''?null:(int)$parent,$beat,$volume,json_encode($pads,JSON_THROW_ON_ERROR)]);
        $id=(int)$db->lastInsertId();
        query('INSERT INTO board_mix(board,master,bass,treble) VALUES(?,?,?,?)',
            [$id,$mix->master,$mix->bass,$mix->treble]);
        query('INSERT INTO board_live(board,tempo,quantize,filter) VALUES(?,?,?,?)',
            [$id,$mix->tempo,(int)$mix->quantize,$mix->filter]);
        $db->exec('COMMIT');
        return $id;
    }catch(Throwable $e){
        $db->exec('ROLLBACK');
        foreach($created as $path)if(is_file($path))unlink($path);
        if($e instanceof InvalidArgumentException)fail($e->getMessage());
        throw $e;
    }
}
