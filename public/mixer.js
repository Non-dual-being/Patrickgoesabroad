'use strict';

(() => {
  const rate = 32000;
  const tau = 2 * Math.PI;
  // De titels en bronnen identificeren het voorbeeldtempo. Alle klanken ontstaan
  // hieronder in de browser, zonder muziekbestanden of verzoeken aan de bron.
  const refs = window.patrickBeatRefs = {
    billie: {title:'Billie Jean', artist:'Michael Jackson', bpm:117,
      url:'https://songbpm.com/%40michael-jackson/billie-jean'},
    barbra: {title:'Barbra Streisand', artist:'Duck Sauce', bpm:128,
      url:'https://songbpm.com/%40duck-sauce/barbra-streisand'},
    baby: {title:'Baby', artist:'Justin Bieber ft. Ludacris', bpm:130,
      url:'https://songbpm.com/%40justin-bieber/baby-55cfbe76-bc75-4c6c-86b4-3e5182831230'},
    uptown: {title:'Uptown Funk', artist:'Mark Ronson ft. Bruno Mars', bpm:115,
      url:'https://songbpm.com/%40mark-ronson/uptown-funk-feat--bruno-mars-gcwID5fFkg'},
    seven: {title:'Seven Nation Army', artist:'The White Stripes', bpm:124,
      url:'https://songbpm.com/%40the-white-stripes/seven-nation-army'},
    rockyou: {title:'We Will Rock You', artist:'Queen', bpm:81,
      url:'https://songbpm.com/%40queen/we-will-rock-you-b75bd3d0-b04a-4ab3-8798-910605023124'},
    shape: {title:'Shape of You', artist:'Ed Sheeran', bpm:96,
      url:'https://songbpm.com/%40ed-sheeran/shape-of-you-5075a9e0-9107-4372-b82a-c8ab0cff73f6'},
    despacito: {title:'Despacito', artist:'Luis Fonsi ft. Daddy Yankee', bpm:89,
      url:'https://songbpm.com/%40luis-fonsi/despacito'},
    lights: {title:'Blinding Lights', artist:'The Weeknd', bpm:171,
      url:'https://songbpm.com/%40the-weeknd/blinding-lights'},
    everything: {title:'Give Me Everything', artist:'Pitbull ft. Ne-Yo, Afrojack & Nayer', bpm:129,
      url:'https://songbpm.com/%40pitbull/give-me-everything-feat-ne-yo-afrojack-nayer'},
    yeah: {title:'Yeah!', artist:'Usher ft. Lil Jon & Ludacris', bpm:105,
      url:'https://songbpm.com/%40usher/yeah-feat-lil-jon-ludacris'},
    allido: {title:'All I Do Is Win', artist:'DJ Khaled ft. T-Pain, Ludacris, Snoop Dogg & Rick Ross', bpm:150,
      url:'https://songbpm.com/%40dj-khaled/all-i-do-is-win'},
    thriller: {title:'Thriller', artist:'Michael Jackson', bpm:118,
      url:'https://songbpm.com/%40michael-jackson/thriller'},
    partyrock: {title:'Party Rock Anthem', artist:'LMFAO ft. Lauren Bennett & GoonRock', bpm:130,
      url:'https://songbpm.com/%40lmfao/party-rock-anthem'},
    macarena: {title:'Macarena', artist:'Los del Río · Bayside Boys Remix', bpm:103,
      url:'https://songbpm.com/%40los-del-rio/macarena---bayside-boys-remix'},
    ymca: {title:'Y.M.C.A.', artist:'Village People', bpm:127,
      url:'https://songbpm.com/%40village-people/ymca-original-version-1978-cdm6a'},
    gangnam: {title:'Gangnam Style', artist:'PSY', bpm:132,
      url:'https://songbpm.com/%40psy/gangnam-style'},
    cotton: {title:'Cotton Eye Joe', artist:'Rednex', bpm:132,
      url:'https://songbpm.com/%40rednex/cotton-eye-joe---mastered-1994'}
  };
  const beats = window.patrickBeats = {
    disco: ['Disco Patrick', 120], chill: ['Hangmat', 90], party: ['Gele route', 128],
    hiphop: ['Hip-hop', 92], house: ['House', 124], reggae: ['Reggae', 82],
    techno: ['Techno', 140], dnb: ['Drum & bass', 174], reggaeton: ['Reggaeton', 96],
    ...Object.fromEntries(Object.entries(refs).map(([id, ref]) => [id, [ref.title, ref.bpm]]))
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
    if (Object.hasOwn(refs, style)) {
      hitBeat(style, beat, {kick,snare,clap,rim,hat,open,instrument,noise});
      return;
    }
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

  // Eigen viermaats arrangementen. Een noot die vaker terugkomt hoeft de
  // synthesizer maar één keer te berekenen, ook bij dubbel gespeelde akkoorden.
  function hitBeat(style, beat, {kick,snare,clap,rim,hat,open,instrument,noise}) {
    const sounds = new Map();
    function tone(kind, midi, duration) {
      const key = [kind,midi,duration].join('/');
      if (!sounds.has(key)) {
        const time = duration * beat/rate;
        const freq = tau * 440 * 2 ** ((midi-69)/12);
        const sound = instrument(time, t => {
          const phase = t*freq, end = Math.min(1,(time-t)*85);
          const base = Math.sin(phase), harmonic = Math.sin(phase*2);
          switch (kind) {
            case 'bass': return end * Math.exp(-1.6*t/time) *
              (base + .32*harmonic + .29*Math.exp(-32*t)*Math.sin(phase*4));
            case 'drive': return end * Math.exp(-.84*t/time) *
              Math.tanh(2.2*(base + .47*Math.sin(phase*1.5) + .17*harmonic));
            case 'brass': return end * Math.min(1,t*46) * Math.exp(-.9*t/time) *
              (base + .51*harmonic + .32*Math.sin(phase*3.008));
            case 'strings': return end * Math.min(1,t*21) *
              (.54*base + .46*Math.sin(phase*1.007) + .24*harmonic);
            case 'wood': return end * Math.exp(-13*t) *
              (base + .52*Math.sin(phase*3.94)*Math.exp(-41*t));
            case 'pluck': return end * Math.exp(-7*t) *
              (base + Math.exp(-15*t)*(.44*harmonic + .29*Math.sin(phase*3)));
            case 'piano': return end * Math.exp(-4*t) *
              (.7*base + .3*Math.sin(phase*1.004) + .4*harmonic + .22*Math.sin(phase*3.012));
            case 'sub': return end * Math.exp(-1.5*t) *
              (.90*Math.sin(phase+.82*(1-Math.exp(-85*t))) + .20*harmonic);
            case 'pulse': return end * Math.exp(-2.6*t) *
              Math.tanh(2.4*(base + .45*Math.sin(phase*1.009) + .35*harmonic));
            case 'choir': return end * Math.sin(Math.PI*t/time) *
              (.65*base + .45*Math.sin(phase*.987) + .27*Math.sin(phase*3.007));
            case 'bounce': return end * Math.exp(-4*t) *
              Math.sin(phase + 2.4*Math.exp(-14*t)*harmonic);
            case 'fiddle': {
              const x = phase + .34*Math.sin(tau*5.6*t);
              return end * Math.min(1,74*t) *
                (.75*Math.sin(x) + .4*Math.sin(x*2) + .32*Math.sin(x*3) + .18*Math.sin(x*5));
            }
            case 'banjo': return end * Math.exp(-15*t) *
              (base + .6*harmonic + .46*Math.sin(phase*3.02) + .21*Math.sin(phase*4.05));
          }
        });
        sounds.set(key,sound);
      }
      return sounds.get(key);
    }
    const thump = instrument(.39, t => Math.exp(-13*t) * (
      .68*Math.sin(tau*(84*t+.51*(1-Math.exp(-50*t)))) +
      .36*Math.sin(tau*113*t) + .36*noise()*Math.exp(-27*t)));
    for (let bar=0; bar<4; bar++) {
      const start = bar*4, fill = bar===3;
      function part(sound, positions, gain) {
        for (const pos of positions) sound(start+pos,gain);
      }
      function line(kind, times, notes, length, gain) {
        times.forEach((p,i) => tone(kind,notes[i%notes.length],length)(start+p,gain));
      }
      function stab(kind, times, notes, length, gain) {
        for (const pitch of notes) part(tone(kind,pitch,length),times,gain);
      }
      if (style === 'billie') {
        // Strakke achtsten, een droge backbeat en een korte, gedempte bas.
        part(kick,[0,2]);
        part(snare,[1,3]);
        part(hat,[0,1,2,3],.93);
        part(hat,[.5,1.5,2.5,3.5],.55);
        const root = [40,40,43,38][bar];
        line('bass',[0,.5,1.25,1.5,2,2.75,3.5],[root,root+12,root+7,root,root+12,root+7,root+10],.38,.54);
        if (bar%2) stab('strings',[.5,2.5],[root+15,root+19,root+22],.83,.12);
      } else if (style === 'barbra') {
        // Pompende discobeat, open hi-hat tussen de tellen en een stop voor de stem.
        const count = fill ? 2 : 4;
        for (let i=0; i<count; i++) {
          kick(start+i);
          open(start+i+.5,.89);
          if (i%2) clap(start+i,1.24);
          line('bass',[i+.25,i+.5],[36,48],.24,.53);
        }
        const accents = fill ? [.25,1.5] : [.25,1.5,2.25,3,3.5];
        stab('brass',accents,bar%2 ? [62,65,69] : [60,64,67],.30,.16);
        line('strings',accents,[76,74,72,76,79],.33,.16);
      } else if (style === 'baby') {
        // Danspop met een halve tel ruimte rond de piano en brede strijkers.
        part(kick,[0,1,2,3],.88);
        part(snare,[1,3],.84);
        part(clap,[1.018,3.018],1.16);
        part(hat,[0,.5,1,1.5,2,2.5,3,3.5],.80);
        if (fill) part(hat,[3.25,3.625,3.75,3.875]);
        const root = [43,38,40,36][bar], third = bar===2 ? 3 : 4;
        line('bass',[0,1.5,2.5,3.5],[root,root+7,root,root+12],.65,.43);
        stab('pluck',[0,.75,1.5,2,2.75,3.5],[root+12,root+12+third,root+19],.52,.17);
        line('strings',[.5,2.5],[root+24,root+19],1.45,.16);
      } else if (style === 'uptown') {
        // Funk met rusten, korte basaccenten en antwoorden van de blazers.
        part(kick,fill ? [0,.75] : [0,.75,2,2.5]);
        part(snare,fill ? [1] : [1,3]);
        part(clap,fill ? [1.035] : [1.035,3.035],.78);
        for (let i=0; i<(fill ? 6 : 16); i++) hat(start+i/4,[.94,.37,.66,.28][i%4]);
        line('bass',fill ? [0,.75] : [0,.75,1.5,2.25,2.5,3.75],[38,50,45,38,41,48],.28,.6);
        stab('brass',fill ? [1.5,2.5,3.75] : [.5,1.75,3.25],[60,65,69],.25,.25);
        part(rim,[.25,1.25],.57);
      } else if (style === 'seven') {
        // Kwartnoten op de vloer, laag gestemde tom en overstuurde kwinten.
        part(kick,[0,1,2,3]);
        part(thump,[0,2],.54);
        if (bar) {part(snare,[1,3]);part(open,[0,1,2,3],.69);}
        if (fill) part(thump,[2.5,3.5,3.75],.86);
        const root = [33,36,31,38][bar];
        line('drive',[0,1.5,2,3.25],[root,root+12,root,root+7],.78,.41);
      } else if (style === 'rockyou') {
        // Verschoven lagen bootsen de galm van een tribune na.
        for (const p of [0,2]) {
          part(thump,[p,p+.5],1.13);
          part(kick,[p+.01,p+.51],.77);
          part(thump,[p+.047,p+.575],.39);
          part(clap,[p+1,p+1.018,p+1.042],1.22);
          part(clap,[p+1.15,p+1.27,p+1.41],.34);
          snare(start+p+1.02,.52);
        }
      } else if (style === 'shape') {
        // Een houten mallet op een 3-3-2-ritme met lichte tikken en vingerknippen.
        part(kick,[0,2],.83);
        part(rim,[1,3],.75);
        part(clap,[1.015,3.015],.65);
        part(hat,[.25,.75,1.5,2.25,2.75,3.5],.48);
        const root = [41,38,34,36][bar];
        line('wood',[0,.75,1.5,2,2.75,3.5],[root+24,root+19,root+24,root+31,root+24,root+19],.59,.48);
        line('bass',[0,1.5,2.75],[root,root+7,root],.96,.50);
      } else if (style === 'despacito') {
        // Dembow met korte tokkels en zacht geritsel van een shaker.
        part(kick,fill ? [0,1,2] : [0,1,2,3],.86);
        part(snare,[.75,1.5,2.75,3.5],.65);
        part(rim,[.75,1.5,2.75,3.5],.85);
        for (let i=0; i<16; i++) hat(start+i/4,i%2 ? .54 : .32);
        const root = [38,43,36,41][bar], third = bar<2 ? 3 : 4;
        line('bass',[0,1.5,2.5],[root,root+7,root+12],1,.49);
        const triad = [root+19,root+24,root+24+third];
        triad.forEach((pitch,i)=>part(tone('pluck',pitch,.54),[.47+i*.024,2.47+i*.024],.25));
        line('pluck',[1.25,1.75,3.25,3.75],triad,.46,.32);
      } else if (style === 'lights') {
        // Snelle elektronische drums, octaafbas en licht ontstemde synthlagen.
        part(kick,[0,2]);
        part(snare,[1,3],1.15);
        part(clap,[1.04,3.04],.87);
        part(hat,[0,1,2,3],.88);
        part(open,[.5,1.5,2.5,3.5],.44);
        if (fill) part(thump,[3.25,3.5,3.75],.69);
        const root = [33,41,38,40][bar], third = bar===1 || fill ? 4 : 3;
        line('bass',[0,.5,1,1.5,2,2.5,3,3.5],[root,root+12],.46,.54);
        stab('strings',[0,2],[root+12+third,root+19],1.96,.13);
        line('brass',[.5,1.25,2.5,3.5],[root+24,root+31,root+24+third,root+19],.46,.18);
      } else if (style === 'everything') {
        // Danspop met een opverende pianopartij en lange synths tussen de kicks.
        const root = [36,41,38,43][bar], third = bar===2 ? 3 : 4;
        part(kick,[0,1,2,3],.93);
        part(clap,[1,3],1.21);
        part(open,[.5,1.5,2.5,3.5],.77);
        part(hat,[.75,1.75,2.75,3.75],.61);
        line('sub',[.25,1.25,2.25,3.25],[root,root,root+7,root],.67,.43);
        stab('piano',[0,.75,1.5,2.75,3.5],[root+12,root+12+third,root+19],.53,.145);
        line('strings',[.35,2.35],[root+24,root+19],1.42,.16);
        if (fill) part(snare,[2.75,3,3.25,3.375,3.5,3.625],.55);
      } else if (style === 'yeah') {
        // Crunk met losse syncope, diepe bas en korte synthkreten.
        const drops = bar%2 ? [0,.75,2.5,3.75] : [0,1.75,2.5];
        part(kick,drops);
        part(clap,[1,3],1.26);
        part(rim,[1.02,3.02],.69);
        part(hat,[0,.5,1.5,2,2.5,3.5],.89);
        if (fill) part(hat,[3.125,3.25,3.375,3.625,3.75,3.875],.88);
        line('sub',drops,[33,33,40,36],.76,.58);
        line('pulse',[.25,1.5,2.25,2.75],[69,72,76,67],.27,.20);
        line('bounce',[.5,1.75,3.5],[81,79,76],.19,.14);
      } else if (style === 'allido') {
        // Halftime met fanfare, een brede snare en een roffel op de hi-hat.
        const root = [36,36,32,34][bar];
        part(kick,bar%2 ? [0,.5,3,3.5] : [0,1.5,2.75]);
        part(snare,[2],1.21);
        part(clap,[2.045],1.25);
        part(hat,[0,.5,1,1.5,2,2.5,3,3.5],.79);
        if (fill) for (let i=0; i<8; i++) hat(start+3+i/8,.66+i*.06);
        line('sub',[0,2.75],[root,root+7],1.24,.52);
        stab('brass',[0,1.5,3],[root+12,root+19,root+24],.58,.22);
        line('choir',[0,2],[root+24,root+22],1.92,.17);
      } else if (style === 'thriller') {
        // Donkere funk met een wiegende octaafbas en een zwevend koor.
        const root = bar===2 ? 41 : 38;
        part(kick,[0,1.5,2,3.75]);
        part(snare,[1,3]);
        part(clap,[1.035,3.035],.62);
        part(hat,[0,.5,1,1.5,2,2.5,3],.75);
        part(open,[3.5],.73);
        line('bass',[0,.75,1.25,1.5,2.25,2.75,3.5],[root,root+12,root+7,root,root+10,root+7,root],.34,.57);
        stab('choir',[0],[root+15,root+19,root+25],3.72,.12);
        if (bar%2) stab('brass',[1.75,3.25],[root+15,root+22],.22,.19);
        if (fill) part(thump,[2.25,2.5,3.25,3.5],.79);
      } else if (style === 'partyrock') {
        // Stampende electro met een shuffle en een korte onderbreking.
        const root = [33,36,38,40][bar], count = fill ? 2 : 4;
        for (let i=0; i<count; i++) {
          kick(start+i,1.25);
          if (i%2) snare(start+i);
          hat(start+i+.30,.81);
          open(start+i+.5,.89);
          hat(start+i+.80,.65);
          line('pulse',[i+.35,i+.75],[root,root+12],.21,.43);
        }
        line('bounce',fill ? [0,.5,1.5] : [0,.5,1.5,2.25,3,3.5],
          [root+24,root+31,root+24,root+36],.40,.26);
        if (fill) part(clap,[2,3.5]);
      } else if (style === 'macarena') {
        // Latinpop met handgeklap, een clave over twee maten en getokkelde akkoorden.
        const root = [43,38,36,38][bar];
        part(kick,[0,1.5,2,3.5],.82);
        part(clap,[1,3],1.27);
        part(rim,bar%2 ? [1,2] : [0,1.5,3],.86);
        for (let i=0; i<16; i++) hat(start+i/4,[.38,.54,.82,.39][i%4]);
        line('bass',[0,.75,1.75,2.5,3.5],[root,root+7,root,root+12,root+7],.52,.47);
        stab('pluck',[.5,1.5,2.5,3.5],[root+16,root+19,root+24],.36,.18);
        line('wood',[.25,2.25,2.75],[root+24,root+31,root+28],.31,.27);
      } else if (style === 'ymca') {
        // Disco met lopende bas, strijkers en een antwoord van de blazers.
        const root = [36,38,43,41][bar], third = bar===1 ? 3 : 4;
        part(kick,[0,1,2,3]);
        part(snare,[1,3],.81);
        part(clap,[1.025,3.025],.79);
        part(open,[.5,1.5,2.5,3.5],.85);
        line('bass',[0,.5,1,1.5,2,2.5,3,3.5],
          [root,root+12,root+third,root+7,root,root+12,root+7,root+third],.47,.45);
        line('strings',[.5,1.5,2.5,3.5],[root+24,root+19],.39,.17);
        stab('brass',bar%2 ? [.75,1.5,3] : [0,2.5],[root+12+third,root+19,root+24],.41,.2);
      } else if (style === 'gangnam') {
        // Galop met een verende, gemoduleerde bas en korte dubbele accenten.
        for (let i=0; i<4; i++) {
          kick(start+i,1.12);
          if (i%2) clap(start+i,1.34);
          open(start+i+.50,.86);
          part(rim,[i+.5,i+.75],.39);
          line('bounce',[i+.29,i+.54,i+.79],[35,47,i===3 ? 42 : 35],.21,.55);
        }
        line('pulse',bar%2 ? [.25,.5,2.25,2.5] : [1.25,1.5,3.25,3.5],[66,71,74,71],.20,.17);
        if (fill) part(snare,[3,3.25,3.5,3.75],.73);
      } else if (style === 'cotton') {
        // Countrydance met banjo en een huppelende viool.
        const root = [38,43,38,33][bar];
        part(kick,[0,1,2,3]);
        part(clap,[1,3],1.23);
        part(thump,[0,2],.70);
        part(hat,[.5,1.5,2.5,3.5],.95);
        line('bass',[0,1,2,3],[root,root+7],.69,.43);
        line('banjo',[.25,.5,.75,1.5,2.25,2.5,2.75,3.5],
          [root+12,root+19,root+16,root+24],.33,.27);
        line('fiddle',[0,.5,1.25,1.5,2.5,3.5],
          [root+31,root+28,root+24,root+31,root+24,root+28],.34,.19);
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

  function wavFile(pcm,filename) {
    const parts = [pcm.buffer];
    const credits = window.patrickSampleCredits;
    if (typeof credits === 'string' && credits.trim()) {
      // RIFF LIST/INFO achter de PCM-data. ICMT bevat de bronvermelding van
      // de hele samplebank. Zijn lengte telt de nulafsluiting, maar niet de vulbyte.
      const utf8 = new TextEncoder();
      const room = 16 * 1024 * 1024 - pcm.byteLength - 22;
      const info = new Uint8Array(22 + Math.min(room, 3 * credits.length));
      const text = info.subarray(20,info.length - 2);
      const n = utf8.encodeInto(credits.replace(/\0/g,' '),text).written + 1;
      const size = 20 + n + n % 2;
      const header = new DataView(info.buffer);
      utf8.encodeInto('LIST',info);
      header.setUint32(4,size - 8,true);
      utf8.encodeInto('INFOICMT',info.subarray(8));
      header.setUint32(16,n,true);
      pcm.setUint32(4,pcm.byteLength + size - 8,true);
      parts.push(info.subarray(0,size));
    }
    return new File(parts, filename, {type:'audio/wav'});
  }

  window.patrickGroove = groove;
  window.patrickWav = wav;
  window.patrickWavFile = wavFile;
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
    return wavFile(pcm,'patrick-mix.wav');
  };
})();
