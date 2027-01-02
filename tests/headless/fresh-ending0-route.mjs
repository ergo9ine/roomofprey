/** Fresh native ending0 timeout after the real first-chapter gas timer (SCENARIOS owner, tracked).
 *
 * Second half of the `fresh-ending0-timeout-native` browser case. The wrapper
 * in cases.mjs runs the existing unchanged `firstChapterMinigame0` prefix in
 * the SAME page/context first (passed in as `prefixRun`, never reimplemented
 * here), then calls `runFreshEnding0Timeout` with that prefix result. This
 * module owns ONLY the post-prefix timeout wait and terminal drain:
 *
 * - fresh profile gate (read-only): ending0 bit0 absent before any new game,
 * - unchanged first-chapter prefix to actual M19 idle with the running
 *   original 10-minute gas timer (M17 F14 opcode22[10]@byte161),
 * - NATURAL real-elapsed wait on map19 with 1s bounded observation
 *   intervals (never a single opaque sleep, never a pause/menu/hidden-tab
 *   workaround) until the host's real expiry path sets E110 and dispatches
 *   trigger255 / C11; every sample stays on map19, falling countdown
 *   samples and wall-clock consistency against the initially observed
 *   remaining time are required, and the transition snapshot must already
 *   show E110 set with CURRENT function F29,
 * - drain of the legitimate M19 C11/F29 dialogue/effects to the typed
 *   gameover-0 boundary with the ending0-specific noter, requiring the exact
 *   visible `엔딩0 [타임 오버]` sighting, then native automatic GO0 proof:
 *   actually visible native canvas + hidden generic panel/zero manual
 *   offers with the exact current painted GO0 receipt bound to the
 *   same-observation live identity (M19/GO0), then observation-only wait
 *   for the automatic retry-destination resolution to M16 (no manual
 *   key/click to finish). Terminal snapshot/receipt is preserved before
 *   it naturally disappears; destination, stopped gas, profile bit0 and a
 *   bounded stable-destination/no-second-GO observation are recorded
 *   separately.
 *
 * Original source binding (pure static decode by hand from the tracked
 * assets, same provenance convention as routes-data.mjs; no .analysis
 * runtime import):
 * - catalog group1 row0 `타임 오버` (public/assets/catalogs.json),
 * - M19 C11 hex `1d`: unconditional F29 reference at byte0,
 * - M19 F29 hex `2f010a25ff3b25ff3c0e0a3600263d1200`: opcode54[0]@byte11,
 *   opcode38[61]@byte13 (original string61), opcode18[0]@byte15 (GO0),
 * - M19 string61 `}엔딩0 [타임 오버]&`: visible `엔딩0 [타임 오버]`,
 * - M17 F14 opcode22[10]@byte161: the real 10-minute global gas timer.
 * M17 C11/F25 and M20 C11/F27 also end0 but are never accepted here: the
 * terminal must be on map19. M21 C11 is the DIFFERENT ending8 path
 * (E127->M110 F0->E128->M21 F0) and is rejected by the same map gate.
 *
 * Rules honored here: node assert + Playwright page API only; every gameplay
 * step is browser-live via real elapsed time and real visible controls;
 * ?inspect=1 snapshots and the drawn countdown strip digits (read from the
 * native canvas, decoded against the i/_IMG_TN strip) are observation
 * only; no
 * fireTimerExpiry/dispatchEvent/VM/engine calls, no storage/state/flag
 * writes, no frozen/advanced clock, no page.clock/Date override, no route
 * mocks, no scripted post-load rescue. If the timer UI hides or stalls, this
 * case fails truthfully for a separate product owner instead of faking
 * expiry.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  TIMER_CLIP_X,
  TIMER_COLON_SRCX,
  TIMER_DIGIT_H,
  TIMER_DIGIT_W,
  TIMER_DOT_SRCX,
  TIMER_STRIP_DIMS,
  TIMER_Y,
} from '../../src/platform/classic/native-hud.js';
import {
  checkpointShot,
  eventBit,
  gotoInspect,
  inventoryTypes,
  needSnapshot,
  snapshotIdle,
  statusText,
  switch2bit,
  waitForBoot,
} from './helpers.mjs';
import {
  driveToGameoverBoundary,
  noteTerminalSighting,
} from './routes.mjs';

/** Proposed fresh-timeout default run budget (pending the actual long run):
 * 900s prefix + up to 600s original gas timer and terminal/scheduling slack. */
export const ENDING0_TIMEOUT_MS = 1_800_000;

/** Exact ending0 fullscreen text (M19 string61 `}엔딩0 [타임 오버]&`). */
export const ENDING0_TEXT = '엔딩0 [타임 오버]';

/** Native automatic retry destination after GO0 (partial checkpoint reset). */
export const ENDING0_RETRY_MAP = 16;

/** Retired manual kind-0 offer previously rendered by mountGameOver.
 * Native terminal auto-resolves; kept only as a canary: the live generic
 * panel must NOT show it. Never clicked, never awaited as visible. */
export const ENDING0_RETIRED_OFFER_BUTTON = '다시 도전 (맵 16)';

/** Deprecated alias for the retired manual offer canary (same string). */
export const ENDING0_OFFER_BUTTON = ENDING0_RETIRED_OFFER_BUTTON;

/** Original ending0 source identity (static literals, see header). */
export const ENDING0_SOURCE = Object.freeze({
  catalogGroup: 1,
  catalogRow: 0,
  catalogTitle: '타임 오버',
  mapId: 19,
  condId: 11,
  condHex: '1d',
  funcId: 29,
  funcHex: '2f010a25ff3b25ff3c0e0a3600263d1200',
  opcode54Byte: 11,
  textOpByte: 13,
  gameoverOpByte: 15,
  stringId: 61,
  stringText: '}엔딩0 [타임 오버]&',
  gameoverId: 0,
  timerEventBit: 110,
  timerStart: Object.freeze({ mapId: 17, funcId: 14, opcode: 22, operand: 10, byte: 161 }),
});

/** Countdown watch absolute ceiling: the original 600s gas plus 60s slack.
 * The per-run cap below is tighter (initially observed remaining + late
 * slack); this ceiling stays as the outer bound for late scheduling. */
export const ENDING0_WATCH_MAX_MS = 660_000;

/** Bounded observation interval for the natural wait (not a busy loop). */
export const ENDING0_WATCH_INTERVAL_MS = 1_000;

/** No positive countdown/elapsed progress for this long is a stall failure. */
export const ENDING0_STALL_LIMIT_MS = 180_000;

/** Sparse milestone record cadence during the natural wait. */
export const ENDING0_MILESTONE_MS = 60_000;

/**
 * Minimum observed countdown decreases before the timeout may be accepted.
 * Two falling second-ticks prove a live countdown; a single display sample
 * pair (or none) cannot distinguish a running clock from a static display.
 */
export const ENDING0_MIN_DECREASES = 2;

/**
 * Early-expiry tolerance for the wall-clock consistency gate: the drawn
 * strip display is hundredths-truncated (up to 10ms under actual), samples
 * land every ~1000ms interval (up to 2000ms late detection), and host
 * scheduling adds up to 5000ms. Elapsed wall time from watch start to the observed
 * transition must therefore reach initialRemainingMs - 8000ms; anything
 * earlier is an immediate/accelerated expiry and is rejected, never
 * reclassified.
 */
export const ENDING0_EARLY_TOLERANCE_MS = 8_000;

/** Late-scheduling slack added to the initially observed remaining time. */
export const ENDING0_LATE_SLACK_MS = 120_000;

/**
 * Record one visible ending0-text sighting with duplicate suppression.
 * Pure (testable): same contract as noteEndingSighting/noteEnding2Sighting
 * but specific to the original M19 string61 `}엔딩0 [타임 오버]&`; matching
 * on `엔딩0` observes the real rendered line including its native framing
 * bytes. Ending1/ending2 text never records here.
 */
export function noteEnding0Sighting(seen, text) {
  return noteTerminalSighting(seen, text, /엔딩0/);
}

/**
 * Original URL of the i/_IMG_TN countdown strip PNG, resolved from the
 * checked-in manifest (same provenance as tests/native-hud-timer.test.js).
 * The strip is the only remaining-time display the APK has:
 * GameFrame_drawTimer 0x3d240 draws eight DM_DrawImageClip cells over it
 * and nothing ever writes a text countdown (S18-01: the port's former
 * `남은 시간 M:SS` live-region text was port-only and is no longer
 * written anywhere, so no route can read remaining time from a live
 * region; the strip digits are the genuine observable).
 */
function timerStripSrc() {
  const manifest = JSON.parse(
    fs.readFileSync(new URL('../../public/assets/manifest.json', import.meta.url), 'utf8'),
  );
  const record = manifest.records.find((r) => r.name === 'i/_IMG_TN');
  assert.ok(record, 'i/_IMG_TN record present in manifest');
  const image = manifest.images.find((i) => i.id === record.imageIds[0]);
  assert.ok(image && typeof image.src === 'string' && image.src.length > 0, 'i/_IMG_TN image src present');
  return image.src;
}

/** Lazily cached decoded strip pixels ({width,height,data}) shared by both ending routes. */
let timerStripDataCache = null;

/**
 * Read the decoded i/_IMG_TN strip pixels from the live page (observation
 * only): loads the strip PNG the app itself paints from and returns its
 * RGBA pixels so the node side can match drawn digits against it. Never
 * reads `#status`/`#dialogue-live` text and never touches VM timer fields.
 */
export async function readTimerStripData(page) {
  if (timerStripDataCache) return timerStripDataCache;
  const data = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const pixels = ctx.getImageData(0, 0, img.width, img.height);
    return { width: img.width, height: img.height, data: Array.from(pixels.data) };
  }, timerStripSrc());
  assert.equal(data.width, TIMER_STRIP_DIMS.w, 'i/_IMG_TN strip width is 107');
  assert.equal(data.height, TIMER_STRIP_DIMS.h, 'i/_IMG_TN strip height is 11');
  timerStripDataCache = data;
  return data;
}

/** Read the native game canvas pixels (240x400 logical framebuffer, possibly scaled). */
async function readGameCanvasData(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return { width: canvas.width, height: canvas.height, data: Array.from(pixels.data) };
  });
}

/**
 * Map six decoded strip digits [mTens, mOnes, sTens, sOnes, hTens, hOnes]
 * to remaining milliseconds (MM:SS.CC, hundredths truncated per native).
 * Pure (testable): null when any digit is not an integer 0..9.
 */
export function timerStripMsFromDigits(digits) {
  if (!Array.isArray(digits) || digits.length !== 6) return null;
  for (const d of digits) {
    if (!Number.isInteger(d) || d < 0 || d > 9) return null;
  }
  const [mTens, mOnes, sTens, sOnes, hTens, hOnes] = digits;
  const minutes = mTens * 10 + mOnes;
  const seconds = sTens * 10 + sOnes;
  const hundredths = hTens * 10 + hOnes;
  return (minutes * 60 + seconds) * 1000 + hundredths * 10;
}

/** Minimum ink-set IoU accepting a drawn cell as a candidate digit. */
export const TIMER_STRIP_MIN_MATCH = 0.7;
/** Per-channel pixel tolerance when comparing drawn ink to strip ink. */
export const TIMER_STRIP_PIXEL_TOLERANCE = 24;

/**
 * Decode the drawn countdown strip from the game canvas pixels against the
 * decoded i/_IMG_TN strip pixels (GameFrame_drawTimer 0x3d240 geometry:
 * eight 9x11 clips at y=6, x = TIMER_CLIP_X; digit srcX = digit*9, colon
 * srcX 99, dot srcX 90). Only opaque strip ink is compared, so whatever
 * map art sits beneath transparent cell pixels never affects the match.
 * Pure (testable) over {width, height, data} pixel bags; returns
 * { ms, digits: [mTens, mOnes, sTens, sOnes, hTens, hOnes] } or null when
 * the strip is hidden, unreadable or ambiguous (never guessed).
 */
export function decodeTimerStripMs(gameData, stripData) {
  if (!gameData || !stripData) return null;
  const { width: gameW, height: gameH, data: game } = gameData;
  const { width: stripW, height: stripH, data: strip } = stripData;
  if (!Number.isInteger(gameW) || !Number.isInteger(gameH) || gameW < 240 || gameH < 400) return null;
  if (stripW !== TIMER_STRIP_DIMS.w || stripH !== TIMER_STRIP_DIMS.h) return null;
  if ((!Array.isArray(game) && !ArrayBuffer.isView(game))
    || (!Array.isArray(strip) && !ArrayBuffer.isView(strip))) return null;
  if (game.length < gameW * gameH * 4 || strip.length < stripW * stripH * 4) return null;
  const scale = gameW / 240;
  if (!(scale >= 1)) return null;
  const gamePixel = (gx, gy) => {
    const px = Math.min(gameW - 1, Math.floor(gx * scale + scale / 2));
    const py = Math.min(gameH - 1, Math.floor(gy * scale + scale / 2));
    const idx = ((py * gameW) + px) * 4;
    return [game[idx], game[idx + 1], game[idx + 2]];
  };
  // The real strip draws every glyph in one ink color, and several digit
  // ink sets nest (5 inside 9, 5 inside 6). A per-candidate ink-precision
  // ratio therefore ties subsets with their supersets; the ink-set IoU
  // below penalizes unexplained drawn ink as well, so a true digit always
  // wins uniquely. Ink color = the strip's dominant opaque color.
  const colorCounts = new Map();
  for (let i = 3; i < strip.length; i += 4) {
    if (strip[i] <= 128) continue;
    const key = `${strip[i - 3]},${strip[i - 2]},${strip[i - 1]}`;
    colorCounts.set(key, (colorCounts.get(key) ?? 0) + 1);
  }
  let inkColor = null;
  let inkColorCount = -1;
  for (const [key, count] of colorCounts) {
    if (count > inkColorCount) {
      inkColorCount = count;
      inkColor = key.split(',').map(Number);
    }
  }
  if (inkColor === null) return null;
  const isCanvasInk = (r, g, b) => Math.abs(r - inkColor[0]) <= TIMER_STRIP_PIXEL_TOLERANCE
    && Math.abs(g - inkColor[1]) <= TIMER_STRIP_PIXEL_TOLERANCE
    && Math.abs(b - inkColor[2]) <= TIMER_STRIP_PIXEL_TOLERANCE;
  const matchCell = (clipX, srcX, exclusiveW = TIMER_DIGIT_W) => {
    // The colon clip runs to the strip's right edge (99 + 8 = 107).
    const cellW = Math.min(exclusiveW, TIMER_DIGIT_W, stripW - srcX);
    let ink = 0;
    let tp = 0;
    let fp = 0;
    let fn = 0;
    for (let dy = 0; dy < TIMER_DIGIT_H; dy += 1) {
      for (let dx = 0; dx < cellW; dx += 1) {
        const sIdx = ((dy * stripW) + (srcX + dx)) * 4;
        const candInk = strip[sIdx + 3] > 128;
        const [r, g, b] = gamePixel(clipX + dx, TIMER_Y + dy);
        const canvasInk = isCanvasInk(r, g, b);
        if (candInk) ink += 1;
        if (candInk && canvasInk) tp += 1;
        else if (canvasInk) fp += 1;
        else if (candInk) fn += 1;
      }
    }
    const union = tp + fp + fn;
    return { ink, ratio: union === 0 ? 0 : tp / union };
  };
  const digitPositions = [0, 1, 3, 4, 6, 7];
  const digits = {};
  for (const pos of digitPositions) {
    let best = null;
    let bestRatio = -1;
    let secondRatio = -1;
    for (let digit = 0; digit <= 9; digit += 1) {
      const { ink, ratio } = matchCell(TIMER_CLIP_X[pos], digit * TIMER_DIGIT_W);
      if (ink < 10) continue;
      if (ratio > bestRatio) {
        secondRatio = bestRatio;
        bestRatio = ratio;
        best = digit;
      } else if (ratio > secondRatio) {
        secondRatio = ratio;
      }
    }
    if (best === null || bestRatio < TIMER_STRIP_MIN_MATCH || secondRatio === bestRatio) return null;
    digits[pos] = best;
  }
  // Clip cells overlap in x and paint in draw order, so the colon cell
  // (x 196..203) is partly repainted by the next digit (x 199..) and the
  // dot cell (x 217..225) by the hundredths digit (x 222..). Only the
  // leading columns are never repainted; the real colon ink (dx 0) and
  // dot ink (dx 0,2) both live there.
  const colon = matchCell(TIMER_CLIP_X[2], TIMER_COLON_SRCX, 3);
  const dot = matchCell(TIMER_CLIP_X[5], TIMER_DOT_SRCX, 5);
  // Real i/_IMG_TN glyphs: colon ink = 3px, dot ink = 6px, digits 11..36px.
  if (colon.ink < 2 || colon.ratio < TIMER_STRIP_MIN_MATCH) return null;
  if (dot.ink < 2 || dot.ratio < TIMER_STRIP_MIN_MATCH) return null;
  const ordered = [digits[0], digits[1], digits[3], digits[4], digits[6], digits[7]];
  const ms = timerStripMsFromDigits(ordered);
  if (ms === null) return null;
  return { ms, digits: ordered };
}

/**
 * Read the remaining gas time from the drawn countdown strip digits
 * (observation only; never a live region, never `#status`, never the VM
 * timer identity {minutes, running}). Returns the decoded
 * { ms, digits } pair, or null when the strip is not readable.
 */
export async function readCountdownStripMs(page) {
  const [stripData, gameData] = await Promise.all([readTimerStripData(page), readGameCanvasData(page)]);
  return decodeTimerStripMs(gameData, stripData);
}

/**
 * Verify the hardcoded original source binding by pure internal-consistency
 * check. Pure (testable): checks the checked-in F29/C11 literals and the
 * string61 text against ENDING0_SOURCE without touching the product or the
 * browser. This is a literal self-check only: it never reads the deployed
 * assets, so deployed-asset drift is NOT detected here — that proof belongs
 * to the independent maps.json decode and the baseline manifest. Returns
 * the frozen binding summary; throws on any internal mismatch.
 */
export function verifyEnding0SourceBinding(source = ENDING0_SOURCE) {
  const funcBytes = source.funcHex.match(/../g).map((h) => Number.parseInt(h, 16));
  assert.equal(funcBytes[source.opcode54Byte], 0x36, 'F29 opcode54[0] at byte11');
  assert.equal(funcBytes[source.opcode54Byte + 1], 0x00, 'F29 opcode54 operand 0');
  assert.equal(funcBytes[source.textOpByte], 0x26, 'F29 text op 38 at byte13');
  assert.equal(funcBytes[source.textOpByte + 1], source.stringId, 'F29 text operand is string61');
  assert.equal(funcBytes[source.gameoverOpByte], 0x12, 'F29 opcode18 at byte15');
  assert.equal(funcBytes[source.gameoverOpByte + 1], source.gameoverId, 'F29 gameover operand is kind 0');
  const condBytes = source.condHex.match(/../g).map((h) => Number.parseInt(h, 16));
  assert.equal(condBytes[0], source.funcId, 'M19 C11 references F29 at byte0');
  assert.ok(
    String(source.stringText).includes(ENDING0_TEXT),
    'M19 string61 carries the exact ending0 text',
  );
  return Object.freeze({
    mapId: source.mapId,
    condId: source.condId,
    funcId: source.funcId,
    opcode54Byte: source.opcode54Byte,
    stringId: source.stringId,
    gameoverId: source.gameoverId,
  });
}

/**
 * Native ending-0 bank transition over 3-byte LSB-first profile banks.
 * Pure (testable): `beforeBytes` is null for the preferred genuinely empty
 * origin (absent key) or the observed `[b0,b1,b2]` start bank; `afterBytes`
 * is the observed end bank. Accepts ONLY bit0 newly set with every other
 * bit preserved; rejects unchanged banks, pre-seeded bit0, and any
 * unexpected bit appearance. Returns { ok:true } or { ok:false, reason }.
 */
export function isEnding0ProfileTransition(beforeBytes, afterBytes) {
  const valid = (bank) => (
    Array.isArray(bank) && bank.length === 3
    && bank.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)
  );
  if (!valid(afterBytes)) return { ok: false, reason: 'end bank is not 3 u8 bytes' };
  const before = beforeBytes === null || beforeBytes === undefined ? [0, 0, 0] : beforeBytes;
  if (!valid(before)) return { ok: false, reason: 'start bank is malformed/unverifiable' };
  if ((before[0] & 1) !== 0) return { ok: false, reason: 'ending0 bit already set at start (preloaded unlock)' };
  if ((afterBytes[0] & 1) !== 1) return { ok: false, reason: 'ending0 bit not set at end' };
  if ((afterBytes[0] & ~1) !== (before[0] & ~1)) {
    return { ok: false, reason: `unexpected bits in byte0 (before ${before[0]}, after ${afterBytes[0]})` };
  }
  if (afterBytes[1] !== before[1] || afterBytes[2] !== before[2]) {
    return {
      ok: false,
      reason: `unexpected bits outside byte0 (before [${before}], after [${afterBytes}])`,
    };
  }
  return { ok: true };
}

/**
 * Timeout terminal snapshot predicate (pure, testable): the ACTUAL M19
 * C11/F29 gameover-0 terminal with the stopped timer and E110 set. The
 * native core keeps the finished function entry queued at the gameover
 * wait, so the CURRENT function must be F29: a wrong or missing function
 * can never pass. Rejects the M17/M20 sibling end0 routes (wrong map), the
 * M21 ending8 path, other gameover kinds, a still-running timer, and a
 * clear E110. This binds the observed post-execution inspector function to
 * the original C11/F29 source; it is not direct opcode54 execution tracing
 * (the public inspector PC is post-execution). Returns { ok:true } or
 * { ok:false, reason }.
 */
export function isTimeoutTerminalSnap(snap) {
  if (!snap || typeof snap !== 'object') return { ok: false, reason: 'snapshot missing' };
  if (snap.error) return { ok: false, reason: `snapshot error: ${snap.error.message ?? 'blocked'}` };
  if (snap.mapId !== ENDING0_SOURCE.mapId) {
    return { ok: false, reason: `terminal on map ${snap.mapId}, not the intended M19 route` };
  }
  if (snap.funcId !== ENDING0_SOURCE.funcId) {
    return { ok: false, reason: `terminal function is ${snap.funcId ?? 'missing'}, not F29` };
  }
  if (snap.wait !== 'gameover') return { ok: false, reason: `wait is ${snap.wait}, not gameover` };
  const pending = snap.pendingRequest ?? null;
  if (!pending || pending.type !== 'gameover' || pending.id !== ENDING0_SOURCE.gameoverId) {
    return { ok: false, reason: `pending is ${JSON.stringify(pending)}, not gameover 0` };
  }
  if (eventBit(snap, ENDING0_SOURCE.timerEventBit) !== 1) {
    return { ok: false, reason: 'E110 clear at the claimed timeout terminal' };
  }
  if (snap.timer?.minutes !== 0 || snap.timer?.running !== false) {
    return { ok: false, reason: `timer not stopped (${JSON.stringify(snap.timer)})` };
  }
  if (snap.clearCount !== 0) return { ok: false, reason: `clearCount is ${snap.clearCount}, not 0` };
  return { ok: true };
}

/**
 * Native GO0 paint-receipt currency over one same-observation pair (pure,
 * testable). Mirrors the copied source11 native-helper interface
 * (`isTerminalReceiptCurrent`): one actual successful current canvas
 * presentation receipt matching the readonly live terminal identity
 * observed on the SAME poll. `live` is the current identity
 * `{ family, revision, generation, sessionToken, request, occurrence,
 *   paintSerial, kind, wait, mapId, pending }`. Rejects missing/stale/
 * foreign-family/partially-matched evidence: wrong/empty pending,
 * negative revision, foreign generation/sessionToken/request/occurrence,
 * missing paintedAt, zero/failed paint (paintSerial < 1), a non-integer
 * or out-of-range nativeState (exactly integer 0..12, per the copied
 * source11 terminal-host reference), kind/map/wait mismatches, and any GO
 * kind other than 0. Pending-before-painted (a typed pending without a
 * current successful paint receipt) is not success. No legacy fallback:
 * every live identity field must be present and exact. Returns boolean.
 */
export function isEnding0TerminalReceiptCurrent(receipt, live) {
  if (!receipt || typeof receipt !== 'object') return false;
  if (!live || typeof live !== 'object') return false;
  if (!Number.isInteger(receipt.revision) || receipt.revision < 0) return false;
  if (!Number.isInteger(receipt.generation) || receipt.generation < 0) return false;
  if (!Number.isInteger(receipt.sessionToken)) return false;
  if (!Number.isInteger(receipt.request)) return false;
  if (!Number.isInteger(receipt.occurrence) || receipt.occurrence < 0) return false;
  if (!Number.isInteger(receipt.paintSerial) || receipt.paintSerial < 1) return false;
  if (typeof receipt.paintedAt !== 'number' || !Number.isFinite(receipt.paintedAt) || receipt.paintedAt <= 0) {
    return false;
  }
  if (!receipt.pending || typeof receipt.pending !== 'object' || Array.isArray(receipt.pending)) return false;
  if (receipt.family !== 'gameover') return false;
  if (live.family !== 'gameover') return false;
  if (receipt.family !== live.family) return false;
  if (!Number.isInteger(live.revision) || !Number.isInteger(live.generation)) return false;
  if (!Number.isInteger(live.sessionToken) || !Number.isInteger(live.request)) return false;
  if (!Number.isInteger(live.occurrence) || !Number.isInteger(live.paintSerial)) return false;
  if (live.mapId === undefined || live.wait === undefined || live.pending === undefined) return false;
  if (!live.pending || typeof live.pending !== 'object' || Array.isArray(live.pending)) return false;
  if (receipt.revision !== live.revision) return false;
  if (receipt.generation !== live.generation) return false;
  if (receipt.sessionToken !== live.sessionToken) return false;
  if (receipt.request !== live.request) return false;
  if (receipt.occurrence !== live.occurrence) return false;
  if (receipt.paintSerial !== live.paintSerial) return false;
  if (receipt.mapId !== live.mapId) return false;
  if (receipt.wait !== live.wait) return false;
  if (receipt.kind !== live.kind) return false;
  if (!Number.isInteger(receipt.nativeState) || receipt.nativeState < 0 || receipt.nativeState > 12) return false;
  if (!Number.isInteger(receipt.kind) || receipt.kind !== ENDING0_SOURCE.gameoverId) return false;
  if (!Number.isInteger(live.kind) || live.kind !== ENDING0_SOURCE.gameoverId) return false;
  if (receipt.mapId !== ENDING0_SOURCE.mapId) return false;
  if (live.mapId !== ENDING0_SOURCE.mapId) return false;
  if (receipt.wait !== 'gameover' || live.wait !== 'gameover') return false;
  if (receipt.pending.type !== 'gameover' || receipt.pending.id !== ENDING0_SOURCE.gameoverId) return false;
  if (live.pending.type !== 'gameover' || live.pending.id !== ENDING0_SOURCE.gameoverId) return false;
  if (receipt.pending.type !== live.pending.type || receipt.pending.id !== live.pending.id) return false;
  return true;
}

/**
 * Native GO0 terminal readiness over one observed UI state (pure,
 * testable). Mirrors the copied source11 native-helper interface
 * (`isTerminalGameoverKindReady` for kind 0 / M19): ACTUALLY VISIBLE
 * native canvas, hidden obsolete generic panel with ZERO manual buttons,
 * the expected M19 / wait gameover AND the exact pending
 * `{type:gameover,id:0}` request AND one actual successful current paint
 * receipt validated against the same-observation terminal identity.
 * Invalid/zero-paint/wrong-kind/stale/foreign/missing receipts fail; a
 * legacy visible HTML offer alone (visible panel/buttons without a
 * current receipt) fails; pending-before-painted is not success.
 * Returns boolean.
 */
export function isEnding0NativeTerminalReady(ui, { expectId = ENDING0_SOURCE.gameoverId, mapId = ENDING0_SOURCE.mapId } = {}) {
  if (!ui || typeof ui !== 'object') return false;
  if (!Number.isInteger(expectId) || !Number.isInteger(mapId)) return false;
  if (ui.canvasVisible !== true) return false;
  if (ui.panelVisible !== false) return false;
  if (Array.isArray(ui.buttons) && ui.buttons.length !== 0) return false;
  if (ui.mapId !== mapId) return false;
  if (ui.wait !== 'gameover') return false;
  if (!ui.pending || typeof ui.pending !== 'object') return false;
  if (!(ui.pending.type === 'gameover' && ui.pending.id === expectId)) return false;
  if (!ui.identity || typeof ui.identity !== 'object') return false;
  return isEnding0TerminalReceiptCurrent(ui.receipt, ui.identity)
    && ui.identity.kind === expectId && ui.identity.mapId === mapId && ui.identity.wait === 'gameover';
}

/**
 * Native automatic retry-destination predicate over one inspector snapshot
 * (pure, testable): the independently observed post-terminal destination
 * is the existing retry map M16, outside any gameover/credits wait, with
 * no gameover pending, no host error, AND the actually observed stopped
 * gas timer (`{minutes:0,running:false}`). A running or missing timer
 * fails: the destination must prove the expired gas stayed stopped after
 * the automatic resolution. Wrong/missing destination fails.
 * Returns boolean.
 */
export function isEnding0RetryDestination(snap, { mapId = ENDING0_RETRY_MAP } = {}) {
  if (!snap || typeof snap !== 'object') return false;
  if (snap.error) return false;
  if (snap.mapId !== mapId) return false;
  if (snap.wait === 'gameover' || snap.wait === 'credits') return false;
  const pending = snap.pendingRequest ?? null;
  if (pending !== null && pending !== undefined) {
    if (typeof pending === 'object' && pending.type === 'gameover') return false;
    if (typeof pending === 'object' && pending.type === 'credits') return false;
  }
  if (snap.timer?.minutes !== 0 || snap.timer?.running !== false) return false;
  return true;
}

/** Read one localStorage key (observation only, never a write). */
async function readStoreKey(page, key) {
  return page.evaluate((k) => {
    try {
      const raw = window.localStorage.getItem(k);
      if (raw === null) return { present: false };
      return { present: true, value: JSON.parse(raw) };
    } catch (error) {
      return { present: true, parseError: String(error) };
    }
  }, key);
}

/**
 * Start bank bytes for the transition check: null when the key is genuinely
 * absent (preferred fresh origin), undefined when the read is
 * unavailable/malformed (must reject BEFORE any prefix runs). A present
 * bank is accepted only as 3 u8 integers; length-only checks are
 * insufficient, so every entry is validated here.
 */
export function startBankOf(store) {
  if (!store.present) return null;
  if (store.parseError) return undefined;
  const value = store.value;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const endings = value.endings;
  if (!Array.isArray(endings) || endings.length !== 3) return undefined;
  if (!endings.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)) return undefined;
  return [...endings];
}

/**
 * Watch-sample map gate (pure, testable): every sample of the natural M19
 * wait must still be on map19. A wrong-map detour (M17/M20 siblings, M21,
 * or anything else) is never accepted as the intended wait.
 */
export function isIntendedWatchMap(snap) {
  return snap?.mapId === ENDING0_SOURCE.mapId;
}

/**
 * Countdown-reset detector (pure, testable): the native countdown never
 * increases. Any rise in the displayed remaining time means the timer was
 * reset and must not be accepted as the intended natural wait.
 */
export function isCountdownReset(lastRemainingMs, remainingMs) {
  return remainingMs > lastRemainingMs;
}

/**
 * Natural-wait evidence gate (pure, testable): the observed countdown and
 * wall clock must prove a genuine full natural expiry. Requires at least
 * ENDING0_MIN_DECREASES falling display samples (a live countdown, not a
 * static display), wall-clock elapsed time consistent with the initially
 * observed remaining display within ENDING0_EARLY_TOLERANCE_MS (rejects
 * immediate/accelerated early expiry without fabricating time), and
 * elapsed time within the per-run watch maximum (late scheduling stays
 * bounded). Returns { ok:true } or { ok:false, reason }.
 */
export function checkTimeoutWatchEvidence({ initialRemainingMs, decreaseCount, elapsedMs, maxWatchMs } = {}) {
  if (!Number.isFinite(initialRemainingMs) || initialRemainingMs <= 0) {
    return { ok: false, reason: 'no positive initial countdown display to wait against' };
  }
  if (!Number.isInteger(decreaseCount) || decreaseCount < ENDING0_MIN_DECREASES) {
    return {
      ok: false,
      reason: `only ${decreaseCount ?? 'no'} countdown decreases observed (< ${ENDING0_MIN_DECREASES}): no live countdown proven`,
    };
  }
  if (!Number.isFinite(elapsedMs) || elapsedMs < initialRemainingMs - ENDING0_EARLY_TOLERANCE_MS) {
    return {
      ok: false,
      reason: `elapsed ${elapsedMs}ms too early for initial remaining ${initialRemainingMs}ms `
        + `(tolerance ${ENDING0_EARLY_TOLERANCE_MS}ms): accelerated/early expiry rejected`,
    };
  }
  if (Number.isFinite(maxWatchMs) && elapsedMs > maxWatchMs) {
    return { ok: false, reason: `elapsed ${elapsedMs}ms exceeds the watch maximum ${maxWatchMs}ms` };
  }
  return { ok: true };
}

/**
 * Read one native GO0 terminal observation (observation only, never a
 * write/click). Captures the actually-visible native canvas flag, the
 * hidden generic-panel flag with its current buttons, the current
 * inspector snapshot (map/wait/pending + full text), AND the exact
 * current GO0 paint receipt with the complete live identity on the SAME
 * evaluate (same observation). Targets integration with
 * source11-or-newer native helpers: when the old runtime exposes no
 * `pre[data-terminal-identity]` / `pre[data-terminal-receipts]`, receipt
 * and identity stay null and the readiness predicate explicitly rejects
 * (native evidence unavailable), never falling back to HTML.
 */
export async function readEnding0NativeTerminalUi(page) {
  return page.evaluate(() => {
    const isShown = (el) => {
      if (!el) return false;
      if (el.hidden) return false;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };
    const canvas = document.getElementById('game');
    const notice = document.getElementById('panel-notice');
    const buttons = [...(notice?.querySelectorAll('button') ?? [])].map((b) => b.textContent);
    const root = document.getElementById('inspector');
    const pre = root?.querySelector('pre:not([data-terminal-identity]):not([data-terminal-receipts])')
      ?? root?.querySelector('pre');
    const inspectorFull = pre ? pre.innerText : root?.innerText ?? '';
    let parsedMapId = null;
    let wait = null;
    let pending = null;
    try {
      const snap = pre ? JSON.parse(pre.textContent) : null;
      parsedMapId = snap?.mapId ?? null;
      wait = snap?.wait ?? null;
      pending = snap?.pendingRequest ?? null;
    } catch {
      parsedMapId = null;
      wait = null;
      pending = null;
    }
    let identity = null;
    try {
      const identityPre = root?.querySelector('pre[data-terminal-identity]');
      identity = identityPre ? JSON.parse(identityPre.textContent) : null;
    } catch {
      identity = null;
    }
    let receipt = null;
    try {
      const receiptPre = root?.querySelector('pre[data-terminal-receipts]');
      const list = receiptPre ? JSON.parse(receiptPre.textContent) : [];
      const matches = Array.isArray(list)
        ? list.filter((r) => r && r.family === 'gameover' && r.kind === 0 && r.mapId === parsedMapId && r.wait === wait)
        : [];
      receipt = matches.length > 0 ? matches[matches.length - 1] : null;
    } catch {
      receipt = null;
    }
    return {
      canvasVisible: isShown(canvas),
      panelVisible: isShown(notice),
      buttons,
      inspectorFull,
      mapId: parsedMapId,
      wait,
      pending,
      identity,
      receipt,
    };
  });
}

/**
 * Wait boundedly for the native automatic GO0 terminal (observation only).
 * Polls `readEnding0NativeTerminalUi` until `isEnding0NativeTerminalReady`
 * passes for kind 0 / M19. The retired manual offer
 * (`ENDING0_RETIRED_OFFER_BUTTON`) is a canary: when it is visible the
 * poll keeps waiting (a legacy HTML terminal alone never resolves). No
 * key/click/forced state; on timeout throws an explicit native-evidence
 * error (old runtime without identity/receipts rejects here by design).
 */
export async function awaitEnding0NativeTerminalUi(ctx, label, { timeoutMs = 30000, expectId = ENDING0_SOURCE.gameoverId, mapId = ENDING0_SOURCE.mapId } = {}) {
  const { page } = ctx;
  const start = Date.now();
  let lastDetail = 'no observation yet';
  for (;;) {
    const ui = await readEnding0NativeTerminalUi(page);
    if (Array.isArray(ui.buttons) && ui.buttons.includes(ENDING0_RETIRED_OFFER_BUTTON)) {
      lastDetail = `retired manual offer still visible (buttons=${ui.buttons.join('|')}); legacy HTML terminal alone never passes`;
    } else if (isEnding0NativeTerminalReady(ui, { expectId, mapId })) {
      ctx.record({ terminalUi: label, canvasVisible: ui.canvasVisible, receipt: ui.receipt, identity: ui.identity });
      return ui;
    } else {
      lastDetail = `canvas=${ui.canvasVisible} panel=${ui.panelVisible} buttons=${JSON.stringify(ui.buttons)} `
        + `map=${ui.mapId} wait=${ui.wait} pending=${JSON.stringify(ui.pending)} `
        + `identity=${JSON.stringify(ui.identity)} receipt=${JSON.stringify(ui.receipt)}`;
    }
    if (Date.now() - start > timeoutMs) {
      throw new Error(`${label}: native GO0 terminal not observed within ${timeoutMs}ms: ${lastDetail}`);
    }
    await page.waitForTimeout(100);
  }
}

/**
 * Read the final destination inspector text (observation only, never a
 * write/click). Mirrors the maintained runner's own terminal capture
 * (`scripts/qa-headless.mjs` cleanup reads the first `#inspector pre`
 * innerText plus `#status`): the same element is read here so the derived
 * readback is verifiably present in the runner-observed terminal text.
 * Returns `{ inspectorFull, status }`.
 */
export async function readEnding0DestinationInspector(page) {
  return page.evaluate(() => {
    const root = document.getElementById('inspector');
    const pre = root?.querySelector('pre');
    return {
      inspectorFull: pre ? pre.innerText : root?.innerText ?? '',
      status: document.getElementById('status')?.textContent ?? '',
    };
  });
}

/**
 * Derive the evidence readback bound to the M16 destination snapshot
 * (pure, testable): returns the exact `'"mapId": 16'` substring actually
 * captured in the final destination inspector text. Throws unless the
 * captured text really contains it AND the snapshot is the M16 retry
 * destination with the stopped timer — never a fabricated receipt-prose
 * sentence (nowhere rendered, always rejected by the maintained
 * `validateEndingEvidence` readback policy) and never a historical M19
 * terminal excerpt once the final map has changed. The kept M19/F29
 * receipt/identity travel separately in the evidence object.
 */
export function ending0DestinationReadback(inspectorFull, snap, { mapId = ENDING0_RETRY_MAP } = {}) {
  assert.ok(snap && typeof snap === 'object', 'fe0: destination snapshot required for readback');
  assert.equal(snap.mapId, mapId, `fe0: readback binds the M${mapId} destination snapshot`);
  assert.equal(isEnding0RetryDestination(snap, { mapId }), true, 'fe0: readback binds a stopped-timer destination');
  const text = String(inspectorFull ?? '');
  const key = `"mapId": ${mapId}`;
  assert.ok(text.includes(key), `fe0: readback substring actually captured in destination inspector (${key})`);
  return key;
}

/**
 * Wait boundedly for the native automatic retry-destination resolution to
 * M16 (observation only). After the legitimate M19/F29 ending sighting
 * and the current painted GO0 evidence are captured, the presentation
 * auto-resolves with no manual key/click. Polls inspector snapshots until
 * `isEnding0RetryDestination` passes, then requires one more bounded
 * stable observation on M16 outside any gameover/credits wait (no second
 * terminal occurrence). Returns `{ destination, stable }`.
 */
export async function awaitEnding0RetryDestination(ctx, label, { timeoutMs = 120000, stableMs = 1000, mapId = ENDING0_RETRY_MAP } = {}) {
  const { page } = ctx;
  const start = Date.now();
  let destination = null;
  for (;;) {
    const snap = await needSnapshot(page, `${label}:destination`);
    if (isEnding0RetryDestination(snap, { mapId })) {
      destination = snap;
      break;
    }
    if (Date.now() - start > timeoutMs) {
      throw new Error(
        `${label}: automatic retry destination M${mapId} not observed within ${timeoutMs}ms `
        + `(map=${snap.mapId} wait=${snap.wait} pending=${JSON.stringify(snap.pendingRequest ?? null)})`,
      );
    }
    await page.waitForTimeout(100);
  }
  const tSettled = Date.now();
  await page.waitForTimeout(stableMs);
  const stable = await needSnapshot(page, `${label}:stable`);
  if (!isEnding0RetryDestination(stable, { mapId })) {
    throw new Error(
      `${label}: retry destination M${mapId} not stable `
      + `(settled map=${destination.mapId} wait=${destination.wait}, stable map=${stable.mapId} wait=${stable.wait})`,
    );
  }
  if (stable.wait === 'gameover' || stable.wait === 'credits') {
    throw new Error(`${label}: second terminal occurrence at stable observation (wait=${stable.wait})`);
  }
  ctx.record({ retryDestination: label, mapId: stable.mapId, wait: stable.wait, tSettled });
  return { destination, stable };
}

/**
 * Run the fresh native ending0 timeout in the live page. `prefixRun` is the
 * existing unchanged first-chapter case run callback (same fresh
 * BrowserContext); its strict oracles stay intact and are never
 * reimplemented here. Returns drain diagnostics for the cases.mjs wrapper
 * to compose the final ending-0-only coverage + evidence object.
 */
export async function runFreshEnding0Timeout(ctx, { prefixRun } = {}) {
  assert.equal(typeof prefixRun, 'function', 'unchanged first-chapter prefix run callback required');
  const { page } = ctx;

  // Static source binding first (pure decode, distinguished in evidence
  // from direct instruction observation: the public inspector PC is
  // post-execution and never shows opcode54 directly).
  const binding = verifyEnding0SourceBinding();
  ctx.record({ caseStep: 'fe0-source-binding', binding });

  // Fresh profile gate: read the profile BEFORE any new game (a malformed
  // or unavailable bank rejects here, before the prefix consumes ~15min).
  // Read-only; the runner independently snapshots before/after localStorage.
  await gotoInspect(ctx);
  await waitForBoot(page);
  const storeBefore = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeBefore.parseError ?? null, null, `profile read verifiable (parse error: ${storeBefore.parseError ?? 'none'})`);
  const beforeBank = startBankOf(storeBefore);
  assert.ok(beforeBank !== undefined, 'profile start bank verifiable (absent key or valid 3-u8 bank required)');
  const beforeBit0 = beforeBank === null ? 0 : ((beforeBank[0] >>> 0) & 1);
  assert.equal(beforeBit0, 0, `ending0 absent at start (bank ${JSON.stringify(beforeBank)})`);
  const tNewgame = Date.now();
  ctx.record({ traceStep: 'fresh-ending0-newgame-start', t: tNewgame, beforeBank });

  // Prefix: identical fresh run through minigame0 to map19 idle, with all
  // of its strict oracles intact (never reimplemented here).
  const prefix = await prefixRun(ctx);
  assert.ok(prefix && Array.isArray(prefix.mapsSeen), 'first-chapter prefix result with mapsSeen required');
  assert.equal(prefix.exitMap, 19, 'prefix exits to map 19');
  const mapsSeen = [...prefix.mapsSeen];
  const tPrefixDone = Date.now();
  ctx.record({ traceStep: 'fresh-ending0-prefix-m19-idle', t: tPrefixDone });

  // Prefix receipt: actual M19 idle with the documented post-win boundary
  // (E74 set, transient 104 cleared, hammer29 consumed, keyword39
  // acquired), clearCount 0, the running original gas timer, E110 clear,
  // no error and no unexpected terminal. Timer UI + snapshot evidence is
  // recorded; a helper stub is never claimed as a real route because the
  // real prefix ran above in this same context.
  const receipt = await needSnapshot(page, 'fe0:prefix-receipt');
  assert.equal(receipt.mapId, 19, 'prefix receipt on map 19');
  assert.ok(snapshotIdle(receipt), `prefix receipt settles to room idle (wait=${receipt.wait})`);
  assert.equal(receipt.error ?? null, null, 'prefix receipt carries no error');
  assert.equal(eventBit(receipt, 74), 1, 'prefix receipt: event 74 set by map17 follow-up');
  assert.equal(eventBit(receipt, 104), 0, 'prefix receipt: transient event 104 cleared');
  assert.ok(
    !inventoryTypes(receipt).includes(29),
    `prefix receipt: hammer consumed (inventory [${inventoryTypes(receipt)}])`,
  );
  assert.equal(switch2bit(receipt, 'keywords', 39), 2, 'prefix receipt: keyword 39 acquired');
  assert.equal(receipt.clearCount, 0, 'prefix receipt: clearCount 0');
  assert.deepEqual(receipt.timer, { minutes: 10, running: true }, 'prefix receipt: original 10-minute gas timer running');
  assert.equal(eventBit(receipt, ENDING0_SOURCE.timerEventBit), 0, 'prefix receipt: E110 clear before timeout');
  // The countdown lives only in the drawn strip digits (GameFrame_drawTimer
  // 0x3d240 over i/_IMG_TN; S18-01: no text countdown is written to any
  // live region or the `#status` line), so remaining time is decoded from
  // the native canvas strip, never from `#dialogue-live`/`#status` text.
  const receiptCountdown = await readCountdownStripMs(page);
  const receiptStatus = await statusText(page);
  const receiptRemaining = receiptCountdown?.ms ?? null;
  assert.ok(
    receiptRemaining !== null && receiptRemaining > 0,
    `prefix receipt: positive countdown display (countdown: ${JSON.stringify(receiptCountdown)})`,
  );
  ctx.record({
    caseStep: 'fe0-prefix-receipt',
    mapId: receipt.mapId,
    inventory: inventoryTypes(receipt),
    useData: [...(receipt.useData ?? [])],
    timer: receipt.timer,
    countdown: receiptCountdown,
    status: receiptStatus.slice(0, 120),
    remainingMs: receiptRemaining,
    clearCount: receipt.clearCount,
  });
  await checkpointShot(ctx, 'fe0-m19-countdown');

  // NATURAL wait: bounded 1s observation intervals on the live game with
  // real elapsed time (never a single opaque 10-minute sleep, never a busy
  // loop). The game stays active: no pause, no menu/minimap/modal, no
  // hidden tab. Every sample must still be on map19; a wrong-map detour is
  // never the intended wait. The prefix already consumed part of the native
  // 10 minutes, so the per-run cap is the initially observed remaining time
  // plus late slack (bounded above by the original watch maximum), never a
  // forced fresh 600s constant. Sparse milestones plus initial/end
  // timestamps, observed progression count, elapsed time, and tolerance are
  // recorded. A hidden/stalled timer UI, a timer reset/increase, or missing
  // countdown decreases are truthful failures, never reasons to fake
  // expiry. Honest pause semantics: an actually paused clock is reported,
  // never reclassified as success. No internal clocks or state are set.
  const tWatchStart = Date.now();
  ctx.record({ traceStep: 'fresh-ending0-watch-start', t: tWatchStart, remainingMs: receiptRemaining });
  // Watch cap from the OBSERVED remaining display (not a fresh 600s): the
  // expiry cannot legitimately arrive later than this plus late slack, and
  // never later than the original watch maximum.
  const maxWatchMs = Math.min(ENDING0_WATCH_MAX_MS, receiptRemaining + ENDING0_LATE_SLACK_MS);
  let lastRemaining = receiptRemaining;
  let decreaseCount = 0;
  let lastProgressT = tWatchStart;
  let lastMilestoneT = tWatchStart;
  let watchSnap = null;
  let tTimeoutObserved = 0;
  for (;;) {
    const elapsed = Date.now() - tWatchStart;
    if (elapsed > maxWatchMs) {
      throw new Error(
        `fe0: gas timer did not expire within ${maxWatchMs}ms of M19 idle `
        + `(initial remaining ${receiptRemaining}ms, last remaining ${lastRemaining}ms); `
        + 'truthful timeout, not a faked expiry',
      );
    }
    await page.waitForTimeout(ENDING0_WATCH_INTERVAL_MS);
    const snap = await needSnapshot(page, 'fe0:watch');
    if (snap.error) throw new Error(`fe0: host error during watch: ${snap.error.message ?? 'blocked'}`);
    assert.equal(
      isIntendedWatchMap(snap), true,
      `fe0: watch detoured to map ${snap.mapId}, not the intended M19 wait`,
    );
    const status = await statusText(page);
    const countdown = await readCountdownStripMs(page);
    if (/일시정지/.test(status)) {
      throw new Error(`fe0: clock paused mid-watch (status: ${status.slice(0, 120)}); frozen time is not success`);
    }
    if (!snapshotIdle(snap) || eventBit(snap, ENDING0_SOURCE.timerEventBit) === 1) {
      watchSnap = snap;
      tTimeoutObserved = Date.now();
      ctx.record({
        traceStep: 'fresh-ending0-timeout-observed',
        t: tTimeoutObserved,
        countdown: countdown?.ms ?? null,
        status: status.slice(0, 120),
      });
      break;
    }
    // Still idle with E110 clear: the drawn strip countdown must stay
    // readable and keep moving. VM timer identity stays {10,true} while the
    // host countdown runs; progress is proven by falling strip samples.
    // Live-region / `#status` text is never read as remaining time.
    assert.deepEqual(snap.timer, { minutes: 10, running: true }, 'fe0: gas timer stays running while idle');
    const remaining = countdown?.ms ?? null;
    if (remaining === null) {
      throw new Error(`fe0: timer display hidden/stalled while idle (countdown: ${JSON.stringify(countdown)}); product-bug failure`);
    }
    if (isCountdownReset(lastRemaining, remaining)) {
      throw new Error(
        `fe0: timer reset/increase while idle (${lastRemaining}ms -> ${remaining}ms); not the natural wait`,
      );
    }
    if (remaining < lastRemaining) {
      lastRemaining = remaining;
      decreaseCount += 1;
      lastProgressT = Date.now();
    } else if (Date.now() - lastProgressT > ENDING0_STALL_LIMIT_MS) {
      throw new Error(`fe0: no countdown progress for ${ENDING0_STALL_LIMIT_MS}ms (stuck at ${remaining}ms); stall failure`);
    }
    if (Date.now() - lastMilestoneT >= ENDING0_MILESTONE_MS) {
      lastMilestoneT = Date.now();
      ctx.record({
        caseStep: 'fe0-watch-milestone',
        t: lastMilestoneT,
        remainingMs: remaining,
        decreaseCount,
        countdown: countdown?.ms ?? null,
        status: status.slice(0, 120),
        timer: snap.timer,
        mapId: snap.mapId,
        e110: eventBit(snap, ENDING0_SOURCE.timerEventBit),
      });
    }
  }
  assert.ok(watchSnap, 'fe0: timeout transition observed');
  // Natural-transition identity: E110 must already be set, and the CURRENT
  // function must be F29 (the native core keeps the finished function entry
  // queued at the wait, so a wrong or missing function can never pass).
  assert.equal(
    eventBit(watchSnap, ENDING0_SOURCE.timerEventBit), 1,
    'fe0: E110 set at the natural timeout transition',
  );
  assert.equal(
    watchSnap.funcId, ENDING0_SOURCE.funcId,
    `fe0: transition function is ${watchSnap.funcId ?? 'missing'}, not F29`,
  );
  const watchElapsedMs = tTimeoutObserved - tWatchStart;
  const watchEvidence = checkTimeoutWatchEvidence({
    initialRemainingMs: receiptRemaining,
    decreaseCount,
    elapsedMs: watchElapsedMs,
    maxWatchMs,
  });
  assert.equal(watchEvidence.ok, true, `fe0: natural-wait evidence (${watchEvidence.reason ?? 'ok'})`);
  await checkpointShot(ctx, 'fe0-timeout-observed');
  ctx.record({
    caseStep: 'fe0-timeout-observed',
    mapId: watchSnap.mapId,
    funcId: watchSnap.funcId,
    wait: watchSnap.wait,
    e110: eventBit(watchSnap, ENDING0_SOURCE.timerEventBit),
    tWatchStart,
    tTimeoutObserved,
    initialRemainingMs: receiptRemaining,
    decreaseCount,
    elapsedMs: watchElapsedMs,
    earlyToleranceMs: ENDING0_EARLY_TOLERANCE_MS,
    maxWatchMs,
  });

  // Final drain DIRECTLY into the typed gameover-0 boundary with the
  // ending0-specific noter (never through driveToIdle, which must keep
  // throwing on gameover). No sightings are consumed beforehand.
  const terminal = await driveToGameoverBoundary(ctx, {
    label: 'fe0-drain',
    expectId: ENDING0_SOURCE.gameoverId,
    noteSighting: noteEnding0Sighting,
    timeoutMs: 300_000,
  });
  for (const m of terminal.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  assert.ok(terminal.endingSightings.length > 0, 'fe0: visible ending0 text sighted during drain');
  assert.ok(
    terminal.endingSightings.some((s) => s.includes(ENDING0_TEXT)),
    `fe0: exact ${ENDING0_TEXT} sighted (got: ${terminal.endingSightings.join('|')})`,
  );
  // M19 C11/F29 source identity bound to the observation: the terminal
  // must be the intended M19 route on the CURRENT function F29 (never
  // M17/M20 siblings, never M21 ending8, never a wrong/missing function),
  // with E110 set, the timer stopped, and gameover 0 pending.
  const terminalCheck = isTimeoutTerminalSnap(terminal.snap);
  assert.equal(terminalCheck.ok, true, `fe0: M19 timeout terminal identity (${terminalCheck.reason ?? 'ok'})`);
  // Running-clock binding AT the terminal (vm.js fireTimerExpiry gate
  // @vm.js:1106 throws when the clock never started): `stopped` alone also
  // means `never-started`, so the stopped terminal above proves nothing by
  // itself. The in-scope pre-expiry prefix receipt proves the SAME run's
  // room clock RAN ({minutes:10, running:true}, op-set vm.js:2782, host
  // countdown owned by timerRun.endsAt) before this terminal stopped it.
  assert.deepEqual(receipt.timer, { minutes: 10, running: true },
    'fe0: pre-expiry receipt proves the room clock ran before the stopped terminal');

  // Native automatic GO0 terminal: actually visible native canvas with the
  // hidden generic panel/zero manual offers, plus the exact current painted
  // GO0 receipt bound to the complete live identity on the SAME observation
  // (M19/GO0, typed pending, revision/generation/request/sessionToken/
  // occurrence/positive successful paint serial). There is no manual
  // terminal confirmation: the retired `다시 도전 (맵 16)` offer must stay
  // hidden (canary), and a legacy visible HTML offer alone never passes.
  // Observed only — never clicked, never forced. Targets integration with
  // source11-or-newer native helpers: against this old runtime the wait
  // rejects explicitly as native evidence unavailable (no fallback to HTML).
  const terminalUi = await awaitEnding0NativeTerminalUi(ctx, 'fe0-terminal', {
    expectId: ENDING0_SOURCE.gameoverId,
    mapId: ENDING0_SOURCE.mapId,
    timeoutMs: 30000,
  });
  assert.equal(terminalUi.canvasVisible, true, 'fe0: native canvas actually visible at GO0');
  assert.equal(terminalUi.panelVisible, false, 'fe0: obsolete generic panel hidden at GO0');
  assert.deepEqual(terminalUi.buttons, [], 'fe0: zero manual offers at the native GO0 terminal');
  assert.deepEqual(
    terminalUi.pending,
    { type: 'gameover', id: ENDING0_SOURCE.gameoverId },
    'fe0: terminal pending request',
  );
  assert.ok(
    isEnding0NativeTerminalReady(terminalUi, {
      expectId: ENDING0_SOURCE.gameoverId,
      mapId: ENDING0_SOURCE.mapId,
    }),
    'fe0: current painted GO0 receipt bound to the same-observation live identity',
  );
  await checkpointShot(ctx, 'fe0-terminal-gameover0');
  const tTerminal = Date.now();
  ctx.record({ traceStep: 'terminal-gameover0-ending0', t: tTerminal });
  assert.ok(terminalUi.inspectorFull.includes('"mapId": 19'), 'fe0: inspector shows map 19');
  assert.ok(terminalUi.inspectorFull.includes('"wait": "gameover"'), 'fe0: inspector shows gameover wait');
  // Preserve the terminal snapshot/receipt before it naturally disappears.
  // The M19/F29 receipt/identity travel separately below; the evidence
  // readback itself must be an exact substring of the FINAL M16
  // destination inspector (the runner matches it verbatim against its own
  // end-of-run terminal capture), never fabricated receipt prose and never
  // a historical M19 excerpt once the final map has changed.
  const terminalReceipt = terminalUi.receipt;
  const terminalIdentity = terminalUi.identity;

  // Native automatic resolution to the existing retry destination M16: wait
  // by observation only (no manual key/click to finish), then record the
  // current destination, stopped gas, and a bounded stable-destination /
  // no-second-GO-occurrence observation separately.
  const { destination, stable } = await awaitEnding0RetryDestination(ctx, 'fe0-retry', {
    mapId: ENDING0_RETRY_MAP,
    timeoutMs: 120000,
    stableMs: 1000,
  });
  if (!mapsSeen.includes(destination.mapId)) mapsSeen.push(destination.mapId);
  if (!mapsSeen.includes(stable.mapId)) mapsSeen.push(stable.mapId);
  assert.equal(destination.mapId, ENDING0_RETRY_MAP, 'fe0: automatic retry destination is M16');
  assert.equal(stable.mapId, ENDING0_RETRY_MAP, 'fe0: retry destination M16 stable');
  const destInspector = await readEnding0DestinationInspector(page);
  const readback = ending0DestinationReadback(destInspector.inspectorFull, stable);
  ctx.record({
    caseStep: 'fe0-retry-destination',
    mapId: stable.mapId,
    wait: stable.wait,
    timer: stable.timer,
    destinationWait: destination.wait,
    readback,
  });

  // Read-only profile proof: ending0 bit0 newly set, every other bit
  // preserved; unexpected bits fail instead of passing.
  const storeAfter = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeAfter.present, true, 'fe0: profile persisted');
  assert.equal(storeAfter.parseError ?? null, null, 'fe0: end profile parses');
  const afterBank = storeAfter.value?.endings;
  const transition = isEnding0ProfileTransition(beforeBank, afterBank);
  assert.equal(transition.ok, true, `fe0: ending0 bit0 newly set, others preserved (${transition.reason ?? 'ok'})`);
  ctx.record({ case: 'fresh-ending0-timeout-native', mapsSeen, ending: 0, beforeBank, afterBank });
  const storeEvidence = {
    key: 'roomofprey.profile',
    path: 'endings.0',
    encoding: 'native-ending-bank',
    bitMask: 1,
    // The runner's authoritative start snapshot is taken before the page
    // boots; a fresh context therefore has no profile key at all. The
    // in-page gate above reads after boot, where the app's normal default
    // profile already exists as [0,0,0], so declaring that byte here would
    // contradict the runner-observed absent start and reject the evidence.
    // The runner independently enforces the absent/zero ending0 bit at start.
    after: afterBank[0],
  };
  return {
    coverage: {
      maps: [...new Set(mapsSeen)],
      endings: [0],
      features: ['first-chapter', 'gas-timeout', 'ending0'],
    },
    mapsSeen,
    endingEvidence: [{
      ending: 0,
      newgame: {
        action: 'native title rows on title for a fresh timeout run (splash -> main game start -> new fresh -> yes), then the unchanged first-chapter prefix to M19 idle and the natural 10-minute gas expiry',
        trace: [
          { step: 'fresh-ending0-newgame-start', t: tNewgame },
          { step: 'fresh-ending0-timeout-observed', t: tTimeoutObserved },
          { step: 'terminal-gameover0-ending0', t: tTerminal },
        ],
      },
      terminal: {
        readback,
        boundary: 'gameover-ending0-native-auto',
        receipt: terminalReceipt,
        identity: terminalIdentity,
        retryDestination: {
          mapId: stable.mapId,
          wait: stable.wait,
          timer: stable.timer ?? null,
        },
      },
      store: storeEvidence,
    }],
  };
}
