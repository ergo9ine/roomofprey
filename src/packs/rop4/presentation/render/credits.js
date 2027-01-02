// @ts-check
/* GAME-PACK 4 (RoP4) STAFF ROLL (credits, op43) — the live roll, not a sibling port.
 *
 * Native ground (all `libroomofprey4.arm32`; pinned by
 * `tests/rop4-credits-source.test.js` + `.analysis/rop4/spec-content/credits-source.md`):
 * - LoadStaff 0x83630: `mov r0,#4 0x83654` + `bl UM_LoadMultiTextChunk 0x83658`
 *   (-> SDKUtils::loadStringsChunk 0x77ee4), then `mov r0,#0xeb 0x83660` +
 *   `bl SDKUtils::getString 0x83664` (string id 235). `+0x77c := 1 0x83650`
 *   (staffBusy hold), `+0x780 := 3 0x83670`, `+0x781 := 3`, `+0x782 := 0xf`.
 * - Text source: VFS record `t_ko` (idx 2205, hash 0x7c9e4dd2), multi-text
 *   chunk 4, string 235 — file bytes 9984..12150 (block@9980, table
 *   `0000/0876`), 2166 B / 1083 chars, `$Staff&;...Official Fansite;;;;;`,
 *   193 `;`-rows. Header/index record `df1595_0` (idx 661). `t_en` string 235
 *   is EMPTY (English-locale roll draws empty but still parks/completes).
 * - DrawStaff 0x81e2c: `scrollY(+0x77e) -= step(+0x780)` per frame; step 3
 *   normal / 15 fast (KeyStaff 0x7e720 copies `+0x782 -> +0x780`, Draw demotes
 *   to `+0x781` whenever current != max, so fast persists only while the key
 *   is HELD — a tap is at most one 15px frame; same held-vs-tap shape as the
 *   pack-4 dialogue skip). Counter `+0x786`: +1 on the NORMAL path
 *   (`0x81ed8-81ee0`), `idiv(max, base)` = +5 on the FAST path (`beq 0x81ec0
 *   -> 0x8206c`: step := base, `bl __aeabi_idiv 0x82084`, `add 0x8208c`,
 *   `strh 0x82090`; replayed under Unicorn by tools/rop-audit/rop4-credits-cpu.py).
 * - Threshold `+0x784 = sdiv(16*L + M8 - 5, 3)` (`mov r0,#0xb 0x836d8`,
 *   `mla (11*L + M8) 0x836dc`, `5*(L-1) 0x836e4-836e8`, `bl __divsi3
 *   0x836f4`): L = `EFont::GetLineCount 0x7c464` (wrap width `[metrics+6]`),
 *   M8 = `[metrics+8]` u16 read live (`ldrsh 0x836d0`). Scroll start
 *   `+0x77e := [metrics+8] 0x83690-8369c`.
 * - Completion (`cmp/bge 0x82044-82050`, counter >= threshold) tail-calls
 *   FreeStaff 0x7ff90 (`b 0x82068`): clears `+0x77c` (TickMovie-43 0x870b0
 *   release) and unloads chunk 4 (`mov r0,#4 0x7ffb8` +
 *   `b UM_FreeMultiTextChunk 0x7ffc8`).
 * - Skip: MovieSkip slot 43 0x86824 -> 0x86968 (`mov r0,#1; pop {r4,pc}`) is an
 *   INSTANT RELEASE — stores nothing, advances nothing, clears nothing — but it is
 *   UNREACHABLE while the roll runs: it needs the skip latch `[+0x7c5]`, whose only
 *   setter is KeyReleased's arm `0x86338`, and `KeyReleased 0x861f0` diverts to
 *   `KeyStaff 0x7e720` at `bne 0x862ac` whenever staffBusy `[+0x77c]` != 0 (op43's
 *   `StopSkip 0x7e72c` also clears the latch at the case start). So a key release,
 *   the skip button (synth 0x40000 0x8669c) or a tap is ONLY a one-frame fast step.
 * - Bands: 4-pass IMMEDIATE loop `r4 = 0xa5,0x7d,0x55,0x2d` over
 *   `DrawFillRectAlphaRGB 0x9dc1c` (3 call sites); band = `[metrics+8] / 15`
 *   (`smull 0x88888889 0x81e70`). Pass k draws a black top rect
 *   (m2, k*band, m6, band) at alpha r4 and a black bottom rect
 *   (m2, m8 - 4*band + k*band, m6, band) at alpha 0xff - r4 (`0x81f64-0x82030`;
 *   mapped and replayed under Unicorn: `rop4CreditsBandRects`).
 *
 * Classification: loop/band constants IMMEDIATE; step/counter/scroll/threshold
 * CONSTANT-RAM cells (armed from immediates at Load); `[metrics+2/4/6/8]`
 * (GOT struct +808/+0x98, shared with Map draw paths) DEVICE-DERIVED —
 * read live every Load/Draw, never baked (`nativeInitDisplay 0xdbf34` rule,
 * same as pack-4 select/dialogue/effect).
 *
 * Pure: no DOM, no I/O, no VM import. The host supplies the t_ko record bytes
 * (read through the existing text-bank path: `decodeTextBank` in font.js)
 * and the four live metrics halfwords per Load/Draw.
 */

import { decodeTextBank } from './font.js';
import { ROP4_MARKUP_COLOR_INDEX, ROP4_MARKUP_PALETTE } from './markup.js';
import { wrapRoP4TextToWidth } from './dialogue.js';
import { getLineCount } from '../../domain/efont-metrics.js';
import { drawSDKString } from './e-font.js';
import { paintOps565 } from './mx-text.js';
import { fillRectAlpha4 } from './prim565.js';

/* The roll's text source (LoadStaff 0x83630 immediates + VFS record pins). */
export const ROP4_CREDITS_SOURCE = Object.freeze({
  record: 't_ko',
  recordIndex: 2205,
  recordHash: 0x7c9e4dd2,
  recordSize: 22578,
  headerRecord: 'df1595_0',
  headerIndex: 661,
  chunk: 4,
  stringId: 235,
  byteStart: 9984,
  byteEnd: 12150,
  byteLength: 2166,
  charLength: 1083,
  rowCount: 193,
  head: '$Staff&',
  tail: 'Official Fansite;;;;;',
});

/* Native entry points on the credits path. */
export const ROP4_CREDITS_ADDRS = Object.freeze({
  op: 43,
  load: 0x83630,
  draw: 0x81e2c,
  key: 0x7e720,
  free: 0x7ff90,
  tickmovie: 0x870b0,
});

/* Scroll steps (LoadStaff 0x83670-80 arms; KeyStaff 0x7e720 fast). */
export const ROP4_CREDITS_STEPS = Object.freeze({
  normal: 3, // +0x780 := 3, +0x781 := 3 (base)
  max: 15, // +0x782 := 0xf (KeyStaff copies this while HELD)
});

/* Skip key bit (skip-button synth 0x8669c; KeyStaff fast while HELD). */
export const ROP4_CREDITS_SKIP_KEY = 0x40000;

/* Roll line stride: 16 px = HEIGHT_HAN 11 + 5, from the threshold immediates
 *  (`mla (11*L + M8)` + `5*(L-1)`: 11L + 5(L-1) = 16L - 5). Role by address
 *  only (threshold formula 0x836d8-836f4). */
export const ROP4_CREDITS_LINE_STRIDE = 16;

/* Band loop shape (Draw 0x81f68/0x82014/0x82028-82030; /15 magic 0x820a0) and its mapped rects. */
export const ROP4_CREDITS_BANDS = Object.freeze({
  passes: 4,
  seeds: Object.freeze([0xa5, 0x7d, 0x55, 0x2d]),
  step: 0x28,
  exit: 5,
  fill: 0x9dc1c,
  rects: 'band = [metrics+8]/15; pass k: top (m2, k*band, m6, band) alpha seed, bottom (m2, m8-4*band+k*band, m6, band) alpha 0xff-seed, black (@0x81f64-@0x82030)',
});

/*
 * The eight band rects of one DrawStaff frame in draw order (top0, bottom0, top1, bottom1, ...): `{ x, y, w, h,
 * alpha }`, colour black (`UM_changeHexColorAlpha(alpha, 0) 0xd2920`). `band` = the `/15` quotient of
 * `[metrics+8]` (magic `0x88888889 0x820a0`); y arithmetic is the 16-bit wrap of `0x81f84-0x82030`.
 */
/**
 * @param {any} metrics
 */
export function rop4CreditsBandRects(metrics) {
  const { m2, m6, m8 } = requireRoP4CreditsMetrics(metrics);
  const band = Math.trunc(s16(m8) / 15) & 0xffff;
  const out = [];
  let acc = 0;
  for (const seed of ROP4_CREDITS_BANDS.seeds) {
    out.push({ x: s16(m2), y: s16(acc), w: s16(m6), h: s16(band), alpha: seed });
    out.push({ x: s16(m2), y: s16(s16(m8) - 4 * s16(band) + s16(acc)), w: s16(m6), h: s16(band), alpha: 0xff - seed });
    acc = (acc + band) & 0xffff;
  }
  return out;
}

const s16 = /** @param {any} v */ (v) => ((v & 0xffff) << 16) >> 16;

/**
 * @param {any} msg
 */
function fail(msg) {
  throw new Error(`rop4 credits: ${msg}`);
}

/* ARM sdiv/__divsi3 truncation (positive here; trunc == floor). */
/**
 * @param {any} lineCount
 * @param {any} m8
 */
export function rop4CreditsThreshold(lineCount, m8) {
  if (!Number.isInteger(lineCount) || lineCount < 1) fail(`bad line count ${lineCount}`);
  if (!Number.isInteger(m8) || m8 < 0 || m8 > 0xffff) fail(`bad live M8 ${m8} (read [metrics+8] live — never bake)`);
  return Math.trunc((16 * lineCount + m8 - 5) / 3);
}

/*
 * Resolve the roll from the served t_ko record bytes through the existing
 * text-bank path (`decodeTextBank`, font.js). Returns frozen
 * `{ text, rows }`: the exact string-235 bytes decoded (never embedded as a
 * source literal) split on `;` into 193 rows. `&`/`$`/`{`/`}`/`|` markup rides
 * inline in the rows with the dialogue path's color semantics (see
 * `rowColorRuns`); wrap/newline behavior matches the `;` line counter.
 */
/**
 * @param {any} recordBytes
 * @param {any} name
 */
export function resolveRoP4CreditsRoll(recordBytes, { name = ROP4_CREDITS_SOURCE.record, encoding = 'utf16be' } = {}) {
  if (!(recordBytes instanceof Uint8Array)) fail('recordBytes must be the served t_ko record bytes (Uint8Array)');
  const d = decodeTextBank(recordBytes, { name, encoding });
  return rop4CreditsRollFromText(d.strings[ROP4_CREDITS_SOURCE.stringId], { name });
}

/* The same validation over an already-decoded string 235 (the host reads `public/assets4/data/t_ko.json`,
 *  whose `strings[235]` is that decode — `roomofprey4-textbank-asset-v1`). */
/**
 * @param {any} text
 * @param {any} name
 */
export function rop4CreditsRollFromText(text, { name = ROP4_CREDITS_SOURCE.record } = {}) {
  const s = ROP4_CREDITS_SOURCE;
  if (typeof text !== 'string' || text.length === 0) {
    fail(`string ${s.stringId} missing/empty in ${name} (t_en string 235 is EMPTY by design — the roll needs t_ko)`);
  }
  if (text.length !== s.charLength) fail(`string 235 length ${text.length} != ${s.charLength}`);
  if (!text.startsWith(s.head)) fail('string 235 head is not $Staff&');
  if (!text.endsWith(s.tail)) fail(`string 235 tail is not ${s.tail}`);
  const rows = Object.freeze(text.split(';'));
  if (rows.length !== s.rowCount) fail(`string 235 splits into ${rows.length} ;-rows, want ${s.rowCount}`);
  return Object.freeze({ text, rows });
}

/* Visible glyphs of one row: strip the zero-advance color events
 *  (`&`/`|`/`$`/`{`/`}` per GetColorByColorChar 0x7bd34) and whitespace.
 *  A `;;;;` blank stays blank; a name row stays non-blank. */
/**
 * @param {any} row
 */
export function rop4CreditsVisibleText(row) {
  if (typeof row !== 'string') fail('row must be a string');
  let out = '';
  for (const ch of row) {
    if (ch in ROP4_MARKUP_COLOR_INDEX) continue;
    if (ch === ' ' || ch === '\t') continue;
    out += ch;
  }
  return out;
}

/* Paint score of a row list: count of rows with visible glyphs.
 *  A blank canvas (e.g. the t_en empty roll) scores 0. */
/**
 * @param {any} rows
 */
export function scoreRoP4CreditsRows(rows) {
  if (!Array.isArray(rows)) fail('rows must be an array');
  let n = 0;
  for (const row of rows) {
    if (rop4CreditsVisibleText(row).length > 0) n += 1;
  }
  return n;
}

/* Per-row color runs with the dialogue path's palette semantics
 *  (GetColorByColorChar 0x7bd34 indices + fileoff 0xe6ae8 palette). */
/**
 * @param {any} row
 */
export function rowColorRuns(row) {
  if (typeof row !== 'string') fail('row must be a string');
  const /** @type {any[]} */ runs = [];
  let /** @type {any} */ color = null;
  let text = '';
  const flush = () => {
    if (text.length > 0) {
      runs.push(Object.freeze({ text, color }));
      text = '';
    }
  };
  for (const ch of row) {
    if (ch in ROP4_MARKUP_COLOR_INDEX) {
      flush();
      color = ROP4_MARKUP_COLOR_INDEX[ch];
      continue;
    }
    text += ch;
  }
  flush();
  return Object.freeze(runs);
}

/*
 * Require the four live metrics halfwords (GOT struct +808/+0x98, read live
 * from RAM every Load/Draw — DEVICE-DERIVED per nativeInitDisplay 0xdbf34,
 * never baked):
 * - m8: y0 (scroll start 0x83690 strh +0x77e) + threshold term (0x836d0).
 * - m6: GetLineCount wrap width (0x836b8) -> L.
 * - m2/m4: Draw centering terms (carried into the draw plan, never baked).
 */
/**
 * @param {any} metrics
 */
export function requireRoP4CreditsMetrics(metrics) {
  if (!metrics || typeof metrics !== 'object') {
    fail('metrics {m2,m4,m6,m8} required (read [metrics+2/4/6/8] live per Load/Draw — never bake)');
  }
  const { m2, m4, m6, m8 } = metrics;
  for (const [k, v] of [['m2', m2], ['m4', m4], ['m6', m6], ['m8', m8]]) {
    if (!Number.isInteger(v) || v < 0 || v > 0xffff) {
      fail(`bad live ${k}=${String(v)} (u16 halfword read live — never bake)`);
    }
  }
  return Object.freeze({ m2, m4, m6, m8 });
}

/*
 * Native-shaped wrapped line count L (EFont::GetLineCount 0x7c464 at wrap
 * width [metrics+6]): each `;`-row wraps greedily at the live width via the
 * port's wrap (wrapRoP4TextToWidth). With no wrapping L == rows.length (193).
 */
/**
 * @param {any} rows
 * @param {any} wrapWidthPx
 */
export function rop4CreditsLineCount(rows, wrapWidthPx) {
  if (!Array.isArray(rows) || rows.length < 1) fail('rows must be the resolved ;-rows');
  let L = 0;
  for (const row of rows) {
    L += wrapRoP4TextToWidth(row, wrapWidthPx, 'credits').length;
  }
  return L;
}

/*
 * LoadStaff 0x83630 equivalent: arm the CONSTANT-RAM cells from immediates
 * (step/base/max 3/3/15, staffBusy := 1, chunk 4) and the geometry from LIVE
 * metrics (scrollY := m8, L via m6, threshold = sdiv(16L+M8-5,3)).
 */
/**
 * @param {any} roll
 */
export function createRoP4CreditsState({ roll, metrics, lineCount = null } = {}) {
  if (!roll || !Array.isArray(roll.rows) || typeof roll.text !== 'string') {
    fail('roll must be resolveRoP4CreditsRoll() output { text, rows }');
  }
  const m = requireRoP4CreditsMetrics(metrics);
  // `lineCount`: the host's REAL `EFont::GetLineCount 0x7c464` result (efont.js getLineCount over the CP949
  // bytes at the live wrap width `[metrics+6]`); without it the row-wrap estimate below stands in.
  const L = Number.isInteger(lineCount) ? lineCount : rop4CreditsLineCount(roll.rows, m.m6);
  const t = ROP4_CREDITS_STEPS;
  return {
    busy: 1, // +0x77c := 1 (TickMovie-43 0x870b0 hold)
    chunk: ROP4_CREDITS_SOURCE.chunk, // chunk 4 loaded
    text: roll.text,
    rows: roll.rows,
    lineCount: L,
    scrollY: s16(m.m8), // +0x77e := [metrics+8]
    step: t.normal, // +0x780 := 3
    baseStep: t.normal, // +0x781 := 3
    maxStep: t.max, // +0x782 := 0xf
    counter: 0, // +0x786 init 0
    threshold: rop4CreditsThreshold(L, m.m8), // +0x784
    frame: 0,
    metrics: m,
    done: false,
  };
}

/*
 * DrawStaff 0x81e2c bookkeeping half per frame: `scrollY -= step`, then
 * `counter += 1` (normal) / `+= max/base` (fast). `held` = a key release this frame: KeyStaff
 * 0x7e720 re-fires (`step := maxStep`); otherwise Draw demotes
 * (`step := baseStep`), so a tap yields at most ONE 15px frame and fast
 * persists only while held (dialogue 0x83e40 shape). Completion
 * (counter >= threshold 0x82044-82050) tails to the FreeStaff equivalent:
 * done + busy := 0 (the TickMovie-43 release word) + 'free' event.
 */
/**
 * @param {any} prev
 * @param {any} held
 */
export function stepRoP4Credits(prev, { held = false } = {}) {
  if (!prev || typeof prev !== 'object') fail('not a rop4 credits state');
  if (prev.done) return { state: prev, events: [] };
  const state = { ...prev };
  const events = [];
  state.step = held === true ? state.maxStep : state.baseStep;
  state.scrollY = s16(state.scrollY - state.step);
  // The NORMAL path adds 1 (`0x81ed8-0x81ee0`); the FAST path (`step == max`, `beq 0x81ec0 -> 0x8206c`)
  // demotes the step and adds `idiv(max, base)` = 5 (`bl __aeabi_idiv 0x82084`, `add 0x8208c`, `strh
  // 0x82090`): the counter measures scroll distance in base steps, so a 15 px frame is 5 counts.
  state.counter += held === true ? Math.trunc(state.maxStep / state.baseStep) : 1;
  state.frame += 1;
  if (state.counter >= state.threshold) {
    state.done = true;
    state.busy = 0; // FreeStaff 0x7ff90 clears +0x77c (TickMovie-43 release)
    events.push('free');
  }
  return { state, events };
}

/*
 * MovieSkip slot 43 0x86968 INSTANT RELEASE (`mov r0,#1; pop {r4,pc}`):
 * stores nothing, advances nothing, clears nothing — staffBusy STAYS 1
 * (host completion models FreeStaff). Done with a 'release' event (vs the
 * Draw-side 'free'), modelling the native return-1 release the VM tick
 * honors by clearing the wait and pumping the same chunk.
 */
/**
 * @param {any} prev
 */
export function releaseRoP4Credits(prev) {
  if (!prev || typeof prev !== 'object') fail('not a rop4 credits state');
  if (prev.done) return { state: prev, events: [], released: false };
  const state = { ...prev, done: true };
  return { state, events: ['release'], released: true };
}

/*
 * Ordered ops for the frame the state renders — DrawStaff order: black fill
 * -> roll text at s16(scrollY) with live centering terms -> 4 band passes.
 * Band rects are the mapped `rop4CreditsBandRects` (Unicorn-replayed).
 */
/**
 * @param {any} state
 */
export function describeRoP4CreditsDraw(state) {
  if (!state || typeof state !== 'object' || !Number.isInteger(state.scrollY)) {
    fail('not a rop4 credits state');
  }
  if (!Array.isArray(state.rows)) fail('credits state carries no resolved rows');
  const b = ROP4_CREDITS_BANDS;
  const /** @type {any[]} */ draws = [{ kind: 'fill', x: 0, y: 0, w: 400, h: 240, color: '#000000' }];
  draws.push({
    kind: 'roll-text',
    y: s16(state.scrollY),
    rows: state.rows,
    runs: state.rows.map(rowColorRuns),
    palette: [...ROP4_MARKUP_PALETTE],
    lineStride: ROP4_CREDITS_LINE_STRIDE,
    centerM2: state.metrics.m2,
    centerM4: state.metrics.m4,
    align: 'center',
  });
  const rects = rop4CreditsBandRects(state.metrics);
  b.seeds.forEach(/** @param {any} seed @param {any} k */ (seed, k) => {
    draws.push({
      kind: 'band', seed, rect: b.rects, fill: b.fill, rects: [rects[2 * k], rects[2 * k + 1]],
    });
  });
  return {
    kind: 'rop4-native-credits',
    frame: state.frame,
    scrollY: s16(state.scrollY),
    counter: state.counter,
    threshold: state.threshold,
    lineCount: state.lineCount,
    step: state.step,
    busy: state.busy,
    done: !!state.done,
    draws,
  };
}

/* Fail closed: validate the plan before any canvas write. */
/**
 * @param {any} plan
 */
export function validateRoP4CreditsPlan(plan) {
  if (!plan || plan.kind !== 'rop4-native-credits' || !Array.isArray(plan.draws)) {
    fail('not a rop4 credits plan');
  }
  const problems = [];
  let sawText = false;
  let bands = 0;
  for (const d of plan.draws) {
    if (d.kind === 'roll-text') {
      sawText = true;
      if (!Array.isArray(d.rows) || d.rows.length < 1) problems.push('roll text must carry the resolved ;-rows');
      if (d.lineStride !== ROP4_CREDITS_LINE_STRIDE) problems.push(`roll stride ${d.lineStride} != ${ROP4_CREDITS_LINE_STRIDE}`);
    } else if (d.kind === 'band') {
      bands += 1;
    } else if (d.kind !== 'fill') {
      problems.push(`unknown op ${d.kind}`);
    }
  }
  if (!sawText) problems.push('credits plan needs its roll-text op');
  if (bands !== ROP4_CREDITS_BANDS.passes) {
    problems.push(`credits plan needs ${ROP4_CREDITS_BANDS.passes} band passes, got ${bands}`);
  }
  if (problems.length > 0) fail(`credits plan invalid: ${problems.join('; ')}`);
  return true;
}

/*
 * Paint a frozen plan with the legacy host-font painter (validation precedes every canvas write; the
 * pack-4 host paints with `paintRoP4CreditsFrame565` instead). Band passes are not painted here.
 * Returns the audit `{ rows, nonBlank, bandsLabelled }`:
 * nonBlank counts painted rows with visible glyphs, so a blank canvas
 * (e.g. the t_en empty roll) scores 0.
 */
/**
 * @param {any} ctx
 * @param {any} d
 */
function paintCreditsPlanFill(ctx, d) {
  ctx.globalAlpha = 1;
  ctx.fillStyle = d.color;
  ctx.fillRect(d.x, d.y, d.w, d.h);
}

/**
 * @param {any} d
 * @param {any} run
 */
function creditsRunFillStyle(d, run) {
  return run.color === null || run.color === undefined ? '#ffffff' : d.palette[run.color];
}

/**
 * @param {any} ctx
 * @param {any} d
 * @param {any} li
 * @param {any} audit
 */
function paintCreditsPlanRow(ctx, d, li, audit) {
  if (rop4CreditsVisibleText(d.rows[li]).length === 0) return;
  const y = d.y + li * d.lineStride;
  for (const run of d.runs[li]) {
    if (run.text.length === 0) continue;
    ctx.fillStyle = creditsRunFillStyle(d, run);
    ctx.fillText(run.text, 0, y);
  }
  audit.rows += 1;
  audit.nonBlank += 1;
}

/**
 * @param {any} ctx
 * @param {any} d
 * @param {any} audit
 */
function paintCreditsPlanRollText(ctx, d, audit) {
  // Glyph x-advance is host-owned (EFont metrics 0x7c6d8 path): every run
  // paints at the live origin; runs exist to prove the color-event
  // segmentation, not to lay out pixels here.
  for (let li = 0; li < d.rows.length; li += 1) paintCreditsPlanRow(ctx, d, li, audit);
}

/**
 * @param {any} ctx
 * @param {any} d
 * @param {any} audit
 */
function paintCreditsPlanDraw(ctx, d, audit) {
  if (d.kind === 'fill') paintCreditsPlanFill(ctx, d);
  else if (d.kind === 'roll-text') paintCreditsPlanRollText(ctx, d, audit);
  else if (d.kind === 'band') audit.bandsLabelled += 1; // labelled fallback: counted, never painted
}

/**
 * @param {any} ctx
 * @param {any} plan
 */
export function paintRoP4CreditsPlan(ctx, plan) {
  validateRoP4CreditsPlan(plan);
  if (!ctx || typeof ctx.fillRect !== 'function' || typeof ctx.fillText !== 'function') {
    fail('ctx must carry fillRect/fillText (host canvas or recording fake)');
  }
  const audit = {
    kind: plan.kind, frame: plan.frame, scrollY: plan.scrollY, rows: 0, nonBlank: 0, bandsLabelled: 0,
  };
  if (typeof ctx.save === 'function') ctx.save();
  for (const d of plan.draws) paintCreditsPlanDraw(ctx, d, audit);
  if (typeof ctx.restore === 'function') ctx.restore();
  return audit;
}

/* ------------------------------------------------------------------------------------------------------
 * The native DrawStaff frame on an RGB565 surface (the host path). Everything below is the transcription of
 * `EventMgr::LoadStaff 0x83630` / `DrawStaff 0x81e2c` and is replayed against the guest's own code under
 * Unicorn (tools/rop-audit/rop4-credits-cpu.py -> tests/fixtures/rop4-parity-saves/credits-vectors.json).
 * ---------------------------------------------------------------------------------------------------- */

/* `EFont::GetLineCount(SDKString*, end, width) 0x7c464` over the roll's CP949 bytes (`LoadStaff 0x836c0`,
 *  width = `[metrics+6]` as a signed halfword). The host's real L feeds `createRoP4CreditsState({ lineCount })`. */
/**
 * @param {any} bytes
 * @param {any} wrapWidth
 */
export function rop4CreditsNativeLineCount(bytes, wrapWidth) {
  return getLineCount(bytes, bytes.length, s16(wrapWidth));
}

/*
 * The roll text laid out ONCE at scrollY 0 (`EFont::DrawSDKString(x = [m2] + ([m6] >> 1), y, width = [m6],
 * str, 0, 0, len, mode 1 (centre), 0x00ffffff, -1, 0, 0, 0) 0x81f5c`): every frame only shifts `y`
 * (the layout adds to its start y, `0x7ce2c`/`0x7d058`). `b3 == 0`: the pause / look / speed controls are off.
 */
/**
 * @param {any} bytes
 * @param {any} metrics
 */
export function rop4CreditsLayout(bytes, metrics) {
  const m = requireRoP4CreditsMetrics(metrics);
  const d = drawSDKString(bytes, {
    x: s16(m.m2) + (s16(m.m6) >> 1), y: 0, width: s16(m.m6), start: 0, end: bytes.length, mode: 1,
    fcolor: 0xffffff, bcolor: -1, sb: 0, fp: 0, b3: 0, mx: { mode: 0, fore: 0xffffff, bold: 0 },
  });
  return Object.freeze({ ops: d.ops, bytes });
}

/*
 * One DrawStaff frame: the black frame fill (`DrawFillRectAlphaRGB(m2, m4, m6, m8, 0xff000000) 0x81e98`),
 * the roll text at the CURRENT scrollY, then the eight band rects (`0x81f84-0x82030`). `fb` is a
 * `createSurface4()` surface; `font` the baked MX font (mxtext.js createMxFont).
 */
/**
 * @param {any} fb
 * @param {any} state
 * @param {any} font
 */
export function paintRoP4CreditsFrame565(fb, state, { font, layout }) {
  const m = state.metrics;
  fillRectAlpha4(fb, s16(m.m2), s16(m.m4), s16(m.m6), s16(m.m8), 0xff000000);
  const y0 = s16(state.scrollY);
  const visible = [];
  for (const op of layout.ops) {
    const y = op.y + y0;
    if (y > -24 && y < fb.h + 12) visible.push({ ...op, y });
  }
  const glyphs = paintOps565(fb.px, fb.w, fb.h, font, layout.bytes, visible);
  for (const r of rop4CreditsBandRects(m)) fillRectAlpha4(fb, r.x, r.y, r.w, r.h, ((r.alpha & 0xff) << 24) >>> 0);
  return { glyphs, ops: visible.length };
}
