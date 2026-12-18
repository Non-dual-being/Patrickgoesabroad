<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli')exit;

// Ieder verzoek draait in een eigen proces, net zoals op de webserver.
// De tijdelijke reis, accounts en opnames staan volledig los van het echte boek.
$tmp=sys_get_temp_dir().'/ph-board-'.bin2hex(random_bytes(10));
if(!mkdir($tmp,0700))throw new RuntimeException('Geen testmap.');
$n=0;
function boardTest(string $code,int $status=200):void {
    global $tmp,$n;
    $script='putenv('.var_export('PH_DATA='.$tmp,true).');putenv('.var_export('PH_FAMILY='.$tmp,true).');'.
        'require '.var_export(__DIR__.'/../app/core.php',true).';'.<<<'PHP'
        register_shutdown_function(function(){echo 'status='.(http_response_code()?:200);});
        function check($ok){if(!$ok)throw new RuntimeException('Afwijkende gegevens in mengpaneel');}
        function wav($samples){
            return 'RIFF'.pack('V',36+2*$samples).'WAVEfmt '.pack('VvvVVvv',16,1,1,32000,64000,2,16).
                'data'.pack('V',2*$samples).str_repeat("\x34\x12",$samples);
        }
        function save($person='a'){
            global $board;
            $_POST['board']=json_encode($board,JSON_THROW_ON_ERROR);
            return saveBoard($person);
        }
        $audio=str_repeat('a',32);$photo=str_repeat('b',32);
        $board=['beat'=>'disco','volume'=>60,'pads'=>array_fill(0,9,[
            'name'=>'Bubbels','source'=>'fx:bubbles','loop'=>true,'effect'=>'robot','volume'=>80
        ])];
        $_POST=['trip'=>'fr','title'=>'Eerste versie'];
        $liveDefaults=['tempo'=>0,'quantize'=>false,'filter'=>0];
        $flat=['master'=>85,'bass'=>0,'treble'=>0];
        PHP;
    $proc=proc_open([PHP_BINARY,'-r',$script.$code],[1=>['pipe','w']],$pipes);
    $out=stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    if(proc_close($proc)!==0||!str_ends_with($out,'status='.$status))
        throw new RuntimeException('Test mengpaneel '.($n+1).' mislukt. '.$out);
    $n++;
}

try{
    file_put_contents($tmp.'/familie.php','<?php return ["a"=>"A","b"=>"B"];');
    mkdir($tmp.'/uploads',0700);
    boardTest(<<<'PHP'
        foreach(['audio','photo','trip'] as $kind)
            query("INSERT INTO entries(trip,person,kind,title,body,place,parent) VALUES ('fr','a',?,'Titel','','','')",[$kind]);
        query("UPDATE entries SET trip='reis-3' WHERE id=3");
        query("INSERT INTO media(id,entry,mime) VALUES (?,1,'audio/wav'),(?,2,'image/jpeg')",[$audio,$photo]);
        file_put_contents(DATA.'/uploads/'.$audio,wav(3200));
        check(validBoardWav(DATA.'/uploads/'.$audio));
        check(boardState()===[]);
        PHP);
    boardTest('save("onbekend");',401);
    boardTest('$_POST["trip"]="onbekend";save();',422);
    boardTest('$_POST["title"]="  ";save();',422);
    boardTest('array_pop($board["pads"]);save();',422);
    boardTest('$board["pads"][8]["source"]="fx:anders";save();',422);
    foreach(['sample:00','sample:51','sample:1','sample:001','sample:9a','Sample:01','sample:01.wav',"sample:01\n"] as $source)
        boardTest('$board["pads"][0]["source"]='.var_export($source,true).';save();',422);
    foreach(['drop:00','drop:46','drop:1','drop:010','Drop:05',"drop:45\n"] as $source)
        boardTest('$board["pads"][3]["source"]='.var_export($source,true).';save();',422);
    boardTest('$board["pads"][8]["source"]="private:".$audio;save();',422);
    boardTest('$board["pads"][0]["source"]="private:01";save();',422);
    boardTest('$board["pads"][2]["loop"]="true";save();',422);
    boardTest('$board["pads"][7]["effect"]="anders";save();',422);
    boardTest('$board["pads"][3]["source"]="local:3";save();',422);
    boardTest('$board["pads"][5]["volume"]=101;save();',422);
    boardTest('$board["beat"]="anders";save();',422);
    boardTest('$board["mix"]=null;save();',422);
    boardTest('$board["mix"]=["master"=>85,"bass"=>0];save();',422);
    foreach([
        'master'=>[-1,101,'85',false],'bass'=>[-13,13,1.5],'treble'=>[-13,13,'0'],
        'tempo'=>[-1,59,191,110.5,'100',null],'quantize'=>[0,1,'true',null],
        'filter'=>[-101,101,0.5,'0',null]
    ] as $key=>$values){
        foreach($values as $bad){
            $mix=array_replace(['master'=>85,'bass'=>0,'treble'=>0],[$key=>$bad]);
            boardTest('$board["mix"]='.var_export($mix,true).';save();',422);
        }
    }
    boardTest('$_POST["trip"]="hr";$board["pads"][0]["source"]="radio:".$audio;save();',422);
    boardTest(<<<'PHP'
        $board['pads'][0]['source']='radio:'.$audio;
        $board['pads'][8]['source']='radio:'.$photo;
        save();
        PHP,422);
    boardTest(<<<'PHP'
        check(boardState()===[] && count(glob(DATA.'/uploads/*'))===1);
        check((int)query('SELECT count(*) FROM board_clips')->fetchColumn()===0);
        $board['pads'][0]['source']=$board['pads'][1]['source']='radio:'.$audio;
        $board['pads'][2]['source']='';
        check(save()===1);
        $first=boardState()[0];
        $source=$first['pads'][0]['source'];
        check(str_starts_with($source,'clip:') && $source===$first['pads'][1]['source']);
        check($first['parent']===null && $first['person']==='a' && $first['pads'][2]['source']==='');
        $_POST['title']='Mijn eigen versie';
        $_POST['parent']='1';
        $board['pads'][0]['source']=$source;
        $board['pads'][0]['name']='Nieuwe naam';
        $board['pads'][1]['effect']='echo';
        $board['beat']='party';
        check(save('b')===2);
        [$second,$original]=boardState();
        check($original===$first && $second['parent']===1 && $second['person']==='b' && $second['beat']==='party');
        check($second['pads'][1]['source']===$source && $second['pads'][1]['effect']==='echo');
        check((int)query('SELECT count(*) FROM board_clips')->fetchColumn()===1);
        PHP);
    boardTest('$_POST["trip"]="hr";$_POST["parent"]="1";save();',422);
    boardTest('$_POST["trip"]="hr";$board["pads"][0]["source"]=boardState()[0]["pads"][0]["source"];save();',422);
    boardTest(<<<'PHP'
        $versions=boardState();
        $_POST['id']='1';
        removeEntry('a');
        $source=$versions[0]['pads'][0]['source'];
        check(!is_file(DATA.'/uploads/'.$audio));
        check(file_get_contents(DATA.'/uploads/'.substr($source,5))===wav(3200));
        check($versions===boardState());
        $board['pads'][0]['source']=$source;
        $_POST['parent']='2';
        check(save('a')===3 && boardState()[0]['parent']===2);
        PHP);
    boardTest(<<<'PHP'
        $file=DATA.'/bad.wav';
        file_put_contents($file,wav(31*32000));check(!validBoardWav($file));
        file_put_contents($file,substr_replace(wav(2000),pack('V',44100),24,4));
        clearstatcache();check(!validBoardWav($file));
        file_put_contents($file,wav(30*32000));clearstatcache();check(validBoardWav($file));
        $_POST['trip']='reis-3';check(save('b')===4);
        $_POST['id']='3';removeEntry('a');
        PHP,422);
    boardTest('check(validTrip("reis-3") && count(boardState())===4);');
    // Simuleer een reisboek van vóór de toonregeling in de tijdelijke testdatabase.
    boardTest(<<<'PHP'
        check(boardState()[0]['mix']===$flat+$liveDefaults);
        db()->exec('DROP TABLE board_mix; DROP TABLE board_live');
        PHP);
    boardTest(<<<'PHP'
        $existing=boardState();
        check(count($existing)===4 && $existing[0]['mix']===$flat+$liveDefaults);
        check(!isset($existing[0]['master']) && !isset($existing[0]['bass']) && !isset($existing[0]['treble']));
        $_POST['parent']='1';
        foreach(['hiphop','house','reggae','techno','dnb','reggaeton','none'] as $i=>$genre){
            $board['beat']=$genre;
            $board['mix']=$i%2?['master'=>100,'bass'=>-12,'treble'=>12]:['master'=>0,'bass'=>12,'treble'=>-12];
            $id=save('b');
            $versions=boardState();
            $new=array_shift($versions);
            check($new['id']===$id && $new['mix']===$board['mix']+$liveDefaults && $new['beat']===$genre);
            check($new['parent']===(int)$_POST['parent'] && $versions===$existing);
            $_POST['parent']=(string)$id;
            array_unshift($existing,$new);
        }
        // Vorige versie met toonregeling, nog zonder tempo en filter.
        db()->exec('DROP TABLE board_live');
        PHP);
    boardTest(<<<'PHP'
        $versions=boardState();
        check($versions[0]['mix']===['master'=>0,'bass'=>12,'treble'=>-12]+$liveDefaults);
        db()->exec("CREATE TEMP TRIGGER fail_mix BEFORE INSERT ON board_mix
            BEGIN SELECT RAISE(ABORT,'testfout'); END");
        try{save();check(false);}catch(PDOException $e){check(str_contains($e->getMessage(),'testfout'));}
        check(boardState()===$versions);
        PHP);
    boardTest(<<<'PHP'
        $files=glob(DATA.'/uploads/*');
        $clips=query('SELECT count(*) FROM board_clips')->fetchColumn();
        $existing=boardState();
        $_POST['parent']='1';
        foreach(['billie','barbra','baby','uptown','seven','rockyou','shape','despacito','lights'] as $i=>$beat){
            $board['beat']=$beat;
            for($j=0;$j<9;$j++)$board['pads'][$j]['source']=sprintf('sample:%02d',1+($i*9+$j)%50);
            $id=save('b');
            $versions=boardState();
            $new=array_shift($versions);
            check($new['id']===$id && $new['beat']===$beat && $new['pads']===$board['pads']);
            check($new['parent']===(int)$_POST['parent'] && $versions===$existing);
            $_POST['parent']=(string)$id;
            array_unshift($existing,$new);
        }
        check(glob(DATA.'/uploads/*')===$files && query('SELECT count(*) FROM board_clips')->fetchColumn()===$clips);
        PHP);
    boardTest(<<<'PHP'
        $files=glob(DATA.'/uploads/*');
        $clips=query('SELECT count(*) FROM board_clips')->fetchColumn();
        $existing=boardState();
        $_POST['parent']='1';
        foreach(['everything','yeah','allido','thriller','partyrock','macarena','ymca','gangnam','cotton'] as $i=>$beat){
            $board['beat']=$beat;
            $board['mix']=$flat+match($i){
                0=>['tempo'=>98],
                1=>['quantize'=>true],
                2=>['filter'=>-56],
                default=>['tempo'=>$i%2?60:190,'quantize'=>$i%2===0,'filter'=>$i%2?-100:100]
            };
            for($j=0;$j<9;$j++)$board['pads'][$j]['source']=sprintf('drop:%02d',1+($i*9+$j)%45);
            $id=save('b');
            $versions=boardState();
            $new=array_shift($versions);
            check($new['id']===$id && $new['beat']===$beat && $new['pads']===$board['pads']);
            check($new['mix']===array_replace($flat+$liveDefaults,$board['mix']));
            check($new['parent']===(int)$_POST['parent'] && $versions===$existing);
            $_POST['parent']=(string)$id;
            array_unshift($existing,$new);
        }
        check(glob(DATA.'/uploads/*')===$files && query('SELECT count(*) FROM board_clips')->fetchColumn()===$clips);
        PHP);
    boardTest(<<<'PHP'
        $versions=boardState();
        check($versions[0]['mix']===$flat+['tempo'=>190,'quantize'=>true,'filter'=>100]);
        check(!isset($versions[0]['tempo'],$versions[0]['quantize'],$versions[0]['filter']));
        $count=query('SELECT count(*) FROM board_mix')->fetchColumn();
        db()->exec("CREATE TEMP TRIGGER fail_live BEFORE INSERT ON board_live
            BEGIN SELECT RAISE(ABORT,'testfout'); END");
        try{save();check(false);}catch(PDOException $e){check(str_contains($e->getMessage(),'testfout'));}
        check(boardState()===$versions && query('SELECT count(*) FROM board_mix')->fetchColumn()===$count);
        PHP);
    // Een andere maker kan hetzelfde fragment hergebruiken in een los bord en een eigen remix.
    boardTest(<<<'PHP'
        $before=boardState();
        $original=array_column($before,null,'id')[1];
        $source=$original['pads'][0]['source'];
        check($original['trip']==='fr' && $original['person']==='a' && str_starts_with($source,'clip:'));
        $files=glob(DATA.'/uploads/*');
        $clips=query('SELECT count(*) FROM board_clips')->fetchColumn();
        $board['pads'][5]['source']=$source;
        $board['pads'][5]['effect']='phone';
        $_POST['title']='Los bord';
        $other=save('b');
        $_POST['parent']=(string)$other;
        $_POST['title']='Eigen remix';
        $board['pads'][8]['source']=$source;
        $remix=save('b');
        $after=boardState();
        [$second,$first]=$after;
        check($first['id']===$other && $first['parent']===null && $first['person']==='b');
        check($first['pads'][5]['source']===$source && $first['pads'][5]['effect']==='phone');
        check($second['id']===$remix && $second['parent']===$other && $second['pads'][8]['source']===$source);
        check(array_slice($after,2)===$before && glob(DATA.'/uploads/*')===$files);
        check(query('SELECT count(*) FROM board_clips')->fetchColumn()===$clips);
        PHP);
    echo "$n mengpaneeltests geslaagd.\n";
}finally{
    foreach(glob($tmp.'/uploads/*') as $path)unlink($path);
    if(is_dir($tmp.'/uploads'))rmdir($tmp.'/uploads');
    foreach(['familie.php','boek.sqlite','boek.sqlite-journal','bad.wav'] as $name)
        if(is_file($tmp.'/'.$name))unlink($tmp.'/'.$name);
    rmdir($tmp);
}
