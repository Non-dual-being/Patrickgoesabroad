'use strict';

window.patrickDeck = function patrickDeck(env) {
  const {esc,icon,first,media,api,notify,modal,close,dialog,entries,main,state,project,apply}=env;
  const $=s=>document.querySelector(s);
  const buttons=(s,root=main)=>root.querySelectorAll(s);
  const selector=(a,i)=>`[data-dk="${a}"]${i==null?'':`[data-index="${i}"]`}`;
  const action=(a,i)=>$(selector(a,i));
  const padButton=(a,i,content,label,extra='')=>`<button type="button" data-dk="${a}" data-index="${i}" aria-label="${esc(label)}" title="${esc(label)}" ${extra}>${content}</button>`;
  const svg=(d,s=20)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const loopIcon=svg('<path d="M17 2l4 4-4 4M21 6H7a4 4 0 0 0-4 4m4 12-4-4 4-4m-4 4h14a4 4 0 0 0 4-4"/>',16);
  const stopIcon=svg('<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/>',18);
  const dial=svg('<path d="M5 4v3m0 4v9M12 4v9m0 4v3M19 4v5m0 4v7"/><circle cx="5" cy="9" r="2"/><circle cx="12" cy="15" r="2"/><circle cx="19" cy="11" r="2"/>',18);
  const saveIcon=svg('<path d="M4 3h12l5 5v13H3V3zm3 0v6h9V3M7 21v-7h10v7"/>',18);
  const folder=svg('<path d="M2 5h8l2 3h10v12H2zM2 11h20"/>',19);
  const down=svg('<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',16);
  const cut=(s,n)=>Array.from(s).slice(0,n).join('');
  const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
  // Namen en tekens van de knoppen staan los van de opgeslagen geluiden.
  const fx={
    toot:['Patrickje','<path d="M6 17a4 4 0 0 1 1-8 5 5 0 0 1 10-1 4.5 4.5 0 1 1 0 9M9 10a3 3 0 0 1 3-3M8 20h3m3-2h1m1 3h2"/>'],
    horn:['Toet toet','<path d="M3 11h4l10-6v14L7 13H3zM7 14l2 6h3l-2-5m10-6 2-1m-2 4h3m-3 3 2 1"/>'],
    siren:['Brandweer','<path d="M5 17v-4a7 7 0 0 1 14 0v4M3 17h18v4H3zM9 13a3 3 0 0 1 3-3M12 1v2m-9 1 2 2m16-2-2 2"/>'],
    bubbles:['Bubbels','<circle cx="8" cy="15" r="6"/><path d="M5 15a3 3 0 0 1 3-3"/><circle cx="15" cy="6" r="4"/><circle cx="20" cy="15" r="2"/>'],
    boing:['Boing!','<path d="M4 19c-3-7 18-11 16-6-2 5-18 3-15-2s15-7 14-3c-1 3-13 3-11-2 1-2 6-3 8-3M6 21h12"/>'],
    whistle:['Fluitje','<path d="M9 8a6 6 0 1 0 6 6h6V8h-7v2h-3V8zM9 5V2m-4 4L3 4m11 1 2-2"/><circle cx="9" cy="14" r="2"/>'],
    kick:['Boem','<ellipse cx="12" cy="10" rx="9" ry="3"/><path d="M3 10v7c3 4 15 4 18 0v-7M6 12l3 7 3-6 3 6 3-7M5 3l6 6m8-7-5 7"/>'],
    clap:['Klap','<path d="M7 12V6a1.5 1.5 0 0 1 3 0v5-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-12 5l-5-7c-1-2 1-3 3-1l2 2zM3 4l1 2m17-3-1 2"/>'],
    hat:['Tss tss','<path d="M3 11q9-8 18 0H3zm0 3h18m-9 0v6m-5 1h10M12 4v2m6 0 2-3M6 6 4 3"/>']
  };
  const effects={none:'Geen effect',echo:'Echo in de bergen',robot:'Robotstem',chipmunk:'Heliumstem',giant:'Reuzenstem',phone:'Telefooncel',reverse:'Achterstevoren'};
  const beats=window.patrickBeats;
  const refs=window.patrickBeatRefs,samples=window.patrickSamples;
  const drops=window.patrickDrops;
  const kits=[
    ['Drumkit','disco'],['DJ FX','partyrock'],['Arcade','techno'],
    ['Patrick op reis','party'],['Guilty Pleasures','billie']
  ];
  const bankButtons=['genrebank','hitbank','hitbank2'];
  const presetKeys=['drumkit','dj-fx','arcade','patrick-op-reis','guilty-pleasures','feest-in-bonnieux'];
  const bankOf=key=>!refs[key]?0:1+Math.floor(Object.keys(refs).indexOf(key)/9);
  const recordIcon=svg('<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/><path d="M5 12a7 7 0 0 1 7-7m0 14a7 7 0 0 0 7-7"/>',19);
  let releasePicker;
  const flat={master:85,bass:0,treble:0,tempo:0,quantize:false,filter:0};
  let taps=[],bankNumber=0,displayStep=-1;
  const presets=()=>Object.entries(fx).map(([id,f])=>({name:f[0],source:'fx:'+id,effect:'none',loop:false,volume:80}));
  const fresh=(base,empty)=>({
    id:base?.id||null,dirty:false, files:new Map(), volume:base?.volume??54,beat:base?.beat||'none',
    mix:{...flat,...base?.mix},
    pads:base?base.pads.map(p=>({...p})):presets().map(p=>empty?{...p,name:'',source:''}:p),empty
  });
  const dropIcons=[
    fx.kick[1],'<path d="M3 9v6m4-10v14m5-16v18m5-14v10m4-8v6"/>',
    '<path d="M5 6h14l3 11-2 2-5-4H9l-5 4-2-2zM6 11h4m-2-2v4m8-1h.1m2-2h.1"/>',
    '<circle cx="12" cy="12" r="5"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
    '<path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/><path d="M7 10v2m3-4v6m4-6v6m3-4v2"/>'
  ];
  function symbol(s,size){
    if(s.startsWith('drop:'))return svg(dropIcons[Math.floor((Number(s.slice(5))-1)/9)],size);
    return fx[s.slice(3)]?svg(fx[s.slice(3)][1],size):icon(s?'music':'plus',size);
  }
  const boards=()=>state().boards.filter(b=>b.trip===project().id);
  const byId=id=>boards().find(b=>String(b.id)===String(id));
  const songs=()=>entries().filter(r=>r.kind==='audio'&&r.files.length);
  const drafts=new Map();
  const pending=[];
  const muted=new Set(),solo=new Set();
  let channels=false,frame=0,lastPaint=0,pressedButton;
  let desk,engine,editSession,seq=0;
  let liveBeat='none',running=new Set(),recording=false,readying=false,saving=false,listenURL;
  const boardTitle=()=>byId(desk.id)?.title||desk.presetName||(desk.empty?'Nieuw bord':'De vakantiebende');
  const controls=['edit','save','library','crate'];
  const author=()=>first(state().person);
  function launch(){
    return `<button type="button" class="dk-launch" data-go="deck">
      <span class="dk-mini" aria-hidden="true">${'<i></i>'.repeat(9)}</span>
      <span><b>DJ Patrick</b><small>50 samples, ${drops.length} drops, ${Object.keys(beats).length} beats en jullie eigen opnames.</small></span>
      <strong>Open mengpaneel ${icon('last',17)}</strong></button>`;
  }
  function tile(p,i){
    const detail=p.effect!=='none'?effects[p.effect].split(' ')[0]:p.source?'':'Toevoegen';
    const name=p.name||'Geluid';
    return `<div class="dk-pad" data-pad="${i}">
      ${padButton('play',i,`<small>${i+1}</small><i></i>${symbol(p.source,32)}<strong>${esc(name)}</strong>`,
        p.source?`Speel ${name} · toets ${i+1}`:'Geluid toevoegen','aria-pressed="false"')}
      <div>${padButton('loop',i,loopIcon+'<span>Loop</span>',`Herhaal tegel ${i+1}`,`aria-pressed="${p.loop}" ${p.source?'':'disabled'}`)}
        ${padButton('edit',i,`<span>${esc(detail||'Wijzig')}</span>`+dial,`Tegel ${i+1} wijzigen`)}</div>
      <section class="dk-strip">
        <input aria-label="Volume tegel ${i+1}" type="range" min="0" max="100" step="1" value="${p.volume}" data-channel="${i}" ${p.source?'':'disabled'}>
        ${padButton('mute',i,'Mute',`Demp tegel ${i+1}`,`aria-pressed="false" ${p.source?'':'disabled'}`)}
        ${padButton('solo',i,'Solo',`Alleen tegel ${i+1} horen`,`aria-pressed="false" ${p.source?'':'disabled'}`)}
      </section>
      ${padButton('padstop',i,stopIcon,`Stop tegel ${i+1}`,'hidden')}
      </div>`;
  }
  const valueLabel=(key,value)=>key==='master'?value+'%':(value>0?'+':'')+value+' dB';
  function mixPanel(){
    return `<div class="dk-mix">
      <button data-dk="channels" type="button" aria-pressed="false">${dial}<span>Kanalen</span></button>
      ${Object.entries({master:'Master',bass:'Bas',treble:'Hoog'}).map(([k,label])=>
        `<label>${label}<output>${valueLabel(k,desk.mix[k])}</output>
        <input type="range" data-tone="${k}" aria-label="${label}" ${k==='master'?'min="0" max="100"':'min="-12" max="12"'} value="${desk.mix[k]}"></label>`
      ).join('')}
      <button type="button" data-dk="flat" title="Reset master, klank, mute en solo" aria-label="Reset master, klank, mute en solo">
        ${svg('<path d="M3 11a9 9 0 1 1 3 8M3 4v7h7"/>',17)}<span>Reset</span></button>
    </div>`;
  }
  function performancePanel(){
    return `<div class="dk-live" role="group" aria-label="Live bediening">
      <div class="dk-tempo">
        <button type="button" data-dk="slower" aria-label="Tempo één bpm lager">−</button>
        <label><input id="dk-bpm" aria-label="Tempo in bpm" type="number" inputmode="numeric" min="60" max="190" step="1"> BPM</label>
        <button type="button" data-dk="faster" aria-label="Tempo één bpm hoger">+</button>
        <button type="button" data-dk="tap" title="Tik minstens twee keer op de maat">Tap</button>
        <button type="button" data-dk="original" title="Herstel het oorspronkelijke tempo" aria-label="Oorspronkelijk tempo">↺</button>
      </div>
      <button data-dk="quantize" type="button" aria-pressed="false" title="Start losse tikken op de volgende halve tel">Op tel</button>
      <div class="dk-sync"><button type="button" data-dk="goBeat"></button>
      <div class="dk-bar" aria-hidden="true">${'<i></i>'.repeat(16)}</div></div>
      <div class="dk-sweep">
        <label for="dk-filter">Filter</label>
        <input id="dk-filter" type="range" min="-100" max="100" step="1" value="${desk.mix.filter}">
        <button type="button" data-dk="neutral" title="Zet filter uit" aria-label="Zet filter uit"></button>
      </div>
    </div>`;
  }
  const nativeTempo=()=>beats[desk.beat]?.[1]||120;
  const currentTempo=()=>desk.mix.tempo||nativeTempo();
  function showTempo(){
    const input=$('#dk-bpm');
    input.value=currentTempo();
    action('slower').disabled=currentTempo()<=60;
    action('faster').disabled=currentTempo()>=190;
    action('original').disabled=!desk.mix.tempo;
    action('quantize').setAttribute('aria-pressed',desk.mix.quantize);
  }
  function changeTempo(bpm,fromTap=false){
    if(!fromTap)taps=[];
    desk.mix.tempo=bpm===0?0:Math.min(190,Math.max(60,Math.round(bpm)));
    engine.tempo(currentTempo());showBeat();changed();
  }
  function tapTempo(){
    const now=performance.now();
    if(now-taps.at(-1)>1400)taps=[];
    if(now-taps.at(-1)<220)return;
    taps.push(now);
    if(taps.length>6)taps.shift();
    const intervals=taps.slice(1).map((t,i)=>t-taps[i]).sort((a,b)=>a-b);
    if(!intervals.length)return;
    const mid=Math.floor(intervals.length/2);
    const median=(intervals[mid]+intervals[Math.floor((intervals.length-1)/2)])/2;
    changeTempo(60000/median,true);
  }
  function sweep(value){
    const field=$('#dk-filter');
    field.value=value;
    const label=value===0?'Uit':(value<0?'LP ':'HP ')+Math.abs(value);
    field.setAttribute('aria-valuetext',value===0?'Uit':(value<0?'Laagdoorlaat ':'Hoogdoorlaat ')+Math.abs(value)+' procent');
    action('neutral').textContent=label;
    desk.mix.filter=value;engine.filter(value);
  }
  function bindPerformance(){
    const field=$('#dk-bpm'),slider=$('#dk-filter');
    field.onchange=()=>{
      if(field.value&&!saving)changeTempo(Number(field.value));
      else showTempo();
    };
    field.onkeydown=e=>{if(e.key==='Enter')field.blur()};
    slider.oninput=()=>{if(!saving){sweep(Number(slider.value));changed()}};
    slider.ondblclick=()=>action('neutral').click();
    engine.quantize(desk.mix.quantize);
    sweep(desk.mix.filter);
  }
  function paint(){
    main.innerHTML=`<section class="wrap dk-page">
      <div class="dk-top">
        <div><button class="triplink" data-go="radio">${icon('first',15)} Radio Patrick · ${esc(project().name)}</button>
          <h1>DJ Patrick<span class="dk-rays" aria-hidden="true"></span></h1></div>
        <div class="dk-nav"><button type="button" class="btn sc-open" data-dk="crate">${recordIcon} Samples <span>${50+drops.length}</span></button>
          <button type="button" class="btn outline" data-dk="library">${folder} Borden</button>
          <button type="button" class="btn" data-dk="save">${saveIcon} Bord bewaren</button></div>
      </div>
      <div class="dk-console">
        <div class="dk-screen">
          <div class="dk-name"><strong></strong><small></small></div>
          <div class="dk-signal" aria-label="Uitgangsniveau" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">${'<i></i>'.repeat(16)}</div>
          <div class="dk-transport">
            <button type="button" data-dk="stop">${stopIcon}<span>Stop alles</span></button>
            <button type="button" data-dk="take" aria-pressed="false"><i></i><span>Mix opnemen</span></button>
          </div>
        </div>
        ${performancePanel()}
        <div class="dk-grid">${desk.pads.map(tile).join('')}</div>
        <div class="dk-channels">
          <div class="dk-rhythm">
            <div class="dk-label"><h2>Beats</h2><span></span><div class="dk-pulse" aria-hidden="true">${'<i></i>'.repeat(4)}</div></div>
            <div class="sc-banks" role="group" aria-label="Kies een beatgroep">
              <button type="button" data-dk="genrebank">Genres</button>
              <button type="button" data-dk="hitbank">Hits 1</button>
              <button type="button" data-dk="hitbank2">Hits 2</button>
            </div>
            <div class="dk-beats"></div>
            <div class="sc-hint"></div>
            <label class="dk-level">Beatvolume<input value="${desk.volume}" aria-label="Beatvolume" type="range" min="0" max="100" step="1"><output>${desk.volume}%</output></label>
          </div>
          <div class="dk-take"></div>
        </div>
        ${mixPanel()}
      </div>
      <div class="dk-help"><span>${loopIcon} <strong>Loop</strong> herhaalt op de maat.</span> <span>${dial} <strong>Wijzig</strong> om te knippen of een effect te kiezen.</span>
        <span><strong>Kanalen</strong> voor volume, mute en solo.</span>${samples.link}</div>
      <details class="dk-tips"><summary>Zo speel je live</summary>
        <p>Start een beat en tik een paar keer op <b>Tap</b> in je eigen tempo. Met <b>Op tel</b> vallen losse tikken op de eerstvolgende halve tel. Loops lopen vanzelf mee. Als je het tempo wijzigt, verandert ook de toonhoogte van de beat en de loops.</p>
        <p>Schuif het filter naar links voor een doffe clubbas of naar rechts voor een dun radiogeluid. Tik op de filterwaarde om alles weer helder te laten klinken.</p>
        <p>Speel met <b>1 t/m 9</b> en stop alles met <b>Esc</b>. Sleep een geluidsbestand op een tegel om er een stukje uit te knippen. Na <b>Bord bewaren</b> vindt de familie dat stukje terug onder <b>Samples → Familie</b>. Bij <b>Borden</b> kun je de link kopiëren om hem door te sturen.</p>
      </details>
    </section>`;
    taps=[];displayStep=-1;
    boardStamp();beatBank(bankOf(desk.beat));showTake();resetChannels();engine.mix(desk.mix);
    bindPerformance();
    for(const input of buttons('input[data-tone]'))input.oninput=()=>{
      if(saving)return;
      const key=input.dataset.tone;
      desk.mix[key]=Number(input.value);
      input.parentElement.querySelector('output').textContent=valueLabel(key,desk.mix[key]);
      engine.mix(desk.mix);changed();
    };
    const range=$('.dk-level input');
    range.oninput=()=>{
      if(saving)return;
      desk.volume=Number(range.value);engine.beatVolume(solo.size?0:desk.volume);
      $('.dk-level output').textContent=desk.volume+'%';changed();
    };
  }
  function boardStamp(){
    const b=byId(desk.id);
    $('.dk-name strong').textContent=boardTitle();
    $('.dk-name small').innerHTML=desk.dirty?'Nog niet bewaard':b?'Van '+first(b.person)+(b.parent?' · Remix':''):'Tik op een tegel om te spelen';
  }
  function changed(){
    const base=desk.preset||fresh(byId(desk.id),desk.empty);
    desk.dirty=desk.beat!==base.beat||desk.volume!==base.volume||Object.keys(flat).some(k=>desk.mix[k]!==base.mix[k])||
      desk.pads.some((p,i)=>Object.keys(p).some(k=>p[k]!==base.pads[i][k]));
    boardStamp();
  }
  function beatBank(bank){
    bankNumber=bank;
    bankButtons.forEach((actionName,i)=>action(actionName).setAttribute('aria-pressed',String(i===bank)));
    $('.dk-beats').innerHTML=Object.entries(beats).filter(([k])=>bankOf(k)===bank).map(([k,b])=>
      `<button type="button" data-dk="beat" data-key="${k}" aria-pressed="false" title="${esc(refs[k]?.artist||b[0])} · ${b[1]} bpm"><b>${esc(b[0])}</b><small>${b[1]} bpm</small></button>`
    ).join('');
    showBeat();
  }
  function showBeat(){
    const label=$('.dk-label span');
    const current=liveBeat!=='none'?liveBeat:desk.beat;
    const ref=refs[current],other=current!=='none'&&bankOf(current)!==bankNumber;
    const transport=action('goBeat'),playing=liveBeat!=='none';
    const beatName=beats[current]?.[0]||beats.disco[0];
    transport.title=(playing?'Stop ':'Start ')+beatName;
    transport.setAttribute('aria-label',transport.title);
    transport.setAttribute('aria-pressed',playing);
    transport.innerHTML=(playing?stopIcon:icon('play',16))+`<span>${esc(beatName)}</span>`;
    label.textContent=liveBeat!=='none'?(solo.size?'Solo actief':other?beats[liveBeat][0]:'In de maat'):desk.beat!=='none'?'Tik om te starten':'Kies een ritme';
    $('.sc-hint').innerHTML=other?`<button type="button" data-dk="${bankButtons[bankOf(current)]}">Naar ${esc(beats[current][0])} ↗</button>`:
      ref?`Eigen ritme · <a target="_blank" rel="noopener noreferrer" href="${esc(ref.url)}">Tempo van ${esc(ref.artist)} ↗</a>`:
      bankNumber?'Eigen ritmes op het tempo van bekende hits.':'';
    for(const b of buttons('[data-dk=beat]')){
      const selected=current===b.dataset.key;
      b.setAttribute('aria-pressed',String(liveBeat===b.dataset.key));
      b.querySelector('small').textContent=(selected?currentTempo():beats[b.dataset.key][1])+' bpm';
      b.classList.toggle('dk-preferred',liveBeat==='none'&&desk.beat===b.dataset.key);
    }
    showTempo();
    signal();
  }
  function signal(){
    if(!frame)frame=requestAnimationFrame(drawMeter);
  }
  function drawMeter(now){
    frame=0;
    if(!engine)return;
    const active=running.size||liveBeat!=='none'||editSession;
    if(active)signal();
    if(active&&now-lastPaint<32)return;
    lastPaint=now;
    const {peak,step}=active?engine.meter():{peak:0,step:-1};
    const count=Math.ceil(Math.sqrt(peak)*16);
    const bar=$('.dk-signal');
    bar.setAttribute('aria-valuenow',Math.round(100*peak));
    Array.from(bar.children).forEach((lamp,i)=>lamp.classList.toggle('lit',i<count));
    buttons('.dk-pulse i').forEach((lamp,i)=>lamp.classList.toggle('lit',i===step));
    const perf=engine.performance();
    const next=perf.bpm?Math.floor(perf.position)%16:-1;
    if(next!==displayStep){
      displayStep=next;
      buttons('.dk-bar i').forEach((lamp,i)=>lamp.classList.toggle('on',i===next));
    }
    for(const i of running)action('play',i).style.setProperty('--played',(perf.pads[i]||0)*100+'%');
  }
  function markPad(i,on){
    if(i===-1){
      const b=dialog.querySelector('[data-dk=preview]');
      if(b){b.innerHTML=on?stopIcon+' Stop':icon('play',16)+' Luister';b.setAttribute('aria-pressed',on)}
      return;
    }
    if(on)running.add(i);else running.delete(i);
    action('play',i)?.setAttribute('aria-pressed',String(on));
    if(!on)action('play',i)?.style.removeProperty('--played');
    action('padstop',i).hidden=!on;
    signal();
  }
  function mutedPad(i){return muted.has(i)||(solo.size>0&&!solo.has(i))}
  function levelOf(i){return mutedPad(i)?0:desk.pads[i].volume}
  function levels(){
    desk.pads.forEach((p,i)=>{
      action('mute',i).setAttribute('aria-pressed',muted.has(i));
      action('solo',i).setAttribute('aria-pressed',solo.has(i));
      const pad=$('[data-pad="'+i+'"]');
      pad.classList.toggle('dk-muted',mutedPad(i));
      pad.classList.toggle('dk-solo',solo.has(i));
      engine.padVolume(i,levelOf(i));
    });
    engine.beatVolume(solo.size?0:desk.volume);
    showBeat();
  }
  function resetChannels(){channels=false;muted.clear();solo.clear();levels()}
  main.addEventListener('input',e=>{
    if(!engine||saving||!e.target.matches('input[data-channel]'))return;
    const i=Number(e.target.dataset.channel),pad=desk.pads[i];
    pad.volume=Number(e.target.value);
    engine.padVolume(i,levelOf(i));changed();
  });

  function releaseURL(){
    $('.dk-take audio')?.pause();
    if(listenURL)URL.revokeObjectURL(listenURL);
    listenURL=null;
  }
  function showTake(){
    releaseURL();
    const box=$('.dk-take');
    if(recording){
      box.innerHTML=`<div class="dk-label"><h2>Opname</h2><span class="dk-hot">REC</span></div>
        <div class="dk-clock"><b>0:00</b> / 3:00</div><meter min="0" max="1" value="0" aria-label="Opnameniveau"></meter>
        <small>Alles wat je speelt komt in de mix.</small>`;
    }else if(desk.take){
      listenURL=URL.createObjectURL(desk.take);
      box.innerHTML=`<div class="dk-label"><h2>Jouw mix</h2><a download="DJ-Patrick.wav" href="${listenURL}" title="WAV downloaden">${down} WAV</a></div>
        <audio controls aria-label="Luister je mix terug" src="${listenURL}"></audio>`+
        (desk.published?`<button class="btn dk-pub" data-go="radio">${icon('play',15)} Naar Radio Patrick</button>`:
          `<button class="btn dk-pub" data-dk="publish">${icon('music',17)} Op Radio Patrick zetten</button>`);
      box.querySelector('audio').onplay=()=>engine.stopAll();
    }else{
      box.innerHTML=`<div class="dk-label"><h2>Jouw mix</h2></div>
        <div class="dk-reel" aria-hidden="true"><i></i><i></i></div>
        <p>Druk op <b>Mix opnemen</b>, speel je set en luister ’m hier terug.</p>`;
    }
  }
  function busy(r){
    recording=r;readying=false;
    const rec=action('take');
    rec.disabled=false;rec.setAttribute('aria-pressed',r);
    rec.querySelector('span').textContent=r?'Stop opname':'Mix opnemen';
    for(const a of controls)for(const b of buttons(selector(a)))b.disabled=r;
    $('.dk-console').classList.toggle('dk-recording',r);
    showTake();
    const queued=pending.splice(0);
    if(r)for(const start of queued)start();
  }
  async function recordTake(confirmed=false){
    if(readying)return;
    const audio=engine,draft=desk;
    if(recording){
      readying=action('take').disabled=true;
      const file=await audio.finish();
      if(audio===engine&&!file&&recording)busy(false);
      return;
    }
    if(!confirmed&&desk.take&&!desk.published){
      modal(`<h2>Nieuwe opname?</h2><p>Je huidige mix staat nog niet op de radio. Download hem eerst of vervang hem door een nieuwe opname.</p>
        <div class="actions"><button class="btn red" data-dk="replace">Nieuwe mix opnemen</button><button class="link" data-act="close">Terug</button></div>`,'dk-sheet');
      return;
    }
    pauseTake();
    readying=action('take').disabled=true;
    action('take').querySelector('span').textContent='Starten…';
    const ok=await audio.record();
    if(engine!==audio||draft!==desk)return;
    busy(ok);
  }
  function makeEngine(){
    const draft=desk;
    const audio=window.patrickDeckAudio({
      onPad:(i,on)=>{if(audio===engine)markPad(i,on)},
      onBeat:key=>{if(audio===engine){liveBeat=key;showBeat()}},
      onTick:(secs,peak)=>{
        if(engine!==audio||!recording)return;
        const t=clock(secs),out=$('.dk-clock b');
        if(out.textContent!==t){
          out.textContent=t;
          action('take').querySelector('span').textContent='Stop · '+t;
        }
        $('.dk-take meter').value=peak;
      },
      onTake:file=>{
        draft.take=file;draft.published=false;
        if(audio===engine){
          audio.stopAll();busy(false);
          $('.dk-take').scrollIntoView({block:'nearest',behavior:'smooth'});
          notify('Je mix is klaar om terug te luisteren.');
        }
      },
      onError:msg=>{
        if(audio!==engine)return;
        if(dialog.open&&dialog.querySelector('[role=alert]'))dialog.querySelector('[role=alert]').textContent=msg;
        else notify(msg);
        if(recording&&/opname is onderbroken|niets te horen/.test(msg))busy(false);
      }
    });
    return audio;
  }
  function pauseTake(){ $('.dk-take audio')?.pause() }
  async function sourceFile(source,local,signal){
    if(source.startsWith('local:'))return local||desk.files.get(source);
    const id=source.split(':')[1];
    if(source.startsWith('drop:'))return drops.find(drop=>drop.id===id).make();
    const res=await fetch(source.startsWith('sample:')?samples.url(samples.byID(id)):media(id),{signal});
    if(!res.ok)throw Error();
    return res.blob();
  }
  function trigger(i,pad,local){
    pauseTake();
    return engine.trigger(i,pad,()=>sourceFile(pad.source,local));
  }
  function play(i){
    if(readying){
      if(!recording&&desk.pads[i].source)pending.push(()=>play(i));
      return;
    }
    const p=desk.pads[i];
    if(!p.source){if(!recording)edit(i);return}
    trigger(i,{...p,volume:levelOf(i)});
  }
  function setBeat(key){
    if(readying){
      if(!recording)pending.push(()=>setBeat(key));
      return;
    }
    const next=liveBeat===key?'none':key;
    pauseTake();
    if(desk.beat!==next){
      if(desk.beat!=='none'&&next!=='none'){desk.mix.tempo=0;taps=[]}
      desk.beat=next;changed();
    }
    engine.beat(next,solo.size?0:desk.volume,desk.mix.tempo||undefined);
  }
  function clean(){
    releasePicker?.();releasePicker=null;
    if(editSession){
      engine?.stopPad(-1);
      editSession.destroy();
      editSession=null;
    }
  }
  function familyBank(){
    return {family:window.patrickFamilyClips({boards,first}),sourceURL:source=>media(source.split(':')[1])};
  }
  function crate(){
    engine.stopAll();pauseTake();
    modal('<div class="sc-picker"></div>','dk-sheet sc-modal');
    releasePicker=samples.picker(dialog.querySelector('.sc-picker'),{
      esc,icon,...familyBank(),pads:desk.pads,onChoose:(index,sound)=>edit(index,null,sound)
    });
  }
  function edit(i,drop,initial){
    engine.stopAll();pauseTake();
    const p={...desk.pads[i]};
    let local,selection,trimmed=false,uploadTitle='Mijn opname',mic=false,busy=false;
    const request=new AbortController();
    const fromRadio=songs();
    modal(`<form id="dk-edit">
      <div class="sc-picker" hidden></div>
      <small class="eyebrow">Tegel ${i+1} van 9</small><h2>Maak ’m van jou</h2>
      <div class="dk-source">
        <button type="button" class="btn red" data-dk="mic" aria-pressed="false">${icon('mic',18)} Opnemen</button>
        <label class="btn outline">${icon('music',18)} Bestand<input type="file" accept=".mp3,.m4a,.aac,.wav,.ogg,.webm,audio/*" aria-label="Geluid uploaden"></label>
      </div>
      <small role="status">Neem op of kies een bestand tot 15 minuten en 80 MB. Knip er tot 30 seconden uit.</small>
      <div class="dk-pick">
        <button type="button" class="sc-pick" data-dk="pick">${recordIcon} Muziek, drops &amp; familie ${icon('last',16)}</button>
        <small class="sc-songinfo"></small>
        ${desk.take?'<button class="dk-reuse" type="button" data-dk="reuse">Gebruik mijn laatste mix</button>':''}
        <details ${fromRadio.length&&(!p.source||p.source.startsWith('fx:'))?'open':''}><summary>Radio Patrick (${fromRadio.length})</summary>
          <div class="dk-tracks">${fromRadio.map(r=>`<button type="button" data-dk="radio" data-index="${r.id}">${icon('music',15)}<span>${esc(r.title)}</span><small>${first(r.person)} · ${clock(r.duration)}</small></button>`).join('')||'<small>Nog geen opnames bij deze reis.</small>'}</div>
        </details>
        <details><summary>Patrick-geluiden</summary><div class="dk-fx">${Object.entries(fx).map(([k,f])=>
          `<button type="button" data-dk="fx" data-key="${k}">${symbol('fx:'+k,19)} ${f[0]}</button>`).join('')}</div></details>
      </div>
      <div class="dk-wavebox"></div>
      <div class="dk-dials">
        <label>Naam van tegel<input name="name" maxlength="40" value="${esc(p.name)}" placeholder="Mijn geluid"></label>
        <label>Effect<select name="effect">${Object.entries(effects).map(([k,v])=>`<option value="${k}" ${p.effect===k?'selected':''}>${v}</option>`).join('')}</select></label>
      </div>
      <label class="dk-level">Volume<input type="range" min="0" max="100" step="1" name="volume" value="${p.volume}"><output>${p.volume}%</output></label>
      <p class="error" role="alert"></p>
      <div class="dk-confirm">
        <button type="button" class="btn outline" data-dk="preview" aria-pressed="false">${icon('play',16)} Luister</button>
        <button type="submit" class="btn" data-dk="apply">Op tegel zetten</button>
      </div>
      ${p.source?'<button type="button" data-dk="clear" class="link">Tegel leegmaken</button>':''}
    </form>`,'dk-sheet dk-editor');
    const form=$('#dk-edit'),status=form.querySelector('[role=status]'),error=form.querySelector('[role=alert]');
    const name=form.elements.name,level=form.elements.volume,effect=form.elements.effect,file=form.querySelector('[type=file]');
    const wait=()=>{
      action('apply').disabled=action('preview').disabled=busy||mic||!p.source;
      action('mic').disabled=busy;
      for(const b of buttons('.dk-pick button,[data-dk=clear]',form))b.disabled=busy||mic;
      effect.disabled=file.disabled=busy||mic;
    };
    const clips=window.patrickClips({
      container:form.querySelector('.dk-wavebox'),
      onChange:changed=>{
        engine.stopPad(-1);selection=null;trimmed=changed;
      },
      onStatus:(msg,working)=>{status.textContent=msg;busy=working;wait()},
      onMic:on=>{
        mic=on;
        action('mic').setAttribute('aria-pressed',on);
        action('mic').innerHTML=on?stopIcon+' Stop':icon('mic',18)+' Opnemen';
        wait();
      },
      onError:m=>{error.textContent=m},
      onReady:blob=>{local=blob;setSource('local:'+(++seq),uploadTitle)}
    });
    editSession={destroy(){request.abort();clips.destroy()}};
    function current(){
      if(!trimmed)return {source:p.source,file:local};
      if(!selection)selection={source:'local:'+(++seq),file:clips.cut()};
      return selection;
    }
    function preview(){
      const {source,file}=current();
      trigger(-1,{...p,source,loop:false},file);
    }
    function collapse(){
      for(const list of form.querySelectorAll('details'))list.open=false;
    }
    async function inspect(){
      status.textContent='Geluid laden…';busy=true;wait();
      try{
        const file=await sourceFile(p.source,local,request.signal);
        if(request.signal.aborted)return;
        if(!file)throw Error();
        await clips.inspect(file);
      }catch{
        if(request.signal.aborted)return;
        busy=false;status.textContent='';wait();
        error.textContent='Geluid laden lukt niet. Kies een ander geluid of probeer het later opnieuw.';
      }
    }
    function update(){
      for(const b of buttons('.dk-pick button',form)){
        const track=fromRadio.find(s=>String(s.id)===b.dataset.index);
        b.setAttribute('aria-pressed',p.source===(track?'radio:'+track.files[0].id:'fx:'+b.dataset.key));
      }
      wait();
    }
    function setSource(source,label){
      engine.stopPad(-1);error.textContent='';
      trimmed=false;selection=null;collapse();
      if(!name.value.trim()||name.value===p.name)name.value=cut(label,40);
      p.name=cut(label,40);p.source=source;
      if(!source.startsWith('local:')){local=null;status.textContent='Gekozen · '+label}
      songInfo();update();
    }
    function songInfo(){
      const sample=p.source.startsWith('sample:')&&samples.byID(p.source.slice(7));
      form.querySelector('.sc-songinfo').innerHTML=sample?
        `${esc(sample.title)} · Kevin MacLeod · ${samples.link}`:'';
    }
    function choose(sample){
      clips.clear();
      if(sample.source)setSource(sample.source,sample.name);
      else if(sample.make)setSource('drop:'+sample.id,sample.title);
      else setSource('sample:'+sample.id,sample.alias);
      inspect();
    }
    function browse(){
      engine.stopPad(-1);
      const pane=form.querySelector('.sc-picker');
      pane.hidden=false;
      dialog.classList.add('sc-modal');form.classList.add('sc-browsing');
      function back(){
        releasePicker?.();releasePicker=null;pane.hidden=true;
        dialog.classList.remove('sc-modal');form.classList.remove('sc-browsing');
        action('pick').focus({preventScroll:true});dialog.scrollTop=0;
      }
      releasePicker=samples.picker(pane,{esc,icon,...familyBank(),index:i,pads:desk.pads,onReturn:back,
        onChoose:(_,sample)=>{back();choose(sample)}});
      dialog.scrollTop=0;pane.querySelector('.sc-back').focus({preventScroll:true});
    }
    function load(f){
      if(!f||mic||busy)return;
      engine.stopPad(-1);error.textContent='';
      if(trimmed){const part=current();p.source=part.source;local=part.file;trimmed=false}
      uploadTitle=f.name.replace(/\.[^.]+$/,'')||'Mijn geluid';clips.load(f);
    }
    function put(next){
      const old=desk.pads[i];
      if(old.source!==next.source)desk.files.delete(old.source);
      if(local&&next.source.startsWith('local:'))desk.files.set(next.source,local);
      desk.pads[i]=next;close();changed();
      $(`[data-pad="${i}"]`).outerHTML=tile(next,i);
      if(!next.source){muted.delete(i);solo.delete(i)}
      levels();
      action('play',i).focus({preventScroll:true});
    }
    file.onchange=()=>{load(file.files[0]);file.value=''};
    level.oninput=()=>{
      p.volume=Number(level.value);form.querySelector('.dk-level output').textContent=p.volume+'%';
      engine.padVolume(-1,p.volume);
    };
    effect.onchange=()=>{
      engine.stopPad(-1);p.effect=effect.value;
      if(p.source&&!mic&&!busy)preview();
    };
    form.onclick=e=>{
      const b=e.target.closest('button');
      if(!b||b.disabled)return;
      const {dk,key,index}=b.dataset;
      if(dk==='mic'){
        if(trimmed){const part=current();p.source=part.source;local=part.file;trimmed=false}
        engine.stopPad(-1);error.textContent='';uploadTitle='Mijn opname';clips.mic();
      }else if(dk==='pick')browse();
      else if(dk==='fx'){clips.clear();setSource('fx:'+key,fx[key][0])}
      else if(dk==='reuse'){load(desk.take)}
      else if(dk==='radio'){
        const s=fromRadio.find(r=>String(r.id)===index);
        if(s){clips.clear();setSource('radio:'+s.files[0].id,s.title);inspect()}
      }else if(dk==='preview')preview();
      else if(dk==='clear')put({source:'',name:'',effect:'none',loop:false,volume:80});
    };
    form.onsubmit=e=>{
      e.preventDefault();
      if(!busy&&!mic&&p.source){
        const part=current();
        local=part.file;
        put({...p,source:part.source,name:name.value.trim()||p.name||'Geluid'});
      }
    };
    songInfo();update();
    if(initial)choose(initial);
    else if(drop)load(drop);
    else if(p.source&&!p.source.startsWith('fx:'))inspect();
  }

  function save(publish){
    if(publish&&!desk.take)return;
    const draft=desk,trip=project(),id=desk.id,original=byId(id);
    const title=publish?'Mijn mix · '+boardTitle():original?original.title+' · remix':boardTitle();
    pauseTake();
    modal(`<form id="${publish?'dk-publish':'dk-save'}">
      <small class="eyebrow">${esc(trip.name)} · ${author()}</small>
      <h2>${publish?'Op Radio Patrick':'Bord bewaren'}</h2>
      <p>${publish?'De hele familie kan je opname terugluisteren. Bewaar ook je bord als ze met de tegels mogen spelen.':
        original?'Je bewaart je eigen versie van <b>'+esc(original.title)+'</b> van '+first(original.person)+'. Het vorige bord blijft bestaan.':
        'Iedereen op deze reis kan met jouw negen tegels en beat spelen en een eigen versie bewaren.'}</p>
      ${!publish&&draft.pads.some(p=>p.source.startsWith('local:'))?
        '<p>Je geselecteerde fragmenten komen ook bij <b>Samples → Familie</b>. Kies audio die je mag delen.</p>':''}
      <label>${publish?'Titel van de mix':'Naam van het bord'}<input name="title" maxlength="80" required value="${esc(cut(title,80))}"></label>
      ${publish?`<label>Genre<select name="genre">${['Muziek','Patrick','Blooper','Uitspraak','Sfeer','Overig'].map(g=>`<option>${g}</option>`).join('')}</select></label>`:''}
      <p class="error" role="alert"></p>
      <button class="btn red" type="submit">${publish?'Op Radio Patrick zetten':original?'Nieuwe versie bewaren':'Bord bewaren'}</button>
    </form>`,'dk-sheet');
    const form=dialog.querySelector('form');
    form.elements.title.select();
    form.onsubmit=async e=>{
      e.preventDefault();
      if(saving)return;
      const submit=form.querySelector('[type=submit]'),err=form.querySelector('[role=alert]');
      if(!form.elements.title.value.trim()){err.textContent='Vul een naam in.';return}
      const data=new FormData(form),label=submit.textContent;
      data.set('trip',trip.id);
      if(publish){
        data.set('kind','audio');data.set('media[]',draft.take,'patrick-set.wav');
      }else{
        const pads=draft.pads.map((p,i)=>{
          if(!p.source.startsWith('local:'))return p;
          data.set('clips['+i+']',draft.files.get(p.source),'tegel.wav');
          return {...p,source:'local:'+i};
        });
        if(draft.id)data.set('parent',String(draft.id));
        data.set('board',JSON.stringify({pads,volume:draft.volume,beat:draft.beat,mix:draft.mix}));
      }
      err.textContent='';submit.disabled=saving=true;submit.textContent='Opslaan…';
      try{
        const next=await api(publish?'add':'board',data);
        if(next.person!==state().person)return;
        apply(next);
        if(publish)draft.published=true;
        else{
          const saved=next.boards.find(b=>b.id===next.savedBoard);
          draft.id=saved.id;draft.preset=null;draft.presetName='';draft.slug=null;
          draft.pads=saved.pads.map(p=>({...p}));
          draft.dirty=false;draft.files.clear();
        }
        if(!form.isConnected||!dialog.open||draft!==desk)return;
        close();
        if(publish)showTake();
        else{stampURL();boardStamp()}
        notify(publish?'Je mix staat op Radio Patrick.':'Bord bewaard voor de hele familie.');
      }catch(error){err.textContent=error.message}
      finally{saving=submit.disabled=false;submit.textContent=label}
    };
  }
  function stampURL(){
    const slug=desk.id||desk.slug;
    history.replaceState(null,'','#'+project().id+'/deck'+(slug?'/'+slug:''));
  }
  function library(){
    pauseTake();
    const list=boards();
    modal(`<small class="eyebrow">${esc(project().name)}</small><h2>Onze borden</h2>
      <div class="dk-pickboard">
        <button type="button" class="btn outline" data-dk="open" data-index="factory">Vakantiegeluiden</button>
        <button type="button" class="btn outline" data-dk="open" data-index="blank">${icon('plus',15)} Leeg bord</button>
      </div>
      <button type="button" class="btn sc-set" data-dk="open" data-index="partyset">${recordIcon} Feest in Bonnieux · 9 samples</button>
      <div class="dk-kits">${kits.map(([name,beat],i)=>`<button type="button" data-dk="open" data-index="drops${i}">
        <b>${name}</b><small>${esc(beats[beat][0])} · ${beats[beat][1]} bpm</small></button>`).join('')}</div>
      <p>Iedereen kan een eigen versie maken. Je vindt het origineel hier altijd terug.</p>
      ${byId(desk.id)||desk.slug?`<button type="button" data-dk="copy" class="btn dk-copy">Kopieer link naar ${esc(boardTitle())}</button>
      ${desk.dirty?'<small>De link opent het origineel. Bewaar eerst je bord om je wijzigingen te delen.</small>':''}
      <input type="text" aria-label="Bordlink voor de familie" hidden readonly data-dk="boardlink">`:''}
      <div class="dk-list">${list.map(b=>{
        const origin=byId(b.parent);
        return `<button type="button" data-dk="open" data-index="${b.id}" aria-current="${b.id===desk.id}">
          <span class="dk-mini" aria-hidden="true">${b.pads.map(p=>p.source?'<i></i>':'<i class="dk-off"></i>').join('')}</span>
          <span><b>${esc(b.title)}</b><small>${first(b.person)} · ${esc(b.created.slice(0,10).split('-').reverse().join('-'))}${origin?' · Remix van '+esc(origin.title):' · Origineel'}</small></span>${icon('last',17)}</button>`;
      }).join('')||'<p>Er is nog geen bord bewaard voor deze reis.</p>'}</div>`,'dk-sheet');
  }
  async function copyBoard(){
    const url=new URL(location.href);
    url.search='';
    url.hash=project().id+'/deck/'+(desk.id||desk.slug);
    const field=action('boardlink');
    try{
      await navigator.clipboard.writeText(url.href);
      if(field.isConnected)action('copy').textContent='Link naar het bord gekopieerd!';
    }catch{
      if(field.isConnected){field.value=url.href;field.hidden=false;field.select()}
    }
  }
  function openBoard(key,confirmed=false){
    if(desk.dirty&&!confirmed){
      modal(`<h2>Van bord wisselen?</h2>
        <p>Je wijzigingen aan het mengpaneel zijn nog niet bewaard. Je laatste mixopname blijft hier staan.</p>
        <div class="dk-confirm"><button class="btn outline" data-dk="discard" data-index="${esc(key)}">Toch wisselen</button>
        <button class="btn" data-dk="save">Eerst bewaren</button></div>`,'dk-sheet');
      return;
    }
    const selected=byId(key);
    const kit=kits.findIndex((_,i)=>key==='drops'+i);
    if(!selected&&kit<0&&!['factory','blank','partyset'].includes(key))return;
    close();engine.stopAll();
    const slug=key==='partyset'?'feest-in-bonnieux':presetKeys[kit];
    Object.assign(desk,newDesk(selected,key==='blank',slug));
    stampURL();paint();
  }
  function newDesk(selected,empty,slug){
    const draft={...fresh(selected,empty),presetName:'',preset:null,slug};
    const kit=presetKeys.indexOf(slug);
    if(slug==='feest-in-bonnieux'){
      draft.presetName='Feest in Bonnieux';draft.beat='barbra';
      draft.pads=['01','03','10','11','15','29','30','35','38'].map(id=>({
        name:samples.byID(id).alias,source:'sample:'+id,effect:'none',loop:false,volume:80
      }));
    }else if(kit>=0){
      [draft.presetName,draft.beat]=kits[kit];
      draft.pads=drops.slice(kit*9,kit*9+9).map(d=>({
        name:d.title,source:'drop:'+d.id,effect:'none',loop:false,volume:80
      }));
      draft.mix.quantize=true;
    }
    if(draft.presetName)draft.preset=fresh(draft,false);
    return draft;
  }
  function click(e){
    const b=e.target.closest('button[data-dk]');
    if(!b||b.disabled||!engine||saving)return;
    const {dk,key,index}=b.dataset,i=Number(index);
    if((recording||readying)&&controls.includes(dk))return;
    switch(dk){
      case 'play':
        if(e.detail&&pressedButton===b){pressedButton=null;break}
        play(i);break;
      case 'padstop':engine.stopPad(i);break;
      case 'channels':
        channels=!channels;
        b.setAttribute('aria-pressed',channels);
        b.querySelector('span').textContent=channels?'Tegels':'Kanalen';
        $('.dk-console').classList.toggle('dk-mixing',channels);
        if($('.dk-grid').getBoundingClientRect().top<40)
          $('.dk-grid').scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
        break;
      case 'mute':case 'solo':{
        const set=dk==='solo'?solo:muted;
        if(!set.delete(i)){set.add(i);(dk==='solo'?muted:solo).delete(i)}
        levels();
        break;
      }
      case 'flat':
        for(const input of buttons('input[data-tone]')){
          input.value=flat[input.dataset.tone];
          input.dispatchEvent(new Event('input'));
        }
        sweep(0);desk.mix.quantize=false;engine.quantize(false);changeTempo(0);
        muted.clear();solo.clear();levels();break;
      case 'tap':tapTempo();break;
      case 'slower':changeTempo(currentTempo()-1);break;
      case 'faster':changeTempo(currentTempo()+1);break;
      case 'original':changeTempo(0);break;
      case 'neutral':sweep(0);changed();break;
      case 'quantize':
        desk.mix.quantize=!desk.mix.quantize;
        engine.quantize(desk.mix.quantize);showTempo();changed();break;
      case 'loop':{
        const p=desk.pads[i];
        p.loop=!p.loop;b.setAttribute('aria-pressed',String(p.loop));
        engine.padLoop(i,p.loop);changed();
        break;
      }
      case 'edit':edit(i);break;
      case 'crate':crate();break;
      case 'hitbank':case 'genrebank':case 'hitbank2':beatBank(bankButtons.indexOf(dk));break;
      case 'beat':setBeat(key);break;
      case 'goBeat':
        if(liveBeat!=='none')engine.beat('none',0);
        else setBeat(desk.beat==='none'?'disco':desk.beat);
        break;
      case 'copy':copyBoard();break;
      case 'stop':
        engine.stopAll();pauseTake();
        if(readying){pending.length=0;engine.finish()}
        else if(recording)recordTake();
        break;
      case 'take':recordTake();break;
      case 'replace':close();recordTake(true);break;
      case 'publish':save(true);break;
      case 'save':save(false);break;
      case 'library':library();break;
      case 'open':case 'discard':openBoard(index,dk==='discard');break;
    }
  }
  document.addEventListener('click',click);
  main.addEventListener('pointerdown',e=>{
    pressedButton=null;
    if(!engine||saving||e.button!==0||e.pointerType!=='mouse')return;
    const b=e.target.closest('button[data-dk=play]');
    if(b&&desk.pads[b.dataset.index].source){
      pressedButton=b;play(Number(b.dataset.index));
    }
  });
  document.addEventListener('keydown',e=>{
    if(!engine||dialog.open||e.altKey||e.ctrlKey||e.metaKey||e.repeat||saving||e.target.matches('input:not([type=range]),textarea,select'))return;
    if(/^[1-9]$/.test(e.key)){e.preventDefault();play(Number(e.key)-1)}
    else if(e.key==='Escape')action('stop').click();
  });
  for(const type of ['dragover','dragleave','drop']){
    main.addEventListener(type,e=>{
      const pad=e.target.closest('[data-pad]');
      if(!engine||!pad||!e.dataTransfer.types.includes('Files'))return;
      e.preventDefault();
      if(recording||readying||saving)return;
      if(type==='dragover')pad.classList.add('dk-drag');
      else if(type==='drop'||!pad.contains(e.relatedTarget))pad.classList.remove('dk-drag');
      if(type==='drop'&&e.dataTransfer.files[0])edit(Number(pad.dataset.pad),e.dataTransfer.files[0]);
    });
  }
  function leave(){
    if(!engine)return;
    cancelAnimationFrame(frame);frame=0;
    const old=engine;
    clean();releaseURL();engine=null;
    if(recording||readying){
      old.stopAll();
      old.finish().finally(()=>old.destroy());
    }else old.destroy();
    liveBeat='none';running.clear();pending.length=0;readying=recording=false;
  }
  function render(id){
    const key=state().person+'/'+project().id;
    const saved=byId(id);
    let draft=drafts.get(key);
    const slug=presetKeys.includes(id)?id:undefined;
    if(!draft||saved&&draft.id!==saved.id||slug&&draft.slug!==slug){
      if(draft?.dirty)notify('Je hebt nog een onbewaard bord. Kies Borden om te wisselen.');
      else{
        draft={...newDesk(saved,false,slug),take:draft?.take,published:draft?.published};
        drafts.set(key,draft);
      }
    }
    desk=draft;
    stampURL();engine=makeEngine();paint();
  }
  window.addEventListener('pagehide',leave);
  window.addEventListener('pageshow',e=>{
    if(e.persisted&&!engine&&$('.dk-page'))render(location.hash.split('/')[2]);
  });
  const unsaved=()=>recording||readying||saving||[...drafts.values()].some(d=>d.dirty||d.take&&!d.published);
  async function logout(){
    if(unsaved()&&!confirm('Bij uitloggen verlies je alle onbewaarde borden en mixopnames. Toch uitloggen?'))return;
    await api('logout',new FormData());
    leave();drafts.clear();saving=false;
    location.reload();
  }
  window.addEventListener('beforeunload',e=>{
    if(unsaved()){
      e.preventDefault();e.returnValue='';
    }
  });
  return {render,leave,clean,launch,logout};
};
