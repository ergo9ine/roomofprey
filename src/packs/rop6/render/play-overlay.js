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
import { withRoP6Clip } from './frame.js';
import { roP6PortraitOrigin, roP6PortraitPlan, paintRoP6Portrait, paintRoP6CutOp } from './paint.js';
import { roP6CostumeLayerSet } from './costume.js';
import { roP6FontSlot, roP6FontCss } from './text.js';
import { getActiveRoP6PatchPolicy } from '../core/patches/policy.js';
import { ROP6_OPT_TAB_OFFSETS, ROP6_OPT_TAB_SPRITES, ROP6_OPT_BOTTOM_BLOBS } from './options-paint.js';
import { ROP6_SHOP_BANNER_CARD } from './shop-paint.js';
import { planRoP6SummaryPaint, paintRoP6SummaryPlan } from './summary-paint.js';
import { planRoP6CollectionPaint, paintRoP6CollectionPlan } from './collection-paint.js';
import { planRoP6CostumePaint, paintRoP6CostumePlan } from './costume-paint.js';
import { eventPopupOps, rop6EventPopupVisibleCells } from './event-popup-painter.js';
import { ROP6_EVENTPOPUP_CELLS } from '../ui/event-popup.js';
import {
  rop6CachedFormArt,
  rop6BlitSpriteData,
  rop6BlitImage,
  rop6PaintCouponArt,
  rop6PaintTalkExtraOverlay as rop6PaintTalkExtraOverlayNative,
} from './ui-art-host.js';
import { planRoP6Backlog, paintRoP6Backlog } from './backlog-paint.js';
import { planRoP6TransferConfirm, paintRoP6TransferOps, rop6TransferHit } from './transfer-paint.js';
import { rop6PickFile } from '../ui/transfer.js';
import { monoOps, rop6TalkSkipLabelOps } from './talk-extras-painter.js';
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

function rop6VibEnabledOf(intent, fallbackOn) {
  for (const v of [intent.enabled, intent.vib, intent.on, intent.value]) {
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v !== 0;
  }
  return fallbackOn;
}

/** Sync live vibration option onto `audio` on `'option-vib'` & `'option-default-applied'` (`PG6-19`). */
export function rop6SyncVibFromOptionIntent(audio, intent, play) {
  if (!audio || typeof audio.setVibOption !== 'function' || !intent) return false;
  if (intent.type !== 'option-vib' && intent.type !== 'option-default-applied') return false;
  const opt = play && typeof play.option9 === 'function' ? play.option9() : null;
  const fallbackOn = opt ? (opt[0] | 0) !== 0 : true;
  audio.setVibOption(rop6VibEnabledOf(intent, fallbackOn));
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

const CI_NATIVE_CHROME = new Set(['shop', 'cashshop', 'postbox']);
const CI_CURRENCY_RE = /^[+\-]?\d[\d,]*(?:\s*(?:포인트|원|p))?$/i;
const CI_LEGIBLE_LABELS = new Set(['자세히 보기']);
const CI_POPUP_CONFIRM_RE = /confirm|yes|buy|shop/i;

/** Save/Load confirm origin (`CommonPop::ShowForm @0x18f7ce` centers the cluster on 640x384). */
export const ROP6_SAVELOAD_CONFIRM_ORIGIN = Object.freeze({ x: 640, y: 384 });

/** True when a CI twin debug outline may paint; staged native chrome never gets `#7fb2d9` (P6-UI-31). */
export function rop6CiTwinVisible(op, hsKind) {
  if (!op || op.op !== 'twin') return false;
  if (CI_NATIVE_CHROME.has(String(hsKind || op.screen || ''))) return false;
  return op.edge !== '#7fb2d9';
}

const CI_CLIP_OPS = new Set(['sprite', 'banner', 'rect', 'twin', 'imageNumber']);

/** `o.clip` (`{x,y,w,h}`) applying to sprite/banner/rect/twin/imageNumber draws, or null. */
function ciClipOf(o) {
  if (!o || !CI_CLIP_OPS.has(o.op)) return null;
  const c = o.clip;
  if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.y) || !Number.isFinite(c.w) || !Number.isFinite(c.h)) return null;
  return c.w > 0 && c.h > 0 ? c : null;
}

function ciImageNumberAlignBits(align, hasRect) {
  if (align === 'right') return 0x04;
  if (align === 'center') return 0x02;
  if (align === 'left') return 0x00;
  if (Number.isInteger(align)) return align & 0xff;
  return hasRect ? 0x04 : 0x00;
}

function ciImageNumberCharImg(ch, baseImg, charMap) {
  if (charMap && typeof charMap === 'object') {
    const direct = charMap[ch];
    if (Number.isInteger(direct)) return direct;
    const byCode = charMap[ch.codePointAt(0)];
    if (Number.isInteger(byCode)) return byCode;
  }
  const code = ch.charCodeAt(0);
  if (code >= 48 && code <= 57) return baseImg + (code - 48);
  return null;
}

function ciLookupImageGlyph(set, imgNo, resolver) {
  if (resolver?.host && typeof resolver.host.ensureImage === 'function') {
    const rec = resolver.host.ensureImage(set, imgNo);
    if (!rec || rec.st !== 'ready' || !rec.im) return null;
    return { mode: 'host', imgNo, w: rec.im.w ?? rec.im.width ?? 15, h: rec.im.h ?? rec.im.height ?? 24 };
  }
  const art = resolver?.art;
  if (!art) return null;
  const raw = typeof art.image === 'function' ? art.image(set, imgNo)
    : (typeof art.get === 'function' ? art.get(set, imgNo) : null);
  if (!raw) return null;
  return { mode: 'drawable', imgNo, raw, w: raw.w ?? raw.width ?? 15, h: raw.h ?? raw.height ?? 24 };
}

function ciImageNumberOrigin(spec, totalW, maxH, alignBits) {
  const box = spec.rect ?? {
    x: Math.trunc(spec.x ?? 0),
    y: Math.trunc(spec.y ?? 0),
    w: Math.trunc(spec.w ?? 0),
    h: Math.trunc(spec.h ?? 0),
  };
  const bx = Math.trunc(box.x);
  const by = Math.trunc(box.y);
  const bw = Math.trunc(box.w);
  const bh = Math.trunc(box.h);
  let x = bx;
  if ((alignBits & 0x04) !== 0) x = bx + bw - totalW;
  else if ((alignBits & 0x02) !== 0) x = bx + Math.trunc((bw - totalW) / 2);
  let y = by;
  if ((alignBits & 0x20) !== 0) y = by + bh - maxH;
  else if ((alignBits & 0x10) !== 0) y = by + Math.trunc((bh - maxH) / 2);
  return { x, y };
}

function ciInvokeImageNumberCallback(ctx2d, spec, cb) {
  const alphaFrac = Number.isFinite(spec.alpha) ? Math.max(0, Math.min(1, spec.alpha / 100)) : 1;
  const wrapAlpha = ctx2d && alphaFrac < 1 && typeof ctx2d.save === 'function' && typeof ctx2d.restore === 'function';
  if (wrapAlpha) {
    ctx2d.save();
    ctx2d.globalAlpha = (Number.isFinite(ctx2d.globalAlpha) ? ctx2d.globalAlpha : 1) * alphaFrac;
  }
  try {
    const res = cb(spec);
    return res > 0 || res === true ? 1 : 0;
  } finally {
    if (wrapAlpha) ctx2d.restore();
  }
}

function paintSingleImageGlyph(ctx2d, resolver, set, g, place) {
  if (g.mode === 'host') {
    rop6BlitImage(resolver.host, set, g.imgNo, { x: place.x, y: place.y, alpha: place.alphaFrac });
    return;
  }
  if (!ctx2d || typeof ctx2d.drawImage !== 'function') return;
  const drawable = g.raw.pixels ?? g.raw.image ?? g.raw;
  const canSave = place.alphaFrac < 1 && typeof ctx2d.save === 'function' && typeof ctx2d.restore === 'function';
  if (canSave) {
    ctx2d.save();
    ctx2d.globalAlpha = (Number.isFinite(ctx2d.globalAlpha) ? ctx2d.globalAlpha : 1) * place.alphaFrac;
  }
  try {
    ctx2d.drawImage(drawable, place.x, place.y, g.w, g.h);
  } finally {
    if (canSave) ctx2d.restore();
  }
}

function paintImageNumberGlyphs(ctx2d, spec, resolver, set, glyphs) {
  const gap = Number.isFinite(spec.digitGap) ? Math.trunc(spec.digitGap)
    : (Number.isFinite(spec.tracking) ? Math.trunc(spec.tracking) : 0);
  let totalW = 0;
  let maxH = 0;
  for (const g of glyphs) {
    totalW += g.w;
    if (g.h > maxH) maxH = g.h;
  }
  if (glyphs.length > 1) totalW += gap * (glyphs.length - 1);
  const alignBits = ciImageNumberAlignBits(spec.align, Boolean(spec.rect));
  const origin = ciImageNumberOrigin(spec, totalW, maxH, alignBits);
  const alphaFrac = Number.isFinite(spec.alpha) ? Math.max(0, Math.min(1, spec.alpha / 100)) : 1;
  let x = origin.x;
  for (const g of glyphs) {
    paintSingleImageGlyph(ctx2d, resolver, set, g, { x, y: origin.y, alphaFrac });
    x += g.w + gap;
  }
  return glyphs.length;
}

function paintImageNumberUnclipped(ctx2d, spec, resolver) {
  const cb = typeof resolver?.drawImageNumber === 'function' ? resolver.drawImageNumber
    : (typeof resolver?.art?.drawImageNumber === 'function' ? resolver.art.drawImageNumber : null);
  if (cb) return ciInvokeImageNumberCallback(ctx2d, spec, cb);
  const rawVal = spec.glyphText ?? spec.value ?? spec.str ?? spec.text;
  const str = String(rawVal === null || rawVal === undefined ? '' : rawVal);
  if (!str) return 0;
  const set = Number.isInteger(spec.set) ? spec.set : 112;
  const baseImg = Number.isInteger(spec.baseImg) ? spec.baseImg : 2;
  const charMap = spec.charMap ?? spec.match ?? null;
  const glyphs = [];
  let allReady = true;
  for (const ch of str) {
    const imgNo = ciImageNumberCharImg(ch, baseImg, charMap);
    if (imgNo === null) continue;
    const g = ciLookupImageGlyph(set, imgNo, resolver);
    if (!g) allReady = false;
    else glyphs.push(g);
  }
  if (!allReady || glyphs.length === 0) return 0;
  return paintImageNumberGlyphs(ctx2d, spec, resolver, set, glyphs);
}

/** Paint a native Pack-6 ImageFont number op (`{ set, baseImg, value/str, rect, x, y, align, alpha, digitGap, clip, charMap }`). */
export function rop6PaintImageNumber(ctx2d, spec, resolver = {}) {
  if (!spec) return 0;
  const clip = ciClipOf({ op: 'imageNumber', clip: spec.clip });
  const canClip = clip && ctx2d && typeof ctx2d.save === 'function' && typeof ctx2d.beginPath === 'function'
    && typeof ctx2d.rect === 'function' && typeof ctx2d.clip === 'function' && typeof ctx2d.restore === 'function';
  if (!canClip) return paintImageNumberUnclipped(ctx2d, spec, resolver);
  ctx2d.save();
  try {
    ctx2d.beginPath();
    ctx2d.rect(clip.x, clip.y, clip.w, clip.h);
    ctx2d.clip();
    return paintImageNumberUnclipped(ctx2d, spec, resolver);
  } finally {
    ctx2d.restore();
  }
}

function paintShopBannerCard(ctx2d, o) {
  const r = o.rect;
  const card = o.card ?? ROP6_SHOP_BANNER_CARD;
  const canSave = typeof ctx2d.save === 'function';
  if (canSave) ctx2d.save();
  try {
    const grad = typeof ctx2d.createLinearGradient === 'function'
      ? ctx2d.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h)
      : null;
    if (grad) {
      grad.addColorStop(0, '#2b3744');
      grad.addColorStop(0.46, '#1b242d');
      grad.addColorStop(1, '#10171e');
      ctx2d.fillStyle = grad;
    } else {
      ctx2d.fillStyle = '#1b242d';
    }
    ctx2d.fillRect(r.x, r.y, r.w, r.h);
    // Brushed-metal top band + inset sheen keep the card from reading as a void.
    ctx2d.fillStyle = 'rgba(146,170,192,0.10)';
    ctx2d.fillRect(r.x + 2, r.y + 2, Math.max(0, r.w - 4), Math.max(18, Math.round(r.h * 0.22)));
    ctx2d.fillStyle = 'rgba(6,10,14,0.34)';
    ctx2d.fillRect(r.x + 2, r.y + Math.max(2, r.h - 36), Math.max(0, r.w - 4), 34);
    // Subtle double border (outer metallic gradient, inner shadow).
    const edge = typeof ctx2d.createLinearGradient === 'function'
      ? ctx2d.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h)
      : null;
    if (edge) {
      edge.addColorStop(0, '#8299ad');
      edge.addColorStop(0.52, '#3c4b59');
      edge.addColorStop(1, '#9a8150');
      ctx2d.strokeStyle = edge;
    } else {
      ctx2d.strokeStyle = '#566b7e';
    }
    ctx2d.lineWidth = 2;
    ctx2d.strokeRect(r.x + 1, r.y + 1, Math.max(1, r.w - 2), Math.max(1, r.h - 2));
    ctx2d.strokeStyle = 'rgba(8,12,17,0.85)';
    ctx2d.lineWidth = 1;
    ctx2d.strokeRect(r.x + 4.5, r.y + 4.5, Math.max(1, r.w - 9), Math.max(1, r.h - 9));
    // Accent rail on the left edge.
    const rail = typeof ctx2d.createLinearGradient === 'function'
      ? ctx2d.createLinearGradient(r.x, r.y, r.x, r.y + r.h)
      : null;
    if (rail) {
      rail.addColorStop(0, '#d7b46a');
      rail.addColorStop(0.5, '#8d7645');
      rail.addColorStop(1, '#3f3522');
      ctx2d.fillStyle = rail;
    } else {
      ctx2d.fillStyle = '#8d7645';
    }
    ctx2d.fillRect(r.x + 10, r.y + 14, 4, Math.max(8, r.h - 28));
    if (typeof ctx2d.fillText === 'function') {
      const title = String(card.header ?? ROP6_SHOP_BANNER_CARD.header);
      const subtitle = String(card.subtitle ?? ROP6_SHOP_BANNER_CARD.subtitle);
      ctx2d.textAlign = 'left';
      ctx2d.textBaseline = 'middle';
      ctx2d.fillStyle = '#eef5fb';
      ctx2d.font = `bold ${Math.max(20, Math.min(34, Math.round(r.h * 0.12)))}px sans-serif`;
      ctx2d.fillText(title, r.x + 30, r.y + Math.max(30, Math.round(r.h * 0.32)));
      ctx2d.fillStyle = '#b9cbda';
      ctx2d.font = `${Math.max(16, Math.min(24, Math.round(r.h * 0.082)))}px sans-serif`;
      ctx2d.fillText(subtitle, r.x + 30, r.y + Math.max(60, Math.round(r.h * 0.56)));
      ctx2d.fillStyle = '#8fa4b7';
      ctx2d.font = `${Math.max(12, Math.min(16, Math.round(r.h * 0.052)))}px sans-serif`;
      ctx2d.fillText('STORE · OFFLINE', r.x + 30, r.y + r.h - 22);
      ctx2d.textAlign = 'left';
      ctx2d.textBaseline = 'alphabetic';
    }
  } finally {
    if (canSave && typeof ctx2d.restore === 'function') ctx2d.restore();
  }
  return 8;
}

/** [P6-G27] Shop banner: blit the staged sprite/pixels when the host
 *  resolved them, else blit the native `defaultImage` (`set 402, img 0`)
 *  when the host supplies it (matching `UIHelper_ImageBanner::Init`), else
 *  paint the clean styled promo card (never a flat void). */
function paintCiBannerDefaultImage(ctx2d, o, host) {
  const def = o.defaultImage;
  if (!def || !Number.isInteger(def.set) || !Number.isInteger(def.img)) return null;
  if (!host || typeof host.ensureImage !== 'function') return null;
  const r = o.authoredRect ?? o.rect;
  if (!r) return null;
  const canClip = typeof ctx2d.save === 'function' && typeof ctx2d.beginPath === 'function'
    && typeof ctx2d.rect === 'function' && typeof ctx2d.clip === 'function' && typeof ctx2d.restore === 'function';
  if (canClip) {
    ctx2d.save();
    ctx2d.beginPath();
    ctx2d.rect(r.x, r.y, r.w, r.h);
    ctx2d.clip();
  }
  try {
    const px = rop6BlitImage(host, def.set, def.img, { x: r.x, y: r.y });
    return px > 0 ? { ink: 1, vpf2n: 1 } : null;
  } finally {
    if (canClip) ctx2d.restore();
  }
}

function paintCiBannerOp(ctx2d, o, hsKind, paintVpfOp, host = null) {
  if (Number.isInteger(o.set) && Number.isInteger(o.frame) && typeof paintVpfOp === 'function' && paintVpfOp(hsKind, o)) {
    return { ink: 1, vpf2n: 1 };
  }
  const pixels = o.pixels ?? o.image ?? o.img;
  if (pixels && typeof ctx2d.drawImage === 'function') {
    try {
      ctx2d.drawImage(pixels, o.rect.x, o.rect.y, o.rect.w, o.rect.h);
      return { ink: 1, vpf2n: 0 };
    } catch { /* expected: unresolved pixels fall back to the styled card */ }
  }
  const nativeDefault = paintCiBannerDefaultImage(ctx2d, o, host);
  if (nativeDefault) return nativeDefault;
  return { ink: paintShopBannerCard(ctx2d, o), vpf2n: 0 };
}

function paintCiDrawOp(ctx2d, o, hsKind, paintVpfOp, host = null) {
  if (o.op === 'banner') return paintCiBannerOp(ctx2d, o, hsKind, paintVpfOp, host);
  if (o.op === 'sprite' || o.op === 'banner') {
    const vpf2drew = o.op === 'sprite' && typeof paintVpfOp === 'function' ? paintVpfOp(hsKind, o) : false;
    if (vpf2drew) return { ink: 1, vpf2n: 1 };
    ctx2d.fillStyle = o.op === 'banner' ? '#1c2630' : '#2a2a33';
    ctx2d.fillRect(o.rect.x, o.rect.y, o.rect.w, o.rect.h);
    return { ink: 1, vpf2n: 0 };
  }
  if (o.op === 'rect') {
    ctx2d.fillStyle = o.fill || '#20262e';
    ctx2d.fillRect(o.rect.x, o.rect.y, o.rect.w, o.rect.h);
    return { ink: 1, vpf2n: 0 };
  }
  if (o.op === 'twin') {
    if (!rop6CiTwinVisible(o, hsKind)) return { ink: 0, vpf2n: 0 };
    ctx2d.strokeStyle = o.edge || '#7fb2d9';
    ctx2d.strokeRect(o.rect.x + 0.5, o.rect.y + 0.5, o.rect.w - 1, o.rect.h - 1);
    return { ink: 1, vpf2n: 0 };
  }
  return { ink: 0, vpf2n: 0 };
}

function paintCiBaseOp(ctx2d, o, hsKind, paintVpfOp, host = null) {
  if (!o) return { ink: 0, vpf2n: 0 };
  if (o.op === 'bg') {
    // Genuine veil: colour + fade percent ride the op (`FillAlphaRect`);
    // the fill rides the viewport clip.
    const frac = Number.isFinite(o.alpha) ? Math.max(0, Math.min(1, o.alpha / 100)) : 1;
    const canClip = typeof ctx2d.save === 'function' && typeof ctx2d.beginPath === 'function'
      && typeof ctx2d.rect === 'function' && typeof ctx2d.clip === 'function' && typeof ctx2d.restore === 'function';
    if (canClip) ctx2d.save();
    try {
      if (canClip) {
        ctx2d.beginPath();
        ctx2d.rect(0, 0, DESIGN_W, DESIGN_H);
        ctx2d.clip();
      }
      ctx2d.globalAlpha = frac;
      ctx2d.fillStyle = o.fill;
      ctx2d.fillRect(0, 0, DESIGN_W, DESIGN_H);
    } finally {
      if (canClip) ctx2d.restore();
    }
    return { ink: 1, vpf2n: 0 };
  }
  const execute = () => {
    if (o.op === 'banner' && !o.pixels && !o.image && !o.img && !Number.isInteger(o.set)) {
      const nativeDefault = paintCiBannerDefaultImage(ctx2d, o, host);
      if (nativeDefault) return nativeDefault;
    }
    const clip = ciClipOf(o);
    if (!clip) return paintCiDrawOp(ctx2d, o, hsKind, paintVpfOp, host);
    ctx2d.save();
    try {
      ctx2d.beginPath();
      ctx2d.rect(clip.x, clip.y, clip.w, clip.h);
      ctx2d.clip();
      return paintCiDrawOp(ctx2d, o, hsKind, paintVpfOp, host);
    } finally {
      ctx2d.restore();
    }
  };
  if (o.op === 'banner' && Number.isFinite(o.alpha)) {
    const frac = Math.max(0, Math.min(1, o.alpha / 100));
    if (frac < 1) {
      const prevAlpha = Number.isFinite(ctx2d.globalAlpha) ? ctx2d.globalAlpha : 1;
      const canSave = typeof ctx2d.save === 'function' && typeof ctx2d.restore === 'function';
      if (canSave) ctx2d.save();
      ctx2d.globalAlpha = prevAlpha * frac;
      try {
        return execute();
      } finally {
        if (canSave) ctx2d.restore();
        else ctx2d.globalAlpha = prevAlpha;
      }
    }
  }
  return execute();
}

function ciTextUnits(text) {
  let units = 0;
  for (const ch of String(text)) units += (ch.codePointAt(0) ?? 0) > 0x2e80 ? 1 : 0.56;
  return units;
}

/** Preserve currency/bonus ink but lift the dark `"자세히 보기"` label to legible chrome ink (P6-UI-19). */
export function rop6CiTextInk(fill, text) {
  if (CI_LEGIBLE_LABELS.has(String(text ?? '').trim())) return '#dce8f5';
  return fill || 0xfff2f4f8;
}

/** Single-line (centered, fit-width) for currency counters and narrow badge boxes (P6-UI-19). */
function rop6CiTextIsSingleLine(op, text) {
  if (op.singleLine === true || op.nowrap === true) return true;
  if (!text) return false;
  if (CI_CURRENCY_RE.test(text)) return true;
  return (op.rect?.w ?? DESIGN_W) < 130 && !/\s/.test(text);
}

/** Explicit device-text run for painter ops that carry `fontSlot` /
 *  `alignMode` (the EFont DrawString anchor byte) / `shadow` (the
 *  SetNOLFontColor outline ink): slot, horizontal anchor (left edge /
 *  centre / right edge of the panel rect) and vertical-centre anchor
 *  follow the device panel geometry exactly, with no legacy +6 pad. */
function rop6CiExplicitTextRun(op, rect, text, fill) {
  const mode = Number.isInteger(op?.alignMode) ? (op.alignMode & 0xff) : null;
  if (mode === null && !Number.isInteger(op?.fontSlot)) return null;
  const align = mode ?? 0x11;
  const x = (align & 0x04) !== 0 ? rect.x + rect.w
    : (align & 0x02) !== 0 ? rect.x + (rect.w >> 1)
      : rect.x;
  const shadow = op?.outline ?? op?.shadow;
  const clip = ciClipOf({ op: 'rect', clip: op?.clip });
  return {
    text,
    slot: Number.isInteger(op?.fontSlot) ? op.fontSlot : 1,
    x,
    y: rect.y + (rect.h >> 1),
    w: Math.max(1, rect.w),
    align,
    maxLines: op?.singleLine === true || op?.nowrap === true ? 1 : undefined,
    singleLine: op?.singleLine === true || op?.nowrap === true,
    fill,
    shadow,
    ...(Number.isFinite(op?.alpha) ? { alpha: op.alpha } : {}),
    ...(clip ? { clip } : {}),
  };
}

/** Plan one CashShop/Shop text op: currency/badges stay on one centered line, labels use the left lane. */
export function rop6PlanCiTextRun(op) {
  // [P6-UI-19 wave-4b] A baked-caption replacement may anchor its visible run
  // to a sub-rect (`labelRect`) while still reporting the full sprite rect.
  const rect = op?.labelRect || op?.rect || { x: 0, y: 0, w: 0, h: 0 };
  const text = String(op?.text ?? '');
  const fill = rop6CiTextInk(op?.fill, text);
  const explicit = rop6CiExplicitTextRun(op || {}, rect, text, fill);
  if (explicit) return explicit;
  const shadow = op?.outline ?? op?.shadow;
  const alphaOpt = Number.isFinite(op?.alpha) ? { alpha: op.alpha } : {};
  const singleLine = rop6CiTextIsSingleLine(op || {}, text);
  if (singleLine) {
    return {
      text,
      slot: 1,
      x: rect.x + (rect.w >> 1),
      y: rect.y + (rect.h >> 1),
      w: Math.max(rect.w - 4, Math.ceil(ciTextUnits(text) * 22) + 8),
      align: 0x12,
      maxLines: 1,
      singleLine: true,
      fill,
      shadow,
      ...alphaOpt,
    };
  }
  return {
    text,
    slot: 1,
    x: rect.x + 6,
    y: rect.y + (rect.h >> 1),
    w: Math.max(20, rect.w - 8),
    align: 0x11,
    maxLines: undefined,
    singleLine: false,
    fill,
    shadow,
    ...alphaOpt,
  };
}

function ciFallbackAlignOf(alignBits) {
  if ((alignBits & 0x04) !== 0) return 'right';
  if ((alignBits & 0x02) !== 0) return 'center';
  return 'left';
}

function paintCiFallbackOutline(ctx2d, canvas, run, fbAlign) {
  if (run.shadow === undefined || run.shadow === null || run.shadow === 0) return;
  if (!ctx2d || !canvas || typeof ctx2d.strokeText !== 'function' || typeof ctx2d.save !== 'function') return;
  const sx = canvas.width / DESIGN_W;
  const sy = canvas.height / DESIGN_H;
  const size = run.singleLine ? 20 : 22;
  ctx2d.save();
  try {
    ctx2d.strokeStyle = ciFillStyleOf(run.shadow);
    ctx2d.lineWidth = Math.max(2, Math.round(2 * Math.min(sx, sy)));
    ctx2d.lineJoin = 'round';
    ctx2d.font = `${Math.max(6, Math.round(size * sy))}px sans-serif`;
    ctx2d.textAlign = fbAlign;
    ctx2d.textBaseline = 'middle';
    if (Number.isFinite(run.alpha)) ctx2d.globalAlpha = Math.max(0, Math.min(1, run.alpha / 100));
    ctx2d.strokeText(String(run.text).slice(0, 80), run.x * sx, run.y * sy);
  } finally {
    if (typeof ctx2d.restore === 'function') ctx2d.restore();
  }
}

function withCiTextClip(ctx2d, canvas, clip, fn) {
  if (!clip || !ctx2d || !canvas || typeof ctx2d.save !== 'function' || typeof ctx2d.beginPath !== 'function'
    || typeof ctx2d.rect !== 'function' || typeof ctx2d.clip !== 'function' || typeof ctx2d.restore !== 'function') {
    return fn();
  }
  const sx = canvas.width / DESIGN_W;
  const sy = canvas.height / DESIGN_H;
  ctx2d.save();
  try {
    ctx2d.beginPath();
    ctx2d.rect(clip.x * sx, clip.y * sy, clip.w * sx, clip.h * sy);
    ctx2d.clip();
    return fn();
  } finally {
    ctx2d.restore();
  }
}

function paintCiTextRun(run, drawText, fallbackText, ctx2d = null, canvas = null) {
  const payload = {
    text: run.text, slot: run.slot, x: run.x, y: run.y, w: run.w,
    align: run.align, maxLines: run.maxLines, fill: run.fill, shadow: run.shadow,
    ...(Number.isFinite(run.alpha) ? { alpha: run.alpha } : {}),
  };
  return withCiTextClip(ctx2d, canvas, run.clip, () => {
    const rr = typeof drawText === 'function' ? drawText(payload) : null;
    if (!rr) {
      if (Number.isFinite(run.alpha) && run.alpha <= 0) return 0;
      if (typeof fallbackText === 'function') {
        const fbAlign = ciFallbackAlignOf(run.align | 0);
        paintCiFallbackOutline(ctx2d, canvas, run, fbAlign);
        fallbackText(run.text, run.x, run.y, run.singleLine ? 20 : 22, run.fill, fbAlign);
      }
    }
    return 1;
  });
}

/** Modal button plan for the post-text popup layer (Shop buy confirm): confirm left, cancel right. */
export function rop6PlanCiPopupButtons(op) {
  const r = op?.rect || { x: 340, y: 234, w: 600, h: 300 };
  const labels = CI_POPUP_CONFIRM_RE.test(String(op?.kind || '')) ? ['예', '아니오'] : ['확인'];
  const bw = 150;
  const bh = 48;
  const gap = 24;
  const x0 = r.x + ((r.w - (labels.length * bw + (labels.length - 1) * gap)) >> 1);
  const y = r.y + r.h - bh - 26;
  return labels.map((text, i) => ({
    text,
    confirm: i === 0,
    rect: { x: x0 + i * (bw + gap), y, w: bw, h: bh },
  }));
}

/** Modal prompt/button text runs painted after the modal panel (never in the base text queue). */
export function rop6PlanCiModalRuns(op) {
  const r = op?.rect || { x: 340, y: 234, w: 600, h: 300 };
  const runs = [];
  if (op?.title) {
    runs.push({
      text: String(op.title), x: r.x + (r.w >> 1), y: r.y + 28, w: r.w - 48,
      align: 0x12, maxLines: 1, singleLine: true, slot: 1, fill: 0xffffffff, role: 'title',
    });
  }
  if (op?.body) {
    runs.push({
      text: String(op.body), x: r.x + (r.w >> 1), y: r.y + 88, w: r.w - 48,
      align: 0x12, maxLines: 4, singleLine: false, slot: 1, fill: 0xffd8dee6, role: 'body',
    });
  }
  for (const b of rop6PlanCiPopupButtons(op)) {
    runs.push({
      text: b.text, x: b.rect.x + (b.rect.w >> 1), y: b.rect.y + (b.rect.h >> 1),
      w: b.rect.w - 16, align: 0x12, maxLines: 1, singleLine: true, slot: 1, fill: 0xfff2f4f8, role: 'button',
    });
  }
  return runs;
}

/** [P6-G07] Form-3 CommonPop frame pieces for a CI modal (Shop buy-confirm):
 *  the pop-back skin plus the mode's button sprites (`_sgButYes`/`_sgButNo`
 *  for 예/아니오, `_sgButOk` for 확인), each anchored to the modal/button rect. */
export function rop6PlanCiCommonPopFrame(op) {
  const r = op?.rect || { x: 340, y: 234, w: 600, h: 300 };
  const buttons = rop6PlanCiPopupButtons(op);
  const pieces = [{ role: 'panel', name: '_sgPopBack', rect: { ...r } }];
  for (const b of buttons) {
    const name = buttons.length > 1 ? (b.confirm ? '_sgButYes' : '_sgButNo') : '_sgButOk';
    pieces.push({ role: b.confirm ? 'confirm' : 'cancel', name, rect: { ...b.rect } });
  }
  return pieces;
}

/** Ask the host to blit staged CommonPop pieces; returns the roles it painted. */
function paintCiCommonPopPieces(paintCommonPopFrame, frame) {
  const painted = new Set();
  if (typeof paintCommonPopFrame !== 'function') return painted;
  for (const piece of frame) {
    try {
      if (paintCommonPopFrame(piece)) painted.add(piece.role);
    } catch { /* expected: unmounted Form-3 art falls back to the styled modal */ }
  }
  return painted;
}

function paintCiModalPanel(ctx2d, o, paintCommonPopFrame = null) {
  const r = o.rect || { x: 340, y: 234, w: 600, h: 300 };
  ctx2d.fillStyle = 'rgba(8,10,14,0.72)';
  ctx2d.fillRect(0, 0, DESIGN_W, DESIGN_H);
  const painted = paintCiCommonPopPieces(paintCommonPopFrame, rop6PlanCiCommonPopFrame(o)); // [P6-G07] dim scrim first, staged Form-3 sprites over it
  if (!painted.has('panel')) {
    ctx2d.fillStyle = '#20262e';
    ctx2d.fillRect(r.x, r.y, r.w, r.h);
    ctx2d.fillStyle = '#2a333f';
    ctx2d.fillRect(r.x, r.y, r.w, 54);
    ctx2d.strokeStyle = '#8a94a0';
    ctx2d.lineWidth = 2;
    ctx2d.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
  }
  for (const b of rop6PlanCiPopupButtons(o)) {
    if (painted.has(b.confirm ? 'confirm' : 'cancel')) continue;
    ctx2d.fillStyle = b.confirm ? '#3d5a74' : '#333c47';
    ctx2d.fillRect(b.rect.x, b.rect.y, b.rect.w, b.rect.h);
    ctx2d.strokeStyle = b.confirm ? '#9fc3df' : '#8a94a0';
    ctx2d.strokeRect(b.rect.x + 0.5, b.rect.y + 0.5, b.rect.w - 1, b.rect.h - 1);
  }
  return { ink: 2, painted };
}

/** Packed ARGB (`0xAARRGGBB`) or CSS string -> a canvas `fillStyle` value. */
function ciFillStyleOf(argb) {
  if (typeof argb === 'string') return argb;
  if (!Number.isFinite(argb)) return 'rgba(0,0,0,1)';
  const v = argb >>> 0;
  const a = ((v >>> 24) & 0xff) / 255;
  return `rgba(${(v >>> 16) & 0xff},${(v >>> 8) & 0xff},${v & 0xff},${Math.round(a * 1000) / 1000})`;
}

/** [P6-UI-19] Paint one `o.op === 'notice'` banner: the dark plate + subtle
 *  1px border under the design transform, then its text run in design coords. */
function paintCiNotice(ctx2d, canvas, o, drawText, fallbackText) {
  const r = o.rect || { x: 340, y: 596, w: 600, h: 48 };
  ctx2d.save();
  try {
    ctx2d.setTransform(canvas.width / DESIGN_W, 0, 0, canvas.height / DESIGN_H, 0, 0);
    ctx2d.fillStyle = o.backdrop || 'rgba(8,10,14,0.84)';
    ctx2d.fillRect(r.x, r.y, r.w, r.h);
    ctx2d.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx2d.lineWidth = 1;
    ctx2d.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  } finally {
    ctx2d.restore();
  }
  const run = {
    text: String(o.text ?? ''),
    slot: 1,
    x: r.x + (r.w >> 1),
    y: r.y + (r.h >> 1),
    w: Math.max(1, r.w - 16),
    align: o.align ?? 0x12,
    fill: o.fill ?? 0xfffff2c8,
    alpha: 100,
    ...(o.outline !== undefined || o.shadow !== undefined ? { shadow: o.outline ?? o.shadow } : {}),
  };
  const rr = typeof drawText === 'function' ? drawText(run) : null;
  if (!rr && typeof fallbackText === 'function') {
    fallbackText(run.text, run.x, run.y, 22, run.fill, ciFallbackAlignOf(run.align | 0));
  }
  return 2;
}

function paintCiBaseOps({ ctx2d, canvas, baseOps, hsKind, paintVpfOp, drawText, fallbackText, resolver }) {
  const sx = canvas.width / DESIGN_W;
  const sy = canvas.height / DESIGN_H;
  let ink = 0;
  let vpf2n = 0;
  let inDesign = false;
  const enterDesign = () => {
    if (inDesign) return;
    ctx2d.save();
    ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
    inDesign = true;
  };
  const leaveDesign = () => {
    if (!inDesign) return;
    ctx2d.restore();
    inDesign = false;
  };
  try {
    for (const o of baseOps) {
      if (o.op === 'text' && o.text) {
        leaveDesign();
        ink += paintCiTextRun(rop6PlanCiTextRun(o), drawText, fallbackText, ctx2d, canvas);
        continue;
      }
      if (o.op === 'imageNumber') {
        enterDesign();
        const drawn = rop6PaintImageNumber(ctx2d, o, resolver);
        if (drawn > 0) {
          ink += drawn;
          vpf2n += 1;
          continue;
        }
        if (Number.isFinite(o.alpha) && o.alpha <= 0) continue;
        leaveDesign();
        const fallbackOp = {
          op: 'text', screen: o.screen, name: o.name, rect: o.rect,
          text: String(o.value ?? o.str ?? '0'), fill: o.fill ?? '#ffffff',
          fontSlot: 1, alignMode: ciImageNumberAlignBits(o.align, true) | 0x10,
          singleLine: true, nowrap: true, ...(Number.isFinite(o.alpha) ? { alpha: o.alpha } : {}),
        };
        ink += paintCiTextRun(rop6PlanCiTextRun(fallbackOp), drawText, fallbackText, ctx2d, canvas);
        continue;
      }
      enterDesign();
      const step = paintCiBaseOp(ctx2d, o, hsKind, paintVpfOp, resolver?.host ?? null);
      ink += step.ink;
      vpf2n += step.vpf2n;
    }
  } finally {
    leaveDesign();
  }
  return { ink, vpf2n };
}

function paintCiModalOp({ ctx2d, canvas, op, paintCommonPopFrame, drawText, fallbackText }) {
  let ink = 0;
  let painted = new Set();
  ctx2d.save();
  try {
    ctx2d.setTransform(canvas.width / DESIGN_W, 0, 0, canvas.height / DESIGN_H, 0, 0);
    const panel = paintCiModalPanel(ctx2d, op, paintCommonPopFrame);
    ink += typeof panel === 'number' ? panel : panel.ink;
    painted = (panel && panel.painted) || new Set();
  } finally {
    ctx2d.restore();
  }
  const buttons = rop6PlanCiPopupButtons(op);
  let buttonIndex = 0;
  for (const run of rop6PlanCiModalRuns(op)) {
    if (run.role === 'button') {
      const role = buttons[buttonIndex]?.confirm ? 'confirm' : 'cancel';
      buttonIndex += 1;
      if (painted.has(role)) continue;
    }
    ink += paintCiTextRun(run, drawText, fallbackText, ctx2d, canvas);
  }
  return ink;
}

/** Paint CI subscreen (`shop`/`cashshop`/`postbox`) ops in strict layers: base art + base texts in exact plan Z-order, notices, then modal (P6-UI-31).
 *  `paintCommonPopFrame(piece)` (optional) composites staged Form-3 CommonPop
 *  sprites for the buy-confirm modal [P6-G07]; absent/refused art keeps the
 *  styled canvas modal. `drawImageNumber` / `art` / `host` render native
 *  ImageFont digits for `imageNumber` ops cleanly. */
export function paintRop6CiOps({
  ctx2d, canvas, ops, hsKind, paintVpfOp, drawText, fallbackText,
  paintCommonPopFrame = null, drawImageNumber = null, art = null, host = null,
}) {
  if (!ctx2d || !canvas || !Array.isArray(ops)) return { ink: 0, vpf2n: 0 };
  const baseOps = [];
  const modalOps = [];
  const noticeOps = [];
  for (const o of ops) {
    if (!o) continue;
    if (o.op === 'popup') modalOps.push(o);
    else if (o.op === 'notice') noticeOps.push(o);
    else baseOps.push(o);
  }
  const baseRes = paintCiBaseOps({
    ctx2d, canvas, baseOps, hsKind, paintVpfOp, drawText, fallbackText,
    resolver: { drawImageNumber, art, host },
  });
  let ink = baseRes.ink;
  const vpf2n = baseRes.vpf2n;
  for (const o of noticeOps) ink += paintCiNotice(ctx2d, canvas, o, drawText, fallbackText);
  for (const op of modalOps) {
    ink += paintCiModalOp({ ctx2d, canvas, op, paintCommonPopFrame, drawText, fallbackText });
  }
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
      if (!Number.isInteger(set) || set < 0) return null;
      const rec = host.ensureImage(set, cut | 0);
      return rec && rec.st === 'ready' && rec.im ? { w: rec.im.w, h: rec.im.h } : null;
    },
  };
  const target = {
    blitBlob: (off, x, y, opts) => {
      const slots = fArt?.slotsByOff.get(off);
      if (!slots) return;
      // Kind-3 slots arrays have length 1: state 0 (single sprite at index 0).
      const state = Array.isArray(slots) && slots.length === 1 ? 0 : (opts?.state ?? 1);
      const useTick = Number.isInteger(opts?.tick) ? opts.tick : tick;
      const blit = opts?.settle === true && typeof host.blitSettled === 'function' ? host.blitSettled : host.blitSteady;
      withRoP6Clip(ctx2d, opts?.clip ?? null, () => blit(slots, state, { x, y }, useTick));
    },
    still: (set, x, y, w, h) => {
      const rec = host.ensureImage(set, 0);
      if (!rec || rec.st !== 'ready' || !rec.im) return;
      host.paintCtx().drawImage({ width: rec.im.w, height: rec.im.h, rgba: rec.im.rgba }, x, y, w, h);
    },
    artwork: (set, cut) => {
      rop6BlitImage(host, set, cut | 0, { x: 0, y: 0 });
    },
    strip: (...args) => {
      const [set, cut, x, y, w, h, opts] = args;
      if (!Number.isInteger(set) || set < 0) return;
      const rec = host.ensureImage(set, cut | 0);
      if (!rec || rec.st !== 'ready' || !rec.im) return;
      withRoP6Clip(ctx2d, opts?.clip ?? null, () => {
        const img = { width: rec.im.w, height: rec.im.h, rgba: rec.im.rgba };
        const sr = Array.isArray(opts?.srcRect) && opts.srcRect.length >= 4 ? opts.srcRect : null;
        if (sr) host.paintCtx().drawImage(img, sr[0], sr[1], sr[2], sr[3], x, y, w, h);
        else host.paintCtx().drawImage(img, x, y, w, h);
      });
    },
    // [P6-UI-18] summary `{ t: 'backing' }` ops: packed ARGB or a CSS string.
    fillRect: (x, y, w, h, argb, opts) => {
      withRoP6Clip(ctx2d, opts?.clip ?? null, () => {
        ctx2d.fillStyle = ciFillStyleOf(argb);
        ctx2d.fillRect(x, y, w, h);
      });
    },
    imageNumber: (spec) => rop6PaintImageNumber(ctx2d, spec, { host }),
    text: (str, x, y, opts) => queuedTexts.push({ str, x, y, ...opts }),
  };
  const paintQueuedBox = (o) => {
    const bx = o.boxRect;
    if (!bx || !Number.isFinite(bx.x) || !Number.isFinite(bx.y)) return;
    const bw = Math.max(0, bx.w | 0);
    const bh = Math.max(0, bx.h | 0);
    if (!bw || !bh) return;
    ctx2d.save();
    ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
    withRoP6Clip(ctx2d, o.clip ?? null, () => {
      ctx2d.fillStyle = o.boxActive ? '#2c3a4e' : '#1a202c';
      ctx2d.fillRect(bx.x | 0, bx.y | 0, bw, bh);
      ctx2d.strokeStyle = '#607288';
      ctx2d.lineWidth = 1;
      ctx2d.strokeRect((bx.x | 0) + 0.5, (bx.y | 0) + 0.5, Math.max(0, bw - 1), Math.max(0, bh - 1));
    });
    ctx2d.restore();
  };
  const flushTexts = () => {
    for (const o of queuedTexts) {
      paintQueuedBox(o);
      // Form 20 (Character) rate caption (Hub lane): cover the baked
      // `m_sgTotalComplateRateBG` (309..462) with an opaque plate so no
      // ghost `%` bleeds through as `"전체 달성도 100% %"`.
      if (formIdx === 19 && o.area === 'rate') {
        ctx2d.save();
        ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
        ctx2d.fillStyle = '#141a22';
        ctx2d.fillRect(180, 732, 288, 36);
        ctx2d.restore();
      }
      const align = o.mode ?? (o.align === 'right' ? 0x14 : o.align === 'left' ? 0x11 : 0x12);
      const fill = o.boxStyle === 'claim-slate' ? 0xfff4fbff : (o.color ?? 0xffffffff);
      withCiTextClip(ctx2d, canvas, o.clip, () => {
        if (host.fontReady()) {
          host.drawText({ text: o.str, slot: o.slot ?? 1, x: o.x, y: o.y, w: o.w ?? 0, align, fill, alpha: o.alpha ?? 100, shadow: o.shadow });
        } else {
          host.fallbackText(o.str, o.x, o.y, o.slot === 0 ? 34 : 24, fill, o.align || 'center');
        }
      });
    }
  };
  const paintBackdrop = () => {
    ctx2d.save();
    ctx2d.setTransform(1, 0, 0, 1, 0, 0);
    ctx2d.globalAlpha = 1;
    ctx2d.fillStyle = '#000000';
    ctx2d.fillRect(0, 0, canvas.width, canvas.height);
    ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  };
  return { art, target, flushTexts, paintBackdrop, ctx2d };
}

function sumPlanPainted(painted) {
  if (!painted) return 0;
  return (painted.blob || 0) + (painted.text || 0) + (painted.strip || 0)
    + (painted.still || 0) + (painted.artwork || 0) + (painted.imageNumber || 0);
}

function paintFormSubscreen(host, formIdx, tick, buildPlan, execPlan, opts = {}) {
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
    if (opts && typeof opts.afterExec === 'function') {
      try { opts.afterExec(ctx); } catch { /* expected: portrait/chrome hooks never break the plan paint */ }
    }
  } finally {
    ctx.ctx2d.restore();
  }
  ctx.flushTexts();
  return sumPlanPainted(result?.painted);
}

function paintEventSubscreen(host, hs, deps) {
  rop6UpgradeEventPopup(hs, host.fetchForm(40), host.infoBytes(), deps.mountEventPopup);
  const f41 = rop6CachedFormArt(host.fetchForm(40), host.infoBytes());
  const cells = {};
  if (f41?.byName) {
    for (const [name, el] of f41.byName) {
      if (el?.rect) cells[name] = el.rect;
    }
  }
  const ops = eventPopupOps(hs.popup, cells, null);
  const visible = new Set(rop6EventPopupVisibleCells(ops));
  const { ctx2d, canvas } = host;
  ctx2d.save();
  try {
    ctx2d.setTransform(1, 0, 0, 1, 0, 0);
    ctx2d.fillStyle = 'rgba(0,0,0,0.68)';
    ctx2d.fillRect(0, 0, canvas.width, canvas.height);
    ctx2d.setTransform(canvas.width / DESIGN_W, 0, 0, canvas.height / DESIGN_H, 0, 0);
    if (f41) {
      const bg = f41.byName.get(ROP6_EVENTPOPUP_CELLS.bg)?.rect;
      if (bg) {
        ctx2d.fillStyle = '#101418';
        ctx2d.fillRect(bg.x, bg.y, bg.w, bg.h);
      }
      for (const op of ops) {
        if (!op || op.t !== 'sprite' || !visible.has(op.cell)) continue;
        const slots = f41.slotsByName.get(op.cell);
        const rect = f41.byName.get(op.cell)?.rect;
        if (slots && rect) host.blitSteady(slots, op.state ?? 1, rect, deps.tick);
      }
    } else {
      ctx2d.fillStyle = '#1b202b';
      ctx2d.fillRect(100, 50, 1080, 668);
    }
  } finally {
    ctx2d.restore();
  }
  return ops.length;
}

/** Paint Form 41 strictly through `eventPopupOps` visibility (hidden twins stay hidden, P6-UI-28). */
export function rop6PaintEventSubscreen(host, hs, deps) {
  return paintEventSubscreen(host, hs, deps);
}

function paintFullScreenHubForm(host, hs, deps) {
  if (!hs.screen) {
    const { ctx2d, canvas } = host;
    ctx2d.save();
    ctx2d.setTransform(1, 0, 0, 1, 0, 0);
    ctx2d.globalAlpha = 1;
    ctx2d.fillStyle = '#000000';
    ctx2d.fillRect(0, 0, canvas.width, canvas.height);
    ctx2d.restore();
    return 0;
  }
  const afterExec = typeof deps.afterExec === 'function' ? (ctx) => deps.afterExec(ctx, hs.screen) : undefined;
  if (hs.kind === 'summary') {
    return paintFormSubscreen(host, 18, deps.tick, () => planRoP6SummaryPaint(hs.screen), paintRoP6SummaryPlan, { afterExec });
  }
  if (hs.kind === 'collection') {
    // [P0-06] The collection plan's scrollbar-thumb `rect` ops and count
    // texts execute through this same target (`fillRect` + queued texts),
    // so the hub lane keeps them instead of dropping them.
    return paintFormSubscreen(host, 20, deps.tick, () => planRoP6CollectionPaint(hs.screen), paintRoP6CollectionPlan, { afterExec });
  }
  return paintFormSubscreen(host, 19, deps.tick, () => planRoP6CostumePaint(hs.screen), paintRoP6CostumePlan, {
    afterExec: (ctx) => {
      if (typeof deps.paintCharacterPortrait === 'function') deps.paintCharacterPortrait(hs.screen);
      if (afterExec) afterExec(ctx);
    },
  });
}

/** Paint every open `rop6HubScreen.kind` variant over the hub (`PG6-15`, `PG6-09`). */
export function paintRop6HubSubscreen(hs, deps) {
  if (!hs) return 0;
  if (hs.kind === 'shop') {
    deps.drawShopBackground();
    return deps.paintCi();
  }
  if (hs.kind === 'cashshop' || hs.kind === 'postbox') {
    deps.drawHubBackdrop();
    return deps.paintCi();
  }
  if (hs.kind === 'theater') return deps.paintTheater();
  // Standalone Form 22 owns the full screen and paints over its own backdrop with no hub layer under it
  if (hs.kind === 'options') {
    return typeof deps?.paintOptions === 'function' ? deps.paintOptions() : 0;
  }
  const host = deps.artHost();
  // Native full-screen forms (Summary 19 / Collection 21 / Character 20)
  // paint over solid #000000 rather than the MainMenu photo so translucent
  // set 79 never bleeds the hub backdrop.
  if (hs.kind === 'summary' || hs.kind === 'collection' || hs.kind === 'character') {
    return paintFullScreenHubForm(host, hs, deps);
  }
  deps.drawHubBackdrop();
  if (hs.kind === 'recommend') {
    rop6PaintCouponArt(host, { screen: deps.couponScreen, tick: deps.tick });
    return 1;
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

/** Mark a save/load confirmation pending without ever destroying active play (`P6-UI-32`). */
function rop6MarkSaveLoadPending(ov, onDataset) {
  if (ov) ov.pendingSaveLoadConfirm = true;
  onDataset?.('rop6SaveLoad', 'confirm-pending');
  return false;
}

/** Open Form-3 Load confirmation dialog; never fall back to destructive `load:direct` (`PG6-05`, P6-UI-32). */
export function rop6OpenSaveLoadConfirm({ ov, tables, play: _play, onDataset }) {
  if (!ov?.popupMount || !tables) return rop6MarkSaveLoadPending(ov, onDataset);
  try {
    const text = getRoP6Text(tables, getRoP6Cell(tables, 7, ROP6_SAVELOAD_TEXT_ROWS.loadConfirm, 0));
    ov.popup = showRoP6Popup({
      mount: ov.popupMount,
      kind: 'only',
      short: ROP6_SAVELOAD_SHORTS.loadConfirm,
      hideCancel: false,
      origin: { ...ROP6_SAVELOAD_CONFIRM_ORIGIN },
      text,
    });
    ov.popupSaveLoad = true;
    ov.pendingSaveLoadConfirm = false;
    onDataset?.('rop6SaveLoad', 'confirm-open');
    return true;
  } catch { /* expected: fallback when table row unavailable */ }
  return rop6MarkSaveLoadPending(ov, onDataset);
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
  ctx2d.font = roP6FontCss(1);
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

/** [P1-10] Finite typing-font field or null (mock snapshots stay partial). */
function rop6FontNum(font, key) {
  const v = font ? font[key] : null;
  return Number.isFinite(v) ? v : null;
}

/** [P1-10] Page-end leg of `IsPrintTextTypingEnd`: the current page's last
 *  line is fully revealed (`revealed >= lineW` on the page's last line). */
function rop6FontPageDone(font) {
  const lineW = rop6FontNum(font, 'lineW');
  const revealed = rop6FontNum(font, 'revealed');
  const curLine = rop6FontNum(font, 'curLine');
  const pageBase = rop6FontNum(font, 'pageBase');
  const linesPerPage = rop6FontNum(font, 'linesPerPage');
  if (lineW === null || lineW <= 0 || revealed === null || revealed < lineW) return false;
  if (curLine === null || pageBase === null || linesPerPage === null) return false;
  return curLine >= pageBase + linesPerPage;
}

/** [P1-10] Typing-font completion mirror (`EFont::IsPrintTextTypingEnd`):
 *  true = the page/line reveal is done, false = still typing, null = the
 *  snapshot carries no typing information (legacy headless mocks). */
function rop6FontTypingComplete(font) {
  if (!font || typeof font !== 'object') return null;
  const total = rop6FontNum(font, 'total');
  const base = rop6FontNum(font, 'pageBase');
  const perPage = rop6FontNum(font, 'linesPerPage');
  // NextPageTyping owns a release as long as there is another page. On the
  // last draw of this page revealed can still equal lineW for one frame.
  if (total !== null && base !== null && perPage > 0 && total > base + perPage) return false;
  if (font.complete === true || font.budget === 0) return true;
  const curLine = rop6FontNum(font, 'curLine');
  if (total !== null && total > 0 && curLine !== null && curLine >= total) return true;
  if (rop6FontPageDone(font)) return true;
  if (font.complete === false || (Number.isFinite(font.budget) && font.budget > 0) || (total !== null && total > 0)) return false;
  return null;
}

/** [P1-10] Snapshot verdict: true/false when `play.typingState()` knows, else null. */
function rop6TypingCompleteOf(play) {
  let ts = null;
  try { ts = typeof play.typingState === 'function' ? play.typingState() : null; } catch { ts = null; }
  if (!ts || typeof ts !== 'object') return null;
  const fontVerdict = rop6FontTypingComplete(ts.font);
  if (fontVerdict !== null) return fontVerdict;
  if (ts.awaitingReveal === true || ts.typing === true) return false;
  if (ts.awaitingReveal === false || ts.typing === false) return true;
  return null;
}

/** [P1-10] Two-tap dialogue advance: a tap while typing only completes the
 *  reveal (`keyProcPrint` + `stepTypingFrame`) and stays on the line; a tap
 *  once typing is done advances (`advanceText`). Without a typing snapshot
 *  the `keyProcPrint` verdict decides (`held` = reveal only), preserving
 *  single-tap headless advance for mocks that carry no typing state. */
export function rop6TapAdvanceText(play) {
  if (!play) return;
  const complete = rop6TypingCompleteOf(play);
  if (complete === false) {
    if (typeof play.keyProcPrint === 'function') play.keyProcPrint();
    if (typeof play.stepTypingFrame === 'function') play.stepTypingFrame({ pause: false });
    return 'reveal';
  }
  if (complete === null) {
    let verdict = null;
    if (typeof play.keyProcPrint === 'function') {
      try { verdict = play.keyProcPrint(); } catch { verdict = null; /* expected: a refused reveal verdict keeps the advance */ }
    }
    if (typeof play.stepTypingFrame === 'function') play.stepTypingFrame({ pause: false });
    if (verdict?.held) return 'reveal';
  }
  if (typeof play.advanceText === 'function') {
    play.advanceText();
    return 'advance';
  }
}

/** [P1-11] Finger travel for a backlog drag: the host trail is an ARRAY of
 *  pointer points, so `dy` is last.y - first.y (finger-up is negative and
 *  scrolls toward newer lines); a bare `{dy}` object is accepted as-is. */
function rop6BacklogTrailDy(trail) {
  if (!trail) return 0;
  if (Array.isArray(trail)) {
    if (trail.length < 2) return 0;
    const y0 = trail[0]?.y;
    const y1 = trail[trail.length - 1]?.y;
    return Number.isFinite(y0) && Number.isFinite(y1) ? y1 - y0 : 0;
  }
  if (Number.isFinite(trail.dy)) return trail.dy;
  const y0 = trail.from?.y ?? trail[0]?.y;
  const y1 = trail.to?.y ?? trail[trail.length - 1]?.y;
  return Number.isFinite(y0) && Number.isFinite(y1) ? y1 - y0 : 0;
}

/** Handle backlog pointer-up drag/flick (`Backlog.dragBy`) and voice/close tap (`PG6-17`). */
export function rop6HandleBacklogPointerUp({ play, ov, dp, trail, onVoice, onCloseSound, onDataset }) {
  if (!ov || !ov.screen) return false;
  const trailDy = rop6BacklogTrailDy(trail);
  if (Math.abs(trailDy) > 12 && typeof ov.screen.dragBy === 'function') {
    const d = ov.screen.dragBy(-(trailDy / 60));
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

/** Cached form art or null when the host cannot fetch/parse it (mock-safe). */
function rop6FormArtSafe(host, formIdx) {
  try {
    if (!host || typeof host.fetchForm !== 'function' || typeof host.infoBytes !== 'function') return null;
    return rop6CachedFormArt(host.fetchForm(formIdx), host.infoBytes());
  } catch { return null; /* expected: a cold/unreadable form simply yields no anchored art */ }
}

/** Paint Form-16 Mono dim/backdrop and `_sgSkipBut` sprite before Mono text (`PG6-17`). */
export function paintRop6MonoBackdrop(host, mo, tick) {
  if (!host || !host.ctx2d || !host.canvas || !mo || mo.win === -1) return 0;
  const f16 = rop6FormArtSafe(host, 15);
  const ops = monoOps(mo, { x: 0, y: 0, w: DESIGN_W, h: DESIGN_H });
  const { ctx2d, canvas } = host;
  const sx = canvas.width / DESIGN_W;
  const sy = canvas.height / DESIGN_H;
  const skipEl = f16?.byName.get('_sgSkipBut');
  let skipSlots = f16?.slotsByName.get('_sgSkipBut');
  let skipRect = skipSlots && skipEl?.rect ? skipEl.rect : null;
  if (!skipRect) {
    // [P1-21] Form 16 may still be cold while Form 7 (EventCommon) already
    // carries the identical `_sgSkipBut` cell — borrow its anchor/slots.
    const f7 = rop6FormArtSafe(host, 6);
    const f7Rect = f7?.byName.get('_sgSkipBut')?.rect;
    const f7Slots = f7?.slotsByName.get('_sgSkipBut');
    if (f7Slots && f7Rect) { skipSlots = f7Slots; skipRect = f7Rect; }
  }
  ctx2d.save();
  try {
    ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
    ctx2d.fillStyle = 'rgba(0,0,0,0.68)';
    ctx2d.fillRect(0, 0, DESIGN_W, DESIGN_H);
    if (skipRect) {
      host.blitSteady(skipSlots, 1, skipRect, tick);
      // [P6-UI-24] The shipped skip plate bakes near-black ink; lay an opaque
      // dark backing over the label band so the crisp light run stays legible.
      ctx2d.fillStyle = 'rgba(9,12,17,0.92)';
      ctx2d.fillRect(skipRect.x + 4, skipRect.y + 7, Math.max(1, skipRect.w - 8), Math.max(1, skipRect.h - 14));
    }
  } finally {
    ctx2d.restore();
  }
  if (skipRect) {
    const run = rop6TalkSkipLabelOps({ _sgSkipBut: skipRect })[0];
    if (run) {
      const fill = 0xffeef4f8;
      if (typeof host.drawText === 'function') {
        ctx2d.save();
        ctx2d.setTransform(1, 0, 0, 1, 0, 0);
        try {
          host.drawText({ text: run.str, slot: 1, x: run.x, y: run.y, w: run.maxW, align: 0x12, fill });
        } finally {
          ctx2d.restore();
        }
      } else if (typeof host.fallbackText === 'function') {
        host.fallbackText(run.str, run.x, run.y, 22, '#eef4f8', 'center');
      }
    }
  }
  return ops.length;
}

/** One `건너뛰기` label run: device text under the identity transform. */
function paintSkipLabelRun(host, ctx2d, run) {
  const useFont = typeof host.drawText === 'function'
    && (typeof host.fontReady !== 'function' || host.fontReady());
  if (useFont) {
    ctx2d.save();
    ctx2d.setTransform(1, 0, 0, 1, 0, 0);
    try {
      host.drawText({ text: run.str, slot: 1, x: run.x, y: run.y, w: run.maxW, align: 0x12, fill: 0xffeef4f8 });
    } finally {
      ctx2d.restore();
    }
    return 1;
  }
  if (typeof host.fallbackText === 'function') {
    host.fallbackText(run.str, run.x, run.y, 22, '#eef4f8', 'center');
    return 1;
  }
  return 0;
}

/** [P1-21] Paint Form 40's `_sgSkipBut` (`18:0`) plus its `건너뛰기` label. */
export function paintRop6SkipUiOverlay(host, tick) {
  if (!host || !host.ctx2d || !host.canvas) return 0;
  const f40 = rop6FormArtSafe(host, 39);
  let slots = f40?.slotsByName.get('_sgSkipBut') ?? null;
  let rect = f40?.byName.get('_sgSkipBut')?.rect ?? null;
  if (!slots || !rect) {
    slots = null;
    rect = { x: 1190, y: 729, w: 116, h: 49 };
  }
  const { ctx2d, canvas } = host;
  const sx = canvas.width / DESIGN_W;
  const sy = canvas.height / DESIGN_H;
  let spritePainted = 0;
  ctx2d.save();
  try {
    ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
    if (slots && typeof host.blitSteady === 'function') {
      const st = host.blitSteady(slots, 1, rect, tick);
      spritePainted = (st === 'ready' || st === true) ? 1 : 0;
    } else {
      spritePainted = rop6BlitSpriteData(host, { set: 18, data: 0, x: rect.x, y: rect.y, tick }) > 0 ? 1 : 0;
    }
    ctx2d.fillStyle = 'rgba(9,12,17,0.92)';
    ctx2d.fillRect(rect.x + 4, rect.y + 7, Math.max(1, rect.w - 8), Math.max(1, rect.h - 14));
  } finally {
    ctx2d.restore();
  }
  const run = rop6TalkSkipLabelOps({ _sgSkipBut: rect })[0];
  const labelPainted = run ? paintSkipLabelRun(host, ctx2d, run) : 0;
  return (spritePainted || labelPainted) ? 1 : 0;
}

/** Form-36 corner touch tags (`m_sgTouchTag0..3`, `@0x154338-6a` shows/hides per step). */
export const ROP6_TUTORIAL_TAGS = Object.freeze([
  'm_sgTouchTag0',
  'm_sgTouchTag1',
  'm_sgTouchTag2',
  'm_sgTouchTag3',
]);

/** [P0-07] Active SET_08 step index (an invalid step falls back to page 0). */
function rop6TutorialStepIndex(tut) {
  return Number.isInteger(tut?.step) && tut.step >= 0 ? tut.step : 0;
}

/** Resolve which corner tags are visible (`@0x154338-6a`): an explicit mask
 *  wins; otherwise the active step's SET_08 corner tag shows alone, and a
 *  step-less snapshot keeps the legacy all-four fallback. */
export function rop6TutorialVisibleTags(tut) {
  const spec = tut?.tags ?? tut?.visibleTags;
  const hidden = new Set(Array.isArray(tut?.hiddenTags) ? tut.hiddenTags : []);
  const mask = Number.isInteger(tut?.tagMask) ? tut.tagMask : null;
  const hasExplicit = spec != null || hidden.size > 0 || mask !== null;
  if (!hasExplicit && Array.isArray(tut?.steps)) {
    const tagIdx = tut.steps[rop6TutorialStepIndex(tut) * 2 + 1];
    if (Number.isInteger(tagIdx) && tagIdx >= 0 && tagIdx <= 3) return [ROP6_TUTORIAL_TAGS[tagIdx]];
  }
  return ROP6_TUTORIAL_TAGS.filter((name, i) => {
    if (hidden.has(name)) return false;
    if (mask !== null && ((mask >> i) & 1) === 0) return false;
    if (Array.isArray(spec)) return spec[i] !== false;
    if (spec && typeof spec === 'object') return spec[name] !== false;
    return true;
  });
}

/** Select the live SET_08 step pair from the tutorial row
 *  (`Tutorial::__ChangeStepToNext`): the second word is the corner-tag idx,
 *  never sprite data — every tutorial set holds only cuts 0/1/2, so the
 *  steady cut is always data 1. */
function rop6TutorialStepArt(tut) {
  if (!Array.isArray(tut?.steps) || !tut.steps.length) return null;
  const step = rop6TutorialStepIndex(tut);
  const set = tut.steps[step * 2] ?? tut.steps[0];
  if (!Number.isInteger(set) || set < 0) return null;
  return { set, data: 1 };
}

/** True when the Form-6 mission banner may paint; an open Pause menu suppresses it (`P6-UI-32`). */
export function rop6BannerOverlayAllowed({ menuOpen = false, banner = null } = {}) {
  if (menuOpen) return false;
  return Boolean(banner && banner.banner && banner.banner.state !== -1);
}

/** Form-6/15 overlay painter with the Pause-menu guard and optional exit tick (`P6-UI-32`). */
export function rop6PaintTalkExtraOverlayGuarded(host, { menuOpen = false, formIdx, ops, tick, exitTick, extraSprites = [] } = {}) {
  if (menuOpen && formIdx === 5) return [];
  return rop6PaintTalkExtraOverlayNative(host, { formIdx, ops, tick, exitTick, extraSprites });
}

/** Warm sprite 478 image 0 for framed tutorial tag paints. */
function rop6WarmTutorialTagSprite(host) {
  const rec = host?.ensureSprite?.(478);
  if (rec?.st === 'ready' && Number.isInteger(rec.parsed?.header?.imageSetNo)) {
    host.ensureImage?.(rec.parsed.header.imageSetNo, 0);
  }
}

/** Paint visible Form-36 corner tags through steady legacy slots or resolved frame cuts. */
function rop6PaintTutorialTags(host, f36, tut, tick, frame) {
  if (!host || !f36 || frame?.tagData < 0) return 0;
  let drawn = 0;
  for (const name of rop6TutorialVisibleTags(tut)) {
    const slots = f36.slotsByName?.get(name);
    const rect = f36.byName?.get(name)?.rect;
    if (!slots || !rect) continue;
    if (!frame) {
      if (typeof host.blitSteady === 'function') {
        host.blitSteady(slots, 1, rect, tick);
        drawn += 1;
      }
      continue;
    }
    const slot = Array.isArray(slots)
      ? slots.find((s) => s && s.set !== 0xffff && s.data === frame.tagData)
      : null;
    if (slot && typeof host.ensureSprite === 'function') {
      drawn += rop6BlitSpriteData(host, {
        set: slot.set,
        data: frame.tagData,
        cutIdx: frame.tagCut,
        x: rect.x,
        y: rect.y,
      });
    }
  }
  return drawn;
}

/** Paint active Form-36 Tutorial / TimerTutorial / Talent tutorial overlay (`PG6-31`) with an optional resolved frame driving body and tag cuts exactly. */
export function paintRop6TutorialOverlay(host, tut, tick, frame = null) {
  if (!host || !host.ctx2d || !host.canvas || !tut || !tut.shown) return 0;
  if (frame?.done) return 0;
  if (frame) rop6WarmTutorialTagSprite(host);
  const f36 = rop6CachedFormArt(host.fetchForm(35), host.infoBytes());
  const { ctx2d, canvas } = host;
  const sx = canvas.width / DESIGN_W;
  const sy = canvas.height / DESIGN_H;
  const area = f36?.byName.get('m_pnlTutorialSprArea')?.rect || { x: 0, y: 0, w: DESIGN_W, h: DESIGN_H };
  let drawn = 0;
  ctx2d.save();
  try {
    ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
    const art = rop6TutorialStepArt(tut);
    const bodyDrawn = art ? rop6BlitSpriteData(host, {
      set: art.set,
      data: frame?.data ?? art.data,
      cutIdx: frame?.cut,
      x: area.x,
      y: area.y,
      w: area.w,
      h: area.h,
      centered: true,
      tick,
    }) : 0;
    drawn += bodyDrawn;
    if (!frame || (frame.tagData >= 0 && bodyDrawn > 0)) {
      drawn += rop6PaintTutorialTags(host, f36, tut, tick, frame);
    }
  } finally {
    ctx2d.restore();
  }
  return drawn;
}

/** Advance/dismiss any active Tutorial (`op 240`, Timer, or Talent `15/16`)
 *  on player tap (`PG6-31`): a multi-page tutorial advances one page per tap
 *  and closes on its last page when the host offers `advanceTutorial`. */
export function rop6DismissTutorialTap(play) {
  if (!play || typeof play.tutorialState !== 'function') return null;
  const tut = play.tutorialState();
  if (!tut || !tut.shown) return null;
  if (typeof play.advanceTutorial === 'function') return play.advanceTutorial();
  if (typeof play.dismissTutorial === 'function') return play.dismissTutorial();
  if (tut.source === 'timer' && typeof play.completeTimerTutorial === 'function') return play.completeTimerTutorial();
  return null;
}

/** Handle popup close intent across Save/Load confirmation, Options modal, and PrintPopup (`PG6-05`). */
export function rop6HandleOverlayPopupClose({ close, play, ov, applyOptionIntent, onSaveLoadLoaded, onShopPopupAnswer, voiceAsk, onVoiceAskAnswer }) {
  if (!close) return false;
  if (ov?.popupShop) {
    ov.popupShop = false;
    onShopPopupAnswer?.(close.confirm === true);
    return true;
  }
  if (ov?.popupNotice) {
    ov.popupNotice = false;
    return true;
  }
  if (ov?.popupSaveResult) {
    ov.popupSaveResult = false;
    return true;
  }
  if (voiceAsk) {
    onVoiceAskAnswer?.(close.confirm === true);
    return true;
  }
  if (!play) return false;
  if (ov?.popupSaveLoad) {
    ov.popupSaveLoad = false;
    if (close.confirm === true) {
      const ld = typeof play.loadManual === 'function' ? play.loadManual({ confirm: true }) : null;
      onSaveLoadLoaded?.(Boolean(ld && ld.loaded), ld ?? null);
    } else {
      onSaveLoadLoaded?.(false, null);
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

export function rop6TriggerTheaterExport(item, { doc = typeof document !== 'undefined' ? document : null, urlApi = typeof URL !== 'undefined' ? URL : null } = {}) {
  if (!item || typeof item.payload !== 'string' || !doc || typeof doc.createElement !== 'function') return false;
  if (!urlApi || typeof urlApi.createObjectURL !== 'function' || typeof Blob !== 'function') return false;
  const blob = new Blob([item.payload], { type: 'application/json;charset=utf-8' });
  const href = urlApi.createObjectURL(blob);
  const a = doc.createElement('a');
  a.href = href;
  a.download = String(item.name || 'story.theater');
  a.style.display = 'none';
  doc.body?.appendChild?.(a);
  a.click();
  a.remove?.();
  if (typeof urlApi.revokeObjectURL === 'function') {
    setTimeout(() => { try { urlApi.revokeObjectURL(href); } catch { /* expected: url may already be revoked */ } }, 1000);
  }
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

