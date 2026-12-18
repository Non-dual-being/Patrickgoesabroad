'use strict';

(() => {
  const hz = 32000;
  const tau = 2 * Math.PI;
  const level = percent => Math.max(0, Math.min(1, percent / 100));
  const bpm = {disco:120, chill:90, party:128};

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
    return new File([pcm.buffer], 'patrick-live.wav', {type:'audio/wav'});
  }

  window.patrickDeckAudio = function({onPad, onBeat, onTick, onTake, onError}) {
    let ctx, bus, master, take, worklet, destroyed = false;
    const cache = new Map(), voices = new Map();
    const backing = 'beat';

    async function ready() {
      if (!ctx) {
        try { ctx = new AudioContext({sampleRate:hz, latencyHint:'interactive'}); }
        catch { ctx = new AudioContext(); }
        bus = ctx.createGain();
        bus.gain.value = .2;
        master = ctx.createWaveShaper();
        // Luide pieken van meerdere tegels rond af, met een lineair midden.
        master.curve = Float32Array.from({length:4097}, (_,i) => {
          const x = (i / 2048 - 1)*5;
          return Math.abs(x) < .7 ? x : Math.sign(x)*(.7 + .28*Math.tanh((Math.abs(x)-.7)/.28));
        });
        bus.connect(master).connect(ctx.destination);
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
      const sound = ctx.createBuffer(1, data.length, hz);
      const mono = sound.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        mono[i] = data[i]*gain*(beat ? 1 : Math.min(1, i/56, (data.length-1-i)/112));
      }
      // De oudste buffers vervallen eerst. Een spelende bron houdt zijn eigen buffer vast.
      cache.set(id,sound);
      let samples = 0;
      for (const b of cache.values()) samples += b.length;
      while (samples > hz*300) {
        const first = cache.keys().next().value;
        samples -= cache.get(first).length; cache.delete(first);
      }
      return sound;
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

    function stopPad(i) {
      const v = voices.get(i);
      if (!v) return;
      voices.delete(i);
      if (v.node) {
        clearTimeout(v.tail);
        v.node.onended = null;
        const at = ctx.currentTime;
        v.output.gain.cancelScheduledValues(at);
        v.output.gain.setTargetAtTime(0, at, .002);
        if (v.start != null) v.node.stop(at + .012);
        v.oscillator?.stop(at + .012);
        setTimeout(() => { v.output.disconnect(); v.node.disconnect(); }, 40);
      }
      if (i === backing) onBeat('none'); else onPad(i,false);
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
        const audio = await buffer(v.source,load,v.effect === 'reverse');
        if (!current()) return false;
        const src = v.node = ctx.createBufferSource();
        v.output = ctx.createGain();
        v.output.gain.value = level(v.volume);
        src.buffer = audio;
        src.loop = v.loop;
        src.playbackRate.value = v.effect === 'chipmunk' ? 1.65 : v.effect === 'giant' ? .68 : 1;
        output(v,v.effect);
        const ended = () => { if (current()) stopPad(i); };
        src.onended = () => {
          if (v.effect === 'echo') v.tail = setTimeout(ended,680);
          else ended();
        };
        let at = ctx.currentTime;
        // De ingebouwde drumloops vallen bij een lopende beat op het volgende achtste.
        const music = voices.get(backing);
        if (music?.start != null && drum(v)) {
          const unit = 30 / bpm[music.key];
          at = music.start + Math.ceil((at-music.start)/unit)*unit;
          src.playbackRate.value = bpm[music.key]/120;
        }
        src.start(at);
        v.start = at;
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
        // Korte klanken kun je drummen. Een tweede tik stopt een loop of lange opname.
        stopPad(i);
        if (i === -1 || current.loop || !current.node || current.node.buffer.duration > 3) return false;
      }
      return play(i,pad,load);
    }
    function padVolume(i,volume) {
      const v = voices.get(i);
      if (!v) return;
      v.volume = volume;
      v.output?.gain.setTargetAtTime(level(volume),ctx.currentTime,.015);
    }
    function drum(v) {
      return v.loop && /^fx:(hat|clap|kick)$/.test(v.source)
        && v.effect !== 'giant' && v.effect !== 'chipmunk';
    }
    function syncDrum(i,v) {
      if (!v.node || !drum(v)) return;
      stopPad(i);
      play(i,{source:v.source,effect:v.effect,volume:v.volume,loop:true});
    }
    function padLoop(i,loop) {
      const v = voices.get(i);
      if (!v) return;
      v.loop = loop;
      if (v.node) v.node.loop = loop;
      if (loop && voices.has(backing)) syncDrum(i,v);
    }
    const beatVolume = volume => padVolume(backing,volume);
    async function beat(key,volume) {
      if (voices.get(backing)?.key === key) { beatVolume(volume); return true; }
      stopPad(backing);
      if (!bpm[key]) return false;
      const started = await play(backing,{key,source:'beat:'+key,loop:true,volume});
      if (started && voices.get(backing)?.key === key) {
        for (const [i,v] of [...voices]) syncDrum(i,v);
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

    return {trigger,stopPad,padVolume,padLoop,beat,beatVolume,stopAll,record,finish,destroy};
  };
})();
