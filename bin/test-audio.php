<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
require __DIR__.'/../app/audio.php';
function fail(string $message): never { throw new DomainException($message); }
set_error_handler(static function(int $code, string $message) { throw new ErrorException($message, 0, $code); });

// Kleine kunstmatige containers voor de parser. De payload is geen muziek.
function wav(int $seconds): string {
    $data = str_repeat("\0", $seconds * 8000);
    return 'RIFF'.pack('V', 36 + strlen($data)).'WAVEfmt '.pack('VvvVVvv',16,1,1,8000,8000,1,8).
        'data'.pack('V', strlen($data)).$data;
}
function box(string $id, string $body): string {return pack('N', strlen($body)+8).$id.$body;}
function ogg(int $granule, string $body): string {
    return "OggS\0\0".pack('PVVVCC',$granule,2,0,0,1,strlen($body)).$body;
}
$mp4 = box('ftyp','M4A ').box('mdat','abc').box('moov',box('trak',box('mdia',
    box('mdhd',pack('N5',0,0,0,48000,0)).box('hdlr',pack('N2',0,0).'soun'))));
$webm = hex2bin('1a45dfa3801853806701ffffffffffffff1654ae6b92ae90d781018381028686415f4f5055531f43b675ffe78203e8a38581000080f8');
$mp3 = str_repeat(hex2bin('fffb9000').str_repeat("\0",413), 100);
$tests = [
    ['wav',wav(1),1],['wav',wav(180),180],['wav',wav(181),null],
    ['mpeg',$mp3,115200/44100],['mpeg',str_repeat($mp3,70),null],
    ['aac',str_repeat(hex2bin('fff14c80011ffc00'),100),102400/48000],
    ['ogg',ogg(0,'OpusHead'.pack('CCvVvC',1,1,312,48000,0,0)).ogg(48312,'abc'),1],
    ['mp4',$mp4.box('stts',pack('N4',0,1,100,1024)),102400/48000],
    ['mp4',$mp4.box('moof',box('traf',box('tfhd',pack('N3',8,1,1024)).box('trun',pack('N2',0,50)))),51200/48000],
    ['webm',$webm,1.02],
    ['webm',substr($webm,0,-1),null],['webm',$webm.hex2bin('e7840002c308a38581000080f8'),null],
    ['mp4',$mp4.box('stts',pack('N4',0,0xffffffff,100,1024)),null],
];
$path = tempnam(sys_get_temp_dir(), 'pat');
try {
    foreach ($tests as $index => [$type,$file,$expected]) {
        file_put_contents($path, $file);
        try {
            $actual = audioDuration($path, "audio/$type");
        } catch (DomainException $e) {
            if ($expected === null) continue;
            throw new RuntimeException("Test $index ($type) onverwacht geweigerd", 0, $e);
        }
        if ($expected === null || abs($actual-$expected)>1e-5) throw new RuntimeException("Test $index ($type) gaf $actual");
    }
    echo count($tests)." audiocontroles geslaagd.\n";
} finally {
    unlink($path);
}
