<?php
if (PHP_SAPI!=='cli')exit;
require __DIR__.'/../app/core.php';
umask(0077);
$dir=DATA.'/toegang';
if(!is_dir($dir))mkdir($dir,0700,true);
foreach(PEOPLE as $id=>$name){
    if(query('SELECT 1 FROM member WHERE id=?',[$id])->fetchColumn())continue;
    $code=bin2hex(random_bytes(12));
    $file=fopen($dir.'/'.$id.'.txt','x');
    if(!$file)throw new RuntimeException('Bestaande toegang niet overschreven.');
    fwrite($file,$id."\n".$code."\n");fclose($file);
    query('INSERT INTO member(id,hash) VALUES(?,?)',[$id,password_hash($code,PASSWORD_DEFAULT)]);
}
echo (int)query('SELECT COUNT(*) FROM member')->fetchColumn()." accounts\n";
