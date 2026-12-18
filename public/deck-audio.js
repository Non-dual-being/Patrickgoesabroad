'use strict';

(() => {
  const hz = 32000;
  const tau = 2 * Math.PI;
  const level = percent => Math.max(0, Math.min(1, percent / 100));
  // Een lus kan hooguit een achtste noot stilte nodig hebben. Ook bij
  // de heliumstem (1,65x) moet daarvoor ruimte in dezelfde buffer zijn.
  const slowest = 60;
  const padding = Math.ceil(hz * 1.65 * 30 / slowest) + 2;
  const clampTempo = bpm => Math.min(190,Math.max(slowest,bpm));

  // Originele geluiden, met lengtes op een rooster van 120 bpm.
  function sample(name) {
    const seconds = {toot:1, horn:1, boing:1, clap:1, kick:.5, hat:.25, whistle:1, bubbles:1, siren:2}[name];
    if (!seconds) throw new Error('Onbekend geluid');
    const data = new Float32Array(seconds * hz);
    let phase = 0, last = 0, seed = 123;
    for (let i = 0; i < data.length; i++) {
      const t = i / hz;
      const noise = ((seed = (1664525 * seed + 1013904223) >>> 0) / 2147483648) - 1;
      const high = noise - last;
      last = noise;
      let y;
      switch (name) {
        case 'toot':
          phase += tau / hz * (61 + 40 * Math.exp(-4*t) + 10*Math.sin(74*t) + 14*noise);
          y = Math.tanh(3*Math.sin(phase) + Math.sin(2*phase) + .4*noise)
            * (.72 + .26*Math.sin(83*t)) * Math.exp(-2*t);
          break;
        case 'horn': {
          const u = t < .3 ? t : t - .3;
          const f = tau * (t < .3 ? 468 : 392) * u;
          y = (Math.sin(f) + .53*Math.sin(f*1.25) + .35*Math.sin(2*f))
            * Math.min(1, 180*u) * Math.exp(-(t < .3 ? 14 : 6)*u);
          break;
        }
        case 'boing':
          phase += tau / hz * (275 + 180*Math.sin(44*t)*Math.exp(-2*t));
          y = (Math.sin(phase) + .18*Math.sin(phase*3))*Math.exp(-4*t);
          break;
        case 'clap':
          y = (noise + .28*high + .3*Math.sin(tau*950*t)) *
            (t < .042 ? Math.exp(-210*(t%.014)) : Math.exp(-24*(t-.042)));
          break;
        case 'kick':
          phase = tau * (53*t + 2.55*(1-Math.exp(-46*t)));
          y = (Math.sin(phase) + .22*Math.sin(2*phase))*Math.exp(-11*t);
          break;
        case 'hat':
          y = (high + .25*Math.sin(tau*6437*t)) * Math.exp(-48*t);
          break;
        case 'whistle':
          phase += tau / hz * (690 + 760*Math.sin(Math.PI*t) + 18*Math.sin(48*t));
          y = Math.sin(phase)*Math.sin(Math.PI*t);
          break;
        case 'bubbles': {
          const u = t % .25, f = [430,610,530,840][Math.floor(t*4)];
          y = Math.sin(tau*(f*u+1700*u*u))*Math.exp(-22*u);
          break;
        }
        case 'siren':
          phase += tau / hz * (Math.floor(t*2)%2 ? 466 : 622);
          y = Math.sin(phase) + .24*Math.sin(3*phase);
          break;
      }
      data[i] = y;
    }
    return data;
  }

  async function decode(load) {
    const blob = await (typeof load === 'function' ? load() : load);
    if (!blob?.size || blob.size > 16*1024*1024) throw new Error('Geen audio');
    const decoder = new OfflineAudioContext(1, 1, hz);
    const sound = await decoder.decodeAudioData(await blob.arrayBuffer());
    if (!sound.length || sound.duration > 180.25) throw new Error('Te lang');
    const data = sound.getChannelData(0);
    if (sound.numberOfChannels > 1) {
      for (let c = 1; c < sound.numberOfChannels; c++) {
        const channel = sound.getChannelData(c);
        for (let i = 0; i < data.length; i++) data[i] += channel[i];
      }
      for (let i = 0; i < data.length; i++) data[i] /= sound.numberOfChannels;
    }
    return data;
  }

  // Eén kanaal 16-bit. Bij hardware die 32 kHz weigert past ook 180 seconden in 16 MB.
  function wave(take) {
    const stride = Math.ceil(take.rate / 44100);
    const rate = Math.round(take.rate / stride);
    const count = Math.min(Math.floor(take.frames / stride), rate*180);
    const pcm = window.patrickWav(count);
    if (rate !== hz) {
      pcm.setUint32(24, rate, true);
      pcm.setUint32(28, rate * 2, true);
    }
    let k = 0, j = 0, sum = 0;
    for (const block of take.blocks) {
      for (let i = 0; i < block.length && k < count; i++) {
        sum += block[i];
        if (++j < stride) continue;
        const edge = Math.min(1,k/64,(count-1-k)/128);
        pcm.setInt16(44 + 2*k++, Math.round(32767 * edge * Math.max(-1, Math.min(1, sum/stride))), true);
        sum = j = 0;
      }
    }
    return window.patrickWavFile(pcm,'patrick-live.wav');
  }

  window.patrickDeckAudio = function({onPad, onBeat, onTick, onTake, onError}) {
    let ctx, bus, master, take, worklet, destroyed = false;
    let bass, treble, analyser;
    let sweep = 0, paths, snap = false;
    const meterData = new Float32Array(2048);
    const settings = {master:85,bass:0,treble:0};
    const cache = new Map(), loading = new Map(), voices = new Map();
    const backing = 'beat';

    function mix(values) {
      for (const key of Object.keys(settings)) {
        const n = values[key];
        if (!Number.isFinite(n)) continue;
        settings[key] = key === 'master' ? Math.min(100, Math.max(0,n)) : Math.min(12, Math.max(-12,n));
      }
      if (!ctx || destroyed) return;
      const now = ctx.currentTime;
      bus.gain.setTargetAtTime(.2 * settings.master / 85, now, .012);
      bass.gain.setTargetAtTime(settings.bass, now, .012);
      treble.gain.setTargetAtTime(settings.treble, now, .012);
    }

    // Drie vaste paden, zodat de middenstand het onbewerkte signaal geeft
    // en ook een snelle wisseling tussen hoog- en laagdoorlaat soepel klinkt.
    function filter(value,initial = false) {
      if (!Number.isFinite(value)) return;
      sweep = Math.max(-100,Math.min(100,value));
      if (!paths || destroyed) return;
      const now = ctx.currentTime;
      const set = (param,x) => {
        if (initial) param.value = x;
        else param.setTargetAtTime(x,now,.01);
      };
      for (const {bank,send,fx} of paths) {
        const selected = Math.sign(sweep) === bank;
        if (selected && fx) {
          const top = ctx.sampleRate / 2;
          const cut = bank < 0 ? top * (90 / top) ** (-sweep/100) : 20 * (Math.min(top*.8,6500) / 20) ** (sweep/100);
          set(fx.frequency,cut);
        }
        set(send.gain,selected ? 1 : 0);
      }
    }

    // Rond uitsluitend rekenruis bij een telgrens af. Zo valt een tik precies
    // op de tel niet door Math.ceil een halve tel te laat.
    function cycles(v,now,period = v.beat) {
      const n = Math.max(0,now - v.start) / period;
      return Math.abs(n - Math.round(n)) < 1e-9 ? Math.round(n) : n;
    }
    function performance() {
      const music = voices.get(backing);
      const now = ctx?.currentTime || 0, pads = {};
      for (const [i,v] of voices) {
        if (i === backing || i === -1 || v.start == null) continue;
        const phase = cycles(v,now,v.period);
        pads[i] = v.loop ? phase % 1 : Math.min(1,phase);
      }
      return {bpm:music?.bpm ?? 0,position:music?.start != null ? cycles(music,now) : 0,pads};
    }

    function meter() {
      let peak = 0, step = -1;
      if (destroyed || ctx?.state !== 'running') return {peak,step};
      analyser.getFloatTimeDomainData(meterData);
      for (const sample of meterData) peak = Math.max(peak,Math.abs(sample));
      const music = voices.get(backing);
      if (music?.start != null && ctx.currentTime >= music.start) {
        step = Math.floor(cycles(music,ctx.currentTime)) % 4;
      }
      return {peak:Math.min(1,peak),step};
    }

    async function ready() {
      if (!ctx) {
        try { ctx = new AudioContext({sampleRate:hz, latencyHint:'interactive'}); }
        catch { ctx = new AudioContext(); }
        bus = ctx.createGain();
        bus.gain.value = .2 * settings.master / 85;
        bass = ctx.createBiquadFilter();
        bass.type = 'lowshelf'; bass.frequency.value = 180; bass.gain.value = settings.bass;
        treble = ctx.createBiquadFilter();
        treble.type = 'highshelf'; treble.frequency.value = 3500; treble.gain.value = settings.treble;
        analyser = ctx.createAnalyser();
        analyser.fftSize = meterData.length;
        master = ctx.createWaveShaper();
        // Luide pieken van meerdere tegels rond af, met een lineair midden.
        master.curve = Float32Array.from({length:4097}, (_,i) => {
          const x = (i / 2048 - 1)*5;
          return Math.abs(x) < .7 ? x : Math.sign(x)*(.7 + .28*Math.tanh((Math.abs(x)-.7)/.28));
        });
        bus.connect(bass).connect(treble);
        paths = [-1,0,1].map(bank => {
          const send = ctx.createGain();
          const fx = bank ? ctx.createBiquadFilter() : null;
          if (fx) {
            fx.type = bank < 0 ? 'lowpass' : 'highpass';
            fx.Q.value = -3; // Vlakke respons tot de kantelfrequentie.
            treble.connect(fx);
          }
          (fx || treble).connect(send).connect(master);
          return {bank,send,fx};
        });
        filter(sweep,true);
        master.connect(ctx.destination);
        master.connect(analyser);
      }
      if (ctx.state !== 'running') await ctx.resume();
    }

    async function buffer(key, load, reverse) {
      const id = key + (reverse ? ':reverse' : '');
      const cached = cache.get(id);
      if (cached) {
        cache.delete(id); cache.set(id, cached);
        return cached;
      }
      // Ook bij heel snel achter elkaar tikken hoeft een bestand maar één keer te laden.
      if (loading.has(id)) return loading.get(id);
      const job = prepare(id,key,load,reverse);
      loading.set(id,job);
      try { return await job; }
      finally { loading.delete(id); }
    }

    async function prepare(id,key,load,reverse) {
      const beat = key.startsWith('beat:');
      const data = beat ? window.patrickGroove(key.slice(5)) :
        key.startsWith('fx:') ? sample(key.slice(3)) : await decode(load);
      if (destroyed) return;
      if (reverse) data.reverse();
      let power = 0, peak = 0;
      for (let i = 0; i < data.length; i++) {
        peak = Math.max(peak, Math.abs(data[i]));
        power += data[i]**2;
      }
      const gain = Math.min(5, .15 / Math.sqrt(power/data.length), .86 / peak);
      const sound = ctx.createBuffer(1, data.length + (beat ? 0 : padding), hz);
      const mono = sound.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        mono[i] = data[i]*gain*(beat ? 1 : Math.min(1, i/56, (data.length-1-i)/112));
      }
      // De oudste buffers vervallen eerst. Een spelende bron houdt zijn eigen buffer vast.
      const entry = {sound,seconds:data.length/hz};
      cache.set(id,entry);
      let samples = 0;
      for (const b of cache.values()) samples += b.sound.length;
      while (samples > hz*300) {
        const first = cache.keys().next().value;
        samples -= cache.get(first).sound.length; cache.delete(first);
      }
      return entry;
    }

    function output(v, effect) {
      const src = v.node, out = v.output;
      if (effect === 'phone') {
        const phone = ctx.createBiquadFilter();
        phone.type = 'bandpass'; phone.frequency.value = 1400; phone.Q.value = .8;
        src.connect(phone).connect(out);
      } else if (effect === 'robot') {
        const mod = ctx.createGain(), oscillator = v.oscillator = ctx.createOscillator();
        oscillator.frequency.value = 68;
        mod.gain.value = 0;
        oscillator.connect(mod.gain);
        oscillator.start();
        src.connect(mod).connect(out);
      } else {
        src.connect(out);
        if (effect === 'echo') {
          for (let n = 1; n <= 3; n++) {
            const tap = ctx.createDelay(1), fade = ctx.createGain();
            tap.delayTime.value = n*.22; fade.gain.value = .55**n;
            src.connect(tap).connect(fade).connect(out);
          }
        }
      }
      out.connect(bus);
    }

    function retire(v) {
      if (!v.node) return;
      clearTimeout(v.tail);
      const node = v.node, out = v.output, at = ctx.currentTime;
      node.onended = null;
      out.gain.cancelScheduledValues(at);
      out.gain.setTargetAtTime(0, at, .002);
      if (v.start != null) node.stop(v.start > at ? at : at + .012);
      v.oscillator?.stop(at + .012);
      setTimeout(() => { out.disconnect(); node.disconnect(); }, 40);
      v.start = v.node = v.output = v.oscillator = null;
    }
    function stopPad(i) {
      const v = voices.get(i);
      if (!v) return;
      voices.delete(i);
      retire(v);
      if (i === backing) onBeat('none'); else onPad(i,false);
    }

    function startNode(i,v,at,end) {
      const {sound,seconds} = v.audio;
      const src = v.node = ctx.createBufferSource();
      v.output = ctx.createGain();
      v.output.gain.value = level(v.volume);
      src.buffer = sound;
      src.loop = v.loop;
      output(v,v.effect);
      const ended = () => { if (v.node === src) stopPad(i); };
      src.onended = () => {
        if (v.effect === 'echo') v.tail = setTimeout(ended,680);
        else ended();
      };
      // Compenseer afronding naar hele samples zonder de afwijking bij elke lus te herhalen.
      src.playbackRate.value = end / v.period;
      if (v.loop) {
        src.loopEnd = end;
        src.start(at);
      } else src.start(at,0,seconds);
      v.start = at;
    }

    // Eén afspeelklok voor het hele bord. Web Audio herhaalt de buffer zelf,
    // ook wanneer het tabblad weinig tijd krijgt van de browser.
    function launch(i,v) {
      const music = voices.get(backing);
      const {seconds} = v.audio;
      let at = ctx.currentTime, end = seconds;
      const speed = v.effect === 'chipmunk' ? 1.65 : v.effect === 'giant' ? .68 : 1;
      v.period = seconds / speed;
      if (i === backing) {
        v.beat = 60 / v.bpm;
        v.period = 16 * v.beat;
        at += .02;
      } else if (i !== -1 && v.loop && music?.start != null) {
        const unit = music.beat / 2;
        const drum = /^(fx:(hat|clap|kick)|drop:0[1-9])$/.test(v.source) && speed === 1;
        // De drums zijn gemaakt op 120 bpm. Muziek uit de platenkoffer past
        // naadloos op hele tellen, bij voorkeur in blokken van vier. Beperk
        // de snelheidswijziging, zeker als er al een stemeffect actief is.
        const sample = v.source.startsWith('sample:');
        let count = drum ? seconds * 4 : Math.max(1,Math.ceil(v.period / unit - .0001));
        if (sample) {
          const beats = v.period / music.beat;
          const match = [4,2,1].map(n=>n*Math.round(beats/n)).find(n=>n>0 && Math.abs(beats/n-1)<=.135);
          count = 2 * (match || Math.max(1, Math.round(beats)));
        }
        v.period = count * unit;
        if (!drum && !sample) end = Math.max(seconds,Math.round(hz * v.period * speed) / hz);
        const grid = count % 2 ? unit : music.beat;
        at = music.start + Math.ceil(cycles(music,at,grid)) * grid;
      } else if (i !== -1 && snap && music?.start != null) {
        const grid = music.beat / 2;
        at = music.start + Math.ceil(cycles(music,at,grid)) * grid;
      }
      startNode(i,v,at,end);
    }

    async function play(i, pad, load) {
      if (destroyed) return false;
      const v = {...pad};
      const current = () => voices.get(i) === v;
      voices.set(i,v);
      if (i === backing) onBeat(v.key); else onPad(i,true);
      try {
        await ready();
        if (!current()) return false;
        v.audio = await buffer(v.source,load,v.effect === 'reverse');
        if (!current()) return false;
        launch(i,v);
        return true;
      } catch {
        if (current()) {
          stopPad(i);
          onError('Afspelen lukt niet. Controleer het geluid of probeer een ander fragment.');
        }
        return false;
      }
    }

    async function trigger(i,pad,load) {
      const current = voices.get(i);
      if (current) {
        // Tikken herstart altijd de klank, ook bij een lange opname.
        // Op de luisterknop of een lopende herhaling werkt de tweede tik als stop.
        stopPad(i);
        if (i === -1 || current.loop) return false;
      }
      return play(i,pad,load);
    }
    function padVolume(i,volume) {
      const v = voices.get(i);
      if (!v) return;
      v.volume = volume;
      v.output?.gain.setTargetAtTime(level(volume),ctx.currentTime,.015);
    }
    function sync(i,v) {
      if (i === backing || !v.node || !v.loop) return;
      retire(v);
      launch(i,v);
    }
    function padLoop(i,loop) {
      const v = voices.get(i);
      if (!v || v.loop === loop) return;
      v.loop = loop;
      if (!v.node) return;
      if (loop) return sync(i,v);
      // Maak de huidige ronde af, zonder de aangevulde stilte mee te tellen.
      const round = Math.max(0,Math.floor((ctx.currentTime - v.start)/v.period));
      v.start += round * v.period;
      v.period *= v.audio.seconds / v.node.loopEnd;
      v.node.loop = false;
      v.node.stop(Math.max(ctx.currentTime,v.start + v.period));
    }
    const beatVolume = volume => padVolume(backing,volume);
    function quantize(enabled) { snap = Boolean(enabled); }

    function tempo(bpm) {
      const music = voices.get(backing);
      if (!music || !Number.isFinite(bpm)) return;
      const next = clampTempo(bpm);
      if (music.bpm === next) return;
      const ratio = music.bpm / next;
      music.bpm = next;
      if (music.start == null) return;
      music.beat = 60 / next;
      // Schaal elke tijd rond hetzelfde punt. Zo blijft de gespeelde fractie
      // van elke lus gelijk terwijl alleen de snelheid van de bron verandert.
      const now = ctx.currentTime, pivot = Math.max(now,music.start);
      for (const [i,v] of voices) {
        if (i === -1 || v.start == null) continue;
        const at = pivot + (v.start - pivot) * ratio;
        if (v.loop) v.period *= ratio;
        if (i !== backing && v.start > pivot) {
          // Een nog niet begonnen tik heeft een vast starttijdstip in Web Audio.
          const end = v.loop ? v.node.loopEnd : v.audio.seconds;
          retire(v);
          startNode(i,v,at,end);
        } else if (v.loop) {
          v.start = at;
          v.node.playbackRate.setValueAtTime(v.node.loopEnd / v.period,now);
        }
      }
    }

    async function beat(key,volume,bpm) {
      const target = Number.isFinite(bpm) ? clampTempo(bpm) : window.patrickBeats[key]?.[1];
      if (voices.get(backing)?.key === key) { beatVolume(volume); tempo(target); return true; }
      stopPad(backing);
      if (!Object.hasOwn(window.patrickBeats,key)) return false;
      const started = await play(backing,{key,source:'beat:'+key,loop:true,volume,bpm:target});
      if (started && voices.get(backing)?.key === key) {
        for (const [i,v] of voices) sync(i,v);
      }
      return started;
    }
    function stopAll() { for (const i of [...voices.keys()]) stopPad(i); }

    function closeTake(t, error) {
      if (t !== take) return;
      take = null;
      clearTimeout(t.timeout);
      if (t.node) {
        try { master.disconnect(t.node); } catch {}
        t.node.disconnect();
        if (t.node.port) {
          t.node.onprocessorerror = null;
          t.node.port.close();
        } else t.node.onaudioprocess = null;
      }
      let file = null;
      if (!destroyed) {
        if (error) onError(error);
        else if (!t.peak) onError('Er was nog niets te horen. Neem opnieuw op met een beat of een tegel.');
        else {
          file = wave(t);
          onTake(file);
        }
      }
      t.blocks.length = 0;
      t.resolve(file);
    }

    function receive(t,block) {
      if (t !== take) return;
      if (!block) return closeTake(t);
      const n = Math.min(block.length, t.rate * 180 - t.frames);
      t.frames += n;
      t.blocks.push(block.subarray(0,n));
      let peak = 0;
      for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(block[i]));
      t.peak = Math.max(t.peak,peak);
      onTick(t.frames/t.rate, Math.min(1,peak));
      if (t.frames >= t.rate*180) closeTake(t);
    }

    async function record() {
      if (destroyed || take) return false;
      const t = take = {frames:0, blocks:[], peak:0};
      t.done = new Promise(resolve => {t.resolve = resolve;});
      try {
        await ready();
        if (t !== take) return false;
        t.rate = ctx.sampleRate;
        if (ctx.audioWorklet) {
          worklet ??= ctx.audioWorklet.addModule('deck-recorder.js?v=1').then(() => true, () => false);
          const supported = await worklet;
          if (t !== take) return false;
          if (supported && window.AudioWorkletNode) {
            t.node = new AudioWorkletNode(ctx,'patrick-recorder',{outputChannelCount:[1]});
            t.node.port.onmessage = e => receive(t,e.data);
            t.node.onprocessorerror = () => closeTake(t,'De opname is onderbroken. Probeer opnieuw.');
          }
        }
        if (!t.node) {
          // Oudere browsers en webviews zonder AudioWorklet.
          t.node = ctx.createScriptProcessor(1024,1,1);
          t.node.onaudioprocess = e => receive(t,e.inputBuffer.getChannelData(0).slice());
        }
        master.connect(t.node).connect(ctx.destination);
        onTick(0,0);
        return true;
      } catch {
        closeTake(t,'Opnemen lukt niet in deze browser. Probeer een andere browser.');
        return false;
      }
    }

    function finish() {
      const t = take;
      if (!t) return Promise.resolve(null);
      if (!t.node) {take = null; t.resolve(null);}
      else if (!t.node.port) closeTake(t);
      else if (!t.timeout) {
        t.node.port.postMessage('stop');
        t.timeout = setTimeout(() => closeTake(t),600);
      }
      return t.done;
    }

    function destroy() {
      destroyed = true;
      if (take) closeTake(take);
      stopAll();
      cache.clear();
      if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
    }

    return {trigger,stopPad,padVolume,padLoop,beat,beatVolume,stopAll,record,finish,destroy,
      mix,meter,tempo,quantize,filter,performance};
  };
})();
