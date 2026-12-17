/** RoP5 native GameMenu (Form 4, `1_3.bin`) and SystemMenu (Form 13,
 *  `1_12.bin`) art painters.
 *
 * Hydration banks name every rest sprite the native `OnConstruct` pages
 * paint (including the SET_263 cancel face and the SET_10 goal/location
 * panels the earlier bank missed, which left bare wireframe stand-ins).
 * Painters swap the pressed variant for `frame.pressedPanel`, run
 * `frame.spriteOps` through `paintRoP5Scene`, then draw the native
 * `OnDraw` texts. No fake header bar and no wireframe button plates:
 * the native sprites are the faces. Missing assets silent-skip through
 * `paintRoP5Scene`, never throw.
 *
 * @module render/rop5/gamemenu-paint
 */
import { describeRoP5NextCut, freshRoP5Anim } from '../core/sprite-anim.js';
import { paintRoP5Scene } from './scene.js';
import {
  ROP5_FONT_SLOTS,
  measureRop5Text,
  paintRop5TextBlock,
} from './typography.js';

function spriteEntry(set, data, role, panel) {
  return Object.freeze(panel ? { set, data, role, panel } : { set, data, role });
}

function hydration(panels, sprites, hideSets) {
  return Object.freeze({
    panels: Object.freeze([...panels]),
    sprites: Object.freeze(sprites),
    hideSets: Object.freeze([...hideSets]),
  });
}

/** Native Form 4 (`1_3.bin`) rest art in native paint order
 *  (`ingame_menus_popups`): `4:0`, button labels `4:19/22/25/28` BEFORE
 *  button circles `4:3/7/11/15`, then `263:0` + unread badge, then the
 *  SET_10 goal/location panels. */
export const ROP5_FORM4_HYDRATION = hydration(
  ['GameMenuBG', 'MainGoalText', 'SubGoalText', 'LocationText', 'CancelBut', 'SaveBut', 'StoryBut', 'CollBut', 'SystemBut'],
  [
    spriteEntry(4, 0, 'form-background'),
    spriteEntry(4, 19, 'form-card-label', 'SaveBut'),
    spriteEntry(4, 22, 'form-card-label', 'StoryBut'),
    spriteEntry(4, 25, 'form-card-label', 'CollBut'),
    spriteEntry(4, 28, 'form-card-label', 'SystemBut'),
    spriteEntry(4, 3, 'form-card', 'SaveBut'),
    spriteEntry(4, 7, 'form-card', 'StoryBut'),
    spriteEntry(4, 11, 'form-card', 'CollBut'),
    spriteEntry(4, 15, 'form-card', 'SystemBut'),
    spriteEntry(263, 0, 'form-cancel', 'CancelBut'),
    spriteEntry(30, 0, 'form-unread', 'CollBut'),
    spriteEntry(30, 1, 'form-unread', 'CollBut'),
    spriteEntry(30, 2, 'form-unread', 'CollBut'),
    spriteEntry(10, 0, 'form-panel', 'MainGoalText'),
    spriteEntry(10, 3, 'form-banner'),
    spriteEntry(10, 12, 'form-panel', 'LocationText'),
    spriteEntry(10, 9, 'form-banner'),
  ],
  [30],
);

/** Native Form 13 (`1_12.bin`) rest art: SET_21/17 chrome, SET_18 rows, SET_263 cancel. */
export const ROP5_FORM13_HYDRATION = hydration(
  ['OptionBtn', 'HelpBtn', 'MainMenuBtn', 'CancelBtn'],
  [
    spriteEntry(21, 23, 'form-background'),
    spriteEntry(17, 23, 'form-banner'),
    spriteEntry(21, 0, 'form-banner'),
    spriteEntry(21, 3, 'form-banner'),
    spriteEntry(18, 0, 'form-banner'),
    spriteEntry(18, 3, 'form-banner'),
    spriteEntry(18, 16, 'form-card', 'OptionBtn'),
    spriteEntry(18, 20, 'form-card-label', 'OptionBtn'),
    spriteEntry(18, 23, 'form-card-label', 'OptionBtn'),
    spriteEntry(18, 26, 'form-card', 'HelpBtn'),
    spriteEntry(18, 30, 'form-card-label', 'HelpBtn'),
    spriteEntry(18, 33, 'form-card-label', 'HelpBtn'),
    spriteEntry(18, 36, 'form-card', 'MainMenuBtn'),
    spriteEntry(18, 40, 'form-card-label', 'MainMenuBtn'),
    spriteEntry(18, 43, 'form-card-label', 'MainMenuBtn'),
    spriteEntry(263, 0, 'form-cancel', 'CancelBtn'),
  ],
  [],
);

/** Sprite sets static preloading must warm for the GameMenu page. */
export const ROP5_GAMEMENU_REQUIRED_SETS = Object.freeze([4, 10, 263, 30]);

/** Sprite sets static preloading must warm for the SystemMenu page. */
export const ROP5_SYSTEMMENU_REQUIRED_SETS = Object.freeze([17, 18, 21, 263]);

/** `1_3.bin` anchored text rects (960x640 design space): regs 49/50/57.
 *  SubGoalText is the first per-line rect; each following line sits
 *  `SUBGOAL_LINE_STEP` below the previous (`128 + idx * 25`, 24 high). */
const DESIGN_RECTS = Object.freeze({
  MainGoalText: Object.freeze({ x: 34, y: 73, w: 446, h: 28 }),
  SubGoalText: Object.freeze({ x: 72, y: 128, w: 408, h: 24 }),
  LocationText: Object.freeze({ x: 34, y: 583, w: 886, h: 28 }),
  CollBut: Object.freeze({ x: 652, y: 162, w: 189, h: 118 }),
});
const SUBGOAL_LINE_STEP = 25;

/** Author widths of the `SET_30` unread oval variants (`1` / `0` / `2`). */
const UNREAD_BADGE_WIDTH = Object.freeze({ 1: 35, 0: 46, 2: 57 });
const UNREAD_BADGE_HEIGHT = 34;

/** Pressed-variant swaps keyed by the wired panel name (`GAMEMENU_WIRING`). */
const GAMEMENU_PRESS = Object.freeze([
  Object.freeze({ panel: 'SaveBut', set: 4, rest: 3, pressed: 5 }),
  Object.freeze({ panel: 'StoryBut', set: 4, rest: 7, pressed: 9 }),
  Object.freeze({ panel: 'CollBut', set: 4, rest: 11, pressed: 13 }),
  Object.freeze({ panel: 'SystemBut', set: 4, rest: 15, pressed: 17 }),
  Object.freeze({ panel: 'CancelBut', set: 263, rest: 0, pressed: 2 }),
]);

/** Pressed-variant swaps keyed by the wired panel name (`SYSTEMMENU_WIRING`). */
const SYSTEMMENU_PRESS = Object.freeze([
  Object.freeze({ panel: 'OptionBtn', set: 18, rest: 16, pressed: 18 }),
  Object.freeze({ panel: 'HelpBtn', set: 18, rest: 26, pressed: 28 }),
  Object.freeze({ panel: 'MainMenuBtn', set: 18, rest: 36, pressed: 38 }),
  Object.freeze({ panel: 'CancelBtn', set: 263, rest: 0, pressed: 2 }),
]);

function positiveSize(value, fallback) {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/** Live-surface size + design scale factors for one paint call. */
function viewSize(frame, plan) {
  const viewW = positiveSize(plan?.viewW ?? plan?.width ?? plan?.surface?.width ?? frame?.viewW, 960);
  const viewH = positiveSize(plan?.viewH ?? plan?.height ?? plan?.surface?.height ?? frame?.viewH, 640);
  return { viewW, viewH, sx: viewW / 960, sy: viewH / 640, scale: Math.min(viewW / 960, viewH / 640) };
}

function rectLike(value) {
  if (!value || typeof value !== 'object') return null;
  const x = value.x;
  const y = value.y;
  const w = value.w ?? value.width;
  const h = value.h ?? value.height;
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return null;
  return { x, y, w, h };
}

function rectFromPanelRects(panelRects, name) {
  if (Array.isArray(panelRects)) {
    const hit = panelRects.find((entry) => entry?.panel === name || entry?.name === name);
    return rectLike(hit?.rect) ?? rectLike(hit);
  }
  if (!panelRects || typeof panelRects !== 'object') return null;
  const alias = `${name.charAt(0).toLowerCase()}${name.slice(1)}`;
  const hit = panelRects[name] ?? panelRects[alias] ?? null;
  return rectLike(hit?.rect) ?? rectLike(hit);
}

/** Design rect scaled to the live surface. */
function scaledDesignRect(name, view) {
  const design = DESIGN_RECTS[name];
  return {
    x: Math.round(design.x * view.sx),
    y: Math.round(design.y * view.sy),
    w: Math.max(1, Math.round(design.w * view.sx)),
    h: Math.max(1, Math.round(design.h * view.sy)),
  };
}

/** Anchored live rect when supplied on the frame, else the design rect scaled. */
function panelRectFor(frame, name, view) {
  const provided = rectFromPanelRects(frame?.panelRects, name);
  return provided ?? scaledDesignRect(name, view);
}

function textOf(value) {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') return textOf(value.text ?? value.label ?? value.title ?? value.name);
  return '';
}

function subGoalOf(entry) {
  if (typeof entry === 'string') return { text: entry, cleared: false };
  if (!entry || typeof entry !== 'object') return { text: '', cleared: false };
  const cleared = entry.cleared ?? entry.done ?? entry.completed ?? entry.clear ?? false;
  return { text: textOf(entry), cleared: cleared === true };
}

/** Shrink a native slot font to fit a narrow panel without `maxW` squashing. */
function fitSlot0Font(ctx2d, text, base, maxW) {
  const measured = measureRop5Text(ctx2d, text, base);
  if (!(measured > 0) || !(maxW > 0) || measured <= maxW) return base;
  const ratio = Math.max(0.25, maxW / measured);
  return {
    ...base,
    size: Math.max(8, Math.floor(base.size * ratio)),
    height: Math.max(8, Math.round(base.height * ratio)),
    baselineOffset: Math.max(1, Math.round(base.baselineOffset * ratio)),
    letterSpace: base.letterSpace > 0 ? Math.max(0, Math.floor(base.letterSpace * ratio)) : base.letterSpace,
  };
}

/** Swap the rest sprite of the pressed panel to its pressed variant.
 *  The pressed data is a different animation, so a cut carried for the
 *  rest data (explicit or tick-computed) is reset with the data swap. */
function swapPressedOps(ops, pressedPanel, pressMap) {
  const entry = pressMap.find((candidate) => candidate.panel === pressedPanel);
  if (!entry) return ops;
  return ops.map((op) => {
    const sprite = op?.sprite;
    if (sprite?.setNo === entry.set && sprite?.dataIdx === entry.rest) {
      return { ...op, cutIdx: 0, sprite: { ...sprite, dataIdx: entry.pressed, cutIdx: 0 } };
    }
    return op;
  });
}

function paintOps(ctx2d, ops, view, assets) {
  if (!assets || typeof assets.spriteSet !== 'function' || !ops?.length) return 0;
  return paintRoP5Scene(ctx2d, { ops, viewW: view.viewW, viewH: view.viewH }, assets);
}

/** Native SubGoalText lines: slot1, one 24-high row per goal at
 *  `y = 128 + idx * 25` (design space), cleared goals dimmed. */
function paintSubGoals(ctx2d, frame, view) {
  const meta = frame?.gameMenuMeta ?? {};
  const goals = (Array.isArray(meta.subGoals) ? meta.subGoals : [])
    .slice(0, 4)
    .map(subGoalOf)
    .filter((goal) => goal.text.length > 0);
  const step = Math.round(SUBGOAL_LINE_STEP * view.sy);
  const lineH = Math.max(1, Math.round(DESIGN_RECTS.SubGoalText.h * view.sy));
  // A supplied block-clip rect (the whole 238-high SubGoalText panel)
  // is not a per-line rect: fall back to the design first-line rect so
  // line centres land on 140/165/190, not on the block top.
  const provided = rectFromPanelRects(frame?.panelRects, 'SubGoalText');
  const base = provided && provided.h <= lineH + 2 ? provided : scaledDesignRect('SubGoalText', view);
  let painted = 0;
  for (let idx = 0; idx < goals.length; idx += 1) {
    const lines = paintRop5TextBlock(ctx2d, {
      text: goals[idx].text,
      font: ROP5_FONT_SLOTS.slot1,
      x: base.x,
      y: base.y + idx * step,
      w: base.w,
      h: lineH,
      align: 'left',
      valign: 'middle',
      fill: goals[idx].cleared ? '#8c96a0' : '#ffffff',
      outline: '#000000',
      strokeWidth: 2,
      wrap: true,
      clip: true,
      maxLines: 1,
    });
    if (lines > 0) painted += 1;
  }
  return painted;
}

/** Native `GameUtil_UIHandler_UpdateCount @0x18b944`: 1..9 -> 1, 10..99 -> 0, >=100 -> 2. */
function unreadBadgeDataIdx(count) {
  if (count >= 100) return 2;
  if (count >= 10) return 0;
  return 1;
}

/** Native Form 4 (`1_3.bin`) SET_30 badge anchors by variant (0=2-digit, 1=1-digit, 2=3-digit). */
const FORM4_UNREAD_X = Object.freeze({ 0: 796, 1: 801, 2: 790 });
const FORM4_UNREAD_Y = 153;
/** `IMG 32:1` is the 10-digit bitmap strip (11x16 per digit), not a label. */
const BADGE_DIGIT_IMAGE = Object.freeze({ setNo: 32, imgNo: 1, w: 110, h: 16 });
const BADGE_DIGIT_W = 11;
const BADGE_DIGIT_H = 16;
/** Native `FillFullAlphaRect(0x35,0x3c,0x23,80)` scrim behind Form 4:
 *  alpha byte 204 on a 0..255 scale (`204 / 255 = 0.8`). */
const GAMEMENU_SCRIM_COLOR = '#353c23';
const GAMEMENU_SCRIM_ALPHA = 204 / 255;

function unreadBadgeOp(count) {
  if (!(Number.isFinite(count) && count > 0)) return null;
  const dataIdx = unreadBadgeDataIdx(count);
  return {
    kind: 'sprite',
    stage: 'uiForm',
    role: 'unread-badge',
    x: FORM4_UNREAD_X[dataIdx],
    y: FORM4_UNREAD_Y,
    sprite: { setNo: 30, dataIdx, cutIdx: 0 },
  };
}

function applyUnreadBadgeVariant(ops, count) {
  if (!Array.isArray(ops)) return ops;
  const out = [];
  for (const op of ops) {
    if (op?.sprite?.setNo !== 30) out.push(op);
  }
  const badge = unreadBadgeOp(count);
  if (badge) out.push(badge);
  return out;
}

function unreadBadgeOpOf(ops) {
  return (Array.isArray(ops) ? ops : []).find((op) => op?.sprite?.setNo === 30
    && Number.isFinite(op.x) && Number.isFinite(op.y)) ?? null;
}

function badgeDigitEntry(assets) {
  if (typeof assets?.imageAt !== 'function') return null;
  try {
    const entry = assets.imageAt(BADGE_DIGIT_IMAGE.setNo, BADGE_DIGIT_IMAGE.imgNo);
    if (!entry) return null;
    const drawable = entry.drawable ?? entry;
    if (!drawable) return null;
    return { drawable };
  } catch {
    /* expected: an unmounted digit strip falls back to slot1 text */
    return null;
  }
}

/** Crop each 11x16 digit from `IMG 32:1`, centred inside the SET_30 badge. */
function drawBadgeDigits(ctx2d, drawable, box, count, view) {
  const text = String(count);
  const dw = Math.max(1, Math.round(BADGE_DIGIT_W * view.scale));
  const dh = Math.max(1, Math.round(BADGE_DIGIT_H * view.scale));
  const startX = Math.round(box.x + (box.w - dw * text.length) / 2);
  const startY = Math.round(box.y + (box.h - dh) / 2);
  const canSave = typeof ctx2d.save === 'function' && typeof ctx2d.restore === 'function';
  if (canSave) ctx2d.save();
  let painted = 0;
  try {
    for (let i = 0; i < text.length; i += 1) {
      const digit = Number(text[i]);
      if (!Number.isInteger(digit)) continue;
      ctx2d.drawImage(
        drawable, digit * BADGE_DIGIT_W, 0, BADGE_DIGIT_W, BADGE_DIGIT_H,
        startX + i * dw, startY, dw, dh,
      );
      painted += 1;
    }
  } catch {
    /* expected: a non-blit drawable is skipped without breaking the frame */
  } finally {
    if (canSave) ctx2d.restore();
  }
  return painted;
}

function paintUnreadBadgeText(ctx2d, box, count) {
  const lines = paintRop5TextBlock(ctx2d, {
    text: String(count),
    font: ROP5_FONT_SLOTS.slot1,
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    align: 'center',
    valign: 'middle',
    fill: '#ffffff',
    outline: '#000000',
    strokeWidth: 2,
    clip: true,
  });
  return lines > 0 ? 1 : 0;
}

function unreadBadgeBox(frame, ops, view, dataIdx) {
  const width = (UNREAD_BADGE_WIDTH[dataIdx] ?? 46) * view.scale;
  const height = UNREAD_BADGE_HEIGHT * view.scale;
  const badgeOp = unreadBadgeOpOf(ops);
  if (badgeOp) return { x: badgeOp.x, y: badgeOp.y, w: width, h: height };
  const button = (frame?.buttons ?? []).find((entry) => entry?.panel === 'CollBut');
  const rect = rectLike(button?.rect) ?? rectLike(button?.paintRect) ?? panelRectFor(frame, 'CollBut', view);
  return {
    x: rect.x + rect.w * 0.84 - width / 2,
    y: rect.y + rect.h * 0.16 - height / 2,
    w: width,
    h: height,
  };
}

/**
 * Unread count inside the SET_30 badge: bitmap digits cropped from
 * `IMG 32:1` via `DrawImageNumber(set=32, baseImg=1)`
 * (`@0x18b944`), falling back to slot1 text only when no live
 * digit strip is mounted (headless mock assets).
 */
function paintUnreadBadge(ctx2d, frame, ops, view, assets) {
  const raw = Number(frame?.unreadCount ?? 0);
  const count = Number.isFinite(raw) ? Math.max(0, Math.trunc(raw)) : 0;
  if (count <= 0) return 0;
  const dataIdx = unreadBadgeDataIdx(count);
  const box = unreadBadgeBox(frame, ops, view, dataIdx);
  const entry = badgeDigitEntry(assets);
  if (entry && typeof ctx2d?.drawImage === 'function') {
    const painted = drawBadgeDigits(ctx2d, entry.drawable, box, count, view);
    if (painted > 0) return painted;
  }
  return paintUnreadBadgeText(ctx2d, box, count);
}

/** Native full-screen `#353c23` scrim behind the Form 4 sprites. */
export function paintGameMenuScrim(ctx2d, view, frame) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  const raw = frame?.scrimAlpha ?? GAMEMENU_SCRIM_ALPHA;
  const alpha = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : GAMEMENU_SCRIM_ALPHA;
  const canSave = typeof ctx2d.save === 'function' && typeof ctx2d.restore === 'function';
  if (canSave) ctx2d.save();
  try {
    ctx2d.globalAlpha = alpha;
    ctx2d.fillStyle = GAMEMENU_SCRIM_COLOR;
    ctx2d.fillRect(0, 0, view.viewW, view.viewH);
    return 1;
  } finally {
    if (canSave) ctx2d.restore();
  }
}

function paintSlot0PanelText(ctx2d, text, rect, font, fill, outline) {
  if (!text) return 0;
  const fitted = fitSlot0Font(ctx2d, text, font, rect.w);
  const lines = paintRop5TextBlock(ctx2d, {
    text,
    font: fitted,
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    align: 'left',
    valign: 'middle',
    fill,
    outline,
    strokeWidth: 2,
    clip: true,
  });
  return lines > 0 ? 1 : 0;
}

/** Native MainGoalText (`1_3.bin` reg 49): slot0.small over `10:3`. */
function paintMainGoalText(ctx2d, frame, view) {
  const meta = frame?.gameMenuMeta ?? {};
  const goalIdx = Number(meta.goalIdx);
  if (Number.isFinite(goalIdx) && goalIdx < 0) return 0;
  return paintSlot0PanelText(
    ctx2d,
    textOf(meta.mainGoal),
    panelRectFor(frame, 'MainGoalText', view),
    ROP5_FONT_SLOTS.slot0.small,
    '#ffffff',
    '#1d7fb7',
  );
}

/** Native LocationText (`1_3.bin` reg 57): slot0.small over `10:9`. */
function paintLocationText(ctx2d, frame, view) {
  const meta = frame?.gameMenuMeta ?? {};
  return paintSlot0PanelText(
    ctx2d,
    textOf(meta.location),
    panelRectFor(frame, 'LocationText', view),
    ROP5_FONT_SLOTS.slot0.small,
    '#ffffff',
    '#1d7fb7',
  );
}

/** Native Form 4 sprite Z-order (`ingame_menus_popups` N000..): `4:0`,
 *  labels before circles, `263` + unread badge, then SET_10 panels.
 *  Pressed variants rank with their rest faces. Unknown ops paint last. */
const FORM4_SPRITE_Z = Object.freeze({
  '4:0': 0, '4:1': 0,
  '4:19': 1, '4:22': 2, '4:25': 3, '4:28': 4,
  '4:3': 5, '4:4': 5, '4:5': 5, '4:7': 6, '4:8': 6, '4:9': 6,
  '4:11': 7, '4:12': 7, '4:13': 7, '4:15': 8, '4:16': 8, '4:17': 8,
  '263:0': 9, '263:1': 9, '263:2': 9,
  '30:0': 10, '30:1': 10, '30:2': 10,
  '10:0': 11, '10:1': 11, '10:3': 12, '10:4': 12, '10:12': 13, '10:9': 14,
});

function form4SpriteRank(op) {
  return FORM4_SPRITE_Z[`${op?.sprite?.setNo}:${op?.sprite?.dataIdx}`] ?? 20;
}

function orderForm4Ops(ops) {
  return [...ops].sort((a, b) => form4SpriteRank(a) - form4SpriteRank(b));
}

function form4OpsInRankRange(ops, min, max) {
  return ops.filter((op) => {
    const rank = form4SpriteRank(op);
    return rank >= min && rank <= max;
  });
}

function validCutIdx(value) {
  return Number.isInteger(value) && value >= 0 ? value : null;
}

/**
 * Caller-carried cut: a positive `sprite.cutIdx` wins, else the flat
 * `op.cutIdx` alias (stepped ops often carry `sprite.cutIdx: 0` beside
 * it), else the sprite field. `null` means the caller carried no cut.
 */
function resolvedCutIdx(op) {
  const spriteCut = validCutIdx(op?.sprite?.cutIdx);
  if (spriteCut !== null && spriteCut > 0) return spriteCut;
  const flatCut = validCutIdx(op?.cutIdx);
  return flatCut !== null ? flatCut : spriteCut;
}

/** Caller animation tick (`frame.tick`, else anim/frame tick aliases). */
function frameTickOf(frame) {
  for (const value of [frame?.tick, frame?.animTick, frame?.frameTick]) {
    if (Number.isFinite(value) && value >= 0) return Math.trunc(value);
  }
  return 0;
}

function cutCountOf(data) {
  return Number.isInteger(data?.cutCount) && data.cutCount > 0
    ? Math.min(data.cutCount, data.cuts.length)
    : data.cuts.length;
}

/** Steps into the current cycle for a fresh anim stepped `tick` times. */
function cycleStepsOf(data, tick) {
  const count = cutCountOf(data);
  let cycle = 0;
  for (let index = 0; index < count; index += 1) {
    const duration = data.cuts[index]?.duration;
    cycle += (Number.isFinite(duration) ? Math.max(0, Math.trunc(duration)) : 0) + 1;
  }
  return cycle > 0 ? tick % cycle : tick;
}

/** Mounted sprite data for one `(setNo, dataIdx)`, or null when unmounted. */
function spriteDataOf(assets, setNo, dataIdx) {
  if (typeof assets?.spriteSet !== 'function') return null;
  try {
    const parsed = assets.spriteSet(setNo);
    return parsed?.spriteDatas?.[dataIdx] ?? parsed?.datas?.[dataIdx] ?? null;
  } catch {
    /* expected: an unmounted set keeps the rest cut */
    return null;
  }
}

/**
 * Cut a fresh `NextCut` anim reaches after stepping `tick` times, from
 * the mounted sprite data. A zero tick (or unmounted set) keeps cut 0.
 */
function steppedCutIdx(assets, setNo, dataIdx, tick) {
  if (!(tick > 0)) return 0;
  const data = spriteDataOf(assets, setNo, dataIdx);
  if (!Array.isArray(data?.cuts) || data.cuts.length === 0) return 0;
  const synth = { cuts: data.cuts, cutCount: cutCountOf(data) };
  let state = freshRoP5Anim(dataIdx);
  const steps = cycleStepsOf(data, tick);
  for (let index = 0; index < steps; index += 1) {
    state = describeRoP5NextCut(synth, state).state;
  }
  return validCutIdx(state.cutIdx) ?? 0;
}

/**
 * Native appear-first legs: rest data -> appear data, played from a
 * form stage. Stage-1 legs start at tick 0. Stage-2 legs start only
 * when the Stage-1 trigger sprite wraps (`OnSpriteEnd`):
 * - Form 4 (`cGameInGameMenu::StartUp` @0x14a885): Stage 1 is `4:16`
 *   (`SystemBut` appear, 11 cuts). It wraps on tick 11 and Stage 2
 *   (`10:1`/`10:4`) ticks immediately inside the same ProcessTick, so
 *   Stage-2 step count at tick T is `T - (11 - 1)` — the idle `10:0`/
 *   `10:3` cuts land 10 ticks after Stage 1 with no freeze delay.
 * - Form 13 (`SystemMenu`): Stage 1 is `17:24` (9 cuts, wrapping on
 *   tick 9); Stage 2 (`21:4`, `18:4`, button/label appears) starts on
 *   the following tick, so its step count at tick T is `T - 9`
 *   (at tick 20: `21:4`/`18:4` cut 11, `17:23` idle cut 5).
 */
const FORM_APPEAR_LEGS = Object.freeze({
  '4:0': Object.freeze({ appear: 1 }),
  '4:3': Object.freeze({ appear: 4 }),
  '4:7': Object.freeze({ appear: 8 }),
  '4:11': Object.freeze({ appear: 12 }),
  '4:15': Object.freeze({ appear: 16 }),
  '263:0': Object.freeze({ appear: 1 }),
  '10:0': Object.freeze({ appear: 1, stage2: 'form4' }),
  '10:3': Object.freeze({ appear: 4, stage2: 'form4' }),
  '17:23': Object.freeze({ appear: 24 }),
  '21:0': Object.freeze({ appear: 1, stage2: 'form13' }),
  '21:3': Object.freeze({ appear: 4, stage2: 'form13' }),
  '18:0': Object.freeze({ appear: 1, stage2: 'form13' }),
  '18:3': Object.freeze({ appear: 4, stage2: 'form13' }),
  '18:16': Object.freeze({ appear: 17, stage2: 'form13' }),
  '18:20': Object.freeze({ appear: 21, stage2: 'form13' }),
  '18:23': Object.freeze({ appear: 24, stage2: 'form13' }),
  '18:26': Object.freeze({ appear: 27, stage2: 'form13' }),
  '18:30': Object.freeze({ appear: 31, stage2: 'form13' }),
  '18:33': Object.freeze({ appear: 34, stage2: 'form13' }),
  '18:36': Object.freeze({ appear: 37, stage2: 'form13' }),
  '18:40': Object.freeze({ appear: 41, stage2: 'form13' }),
  '18:43': Object.freeze({ appear: 44, stage2: 'form13' }),
});

/** Appear-phase allowlist at tick 10: background/circle appear sprites + cancel. */
const FORM4_APPEAR_ALLOW = Object.freeze(new Set([
  '4:1', '4:4', '4:8', '4:12', '4:16', '4:5', '4:9', '4:13', '4:17', '263:0', '263:1', '263:2',
]));

/** Total ticks one appear leg plays (`sum(duration + 1)`), or null. */
function appearDurationOf(assets, setNo, appearDataIdx) {
  const data = spriteDataOf(assets, setNo, appearDataIdx);
  if (!Array.isArray(data?.cuts) || data.cuts.length === 0) return null;
  const count = cutCountOf(data);
  let total = 0;
  for (let index = 0; index < count; index += 1) {
    const duration = data.cuts[index]?.duration;
    total += (Number.isFinite(duration) ? Math.max(0, Math.trunc(duration)) : 0) + 1;
  }
  return total;
}

/** Shipped Stage-1 trigger totals when the trigger set is unmounted. */
const FORM4_STAGE1_FALLBACK_TICKS = 11;
const FORM13_STAGE1_FALLBACK_TICKS = 9;

/**
 * Steps a Stage-2 leg has taken at form tick `tick`, from the mounted
 * Stage-1 trigger duration: Form 4 Stage 2 ticks on the trigger's wrap
 * tick (`total - 1` offset); Form 13 Stage 2 starts the tick after the
 * `17:24` wrap (`total` offset). Zero before Stage 2 starts.
 */
function stage2StepsOf(assets, stage, tick) {
  if (stage === 'form4') {
    const total = appearDurationOf(assets, 4, 16) ?? FORM4_STAGE1_FALLBACK_TICKS;
    return Math.max(0, tick - (total - 1));
  }
  const total = appearDurationOf(assets, 17, 24) ?? FORM13_STAGE1_FALLBACK_TICKS;
  return Math.max(0, tick - total);
}

/**
 * Sprite a frame tick actually paints: during its stage's appear leg
 * the appear data at the stage-stepped cut; afterwards the rest data
 * stepped only by the post-appear idle steps of that stage. Stage-1
 * legs step from tick 0; Stage-2 legs step only once Stage 1 has
 * wrapped (see `stage2StepsOf`). At tick 45 this lands `4:0` -> 32,
 * `263:0` -> 18, `10:0` -> 7 and `10:3` -> 8 from the mounted cut
 * durations; at tick 20 Form 13 lands `17:23` -> 5 with `21:4`/`18:4`
 * at cut 11.
 */
function tickPaintedSprite(assets, setNo, dataIdx, tick) {
  if (!(tick > 0)) return { dataIdx, cutIdx: 0 };
  const leg = FORM_APPEAR_LEGS[`${setNo}:${dataIdx}`] ?? null;
  if (!leg) return { dataIdx, cutIdx: steppedCutIdx(assets, setNo, dataIdx, tick) };
  const appearTicks = appearDurationOf(assets, setNo, leg.appear);
  if (appearTicks === null) return { dataIdx, cutIdx: steppedCutIdx(assets, setNo, dataIdx, tick) };
  const legTick = leg.stage2 ? stage2StepsOf(assets, leg.stage2, tick) : tick;
  if (legTick < appearTicks) {
    return { dataIdx: leg.appear, cutIdx: steppedCutIdx(assets, setNo, leg.appear, legTick) };
  }
  const idleTicks = Math.max(0, legTick - appearTicks);
  return { dataIdx, cutIdx: steppedCutIdx(assets, setNo, dataIdx, idleTicks) };
}

/**
 * Drop appear-data leaves shadowed by their rest leaf at the same anchor.
 * Live tree collects carry e.g. both `4:0` and its appear `4:1` at one
 * anchor; the tick transform below recreates the appear data from the
 * rest op, so keeping the shadow leaf would double-paint the background.
 */
function dropShadowedAppearOps(ops) {
  const restKeys = new Set();
  for (const op of ops) {
    const sprite = op?.sprite;
    if (!sprite || !FORM_APPEAR_LEGS[`${sprite.setNo}:${sprite.dataIdx}`]) continue;
    restKeys.add(`${sprite.setNo}:${sprite.dataIdx}@${Math.round(op.x ?? 0)},${Math.round(op.y ?? 0)}`);
  }
  if (restKeys.size === 0) return ops;
  return ops.filter((op) => {
    const sprite = op?.sprite;
    if (!sprite) return true;
    for (const [restKey, leg] of Object.entries(FORM_APPEAR_LEGS)) {
      const sep = restKey.indexOf(':');
      if (sprite.setNo !== Number(restKey.slice(0, sep)) || sprite.dataIdx !== leg.appear) continue;
      return !restKeys.has(`${restKey}@${Math.round(op.x ?? 0)},${Math.round(op.y ?? 0)}`);
    }
    return true;
  });
}

/**
 * Retain live `cutIdx` carried on frame sprite ops (sprite field or flat
 * alias). A positive caller cut (already stepped, e.g. by `FormTree`)
 * always wins; a default zero cut at a stepped frame tick is computed
 * from the tick minus the native appear leg (see `tickPaintedSprite`).
 * With no tick the carried cut is preserved verbatim (static fixtures).
 */
function preserveLiveCuts(ops, frame = null, assets = null) {
  if (!Array.isArray(ops)) return [];
  const tick = frameTickOf(frame);
  const source = tick > 0 ? dropShadowedAppearOps(ops) : ops;
  return source.map((op) => {
    const sprite = op?.sprite;
    if (!sprite || typeof sprite !== 'object') return op;
    const resolved = resolvedCutIdx(op);
    if (resolved !== null && resolved > 0) {
      return resolved === sprite.cutIdx ? op : { ...op, sprite: { ...sprite, cutIdx: resolved } };
    }
    if (!(tick > 0)) {
      const cutIdx = resolved ?? 0;
      return cutIdx === sprite.cutIdx ? op : { ...op, sprite: { ...sprite, cutIdx } };
    }
    const painted = tickPaintedSprite(assets, sprite.setNo, sprite.dataIdx, tick);
    return { ...op, sprite: { ...sprite, dataIdx: painted.dataIdx, cutIdx: painted.cutIdx } };
  });
}

/**
 * Paint the native GameMenu page (`cGameInGameMenu`) in native Z-order:
 * `#353c23` scrim (`204/255`), `4:0`, button labels before button
 * circles, `263:0` + unread badge (badge only when `unreadCount > 0`),
 * `10:0` -> `10:3` -> MainGoal/SubGoal texts, then `10:12` -> `10:9` ->
 * LocationText. The `IMG 32:1` digit strip is cropped per-digit inside
 * the SET_30 badge.
 * @param {any} ctx2d
 * @param {any} frame router paint frame (see `buildRop5FormPaintPlan`)
 * @param {any} plan `{ viewW, viewH }` live-surface plan
 * @param {any} assets scene assets adapter (`spriteSet`/`spriteImage`/`imageSize`)
 * @returns {number} painted op/text count
 */
export function paintRoP5GameMenu(ctx2d, frame, plan, assets) {
  if (!ctx2d || !frame) return 0;
  const view = viewSize(frame, plan);
  const rawCount = Number(frame.unreadCount ?? 0);
  const count = Number.isFinite(rawCount) ? Math.max(0, Math.trunc(rawCount)) : 0;
  // Pressed/badge data swaps land first (resetting the rest cut with
  // the data), then live cuts resolve against the final sprite data.
  const swapped = swapPressedOps(frame.spriteOps ?? [], frame.pressedPanel ?? null, GAMEMENU_PRESS);
  const badged = applyUnreadBadgeVariant(swapped, count);
  let ops = orderForm4Ops(preserveLiveCuts(badged, frame, assets));
  // Appear phase (native tick 10): only the background/circle appear
  // sprites and the cancel face paint (8 ops); button labels, the SET_10
  // goal/location panels and every text stay hidden until the `4:1`
  // background appear leg finishes. Settled frames (tick >= leg, or no
  // tick at all) paint the full page.
  const tick = frameTickOf(frame);
  const bgAppearTicks = tick > 0 ? appearDurationOf(assets, 4, 1) : null;
  const appearOnly = bgAppearTicks !== null && tick < bgAppearTicks;
  if (appearOnly) {
    ops = ops.filter((op) => FORM4_APPEAR_ALLOW.has(`${op?.sprite?.setNo}:${op?.sprite?.dataIdx}`));
  }
  let painted = assets ? paintGameMenuScrim(ctx2d, view, frame) : 0;
  painted += paintOps(ctx2d, form4OpsInRankRange(ops, 0, 10), view, assets);
  if (appearOnly) return painted;
  painted += paintUnreadBadge(ctx2d, frame, ops, view, assets);
  painted += paintOps(ctx2d, form4OpsInRankRange(ops, 11, 12), view, assets);
  painted += paintMainGoalText(ctx2d, frame, view);
  painted += paintSubGoals(ctx2d, frame, view);
  painted += paintOps(ctx2d, form4OpsInRankRange(ops, 13, 14), view, assets);
  painted += paintLocationText(ctx2d, frame, view);
  painted += paintOps(ctx2d, form4OpsInRankRange(ops, 15, 99), view, assets);
  return painted;
}

/**
 * Paint the native SystemMenu page: pressed-aware SET_18/SET_21/SET_263
 * sprites from `frame.spriteOps`. No header bar, no button plates.
 * @param {any} ctx2d
 * @param {any} frame router paint frame (see `buildRop5FormPaintPlan`)
 * @param {any} plan `{ viewW, viewH }` live-surface plan
 * @param {any} assets scene assets adapter
 * @returns {number} painted op count
 */
export function paintRoP5SystemMenu(ctx2d, frame, plan, assets) {
  if (!ctx2d || !frame) return 0;
  const view = viewSize(frame, plan);
  const swapped = swapPressedOps(frame.spriteOps ?? [], frame.pressedPanel ?? null, SYSTEMMENU_PRESS);
  // Stage 1 (`17:24` pattern appear) paints alone: the Stage-2 chrome
  // (header banners, SET_18 buttons/labels) stays hidden until the
  // trigger wraps and Stage 2 starts.
  const tick = frameTickOf(frame);
  const staged = tick > 0 && stage2StepsOf(assets, 'form13', tick) === 0
    ? swapped.filter((op) => !FORM_APPEAR_LEGS[`${op?.sprite?.setNo}:${op?.sprite?.dataIdx}`]?.stage2)
    : swapped;
  const ops = preserveLiveCuts(staged, frame, assets);
  return paintOps(ctx2d, ops, view, assets);
}
