'use strict';

// Bewerk een kopie in de browser. Pas bij het bewaren van het paneel gaat de WAV mee.
window.patrickClips = function ({onStatus, onMic, onReady, onError}) {
  const rate = 32000;
  const stopTracks = stream => stream?.getTracks().forEach(track => track.stop());
  let version = 0, closed = false, recorder, stream, clock, limit;

  function release() {
    clearInterval(clock);
    clearTimeout(limit);
    stopTracks(stream);
    stream = null;
  }

  // Ook een nog openstaand toestemmingsvenster of een trage decoder kan achterhaald zijn.
  function cancel() {
    version++;
    if (recorder) {
      recorder.onstop = recorder.onerror = recorder.ondataavailable = null;
      if (recorder.state !== 'inactive') recorder.stop();
      recorder = null;
      if (!closed) onMic(false);
    }
    release();
  }

  function fail(message) {
    cancel();
    onStatus('', false);
    onError(message);
  }

  async function convert(blob, ticket) {
    if (!blob?.size || blob.size > 16 * 1024 * 1024)
      return fail('Kies een geluid tot 16 MB of neem opnieuw op.');
    onStatus('Fragment klaarmaken…', true);
    let audio;
    try {
      const bytes = await blob.arrayBuffer();
      if (ticket !== version) return;
      audio = await new OfflineAudioContext(1, 1, rate).decodeAudioData(bytes);
    } catch {
      if (ticket === version) fail('Dit geluid is niet leesbaar. Probeer MP3 of WAV.');
      return;
    }
    if (ticket !== version) return;
    if (!audio.length || audio.duration > 180.25)
      return fail('Kies een fragment van maximaal drie minuten.');

    const n = Math.min(audio.length, rate * 30);
    const mono = new Float32Array(n);
    for (let channel = 0; channel < audio.numberOfChannels; channel++) {
      const samples = audio.getChannelData(channel);
      for (let i = 0; i < n; i++) mono[i] += samples[i] / audio.numberOfChannels;
    }
    // Een overgang van 2 ms aan beide kanten voorkomt tikken in een loop.
    const pcm = window.patrickWav(n);
    for (let i = 0; i < n; i++) {
      const fade = Math.min(1, i / 64, (n - 1 - i) / 64);
      const sample = Math.max(-1, Math.min(1, mono[i])) * fade;
      pcm.setInt16(44 + 2 * i, Math.round(sample * 32767), true);
    }
    const file = new File([pcm.buffer], 'fragment.wav', {type:'audio/wav'});
    const trimmed = n < audio.length;
    onStatus(trimmed ? 'Voor deze tegel gebruiken we de eerste 30 seconden.' :
      'Fragment klaar · ' + (n / rate).toFixed(1).replace('.', ',') + ' s', false);
    onReady(file, n / rate, trimmed);
  }

  function load(file) {
    if (closed || !file) return;
    cancel();
    if (!/\.(mp3|wav|m4a|aac|ogg|webm)$/i.test(file.name))
      return fail('Kies een MP3, WAV, M4A, AAC, OGG of WebM.');
    return convert(file, version);
  }

  function stop() {
    if (!recorder || recorder.state === 'inactive') return;
    recorder.stop();
    release();
    onMic(false);
    onStatus('Opname afronden…', true);
  }

  async function mic() {
    if (closed) return;
    if (recorder) return stop();
    cancel();
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
      return fail('Je browser kan hier niet opnemen. Kies een bestand.');
    const ticket = version;
    onStatus('Wachten op de microfoon…', true);
    try {
      const input = await navigator.mediaDevices.getUserMedia({audio:true});
      if (ticket !== version) return stopTracks(input);
      stream = input;
      const rec = recorder = new MediaRecorder(stream);
      const parts = [];
      rec.ondataavailable = event => { if (event.data.size) parts.push(event.data); };
      rec.onerror = () => {
        if (ticket === version) fail('De opname is onderbroken. Probeer het nog een keer.');
      };
      rec.onstop = () => {
        if (ticket !== version) return;
        if (stream) onMic(false);
        release();
        recorder = null;
        convert(new Blob(parts, {type:rec.mimeType || parts[0]?.type}), ticket);
      };
      rec.start();
      const start = performance.now();
      const tick = () => {
        const seconds = Math.min(30, Math.floor((performance.now() - start) / 1000));
        onStatus('Opname loopt · 0:' + String(seconds).padStart(2, '0') + ' / 0:30', false);
      };
      limit = setTimeout(stop, 29800);
      clock = setInterval(tick, 1000);
      onMic(true);
      tick();
    } catch {
      if (ticket === version) fail('Opnemen lukt niet. Controleer je microfoon en de toestemming van je browser.');
    }
  }
  return {mic, load, destroy() { closed = true; cancel(); }};
};
