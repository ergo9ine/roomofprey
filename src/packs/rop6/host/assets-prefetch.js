/**
 * Pack-6 assets host: staged font/TXT measurer, form blob + info prefetch,
 * SLM index/records, drawable/sprite/portrait caches, VPF sprite/image caches
 * and field-art residency/preload.
 *
 * Every async load is owned here and routed through the shared
 * `createAsyncFormPrefetchGate` (per-key coalescing), so the browser host is a
 * thin consumer of the returned accessors. The host is assembled from small
 * installers that share one explicit `h` state object.
 */

import { BoundedAssetCache, releaseDrawable } from '../../../platform/adapters/resource-scope.js';
import { Rop6FrameImageCache } from './ui-image-cache.js';
import { createAsyncFormPrefetchGate } from '../../../platform/ui-stack/prefetch-gate.js';
import { parseRoP6FaceMetrics, layoutRoP6DeviceText, paintRoP6DeviceText, roP6DeviceTextString } from '../render/text.js';
import { createRoP6TxtMeasurer, roP6TxtFormRects } from '../render/text-painter.js';
import { createRoP6SlmResolver, parseRoP6Field } from '../render/field.js';
import { rop6MissionLocationForField } from '../ui/mission.js';
import { parseRoP6CostumeCatalog } from '../render/costume.js';
import { parseRoP6Form } from '../ui/forms.js';
import { ROP6_HUD_FORM_INDEX, ROP6_HUD_FRAME_CELLS } from '../ui/hud.js';
import { rop6CachedFormArt, rop6PrefetchFormArt } from '../render/ui-art-host.js';
import { sliceRop6TypingPlan } from '../render/play-overlay.js';
import { planRoP6Frame, paintRoP6FramePlanned, roP6SpriteGroupSlotForState } from '../render/frame.js';
import { roP6CutAtTick, rop6SettledSteady } from '../render/spritestate.js';
import { parseRoP6SpriteSet } from '../render/sprite.js';
import { paintRoP6FieldOps } from '../render/paint.js';
import { rop6CreateFaCaches } from './state.js';
import {
  rop6HubGuideWarmSets,
  rop6IngameGuideWarmSets,
} from './entry-guide.js';
import { rop6FirstCashHelpWarmSets } from './cash-help.js';

/** @param {any} h */
function installRop6Font(h) {
  const { canvas, ctx2d, ROP6_TITLE_FONTS, ROP6_PLAY_FONT_SIZE, listenerOpts, fetchBytes6, refusalOf, getMode } = h;
  const ROP6_DP_FONT_GATE_MS = 5000;
  const rop6Txt = ctx2d ? createRoP6TxtMeasurer(ctx2d) : null;
  let rop6TxtFaceRev = 0;
  const rop6TxtPlanCache = new BoundedAssetCache({ maxBytes: Infinity, maxEntries: 16, autoReleaseDrawable: false });
  const rop6TxtHash = (src) => {
    let hsh = 0x811c9dc5;
    if (typeof src === 'string') {
      for (let i = 0; i < src.length; i += 1) hsh = Math.imul(hsh ^ src.charCodeAt(i), 0x01000193) >>> 0;
      return `${src.length}s${hsh.toString(16)}`;
    }
    for (let i = 0; i < src.length; i += 1) hsh = Math.imul(hsh ^ (src[i] & 0xff), 0x01000193) >>> 0;
    return `${src.length}b${hsh.toString(16)}`;
  };
  const rop6TxtTakeFace = (fb) => {
    if (!rop6Txt) return;
    try { rop6Txt.setFace(parseRoP6FaceMetrics(fb)); rop6TxtFaceRev += 1; rop6TxtPlanCache.clear(); canvas.dataset.rop6TxtFace = 'metrics'; } catch (err) { canvas.dataset.rop6TxtFace = `refused:${String(err && err.message ? err.message : err).slice(0, 60)}`; }
  };
  try { if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => { if (rop6Txt) rop6Txt.clear(); rop6TxtFaceRev += 1; rop6TxtPlanCache.clear(); }, listenerOpts); } catch { /* expected: no FontFaceSet */ }

  const rop6DpFont = { st: 'idle', since: 0 };
  let rop6TxtMenuFontSince = 0;
  const rop6DpFontGate = () => {
    if (rop6DpFont.st !== 'pending') return true;
    const now = performance.now();
    if (!rop6DpFont.since) rop6DpFont.since = now;
    if (now - rop6DpFont.since < ROP6_DP_FONT_GATE_MS) return false;
    canvas.dataset.rop6Font = 'timeout:fallback-face';
    return true;
  };
  const rop6TxtFontReady = () => {
    if (rop6DpFont.st !== 'pending') return true;
    if (getMode() === 'play') return rop6DpFontGate();
    const now = performance.now();
    if (!rop6TxtMenuFontSince) rop6TxtMenuFontSince = now;
    return now - rop6TxtMenuFontSince >= ROP6_DP_FONT_GATE_MS;
  };
  const rop6DpFontStart = () => {
    if (rop6DpFont.st !== 'idle') return;
    const spec = ROP6_TITLE_FONTS[0];
    try {
      if (typeof FontFace !== 'function' || !document.fonts || typeof document.fonts.add !== 'function') {
        rop6DpFont.st = 'refused:rop6-font-api-missing';
        canvas.dataset.rop6Font = rop6DpFont.st;
        if (rop6Txt) fetchBytes6(spec.file).then(rop6TxtTakeFace).catch(() => { canvas.dataset.rop6TxtFace = 'refused:fetch'; });
        return;
      }
      rop6DpFont.st = 'pending';
      canvas.dataset.rop6Font = 'pending';
      fetchBytes6(spec.file)
        .then((bytes) => {
          rop6TxtTakeFace(bytes);
          const face = new FontFace(spec.family, bytes, { display: 'block' });
          document.fonts.add(face);
          return face.load();
        })
        .then(() => document.fonts.load(`${ROP6_PLAY_FONT_SIZE}px ${spec.family}`, '가'))
        .then(() => { rop6DpFont.st = 'loaded'; canvas.dataset.rop6Font = `loaded:${spec.family}`; },
          (error) => {
            rop6DpFont.st = 'refused:rop6-font-load';
            canvas.dataset.rop6Font = `refused:rop6-font-load:${refusalOf(error).slice(0, 60)}`;
            if (rop6Txt && !canvas.dataset.rop6TxtFace) canvas.dataset.rop6TxtFace = 'refused:fetch';
          });
    } catch (error) {
      rop6DpFont.st = 'refused:rop6-font-register';
      canvas.dataset.rop6Font = `refused:rop6-font-register:${refusalOf(error).slice(0, 60)}`;
    }
  };
  Object.assign(h, {
    rop6Txt, rop6DpFont, rop6DpFontGate, rop6TxtFontReady, rop6DpFontStart, rop6TxtTakeFace,
    rop6TxtPlanCache, rop6TxtHash, getTxtFaceRev: () => rop6TxtFaceRev,
  });
}

/** @param {any} h */
function installRop6TxtDraw(h) {
  const { canvas, ctx2d, patchPolicy, dsSet, rop6Txt, rop6TxtFontReady, rop6TxtPlanCache, rop6TxtHash, getTxtFaceRev, listenerOpts } = h;
  const rop6DsSet = dsSet;
  const rop6TxtDraw = (key, d, panel) => {
    if (!rop6Txt) return null;
    if (!rop6TxtFontReady()) { if (key) rop6DsSet(key, 'pending:font'); return null; }
    try {
      const dd = { sx: canvas.width / 1280, sy: canvas.height / 768, ...d };
      const slot = dd.slot === 1 ? 1 : 0;
      const raw = dd.bytes instanceof Uint8Array ? dd.bytes : null;
      const layoutKey = `${patchPolicy.mode}:${slot}:${dd.w || 0}:${dd.maxLines ?? ''}:${getTxtFaceRev()}:${rop6TxtHash(raw || String(dd.text ?? ''))}`;
      let hit = rop6TxtPlanCache.get(layoutKey);
      if (!hit) {
        const bytes = raw || new globalThis.TextEncoder().encode(String(dd.text ?? ''));
        const plan = layoutRoP6DeviceText(bytes, {
          slot, maxWidth: dd.w || 0, maxLines: dd.maxLines,
          advance: rop6Txt.advance(slot), space: rop6Txt.space(slot),
          patchPolicy,
        });
        hit = rop6TxtPlanCache.set(layoutKey, {
          plan,
          text: roP6DeviceTextString(plan),
          colors: plan.lines.flatMap((ln) => ln.glyphs.map((g) => (g.color === null ? -1 : g.color))),
        });
      }
      const planToPaint = dd.typing ? sliceRop6TypingPlan(hit.plan, dd.typing) : hit.plan;
      const pr = paintRoP6DeviceText(ctx2d, planToPaint, {
        slot, x: dd.x, y: dd.y, align: dd.align, fill: dd.fill, alpha: dd.alpha, shadow: dd.shadow, sx: dd.sx, sy: dd.sy,
      });
      const r = {
        glyphs: pr.glyphs, lines: pr.lines, box: pr.box,
        pages: hit.plan.pages, oob: hit.plan.oob, text: hit.text, colors: hit.colors,
      };
      if (key) rop6DsSet(key, JSON.stringify({ g: r.glyphs, l: r.lines, box: r.box, panel: panel || null, s: r.text.slice(0, 64), c: [...new Set(r.colors)], oob: r.oob, slot: d.slot }));
      return r;
    } catch (err) {
      if (key) canvas.dataset[key] = `refused:${String(err && err.message ? err.message : err).slice(0, 80)}`;
      return null;
    }
  };
  void listenerOpts;
  Object.assign(h, { rop6TxtDraw });
}

/** Leading slot counts to warm for the hidden-at-first mission banner (form index 5). */
const ROP6_MISSION_WARM_CELLS = Object.freeze([
  Object.freeze({ name: '_sgMissionBack', slots: 3 }),
  Object.freeze({ name: '_sprMissionComp', slots: 1 }),
]);

/** Leading slot counts to warm for the hidden-at-first item popup (form index 14). */
const ROP6_ITEMPOP_WARM_CELLS = Object.freeze([
  Object.freeze({ name: '_sgPopBack0', slots: 3 }),
  Object.freeze({ name: '_sgPopBack1', slots: 3 }),
  Object.freeze({ name: '_sgItemBack', slots: 3 }),
  Object.freeze({ name: '_sgUpStr', slots: 3 }),
  Object.freeze({ name: '_sgNew', slots: 3 }),
]);

/**
 * Scoped image warming per form index. The HUD entry keeps the prior
 * hud-frames gate key and its two leading slots per cell in cell order.
 * @type {Map<number, { gateKey: string, cells: ReadonlyArray<{ name: string, slots: number }> }>}
 */
const ROP6_FORM_IMAGE_WARM_SPECS = new Map([
  [ROP6_HUD_FORM_INDEX, {
    gateKey: 'hud-frames',
    cells: ROP6_HUD_FRAME_CELLS.map((name) => ({ name, slots: 2 })),
  }],
  [5, { gateKey: 'mission-frames', cells: ROP6_MISSION_WARM_CELLS }],
  [14, { gateKey: 'itempop-frames', cells: ROP6_ITEMPOP_WARM_CELLS }],
]);

/**
 * Warm declared form images once their sprite metadata is ready through the art gate.
 * Only the named leading slots in the spec are read from the corrected art tree.
 * Hidden slots are requested alongside the visible form art so their images are not
 * cold when those controls first appear. The warm stays best effort and it returns
 * without warming when the ID caches were cleared while metadata loaded.
 * @param {any} h
 * @param {any} rec
 * @param {any} ib
 * @param {number} formIndex
 * @returns {Promise<void>}
 */
async function warmRop6FormImages(h, rec, ib, formIndex) {
  const spec = ROP6_FORM_IMAGE_WARM_SPECS.get(formIndex);
  if (!spec) return;
  try {
    const slotsByName = rop6CachedFormArt(rec, ib)?.slotsByName;
    if (!slotsByName) return;
    const slots = spec.cells
      .flatMap((cell) => slotsByName.get(cell.name)?.slice(0, cell.slots) ?? [])
      .filter((slot) => slot && Number.isInteger(slot.set) && slot.set >= 0 && slot.set < 0xffff);
    if (!slots.length) return;
    const epoch = h.rop6WarmEpoch ?? 0;
    await h.artPrefetchGate.prefetchForm(spec.gateKey, slots.map((slot) => String(slot.set)));
    if ((h.rop6WarmEpoch ?? 0) !== epoch) return;
    const pairs = new Map();
    for (const slot of slots) {
      collectRop6FormImagePairs(h.rop6VpfSpriteSets.get(slot.set), slot.data, pairs);
    }
    for (const [imageSetNo, image] of pairs.values()) h.rop6VpfImageEnsure(imageSetNo, image);
  } catch { /* expected: hidden form image warming is best effort */ }
}

/**
 * Warm SmallGoalManager icons from sprite set 307 without blocking activation.
 * The art gate loads the sprite metadata and the epoch guard drops the warm
 * when the ID caches were cleared while that metadata loaded. Data 0 and 1
 * carry the icon pairs and every ready pair is ensured through the cache.
 * @param {any} h
 * @returns {Promise<void>}
 */
async function warmRop6SmallGoalImages(h) {
  if (!h.artPrefetchGate) return;
  try {
    const epoch = h.rop6WarmEpoch ?? 0;
    await h.artPrefetchGate.prefetchForm('small-goals', ['307']);
    if ((h.rop6WarmEpoch ?? 0) !== epoch) return;
    const pairs = new Map();
    collectRop6FormImagePairs(h.rop6VpfSpriteSets.get(307), 0, pairs);
    collectRop6FormImagePairs(h.rop6VpfSpriteSets.get(307), 1, pairs);
    for (const [imageSetNo, image] of pairs.values()) h.rop6VpfImageEnsure(imageSetNo, image);
  } catch { /* expected: SmallGoalManager icon warming is best effort */ }
}

/**
 * Load sprite metadata through the art gate and visit each ready image set.
 * The epoch guard drops the visit when caches were cleared while metadata loaded.
 * Only the verified ready header image set reaches the visitor.
 * @param {any} h
 * @param {string} gateKey
 * @param {number[]} sets
 * @param {(imageSetNo: number) => void} visit
 * @returns {Promise<void>}
 */
async function warmRop6SpriteSets(h, gateKey, sets, visit) {
  const epoch = h.rop6WarmEpoch ?? 0;
  await h.artPrefetchGate.prefetchForm(gateKey, sets.map((setNo) => String(setNo)));
  if ((h.rop6WarmEpoch ?? 0) !== epoch) return;
  for (const setNo of sets) {
    const rec = h.rop6VpfSpriteSets?.get(setNo);
    const imageSetNo = rec?.st === 'ready' ? rec.parsed?.header?.imageSetNo : null;
    if (!Number.isInteger(imageSetNo) || imageSetNo < 0) continue;
    visit(imageSetNo);
  }
}

/**
 * Queue the compressed container for one ready image set.
 * Hosts without a background set prefetch skip the speculative warm.
 * A refused warm stays silent so other sets can keep visiting.
 * @param {any} h
 * @param {number} imageSetNo
 * @returns {void}
 */
function prefetchRop6CompressedSet(h, imageSetNo) {
  try {
    if (typeof h.boot?.assets?.prefetchSet !== 'function') return;
    const pending = h.boot.assets.prefetchSet(imageSetNo);
    if (pending && typeof pending.catch === 'function') void pending.catch(() => {});
  } catch { /* expected: a refused speculative warm keeps going */ }
}

/**
 * Warm eligible ingame guide sprite sets without opening the guide.
 * The art gate loads the sprite metadata and the epoch guard drops the warm
 * when the ID caches were cleared while that metadata loaded.
 * @param {any} h
 * @param {any} play
 * @returns {Promise<void>}
 */
async function warmRop6IngameGuide(h, play) {
  if (!h.artPrefetchGate) return;
  try {
    const sets = rop6IngameGuideWarmSets(h.boot?.tables, play);
    if (!sets.length) return;
    await warmRop6SpriteSets(h, 'ingame-guide', sets, (imageSetNo) => {
      h.rop6VpfImageEnsure(imageSetNo, 0);
    });
  } catch { /* expected: ingame guide warming is best effort */ }
}

/**
 * Warm eligible first CashShop help sprite sets without opening the guide.
 * The metadata gate still runs on hosts without a background set prefetch.
 * Without that capability the speculative container warm is skipped.
 * @param {any} h
 * @param {any} play
 * @returns {Promise<void>}
 */
async function warmRop6FirstCashHelp(h, play) {
  if (!h.artPrefetchGate) return;
  try {
    const sets = rop6FirstCashHelpWarmSets(h.boot?.tables, play);
    if (!sets.length) return;
    // Unlike the ingame warm, the cash warm only queues the compressed container.
    // It avoids decoded RGBA work on a guide the player may never open.
    await warmRop6SpriteSets(h, 'cash-help', sets, (imageSetNo) => {
      prefetchRop6CompressedSet(h, imageSetNo);
    });
  } catch { /* expected: first cash help warming is best effort */ }
}

/**
 * Warm eligible hub entry guide sprite sets without opening a guide.
 * Each set loads under its own gate key in parallel.
 * One stalled or refused set never holds back the visits for the others.
 * The epoch guard inside the sprite warm still drops stale visits.
 * @param {any} h
 * @param {any} play
 * @returns {Promise<void>}
 */
async function warmRop6HubEntryGuides(h, play) {
  try {
    if (!h.artPrefetchGate) return;
    const sets = rop6HubGuideWarmSets(h.boot?.tables, play);
    if (!sets.length) return;
    await Promise.allSettled(sets.map((setNo) => warmRop6SpriteSets(
      h,
      `hub-guide-${setNo}`,
      [setNo],
      (imageSetNo) => { prefetchRop6CompressedSet(h, imageSetNo); },
    )));
  } catch { /* expected: hub entry guide warming is best effort */ }
}

/**
 * Collect distinct image pairs from every cut of one ready sprite record.
 * @param {any} spriteRec
 * @param {number} dataIdx
 * @param {Map<string, [number, number]>} pairs
 */
function collectRop6FormImagePairs(spriteRec, dataIdx, pairs) {
  if (!spriteRec || spriteRec.st !== 'ready') return;
  const parsed = spriteRec.parsed;
  const imageSetNo = parsed?.header?.imageSetNo;
  if (!Number.isInteger(imageSetNo) || imageSetNo < 0) return;
  const cuts = parsed?.spriteDatas?.[dataIdx]?.cuts;
  if (!Array.isArray(cuts)) return;
  for (const cut of cuts) {
    const parts = parsed.frames?.[cut?.frame]?.parts;
    if (!Array.isArray(parts)) continue;
    for (const part of parts) {
      if (Number.isInteger(part?.image) && part.image >= 0) {
        pairs.set(`${imageSetNo}:${part.image}`, [imageSetNo, part.image]);
      }
    }
  }
}

/** @param {any} h */
function installRop6Forms(h) {
  const { canvas, ROP6_MEM_BUDGET, hostState, formBytes, robustHost, gate, token, listenerOpts, parseMenuForms, getMode, onMenuFormsLanded } = h;
  const rop6FormBlobs = new BoundedAssetCache({
    maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.06),
    maxEntries: 64,
    sizeOf: (v) => (v?.bytes?.byteLength ?? 0) + 4096,
  });
  let rop6InfoBytes = null;
  let rop6MenuForms = null;
  let rop6MenuFormsFailed = null;
  const rop6TxtRects = new BoundedAssetCache({ maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.01), maxEntries: 64 });
  const rop6FormWaits = new Map();
  const settle = (n, rec) => {
    const list = rop6FormWaits.get(n);
    if (!list) return;
    rop6FormWaits.delete(n);
    for (const resolve of list) { try { resolve(rec); } catch { /* expected: a wait callback never breaks the fetch lane */ } }
  };
  const loadThroughGate = async (formKey, assetKey) => {
    await hostState.prefetchGate.prefetchForm(formKey, [assetKey]);
    const bytes = formBytes.get(assetKey) ?? null;
    if (!(bytes instanceof Uint8Array)) {
      throw hostState.prefetchGate.failuresOf(formKey)[0]?.error ?? new Error(`rop6-form-fetch-failed:${assetKey}`);
    }
    return bytes;
  };
  const rop6InfoEnsure = () => {
    if (rop6InfoBytes) return Promise.resolve(rop6InfoBytes);
    return loadThroughGate('info', 'blobs/gameui.png/0.bin').then((bytes) => {
      if (!(bytes instanceof Uint8Array)) {
        const failures = hostState.prefetchGate.failuresOf('info');
        throw failures[0]?.error ?? new Error('rop6-info-fetch-failed');
      }
      rop6InfoBytes = bytes;
      return rop6InfoBytes;
    });
  };
  const publishForms = () => {
    canvas.dataset.rop6Forms = [...rop6FormBlobs.entries()].map(([k, v]) => `${k}:${v.st === 'ready' ? 'r' : v.st === 'loading' ? '.' : 'x'}`).join(',');
  };
  const rop6FetchForm = (n) => {
    if (!Number.isInteger(n) || n < 0) return { st: 'refused', form: null, bytes: null, why: `invalid-form:${String(n)}` };
    const have = rop6FormBlobs.get(n);
    if (have && have.st === 'refused' && have.fetchFailed && robustHost.net.may(`blobs/gameui.png/1_${n}.bin`)) rop6FormBlobs.delete(n);
    else if (have) return have;
    const rec = { st: 'loading' };
    rop6FormBlobs.set(n, rec);
    const infoPromise = rop6InfoEnsure();
    const blobKey = `blobs/gameui.png/1_${n}.bin`;
    Promise.all([loadThroughGate(String(n), blobKey), infoPromise]).then(([fb, ib]) => {
      const bytes = fb instanceof Uint8Array ? fb : new Uint8Array(fb || []);
      try {
        rec.form = parseRoP6Form(bytes, { formIndex: n });
        rec.bytes = bytes;
        rec.st = 'ready';
        if (ib && h.artPrefetchGate) {
          rop6PrefetchFormArt(rec, ib, h.artPrefetchGate);
          warmRop6FormImages(h, rec, ib, n);
        }
      } catch (error) { rec.st = 'refused'; rec.why = String(error?.message ?? error); }
      publishForms();
      settle(n, rec);
    }).catch((error) => {
      rec.st = 'refused'; rec.why = String(error?.message ?? error); rec.fetchFailed = true;
      publishForms();
      settle(n, rec);
    });
    return rec;
  };
  const rop6FormWait = (n) => {
    const rec = rop6FetchForm(n);
    if (!rec || rec.st !== 'loading') return Promise.resolve(rec);
    return new Promise((resolve) => {
      const list = rop6FormWaits.get(n) ?? [];
      list.push(resolve);
      rop6FormWaits.set(n, list);
    });
  };
  const rop6TxtFormRect = (formId, name) => {
    let m = rop6TxtRects.get(formId);
    if (!m) {
      const f = rop6FetchForm(formId - 1);
      if (!f || f.st !== 'ready' || !f.bytes || !rop6InfoBytes) return null;
      try { m = roP6TxtFormRects(f.bytes, rop6InfoBytes, formId); } catch { m = new Map(); }
      rop6TxtRects.set(formId, m);
    }
    return m.get(name) || null;
  };
  const rop6FormOnline = () => {
    if (!gate.isCurrent(token)) { window.removeEventListener('online', rop6FormOnline); return; }
    for (const [n, r] of rop6FormBlobs) if (r.st === 'refused' && r.fetchFailed) rop6FormBlobs.delete(n);
  };
  window.addEventListener('online', rop6FormOnline, listenerOpts);
  const rop6FetchMenuForms = () => {
    if (rop6MenuForms || rop6MenuFormsFailed) return;
    rop6MenuFormsFailed = 'pending';
    Promise.all([
      h.fetchBytes6('blobs/gameui.png/0.bin'),
      h.fetchBytes6('blobs/gameui.png/1_27.bin'),
      h.fetchBytes6('blobs/gameui.png/1_24.bin'),
    ]).then((parts) => {
      const u8 = (x) => (x instanceof Uint8Array ? x : new Uint8Array(x));
      rop6MenuForms = parseMenuForms({ infoBytes: u8(parts[0]), formBytes28: u8(parts[1]), formBytes25: u8(parts[2]) });
      rop6MenuFormsFailed = null;
      canvas.dataset.rop6EpisodeReady = 'forms:28,25';
      if (onMenuFormsLanded) onMenuFormsLanded(getMode());
    }).catch((error) => {
      rop6MenuFormsFailed = String((error && error.message) || error);
      canvas.dataset.rop6EpisodeReady = `refused:${rop6MenuFormsFailed.slice(0, 80)}`;
    });
  };
  Object.assign(h, { rop6FormBlobs, rop6InfoEnsure, rop6FetchForm, rop6FormWait, rop6TxtFormRect, rop6FetchMenuForms, rop6TxtRects });
  Object.defineProperties(h, {
    infoBytes: { get: () => rop6InfoBytes, enumerable: true, configurable: true },
    menuForms: { get: () => rop6MenuForms, enumerable: true, configurable: true },
    menuFormsFailed: { get: () => rop6MenuFormsFailed, enumerable: true, configurable: true },
  });
}

/** @param {any} h */
function installRop6Slm(h) {
  const { canvas, ROP6_MEM_BUDGET, fetchBytes6, refusalOf, getPlay } = h;
  let rop6SlmIndexP = null;
  const slmIndexP = () => (rop6SlmIndexP ??= fetchBytes6('blobs/slm.png/0.bin').then((b) => (b instanceof Uint8Array ? b : new Uint8Array(b))));
  let rop6SlmResolverP = null;
  const slmResolver = () => (rop6SlmResolverP ??= slmIndexP().then((u8) => createRoP6SlmResolver(u8)));
  const rop6SlmResolverAsk = (p = slmResolver()) => p.catch(() => {
    if (rop6SlmResolverP === p) rop6SlmResolverP = fetchBytes6('blobs/slm.png/0.bin').then((b) => createRoP6SlmResolver(b instanceof Uint8Array ? b : new Uint8Array(b)));
    return rop6SlmResolverP;
  });
  const rop6SlmRecords = new BoundedAssetCache({ maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.08), maxEntries: 128, sizeOf: () => 65536 });
  const rop6SlmRecord = (m) => {
    if (!rop6SlmRecords.has(m)) {
      const rec = rop6SlmResolverAsk().then((res) => {
        const f = res.fileOf(m);
        if (f.refusal) throw new Error(f.refusal);
        return fetchBytes6(f.path).then((b) => {
          const u8 = b instanceof Uint8Array ? b : new Uint8Array(b);
          const uid = u8.length >= 0x10 ? (u8[0x0e] | (u8[0x0f] << 8)) : -1;
          canvas.dataset.rop6SlmFiles = `${canvas.dataset.rop6SlmFiles || ''}|${m}@${f.file}:${uid}`;
          return u8;
        });
      });
      rop6SlmRecords.set(m, rec);
      rec.catch((error) => {
        if (rop6SlmRecords.get(m) === rec && !/^rop6-slm-id-(absent|invalid):/.test(refusalOf(error))) rop6SlmRecords.delete(m);
      });
    }
    return rop6SlmRecords.get(m);
  };
  let field1Bytes = null;
  const rop6CeFieldBytes = new BoundedAssetCache({ maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.08), maxEntries: 128 });
  let rop6CeSlmIndex = null;
  const rop6CeMissionLocationText = () => {
    try {
      const play = getPlay();
      if (!rop6CeSlmIndex || !play || typeof play.fieldState !== 'function') return '';
      const fs = play.fieldState();
      const m = fs && fs.loaded && Number.isInteger(fs.fieldNo) ? fs.fieldNo : -1;
      if (m < 0) return '';
      const rec = rop6CeFieldBytes.get(m) ?? (m === 1 ? field1Bytes : null);
      if (!(rec instanceof Uint8Array)) return '';
      return rop6MissionLocationForField(rec, rop6CeSlmIndex);
    } catch { return ''; }
  };
  let rop6CeSlmIndexPending = false;
  const rop6CeFieldPending = new Set();
  const rop6CeEnsureSlmIndex = () => {
    if (rop6CeSlmIndex || rop6CeSlmIndexPending) return;
    rop6CeSlmIndexPending = true;
    rop6SlmResolverAsk().then((res) => {
      rop6CeSlmIndexPending = false;
      if (res && res.bytes instanceof Uint8Array) {
        rop6CeSlmIndex = res.bytes;
        h.rop6CeFeedSlmNames();
      }
    }).catch(() => { rop6CeSlmIndexPending = false; });
  };
  const rop6CeEnsureField = () => {
    try {
      const play = getPlay();
      if (!play || typeof play.fieldState !== 'function') return;
      const fs = play.fieldState();
      const m = fs && fs.loaded && Number.isInteger(fs.fieldNo) ? fs.fieldNo : -1;
      if (m < 0 || rop6CeFieldBytes.has(m) || (m === 1 && field1Bytes) || rop6CeFieldPending.has(m)) return;
      rop6CeFieldPending.add(m);
      rop6SlmRecord(m).then((u8) => {
        rop6CeFieldPending.delete(m);
        rop6CeFieldBytes.set(m, u8);
        h.rop6CeFeedSlmNames();
      }).catch(() => { rop6CeFieldPending.delete(m); });
    } catch { /* expected: the feed stays '' — the device draws nothing */ }
  };
  const rop6CeFeedSlmNames = () => {
    rop6CeEnsureSlmIndex();
    rop6CeEnsureField();
    const loc = rop6CeMissionLocationText();
    canvas.dataset.rop6MissionLocation = loc || 'empty';
    return loc;
  };
  Object.assign(h, {
    rop6SlmRecord, rop6CeEnsureSlmIndex, rop6CeEnsureField, rop6CeFeedSlmNames,
    rop6CeMissionLocationText, rop6CeFieldBytes, rop6SlmRecords,
    getField1Bytes: () => field1Bytes,
    setField1Bytes: (v) => { field1Bytes = v; },
  });
}

/** @param {any} h */
function installRop6Drawables(h) {
  const { canvas, ROP6_MEM_BUDGET, boot, fetchBytes6, dsSet, refusalOf } = h;
  const rop6DsSet = dsSet;
  const rop6PaintDrawableCache = new WeakMap();
  const rop6ReleaseImgDrawable = (im) => {
    const rgba = im?.rgba ?? im?.im?.rgba;
    if (!rgba) return;
    const cv = rop6PaintDrawableCache.get(rgba);
    if (cv) {
      releaseDrawable(cv);
      rop6PaintDrawableCache.delete(rgba);
    }
  };
  const rop6SpriteMap = new BoundedAssetCache({
    maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.08),
    maxEntries: 256,
    sizeOf: (p) => (p ? Math.max(2048, ((p.frames?.length ?? 0) * 128) + ((p.spriteDatas?.length ?? 0) * 256)) : 64),
  });
  const rop6PortraitImgCache = new BoundedAssetCache({
    // Rebalanced with rop6FaImg at 0.38 plus 0.33 for 0.71 of the 160 MiB budget.
    // One live Talent frame (_sgColorBack + _sgShadow0..2 + UI/pads) needs about
    // 35.4 MiB with rgba bytes counted twice. General interactive prewarm is
    // about 9.25 MiB and the talk stop cue adds about 3.09 MiB when that line
    // starts for about 12.34 MiB combined at that point. The 52.8 MiB cap fits
    // live art plus this warming while oversized sets stay out of prewarm.
    // The old 0.16 cap at 25.6 MiB thrashed under the live frame alone.
    maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.33),
    sizeOf: (v) => (v?.rgba?.byteLength ? v.rgba.byteLength * 2 : 64),
    onEvict: (_k, v) => rop6ReleaseImgDrawable(v),
  });
  const rop6BaseSets = new BoundedAssetCache({ maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.04), maxEntries: 128 });
  let rop6RbDrawableFails = 0;
  const rop6PaintDrawableOf = (src) => {
    if (!src || typeof src !== 'object') return src;
    if (typeof src.getContext === 'function' || typeof src.transferToImageBitmap === 'function') return src;
    const { width, height, rgba } = src;
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0
      || !(rgba instanceof Uint8Array) || rgba.length !== width * height * 4) return src;
    let cv = rop6PaintDrawableCache.get(rgba);
    if (cv === null) return null;
    if (!cv) {
      cv = document.createElement('canvas');
      cv.width = width;
      cv.height = height;
      const cx2 = cv.getContext('2d');
      if (!cx2) {
        rop6PaintDrawableCache.set(rgba, null);
        rop6RbDrawableFails += 1;
        canvas.dataset.rop6DrawableFail = String(rop6RbDrawableFails);
        if (rop6RbDrawableFails === 1 || rop6RbDrawableFails % 100 === 0) {
          const hostWin = h.win ?? (typeof document !== 'undefined' ? document.defaultView : null);
          try {
            hostWin?.console?.warn?.(`[rop6] ${rop6RbDrawableFails} image(s) skipped: an offscreen canvas refused a 2d context (${width}x${height})`);
          } catch { /* expected: host console may be unavailable */ }
        }
        return null;
      }
      cx2.putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.length), width, height), 0, 0);
      rop6PaintDrawableCache.set(rgba, cv);
    }
    return cv;
  };
  let rop6PaintCtx = null;
  const rop6PaintCtxOf = (ctx) => {
    if (!rop6PaintCtx) {
      rop6PaintCtx = new Proxy(ctx, {
        get(t, k) {
          if (k === 'drawImage') return (src, ...rest) => { const drawable = rop6PaintDrawableOf(src); if (drawable === null && src) return; t.drawImage(drawable, ...rest); };
          const v = t[k];
          return typeof v === 'function' ? v.bind(t) : v;
        },
        set(t, k, v) { t[k] = v; return true; },
      });
    }
    return rop6PaintCtx;
  };
  void boot;
  void fetchBytes6;
  void rop6DsSet;
  void refusalOf;
  Object.assign(h, {
    rop6PaintDrawableCache, rop6ReleaseImgDrawable, rop6SpriteMap, rop6PortraitImgCache,
    rop6BaseSets, rop6PaintDrawableOf, rop6PaintCtxOf,
  });
}

/** @param {any} h */
function installRop6FieldAssets(h) {
  const { ROP6_MEM_BUDGET, boot, fetchBytes6, rop6SpriteMap, rop6ReleaseImgDrawable } = h;
  const ROP6_FA_DESIGN = Object.freeze({ w: 1280, h: 768 });
  const ROP6_FA_COVER_SETS = Object.freeze([51, 52, 53, 54]);
  const ROP6_FA_RING_SET = 135;
  const { img: rop6FaImg, recs: rop6FaRecs } = rop6CreateFaCaches(ROP6_MEM_BUDGET, (_k, v) => rop6ReleaseImgDrawable(v));
  const fa = { img: rop6FaImg, recs: rop6FaRecs, keep: new Set(), shown: null, res: [] };
  const rop6FaSet = (setNo) => {
    if (!Number.isInteger(setNo) || setNo < 0 || rop6SpriteMap.has(setNo)) return;
    rop6SpriteMap.set(setNo, null);
    fetchBytes6(`blobs/sprite.png/1_${setNo}.bin`).then((b) => {
      rop6SpriteMap.set(setNo, parseRoP6SpriteSet(b instanceof Uint8Array ? b : new Uint8Array(b), setNo));
    }).catch(() => { rop6SpriteMap.delete(setNo); });
  };
  /** @type {Map<string, object>} in-flight field image tickets by key */
  const rop6FaTickets = new Map();
  /**
   * Take the ticket for one completed field image load.
   * The ticket is removed only when it is still the current ticket for
   * the key. True is returned only when the cache still holds the null
   * marker for that key so a stale completion cannot repopulate or
   * clear a reissued request.
   * @param {string} k
   * @param {object} ticket
   * @returns {boolean}
   */
  const rop6FaTakeTicket = (k, ticket) => {
    if (rop6FaTickets.get(k) !== ticket) return false;
    rop6FaTickets.delete(k);
    return rop6FaImg.peek(k) === null;
  };
  /**
   * Forget every in-flight field image ticket after a cache clear.
   * @returns {void}
   */
  const rop6FaClearTickets = () => { rop6FaTickets.clear(); };
  const rop6FaImgReq = (k, imageSetNo, img, keep) => {
    if (keep) { fa.keep.add(k); rop6FaImg.pin(k); }
    if (rop6FaImg.has(k)) return !!rop6FaImg.get(k);
    const ticket = {};
    rop6FaTickets.set(k, ticket);
    rop6FaImg.set(k, null);
    boot.assets.loadImage(imageSetNo, img)
      .then((im) => { if (rop6FaTakeTicket(k, ticket)) rop6FaImg.set(k, im); })
      .catch(() => { if (rop6FaTakeTicket(k, ticket)) rop6FaImg.delete(k); });
    return false;
  };
  const rop6FaWant = (setNo, dataIdx, cutIdx, want, keep) => {
    const parsed = rop6SpriteMap.get(setNo);
    if (!parsed || !Array.isArray(parsed.spriteDatas)) return false;
    const data = parsed.spriteDatas[dataIdx | 0];
    const cut = data && Array.isArray(data.cuts) ? data.cuts[cutIdx | 0] : null;
    const fr = cut ? parsed.frames[cut.frame] : null;
    let ok = true;
    for (const part of fr ? fr.parts : []) {
      const k = `${parsed.header.imageSetNo}:${part.image}`;
      if (want) want.add(k);
      if (!rop6FaImgReq(k, parsed.header.imageSetNo, part.image, keep)) ok = false;
    }
    return ok;
  };
  const rop6FaWantSet = (setNo, want, keep, allCuts) => {
    rop6FaSet(setNo);
    const parsed = rop6SpriteMap.get(setNo);
    if (!parsed || !Array.isArray(parsed.spriteDatas)) return false;
    let ok = true;
    parsed.spriteDatas.forEach((d, i) => {
      const n = Array.isArray(d.cuts) ? (allCuts ? d.cuts.length : Math.min(1, d.cuts.length)) : 0;
      for (let c = 0; c < n; c += 1) if (!rop6FaWant(setNo, i, c, want, keep)) ok = false;
    });
    return ok;
  };
  const rop6FaFieldArt = (map, bytes, want) => {
    let sets = rop6FaRecs.get(map);
    if (!sets && bytes instanceof Uint8Array) {
      try {
        sets = [...new Set(parseRoP6Field(bytes, map).children.filter((c) => c.type === 3 && Number.isInteger(c.setNo)).map((c) => c.setNo))];
      } catch { sets = []; }
      rop6FaRecs.set(map, sets);
    }
    if (!sets) return false;
    let ok = true;
    for (const s of sets) if (!rop6FaWantSet(s, want, false, true)) ok = false;
    return ok;
  };
  const rop6FaCoverArt = (want) => {
    let ok = true;
    for (const s of ROP6_FA_COVER_SETS) if (!rop6FaWantSet(s, want, true, true)) ok = false;
    return ok;
  };
  const rop6FaArtReady = (req) => {
    if (!req) return true;
    if (req.kind === 'cover') return rop6FaCoverArt(null);
    if (req.kind === 'field') return rop6FaFieldArt(req.map, req.bytes, null);
    return true;
  };
  const rop6FaPrefetchMap = (m) => {
    const b = h.rop6CeFieldBytes.get(m);
    if (b) rop6FaFieldArt(m, b, null);
  };
  const rop6FaPlanned = (setNo, dataIdx, cutIdx = 0) => {
    const parsed = rop6SpriteMap.get(setNo);
    if (!parsed || !Array.isArray(parsed.spriteDatas)) return -1;
    const data = parsed.spriteDatas[dataIdx | 0];
    const cut = data && Array.isArray(data.cuts) ? data.cuts[Number.isInteger(cutIdx) ? cutIdx : 0] : null;
    const fr = cut ? parsed.frames[cut.frame] : null;
    return fr ? fr.parts.length : 0;
  };
  Object.assign(h, {
    rop6FaSet, rop6FaImgReq, rop6FaImg, rop6FaRecs, rop6FaWant, rop6FaWantSet,
    rop6FaFieldArt, rop6FaCoverArt, rop6FaArtReady, rop6FaPrefetchMap, rop6FaPlanned,
    fa, ROP6_FA_DESIGN, ROP6_FA_RING_SET, rop6FaClearTickets,
  });
}

/** @param {any} h */
function installRop6FieldPaint(h) {
  const { canvas, ctx2d, dsSet, getPlay, rop6FaWant, rop6FaWantSet, rop6FaCoverArt, rop6FaPlanned, fa, ROP6_FA_DESIGN, ROP6_FA_RING_SET } = h;
  const rop6DsSet = dsSet;
  const rop6FaDeps = {
    set: (s) => h.rop6SpriteMap.get(s) ?? null,
    image: (set, img) => fa.img.get(`${set}:${img}`) ?? null,
  };
  const rop6FaScaled = (fn) => {
    ctx2d.save();
    ctx2d.setTransform(canvas.width / ROP6_FA_DESIGN.w, 0, 0, canvas.height / ROP6_FA_DESIGN.h, 0, 0);
    try { return fn(); } finally { ctx2d.restore(); }
  };
  const faCollectWant = (fv, shown) => {
    const want = new Set();
    const play = getPlay();
    const pendingSwap = play && typeof play.swapNeed === 'function' ? play.swapNeed() : null;
    const objs = fv && Array.isArray(fv.objects) ? fv.objects : [];
    for (const o of objs) {
      if (!o || o.kind !== 'sprite' || !Number.isInteger(o.setNo)) continue;
      if (Number.isInteger(pendingSwap) && pendingSwap !== shown) continue;
      rop6FaWantSet(o.setNo, want, false, true);
    }
    rop6FaCoverArt(null);
    rop6FaWantSet(ROP6_FA_RING_SET, null, true, true);
    return want;
  };
  const faPrune = (shown, want) => {
    if (shown === fa.shown) return;
    for (const k of [...fa.img.keys()]) if (!want.has(k) && !fa.keep.has(k)) fa.img.delete(k);
    fa.shown = shown;
  };
  const faOpsReady = (liveOps, want) => {
    let ready = true;
    for (const op of liveOps) {
      if (!rop6FaWant(op.set, op.motion, Number.isInteger(op.cut) ? op.cut : 0, want)) ready = false;
      if (op.fade2 && Number.isInteger(op.fade2.motion) && !rop6FaWant(op.set, op.fade2.motion, Number.isInteger(op.fade2.cut) ? op.fade2.cut : 0, want)) ready = false;
    }
    return ready;
  };
  const faPaintCover = (ops, cops) => {
    let cvDrawn = 0;
    let cvPlanned = 0;
    let cvFills = 0;
    rop6FaScaled(() => {
      const pCtx = h.rop6PaintCtxOf(ctx2d);
      fa.res = ops.length ? paintRoP6FieldOps(pCtx, ops, rop6FaDeps) : [];
      const cvRes = h.paintCoverLayer(ctx2d, cops, pCtx, rop6FaDeps, rop6FaPlanned, ROP6_FA_DESIGN);
      cvDrawn = cvRes.drawn;
      cvPlanned = cvRes.planned;
      cvFills = cvRes.fills;
    });
    return { cvDrawn, cvPlanned, cvFills };
  };
  const faPublish = (p) => {
    const { shown, fv, ops, want, cv, cops, drawn } = p;
    let loaded = 0;
    for (const k of want) if (fa.img.get(k)) loaded += 1;
    const sum = (key) => fa.res.reduce((n, r) => n + (r[key] | 0), 0);
    rop6DsSet('rop6FieldArt', `${shown ?? '-'}:${ops.length}:${sum('drawn')}/${sum('parts')}/${fa.res.filter((r) => r.skip).length}:${loaded}/${want.size}`);
    rop6DsSet('rop6FieldZoom', String(ops[0]?.zoom ?? fv?.zoom ?? 100));
    rop6DsSet('rop6FieldUids', ops.map((o, i) => `${o.uid}:${o.set}:${o.motion}:${o.x | 0},${o.y | 0}:${(fa.res[i] && fa.res[i].drawn) | 0}/${(fa.res[i] && fa.res[i].parts) | 0}:${Number.isInteger(o.cut) ? o.cut : 0}`).join(';').slice(0, 2400));
    rop6DsSet('rop6FanAnim', ops.map((o) => `${o.uid}:${Number.isInteger(o.cut) ? o.cut : 0},${(o.alpha ?? 100) | 0}${o.fade2 && Number.isInteger(o.fade2.motion) ? `>${o.fade2.motion},${Number.isInteger(o.fade2.cut) ? o.fade2.cut : 0},${(o.fade2.alpha ?? 100) | 0}` : ''}`).join(';').slice(0, 2400));
    rop6DsSet('rop6Cover', cv && cv.kind ? `${cv.kind}:${cv.sub}:${drawn.cvDrawn}/${cops.filter((c) => c.op === 'sprite').length}:${drawn.cvFills}:${(cv.applied || []).join(',').slice(0, 60)}` : '');
    rop6DsSet('rop6CoverOps', cops.map((c) => (c.op === 'sprite' ? `S${c.set}/${c.data}@${c.x},${c.y}` : (c.rect ? `F${c.rect.join(',')}` : 'F*'))).join(' ').slice(0, 600));
    rop6DsSet('rop6CoverSeg', cv && cv.seg ? `${cv.seg.id}:${cv.seg.sub}/${cv.seg.speed}:${cv.seg.f}` : '');
    if (fv && fv.cam) rop6DsSet('rop6FieldCam', `${fv.cam.x | 0},${fv.cam.y | 0}`);
  };
  const rop6FaPaintField = (sv) => {
    fa.res = [];
    const play = getPlay();
    const fv = play && play.fieldView ? play.fieldView() : null;
    const fs = play && play.fieldState ? play.fieldState() : null;
    const shown = fs && fs.loaded && Number.isInteger(fs.fieldNo) ? fs.fieldNo : null;
    const want = faCollectWant(fv, shown);
    faPrune(shown, want);
    const liveOps = fv && Array.isArray(sv.fieldOps) ? sv.fieldOps.filter((o) => o && !o.ring) : [];
    const opsReady = faOpsReady(liveOps, want);
    const ops = opsReady ? liveOps : [];
    const cv = play && play.coverView ? play.coverView() : null;
    const cops = cv && Array.isArray(cv.ops) ? cv.ops : [];
    for (const c of cops) if (c.op === 'sprite') rop6FaWant(c.set, c.data, 0, null, true);
    if (sv.ringOp) rop6FaWant(sv.ringOp.set, sv.ringOp.motion, sv.ringOp.cut, null, true);
    const drawn = faPaintCover(ops, cops);
    faPublish({ shown, fv, ops, want, cv, cops, drawn });
    const as6 = play && play.artState ? play.artState() : null;
    h.recordPaintStats({ stat: h.rop6FaStat, shown, opsReady, ops, cops, cv, cvDrawn: drawn.cvDrawn, cvPlanned: drawn.cvPlanned, as6, play, faRes: fa.res, plannedFn: rop6FaPlanned });
    rop6DsSet('rop6FaStats', `field:${h.rop6FaStat.field}:partial:${h.rop6FaStat.partial}:blank:${h.rop6FaStat.blank}:cover:${h.rop6FaStat.cover}:coverPartial:${h.rop6FaStat.coverPartial}:hold:${as6 ? `${as6.holds.field},${as6.holds.cover}` : '-'}:late:${as6 ? `${as6.late.field},${as6.late.cover}` : '-'}`);
    rop6DsSet('rop6FaMiss', h.rop6FaStat.miss);
  };
  const rop6FaPaintRing = (sv) => {
    const play = getPlay();
    if (!play.fieldView || !play.fieldView()) return;
    const rr = sv.ringOp ? rop6FaScaled(() => paintRoP6FieldOps(h.rop6PaintCtxOf(ctx2d), [sv.ringOp], rop6FaDeps)) : [];
    const all = fa.res.concat(rr);
    rop6DsSet('rop6FieldPaint', `${all.reduce((n, r) => n + (r.drawn | 0), 0)}/${all.reduce((n, r) => n + (r.parts | 0), 0)}/${all.filter((r) => r.skip).length}`);
  };
  Object.assign(h, { rop6FaPaintField, rop6FaPaintRing, rop6FaStat: { field: 0, partial: 0, blank: 0, cover: 0, coverPartial: 0, miss: '' } });
}

/** @param {any} h */
function installRop6Preload(h) {
  const { canvas, boot, fetchBytes6, dsSet, refusalOf, getPlay } = h;
  const rop6DsSet = dsSet;
  const rop6Resident = new Set();
  const rop6RecordInflight = new Set();
  const rop6PreloadRecord = (m) => {
    const play = getPlay();
    if (!Number.isInteger(m) || m < 0 || rop6Resident.has(m) || rop6RecordInflight.has(m) || !play) return;
    rop6RecordInflight.add(m);
    if (play.retryFieldLoad) play.retryFieldLoad(m);
    h.rop6SlmRecord(m).then((u8) => {
      rop6RecordInflight.delete(m);
      const pr = play && play.preloadFieldBytes(u8, m);
      const tag = pr && !pr.refusal ? `+${m}:${pr.band}` : `x${m}`;
      canvas.dataset.rop6Resident = `${canvas.dataset.rop6Resident || ''}${tag}`;
      if (pr && !pr.refusal) { rop6Resident.add(m); h.rop6CeFieldBytes.set(m, u8); }
      else h.rop6SlmRecords.delete(m);
    }).catch((error) => {
      rop6RecordInflight.delete(m);
      if (play && play.fieldLoadFailed) play.fieldLoadFailed(m, { part: 'record', why: refusalOf(error) });
      canvas.dataset.rop6Resident = `${canvas.dataset.rop6Resident || ''}x${m}`;
    });
  };
  const rop6PreloadFrontier = () => {
    const s15 = boot.tables?.sheets?.SET_15;
    rop6PreloadRecord(0);
    rop6PreloadRecord(1);
    if (s15) {
      const dv15 = new DataView(s15.rows.buffer, s15.rows.byteOffset, s15.rows.byteLength);
      for (let e = 0; e < s15.count; e += 1) {
        const m = dv15.getInt16(e * s15.stride + 0x14, true);
        if (m >= 0) rop6PreloadRecord(m);
      }
    }
    rop6PreloadRecord(4);
    rop6PreloadRecord(9);
  };
  let rop6CostumeCatalogWait = null;
  let rop6CostumeCatalogFailed = false;
  const rop6AttachCostumeCatalog = () => {
    const play = getPlay();
    if (play && typeof play.costumeCatalogForPaint === 'function' && play.costumeCatalogForPaint()) return Promise.resolve(true);
    if (rop6CostumeCatalogWait) return rop6CostumeCatalogWait;
    if (rop6CostumeCatalogFailed) return Promise.resolve(false);
    rop6CostumeCatalogWait = Promise.all([
      fetchBytes6('blobs/costume.png/0.bin'),
      ...Array.from({ length: 28 }, (_, k) => fetchBytes6(`blobs/costume.png/1_${k}.bin`)),
    ]).then((parts) => {
      const info = parts[0] instanceof Uint8Array ? parts[0] : new Uint8Array(parts[0]);
      const records = parts.slice(1).map((x) => (x instanceof Uint8Array ? x : new Uint8Array(x)));
      const cat = parseRoP6CostumeCatalog({ info, records });
      play && play.setCostumeCatalog(cat);
      rop6DsSet('rop6Cos', `catalog:${cat.models.length}`);
      rop6CostumeCatalogFailed = false;
      return true;
    }).catch((error) => {
      rop6CostumeCatalogWait = null;
      rop6CostumeCatalogFailed = true;
      canvas.dataset.rop6Cos = `refused:${refusalOf(error)}`;
      return false;
    });
    return rop6CostumeCatalogWait;
  };
  Object.assign(h, {
    rop6Resident, rop6RecordInflight, rop6PreloadRecord, rop6PreloadFrontier,
    rop6AttachCostumeCatalog, getCostumeCatalogFailed: () => rop6CostumeCatalogFailed,
  });
}

/** @param {any} h */
function installRop6Vpf(h) {
  const { ROP6_MEM_BUDGET, boot, fetchBytes6, refusalOf, rop6ReleaseImgDrawable } = h;
  const rop6VpfSpriteSets = new BoundedAssetCache({ maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.04), maxEntries: 128 });
  const rop6VpfSpriteInflight = new Map();
  const rop6VpfImages = new Rop6FrameImageCache({
    maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.12),
    sizeOf: (v) => (v?.im?.rgba?.byteLength ? v.im.rgba.byteLength * 2 : 64),
    onEvict: (_k, v) => rop6ReleaseImgDrawable(v),
  });
  const rop6VpfSpriteEnsure = (set) => {
    const have = rop6VpfSpriteSets.get(set);
    if (have) return have;
    const rec = { st: 'loading' };
    rop6VpfSpriteSets.set(set, rec);
    const promise = fetchBytes6(`blobs/sprite.png/1_${set}.bin`).then((b) => {
      try {
        rec.parsed = parseRoP6SpriteSet(b instanceof Uint8Array ? b : new Uint8Array(b), set);
        rec.st = 'ready';
      } catch (error) { rec.st = 'refused'; rec.why = refusalOf(error); }
      return rec;
    }).catch((error) => {
      rec.st = 'refused'; rec.why = refusalOf(error);
      return rec;
    }).finally(() => {
      if (rop6VpfSpriteInflight.get(set) === promise) rop6VpfSpriteInflight.delete(set);
    });
    rop6VpfSpriteInflight.set(set, promise);
    return rec;
  };
  const artPrefetchGate = createAsyncFormPrefetchGate({
    has: (key) => {
      const setNo = Number(key);
      return Number.isInteger(setNo) && setNo >= 0 && rop6VpfSpriteSets.get(setNo)?.st === 'ready';
    },
    load: async (key) => {
      const setNo = Number(key);
      if (!Number.isInteger(setNo) || setNo < 0) return;
      rop6VpfSpriteEnsure(setNo);
      const inflight = rop6VpfSpriteInflight.get(setNo);
      if (inflight) await inflight;
      const rec = rop6VpfSpriteSets.get(setNo);
      if (!rec || rec.st !== 'ready') throw new Error(rec?.why ?? `rop6-sprite-set-failed:${setNo}`);
    },
  });
  const rop6VpfImageEnsure = (imageSet, img) => {
    const key = `${imageSet}/${img}`;
    const have = rop6VpfImages.get(key);
    if (have) return have;
    const rec = { st: 'loading' };
    rop6VpfImages.set(key, rec);
    boot.assets.loadImage(imageSet, img).then((im) => {
      if (rop6VpfImages.peek(key) !== rec) return;
      rec.im = im; rec.st = 'ready';
      rop6VpfImages.set(key, rec);
    }).catch((error) => { rec.st = 'refused'; rec.why = refusalOf(error); });
    return rec;
  };
  const rop6VpfSpriteSetsToParsed = () => {
    const m = new Map();
    for (const [k, v] of rop6VpfSpriteSets) if (v.st === 'ready') m.set(k, v.parsed);
    return m;
  };
  const imageSetOfSprite = (s) => {
    const v = rop6VpfSpriteSets.get(s);
    return v && v.st === 'ready' ? v.parsed.header.imageSetNo : s;
  };
  Object.assign(h, { rop6VpfSpriteSets, rop6VpfImages, rop6VpfSpriteEnsure, rop6VpfImageEnsure, rop6VpfSpriteSetsToParsed, imageSetOfSprite, rop6VpfSpriteInflight, artPrefetchGate });
}

/** @param {any} h */
function installRop6VpfBlit(h) {
  const { ctx2d, rop6VpfSpriteSets, rop6VpfImages, rop6VpfSpriteEnsure, rop6VpfImageEnsure, rop6VpfSpriteSetsToParsed, imageSetOfSprite } = h;
  const sdImageIds = new WeakMap();
  /**
   * Distinct non-negative integer part images across every cut of one
   * sprite data, cached per sprite-data object.
   * @param {any} parsed
   * @param {any} sd
   * @returns {number[]}
   */
  const distinctSpriteDataImages = (parsed, sd) => {
    if (!sd || !Array.isArray(sd.cuts)) return [];
    const cached = sdImageIds.get(sd);
    if (cached) return cached;
    const seen = new Set();
    for (const cut of sd.cuts) {
      const parts = parsed?.frames?.[cut?.frame]?.parts;
      if (!Array.isArray(parts)) continue;
      for (const p of parts) {
        if (Number.isInteger(p?.image) && p.image >= 0) seen.add(p.image);
      }
    }
    const ids = [...seen];
    sdImageIds.set(sd, ids);
    return ids;
  };
  /**
   * Readiness of one cut: 'ready', 'loading', 'refused:<why>' or 'empty'
   * for a missing/blank frame (never a fallback candidate).
   * @param {any} parsed
   * @param {any} sd
   * @param {number} idx
   * @param {number} imageSet
   * @returns {string}
   */
  const cutFrameStatus = (parsed, sd, idx, imageSet) => {
    const parts = parsed.frames[sd.cuts[idx]?.frame]?.parts;
    if (!Array.isArray(parts) || parts.length === 0) return 'empty';
    for (const p of parts) {
      const r = rop6VpfImages.get(`${imageSet}/${p.image}`);
      if (!r || r.st !== 'ready') return r && r.st === 'refused' ? `refused:${r.why ?? 'image'}` : 'loading';
    }
    return 'ready';
  };
  /**
   * Nearest ready cut to the target: backward first, then forward.
   * Empty cuts are never picked; with none ready the target status wins.
   * @param {any} parsed
   * @param {any} sd
   * @param {number} targetIdx
   * @param {number} imageSet
   * @returns {{ cutIdx: number, status: string }}
   */
  const resolveVpfReadyCut = (parsed, sd, targetIdx, imageSet) => {
    const targetStatus = cutFrameStatus(parsed, sd, targetIdx, imageSet);
    if (targetStatus === 'ready') return { cutIdx: targetIdx, status: 'ready' };
    for (let i = targetIdx - 1; i >= 0; i -= 1) {
      if (cutFrameStatus(parsed, sd, i, imageSet) === 'ready') return { cutIdx: i, status: 'ready' };
    }
    for (let i = targetIdx + 1; i < sd.cuts.length; i += 1) {
      if (cutFrameStatus(parsed, sd, i, imageSet) === 'ready') return { cutIdx: i, status: 'ready' };
    }
    return { cutIdx: targetIdx, status: targetStatus };
  };
  const rop6VpfSteadyBlit = (slots, state, origin, tick) => {
    const slot = roP6SpriteGroupSlotForState(slots, state);
    if (!slot || slot.set === 0xffff) return 'refused:rop6-spritestate-none-slot';
    const rec = rop6VpfSpriteEnsure(slot.set);
    if (rec.st !== 'ready') return rec.st === 'refused' ? `refused:${rec.why ?? 'sprite-set'}` : 'loading';
    const parsed = rec.parsed;
    const sd = parsed.spriteDatas[slot.data];
    if (!sd || !sd.cuts.length) return `refused:rop6-spritestate-no-data:${slot.data}`;
    const cutIdx = roP6CutAtTick(sd.cuts, Number.isInteger(tick) && tick >= 0 ? tick : 0);
    const cutFrame = parsed.frames[sd.cuts[cutIdx].frame];
    if (!cutFrame) return `refused:rop6-spritestate-no-frame:${slot.data}`;
    // An empty frame is a valid blank exit and needs no image or plan
    if (Array.isArray(cutFrame.parts) && cutFrame.parts.length === 0) return 'ready';
    const imageSet = parsed.header.imageSetNo;
    // Ensure every cut's images on each draw: this prefetches sibling cuts
    // on first draw and pins the whole animation in the frame image cache
    // for the current frame (a get hit pins), so beginFrame cannot evict
    // sibling cuts mid-loop and evicted images re-warm while still drawn.
    for (const imgIdx of distinctSpriteDataImages(parsed, sd)) rop6VpfImageEnsure(imageSet, imgIdx);
    const resolved = resolveVpfReadyCut(parsed, sd, cutIdx, imageSet);
    if (resolved.status !== 'ready') return resolved.status;
    const plan = planRoP6Frame({
      slots, state, cutIdx: resolved.cutIdx, sets: rop6VpfSpriteSetsToParsed(), dims: (s, i) => {
        const r = rop6VpfImages.get(`${imageSetOfSprite(s)}/${i}`);
        return r && r.st === 'ready' ? { w: r.im.w, h: r.im.h } : { w: 0, h: 0 };
      }, x: origin.x, y: origin.y,
    });
    if (!plan) return 'loading';
    // Frame/part links already applied canonically by describeRoP6Frame
    // inside planRoP6Frame; never re-apply them here.
    for (const p of plan.frame.parts) {
      const r = rop6VpfImages.get(`${imageSet}/${p.image}`);
      if (!r || r.st !== 'ready') return r && r.st === 'refused' ? `refused:${r.why ?? 'image'}` : 'loading';
    }
    paintRoP6FramePlanned(h.rop6PaintCtxOf(ctx2d), plan, {
      image: (s, i) => {
        const r = rop6VpfImages.get(`${imageSetOfSprite(s)}/${i}`);
        return r && r.st === 'ready' ? { width: r.im.w, height: r.im.h, rgba: r.im.rgba } : null;
      },
    });
    return 'ready';
  };
  /**
   * Settle-aware steady blit for host callers that hold a RAW form age:
   * `cflUiSpriteGroup::ProcessTick` construct-state-0 appear auto-advances
   * to the steady slot when slot-0's cuts finish, and slot 1 then steps at
   * the remaining tick (`rop6SettledSteady`, render/spritestate.js). The
   * settled (state, tick) pair rides the surface-local blit above — the
   * raw blit itself stays surface-local so pre-settled render lanes
   * (`blitSettled` in render/ui-art-host.js) never settle twice.
   * @param {any} slots record slot pairs (or a single-pair list)
   * @param {number} state driver-held state
   * @param {{x:number,y:number}} origin blit origin
   * @param {number} tick guest ticks since the form went live
   * @returns {string} host blit result (`ready` | `loading` | refused…)
   */
  const rop6VpfSettledBlit = (slots, state, origin, tick) => {
    if (!Array.isArray(slots) || slots.length === 0) return 'refused:rop6-spritestate-none-slot';
    // Warm ONLY the appear slot (the settle clock) and the requested
    // steady slot (the `roP6SpriteGroupSlotForState` pick, slots[0] on
    // the state-0 fallback — the same resolution `rop6VpfSteadyBlit`
    // uses). Tail slots past the requested state are uninitialized
    // record bytes on some forms (Form 29 backlog read set 23968
    // there); ensuring them fired a spurious 404 sprite fetch.
    const targetState = Number.isInteger(state) ? state : 1;
    const appear = slots.length > 1 ? slots[0] : null;
    const steady = roP6SpriteGroupSlotForState(slots, targetState) || slots[0];
    for (const slot of [appear, steady]) {
      if (slot && Number.isInteger(slot.set) && slot.set >= 0 && slot.set < 0xffff) rop6VpfSpriteEnsure(slot.set);
    }
    // The appear slot gates the settle clock: while it is still loading a
    // fallback pick would paint the steady slot at the raw tick for one
    // frame. Hold the blit instead (the host retries next frame).
    if (appear && Number.isInteger(appear.set) && appear.set >= 0 && appear.set !== 0xffff) {
      const rec = rop6VpfSpriteSets.get(appear.set);
      if (!rec || rec.st !== 'ready') return rec && rec.st === 'refused' ? `refused:${rec.why ?? 'sprite-set'}` : 'loading';
    }
    const settled = rop6SettledSteady(slots, targetState, tick, (setNo) => {
      const rec = rop6VpfSpriteSets.get(setNo);
      return rec && rec.st === 'ready' ? rec.parsed : null;
    });
    if (!settled.slot) return 'refused:rop6-spritestate-none-slot';
    return rop6VpfSteadyBlit(slots, settled.state, origin, settled.tick);
  };
  void rop6VpfSpriteSets;
  Object.assign(h, { rop6VpfSteadyBlit, rop6VpfSettledBlit });
}

/** @param {any} h */
function installRop6ArtHost(h) {
  const { canvas, ctx2d, boot, fetchBytes6, dsSet, refusalOf, rop6Txt, rop6TxtFontReady, rop6TxtDraw, rop6TxtPlanCache, rop6TxtRects, rop6FaImg, rop6FaRecs, rop6SpriteMap, rop6PortraitImgCache, rop6BaseSets, rop6VpfSpriteSets, rop6VpfImages } = h;
  const rop6DsSet = dsSet;
  const rop6UiArtHost = () => ({
    ctx2d,
    canvas,
    paintCtx: () => h.rop6PaintCtxOf(ctx2d),
    ensureSprite: h.rop6VpfSpriteEnsure,
    ensureImage: h.rop6VpfImageEnsure,
    spriteSets: rop6VpfSpriteSets,
    images: rop6VpfImages,
    spriteSetsToParsed: h.rop6VpfSpriteSetsToParsed,
    imageSetOfSprite: h.imageSetOfSprite,
    blitSteady: h.rop6VpfSteadyBlit,
    blitSettled: h.rop6VpfSettledBlit,
    fetchForm: h.rop6FetchForm,
    infoBytes: () => h.infoBytes,
    tables: () => boot.tables,
    drawText: (d) => rop6TxtDraw(null, d, null),
    fontReady: () => !!(rop6Txt && rop6TxtFontReady()),
    fallbackText: h.fallbackText,
    fallbackRect: h.fallbackRect,
    cssOf: h.fallbackCss,
  });
  // [P1-13] Forms warmed at title landing, by blob index (`rop6FetchForm(n)`
  // reads `1_${n}.bin`, formId = n + 1): Form 6 MapMission banner (1_5),
  // Form 29 BackLog (1_28) and Form 32 CPA (1_31) — the last was missing
  // from every prefetch list, so its first open always paid the fetch.
  const ROP6_ACTIVATE_FORM_BLOBS = Object.freeze([5, 28, 31]);
  const activate = () => {
    for (const n of ROP6_ACTIVATE_FORM_BLOBS) {
      try { if (typeof h.rop6FetchForm === 'function') h.rop6FetchForm(n); } catch { /* expected: a warm-up never breaks activation */ }
    }
    warmRop6SmallGoalImages(h);
    h.rop6SlmRecord(1).then((b) => {
      h.setField1Bytes(b);
      rop6DsSet('rop6Field', 'prefetched:1');
    }).catch((error) => { canvas.dataset.rop6Field = `refused:${refusalOf(error)}`; });
    fetchBytes6('blobs/sprite.png/1_135.bin').then((bb) => {
      const u8 = bb instanceof Uint8Array ? bb : new Uint8Array(bb);
      rop6SpriteMap.set(0x87, parseRoP6SpriteSet(u8, 0x87));
      rop6DsSet('rop6TouchSet', 'resident:135');
    }).catch((error) => { canvas.dataset.rop6TouchSet = `refused:${refusalOf(error)}`; });
    h.rop6CeEnsureSlmIndex();
    for (const m of [0, 1, 4, 9]) {
      h.rop6SlmRecord(m).then((b) => {
        h.rop6CeFieldBytes.set(m, b);
        h.rop6CeFeedSlmNames();
      }).catch(() => { /* expected: that map's location stays '' — the device draws nothing */ });
    }
  };
  const clearIdCaches = () => {
    h.rop6WarmEpoch = (h.rop6WarmEpoch ?? 0) + 1;
    h.rop6SlmRecords.clear();
    h.rop6CeFieldBytes.clear();
    rop6SpriteMap.clear();
    rop6PortraitImgCache.clear();
    rop6BaseSets.clear();
    rop6VpfSpriteSets.clear();
    rop6VpfImages.clear();
    h.rop6VpfSpriteInflight?.clear();
    h.artPrefetchGate?.invalidate();
  };
  const clearUiCaches = () => {
    // Drop field load tickets first so completions landing after the clear stay stale.
    h.rop6FaClearTickets?.();
    rop6FaImg.clear();
    rop6FaRecs.clear();
    rop6TxtRects.clear();
    rop6TxtPlanCache.clear();
  };
  Object.assign(h, { rop6UiArtHost, activate, clearIdCaches, clearUiCaches });
}

/** @param {any} h */
function buildRop6AssetsApi(h) {
  return {
    rop6Txt: h.rop6Txt,
    rop6DpFont: h.rop6DpFont,
    rop6DpFontGate: h.rop6DpFontGate,
    rop6DpFontStart: h.rop6DpFontStart,
    rop6TxtFontReady: h.rop6TxtFontReady,
    rop6TxtDraw: h.rop6TxtDraw,
    rop6TxtFormRect: h.rop6TxtFormRect,
    rop6TxtTakeFace: h.rop6TxtTakeFace,
    rop6FormBlobs: h.rop6FormBlobs,
    rop6InfoEnsure: h.rop6InfoEnsure,
    rop6FetchForm: h.rop6FetchForm,
    rop6FormWait: h.rop6FormWait,
    rop6FetchMenuForms: h.rop6FetchMenuForms,
    get infoBytes() { return h.infoBytes; },
    get menuForms() { return h.menuForms; },
    get menuFormsFailed() { return h.menuFormsFailed; },
    rop6SlmRecord: h.rop6SlmRecord,
    rop6CeEnsureSlmIndex: h.rop6CeEnsureSlmIndex,
    rop6CeEnsureField: h.rop6CeEnsureField,
    rop6CeFeedSlmNames: h.rop6CeFeedSlmNames,
    rop6CeMissionLocationText: h.rop6CeMissionLocationText,
    rop6CeFieldBytes: h.rop6CeFieldBytes,
    rop6Resident: h.rop6Resident,
    rop6RecordInflight: h.rop6RecordInflight,
    rop6PaintDrawableCache: h.rop6PaintDrawableCache,
    rop6ReleaseImgDrawable: h.rop6ReleaseImgDrawable,
    rop6SpriteMap: h.rop6SpriteMap,
    rop6PortraitImgCache: h.rop6PortraitImgCache,
    rop6BaseSets: h.rop6BaseSets,
    rop6PaintDrawableOf: h.rop6PaintDrawableOf,
    rop6PaintCtxOf: h.rop6PaintCtxOf,
    rop6VpfSpriteSets: h.rop6VpfSpriteSets,
    rop6VpfImages: h.rop6VpfImages,
    artPrefetchGate: h.artPrefetchGate,
    rop6VpfSpriteEnsure: h.rop6VpfSpriteEnsure,
    rop6VpfImageEnsure: h.rop6VpfImageEnsure,
    rop6VpfSteadyBlit: h.rop6VpfSteadyBlit,
    rop6VpfSettledBlit: h.rop6VpfSettledBlit,
    rop6VpfSpriteSetsToParsed: h.rop6VpfSpriteSetsToParsed,
    rop6UiArtHost: h.rop6UiArtHost,
    rop6FaPaintField: h.rop6FaPaintField,
    rop6FaPaintRing: h.rop6FaPaintRing,
    rop6FaSet: h.rop6FaSet,
    rop6FaImgReq: h.rop6FaImgReq,
    rop6FaImg: h.rop6FaImg,
    rop6FaFieldArt: h.rop6FaFieldArt,
    rop6FaArtReady: h.rop6FaArtReady,
    rop6FaPrefetchMap: h.rop6FaPrefetchMap,
    rop6FaWantSet: h.rop6FaWantSet,
    rop6FaPlanned: h.rop6FaPlanned,
    rop6FaStat: h.rop6FaStat,
    rop6PreloadRecord: h.rop6PreloadRecord,
    rop6PreloadFrontier: h.rop6PreloadFrontier,
    rop6AttachCostumeCatalog: h.rop6AttachCostumeCatalog,
    getField1Bytes: h.getField1Bytes,
    getCostumeCatalogFailed: h.getCostumeCatalogFailed,
    warmIngameGuide: (play) => warmRop6IngameGuide(h, play),
    warmFirstCashHelp: (play) => warmRop6FirstCashHelp(h, play),
    warmHubEntryGuides: (play) => warmRop6HubEntryGuides(h, play),
    activate: h.activate,
    clearIdCaches: h.clearIdCaches,
    clearUiCaches: h.clearUiCaches,
  };
}

/**
 * @param {any} deps
 * @returns {any}
 */
export function createRop6AssetsHost(deps) {
  const h = { ...deps };
  installRop6Font(h);
  installRop6TxtDraw(h);
  installRop6Forms(h);
  installRop6Slm(h);
  installRop6Drawables(h);
  installRop6FieldAssets(h);
  installRop6FieldPaint(h);
  installRop6Preload(h);
  installRop6Vpf(h);
  installRop6VpfBlit(h);
  installRop6ArtHost(h);
  return buildRop6AssetsApi(h);
}
