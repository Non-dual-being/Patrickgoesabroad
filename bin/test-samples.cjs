'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const root=path.join(__dirname,'..','public','assets','samples');
global.window=global;
global.document={querySelector:()=>null};
require('../public/mixer.js');
require('../public/samplebank.js');
require('../public/samples.js');

const ids=new Set(),audio=new Set(),isrc=new Set();
for(const [i,s] of window.patrickSampleBank.entries()){
  assert.equal(s.id,String(i+1).padStart(2,'0'));
  assert.ok(s.title.length&&s.alias.length<=40);
  assert.match(s.isrc,/^USUAN\d{7}$/);
  assert.equal(s.peaks.length,36);
  const bytes=fs.readFileSync(path.join(root,s.id+'.wav'));
  const frames=bytes.readUInt32LE(40)/2;
  assert.equal(bytes.toString('ascii',0,4),'RIFF');
  assert.equal(bytes.readUInt32LE(4),bytes.length-8);
  assert.equal(bytes.readUInt16LE(22),1);
  assert.equal(bytes.readUInt32LE(24),32000);
  assert.equal(bytes.readUInt16LE(34),16);
  assert.ok(Math.abs(frames/32000-s.seconds)<=.0051);
  const pcm=bytes.subarray(44,44+frames*2),metadata=bytes.toString('utf8',44+frames*2);
  assert.ok(metadata.startsWith('LIST')&&metadata.includes(s.title)&&metadata.includes(s.isrc)&&metadata.includes('Kevin MacLeod')&&metadata.includes('creativecommons.org/licenses/by/4.0/'));
  assert.ok(window.patrickSampleCredits.includes(s.isrc));
  let energy=0,attack=0,peak=0;
  for(let n=0;n<frames;n++){
    const v=pcm.readInt16LE(2*n)/32768;
    peak=Math.max(peak,Math.abs(v));energy+=v*v;
    if(n<3200)attack+=v*v;
  }
  assert.ok(peak<.99&&Math.sqrt(energy/frames)>.1&&Math.sqrt(attack/3200)>.012,'Volume '+s.id);
  ids.add(s.id);isrc.add(s.isrc);audio.add(createHash('sha256').update(pcm).digest('hex'));
}
assert.deepEqual([ids.size,isrc.size,audio.size],[50,50,50]);
assert.deepEqual(fs.readdirSync(root).filter(n=>n.endsWith('.wav')).sort(),Array.from(ids,id=>id+'.wav'));
const grooves=new Set();
for(const [k,[name,bpm]] of Object.entries(window.patrickBeats)){
  const beat=window.patrickGroove(k);
  assert.equal(beat.length,Math.round(32000*60*16/bpm));
  // De drie oudste ritmes worden net voor uitvoer genormaliseerd in de mixer.
  assert.ok(beat.every(Number.isFinite)&&beat.some(n=>Math.abs(n)>.1));
  if(window.patrickBeatRefs[k])assert.ok(beat.every(n=>Math.abs(n)<=1));
  grooves.add(createHash('sha256').update(beat).digest('hex'));
  const ref=window.patrickBeatRefs[k];
  if(ref){
    assert.equal(ref.title,name);assert.equal(ref.bpm,bpm);
    assert.equal(new URL(ref.url).hostname,'songbpm.com');
  }
}
assert.deepEqual([grooves.size,Object.keys(window.patrickBeatRefs).length],[27,18]);
console.log('50 unieke opnames, volume, duur, bronvermelding en 27 beats van 16 tellen met 18 hitbeats OK.');
