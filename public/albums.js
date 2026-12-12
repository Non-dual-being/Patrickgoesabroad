'use strict';
window.patrickAlbums = function(env) {
  const {a, esc, first, icon, item, media, modal, compose, entries, project, user, selected, books} = env;
  const tracks = () => entries().filter(row => row.kind === 'audio' && row.files?.length);
  const target = () => String(selected()?.id || 'fotoboek');
  const link = (song, key=target()) => song.links?.find(l => l.album === key);
  const linked = () => tracks().filter(song => link(song));
  const removable = song => [song.person,link(song)?.person,selected()?.person].includes(user());
  let current = null, player = null;
  const title = song => esc(song.title) + ' · ' + first(song.person);
  const duration = song => {
    const n=Math.round(song.duration||0);
    return Math.floor(n / 60)+':'+String(n % 60).padStart(2,'0');
  };

  function bookField(inBook) {
    const options = [{id:'fotoboek',title:'Het hele fotoboek'}, ...books()];
    return '<label>Ook afspelen bij<select name="album"><option value="">Alleen op Radio Patrick</option>'+
      options.map(b => '<option value="'+esc(b.id)+'" '+(inBook && target() === String(b.id) ? 'selected':'')+'>'+esc(b.title)+'</option>').join('')+
      '</select></label>';
  }
  function trackField() {
    const list=tracks();
    return list.length ? '<label>Geluid uit Radio Patrick (optioneel)<select name="track"><option value="">Geen geluid</option>'+
      list.map(s => '<option value="'+s.id+'">'+title(s)+'</option>').join('')+'</select></label>' :
      '<p class="am-tip">Na het aanmaken kun je bij dit album iets opnemen of een geluid uploaden.</p>';
  }
  function count(key) {
    const n=tracks().filter(s=>link(s,String(key))).length;
    return n ? ' · '+n+(n===1?' geluid':' geluiden') : '';
  }
  function panel() {
    const list=linked();
    const label=selected()?'Geluid bij dit album':'Geluid bij het fotoboek';
    const add=a('book-sound',icon('plus',17)+'Geluid toevoegen','btn outline');
    return '<section class="am-panel" aria-label="'+label+'"><div class="am-head">'+item('tape')+
      '<div><h3>'+label+'</h3>'+(list.length ? '' : '<small>Kies iets van Radio Patrick of neem zelf iets op.</small>')+
      '</div>'+add+'</div>'+(list.length?
      '<div class="am-player"><div class="am-meta">'+(list.length===1 ? '<b>'+title(list[0])+'</b>' :
        '<select aria-label="Geluid kiezen">'+list.map(s=>'<option value="'+s.id+'">'+title(s)+'</option>').join('')+'</select>')+
      '<small></small></div><audio controls preload="none"></audio>'+a('book-unlink','Loskoppelen','link')+'</div>':'')+'</section>';
  }
  function sync() {
    const btn=document.querySelector('[data-act="book-toggle"]');
    if(!btn || !player || !current)return;
    const label=player.paused?'Afspelen':'Pauzeren';
    btn.setAttribute('aria-label',label+' · '+current.title);
    btn.innerHTML=icon('music',16)+'<span>'+label+' · '+esc(current.title)+'</span>';
  }
  function viewerButton() {
    return player && current ? a('book-toggle','','am-toggle') : '';
  }
  function bind() {
    const root=document.querySelector('.am-player');
    if(!root)return;
    player=root.querySelector('audio');
    const select=root.querySelector('select');
    const setSong=song=>{
      player.pause();
      current=song;
      player.src=media(song.files[0].id);
      player.setAttribute('aria-label',song.title);
      root.querySelector('small').textContent=(song.genre||'Opname')+' · '+duration(song);
      root.querySelector('[data-act="book-unlink"]').hidden=!removable(song);
      if(select)select.value=String(song.id);
      sync();
    };
    if(select)select.onchange=()=>setSong(linked().find(s=>String(s.id)===select.value));
    player.onplay=player.onpause=sync;
    player.onended=()=>{
      const next=linked()[linked().indexOf(current)+1];
      if(next){setSong(next);player.play().catch(sync)}
      else sync();
    };
    setSong(linked()[0]);
  }
  function stop(reset=false) {
    if(player)player.pause();
    if(reset){player=null;current=null}
  }
  function toggle() {
    if(!player)return;
    if(player.paused)return player.play();
    player.pause();
  }
  function choose() {
    stop();
    const available=tracks().filter(song=>!link(song));
    if(!available.length)return compose('audio');
    modal('<div class="eyebrow">'+esc(selected()?.title||project().name)+'</div><h2>Geluid toevoegen</h2>'+
      a('compose',icon('mic',18)+'Opnemen of uploaden','btn red','audio')+
      '<h3 class="am-radio">Van Radio Patrick</h3><div class="am-list">'+available.map(song=>
        '<div class="am-choice"><b>'+title(song)+'</b><small>'+esc(song.genre)+' · '+duration(song)+'</small>'+
        '<audio controls preload="none" aria-label="'+esc(song.title)+'" src="'+media(song.files[0].id)+'"></audio>'+
        a('book-link',icon('plus',16)+'Koppelen','btn',song.id)+'</div>').join('')+'</div><p role="alert"></p>','am-dialog');
    const previews=document.querySelectorAll('.am-list audio');
    for(const audio of previews)audio.onplay=()=>previews.forEach(other=>{if(other!==audio)other.pause()});
  }
  function remove() {
    if(!current || !removable(current))return;
    player.pause();
    modal('<h2>Geluid loskoppelen?</h2><p>‘'+esc(current.title)+'’ blijft op Radio Patrick en in andere albums staan.</p>'+
      '<div class="actions">'+a('book-detach','Loskoppelen','btn red',current.id)+a('close','Annuleren','link')+'</div><p role="alert"></p>');
  }
  function payload(id) {
    const data=new FormData();
    data.set('trip',project().id);data.set('album',target());data.set('track',id);
    return data;
  }
  return {bookField,trackField,count,panel,bind,stop,toggle,viewerButton,sync,choose,remove,payload};
};
