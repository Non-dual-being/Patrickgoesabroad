'use strict';

// Eigen klanken voor het livebord. De nummers blijven gelijk op bewaarde borden.
// Alle tijden zijn in seconden op een rooster van 120 bpm (één tel = 0,5 s).
(() => {
  const rate = 32000;
  const {sin, exp, tanh, PI} = Math;
  const tau = 2 * PI;
  const hz = midi => 440 * 2 ** ((midi - 69) / 12);
  const drops = [];

  // Smalle frequentieband voor onder meer snaren, adem en klinkers.
  function band(frequency, q) {
    let a, b, gain, u = 0, v = 0;
    function filter(x) {
      const out = gain * x + u;
      u = a * out + v;
      v = b * out - gain * x;
      return out;
    }
    filter.tune = (f, quality) => {
      const w = tau * f / rate, alpha = sin(w) / (2 * quality);
      a = 2 * Math.cos(w) / (1 + alpha);
      b = (alpha - 1) / (1 + alpha);
      gain = alpha / (1 + alpha);
    };
    filter.tune(frequency, q);
    return filter;
  }

  function render(id, seconds, compose) {
    const samples = new Float32Array(Math.round(seconds * rate));
    // Vaste ruis per klank, ook bij het opnieuw openen van een bord.
    let seed = Number(id);
    const noise = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 2147483648) - 1;

    function hit(start, duration, sound, attack = .001, release = .012) {
      const offset = Math.round(start * rate);
      const size = Math.min(Math.round(duration * rate), samples.length - offset);
      for (let i = 0; i < size; i++) {
        const fade = Math.min(1, i / (attack * rate), (size - i - 1) / (release * rate));
        samples[offset + i] += fade * sound(i / rate, i / size);
      }
    }

    function echo(delay, gain) {
      const gap = Math.round(rate * delay);
      let low = 0;
      for (let i = gap; i < samples.length; i++) {
        low += .53 * (samples[i - gap] - low);
        samples[i] += gain * low;
      }
    }

    compose({hit, noise, echo});

    // Verwijder constante spanning, rond luide pieken af en sluit klikvrij af.
    let dc = 0, energy = 0;
    for (let i = 0; i < samples.length; i++) {
      dc += .0035 * (samples[i] - dc);
      const v = (samples[i] - dc) * Math.min(1, i / 30, (samples.length - 1 - i) / 320);
      samples[i] = v;
      energy += v * v;
    }
    const gain = .22 / Math.sqrt(energy / samples.length);
    const pcm = window.patrickWav(samples.length);
    for (let i = 0; i < samples.length; i++) {
      pcm.setInt16(44 + 2 * i, Math.round(30000 * tanh(gain * samples[i])), true);
    }
    return new File([pcm.buffer], 'patrick-drop-' + id + '.wav', {type:'audio/wav'});
  }

  // Pas bij de eerste tik berekenen. Ook een preview en de omgekeerde versie
  // kunnen nadien hetzelfde WAV-bestand gebruiken.
  function drop(id, group, title, seconds, compose) {
    let file;
    drops.push({id, group, title, seconds, make: () => file ??= render(id, seconds, compose)});
  }

  function drum({hit, noise}, start, f, volume, decay = 13) {
    hit(start, 5 / decay, t => {
      const p = tau * (f * t + .86 * (1 - exp(-59 * t)));
      return volume * exp(-decay * t) * (sin(p) + .38 * sin(1.59 * p) * exp(-15 * t)
        + (.18 * sin(3.88 * p) + .45 * noise()) * exp(-121 * t));
    });
  }

  function snare(ctx, start, f, volume) {
    const wires = band(3600, .66);
    drum(ctx, start, f, volume, 23);
    ctx.hit(start, .24, t => volume * (.9 * exp(-18 * t) + .48 * exp(-95 * t))
      * (wires(ctx.noise()) + .24 * ctx.noise()));
  }

  function clap({hit, noise}, start, volume) {
    const palm = band(1120, .95), snap = band(2480, 1.15);
    for (const delay of [0, .009, .021, .034]) {
      const tail = delay === .034;
      hit(start + delay, tail ? .31 : .012, t => volume * exp((tail ? -15 : -125) * t)
        * (palm(noise()) + .66 * snap(noise()) + .1 * noise()), .0004, .003);
    }
  }

  // Synthetische klinkers. Elke stap is [tijd, mondstand, toonhoogte, volume].
  // De drie resonanties van de mond (formanten) glijden tussen de stappen
  // zonder dat de stembanden daarbij opnieuw moeten starten.
  const vowels = {
    aa:[805, 1290, 2800], ee:[490, 2180, 2840], oo:[485, 870, 2460],
    ie:[315, 2610, 3220], oe:[338, 735, 2350], e:[680, 1910, 2660],
    n:[270, 1670, 2540], l:[420, 1160, 2930]
  };
  function voice({hit, noise}, start, steps, volume = 1, breath = 0) {
    const formants = [band(400, 3), band(1400, 9), band(2400, 12)];
    const length = steps[steps.length - 1][0];
    let phase = 0, index = 0, sample = 0;
    hit(start, length, t => {
      while (t >= steps[index + 1][0]) index++;
      const left = steps[index], right = steps[index + 1];
      const u = (t - left[0]) / (right[0] - left[0]);
      if (sample++ % 32 === 0) {
        const from = vowels[left[1]], to = vowels[right[1]];
        for (let j = 0; j < formants.length; j++) {
          const f = from[j] + u * (to[j] - from[j]);
          formants[j].tune(f, f / (130 + 36 * j));
        }
      }
      const pitch = left[2] + u * (right[2] - left[2]);
      phase = (phase + pitch * (1 + .011 * sin(39 * t) + .018 * noise()) / rate) % 1;
      // De stembanden sluiten sneller dan ze opengaan. De eerste milliseconden
      // extra lucht geven een h-klank. Een zuivere klinker begint direct.
      const pulse = phase < .42 ? sin(PI * phase / .42) :
        phase < .56 ? -3 * sin(PI * (phase - .42) / .14) : 0;
      const air = breath ? Math.min(1, Math.max(0, 1.75 * (1 - t / breath))) : 0;
      const x = (1 - air) * pulse + (.06 + 2.8 * air) * noise();
      const amp = (left[3] ?? 1) * (1 - u) + (right[3] ?? 1) * u;
      return volume * amp * (.82 * formants[0](x) + .68 * formants[1](x) + .39 * formants[2](x));
    }, .007, .023);
  }

  function call(ctx, start, duration, vowel, from, to, volume) {
    voice(ctx, start, [[0, vowel, from], [.53 * duration, vowel, (from + to) / 2 + 16],
      [duration, vowel, to, .2]], volume * .41, .058);
  }

  drop('01', 'Drums', 'Clubkick', .5, ({hit, noise}) => {
    hit(0, .5, t => {
      const p = tau * (48 * t + 2.9 * (1 - exp(-52 * t)) + .4 * (1 - exp(-320 * t)));
      return exp(-8 * t) * tanh(1.72 * sin(p) + .46 * sin(2 * p) + .39 * noise() * exp(-245 * t));
    });
  });

  drop('02', 'Drums', 'Snare', .25, ctx => {
    snare(ctx, 0, 187, 1);
    ctx.echo(.026, .18);
  });

  drop('03', 'Drums', 'Hi-hats', .5, ({hit, noise}) => {
    const metal = band(8450, 1.58);
    for (const [pos, decay, volume] of [[0, 67, 1], [.14, 88, .53], [.25, 16, .86]]) {
      hit(pos, .25, t => {
        const ring = sin(tau * 5041 * t) * sin(tau * 2033 * t) + sin(tau * 7435 * t);
        return volume * exp(-decay * t) * metal(noise() + .25 * ring);
      });
    }
  });

  drop('04', 'Drums', 'Handklap', .5, ctx => {
    clap(ctx, 0, 1);
    clap(ctx, .016, .6);
    ctx.echo(.042, .26);
    ctx.echo(.069, .19);
  });

  drop('05', 'Drums', 'Koebel', .5, ({hit, noise}) => {
    hit(0, .48, t => {
      const clang = tanh(2.6 * sin(tau * 542 * t)) + tanh(2.2 * sin(tau * 806 * t));
      return clang * (.66 * exp(-10 * t) + exp(-98 * t)) + noise() * exp(-170 * t);
    });
  });

  drop('06', 'Drums', 'Conga’s', 1, ctx => {
    drum(ctx, 0, 185, 1);
    drum(ctx, .266, 324, .61, 38);
    drum(ctx, .375, 267, .88, 16);
    drum(ctx, .625, 253, .48, 21);
    drum(ctx, .75, 181, 1);
  });

  drop('07', 'Drums', 'Tromgeroffel', 2, ctx => {
    for (let i = 0; i < 32; i++) {
      if ((i < 16 && i % 4) || (i < 24 && i % 2)) continue;
      snare(ctx, i / 16, 160 + i * 4, (.35 + i / 48) * (i % 4 ? .74 : 1));
    }
  });

  drop('08', 'Drums', 'Tomfill', 1, ctx => {
    [177, 175, 141, 0, 114, 110, 82].forEach((f, i) => {
      if (f) drum(ctx, i / 8, f, i % 2 ? .54 : 1, 10);
    });
    ctx.echo(.052, .23);
  });

  drop('09', 'Drums', 'Stadion', 2, ctx => {
    for (const pos of [0, .375, .75, 1]) {
      drum(ctx, pos, 74, 1, 15);
      drum(ctx, pos + .023, 92, .57, 14);
    }
    for (const delay of [0, .017, .039, .077]) {
      clap(ctx, .5 + delay, .95);
      clap(ctx, 1.5 + delay, 1.12);
      call(ctx, 1.5 + delay, .3, 'ee', 173 + 510 * delay, 143 + 329 * delay, 2.3);
    }
    ctx.echo(.095, .47);
    ctx.echo(.143, .29);
  });

  // De fase van de twee blazers volgt dezelfde buiging. De tweede stem
  // blijft een paar cent hoger, zodat de klank lichtjes zweeft.
  function brass({hit, noise}, start, duration, f, volume, bend = 0) {
    let p = 0;
    hit(start, duration, (t, u) => {
      p += tau * f / rate * (1 - .09 * exp(-115 * t) + bend * u ** 4 + .005 * sin(36 * t));
      const bite = 1.3 + .8 * exp(-19 * t);
      return volume * (sin(p + bite * sin(p)) + .61 * sin(1.005 * p + .92 * sin(2.01 * p))
        + .43 * sin(2 * p) + .42 * tanh(3 * sin(p) + 1.7 * sin(3 * p)) + .09 * noise() * exp(-21 * t));
    }, .007, Math.min(.058, duration * .36));
  }

  drop('10', 'DJ FX', 'Airhorn', 1.5, ctx => {
    for (const [pos, duration] of [[0, .13], [.25, .13], [.5, .61]]) {
      brass(ctx, pos, duration, 467, 1, -.18);
      brass(ctx, pos, duration, 349, .72, -.19);
      brass(ctx, pos, duration, 936, .41, -.18);
    }
    ctx.echo(.125, .32);
  });

  // De naald leest een zelfgemaakte klank op een veranderlijke snelheid.
  // Eerst een korte kras heen en terug, daarna twee varianten met een akkoord.
  drop('11', 'DJ FX', 'Scratch', 1, ({hit, noise}) => {
    for (const [pos, duration, speed] of [[0, .25, 1], [.25, .25, 1.35], [.5, .125, 1.68], [.625, .375, .83]]) {
      hit(pos, duration, (t, u) => {
        const x = speed * duration * (1 - Math.cos(tau * u)) / tau;
        const p = tau * (159 * x + 461 * x * x);
        const rasp = sin(4 * p) + .82 * sin(6 * p + sin(p)) + .26 * sin(9 * p);
        return (rasp + .42 * noise()) * Math.abs(sin(tau * u)) * (.68 + .32 * sin(277 * x));
      });
    }
  });

  function record(p) {
    return sin(p) + sin(1.5 * p) + sin(1.778 * p) + .58 * sin(3.564 * p) + .36 * sin(5.334 * p);
  }

  drop('12', 'DJ FX', 'Backspin', 1, ({hit, noise, echo}) => {
    const hiss = band(5800, .9);
    hit(0, .92, (t, u) => {
      const x = 1.78 * (1 - u) ** 3;
      const groove = exp(-24 * (x % .125));
      return (1 - u) ** .42 * (groove * record(tau * 221 * x) + .48 * sin(tau * 603 * x)
        + (.4 + .7 * groove) * hiss(noise()));
    });
    echo(.061, .31);
  });

  drop('13', 'DJ FX', 'Basdrop', 2, ctx => {
    drum(ctx, 0, 68, 1.1, 10);
    ctx.hit(0, 2, (t, u) => {
      const p = tau * (35 * t + 53 * (1 - exp(-3.2 * t)));
      return (1 - u * u) * tanh(1.6 * sin(p) + .52 * sin(2 * p) + .28 * sin(3 * p));
    });
  });

  drop('14', 'DJ FX', 'Riser', 2, ({hit, noise}) => {
    let low = 0, p = 0;
    hit(0, 2, (t, u) => {
      low += (.03 + .71 * u * u) * (noise() - low);
      p += tau * 92 * 2 ** (4 * u) / rate;
      const tremolo = .8 + .2 * sin(tau * (4 * t + 3 * t * t));
      return (.2 + u ** 1.7) * tremolo * (low + .22 * (sin(p) + sin(1.014 * p) + sin(2 * p)));
    });
  });

  drop('15', 'DJ FX', 'Plaatstop', 1, ({hit, noise}) => {
    hit(0, .87, (t, u) => {
      const x = t * (1 - u + u * u / 3);
      const p = tau * 165 * x;
      return (1 - u ** 3) * (record(p) + .61 * sin(.5 * p) + noise() * exp(-21 * (x % .125)));
    });
    hit(.86, .11, t => (sin(tau * 312 * t) + noise()) * exp(-74 * t));
  });

  drop('16', 'DJ FX', 'Funkblazers', 1, ctx => {
    for (const [pos, duration, shift] of [[0, .11, 0], [.188, .095, -1], [.375, .29, 0]]) {
      for (const note of [48, 58, 64, 69]) {
        brass(ctx, pos, duration, hz(note + shift), 1, duration > .2 ? -.43 : 0);
      }
    }
    ctx.echo(.081, .25);
  });

  drop('17', 'DJ FX', 'Publieksfluit', 1.5, ({hit, noise, echo}) => {
    for (const [start, duration, bend] of [[0, .35, 560], [.39, .74, -680]]) {
      let p = 0;
      hit(start, duration, (t, u) => {
        p += tau / rate * (bend > 0 ? 1160 + bend * u : 1700 + bend * u * u);
        return (sin(p + .39 * sin(57 * t)) + .08 * noise()) * (1 - .29 * u);
      }, .03, .14);
    }
    echo(.138, .36);
  });

  drop('18', 'DJ FX', 'Hé ho!', 1.5, ctx => {
    for (const f of [172, 190, 228]) {
      call(ctx, (f - 172) / 1800, .31, 'ee', f, f * 1.19, 1);
      call(ctx, .5 + (f - 172) / 1700, .39, 'oo', f, f * .68, 1);
    }
    ctx.echo(.055, .38);
    ctx.echo(.25, .28);
  });

  // Arcade. Een korte reeks oneven boventonen voor de blokgolf en
  // inharmonische boventonen voor de metalen contacten van de flipperkast.
  function chip({hit}, start, duration, note, volume = 1) {
    const f = tau * hz(note);
    hit(start, duration, (t, u) => {
      const p = t * f;
      return volume * (1 - .39 * u) * (sin(p) + .33 * sin(3 * p) + .2 * sin(5 * p) + .14 * sin(7 * p));
    }, .001, .007);
  }

  function ping({hit}, start, f, volume, decay) {
    hit(start, 5 / decay, t => {
      const p = tau * f * t;
      return volume * exp(-decay * t) * (sin(p) + .45 * sin(2.69 * p) * exp(-14 * t)
        + .32 * sin(4.05 * p) * exp(-37 * t));
    });
  }

  drop('19', 'Arcade', 'Power-up', 1, ctx => {
    [60, 67, 72, 76, 71, 79, 83, 88].forEach((note, i) => chip(ctx, i / 16, .055, note));
    chip(ctx, .5, .31, 91);
    chip(ctx, .5, .31, 76, .68);
    ctx.echo(.09375, .3);
  });

  drop('20', 'Arcade', 'Laser', .5, ({hit, echo}) => {
    hit(0, .33, t => {
      const p = tau * (99 * t + 119 * (1 - exp(-27 * t)));
      return exp(-8 * t) * (sin(p) + .44 * sin(2 * p + sin(1.47 * p)));
    });
    echo(.078, .52);
  });

  drop('21', 'Arcade', 'Muntjes', .75, ctx => {
    for (const pos of [0, .125, .25]) {
      ping(ctx, pos, 1341 + pos * 1100, .82, 25);
      ping(ctx, pos + .027, 1820 + pos * 1400, 1, 13);
    }
  });

  drop('22', 'Arcade', 'Eindbaas', 1.5, ctx => {
    [38, 39, 38, 33, 32, 26].forEach((note, i) => {
      const start = i * .25;
      drum(ctx, start, 71, 1, 18);
      chip(ctx, start, .21, note, .71);
      chip(ctx, start + .125, .078, note + 19, .48);
      ctx.hit(start, .24, t => sin(tau * hz(note) * t + 3 * sin(503 * t)) * exp(-13 * t));
    });
  });

  drop('23', 'Arcade', 'Flipperkast', 1, ctx => {
    for (const [pos, f] of [[0, 918], [.184, 1167], [.312, 892], [.39, 1455], [.625, 1960]]) {
      drum(ctx, pos, 228, .72, 57);
      ping(ctx, pos + .014, f, 1, 15);
      ping(ctx, pos + .018, f * 1.013, .59, 12);
    }
    ctx.echo(.041, .2);
  });

  drop('24', 'Arcade', 'Game over', 1.5, ctx => {
    [72, 67, 66, 63, 61].forEach((note, i) => {
      chip(ctx, i / 8, .104, note);
      chip(ctx, i / 8, .104, note - 17, .7);
    });
    ctx.hit(.625, .75, (t, u) => {
      const p = tau * 148 * t * (1 - .27 * u) + .73 * sin(44 * t);
      return tanh(2.6 * sin(p) + 1.4 * sin(2.062 * p)) * (1 - u * u);
    });
  });

  drop('25', 'Arcade', 'Springveer', 1, ({hit}) => {
    hit(0, .91, t => {
      const p = tau * 318 * t + 47 * sin(39 * t) * exp(-3.9 * t);
      return exp(-3.9 * t) * (sin(p) + .33 * sin(2 * p) + .19 * sin(5.42 * p));
    });
  });

  drop('26', 'Arcade', 'Teleport', 1, ({hit, echo}) => {
    for (const base of [104, 208, 416]) {
      let p = 0;
      hit(0, .86, (t, u) => {
        p += tau * base * 2 ** (3 * u) / rate;
        return (sin(p) + .39 * sin(1.019 * p)) * (.63 + .37 * sin(tau * (18 * t - 8 * t * t)));
      }, .024, .17);
    }
    echo(.0625, .41);
  });

  drop('27', 'Arcade', 'Jackpot', 2, ctx => {
    [72, 81, 76, 84, 79, 86, 81, 88].forEach((n, i) => {
      chip(ctx, i / 8, .096, n, .7);
      ping(ctx, i / 8, hz(n), 1, 12);
    });
    for (const n of [60, 67, 76, 84]) {
      chip(ctx, 1, .123, n, .67);
      ping(ctx, 1.25, hz(n), 1, 6);
    }
    ctx.echo(.125, .23);
  });

  drop('28', 'Vakantie', 'Patrickje', 1, ({hit, noise}) => {
    const puff = band(464, .78);
    for (const [pos, duration, f] of [[0, .13, 119], [.16, .48, 77], [.78, .16, 158]]) {
      let p = 0;
      hit(pos, duration, (t, u) => {
        p += tau * f / rate * (1.21 - .65 * u + .19 * sin(94 * t) + .71 * noise());
        const rasp = tanh(4.2 * sin(p) + 1.6 * sin(2 * p) + 1.3 * puff(noise()));
        return (.72 + .28 * sin(123 * t)) * (rasp + .11 * noise()) * (1 - .63 * u);
      }, .003, .064);
    }
  });

  drop('29', 'Vakantie', 'Gele route', 1.5, ctx => {
    // Vier stappen de verkeerde kant op en een verbaasde trombone.
    [65, 69, 72, 76].forEach((n, i) => {
      const start = i * .1875;
      drum(ctx, start, 118, 1, 38);
      ping(ctx, start, hz(n), .7, 23);
    });
    brass(ctx, .75, .19, 278, .61);
    brass(ctx, 1, .49, 246, .73, -.57);
  });

  drop('30', 'Vakantie', 'Pompiers', 2, ({hit, echo}) => {
    let p = 0;
    for (let i = 0; i < 4; i++) {
      hit(.5 * i, .5, (t, u) => {
        const pass = tanh((i + u - 2) * 2);
        p += tau * (i % 2 ? 435 : 488) * (1 - .065 * pass) / rate;
        return (sin(p) + .52 * sin(2 * p) + .32 * sin(3 * p)) / (1 + pass * pass);
      }, .009, .02);
    }
    echo(.082, .32);
  });

  drop('31', 'Vakantie', 'Speelauto', 1.5, ({hit, noise}) => {
    for (const pos of [0, .166]) {
      hit(pos, .113, t => sin(3012 * t) + sin(3819 * t) + .44 * sin(6033 * t));
    }
    let p = 0;
    hit(.2, 1.28, (t, u) => {
      const revs = 83 + 280 * u - 186 * Math.max(0, u - .61) * 3;
      p += tau * revs / rate;
      return (sin(p) + .63 * sin(3.01 * p) + .64 * sin(5 * p) + .33 * noise())
        * (1 - .43 * u) * (.77 + .23 * sin(99 * t));
    }, .078, .27);
    hit(.94, .33, t => .5 * sin(tau * (1720 * t - 798 * t * t) + sin(87 * t)), .02, .084);
  });

  drop('32', 'Vakantie', 'Slappe lach', 1.5, ctx => {
    for (const [start, pitch, volume] of [[0, 331, 1], [.19, 286, .89], [.36, 290, .91],
      [.56, 254, .71], [.92, 317, .65], [1.13, 236, .51]]) {
      call(ctx, start, .172, 'aa', pitch, .63 * pitch, volume);
    }
    ctx.echo(.047, .25);
  });

  drop('33', 'Vakantie', 'Bommetje', 1.5, ctx => {
    drum(ctx, 0, 67, 1.26, 10);
    const wash = band(1273, .61);
    ctx.hit(.015, 1.43, t => (wash(ctx.noise()) + .23 * ctx.noise()) * exp(-2.87 * t), .068, .14);
    for (let i = 0; i < 52; i++) {
      const start = .12 + .59 * (1 + ctx.noise()), f = 1140 + 860 * ctx.noise();
      ctx.hit(start, .087, t => .36 * sin(tau * f * (t + 8 * t * t)) * exp(-49 * t), .003);
    }
  });

  drop('34', 'Vakantie', 'Santé!', 1.5, ctx => {
    for (const [pos, f] of [[0, 1241], [.038, 1482], [.5, 1778], [.513, 1973]]) {
      ping(ctx, pos, f, .86, 5);
      ping(ctx, pos, f * 1.006, .49, 6);
      ctx.hit(pos, .044, t => ctx.noise() * exp(-98 * t));
    }
    ctx.echo(.037, .28);
  });

  drop('35', 'Vakantie', 'Bergecho', 2, ctx => {
    call(ctx, 0, .23, 'oo', 198, 236, 1);
    call(ctx, .207, .173, 'ee', 389, 407, .8);
    call(ctx, .364, .33, 'aa', 284, 217, .95);
    ctx.echo(.064, .23);
    ctx.echo(.5, .61);
  });

  drop('36', 'Vakantie', 'Campingbal', 2, ctx => {
    // Een walsje op een licht ontstemde accordeon.
    function reed(start, note, duration, volume) {
      const f = tau * hz(note);
      ctx.hit(start, duration, t => {
        const p = t * f;
        return volume * (sin(p) + .62 * sin(1.012 * p) + .36 * sin(2 * p)
          + .23 * sin(3 * p) + .12 * sin(5 * p)) * (1 + .11 * sin(36 * t));
      }, .014, .039);
    }
    [43, 48].forEach((n, i) => {
      reed(i, n, .24, 1);
      const chord = i ? [55, 60, 64] : [53, 59, 62];
      for (const key of chord) {
        reed(i + 1 / 3, key, .17, .35);
        reed(i + 2 / 3, key, .17, .35);
      }
    });
    [71, 74, 77, 76, 79, 72].forEach((n, i) => reed(i / 3, n, .27, .73));
  });

  drop('37', 'Kreten', 'Hie-hie!', .75, ctx => {
    voice(ctx, 0, [[0, 'ie', 372], [.067, 'ie', 537], [.15, 'ie', 483, .86], [.187, 'ie', 431, .1]], 1, .051);
    voice(ctx, .231, [[0, 'ie', 435], [.09, 'ie', 653], [.146, 'ie', 635],
      [.247, 'ie', 520, .81], [.306, 'ie', 378, .1]], 1.3, .047);
    ctx.echo(.075, .27);
  });

  drop('38', 'Kreten', 'Woo!', 1, ctx => {
    voice(ctx, 0, [[0, 'oe', 216, .45], [.075, 'oe', 391], [.21, 'oe', 496],
      [.365, 'oe', 472], [.51, 'oe', 375, .7], [.585, 'oe', 273, .1]]);
    ctx.echo(.073, .28);
    ctx.echo(.168, .23);
  });

  drop('39', 'Kreten', 'Yeah!', .75, ctx => {
    voice(ctx, 0, [[0, 'ie', 166, .57], [.078, 'ie', 242], [.172, 'e', 286],
      [.31, 'aa', 228], [.46, 'aa', 166, .68], [.54, 'aa', 144, .12]]);
    ctx.echo(.081, .35);
  });

  drop('40', 'Kreten', 'Oh nee!', 1.25, ctx => {
    voice(ctx, 0, [[0, 'oo', 236], [.106, 'oo', 330], [.272, 'oe', 263, .5]]);
    voice(ctx, .326, [[0, 'n', 208, .3], [.124, 'n', 228, .42], [.147, 'ee', 255],
      [.374, 'ee', 192], [.578, 'ee', 151, .82], [.727, 'ie', 129, .18]]);
    ctx.echo(.044, .24);
  });

  drop('41', 'Kreten', 'Hé!', .5, ctx => {
    voice(ctx, 0, [[0, 'e', 153], [.081, 'e', 193], [.164, 'ee', 234], [.294, 'ie', 182, .36]], 1, .068);
    ctx.echo(.056, .28);
  });

  drop('42', 'Kreten', 'Aha!', .75, ctx => {
    voice(ctx, 0, [[0, 'aa', 168], [.086, 'aa', 174], [.154, 'aa', 162, .61]]);
    voice(ctx, .181, [[0, 'aa', 180], [.174, 'aa', 277], [.283, 'aa', 291], [.4, 'aa', 252, .17]], 1.14, .094);
    ctx.echo(.042, .18);
  });

  drop('43', 'Kreten', 'Olé!', 1, ctx => {
    for (const shift of [0, 29, 47]) {
      voice(ctx, shift / 1250, [[0, 'oo', 173 + shift], [.21, 'oo', 181 + shift],
        [.255, 'l', 210 + shift, .62], [.306, 'l', 229 + shift, .62], [.37, 'ee', 242 + shift],
        [.542, 'ee', 237 + shift], [.695, 'ie', 201 + shift, .13]]);
    }
    ctx.echo(.117, .36);
  });

  drop('44', 'Kreten', 'Oei!', .5, ctx => {
    voice(ctx, 0, [[0, 'oe', 222], [.133, 'oe', 379], [.213, 'ie', 436],
      [.315, 'ie', 246, .72], [.373, 'ie', 174, .1]]);
    ctx.echo(.043, .2);
  });

  drop('45', 'Kreten', 'Wauw!', 1, ctx => {
    voice(ctx, 0, [[0, 'oe', 131, .42], [.113, 'oe', 149], [.191, 'aa', 211],
      [.326, 'aa', 226], [.486, 'oo', 175], [.63, 'oe', 111, .36]]);
    ctx.echo(.082, .32);
  });

  window.patrickDrops = drops;
})();
