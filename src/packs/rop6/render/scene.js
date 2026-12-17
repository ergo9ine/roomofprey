/** Pack-6 scene composition (회색도시 2): ordered stage plan + painter.
 *
 * Provenance (main binary; record `.analysis/rop6/audit/K-draw.md`). The stage
 * ORDER is re-derived from the two pack-6 draw entries (pack 5's monolithic
 * `cGameInGameEvent::Render` god-class is SPLIT into `Event*` here):
 * - `IngameMain::Draw @0x17631d`:
 *     1. target clear (blx [gfx->vtable+0x9c] @0x176340 with arg `-0x1000000`
 *        = ARGB opaque-black @0x176332; only when the state byte (+0x17)==0).
 *     2. `Map::Draw @0x1762f0` @0x176350 — the field/room background (gated by
 *        the IngameMain state byte +0x14, `cmp #4; bgt` @0x176346 skips past).
 *     3. `GameEffectManager::Draw(0) @0x155434` @0x17635c (effects, phase 0).
 *     4. `MiniGame_QTE::Update @0x1a9b94` / `Draw @0x1a9b4c` @0x176368/@0x17636c.
 *     5. `EventSprite::DrawFixedSpr @0x15fe38` @0x176376.
 *     6. `GameEffectManager::Update @0x155c78` / `Draw(1) @0x155434` @0x17637c/@0x176384.
 * - `IngameEvent::Draw @0x16561d` (the event overlay, in call order):
 *     1. `EventFade::DrawFadeState(0) @0x1609c0` @0x16562a  (fade-in).
 *     2. `EventTalent::DrawHeartBeat @0x15a710` @0x165634   (NEW: Talent).
 *     3. `EventChar::DrawTalkChar @0x16197c` @0x16563e      (talking characters).
 *     4. `EventCutIn::DrawCutIn(0) @0x15fa24` @0x16564a.
 *     5. `EventCutIn::DrawCutIn(1) @0x15fa24` @0x165652.
 *     6. `EventSprite::DrawEffSpr @0x16001c` @0x16565c.
 *     7. `EventStaffroll::DrawStaff @0x1655b4` @0x165666.
 *     8. tail `b.w EventFade::DrawFadeState(1) @0x1609c0` @0x165672 (fade-out).
 * - `PrintTalk::DrawText @0x160b99` / `DrawNameTag @0x1615e9` render dialogue
 *   through `cSmartCacheFont`/`EFont` (see `text.js`).
 *
 * DIFFERS from pack 5: the `Event*` split replaces `cGameInGameEvent`; there is
 * NO Inquiry / Insight / Subs / Clue / Fight / Closeup stage (those classes were
 * REMOVED, round 1), and Talent / MiniGame_QTE / Challenge / Hint stages are NEW.
 * CutIn survives; Closeup does not.
 *
 * The composer is DECOUPLED from sibling-owned scene views (P6-I gameplay,
 * P6-J UI): `planRoP6Scene` takes a plain duck-typed `view` of primitive ops and
 * returns an ordered op list; `paintRoP6Scene` executes it through
 * `render/rop6/{draw,sprite,text}.js`. No DOM, no audio. A stage whose data is
 * absent in the view is SKIPPED (recorded in `skipped`), never guessed, and
 * never crashes the caller.
 */

import {
  describeCflBlit as describeRoP6Blit,
  paintCflBlit as paintRoP6Blit,
  freshCflClipState,
  pushCflClip as pushRoP6Clip,
} from '../../../platform/primitives/cfl-draw.js';
const freshRoP6ClipState = () => freshCflClipState('single');
import { paintRoP6Frame, describeRoP6Cut, describeRoP6Frame, freshRoP6Fx, mirrorRoP6PartsX } from './sprite.js'; // [p6-FA] no by-id step (RC1 F6); the data1 mirror
import { paintRoP6Portrait } from './paint.js';
import { layoutRoP6Text, paintRoP6Text } from './text.js';
import { roP6FieldSceneOps } from './field.js';
import {
  roP6TalentPlan,
  roP6QtePlan,
  roP6FadeStageOps,
  roP6FixedSprPlan,
  rop6FlashLightPlan,
  paintRoP6FlashLight,
  rop6CameraFocusPlan,
  paintRoP6CameraFocus,
} from './effects.js';

/** Named, located scene-model failure. `kind` is stable for tests. */
/** The proven `@T` stage Z-order (`IngameMain::Draw` + `IngameEvent::Draw`). */
export const ROP6_SCENE_STAGES = Object.freeze([
  Object.freeze({ layer: 'main', stage: 'clear', addr: 0x176340, desc: 'target fill (ARGB black), state+0x17==0' }),
  Object.freeze({ layer: 'main', stage: 'field', addr: 0x1762f0, desc: 'Map::Draw (room/field background)' }),
  Object.freeze({ layer: 'main', stage: 'flashlight', addr: 0x1a58d4, desc: 'GameFlashLightEffect::Draw' }),
  Object.freeze({ layer: 'main', stage: 'cameraFocus', addr: 0x19f1e8, desc: 'CameraFocusWithShader::Draw' }),
  Object.freeze({ layer: 'main', stage: 'eff0', addr: 0x155434, desc: 'GameEffectManager::Draw(0)' }),
  Object.freeze({ layer: 'event', stage: 'fade0', addr: 0x1609c0, desc: 'EventFade::DrawFadeState(0)' }),
  Object.freeze({ layer: 'event', stage: 'talent', addr: 0x15a710, desc: 'EventTalent::DrawHeartBeat (NEW)' }),
  Object.freeze({ layer: 'event', stage: 'chars', addr: 0x16197c, desc: 'EventChar::DrawTalkChar' }),
  Object.freeze({ layer: 'event', stage: 'cutin0', addr: 0x15fa24, desc: 'EventCutIn::DrawCutIn(0)' }),
  Object.freeze({ layer: 'event', stage: 'cutin1', addr: 0x15fa24, desc: 'EventCutIn::DrawCutIn(1)' }),
  Object.freeze({ layer: 'event', stage: 'effSpr', addr: 0x16001c, desc: 'EventSprite::DrawEffSpr' }),
  Object.freeze({ layer: 'event', stage: 'staff', addr: 0x1655b4, desc: 'EventStaffroll::DrawStaff' }),
  Object.freeze({ layer: 'event', stage: 'fade1', addr: 0x1609c0, desc: 'EventFade::DrawFadeState(1)' }),
  Object.freeze({ layer: 'main', stage: 'qte', addr: 0x1a9b4c, desc: 'MiniGame_QTE::Draw (NEW)' }),
  Object.freeze({ layer: 'main', stage: 'fixedSpr', addr: 0x15fe38, desc: 'EventSprite::DrawFixedSpr' }),
  Object.freeze({ layer: 'main', stage: 'eff1', addr: 0x155434, desc: 'GameEffectManager::Draw(1)' }),
]);

function planSceneField(v, ops, skipped) {
  if (v.field && v.field.view) {
    // The real map layer (cSlm): visible sprite children at origin - cam
    // (field.js; Map::Draw @0x1762f0 -> cSlm::Draw @0x1ae208).
    for (const fo of roP6FieldSceneOps(v.field.view, v.field)) ops.push(fo);
    if (v.field.view.objects.length === 0) {
      skipped.push({ stage: 'field', reason: 'field view has no sprite children' });
    }
    return;
  }
  if (v.field) {
    ops.push({ op: 'field', req: v.field });
    return;
  }
  skipped.push({ stage: 'field', reason: 'no field in view' });
}

function planSceneEffectPhase(v, phase, ops, skipped) {
  let seen = false;
  for (const e of v[`eff${phase}`] || []) {
    seen = true;
    if (e.op === 'refused') skipped.push({ stage: `eff${phase}`, reason: `${e.name} (GLSL-only path, refused by name)` });
    else if (e.op === 'sprite' && (!Number.isFinite(e.x) || !Number.isFinite(e.y))) {
      // FocusLine/QSL carry no position operands (effects.js): the live
      // painter centres them (play-overlay paintSpriteSetOp defaults).
      const req = { ...e };
      if (!Number.isFinite(req.x)) req.x = Math.trunc((v.viewW || 1280) / 2);
      if (!Number.isFinite(req.y)) req.y = Math.trunc((v.viewH || 768) / 2);
      ops.push({ op: `eff${phase}`, req });
    } else ops.push({ op: `eff${phase}`, req: e });
  }
  return seen;
}

function planSceneSpriteList(list, stage, ops, skipped) {
  let seen = false;
  for (const s of list || []) {
    seen = true;
    if (s.set === null || s.set === undefined) skipped.push({ stage, reason: s.why || 'art set refused by name' });
    else ops.push({ op: 'sprite', ...s });
  }
  return seen;
}

function planSceneFadeOps(v) {
  if (!v.fades) {
    return [
      { op: 'fade', phase: 0, alpha: v.fade0 || 0, rgb: null },
      { op: 'fade', phase: 1, alpha: v.fade1 || 0, rgb: null },
    ];
  }
  // Stage ops ([{pass,draw}]) pass through; RAW live fades (the boot
  // sceneFx.fades array [fade0,fade1] or a {0,1} map) convert first —
  // the old array assumption found no `pass` and painted alpha 0.
  const isStage = Array.isArray(v.fades) && v.fades.length > 0
    && v.fades.every((item) => item && typeof item === 'object' && 'pass' in item);
  const fops = isStage ? v.fades : roP6FadeStageOps(v.fades);
  return [0, 1].map((phase) => {
    const fo = fops.find((item) => item && item.pass === phase);
    return { op: 'fade', phase, alpha: fo && fo.draw ? fo.draw.alpha : 0, rgb: fo && fo.draw ? fo.draw.rgb : null };
  });
}

function planSceneOverlayMask(v, ops) {
  let seen = false;
  if (v.flashlight) {
    const fl = v.flashlight.op === 'flashLight'
      ? v.flashlight
      : rop6FlashLightPlan(v.flashlight, v.viewW || 1280, v.viewH || 768);
    if (fl) { ops.push({ op: 'flashlight', req: fl }); seen = true; }
  }
  if (v.cameraFocus) {
    const cf = v.cameraFocus.op === 'cameraFocus'
      ? v.cameraFocus
      : rop6CameraFocusPlan(v.cameraFocus, v.viewW || 1280, v.viewH || 768);
    if (cf) { ops.push({ op: 'cameraFocus', req: cf }); seen = true; }
  }
  return seen;
}

function planSceneQte(v, ops, skipped) {
  if (!v.qte) return false;
  for (const qo of roP6QtePlan(v.qte.active, v.qte.element, v.qte.viewW || 1280, v.qte.viewH || 768) || []) {
    if (qo.op === 'sprite' && (qo.set === null || qo.set === undefined)) skipped.push({ stage: 'qte', reason: qo.why || 'element art refused' });
    else ops.push(qo.op === 'qteDim' ? { op: 'rect', rgb: qo.rgb, alpha: qo.alpha, tag: 'qteDim' } : { op: 'sprite', ...qo });
  }
  return true;
}

function cutinSlotOffsetY(slot) {
  if (!Number.isFinite(slot)) return 0;
  return (slot | 0) === 1 ? -70 : -74;
}

function planSceneCutinReq(v, c) {
  const req = { ...(c || {}) };
  // Boot-shaped cutIns carry {imgSet,imgIdx,spriteSet,slot,pctX,alpha}
  // (play-overlay centre semantics); generic views carry {set,img,x,y}.
  if (!Number.isFinite(req.set)) {
    const s = req.imgSet ?? req.imageSet ?? req.spriteSet;
    if (Number.isFinite(s)) req.set = s;
  }
  if (!Number.isFinite(req.img)) req.img = Number.isFinite(req.imgIdx) ? req.imgIdx : 0;
  if (!Number.isFinite(req.x) || !Number.isFinite(req.y)) {
    const viewW = Number.isFinite(v.viewW) ? v.viewW : 1280;
    const viewH = Number.isFinite(v.viewH) ? v.viewH : 768;
    const pct = Number.isFinite(req.pctX) ? req.pctX : 50;
    const cx = Number.isFinite(req.cx) ? req.cx : Math.round((viewW * pct) / 100);
    const cy = Number.isFinite(req.cy)
      ? req.cy
      : Math.round(viewH / 2) + cutinSlotOffsetY(req.slot);
    req.cx = cx; req.cy = cy;
    if (!Number.isFinite(req.x)) req.x = cx;
    if (!Number.isFinite(req.y)) req.y = cy;
    req.centered = true;
  }
  return req;
}

/**
 * Plan one scene frame from a duck-typed `view` (pure) in exact `@T` Z-order:
 * `clear -> field -> flashlight -> cameraFocus -> eff0 -> fade0 -> heartBeat ->
 * portraits -> cutins -> effSpr -> staffroll -> fade1 -> QTE -> fixedSpr -> eff1 -> texts`.
 * Missing sections are skipped with a named reason; never guessed.
 * @returns {{ops:[], skipped:[{stage,reason}]}} ordered op list.
 */
function planSceneTalent(v, ops) {
  if (!v.talent) return false;
  const t = roP6TalentPlan(v.talent.level, v.talent.state, v.talent.viewW || 1280, v.talent.viewH || 768);
  if (t) ops.push({ op: 'sprite', ...t });
  return true;
}

function planSceneFixedSpr(v, ops, skipped) {
  let seen = planSceneSpriteList(v.fixedSpr, 'fixedSpr', ops, skipped);
  if (v.fixedSprSlots) {
    seen = true;
    for (const s of roP6FixedSprPlan(v.fixedSprSlots, v.fixedSprX || 0, v.fixedSprY || 0)) ops.push({ op: 'sprite', ...s });
  }
  return seen;
}

function planSceneTexts(v, ops) {
  if (!Array.isArray(v.texts)) return;
  let clip = freshRoP6ClipState();
  for (const f of v.forms || []) clip = pushRoP6Clip(clip, f.box);
  for (const t of v.texts) ops.push({ op: 'text', ...t, clip });
}

export function planRoP6Scene(view) {
  const ops = [];
  const skipped = [];
  const v = view || {};
  const [fade0Op, fade1Op] = planSceneFadeOps(v);

  ops.push({ op: 'clear', argb: (v.clear && v.clear.argb) | 0 || 0xff000000 });
  planSceneField(v, ops, skipped);

  let effectSeen = planSceneOverlayMask(v, ops);
  if (planSceneEffectPhase(v, 0, ops, skipped)) effectSeen = true;
  ops.push(fade0Op);

  if (planSceneTalent(v, ops)) effectSeen = true;
  for (const p of v.portraits || []) ops.push({ op: 'portrait', req: p });
  for (const s of v.sprites || []) ops.push({ op: 'sprite', ...s });
  for (const c of v.cutins || []) ops.push({ op: 'cutin', req: planSceneCutinReq(v, c) });
  if (planSceneSpriteList(v.effSpr, 'effSpr', ops, skipped)) effectSeen = true;
  if (v.staffroll && v.staffroll.active !== false) ops.push({ op: 'staffroll', req: v.staffroll });
  ops.push(fade1Op);

  if (planSceneQte(v, ops, skipped)) effectSeen = true;
  if (planSceneFixedSpr(v, ops, skipped)) effectSeen = true;
  if (planSceneEffectPhase(v, 1, ops, skipped)) effectSeen = true;
  if (!effectSeen) skipped.push({ stage: 'effects', reason: 'none in view' });

  planSceneTexts(v, ops);
  return { ops, skipped };
}

function cutinFxOf(req) {
  const alpha = Number.isFinite(req.alpha) ? req.alpha : 100;
  const fx = req.fx ? { ...req.fx } : { flags: 0, alpha, scaleX: 100, scaleY: 100 };
  if (Number.isFinite(req.alpha)) fx.alpha = req.alpha;
  const zoom = req.zoom ?? req.scale;
  if (Number.isFinite(req.scaleX)) fx.scaleX = req.scaleX;
  else if (Number.isFinite(zoom)) fx.scaleX = zoom;
  if (Number.isFinite(req.scaleY)) fx.scaleY = req.scaleY;
  else if (Number.isFinite(zoom)) fx.scaleY = zoom;
  if (!Number.isFinite(fx.scaleX)) fx.scaleX = 100;
  if (!Number.isFinite(fx.scaleY)) fx.scaleY = 100;
  if (fx.scaleX !== 100 || fx.scaleY !== 100) fx.flags = (fx.flags | 0) | 0x100; // scaled extent
  return fx;
}

function cutinOriginOf(req) {
  const centered = req.centered === true
    || (Number.isFinite(req.cx) && Number.isFinite(req.cy) && !Number.isFinite(req.x) && !Number.isFinite(req.y));
  return {
    dx: (Number.isFinite(req.cx) ? req.cx : req.x) || 0,
    dy: (Number.isFinite(req.cy) ? req.cy : req.y) || 0,
    align: centered ? (Number.isFinite(req.align) ? req.align : 0x12) : (req.align || 0),
  };
}

function paintSceneCutin(ctx, op, deps, painted) {
  const req = op.req || {};
  if (Number.isFinite(req.alpha) && req.alpha <= 0) { painted.push('cutin:skip'); return; }
  const set = Number.isFinite(req.set) ? req.set : (req.imgSet ?? req.imageSet ?? req.spriteSet);
  const img = Number.isFinite(req.img) ? req.img : (Number.isFinite(req.imgIdx) ? req.imgIdx : 0);
  const raw = deps && deps.image ? deps.image(set, img) : null;
  if (!raw) { painted.push('cutin:skip'); return; }
  const d = { width: raw.width ?? raw.w, height: raw.height ?? raw.h, rgba: raw.rgba };
  const origin = cutinOriginOf(req);
  const p = describeRoP6Blit({
    imgW: d.width, imgH: d.height,
    sx: 0, sy: 0, sw: d.width, sh: d.height,
    dx: origin.dx, dy: origin.dy,
    fx: cutinFxOf(req),
    align: origin.align,
    clip: req.clip || null,
  });
  if (p.draw) { paintRoP6Blit(ctx, p, d); painted.push('cutin'); } else painted.push(`cutin:${p.skipped}`);
}

function paintScenePortrait(ctx, op, deps, painted) {
  const plan = op.req && (op.req.plan || (op.req.layers ? op.req : null));
  if (!plan || !Array.isArray(plan.layers)) { painted.push('portrait:skip'); return; }
  const res = paintRoP6Portrait(ctx, plan, deps);
  const drawn = res.reduce((sum, r) => sum + (r.drawn | 0), 0);
  painted.push(drawn > 0 ? 'portrait' : 'portrait:empty');
}

function paintSceneStaffroll(ctx, op, painted) {
  const req = op.req;
  if (!req || !Array.isArray(req.lines) || !req.lines.length || typeof ctx.fillText !== 'function') {
    painted.push('staffroll:skip');
    return;
  }
  const w = ctx.canvas && Number.isFinite(ctx.canvas.width) ? ctx.canvas.width : 1280;
  ctx.save();
  try {
    ctx.globalAlpha = Math.max(0, Math.min(1, (req.alpha ?? 100) / 100));
    ctx.fillStyle = '#ffffff';
    const y0 = Number.isFinite(req.scrollY) ? req.scrollY : 0;
    for (let i = 0; i < req.lines.length; i += 1) {
      const line = req.lines[i];
      if (line) ctx.fillText(String(line), w >> 1, y0 + i * 36);
    }
  } finally {
    ctx.restore();
  }
  painted.push('staffroll');
}

function paintSceneSprite(ctx, op, deps, painted) {
  const isNumeric = op.op === 'field-sprite' || (op.set !== undefined && !op.parsed);
  if (isNumeric) {
    const n = paintNumericSpriteRoP6(ctx, op, deps);
    painted.push(n > 0 ? (op.op === 'field-sprite' ? 'field-sprite' : 'sprite') : `${op.op}:empty`);
    return;
  }
  const framePlan = { pt: op.pt, images: op.images, fx: op.fx, extra: op.extra };
  const fp = (op.parsed && op.parsed.frames) ? { parts: describeRoP6Parts(op.parsed, op.frameIdx, framePlan) } : null;
  if (fp && fp.parts.length) { paintRoP6Frame(ctx, { parts: fp.parts }, op.assets); painted.push('sprite'); }
  else painted.push('sprite:empty');
}

function paintSceneClear(ctx, _op, _deps, painted) {
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(0,0,0,1)';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
  painted.push('clear');
}

function paintSceneField(ctx, op, deps, painted) {
  const raw = deps && deps.image ? deps.image(op.req.set, op.req.img) : null;
  if (!raw) { painted.push('field:skip'); return; }
  const d = { width: raw.width ?? raw.w, height: raw.height ?? raw.h, rgba: raw.rgba };
  const p = describeRoP6Blit({
    imgW: d.width, imgH: d.height,
    sx: 0, sy: 0, sw: d.width, sh: d.height,
    dx: op.req.x || 0, dy: op.req.y || 0,
    flip: op.req.flip || 0, fx: op.req.fx || null,
    align: op.req.align || 0, clip: op.req.clip || null,
  });
  if (p.draw) { paintRoP6Blit(ctx, p, d); painted.push('field'); } else painted.push(`field:${p.skipped}`);
}

function paintSceneEffect(ctx, op, deps, painted) {
  const e = op.req;
  if (e.op === 'cover') paintRoP6Rect(ctx, e.rgb, e.alpha, painted, `eff${op.op.slice(-1)}:cover`);
  else if (e.op === 'sprite') {
    const n = paintNumericSpriteRoP6(ctx, { ...e, op: 'sprite' }, deps);
    painted.push(n > 0 ? `eff${op.op.slice(-1)}:sprite` : `eff${op.op.slice(-1)}:empty`);
  } else painted.push(`${op.op}:${e.op === 'cover-dummy' ? 'dummy' : e.op}`);
}

function paintSceneText(ctx, op, _deps, painted) {
  const bytes = typeof op.bytes === 'string' ? new globalThis.TextEncoder().encode(op.bytes) : op.bytes;
  // opts (allowTags etc. from the boot text ops) ride the layout call.
  const laid = layoutRoP6Text(bytes, op.x, op.y, op.align | 0, op.font, op.measure, op.maxWidth, op.maxLines, op.opts);
  paintRoP6Text(ctx, laid, op.style || { family: 'sans-serif', size: 14, fill: 'rgba(255,255,255,1)' });
  painted.push('text');
}

function paintSceneFade(ctx, op, _deps, painted) {
  if (op.alpha > 0) paintRoP6Rect(ctx, op.rgb || [0, 0, 0], op.alpha, painted, `fade${op.phase}:on`);
  else painted.push(`fade${op.phase}:off`);
}

const SCENE_OP_PAINTERS = Object.freeze({
  clear: paintSceneClear,
  field: paintSceneField,
  flashlight: (ctx, op, _deps, painted) => { paintRoP6FlashLight(ctx, op.req); painted.push('flashlight'); },
  cameraFocus: (ctx, op, _deps, painted) => { paintRoP6CameraFocus(ctx, op.req); painted.push('cameraFocus'); },
  'field-sprite': paintSceneSprite,
  sprite: paintSceneSprite,
  portrait: paintScenePortrait,
  eff0: paintSceneEffect,
  eff1: paintSceneEffect,
  rect: (ctx, op, _deps, painted) => { paintRoP6Rect(ctx, op.rgb || [0, 0, 0], op.alpha, painted, op.tag || 'rect'); },
  cutin: paintSceneCutin,
  staffroll: (ctx, op, _deps, painted) => paintSceneStaffroll(ctx, op, painted),
  text: paintSceneText,
  fade: paintSceneFade,
});

function paintSceneOp(ctx, op, deps, painted) {
  const fn = SCENE_OP_PAINTERS[op.op];
  if (fn) fn(ctx, op, deps, painted);
}

/**
 * Execute a planned scene on a duck-typed Canvas2D ctx.
 * `deps` = { image(set,img)->{width,height,rgba}|null, text? }.
 * Returns {painted, skipped} counts AND the op list actually executed, so the
 * caller can assert on PIXELS (a count is not proof — see tests).
 */
export function paintRoP6Scene(ctx, plan, deps) {
  const painted = [];
  for (const op of plan.ops) paintSceneOp(ctx, op, deps, painted);
  return { painted, ops: plan.ops };
}

// Small helper so scene.js does not need to import sprite.js's plan at the
// top (keeps the op->parts projection local and pure).
function describeRoP6Parts(parsed, frameIdx, plan) {
  const frame = parsed.frames[frameIdx];
  if (!frame) return [];
  const out = [];
  for (const part of frame.parts) {
    const img = plan.images ? plan.images.get(part.image) : { w: 0, h: 0 };
    if (img === null || img === undefined) continue;
    out.push({
      image: part.image, imgW: img.w, imgH: img.h,
      x: plan.pt.x + part.dx + (plan.extra ? plan.extra.x : 0),
      y: plan.pt.y + part.dy + (plan.extra ? plan.extra.y : 0),
      flip: part.flip, fx: plan.fx,
    });
  }
  return out;
}

/** Full-target alpha rect (FillAlphaRect @0x1a057c / cover fill @0x14bcf4):
 *  alpha is 0..100 like the engine's percent scalars. Returns nothing; pushes
 *  a `painted` label. */
function paintRoP6Rect(ctx, rgb, alpha, painted, label) {
  if (!(alpha > 0)) { painted.push(`${label}:off`); return; }
  const [r, g, b] = rgb || [0, 0, 0];
  ctx.save();
  try {
    ctx.globalAlpha = Math.min(1, alpha / 100);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},1)`;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  } finally {
    ctx.restore();
  }
  painted.push(label);
}

/** Draw one cGameSprite by SET + MOTION (the numeric path the field, talent,
 *  QTE and effect-sprite stages share): the motion is the POSITIONAL data
 *  index, take cut 0, plan the frame, and paint through sprite.js.
 *  `deps.set(setNo)` -> the parsed set; `deps.image(imageSetNo, imgIdx)` ->
 *  {w,h,rgba}|null (NULL image = the engine's skip @0x1c2c22). Returns the
 *  number of parts drawn.
 *  [p6-FA] (RC1 F6, THEATER): GameUtilDraw::SetSprite @0x1f4220 ->
 *  ChangeAction @0x1f4200-@0x1f421a is positional (SetActionIndex @0x24db94)
 *  and refuses motion < 0 or >= dataCount, so the fresh sprite keeps -1 and
 *  Draw @0x24de20 returns; GetCutCount @0x24ddf0-@0x24ddf2 answers 0 for an
 *  out-of-range index (Draw @0x24de28). The by-id lookup (the old first step,
 *  GetSpriteIndexWithActionID @0x24d698) is not on this path, and the old
 *  fallback to data 0 drew art the device never draws. */
function applyNumericCutFx(fx, alpha, zoom) {
  if (Number.isFinite(alpha) && alpha !== 100) {
    fx.alpha = (fx.alpha * alpha) / 100;
    if (Number.isFinite(fx.blendAlpha)) fx.blendAlpha = (fx.blendAlpha * alpha) / 100;
  }
  if (Number.isFinite(zoom) && zoom !== 100) {
    fx.scaleX = (fx.scaleX * zoom) / 100;
    fx.scaleY = (fx.scaleY * zoom) / 100;
  }
  const composite = Boolean(fx.blend && fx.blend !== 'source-over');
  return (composite ? (fx.blendAlpha ?? 100) : fx.alpha) === 0;
}

function collectNumericCutImages(parts, imageSetNo, imageFn) {
  const images = new Map();
  for (const part of parts) {
    const raw = imageFn ? imageFn(imageSetNo, part.image) : null;
    images.set(part.image, raw ? { w: raw.width ?? raw.w, h: raw.height ?? raw.h } : null);
  }
  return images;
}

function paintSingleNumericCutRoP6(ctx, parsed, setNo, spec, deps) {
  const datas = parsed.spriteDatas || [];
  const data = spec.dataIdx >= 0 && spec.dataIdx < datas.length ? datas[spec.dataIdx] : null;
  const cuts = data && Array.isArray(data.cuts) ? data.cuts : null;
  const cut = cuts && spec.cutIdx >= 0 && spec.cutIdx < cuts.length ? cuts[spec.cutIdx] : null;
  const plan = describeRoP6Cut(parsed, { x: spec.x, y: spec.y }, cut, { set: setNo });
  if (!plan) return 0;
  const fx = plan.fx || freshRoP6Fx();
  if (applyNumericCutFx(fx, spec.alpha, spec.zoom)) return 0;
  const frameParts = (parsed.frames[plan.frameIdx] || { parts: [] }).parts;
  const images = collectNumericCutImages(frameParts, parsed.header.imageSetNo, deps.image);
  const framePlan = describeRoP6Frame(parsed, plan.frameIdx, { pt: { x: spec.x, y: spec.y }, images, fx, extra: plan.cutExtra });
  if (!framePlan || !framePlan.parts.length) return 0;
  if ((data.data1 & 1) !== 0) mirrorRoP6PartsX(framePlan.parts, spec.x); // [p6-FA] data1 bit 0 mirror (DrawCut @0x24d2b8)
  const assets = {
    image(i) {
      const raw = deps.image ? deps.image(parsed.header.imageSetNo, i) : null;
      return raw ? { width: raw.width ?? raw.w, height: raw.height ?? raw.h, rgba: raw.rgba } : null;
    },
  };
  return paintRoP6Frame(ctx, { parts: framePlan.parts }, assets);
}

function paintNumericSpriteRoP6(ctx, op, deps) {
  if (!deps || !deps.set) return 0;
  const parsed = deps.set(op.set);
  if (!parsed || !parsed.frames || !parsed.frames.length) return 0;
  const dataIdx = Number.isInteger(op.motion) ? op.motion : (Number.isInteger(op.data) ? op.data : 0);
  const cutIdx = Number.isInteger(op.cut) ? op.cut : 0;
  // FocusLine & friends carry null x/y: centre them (play-overlay parity),
  // never the 0,0 corner the old `| 0` produced.
  const cw = ctx?.canvas && Number.isFinite(ctx.canvas.width) ? ctx.canvas.width : 1280;
  const ch = ctx?.canvas && Number.isFinite(ctx.canvas.height) ? ctx.canvas.height : 768;
  const x = Number.isFinite(op.x) ? (op.x | 0) : (cw >> 1);
  const y = Number.isFinite(op.y) ? (op.y | 0) : (ch >> 1);
  const zoom = Number.isFinite(op.zoom) ? op.zoom : (Number.isFinite(op.scale) ? op.scale : 100);
  let drawn = paintSingleNumericCutRoP6(ctx, parsed, op.set, { dataIdx, cutIdx, x, y, alpha: op.alpha, zoom }, deps);
  const f2 = op.fade2;
  if (f2 && Number.isInteger(f2.motion)) {
    drawn += paintSingleNumericCutRoP6(
      ctx,
      parsed,
      op.set,
      { dataIdx: f2.motion | 0, cutIdx: Number.isInteger(f2.cut) ? f2.cut : 0, x, y, alpha: f2.alpha, zoom },
      deps,
    );
  }
  return drawn;
}
