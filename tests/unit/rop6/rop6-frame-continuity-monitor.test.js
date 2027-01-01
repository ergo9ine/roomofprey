// Pack 6 frame-continuity monitor unit tests: the pure dataset parsers,
// the RGBA pixel-diff helper, and the guest-tick trace analyzer from
// tests/headless/lib/rop6-frame-continuity.mjs (Stage-1 fc-monitor-lib).
// Every import below matches that module's exact exported API. Buffers are
// built with plain index loops and compared by scalar/bbox assertions only
// (never deepEqual on large TypedArrays). Traces use parsed frame shapes
// (cam/uids/hudArt/faStats as objects or raw dataset strings — the analyzer
// accepts both) with a clean baseline, so each canary trips exactly the
// category it targets and each zero-false-positive trace stays silent.
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  analyzeGuestTickTrace,
  formatContinuitySummary,
  frameDiffStats,
  parseRop6Banner,
  parseRop6Cam,
  parseRop6FaStats,
  parseRop6FieldUids,
  parseRop6HudArt,
  parseRop6TickIndex,
  parseRop6Uid0,
} from '../../headless/lib/rop6-frame-continuity.mjs';

const FW = 160;
const FH = 96;

function solidBuffer(w, h, [r, g, b, a] = [0, 0, 0, 255]) {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const o = (y * w + x) * 4;
      buf[o] = r;
      buf[o + 1] = g;
      buf[o + 2] = b;
      buf[o + 3] = a;
    }
  }
  return buf;
}

function paintRect(buf, w, x, y, rw, rh, [r, g, b]) {
  for (let yy = y; yy < y + rh; yy += 1) {
    for (let xx = x; xx < x + rw; xx += 1) {
      const o = (yy * w + xx) * 4;
      buf[o] = r;
      buf[o + 1] = g;
      buf[o + 2] = b;
    }
  }
}

const BASE_RGBA = solidBuffer(FW, FH);

/** Black frame with one grey rectangle painted (the strobe "B" picture). */
function strobeBuffer(x = 10, y = 20, w = 30, h = 20) {
  const buf = BASE_RGBA.slice();
  paintRect(buf, FW, x, y, w, h, [128, 128, 128]);
  return buf;
}

const uid0Entry = (x, y, drawn = 1, parts = 1) => ({
  uid: 0, set: 0, motion: 0, x, y, drawn, parts, cut: 0,
});

const faStatsStr = (partial, blank) =>
  `field:12:partial:${partial}:blank:${blank}:cover:0:coverPartial:0:hold:0,0:late:0,0`;

/** A trace frame that is clean in every analyzer category by default. */
function baseFrame(overrides = {}) {
  return {
    tick: 0,
    phase: 'play-field',
    state: 'play',
    block: 'block-1',
    waits: 'field',
    cam: { x: 0, y: 0 },
    uids: [uid0Entry(0, 0)],
    zoom: 100,
    hudArt: '1/1',
    faStats: faStatsStr(0, 0),
    banner: '',
    cover: '',
    menuScreen: '',
    mainmenuScreen: '',
    fire: '',
    cw: 1280,
    ch: 768,
    rect: { x: 0, y: 0, w: 1280, h: 768 },
    scrollX: 0,
    scrollY: 0,
    w: FW,
    h: FH,
    rgba: BASE_RGBA,
    ...overrides,
  };
}

function frames(n, make) {
  const out = [];
  for (let i = 0; i < n; i += 1) out.push(make(i));
  return out;
}

function assertAllClean(analysis) {
  assert.equal(analysis.abaFlickers.length, 0);
  assert.equal(analysis.camMismatches.length, 0);
  assert.equal(analysis.camOscillations.length, 0);
  assert.equal(analysis.hudDrops.length, 0);
  assert.equal(analysis.faRegressions.length, 0);
  assert.equal(analysis.canvasResizes.length, 0);
}

// --- parseRop6TickIndex ----------------------------------------------------

test('parseRop6TickIndex parses the tick head of a real rop6Tick string', () => {
  assert.equal(parseRop6TickIndex('42/33.3333/0/0'), 42);
  assert.equal(parseRop6TickIndex('0/33.3333/0/0'), 0);
  assert.equal(parseRop6TickIndex('7'), 7);
  assert.equal(parseRop6TickIndex(' 12/33'), 12);
  assert.equal(parseRop6TickIndex(9), 9);
});

test('parseRop6TickIndex rejects empty and malformed values', () => {
  assert.equal(parseRop6TickIndex(''), null);
  assert.equal(parseRop6TickIndex('abc/33'), null);
  assert.equal(parseRop6TickIndex('-1/33'), null);
  assert.equal(parseRop6TickIndex('1.5/33'), null);
  assert.equal(parseRop6TickIndex(1.5), null);
  assert.equal(parseRop6TickIndex(-1), null);
  assert.equal(parseRop6TickIndex(null), null);
  assert.equal(parseRop6TickIndex(undefined), null);
  assert.equal(parseRop6TickIndex({}), null);
});

// --- parseRop6Cam ----------------------------------------------------------

test('parseRop6Cam parses signed x,y strings', () => {
  assert.deepEqual(parseRop6Cam('256,0'), { x: 256, y: 0 });
  assert.deepEqual(parseRop6Cam('-12,34'), { x: -12, y: 34 });
  assert.deepEqual(parseRop6Cam('0,0'), { x: 0, y: 0 });
  assert.deepEqual(parseRop6Cam(' -7,8 '), { x: -7, y: 8 });
});

test('parseRop6Cam accepts a parsed object (truncated to ints)', () => {
  assert.deepEqual(parseRop6Cam({ x: 10.9, y: -3.9 }), { x: 10, y: -3 });
  assert.deepEqual(parseRop6Cam({ x: 0, y: 0 }), { x: 0, y: 0 });
});

test('parseRop6Cam rejects empty and malformed values', () => {
  assert.equal(parseRop6Cam(''), null);
  assert.equal(parseRop6Cam('256'), null);
  assert.equal(parseRop6Cam('x,y'), null);
  assert.equal(parseRop6Cam('1,2,3'), null);
  assert.equal(parseRop6Cam(null), null);
  assert.equal(parseRop6Cam(undefined), null);
  assert.equal(parseRop6Cam({ x: 1 }), null);
  assert.equal(parseRop6Cam({ x: 'a', y: 2 }), null);
});

// --- parseRop6FieldUids / parseRop6Uid0 ------------------------------------

const REAL_UIDS = '0:10:0:-256,0:2/2:0;21090:55:1:100,200:1/1:3';

test('parseRop6FieldUids parses a real rop6FieldUids string (x,y before drawn/parts, cut last)', () => {
  const entries = parseRop6FieldUids(REAL_UIDS);
  assert.equal(entries.length, 2);
  assert.deepEqual(entries[0], { uid: 0, set: 10, motion: 0, x: -256, y: 0, drawn: 2, parts: 2, cut: 0 });
  assert.deepEqual(entries[1], { uid: 21090, set: 55, motion: 1, x: 100, y: 200, drawn: 1, parts: 1, cut: 3 });
  // Field-order guards: if x,y and drawn/parts (or cut) were swapped in the
  // parser these identities would break.
  assert.equal(entries[0].x, -256);
  assert.equal(entries[0].y, 0);
  assert.equal(entries[0].drawn, 2);
  assert.equal(entries[0].parts, 2);
  assert.equal(entries[0].cut, 0);
  assert.equal(entries[1].x, 100);
  assert.equal(entries[1].drawn, 1);
  assert.equal(entries[1].cut, 3);
});

test('parseRop6Uid0 returns the live uid 0 entry or null', () => {
  assert.deepEqual(
    parseRop6Uid0(REAL_UIDS),
    { uid: 0, set: 10, motion: 0, x: -256, y: 0, drawn: 2, parts: 2, cut: 0 },
  );
  assert.equal(parseRop6Uid0('21090:55:1:100,200:1/1:3'), null);
  assert.equal(parseRop6Uid0(''), null);
});

test('parseRop6FieldUids skips malformed tokens and accepts signed fields', () => {
  const entries = parseRop6FieldUids('bad;;0:10:0:-256,0:2/2:0;1:2;21090:55:1:100,200:1/1:3;');
  assert.equal(entries.length, 2);
  assert.equal(entries[0].uid, 0);
  assert.equal(entries[1].uid, 21090);
  assert.deepEqual(
    parseRop6FieldUids('7:1:-2:-3,-4:0/1:-9'),
    [{ uid: 7, set: 1, motion: -2, x: -3, y: -4, drawn: 0, parts: 1, cut: -9 }],
  );
  // uid is unsigned in the dataset shape, so a negative-uid token is skipped.
  assert.deepEqual(parseRop6FieldUids('-1:0:0:0,0:1/1:0'), []);
  assert.deepEqual(parseRop6FieldUids(''), []);
});

test('parseRop6FieldUids accepts parsed arrays and rejects non-strings', () => {
  assert.deepEqual(
    parseRop6FieldUids([
      { uid: 0, set: 10, motion: 0, x: -256, y: 0, drawn: 2, parts: 2, cut: 0 },
      null,
      { uid: 'x', x: 1, y: 2 },
      { uid: 5, x: 3, y: 4 },
    ]),
    [
      { uid: 0, set: 10, motion: 0, x: -256, y: 0, drawn: 2, parts: 2, cut: 0 },
      { uid: 5, set: 0, motion: 0, x: 3, y: 4, drawn: 0, parts: 0, cut: 0 },
    ],
  );
  assert.deepEqual(
    parseRop6Uid0([{ uid: 0, x: 1, y: 2 }]),
    { uid: 0, set: 0, motion: 0, x: 1, y: 2, drawn: 0, parts: 0, cut: 0 },
  );
  assert.deepEqual(parseRop6FieldUids(null), []);
  assert.deepEqual(parseRop6FieldUids(42), []);
});

// --- parseRop6HudArt -------------------------------------------------------

test('parseRop6HudArt parses drawn/total strings and objects', () => {
  assert.deepEqual(parseRop6HudArt('1/1'), { drawn: 1, total: 1 });
  assert.deepEqual(parseRop6HudArt('0/1'), { drawn: 0, total: 1 });
  assert.deepEqual(parseRop6HudArt('3/17'), { drawn: 3, total: 17 });
  assert.deepEqual(parseRop6HudArt({ drawn: 2, total: 5 }), { drawn: 2, total: 5 });
});

test('parseRop6HudArt rejects empty and malformed values', () => {
  assert.equal(parseRop6HudArt(''), null);
  assert.equal(parseRop6HudArt('1'), null);
  assert.equal(parseRop6HudArt('1/2/3'), null);
  assert.equal(parseRop6HudArt('-1/1'), null);
  assert.equal(parseRop6HudArt(null), null);
  assert.equal(parseRop6HudArt({ drawn: 1 }), null);
});

// --- parseRop6FaStats ------------------------------------------------------

test('parseRop6FaStats parses a real rop6FaStats string', () => {
  assert.deepEqual(
    parseRop6FaStats('field:12:partial:0:blank:0:cover:3:coverPartial:0:hold:0,0:late:0,0'),
    { field: 12, partial: 0, blank: 0, cover: 3, coverPartial: 0 },
  );
  assert.deepEqual(
    parseRop6FaStats('field:1:partial:2:blank:3:cover:4:coverPartial:5'),
    { field: 1, partial: 2, blank: 3, cover: 4, coverPartial: 5 },
  );
});

test('parseRop6FaStats rejects empty/malformed strings and accepts partial objects', () => {
  assert.equal(parseRop6FaStats(''), null);
  assert.equal(parseRop6FaStats('bad'), null);
  assert.equal(parseRop6FaStats('field:12:partial:0'), null);
  assert.equal(parseRop6FaStats(null), null);
  // Parsed objects require partial+blank; the remaining counters default to 0.
  assert.deepEqual(
    parseRop6FaStats({ partial: 2, blank: 1 }),
    { field: 0, partial: 2, blank: 1, cover: 0, coverPartial: 0 },
  );
  assert.equal(parseRop6FaStats({ partial: 2 }), null);
});

// --- parseRop6Banner -------------------------------------------------------

test('parseRop6Banner parses state:alpha strings and objects', () => {
  assert.deepEqual(parseRop6Banner('show:100'), { state: 'show', alpha: 100 });
  assert.deepEqual(parseRop6Banner('hide:50'), { state: 'hide', alpha: 50 });
  assert.deepEqual(parseRop6Banner('fade:12.5'), { state: 'fade', alpha: 12.5 });
  assert.deepEqual(parseRop6Banner({ state: 'show', alpha: 80 }), { state: 'show', alpha: 80 });
});

test('parseRop6Banner rejects empty and malformed values', () => {
  assert.equal(parseRop6Banner(''), null);
  assert.equal(parseRop6Banner('bad'), null);
  assert.equal(parseRop6Banner(null), null);
  assert.equal(parseRop6Banner({ state: '', alpha: 1 }), null);
  assert.equal(parseRop6Banner({ state: 'show' }), null);
});

// --- frameDiffStats --------------------------------------------------------

test('frameDiffStats reports no change for identical buffers', () => {
  const a = solidBuffer(160, 96);
  const b = solidBuffer(160, 96);
  const s = frameDiffStats(a, b, 160, 96);
  assert.equal(s.changedPx, 0);
  assert.equal(s.bbox, null);
  assert.equal(s.pct, 0);
  assert.equal(s.totalPx, 160 * 96);
  assert.equal(frameDiffStats(a, a, 160, 96).changedPx, 0);
});

test('frameDiffStats counts a single filled rectangle exactly', () => {
  const a = solidBuffer(160, 96);
  const b = a.slice();
  paintRect(b, 160, 10, 20, 30, 20, [128, 128, 128]);
  const s = frameDiffStats(a, b, 160, 96);
  assert.equal(s.changedPx, 600);
  assert.equal(s.pct, 3.90625);
  assert.deepEqual(s.bbox, { x: 10, y: 20, w: 30, h: 20 });
  assert.equal(s.totalPx, 15360);
});

test('frameDiffStats ignores differences within pixelTol (and alpha-only diffs)', () => {
  const a = solidBuffer(8, 8);
  const b = a.slice();
  b[0] = 12; // exactly the default tolerance: not counted (needs > tol)
  b[3] = 0; // alpha-only change: ignored
  const s = frameDiffStats(a, b, 8, 8);
  assert.equal(s.changedPx, 0);
  assert.equal(s.bbox, null);
  assert.equal(s.pct, 0);
});

test('frameDiffStats counts a difference just over pixelTol and honours custom tolerances', () => {
  const a = solidBuffer(8, 8);
  const b = a.slice();
  b[0] = 13;
  const s = frameDiffStats(a, b, 8, 8);
  assert.equal(s.changedPx, 1);
  assert.deepEqual(s.bbox, { x: 0, y: 0, w: 1, h: 1 });
  const c = a.slice();
  c[0] = 20;
  assert.equal(frameDiffStats(a, c, 8, 8).changedPx, 1);
  assert.equal(frameDiffStats(a, c, 8, 8, { pixelTol: 25 }).changedPx, 0);
  assert.equal(frameDiffStats(a, c, 8, 8, { pixelTol: 25 }).bbox, null);
});

test('frameDiffStats bbox spans disjoint changed pixels', () => {
  const a = solidBuffer(8, 8);
  const b = a.slice();
  const setPx = (x, y) => { b[(y * 8 + x) * 4] = 200; };
  setPx(2, 3);
  setPx(5, 1);
  const s = frameDiffStats(a, b, 8, 8);
  assert.equal(s.changedPx, 2);
  assert.deepEqual(s.bbox, { x: 2, y: 1, w: 4, h: 3 });
  assert.equal(s.pct, 3.125);
});

test('frameDiffStats reports zero changes for missing or wrong-length buffers', () => {
  const a = solidBuffer(8, 8);
  const results = [
    frameDiffStats(null, a, 8, 8),
    frameDiffStats(a, null, 8, 8),
    frameDiffStats(a, new Uint8ClampedArray(4), 8, 8),
    frameDiffStats(undefined, undefined, 8, 8),
  ];
  for (const s of results) {
    assert.equal(s.changedPx, 0);
    assert.equal(s.bbox, null);
    assert.equal(s.pct, 0);
    assert.equal(s.totalPx, 64);
  }
});

// --- analyzeGuestTickTrace: canaries ---------------------------------------

test('analyzeGuestTickTrace catches a 1-tick A-B-A grey-box strobe (600 px)', () => {
  const strobe = strobeBuffer(10, 20, 30, 20);
  const analysis = analyzeGuestTickTrace([
    baseFrame({ tick: 0 }),
    baseFrame({ tick: 1, rgba: strobe }),
    baseFrame({ tick: 2 }),
  ]);
  assert.equal(analysis.abaFlickers.length, 1);
  const f = analysis.abaFlickers[0];
  assert.equal(f.kind, 'aba');
  assert.equal(f.changedPx, 600);
  assert.equal(f.returnPx, 0);
  assert.deepEqual(f.bbox, { x: 10, y: 20, w: 30, h: 20 });
  assert.equal(f.startTick, 0);
  assert.equal(f.endTick, 2);
  assert.equal(analysis.summary.abaFlickerCount, 1);
  assert.equal(analysis.summary.totalFrames, 3);
  assert.equal(analysis.summary.byPhase['play-field'].abaFlickerCount, 1);
});

test('analyzeGuestTickTrace catches a 2-tick A-B-B-A button strobe', () => {
  const strobe = strobeBuffer(40, 30, 30, 20);
  const analysis = analyzeGuestTickTrace([
    baseFrame({ tick: 0 }),
    baseFrame({ tick: 1, rgba: strobe }),
    baseFrame({ tick: 2, rgba: strobe }),
    baseFrame({ tick: 3 }),
  ]);
  assert.equal(analysis.abaFlickers.length, 1);
  const f = analysis.abaFlickers[0];
  assert.equal(f.kind, 'abba');
  assert.equal(f.changedPx, 600);
  assert.equal(f.returnPx, 0);
  assert.deepEqual(f.bbox, { x: 40, y: 30, w: 30, h: 20 });
  assert.equal(f.startTick, 0);
  assert.equal(f.endTick, 3);
});

test('analyzeGuestTickTrace catches a uid0 !== -cam double-pan mismatch', () => {
  const analysis = analyzeGuestTickTrace([
    // Raw-string form: cam 120,0 but uid0 anchored at -140 (expected -120).
    baseFrame({ tick: 10, cam: '120,0', uids: '0:0:0:-140,0:1/1:0' }),
    // Parsed-object form of the same mismatch.
    baseFrame({ tick: 11, cam: { x: 120, y: 0 }, uids: [uid0Entry(-140, 0)] }),
  ]);
  assert.equal(analysis.camMismatches.length, 2);
  assert.deepEqual(analysis.camMismatches[0].cam, { x: 120, y: 0 });
  assert.equal(analysis.camMismatches[0].uid0.x, -140);
  assert.equal(analysis.camMismatches[0].tick, 10);
  assert.equal(analysis.camMismatches[1].tick, 11);
  assert.equal(analysis.summary.camMismatchCount, 2);
});

test('analyzeGuestTickTrace catches non-monotonic camera oscillation while waits field', () => {
  const analysis = analyzeGuestTickTrace(
    [0, 10, 0].map((cx, i) => baseFrame({
      tick: i,
      cam: { x: cx, y: 0 },
      uids: [uid0Entry(cx === 0 ? 0 : -cx, 0)],
    })),
  );
  assert.equal(analysis.camOscillations.length, 1);
  const o = analysis.camOscillations[0];
  assert.equal(o.tick, 2);
  assert.deepEqual(o.prevCam, { x: 0, y: 0 });
  assert.deepEqual(o.curCam, { x: 10, y: 0 });
  assert.deepEqual(o.nextCam, { x: 0, y: 0 });
  // uid0 tracks -cam throughout, so the oscillation is the only finding.
  assert.equal(analysis.camMismatches.length, 0);
});

test('analyzeGuestTickTrace catches a hudArt drop after complete (no menu open)', () => {
  const analysis = analyzeGuestTickTrace([
    baseFrame({ tick: 0, hudArt: '1/1' }),
    baseFrame({ tick: 1, hudArt: '1/1' }),
    baseFrame({ tick: 2, hudArt: '0/1' }),
  ]);
  assert.equal(analysis.hudDrops.length, 1);
  assert.equal(analysis.hudDrops[0].tick, 2);
  assert.deepEqual(analysis.hudDrops[0].hudArt, { drawn: 0, total: 1 });
});

test('analyzeGuestTickTrace does not drop hudArt that was never complete', () => {
  const analysis = analyzeGuestTickTrace([
    baseFrame({ tick: 0, hudArt: '0/1' }),
    baseFrame({ tick: 1, hudArt: '0/1' }),
  ]);
  assert.equal(analysis.hudDrops.length, 0);
});

test('analyzeGuestTickTrace suppresses hud drops while a menu is open', () => {
  const analysis = analyzeGuestTickTrace([
    baseFrame({ tick: 0, hudArt: '1/1' }),
    baseFrame({ tick: 1, hudArt: '0/1', menuScreen: 'pause' }),
    baseFrame({ tick: 2, hudArt: '0/1', menuScreen: 'pause' }),
  ]);
  assert.equal(analysis.hudDrops.length, 0);
});

test('analyzeGuestTickTrace catches partial/blank counter regressions', () => {
  // partial/blank are cumulative error counters: an INCREASE is the
  // regression, while steady values and wait/resets (decreases) stay silent.
  const analysis = analyzeGuestTickTrace([
    baseFrame({ tick: 0, faStats: faStatsStr(0, 0) }),
    baseFrame({ tick: 1, faStats: faStatsStr(0, 0) }), // 0 -> 0: no flag
    baseFrame({ tick: 2, faStats: faStatsStr(2, 0) }), // partial 0 -> 2: flagged
    baseFrame({ tick: 3, faStats: faStatsStr(2, 1) }), // partial 2 -> 2 steady; blank 0 -> 1: flagged
    baseFrame({ tick: 4, faStats: faStatsStr(0, 1) }), // partial 2 -> 0 reset: no new flag
    baseFrame({ tick: 5, faStats: faStatsStr(0, 0) }), // blank 1 -> 0 reset: no new flag
  ]);
  assert.equal(analysis.faRegressions.length, 2);
  assert.equal(analysis.faRegressions[0].kind, 'partial');
  assert.equal(analysis.faRegressions[0].prev, 0);
  assert.equal(analysis.faRegressions[0].cur, 2);
  assert.equal(analysis.faRegressions[0].tick, 2);
  assert.equal(analysis.faRegressions[1].kind, 'blank');
  assert.equal(analysis.faRegressions[1].prev, 0);
  assert.equal(analysis.faRegressions[1].cur, 1);
  assert.equal(analysis.faRegressions[1].tick, 3);
});

test('analyzeGuestTickTrace catches a partial uid0 draw (drawn < parts, no cover)', () => {
  const analysis = analyzeGuestTickTrace([
    baseFrame({ tick: 0, uids: [uid0Entry(0, 0, 1, 2)] }),
  ]);
  assert.equal(analysis.faRegressions.length, 1);
  assert.equal(analysis.faRegressions[0].kind, 'uid0-partial');
  assert.equal(analysis.faRegressions[0].prev, 2);
  assert.equal(analysis.faRegressions[0].cur, 1);
  assert.equal(analysis.camMismatches.length, 0);
});

/** Three same-phase frames with the geometry shifted by `shift` on the last. */
function resizeTrace(shift) {
  return [
    baseFrame({ tick: 0 }),
    baseFrame({ tick: 1 }),
    baseFrame({ tick: 2, ...shift }),
  ];
}

test('analyzeGuestTickTrace catches a cw change mid-phase', () => {
  const analysis = analyzeGuestTickTrace(resizeTrace({ cw: 1024 }));
  assert.equal(analysis.canvasResizes.length, 1);
  assert.equal(analysis.canvasResizes[0].tick, 2);
  assert.equal(analysis.canvasResizes[0].prev.cw, 1280);
  assert.equal(analysis.canvasResizes[0].cur.cw, 1024);
});

test('analyzeGuestTickTrace catches a ch change mid-phase', () => {
  const analysis = analyzeGuestTickTrace(resizeTrace({ ch: 600 }));
  assert.equal(analysis.canvasResizes.length, 1);
  assert.equal(analysis.canvasResizes[0].tick, 2);
  assert.equal(analysis.canvasResizes[0].prev.ch, 768);
  assert.equal(analysis.canvasResizes[0].cur.ch, 600);
});

test('analyzeGuestTickTrace catches a rect.w shift over 1 px mid-phase', () => {
  const analysis = analyzeGuestTickTrace(
    resizeTrace({ rect: { x: 0, y: 0, w: 1282, h: 768 } }),
  );
  assert.equal(analysis.canvasResizes.length, 1);
  assert.equal(analysis.canvasResizes[0].tick, 2);
  assert.equal(analysis.canvasResizes[0].prev.rect.w, 1280);
  assert.equal(analysis.canvasResizes[0].cur.rect.w, 1282);
});

test('analyzeGuestTickTrace catches a rect.h shift over 1 px mid-phase', () => {
  const analysis = analyzeGuestTickTrace(
    resizeTrace({ rect: { x: 0, y: 0, w: 1280, h: 766 } }),
  );
  assert.equal(analysis.canvasResizes.length, 1);
  assert.equal(analysis.canvasResizes[0].tick, 2);
  assert.equal(analysis.canvasResizes[0].prev.rect.h, 768);
  assert.equal(analysis.canvasResizes[0].cur.rect.h, 766);
});

test('analyzeGuestTickTrace catches a scrollY shift over 1 px mid-phase', () => {
  const analysis = analyzeGuestTickTrace(resizeTrace({ scrollY: 5 }));
  assert.equal(analysis.canvasResizes.length, 1);
  assert.equal(analysis.canvasResizes[0].tick, 2);
  assert.equal(analysis.canvasResizes[0].prev.scrollY, 0);
  assert.equal(analysis.canvasResizes[0].cur.scrollY, 5);
});

test('analyzeGuestTickTrace catches a scrollX shift over 1 px mid-phase', () => {
  const analysis = analyzeGuestTickTrace(resizeTrace({ scrollX: -3 }));
  assert.equal(analysis.canvasResizes.length, 1);
  assert.equal(analysis.canvasResizes[0].tick, 2);
  assert.equal(analysis.canvasResizes[0].prev.scrollX, 0);
  assert.equal(analysis.canvasResizes[0].cur.scrollX, -3);
});

// --- analyzeGuestTickTrace: zero false positives ---------------------------

test('steady frames across 20 ticks produce zero findings', () => {
  const analysis = analyzeGuestTickTrace(frames(20, (i) => baseFrame({ tick: i })));
  assertAllClean(analysis);
  assert.equal(analysis.summary.totalFrames, 20);
  assert.equal(analysis.summary.uniqueTicks, 20);
  assert.deepEqual(analysis.summary.phases, ['play-field']);
  assert.equal(analysis.summary.byPhase['play-field'].frames, 20);
  assert.equal(analysis.summary.byPhase['play-field'].uniqueTicks, 20);
});

test('a monotonic op80 pan (cam.x 0 -> 256, uid0.x === -cam.x) produces zero findings', () => {
  const analysis = analyzeGuestTickTrace(
    frames(9, (i) => {
      const cx = i * 32;
      return baseFrame({
        tick: i,
        cam: { x: cx, y: 0 },
        uids: [uid0Entry(cx === 0 ? 0 : -cx, 0)],
      });
    }),
  );
  assertAllClean(analysis);
});

test('pan-fired steps break the oscillation chain', () => {
  const analysis = analyzeGuestTickTrace([
    baseFrame({ tick: 0, cam: { x: 0, y: 0 }, uids: [uid0Entry(0, 0)] }),
    baseFrame({ tick: 1, fire: 'pan:80', cam: { x: 64, y: 0 }, uids: [uid0Entry(-64, 0)] }),
    baseFrame({ tick: 2, cam: { x: 0, y: 0 }, uids: [uid0Entry(0, 0)] }),
  ]);
  assert.equal(analysis.camOscillations.length, 0);
  assertAllClean(analysis);
});

test('an intentional mainmenu -> episode state transition is not a flicker or resize', () => {
  const strobe = strobeBuffer();
  const analysis = analyzeGuestTickTrace([
    baseFrame({ tick: 0, phase: 'boot', state: 'mainmenu' }),
    baseFrame({ tick: 1, phase: 'boot', state: 'episode', rgba: strobe }),
    baseFrame({ tick: 2, phase: 'boot', state: 'episode', rgba: strobe }),
  ]);
  assert.equal(analysis.abaFlickers.length, 0);
  assert.equal(analysis.canvasResizes.length, 0);
  assertAllClean(analysis);
});

test('a phase boundary (including a resize on its first frame) is not flagged', () => {
  const strobe = strobeBuffer(5, 5, 30, 20);
  const episodeGeo = {
    cw: 1024, ch: 600, rect: { x: 0, y: 0, w: 1024, h: 600 }, scrollX: 0, scrollY: 40,
  };
  const analysis = analyzeGuestTickTrace([
    baseFrame({ tick: 0, phase: 'mainmenu-ph' }),
    baseFrame({ tick: 1, phase: 'mainmenu-ph' }),
    baseFrame({ tick: 2, phase: 'episode-ph', rgba: strobe, ...episodeGeo }),
    baseFrame({ tick: 3, phase: 'episode-ph', rgba: strobe, ...episodeGeo }),
  ]);
  assert.equal(analysis.abaFlickers.length, 0);
  assert.equal(analysis.canvasResizes.length, 0);
  assertAllClean(analysis);
  assert.deepEqual(analysis.summary.phases, ['mainmenu-ph', 'episode-ph']);
});

test('a sub-threshold 4x4 caret blink is not an ABA flicker', () => {
  const caret = strobeBuffer(20, 20, 4, 4);
  const analysis = analyzeGuestTickTrace([
    baseFrame({ tick: 0 }),
    baseFrame({ tick: 1, rgba: caret }),
    baseFrame({ tick: 2 }),
  ]);
  assert.equal(analysis.abaFlickers.length, 0);
  assertAllClean(analysis);
});

test('cover-active frames are excluded from ABA flickers', () => {
  const strobe = strobeBuffer();
  const analysis = analyzeGuestTickTrace([
    baseFrame({ tick: 0 }),
    baseFrame({ tick: 1, rgba: strobe, cover: 'wipe' }),
    baseFrame({ tick: 2 }),
  ]);
  assert.equal(analysis.abaFlickers.length, 0);
  assertAllClean(analysis);
});

test('cover-active frames are excluded from camera mismatches', () => {
  const analysis = analyzeGuestTickTrace([
    baseFrame({
      tick: 0, cover: 'wipe', cam: { x: 120, y: 0 }, uids: [uid0Entry(-140, 0)],
    }),
  ]);
  assert.equal(analysis.camMismatches.length, 0);
  assertAllClean(analysis);
});

test('rect/scroll shifts of exactly 1 px stay within tolerance', () => {
  const analysis = analyzeGuestTickTrace([
    baseFrame({ tick: 0 }),
    baseFrame({ tick: 1, rect: { x: 0, y: 0, w: 1281, h: 767 } }),
    baseFrame({
      tick: 2, rect: { x: 0, y: 0, w: 1281, h: 767 }, scrollX: 1, scrollY: -1,
    }),
  ]);
  assert.equal(analysis.canvasResizes.length, 0);
});

test('camTolerance absorbs an off-by-one uid0 anchor', () => {
  const trace = [
    baseFrame({ tick: 0, cam: { x: 10, y: 0 }, uids: [uid0Entry(-11, 0)] }),
  ];
  assert.equal(analyzeGuestTickTrace(trace).camMismatches.length, 1);
  assert.equal(analyzeGuestTickTrace(trace, { camTolerance: 1 }).camMismatches.length, 0);
});

test('analyzeGuestTickTrace handles an empty trace', () => {
  const analysis = analyzeGuestTickTrace([]);
  assertAllClean(analysis);
  assert.equal(analysis.summary.totalFrames, 0);
  assert.equal(analysis.summary.uniqueTicks, 0);
  assert.deepEqual(analysis.summary.phases, []);
  assertAllClean(analyzeGuestTickTrace(null));
});

// --- formatContinuitySummary -----------------------------------------------

test('formatContinuitySummary summarises a clean analysis', () => {
  const analysis = analyzeGuestTickTrace([
    baseFrame({ tick: 0 }),
    baseFrame({ tick: 1 }),
  ]);
  const s = formatContinuitySummary(analysis);
  assert.equal(typeof s, 'string');
  assert.ok(s.length > 0);
  assert.match(s, /^continuity frames=2 ticks=2 phases=play-field/);
  assert.match(s, /aba=0 camMismatch=0 camOsc=0 hudDrop=0 faRegression=0 resize=0/);
});

test('formatContinuitySummary summarises a failing analysis', () => {
  const strobe = strobeBuffer();
  const analysis = analyzeGuestTickTrace([
    baseFrame({ tick: 0 }),
    baseFrame({ tick: 1, rgba: strobe }),
    baseFrame({ tick: 2 }),
  ]);
  const s = formatContinuitySummary(analysis);
  assert.equal(typeof s, 'string');
  assert.ok(s.length > 0);
  assert.match(s, /aba=1/);
  assert.match(s, /aba\[aba\]/);
  assert.match(s, /changed=600 return=0/);
});

test('formatContinuitySummary handles missing analysis data', () => {
  assert.equal(formatContinuitySummary(null), 'continuity: no analysis');
  assert.ok(formatContinuitySummary({}).length > 0);
  assert.match(formatContinuitySummary({}), /^continuity frames=-/);
});
