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

  function picker(el,{esc,icon,pads,index,onChoose,onReturn}){
    let playing=null;
    const player=new Audio(),play=icon('play',18);
    player.volume=.66;
    const locked=index!=null;
    const selected=locked?index:Math.max(0,pads.findIndex(p=>!p.source));
    const filters=['Alles',...groups];
    let group=0;
    el.innerHTML=`<div class="sc-top">
      <small class="eyebrow">DJ Patrick · ${songs.length} fragmenten</small>
      <h2>De platenkoffer</h2>
      <div class="sc-find">
        <input type="search" aria-label="Zoek een fragment" placeholder="Zoek op naam of nummer…" maxlength="80">
        ${locked?`<button type="button" class="sc-back">${icon('first',15)} Tegel ${index+1}</button>`:
          `<select aria-label="Kies een tegel">${pads.map((p,i)=>`<option value="${i}" ${selected===i?'selected':''}>Tegel ${i+1} · ${esc(p.name||'leeg')}</option>`).join('')}</select>`}
      </div>
      <div class="sc-tabs" role="group" aria-label="Soort fragment">${filters.map((g,i)=>`<button type="button" aria-pressed="${!i}" data-group="${i}">${g}</button>`).join('')}</div>
    </div>
    <div class="sc-results" tabindex="0" aria-label="Muziekfragmenten"></div>
    <p class="error" role="alert"></p>
    <div class="sc-credit"><span>Kevin MacLeod · CC BY 4.0</span>${link}</div>`;
    const list=el.querySelector('.sc-results'),search=el.querySelector('input'),err=el.querySelector('.error');
    const target=()=>locked?index:Number(el.querySelector('select').value);
    const simplify=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
    function stop(){
      player.pause();
      if(playing){
        playing.setAttribute('aria-pressed','false');
        playing.querySelector('i').innerHTML=play;
        playing.style.removeProperty('--progress');
      }
      playing=null;
    }
    player.onended=stop;
    player.ontimeupdate=()=>{
      if(playing&&player.duration)playing.style.setProperty('--progress',100*player.currentTime/player.duration+'%');
    };
    function listen(btn){
      const active=playing===btn;
      stop();err.textContent='';
      if(active)return;
      playing=btn;
      btn.setAttribute('aria-pressed','true');
      btn.querySelector('i').innerHTML='<b></b>';
      player.src=url(byID(btn.dataset.listen));
      player.play().catch(()=>{
        if(playing!==btn)return;
        stop();err.textContent='Dit fragment laadt niet. Probeer het nog een keer.';
      });
    }
    function render(){
      stop();err.textContent='';
      const term=simplify(search.value);
      const subset=songs.filter(s=>(!group||s.group===filters[group])&&
        simplify([s.title,s.alias,s.group,s.id,s.extra,'Kevin MacLeod'].join(' ')).includes(term));
      list.innerHTML=subset.map(s=>{
        const bars=s.peaks.map((v,i)=>`M${i*3+1} ${50-v/2}v${Math.max(6,v)}`).join('');
        return `<div class="sc-song sc-g${groups.indexOf(s.group)}">
          <button type="button" data-listen="${s.id}" aria-pressed="false" aria-label="Luister naar ${esc(s.title)}">
            <i>${play}</i>
            <span><b>${esc(s.alias)}</b><small>${esc(s.title)}</small></span>
            <svg class="sc-wave" aria-hidden="true" viewBox="0 0 108 100" preserveAspectRatio="none"><path d="${bars}" stroke="currentColor" stroke-width="1.8"/></svg>
            <small>${s.seconds.toFixed(1).replace('.',',')} s</small>
          </button>
          <button type="button" data-choose="${s.id}" aria-label="Kies ${esc(s.alias)} voor tegel ${target()+1}" title="Knip of plaats op tegel ${target()+1}">${icon('plus',18)}</button>
        </div>`;
      }).join('') || '<p>Geen plaat gevonden. <button type="button" data-reset>Toon alles</button></p>';
      list.scrollTop=0;
    }
    search.oninput=render;
    search.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()};
    if(!locked)el.querySelector('select').onchange=render;
    el.onclick=e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if(b.matches('[data-group],[data-reset]')){
        if(b.hasAttribute('data-reset'))search.value='';
        group=Number(b.dataset.group||0);
        el.querySelectorAll('[data-group]').forEach((bt,i)=>bt.setAttribute('aria-pressed',String(group===i)));
        render();
      }else if(b.dataset.listen)listen(b);
      else if(b.dataset.choose){stop();onChoose(target(),byID(b.dataset.choose))}
      else if(b.matches('.sc-back')){stop();onReturn()}
    };
    render();
    return ()=>{stop();player.removeAttribute('src');player.load();el.onclick=null;el.replaceChildren()};
  }

  window.patrickSamples={link,picker,url,byID};
  const page=document.querySelector('#sc-credits');
  if(page)credits(page);
})();
