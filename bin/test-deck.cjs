'use strict';
const assert=require('node:assert/strict');
// Test Web Audio met een bestuurbare klok, zonder browser of geluidsapparaat.
const Hz=32000;
const sources=[],outputs=[],filters=[],errors=[],active=new Set();
let context;
class Param{
  constructor(){this.value=0}
  cancelScheduledValues(){}
  setTargetAtTime(v,t,tc){assert.ok(t>=0&&tc>0);this.value=v}
}
class AudioNode{
  constructor(){
    this.gain=new Param();this.playbackRate=new Param();
    this.frequency=new Param();this.Q=new Param();this.delayTime=new Param();
  }
  connect(node){this.output=node;return node}
  disconnect(){}
  start(when=0,offset=0,duration){this.at=when;this.offset=offset;this.duration=duration}
  stop(when){this.stopped=when}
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
  constructor(){this.currentTime=100;this.state='running';context=this;this.destination={}}
  createGain(){const g=new AudioNode();outputs.push(g);return g}
  createWaveShaper(){return new AudioNode()}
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
  onBeat:()=>{},onError:e=>errors.push(e),onPad:(i,on)=>on?active.add(i):active.delete(i)
});
const pad=(source,effect='none',loop=true)=>({source,effect,loop,volume:75});
const voice=(n=19976)=>({size:2*n,arrayBuffer:()=>({n})});
const check=(src,music)=>{
 const unit=music.buffer.duration/32, length=src.loopEnd/Math.fround(src.playbackRate.value);
 const beats=Math.round(length/unit);
 assert.ok(beats>0 && src.loopEnd<=src.buffer.duration);
 assert.ok(Math.abs((src.at-music.at)/unit-Math.round((src.at-music.at)/unit))<1e-8);
 assert.ok(Math.abs(length-beats*unit)*Math.ceil(180/length)<.0001,'Meer dan 0,1 ms uit de maat na drie minuten');
};
(async()=>{
 assert.deepEqual(deck.meter(),{peak:0,step:-1});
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
 deck.mix({master:102,bass:-15,treble:25});
 assert.equal(filters[0].gain.value,-12);
 assert.equal(filters[1].gain.value,12);
 assert.ok(Math.abs(outputs[0].gain.value-.2*100/85)<1e-6);
 let loops=0;
 for(const [key,[,bpm]] of Object.entries(window.patrickBeats)){
   const n=sources.length;
   assert.ok(await deck.beat(key,65));
   assert.equal(sources.length-n,10);
   const music=sources[n],period=music.buffer.duration/16;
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
   }
   deck.padLoop(8,false);
   deck.padLoop(8,true);
   check(sources.at(-1),music);loops++;
 }
 assert.equal(loops,180);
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
 deck.destroy();
 assert.deepEqual(deck.meter(),{peak:0,step:-1});
 assert.deepEqual(errors,[]);
 console.log(loops+' loops en 270 telmetingen gecontroleerd. Ook master, EQ, herstart, preview en gezamenlijk laden OK.');
})().catch(err=>{console.error(err);process.exitCode=1});
