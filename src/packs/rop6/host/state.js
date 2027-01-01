// @ts-check
/**
 * Pack-6 host state and pure helpers.
 *
 * This module owns the explicit host state containers (`createRop6HostState`),
 * the form-stack reconciler and the pure helpers that used to sit at the top or
 * bottom of `src/packs/rop6/index.js`. It imports only pack-6 core/ui/render/
 * resources plus the shared platform ui-stack, so the host layer stays below
 * the core/ui/render/resources layers in the architecture graph.
 */

import { BoundedAssetCache } from '../../../platform/adapters/resource-scope.js';
import { createFormStack } from '../../../platform/ui-stack/form-stack.js';
import { createAsyncFormPrefetchGate } from '../../../platform/ui-stack/prefetch-gate.js';
import {
  applyRoP6Patch,
  getActiveRoP6PatchPolicy,
  resolveRoP6PatchPolicy,
  setActiveRoP6PatchPolicy,
} from '../core/patches/policy.js';
import { createRoP6CostumeStore } from '../ui/costume.js';
import { ROP6_THEATER_HUB_TWIN } from '../ui/theater.js';
import { paintRoP6FieldOps } from '../render/paint.js';
import { Rop6FrameImageCache } from './ui-image-cache.js';

/**
 * @param {any} target
 * @returns {boolean}
 */
function isEditableKeyTarget(target) {
  if (!target || typeof target !== 'object') return false;
  const tag = String(target.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable === true;
}

/**
 * @param {any} event
 * @param {any} [doc]
 * @returns {boolean}
 */
function isPlainEscapeKey(event, doc = globalThis.document) {
  if (!event || event.repeat || event.key !== 'Escape') return false;
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return false;
  if (isEditableKeyTarget(event.target)) return false;
  return !(doc && isEditableKeyTarget(doc.activeElement));
}

/** @type {WeakMap<object, object>} */
const ROP6_BOOT_OPTIONS = new WeakMap();
let rop6PatchPolicyRefCount = 0;
/** @type {any} */
let rop6PatchPolicyRootPrev = null;

/**
 * Remember the boot options for a shell before `startRoP6` acquires the patch
 * policy for it.
 * @param {any} hostShell
 * @param {any} options
 * @returns {void}
 */
export function rememberRoP6BootOptions(hostShell, options) {
  if (hostShell && options) ROP6_BOOT_OPTIONS.set(hostShell, options);
}

/**
 * @param {any} hostShell
 * @param {any} [directOpts]
 * @returns {{ prev: any, changed: boolean, policy: any, released: boolean }}
 */
export function acquireRoP6PatchPolicy(hostShell, directOpts = null) {
  const bootOpts = hostShell ? (ROP6_BOOT_OPTIONS.get(hostShell) ?? directOpts ?? null) : (directOpts ?? null);
  if (hostShell) ROP6_BOOT_OPTIONS.delete(hostShell);
  const policy = resolveRoP6PatchPolicy(bootOpts);
  const prev = getActiveRoP6PatchPolicy();
  if (rop6PatchPolicyRefCount === 0) rop6PatchPolicyRootPrev = prev;
  rop6PatchPolicyRefCount += 1;
  const changed = policy !== prev;
  if (changed) setActiveRoP6PatchPolicy(policy);
  return { prev, changed, policy, released: false };
}

/**
 * @param {{ released?: boolean, changed?: boolean, prev?: any } | null} patchCtx
 * @returns {void}
 */
export function releaseRoP6PatchPolicy(patchCtx) {
  if (!patchCtx || patchCtx.released) return;
  patchCtx.released = true;
  rop6PatchPolicyRefCount = Math.max(0, rop6PatchPolicyRefCount - 1);
  if (rop6PatchPolicyRefCount === 0) {
    if (rop6PatchPolicyRootPrev) setActiveRoP6PatchPolicy(rop6PatchPolicyRootPrev);
    rop6PatchPolicyRootPrev = null;
  } else if (patchCtx.changed && patchCtx.prev) {
    setActiveRoP6PatchPolicy(patchCtx.prev);
  }
}

/**
 * @param {any} s
 * @param {any} patchPolicy
 * @returns {{ color: number | null, text: string }}
 */
export function rop6ParseTlRuns(s, patchPolicy) {
  const str = String(s || '');
  /** @type {number | null} */
  let color = null;
  let out = '';
  for (let i = 0; i < str.length; i += 1) {
    const c = str.charCodeAt(i);
    if (c === 0x07) {
      const next = i + 1 < str.length ? str.charCodeAt(i + 1) : -1;
      const isDigit = next >= 0x30 && next <= 0x39;
      if (!isDigit && applyRoP6Patch(patchPolicy, 'ROP6-B01', 'index.rop6TlRuns:color-digit', { next, pos: i })) {
        continue;
      }
      if (color === null && next >= 0) color = next - 0x30;
      i += 1;
      continue;
    }
    if (c < 0x20) { if (c === 0x0a) out += ' '; continue; }
    out += str[i];
  }
  const validColor = color !== null && Number.isInteger(color) && color >= 0 && color <= 9 ? color : null;
  return { color: validColor, text: out };
}

/**
 * @param {any} canvas
 * @returns {{ w: number, h: number }}
 */
export function rop6MeasureContainerSurface(canvas) {
  const parent = canvas?.parentElement;
  if (parent && typeof parent.getBoundingClientRect === 'function') {
    const pr = parent.getBoundingClientRect();
    const pw = Math.floor(pr.width);
    const ph = Math.floor(pr.height);
    if (pw > 0 && ph > 0) return { w: pw, h: ph };
  }
  if (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerHeight > 0) {
    return { w: Math.floor(window.innerWidth), h: Math.floor(window.innerHeight) };
  }
  const cr = canvas.getBoundingClientRect();
  return { w: Math.floor(cr.width), h: Math.floor(cr.height) };
}

/**
 * @param {any} gs
 * @param {any} store
 * @returns {void}
 */
export function rop6CopyCosBuyFromGs(gs, store) {
  if (typeof gs?.getCosBuyState !== 'function') return;
  for (let c = 0; c < store.charCount; c += 1) {
    for (let s = 0; s < 200; s += 1) {
      const v0 = gs.getCosBuyState(c, 0, s);
      if (v0 > 0) store.setCosBuyState(c, 0, s, v0);
      const v1 = gs.getCosBuyState(c, 1, s);
      if (v1 > 0) store.setCosBuyState(c, 1, s, v1);
    }
  }
}

/**
 * @param {any} gs
 * @param {number} charCount
 * @returns {any}
 */
export function rop6BuildCostumeStoreFromGs(gs, charCount) {
  const store = createRoP6CostumeStore({ charCount: Math.max(1, charCount | 0), theater: true });
  store.initCosBuyableData();
  if (gs?.costume?.wear) store.wear.set(gs.costume.wear.slice(0, store.wear.length));
  if (gs?.costume?.buy) store.buy.set(gs.costume.buy.slice(0, store.buy.length));
  rop6CopyCosBuyFromGs(gs, store);
  return store;
}

/**
 * @param {any} store
 * @param {any} gs
 * @returns {void}
 */
export function rop6CopyCosBuyToGs(store, gs) {
  if (typeof gs.setCosBuyState !== 'function' || !store.owned) return;
  for (let c = 0; c < store.charCount; c += 1) {
    const base = c * 400;
    for (let s = 0; s < 200; s += 1) {
      const v0 = store.owned[base + s] & 3;
      if (v0 > 0) gs.setCosBuyState(c, 0, s, v0);
      const v1 = store.owned[base + 200 + s] & 3;
      if (v1 > 0) gs.setCosBuyState(c, 1, s, v1);
    }
  }
}

/**
 * @param {any} store
 * @param {any} gs
 * @returns {void}
 */
export function rop6SyncCostumeStoreToGs(store, gs) {
  if (!store || !gs?.costume) return;
  if (gs.costume.wear && store.wear) {
    const n = Math.min(gs.costume.wear.length, store.wear.length);
    for (let i = 0; i < n; i += 1) gs.costume.wear[i] = store.wear[i];
  }
  if (gs.costume.buy && store.buy) {
    const n = Math.min(gs.costume.buy.length, store.buy.length);
    for (let i = 0; i < n; i += 1) gs.costume.buy[i] = store.buy[i];
  }
  rop6CopyCosBuyToGs(store, gs);
}

/**
 * @param {any} hubScreen
 * @param {any} menuMode
 * @returns {void}
 */
export function rop6StepCollectionArt(hubScreen, menuMode) {
  const cc = hubScreen?.kind === 'collection' ? hubScreen.screen : null;
  if (cc?.state && (cc.state.artOpen || cc.state.artFade)) cc.stepArt(1);
  const mc = menuMode?.driver === 'CollectionMenu' ? menuMode.screen : null;
  if (mc?.state && (mc.state.artOpen || mc.state.artFade)) mc.stepArt(1);
}

/**
 * @param {any} m
 * @param {number} dx
 * @param {number} dy
 * @returns {boolean}
 */
export function rop6IsMistTheaterTwinHit(m, dx, dy) {
  if (!Array.isArray(m?.hub?.visible) || !m.hub.visible.includes('m_pnlTouch_MistTheaterBtn')) return false;
  return dx >= ROP6_THEATER_HUB_TWIN.x
    && dx < ROP6_THEATER_HUB_TWIN.x + ROP6_THEATER_HUB_TWIN.w
    && dy >= ROP6_THEATER_HUB_TWIN.y
    && dy < ROP6_THEATER_HUB_TWIN.y + ROP6_THEATER_HUB_TWIN.h;
}

/**
 * @param {any} canvas
 * @param {any} surface
 * @param {any} bootSurface
 * @param {{ w: number, h: number }} dpCss
 * @param {number} kNow
 * @param {(fullview: number) => void} applyFullView
 * @returns {boolean}
 */
export function rop6SyncLetterboxSurface(canvas, surface, bootSurface, dpCss, kNow, applyFullView) {
  const box = rop6MeasureContainerSurface(canvas);
  if (!Number.isInteger(box.w) || !Number.isInteger(box.h) || box.w <= 0 || box.h <= 0) return false;
  const sameBox = box.w === surface.width && box.h === surface.height;
  const sameBacking = canvas.width === Math.ceil(dpCss.w * kNow) && canvas.height === Math.ceil(dpCss.h * kNow);
  if (sameBox && sameBacking) return false;
  try { surface.width = box.w; surface.height = box.h; } catch { /* expected: surface shape may be frozen */ }
  try { if (bootSurface) { bootSurface.width = box.w; bootSurface.height = box.h; } } catch { /* expected: boot surface may be hostless/frozen */ }
  applyFullView(0);
  canvas.dataset.rop6Surface = `${box.w}x${box.h}`;
  return true;
}

/**
 * @param {any} scr
 * @param {number} dx
 * @param {number} dy
 * @param {any} gs
 * @param {((key: string, value: string | null) => void) | null | undefined} onDataset
 * @returns {{ hit: string, confirm?: boolean }}
 */
export function rop6AnswerCostumePopupTap(scr, dx, dy, gs, onDataset) {
  const ans = typeof scr.answerPopup === 'function' ? scr.answerPopup(scr.popup, dx, dy) : null;
  if (ans?.intent && (ans.intent.confirm === true || ans.intent.confirm === false)) {
    if (typeof scr.answerBuyQuestion === 'function') scr.answerBuyQuestion(ans.intent.confirm, { row: scr.popupRow });
    scr.popup = null;
    scr.popupRow = null;
    rop6SyncCostumeStoreToGs(scr.store, gs);
    onDataset?.(`popup:${ans.intent.confirm ? 'yes' : 'no'}`, null);
    return { hit: 'character-popup', confirm: ans.intent.confirm };
  }
  if (ans?.closed) {
    scr.popup = null;
    scr.popupRow = null;
  }
  return { hit: 'character-popup' };
}

/**
 * @param {any} scr
 * @returns {string}
 */
export function rop6FormatCostumeBands(scr) {
  /** @type {string[]} */
  const bands = [];
  try {
    for (const part of [0, 1]) {
      for (const b of scr.rowBands(part)) bands.push(`p${part}r${b.row}:${b.left},${b.y},${b.right - b.left},${b.h}`);
    }
  } catch { /* expected: rowBands diagnostic metadata is optional */ }
  return [...bands, 'cancel:64,53'].join(';');
}

/**
 * @param {any} scr
 * @param {number} dx
 * @param {number} dy
 * @param {{ gs: any, onSound?: ((t: any) => void) | null, onClose?: (() => void) | null, onDataset?: ((key: string, value: string | null) => void) | null }} args
 * @returns {any}
 */
export function rop6HandleCostumeTapWithPopup(scr, dx, dy, { gs, onSound, onClose, onDataset }) {
  if (scr.popup) return rop6AnswerCostumePopupTap(scr, dx, dy, gs, onDataset);
  const t = scr.tapCostume(dx, dy);
  onSound?.(t);
  const ec = (t && t.economy) || {};
  if (ec.action === 'buy-question' && typeof scr.openBuyQuestion === 'function') {
    const q = scr.openBuyQuestion(ec.row, ec.part, { origin: { x: dx, y: dy } });
    if (q?.popup) {
      scr.popup = q.popup;
      scr.popupRow = q.row;
    }
  }
  rop6SyncCostumeStoreToGs(scr.store, gs);
  onDataset?.(`${ec.action || 'none'}:${ec.row ?? ec.dir ?? ''}`, rop6FormatCostumeBands(scr));
  if (t?.hit === 10976) onClose?.();
  return t;
}

/**
 * @param {any} screen
 * @param {(events: any[]) => void} onEvents
 * @returns {void}
 */
export function rop6StepTheaterPlayTick(screen, onEvents) {
  const S = screen?.state;
  if (!S || S.screen !== 'play') return;
  const player = S.playing?.player ?? S.play ?? null;
  if (!player || player.paused || player.waiting?.kind !== 'ticks') return;
  const evs = typeof player.step === 'function' ? player.step() : [];
  if (Array.isArray(evs) && evs.length) onEvents(evs);
  if (player.finished && typeof screen.tap === 'function') {
    const r = screen.tap(0, 0);
    if (Array.isArray(r?.events) && r.events.length) onEvents(r.events);
  }
}

/**
 * @param {any} via
 * @returns {boolean}
 */
export function rop6IsContinueVia(via) {
  return via === 'hub-continue' || via === 'episode-continue';
}

/**
 * @param {any} couponInputs
 * @param {any} thmInputs
 * @returns {void}
 */
export function rop6CleanupOverlayDom(couponInputs, thmInputs) {
  try { couponInputs?.root?.remove?.(); } catch { /* expected: overlay node may already be detached */ }
  try { thmInputs?.field?.remove?.(); } catch { /* expected: theater input node may already be detached */ }
  try { globalThis.document?.getElementById?.('rop6-eb-inputs')?.remove?.(); } catch { /* expected: DOM may be absent in headless/Node */ }
  try { globalThis.document?.getElementById?.('rop6-thm-field')?.remove?.(); } catch { /* expected: DOM may be absent in headless/Node */ }
}

/**
 * @param {any} rec
 * @param {any} sd
 * @returns {{ mist: number, invite: number, events: number, postNew: number, shopEvent: number, newEpisode: number }}
 */
export function rop6ExtractLobbyFlags(rec, sd) {
  const json = rec?.json || sd?.lobbyStatus || {};
  const btn = json.button || json.info || {};
  const badge = json.badge || json.info || {};
  const badges = sd?.badges || {};
  return {
    mist: Number(badges.theatre ?? btn.theatre_onoff ?? 0),
    invite: Number(badges.invite ?? btn.recommend_onoff ?? 0),
    events: Number(badges.eventNoti ?? badge.eventnoti_badge ?? badge.event_onoff ?? 0),
    postNew: Number(badges.post ?? badge.post_count ?? 0),
    shopEvent: Number(badges.shopEvent ?? badge.shop_event_onoff ?? 0),
    newEpisode: Number(badges.episode ?? badge.new_episode_onoff ?? 0),
  };
}

export const ROP6_MILESTONE_ENTRY_BLOCK = 2009; // shipped chunk-3 scene, 34 real print lines

/**
 * Paint GameEffectObj_Cover wipe ops over the field (level 0, under the talk layer).
 * @param {any} ctx2d
 * @param {any[]} cops
 * @param {any} paintCtx
 * @param {any} deps
 * @param {(setNo: number, dataIdx: number, cutIdx?: number) => number} plannedFn
 * @param {{ w: number, h: number }} design
 * @returns {{ drawn: number, planned: number, fills: number }}
 */
export function rop6PaintCoverLayer(ctx2d, cops, paintCtx, deps, plannedFn, design) {
  let drawn = 0;
  let planned = 0;
  let fills = 0;
  for (const c of cops) {
    if (c.op === 'sprite') {
      const r = paintRoP6FieldOps(paintCtx, [{ op: 'sprite', set: c.set, motion: c.data, x: c.x, y: c.y }], deps);
      drawn += r.reduce((n, x) => n + (x.drawn | 0), 0);
      const pl = plannedFn(c.set, c.data);
      planned += pl < 0 ? 1 : pl; // a non-resident set counts as owed
    } else if (c.op === 'fill') {
      const a = ((c.argb >>> 24) & 0xff) / 255;
      ctx2d.fillStyle = `rgba(${(c.argb >>> 16) & 0xff},${(c.argb >>> 8) & 0xff},${c.argb & 0xff},${a})`;
      if (!c.rect) { ctx2d.fillRect(0, 0, design.w, design.h); fills += 1; } // Draw_Covered @0x19c51c: the whole target
      else if (c.rect[2] > 0 && c.rect[3] > 0) { ctx2d.fillRect(c.rect[0], c.rect[1], c.rect[2], c.rect[3]); fills += 1; }
    }
  }
  return { drawn, planned, fills };
}

/**
 * Field-art image + record caches sized for peak 45 MiB single-field RGBA budget.
 * The image cache pins the working set touched by each guest frame so one
 * ready field can stay resident above the nominal cap.
 * @param {number} memBudget
 * @param {any} onEvict
 * @returns {{ img: Rop6FrameImageCache, recs: BoundedAssetCache }}
 */
export function rop6CreateFaCaches(memBudget, onEvict) {
  const img = new Rop6FrameImageCache({
    maxBytes: Math.floor(memBudget * 0.38),
    sizeOf: (v) => (v?.rgba?.byteLength ? v.rgba.byteLength : 64),
    onEvict,
  });
  const recs = new BoundedAssetCache({ maxBytes: Math.floor(memBudget * 0.02), maxEntries: 128 });
  return { img, recs };
}

/**
 * Request the shown field's sprite sets unless a field swap is already pending.
 * @param {any} play
 * @param {any} fv
 * @param {number | null} shown
 * @param {Set<string>} want
 * @param {(setNo: number, want: Set<string> | null, keep: boolean, allCuts: boolean) => boolean} wantSetFn
 * @returns {void}
 */
export function rop6FaRequestShownArt(play, fv, shown, want, wantSetFn) {
  const pendingSwap = typeof play.swapNeed === 'function' ? play.swapNeed() : null;
  if (Number.isInteger(pendingSwap) && pendingSwap !== shown) return;
  const objs = fv && Array.isArray(fv.objects) ? fv.objects : [];
  for (const o of objs) {
    if (o && o.kind === 'sprite' && Number.isInteger(o.setNo)) wantSetFn(o.setNo, want, false, true);
  }
}

/**
 * Update cumulative QA field/cover partial/blank counters after a paint pass.
 * @param {{
 *   stat: any, shown: number | null, opsReady: boolean, ops: any[], cops: any[],
 *   cv: any, cvDrawn: number, cvPlanned: number, as6: any, play: any, faRes: any[],
 *   plannedFn: (setNo: number, dataIdx: number, cutIdx?: number) => number,
 * }} args
 * @returns {void}
 */
export function rop6FaRecordPaintStats({ stat, shown, opsReady, ops, cops, cv, cvDrawn, cvPlanned, as6, play, faRes, plannedFn }) {
  if (shown !== null && !opsReady) {
    if (as6 && as6.shownVia === 'moment') { stat.partial += 1; stat.miss = `field:${shown}:held-moment-incomplete@${play.block}`; }
    else stat.blank += 1;
  } else if (shown !== null) {
    stat.field += 1;
    const miss = ops.map((o, i) => {
      const pl = plannedFn(o.set, o.motion, o.cut)
        + (o.fade2 && Number.isInteger(o.fade2.motion) ? plannedFn(o.set, o.fade2.motion, o.fade2.cut) : 0);
      return { o, r: faRes[i], pl };
    }).find(({ r, pl }) => (pl < 0 ? 1 : pl) > ((r && r.drawn) | 0));
    if (miss) { stat.partial += 1; stat.miss = `field:${shown}:uid${miss.o.uid}:${miss.o.set}/${miss.o.motion}:${(miss.r && miss.r.drawn) | 0}/${miss.pl}@${play.block}`; }
  }
  if (cops.some((c) => c.op === 'sprite')) {
    stat.cover += 1;
    if (cvDrawn < cvPlanned) { stat.coverPartial += 1; stat.miss = `cover:${cv.sub}:${cvDrawn}/${cvPlanned}@${play.block}`; }
  }
}

// [P6-UI-27] the verdict/QTE fullscreen dim: FillAlphaRect(0x50) @0x1a9b5e
// means 80% black, not 80/255. The old 0.314 washed the scene out.
export const ROP6_QTE_DIM_ALPHA = 0.80;

/** [P6-UI-06] The shipped Theater forms (native ids 43..56). */
export const ROP6_THEATER_FORM_IDS = Object.freeze(
  Array.from({ length: 14 }, (_, i) => 43 + i),
);

/**
 * [P6-UI-06] Ask for EVERY Theater form in one pass (native ids 43..56 ->
 * gameui form indexes id-1). The old ensure returned on the first non-ready
 * blob, so a cold Theater needed one click per form; this helper always
 * touches all 14, starts all fetches, and reports what is still missing.
 *
 * @param {(formIndex:number) => any} fetchForm rop6FetchForm-like accessor
 * @returns {{ ids:number[], forms:{id:number, rec:object|null}[], missing:number[] }}
 */
export function rop6TheaterFormBatch(fetchForm) {
  const ids = [...ROP6_THEATER_FORM_IDS];
  if (typeof fetchForm !== 'function') return { ids, forms: [], missing: ids };
  const forms = ids.map((id) => {
    let rec = null;
    try { rec = fetchForm(id - 1) || null; } catch (error) { rec = { st: 'refused', why: String((error && /** @type {any} */ (error).message) || error) }; }
    return { id, rec };
  });
  return { ids, forms, missing: forms.filter(({ rec }) => !rec || rec.st !== 'ready').map(({ id }) => id) };
}

/**
 * [P6-UI-11] The ONLY native LoadIngameState states whose ShowField tail runs
 * RunMapFirstScript from a drained field are 5 (Continue load) and 6 (the
 * ChangeMap one-shot arm). A floor tap must never re-fire the map's first
 * script from an arbitrary empty pixel.
 *
 * @param {{pending?:number|null, loadState?:number|null, ingameState?:number|null}|null} crossState
 * @returns {5|6|null}
 */
export function rop6FieldReshowStateGate(crossState) {
  if (!crossState || typeof crossState !== 'object') return null;
  const state = Number.isInteger(crossState.loadState) ? crossState.loadState : (Number.isInteger(crossState.ingameState) ? crossState.ingameState : null);
  if (state !== null) return state === 5 || state === 6 ? state : null;
  return crossState.pending === 1 ? 6 : null;
}

/**
 * [P6-UI-01] Escape on an open/queued CommonPop: answer the option screen
 * BEFORE clearing `popupOpt` (OptionMenu.st.popup falls back to null and X
 * unlocks), cancel a pending Save/Load confirm, then close the visual popup.
 * The host's popup state is mutated in place; no paint module is touched.
 *
 * @param {{ov?:any, applyOptionIntent?:((it: any, screen: any) => void)|null, closePopup?:((pop: any) => void)|null, onDataset?:((key: string, value: string) => void)|null, onShopPopupAnswer?:((confirm: boolean) => void)|null, onShopPopupCancel?:(() => void)|null}} [args]
 * @returns {{answered:boolean, closed:boolean}}
 */
export function rop6DismissOverlayPopupForEscape({ ov, applyOptionIntent = null, closePopup = null, onDataset = null, onShopPopupAnswer = null, onShopPopupCancel = null } = {}) {
  if (!ov) return { answered: false, closed: false };
  let answered = false;
  const opt = ov.popupOpt;
  if (opt && opt.screen && typeof opt.screen.answerPopup === 'function') {
    try {
      const intents = opt.screen.answerPopup(false) || [];
      if (typeof applyOptionIntent === 'function') for (const n of intents) applyOptionIntent(n, opt.screen);
      answered = true;
    } catch { /* expected: a dead OptionMenu still clears its popup byte below */ }
  }
  const pop = ov.popup;
  if (ov.popupShop) {
    ov.popupShop = false;
    answered = true;
    try {
      if (typeof onShopPopupCancel === 'function') onShopPopupCancel();
      else if (typeof onShopPopupAnswer === 'function') onShopPopupAnswer(false);
    } catch { /* expected: a dead shop screen still clears its popup byte below */ }
  }
  if (ov.popupSaveResult) {
    ov.popupSaveResult = false;
    answered = true;
  }
  if (ov.popupSaveLoad) {
    ov.popupSaveLoad = false;
    answered = true;
    if (typeof onDataset === 'function') onDataset('rop6SaveLoad', 'confirm:cancelled');
  }
  if (pop) {
    if (typeof closePopup === 'function') { try { closePopup(pop); } catch { /* expected: a dead popup never blocks Escape */ } }
    ov.popup = null;
  }
  ov.popupPending = null;
  ov.popupOpt = null;
  return { answered, closed: Boolean(pop) };
}

/**
 * Handle Escape on Pack 6: close open overlays/modals or step back from hub
 * sub-screens and episode select within Pack 6; exit cleanly back to the pack
 * selector ONLY when idle on top-level Title or root MainMenu.
 *
 * @param {any} ctx
 * @returns {'none' | 'overlay' | 'subscreen' | 'exit'}
 */
export function handleRoP6EscapeKey(ctx) {
  const {
    event,
    isBlocked = false,
    mode,
    hubScreenKind = null,
    overlayKind = null,
    onCloseOverlay,
    onCloseSubscreen,
    onExitToSelector,
  } = ctx ?? {};
  if (isBlocked || !isPlainEscapeKey(event)) return 'none';
  if (mode === 'screenrate') return 'none';
  if (overlayKind) {
    event.preventDefault?.();
    onCloseOverlay?.(overlayKind);
    return 'overlay';
  }
  if (mode === 'play') return 'none';
  if (mode === 'episode' || (mode === 'mainmenu' && hubScreenKind)) {
    event.preventDefault?.();
    onCloseSubscreen?.();
    return 'subscreen';
  }
  if (mode === 'title' || (mode === 'mainmenu' && !hubScreenKind)) {
    event.preventDefault?.();
    onExitToSelector?.();
    return 'exit';
  }
  return 'none';
}

/**
 * @param {{
 *   listenerOpts: any,
 *   readState: () => any,
 *   onCloseOverlay: (kind: string) => void,
 *   onCloseSubscreen: () => void,
 *   onExitToSelector: () => void,
 * }} args
 * @returns {void}
 */
export function installRoP6EscapeHandler({
  listenerOpts,
  readState,
  onCloseOverlay,
  onCloseSubscreen,
  onExitToSelector,
}) {
  /** @param {any} event */
  const onKeyDown = (event) => {
    const state = readState();
    handleRoP6EscapeKey({
      event,
      ...state,
      onCloseOverlay,
      onCloseSubscreen,
      onExitToSelector,
    });
  };
  try {
    globalThis.document?.addEventListener('keydown', onKeyDown, listenerOpts);
  } catch { /* expected: non-DOM harness */ }
}

/**
 * Reconcile one form-stack entry by key. Active keys are pushed once; inactive
 * keys close the matching entry (and everything above it). Caller input is
 * never mutated.
 * @param {ReturnType<typeof createFormStack>} formStack
 * @param {string} key
 * @param {boolean} active
 * @param {Record<string, unknown>} [spec]
 * @returns {ReturnType<typeof createFormStack>}
 */
export function syncRop6FormStack(formStack, key, active, spec = {}) {
  /** @param {any} entry */
  const match = (entry) => entry.key === key;
  if (active) {
    if (!formStack.has(match)) formStack.push({ key, ...spec });
    return formStack;
  }
  if (formStack.has(match)) formStack.closeFrom(match);
  return formStack;
}

/**
 * Pure canvas draw helpers shared by `index.js`, `hub-menus.js` and the asset
 * host. The canvas/context are read lazily so the helpers survive the boot
 * sequence where the drawable context is created after the deps bag.
 * @param {{ getCanvas?: (() => any) | null, getCtx?: (() => any) | null }} [deps]
 */
export function createRop6CanvasHelpers({ getCanvas = null, getCtx = null } = {}) {
  const canvasOf = () => (typeof getCanvas === 'function' ? getCanvas() : null);
  const rop6PpSx = () => {
    const canvas = canvasOf();
    return canvas ? canvas.width / 1280 : 1;
  };
  const rop6PpSy = () => {
    const canvas = canvasOf();
    return canvas ? canvas.height / 768 : 1;
  };
  /** @param {number} argb */
  const rop6PpCss = (argb) => {
    const u = (argb >>> 0).toString(16).padStart(8, '0');
    return `#${u.slice(2)}`;
  };
  /**
   * @param {{ x: number, y: number, w: number, h: number }} r
   * @param {string} style
   * @param {boolean} [fill]
   */
  const rop6PpRect = (r, style, fill) => {
    const ctx2d = typeof getCtx === 'function' ? getCtx() : null;
    if (!ctx2d) return;
    const sx = rop6PpSx();
    const sy = rop6PpSy();
    if (fill) {
      ctx2d.fillStyle = style;
      ctx2d.fillRect(r.x * sx, r.y * sy, Math.max(1, r.w * sx), Math.max(1, r.h * sy));
    } else {
      ctx2d.strokeStyle = style;
      ctx2d.lineWidth = Math.max(1, Math.round(2 * Math.min(sx, sy)));
      ctx2d.strokeRect(r.x * sx, r.y * sy, Math.max(1, r.w * sx), Math.max(1, r.h * sy));
    }
  };
  /**
   * @param {any} str
   * @param {number} cx
   * @param {number} cy
   * @param {number} size
   * @param {string | number} color
   * @param {string} [align]
   */
  const rop6PpText = (str, cx, cy, size, color, align) => {
    const ctx2d = typeof getCtx === 'function' ? getCtx() : null;
    if (!ctx2d) return;
    const sx = rop6PpSx();
    const sy = rop6PpSy();
    ctx2d.fillStyle = typeof color === 'number' ? rop6PpCss(color) : color;
    ctx2d.font = `${Math.max(6, Math.round(size * sy))}px sans-serif`;
    ctx2d.textAlign = align || 'center';
    ctx2d.textBaseline = 'middle';
    ctx2d.fillText(String(str).slice(0, 80), cx * sx, cy * sy);
    ctx2d.textAlign = 'left';
  };
  return Object.freeze({ rop6PpSx, rop6PpSy, rop6PpCss, rop6PpRect, rop6PpText });
}

/**
 * Legacy Form 36 fade lane kept for offline analysis and compatibility.
 * The live first-entry path uses the Form 36 tutorial guides through the entry modal wrapper.
 * Form 36 is not only a fade in the live path and these helpers must not open over live entries.
 * Sprite sets differ by lane and ages run on the host frame clock with age 9 closed.
 */
export const ROP6_FADE_FORM_ID = 36;
export const ROP6_FADE_SETS = Object.freeze({ mainmenu: 479, ingame: 481, collection: 508, cashshop: 562 });
export const ROP6_FADE_CUTS = 9;

/** @typedef {'mainmenu' | 'ingame' | 'collection' | 'cashshop'} Rop6FadeLane */

/**
 * Resolve one fade lane name, defaulting unknown values to `'mainmenu'`.
 * @param {unknown} entry
 * @returns {Rop6FadeLane}
 */
function rop6FadeLane(entry) {
  if (typeof entry === 'string' && Object.hasOwn(ROP6_FADE_SETS, entry)) {
    return /** @type {Rop6FadeLane} */ (entry);
  }
  return 'mainmenu';
}

/** @returns {{ mainmenu: number, ingame: number, collection: number, cashshop: number }} */
function emptyRop6FadeOpenedAt() {
  return { mainmenu: -1, ingame: -1, collection: -1, cashshop: -1 };
}

/**
 * @param {unknown} entry `mainmenu` | `ingame` | `collection` | `cashshop`
 * @returns {number} sprite set for the fade lane (479 default)
 */
export function rop6FadeSetFor(entry) {
  return ROP6_FADE_SETS[rop6FadeLane(entry)];
}

/**
 * Single-pair slot record for one fade lane (kind-3 shape: blit at state 0).
 * @param {unknown} entry `mainmenu` | `ingame` | `collection` | `cashshop`
 * @returns {Array<{set:number,data:number}>}
 */
export function rop6FadeSlots(entry) {
  return [{ set: rop6FadeSetFor(entry), data: 0 }];
}

/**
 * Note a fade opening on `hostState.fade` at the current host frame.
 * @param {any} hostState
 * @param {unknown} entry `mainmenu` | `ingame` | `collection` | `cashshop`
 * @param {number} tkRun host frame clock
 * @returns {number} the recorded open frame (or -1 when unusable)
 */
export function rop6NoteFadeOpen(hostState, entry, tkRun) {
  const lane = rop6FadeLane(entry);
  const at = Number.isInteger(tkRun) && tkRun >= 0 ? tkRun : 0;
  if (!hostState || typeof hostState !== 'object') return -1;
  if (!hostState.fade || typeof hostState.fade !== 'object') hostState.fade = { openedAt: emptyRop6FadeOpenedAt() };
  if (!hostState.fade.openedAt || typeof hostState.fade.openedAt !== 'object') hostState.fade.openedAt = emptyRop6FadeOpenedAt();
  hostState.fade.openedAt[lane] = at;
  return at;
}

/**
 * Fade age in host frames for one lane, or -1 when closed/not opened.
 * @param {any} hostState
 * @param {unknown} entry `mainmenu` | `ingame` | `collection` | `cashshop`
 * @param {number} tkRun host frame clock
 * @returns {number} age in frames (0 = opening frame), -1 when closed
 */
export function rop6FadeAge(hostState, entry, tkRun) {
  const lane = rop6FadeLane(entry);
  const openedAt = hostState?.fade?.openedAt?.[lane];
  if (!Number.isInteger(openedAt) || openedAt < 0) return -1;
  const now = Number.isInteger(tkRun) && tkRun >= 0 ? tkRun : 0;
  const age = now - openedAt;
  if (age < 0 || age >= ROP6_FADE_CUTS) return -1;
  return age;
}

/**
 * Legacy helper. Paint the open fade overlay for one entry lane through the host settled
 * blit (single-pair record, state 0, age = host frames since open). Returns
 * the painted fade age, or -1 when the fade is closed/unavailable.
 * @param {{ctx2d:any, blitSettled:any, hostState:any, tkRun:any, entry:any, scaleX?:number, scaleY?:number}} p
 * @returns {number}
 */
export function paintRop6FadeOverlay(p) {
  const { ctx2d, blitSettled, hostState, tkRun, entry } = p || {};
  if (!ctx2d || typeof blitSettled !== 'function') return -1;
  const age = rop6FadeAge(hostState, entry, tkRun);
  if (age < 0) return -1;
  const sx = typeof p.scaleX === 'number' && Number.isFinite(p.scaleX) && p.scaleX > 0 ? p.scaleX : 1;
  const sy = typeof p.scaleY === 'number' && Number.isFinite(p.scaleY) && p.scaleY > 0 ? p.scaleY : 1;
  ctx2d.save();
  try {
    if (typeof ctx2d.setTransform === 'function') ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
    blitSettled(rop6FadeSlots(entry), 0, { x: -2, y: -2 }, age);
  } catch { /* expected: a refused fade never breaks the under-form paint */ } finally {
    if (typeof ctx2d.restore === 'function') ctx2d.restore();
  }
  return age;
}

/**
 * Create the explicit Pack-6 host state containers shared by the extracted host
 * modules. All mutable surface/mode/play/assets/overlay/hub/theater/tools/
 * ingame/input/tk state has one named owner here instead of loose closure lets.
 * @param {{ fetchFormBlob?: ((key: string) => Promise<unknown> | unknown) | null }} [options]
 */
export function createRop6HostState({ fetchFormBlob = null } = {}) {
  const formStack = createFormStack();
  const prefetchGate = createAsyncFormPrefetchGate({
    load: async (key) => (typeof fetchFormBlob === 'function' ? fetchFormBlob(key) : null),
  });
  return {
    formStack,
    prefetchGate,
    surface: {
      canvas: null,
      ctx2d: null,
      width: 0,
      height: 0,
      css: { w: 0, h: 0 },
      k: 1,
    },
    mode: { current: 'title' },
    play: {
      current: null,
      resumeGs: null,
      resumeBlock: ROP6_MILESTONE_ENTRY_BLOCK,
      resumeFromSave: false,
      resumeTimer: null,
      resumeCover: null,
      rsTail: null,
      rsForced: false,
      rsPending: null,
      rsLegacyPos: null,
      swapSeen: '',
      soundLastCount: 0,
    },
    assets: {
      resident: new Set(),
      recordInflight: new Set(),
      faShown: null,
      faRes: [],
      infoBytes: null,
      menuForms: null,
      menuFormsFailed: null,
    },
    overlays: {
      popupMount: null,
      popup: null,
      popupPending: null,
      popupOpt: null,
      popupSaveLoad: false,
      popupShop: false,
      popupSaveResult: false,
      pendingSaveLoadConfirm: false,
      talk: null,
      mono: null,
      monoPending: null,
      banner: null,
      smallGoals: null,
      itempop: null,
      skipui: null,
      queue: { banner: [], itempop: [], inven: [] },
      hintShown: [],
      missionIndent: null,
      backlog: { screen: null, plan: null },
      ingTalentPop: null,
      ingTalentStamp: '',
      focusDown: new Map(),
      upPointerId: null,
      ingSounds: 0,
    },
    hub: {
      current: null,
      screen: null,
      pending: null,
      voiceAsk: null,
      lobby: null,
      screenRate: null,
      episodeSelected: -1,
      episodeSidePage: 0,
      entryEpisodeOwner: null,
    },
    theater: { server: null, mounted: null, wantOpen: false, chainArmed: false, scrollKey: '' },
    tools: {
      couponNet: null,
      couponNetReady: null,
      couponScreen: null,
      consoleScreen: null,
      couponInputs: null,
      dcMaintenance: false,
    },
    ingame: {
      menu: null,
      menuMode: null,
      inven: null,
      invenPref: { selected: -1, type: 0 },
      choice: { capture: null, epoch: null, token: null },
      fieldIdle: 0,
      entryGuideToken: null,
      talent: { down: null },
      qte: { claim: null, presses: 0, finger: null, point: null, edges: 0, downFed: false },
    },
    input: { gestureCancelHook: null, downActive: false },
    fade: { openedAt: emptyRop6FadeOpenedAt() },
    tk: { run: 0, stepper: null, clock: null, owedEntryFire: null },
  };
}
