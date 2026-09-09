/** Focused regression for the ending0/ending8 countdown strip reader (no browser).
 *
 * S18-01 removed the port-only `남은 시간 M:SS` text from every live region:
 * the native countdown is picture digits only (GameFrame_drawTimer 0x3d240
 * draws eight DM_DrawImageClip cells over i/_IMG_TN; the APK never writes a
 * text countdown anywhere). The routes therefore read remaining time by
 * decoding the drawn strip digits from the native canvas against the same
 * strip PNG the app paints from. This canary pins the pure decoder
 * (decodeTimerStripMs/timerStripMsFromDigits) with synthetic pixel
 * fixtures, pins the route source to the strip reader (receipt + watch,
 * never a live region / `#status` text), and keeps the shared `statusText`
 * semantics untouched. No browser play is performed here.
 *
 * Note: src/app.js `timerStatusText()` has no production caller any more
 * (syncChrome keeps the room line; S18-01); it is kept only for the B122
 * extraction tests (tests/rop1-approved-b122-gas-monotonic-clock.test.js),
 * which pin the strip-format parity through it. This file must never be
 * retargeted back to it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  decodeTimerStripMs,
  timerStripMsFromDigits,
} from './headless/fresh-ending0-route.mjs';
import { statusText } from './headless/helpers.mjs';
import {
  TIMER_CLIP_X,
  TIMER_COLON_SRCX,
  TIMER_DIGIT_H,
  TIMER_DIGIT_W,
  TIMER_DOT_SRCX,
  TIMER_STRIP_DIMS,
  TIMER_Y,
} from '../src/render/native-hud.js';

/**
 * Self-contained DOM adapter: both actual element IDs with independent
 * texts (mirrors the real page DOM, not a full page), for statusText only.
 */
function fixturePage({ status = '', countdown = '', withCountdownEl = true } = {}) {
  const elements = {
    status: { textContent: status },
  };
  if (withCountdownEl) elements['dialogue-live'] = { textContent: countdown };
  const fakeDocument = {
    getElementById: (id) => elements[id] ?? null,
  };
  return {
    evaluate: async (fn) => {
      const previous = globalThis.document;
      globalThis.document = fakeDocument;
      try {
        return fn();
      } finally {
        if (previous === undefined) delete globalThis.document;
        else globalThis.document = previous;
      }
    },
  };
}

test('shared statusText semantics are untouched (notification line only)', async () => {
  const page = fixturePage({ status: '키워드 입수: 큰 거울의 방', countdown: '탐색 중: 큰 거울의 방.' });
  assert.equal(await statusText(page), '키워드 입수: 큰 거울의 방');
});

test('strip digits map to remaining ms (MM:SS.CC, hundredths truncated)', () => {
  assert.equal(timerStripMsFromDigits([0, 9, 5, 6, 3, 0]), 596300);
  assert.equal(timerStripMsFromDigits([1, 0, 0, 0, 0, 0]), 600000);
  assert.equal(timerStripMsFromDigits([0, 0, 0, 0, 0, 0]), 0);
  assert.equal(timerStripMsFromDigits([0, 9, 5, 6, 3]), null);
  assert.equal(timerStripMsFromDigits([0, 9, 5, 6, 3, 10]), null);
  assert.equal(timerStripMsFromDigits('095630'), null);
});

/** Build a synthetic strip+canvas pixel pair drawing one MM:SS.CC value. */
function drawStripFixture({ digits, background = [10, 10, 10, 255] } = {}) {
  const strip = new Array(TIMER_STRIP_DIMS.w * TIMER_STRIP_DIMS.h * 4).fill(0);
  const setCell = (srcX, rows, width, color) => {
    // Two full ink rows per cell: the real i/_IMG_TN draws every glyph in
    // the same ink color, so digits can only ever be told apart by ink
    // position, never by color. Row pairs are disjoint per cell, so the
    // fixture's ink sets never alias or nest. Colon/dot ink is confined
    // to the leading columns the next digit clip never repaints (real
    // strip: colon ink dx 0, dot ink dx 0,2), so no cell sees stray ink.
    for (const dy of rows) {
      for (let dx = 0; dx < width && srcX + dx < TIMER_STRIP_DIMS.w; dx += 1) {
        const idx = ((dy * TIMER_STRIP_DIMS.w) + (srcX + dx)) * 4;
        strip[idx] = color[0];
        strip[idx + 1] = color[1];
        strip[idx + 2] = color[2];
        strip[idx + 3] = 255;
      }
    }
  };
  for (let d = 0; d <= 9; d += 1) setCell(d * TIMER_DIGIT_W, [d, d + 1], TIMER_DIGIT_W, [227, 51, 31, 255]);
  setCell(TIMER_COLON_SRCX, [10, 0], 3, [227, 51, 31, 255]);
  setCell(TIMER_DOT_SRCX, [10, 1], 5, [227, 51, 31, 255]);

  const game = new Array(240 * 400 * 4).fill(0);
  for (let i = 0; i < game.length; i += 4) {
    game[i] = background[0];
    game[i + 1] = background[1];
    game[i + 2] = background[2];
    game[i + 3] = background[3];
  }
  const cells = [digits[0], digits[1], 'colon', digits[2], digits[3], 'dot', digits[4], digits[5]];
  cells.forEach((cell, pos) => {
    const srcX = cell === 'colon' ? TIMER_COLON_SRCX : cell === 'dot' ? TIMER_DOT_SRCX : cell * TIMER_DIGIT_W;
    for (let dy = 0; dy < TIMER_DIGIT_H; dy += 1) {
      for (let dx = 0; dx < TIMER_DIGIT_W; dx += 1) {
        const sIdx = ((dy * TIMER_STRIP_DIMS.w) + (srcX + dx)) * 4;
        // Real drawImage compositing: transparent strip pixels never
        // erase what an earlier clip drew (clip cells overlap in x).
        if (strip[sIdx + 3] <= 128) continue;
        const gIdx = (((TIMER_Y + dy) * 240) + (TIMER_CLIP_X[pos] + dx)) * 4;
        game[gIdx] = strip[sIdx];
        game[gIdx + 1] = strip[sIdx + 1];
        game[gIdx + 2] = strip[sIdx + 2];
        game[gIdx + 3] = 255;
      }
    }
  });
  return {
    stripData: { width: TIMER_STRIP_DIMS.w, height: TIMER_STRIP_DIMS.h, data: strip },
    gameData: { width: 240, height: 400, data: game },
  };
}

test('decoder reads the drawn strip digits, not any text', () => {
  const { stripData, gameData } = drawStripFixture({ digits: [0, 9, 5, 6, 3, 0] });
  const decoded = decodeTimerStripMs(gameData, stripData);
  assert.deepEqual(decoded, { ms: 596300, digits: [0, 9, 5, 6, 3, 0] });
});

test('decoder returns null for a hidden, corrupted or unreadable strip', () => {
  const { stripData, gameData } = drawStripFixture({ digits: [0, 9, 5, 6, 3, 0] });
  const blank = { width: 240, height: 400, data: new Array(240 * 400 * 4).fill(0) };
  assert.equal(decodeTimerStripMs(blank, stripData), null);
  assert.equal(decodeTimerStripMs(null, stripData), null);
  assert.equal(decodeTimerStripMs(gameData, null), null);
  assert.equal(decodeTimerStripMs(gameData, { width: 10, height: 10, data: [] }), null);
  // The colon cell drawn with digit ink instead of the colon: not a strip.
  const corrupted = { ...gameData, data: [...gameData.data] };
  const srcX = 5 * TIMER_DIGIT_W;
  for (let dy = 0; dy < TIMER_DIGIT_H; dy += 1) {
    for (let dx = 0; dx < TIMER_DIGIT_W; dx += 1) {
      const sIdx = ((dy * TIMER_STRIP_DIMS.w) + (srcX + dx)) * 4;
      const gIdx = (((TIMER_Y + dy) * 240) + (TIMER_CLIP_X[2] + dx)) * 4;
      corrupted.data[gIdx] = stripData.data[sIdx];
      corrupted.data[gIdx + 1] = stripData.data[sIdx + 1];
      corrupted.data[gIdx + 2] = stripData.data[sIdx + 2];
    }
  }
  assert.equal(decodeTimerStripMs(corrupted, stripData), null);
});

test('ending0 reader definition decodes the strip, never a text region', () => {
  const source = fs.readFileSync(new URL('./headless/fresh-ending0-route.mjs', import.meta.url), 'utf8');
  const start = source.indexOf('export async function readCountdownStripMs');
  assert.ok(start >= 0, 'strip reader defined in ending0 route');
  const readerBody = source.slice(start, start + 500);
  assert.ok(readerBody.includes('decodeTimerStripMs'), 'reader decodes the strip');
  assert.ok(!readerBody.includes("getElementById('dialogue-live')"), 'reader never reads the live region');
  assert.ok(!readerBody.includes("getElementById('status')"), 'reader never reads #status');
  const decodeStart = source.indexOf('export function decodeTimerStripMs');
  assert.ok(decodeStart >= 0, 'pure strip decoder defined in ending0 route');
  const decodeBody = source.slice(decodeStart, decodeStart + 6000);
  assert.ok(decodeBody.includes('TIMER_CLIP_X'), 'decoder uses the native clip geometry');
  assert.ok(!decodeBody.includes("getElementById('dialogue-live')"), 'decoder never reads the live region');
});

test('routes read remaining time from the strip reader, never a live region', () => {
  for (const file of ['fresh-ending0-route.mjs', 'fresh-ending8-route.mjs']) {
    const source = fs.readFileSync(new URL(`./headless/${file}`, import.meta.url), 'utf8');
    // Both actual countdown usages (initial receipt + repeated watch) go
    // through the strip reader.
    assert.ok(
      (source.match(/readCountdownStripMs\(page\)/g) ?? []).length >= 2,
      `${file}: receipt and watch both read the drawn strip`,
    );
    // Regression tripwire: no live-region or #status text is remaining time.
    assert.ok(!/readCountdownLive/.test(source), `${file}: no live-region countdown reader`);
    assert.ok(!/parseTimerStatusMs/.test(source), `${file}: no text countdown parser`);
    assert.ok(
      /readCountdownStripMs/.test(source),
      `${file}: strip reader imported or defined`,
    );
  }
});
