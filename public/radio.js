'use strict';

window.patrickRadio = function (env) {
  const { a, icon, esc, media, section, item, first, own, entries, notify,
    effect, stopAudio, getState, getTrip } = env;
  const genres = ['Uitspraak', 'Blooper', 'Muziek', 'Sfeer', 'Patrick', 'Overig'];
  const effects = [
    { key: 'car', title: 'Het speelgoedautootje', genre: 'Blooper', duration: 1.8,
      path: 'M6 22v-5l4-1 4-7h11l5 8 4 1v6h-3M22 24h-8M12 16h16M19 9v7M14 24a4 4 0 1 1-8 0 4 4 0 1 1 8 0M31 24a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 13H1M7 9H3' },
    { key: 'forest', title: 'Vroege vogels', genre: 'Sfeer', duration: 4.1,
      path: 'M6 24Q13 23 14 14A8 8 0 0 1 30 14L34 16 29 18Q25 32 6 24ZM25 13h.1M17 17Q18 22 22 19M17 26l-1 4M21 26l1 4M5 13V6l6-2v5M5 13a2 2 0 1 0-4 0 2 2 0 1 0 4 0' },
    { key: 'puff', title: 'Wie liet daar een Patrick?', genre: 'Patrick', duration: 1.1,
      path: 'M3 15H20a5 5 0 1 0-5-5M8 20h21a4 4 0 1 0-4-4M3 24h14a4 4 0 1 1-4 4M4 10h5' },
    { key: 'sea', title: 'Op naar de Adriatische Zee', genre: 'Muziek', duration: 2.7,
      path: 'M3 20h30l-5 5H8ZM17 4v13H6L17 4ZM21 7v10h9ZM2 29q4-4 8 0t8 0t8 0t8 0' }
  ];
  const clock = seconds => {
    const n = Math.max(0, Math.round(Number(seconds) || 0));
    return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
  };
  const genreOf = r => genres.includes(r.genre) ? r.genre : 'Overig';
  const songs = () => entries().filter(r => r.kind === 'audio' && r.files?.[0]);
  let board, audio, playing, formSession;

  function showPlayer() {
    if (!board?.isConnected) return;
    const player = board.querySelector('.cassette');
    const toggle = player.querySelector('[data-rp-control="toggle"]');
    const paused = audio?.paused && !audio?.ended;
    const running = Boolean(playing && !paused);
    player.classList.toggle('playing', running);
    player.querySelector('#track').textContent = playing?.title || 'Welke mag het zijn?';
    player.querySelector('.rp-credit').textContent = playing
      ? (playing.key ? 'Huisgeluid' : getState().people[playing.person]) + ' · ' + genreOf(playing)
      : 'Kies een geluid om af te spelen';
    toggle.innerHTML = running
      ? '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="currentColor"><path d="M4 3h4v14H4zm8 0h4v14h-4z"/></svg>'
      : icon('play', 20);
    toggle.setAttribute('aria-label', running ? (audio ? 'Pauzeren' : 'Stoppen') : 'Afspelen');
    player.querySelector('[data-rp-control="stop"]').disabled = !playing;
    player.querySelector('.rp-progress').hidden = !audio;
    for (const tile of board.querySelectorAll('[data-rp-key]')) {
      tile.setAttribute('aria-pressed', String(running && tile.dataset.rpKey === String(playing?.id ?? playing?.key)));
    }
  }

  function stop() {
    if (audio) {
      const old = audio;
      audio = null;
      old.onended = old.onpause = old.onplay = old.onerror = old.ontimeupdate = old.onloadedmetadata = null;
      old.pause();
      old.removeAttribute('src');
      old.load();
    }
    playing = null;
    showPlayer();
  }

  function progress() {
    if (!audio || !board?.isConnected) return;
    const range = board.querySelector('.rp-progress input');
    const duration = Number.isFinite(audio.duration) ? audio.duration : Number(playing.duration);
    range.max = duration || 1;
    range.disabled = !duration;
    range.value = audio.currentTime;
    const time = clock(audio.currentTime) + ' / ' + (duration ? clock(duration) : '–:––');
    range.setAttribute('aria-valuetext', time);
    board.querySelector('.rp-progress output').textContent = time;
  }

  async function play(id) {
    const row = getState().rows.find(r => String(r.id) === String(id) && r.kind === 'audio');
    if (!row?.files?.[0]) return notify('Dit fragment is niet meer beschikbaar.');
    if (audio && playing?.id === row.id) {
      if (audio.paused) await audio.play().catch(() => notify('Afspelen lukt niet. Probeer opnieuw.'));
      else audio.pause();
      return;
    }
    stopAudio();
    playing = row;
    const sound = audio = new Audio(media(row.files[0].id));
    sound.onloadedmetadata = sound.ontimeupdate = progress;
    sound.onplay = sound.onpause = showPlayer;
    sound.onended = stop;
    sound.onerror = () => {
      if (sound !== audio) return;
      stop();
      notify('Dit fragment kan je browser niet afspelen.');
    };
    progress();
    try {
      await sound.play();
      if (sound === audio && !board?.isConnected) notify('Nu te horen · ' + row.title);
    } catch {
      if (sound === audio) sound.onerror();
    }
  }

  function cue(track) {
    if (!track) return;
    if (!track.key) return play(track.id);
    if (track === playing) return stopAudio();
    effect(track.key);
    playing = track;
    showPlayer();
  }

  function render() {
    const list = songs();
    const all = [...list, ...effects];
    const tabs = ['Alles', ...genres.filter(g => all.some(r => genreOf(r) === g))];
    const stamp = '<span class="rp-stamp">FM</span>';
    document.querySelector('#main').innerHTML = section('Radio Patrick', 'audio', 'Geluid toevoegen') + `
      <div class="rp-board">
        <div class="cassette rp-player">
          <div class="rp-heading">${stamp}<span>Radio Patrick</span><strong>90.6</strong></div>
          <div class="rp-art">${item('tape')}</div>
          <div class="soundwave" aria-hidden="true">${Array.from({ length: 28 }, (_, i) => '<i style="--i:' + i + '"></i>').join('')}</div>
          <div aria-live="polite"><strong id="track"></strong><small class="rp-credit"></small></div>
          <div class="rp-progress" hidden><input type="range" min="0" step=".1" value="0" aria-label="Positie in fragment"><output></output></div>
          <div class="rp-controls">
            <button type="button" data-rp-control="prev" aria-label="Vorig geluid">${icon('first')}</button>
            <button type="button" data-rp-control="toggle" aria-label="Afspelen"></button>
            <button type="button" data-rp-control="next" aria-label="Volgend geluid">${icon('last')}</button>
            <button type="button" data-rp-control="stop" aria-label="Stoppen"><span></span></button>
          </div>
        </div>
        <div class="rp-library">
          <div class="rp-filters" role="group" aria-label="Filter op genre">${tabs.map(g => `<button type="button" data-rp-filter="${g}" aria-pressed="${g === 'Alles'}">${g}</button>`).join('')}</div>
          <div class="rp-results"></div>
        </div>
      </div></section>`;
    board = document.querySelector('.rp-board');
    let filtered = all;
    function filter(genre) {
      filtered = all.filter(t => genre === 'Alles' || genreOf(t) === genre);
      const family = filtered.filter(t => !t.key);
      const pads = filtered.filter(t => t.key);
      for (const tab of board.querySelectorAll('[data-rp-filter]')) tab.setAttribute('aria-pressed', String(tab.dataset.rpFilter === genre));
      board.querySelector('.rp-results').innerHTML = `
        <h3>Op band in ${esc(getTrip().name)}</h3>
        ${family.length ? `<div class="rp-family">${family.map(r => `
          <div class="rp-song">
            <button type="button" data-act="play" data-v="${esc(r.id)}" data-rp-key="${esc(r.id)}">
              <span class="rp-play">${icon('play', 17)}</span>
              <span>${esc(r.title)}<small>${first(r.person)} · ${genreOf(r)}${r.place ? ' · ' + esc(r.place) : ''}</small></span>
              <span class="rp-time">${r.duration ? clock(r.duration) : ''}</span>
            </button>
            ${own(r)}
          </div>`).join('')}</div>` :
          `<div class="rp-empty"><div>${icon('mic', 23)} ${list.length ? 'Nog geen opnames in dit genre.' : 'Wie praat de eerste cassette vol?'}</div>
          ${a('compose', 'Neem op of kies een bestand', 'link', 'audio')}</div>`}
        ${a('compose', icon('music', 18) + ' Sleep hier je geluid of klik om toe te voegen', 'rp-bring', 'audio')}
        ${pads.length ? `<h3>De huisgeluiden</h3><div class="rp-pads">
          ${pads.map(p => `<button type="button" data-rp-key="${p.key}" data-rp-sfx="${p.key}">
            <span class="rp-doodle"><svg aria-hidden="true" width="42" height="40" viewBox="0 0 36 34" stroke="currentColor" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="${p.path}"/></svg>
            <span class="rp-play">${icon('play', 16)}</span></span>
            <b>${esc(p.title)}</b><small>${p.genre} · ${clock(p.duration)}</small>
          </button>`).join('')}
        </div>` : ''}`;
      showPlayer();
    }
    board.querySelector('.rp-progress input').oninput = e => {
      if (audio) audio.currentTime = Number(e.target.value);
    };
    board.ondragover = e => {
      if (!Array.from(e.dataTransfer.types).includes('Files')) return;
      e.preventDefault();
      board.classList.add('rp-drag');
    };
    board.ondragleave = e => {
      if (!board.contains(e.relatedTarget)) board.classList.remove('rp-drag');
    };
    board.ondrop = e => {
      e.preventDefault();
      board.classList.remove('rp-drag');
      const files = Array.from(e.dataTransfer.files);
      if (!files.length) return;
      board.querySelector('.rp-bring').click();
      formSession?.accept(files);
    };
    board.onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      const { rpFilter, rpControl, rpSfx } = b.dataset;
      if (rpFilter) {
        stopAudio();
        filter(rpFilter);
      } else if (rpSfx) cue(effects.find(t => t.key === rpSfx));
      else if (rpControl === 'stop') stopAudio();
      else if (rpControl === 'toggle') cue(playing || filtered[0]);
      else if (rpControl) {
        const index = filtered.indexOf(playing);
        const pos = rpControl === 'prev' ? Math.max(0, index) - 1 : index + 1;
        cue(filtered[(pos + filtered.length) % filtered.length]);
      }
    };
    filter('Alles');
  }

  function fields() {
    return `<div class="rp-form">
      <label>Genre<select required name="genre">${genres.map(g => '<option>' + g + '</option>').join('')}</select></label>
      <label class="rp-drop">
        <input type="file" name="media[]" accept=".mp3,.m4a,.aac,.wav,.ogg,.webm,audio/mpeg,audio/mp4,audio/wav,audio/ogg,audio/webm,audio/aac" aria-label="Kies een geluidsbestand">
        <strong>${icon('music')} Sleep hier je geluid of kies een bestand</strong>
        <small>MP3, M4A, AAC, WAV, OGG of WebM · max. 3 min en 16 MB</small>
      </label>
      <div class="rp-or">of spreek zelf iets in</div>
      <div class="rp-recorder">
        <label>Opnamelimiet<select name="rpLimit">${[1, 2, 3].map(n => '<option value="' + n * 60 + '">' + n + ' min</option>').join('')}</select></label>
        <button type="button" class="btn outline" data-rp-record>${icon('mic')} Opnemen</button>
      </div>
      <small class="rp-status" role="status"></small>
      <audio controls hidden aria-label="Luister terug"></audio>
      <small>Op naam van ${esc(getState().people[getState().person])}</small>
    </div>`;
  }

  function clean() {
    if (!formSession) return;
    formSession.dispose();
    formSession = null;
  }

  // Some browser recordings lack a finite duration in their WebM header.
  async function durationOf(file, preview) {
    const fromHeader = await new Promise(resolve => {
      const finish = value => {
        clearTimeout(timeout);
        preview.onloadedmetadata = preview.onerror = null;
        resolve(value);
      };
      const timeout = setTimeout(() => finish(null), 4200);
      preview.onloadedmetadata = () => finish(preview.duration);
      preview.onerror = () => finish(null);
      preview.load();
    });
    if (Number.isFinite(fromHeader) && fromHeader > 0) return fromHeader;
    const decoder = new OfflineAudioContext(1, 1, 16000);
    const buffer = await decoder.decodeAudioData(await file.arrayBuffer());
    return buffer.duration;
  }

  function setupForm(form) {
    clean();
    stopAudio();
    const root = form.querySelector('.rp-form');
    const drop = root.querySelector('.rp-drop');
    const input = drop.querySelector('input');
    const limit = root.querySelector('select[name="rpLimit"]');
    const record = root.querySelector('[data-rp-record]');
    const preview = root.querySelector('audio');
    const status = root.querySelector('.rp-status');
    let recorder, stream, interval, timeout, url, clip, seconds, loading, message, disposed = false;
    function report(text, error = false) {
      status.textContent = text;
      status.classList.toggle('rp-error', error);
      message = error ? text : '';
    }
    function clearSample() {
      clip = seconds = null;
      preview.pause();
      preview.hidden = true;
      preview.removeAttribute('src');
      if (url) URL.revokeObjectURL(url);
      url = null;
    }
    function lock(locked) {
      input.disabled = limit.disabled = locked;
      drop.classList.toggle('rp-disabled', locked);
    }
    function release() {
      clearInterval(interval);
      clearTimeout(timeout);
      stream?.getTracks().forEach(t => t.stop());
      stream = null;
      recorder = null;
      lock(false);
      record.disabled = false;
      record.classList.remove('rp-recording');
      record.innerHTML = icon('mic') + ' Opnemen';
    }
    function endRecording() {
      if (recorder?.state !== 'recording') return;
      clearInterval(interval);
      clearTimeout(timeout);
      record.disabled = true;
      recorder.stop();
    }
    function fail(text) {
      clearSample();
      report(text, true);
    }
    async function select(files, recorded = false) {
      if (disposed || recorder || !files.length) return;
      clearSample();
      if (files.length !== 1) return fail('Kies één geluid tegelijk.');
      const file = files[0];
      if (!file.size || file.size > 16 * 1024 * 1024) return fail('Kies een geluidsbestand tot 16 MB.');
      if (!/\.(mp3|wav|m4a|aac|ogg|webm)$/i.test(file.name)) return fail('Kies een MP3, WAV, M4A, AAC, OGG of WebM.');
      const source = url = URL.createObjectURL(file);
      preview.src = source;
      report('Even luisteren naar de lengte…');
      try {
        const duration = await durationOf(file, preview);
        if (disposed || source !== url) return;
        if (!Number.isFinite(duration) || duration <= 0) return fail('Dit geluid heeft geen afspeelbare lengte.');
        if (duration > 180) return fail('Je geluid duurt langer dan 3 minuten. Kies een korter fragment.');
        clip = file;
        seconds = duration;
        report((recorded ? 'Je opname' : file.name) + ' · ' + clock(seconds));
        preview.hidden = false;
      } catch {
        if (!disposed && source === url) fail('Kan de lengte niet bepalen. Probeer een ander bestand.');
      }
    }
    input.onchange = () => {
      loading = select(Array.from(input.files));
      input.value = '';
    };
    drop.ondragover = e => {
      e.preventDefault();
      drop.classList.toggle('rp-over', !input.disabled);
    };
    drop.ondragleave = () => drop.classList.remove('rp-over');
    drop.ondrop = e => {
      e.preventDefault();
      drop.classList.remove('rp-over');
      if (!input.disabled) loading = select(e.dataTransfer.files);
    };
    record.onclick = async () => {
      if (recorder) return endRecording();
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        return report('Opnemen lukt hier niet. Kies een bestand of gebruik een browser met microfoontoegang.', true);
      }
      record.disabled = true;
      lock(true);
      preview.pause();
      report('Wachten op de microfoon…');
      try {
        const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (disposed || !form.isConnected) {
          mic.getTracks().forEach(t => t.stop());
          return;
        }
        stream = mic;
        const rec = recorder = new MediaRecorder(mic);
        const chunks = [];
        rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
        rec.onerror = () => {
          rec.onstop = null;
          release();
          fail('De opname is onderbroken. Probeer het nog een keer.');
        };
        rec.onstop = () => {
          if (disposed) return;
          release();
          const type = rec.mimeType || chunks[0]?.type || 'audio/webm';
          const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
          loading = select([new File(chunks, 'opname.' + ext, { type })], true);
        };
        rec.start();
        clearSample();
        const max = Number(limit.value);
        const start = performance.now();
        const tick = () => report('Opname loopt · ' + clock(Math.floor((performance.now() - start) / 1000)) + ' / ' + clock(max));
        tick();
        interval = setInterval(tick, 250);
        timeout = setTimeout(endRecording, max * 1000 - 150);
        record.disabled = false;
        record.classList.add('rp-recording');
        record.textContent = 'Stop opname';
      } catch {
        release();
        report('Geen toegang tot de microfoon. Controleer je toestemming of kies een bestand.', true);
      }
    };
    formSession = {
      form,
      accept(files) { loading = select(files); },
      dispose() {
        disposed = true;
        if (recorder) {
          recorder.onstop = recorder.onerror = null;
          endRecording();
        }
        release();
        clearSample();
      },
      async prepare(data) {
        if (recorder || record.disabled) throw Error('Stop eerst de opname.');
        const pending = loading;
        await pending;
        if (disposed || loading !== pending || recorder || record.disabled) throw Error('Controleer je opname en probeer opnieuw.');
        if (!clip) throw Error(message || 'Kies eerst een geluidsbestand of neem iets op.');
        data.set('media[]', clip, clip.name);
        data.set('genre', form.elements.genre.value);
        data.set('duration', String(Math.max(0.001, Math.round(seconds * 1000) / 1000)));
        data.delete('rpLimit');
      }
    };
  }

  async function prepare(form, data) {
    if (formSession?.form !== form) throw Error('Open het opnamevenster opnieuw.');
    await formSession.prepare(data);
  }
  return { render, setupForm, fields, clean, prepare, play, stop };
};
