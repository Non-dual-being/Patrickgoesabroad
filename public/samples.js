'use strict';

(() => {
  const songs=window.patrickSampleBank;
  const groups=[...new Set(songs.map(s=>s.group))];
  const base='https://incompetech.com/music/royalty-free/index.html?isrc=';
  const url=s=>'?do=sample&id='+s.id;
  const link='<a href="?do=credits" target="_blank" rel="noopener">Muziekcredits ↗</a>';
  const byID=id=>songs.find(s=>s.id===id);
  // Een opname kan ook eerder opgenomen materiaal bevatten. Geef daarom de
  // catalogus mee, zonder te suggereren dat alle stukken in de opname zitten.
  window.patrickSampleCredits=[
    'DJ Patrick / Radio Patrick. Bronlijst voor eventuele muziekfragmenten uit de samplebank.',
    'Kevin MacLeod (incompetech.com), CC BY 4.0 https://creativecommons.org/licenses/by/4.0/',
    'Ingekort, naar mono omgezet, met fades en volumeaanpassingen, mogelijk geremixt.',
    ...songs.map(s=>`${s.title}${s.extra?' ('+s.extra+')':''} - ${base}${s.isrc}`)
  ].join('\n');

  function credits(page){
    for(const group of groups){
      const h=document.createElement('h2'),ul=document.createElement('ol');
      h.textContent=group;
      for(const s of songs.filter(s=>s.group===group)){
        const li=document.createElement('li'),a=document.createElement('a');
        li.value=Number(s.id);
        a.href=base+s.isrc;
        a.textContent=s.title;
        li.append(a,' · '+s.alias+(s.extra?' ('+s.extra+')':''));
        ul.append(li);
      }
      page.append(h,ul);
    }
    const refs=document.getElementById('tempo');
    for(const r of Object.values(window.patrickBeatRefs)){
      const li=document.createElement('li'),a=document.createElement('a');
      a.href=r.url;a.textContent=r.title+' · '+r.artist+' · '+r.bpm+' bpm';
      li.append(a);refs.append(li);
    }
  }

  function picker(el,{esc,icon,pads,index,onChoose,onReturn,family=[],sourceURL}){
    const drops=window.patrickDrops||[];
    const banks={
      music:{name:'Muziek',items:songs,groups,hint:'Zoek op naam of nummer…'},
      drops:{name:'Drops',items:drops,groups:[...new Set(drops.map(d=>d.group))],hint:'Zoek een drop of soort…'},
      family:{name:'Familie',items:family,groups:[],hint:'Zoek geluid, maker of bord…'}
    };
    let bank='music',group=0,playing=null,clipURL=null;
    const player=new Audio(),play=icon('play',18);
    player.volume=.66;
    const locked=index!=null;
    const selected=locked?index:Math.max(0,pads.findIndex(p=>!p.source));
    el.innerHTML=`<div class="sc-top">
      <small class="eyebrow">DJ Patrick</small>
      <h2>De platenkoffer</h2>
      <div class="sc-sources" role="tablist" aria-label="Geluidsbron">
        ${Object.entries(banks).map(([id,b])=>`<button type="button" role="tab" data-bank="${id}" id="sc-tab-${id}" aria-controls="sc-panel">${b.name} <span>${b.items.length}</span></button>`).join('')}
      </div>
    </div>
    <div id="sc-panel" role="tabpanel">
      <div class="sc-find">
        <input type="search" aria-label="Zoek een fragment" maxlength="80">
        ${locked?`<button type="button" class="sc-back">${icon('first',15)} Tegel ${index+1}</button>`:
          `<select aria-label="Kies een tegel">${pads.map((p,i)=>`<option value="${i}" ${selected===i?'selected':''}>Tegel ${i+1} · ${esc(p.name||'leeg')}</option>`).join('')}</select>`}
      </div>
      <div class="sc-tabs" role="group" aria-label="Soort fragment"></div>
      <div class="sc-results" tabindex="0" role="region"></div>
      <p class="error" role="alert"></p>
      <div class="sc-credit"><span></span>${link}</div>
    </div>`;
    const list=el.querySelector('.sc-results'),search=el.querySelector('input'),err=el.querySelector('.error');
    const tabs=[...el.querySelectorAll('[data-bank]')],filters=el.querySelector('.sc-tabs');
    const target=()=>locked?index:Number(el.querySelector('select').value);
    const simplify=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
    function stop(){
      player.pause();
      if(clipURL){URL.revokeObjectURL(clipURL);clipURL=null}
      if(playing){
        playing.btn.setAttribute('aria-pressed','false');
        playing.btn.querySelector('i').innerHTML=play;
        playing.btn.style.removeProperty('--progress');
        player.removeAttribute('src');player.load();
      }
      playing=null;
    }
    player.onended=stop;
    player.ontimeupdate=()=>{
      if(playing&&player.duration)playing.btn.style.setProperty('--progress',100*player.currentTime/player.duration+'%');
    };
    async function listen(btn,item){
      const active=playing?.btn===btn;
      stop();err.textContent='';
      if(active)return;
      const preview=playing={btn};
      btn.setAttribute('aria-pressed','true');
      btn.querySelector('i').innerHTML='<b></b>';
      try{
        if(bank==='drops'){
          clipURL=URL.createObjectURL(item.make());
          player.src=clipURL;
        }else player.src=bank==='family'?sourceURL(item.source):url(item);
        await player.play();
      }catch{
        if(playing!==preview)return;
        stop();err.textContent='Dit fragment laadt niet. Probeer het nog een keer.';
      }
    }
    function selectBank(id){
      bank=id;group=0;
      const current=banks[id];
      tabs.forEach(b=>{
        const active=b.dataset.bank===bank;
        b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;
      });
      el.querySelector('#sc-panel').setAttribute('aria-labelledby','sc-tab-'+id);
      search.value='';search.placeholder=current.hint;
      list.setAttribute('aria-label',current.name);
      filters.innerHTML=current.groups.length?['Alles',...current.groups].map((g,i)=>
        `<button type="button" aria-pressed="${!i}" data-group="${i}">${esc(g)}</button>`).join(''):'';
      el.querySelector('.sc-credit span').textContent={
        music:'Kevin MacLeod · CC BY 4.0',drops:'Eigen geluiden van DJ Patrick',family:'Van bewaarde borden op deze reis'
      }[id];
      render();
    }
    el.querySelector('.sc-sources').onkeydown=e=>{
      const i=tabs.indexOf(e.target);
      const next={Home:0,End:tabs.length-1,ArrowRight:(i+1)%tabs.length,ArrowLeft:(i+tabs.length-1)%tabs.length}[e.key];
      if(!Number.isInteger(next))return;
      e.preventDefault();selectBank(tabs[next].dataset.bank);tabs[next].focus();
    };
    function render(){
      stop();err.textContent='';
      const term=simplify(search.value),current=banks[bank];
      if(bank==='family'&&!current.items.length){
        list.innerHTML='<p>Hier komen jullie eigen geluiden. Neem iets op voor een tegel en bewaar het bord om het hier terug te vinden.</p>';
        return;
      }
      list.innerHTML=current.items.map((s,i)=>{
        if(group&&s.group!==current.groups[group-1])return '';
        const name=s.alias||s.title||s.name;
        const sub=bank==='music'?s.title:bank==='family'?[s.author,s.board].filter(Boolean).join(' · '):s.group+' · '+s.id;
        if(!simplify([name,sub,s.group,s.id,s.extra,bank==='music'?'Kevin MacLeod':''].join(' ')).includes(term))return '';
        const id=bank==='family'?i:s.id;
        const color=bank==='family'?i:current.groups.indexOf(s.group);
        const bars=s.peaks?.map((v,n)=>`M${n*3+1} ${50-v/2}v${Math.max(6,v)}`).join('');
        return `<div data-row="${i}" class="sc-song sc-g${color%5} sc-${bank}">
          <button type="button" data-listen="${id}" aria-pressed="false" aria-label="Luister naar ${esc(s.title||name)} · ${esc(bank==='music'?name:sub)}">
            <i>${play}</i>
            <span><b>${esc(name)}</b><small>${esc(sub)}</small></span>
            ${bars?`<svg class="sc-wave" aria-hidden="true" viewBox="0 0 108 100" preserveAspectRatio="none"><path d="${bars}" stroke="currentColor" stroke-width="1.8"/></svg>`:''}
            ${s.seconds?`<small>${s.seconds.toFixed(1).replace('.',',')} s</small>`:''}
          </button>
          <button type="button" data-choose="${id}" aria-label="Kies ${esc(name)} voor tegel ${target()+1}" title="Knip of plaats op tegel ${target()+1}">${icon('plus',18)}</button>
        </div>`;
      }).join('') || '<p>Geen geluid gevonden. <button type="button" data-reset>Toon alles</button></p>';
      list.scrollTop=0;
    }
    search.oninput=render;
    search.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()};
    if(!locked)el.querySelector('select').onchange=render;
    el.onclick=e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if(b.dataset.bank)selectBank(b.dataset.bank);
      else if(b.matches('[data-group],[data-reset]')){
        if(b.hasAttribute('data-reset'))search.value='';
        group=Number(b.dataset.group||0);
        el.querySelectorAll('[data-group]').forEach((bt,i)=>bt.setAttribute('aria-pressed',String(group===i)));
        render();
      }else if(b.dataset.listen||b.dataset.choose){
        const item=banks[bank].items[Number(b.closest('[data-row]').dataset.row)];
        if(b.dataset.listen)listen(b,item);
        else{stop();onChoose(target(),item)}
      }
      else if(b.matches('.sc-back')){stop();onReturn()}
    };
    selectBank('music');
    return ()=>{stop();player.onended=player.ontimeupdate=null;el.onclick=null;el.replaceChildren()};
  }

  window.patrickSamples={link,picker,url,byID};
  const page=document.querySelector('#sc-credits');
  if(page)credits(page);
})();
