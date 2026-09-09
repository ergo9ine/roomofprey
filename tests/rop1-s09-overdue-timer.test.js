import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { inflateSync } from 'node:zlib';
import { timerDigitDraws, paintTimerReadout } from '../src/render/native-hud.js';
import { fnSource } from './helpers/host-input-source.js';

// GameFrame_drawTimer 0x3d2dc/0x3d310/0x3d340 divides signed remaining
// time BEFORE clamping only the fraction at 0x3d374. At -1000ms its
// seconds-units source X is -9. DM_DrawImageClip 0x340fc passes that to
// internalGrpCopyFrameBuffer 0x5f144..0x5f15c, shrinking width9 to zero;
// 0x5f1e8 skips it. Expiry is after all eight clip requests, at 0x3d620.
// Under Approved ROP1-B26 (S09-V01), overdue remaining time is clamped to 0
// so all digits display 00:00.00.
const cases = [
  [-1, [0, 0, 99, 0, 0, 90, 0, 0]],
  [-999, [0, 0, 99, 0, 0, 90, 0, 0]],
  [-1000, [0, 0, 99, 0, 0, 90, 0, 0]],
  [-1500, [0, 0, 99, 0, 0, 90, 0, 0]],
  [-10000, [0, 0, 99, 0, 0, 90, 0, 0]],
  [-60000, [0, 0, 99, 0, 0, 90, 0, 0]],
];
for (const [remaining, expected] of cases) {
  test(`Approved ROP1-B26 (S09-V01): signed countdown decomposition clamps at ${remaining}ms to 00:00.00`, () => {
    assert.deepEqual(timerDigitDraws(remaining).map(draw => draw.srcX), expected);
  });
}

function clock(pack = 1) {
  let now = 1000;
  const c = vm.createContext({ GAME_PACK: { id: pack }, Date: { now: () => now },
    timerRun: {}, timerExpired: false });
  vm.runInContext(['startTimer', 'stopTimer', 'pauseTimer', 'timerRemainingMs'].map(name => fnSource(name)).join('\n'), c);
  c.startTimer(5, 1);
  return { c, time: value => { now = value; } };
}

test('valid five-minute timer preserves signed paint time while save durations stay clamped', () => {
  const h = clock();
  assert.equal(h.c.timerRemainingMs(true), 300000);
  h.time(302000); // starts at1000, elapsed301000: remaining -1000
  assert.equal(h.c.timerRemainingMs(), 0);
  assert.equal(h.c.timerRemainingMs(true), -1000);
  h.c.pauseTimer();
  h.time(999999);
  assert.equal(h.c.timerRemainingMs(true), -1000, 'paused GameFrame_drawTimer uses frozen elapsed');
  assert.equal(h.c.timerRemainingMs(), 0);
  assert.equal(h.c.timerRun.minutes, 5);
});

test('other packs retain the previous clamped timer values', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = clock(pack);
    h.time(302000);
    assert.equal(h.c.timerRemainingMs(true), 0);
    h.c.pauseTimer();
    assert.equal(h.c.timerRemainingMs(true), 0);
  }
});

// Decode only this original indexed PNG: palette[0]=magenta transparency,
// palette[1]=digit ink. This verifies actual strip pixels, not fake glyphs.
function stripPixels() {
  const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
  const id = manifest.records.find(record => record.name === 'i/_IMG_TN').imageIds[0];
  const source = manifest.images.find(image => image.id === id);
  const bytes = fs.readFileSync(new URL(`../public${source.src}`, import.meta.url));
  assert.equal(bytes[24], 8);
  assert.equal(bytes[25], 3);
  const compressed = [];
  for (let offset = 8; offset < bytes.length;) {
    const length = bytes.readUInt32BE(offset);
    if (bytes.toString('ascii', offset + 4, offset + 8) === 'IDAT') compressed.push(bytes.subarray(offset + 8, offset + 8 + length));
    offset += length + 12;
  }
  const raw = inflateSync(Buffer.concat(compressed));
  const data = new Uint8Array(107 * 11);
  for (let y = 0; y < 11; y++) {
    const filter = raw[y * 108];
    for (let x = 0; x < 107; x++) {
      const left = x ? data[y * 107 + x - 1] : 0;
      const up = y ? data[(y - 1) * 107 + x] : 0;
      const corner = x && y ? data[(y - 1) * 107 + x - 1] : 0;
      const p = left + up - corner;
      const distances = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
      const paeth = distances[0] <= distances[1] && distances[0] <= distances[2] ? left : distances[1] <= distances[2] ? up : corner;
      const predictor = [0, left, up, Math.floor((left + up) / 2), paeth][filter];
      assert.notEqual(predictor, undefined);
      data[y * 107 + x] = (raw[y * 108 + x + 1] + predictor) & 255;
    }
  }
  return { width: 107, height: 11, data };
}

test('Approved ROP1-B26 (S09-V01): overdue seconds cell is clamped so all overdue countdowns paint 00:00.00', () => {
  const strip = stripPixels();
  const raster = remaining => {
    const pixels = new Uint8Array(240 * 20);
    paintTimerReadout({ drawImage(image, sx, sy, w, h, dx, dy) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (sx + x >= 0 && sx + x < image.width && image.data[(sy + y) * image.width + sx + x]) pixels[(dy + y) * 240 + dx + x] = 1;
      }
    } }, strip, remaining);
    return pixels;
  };
  const zero = raster(0);
  for (const remaining of [-1, -999, -1000, -1500, -10000, -60000]) {
    assert.deepEqual(raster(remaining), zero);
  }
});
