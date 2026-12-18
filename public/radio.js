'use strict';

window.patrickRadio = function (env) {
  const { a, icon, esc, media, section, item, first, own, entries, notify,
    compose, stopAudio, getState } = env;
  const genres = ['Uitspraak', 'Blooper', 'Muziek', 'Sfeer', 'Patrick', 'Overig'];
  const formats = '.mp3,.m4a,.aac,.wav,.ogg,.webm,audio/mpeg,audio/mp4,audio/wav,audio/ogg,audio/webm,audio/aac';
  const clock = seconds => {
    const n = Math.max(0, Math.round(Number(seconds) || 0));
    return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
  };
  const genreOf = r => genres.includes(r.genre) ? r.genre : 'Overig';
  const songs = () => entries().filter(r => r.kind === 'audio' && r.files?.[0]).sort((a, b) => b.id - a.id);
  let board, audio, playing, formSession;

  function showPlayer() {
    if (!board?.isConnected) return;
    const player = board.querySelector('.cassette');
    const toggle = player.querySelector('[data-rp-control="toggle"]');
    const running = Boolean(audio && !audio.paused && !audio.ended);
    const empty = !board.querySelector('.rp-song');
    player.classList.toggle('playing', running);
    player.querySelector('#track').textContent = playing?.title || (empty ? 'De band is nog leeg' : 'Welke mag het zijn?');
    player.querySelector('.rp-credit').textContent = playing
      ? getState().people[playing.person] + ' · ' + genreOf(playing)
      : empty ? 'Druk op de microfoon voor de eerste opname.' : 'Kies een geluid om af te spelen';
    toggle.innerHTML = running
      ? '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="currentColor"><path d="M4 3h4v14H4zm8 0h4v14h-4z"/></svg>'
      : icon(empty ? 'mic' : 'play', 20);
    toggle.setAttribute('aria-label', running ? 'Pauzeren' : empty ? 'Geluid toevoegen' : 'Afspelen');
    const one = board.querySelectorAll('.rp-song').length < 2;
    for (const key of ['prev', 'next']) player.querySelector('[data-rp-control="' + key + '"]').disabled = one;
    player.querySelector('[data-rp-control="stop"]').disabled = !playing;
    player.querySelector('.rp-progress').hidden = !audio;
    for (const tile of board.querySelectorAll('[data-rp-key]')) {
      tile.setAttribute('aria-pressed', String(running && tile.dataset.rpKey === String(playing?.id)));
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

  function render() {
    const all = songs();
    const tabs = ['Alles', ...genres.filter(g => all.some(r => genreOf(r) === g))];
    const stamp = '<span class="rp-stamp">FM</span>';
    document.querySelector('#main').innerHTML = section('Radio Patrick', 'audio', 'Geluid toevoegen') + `
      ${env.deckLink()}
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
          <h3>Recent toegevoegd</h3>
          ${all.length ? `<div class="rp-filters" role="group" aria-label="Filter op genre">${tabs.map(g => `<button type="button" data-rp-filter="${g}" aria-pressed="${g === 'Alles'}">${g}</button>`).join('')}</div>` : ''}
          <div class="rp-results"></div>
        </div>
      </div><div class="sc-credit"><span>Platenkoffer · Kevin MacLeod · CC BY 4.0</span>${window.patrickSamples.link}</div></section>`;
    board = document.querySelector('.rp-board');
    let filtered = all;
    function filter(genre) {
      filtered = all.filter(t => genre === 'Alles' || genreOf(t) === genre);
      for (const tab of board.querySelectorAll('[data-rp-filter]')) tab.setAttribute('aria-pressed', String(tab.dataset.rpFilter === genre));
      board.querySelector('.rp-results').innerHTML = `
        ${filtered.length ? `<div class="rp-family">${filtered.map(r => `
          <div class="rp-song">
            <button type="button" data-act="play" data-v="${esc(r.id)}" data-rp-key="${esc(r.id)}">
              <span class="rp-play">${icon('play', 17)}</span>
              <span class="rp-name">${esc(r.title)}<small>${first(r.person)} · ${genreOf(r)}${r.place ? ' · ' + esc(r.place) : ''}</small></span>
              <span class="rp-time">${r.duration ? clock(r.duration) : ''}</span>
            </button>
            <div class="rp-tools">
              <button type="button" data-rp-remix="${esc(r.id)}" aria-label="Remix maken van ${esc(r.title)}">${icon('music', 16)} Remix</button>
              ${own(r)}
            </div>
          </div>`).join('')}</div>` :
          `<div class="rp-empty">
            <div>${icon('mic', 23)} Wie praat de eerste cassette vol?</div>
            <p>Spreek je beste Frans in. Zet er een discobeat onder en luister hoe het klinkt met een robotstem.</p>
            ${a('compose', 'Maak de eerste opname', 'btn', 'audio')}
          </div>`}
        ${a('compose', icon('music', 18) + ' Sleep hier je geluid of kies een bestand', 'rp-bring', 'audio')}`;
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
      const { rpFilter, rpControl, rpRemix } = b.dataset;
      if (rpFilter) {
        stopAudio();
        filter(rpFilter);
      } else if (rpRemix) {
        const track = all.find(t => String(t.id) === rpRemix);
        if (!track) return;
        compose('audio');
        formSession.remix(track);
      } else if (rpControl === 'stop') stopAudio();
      else if (rpControl === 'toggle') {
        if (filtered.length) play((playing || filtered[0]).id);
        else compose('audio');
      } else if (rpControl && filtered.length) {
        const index = filtered.indexOf(playing);
        const pos = rpControl === 'prev' ? Math.max(0, index) - 1 : index + 1;
        play(filtered[(pos + filtered.length) % filtered.length].id);
      }
    };
    filter('Alles');
  }

  function fields() {
    return `<div class="rp-form">
      <label>Genre<select required name="genre">${genres.map(g => '<option>' + g + '</option>').join('')}</select></label>
      <div class="rp-source">
        <label class="rp-drop">
          <input type="file" name="media[]" accept="${formats}" aria-label="Kies een geluidsbestand">
          <strong>${icon('music')} Sleep hier je geluid of kies een bestand</strong>
          <small>MP3, M4A, AAC, WAV, OGG of WebM · max. 3 min en 16 MB</small>
        </label>
        <div class="rp-or">of spreek zelf iets in</div>
        <div class="rp-recorder">
          <label>Opnamelimiet<select name="rpLimit">${[1, 2, 3].map(n => '<option value="' + n * 60 + '">' + n + ' min</option>').join('')}</select></label>
          <button type="button" class="btn outline" data-rp-record>${icon('mic')} Opnemen</button>
        </div>
      </div>
      <small class="rp-status" role="status"></small>
      <small class="rp-tip">Daarna kun je een beat, echo of gekke stem toevoegen.</small>
      <div class="rp-studio" hidden>
        <div class="rp-studio-title">
          <b>${icon('music')} Mixstudio</b>
          <button type="button" class="link" data-rp-change aria-expanded="false">Ander geluid</button>
        </div>
        <div class="rp-dials">
          <div>
            <label>Beat
              <select name="rpBeat">
                <option value="none">Zonder beat</option>
                ${['Genres','Hitbeats · eigen ritmes op het tempo van hits'].map((group,i)=>
                  `<optgroup label="${group}">${Object.entries(window.patrickBeats)
                    .filter(([k])=>Boolean(window.patrickBeatRefs[k])===Boolean(i))
                    .map(([key,[name,bpm]])=>`<option value="${key}">${esc(name)} · ${bpm} bpm</option>`).join('')}</optgroup>`).join('')}
                <option value="custom">Eigen bestand…</option>
              </select>
            </label>
            <label hidden class="rp-custom">Eigen beat
              <input type="file" accept="${formats}" data-rp-custom>
              <small>Tot 3 min en 16 MB. Een korte beat wordt herhaald.</small>
            </label>
            <label hidden class="rp-level">Beatvolume <span></span>
              <input type="range" min="0" max="100" step="1" value="40" name="rpVolume">
            </label>
          </div>
          <div>
            <label>Effect
              <select name="rpEffect">
                <option value="none">Zonder effect</option>
                <option value="echo">Echo in de bergen</option>
                <option value="phone">Telefooncel</option>
                <option value="robot">Robotstem</option>
                <option value="chipmunk">Heliumstem</option>
                <option value="giant">Reuzenstem</option>
                <option value="reverse">Achterstevoren</option>
              </select>
            </label>
            <label hidden class="rp-amount">Sterkte <span></span>
              <input type="range" min="0" max="100" step="1" value="65" name="rpAmount">
            </label>
          </div>
        </div>
        <div class="rp-monitor">
          <small role="status" data-rp-result></small>
          <audio controls hidden aria-label="Luister terug"></audio>
        </div>
        <small>Op naam van ${esc(getState().people[getState().person])}</small>
      </div>
    </div>`;
  }

  function clean() {
    if (!formSession) return;
    formSession.dispose();
    formSession = null;
  }

  // Niet alle WebM-opnames hebben een duur in de kop.
  async function durationOf(file) {
    const probe = new Audio(), url = URL.createObjectURL(file);
    try {
      const seconds = await new Promise(resolve => {
        const finish = value => { clearTimeout(timeout); resolve(value); };
        const timeout = setTimeout(() => finish(null), 4200);
        probe.onloadedmetadata = () => finish(probe.duration);
        probe.onerror = () => finish(null);
        probe.preload = 'metadata';
        probe.src = url;
      });
      if (Number.isFinite(seconds) && seconds > 0) return seconds;
      const decoder = new OfflineAudioContext(1, 1, 16000);
      return (await decoder.decodeAudioData(await file.arrayBuffer())).duration;
    } finally {
      probe.onloadedmetadata = probe.onerror = null;
      probe.removeAttribute('src');
      probe.load();
      URL.revokeObjectURL(url);
    }
  }

  function setupForm(form) {
    clean();
    stopAudio();
    const root = form.querySelector('.rp-form');
    const drop = root.querySelector('.rp-drop');
    const input = drop.querySelector('input');
    const source = root.querySelector('.rp-source');
    const studio = root.querySelector('.rp-studio');
    const change = root.querySelector('[data-rp-change]');
    const tip = root.querySelector('.rp-tip');
    const custom = root.querySelector('[data-rp-custom]');
    const {rpBeat: beat, rpVolume: volume, rpEffect: effect, rpAmount: amount, rpLimit: limit} = form.elements;
    const record = root.querySelector('[data-rp-record]');
    const preview = root.querySelector('audio');
    const status = root.querySelector('.rp-status');
    const result = root.querySelector('[data-rp-result]');
    const controller = new AbortController();
    let recorder, stream, interval, timeout, url, clip, output, loading, message, disposed = false;
    let version = 0, renderQueue = Promise.resolve(), remixing = false;
    function report(text, error = false) {
      status.textContent = text;
      status.classList.toggle('rp-error', error);
      message = error ? text : '';
    }
    function clearPreview() {
      output = null;
      preview.pause();
      preview.hidden = true;
      preview.removeAttribute('src');
      if (url) URL.revokeObjectURL(url);
      url = null;
    }
    function clearSample() {
      version++;
      clip = null;
      remixing = false;
      clearPreview();
      source.hidden = false;
      change.setAttribute('aria-expanded', 'false');
      change.textContent = 'Ander geluid';
      studio.hidden = true;
      tip.hidden = false;
    }
    change.onclick = () => {
      source.hidden = !source.hidden;
      change.setAttribute('aria-expanded', String(!source.hidden));
      change.textContent = source.hidden ? 'Ander geluid' : 'Behoud deze opname';
      if (!source.hidden) {
        preview.pause();
        input.focus();
      }
    };
    function labelLevel(slider) {
      slider.parentElement.querySelector('span').textContent = slider.value + '%';
      slider.setAttribute('aria-valuetext', slider.value + '%');
    }
    function mix() {
      if (!clip || disposed) return;
      const ticket = ++version;
      const opts = {
        beat: beat.value, beatFile: custom.files[0],
        effect: effect.value, volume: volume.valueAsNumber / 100, amount: amount.valueAsNumber / 100
      };
      custom.parentElement.hidden = opts.beat !== 'custom';
      volume.parentElement.hidden = opts.beat === 'none';
      amount.parentElement.hidden = ['none','reverse'].includes(opts.effect);
      labelLevel(volume);
      labelLevel(amount);
      clearPreview();
      result.classList.remove('rp-error');
      const changed = (opts.beat !== 'none' && opts.volume > 0) || (opts.effect !== 'none' && (opts.amount > 0 || opts.effect === 'reverse'));
      result.textContent = changed ? 'Je mix wordt gemaakt…' : 'Je opname';
      // Eén render tegelijk. Snelle schuifbewegingen mogen het laatste resultaat
      // niet overschrijven. Opslaan gebruikt precies wat de speler laat horen.
      renderQueue = renderQueue.then(async () => {
        if (ticket !== version) return;
        if (opts.beat === 'custom' && !opts.beatFile) throw Error('Kies een bestand voor je beat.');
        const file = changed ? await window.patrickMix(clip, opts) : clip;
        if (ticket !== version) return;
        output = file;
        preview.src = url = URL.createObjectURL(file);
        preview.hidden = false;
        result.textContent = changed ? 'Beluister je mix. Zo wordt hij opgeslagen.' : 'Luister je opname terug';
      }).catch(err => {
        if (ticket !== version) return;
        result.classList.add('rp-error');
        result.textContent = err.message || 'Mixen lukt niet. Probeer een ander effect.';
      });
    }
    beat.onchange = effect.onchange = custom.onchange = mix;
    for (const slider of [volume, amount]) {
      slider.oninput = () => labelLevel(slider);
      slider.onchange = mix;
    }
    function lock(locked) {
      change.disabled = input.disabled = limit.disabled = locked;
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
      const ticket = version;
      if (files.length !== 1) return fail('Kies één geluid tegelijk.');
      const file = files[0];
      if (!file.size || file.size > 16 * 1024 * 1024) return fail('Kies een geluidsbestand tot 16 MB.');
      if (!/\.(mp3|wav|m4a|aac|ogg|webm)$/i.test(file.name)) return fail('Kies een MP3, WAV, M4A, AAC, OGG of WebM.');
      report('Even luisteren naar de lengte…');
      try {
        const duration = await durationOf(file);
        if (ticket !== version) return;
        if (!Number.isFinite(duration) || duration <= 0) return fail('Dit geluid heeft geen afspeelbare lengte.');
        if (duration > 180.25) return fail('Je geluid duurt langer dan 3 minuten. Kies een korter fragment.');
        clip = file;
        report((recorded ? 'Je opname' : file.name) + ' · ' + clock(duration));
        tip.hidden = source.hidden = true;
        studio.hidden = false;
        mix();
      } catch {
        if (ticket === version) fail('Kan de lengte niet bepalen. Probeer een ander bestand.');
      }
    }
    async function loadTrack(row) {
      clearSample();
      const ticket = version;
      report('Origineel ophalen…');
      try {
        const res = await fetch(media(row.files[0].id), {signal: controller.signal});
        if (!res.ok) throw Error();
        const file = await res.blob();
        if (ticket !== version) return;
        clip = file;
        remixing = true;
        report('Remix van ' + row.title + ' · Het origineel blijft bewaard.');
        tip.hidden = source.hidden = true;
        studio.hidden = false;
        mix();
      } catch {
        if (ticket === version) fail('Het origineel kon niet worden geladen.');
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
      remix(row) {
        form.elements.title.value = row.title.slice(0, 92) + ' · remix';
        form.elements.genre.value = genreOf(row);
        loading = loadTrack(row);
      },
      dispose() {
        disposed = true;
        controller.abort();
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
        const ticket = version;
        await renderQueue;
        if (ticket !== version) throw Error('Je mix is veranderd. Luister nog eens en sla hem dan op.');
        if (!output) throw Error(result.textContent || 'Kies een ander effect.');
        if (output === clip && remixing) throw Error('Kies een beat of effect voor je remix.');
        data.set('media[]', output, output.name);
        data.set('genre', form.elements.genre.value);
        for (const field of ['rpLimit','rpBeat','rpVolume','rpEffect','rpAmount']) data.delete(field);
      }
    };
  }

  async function prepare(form, data) {
    if (formSession?.form !== form) throw Error('Open het opnamevenster opnieuw.');
    await formSession.prepare(data);
  }
  return { render, setupForm, fields, clean, prepare, play, stop };
};
