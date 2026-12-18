<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli')exit;

// Elke opdracht is een apart verzoek, inclusief automatisch terugdraaien bij een fout.
$tmp=sys_get_temp_dir().'/ph-test-'.bin2hex(random_bytes(10));
if(!mkdir($tmp,0700))throw new RuntimeException('Geen testmap.');
$n=0;
function runPhotoTest(string $code,int $status=200):void {
    global $tmp,$n;
    $script='putenv('.var_export('PH_DATA='.$tmp,true).');putenv('.var_export('PH_FAMILY='.$tmp,true).');'.
        'require '.var_export(__DIR__.'/../app/core.php',true).';'.
        'register_shutdown_function(function(){echo "status=". (http_response_code()?:200);});'.
        'function check($ok){if(!$ok)throw new RuntimeException("Afwijkende fotogegevens");}'.
        'function edit(...$changes){$_POST=["trip"=>"fr","changes"=>json_encode($changes)];changePhotos("b");}'.
        'function photo($id){return ((array)photoState())[$id];}'.
        '$one=str_repeat("a",32);$two=str_repeat("b",32);$three=str_repeat("c",32);'.
        $code;
    $proc=proc_open([PHP_BINARY,'-r',$script],[1=>['pipe','w']],$pipes);
    $out=stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    if(proc_close($proc)!==0||!str_ends_with($out,'status='.$status))
        throw new RuntimeException("Fototest ".($n+1)." mislukt. ".$out);
    $n++;
}

try{
    file_put_contents($tmp.'/familie.php','<?php return ["a"=>"A","b"=>"B"];');
    runPhotoTest(<<<'PHP'
        foreach([['fr','album',''],['fr','photo','1'],['fr','audio',''],['hr','audio',''],['hr','album','']] as $values)
            query("INSERT INTO entries(trip,kind,album,person,title,body,place,parent) VALUES (?,?,?,'a','Titel','','','')",$values);
        foreach([[$one,1],[$two,2],[$three,2]] as $v)query("INSERT INTO media(id,entry,mime) VALUES (?,?,'image/jpeg')",$v);
        check(json_encode(photoState())==='{}');
        edit(['id'=>$one,'version'=>0,'albums'=>['oker'],'track'=>'3','location'=>['lat'=>52,'lng'=>6,'place'=>'Plek']],
            ['id'=>'11','version'=>0,'albums'=>[]]);
        check(photo($one)['track']==='3' && photo('11')['albums']===[]);
        PHP);
    runPhotoTest('edit(["id"=>$one,"version"=>1,"albums"=>[]],["id"=>"11","version"=>0,"albums"=>[]]);',409);
    runPhotoTest('check(photo($one)["albums"]===["oker"]); edit(["id"=>"16","version"=>0,"albums"=>[]]);',422);
    runPhotoTest('edit(["id"=>$two,"version"=>0,"track"=>"4"]);',422);
    runPhotoTest('edit(["id"=>$two,"version"=>0,"albums"=>["5"]]);',422);
    runPhotoTest('edit(["id"=>$two,"version"=>0,"location"=>["place"=>"X","lat"=>99,"lng"=>2]]);',422);
    runPhotoTest(<<<'PHP'
        $_POST=['trip'=>'fr','kind'=>'album','title'=>'Nieuw','refs'=>json_encode([$one,$two,'11'])];
        add('a');
        check(photo($one)['albums']===['oker','6'] && photo($two)['albums']===null && photo('11')['albums']===['6']);
        edit(['id'=>$two,'version'=>1,'albums'=>[],'location'=>null]);
        check(array_key_exists('location',photo($two)) && photo($two)['location']===null);
        edit(['id'=>$two,'version'=>2,'location'=>'inherit']);
        check(!array_key_exists('location',photo($two)));
        $_POST=['id'=>'3'];removeEntry('a');
        check(photo($one)['track']===null && photo($one)['version']===3 && photo($one)['location']['lat']===52);
        $_POST=['id'=>'1'];removeEntry('a');
        check(photoInProject($one,'fr') && photoInProject($three,'fr') && !validAlbum('fr','1'));
        check(!query('SELECT 1 FROM entries WHERE id=1')->fetchColumn());
        check((int)query("SELECT COUNT(*) FROM entries WHERE album='1'")->fetchColumn()===0);
        $_POST=['id'=>'2'];removeEntry('a');
        check(!photoInProject($two,'fr') && !in_array($two,json_decode(query('SELECT refs FROM entries WHERE id=6')->fetchColumn(),true),true));
        $_POST=['id'=>'6'];removeEntry('a');
        check(photo($one)['albums']===['oker'] && photo('11')['albums']===[]);
        PHP);
    runPhotoTest('$_POST=["id"=>"1"];removeEntry("a");',403);
    runPhotoTest('$_POST=["id"=>"7"];removeEntry("b");',403);
    echo "$n fototests geslaagd.\n";
}finally{
    foreach(['familie.php','boek.sqlite','boek.sqlite-journal'] as $name)
        if(is_file($tmp.'/'.$name))unlink($tmp.'/'.$name);
    if(is_dir($tmp.'/uploads'))rmdir($tmp.'/uploads');
    rmdir($tmp);
}
