/** Pack-5 offline-pack proofs: reader, audio census, mp4 header, id->name map.
 *
 * Owns ONLY this file + tests/fixtures/rop5-audio/. Reads (never writes): the
 * gitignored offline pack and guest binary under .analysis/rop5/. Never
 * opens/views an image: evidence is names, byte offsets, sizes and header
 * fields only.
 *
 * MOVE-BACK (P5-C): the SOUND_PINS table below is settled mapping DATA
 * (xlsx sheet-1 row -> pool name, proven 4177/4177 both ways in
 * .analysis/rop5/audit/D-pack.md section 4). When P5-C ships the production
 * xlsx decoder, the pins' SOURCE moves to their test; these pins stay as the
 * pack-side existence/parse proof. If a pin fails after their change, the
 * xlsx row geometry changed: fix the decoder, not the pin.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_PACK,
  census,
  displayName,
  extractEntry,
  inventoryMp3,
  kindOf,
  parseMp3Header,
  readCentralDirectory,
  verify,
} from '../scripts/rop5-pack.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CENSUS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop5-audio', 'census.json'), 'utf8'));

// [row, id, fileidx, poolNameOff, filename] — xlsx sheet 1 (D-pack.md section 4)
const SOUND_PINS = [
  [0, 0, 0, 0, 'g8b081918.mp3'],
  [1, 1, 1, 14, 'hc04d16.mp3'],
  [2, 2, 2, 26, 'nbf3823.mp3'],
  [3, 3, 3, 38, 'mbe3922.mp3'],
  [4, 4, 4, 50, 'ibd3a1a.mp3'],
  [5, 5, 5, 62, 'abc3b19.mp3'],
  [100, 100, 100, 1356, 'kc04d4712.mp3'],
  [265, 265, 265, 3666, 'jbb365510.mp3'],
  [430, 430, 430, 5976, 'bc04a470f.mp3'],
  [595, 595, 595, 8286, 'gbb335510.mp3'],
  [760, 760, 760, 10596, 'jc0474e01.mp3'],
  [925, 925, 925, 12906, 'ubb3a4313.mp3'],
  [1090, 1090, 1090, 15396, 'tc044585213.mp3'],
  [1255, 1255, 1255, 18036, 'gbb3754560f.mp3'],
  [1420, 1420, 1420, 20676, 'fc04b465510.mp3'],
  [1585, 1585, 1585, 23316, 'dbb3454560f.mp3'],
  [1750, 1750, 1750, 25956, 'gc0484d470f.mp3'],
  [1915, 1915, 1915, 28596, 'obb3b42590c.mp3'],
  [2080, 2080, 2080, 31236, 'tc045575213.mp3'],
  [2245, 2245, 2245, 33876, 'gbb3853560f.mp3'],
  [2410, 2410, 2410, 36516, 'fc04c455510.mp3'],
  [2575, 2575, 2575, 39156, 'dbb3553560f.mp3'],
  [2740, 2740, 2740, 41796, 'gc0494c470f.mp3'],
  [2905, 2905, 2905, 44436, 'obb3c41590c.mp3'],
  [3070, 3070, 3070, 47076, 'tc046565213.mp3'],
  [3235, 3235, 3235, 49716, 'gbb3952560f.mp3'],
  [3400, 3400, 3400, 52356, 'fc04d445510.mp3'],
  [3565, 3565, 3565, 54996, 'dbb3652560f.mp3'],
  [3730, 3730, 3730, 57636, 'cc04a445510.mp3'],
  [3895, 3895, 3895, 60276, 'abb3352560f.mp3'],
  [4171, 4171, 4171, 64692, 'vbf315b4511.mp3'],
  [4172, 4172, 4172, 64708, 'ube325a4610.mp3'],
  [4173, 4173, 4173, 64724, 'cbd33594e01.mp3'],
  [4174, 4174, 4174, 64740, 'bbc34584f00.mp3'],
  [4175, 4175, 4175, 64756, 'kbb35575015.mp3'],
  [4176, 4176, 4176, 64772, 'jba36565114.mp3'],
];

test('pack central directory: 4394 STORED entries, exact sizes', () => {
  const { size, count, entries } = readCentralDirectory(DEFAULT_PACK);
  assert.equal(size, 405902408);
  assert.equal(count, 4394);
  assert.equal(entries.length, 4394);
  for (const e of entries) assert.equal(e.method, 0);
  const c = census(DEFAULT_PACK);
  assert.equal(c.payloadBytes, 405442244);
  assert.deepEqual(
    Object.fromEntries(Object.entries(c.byKind).map(([k, v]) => [k, v.count])),
    { mp3: 4177, font: 2, container: 5, imageNN: 207, meta: 2, mp4: 1 },
  );
  assert.equal(c.byKind.mp3.bytes, 172273925);
  assert.equal(c.byKind.imageNN.bytes, 221854992);
  assert.equal(c.byKind.font.bytes, 9510308);
  assert.equal(c.byKind.container.bytes, 1384117);
  assert.equal(c.byKind.meta.bytes, 88);
  assert.equal(c.byKind.mp4.bytes, 418814);
});

test('pack local headers cohere with central directory', () => {
  assert.deepEqual(verify(DEFAULT_PACK), { checked: 4394 });
});

test('font pair: raw-byte names survive, extract by hex and by UTF-8 name', async () => {
  const { entries } = readCentralDirectory(DEFAULT_PACK);
  const pair = entries.filter((e) => kindOf(e) === 'font');
  assert.equal(pair.length, 2);
  assert.deepEqual(
    pair.map((e) => e.nameRaw.toString('hex')).sort(),
    [
      '667474ec9ca4ebb094ed839531353032382e706e67',
      '667474ec9ca4ebb094ed839531353033382e706e67',
    ],
  );
  assert.deepEqual(pair.map((e) => e.usize).sort((a, b) => a - b), [3247826, 6262482]);
  for (const e of pair) {
    const byHex = await extractEntry(DEFAULT_PACK, `hex:${e.nameRaw.toString('hex')}`);
    assert.equal(byHex.data.length, e.usize);
    assert.equal(byHex.data.subarray(0, 2).toString('hex'), '0007');
    const byName = await extractEntry(DEFAULT_PACK, e.nameRaw.toString('utf8'));
    assert.ok(byName.data.equals(byHex.data));
  }
  assert.equal(displayName(pair[0]).endsWith('.png'), true);
});

test('rList and ua: android-side metadata bytes', async () => {
  const rlist = await extractEntry(DEFAULT_PACK, 'rList');
  assert.equal(rlist.data.length, 84);
  assert.equal(rlist.data.subarray(0, 2).toString('hex'), 'aced');
  const text = rlist.data.toString('utf8');
  assert.ok(text.includes('java.util.ArrayList'));
  assert.ok(text.includes('2130837572'));
  assert.ok(text.includes('2130837696'));
  const ua = await extractEntry(DEFAULT_PACK, 'ua');
  assert.equal(ua.data.toString('hex'), '02000000');
});

test('audio census fixture pins', () => {
  assert.equal(CENSUS.packEntries, 4394);
  assert.equal(CENSUS.mp3Count, 4177);
  assert.equal(CENSUS.mp3Bytes, 172273925);
  assert.equal(CENSUS.okCount, 4177);
  assert.equal(CENSUS.badCount, 0);
  assert.deepEqual(CENSUS.badNames, []);
  assert.deepEqual(CENSUS.sampleRates, { 8000: 1, 44100: 3998, 48000: 178 });
  assert.deepEqual(CENSUS.bitratesKbps, { 8: 1, 64: 3992, 128: 183, 256: 1 });
  assert.deepEqual(CENSUS.channels, { 1: 4152, 2: 25 });
  assert.deepEqual(CENSUS.xing, { Xing: 3992, Info: 0, none: 185 });
  assert.equal(CENSUS.lameCount, 3992);
  assert.deepEqual(CENSUS.lameVersions, { 'LAME3.82': 3992 });
  assert.deepEqual(CENSUS.stemLengths, { 7: 22, 9: 978, 11: 3177 });
  assert.equal(
    Object.values(CENSUS.nameShapes).reduce((a, b) => a + b, 0), 4177);
  assert.equal(CENSUS.secondFrameUnsync, 1);
  assert.equal(CENSUS.leadingPadFiles, 19);
  assert.ok(CENSUS.totalDurationSec > 3.8 * 3600 - 60);
  assert.ok(CENSUS.totalDurationSec < 3.9 * 3600);
});

test('mp3 spot headers: voice, padded music, oddballs', async () => {
  const voice = await extractEntry(DEFAULT_PACK, 'ab73f3e470f.mp3');
  const vh = parseMp3Header(voice.data, 0);
  assert.deepEqual(
    [vh.version, vh.layer, vh.bitrateKbps, vh.sampleRate, vh.channels],
    [3, 3, 64, 44100, 1],
  );
  const music = await extractEntry(DEFAULT_PACK, 'ab94426.mp3');
  const mi = inventoryMp3(music.data.subarray(0, 8192), music.data.length);
  assert.equal(mi.ok, true);
  assert.equal(mi.leadingPad, 417);
  assert.equal(mi.leadingPadZero, true);
  assert.equal(mi.bitrateKbps, 128);
  assert.equal(mi.channels, 2);
  const tiny = await extractEntry(DEFAULT_PACK, 'g8b081918.mp3');
  const th = parseMp3Header(tiny.data, 0);
  assert.deepEqual(
    [th.version, th.layer, th.bitrateKbps, th.sampleRate, th.channels],
    [0, 3, 8, 8000, 1],
  );
  const odd = await extractEntry(DEFAULT_PACK, 'pbd385521.mp3');
  const oi = inventoryMp3(odd.data.subarray(0, 8192), odd.data.length);
  assert.equal(oi.ok, true);
  assert.equal(oi.layer, 1);
  assert.equal(oi.bitrateKbps, 256);
  assert.equal(oi.sampleRate, 48000);
  assert.equal(oi.leadingPad, 102);
  assert.equal(oi.leadingPadZero, false);
});

test('splash.mp4: ftyp/moov/mdat, avc1 720p + aac-lc, moov first', async () => {
  const { data } = await extractEntry(DEFAULT_PACK, 'splash.mp4');
  assert.equal(data.length, 418814);
  assert.equal(data.subarray(4, 8).toString('ascii'), 'ftyp');
  assert.equal(data.subarray(8, 12).toString('ascii'), 'mp42');
  const boxes = [];
  let o = 0;
  while (o + 8 <= data.length) {
    const size = data.readUInt32BE(o);
    const type = data.subarray(o + 4, o + 8).toString('ascii');
    boxes.push([type, o, size]);
    if (size < 8) break;
    o += size;
  }
  const types = boxes.map((b) => b[0]);
  assert.deepEqual(types, ['ftyp', 'moov', 'uuid', 'mdat']);
  const moov = boxes.find((b) => b[0] === 'moov');
  const mdat = boxes.find((b) => b[0] === 'mdat');
  assert.ok(moov[1] < mdat[1]);
  const avc1type = data.indexOf('avc1');
  assert.ok(avc1type > 0);
  const avc1 = avc1type - 4; // box start: size(4) + type(4) + entry
  // visual sample entry: width/height u16 at box+8+24 / box+8+26
  assert.equal(data.readUInt16BE(avc1 + 8 + 24), 1280);
  assert.equal(data.readUInt16BE(avc1 + 8 + 26), 720);
  const avcC = data.indexOf('avcC') - 4; // box start
  assert.equal(data[avcC + 8 + 1], 77); // Main profile
  assert.equal(data[avcC + 8 + 3], 41); // level 4.1
  assert.ok(data.indexOf('mp4a') > 0);
});

test('sound id pins: 36 settled rows extract and parse as mp3', async () => {
  assert.equal(SOUND_PINS.length, 36);
  for (const [row, id, fileidx, nameoff, name] of SOUND_PINS) {
    assert.equal(id, row);
    assert.equal(fileidx, row);
    assert.ok(Number.isInteger(nameoff) && nameoff >= 0);
    const { data } = await extractEntry(DEFAULT_PACK, name);
    assert.ok(data.length > 100, name);
    const inv = inventoryMp3(data.subarray(0, Math.min(data.length, 8192)), data.length);
    assert.equal(inv.ok, true, name);
  }
});
