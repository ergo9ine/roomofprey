/**
 * Pack-6 (회색도시 2) Wave 3B scene, overlay, and hub integration helpers.
 *
 * Extracted from `src/packs/rop6/index.js` so `startRoP6`, `paintPlayScene`,
 * `onPointerUp`, and VPF painters stay under complexity caps while wiring
 * PG6-02, PG6-05, PG6-09, PG6-15, PG6-16, PG6-17, PG6-19, PG6-21, PG6-25,
 * PG6-26, and PG6-31 cleanly.
 *
 * @module packs/rop6/render/play-overlay
 */
import { paintRoP6FlashLight, paintRoP6CameraFocus } from './effects.js';
import { roP6PortraitOrigin, roP6PortraitPlan, paintRoP6Portrait, paintRoP6CutOp } from './paint.js';
import { roP6CostumeLayerSet } from './costume.js';
import { roP6FontSlot } from './text.js';
import { getActiveRoP6PatchPolicy } from '../core/patches/policy.js';
import { ROP6_OPT_TAB_OFFSETS, ROP6_OPT_TAB_SPRITES, ROP6_OPT_BOTTOM_BLOBS } from './options-paint.js';
import { planRoP6SummaryPaint, paintRoP6SummaryPlan } from './summary-paint.js';
import { planRoP6CollectionPaint, paintRoP6CollectionPlan } from './collection-paint.js';
import { planRoP6CostumePaint, paintRoP6CostumePlan } from './costume-paint.js';
import { eventPopupOps } from './event-popup-painter.js';
import { ROP6_EVENTPOPUP_CELLS } from '../ui/event-popup.js';
import {
  rop6CachedFormArt,
  rop6BlitSpriteData,
  rop6BlitImage,
  rop6PaintCouponArt,
} from './ui-art-host.js';
import { planRoP6Backlog, paintRoP6Backlog } from './backlog-paint.js';
import { planRoP6TransferConfirm, paintRoP6TransferOps, rop6TransferHit } from './transfer-paint.js';
import { rop6PickFile } from '../ui/transfer.js';
import { monoOps } from './talk-extras-painter.js';
import { ROP6_CONSOLE_STRINGS } from '../core/console.js';
import { ROP6_SAVELOAD_TEXT_ROWS, ROP6_SAVELOAD_SHORTS } from '../ui/save-load.js';
import { showRoP6Popup } from '../ui/popup.js';
import { getRoP6Cell, getRoP6Text } from '../core/tables.js';

const DESIGN_W = 1280;
const DESIGN_H = 768;

const CONSOLE_EXPORT_KINDS = Object.freeze({
  EXPORT_SAVE: 'save',
  EXPORT_LOG: 'log',
  EXPORT_REPORT: 'report',
});

/** Route dismissed console command heads cleanly without deep if-ladders (`PG6-02`). */
export function rop6HandleConsoleHead(last, actions) {
  if (!last || !last.head) return null;
  const exportKind = CONSOLE_EXPORT_KINDS[last.head];
  if (exportKind) return actions.requestExport(exportKind);
  if (last.head === 'IMPORT_SAVE') return actions.requestImport();
  if (last.head === 'UNDO_IMPORT') return actions.requestUndo();
  if (last.head === 'RESTART') return actions.flushEnvelope();
  if (last.head === 'RESET') return actions.openReset(last);
  return null;
}

/** Build the PG6-02 reset confirmation dialog descriptor using shipped console strings. */
export function rop6MakeResetDialog(strings = ROP6_CONSOLE_STRINGS) {
  const s = strings || ROP6_CONSOLE_STRINGS;
  return {
    kind: 'confirm',
    title: s.DEX_RESET_TITLE || '처음부터 시작',
    message: `${s.BODY_RESET || '모든 진행 기록과 설정을 지웁니다.'}${s.DEX_RESET_SUFFIX || ''}`,
    positive: s.DEX_OK || '확인',
    negative: s.DEX_CANCEL || '취소',
  };
}

/** Clear all `roomofprey6.*` / `rop6.*` persisted keys cleanly when RESET confirms (`PG6-02`). */
export function rop6ResetStorageKeys(storage) {
  if (!storage) return 0;
  const fixed = ['roomofprey6.port.json', 'roomofprey6.pos.json', 'rop6.theater.dat.v1'];
  const keys = new Set(fixed);
  try {
    if (typeof storage.length === 'number' && typeof storage.key === 'function') {
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i);
        if (k && (k.startsWith('roomofprey6.') || k.startsWith('rop6.'))) keys.add(k);
      }
    }
    for (const k of keys) storage.removeItem(k);
  } catch { /* expected: storage cleanup degrades cleanly on restricted hosts */ }
  return keys.size;
}

/** Paint the active reset confirm modal onto `ctx2d` and return hit targets (`PG6-02`). */
export function paintRop6ResetDialog(dialog, ctx2d, canvas) {
  if (!dialog || !ctx2d || !canvas) return [];
  const plan = planRoP6TransferConfirm(dialog, { x: 0, y: 0, w: DESIGN_W, h: DESIGN_H });
  const sx = canvas.width / DESIGN_W;
  const sy = canvas.height / DESIGN_H;
  const surface = {
    fillRect(x, y, w, h, fill) {
      ctx2d.fillStyle = fill;
      ctx2d.fillRect(x, y, w, h);
    },
    text(str, x, y, opts = {}) {
      ctx2d.fillStyle = opts.color || '#ffffff';
      ctx2d.font = `${opts.bold ? 'bold ' : ''}${opts.size || 26}px ${opts.mono ? 'monospace' : 'sans-serif'}`;
      ctx2d.textAlign = opts.align || 'left';
      ctx2d.textBaseline = opts.align === 'center' ? 'middle' : 'top';
      ctx2d.fillText(str, x, y);
      ctx2d.textAlign = 'left';
    },
  };
  ctx2d.save();
  try {
    ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
    paintRoP6TransferOps(plan.ops, surface);
  } finally {
    ctx2d.restore();
  }
  return plan.hits;
}

/** Route pointer-up hits on the reset confirm dialog (`PG6-02`). */
export function rop6HandleResetDialogTap(dialog, hits, dx, dy, callbacks) {
  if (!dialog) return false;
  const hit = rop6TransferHit(hits || [], dx, dy);
  if (hit === 'confirm-positive') {
    callbacks.onConfirm();
    return true;
  }
  if (hit === 'confirm-negative') {
    callbacks.onCancel();
    return true;
  }
  return true;
}

/** Resolve live `episodeInfo(epi)` adapter from server `purchaseItems` / `SET_15` (`PG6-26`). */
export function rop6ResolveEpisodeInfo(play, tables, epi) {
  const idx = epi | 0;
  const item = play?.net?.sd?.purchaseItems?.[idx] ?? null;
  if (item) {
    return {
      type: Number(item.type ?? 0),
      price: Number(item.price ?? 0),
      discount: Number(item.discount ?? 0),
      cvFlag: Number(item.cvFlag ?? 0),
      eswitch: item.eswitch ?? null,
    };
  }
  const s15 = tables?.sheets?.SET_15;
  if (!s15 || idx < 0 || idx >= s15.count || s15.stride < 8) return null;
  return { type: idx === 0 ? 0 : 1, price: 0, discount: 0, cvFlag: 0, eswitch: null };
}

/** Sync `gs.option[3]` full-view mode when `gs.option[2] !== 0` at boot/resume (`PG6-21`). */
export function rop6SyncBootFullViewOption(play, applyFn) {
  if (!play || typeof play.option9 !== 'function' || typeof applyFn !== 'function') return false;
  const opt = play.option9();
  if (opt && Number.isInteger(opt[2]) && opt[2] !== 0) {
    applyFn(opt[3] | 0);
    return true;
  }
  return false;
}

/** Sync live vibration option onto `audio` on `'option-vib'` & `'option-default-applied'` (`PG6-19`). */
export function rop6SyncVibFromOptionIntent(audio, intent, play) {
  if (!audio || typeof audio.setVibOption !== 'function' || !intent) return false;
  if (intent.type !== 'option-vib' && intent.type !== 'option-default-applied') return false;
  const opt = play && typeof play.option9 === 'function' ? play.option9() : null;
  const fallbackOn = opt ? (opt[0] | 0) !== 0 : true;
  const enabled = typeof intent.on === 'boolean'
    ? intent.on
    : (typeof intent.value === 'number' ? intent.value !== 0 : fallbackOn);
  audio.setVibOption(enabled);
  return true;
}

/** Open or mark pending Form 41 EventPopup mount without permanent empty refusal (`PG6-09`). */
export function rop6OpenEventPopupState(f41, infoBytes, mountFn, createPopupFn) {
  const popup = createPopupFn({ count: 0 });
  if (f41 && f41.st === 'ready' && infoBytes) {
    return { kind: 'event', screen: mountFn(f41.bytes, infoBytes, { count: 0 }), popup, pending: false };
  }
  if (f41 && f41.st === 'refused') {
    return { kind: 'event', screen: { refusal: f41.why || 'rop6-eventpopup-refused' }, popup, pending: false };
  }
  return { kind: 'event', screen: null, popup, pending: true };
}

/** Upgrade a pending EventPopup state once `rop6FetchForm(40)` reaches `'ready'` (`PG6-09`). */
export function rop6UpgradeEventPopup(hs, f41, infoBytes, mountFn) {
  if (!hs || hs.kind !== 'event' || !hs.pending) return false;
  if (f41 && f41.st === 'ready' && infoBytes) {
    hs.screen = mountFn(f41.bytes, infoBytes, { count: 0 });
    hs.pending = false;
    return true;
  }
  if (f41 && f41.st === 'refused') {
    hs.screen = { refusal: f41.why || 'rop6-eventpopup-refused' };
    hs.pending = false;
    return true;
  }
  return false;
}

function paintCiCanvasOp(ctx2d, o, hsKind, paintVpfOp, queuedTexts) {
  if (o.op === 'bg') {
    ctx2d.fillStyle = o.fill;
    ctx2d.fillRect(0, 0, DESIGN_W, DESIGN_H);
    return { ink: 1, vpf2n: 0 };
  }
  if (o.op === 'sprite' || o.op === 'banner') {
    const vpf2drew = o.op === 'sprite' ? paintVpfOp(hsKind, o) : false;
    if (vpf2drew) return { ink: 1, vpf2n: 1 };
    ctx2d.fillStyle = o.op === 'banner' ? '#1c2630' : '#2a2a33';
    ctx2d.fillRect(o.rect.x, o.rect.y, o.rect.w, o.rect.h);
    return { ink: 1, vpf2n: 0 };
  }
  if (o.op === 'text' && o.text) {
    queuedTexts.push(o);
    return { ink: 0, vpf2n: 0 };
  }
  if (o.op === 'twin') {
    ctx2d.strokeStyle = o.edge || '#7fb2d9';
    ctx2d.strokeRect(o.rect.x + 0.5, o.rect.y + 0.5, o.rect.w - 1, o.rect.h - 1);
    return { ink: 1, vpf2n: 0 };
  }
  if (o.op === 'popup') {
    ctx2d.fillStyle = 'rgba(8,10,14,0.72)';
    ctx2d.fillRect(0, 0, DESIGN_W, DESIGN_H);
    ctx2d.fillStyle = '#20262e';
    ctx2d.fillRect(o.rect.x, o.rect.y, o.rect.w, o.rect.h);
    ctx2d.strokeStyle = '#8a94a0';
    ctx2d.strokeRect(o.rect.x + 0.5, o.rect.y + 0.5, o.rect.w - 1, o.rect.h - 1);
    return { ink: 2, vpf2n: 0 };
  }
  return { ink: 0, vpf2n: 0 };
}

function flushCiTextOps(queuedTexts, drawText, fallbackText) {
  let ink = 0;
  for (const o of queuedTexts) {
    const x = o.rect.x + 6;
    const y = o.rect.y + (o.rect.h >> 1);
    const rr = typeof drawText === 'function'
      ? drawText({ text: String(o.text), slot: 1, x, y, w: Math.max(20, o.rect.w - 8), align: 0x11, fill: o.fill || 0xfff2f4f8 })
      : null;
    if (!rr && typeof fallbackText === 'function') fallbackText(String(o.text), x, y, 22, o.fill || '#f2f4f8', 'left');
    ink += 1;
  }
  return ink;
}

/** Paint CI subscreen (`shop`/`cashshop`/`postbox`) ops and replace `#808082` boxes with real `rop6TxtDraw` (`PG6-15`). */
export function paintRop6CiOps({ ctx2d, canvas, ops, hsKind, paintVpfOp, drawText, fallbackText }) {
  if (!ctx2d || !canvas || !Array.isArray(ops)) return { ink: 0, vpf2n: 0 };
  const queuedTexts = [];
  let ink = 0;
  let vpf2n = 0;
  ctx2d.save();
  try {
    ctx2d.setTransform(canvas.width / DESIGN_W, 0, 0, canvas.height / DESIGN_H, 0, 0);
    for (const o of ops) {
      const step = paintCiCanvasOp(ctx2d, o, hsKind, paintVpfOp, queuedTexts);
      ink += step.ink;
      vpf2n += step.vpf2n;
    }
  } finally {
    ctx2d.restore();
  }
  ink += flushCiTextOps(queuedTexts, drawText, fallbackText);
  return { ink, vpf2n };
}

/** Paint all Form-22 sprite ops (`ROP6_OPT_TAB_SPRITES`, arrows, bottom bar, SelEffect) inside `rop6VpfModeOptionsPaint` (`PG6-15`). */
export function paintRop6ModeOptionSprites({ mf, tab, ops, mtick, blitSteady, modeSlots, modeOrigin }) {
  const foldBlit = (off, originRect) => {
    const o = originRect || modeOrigin(mf, off);
    if (!o) return `refused:rop6-vpf-mode-origin:${off}`;
    const slots = modeSlots(mf, off);
    return slots ? blitSteady(slots, 1, o, mtick) : `refused:rop6-vpf-mode-slots:${off}`;
  };
  let status = foldBlit(140);
  const ctStatus = foldBlit(224);
  if (status === 'ready' && ctStatus !== 'ready') status = ctStatus;
  if (Array.isArray(ops) && ops.some((op) => op && op.t === 'sprite')) {
    for (const op of ops) {
      if (!op || op.t !== 'sprite' || !Number.isInteger(op.blob)) continue;
      if (op.blob === 140 || op.blob === 224) continue;
      const r = foldBlit(op.blob, op.rect);
      if (status === 'ready' && r !== 'ready') status = r;
    }
    return status;
  }
  const tabOffs = ROP6_OPT_TAB_OFFSETS[tab] || ROP6_OPT_TAB_OFFSETS[0];
  foldBlit(tabOffs.selEff);
  foldBlit(tabOffs.selFrame);
  for (const off of (ROP6_OPT_TAB_SPRITES[tab] || [])) foldBlit(off);
  for (const off of Object.values(ROP6_OPT_BOTTOM_BLOBS)) foldBlit(off);
  return status;
}

function createPlanPaintContext(host, formIdx, tick) {
  const { ctx2d, canvas } = host;
  const fArt = rop6CachedFormArt(host.fetchForm(formIdx), host.infoBytes());
  const queuedTexts = [];
  const sx = canvas.width / DESIGN_W;
  const sy = canvas.height / DESIGN_H;
  const art = {
    blob: (off) => fArt?.slotsByOff.get(off) ?? null,
    still: (set) => {
      const rec = host.ensureImage(set, 0);
      return rec && rec.st === 'ready' && rec.im ? rec.im : null;
    },
    artwork: (set, cut) => {
      const rec = host.ensureImage(set, cut | 0);
      return rec && rec.st === 'ready' && rec.im ? rec.im : null;
    },
    strip: (set, cut) => {
      const rec = host.ensureSprite(set);
      return rec && rec.st === 'ready' && rec.parsed ? { rec, cut } : null;
    },
  };
  const target = {
    blitBlob: (off, x, y, opts) => {
      const slots = fArt?.slotsByOff.get(off);
      if (slots) host.blitSteady(slots, opts?.state ?? 1, { x, y }, tick);
    },
    still: (set, x, y, w, h) => {
      const rec = host.ensureImage(set, 0);
      if (!rec || rec.st !== 'ready' || !rec.im) return;
      host.paintCtx().drawImage({ width: rec.im.w, height: rec.im.h, rgba: rec.im.rgba }, x, y, w, h);
    },
    artwork: (set, cut) => {
      rop6BlitImage(host, set, cut | 0, { x: 0, y: 0 });
    },
    strip: (set, cut, x, y, w, h) => {
      rop6BlitSpriteData(host, { set, data: 0, cutIdx: cut | 0, x, y, w, h, centered: true, tick });
    },
    text: (str, x, y, opts) => queuedTexts.push({ str, x, y, ...opts }),
  };
  const flushTexts = () => {
    for (const o of queuedTexts) {
      const align = o.mode ?? (o.align === 'right' ? 0x14 : o.align === 'left' ? 0x11 : 0x12);
      if (host.fontReady()) {
        host.drawText({ text: o.str, slot: o.slot ?? 1, x: o.x, y: o.y, w: o.w ?? 0, align, fill: o.color ?? 0xffffffff, alpha: o.alpha ?? 100 });
      } else {
        host.fallbackText(o.str, o.x, o.y, o.slot === 0 ? 34 : 24, o.color ?? 0xffffffff, o.align || 'center');
      }
    }
  };
  const paintBackdrop = () => {
    ctx2d.save();
    ctx2d.setTransform(1, 0, 0, 1, 0, 0);
    ctx2d.fillStyle = 'rgba(12,14,20,0.92)';
    ctx2d.fillRect(0, 0, canvas.width, canvas.height);
    ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  };
  return { art, target, flushTexts, paintBackdrop, ctx2d };
}

function paintFormSubscreen(host, formIdx, tick, buildPlan, execPlan) {
  const ctx = createPlanPaintContext(host, formIdx, tick);
  let plan;
  try {
    plan = buildPlan();
  } catch { /* expected: screen may still be settling */ return 0; }
  if (!plan || !Array.isArray(plan.ops)) return 0;
  let result = null;
  ctx.paintBackdrop();
  try {
    result = execPlan(plan, ctx.target, ctx.art);
  } finally {
    ctx.ctx2d.restore();
  }
  ctx.flushTexts();
  return (result?.painted?.blob ?? 0) + (result?.painted?.text ?? 0) + (result?.painted?.strip ?? 0) + (result?.painted?.still ?? 0) + (result?.painted?.artwork ?? 0);
}

function paintEventSubscreen(host, hs, deps) {
  rop6UpgradeEventPopup(hs, host.fetchForm(40), host.infoBytes(), deps.mountEventPopup);
  const f41 = rop6CachedFormArt(host.fetchForm(40), host.infoBytes());
  const cells = {};
  if (f41?.byName) {
    for (const name of Object.values(ROP6_EVENTPOPUP_CELLS)) {
      const el = f41.byName.get(name);
      if (el?.rect) cells[name] = el.rect;
    }
  }
  const ops = eventPopupOps(hs.popup, cells, null);
  const { ctx2d, canvas } = host;
  ctx2d.save();
  ctx2d.setTransform(1, 0, 0, 1, 0, 0);
  ctx2d.fillStyle = 'rgba(0,0,0,0.68)';
  ctx2d.fillRect(0, 0, canvas.width, canvas.height);
  ctx2d.setTransform(canvas.width / DESIGN_W, 0, 0, canvas.height / DESIGN_H, 0, 0);
  if (f41) {
    for (const [nm, slot] of f41.slotsByName) {
      const r = f41.byName.get(nm)?.rect;
      if (r) host.blitSteady(slot, 1, r, deps.tick);
    }
  } else {
    ctx2d.fillStyle = '#1b202b';
    ctx2d.fillRect(100, 50, 1080, 668);
  }
  ctx2d.restore();
  return ops.length;
}

/** Paint every open `rop6HubScreen.kind` variant over the hub (`PG6-15`, `PG6-09`). */
export function paintRop6HubSubscreen(hs, deps) {
  if (!hs) return 0;
  if (hs.kind === 'shop' || hs.kind === 'cashshop' || hs.kind === 'postbox') {
    deps.drawHubBackdrop();
    return deps.paintCi();
  }
  if (hs.kind === 'theater') return deps.paintTheater();
  deps.drawHubBackdrop();
  const host = deps.artHost();
  if (hs.kind === 'recommend') {
    rop6PaintCouponArt(host, { screen: deps.couponScreen, tick: deps.tick });
    return 1;
  }
  if (hs.kind === 'options' && hs.screen) {
    return typeof deps.paintOptions === 'function' ? deps.paintOptions() : 0;
  }
  if (hs.kind === 'summary' && hs.screen) {
    return paintFormSubscreen(host, 18, deps.tick, () => planRoP6SummaryPaint(hs.screen), paintRoP6SummaryPlan);
  }
  if (hs.kind === 'collection' && hs.screen) {
    return paintFormSubscreen(host, 20, deps.tick, () => planRoP6CollectionPaint(hs.screen), paintRoP6CollectionPlan);
  }
  if (hs.kind === 'character' && hs.screen) {
    return paintFormSubscreen(host, 19, deps.tick, () => planRoP6CostumePaint(hs.screen), paintRoP6CostumePlan);
  }
  if (hs.kind === 'event') return paintEventSubscreen(host, hs, deps);
  return 0;
}

/** Pump `menu.tick(1)` every frame, dispatch Save/Load sprite-end actions, and clear on close (`PG6-05`). */
export function rop6StepMenuTick(menuState, play, { onClosed, onSaveLoad } = {}) {
  const menu = menuState?.screen?.menu;
  if (!menu || typeof menu.tick !== 'function') return [];
  const evs = menu.tick(1);
  if (typeof onSaveLoad === 'function') {
    for (const ev of evs) {
      if (ev && (ev.type === 'save' || ev.type === 'load')) onSaveLoad(ev.type, ev);
    }
  }
  if (menu.snapshot().phase === 'closed') {
    if (typeof onClosed === 'function') onClosed(menu.snapshot());
    if (play && typeof play.closeIngameMenu === 'function') play.closeIngameMenu();
  }
  return evs;
}

/** Check whether `(dx, dy)` lands inside Form 17's anchored Cancel band while a submode is active (`PG6-05`). */
export function rop6IsMenuCancelHit(menuWrap, dx, dy) {
  const c = menuWrap?.screen?.cancel?.rect;
  if (!c) return false;
  return dx >= c.x && dx < c.x + c.w && dy >= c.y && dy < c.y + c.h;
}

/** Open Form-3 Load confirmation dialog (`PG6-05`). */
export function rop6OpenSaveLoadConfirm({ ov, tables, play, onDataset }) {
  if (ov?.popupMount && tables) {
    try {
      const text = getRoP6Text(tables, getRoP6Cell(tables, 7, ROP6_SAVELOAD_TEXT_ROWS.loadConfirm, 0));
      ov.popup = showRoP6Popup({
        mount: ov.popupMount,
        kind: 'only',
        short: ROP6_SAVELOAD_SHORTS.loadConfirm,
        hideCancel: false,
        text,
      });
      ov.popupSaveLoad = true;
      onDataset?.('rop6SaveLoad', 'confirm-open');
      return true;
    } catch { /* expected: fallback when table row unavailable */ }
  }
  if (play && typeof play.loadManual === 'function') {
    play.loadManual({ confirm: true });
    onDataset?.('rop6SaveLoad', 'load:direct');
    return true;
  }
  return false;
}

/** Route live pointer-up hits through `mountRoP6MenuScreen.tapLive(dx, dy)` (`PG6-05`). */
export function rop6HandleMenuLiveTap({ menuWrap, dx, dy, collectionOpen, onModeSelect, onCancelTap, onSaveLoadTap, onChildTap }) {
  const scr = menuWrap?.screen;
  if (!scr) return { kind: 'none' };
  const menu = scr.menu;
  if (menu && typeof menu.setArtworkScreen === 'function' && menu.curMode === 3) {
    try { menu.setArtworkScreen(Boolean(collectionOpen)); } catch { /* expected: only active collection shows artwork */ }
  }
  const tap = typeof scr.tapLive === 'function' ? scr.tapLive(dx, dy) : scr.tap(dx, dy);
  if (!tap) return { kind: 'none' };
  if (tap.kind === 'row' && tap.activated) {
    if (typeof onModeSelect === 'function') onModeSelect(tap.mode, tap);
    return tap;
  }
  if (tap.kind === 'cancel' && tap.activated) {
    if (typeof onCancelTap === 'function') onCancelTap(tap);
    return tap;
  }
  if ((tap.kind === 'save' || tap.kind === 'load') && tap.activated) {
    if (typeof onSaveLoadTap === 'function') onSaveLoadTap(tap.kind, tap);
    return tap;
  }
  if (tap.kind === 'child' || tap.kind === 'artwork') {
    if (typeof onChildTap === 'function') onChildTap(dx, dy, tap);
    return tap;
  }
  return tap;
}

function cornerSlotState(entry) {
  return {
    shown: Boolean(entry?.shown),
    state: Number.isInteger(entry?.state) ? entry.state : 1,
  };
}

/** Read live corner visibility & sprite states from `InGameMenu.snapshot()` (`PG6-05`). */
export function rop6ResolveSaveLoadCorner(menuWrap) {
  const snap = menuWrap?.screen?.menu?.snapshot?.();
  if (!snap || snap.createArg !== 0 || snap.phase === 'closed' || !snap.chrome) return null;
  const bg = cornerSlotState(snap.chrome.bg);
  const cancel = cornerSlotState(snap.chrome.cancelArt);
  const save = cornerSlotState(snap.chrome.save);
  const load = cornerSlotState(snap.chrome.load);
  return {
    bgShown: bg.shown,
    bgState: bg.state,
    cancelShown: cancel.shown,
    cancelState: cancel.state,
    saveShown: save.shown,
    saveState: save.state,
    loadShown: load.shown,
    loadState: load.state,
  };
}

/** Handle `theater-import-request` via hidden `<input type="file">` without throwing on cancel (`PG6-25`). */
export async function rop6HandleTheaterImportRequest({ doc, win, isAlive, mounted, parseBundle, importInto, onImported }) {
  try {
    const file = await rop6PickFile({
      doc,
      win,
      accept: '.theater,.txt,application/json',
      isAlive,
    });
    if (!file || !file.bytes) return { cancelled: true };
    const text = new TextDecoder().decode(file.bytes);
    const out = mounted.importBundle(text, parseBundle, importInto);
    if (typeof onImported === 'function') onImported(out);
    return out;
  } catch (err) {
    return { refusal: `rop6-theater-import-failed:${String(err?.message || err).slice(0, 80)}` };
  }
}

function buildPortraitSlotEntry(item, deps) {
  const port = item.portrait;
  const charId = Number.isInteger(item.charId) && item.charId >= 0 ? item.charId : (port ? port.charId : -1);
  const talk = typeof deps.talkPlacement === 'function' ? deps.talkPlacement(charId) : null;
  const slot = Number.isInteger(item.slot) ? item.slot : (talk?.slot ?? 2);
  const motion = Number.isInteger(item.motion) ? item.motion : (talk?.motion ?? 2);
  const flag = Number.isInteger(item.flag) ? item.flag : (talk?.flag ?? 2);
  const y = Number.isFinite(item.y) ? item.y : (talk?.y ?? 0);
  const view = deps.dpView || { w: DESIGN_W, h: DESIGN_H };
  const origin = roP6PortraitOrigin(slot, view.w, view.h, { charPosY: y });
  if (origin.refusal) return { origin, charId, talk: { slot, motion, flag, y }, shake: { dx: 0, dy: 0 }, plan: null };
  const talkShake = typeof deps.talkShakeOffset === 'function' ? deps.talkShakeOffset(charId) : { dx: 0, dy: 0 };
  const slideX = item.slide?.dx ?? item.slide?.x ?? 0;
  const slideY = item.slide?.dy ?? item.slide?.y ?? 0;
  const dx = (slideX | 0) + (item.jitterDrawn?.x | 0) + (talkShake.dx | 0);
  const dy = (slideY | 0) + (item.jitterDrawn?.y | 0) + (talkShake.dy | 0);
  origin.x += dx;
  origin.y += dy;
  return { origin, charId, port, talk: { slot, motion, flag, y }, shake: talkShake, cutIdx: item.cutIdx | 0 };
}

function resolveModelForSlot(entry, deps) {
  const { catalog, tables } = deps;
  if (!catalog || !Array.isArray(catalog.models)) return null;
  if (entry.port && Number.isInteger(entry.port.modelIdx)) {
    return catalog.models.find((m) => m.index === entry.port.modelIdx) ?? null;
  }
  const s13 = tables?.sheets?.SET_13;
  if (!s13 || entry.charId < 0 || entry.charId >= s13.count) return null;
  const dv = new DataView(s13.rows.buffer, s13.rows.byteOffset + entry.charId * s13.stride, s13.stride);
  return catalog.models.find((m) => m.index === dv.getInt16(6, true)) ?? null;
}

function planSinglePortraitSlot(item, deps, sprites) {
  const entry = buildPortraitSlotEntry(item, deps);
  if (entry.origin.refusal) return { ...entry, plan: null };
  const model = resolveModelForSlot(entry, deps);
  if (entry.port?.layers) {
    for (const l of entry.port.layers) deps.ensureBaseSet(l.baseSet);
  } else if (model?.parts) {
    for (const part of Object.values(model.parts)) {
      const c = part?.costumes?.[0];
      if (c && Number.isInteger(c.baseSet)) deps.ensureBaseSet(c.baseSet);
    }
  }
  const plan = roP6PortraitPlan({
    catalog: deps.catalog,
    sprites,
    model,
    origin: entry.origin,
    motion: entry.talk.motion,
    flag: entry.talk.flag,
    cutIdx: entry.cutIdx,
    costumeOf: (partLink) => {
      if (entry.port?.layers) {
        const lay = entry.port.layers.find((x) => x.partLink === partLink);
        const c = lay && model?.parts?.[partLink] ? model.parts[partLink].costumes[lay.costumeIdx] : null;
        return c ? { costume: c, costumeIdx: lay.costumeIdx } : null;
      }
      const cidx = deps.gameSwitch?.getCosData?.(entry.charId, partLink, 1) ?? 0;
      const cid = model?.parts?.[partLink]?.costumes?.[cidx] ?? model?.parts?.[partLink]?.costumes?.[0] ?? null;
      return cid ? { costume: cid, costumeIdx: cidx } : null;
    },
    matchedSetOf: (layerIdx, costumeIdx) => {
      const link = model?.layers?.[layerIdx]?.partLink;
      return link !== undefined ? roP6CostumeLayerSet(deps.catalog, model, link, costumeIdx, layerIdx) : -1;
    },
  });
  return { ...entry, plan };
}

function measurePortraitInkBox(plan, getImage, box) {
  for (const layer of plan.layers || []) {
    for (const part of layer.parts || []) {
      const im = getImage(layer.set, part.image);
      const w = im ? (im.w ?? im.width ?? 0) : 0;
      const h = im ? (im.h ?? im.height ?? 0) : 0;
      box.x0 = Math.min(box.x0, part.x - w);
      box.y0 = Math.min(box.y0, part.y);
      box.x1 = Math.max(box.x1, part.x + w);
      box.y1 = Math.max(box.y1, part.y + h);
    }
  }
}

function collectPortraitSlots(sv) {
  if (Array.isArray(sv?.portraits) && sv.portraits.length) {
    if (sv.portrait && !sv.portraits.some((p) => p.charId === sv.portrait.charId)) {
      return [...sv.portraits, { charId: sv.portrait.charId, portrait: sv.portrait, cutIdx: 0 }];
    }
    return sv.portraits;
  }
  return sv?.portrait ? [{ charId: sv.portrait.charId, portrait: sv.portrait, cutIdx: 0 }] : [];
}

function publishPortraitTelemetry(dsSet, stats, primary, box) {
  dsSet('rop6PortraitPaint', `${stats.drawn}/${stats.planned}/${stats.skipped.length}`);
  dsSet('rop6PortraitSkipped', stats.skipped.map((s) => `${s.layer}:${String(s.reason).split(' ')[0]}`).join('|').slice(0, 160));
  if (primary?.talk) dsSet('rop6PortraitTalk', `${primary.talk.slot},${primary.talk.motion},${primary.talk.flag},${primary.talk.y}`);
  if (primary?.shake) dsSet('rop6PortraitShake', `${primary.shake.dx | 0},${primary.shake.dy | 0}`);
  dsSet('rop6PortraitBox', stats.planned ? `${Math.round(box.x0 - 8)},${Math.round(box.y0 - 8)},${Math.round(box.x1 + 8)},${Math.round(box.y1 + 8)}` : '');
}

/** Paint multi-slot animated portraits cleanly while keeping legacy `ds.rop6Portrait*` telemetry (`PG6-16`). */
export function paintRop6ScenePortraits(sv, deps) {
  const list = collectPortraitSlots(sv);
  if (!list.length || !deps.catalog) return 0;
  const { paintCtx, ensureBaseSet, ensureImage, getBaseSet, getImage, dsSet } = deps;
  const spritesProxy = { get: (setNo) => { ensureBaseSet(setNo); return getBaseSet(setNo); } };
  const stats = { drawn: 0, planned: 0, skipped: [] };
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  let primary = null;
  for (const item of list) {
    const built = planSinglePortraitSlot(item, deps, spritesProxy);
    if (!primary || (sv.portrait && built.charId === sv.portrait.charId)) primary = built;
    if (built.origin?.refusal) { dsSet('rop6PortraitPaint', `refused:${String(built.origin.refusal).slice(0, 60)}`); continue; }
    if (!built.plan) continue;
    for (const layer of built.plan.layers) for (const part of layer.parts) ensureImage(layer.set, part.image);
    const rp = paintRoP6Portrait(paintCtx(), built.plan, { image: getImage });
    stats.drawn += rp.reduce((n, r) => n + (r.drawn | 0), 0);
    stats.planned += built.plan.layers.reduce((n, l) => n + l.parts.length, 0);
    stats.skipped.push(...(built.plan.skipped || []));
    measurePortraitInkBox(built.plan, getImage, box);
  }
  publishPortraitTelemetry(dsSet, stats, primary, box);
  return stats.drawn;
}

function paintSpriteSetOp(op, deps) {
  if (!Number.isInteger(op?.set) || op.set < 0) return;
  deps.ensureSpriteSet(op.set);
  const parsed = deps.getSpriteSet(op.set);
  if (!parsed || !Array.isArray(parsed.spriteDatas) || !parsed.spriteDatas.length) return;
  const rawIdx = op.motion ?? op.data ?? 0;
  const dataIdx = Math.max(0, Math.min(rawIdx | 0, parsed.spriteDatas.length - 1));
  const sd = parsed.spriteDatas[dataIdx];
  const cutIdx = Math.max(0, Math.min((op.cutIdx ?? 0) | 0, (sd?.cuts?.length ?? 1) - 1));
  const cut = sd?.cuts?.[cutIdx];
  const fr = cut ? parsed.frames?.[cut.frame] : null;
  if (!fr || !Array.isArray(fr.parts)) return;
  const imgSet = parsed.header.imageSetNo;
  for (const p of fr.parts) deps.ensureImage(imgSet, p.image);
  const ox = Number.isFinite(op.x) ? op.x : DESIGN_W >> 1;
  const oy = Number.isFinite(op.y) ? op.y : DESIGN_H >> 1;
  const scale = Number.isFinite(op.scale) ? op.scale : 100;
  const alpha = Number.isFinite(op.alpha) ? op.alpha : 100;
  const { ctx2d } = deps;
  const scaled = ctx2d && scale !== 100 && scale > 0;
  if (scaled) {
    ctx2d.save();
    ctx2d.translate(ox, oy);
    ctx2d.scale(scale / 100, scale / 100);
    ctx2d.translate(-ox, -oy);
  }
  try {
    paintRoP6CutOp(deps.paintCtx(), { set: op.set, dataIdx, cutIdx, x: ox, y: oy, alpha }, {
      set: () => parsed,
      image: (setNo, i) => deps.getImage(setNo, i),
    });
  } finally {
    if (scaled) ctx2d.restore();
  }
}

function effectOpKind(op) {
  if (!op) return '';
  if (op.op === 'refused' && typeof op.name === 'string' && op.name.startsWith('shadereffect-')) {
    return op.name.slice('shadereffect-'.length);
  }
  return op.op || '';
}

function paintShaderOverlayOp(kind, op, ctx2d, canvas) {
  if (!ctx2d) return;
  ctx2d.save();
  try {
    if (kind === 'cover' || kind === 'flashback' || kind === 'blending') {
      const fallbackAlpha = kind === 'flashback' ? 0.35 : kind === 'blending' ? 0.45 : 1;
      const alpha = typeof op.alpha === 'number'
        ? op.alpha / 100
        : (typeof op.alpha01 === 'number' ? op.alpha01 : fallbackAlpha);
      const rgb = op.rgb || (kind === 'flashback' ? [255, 250, 235] : [0, 0, 0]);
      ctx2d.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx2d.fillStyle = `rgb(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0})`;
      ctx2d.fillRect(0, 0, DESIGN_W, DESIGN_H);
    } else if (kind === 'gray') {
      ctx2d.globalCompositeOperation = 'saturation';
      ctx2d.fillStyle = '#808080';
      ctx2d.fillRect(0, 0, DESIGN_W, DESIGN_H);
    } else if (kind === 'negative') {
      ctx2d.globalCompositeOperation = 'difference';
      ctx2d.fillStyle = '#ffffff';
      ctx2d.fillRect(0, 0, DESIGN_W, DESIGN_H);
    } else if (kind === 'blur') {
      if (canvas && typeof ctx2d.drawImage === 'function' && 'filter' in ctx2d) {
        ctx2d.filter = 'blur(3px)';
        ctx2d.globalAlpha = 0.65;
        ctx2d.drawImage(canvas, 0, 0, canvas.width, canvas.height, 0, 0, DESIGN_W, DESIGN_H);
        ctx2d.filter = 'none';
      } else {
        ctx2d.globalAlpha = 0.14;
        ctx2d.fillStyle = '#ffffff';
        ctx2d.fillRect(0, 0, DESIGN_W, DESIGN_H);
      }
    }
  } catch { /* expected: mock 2D contexts without composite/filter degrade cleanly */ } finally {
    ctx2d.restore();
  }
}

function paintEffectOpsList(list, deps) {
  if (!Array.isArray(list) || !list.length) return;
  const { ctx2d, canvas } = deps;
  for (const op of list) {
    const kind = effectOpKind(op);
    if (!kind) continue;
    if (kind === 'sprite') {
      paintSpriteSetOp({ ...op, data: op.motion ?? op.data ?? 0 }, deps);
    } else if (kind === 'cover' || kind === 'flashback' || kind === 'gray' || kind === 'blending' || kind === 'negative' || kind === 'blur') {
      paintShaderOverlayOp(kind, op, ctx2d, canvas);
    }
  }
}

function paintCutinOpsList(cutins, deps) {
  if (!Array.isArray(cutins) || !cutins.length) return;
  const { ctx2d } = deps;
  const policy = deps.patchPolicy ?? getActiveRoP6PatchPolicy();
  const usePctX = policy ? policy.isEnabled('ROP6-B17') : true;
  const hh = DESIGN_H >> 1;
  for (const c of cutins) {
    if (!c || c.alpha <= 0) continue;
    const pct = usePctX ? (c.pctX ?? 50) : 50;
    const cx = Math.round((DESIGN_W * pct) / 100);
    const cy = hh + ((c.slot | 0) === 1 ? -70 : -74);
    if (Number.isInteger(c.spriteSet) && c.spriteSet >= 0) {
      paintSpriteSetOp({ set: c.spriteSet, data: 0, x: cx, y: cy, alpha: c.alpha }, deps);
    }
    if (Number.isInteger(c.imgSet) && c.imgSet >= 0) {
      deps.ensureImage(c.imgSet, 0);
      const im = deps.getImage(c.imgSet, 0);
      if (im) {
        const iw = im.width ?? im.w;
        const ih = im.height ?? im.h;
        ctx2d.save();
        ctx2d.globalAlpha = Math.max(0, Math.min(1, c.alpha / 100));
        deps.paintCtx().drawImage({ width: iw, height: ih, rgba: im.rgba }, cx - (iw >> 1), cy - (ih >> 1), iw, ih);
        ctx2d.restore();
      }
    }
  }
}

function paintStaffrollOverlay(staffroll, ctx2d) {
  if (!staffroll || !staffroll.active || !Array.isArray(staffroll.lines) || !staffroll.lines.length) return;
  ctx2d.save();
  ctx2d.fillStyle = '#000000';
  ctx2d.fillRect(0, 0, DESIGN_W, DESIGN_H);
  ctx2d.fillStyle = '#989898';
  ctx2d.font = '26px sans-serif';
  ctx2d.textAlign = 'center';
  ctx2d.textBaseline = 'middle';
  for (let i = 0; i < staffroll.lines.length; i += 1) {
    const y = Math.round((staffroll.scrollY ?? 0) + i * 36);
    if (y >= -40 && y <= DESIGN_H + 40) ctx2d.fillText(String(staffroll.lines[i] ?? ''), DESIGN_W / 2, y);
  }
  ctx2d.restore();
}

function paintFadeLayerRect(fadeOp, ctx2d) {
  if (!fadeOp || !(fadeOp.alpha > 0)) return;
  const [r, g, b] = fadeOp.rgb || [0, 0, 0];
  ctx2d.save();
  ctx2d.globalAlpha = Math.max(0, Math.min(1, fadeOp.alpha / 100));
  ctx2d.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
  ctx2d.fillRect(0, 0, DESIGN_W, DESIGN_H);
  ctx2d.restore();
}

function withDesignTransform(ctx2d, canvas, fn) {
  ctx2d.save();
  try {
    ctx2d.setTransform(canvas.width / DESIGN_W, 0, 0, canvas.height / DESIGN_H, 0, 0);
    fn();
  } finally {
    ctx2d.restore();
  }
}

/** Paint pre-portrait scene effects in exact `@T` Z-order: `flashlight -> cameraFocus -> eff0 -> fade0`. */
export function paintRop6LiveSceneEffectsPrePortrait(sv, deps) {
  if (!sv || !deps?.ctx2d || !deps?.canvas) return;
  withDesignTransform(deps.ctx2d, deps.canvas, () => {
    if (sv.flashlight) paintRoP6FlashLight(deps.ctx2d, sv.flashlight);
    if (sv.cameraFocus) paintRoP6CameraFocus(deps.ctx2d, sv.cameraFocus);
    paintEffectOpsList(sv.eff0, deps);
    paintFadeLayerRect(sv.fadeOps?.[0], deps.ctx2d);
  });
}

/** Paint post-portrait scene effects in exact `@T` Z-order: `cutins -> effSpr -> staffroll`. */
export function paintRop6LiveSceneEffectsPostPortrait(sv, deps) {
  if (!sv || !deps?.ctx2d || !deps?.canvas) return;
  withDesignTransform(deps.ctx2d, deps.canvas, () => {
    paintCutinOpsList(sv.cutins, deps);
    paintEffectOpsList(sv.effSpr, deps);
    paintStaffrollOverlay(sv.staffroll, deps.ctx2d);
  });
}

/** Paint pre-talk scene effects in exact `@T` Z-order (`flashlight -> cameraFocus -> eff0 -> fade0 -> [portraits] -> cutins -> effSpr -> staffroll`). */
export function paintRop6LiveSceneEffectsBeforeTalk(sv, deps) {
  if (!sv || !deps?.ctx2d || !deps?.canvas) return;
  paintRop6LiveSceneEffectsPrePortrait(sv, deps);
  if (typeof deps.paintPortraits === 'function') deps.paintPortraits();
  paintRop6LiveSceneEffectsPostPortrait(sv, deps);
}

/** Paint `eff1` after QTE/fixedSpr in exact `@T` Z-order. */
export function paintRop6LiveSceneEff1(eff1, deps) {
  if (!Array.isArray(eff1) || !eff1.length || !deps?.ctx2d || !deps?.canvas) return;
  withDesignTransform(deps.ctx2d, deps.canvas, () => {
    paintEffectOpsList(eff1, deps);
  });
}

/** Paint `fade1` (and `eff1` unless deferred past QTE via `deps.deferEff1`) after talk UI (`PG6-16`). */
export function paintRop6LiveSceneEffectsAfterTalk(sv, deps) {
  if (!sv || !deps?.ctx2d || !deps?.canvas) return;
  const fade1 = sv.fadeOps?.[1];
  const hasFade1 = Boolean(fade1 && fade1.alpha > 0);
  const hasEff1 = !deps.deferEff1 && Array.isArray(sv.eff1) && sv.eff1.length > 0;
  if (!hasFade1 && !hasEff1) return;
  withDesignTransform(deps.ctx2d, deps.canvas, () => {
    if (hasFade1) paintFadeLayerRect(fade1, deps.ctx2d);
    if (hasEff1) paintEffectOpsList(sv.eff1, deps);
  });
}

/** Slice a cached `layoutRoP6DeviceText` plan by `play.typingState()` without altering layout positions (`PG6-17`). */
export function sliceRop6TypingPlan(plan, typing) {
  const font = typing?.font;
  if (!plan || !Array.isArray(plan.lines) || !typing?.typing || !font) return plan;
  if (font.budget === 0 || font.total === 0 || font.complete) return plan;
  const pageBase = Math.max(0, font.pageBase | 0);
  const lpp = Math.max(1, font.linesPerPage | 0);
  const curLine = font.curLine | 0;
  const revealed = Math.max(0, font.revealed | 0);
  const ls = roP6FontSlot(typing?.slot ?? 0).letterSpace ?? 0;
  const slicedLines = [];
  for (let i = pageBase; i < plan.lines.length && i < pageBase + lpp; i += 1) {
    if (i > curLine) break;
    const ln = plan.lines[i];
    if (i < curLine) {
      slicedLines.push({ ...ln, row: i - pageBase });
      continue;
    }
    const glyphs = (ln.glyphs || []).filter((g) => g.sp || (g.x + g.w + ls) <= revealed);
    slicedLines.push({ ...ln, row: i - pageBase, glyphs });
  }
  return { ...plan, lines: slicedLines, blockLines: plan.blockLines ?? plan.lines.length };
}

/** Complete typing reveal via `keyProcPrint()` + advance dialogue without breaking single-tap headless advance (`PG6-17`). */
export function rop6TapAdvanceText(play) {
  if (!play) return;
  if (typeof play.keyProcPrint === 'function') play.keyProcPrint();
  if (typeof play.stepTypingFrame === 'function') play.stepTypingFrame({ pause: false });
  play.advanceText();
}

/** Handle backlog pointer-up drag/flick (`Backlog.dragBy`) and voice/close tap (`PG6-17`). */
export function rop6HandleBacklogPointerUp({ play, ov, dp, trail, onVoice, onCloseSound, onDataset }) {
  if (!ov || !ov.screen) return false;
  if (trail && Math.abs(trail.dy) > 12 && typeof ov.screen.dragBy === 'function') {
    const d = ov.screen.dragBy(-(trail.dy / 60));
    ov.plan = planRoP6Backlog(ov.screen);
    if (ov.plan) paintRoP6Backlog({ setFill() {}, fillRect() {}, text() {}, drawImage() {} }, ov.plan);
    onDataset('rop6Backlog', `scroll:${Math.round((d?.scroll ?? 0) * 10) / 10}`);
    onDataset('rop6Fire', 'tap:backlog:drag');
    return true;
  }
  const b = ov.screen.tap(dp.x, dp.y);
  if (b.kind === 'replay-voice') {
    onVoice(b.voice);
    onDataset('rop6Fire', 'tap:backlog:replay-voice');
  } else if (b.kind === 'close') {
    onCloseSound();
    play?.closeBacklog?.();
    ov.screen = null;
    ov.plan = null;
    onDataset('rop6Backlog', 'closed');
    onDataset('rop6Fire', 'tap:backlog:close');
  }
  return true;
}

/** Paint Form-16 Mono dim/backdrop and `_sgSkipBut` sprite before Mono text (`PG6-17`). */
export function paintRop6MonoBackdrop(host, mo, tick) {
  if (!host || !host.ctx2d || !host.canvas || !mo || mo.win === -1) return 0;
  const f16 = rop6CachedFormArt(host.fetchForm(15), host.infoBytes());
  const ops = monoOps(mo, { x: 0, y: 0, w: DESIGN_W, h: DESIGN_H });
  const { ctx2d, canvas } = host;
  const sx = canvas.width / DESIGN_W;
  const sy = canvas.height / DESIGN_H;
  ctx2d.save();
  try {
    ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
    ctx2d.fillStyle = 'rgba(0,0,0,0.68)';
    ctx2d.fillRect(0, 0, DESIGN_W, DESIGN_H);
    const skipEl = f16?.byName.get('_sgSkipBut');
    const skipSlots = f16?.slotsByName.get('_sgSkipBut');
    if (skipSlots && skipEl?.rect) host.blitSteady(skipSlots, 1, skipEl.rect, tick);
  } finally {
    ctx2d.restore();
  }
  return ops.length;
}

/** Paint active Form-36 Tutorial / TimerTutorial / Talent tutorial overlay (`PG6-31`). */
export function paintRop6TutorialOverlay(host, tut, tick) {
  if (!host || !host.ctx2d || !host.canvas || !tut || !tut.shown) return 0;
  const f36 = rop6CachedFormArt(host.fetchForm(35), host.infoBytes());
  const { ctx2d, canvas } = host;
  const sx = canvas.width / DESIGN_W;
  const sy = canvas.height / DESIGN_H;
  let drawn = 0;
  ctx2d.save();
  try {
    ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
    ctx2d.fillStyle = 'rgba(0,0,0,0.62)';
    ctx2d.fillRect(0, 0, DESIGN_W, DESIGN_H);
    const area = f36?.byName.get('m_pnlTutorialSprArea')?.rect || { x: 0, y: 0, w: DESIGN_W, h: DESIGN_H };
    const stepSet = Array.isArray(tut.steps) ? tut.steps[0] : 502;
    const stepData = Array.isArray(tut.steps) ? tut.steps[1] : 1;
    if (Number.isInteger(stepSet) && stepSet >= 0) {
      drawn += rop6BlitSpriteData(host, {
        set: stepSet,
        data: Number.isInteger(stepData) ? stepData : 0,
        x: area.x,
        y: area.y,
        w: area.w,
        h: area.h,
        centered: true,
        tick,
      });
    }
    if (f36) {
      const tagSlots = f36.slotsByName.get('m_sgTouchTag0');
      const tagRect = f36.byName.get('m_sgTouchTag0')?.rect || { x: 518, y: 660 };
      if (tagSlots) host.blitSteady(tagSlots, 1, tagRect, tick);
    }
  } finally {
    ctx2d.restore();
  }
  return drawn + 1;
}

/** Dismiss any active Tutorial (`op 240`, Timer, or Talent `15/16`) on player tap (`PG6-31`). */
export function rop6DismissTutorialTap(play) {
  if (!play || typeof play.tutorialState !== 'function') return null;
  const tut = play.tutorialState();
  if (!tut || !tut.shown) return null;
  if (typeof play.dismissTutorial === 'function') return play.dismissTutorial();
  if (tut.source === 'timer' && typeof play.completeTimerTutorial === 'function') return play.completeTimerTutorial();
  return null;
}

/** Handle popup close intent across Save/Load confirmation, Options modal, and PrintPopup (`PG6-05`). */
export function rop6HandleOverlayPopupClose({ close, play, ov, applyOptionIntent, onSaveLoadLoaded }) {
  if (!close || !play) return false;
  if (ov?.popupSaveLoad) {
    ov.popupSaveLoad = false;
    if (close.confirm === true && typeof play.loadManual === 'function') {
      play.loadManual({ confirm: true });
      onSaveLoadLoaded?.(true);
    } else {
      onSaveLoadLoaded?.(false);
    }
    return true;
  }
  if (ov?.popupOpt) {
    const { screen } = ov.popupOpt;
    ov.popupOpt = null;
    for (const n of screen.answerPopup(close.confirm === true)) applyOptionIntent(n, screen);
    return true;
  }
  play.resolvePrintPopup(close.confirm === true, close.pressed | 0);
  return true;
}

/** Route `theater-import-request` intent out of `rop6TmTap` (`PG6-25`). */
export function rop6MaybeHandleTheaterImport(res, { screen, parseBundle, importInto, onImported }) {
  if (!res || res.intent !== 'theater-import-request' || typeof document === 'undefined' || typeof window === 'undefined') return false;
  void rop6HandleTheaterImportRequest({
    doc: document,
    win: window,
    isAlive: () => true,
    mounted: screen,
    parseBundle,
    importInto,
    onImported,
  });
  return true;
}

function syncCollectionArtworkScreen(menuWrap, modeState) {
  const menu = menuWrap?.screen?.menu;
  if (!menu || typeof menu.setArtworkScreen !== 'function' || modeState?.driver !== 'CollectionMenu') return;
  const st = modeState?.screen?.state;
  try { menu.setArtworkScreen(Boolean(st && (st.artOpen || st.artFade))); } catch { /* expected: artwork gate */ }
}

/** Pre-child routing in `rop6PpMenuModeTapAt`: artwork flag, cancel strip, live rail switches (`PG6-05`). */
export function rop6HandleMenuModePreChild({ menuWrap, modeState, dx, dy, onModeClose, onModeOpen, onRowSound, onSaveLoadSound }) {
  syncCollectionArtworkScreen(menuWrap, modeState);
  if (rop6IsMenuCancelHit(menuWrap, dx, dy)) {
    onModeClose();
    return true;
  }
  const tapLiveFn = menuWrap?.screen?.tapLive;
  if (typeof tapLiveFn !== 'function') return false;
  const live = tapLiveFn(dx, dy);
  if (live?.kind === 'row' && live.activated && live.change?.changed) {
    onRowSound(live.change.sound || 'ingame_menu_left_tab');
    onModeOpen(live.mode);
    return true;
  }
  if (live && (live.kind === 'save' || live.kind === 'load') && live.activated) {
    onSaveLoadSound(live.kind);
    return true;
  }
  return false;
}

/** Build `roP6SelectRowArt` plan including `selectedBefore` history (`PG6-17`). */
export function rop6ChoicePlanFor(ch, rows, ctx, planFn) {
  const selectedBefore = Array.isArray(ch?.answers) ? ch.answers.map((a) => Boolean(a?.selectedBefore)) : null;
  return planFn({
    rowCount: rows.length,
    highlighted: ch.highlighted,
    selectedBefore,
    isFirstAnsSel: Boolean(ch?.isFirstAnsSel),
    close: ctx.close,
    epoch: ctx.epoch,
    frame: ctx.frame,
    ctick: ctx.ctick,
  });
}

/** Resolve choice row text ink color supporting `selectedBefore` (`PG6-17`). */
export function rop6ChoiceFillColor(p, highlightInk, beforeInk, defaultInk) {
  if (p?.ink === 'selected') return highlightInk;
  if (p?.ink === 'selectedBefore') return beforeInk;
  return defaultInk;
}

const EPISODE_DRAG_LIMIT_PX = 24;

/** Return true when an episode pointer gesture stayed within tap slop (`<= 24` design px). */
export function rop6EpisodeIsTapGesture(downDp, upDp) {
  if (!upDp) return false;
  if (!downDp) return true;
  return Math.hypot(upDp.x - downDp.x, upDp.y - downDp.y) <= EPISODE_DRAG_LIMIT_PX;
}

/** Resolve an episode entry (`new`/`continue`) or close target only when down and up match without drag. */
export function rop6ResolveEpisodeTapTarget({ downDp, upDp, entryHitFn, closeHitFn }) {
  if (!rop6EpisodeIsTapGesture(downDp, upDp)) return null;
  const entryHit = entryHitFn(upDp.x, upDp.y);
  if (entryHit) {
    if (downDp && entryHitFn(downDp.x, downDp.y)?.entry !== entryHit.entry) return null;
    return { kind: 'entry', entry: entryHit.entry };
  }
  const closeHit = closeHitFn(upDp.x, upDp.y);
  if (closeHit) {
    if (downDp && !closeHitFn(downDp.x, downDp.y)) return null;
    return { kind: 'close' };
  }
  return null;
}

/** Format `canvas.dataset.rop6Tutorial` oracle value from `play.tutorialState()` (`PG6-31`). */
export function rop6TutorialDatasetValue(play) {
  const tut = play && typeof play.tutorialState === 'function' ? play.tutorialState() : null;
  return tut?.shown ? `${tut.source || 'tut'}:${tut.id ?? ''}` : '';
}

/** Handle modal tutorial dismiss or backlog drag/tap in `onPointerUp` (`PG6-17`, `PG6-31`). */
export function rop6HandlePlayModalUp({ play, ov, dp, takeTrail, onVoice, onCloseSound, onDataset }) {
  const tutRes = rop6DismissTutorialTap(play);
  if (tutRes && tutRes.dismissed !== false) {
    onDataset?.('rop6Tutorial', '');
    onDataset?.('rop6Fire', `tap:tutorial:dismiss:${tutRes.source || 'tut'}:${tutRes.id ?? ''}`);
    return true;
  }
  if (ov?.screen) {
    rop6HandleBacklogPointerUp({ play, ov, dp, trail: takeTrail(), onVoice, onCloseSound, onDataset });
    return true;
  }
  return false;
}

