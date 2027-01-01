/** Generalized frame-continuity analysis (parity suite, Method 5 core).
 *
 * Pure ESM (zero Node/DOM imports): pixel-diff and near-uniform helpers, a
 * plain index loop throughout, parsers for camera / HUD-art / field-art
 * counters, and a temporal analyzer that flags A-B-A flickers, camera
 * oscillations and returns, blank frames, art drops, canvas resizes, and
 * catch-correlated anomaly ticks over a normalized frame trace. Naming and
 * concepts follow tests/headless/lib/rop6-frame-continuity.mjs (read-only
 * reference; this module does not import it).
 *
 * Expected frame shape (all fields optional): { seq, ts, phase, w, h, rgba,
 * cw, ch, rect: { x, y, w, h }, drawCalls, texUploads, dataset, cam,
 * inspectorCam }. `rgba` may be a Uint8Array/Uint8ClampedArray/plain array,
 * or be carried base64-encoded as `rgbaB64`/`b64` (decoded here).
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
 * Camera as integers from a {x, y} object or an "x,y" string (signed,
 * fractional parts truncate). Anything else reads as null.
 * @param {unknown} raw dataset value or parsed camera
 * @returns {{ x: number, y: number } | null}
 */
export function parseCamValue(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const x = fnum(raw.x);
    const y = fnum(raw.y);
    return x === null || y === null ? null : { x: Math.trunc(x), y: Math.trunc(y) };
  }
  if (typeof raw !== 'string') return null;
  const parts = raw.trim().split(',');
  if (parts.length !== 2) return null;
  const x = fnum(parts[0]);
  const y = fnum(parts[1]);
  return x === null || y === null ? null : { x: Math.trunc(x), y: Math.trunc(y) };
}

/**
 * Art counter as integers from a {drawn, total} object or a "drawn/total"
 * string. Negative counters read as null.
 * @param {unknown} raw dataset value or parsed art counter
 * @returns {{ drawn: number, total: number } | null}
 */
export function parseArtCounter(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const drawn = fnum(raw.drawn);
    const total = fnum(raw.total);
    if (drawn === null || total === null) return null;
    const d = Math.trunc(drawn);
    const t = Math.trunc(total);
    return d < 0 || t < 0 ? null : { drawn: d, total: t };
  }
  if (typeof raw !== 'string') return null;
  const parts = raw.trim().split('/');
  if (parts.length !== 2) return null;
  const drawn = fnum(parts[0]);
  const total = fnum(parts[1]);
  if (drawn === null || total === null) return null;
  const d = Math.trunc(drawn);
  const t = Math.trunc(total);
  return d < 0 || t < 0 ? null : { drawn: d, total: t };
}

/**
 * Pack 6 `rop6FaStats`: colon-delimited
 * `field:N:partial:N:blank:N:cover:N:coverPartial:N:hold:a,b:late:c,d`.
 * Returns the five leading counters. Accepts a parsed object too (partial
 * and blank are required there; the remaining counters default to 0).
 * @param {unknown} raw dataset value or parsed counters
 * @returns {{ field: number, partial: number, blank: number, cover: number, coverPartial: number } | null}
 */
export function parseFaStats(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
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
 * Compare two RGBA buffers pixel by pixel with a plain index loop (alpha is
 * ignored). A pixel counts as changed when any RGB channel differs by more
 * than pixelTol. Missing or wrong-length buffers report zero changes.
 * @param {Uint8Array | Uint8ClampedArray | number[] | null | undefined} a first buffer
 * @param {Uint8Array | Uint8ClampedArray | number[] | null | undefined} b second buffer
 * @param {number} w frame width in pixels
 * @param {number} h frame height in pixels
 * @param {{ pixelTol?: number }} [opts]
 * @returns {{ changedPx: number, totalPx: number, pct: number, bbox: { x: number, y: number, w: number, h: number } | null }}
 */
export function frameRgbaDiff(a, b, w, h, { pixelTol = 12 } = {}) {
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

/**
 * Whether an RGBA frame is near-uniform: the widest per-channel RGB
 * min/max spread over every pixel (plain index loop, alpha ignored) must
 * not exceed varianceTol. Missing or wrong-length buffers never read as
 * uniform. `meanRgb` is the per-channel mean rounded to integers.
 * @param {Uint8Array | Uint8ClampedArray | number[] | null | undefined} rgba frame buffer
 * @param {number} w frame width in pixels
 * @param {number} h frame height in pixels
 * @param {{ varianceTol?: number }} [opts]
 * @returns {{ uniform: boolean, maxSpread: number, meanRgb: [number, number, number] }}
 */
export function isFrameNearUniform(rgba, w, h, { varianceTol = 4 } = {}) {
  const totalPx = w * h;
  if (!rgba || typeof rgba.length !== 'number' || !Number.isFinite(totalPx) || totalPx <= 0 || rgba.length !== totalPx * 4) {
    return { uniform: false, maxSpread: 0, meanRgb: [0, 0, 0] };
  }
  const tol = varianceTol === null || varianceTol === undefined ? 4 : varianceTol;
  let minR = 255;
  let maxR = 0;
  let minG = 255;
  let maxG = 0;
  let minB = 255;
  let maxB = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  for (let o = 0; o < rgba.length; o += 4) {
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
    if (g < minG) minG = g;
    if (g > maxG) maxG = g;
    if (b < minB) minB = b;
    if (b > maxB) maxB = b;
    sumR += r;
    sumG += g;
    sumB += b;
  }
  const maxSpread = Math.max(maxR - minR, maxG - minG, maxB - minB);
  return {
    uniform: maxSpread <= tol,
    maxSpread,
    meanRgb: [Math.round(sumR / totalPx), Math.round(sumG / totalPx), Math.round(sumB / totalPx)],
  };
}

/** Pure base64 decode to bytes (stops at padding; junk characters skipped). */
function decodeBase64Pure(text) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = String(text).replace(/[^A-Za-z0-9+/=]/g, '');
  const bytes = [];
  let acc = 0;
  let bits = 0;
  for (const ch of clean) {
    if (ch === '=') break;
    const v = alphabet.indexOf(ch);
    if (v < 0) continue;
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((acc >> bits) & 0xff);
    }
  }
  return new Uint8Array(bytes);
}

/** Canvas CSS rect as numbers (missing rect reads as all zeros). */
const normRectOf = (f) => {
  const r = f && typeof f === 'object' ? f.rect : null;
  if (!r || typeof r !== 'object') return { x: 0, y: 0, w: 0, h: 0 };
  return { x: numOr(r.x), y: numOr(r.y), w: numOr(r.w), h: numOr(r.h) };
};

/**
 * One trace frame normalized for the analyzer. Raw dataset strings and
 * already-parsed values are both accepted: cam as {x, y} or "x,y" (from
 * cam, inspectorCam, or dataset rop6FieldCam/rop5Cam), hudArt/faStats as
 * object or string, rgba as bytes or base64 (`rgbaB64`/`b64`).
 */
function normFrame(raw, index) {
  const f = raw && typeof raw === 'object' ? raw : {};
  const dataset = f.dataset && typeof f.dataset === 'object' ? f.dataset : {};
  const w = fnum(f.w) ?? 0;
  const h = fnum(f.h) ?? 0;
  let rgba = f.rgba ?? null;
  if ((rgba === null || rgba === undefined) && typeof f.rgbaB64 === 'string') rgba = decodeBase64Pure(f.rgbaB64);
  else if ((rgba === null || rgba === undefined) && typeof f.b64 === 'string') rgba = decodeBase64Pure(f.b64);
  const rgbaValid = w > 0 && h > 0 && rgba !== null && rgba !== undefined
    && typeof rgba.length === 'number' && rgba.length === w * h * 4;
  const seqNum = fnum(f.seq);
  const stateRaw = f.state ?? dataset.rop6State ?? '';
  const camRaw = f.cam ?? f.inspectorCam ?? dataset.rop6FieldCam ?? dataset.rop5Cam ?? null;
  return {
    f,
    index,
    seq: seqNum === null ? index : Math.trunc(seqNum),
    ts: fnum(f.ts),
    phase: f.phase === null || f.phase === undefined ? '' : String(f.phase),
    state: stateRaw === null || stateRaw === undefined ? '' : String(stateRaw),
    w,
    h,
    rgba: rgba ?? null,
    rgbaValid,
    cw: numOr(f.cw),
    ch: numOr(f.ch),
    rect: normRectOf(f),
    drawCalls: fnum(f.drawCalls),
    dataset,
    cam: parseCamValue(camRaw),
    hudArt: parseArtCounter(f.hudArt ?? dataset.rop6HudArt ?? null),
    faStats: parseFaStats(f.faStats ?? dataset.rop6FaStats ?? null),
  };
}

/**
 * Whether the frame's dataset shows a live painting screen: Pack 6
 * `rop6Paint` publishes "painted/pixels" (live when painted > 0), the same
 * holds for `rop6PaintLive`, and a `play` state counts as live on its own.
 */
function datasetShowsLivePaint(f) {
  if (f.state === 'play') return true;
  const raw = f.dataset.rop6Paint ?? f.dataset.rop6PaintLive ?? null;
  if (raw === null || raw === undefined) return false;
  const counter = parseArtCounter(raw);
  if (counter) return counter.drawn > 0;
  const s = String(raw).trim().toLowerCase();
  return s === '1' || s === 'true' || s === 'yes' || s === 'live' || s === 'play';
}

/** Shared record head: trace position of a normalized frame. */
const baseRecord = (f) => ({ index: f.index, seq: f.seq, ts: f.ts, phase: f.phase });

/** Steady-phase predicate from the filter option (null/string/array/Set/function). */
function makeSteadyChecker(filter) {
  if (filter === null || filter === undefined) return () => true;
  if (typeof filter === 'function') return (phase) => Boolean(filter(phase));
  if (typeof filter === 'string') return (phase) => phase === filter;
  if (filter instanceof Set) return (phase) => filter.has(phase);
  if (Array.isArray(filter)) return (phase) => filter.includes(phase);
  return () => true;
}

/** 1. A-B-A / A-B-B-A flickers inside one steady phase (valid, same-size rgba). */
function detectAbaFlickers(norm, { pixelTol, minChangedPct, maxReturnPct, isSteady }) {
  const out = [];
  const n = norm.length;
  const claimed = new Set();
  const diffAt = (p, q) => frameRgbaDiff(norm[p].rgba, norm[q].rgba, norm[p].w, norm[p].h, { pixelTol });
  const windowOk = (lo, hi) => {
    const head = norm[lo];
    if (!isSteady(head.phase)) return false;
    for (let k = lo; k <= hi; k += 1) {
      const it = norm[k];
      if (it.phase !== head.phase || !it.rgbaValid || it.w !== head.w || it.h !== head.h) return false;
    }
    return true;
  };
  const record = (kind, lo, hi, ab, ar) => ({
    ...baseRecord(norm[lo]),
    kind,
    startIndex: lo,
    endIndex: hi,
    startSeq: norm[lo].seq,
    endSeq: norm[hi].seq,
    startTs: norm[lo].ts,
    endTs: norm[hi].ts,
    changedPct: ab.pct,
    returnPct: ar.pct,
    changedPx: ab.changedPx,
    returnPx: ar.changedPx,
    bbox: ab.bbox,
  });
  for (let i = 0; i < n; i += 1) {
    if (claimed.has(i)) continue;
    if (i + 3 < n && windowOk(i, i + 3)) {
      const ab = diffAt(i, i + 1);
      const ab2 = diffAt(i, i + 2);
      const ar = diffAt(i, i + 3);
      if (ab.pct >= minChangedPct && ab2.pct >= minChangedPct && ar.pct <= maxReturnPct) {
        out.push(record('abba', i, i + 3, ab, ar));
        claimed.add(i + 1);
        claimed.add(i + 2);
        continue;
      }
    }
    if (i + 2 < n && windowOk(i, i + 2)) {
      const ab = diffAt(i, i + 1);
      const ar = diffAt(i, i + 2);
      if (ab.pct >= minChangedPct && ar.pct <= maxReturnPct) out.push(record('aba', i, i + 2, ab, ar));
    }
  }
  return out;
}

/** Euclidean distance between two parsed cameras. */
function camDistance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/** 2. Camera excursions: p0 -> p1 (distance >= camJumpPx) -> near p0 within 1-3 frames. */
function detectCamOscillations(norm, { camJumpPx, isSteady }) {
  const out = [];
  const n = norm.length;
  for (let i = 0; i < n; i += 1) {
    const head = norm[i];
    if (!head.cam || !isSteady(head.phase)) continue;
    if (i + 1 >= n || !norm[i + 1].cam || norm[i + 1].phase !== head.phase) continue;
    if (camDistance(norm[i + 1].cam, head.cam) < camJumpPx) continue;
    for (let span = 2; span <= 4; span += 1) {
      const r = i + span;
      if (r >= n) break;
      const ret = norm[r];
      if (!ret.cam || ret.phase !== head.phase) break;
      let intermediatesFar = true;
      for (let m = 1; m < span; m += 1) {
        const mid = norm[i + m];
        if (!mid.cam || mid.phase !== head.phase || camDistance(mid.cam, head.cam) < camJumpPx) intermediatesFar = false;
      }
      if (!intermediatesFar) break;
      if (camDistance(ret.cam, head.cam) < camJumpPx) {
        out.push({
          ...baseRecord(head),
          kind: 'return',
          startIndex: i,
          endIndex: r,
          startSeq: head.seq,
          endSeq: ret.seq,
          startTs: head.ts,
          endTs: ret.ts,
          p0: head.cam,
          p1: norm[i + 1].cam,
          pReturn: ret.cam,
          from: head.cam,
          to: norm[i + 1].cam,
          returnTo: ret.cam,
          maxDist: camDistance(norm[i + 1].cam, head.cam),
          returnDist: camDistance(ret.cam, head.cam),
        });
        break;
      }
    }
  }
  return out;
}

/**
 * 3. Blank frames: after a non-uniform painted frame in the same phase, a
 * frame in an active (non-'boot', non-'boot-settle') phase goes near-uniform, or issues zero
 * draw calls after earlier draws while its pixels cannot confirm content
 * (unsampled) or are known near-uniform. A retained frame whose sampled
 * pixels are valid and non-uniform never reads as `no-draws`: packs running
 * below the 60Hz rAF rate legitimately present zero-draw frames with the
 * previous paint still on screen. For unsampled pixels, `no-draws` needs a
 * >= 3 consecutive zero-draw streak or a dataset showing a live screen.
 */
function detectBlankFrames(norm) {
  const n = norm.length;
  const out = [];
  const uniformFlags = norm.map((f) => (f.rgbaValid ? isFrameNearUniform(f.rgba, f.w, f.h).uniform : false));
  const painted = norm.map((f, idx) => f.rgbaValid && !uniformFlags[idx]);
  const seenPaintPhase = new Set();
  const seenDrawPhase = new Set();
  let zeroStreak = 0;
  for (let i = 0; i < n; i += 1) {
    const f = norm[i];
    const active = f.phase !== 'boot' && f.phase !== 'boot-settle';
    const prev = i > 0 ? norm[i - 1] : null;
    if (f.drawCalls === 0) {
      zeroStreak = prev && prev.phase === f.phase && prev.drawCalls === 0 ? zeroStreak + 1 : 1;
    } else {
      zeroStreak = 0;
    }
    const reasons = [];
    if (active && seenPaintPhase.has(f.phase) && uniformFlags[i]) reasons.push('uniform');
    if (active && f.drawCalls === 0 && seenDrawPhase.has(f.phase)) {
      if (uniformFlags[i]) {
        reasons.push('no-draws');
      } else if (!f.rgbaValid && (zeroStreak >= 3 || datasetShowsLivePaint(f))) {
        reasons.push('no-draws');
      }
    }
    if (reasons.length > 0) out.push({ ...baseRecord(f), kind: reasons[0], reasons });
    if (painted[i]) seenPaintPhase.add(f.phase);
    if (f.drawCalls !== null && f.drawCalls > 0) seenDrawPhase.add(f.phase);
  }
  return out;
}

/**
 * 4. Art drops: HUD art incomplete after having been complete, field-art
 * partial/blank counters spiking over the previous frame, or draw calls
 * collapsing below 30% of the previous frame and recovering within 1-2
 * frames.
 */
function detectArtDrops(norm) {
  const out = [];
  const n = norm.length;
  let hudComplete = false;
  let prevHudArt = null;
  let prevFa = null;
  for (let i = 0; i < n; i += 1) {
    const f = norm[i];
    if (f.state !== '' && f.state !== 'play') hudComplete = false;
    if (f.hudArt && f.hudArt.total > 0) {
      if (f.hudArt.drawn === f.hudArt.total) hudComplete = true;
      else if (hudComplete && f.hudArt.drawn < f.hudArt.total) {
        out.push({ ...baseRecord(f), kind: 'hud-art', hudArt: f.hudArt, prevHudArt });
      }
      prevHudArt = f.hudArt;
    }
    if (f.faStats) {
      if (prevFa !== null) {
        if (f.faStats.partial > prevFa.partial && f.faStats.partial > 0) {
          out.push({ ...baseRecord(f), kind: 'fa-partial', prev: prevFa.partial, cur: f.faStats.partial, faStats: f.faStats });
        }
        if (f.faStats.blank > prevFa.blank && f.faStats.blank > 0) {
          out.push({ ...baseRecord(f), kind: 'fa-blank', prev: prevFa.blank, cur: f.faStats.blank, faStats: f.faStats });
        }
      }
      prevFa = f.faStats;
    }
  }
  for (let i = 1; i < n; i += 1) {
    const prev = norm[i - 1];
    const cur = norm[i];
    if (prev.phase !== cur.phase) continue;
    if (prev.drawCalls === null || cur.drawCalls === null || prev.drawCalls < 5) continue;
    if (cur.drawCalls >= prev.drawCalls * 0.3) continue;
    let recoveredIndex = null;
    for (let j = i + 1; j <= Math.min(n - 1, i + 2); j += 1) {
      if (norm[j].phase !== cur.phase) break;
      if (norm[j].drawCalls !== null && norm[j].drawCalls >= prev.drawCalls * 0.3) {
        recoveredIndex = j;
        break;
      }
    }
    if (recoveredIndex !== null) {
      // Identical steady frame on an intermediate tick is not an art drop.
      if (cur.rgbaValid && prev.rgbaValid && frameRgbaDiff(prev.rgba, cur.rgba, cur.w, cur.h).pct < 0.5) continue;
      out.push({
        ...baseRecord(cur),
        kind: 'drawcalls',
        prevDrawCalls: prev.drawCalls,
        drawCalls: cur.drawCalls,
        recoveredIndex,
        recoveredSeq: norm[recoveredIndex].seq,
      });
    }
  }
  return out;
}

/**
 * 5. Canvas resizes within a phase (cw/ch exact, CSS rect beyond 1px),
 * compared against the previous frame of the same phase. The frame 0 -> 1
 * pair is exempt (initial sizing); the first frame of each phase is the
 * exempt entry transition.
 */
function detectCanvasResizes(norm) {
  const out = [];
  const prevByPhase = new Map();
  for (let i = 0; i < norm.length; i += 1) {
    const f = norm[i];
    const prev = prevByPhase.get(f.phase) ?? null;
    if (i > 1 && prev) {
      const resized = f.cw !== prev.cw || f.ch !== prev.ch
        || Math.abs(f.rect.w - prev.rect.w) > 1 || Math.abs(f.rect.h - prev.rect.h) > 1;
      if (resized) {
        out.push({
          ...baseRecord(f),
          prev: { cw: prev.cw, ch: prev.ch, rect: { ...prev.rect } },
          cur: { cw: f.cw, ch: f.ch, rect: { ...f.rect } },
        });
      }
    }
    prevByPhase.set(f.phase, f);
  }
  return out;
}

/** Flatten primary anomaly records into start/end tick entries for matching. */
function anomalyTickEntries(lists) {
  const entries = [];
  const add = (category, rec) => entries.push({
    category,
    kind: rec.kind ?? category,
    index: rec.index ?? rec.startIndex ?? null,
    endIndex: rec.endIndex ?? rec.index ?? rec.startIndex ?? null,
    seq: rec.seq ?? rec.startSeq ?? null,
    endSeq: rec.endSeq ?? rec.seq ?? rec.startSeq ?? null,
    ts: rec.ts ?? rec.startTs ?? null,
    endTs: rec.endTs ?? rec.ts ?? rec.startTs ?? null,
  });
  for (const r of lists.abaFlickers) add('abaFlickers', r);
  for (const r of lists.camOscillations) add('camOscillations', r);
  for (const r of lists.blankFrames) add('blankFrames', r);
  for (const r of lists.artDrops) add('artDrops', r);
  for (const r of lists.canvasResizes) add('canvasResizes', r);
  return entries;
}

/** Whether an anomaly tick sits within +-250ms or +-3 frames of a catch event. */
function tickWithin(entry, evSeq, evTs) {
  if (evTs !== null) {
    if (entry.ts !== null && Math.abs(entry.ts - evTs) <= 250) return true;
    if (entry.endTs !== null && Math.abs(entry.endTs - evTs) <= 250) return true;
  }
  if (evSeq === null) return false;
  const near = (a, b) => a !== null && b !== null && Math.abs(a - b) <= 3;
  return near(entry.seq, evSeq) || near(entry.endSeq, evSeq) || near(entry.index, evSeq) || near(entry.endIndex, evSeq);
}

/**
 * 6. Match each catch event (carrying ts and/or seq) to anomaly ticks
 * within +-250ms or +-3 frames. Events with neither field are skipped, as
 * are events with no nearby anomaly.
 */
function correlateCatchEvents(catchEvents, entries) {
  const events = Array.isArray(catchEvents) ? catchEvents : [];
  const out = [];
  for (let ei = 0; ei < events.length; ei += 1) {
    const ev = events[ei] && typeof events[ei] === 'object' ? events[ei] : {};
    const evSeq = fnum(ev.seq);
    const evTs = fnum(ev.ts);
    if (evSeq === null && evTs === null) continue;
    const matches = entries.filter((en) => tickWithin(en, evSeq, evTs));
    if (matches.length === 0) continue;
    out.push({
      eventIndex: ei,
      event: ev,
      seq: evSeq,
      ts: evTs,
      matches,
      index: matches[0].index,
      category: matches[0].category,
      kind: matches[0].kind,
    });
  }
  return out;
}

/**
 * Analyze a normalized frame trace for frame-continuity defects.
 * @param {object[]} frames frames in capture order (see module header)
 * @param {{ pixelTol?: number, minChangedPct?: number, maxReturnPct?: number, camJumpPx?: number, steadyPhaseFilter?: (string | string[] | Set | Function | null), catchEvents?: object[] }} [opts]
 * @returns {{ abaFlickers: object[], camOscillations: object[], blankFrames: object[], artDrops: object[], canvasResizes: object[], catchCorrelatedTicks: object[], summary: object }}
 */
export function analyzeFrameContinuity(frames, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const pixelTol = o.pixelTol ?? 12;
  const minChangedPct = o.minChangedPct ?? 1.0;
  const maxReturnPct = o.maxReturnPct ?? 0.8;
  const camJumpPx = o.camJumpPx ?? 2;
  const steadyPhaseFilter = o.steadyPhaseFilter ?? null;
  const catchEvents = o.catchEvents ?? [];
  const list = Array.isArray(frames) ? frames : [];
  const norm = list.map((f, idx) => normFrame(f, idx));
  const isSteady = makeSteadyChecker(steadyPhaseFilter);
  const abaFlickers = detectAbaFlickers(norm, { pixelTol, minChangedPct, maxReturnPct, isSteady });
  const camOscillations = detectCamOscillations(norm, { camJumpPx, isSteady });
  const blankFrames = detectBlankFrames(norm);
  const artDrops = detectArtDrops(norm);
  const canvasResizes = detectCanvasResizes(norm);
  const catchCorrelatedTicks = correlateCatchEvents(
    catchEvents,
    anomalyTickEntries({ abaFlickers, camOscillations, blankFrames, artDrops, canvasResizes }),
  );
  const counts = {
    abaFlickers: abaFlickers.length,
    camOscillations: camOscillations.length,
    blankFrames: blankFrames.length,
    artDrops: artDrops.length,
    canvasResizes: canvasResizes.length,
    catchCorrelatedTicks: catchCorrelatedTicks.length,
  };
  const totalAnomalies = counts.abaFlickers + counts.camOscillations + counts.blankFrames
    + counts.artDrops + counts.canvasResizes;
  return {
    abaFlickers,
    camOscillations,
    blankFrames,
    artDrops,
    canvasResizes,
    catchCorrelatedTicks,
    summary: {
      framesAnalyzed: norm.length,
      totalAnomalies,
      counts,
      abaFlickerCount: counts.abaFlickers,
      camOscillationCount: counts.camOscillations,
      blankFrameCount: counts.blankFrames,
      artDropCount: counts.artDrops,
      canvasResizeCount: counts.canvasResizes,
      catchCorrelatedTickCount: counts.catchCorrelatedTicks,
    },
  };
}

/** Build an 8x8 RGBA buffer from a per-pixel [r, g, b] painter. */
function canaryPattern(painter) {
  const w = 8;
  const h = 8;
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const o = (y * w + x) * 4;
      const c = painter(x, y);
      rgba[o] = c[0];
      rgba[o + 1] = c[1];
      rgba[o + 2] = c[2];
      rgba[o + 3] = 255;
    }
  }
  return rgba;
}

/** One synthetic canary frame with healthy defaults; overrides win field-wise. */
function canaryFrame(index, painter, extra = {}) {
  return {
    seq: index,
    ts: index * 16,
    phase: 'play',
    w: 8,
    h: 8,
    rgba: canaryPattern(painter),
    cw: 800,
    ch: 600,
    rect: { x: 0, y: 0, w: 800, h: 600 },
    drawCalls: 20,
    texUploads: 2,
    dataset: {},
    cam: { x: 0, y: 0 },
    hudArt: { drawn: 4, total: 4 },
    faStats: { field: 0, partial: 0, blank: 0, cover: 0, coverPartial: 0 },
    ...extra,
  };
}

/**
 * Synthetic 12-frame trace (8x8) exercising every detector: an A-B-A pixel
 * flicker (frames 1-3), a camera excursion-and-return (2-4), HUD-art and
 * field-art drops (4), a uniform blank frame (6), a draw-call collapse and
 * recovery (8), a canvas resize (10), and a catch event at frame 4 that
 * correlates with the anomalies there.
 * @returns {{ ok: boolean, checks: object, result: object }}
 */
export function runContinuityCanary() {
  const paintA = (x, y) => [(x * 30) % 256, (y * 30) % 256, ((x + y) * 15) % 256];
  const paintB = (x, y) => [255 - ((x * 30) % 256), 255 - ((y * 30) % 256), 255 - (((x + y) * 15) % 256)];
  const paintSolid = () => [240, 240, 240];
  const paintC = (x, y) => [200 - x * 20, 50 + y * 25, 120];
  const bigRect = { x: 0, y: 0, w: 1024, h: 768 };
  const frames = [
    canaryFrame(0, paintA),
    canaryFrame(1, paintA),
    canaryFrame(2, paintB),
    canaryFrame(3, paintA, { cam: { x: 10, y: 0 } }),
    canaryFrame(4, paintA, {
      hudArt: { drawn: 3, total: 4 },
      faStats: { field: 0, partial: 2, blank: 0, cover: 0, coverPartial: 0 },
    }),
    canaryFrame(5, paintA),
    canaryFrame(6, paintSolid),
    canaryFrame(7, paintC),
    canaryFrame(8, paintB, { drawCalls: 2 }),
    canaryFrame(9, paintB),
    canaryFrame(10, paintB, { cw: 1024, ch: 768, rect: bigRect }),
    canaryFrame(11, paintB, { cw: 1024, ch: 768, rect: bigRect }),
  ];
  const result = analyzeFrameContinuity(frames, {
    catchEvents: [{ seq: 4, ts: 64, label: 'canary-catch' }],
  });
  const checks = {
    abaFlickers: result.abaFlickers.length > 0,
    camOscillations: result.camOscillations.length > 0,
    blankFrames: result.blankFrames.length > 0,
    artDrops: result.artDrops.length > 0,
    canvasResizes: result.canvasResizes.length > 0,
    catchCorrelatedTicks: result.catchCorrelatedTicks.length > 0,
  };
  return { ok: Object.values(checks).every(Boolean), checks, result };
}
