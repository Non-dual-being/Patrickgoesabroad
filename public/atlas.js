// De zoekindex blijft in het geopende reisboek. Alleen de kaarttegels komen van buiten.
(() => {
  'use strict';
  let nextScope = null;
  const normalize = value => String(value ?? '').normalize('NFD')
    .replace(/\p{M}/gu, '').toLocaleLowerCase('nl').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const point = r => r?.lat != null && r.lng != null ? [Number(r.lat), Number(r.lng)] : null;
  const groupKey = xy => xy.map(n => n.toFixed(6)).join('/');
  const kinds = {
    story: ['Verhaal', 'Verhalen', 'pen', 'story', 'Lees verhaal'],
    idea: ['Reisidee', 'Reisideeën', 'pin', 'story', 'Bekijk idee'],
    audio: ['Geluid', 'Geluiden', 'music', 'listen', 'Luister'],
    album: ['Album', 'Albums', 'cam', 'album', 'Open album'],
    photo: ['Foto', 'Foto’s', 'cam', 'photo', 'Bekijk foto'],
    trip: ['Reis', 'Reizen', 'bag', 'choose', 'Naar de reis']
  };

  function indexBook(env) {
    const {state, trip, trips, basePoints = [], originals, pics, albums = [], scenes = [], showAll} = env;
    const projects = new Map(trips.map(t => [t.id, t]));
    const list = [];
    function add(r) {
      if (!showAll && r.trip !== trip.id) return;
      const t = projects.get(r.trip);
      if (!t) return;
      const [kind, , symbol, act, link] = kinds[r.kind];
      const by = state.people[r.person] || '';
      const text = normalize([r.title, r.place, r.body, r.extra, kind, by, t.name, t.label].join(' '));
      list.push({symbol, act, link, ...r, text, by, project:t.name, i:list.length});
    }

    // Antwoorden zijn een ingang naar het verhaal waar ze bij horen.
    const replies = new Map();
    for (const r of state.rows) {
      if (r.kind !== 'reply') continue;
      const key = r.trip + '/' + r.parent;
      replies.set(key, [replies.get(key), state.people[r.person], r.body].join(' '));
    }
    const storyReplies = r => replies.get(r.trip + '/' + r.id) || '';
    const photoIndex = new Map();
    const albumIndex = new Map(albums.map(r => [r.trip + '/' + r.id, r]));
    for (const p of pics) photoIndex.set(p.id, {...p, xy:point(p)});
    for (const r of originals) {
      const p = basePoints.find(x => x.trip === r.trip && String(x.key) === String(r.id));
      const pages = p?.id === 'forest' ? scenes.flatMap(s => [s.title, s.body]) : [];
      add({...r, kind:'story', key:r.id, focus:p?.id || r.id, xy:p?.xy || point(r),
        symbol:p?.symbol || 'pen', place:p ? [p.name,p.label].join(' · ') : r.place,
        extra:[r.lead, r.place, storyReplies(r), ...pages].join(' '), image:r.cover});
    }
    for (const r of state.rows) {
      if (r.kind === 'reply') continue;
      const images = r.files.filter(f => f.mime.startsWith('image/'));
      for (const [i,f] of images.entries()) {
        photoIndex.set(f.id, {
          trip:r.trip, id:f.id, person:r.person, place:r.place, xy:point(r), source:r.id,
          caption:f.caption || r.title, part:images.length > 1 ? (i + 1) + '/' + images.length : ''
        });
      }
      if (r.kind === 'album') {
        const key = r.trip + '/' + r.id;
        if (!albumIndex.has(key)) albumIndex.set(key, {...r, photos:images});
      }
      if (!['story','idea','audio'].includes(r.kind)) continue;
      const album = albumIndex.get(r.trip + '/' + r.album);
      add({...r, key:r.id, focus:r.id, xy:point(r), image:images[0]?.id,
        extra:[r.genre, storyReplies(r), album?.title, ...(r.scenes || []).flatMap(s => [s.title,s.body])].join(' ')});
    }
    for (const r of albumIndex.values()) {
      const photos = r.photos || [];
      add({...r, kind:'album', key:r.id, focus:r.id, xy:point(r), image:photos[0]?.id,
        extra:photos.map(p => p.caption).join(' '), part:photos.length + (photos.length === 1 ? ' foto' : ' foto’s')});
      for (const p of photos) {
        const photo = photoIndex.get(p.id);
        if (photo) photo.album = r.title;
      }
    }
    for (const t of trips) {
      if (!showAll && !t.entry && (!point(t) || basePoints.some(p => p.trip === t.id))) continue;
      add({kind:'trip', key:t.id, trip:t.id, focus:t.entry?.id, title:t.name,
        place:t.label, body:t.entry?.body, person:t.entry?.person, xy:point(t), image:t.entry?.files[0]?.id});
    }
    for (const p of photoIndex.values()) {
      add({...p, kind:'photo', key:p.id, focus:p.source || p.id, title:p.caption,
        extra:p.album, image:p.id});
    }
    return list;
  }

  window.patrickAtlas = env => {
    const {a, esc, icon, section, media, trip, makeMap, pin, showAll, pendingFocus, basePoints = []} = env;
    const previous = !pendingFocus && nextScope?.trip === trip.id ? nextScope : null;
    nextScope = null;
    const records = indexBook(env);
    const main = document.querySelector('#main');
    main.innerHTML = section('Reiskaart','idea','Plek toevoegen') + `
      <div class="ph-atlas">
        <div class="atlas-tools">
          <div class="switches" role="group" aria-label="Zoeken in">
            ${a('scope',esc(trip.name),!showAll?'on':'','one')}
            ${a('scope','Alle reizen',showAll?'on':'','all')}
          </div>
          <div class="atlas-search" role="search">
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15L22 22"/></svg>
            <input id="atlas-q" type="search" autocomplete="off" maxlength="160" placeholder="Zoek een plek, naam of herinnering" aria-label="Zoek een plek, naam of herinnering">
          </div>
          <select aria-label="Soort herinnering" id="atlas-kind">
            <option value="">Alle soorten</option>
            ${Object.entries(kinds).map(([v,k]) => `<option value="${v}">${k[1]}</option>`).join('')}
          </select>
        </div>
        <div class="atlasgrid">
          <div class="atlas-paper">
            <div class="map" id="map" role="region" aria-label="Plekken op de kaart"></div>
            <div class="atlas-note">
              <span hidden class="atlas-key">De gele lijn verbindt de twee plekken. De exacte wandeling en reddingsplek zijn onbekend.</span>
              <button type="button" class="atlas-fit">${icon('map',17)} Overzicht</button>
            </div>
          </div>
          <aside aria-label="Gevonden herinneringen">
            <div class="atlas-count" role="status" aria-live="polite"></div>
            <div class="atlas-found"></div>
          </aside>
        </div>
      </div></section>`;
    const root = main.querySelector('.ph-atlas');
    const input = root.querySelector('#atlas-q');
    const kind = root.querySelector('#atlas-kind');
    const mapEl = root.querySelector('#map');
    const found = root.querySelector('.atlas-found');
    const count = root.querySelector('.atlas-count');
    const center = point(trip) || [46,10];
    const map = makeMap(mapEl, center, point(trip) ? 6 : 4);
    const layers = L.layerGroup().addTo(map);
    const markers = new Map();
    const route = basePoints.filter(p => p.trip === trip.id);
    const zoom = r => r.kind === 'trip' ? 6 : 14;
    const firstName = r => r.by.split(' ')[0];
    let matches = [];

    for (const b of root.querySelectorAll('[data-act="scope"]')) {
      b.setAttribute('aria-pressed',String(b.classList.contains('on')));
    }
    function openButton(r) {
      return `<button type="button" class="link" data-atlas-open="${r.i}" aria-label="${r.link} · ${esc(r.title)}">${r.link}${icon('last',14)}</button>`;
    }
    function result(r) {
      const meta = [kinds[r.kind][0], firstName(r), r.part].filter(Boolean).join(' · ');
      const where = [showAll && r.kind !== 'trip' && r.project, r.place || r.album].filter(Boolean).join(' · ');
      const thumb = r.image ? `<img loading="lazy" decoding="async" alt="" src="${esc(media(r.image))}">` : icon(r.symbol,23);
      return `<article data-atlas-item="${r.i}">
        <button type="button" class="atlas-row" ${r.xy ? 'data-atlas-focus' : 'data-atlas-open'}="${r.i}"
          aria-label="${r.xy ? 'Toon op de kaart' : r.link} · ${esc(r.title)}">
          <span class="atlas-thumb">${thumb}</span>
          <span class="atlas-info"><small>${esc(meta)}</small><strong>${esc(r.title)}</strong></span>
          ${r.xy ? icon('pin',19) : ''}
        </button>
        ${where ? `<p>${esc(where)}</p>` : ''}
        <div class="atlas-actions">${openButton(r)}
          ${r.xy ? `<button type="button" data-atlas-focus="${r.i}">Zoom in</button>` : '<small>Zonder pin</small>'}
        </div>
      </article>`;
    }
    function fit() {
      if (!mapEl.isConnected) return;
      map.closePopup();
      const places = [...markers.values()].map(m => m.getLatLng());
      if (places.length > 1) map.fitBounds(places, {padding:[35,53],maxZoom:15,animate:false});
      else if (places.length) map.setView(places[0], zoom(matches.find(r => r.xy)), {animate:false});
      else map.setView(center, point(trip) ? 6 : 4, {animate:false});
    }
    function openResult(event) {
      const b = event.target.closest('[data-atlas-open]');
      if (!b) return;
      const r = records[Number(b.dataset.atlasOpen)];
      if (r) env.open(r.act, r.key, r.trip);
    }
    function mark(places) {
      const r = places[0];
      const name = places.map(x => x.title).join(' · ');
      const marker = L.marker(r.xy, {
        icon:pin(r.symbol,r.focus === 'forest'?'sun':''), title:name, alt:name
      }).addTo(layers);
      marker.getElement()?.setAttribute('aria-label', name);
      markers.set(groupKey(r.xy), marker);
      marker.bindPopup(() => {
        const content = document.createElement('div');
        content.className = 'atlas-popup';
        content.innerHTML = places.map(x => `<div data-popup-id="${x.i}"><strong>${esc(x.title)}</strong>
          ${x.place ? `<p>${esc(x.place)}</p>` : ''}${openButton(x)}</div>`).join('');
        content.addEventListener('click', openResult);
        return content;
      },{maxWidth:Math.min(240,Math.max(145,mapEl.clientWidth - 80)),autoPanPadding:[15,15]});
    }
    function focus(r) {
      if (!r?.xy) return;
      const marker = markers.get(groupKey(r.xy));
      if (!marker) return;
      map.setView(r.xy, zoom(r), {animate:false});
      marker.openPopup();
      const row = mapEl.querySelector(`[data-popup-id="${r.i}"]`);
      if (row) row.parentElement.scrollTop = row.offsetTop;
      if (mapEl.getBoundingClientRect().top < 0) {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        mapEl.scrollIntoView({block:'center',behavior:reduce?'auto':'smooth'});
      }
    }
    function search() {
      const words = normalize(input.value).split(/\s+/).filter(Boolean);
      matches = records.filter(r => (!kind.value || kind.value === r.kind) && words.every(w => r.text.includes(w)));
      const groups = new Map();
      for (const r of matches) {
        if (!r.xy) continue;
        const k = groupKey(r.xy);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(r);
      }
      map.closePopup();
      layers.clearLayers();
      markers.clear();
      const drawRoute = !showAll && route.length === 2 && route.every(p => groups.has(groupKey(p.xy)));
      root.querySelector('.atlas-key').hidden = !drawRoute;
      if (drawRoute) {
        for (const [color,weight] of [['#59420f',7],['#ffdc45',4]]) {
          L.polyline(route.map(p => p.xy), {color, weight, dashArray:'6,10', interactive:false, className:'route'}).addTo(layers);
        }
      }
      for (const places of groups.values()) mark(places);
      fit();
      count.innerHTML = `<strong>${matches.length} ${matches.length === 1 ? 'resultaat' : 'resultaten'}</strong>
        <span>${icon('pin',15)} ${groups.size} ${groups.size === 1 ? 'plek' : 'plekken'}</span>`;
      const pinned = matches.filter(r => r.xy);
      const rest = matches.filter(r => !r.xy);
      if (matches.length) {
        found.innerHTML = pinned.map(result).join('') +
          (rest.length ? '<h3>Ook in het reisboek</h3>' + rest.map(result).join('') : '');
      } else {
        found.innerHTML = `<div class="atlas-empty">${icon('map',34)}<h3>Even verdwaald?</h3>
          <p>Probeer een andere plek of naam.</p>
          <button type="button" class="link" data-atlas-clear>Wis filters</button>
          ${showAll ? '' : a('scope','Zoek in alle reizen','btn','all')}</div>`;
      }
      found.scrollTop = 0;
    }
    function selectGroup(e) {
      for (const row of found.querySelectorAll('.is-active')) row.classList.remove('is-active');
      if (e.type !== 'popupopen') return;
      for (const entry of e.popup.getElement().querySelectorAll('[data-popup-id]')) {
        found.querySelector(`[data-atlas-item="${entry.dataset.popupId}"]`)?.classList.add('is-active');
      }
    }
    map.on('popupopen popupclose', selectGroup);
    root.querySelector('.atlas-fit').addEventListener('click', fit);
    root.addEventListener('click', event => {
      if (event.target.closest('[data-act="scope"]')) {
        nextScope = {trip:trip.id, q:input.value, kind:kind.value};
      }
    });
    found.addEventListener('click', event => {
      const b = event.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-atlas-focus')) focus(records[Number(b.dataset.atlasFocus)]);
      else if (b.hasAttribute('data-atlas-clear')) {
        input.value = kind.value = '';
        search();
        input.focus();
      } else openResult(event);
    });
    if (previous) { input.value = previous.q; kind.value = previous.kind; }
    input.addEventListener('input', search);
    kind.addEventListener('change', search);
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter' && matches.length) {
        e.preventDefault();
        const first = matches.find(r => r.xy);
        if (first) focus(first);
        else found.querySelector('button')?.focus();
      }
    });
    search();
    if (pendingFocus != null) {
      focus(matches.find(r => r.xy && String(r.focus) === String(pendingFocus)));
    }
    return map;
  };
})();
