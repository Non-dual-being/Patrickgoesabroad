'use strict';

(() => {
  const rate = 32000;
  const tau = 2 * Math.PI;
  const bpm = { disco: 120, chill: 90, party: 128 };
  const clamp = x => Math.max(0, Math.min(1, x));

  // Bouw vier maten en herhaal die. De vaste ruisbron maakt elke preview identiek.
  function groove(style) {
    const beat = rate * 60 / bpm[style];
    const loop = new Float32Array(Math.round(16 * beat));
    const chill = style === 'chill', party = style === 'party';
    let seed = 41;
    const noise = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 2147483648) - 1;
    function hit(at, seconds, sample) {
      const start = Math.round(at * beat), n = Math.round(seconds * rate);
      for (let i = 0; i < n; i++) {
        const ramp = Math.min(1, i / 24, (n - i) / 160);
        loop[(start + i) % loop.length] += ramp * sample(i / rate, i / n);
      }
    }
    function note(at, midi, beats, level, bass = false) {
      const omega = tau * 440 * 2 ** ((midi - 69) / 12);
      hit(at, beats * beat / rate, (t, p) => {
        const phase = omega * t;
        const decay = Math.exp(-(party && !bass ? 5 : 2) * p);
        const harmonics = bass ? .36 * Math.sin(2 * phase) : .22 * decay * Math.sin(3 * phase);
        return level * Math.min(1, t * 225) * decay * (Math.sin(phase) + harmonics);
      });
    }
    for (let bar = 0; bar < 4; bar++) {
      const start = bar * 4;
      const root = [45, 41, 48, 43][bar];
      const chord = [[3, 7, 10], [4, 7, 11], [4, 7, 11], [4, 7, 9]][bar];
      const kicks = chill ? [0, 1.66, 2.5] : party ? [0, 1.5, 2, 3.5] : [0, 1, 2, 3];
      for (const pos of kicks) {
        hit(start + pos, .32, t => .94 * Math.exp(-13 * t) *
          Math.sin(tau * (52 * t + 2.4 * (1 - Math.exp(-55 * t)))));
      }
      for (const pos of [1, 3]) {
        hit(start + pos, .19, t => .25 * Math.sin(tau * 185 * t) * Math.exp(-30 * t) +
          .53 * noise() * Math.exp(-19 * t));
        if (!chill) hit(start + pos + .036, .09, t => .37 * noise() * Math.exp(-37 * t));
      }
      for (let i = 0; i < 8; i++) {
        const off = i % 2, swing = chill && off ? .085 : 0;
        let last = 0;
        hit(start + i / 2 + swing, .12, t => {
          const x = noise(), high = x - last;
          last = x;
          return high * (off ? .16 : .085) * Math.exp(-(off ? 27 : 74) * t);
        });
      }
      const bass = chill ? [0, 1.66, 3] : party ? [.5, 1.5, 2.75, 3.5] : [0, .75, 1.5, 2, 2.75, 3.5];
      bass.forEach((p, i) => note(start + p, root + (i % 3 === 1 ? 12 : 0), chill ? .88 : .43, .48, true));
      if (party) {
        [0, .75, 1.5, 2.25, 2.75, 3.5].forEach((p, i) =>
          note(start + p, root + 12 + [12, chord[1], chord[0], chord[2], chord[1], 12][i], .51, .28));
      } else {
        for (const p of chill ? [.1, 2.58] : [.5, 1.5, 2.5, 3.5]) {
          chord.forEach(interval => note(start + p, root + 12 + interval, chill ? 1.4 : .34, .145));
        }
      }
    }
    return loop;
  }

  // De decoder resamplet ook WebM-opnames zonder duurveld. Bij een stemmetje
  // bepaalt de verhouding tussen decodeer- en afspeelfrequentie de toonhoogte.
  async function decode(file, speed, label) {
    if (!file?.size || file.size > 16 * 1024 * 1024)
      throw new Error('Kies voor ' + label + ' een audiobestand tot 16 MB.');
    let audio;
    try {
      const decoder = new OfflineAudioContext(1, 1, Math.round(rate / speed));
      audio = await decoder.decodeAudioData(await file.arrayBuffer());
    } catch {
      throw new Error('Je browser kan ' + label + ' niet mixen. Probeer MP3 of WAV.');
    }
    if (!audio.length || audio.duration > 180.25)
      throw new Error('Kies voor ' + label + ' een fragment van maximaal drie minuten.');
    if (speed < 1 && audio.length > 180 * rate)
      throw new Error('De trage stem maakt je mix langer dan drie minuten. Zet het effect zachter of kies een kortere opname.');
    const mono = audio.getChannelData(0);
    if (audio.numberOfChannels > 1) {
      for (let k = 1; k < audio.numberOfChannels; k++) {
        const channel = audio.getChannelData(k);
        for (let i = 0; i < mono.length; i++) mono[i] += channel[i];
      }
      for (let i = 0; i < mono.length; i++) mono[i] /= audio.numberOfChannels;
    }
    return mono;
  }

  function gain(samples, target) {
    let power = 0, peak = 0;
    for (let i = 0; i < samples.length; i++) {
      const x = samples[i];
      power += x * x;
      peak = Math.max(peak, Math.abs(x));
    }
    return Math.min(6, target / Math.sqrt(power / samples.length), 1.35 / peak);
  }

  // 16-bit mono PCM. Ook drie volle minuten passen binnen de uploadlimiet.
  function wav(length) {
    const pcm = new DataView(new ArrayBuffer(44 + 2 * length));
    function tag(at, text) {
      for (let i = 0; i < text.length; i++) pcm.setUint8(at + i, text.charCodeAt(i));
    }
    tag(0, 'RIFF');
    pcm.setUint32(4, pcm.byteLength - 8, true);
    tag(8, 'WAVEfmt ');
    pcm.setUint32(16, 16, true);
    pcm.setUint16(20, 1, true);
    pcm.setUint16(22, 1, true);
    pcm.setUint32(24, rate, true);
    pcm.setUint32(28, 2 * rate, true);
    pcm.setUint16(32, 2, true);
    pcm.setUint16(34, 16, true);
    tag(36, 'data');
    pcm.setUint32(40, length * 2, true);
    return pcm;
  }

  window.patrickGroove = groove;
  window.patrickWav = wav;
  window.patrickMix = async function (sourceFile, {
    beat = 'none', beatFile, volume = .4, effect = 'none', amount = .65
  } = {}) {
    const wet = clamp(amount);
    const semitones = effect === 'chipmunk' ? 12 : effect === 'giant' ? -8 : 0;
    const voice = await decode(sourceFile, 2 ** (wet * semitones / 12), 'je opname');
    if (effect === 'reverse') voice.reverse();
    const backing = beat === 'custom' ? await decode(beatFile, 1, 'je beat') :
      bpm[beat] ? groove(beat) : null;
    const vocalGain = gain(voice, .16);
    const musicGain = backing ? gain(backing, .205) * clamp(volume) : 0;
    const delay = Math.round(.24 * rate);
    const tail = effect === 'echo' && wet > 0 ? 3 * delay : 0;
    const length = Math.min(rate * 180, voice.length + tail);
    const pcm = wav(length);
    let low = 0, band = 0;
    const sample = i => (voice[i] || 0) * vocalGain;
    for (let i = 0; i < length; i++) {
      const dry = sample(i);
      let x = dry;
      if (effect === 'echo') {
        x += wet * (.54 * sample(i - delay) + .29 * sample(i - 2 * delay) + .15 * sample(i - 3 * delay));
      } else if (effect === 'phone') {
        low += .076 * (dry - low);
        band += .42 * (dry - low - band);
        x += wet * (.54 * Math.tanh(5 * band) - dry);
      } else if (effect === 'robot') {
        x += wet * dry * (1.45 * Math.sin(tau * 68 * i / rate) - 1);
      }
      if (backing) {
        const j = i % backing.length;
        const fade = beat === 'custom' ? Math.min(1, j / 96, (backing.length - j) / 96) : 1;
        x += backing[j] * musicGain * fade;
      }
      // Rond luide pieken af en voorkom tikken aan de randen.
      if (Math.abs(x) > .8) x = Math.sign(x) * (.8 + .19 * Math.tanh((Math.abs(x) - .8) / .19));
      x *= Math.min(1, i / 64, (length - i) / 192);
      pcm.setInt16(44 + 2 * i, Math.round(x * 32767), true);
      if (i && i % 524288 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    }
    return new File([pcm.buffer], 'patrick-mix.wav', { type: 'audio/wav' });
  };
})();
