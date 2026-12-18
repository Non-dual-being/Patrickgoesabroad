'use strict';

const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
global.File ??= require('node:buffer').File;
global.window = global;
require('../public/mixer.js');
require('../public/drops.js');

async function check() {
  const groups = ['Drums', 'DJ FX', 'Arcade', 'Vakantie', 'Kreten'];
  const titles = new Set(), audio = new Set();
  const drops = window.patrickDrops;
  assert.equal(drops.length, groups.length * 9);

  for (const [i, drop] of drops.entries()) {
    const {id, group, title, seconds, make} = drop;
    assert.equal(id, String(i + 1).padStart(2, '0'));
    assert.equal(group, groups[Math.floor(i / 9)]);
    assert.ok(title.trim() && title.length <= 40, id);
    titles.add(title);
    assert.ok(seconds > 0 && seconds <= 2 && Number.isInteger(seconds * 4), title);

    const file = make();
    assert.ok(file instanceof File, title);
    assert.equal(file.type, 'audio/wav');
    assert.equal(make(), file, 'Hergebruik van ' + title);
    const wav = Buffer.from(await file.arrayBuffer());
    const frames = seconds * 32000;
    assert.equal(wav.length, 44 + 2 * frames);
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wav.readUInt32LE(4), wav.length - 8);
    assert.equal(wav.toString('ascii', 8, 16), 'WAVEfmt ');
    assert.equal(wav.readUInt16LE(20), 1);
    assert.equal(wav.readUInt16LE(22), 1);
    assert.equal(wav.readUInt32LE(24), 32000);
    assert.equal(wav.readUInt16LE(34), 16);
    assert.equal(wav.toString('ascii', 36, 40), 'data');
    assert.equal(wav.readUInt32LE(40), frames * 2);

    const pcm = wav.subarray(44);
    audio.add(createHash('sha256').update(pcm).digest('hex'));
    assert.equal(pcm.readInt16LE(0), 0);
    assert.equal(pcm.readInt16LE(pcm.length - 2), 0);
    let power = 0, attack = 0, peak = 0;
    for (let j = 0; j < frames; j++) {
      const sample = pcm.readInt16LE(2 * j) / 32768;
      power += sample * sample;
      if (j < 3200) attack += sample * sample;
      peak = Math.max(peak, Math.abs(sample));
    }
    const rms = Math.sqrt(power / frames);
    assert.ok(rms > .13 && rms < .23 && peak < .95, 'Volume van ' + title);
    assert.ok(Math.sqrt(attack / 3200) > .025, 'Trage aanzet van ' + title);
  }
  assert.equal(titles.size, drops.length);
  assert.equal(audio.size, drops.length);
  console.log(drops.length + ' unieke drops in vijf groepen. WAV, maat, volume, aanzet en hergebruik OK.');
}

check().catch(error => { console.error(error); process.exitCode = 1; });
