'use strict';
const $=q=>document.querySelector(q);
const esc=s=>String(s??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
async function api(action,data=null){
  if(data)data.set('csrf',$('[name=csrf]').content);
  const r=await fetch('?do='+action,data?{method:'POST',body:data}:{});
  const result=await r.json();
  if(!r.ok)throw Error(result.error||'Geen verbinding.');
  return result;
}
start();
async function start(){
let state;
try{state=await api('list')}catch(e){$('#main').textContent=e.message;return}
const media=id=>'?do=media&id='+encodeURIComponent(id);
const {pics,guide,baseTrips,scenes,originals,basePoints,albums:bookAlbums}=window.reisboek(media);
let trips,trip,here,map,picker,timer,toastTimer,ctx,scene=0,photoList=[],photoIndex=0,activeStory,showAll=false;
const dialog=$('#pop'),main=$('#main');
const iPaths={play:'M7 4L20 12 7 20Z',pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',close:'M5 5l14 14M19 5 5 19',plus:'M4 12h16M12 4v16',down:'m6 9 6 6 6-6',mic:'M9 5a3 3 0 1 1 6 0v7a3 3 0 1 1-6 0ZM5 11v1a7 7 0 0 0 14 0v-1M12 19v3M9 22h6',menu:'M3 5h18M3 12h18M3 19h18',cam:'M2 7h5l2-3h6l2 3h5v14H2zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',pen:'M4 16 17 3l4 4-13 13-5 1ZM14 6l4 4',music:'M9 17V5l12-2v12M9 17a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0M21 15a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0',bag:'M2 8h20v12H2zM8 8V4h8v4M7 8v12M17 8v12',first:'m14 5-7 7 7 7',last:'m10 5 7 7-7 7',map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16m6-14v16'};
const icon=(key,size=20)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${key==='play'?'currentColor':'none'}" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.1" aria-hidden="true"><path d="${iPaths[key]}"/></svg>`;
const tag=(text)=>`<div class="eyebrow">${esc(text)}</div>`;
const a=(act,label,cls='btn',value='')=>`<button type="button" class="${cls}" data-act="${act}" data-v="${esc(value)}">${label}</button>`;
const nav=(page,label,cls='')=>`<button type="button" class="${cls}" data-go="${page}">${label}</button>`;
const cards=[['stories','Verhalen','journal'],['radio','Radio Patrick','tape'],['map','Reiskaart','atlas'],['photos','Fotoboek','polaroids']];
const first=id=>esc(state.people[id]?.split(' ')[0]||'Patrick');
const pic=(id,desc,loading='lazy')=>`<img loading="${loading}" alt="${esc(desc)}" src="${media(id)}">`;
const item=(type)=>`<span class="object ${type}" aria-hidden="true"></span>`;
const sticker=`<svg class="stroke" viewBox="0 0 380 20" aria-hidden="true"><path d="M4 17Q148 -7 373 10Q204 6 92 19Q137 10 151 10Q62 14 4 20Z" fill="#e84122"/></svg>`;
const entries=()=>state.rows.filter(r=>r.trip===trip.id);
const projectPhotos=id=>pics.filter(p=>p.trip===id).concat(state.rows.filter(r=>r.trip===id).flatMap(r=>r.files.filter(f=>f.mime.startsWith('image/')).map(f=>({id:f.id,caption:r.title,trip:r.trip,entry:r}))));
const photos=()=>projectPhotos(trip.id);
const stories=()=>originals.filter(o=>o.trip===trip.id).concat(entries().filter(r=>r.kind==='story'||r.kind==='idea'));
const deck=window.patrickDeck({api,esc,icon,first,media,notify,modal,close,dialog,entries,main,
  state:()=>state,project:()=>trip,apply:data=>{state=data}});
const soundboard=window.patrickRadio({a,icon,esc,media,section,item,first,own,entries,notify,effect,stopAudio,compose,getState:()=>state,getTrip:()=>trip,deckLink:deck.launch});
let selectedAlbum='', pendingFocus;
let cachedState,albumCache;
function allAlbums(){
  if(cachedState===state)return albumCache;
  const pools=new Map();
  albumCache=[...state.rows.filter(r=>r.kind==='album'),...bookAlbums].map(r=>{
    if(!pools.has(r.trip))pools.set(r.trip,new Map(projectPhotos(r.trip).map(p=>[String(p.id),p])));
    const pool=pools.get(r.trip),key=String(r.id);
    const ordered=new Set((r.refs||[]).map(String));
    for(const [id,p] of pool){
      const membership=state.photos?.[id]?.albums;
      if(membership!=null){
        if(membership.includes(key))ordered.add(id);else ordered.delete(id);
      }else if(p.entry?.id===r.id || (p.entry?.kind==='photo'&&p.entry.album===key))ordered.add(id);
    }
    return {...r,photos:Array.from(ordered,id=>pool.get(id)).filter(Boolean)};
  });
  cachedState=state;
  return albumCache;
}
const albums=()=>allAlbums().filter(r=>r.trip===trip.id);
const findAlbum=id=>albums().find(r=>String(r.id)===String(id));
const albumPhotos=()=>here==='photos'?photoTools.visible():photos();
const albumMusic=window.patrickAlbums({a,icon,esc,first,item,media,modal,compose,entries,project:()=>trip,
  user:()=>state.person,selected:()=>findAlbum(selectedAlbum),books:albums});
const photoTools=window.patrickPhotos({a,esc,icon,pic,first,media,api,notify,modal,close,dialog,compose,makeMap,
  pin:s=>pin(s),stopAudio,entries,photos,albums,selected:()=>findAlbum(selectedAlbum),project:()=>trip,
  state:()=>state,apply:next=>{state=next;close();render(false)},light,here:()=>here,
  locate:id=>{pendingFocus='photo:'+id;go('map')}});
function notify(text,undo){
  const t=$('.toast');t.hidden=false;t.textContent=text;clearTimeout(toastTimer);
  if(undo){
    const b=document.createElement('button');b.type='button';b.dataset.pf='undo';b.textContent='Herstel';
    b.onclick=async()=>{b.disabled=true;try{await undo()}catch(err){notify(err.message)}};
    t.append(b);
  }
  toastTimer=setTimeout(()=>t.hidden=true,undo?9500:3200);
}
function labels(){
  trips=[...baseTrips,...state.rows.filter(r=>r.kind==='trip').map(r=>({id:r.trip,name:r.title,label:r.place||'Onze reis',image:r.files[0]?media(r.files[0].id):null,lat:r.lat,lng:r.lng,entry:r}))];
  const [id,pg,book]=location.hash.slice(1).split('/');
  trip=trips.find(x=>x.id===id)||trips[0];
  here=pg==='deck'||cards.some(c=>c[0]===pg)?pg:'home';
  selectedAlbum=here==='photos'&&findAlbum(book)?book:'';
}
function go(pg,id=trip.id,book=''){
  close();showAll=false;
  const hash='#'+id+'/'+pg+(book?'/'+book:'');
  if(hash===location.hash)render();else location.hash=hash;
}
function render(toTop=true){
  deck.leave();
  if(map){map.remove();map=null}stopAudio();albumMusic.stop(true);labels();
  photoTools.reset(toTop);
  document.title=trip.name+' · Patrick Holidays';
  $('#top').innerHTML=`<div class="bar">${nav('home','<img src="assets/patrick.svg" alt="">Patrick Holidays','logo')}
  <nav>${a('trips','Reizen '+icon('down',15),here==='home'?'active':'')}${[cards[0],cards[2],cards[1],cards[3]].map(([key,title])=>nav(key,title,key===here||key==='radio'&&here==='deck'?'active':'')).join('')}</nav>
  <div class="tools">${a('add',icon('plus')+'<span>Toevoegen</span>','btn red addBtn')}${a('profile',first(state.person)[0],'avatar')}${a('menu',icon('menu',26),'menu')}</div></div>`;
  $('.menu').ariaLabel='Menu';$('.avatar').ariaLabel='Profiel van '+first(state.person);$('.addBtn').ariaLabel='Toevoegen';
  $('#footProfile').textContent=state.people[state.person]+(state.local?' · Wamp':'');
  if(here==='home')home();
  if(here==='stories')main.innerHTML=section('Verhalen','story','Verhaal schrijven')+storyFeed()+'</section>';
  if(here==='photos')album();
  if(here==='radio')soundboard.render();
  if(here==='deck')deck.render(location.hash.split('/')[2]);
  if(here==='map')atlas();
  if(toTop)scrollTo(0,0)
}
function section(title,kind,label){
  return `<section class="page wrap"><div class="titlebar"><div>${a('trips',icon('pin',17)+esc(trip.name)+' '+icon('down',15),'triplink')}<h1>${esc(title)}</h1></div>${a('compose',icon('plus')+label,'btn red',kind)}</div>`
}
function home(){
  const fr=trip.id==='fr',hr=trip.id==='hr';
  const heading=fr?'Groetjes uit':hr?'Straks naar':trip.id==='family'?'Groetjes van':'Groetjes uit';
  const why=fr?'Zes Patricks. Eén dorp.<br>Niemand heeft het gedaan.':hr?'Zes Patricks. Eén kust.<br>Geel slaan we dit keer over.':trip.entry?.body?esc(trip.entry.body.slice(0,100)):'Een reis om samen te bewaren.';
  main.innerHTML=`<div class="hero ${fr?'fr':hr?'hr':'other'}">
   ${trip.image?`<img class="panorama" fetchpriority="high" src="${trip.image}" alt="${esc(trip.name)}">`:''}
   <div class="herotext">
   <div class="script">${heading}<span class="rays"></span></div>
   <h1>${esc(trip.name)}${fr||hr?'!':''}${sticker}</h1>
   <p>${why}</p>
   ${fr?a('story',icon('play',18)+'Start de reis','btn start','geel'):hr?a('compose',icon('pen')+'Deel een reisidee','btn start','idea'):nav('photos',icon('cam')+'Open het album','btn start')}
   </div>
   ${a('trips',icon('pin',18)+esc(trip.label)+' '+icon('down',15),'location')}
   <span class="tear"></span></div>
   <div class="souvenirs wrap">${cards.map(([key,title,obj])=>nav(key,item(obj)+'<span>'+title+'</span>','souvenir')).join('')}</div>
   <section class="wrap desk"><div class="titlebar"><div>${tag(fr?'Uit het reisdagboek':hr?'De voorpret':'Uit het familieboek')}<h2>${fr?'Dat verzin je toch niet?':hr?'Wat gaan we doen?':esc(trip.name)}</h2></div>${a('compose',icon('plus')+(hr?'Reisidee':'Verhaal'),'btn outline',hr?'idea':'story')}</div>
   ${storyFeed()}
   ${photos().length?`<div class="titlebar"><h2>Op de gevoelige plaat</h2>${nav('photos','Alle foto’s ('+photos().length+')','link')}</div><div class="strip">${photos().slice(0,4).map(tile).join('')}</div>`:''}
   <div class="nexttrip">${a('trips',icon('bag')+' Alle reisprojecten','link')}${a('choose',fr?'Volgende stop · '+esc(baseTrips[1].name):'Terug naar '+esc(baseTrips[0].name),'btn',fr?'hr':'fr')}</div></section>`
}
function storyFeed(){
   const list=stories();
   return list.length?`<div class="stories">${list.map(r=>`<button class="story" data-act="story" data-v="${r.id}">${(r.cover||r.scenes?.length||r.files?.length||findAlbum(r.album)?.photos.length)?pic(r.cover||r.scenes?.[0]?.pic||r.files?.[0]?.id||findAlbum(r.album).photos[0].id,r.title):item('journal')}<div>${tag((r.place||trip.name)+' · '+state.people[r.person].split(' ')[0])}<h3>${esc(r.title)}</h3><p>${esc((r.lead||r.body).slice(0,155))}</p><span class="link">${r.id==='geel'?'Volg de gele route':'Lees verder'}</span></div></button>`).join('')}</div>`:`<div class="empty">${item('journal')}<div><h3>${trip.id==='hr'?'Wie kent er een korte wandeling?':'De eerste bladzijde is nog leeg.'}</h3><p>${trip.id==='hr'?'Liefst eentje die ook weer beneden uitkomt. Prik je ideeën alvast op de kaart.':'Schrijf een verhaal of voeg een herinnering toe.'}</p>${a('compose','Ik weet wel iets','link',trip.id==='hr'?'idea':'story')}</div></div>`
}
function clean(){
  deck.clean();
  photoTools.cleanup();
  if(picker){picker.remove();picker=null}
  clearTimeout(timer);
  soundboard.clean();
  dialog.querySelectorAll('audio').forEach(el=>el.pause())
}
function close(){clean();if(dialog.open)dialog.close();document.body.classList.remove('locked')}
function modal(body,cls=''){
  clean();dialog.className=cls;dialog.innerHTML=a('close',icon('close'),'x')+body;
  dialog.querySelector('.x').ariaLabel='Sluiten';
  if(!dialog.open)dialog.showModal();document.body.classList.add('locked');dialog.scrollTop=0;dialog.querySelector('.x').focus({preventScroll:true})
}
dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
dialog.onclick=e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close()}};
function choose(){
   modal(`${tag('Patrick Holidays')}<h2>Waarheen, Patrick?</h2><div class="destinations">${trips.map(t=>a('choose',`${t.image?`<img src="${t.image}" alt="">`:icon('bag')}<span><b>${esc(t.name)}</b><small>${esc(t.label)}</small><small class="projectcount">${projectPhotos(t.id).length} foto’s · ${allAlbums().filter(b=>b.trip===t.id).length} albums · ${state.rows.filter(r=>r.trip===t.id&&r.kind==='audio').length} opnames</small></span>`,'destination '+(t.id===trip.id?'selected':''),t.id)).join('')}</div>${a('compose',icon('plus')+'Nieuw reisproject','btn red','trip')}`)
}
function own(r){return r&&r.person===state.person&&typeof r.id==='number'?a('remove','Verwijderen','remove',r.id):''}
function responses(r){
   let more=entries().filter(x=>x.parent===String(r.id));
   return `<div class="responses">${more.map(x=>`<blockquote><b>${first(x.person)}</b><p>${esc(x.body)}</p>${own(x)}</blockquote>`).join('')}${a('reply','Zo ging dat helemaal niet!','link',r.id)}</div>`
}
function story(id,n=0){
  const r=stories().find(x=>String(x.id)===String(id));if(!r)return;
  activeStory=r;scene=n;
  if(r.id==='geel'){
    let s=scenes[n];
    modal(`<div class="storypic">${pic(s.pic,'Beeld uit het vakantiealbum','eager')}<span>Sfeerfoto uit ons album</span></div>
    <div class="sheet">${tag(r.title+' · '+state.people[r.person].split(' ')[0]+' vertelt')}<div class="steps">${scenes.map((v,k)=>a('step',String(k+1),n>=k?'done':'',k)).join('')}</div>
    <h2>${s.title}</h2><p>${s.body}</p>
    <div class="actions">${n?a('step','Vorige','btn outline',n-1):''}${n<3?a('step',['Volg het geel','Hoe kwamen we hier?','En toen?'][n],'btn',n+1):a('locate',icon('map')+'Bekijk het bos','btn','forest')}</div>
    ${n===3?albumLink(r)+responses(r):''}<a class="source" href="${guide}" target="_blank" rel="noopener noreferrer">Over het cederbos · Provence Toerisme</a></div>`,'reader');return
  }
  if(r.id==='auto'){
    modal(`<div class="storypic auto">${pic(20,'Het dorp','eager')}<div class="road"><span class="toy">🚗</span></div></div>
     <div class="sheet">${tag(r.place+' · '+state.people[r.person].split(' ')[0]+' vertelt')}<h2>Het speelgoed&shy;autootje</h2>
     <p class="prose">${esc(r.body)}</p>
     ${a('car','Laat ’m eens horen','btn red')}${albumLink(r)}${responses(r)}</div>`,'reader');return
  }
  const pages=pagesOf(r);
  if(pages.length){
    const page=pages[n],end=n===pages.length-1;
    modal(`<div class="storypic">${pic(page.pic,page.title||r.title,'eager')}<span>${n+1} / ${pages.length}</span></div>
      <div class="sheet">${tag(first(r.person)+' · '+(r.place||trip.name))}
      <h2>${esc(r.title)}</h2>${n===0?'<'+'p class="prose">'+esc(r.body)+'</p>':''}
      ${page.title?'<h3>'+esc(page.title)+'</h3>':''}<p class="prose">${esc(page.body)}</p>
      <div class="actions">${n?a('step','Vorige','btn outline',n-1):''}${end?'':a('step','Volgende foto '+icon('last',17),'btn',n+1)}
      ${r.lat!=null?a('locate','Op de kaart','link',r.id):''}</div>${albumLink(r)}${end?responses(r)+own(r):''}</div>`,'reader');return
  }
  modal(`${tag(state.people[r.person]+' · '+(r.place||trip.name))}<h2>${esc(r.title)}</h2><p class="prose">${esc(r.body)}</p>${r.lat!==null?a('locate','Op de kaart','btn',r.id):''}${albumLink(r)}${responses(r)}${own(r)}`)
}
function albumLink(r){
 const book=findAlbum(r.album);
 return book?`<div class="story-album">${a('album',icon('cam',18)+' Open album · '+esc(book.title),'link',book.id)}</div>`:''
}
function pagesOf(r){
 if(r.id==='geel')return scenes;
 if(r.id==='auto')return [];
 return [...(r.scenes||[]),...r.files.filter(f=>f.mime.startsWith('image/')).map(f=>({pic:f.id,title:'',body:''}))];
}
function tile(p){return a('photo',pic(p.id,p.caption)+`<span>${esc(p.caption)}</span>`,'snap',p.id)}
function album(){
  const book=findAlbum(selectedAlbum);
  const related=book?stories().filter(r=>String(r.album)===String(book.id)):[];
  main.innerHTML=section(book?.title||'Fotoboek','photo','Foto’s toevoegen')+
  (book?`<div class="albumtools">${a('allphotos',icon('first',18)+' Alle albums','link')}
  ${photos().length>book.photos.length?'<button type="button" class="link" data-pf="populate">'+icon('cam',17)+' Uit fotoboek kiezen</button>':''}
  ${a('compose',icon('pen',17)+' Vertel bij deze foto’s','btn outline','story')}
  ${book.lat!=null?a('locate',icon('map',17)+' Toon op kaart','link',book.id):''}${own(book)}</div>
  ${book.body?`<p class="book-note">${esc(book.body)}</p>`:''}
  ${related.length?`<div class="albumtools"><strong>Verhalen bij dit album</strong>${related.map(r=>a('story',esc(r.title),'link',r.id)).join('')}</div>`:''}`:
  `<div class="titlebar"><h2>Albums</h2>${a('compose',icon('plus',18)+' Nieuw album','btn outline','album')}</div>
  <div class="book-grid">${albums().map(r=>a('album',`<span class="book-stack">${r.photos.slice(0,3).reverse().map(p=>pic(p.id,p.caption)).join('')||'<span class="pf-blank">'+icon('cam',36)+'Foto’s toevoegen</span>'}</span>
  <strong>${esc(r.title)}</strong><small>${r.photos.length} ${r.photos.length===1?'foto':'foto’s'} · ${r.person?first(r.person):'Patrick Holidays'}${albumMusic.count(r.id)}</small>`,'book',r.id)).join('')||
  '<p>Begin een album met de eerste foto’s van deze reis.</p>'}</div><h2 class="all-pics">Foto’s</h2>`)+
  albumMusic.panel()+
  '<div id="photo-grid"></div>'+
  (trip.id!=='family'?a('family-photos','Naar het familiefotoboek','link gap'):'')+'</section>'
  albumMusic.bind();
  photoTools.grid();
}
function light(id,slideshow=false,source=albumPhotos()){
   const list=source;let k=list.findIndex(p=>String(p.id)===String(id));if(k<0)return;
   photoList=list;photoIndex=k;
   let p=list[k];
   modal(`${pic(p.id,p.caption,'eager')}<div class="viewerbar">${a('prev',icon('first'),'round')}<div>${esc(p.caption)}<small>${k+1} / ${list.length} ${slideshow?a('pause','Pauzeren','link'):''}</small></div>${a('next',icon('last'),'round')}</div>`,'viewer');
   photoTools.viewer(p,slideshow);
   dialog.insertAdjacentHTML('beforeend',albumMusic.viewerButton());
   albumMusic.sync();
   $('.viewer [data-act="prev"]').ariaLabel='Vorige foto';$('.viewer [data-act="next"]').ariaLabel='Volgende foto';
   if(slideshow)timer=setTimeout(()=>light(list[(k+1)%list.length].id,true,list),3600)
}
function jump(step){light(photoList[(photoIndex+step+photoList.length)%photoList.length].id,false,photoList)}
document.addEventListener('keydown',e=>{if(!dialog.open)return;const d=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;if(!d)return;
 if(e.target.closest('audio,input,select,textarea'))return;
 if(dialog.classList.contains('viewer'))jump(d);else if(dialog.classList.contains('reader')&&pagesOf(activeStory).length)story(activeStory.id,Math.min(pagesOf(activeStory).length-1,Math.max(0,scene+d)))})
let sx;
dialog.addEventListener('touchstart',e=>sx=e.target.closest('audio,button')?NaN:e.touches[0].clientX,{passive:true});
dialog.addEventListener('touchend',e=>{const d=sx-e.changedTouches[0].clientX;if(dialog.open&&dialog.classList.contains('viewer')&&Math.abs(d)>65)jump(Math.sign(d))},{passive:true});


function makeMap(el,center,zoom){
 const m=L.map(el,{scrollWheelZoom:false,attributionControl:true}).setView(center,zoom);
 m.attributionControl.setPrefix(false);
 const layer=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).addTo(m);
 let any=false;
 layer.on('tileload',()=>{any=true;el.classList.remove('noMap')});
 layer.on('tileerror',()=>{if(!any)el.classList.add('noMap')});
 const resize=setTimeout(()=>{if(el.isConnected)m.invalidateSize()},170);
 m.once('unload',()=>clearTimeout(resize));
 return m
}
const pin=(symbol,colour='')=>L.divIcon({className:'marker',html:`<span class="${colour}">${icon(symbol,20)}</span>`,iconSize:[40,45],iconAnchor:[20,42],popupAnchor:[0,-43]});
function atlas(){
 function open(act,key,project){
   if(act==='choose')return go('home',project);
   if(act==='album')return go('photos',project,key);
   if(project!==trip.id){
     history.pushState(null,'','#'+project+'/map');
     showAll=false;render(false)
   }
   if(act==='photo')light(key,false,photos());
   if(act==='story')story(key);
   if(act==='listen')soundboard.play(key);
 }
 function savePlace(place){
   modal(tag(trip.name)+'<h2>Hier iets toevoegen</h2><p>'+esc(place.label)+'</p><div class="addMenu">'+
    ['idea','story','photo','audio','album'].map(kind=>{
      const [symbol,name]=kinds[kind];
      return a('at-place',icon(symbol,27)+(kind==='idea'?'Plek of idee':name),'pick',kind);
    }).join('')+'</div>');
   dialog.querySelectorAll('[data-act="at-place"]').forEach(button=>{
     button.onclick=()=>compose(button.dataset.v,'',place);
   });
 }
 map=window.patrickAtlas({a,icon,esc,media,section,item,first,makeMap,pin,trip,trips,state,originals,pics,scenes,showAll,pendingFocus,basePoints,albums:allAlbums(),open,api,savePlace});
 pendingFocus=null
}
function stopAudio(){albumMusic.stop();soundboard.stop();if(ctx&&ctx.state!=='closed')ctx.close();ctx=null;
 document.querySelectorAll('.playing').forEach(el=>el.classList.remove('playing'))}
function effect(key){
 stopAudio();ctx=new AudioContext();const cue=ctx;
 function tone(f,g,sec,offset=0,wave='sine',v=.08){
  const osc=cue.createOscillator(),gain=cue.createGain(),t=cue.currentTime+offset;osc.type=wave;
  osc.frequency.setValueAtTime(f,t);osc.frequency.exponentialRampToValueAtTime(g,t+sec);
  gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(v,t+.015);gain.gain.exponentialRampToValueAtTime(.0001,t+sec);
  osc.connect(gain);gain.connect(cue.destination);osc.start(t);osc.stop(t+sec)
 }
 if(key==='puff'){for(let i=0;i<17;i++)tone(107-i*2.7,41,.108,i*.041,'sawtooth',.09);tone(145,62,.17,.85,'triangle')}
 if(key==='car'){tone(340,355,.14);tone(510,525,.14);tone(420,440,.27,.15);tone(630,655,.27,.15);tone(64,244,1.3,.52,'triangle',.13)}
 if(key==='forest'){for(let i=0;i<6;i++){tone(1300+i*70,2100,.18,i*.63,'sine',.032);tone(2300,1600,.2,i*.63+.14,'sine',.03)}}
 if(key==='sea'){for(let i=0;i<7;i++){tone(440*2**([0,4,7,12,11,7,4][i]/12),441*2**([0,4,7,12,11,7,4][i]/12),1.1,i*.26,'triangle',.07)}}
 $('.cassette')?.classList.add('playing');
 setTimeout(()=>{if(cue===ctx)stopAudio()},key==='forest'?4100:key==='sea'?2720:1800);
}
const kinds={story:['pen','Verhaal'],album:['cam','Album'],photo:['cam','Foto’s'],audio:['mic','Geluid'],idea:['pin','Reisidee'],trip:['bag','Reisproject']};
function addMenu(){
 modal(tag(trip.name)+'<h2>Wat wil je toevoegen?</h2><div class="addMenu">'+Object.entries(kinds).map(([k,[sym,name]])=>a('compose',icon(sym,27)+name,'pick',k)).join('')+'</div>')
}
function compose(kind,parent='',place=null,options={}){
 const reply=kind==='reply',newTrip=kind==='trip',sound=kind==='audio',photo=kind==='photo',idea=kind==='idea',newAlbum=kind==='album',write=kind==='story';
 const needsMap=idea||newTrip,books=albums(),pool=photos();
 if(sound)stopAudio();
 const selectBook=(write||photo)&&books.length?`<label>Album<select name="album"><option value="">${write?'Los verhaal':'Alleen in het fotoboek'}</option>
 ${books.map(b=>`<option value="${esc(b.id)}" ${String(b.id)===selectedAlbum?'selected':''}>${esc(b.title)}</option>`).join('')}</select></label>`:'';
 modal(`${tag(reply?'Jouw kant van het verhaal':newTrip?'Bestemming kiezen':trip.name+' · '+state.people[state.person].split(' ')[0])}
 <h2>${reply?'Hoe ging het dan?':newTrip?'Nieuw reisproject':newAlbum?'Nieuw album':write?'Vertel je verhaal':kinds[kind][1]+' toevoegen'}</h2>
 <form id="create">
 <input type="hidden" name="kind" value="${kind}"><input type="hidden" name="trip" value="${trip.id}"><input type="hidden" name="parent" value="${esc(parent)}">
 ${reply?'<input type="hidden" name="title" value="Mijn versie">':`<label>${newTrip?'Bestemming':photo?'Bijschrift':'Titel'}<input name="title" maxlength="${newTrip?55:100}" required placeholder="${newTrip?'Bijvoorbeeld Gent':'Geef het een naam'}"></label>`}
 ${!sound&&!photo?`<label>${idea?'Wat gaan we hier doen?':newTrip?'Reisnotitie (optioneel)':newAlbum?'Over dit album (optioneel)':write?'Hoe begon het?':'Vertel…'}<textarea maxlength="${newTrip?200:6000}" rows="${newTrip||newAlbum?2:4}" name="body" ${newTrip||newAlbum?'':'required'}></textarea></label>`:''}
 ${selectBook}${sound&&!options.forPhotos?albumMusic.bookField(here==='photos'):newAlbum?albumMusic.trackField():''}
 ${newAlbum&&pool.length?`<fieldset class="ref-picks"><legend>Foto’s uit ${esc(trip.name)}</legend><small>Klik in de volgorde die je in je album wilt.</small><div class="picker-grid">${pool.map(p=>`<label><input type="checkbox" value="${esc(p.id)}">${pic(p.id,p.caption)}<b></b></label>`).join('')}</div></fieldset>`:''}
 ${write?'<div id="frames"></div>':''}
 ${reply?'':`${sound?soundboard.fields():`<label>${newTrip?'Omslagfoto (optioneel)':photo?'Kies 1 tot 8 foto’s':newAlbum?'Of voeg nieuwe foto’s toe':'Extra foto’s (optioneel)'}<input type="file" name="media[]" accept="image/jpeg,image/png,image/webp" ${newTrip?'':'multiple'} ${photo?'required':''}></label>
 <small>Maximaal 16 MB per foto en 48 MB in totaal.</small>`}
 <label>${newTrip?'Land en jaar':'Plek (optioneel)'}<input name="place" maxlength="120" placeholder="${newTrip?'België · 2028':'Een dorp, een bos, een terras…'}"></label>
 <details id="loc" ${needsMap||place?'open':''}><summary>${newTrip?'Zoek of prik je bestemming':idea?'Waar is het?':'Adres zoeken of op de kaart prikken (optioneel)'}</summary>
 <div id="address-picker"></div>
 <div id="picker" class="map"></div><small id="coords">Tik op de kaart om je plek te kiezen.</small><input type="hidden" name="lat"><input type="hidden" name="lng"></details>`}
 <p class="error" role="alert"></p><div class="actions"><button type="submit" class="btn red">Opslaan</button>${a('close','Annuleren','link')}</div></form>`,'composer');
 const form=$('#create'),refs=[];
 if(options.forPhotos){
   form.elements.title.value=Array.from(options.forPhotos[0].caption).slice(0,100).join('');
   form.insertAdjacentHTML('afterbegin',photoTools.summary(options.forPhotos,options.forPhotos.length===1?'Bij deze foto':'Bij deze foto’s'));
 }
 if(sound)soundboard.setupForm(form);
 if(newAlbum&&pool.length){
    const checks=Array.from(form.querySelectorAll('.picker-grid input'));
    checks.forEach(c=>c.onchange=()=>{
      if(c.checked)refs.push(c.value);else refs.splice(refs.indexOf(c.value),1);
      checks.forEach(x=>x.parentElement.querySelector('b').textContent=x.checked?String(refs.indexOf(x.value)+1):'');
    })
    for(const id of options.refs||[])checks.find(c=>c.value===id)?.click();
 }
 if(write&&form.elements.album){
   const memo=new Map();
   const frames=$('#frames');
   const refresh=()=>{
     for(const el of frames.querySelectorAll('.frame'))memo.set(el.dataset.photo,el.querySelector('textarea').value);
     const book=findAlbum(form.elements.album.value);
     frames.innerHTML=book?`<h3>Storyboard</h3><small>Geef de foto’s een eigen tekst. Met de pijlen zet je de scènes op volgorde.</small><div class="scene-list">
       ${book.photos.slice(0,80).map(p=>`<div class="frame" data-photo="${p.id}">
       <div>${pic(p.id,p.caption)}<div class="move"><button type="button" data-move="up" aria-label="Omhoog">↑</button><button type="button" data-move="down" aria-label="Omlaag">↓</button><button type="button" data-move="drop" aria-label="Scène weglaten">×</button></div></div>
       <label>Scène <span></span><textarea rows="3" maxlength="700" placeholder="Wat gebeurde hier?">${esc(memo.get(String(p.id))||'')}</textarea></label></div>`).join('')}</div>`:'';
     renumber();
   };
   const renumber=()=>frames.querySelectorAll('.frame').forEach((el,i)=>el.querySelector('label span').textContent=String(i+1));
   frames.onclick=e=>{
     const action=e.target.closest('[data-move]')?.dataset.move;
     if(!action)return;
     const el=e.target.closest('.frame');
     if(action==='drop')el.remove();
     else if(action==='up')el.previousElementSibling?.before(el);
     else el.nextElementSibling?.after(el);
     renumber();
   };
   form.elements.album.onchange=refresh;refresh();
 }
 function pick(){
   if(!$('#loc')?.open)return;
   if(picker){picker.invalidateSize();return}
   picker=makeMap($('#picker'),newTrip?[46,10]:[trip.lat||46,trip.lng||10],newTrip?3:trip.id==='fr'?11:6);
   const activeMap=picker;
   let marker,autoPlace='',autoTitle='';
   function mark({lat,lng,label}){
     if(!form.isConnected || activeMap!==picker)return;
     marker?.remove();marker=L.marker([lat,lng],{icon:pin('pin')}).addTo(picker);
     form.elements.lat.value=lat.toFixed(6);form.elements.lng.value=lng.toFixed(6);
     const location=form.elements.place,title=form.elements.title;
     if(label){
       picker.setView([lat,lng],newTrip?11:16);
       if(!location.value.trim()||location.value===autoPlace){
         autoPlace=Array.from(newTrip?label.split(', ').at(-1):label).slice(0,120).join('');
         location.value=autoPlace;
       }
       if((idea||newTrip)&&(!title.value.trim() || title.value===autoTitle)){
         autoTitle=Array.from(label.split(',')[0]).slice(0,newTrip?55:100).join('');
         title.value=autoTitle;
       }
     }
     $('#coords').textContent=label||('Gekozen plek · '+form.elements.lat.value+', '+form.elements.lng.value);
   }
   picker.on('click',e=>mark(e.latlng));
   window.patrickAddress({container:$('#address-picker'),api,onSelect:mark});
   if(place)mark(place);
 }
 $('#loc')?.addEventListener('toggle',pick);pick();
 form.onsubmit=async e=>{
  e.preventDefault();
  const submit=form.querySelector('[type=submit]'),err=form.querySelector('.error');
  if(submit.disabled)return;
  const f=new FormData(form);
  err.textContent='';
  if(needsMap&&!f.get('lat')){err.textContent='Kies een plek op de kaart.';return}
  if(newAlbum)f.set('refs',JSON.stringify(refs));
  if(options.forPhotos)f.set('forPhotos',JSON.stringify(options.versions));
  if(write)f.set('scenes',JSON.stringify([...form.querySelectorAll('.frame')].map(el=>({pic:el.dataset.photo,title:'',body:el.querySelector('textarea').value}))));
  submit.disabled=true;submit.textContent='Bezig…';
  try{
    if(sound)await soundboard.prepare(form,f);
    if(!dialog.open||!form.isConnected)return;
    const files=f.getAll('media[]');
    if(files.length>8||files.some(b=>b.size>16777216)||files.reduce((s,b)=>s+b.size,0)>50331648)throw Error('Controleer het aantal en de grootte van de bestanden.');
    state=await api('add',f);
    if(!dialog.open||!form.isConnected){if(!dialog.open)render(false);return}
    close();
    if(options.forPhotos){render(false);options.done();return}
    if(reply){render(false);story(parent,parent==='geel'?3:0)}
    else if(newTrip)go('home',state.rows.find(r=>r.kind==='trip'&&r.person===state.person).trip);
    else if(newAlbum)go('photos',trip.id,state.rows.find(r=>r.kind==='album'&&r.person===state.person&&r.trip===trip.id).id);
    else if(photo)go('photos',trip.id,f.get('album')||'');
    else if(sound&&here==='photos'&&f.get('album'))go('photos',trip.id,f.get('album')==='fotoboek'?'':f.get('album'));
    else if(here==='map'&&f.get('lat')){
      pendingFocus=state.rows.find(r=>r.person===state.person&&r.kind===kind&&r.trip===trip.id)?.id;
      go('map');
    }
    else go(sound?'radio':here==='map'?'map':'stories');
    notify('Bewaard in het familieboek.')
  }catch(e){err.textContent=e.message;submit.disabled=false;submit.textContent='Opslaan'}
 }
}

function profile(){
 modal(`${tag('Patrick Holidays')}<h2>De zes Patricks</h2><p>${state.local?'Lokaal testen als een andere Patrick':'Ingelogd als '+esc(state.people[state.person])}</p><div class="profiles">${Object.entries(state.people).map(([key,name])=>state.local?a('switch',esc(name),state.person===key?'on':'',key):'<p>'+esc(name)+'</p>').join('')}</div>${!state.local?a('logout','Uitloggen','btn'):''}<div class="again">${a('intro','Wie is Patrick? · Speel de intro','link')}</div><h3>Mijn bijdragen</h3>${state.rows.filter(r=>r.person===state.person).map(r=>`<div class="record"><span>${esc(r.title)}</span>${own(r)}</div>`).join('')||'<p>Hier komen je eigen bijdragen.</p>'}`)
}
window.onhashchange=()=>{close();render()};
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 const {act,v,go:page}=b.dataset;
 if(page)return go(page);
 const update=async (action,id)=>{let data=new FormData();data.set('id',id||'');state=await api(action,data);close();render(false)};
 try{switch(act){
 case 'close':close();break;
 case 'trips':choose();break;
 case 'choose':go('home',v);break;
 case 'menu':modal('<h2>Menu</h2><div class="profiles">'+a('trips','Reizen','')+cards.map(([k,t])=>nav(k,t)).join('')+a('profile','Mijn profiel','')+'</div>');break;
 case 'profile':profile();break;
 case 'logout':await deck.logout();break;
 case 'switch':await update('switch',v);notify('Je test nu als '+state.people[v]);break;
 case 'story':story(v);break;
 case 'step':story(activeStory.id,Number(v));break;
 case 'intro':close();window.patrickWelkom(true);break;
 case 'album':go('photos',trip.id,v);break;
 case 'allphotos':go('photos');break;
 case 'family-photos':go('photos','family');break;
 case 'reply':compose('reply',v);break;
 case 'add':addMenu();break;
 case 'compose':compose(v);break;
 case 'book-sound':albumMusic.choose();break;
 case 'book-toggle':dialog.querySelector('.pf-player audio')?.pause();await albumMusic.toggle();break;
 case 'book-unlink':albumMusic.remove();break;
 case 'book-link':case 'book-detach':{
   const attach=act==='book-link';
   b.disabled=true;
   try {
     state=await api(attach?'linkSound':'unlinkSound',albumMusic.payload(v));
     close();render(false);notify(attach?'Geluid gekoppeld.':'Losgekoppeld. Het geluid staat nog op Radio Patrick.');
   } finally {b.disabled=false}
   break;
 }

 case 'remove':{
   const row=state.rows.find(r=>String(r.id)===v),book=row?.kind==='album';
   modal((book?'<h2>Album weghalen?</h2><p>De foto’s blijven in het fotoboek en de geluiden op Radio Patrick.</p>':'<h2>Bijdrage weghalen?</h2><p>Hiermee verwijder je ook alle bestanden van deze bijdrage ('+(row?.files?.length||0)+').</p>')+'<div class="actions">'+a('confirm','Verwijderen','btn red',v)+a('close','Annuleren','link')+'</div>');break;
 }
 case 'confirm':await update('remove',v);notify('Bijdrage verwijderd.');break;
 case 'photo':if(!photoTools.selectPhoto(v))light(v);break;
 case 'prev':jump(-1);break;
 case 'next':jump(1);break;
 case 'slide':if(albumPhotos().length)light(albumPhotos()[0].id,true);break;
 case 'pause':light(photoList[photoIndex].id,false,photoList);break;
 case 'mix':photoTools.shuffle();break;
 case 'scope':showAll=v==='all';render(false);break;

 case 'locate':pendingFocus=v;go('map');break;
 case 'car':{effect('car');const toy=$('.toy');toy.classList.remove('drive');void toy.offsetWidth;toy.classList.add('drive');b.textContent='Nog eens, madame!';break}
 case 'listen':case 'play':await soundboard.play(v);break;
 }}catch(err){const msg=dialog.open?dialog.querySelector('[role=alert]')||dialog.appendChild(document.createElement('p')):null;if(msg)msg.textContent=err.message;else notify(err.message)}
});
render();
window.patrickWelkom();
}
