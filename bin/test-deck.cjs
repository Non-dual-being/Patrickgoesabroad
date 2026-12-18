'use strict';
const assert=require('node:assert/strict');
// Test Web Audio met een bestuurbare klok, zonder browser of geluidsapparaat.
const Hz=32000;
const sources=[],outputs=[],filters=[],errors=[],active=new Set();
let context;
class Param{
  constructor(){this.value=0}
  cancelScheduledValues(){}
  setValueAtTime(v,t){assert.ok(Number.isFinite(v)&&t>=0);this.value=v;this.changedAt=t}
  setTargetAtTime(v,t,tc){assert.ok(t>=0&&tc>0);this.value=v}
}
class AudioNode{
  constructor(){
    this.gain=new Param();this.playbackRate=new Param();
    this.frequency=new Param();this.Q=new Param();this.delayTime=new Param();
  }
  connect(node){this.output=node;(this.connections??=new Set()).add(node);return node}
  disconnect(){}
  start(when=0,offset=0,duration){this.at=when;this.offset=offset;this.duration=duration}
  stop(when){assert.ok(when>=0);this.stopped=when}
  getFloatTimeDomainData(a){a[200]=-.625;a[10]=.235}
}
class Buffer{
  constructor(n,hz){this.data=new Float32Array(n);this.length=n;this.duration=n/hz;this.numberOfChannels=1}
  getChannelData(){return this.data}
}
global.window=global;
global.OfflineAudioContext=class{
  async decodeAudioData({n}){return new Buffer(n,Hz)}
};
global.AudioContext=class{
  constructor(){this.currentTime=100;this.state='running';this.sampleRate=Hz;context=this;this.destination={}}
  createGain(){const g=new AudioNode();outputs.push(g);return g}
  createWaveShaper(){return new AudioNode()}
  createScriptProcessor(){return this.recorder=new AudioNode()}
  createDelay(){return new AudioNode()}
  createOscillator(){return new AudioNode()}
  createAnalyser(){return new AudioNode()}
  createBiquadFilter(){const f=new AudioNode();filters.push(f);return f}
  createBufferSource(){const s=new AudioNode();sources.push(s);return s}
  createBuffer(ch,n,hz){assert.equal(ch,1);assert.equal(hz,Hz);return new Buffer(n,hz)}
  close(){return Promise.resolve()}
};
require('../public/mixer.js');
require('../public/deck-audio.js');
const deck=window.patrickDeckAudio({
  onTick:()=>{},onTake:()=>{},
  onBeat:()=>{},onError:e=>errors.push(e),onPad:(i,on)=>on?active.add(i):active.delete(i)
});
const pad=(source,effect='none',loop=true)=>({source,effect,loop,volume:75});
const voice=(n=19976)=>({size:2*n,arrayBuffer:()=>({n})});
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' ≠ '+y);
const check=(src,music)=>{
 const unit=music.buffer.duration/music.playbackRate.value/32, length=src.loopEnd/Math.fround(src.playbackRate.value);
 const beats=Math.round(length/unit);
 assert.ok(beats>0 && src.loopEnd<=src.buffer.duration);
 assert.ok(Math.abs((src.at-music.at)/unit-Math.round((src.at-music.at)/unit))<1e-8);
 assert.ok(Math.abs(length-beats*unit)*Math.ceil(180/length)<.0001,'Meer dan 0,1 ms uit de maat na drie minuten');
};
(async()=>{
 assert.deepEqual(deck.meter(),{peak:0,step:-1});
 assert.deepEqual(deck.performance(),{bpm:0,position:0,pads:{}});
 deck.filter(-120);
 deck.mix({master:34,bass:4,treble:-7});
 const effects=['none','giant','chipmunk','robot','reverse','phone','echo'];
 await deck.trigger(0,pad('local:long','none',false),voice(5*Hz));
 let prev=sources.at(-1);
 assert.ok(await deck.trigger(0,pad('local:long','none',false)));
 assert.equal(prev.stopped,context.currentTime+.012);
 assert.equal(sources.at(-1).duration,5);
 deck.padLoop(0,true);
 for(let i=1;i<=6;i++)await deck.trigger(i,pad('local:'+i,effects[i]),voice(20000+i*901));
 await deck.trigger(7,pad('fx:kick'));
 await deck.trigger(8,pad('fx:hat'));
 assert.equal(active.size,9);
 assert.ok(Math.abs(outputs[0].gain.value-.08)<1e-6);
 assert.equal(filters[0].gain.value,4);
 assert.equal(filters[1].gain.value,-7);
 const lp=filters[2],hp=filters[3],dry=outputs[2];
 assert.equal(lp.type,'lowpass');
 assert.equal(hp.type,'highpass');
 const route=()=>[lp.output.gain.value,dry.gain.value,hp.output.gain.value];
 assert.deepEqual(route(),[1,0,0]);
 near(lp.frequency.value,90);
 deck.filter(120);
 assert.deepEqual(route(),[0,0,1]);
 near(hp.frequency.value,6500);
 deck.filter(0);
 assert.deepEqual(route(),[0,1,0]);
 assert.equal(lp.output.output,dry.output);
 assert.equal(hp.output.output,dry.output);
 assert.ok(dry.output.connections.has(context.destination));
 deck.mix({master:102,bass:-15,treble:25});
 assert.equal(filters[0].gain.value,-12);
 assert.equal(filters[1].gain.value,12);
 assert.ok(Math.abs(outputs[0].gain.value-.2*100/85)<1e-6);
 let loops=0,steps=0;
 for(const [key,[,bpm]] of Object.entries(window.patrickBeats)){
   const n=sources.length;
   assert.ok(await deck.beat(key,65));
   assert.equal(sources.length-n,10);
   const music=sources[n],period=60/bpm;
   assert.equal(deck.performance().bpm,bpm);
   for(let i=0;i<9;i++){
     const v=sources[n+i+1];
     check(v,music);
     const speed=i===1 ? .68 : i===2 ? 1.65 : i>=7 ? bpm/120 : 1;
     assert.ok(Math.abs(speed-v.playbackRate.value)<.0003,'Onjuiste toonhoogte');
     if(i===0)assert.ok(v.loopEnd>=5);
     loops++;
   }
   for(let i=0;i<15;i++){
     context.currentTime=music.at+(i+.95)*period;
     assert.deepEqual(deck.meter(),{peak:.625,step:i%4});
     near(deck.performance().position,i+.95);
     steps++;
   }
   deck.padLoop(8,false);
   deck.padLoop(8,true);
   check(sources.at(-1),music);loops++;
 }
 assert.equal(loops,Object.keys(window.patrickBeats).length*10);
 assert.ok(!await deck.trigger(0,pad('local:long')));
 assert.ok(!active.has(0));
 deck.stopAll();
 await deck.beat('barbra',50);
 const house=sources.at(-1);
 const frames=Math.round(Hz*8*60/144);
 await deck.trigger(0,pad('sample:01'),voice(frames));
 const locked=sources.at(-1);
 check(locked,house);
 assert.equal(locked.loopEnd,frames/Hz);
 assert.ok(Math.abs(locked.loopEnd/locked.playbackRate.value-3.75)<.00001);
 await deck.beat('billie',50);
 check(sources.at(-1),sources.at(-2));
 deck.stopAll();
 await deck.trigger(0,pad('sample:01','none',false));
 assert.equal(sources.at(-1).playbackRate.value,1);
 deck.stopAll();

 // Een live aanpassing verandert de snelheid van alle lussen op exact
 // hetzelfde moment. De bronnen en hun huidige fasen moeten behouden blijven.
 await deck.beat('disco',65,100);
 const music=sources.at(-1);
 near(music.playbackRate.value,100/120);
 assert.equal(deck.performance().bpm,100);
 await deck.trigger(0,pad('fx:kick'));
 const drum=sources.at(-1);
 await deck.trigger(1,pad('sample:01'));
 const sample=sources.at(-1);
 await deck.trigger(2,pad('local:long','giant'));
 const voiceLoop=sources.at(-1);
 context.currentTime=music.at+.6;
 assert.equal(deck.meter().step,1);
 assert.equal(deck.performance().pads[0],0);
 context.currentTime=music.at+1.35;
 near(deck.performance().position,2.25);
 near(deck.performance().pads[0],.25);
 assert.equal(deck.meter().step,2);
 await deck.trigger(3,pad('fx:horn','none',false));
 const immediate=sources.at(-1);
 near(immediate.at,context.currentTime);
 const count=sources.length;
 let expected=2.25;
 for(const [requested,target] of [[150,150],[45,60],[190,190],[235,190],[126,126],[71,71],[115,115]]){
   const before=deck.performance(),ratio=target/before.bpm;
   const playing=[music,drum,sample,voiceLoop];
   const rates=playing.map(n=>n.playbackRate.value);
   deck.tempo(requested);
   const after=deck.performance();
   assert.equal(after.bpm,target);
   near(after.position,expected);
   for(let j=0;j<4;j++){
     near(after.pads[j],before.pads[j]);
     near(playing[j].playbackRate.value,rates[j]*ratio);
     if(target!==before.bpm)near(playing[j].playbackRate.changedAt,context.currentTime);
     assert.equal(playing[j].stopped,undefined);
   }
   assert.equal(immediate.playbackRate.value,1);
   assert.equal(sources.length,count);
   context.currentTime+=.081;
   expected+=target*.081/60;
   near(deck.performance().position,expected);
   near(deck.performance().pads[0],expected%1);
   assert.equal(deck.meter().step,Math.floor(expected)%4);
 }
 await deck.beat('disco',60);
 assert.equal(deck.performance().bpm,120);
 near(deck.performance().position,expected);
 assert.equal(sources.length,count);
 deck.stopAll();
 assert.deepEqual(deck.performance(),{bpm:0,position:0,pads:{}});

 // Een wachtende tik schuift mee naar zijn nieuwe halve tel, de editor
 // reageert direct en een eenmaal begonnen losse tik blijft doorlopen.
 deck.quantize(true);
 await deck.beat('disco',50);
 const origin=sources.at(-1).at;
 context.currentTime=origin+.07;
 await deck.trigger(0,pad('fx:horn','none',false));
 const queued=sources.at(-1);
 near(queued.at,origin+.25);
 await deck.trigger(1,pad('fx:hat'));
 const queuedLoop=sources.at(-1);
 near(queuedLoop.at,origin+.25);
 await deck.trigger(-1,pad('fx:horn','none',false));
 near(sources.at(-1).at,context.currentTime);
 assert.deepEqual(deck.performance().pads,{0:0,1:0});
 deck.tempo(60);
 const hit=sources.at(-2),loop=sources.at(-1);
 near(queued.stopped,context.currentTime);
 near(queuedLoop.stopped,context.currentTime);
 near(hit.at,origin+.43);
 near(loop.at,origin+.43);
 near(loop.playbackRate.value,.5);
 context.currentTime=origin+.53;
 near(deck.performance().pads[0],.1);
 near(deck.performance().pads[1],.2);
 deck.quantize(false);
 await deck.trigger(2,pad('fx:horn','none',false));
 near(sources.at(-1).at,context.currentTime);
 deck.tempo(120);
 near(deck.performance().pads[1],.2);
 deck.padLoop(1,false);
 near(loop.stopped,context.currentTime+.2);
 deck.stopAll();
 const one=pad('local:first','giant',false);
 await deck.trigger(-1,one,voice());
 assert.ok(!await deck.trigger(-1,one));
 deck.stopAll();
 let called=0;
 const load=()=>{called++;return new Promise(resolve=>setTimeout(()=>resolve(voice()),30))};
 const a=deck.trigger(1,pad('local:slow','none',false),load);
 await new Promise(resolve=>setTimeout(resolve,2));
 const b=deck.trigger(1,pad('local:slow','none',false),load);
 assert.deepEqual(await Promise.all([a,b]),[false,true]);
 assert.equal(called,1);
 assert.ok(await deck.record());
 assert.ok(dry.output.connections.has(context.recorder),'De master-FX ontbreken op de opname');
 deck.destroy();
 assert.deepEqual(deck.meter(),{peak:0,step:-1});
 assert.deepEqual(errors,[]);
 console.log(loops+' loops en '+steps+' telmetingen gecontroleerd. Ook tempo, kwantisatie, filter, master, EQ, herstart, preview en gezamenlijk laden OK.');
})().catch(err=>{console.error(err);process.exitCode=1});
