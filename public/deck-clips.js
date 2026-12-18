'use strict';

// Bewerk een kopie in de browser. Pas bij het bewaren van het paneel gaat de WAV mee.
window.patrickClips = function ({container, onStatus, onMic, onReady, onError, onChange = () => {}}) {
  const rate = 32000;
  const maxClip = rate * 30, step = rate / 100;
  const stopTracks = stream => stream?.getTracks().forEach(track => track.stop());
  let version = 0, closed = false, recorder, stream, clock, limit;
  let samples, start, end, resize;

  // Alles in gehele samples houden. Pas bij beluisteren of plaatsen maken we een WAV.
  function cut() {
    if (!samples || end - start > maxClip) return null;
    const n = end - start, pcm = window.patrickWav(n);
    for (let i = 0; i < n; i++) {
      const fade = Math.min(1, i / 64, (n - 1 - i) / 64);
      const sample = Math.max(-1, Math.min(1, samples[start + i])) * fade;
      pcm.setInt16(44 + 2 * i, Math.round(sample * 32767), true);
    }
    return new File([pcm.buffer], 'fragment.wav', {type:'audio/wav'});
  }

  function unmount() {
    resize?.disconnect();
    resize = samples = null;
    container?.replaceChildren();
  }

  function editor() {
    const total = samples.length, initialEnd = end, minimum = Math.min(total, step);
    const seconds = i => (i / rate).toFixed(2).replace('.', ',');
    const clock = i => {
      const t = Math.round(i / rate);
      return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
    };
    const longTrack = total > maxClip;
    const clamp = (x, min, max) => Math.max(min, Math.min(x, max));
    const field = (side, label) => `<div class="dk-cut-field">
      <span>${label} (s)</span>
      <div>
        <button type="button" aria-label="${label} 0,01 seconde eerder">−</button>
        <input data-trim="${side}" inputmode="decimal" autocomplete="off" aria-label="${label} in seconden">
        <button type="button" aria-label="${label} 0,01 seconde later">+</button>
      </div>
    </div>`;
    container.innerHTML = `<div class="dk-trim" role="group" aria-label="Fragment knippen">
      <div class="dk-cut-head">
        <output></output>
        <button type="button" data-trim="zoom">Inzoomen</button>
        <button type="button" data-trim="reset">Herstel</button>
      </div>
      <div class="dk-trim-wave" role="img" aria-label="Versleep de gele randen of verplaats de selectie">
        <canvas aria-hidden="true"></canvas>
        <div class="dk-cut-selection"><i></i><i></i></div>
      </div>
      ${longTrack ? '<div class="dk-cut-ruler" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div>' : ''}
      <div class="dk-cut-times">${field('start','Begin')}${field('end','Einde')}</div>
      ${longTrack ? `<div class="dk-cut-skip">
        <button type="button" data-trim="earlier" aria-label="Verplaats fragment 15 seconden terug">−15 s</button>
        <span></span>
        <button type="button" data-trim="later" aria-label="Verplaats fragment 15 seconden verder">+15 s</button>
      </div>` : ''}
    </div>`;
    const root = container.firstElementChild, find = sel => root.querySelector(sel);
    const wave = find('.dk-trim-wave'), canvas = find('canvas'), selection = find('.dk-cut-selection');
    const reset = find('[data-trim=reset]'), zoom = find('[data-trim=zoom]');
    const left = find('[data-trim=start]'), right = find('[data-trim=end]');
    const earlier = find('[data-trim=earlier]'), later = find('[data-trim=later]');
    let from = 0, to = total, drag;

    // Bereken de pieken alleen als het zichtbare stuk of de breedte verandert.
    // De gele selectie beweegt onafhankelijk van het canvas.
    function draw() {
      if (!samples || !root.isConnected) return;
      const w = wave.clientWidth, h = wave.clientHeight;
      if (!w || !h) return;
      const scale = Math.min(3, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext('2d');
      ctx.scale(scale, scale);
      const count = Math.ceil(w / 3), peaks = new Float32Array(count);
      let max = .001;
      for (let k = 0; k < count; k++) {
        const first = from + Math.floor(k * (to - from) / count);
        const last = from + Math.floor((k + 1) * (to - from) / count);
        let value = 0;
        for (let i = first; i < last; i++) value = Math.max(value, Math.abs(samples[i]));
        peaks[k] = value;
        max = Math.max(max, value);
      }
      ctx.fillStyle = '#86ead3';
      for (let k = 0; k < count; k++) {
        const bar = 2 + (h - 12) * Math.pow(peaks[k] / max, .7);
        ctx.fillRect(k * 3, (h - bar) / 2, 2, bar);
      }
    }
    function show() {
      left.value = seconds(start);
      right.value = seconds(end);
      const changed = start !== 0 || end !== initialEnd;
      const zoomed = from > 0 || to < total;
      reset.disabled = !changed;
      zoom.disabled = !zoomed && end - start >= total * .8;
      zoom.textContent = zoomed ? 'Uitzoomen' : 'Inzoomen';
      find('output').textContent = seconds(end - start) + ' s / ' + (longTrack ? clock(total) : seconds(total) + ' s');
      if (longTrack) {
        earlier.disabled = start === 0;
        later.disabled = end === total;
        find('.dk-cut-skip span').textContent = clock(start) + ' – ' + clock(end);
        root.querySelectorAll('.dk-cut-ruler span').forEach((label, i) => {
          const point = from + (to - from) * i / 4;
          label.textContent = to - from < rate * 4 ? seconds(point) : clock(point);
        });
      }
      selection.style.left = (start - from) * 100 / (to - from) + '%';
      selection.style.right = (to - end) * 100 / (to - from) + '%';
    }
    function view(a, b) {
      from = a; to = b;
      draw();
      show();
    }
    function focusClip() {
      const room = Math.max(5 * step, Math.round((end - start) / 3));
      view(Math.max(0, start - room), Math.min(total, end + room));
    }
    function set(a, b) {
      const moved = a !== start || b !== end;
      start = a; end = b;
      if (start < from || end > to) {
        if (longTrack && !drag) focusClip();
        else view(0, total);
      }
      else show();
      if (moved) onChange(start !== 0 || end !== initialEnd);
    }
    function move(a, span) {
      const offset = clamp(a, 0, total - span);
      set(offset, offset + span);
    }
    function edge(side, frame, anchor = side === 'start' ? end : start) {
      // Als de gebruiker een tijd buiten het huidige fragment invoert, schuift
      // de andere rand mee zodat ook het einde van een lange opname bereikbaar is.
      if (side === 'start') {
        const a = clamp(frame, 0, total - minimum);
        if (a === start && anchor === end) return show();
        const b = frame >= anchor ? a + end - start : anchor;
        set(a, clamp(b, a + minimum, Math.min(total, a + maxClip)));
      } else {
        const b = clamp(frame, minimum, total);
        if (b === end && anchor === start) return show();
        const a = frame <= anchor ? b - (end - start) : anchor;
        set(clamp(a, Math.max(0, b - maxClip), b - minimum), b);
      }
    }
    function wire(input, side) {
      const value = () => side === 'start' ? start : end;
      const nudge = delta => edge(side, value() + delta * step);
      input.previousElementSibling.onclick = () => nudge(-1);
      input.nextElementSibling.onclick = () => nudge(1);
      input.onfocus = () => input.select();
      input.onchange = () => {
        const raw = input.value.trim().replace(',', '.');
        const time = /^(?:(\d{1,2}):([0-5]?\d(?:\.\d{0,3})?)|(\d{1,3}(?:\.\d{0,3})?))$/.exec(raw);
        if (!time) return show();
        const frame = Math.round(rate * (time[3] === undefined ? Number(time[1]) * 60 + Number(time[2]) : Number(time[3])));
        if (seconds(frame) === seconds(value())) return show();
        edge(side, frame);
      };
      input.onkeydown = e => {
        if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          nudge((e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1));
        }
      };
    }
    wire(left, 'start'); wire(right, 'end');
    if (longTrack) {
      earlier.onclick = () => move(start - 15 * rate, end - start);
      later.onclick = () => move(start + 15 * rate, end - start);
    }
    reset.onclick = () => { from = 0; to = total; set(0, initialEnd); draw(); };
    zoom.onclick = () => {
      if (from || to < total) return view(0, total);
      focusClip();
    };

    function position(e) {
      const rect = wave.getBoundingClientRect();
      return from + Math.round((e.clientX - rect.left) / rect.width * (to - from));
    }
    wave.onpointerdown = e => {
      if (drag || e.button !== 0) return;
      wave.setPointerCapture(e.pointerId);
      const pos = position(e);
      const near = Math.min((end - start) / 3, 17 * (to - from) / wave.getBoundingClientRect().width);
      const l = Math.abs(pos - start), r = Math.abs(pos - end);
      let side = 'move';
      if (e.target === selection.firstElementChild) side = 'start';
      else if (e.target === selection.lastElementChild) side = 'end';
      else if (Math.min(l,r) < near) side = l < r ? 'start' : 'end';
      else if (pos < start || pos > end || end - start > maxClip) {
        const span = Math.min(maxClip, end - start);
        move(pos - Math.round(span / 2), span);
      } else if (end - start === total) side = 'draw';
      drag = {side, id:e.pointerId, pos, a:start, b:end};
    };
    wave.onpointermove = e => {
      if (drag?.id !== e.pointerId) return;
      const {side, pos, a, b} = drag, x = position(e), delta = x - pos;
      if (side === 'start') edge(side, Math.min(a + delta, b - minimum), b);
      if (side === 'end') edge(side, Math.max(b + delta, a + minimum), a);
      if (side === 'move') move(a + delta, b - a);
      if (side === 'draw' && Math.abs(delta) >= minimum) {
        const at = clamp(x, 0, total);
        set(Math.min(pos, at), Math.max(pos, at));
      }
    };
    wave.onlostpointercapture = () => { drag = null; };
    show();
    if (window.ResizeObserver) {
      resize = new ResizeObserver(draw);
      resize.observe(wave);
    } else draw();
  }

  function release() {
    clearInterval(clock);
    clearTimeout(limit);
    stopTracks(stream);
    stream = null;
  }

  // Ook een nog openstaand toestemmingsvenster of een trage decoder kan achterhaald zijn.
  function cancel() {
    version++;
    unmount();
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

  function clear() {
    if (closed) return;
    cancel();
    onStatus('', false);
  }

  async function convert(blob, ticket, {existing = false, importing = false} = {}) {
    // Knip een geïmporteerd nummer lokaal. Bij het bewaren van een bord gaat
    // alleen het gekozen fragment van maximaal dertig seconden naar de familie.
    const maxMB = importing ? 80 : 16;
    if (!blob?.size || blob.size > maxMB * 1024 * 1024)
      return fail('Kies een geluid tot ' + maxMB + ' MB of neem opnieuw op.');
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
    if (!audio.length || audio.duration > (importing ? 900 : 180.25))
      return fail(importing ? 'Kies een nummer van maximaal 15 minuten.' :
        'Kies een fragment van maximaal drie minuten.');

    // Hergebruik kanaal 1 van de gedecodeerde kopie. Zo vermijden we bij een
    // kwartier stereo nog eens 110 MiB extra opslag voor een apart monospoor.
    samples = audio.getChannelData(0);
    for (let channel = 1; channel < audio.numberOfChannels; channel++) {
      const data = audio.getChannelData(channel);
      for (let i = 0; i < samples.length; i++) samples[i] += data[i];
    }
    if (audio.numberOfChannels > 1) {
      for (let i = 0; i < samples.length; i++) samples[i] /= audio.numberOfChannels;
    }
    start = 0;
    end = existing ? samples.length : Math.min(samples.length, maxClip);
    if (container) editor();
    onStatus(samples.length > maxClip
      ? 'Tik in het nummer en zoom in. Sleep de gele randen voor een fragment tot 30 s.'
      : 'Sleep de gele randen om je fragment te kiezen.', false);
    if (!existing) onReady(cut(), end / rate, end < samples.length);
  }

  function inspect(blob) {
    if (closed || !blob) return;
    cancel();
    return convert(blob, version, {existing:true});
  }

  function load(file) {
    if (closed || !file) return;
    cancel();
    if (!/\.(mp3|wav|m4a|aac|ogg|webm)$/i.test(file.name))
      return fail('Kies een MP3, WAV, M4A, AAC, OGG of WebM.');
    return convert(file, version, {importing:true});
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
        const seconds = Math.min(180, Math.floor((performance.now() - start) / 1000));
        onStatus('Opname loopt · ' + Math.floor(seconds/60) + ':' + String(seconds % 60).padStart(2, '0') + ' / 3:00', false);
      };
      limit = setTimeout(stop, 179800);
      clock = setInterval(tick, 1000);
      onMic(true);
      tick();
    } catch {
      if (ticket === version) fail('Opnemen lukt niet. Controleer je microfoon en de toestemming van je browser.');
    }
  }
  return {mic, load, inspect, clear, cut, destroy() { closed = true; cancel(); }};
};
