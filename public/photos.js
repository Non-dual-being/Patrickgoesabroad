'use strict';
window.patrickPhotos = function(env) {
  const {a,esc,icon,pic,first,media,api,notify,modal,dialog,compose,makeMap,pin,stopAudio,entries,
    photos,albums,selected,project,state,apply,light,locate,here}=env;
  const $=s=>document.querySelector(s);
  const stack='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M7 3h14v14H7zM3 7v14h14M7 14l5-5 4 4 2-2 3 3"/><circle cx="16" cy="7" r="1"/></svg>';
  const tick='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M5 12l5 5 9-10"/></svg>';
  const btn=(act,body,cls='',id='',attrs='')=>`<button type="button" class="${cls}" data-pf="${act}" data-id="${esc(id)}" ${attrs}>${body}</button>`;
  const meta=id=>state().photos?.[id]||{version:0};
  const key=p=>String(p.id);
  const tracks=()=>entries().filter(x=>x.kind==='audio'&&x.files.length);
  const song=p=>tracks().find(s=>String(s.id)===meta(p.id).track);
  const locationOf=p=>{
    const edit=meta(p.id);
    if('location' in edit)return edit.location;
    const r=p.entry||p;
    return r.lat==null?null:{place:r.place||'',lat:Number(r.lat),lng:Number(r.lng)};
  };
  const placeName=v=>v?.place || (v?v.lat.toFixed(5)+', '+v.lng.toFixed(5):'');
  const plural=n=>n===1?'1 foto':n+' foto’s';
  let filter='all', order=[], choosing=false, chosen=new Set(), membership=new Map();
  let active=[], mode='move', locMap, point, busy=false, dragged;
  function reset(newPage) {
    if(newPage){
      filter='all';
      if($('.toast [data-pf="undo"]'))$('.toast').hidden=true;
    }
    order=[];chosen.clear();choosing=false;
    membership=new Map();
    for(const album of albums())for(const p of album.photos){
      const ids=membership.get(key(p))||[];
      ids.push(String(album.id));membership.set(key(p),ids);
    }
    endDrag();
  }
  const inBooks=p=>membership.get(key(p))||[];
  const isLoose=p=>!inBooks(p).length;
  function cleanup(){
    if(locMap){locMap.remove();locMap=null}
    point=null;
  }
  function controls(p) {
    const track=song(p),place=locationOf(p),id=key(p);
    const option=(act,name,symbol,enabled,hint)=>btn(act,symbol+'<span>'+name+'</span>','pf-'+act+(enabled?' has-value':''),id,
      'title="'+esc(hint)+'" aria-label="'+esc(name+' · '+p.caption)+'"');
    return '<div class="pf-actions">'+
      option('albums','Album',stack,false,'Verplaatsen, toevoegen of losmaken')+
      option('audio','Geluid',icon('music',18),track,track?.title||'Geluid toevoegen')+
      option('place','Plek',icon('pin',18),place,placeName(place)||'Locatie toevoegen')+'</div>';
  }
  function card(p){
    return `<article class="snap pf-card" data-photo="${esc(p.id)}">
      ${a('photo',pic(p.id,p.caption)+'<span>'+esc(p.caption)+'</span><i class="pf-check">'+tick+'</i>','pf-open',p.id)}
      ${controls(p)}
    </article>`;
  }
  function viewer(p,slide) {
    const track=song(p),pos=locationOf(p);
    const listen=track?`<div class="pf-player"><b>${icon('music',16)} ${esc(track.title)}</b>
      <audio controls preload="metadata" aria-label="${esc(track.title)}" src="${media(track.files[0].id)}"></audio></div>`:'';
    const place=pos?btn('locate',icon('pin',16)+esc(placeName(pos)),'pf-view-place',key(p)):'';
    dialog.insertAdjacentHTML('beforeend',listen+place+(slide?'':controls(p)));
    const audio=dialog.querySelector('.pf-player audio');
    if(audio)audio.onplay=stopAudio;
  }
  function grid(){
    const host=$('#photo-grid'),book=selected(),all=book?.photos||photos();
    const groups=[
      ['all','Alle',all],
      ...(!book?[['loose','Losse foto’s',all.filter(isLoose)]]:[]),
      ['audio','Met geluid',all.filter(song)],['place','Op de kaart',all.filter(locationOf)]
    ];
    const current=groups.find(g=>g[0]===filter)||groups[0];
    filter=current[0];order=current[2];
    host.innerHTML=`<div class="pf-tools">
        <div class="pf-filters" role="group" aria-label="Foto’s filteren">${groups.map(([id,label,rows])=>
          btn('filter',label+' <b>'+rows.length+'</b>','',id,'aria-pressed="'+(filter===id)+'"')).join('')}</div>
        <div class="pf-options">
          ${order.length?a('slide',icon('play',15)+'Diavoorstelling','link')+ (order.length>1?a('mix',icon('first',15)+icon('last',15)+'Schudden','link'):''):''}
          ${order.length?btn('select',tick+'Selecteer','btn outline','','aria-pressed="false"'):''}
        </div></div>
        <div class="album"></div><div class="pf-tray" hidden></div>`;
    if(order.length)drawCards();
    else {
      const phrase={
        all:book?'Dit album heeft ruimte voor nieuwe avonturen.':'De eerste foto mag nog genomen worden.',
        loose:'Alle foto’s zitten al in een album. Kies Album onder een foto om hem los te maken.',
        audio:'Nog geen foto’s met geluid. Kies Geluid onder een foto om iets op te nemen.',
        place:'Nog geen foto’s met een plek. Kies Plek onder een foto om hem op de kaart te zetten.'
      }[filter];
      host.insertAdjacentHTML('beforeend','<div class="pf-empty">'+phrase+
        (filter!=='all'?btn('filter','Alle foto’s','link','all'):book&&photos().length?btn('populate','Foto’s uit het fotoboek','link'):a('compose','Foto’s toevoegen','link','photo'))+'</div>');
    }
  }
  function drawCards(){
    const el=$('#photo-grid .album');
    el.innerHTML=order.map(card).join('');
    for(const card of el.children){
      const opener=card.querySelector('.pf-open');
      opener.draggable=matchMedia('(any-pointer: fine)').matches;
      if(opener.draggable&&albums().length)opener.title='Klik om te bekijken of sleep naar een album';
      opener.querySelector('img').draggable=false;
      opener.ondragstart=e=>startDrag(e,card.dataset.photo);
      opener.ondragend=endDrag;
    }
    updateSelection();
  }
  function shuffle(){
    order=order.slice();
    for(let i=order.length-1;i>0;i--){
      const k=Math.floor(Math.random()*(i+1));[order[i],order[k]]=[order[k],order[i]];
    }
    drawCards();
  }
  function updateSelection(){
    const root=$('#photo-grid'),n=chosen.size;
    const toggle=root.querySelector('[data-pf="select"]'),tray=root.querySelector('.pf-tray');
    toggle.innerHTML=choosing?icon('close',17)+'Klaar':tick+'Selecteer';
    toggle.setAttribute('aria-pressed',choosing);
    root.classList.toggle('pf-selecting',choosing);
    for(const el of root.querySelectorAll('.pf-card')){
      const on=chosen.has(el.dataset.photo),b=el.querySelector('.pf-open');
      el.classList.toggle('pf-picked',on);
      if(choosing)b.setAttribute('aria-pressed',on);else b.removeAttribute('aria-pressed');
    }
    tray.hidden=!choosing;
    if(!choosing)return;
    const disable=n?'':'disabled',all=n===Math.min(order.length,80);
    tray.innerHTML='<div><strong aria-live="polite">'+(n?plural(n):'Kies foto’s')+'</strong>'+
      btn('all',all?'Geen':order.length>80?'Eerste 80':'Alles','pf-all')+'</div>'+
      btn('albums',stack+'Album','', '',disable)+btn('audio',icon('music',18)+'Geluid','','',disable)+
      btn('place',icon('pin',18)+'Plek','','',disable)+btn('select',icon('close',19),'pf-exit','','aria-label="Selectie sluiten"');
  }
  function selectPhoto(id){
    if(!choosing)return false;
    if(chosen.has(id))chosen.delete(id);
    else if(chosen.size<80)chosen.add(id);
    else {notify('Kies maximaal 80 foto’s tegelijk.');return true}
    updateSelection();return true;
  }
  const getRows=id=>id?photos().filter(p=>key(p)===id):order.filter(p=>chosen.has(key(p)));
  function summary(list,title){
    return `<div class="pf-summary"><div class="pf-pile">${list.slice(0,3).reverse().map(p=>pic(p.id,p.caption,'eager')).join('')}</div>
      <div><small>${esc(title)}</small><b>${list.length===1?esc(list[0].caption):plural(list.length)}</b></div></div>`;
  }
  function sheet(title,body,cls=''){
    stopAudio();
    modal(summary(active,project().name)+'<h2>'+title+'</h2>'+body+'<p class="error" role="alert"></p>','pf-sheet '+cls);
  }

  // Eén actie wijzigt één eigenschap. De versie beschermt ook Herstel tegen later werk van anderen.
  async function submit(changes,trip){
    const data=new FormData();
    data.set('trip',trip);data.set('changes',JSON.stringify(changes));
    return api('photos',data);
  }
  function saved(previous,trip,message){
    notify(message,async()=>{
      if(trip!==project().id)throw Error('Ga terug naar de reis om deze wijziging te herstellen.');
      const next=await submit(previous,trip);
      apply(next);notify('Vorige situatie hersteld.');
    });
  }
  async function change(field,value,message){
    if(busy)return;
    const list=active.slice(),trip=project().id;
    const changes=[],before=[];
    for(const p of list){
      const id=key(p),m=meta(id),val=typeof value==='function'?value(p):value;
      const prev=field in m?m[field]:field==='location'?'inherit':null;
      if(JSON.stringify(field==='albums'?inBooks(p):prev)===JSON.stringify(val))continue;
      changes.push({id,version:m.version,[field]:val});
      before.push({id,version:m.version+1,[field]:prev});
    }
    if(!changes.length){env.close();notify('Dat stond al zo.');return}
    const sheet=dialog.querySelector('.pf-summary');
    busy=true;dialog.classList.add('pf-busy');
    try{
      const data=await submit(changes,trip);
      if(sheet && !sheet.isConnected && dialog.open){notify('Foto’s bijgewerkt.');return}
      apply(data);saved(before,trip,message);
    }finally{busy=false;dialog.classList.remove('pf-busy')}
  }

  function albumSheet(){
    const book=selected(),many=active.length>1;
    const ids=new Set(active.flatMap(inBooks));
    const have=albums().filter(b=>ids.has(String(b.id)));
    const loose=ids.size===0;
    const safeMove=book?'Andere albums blijven zoals ze zijn.':'De foto’s komen alleen in het gekozen album.';
    const sub=loose?'Kies een album voor '+(many?'deze foto’s.':'deze foto.'):
      mode==='copy'?'De huidige albums blijven behouden.':book?'Uit ‘'+esc(book.title)+'’ naar het gekozen album. '+safeMove:
      many?safeMove:'De foto komt alleen in het gekozen album.';
    const tabs=!loose?`<div class="pf-tabs">
      ${btn('mode','Verplaatsen','','move','aria-pressed="'+(mode==='move')+'"')}
      ${btn('mode','Ook toevoegen','','copy','aria-pressed="'+(mode==='copy')+'"')}</div>`:'';
    const choices=albums().map(b=>{
      const id=String(b.id),exists=active.every(p=>inBooks(p).includes(id));
      const blocked=exists&&(mode==='copy'||(book?id===String(book.id):active.every(p=>inBooks(p).length===1)));
      return btn('target',(b.photos.length?pic(b.photos[0].id,''):stack)+
        '<span><b>'+esc(b.title)+'</b><small>'+plural(b.photos.length)+(exists?' · Al in dit album':'')+'</small></span>'+
        (blocked?tick:icon(mode==='copy'?'plus':'last',20)),'pf-target',id,blocked?'disabled':'');
    }).join('');
    const remove=(book?btn('detach',icon('close',17)+'Uit dit album halen','pf-remove'):'')+
      (!loose&&(!book||have.length>1)?btn('loose',icon('close',17)+(have.length>1?'Uit alle albums halen':'Losmaken van album'),'pf-remove'):'');
    sheet('Kies een album',tabs+'<p class="pf-hint">'+sub+'</p><div class="pf-targets">'+choices+'</div>'+
      btn('create',icon('plus',17)+'Nieuw album met deze foto'+(many?'’s':''),'pf-new')+
      (remove?'<div class="pf-foot">'+remove+'<small>De foto’s blijven in het fotoboek.</small></div>':''));
  }
  function moveTo(target,copy=false){
    const book=selected(),album=albums().find(r=>String(r.id)===target);
    if(!album)return;
    return change('albums',p=>{
      const keep=copy?inBooks(p):book?inBooks(p).filter(id=>id!==String(book.id)):[];
      return Array.from(new Set([...keep,target]));
    },(copy?'Ook in ‘':'Naar ‘')+album.title+'’');
  }
  function detach(all){
    const book=selected();
    return change('albums',p=>all||!book?[]:inBooks(p).filter(id=>id!==String(book.id)),
      all?'Los in het fotoboek.':'Uit dit album gehaald.');
  }
  function soundSheet(){
    const current=song(active[0]),same=current&&active.every(p=>song(p)===current);
    const all=tracks().sort((x,y)=>Number(y===current)-Number(x===current));
    const previous=active.filter(song);
    const list=all.map(s=>{
      const on=same&&s===current;
      return `<div class="am-choice">
        <b>${esc(s.title)}</b><small>${first(s.person)} · ${esc(s.genre)}${on?' · Gekoppeld':''}</small>
        <audio controls preload="none" aria-label="${esc(s.title)}" src="${media(s.files[0].id)}"></audio>
        ${on?btn('mute','Losmaken','btn outline'):btn('track',icon('plus',15)+'Kies','btn',s.id)}
      </div>`;
    }).join('');
    sheet('Geluid bij '+(active.length===1?'de foto':'de foto’s'),
      btn('record',icon('mic',19)+'Opnemen of uploaden','btn red')+
      '<p class="pf-hint">'+(previous.length?'Een ander geluid vervangt de koppeling. Beide opnames blijven op de radio.':'Tik bij het bekijken van de foto op afspelen om het geluid te horen.')+'</p>'+
      (previous.length&&!same?btn('mute','Geluid losmaken','pf-remove'):'')+
      (list?'<h3>Van Radio Patrick</h3>'+list:''),'pf-sound');
    const audio=dialog.querySelectorAll('audio');
    for(const el of audio)el.onplay=()=>audio.forEach(other=>{if(other!==el)other.pause()});
  }
  function record(){
    const trip=project().id;
    const before=active.map(p=>({id:key(p),version:meta(p.id).version+1,track:meta(p.id).track??null}));
    compose('audio','',null,{forPhotos:active.slice(),
      versions:before.map(r=>({id:r.id,version:r.version-1})),
      done:()=>saved(before,trip,'Geluid gekoppeld en op Radio Patrick gezet.')});
  }
  function placeSheet(){
    const pos=locationOf(active[0]);
    const current=active.every(p=>JSON.stringify(locationOf(p))===JSON.stringify(pos))?pos:null;
    const places=new Map();
    for(const p of [selected(),...albums(),...entries(),...photos().map(locationOf)]){
      if(p?.lat==null||!p.place||places.has(p.place))continue;
      places.set(p.place,{place:p.place,lat:Number(p.lat),lng:Number(p.lng)});
      if(places.size===4)break;
    }
    const suggestions=Array.from(places.values());
    sheet('Waar was dit?',
      '<div class="pf-search"></div>'+
      (suggestions.length?'<div class="pf-places">'+suggestions.map((p,i)=>btn('spot',icon('pin',14)+esc(p.place),'',i)).join('')+'</div>':'')+
      '<div class="map pf-map" aria-label="Tik op de kaart om de plek te kiezen"></div>'+
      '<small id="pf-coords" role="status">Tik op de kaart of zoek een adres.</small>'+
      '<label for="pf-label">Naam van de plek</label><input id="pf-label" maxlength="180" placeholder="Bijvoorbeeld ons terras">'+
      '<div class="pf-save">'+btn('save-place',icon('pin',18)+'Plek opslaan','btn red','','disabled')+
      (active.some(locationOf)?btn('unpin','Plek losmaken','link'):'')+'</div>'+
      (active.length===1&&current?btn('locate',icon('map',16)+'Bekijk op de reiskaart','link',key(active[0])):''),'pf-location');
    const t=project(),field=$('#pf-label'),coords=$('#pf-coords'),save=dialog.querySelector('[data-pf="save-place"]');
    const map=locMap=makeMap($('.pf-map'),current?[current.lat,current.lng]:[t.lat??46,t.lng??10],current?15:t.id==='fr'?12:6);
    let marker,last='';
    function mark({lat,lng,place,label},zoom=true){
      if(map!==locMap)return;
      const xy=[lat,lng];
      point={lat:+lat.toFixed(6),lng:+lng.toFixed(6)};
      if(!marker){
        marker=L.marker(xy,{icon:pin('pin'),draggable:true}).addTo(map);
        marker.on('dragend',()=>mark(marker.getLatLng(),false));
      }else marker.setLatLng(xy);
      if(zoom)map.setView(xy,16,{animate:false});
      if(place||label){
        if(!field.value.trim()||field.value===last)field.value=last=place||label;
      }else if(field.value===last && zoom)field.value=last='';
      coords.textContent='Gekozen plek · '+placeName(point)+' · Sleep de pin om te verfijnen.';
      save.disabled=false;
    }
    map.on('click',e=>mark(e.latlng,false));
    window.patrickAddress({container:$('.pf-search'),api,onSelect:mark});
    for(const b of dialog.querySelectorAll('[data-pf="spot"]'))b.onclick=()=>mark(suggestions[Number(b.dataset.id)]);
    if(current)mark(current,false);
    field.onkeydown=e=>{if(e.key==='Enter'&&point)save.click()};
  }

  function populate(){
    const dest=selected(),all=photos().filter(p=>!inBooks(p).includes(String(dest.id)));
    if(!all.length)return notify('Alle foto’s van deze reis zitten al in dit album.');
    modal('<h2>Uit het fotoboek</h2><p class="pf-hint">Ook toevoegen aan ‘'+esc(dest.title)+'’</p>'+
      '<div class="picker-grid">'+all.map(p=>'<label><input type="checkbox" value="'+key(p)+'">'+pic(p.id,p.caption)+'<b></b></label>').join('')+'</div>'+
      btn('include','Foto’s toevoegen','btn red',dest.id,'disabled')+'<p class="error" role="alert"></p>','pf-sheet');
    const save=dialog.querySelector('[data-pf="include"]');
    dialog.querySelector('.picker-grid').onchange=()=>{
      const checks=[...dialog.querySelectorAll('.picker-grid input:checked')];
      save.disabled=checks.length<1||checks.length>80;
      save.textContent=checks.length>80?'Kies maximaal 80 foto’s':plural(checks.length)+' toevoegen';
      active=checks.map(el=>all.find(p=>key(p)===el.value));
    };
  }
  // Slepen is een extra route op desktop. Alle acties zijn ook knoppen.
  function endDrag(){
    dragged=null;
    $('.pf-dock')?.remove();
  }
  function startDrag(e,id){
    if(busy){e.preventDefault();return}
    const batch=choosing&&chosen.has(id)?getRows(''):getRows(id);
    const options=albums().filter(b=>String(b.id)!==String(selected()?.id));
    const source=selected();
    if(!options.length&&!batch.some(p=>!isLoose(p))){e.preventDefault();return}
    e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',id);
    dragged=batch;
    const dock=document.createElement('div');dock.className='pf-dock';
    dock.innerHTML='<strong>Verplaatsen naar</strong>'+options.map(b=>btn('drop',esc(b.title),'',b.id)).join('')+
      (batch.some(p=>!isLoose(p))?btn('drop',source?'Uit dit album':'Losse foto’s'):'');
    for(const target of dock.querySelectorAll('button')){
      target.ondragover=ev=>{if(dragged){ev.preventDefault();target.classList.add('over')}};
      target.ondragleave=()=>target.classList.remove('over');
      target.ondrop=ev=>{
        if(!dragged)return;
        ev.preventDefault();active=dragged;endDrag();
        const dest=target.dataset.id;
        (dest?moveTo(dest):detach(!source)).catch(err=>notify(err.message));
      };
    }
    document.body.append(dock);
  }
  document.addEventListener('click',async e=>{
    const button=e.target.closest('button[data-pf]');
    if(!button||button.disabled||busy)return;
    const {pf:action,id}=button.dataset;
    try{
      switch(action){
        case 'filter': filter=id;choosing=false;chosen.clear();grid();break;
        case 'select': $('.toast').hidden=true;choosing=!choosing;chosen.clear();updateSelection();break;
        case 'all': chosen=chosen.size===Math.min(order.length,80)?new Set():new Set(order.slice(0,80).map(key));updateSelection();break;
        case 'albums':case 'place':case 'audio':
          active=getRows(id);mode='move';
          if(!active.length)return;
          if(action==='albums')albumSheet();else if(action==='place')placeSheet();else soundSheet();
          break;
        case 'mode':mode=id;albumSheet();break;
        case 'target':await moveTo(id,mode==='copy');break;
        case 'detach':await detach(false);break;
        case 'loose':await detach(true);break;
        case 'create':compose('album','',null,{refs:active.map(key)});break;
        case 'populate':populate();break;
        case 'include':await moveTo(id,true);break;
        case 'track':await change('track',id,'Geluid gekoppeld.');break;
        case 'mute':await change('track',null,'Geluid losgemaakt.');break;
        case 'record':record();break;
        case 'locate':locate(id);break;
        case 'unpin':await change('location',null,'Plek losgemaakt.');break;
        case 'save-place':
          if(point)await change('location',{...point,place:$('#pf-label').value.trim()},'Plek opgeslagen op de reiskaart.');
          break;
      }
    }catch(error){
      const alert=dialog.querySelector('[role=alert]');
      if(dialog.open&&alert)alert.textContent=error.message;else notify(error.message);
    }
  });
  return {grid,viewer,summary,reset,cleanup,selectPhoto,shuffle,visible:()=>order};
};
