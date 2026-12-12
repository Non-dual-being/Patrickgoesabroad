<?php
declare(strict_types=1);

// Alleen een expliciete adresopdracht gaat naar Photon. De index van verhalen blijft lokaal.
function addressResults(array $features): array {
    $out=[];
    foreach ($features as $feature) {
        $p=$feature['properties']??[];
        $xy=$feature['geometry']['coordinates']??[];
        if (!is_array($p) || !is_numeric($xy[0]??null) || !is_numeric($xy[1]??null) ||
            abs((float)$xy[0])>180 || abs((float)$xy[1])>90) continue;
        $part=static fn(string $k):string=>is_string($p[$k]??null)?trim($p[$k]):'';
        $street=trim($part('street').' '.$part('housenumber'));
        $city=$part('city')?:($part('locality')?:$part('district'));
        $town=trim($part('postcode').' '.$city);
        $name=$part('name');
        if($name===$city && $city!=='')$name='';
        $components=array_filter([$name,$street,$town,$part('county')&&!$city?$part('county'):'',$part('country')]);
        $label=implode(', ',array_unique($components));
        if($label==='' || isset($out[$label]))continue;
        $out[$label]=['label'=>mb_substr($label,0,180),'lat'=>(float)$xy[1],'lng'=>(float)$xy[0]];
        if(count($out)>=6)break;
    }
    return array_values($out);
}

function geocode(string $q):never {
    $q=preg_replace('/\s+/u',' ',trim($q));
    if(mb_strlen($q)<3)fail('Vul minimaal drie tekens in.');
    if(!function_exists('curl_init'))fail('Adreszoeken is even niet beschikbaar. Je kunt op de kaart prikken.',503);
    // De cache staat buiten de webroot en wordt niet met het reisboek gedeeld.
    $lock=fopen(DATA.'/adrescache.json','c+b');
    if(!$lock || !flock($lock,LOCK_EX|LOCK_NB))fail('Er loopt al een zoekopdracht. Probeer het over een paar seconden opnieuw.',429);
    $cache=json_decode(stream_get_contents($lock),true)?:[];
    $key=hash('sha256',mb_strtolower($q));
    $now=microtime(true);
    $recent=array_filter($cache['recent']??[],static fn($r)=>$r['at']>$now-43200);
    if(isset($recent[$key]))respond(['results'=>$recent[$key]['results'],'provider'=>'Photon']);
    if($now-($cache['last']??0)<1.0)fail('Wacht een seconde voor de volgende zoekopdracht.',429);
    $persist=static function(array $rows)use($lock,$now){
        rewind($lock);
        ftruncate($lock,0);
        fwrite($lock,json_encode(['last'=>$now,'recent'=>array_slice($rows,-50,null,true)],JSON_THROW_ON_ERROR));
        fflush($lock);
    };
    $persist($recent);
    $uri='https://photon.komoot.io/api/?'.http_build_query(['q'=>$q,'limit'=>9],'','&',PHP_QUERY_RFC3986);
    $curl=curl_init($uri);
    curl_setopt_array($curl,[
        CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,
        CURLOPT_CONNECTTIMEOUT=>3,CURLOPT_TIMEOUT=>8,CURLOPT_MAXFILESIZE=>524288,
        CURLOPT_USERAGENT=>'PatrickHolidays/1.1 (+https://patrickholidays.nl/)',
        CURLOPT_HTTPHEADER=>['Accept: application/json']
    ]);
    if(PHP_OS_FAMILY==='Windows' && defined('CURLSSLOPT_NATIVE_CA')){
        curl_setopt($curl,CURLOPT_SSL_OPTIONS,CURLSSLOPT_NATIVE_CA);
    }
    $raw=curl_exec($curl);
    $data=is_string($raw)?json_decode($raw,true):null;
    if(curl_getinfo($curl,CURLINFO_RESPONSE_CODE)!==200 || !is_array($data['features']??null)){
        error_log('Photon niet beschikbaar ('.curl_errno($curl).', '.curl_getinfo($curl,CURLINFO_RESPONSE_CODE).')');
        fail('Adreszoeken lukt nu even niet. Probeer het later of tik op de kaart.',503);
    }
    $results=addressResults($data['features']);
    $recent[$key]=['at'=>$now,'results'=>$results];
    $persist($recent);
    respond(['results'=>$results,'provider'=>'Photon']);
}
