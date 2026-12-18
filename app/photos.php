<?php
declare(strict_types=1);

// Zowel vaste foto's als losse bestanden in een upload hebben een eigen id.
// SQL NULL volgt de oorspronkelijke indeling/plek. [] en JSON null maken los.
function photoState():object {
    $result=[];
    foreach(query('SELECT * FROM photo_edits') as $row){
        $item=[
            'version'=>(int)$row['version'],
            'albums'=>$row['albums']===null?null:json_decode($row['albums'],true),
            'track'=>$row['track']===null?null:(string)$row['track'],
        ];
        if($row['location']!==null)$item['location']=json_decode($row['location'],true);
        $result[$row['photo']]=$item;
    }
    return (object)$result;
}

function photoLocation(mixed $value):?string {
    if($value==='inherit')return null;
    if($value===null)return 'null';
    if(!is_array($value)||!is_string($value['place']??null)||mb_strlen($value['place'])>180)
        fail('Controleer de naam van deze plek.');
    $place=['place'=>trim($value['place'])];
    foreach(['lat'=>90,'lng'=>180] as $key=>$bound){
        $n=$value[$key]??null;
        if((!is_float($n)&&!is_int($n))||!is_finite($n)||abs($n)>$bound)fail('Kies een plek op de kaart.');
        $place[$key]=$n;
    }
    return json_encode($place,JSON_THROW_ON_ERROR);
}

// Altijd aanroepen binnen dezelfde schrijftransactie als het opslaan van de batch of opname.
function editPhoto(string $trip,array $change):void {
    $id=$change['id']??null;
    $version=$change['version']??null;
    if(!is_string($id)||!photoInProject($id,$trip))fail('Kies een foto uit deze reis.');
    if(!is_int($version)||$version<0||!array_intersect(['albums','location','track'],array_keys($change)))
        fail('Controleer je fotokeuze.');
    $row=query('SELECT * FROM photo_edits WHERE photo=?',[$id])->fetch()?:[];
    if((int)($row['version']??0)!==$version)
        fail('Iemand heeft een foto intussen gewijzigd. Vernieuw de pagina en kies opnieuw.',409);
    if(array_key_exists('albums',$change)){
        $albums=$change['albums'];
        if($albums!==null){
            if(!is_array($albums)||!array_is_list($albums))fail('Controleer je albumkeuze.');
            foreach($albums as $album){
                if(!is_string($album)||!validAlbum($trip,$album))fail('Kies een album uit deze reis.');
            }
            $albums=json_encode(array_values(array_unique($albums)),JSON_THROW_ON_ERROR);
        }
        $row['albums']=$albums;
    }
    if(array_key_exists('track',$change)){
        $track=$change['track'];
        if($track!==null && (!is_string($track)||!preg_match('/^[1-9][0-9]*$/D',$track)||
            !query("SELECT 1 FROM entries WHERE kind='audio' AND trip=? AND id=?",[$trip,$track])->fetchColumn()))
            fail('Kies een geluid uit dezelfde reis als de foto.');
        $row['track']=$track;
    }
    if(array_key_exists('location',$change))$row['location']=photoLocation($change['location']);
    query('INSERT INTO photo_edits(photo,version,albums,track,location) VALUES(?,?,?,?,?)
        ON CONFLICT(photo) DO UPDATE SET version=excluded.version,albums=excluded.albums,
        track=excluded.track,location=excluded.location',
        [$id,$version+1,$row['albums']??null,$row['track']??null,$row['location']??null]);
}

function changePhotos(string $person):void {
    if(!isset(PEOPLE[$person]))fail('Log eerst in.',401);
    $trip=field('trip');
    $changes=asList('changes',80);
    if(!$changes)fail('Kies minstens één foto.');
    $db=db();
    $db->exec('BEGIN IMMEDIATE');
    $seen=[];
    foreach($changes as $change){
        if(!is_array($change)||!is_string($change['id']??null)||isset($seen[$change['id']]))
            fail('Kies elke foto één keer.');
        $seen[$change['id']]=true;
        editPhoto($trip,$change);
    }
    $db->exec('COMMIT');
}

// Albumwijzigingen tellen ook mee voor de versie, zelfs bij geërfde koppelingen.
function includeAlbumRefs(array $refs,string $album):void {
    foreach($refs as $id){
        $value=query('SELECT albums FROM photo_edits WHERE photo=?',[$id])->fetchColumn();
        $albums=$value?json_encode([...json_decode($value,true),$album],JSON_THROW_ON_ERROR):null;
        query('INSERT INTO photo_edits(photo,version,albums) VALUES(?,1,?)
            ON CONFLICT(photo) DO UPDATE SET version=version+1,albums=excluded.albums',[$id,$albums]);
    }
}

function detachAlbum(string $id,string $trip,array $refs):void {
    $affected=array_fill_keys($refs,true);
    foreach(query("SELECT m.id FROM media m JOIN entries e ON e.id=m.entry
        WHERE e.trip=? AND (e.id=? OR (e.kind='photo' AND e.album=?))",[$trip,$id,$id]) as $file)
        $affected[$file['id']]=true;
    $edits=query('SELECT photo,albums FROM photo_edits WHERE albums IS NOT NULL')->fetchAll();
    foreach($edits as $edit){
        $albums=json_decode($edit['albums'],true);
        if(!in_array($id,$albums,true))continue;
        $remaining=array_values(array_diff($albums,[$id]));
        query('UPDATE photo_edits SET albums=? WHERE photo=?',[json_encode($remaining),$edit['photo']]);
        $affected[$edit['photo']]=true;
    }
    foreach($affected as $photo=>$_)
        query('INSERT INTO photo_edits(photo,version) VALUES(?,1) ON CONFLICT(photo)
            DO UPDATE SET version=version+1',[(string)$photo]);
    query("UPDATE entries SET album='' WHERE kind='photo' AND album=? AND trip=?",[$id,$trip]);
    query('DELETE FROM album_audio WHERE album=?',[$id]);
}

function forgetPhoto(string $photo):void {
    $albums=query('SELECT albums FROM photo_edits WHERE photo=?',[$photo])->fetchColumn();
    $refs=query("SELECT id,refs FROM entries WHERE kind='album' AND instr(refs,?)>0",[$photo])->fetchAll();
    if(($albums?json_decode($albums,true):$refs) || query('SELECT 1 FROM entries WHERE instr(scenes,?)>0',[$photo])->fetchColumn())
        fail('Een album of verhaal gebruikt deze foto nog. Maak de foto eerst los.');
    foreach($refs as $album){
        $remaining=array_values(array_diff(json_decode($album['refs'],true),[$photo]));
        query('UPDATE entries SET refs=? WHERE id=?',[json_encode($remaining),$album['id']]);
    }
    query('DELETE FROM photo_edits WHERE photo=?',[$photo]);
}
