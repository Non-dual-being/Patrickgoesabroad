<?php
declare(strict_types=1);

// Alleen de server meet de lengte. Het duurveld van het formulier is geen bewijs.
function audioDuration(string $path, string $mime): float
{
    $data = @file_get_contents($path, false, null, 0, 16777217);
    if (!$data || strlen($data) > 16777216) fail('Kies een leesbaar geluidsbestand van maximaal 16 MB.');
    try {
        $seconds = (new PatrickAudio($data))->seconds($mime);
        if (!is_finite($seconds) || $seconds <= 0) throw new UnexpectedValueException();
    } catch (UnexpectedValueException) {
        fail('De speelduur van deze opname is niet te lezen. Probeer een andere opname of een MP3-bestand.');
    }
    // Codecs voegen soms een fractie van een seconde stilte toe.
    if ($seconds > 180.25) fail('Kies een geluidsfragment van maximaal drie minuten.');
    return min(180.0, $seconds);
}

final class PatrickAudio
{
    private int $budget = 100000;
    public function __construct(private readonly string $s) {}

    public function seconds(string $mime): float
    {
        return match ($mime) {
            'audio/wav', 'audio/x-wav' => $this->wav(),
            'audio/mpeg', 'audio/aac' => $this->frames($mime === 'audio/aac'),
            'audio/ogg', 'application/ogg' => $this->ogg(),
            'audio/mp4', 'audio/x-m4a' => $this->mp4(),
            'audio/webm' => $this->webm(),
            default => throw new UnexpectedValueException(),
        };
    }

    private function check(bool $ok): void
    {
        if (!$ok) throw new UnexpectedValueException();
    }

    private function u32(int $at): int
    {
        $this->check($at + 4 <= strlen($this->s));
        return unpack('N', $this->s, $at)[1];
    }

    private function wav(): float
    {
        $s = $this->s;
        $this->check(str_starts_with($s, 'RIFF') && substr($s, 8, 4) === 'WAVE');
        $bytes = $rate = 0;
        for ($p = 12; $p + 8 <= strlen($s); $p += $n + ($n % 2)) {
            $type = substr($s, $p, 4);
            $n = unpack('V', $s, $p + 4)[1];
            $p += 8;
            $this->check(--$this->budget > 0 && $p + $n <= strlen($s));
            if ($type === 'fmt ') {
                $this->check(!$rate && $n >= 16);
                $f = unpack('vformat/vchannels/Vhz/Vbps/vblock/vbits', $s, $p);
                $this->check(in_array($f['format'], [1,3,65534], true) && $f['channels'] > 0 &&
                    $f['block'] === $f['channels'] * intdiv($f['bits'] + 7, 8));
                $rate = $f['block'] * $f['hz'];
                $this->check($rate > 0 && $rate === $f['bps']);
            }
            if ($type === 'data') $bytes += $n;
        }
        $this->check($rate > 0);
        return $bytes / $rate;
    }

    private function frames(bool $aac): float
    {
        $s = $this->s;
        $p = 0;
        $end = strlen($s);
        $seconds = 0.0;
        if ($end >= 128 && substr($s, -128, 3) === 'TAG') $end -= 128;
        while ($p < $end) {
            $this->check(--$this->budget > 0);
            if (substr($s, $p, 3) === 'ID3' && $p + 10 <= $end) {
                $n = 0;
                for ($i = 6; $i < 10; $i++) {
                    $byte = ord($s[$p + $i]);
                    $this->check($byte < 128);
                    $n = ($n << 7) + $byte;
                }
                $p += 10 + $n + ((ord($s[$p+5]) & 16) ? 10 : 0);
                continue;
            }
            if ($s[$p] === "\0" && strspn($s, "\0", $p, $end - $p) === $end - $p) break;
            $h = $this->u32($p);
            if ($aac) {
                $this->check($p + 7 <= $end && ($h & 0xfff60000) === 0xfff00000);
                $rate = [96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000,7350][($h >> 10) & 15] ?? 0;
                $samples = 1024 * ((ord($s[$p+6]) & 3) + 1);
                $n = (($h & 3) << 11) + (ord($s[$p+4]) << 3) + (ord($s[$p+5]) >> 5);
                $this->check($rate > 0 && $n > 7);
            } else {
                $v = ($h >> 19) & 3;
                $this->check(($h & 0xffe60000) === 0xffe20000 && $v !== 1);
                $rate = [44100,48000,32000,0][($h >> 10) & 3] >> [2,0,1,0][$v];
                $kbps = ($v === 3 ? [0,32,40,48,56,64,80,96,112,128,160,192,224,256,320] :
                    [0,8,16,24,32,40,48,56,64,80,96,112,128,144,160])[($h >> 12) & 15] ?? 0;
                $this->check($rate > 0 && $kbps > 0);
                $samples = $v === 3 ? 1152 : 576;
                $n = intdiv($samples * $kbps * 125, $rate) + (($h >> 9) & 1);
            }
            $p += $n;
            $this->check($p <= $end);
            $seconds += $samples / $rate;
        }
        return $seconds;
    }

    private function ogg(): float
    {
        $s = $this->s;
        $latest = $skip = $rate = 0;
        for ($p = 0; $p < strlen($s); $p = $end) {
            $this->check(--$this->budget > 0 && $p + 27 <= strlen($s) && substr($s, $p, 5) === "OggS\0");
            $serial ??= substr($s, $p + 14, 4);
            $this->check(substr($s, $p + 14, 4) === $serial);
            $granule = unpack('P', $s, $p + 6)[1];
            $latest = max($latest, $granule);
            $data = $end = $p + 27 + ord($s[$p+26]);
            $this->check($data <= strlen($s));
            for ($i = $p + 27; $i < $data; $i++) $end += ord($s[$i]);
            $this->check($end <= strlen($s));
            if (!$p) {
                $this->check($end - $data >= 16);
                if (substr($s, $data, 8) === 'OpusHead') {
                    $rate = 48000;
                    $skip = unpack('v', $s, $data + 10)[1];
                } else {
                    $this->check(substr($s, $data, 7) === "\x01vorbis");
                    $rate = unpack('V', $s, $data + 12)[1];
                }
                $this->check($rate > 0);
            }
        }
        $this->check($rate > 0);
        return ($latest - $skip) / $rate;
    }

    // Loop alleen door de benodigde MP4-boxen, met een vaste maximale diepte.
    private function boxes(int $p, int $end, int $depth = 0): Generator
    {
        $this->check($depth < 7);
        while ($p < $end) {
            $this->check(--$this->budget > 0 && $p + 8 <= $end);
            $size = $this->u32($p);
            $name = substr($this->s, $p + 4, 4);
            $header = $size === 1 ? 16 : 8;
            if ($size === 1) {
                $this->check($p+16 <= $end && $this->u32($p+8) === 0);
                $size = $this->u32($p+12);
            } elseif (!$size) $size = $end - $p;
            $this->check($size >= $header && $size <= $end - $p);
            if (in_array($name, ['moov','trak','mdia','minf','stbl','mvex','moof','traf'], true)) {
                yield from $this->boxes($p+$header, $p+$size, $depth+1);
            } else yield [$name, $p+$header, $size-$header];
            $p += $size;
        }
    }

    private function mp4(): float
    {
        $this->check(substr($this->s, 4, 4) === 'ftyp');
        $sound = $media = false;
        $scale = $time = $default = $fallback = 0;
        foreach ($this->boxes(0, strlen($this->s)) as [$name,$p,$n]) {
            if ($name === 'mdat' && $n) $media = true;
            if ($name === 'hdlr' && $n >= 12) {
                $this->check(substr($this->s, $p+8, 4) === 'soun');
                $sound = true;
            }
            if ($name === 'mdhd') {
                $this->check(!$scale && $n >= 20);
                $offset = ord($this->s[$p]) === 1 ? 20 : 12;
                $this->check($offset + 4 <= $n);
                $scale = $this->u32($p+$offset);
            }
            if ($name === 'stts') {
                $this->check($n >= 8);
                $count = $this->u32($p+4);
                $this->check($count <= $this->budget && $count * 8 + 8 <= $n);
                $this->budget -= $count;
                for ($i = 0; $i < $count; $i++) $time += $this->u32($p+8+8*$i) * $this->u32($p+12+8*$i);
            }
            // Gefragmenteerde MP4 zoals bij Safari MediaRecorder.
            if ($name === 'trex' && $n >= 16) $fallback = $this->u32($p+12);
            if ($name === 'tfhd' && $n >= 8) {
                $flags = $this->u32($p);
                $offset = 8 + (($flags & 1) ? 8 : 0) + (($flags & 2) ? 4 : 0);
                $this->check(!($flags & 8) || $offset + 4 <= $n);
                $default = ($flags & 8) ? $this->u32($p+$offset) : $fallback;
            }
            if ($name === 'trun') {
                $this->check($n >= 8);
                $flags = $this->u32($p);
                $count = $this->u32($p+4);
                $offset = 8 + (($flags & 1) ? 4 : 0) + (($flags & 4) ? 4 : 0);
                $step = 4 * substr_count(decbin(($flags >> 8) & 15), '1');
                $this->check($count <= $this->budget && $offset + $count * $step <= $n);
                $this->budget -= $count;
                if (!($flags & 256)) {
                    $this->check($default > 0);
                    $time += $count * $default;
                }
                else for ($i = 0; $i < $count; $i++) $time += $this->u32($p+$offset+$step*$i);
            }
        }
        $this->check($sound && $media && $scale > 0);
        return $time / $scale;
    }

    private function vint(int &$p, int $end, bool $id = false): int
    {
        $this->check($p < $end);
        $v = ord($this->s[$p++]);
        $this->check($v !== 0);
        $mask = 128;
        $extra = 0;
        while (!($v & $mask)) { $mask >>= 1; $extra++; }
        $this->check($p + $extra <= $end && (!$id || $extra <= 3));
        if (!$id) $v ^= $mask;
        for ($i = 0; $i < $extra; $i++) $v = ($v << 8) | ord($this->s[$p++]);
        return !$id && $v === (1 << (($extra+1)*7))-1 ? -1 : $v;
    }

    private function webm(): float
    {
        $s = $this->s;
        $end = strlen($s);
        $this->check($this->u32(0) === 0x1a45dfa3);
        $scale = 1000000;
        $cluster = $seconds = $track = $opusSeconds = 0;
        $codec = '';
        for ($p = 0; $p < $end; $p += $n) {
            $this->check(--$this->budget > 0);
            $id = $this->vint($p, $end, true);
            $n = $this->vint($p, $end);
            // Segment en Cluster kunnen bij een live-opname een onbekende lengte hebben.
            if (in_array($id, [0x18538067,0x1549a966,0x1654ae6b,0xae,0x1f43b675,0xa0], true)) {
                $n = 0;
                continue;
            }
            $this->check($n >= 0 && $p + $n <= $end);
            if (in_array($id, [0x2ad7b1,0xe7,0x83,0xd7], true)) {
                $this->check($n >= 1 && $n <= 8);
                $v = unpack('J', str_pad(substr($s, $p, $n), 8, "\0", STR_PAD_LEFT))[1];
                $this->check($v >= 0);
                if ($id === 0x2ad7b1) { $this->check($v > 0); $scale = $v; }
                if ($id === 0xe7) $cluster = $v;
                if ($id === 0x83) $this->check($v === 2);
                if ($id === 0xd7) { $this->check(!$track); $track = $v; }
            }
            if ($id === 0x86) {
                $this->check($n <= 8);
                $codec = substr($s, $p, $n);
                $this->check(in_array($codec, ['A_OPUS','A_VORBIS'], true));
            }
            if ($id !== 0xa3 && $id !== 0xa1) continue;
            $q = $p;
            $this->check($track > 0 && $codec !== '' && $this->vint($q, $p + $n) === $track && $q + 4 <= $p + $n);
            $relative = unpack('n', $s, $q)[1];
            if ($relative >= 32768) $relative -= 65536;
            $this->check(!(ord($s[$q+2]) & 6)); // Geen lacing in MediaRecorder.
            $packet = 0.02;
            if ($codec === 'A_OPUS') {
                $toc = ord($s[$q+3]);
                $config = $toc >> 3;
                $frame = $config < 12 ? [10,20,40,60][$config%4] :
                    ($config < 16 ? [10,20][$config%2] : [2.5,5,10,20][$config%4]);
                if (($toc & 3) === 3) $this->check($q+5 <= $p+$n);
                $frames = match ($toc & 3) { 0 => 1, 3 => ord($s[$q+4]) & 63, default => 2 };
                $packet = $frame * $frames / 1000;
                $this->check($packet > 0 && $packet <= 0.12);
                $opusSeconds += $packet;
            }
            $seconds = max($seconds, ($cluster + $relative) * $scale / 1e9 + $packet);
        }
        // Sommige browsers schrijven dezelfde tijdstempel voor meerdere pakketten.
        return max($seconds, $opusSeconds);
    }
}
