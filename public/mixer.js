'use strict';

(() => {
  const rate = 32000;
  const tau = 2 * Math.PI;
  const beats = window.patrickBeats = {
    disco: ['Disco Patrick', 120], chill: ['Hangmat', 90], party: ['Gele route', 128],
    hiphop: ['Hip-hop', 92], house: ['House', 124], reggae: ['Reggae', 82],
    techno: ['Techno', 140], dnb: ['Drum & bass', 174], reggaeton: ['Reggaeton', 96]
  };
  const bpm = Object.fromEntries(Object.entries(beats).map(([id, entry]) => [id, entry[1]]));
  const clamp = x => Math.max(0, Math.min(1, x));

  // Bouw vier maten en herhaal die. De vaste ruisbron maakt elke preview identiek.
  function groove(style) {
    if (!Object.hasOwn(bpm, style)) throw new Error('Onbekende beat.');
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
    if (!chill && !party && style !== 'disco') {
      genre(style, loop, beat, noise, note);
      // Houd ook samenvallende drums en bas binnen het bereik van een audiosample.
      for (let i = 0; i < loop.length; i++) {
        const x = loop[i];
        loop[i] = x / Math.sqrt(1 + x*x);
      }
      return loop;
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

  // Eén keer de instrumenten maken en dan op de tel plaatsen. Een klank die over
  // de laatste maat valt klinkt door aan het begin van de volgende ronde.
  function genre(style, loop, beat, noise, note) {
    function instrument(seconds, sample) {
      const sound = new Float32Array(Math.round(seconds * rate));
      for (let i = 0; i < sound.length; i++) {
        sound[i] = Math.min(1, i / 18, (sound.length - i) / 128) * sample(i / rate);
      }
      return (pos, volume = 1) => {
        const start = Math.round(pos * beat);
        for (let j = 0; j < sound.length; j++) {
          loop[(start + j) % loop.length] += volume * sound[j];
        }
      };
    }
    const hard = style === 'techno' || style === 'dnb';
    const kick = instrument(.39, t => {
      const phase = tau * ((hard ? 56 : 49) * t + 2.05 * (1 - Math.exp(-65*t)));
      const x = Math.sin(phase);
      return Math.exp(-(style === 'techno' ? 8 : 13)*t) *
        (hard ? .93 * Math.tanh(2.4*x) : x) + .21 * noise() * Math.exp(-285*t);
    });
    const snare = instrument(.22, t => .45 * Math.sin(tau * (hard ? 210 : 173)*t) *
      Math.exp(-32*t) + .61 * noise() * Math.exp(-21*t));
    const clap = instrument(.24, t => noise() * (t < .033 ? .54*Math.exp(-90*(t%.011)) :
      .43*Math.exp(-16*(t-.033))));
    const rim = instrument(.09, t => Math.exp(-51*t) *
      (.45*Math.sin(tau*510*t) + .23*Math.sin(tau*1320*t) + .35*noise()));
    function cymbal(decay) {
      let prev = 0;
      return instrument(4/decay, t => {
        const x = noise(), high = x - prev;
        prev = x;
        return .18 * high * Math.exp(-decay*t);
      });
    }
    const hat = cymbal(73), open = cymbal(17);
    for (let bar = 0; bar < 4; bar++) {
      const start = 4*bar, fill = bar === 3;
      function part(sound, positions, gain) {
        for (const pos of positions) sound(start + pos, gain);
      }
      function chord(pos, notes, length, gain) {
        for (const midi of notes) note(start + pos, midi, length, gain);
      }
      if (style === 'hiphop') {
        // Losse zestienden, zware bas en warme septiemakkoorden.
        part(kick, bar % 2 ? [0, 1.57, 2, 2.79] : [0, .79, 2.06, 2.57]);
        part(snare, [1.035, 3.035]);
        part(clap, [1.06, 3.06], .74);
        if (fill) part(snare, [3.58, 3.8], .42);
        for (let i = 0; i < 16; i++) hat(start + i/4 + (i%2 ? .045 : 0), [.7,.27,.87,.32][i%4]);
        const root = [36, 36, 41, 43][bar];
        note(start, root, 1.46, .62, true);
        note(start + 2.06, root + 7, .7, .47, true);
        note(start + 2.8, root, 1.15, .55, true);
        const keys = [root+19, root+22, root+26, root+27];
        chord(.06, keys, 1.74, .14);
        chord(2.58, keys.slice(0,3), .46, .17);
        note(start + 3.56, keys[fill ? 1 : 3], .52, .18);
      } else if (style === 'house') {
        const root = [41, 44, 39, 37][bar], third = bar ? 4 : 3;
        part(kick, [0,1,2,3]);
        part(clap, [1,3]);
        part(snare, [1,3], .55);
        for (let i = 0; i < 4; i++) {
          open(start+i+.5, .82);
          hat(start+i+.78, .54);
          note(start+i+.46, root+(i===2 ? 7 : 0), .46, .53, true);
        }
        for (const pos of [.75,1.5,2.75,3.5]) {
          chord(pos, [root+12+third,root+19,root+24], .31, .19);
        }
        if (fill) part(clap, [3.5,3.75], .55);
      } else if (style === 'reggae') {
        // One drop. Op tel drie vallen de basdrum en de tik op de rand samen.
        const root = [36, 43, 41, 36][bar];
        kick(start+2);
        rim(start+2);
        rim(start+2.375, .27);
        if (bar%2) rim(start+3.75, .52);
        for (let i = 0; i < 4; i++) {
          hat(start+i, .65);
          hat(start+i+.55, .91);
          chord(i+.54, [root+16, root+19,root+24], .22, .21);
        }
        [0,.82,1.53,2.54,3.23].forEach((pos,i) =>
          note(start+pos, root+[0,4,7,12,7][i], i ? .54 : .81, .55, true));
      } else if (style === 'techno') {
        part(kick, [0,1,2,3]);
        part(clap, [1,3], .8);
        for (let i = 0; i < 16; i++) {
          const pos = start+i/4;
          if (i%4 === 2) open(pos);
          else hat(pos, i%2 ? .68 : .42);
          if (i%4) note(pos, i%4===2 ? 40 : 28, .235, .46, true);
        }
        const lead = [64,67,71,76,71,67];
        [0,.75,1.5,2.25,3,3.5].forEach((p,i) => {
          const midi = lead[(i+bar)%lead.length];
          note(start+p, midi, .26, .23);
          note(start+p+.375, midi, .26, .1);
        });
        if (fill) part(snare, [3.25,3.5,3.75], .57);
      } else if (style === 'dnb') {
        const root = [33, 36, 38, 41][bar];
        part(kick, bar%2 ? [0,1.75,2.5] : [0,2.5]);
        part(snare, [1,3]);
        part(snare, fill ? [1.75,2,3.5,3.75] : [1.75,2.25], .33);
        part(open, [.5,2.5], .61);
        for (let i = 0; i < 16; i++) hat(start+i/4, i%2 ? .4 : .89);
        // Twee licht ontstemde bassen laten de klank zelf pulseren.
        for (const [pos, pitch, length] of [[.25,root,1.34],[1.75,root+12,.58],[2.5,root+7,1.41]]) {
          note(start+pos, pitch, length, .44, true);
          note(start+pos, pitch+.43, length, .35, true);
        }
        chord(.5, [root+24,root+27,root+31], 2.68, .105);
      } else if (style === 'reggaeton') {
        const root = [38, 34, 41, 36][bar], third = bar ? 4 : 3;
        part(kick, [0,1,2,3], .9);
        part(snare, [.75,1.5,2.75,3.5], .7);
        part(rim, [.75,1.5,2.75,3.5]);
        part(hat, [0,.5,1,1.5,2,2.5,3,3.5], .8);
        part(open, [1.75,3.75], .57);
        [0,1.5,2,3.5].forEach((p,i) => note(start+p,root+(i%2 ? 7 : 0), i%2 ? .47 : 1.25, .6, true));
        [.5,.75,1.5,2.5,3.25,3.5].forEach((p,i) => {
          const pitch = root + 24 + [7,third,0,7,12,third][i];
          note(start+p, pitch, .41, .24);
          note(start+p, pitch+12, .18, .07);
        });
      }
    }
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
