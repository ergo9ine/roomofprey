/** Pack 6 frame-continuity trace analysis (headless tests; imports nothing).
 *
 * Pure parsers for the `canvas.dataset` strings the page publishes each guest
 * tick, a pixel-diff helper, and a temporal analyzer that flags 1-2 tick
 * A-B-A flickers, camera/uid0 mismatches, camera oscillations, HUD art drops,
 * field-art regressions and canvas resizes over a captured frame trace.
 * The browser helpers run inside the page through the caller-supplied `page`
 * object (addInitScript/evaluate); this module itself never imports a browser
 * driver or touches the DOM.
 */

/** Finite number or null (numeric strings accepted, ''/missing rejected). */
const fnum = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Finite number or the fallback (0 unless overridden). */
const numOr = (v, dflt = 0) => {
  const n = fnum(v);
  return n === null ? dflt : n;
};

/**
 * `rop6Tick` is `${tkRun}/${periodMs}/${forgiven}/${suspends}`.
 * @param {unknown} raw dataset value
 * @returns {number | null} integer tick run (>= 0) or null
 */
export function parseRop6TickIndex(raw) {
  if (typeof raw === 'number') return Number.isInteger(raw) && raw >= 0 ? raw : null;
  if (typeof raw !== 'string') return null;
  const head = raw.split('/')[0].trim();
  if (!/^\d+$/.test(head)) return null;
  const n = Number(head);
  return Number.isSafeInteger(n) ? n : null;
}

/**
 * `rop6FieldCam` is `${x},${y}` (signed ints). Accepts a parsed {x, y} too.
 * @param {unknown} raw dataset value or parsed camera
 * @returns {{ x: number, y: number } | null}
 */
export function parseRop6Cam(raw) {
  if (raw && typeof raw === 'object') {
    const x = fnum(raw.x);
    const y = fnum(raw.y);
    return x === null || y === null ? null : { x: Math.trunc(x), y: Math.trunc(y) };
  }
  const m = /^(-?\d+),(-?\d+)$/.exec(String(raw ?? '').trim());
  return m ? { x: Number(m[1]), y: Number(m[2]) } : null;
}

/** One already-parsed uid entry -> the 8-field shape, or null when unusable. */
const normUidEntry = (e) => {
  if (!e || typeof e !== 'object') return null;
  const uid = fnum(e.uid);
  const x = fnum(e.x);
  const y = fnum(e.y);
  if (uid === null || x === null || y === null) return null;
  return {
    uid, set: fnum(e.set) ?? 0, motion: fnum(e.motion) ?? 0, x, y,
    drawn: fnum(e.drawn) ?? 0, parts: fnum(e.parts) ?? 0, cut: fnum(e.cut) ?? 0,
  };
};

/**
 * `rop6FieldUids` is semicolon-joined
 * `${uid}:${set}:${motion}:${x},${y}:${drawn}/${parts}:${cut}` (x,y before
 * drawn/parts, cut last). Malformed entries are skipped. Accepts an
 * already-parsed array too.
 * @param {unknown} raw dataset value or parsed entries
 * @returns {{ uid: number, set: number, motion: number, x: number, y: number, drawn: number, parts: number, cut: number }[]}
 */
export function parseRop6FieldUids(raw) {
  if (Array.isArray(raw)) return raw.map(normUidEntry).filter(Boolean);
  if (typeof raw !== 'string') return [];
  const out = [];
  for (const tok of raw.split(';')) {
    const m = /^(\d+):(-?\d+):(-?\d+):(-?\d+),(-?\d+):(\d+)\/(\d+):(-?\d+)$/.exec(tok.trim());
    if (!m) continue;
    out.push({ uid: +m[1], set: +m[2], motion: +m[3], x: +m[4], y: +m[5], drawn: +m[6], parts: +m[7], cut: +m[8] });
  }
  return out;
}

/**
 * The live uid 0 sprite (the field camera anchor) from `rop6FieldUids`.
 * @param {unknown} raw dataset value or parsed entries
 * @returns {{ uid: number, set: number, motion: number, x: number, y: number, drawn: number, parts: number, cut: number } | null}
 */
export function parseRop6Uid0(raw) {
  return parseRop6FieldUids(raw).find((e) => e.uid === 0) || null;
}

/** Parsed uids from a raw string, a parsed array, or a single entry object. */
const normUidsList = (v) => {
  if (Array.isArray(v) || typeof v === 'string') return parseRop6FieldUids(v);
  const e = normUidEntry(v);
  return e ? [e] : [];
};

/** The uid 0 entry from any accepted uids shape, or null. */
const normUid0 = (v) => normUidsList(v).find((e) => e.uid === 0) || null;

/**
 * `rop6HudArt` is `${drawn}/${total}`. Accepts a parsed object too.
 * @param {unknown} raw dataset value or parsed HUD art counters
 * @returns {{ drawn: number, total: number } | null}
 */
export function parseRop6HudArt(raw) {
  if (raw && typeof raw === 'object') {
    const drawn = fnum(raw.drawn);
    const total = fnum(raw.total);
    return drawn === null || total === null ? null : { drawn: Math.trunc(drawn), total: Math.trunc(total) };
  }
  const m = /^(\d+)\/(\d+)$/.exec(String(raw ?? '').trim());
  return m ? { drawn: Number(m[1]), total: Number(m[2]) } : null;
}

/**
 * `rop6FaStats` is colon-delimited
 * `field:N:partial:N:blank:N:cover:N:coverPartial:N:hold:a,b:late:c,d`.
 * Returns the five leading counters. Accepts a parsed object too (partial
 * and blank are required there; the remaining counters default to 0).
 * @param {unknown} raw dataset value or parsed counters
 * @returns {{ field: number, partial: number, blank: number, cover: number, coverPartial: number } | null}
 */
export function parseRop6FaStats(raw) {
  if (raw && typeof raw === 'object') {
    const partial = fnum(raw.partial);
    const blank = fnum(raw.blank);
    if (partial === null || blank === null) return null;
    const five = (v) => Math.trunc(fnum(v) ?? 0);
    return {
      field: five(raw.field), partial: Math.trunc(partial), blank: Math.trunc(blank),
      cover: five(raw.cover), coverPartial: five(raw.coverPartial),
    };
  }
  const m = /^field:(\d+):partial:(\d+):blank:(\d+):cover:(\d+):coverPartial:(\d+)(?::|$)/.exec(String(raw ?? '').trim());
  return m ? { field: +m[1], partial: +m[2], blank: +m[3], cover: +m[4], coverPartial: +m[5] } : null;
}

/**
 * `rop6Banner` is `${state}:${alpha}`, or '' while no banner is up.
 * Accepts a parsed object too.
 * @param {unknown} raw dataset value or parsed banner
 * @returns {{ state: string, alpha: number } | null}
 */
export function parseRop6Banner(raw) {
  if (raw && typeof raw === 'object') {
    const alpha = fnum(raw.alpha);
    return typeof raw.state === 'string' && raw.state !== '' && alpha !== null
      ? { state: raw.state, alpha }
      : null;
  }
  const m = /^([^:]+):(-?\d+(?:\.\d+)?)$/.exec(String(raw ?? '').trim());
  return m ? { state: m[1], alpha: Number(m[2]) } : null;
}

/**
 * Compare two RGBA buffers pixel by pixel with a plain index loop (alpha is
 * ignored). A pixel counts as changed when any RGB channel differs by more
 * than pixelTol. Missing or wrong-length buffers report zero changes.
 * @param {Uint8Array | Uint8ClampedArray | null | undefined} a first buffer
 * @param {Uint8Array | Uint8ClampedArray | null | undefined} b second buffer
 * @param {number} w frame width in pixels
 * @param {number} h frame height in pixels
 * @param {{ pixelTol?: number }} [opts]
 * @returns {{ changedPx: number, totalPx: number, pct: number, bbox: { x: number, y: number, w: number, h: number } | null }}
 */
export function frameDiffStats(a, b, w, h, { pixelTol = 12 } = {}) {
  const totalPx = w * h;
  if (!a || !b || a.length !== totalPx * 4 || b.length !== totalPx * 4) {
    return { changedPx: 0, totalPx, pct: 0, bbox: null };
  }
  const tol = pixelTol === null || pixelTol === undefined ? 12 : pixelTol;
  let changedPx = 0;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y += 1) {
    const row = y * w * 4;
    for (let x = 0; x < w; x += 1) {
      const o = row + x * 4;
      if (Math.abs(a[o] - b[o]) > tol || Math.abs(a[o + 1] - b[o + 1]) > tol || Math.abs(a[o + 2] - b[o + 2]) > tol) {
        changedPx += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return {
    changedPx,
    totalPx,
    pct: totalPx > 0 ? (changedPx / totalPx) * 100 : 0,
    bbox: changedPx === 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 },
  };
}

/** Waits as trimmed tokens (comma string, array, or anything else -> []). */
const normWaitsTokens = (v) => {
  if (Array.isArray(v)) return v.map((t) => String(t).trim()).filter(Boolean);
  if (typeof v === 'string') return v.split(',').map((t) => t.trim()).filter(Boolean);
  return [];
};

/** Field zoom as a number; missing/non-numeric defaults to 100. */
const normZoom = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 100;
  if (typeof v === 'string') {
    const n = fnum(v);
    return n === null ? 100 : n;
  }
  return 100;
};

/** Canvas CSS rect as numbers (missing rect reads as all zeros). */
const normRectOf = (f) => {
  const r = f && typeof f === 'object' ? f.rect : null;
  if (!r || typeof r !== 'object') return { x: 0, y: 0, w: 0, h: 0 };
  return { x: numOr(r.x), y: numOr(r.y), w: numOr(r.w), h: numOr(r.h) };
};

/**
 * One trace frame normalized for the analyzer. Raw dataset strings (browser
 * capture) and already-parsed values (unit tests) are both accepted: cam as
 * {x, y} or string, uids as parsed array or string, hudArt/faStats as object
 * or string, zoom as number or numeric string.
 */
const normFrame = (raw) => {
  const f = raw && typeof raw === 'object' ? raw : {};
  const w = Number(f.w);
  const h = Number(f.h);
  const rgba = f.rgba ?? null;
  const rgbaValid = Number.isFinite(w) && Number.isFinite(h) && rgba !== null && rgba !== undefined
    && typeof rgba.length === 'number' && rgba.length === w * h * 4;
  return {
    f,
    tick: f.tick ?? null,
    phase: f.phase === null || f.phase === undefined ? '' : String(f.phase),
    state: f.state === null || f.state === undefined ? '' : String(f.state),
    blockKey: f.block === null || f.block === undefined ? '' : String(f.block),
    menuKey: f.menuScreen === null || f.menuScreen === undefined ? '' : String(f.menuScreen),
    mmKey: f.mainmenuScreen === null || f.mainmenuScreen === undefined ? '' : String(f.mainmenuScreen),
    waitsTokens: normWaitsTokens(f.waits),
    cam: parseRop6Cam(f.cam),
    uid0: normUid0(f.uids),
    zoom: normZoom(f.zoom),
    hudArt: parseRop6HudArt(f.hudArt),
    faStats: parseRop6FaStats(f.faStats),
    coverActive: Boolean(f.cover),
    menuActive: Boolean(f.menuScreen),
    fire: f.fire === null || f.fire === undefined ? '' : String(f.fire),
    cw: numOr(f.cw),
    ch: numOr(f.ch),
    rect: normRectOf(f),
    scrollX: numOr(f.scrollX),
    scrollY: numOr(f.scrollY),
    w, h, rgba, rgbaValid,
  };
};

/**
 * Analyze a captured guest-tick trace for frame-continuity defects.
 *
 * Frame shape (fields may be null/undefined/empty): { tick, seq, phase,
 * state, block, waits, cam, uids, zoom, hudArt, faStats, banner, cover,
 * menuScreen, mainmenu, mainmenuScreen, entryGuide, text, fire, cw, ch,
 * rect: {x, y, w, h}, scrollX, scrollY, w, h, rgba }. Raw dataset strings
 * and parsed values are both accepted (see normFrame).
 * @param {object[]} frames captured frames in tick order
 * @param {{ pixelTol?: number, minChangedPx?: number, maxReturnPx?: number, minBboxArea?: number, camTolerance?: number }} [opts]
 * @returns {{ abaFlickers: object[], camMismatches: object[], camOscillations: object[], hudDrops: object[], faRegressions: object[], canvasResizes: object[], summary: object }}
 */
export function analyzeGuestTickTrace(frames, opts = {}) {
  const {
    pixelTol = 12, minChangedPx = 220, maxReturnPx = 40, minBboxArea = 250, camTolerance = 0,
  } = opts || {};
  const list = Array.isArray(frames) ? frames : [];
  const norm = list.map(normFrame);
  const n = norm.length;

  const abaFlickers = [];
  const camMismatches = [];
  const camOscillations = [];
  const hudDrops = [];
  const faRegressions = [];
  const canvasResizes = [];

  // 1. ABA/ABBA flickers: the picture changes for 1-2 ticks, then returns.
  // Start and end frames share phase/state/block/menu screens; every frame
  // in the window is cover-free with matching w/h and valid rgba. A flagged
  // abba claims its interior frames so they are not reported a second time.
  const bboxArea = (b) => (b ? b.w * b.h : 0);
  const diffAt = (p, q) => frameDiffStats(norm[p].rgba, norm[q].rgba, norm[p].w, norm[p].h, { pixelTol });
  const sharesWindowKeys = (x, y) => x.phase === y.phase && x.state === y.state && x.blockKey === y.blockKey
    && x.menuKey === y.menuKey && x.mmKey === y.mmKey;
  const windowClean = (lo, hi) => {
    const head = norm[lo];
    for (let k = lo; k <= hi; k += 1) {
      const it = norm[k];
      if (it.coverActive || !it.rgbaValid || it.w !== head.w || it.h !== head.h) return false;
    }
    return true;
  };
  const flickerRecord = (kind, lo, hi, ab, ar) => ({
    kind,
    phase: norm[lo].phase,
    startTick: norm[lo].tick,
    endTick: norm[hi].tick,
    state: norm[lo].state,
    block: norm[lo].f.block ?? null,
    waits: norm[lo].f.waits ?? '',
    changedPx: ab.changedPx,
    returnPx: ar.changedPx,
    bbox: ab.bbox,
  });
  const claimedInteriors = new Set();
  for (let i = 0; i < n; i += 1) {
    if (claimedInteriors.has(i)) continue;
    let flaggedAbba = false;
    if (i + 3 < n && sharesWindowKeys(norm[i], norm[i + 3]) && windowClean(i, i + 3)) {
      const ab = diffAt(i, i + 1);
      if (ab.changedPx >= minChangedPx && bboxArea(ab.bbox) >= minBboxArea) {
        const ab2 = diffAt(i, i + 2);
        if (ab2.changedPx >= minChangedPx && bboxArea(ab2.bbox) >= minBboxArea) {
          const ar = diffAt(i, i + 3);
          if (ar.changedPx <= maxReturnPx) {
            abaFlickers.push(flickerRecord('abba', i, i + 3, ab, ar));
            claimedInteriors.add(i + 1);
            claimedInteriors.add(i + 2);
            flaggedAbba = true;
          }
        }
      }
    }
    if (flaggedAbba) continue;
    if (i + 2 < n && sharesWindowKeys(norm[i], norm[i + 2]) && windowClean(i, i + 2)) {
      const ab = diffAt(i, i + 1);
      if (ab.changedPx >= minChangedPx && bboxArea(ab.bbox) >= minBboxArea) {
        const ar = diffAt(i, i + 2);
        if (ar.changedPx <= maxReturnPx) abaFlickers.push(flickerRecord('aba', i, i + 2, ab, ar));
      }
    }
  }

  // 2/4/5/6. Per-frame checks in one pass. The resize check runs in every
  // state (first frame of each phase is the exempt entry transition); the
  // play checks stop at the state gate. The HUD latch and the faStats
  // baselines live across phases and reset only outside play (HUD only).
  let hudComplete = false;
  let basePartial = null;
  let baseBlank = null;
  const prevByPhase = new Map();
  for (const it of norm) {
    const block = it.f.block ?? null;
    if (prevByPhase.has(it.phase)) {
      const prev = prevByPhase.get(it.phase);
      const resized = it.cw !== prev.cw || it.ch !== prev.ch
        || Math.abs(it.rect.w - prev.rect.w) > 1 || Math.abs(it.rect.h - prev.rect.h) > 1
        || Math.abs(it.scrollX - prev.scrollX) > 1 || Math.abs(it.scrollY - prev.scrollY) > 1;
      if (resized) {
        canvasResizes.push({
          phase: it.phase,
          tick: it.tick,
          prev: { cw: prev.cw, ch: prev.ch, rect: { ...prev.rect }, scrollX: prev.scrollX, scrollY: prev.scrollY },
          cur: { cw: it.cw, ch: it.ch, rect: { ...it.rect }, scrollX: it.scrollX, scrollY: it.scrollY },
        });
      }
    }
    prevByPhase.set(it.phase, it);

    if (it.state !== 'play') { hudComplete = false; continue; }

    // 2. Camera vs the uid0 anchor (uid0 sits at -cam at zoom 100).
    if (it.cam && it.uid0 && (it.zoom === null || it.zoom === 100) && !it.coverActive && it.uid0.drawn > 0) {
      if (Math.abs(it.uid0.x - (-it.cam.x)) > camTolerance || Math.abs(it.uid0.y - (-it.cam.y)) > camTolerance) {
        camMismatches.push({ phase: it.phase, tick: it.tick, block, cam: it.cam, uid0: it.uid0 });
      }
    }

    // 4. HUD art drops after reaching complete (menu frames neither earn
    // the latch nor record a drop).
    if (!it.menuActive && it.hudArt && it.hudArt.total > 0) {
      if (it.hudArt.drawn === it.hudArt.total) hudComplete = true;
      else if (hudComplete && it.hudArt.drawn < it.hudArt.total) {
        hudDrops.push({ phase: it.phase, tick: it.tick, block, hudArt: it.hudArt });
      }
    }

    // 5. Field-art counter regressions: partial/blank count bad draws, so
    // an INCREASE over the previous play value is the regression. The
    // baseline tracks the last seen play value (a decrease just resets it).
    const fa = it.faStats;
    if (fa) {
      if (basePartial === null) basePartial = fa.partial;
      else if (fa.partial > basePartial) {
        faRegressions.push({ phase: it.phase, tick: it.tick, block, kind: 'partial', prev: basePartial, cur: fa.partial, uid0: it.uid0 });
        basePartial = fa.partial;
      } else if (fa.partial < basePartial) basePartial = fa.partial;
      if (baseBlank === null) baseBlank = fa.blank;
      else if (fa.blank > baseBlank) {
        faRegressions.push({ phase: it.phase, tick: it.tick, block, kind: 'blank', prev: baseBlank, cur: fa.blank, uid0: it.uid0 });
        baseBlank = fa.blank;
      } else if (fa.blank < baseBlank) baseBlank = fa.blank;
    }
    if (!it.coverActive && it.uid0 && it.uid0.parts > 0 && it.uid0.drawn < it.uid0.parts) {
      faRegressions.push({ phase: it.phase, tick: it.tick, block, kind: 'uid0-partial', prev: it.uid0.parts, cur: it.uid0.drawn, uid0: it.uid0 });
    }
  }

  // 3. Camera direction reversals across adjacent frames while tracking the
  // field (waits field) or panning (phase pan). Pan-fired steps break the
  // chain; phase/state/block changes and missing cameras reset tracking.
  let osc = null;
  for (const it of norm) {
    const gate = it.waitsTokens.includes('field') || it.phase.includes('pan');
    if (it.state !== 'play' || !gate || !it.cam) { osc = null; continue; }
    if (!osc || osc.phase !== it.phase || osc.blockKey !== it.blockKey) {
      osc = { phase: it.phase, blockKey: it.blockKey, prevPrevCam: null, prevCam: it.cam, prevDx: null, prevDy: null, prevFire: it.fire };
      continue;
    }
    const dx = it.cam.x - osc.prevCam.x;
    const dy = it.cam.y - osc.prevCam.y;
    if (it.fire.startsWith('pan:') || osc.prevFire.startsWith('pan:')) {
      osc.prevPrevCam = osc.prevCam;
      osc.prevCam = it.cam;
      osc.prevDx = null;
      osc.prevDy = null;
      osc.prevFire = it.fire;
      continue;
    }
    const flippedX = dx !== 0 && osc.prevDx !== null && osc.prevDx !== 0 && osc.prevDx * dx < 0;
    const flippedY = dy !== 0 && osc.prevDy !== null && osc.prevDy !== 0 && osc.prevDy * dy < 0;
    if ((flippedX || flippedY) && osc.prevPrevCam) {
      camOscillations.push({
        phase: it.phase, tick: it.tick, block: it.f.block ?? null,
        prevCam: osc.prevPrevCam, curCam: osc.prevCam, nextCam: it.cam,
      });
    }
    osc.prevPrevCam = osc.prevCam;
    osc.prevCam = it.cam;
    osc.prevDx = dx;
    osc.prevDy = dy;
    osc.prevFire = it.fire;
  }

  // 7. Summary: totals, ordered phases, and per-phase counts.
  const phases = [];
  const phaseSeen = new Set();
  const byPhase = {};
  const globalTicks = new Set();
  const ticksByPhase = new Map();
  for (const it of norm) {
    if (!phaseSeen.has(it.phase)) {
      phaseSeen.add(it.phase);
      phases.push(it.phase);
      byPhase[it.phase] = {
        frames: 0, uniqueTicks: 0, abaFlickerCount: 0, camMismatchCount: 0,
        camOscillationCount: 0, hudDropCount: 0, faRegressionCount: 0, canvasResizeCount: 0,
      };
      ticksByPhase.set(it.phase, new Set());
    }
    byPhase[it.phase].frames += 1;
    if (it.tick !== null && it.tick !== undefined && it.tick !== '') {
      globalTicks.add(it.tick);
      ticksByPhase.get(it.phase).add(it.tick);
    }
  }
  for (const [phase, set] of ticksByPhase) byPhase[phase].uniqueTicks = set.size;
  const bumpPhase = (list, key) => {
    for (const r of list) {
      const entry = byPhase[r.phase];
      if (entry) entry[key] += 1;
    }
  };
  bumpPhase(abaFlickers, 'abaFlickerCount');
  bumpPhase(camMismatches, 'camMismatchCount');
  bumpPhase(camOscillations, 'camOscillationCount');
  bumpPhase(hudDrops, 'hudDropCount');
  bumpPhase(faRegressions, 'faRegressionCount');
  bumpPhase(canvasResizes, 'canvasResizeCount');

  const summary = {
    totalFrames: n,
    uniqueTicks: globalTicks.size,
    phases,
    abaFlickerCount: abaFlickers.length,
    camMismatchCount: camMismatches.length,
    camOscillationCount: camOscillations.length,
    hudDropCount: hudDrops.length,
    faRegressionCount: faRegressions.length,
    canvasResizeCount: canvasResizes.length,
    byPhase,
  };
  return { abaFlickers, camMismatches, camOscillations, hudDrops, faRegressions, canvasResizes, summary };
}

/**
 * Compact one-line / short multi-line summary of an analysis for assertion
 * messages: frame/tick/phase totals and category counts on the first line,
 * then up to two sample entries per non-empty failure category.
 * @param {object} analysis result of analyzeGuestTickTrace
 * @returns {string}
 */
export function formatContinuitySummary(analysis) {
  if (!analysis || typeof analysis !== 'object') return 'continuity: no analysis';
  const sum = analysis.summary && typeof analysis.summary === 'object' ? analysis.summary : {};
  const listOf = (k) => (Array.isArray(analysis[k]) ? analysis[k] : []);
  const aba = listOf('abaFlickers');
  const cmm = listOf('camMismatches');
  const osc = listOf('camOscillations');
  const hud = listOf('hudDrops');
  const fa = listOf('faRegressions');
  const rsz = listOf('canvasResizes');
  const cnt = (list, key) => (list.length > 0 ? list.length : (typeof sum[key] === 'number' ? sum[key] : 0));
  const v = (x) => (x === null || x === undefined || x === '' ? '-' : String(x));
  const camTxt = (c) => (c && typeof c === 'object' ? `${v(c.x)},${v(c.y)}` : '-');
  const boxTxt = (b) => (b && typeof b === 'object' ? `${v(b.x)},${v(b.y)} ${v(b.w)}x${v(b.h)}` : '-');
  const phasesTxt = Array.isArray(sum.phases) && sum.phases.length > 0 ? sum.phases.join(',') : '-';
  const lines = [
    `continuity frames=${v(sum.totalFrames)} ticks=${v(sum.uniqueTicks)} phases=${phasesTxt}`
    + ` aba=${cnt(aba, 'abaFlickerCount')} camMismatch=${cnt(cmm, 'camMismatchCount')} camOsc=${cnt(osc, 'camOscillationCount')}`
    + ` hudDrop=${cnt(hud, 'hudDropCount')} faRegression=${cnt(fa, 'faRegressionCount')} resize=${cnt(rsz, 'canvasResizeCount')}`,
  ];
  aba.slice(0, 2).forEach((r) => lines.push(
    `  aba[${v(r.kind)}] ${v(r.phase)} tick ${v(r.startTick)}->${v(r.endTick)} state=${v(r.state)} block=${v(r.block)} waits=${v(r.waits)} changed=${v(r.changedPx)} return=${v(r.returnPx)} bbox=${boxTxt(r.bbox)}`));
  cmm.slice(0, 2).forEach((r) => lines.push(
    `  camMismatch ${v(r.phase)} tick ${v(r.tick)} block=${v(r.block)} cam=${camTxt(r.cam)} uid0=${camTxt(r.uid0)}`));
  osc.slice(0, 2).forEach((r) => lines.push(
    `  camOsc ${v(r.phase)} tick ${v(r.tick)} block=${v(r.block)} prev=${camTxt(r.prevCam)} cur=${camTxt(r.curCam)} next=${camTxt(r.nextCam)}`));
  hud.slice(0, 2).forEach((r) => lines.push(
    `  hudDrop ${v(r.phase)} tick ${v(r.tick)} block=${v(r.block)} hudArt=${r.hudArt ? `${v(r.hudArt.drawn)}/${v(r.hudArt.total)}` : '-'}`));
  fa.slice(0, 2).forEach((r) => lines.push(
    `  faRegression ${v(r.phase)} tick ${v(r.tick)} block=${v(r.block)} kind=${v(r.kind)} ${v(r.prev)}->${v(r.cur)}${r.uid0 ? ` uid0=${v(r.uid0.drawn)}/${v(r.uid0.parts)}` : ''}`));
  rsz.slice(0, 2).forEach((r) => {
    const p = r.prev || {};
    const c = r.cur || {};
    lines.push(`  resize ${v(r.phase)} tick ${v(r.tick)} cw/ch ${v(p.cw)}x${v(p.ch)}->${v(c.cw)}x${v(c.ch)} rect ${boxTxt(p.rect)}->${boxTxt(c.rect)} scroll ${v(p.scrollX)},${v(p.scrollY)}->${v(c.scrollX)},${v(c.scrollY)}`);
  });
  return lines.join('\n');
}

/**
 * Install the per-tick frame sampler as an init script (runs before page
 * scripts on every navigation). One frame is captured per guest tick (with
 * a 33ms fallback while the tick counter is unreadable), downscaled to
 * sampleW x sampleH and stored base64-encoded with the dataset snapshot.
 * @param {object} page caller-supplied page with addInitScript
 * @param {{ sampleW?: number, sampleH?: number, maxFrames?: number }} [opts]
 * @returns {Promise<void>}
 */
export async function installFrameContinuityMonitor(page, { sampleW = 160, sampleH = 96, maxFrames = 700 } = {}) {
  await page.addInitScript(({ sampleW, sampleH, maxFrames }) => {
    if (window.__rop6FcMonitor) return;
    const mon = { phase: '', frames: [], lastTick: null, lastFallbackAt: 0, dropped: 0, err: null, active: true };
    window.__rop6FcMonitor = mon;
    const off = document.createElement('canvas');
    off.width = sampleW;
    off.height = sampleH;
    const ctx = off.getContext('2d', { willReadFrequently: true });
    const encodeB64 = (bytes) => {
      let bin = '';
      for (let o = 0; o < bytes.length; o += 0x8000) {
        bin += String.fromCharCode.apply(null, bytes.subarray(o, o + 0x8000));
      }
      return btoa(bin);
    };
    const step = () => {
      if (!mon.active) return;
      requestAnimationFrame(step);
      try {
        const c = document.getElementById('game');
        if (!c || !ctx) return;
        const d = c.dataset || {};
        let tick = null;
        const head = String(d.rop6Tick || '').split('/')[0];
        if (head) {
          const parsedTick = Number(head);
          if (Number.isInteger(parsedTick) && parsedTick >= 0) tick = parsedTick;
        }
        const now = Date.now();
        let capture = false;
        if (tick !== null && tick !== mon.lastTick) capture = true;
        else if (tick === null && c.width > 0 && c.height > 0 && now - mon.lastFallbackAt >= 33) capture = true;
        if (!capture) return;
        if (tick !== null) mon.lastTick = tick;
        else mon.lastFallbackAt = now;
        if (mon.frames.length >= maxFrames) { mon.dropped += 1; return; }
        ctx.drawImage(c, 0, 0, sampleW, sampleH);
        const img = ctx.getImageData(0, 0, sampleW, sampleH);
        const b64 = encodeB64(new Uint8Array(img.data.buffer));
        const r = c.getBoundingClientRect();
        mon.frames.push({
          tick, seq: mon.frames.length, phase: mon.phase,
          state: d.rop6State || '', block: d.rop6Block || '', waits: d.rop6Waits || '',
          cam: d.rop6FieldCam || '', uids: d.rop6FieldUids || '', zoom: d.rop6FieldZoom || '',
          hudArt: d.rop6HudArt || '', faStats: d.rop6FaStats || '', banner: d.rop6Banner || '',
          cover: d.rop6Cover || '', menuScreen: d.rop6MenuScreen || '',
          mainmenu: d.rop6Mainmenu || '', mainmenuScreen: d.rop6MainmenuScreen || '',
          entryGuide: d.rop6EntryGuide || '', text: d.rop6Text || '', fire: d.rop6Fire || '',
          cw: c.width || 0, ch: c.height || 0,
          rect: { x: r.x, y: r.y, w: r.width, h: r.height },
          scrollX: window.scrollX || 0, scrollY: window.scrollY || 0,
          w: sampleW, h: sampleH, b64,
        });
      } catch (err) {
        mon.err = err && err.message ? String(err.message) : String(err);
      }
    };
    requestAnimationFrame(step);
  }, { sampleW, sampleH, maxFrames });
}

/**
 * Tag subsequently captured frames with a test phase name.
 * @param {object} page caller-supplied page with evaluate
 * @param {unknown} phase phase label (stringified)
 * @returns {Promise<void>}
 */
export async function markContinuityPhase(page, phase) {
  await page.evaluate((p) => { if (window.__rop6FcMonitor) window.__rop6FcMonitor.phase = p; }, String(phase));
}

/**
 * Clear the captured trace and counters, and set the current phase.
 * @param {object} page caller-supplied page with evaluate
 * @param {unknown} [phase] phase label (stringified)
 * @returns {Promise<void>}
 */
export async function resetContinuityMonitor(page, phase = '') {
  await page.evaluate((p) => {
    const mon = window.__rop6FcMonitor;
    if (!mon) return;
    mon.frames.length = 0;
    mon.lastTick = null;
    mon.lastFallbackAt = 0;
    mon.dropped = 0;
    mon.err = null;
    mon.phase = p;
  }, String(phase));
}

/**
 * Pull the captured trace, decode each frame's sampled pixels from base64
 * into `rgba` (the `b64` field is dropped), and analyze the trace.
 * @param {object} page caller-supplied page with evaluate
 * @param {object} [analyzeOpts] forwarded to analyzeGuestTickTrace
 * @returns {Promise<{ frames: object[], dropped: number, err: string | null, analysis: object }>}
 */
export async function collectContinuityTrace(page, analyzeOpts = {}) {
  const snap = await page.evaluate(() => {
    const mon = window.__rop6FcMonitor;
    if (!mon) return { frames: [], dropped: 0, err: 'monitor-not-installed' };
    return { frames: mon.frames, dropped: mon.dropped, err: mon.err };
  });
  const rawFrames = snap && Array.isArray(snap.frames) ? snap.frames : [];
  const frames = rawFrames.map((f) => {
    const { b64, ...rest } = f && typeof f === 'object' ? f : {};
    const rgba = b64 ? new Uint8Array(Buffer.from(f.b64, 'base64')) : new Uint8Array(0);
    return { ...rest, rgba };
  });
  const analysis = analyzeGuestTickTrace(frames, analyzeOpts || {});
  return {
    frames,
    dropped: snap && typeof snap.dropped === 'number' ? snap.dropped : 0,
    err: snap ? (snap.err ?? null) : null,
    analysis,
  };
}
