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

import { describeRoP6Blit, paintRoP6Blit, freshRoP6ClipState, pushRoP6Clip } from './draw.js';
import { paintRoP6Frame, describeRoP6Cut, describeRoP6Frame, freshRoP6Fx, mirrorRoP6PartsX } from './sprite.js'; // [p6-FA] no by-id step (RC1 F6); the data1 mirror
import { layoutRoP6Text, paintRoP6Text } from './text.js';
import { roP6FieldSceneOps } from './field.js';
import { roP6TalentPlan, roP6QtePlan, roP6FadeStageOps, roP6FixedSprPlan } from './effects.js';

/** Named, located scene-model failure. `kind` is stable for tests. */
export class RoP6SceneError extends Error {
  constructor(kind, message) {
    super(`rop6-scene/${kind}: ${message}`);
    this.name = 'RoP6SceneError';
    this.kind = kind;
  }
}

/** The proven stage order (addresses above). `layer` groups main vs event. */
export const ROP6_SCENE_STAGES = Object.freeze([
  Object.freeze({ layer: 'main', stage: 'clear', addr: 0x176340, desc: 'target fill (ARGB black), state+0x17==0' }),
  Object.freeze({ layer: 'main', stage: 'field', addr: 0x1762f0, desc: 'Map::Draw (room/field background)' }),
  Object.freeze({ layer: 'main', stage: 'eff0', addr: 0x155434, desc: 'GameEffectManager::Draw(0)' }),
  Object.freeze({ layer: 'main', stage: 'qte', addr: 0x1a9b4c, desc: 'MiniGame_QTE::Draw (NEW)' }),
  Object.freeze({ layer: 'main', stage: 'fixedSpr', addr: 0x15fe38, desc: 'EventSprite::DrawFixedSpr' }),
  Object.freeze({ layer: 'main', stage: 'eff1', addr: 0x155434, desc: 'GameEffectManager::Draw(1)' }),
  Object.freeze({ layer: 'event', stage: 'fade0', addr: 0x1609c0, desc: 'EventFade::DrawFadeState(0)' }),
  Object.freeze({ layer: 'event', stage: 'talent', addr: 0x15a710, desc: 'EventTalent::DrawHeartBeat (NEW)' }),
  Object.freeze({ layer: 'event', stage: 'chars', addr: 0x16197c, desc: 'EventChar::DrawTalkChar' }),
  Object.freeze({ layer: 'event', stage: 'cutin0', addr: 0x15fa24, desc: 'EventCutIn::DrawCutIn(0)' }),
  Object.freeze({ layer: 'event', stage: 'cutin1', addr: 0x15fa24, desc: 'EventCutIn::DrawCutIn(1)' }),
  Object.freeze({ layer: 'event', stage: 'effSpr', addr: 0x16001c, desc: 'EventSprite::DrawEffSpr' }),
  Object.freeze({ layer: 'event', stage: 'staff', addr: 0x1655b4, desc: 'EventStaffroll::DrawStaff' }),
  Object.freeze({ layer: 'event', stage: 'fade1', addr: 0x1609c0, desc: 'EventFade::DrawFadeState(1)' }),
]);

/**
 * Plan one scene frame from a duck-typed `view` (pure). The view may carry:
 *   clear      {argb}                          optional (default opaque black)
 *   field      {set,img,align?,fx?,clip?}       a background blit (Map::Draw)
 *              OR {view, sprites, isVisible}    the real cSlm field view
 *   eff0/eff1  [ops]                            GameEffectManager phase plans
 *   effSpr     [ops]                            EventSprite eff-spr plan
 *   fixedSpr   [ops]                            EventSprite fixed-spr plan
 *   talent     {level,state,viewW,viewH}        EventTalent heartbeat (NEW)
 *   qte        {active,element,viewW,viewH}     MiniGame_QTE (NEW)
 *   fades      {0:fade,1:fade}                  EventFade layers (fade.js)
 *   sprites    [{parsed,frameIdx,pt,images}] OR [{set,motion,x,y}] (deps.set)
 *   cutins     [{set,img,alpha?,fx?}]           cut-in art blits
 *   texts      [{bytes,x,y,align,font,style,maxWidth?,maxLines?}] dialogue
 *   forms      [{box}]                           UI form hit/clip bounds (P6-J owns paint; only clip recorded)
 * Missing sections are skipped with a named reason; never guessed.
 * @returns {{ops:[], skipped:[{stage,reason}]}} ordered op list.
 */
export function planRoP6Scene(view) {
  const ops = [];
  const skipped = [];
  const v = view || {};

  ops.push({ op: 'clear', argb: (v.clear && v.clear.argb) | 0 || 0xff000000 });

  if (v.field && v.field.view) {
    // The real map layer (cSlm): visible sprite children at origin - cam
    // (field.js; Map::Draw @0x1762f0 -> cSlm::Draw @0x1ae208).
    for (const fo of roP6FieldSceneOps(v.field.view, v.field)) ops.push(fo);
    if (v.field.view && v.field.view.objects.length === 0) {
      skipped.push({ stage: 'field', reason: 'field view has no sprite children' });
    }
  } else if (v.field) {
    ops.push({ op: 'field', req: v.field });
  } else {
    skipped.push({ stage: 'field', reason: 'no field in view' });
  }

  let effectSeen = false;
  for (const phase of [0, 1]) {
    for (const e of v[`eff${phase}`] || []) {
      effectSeen = true;
      if (e.op === 'refused') skipped.push({ stage: `eff${phase}`, reason: e.name + ' (GLSL-only path, refused by name)' });
      else ops.push({ op: `eff${phase}`, req: e });
    }
  }
  for (const [key, stage] of [['effSpr', 'effSpr'], ['fixedSpr', 'fixedSpr']]) {
    for (const s of v[key] || []) {
      effectSeen = true;
      if (s.set === null || s.set === undefined) skipped.push({ stage, reason: s.why || 'art set refused by name' });
      else ops.push({ op: 'sprite', ...s });
    }
  }
  if (v.talent) {
    effectSeen = true;
    const t = roP6TalentPlan(v.talent.level, v.talent.state, v.talent.viewW || 1280, v.talent.viewH || 768);
    if (t) ops.push({ op: 'sprite', ...t });
  }
  if (v.qte) {
    effectSeen = true;
    for (const qo of roP6QtePlan(v.qte.active, v.qte.element, v.qte.viewW || 1280, v.qte.viewH || 768) || []) {
      if (qo.op === 'sprite' && (qo.set === null || qo.set === undefined)) skipped.push({ stage: 'qte', reason: qo.why || 'element art refused' });
      else ops.push(qo.op === 'qteDim' ? { op: 'rect', rgb: qo.rgb, alpha: qo.alpha, tag: 'qteDim' } : { op: 'sprite', ...qo });
    }
  }
  if (v.fixedSprSlots) {
    for (const s of roP6FixedSprPlan(v.fixedSprSlots, v.fixedSprX || 0, v.fixedSprY || 0)) ops.push({ op: 'sprite', ...s });
  }
  if (!effectSeen) skipped.push({ stage: 'effects', reason: 'none in view' });

  for (const s of v.sprites || []) ops.push({ op: 'sprite', ...s });
  for (const c of v.cutins || []) ops.push({ op: 'cutin', req: c });

  if (Array.isArray(v.texts)) {
    let clip = freshRoP6ClipState();
    for (const f of v.forms || []) clip = pushRoP6Clip(clip, f.box);
    for (const t of v.texts) ops.push({ op: 'text', ...t, clip });
  }

  // fade bookends (EventFade::DrawFadeState 0/1, @0x16562a / tail @0x165672).
  // `v.fades` = {0:live,1:live} fade.js objects (full colour); otherwise the
  // legacy scalar alpha lanes v.fade0/v.fade1 (black) stay supported.
  if (v.fades) {
    for (const fo of roP6FadeStageOps(v.fades)) {
      ops.push({ op: 'fade', phase: fo.pass, alpha: fo.draw ? fo.draw.alpha : 0, rgb: fo.draw ? fo.draw.rgb : null });
    }
  } else {
    ops.push({ op: 'fade', phase: 0, alpha: v.fade0 || 0, rgb: null });
    ops.push({ op: 'fade', phase: 1, alpha: v.fade1 || 0, rgb: null });
  }

  return { ops, skipped };
}

/**
 * Execute a planned scene on a duck-typed Canvas2D ctx.
 * `deps` = { image(set,img)->{width,height,rgba}|null, text? }.
 * Returns {painted, skipped} counts AND the op list actually executed, so the
 * caller can assert on PIXELS (a count is not proof — see tests).
 */
export function paintRoP6Scene(ctx, plan, deps) {
  const painted = [];
  for (const op of plan.ops) {
    switch (op.op) {
      case 'clear': {
        // target clear (blx [gfx->vtable+0x9c] @0x176340): fill opaque black.
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = 'rgba(0,0,0,1)';
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.restore();
        painted.push('clear');
        break;
      }
      case 'field': {
        const raw = deps && deps.image ? deps.image(op.req.set, op.req.img) : null;
        if (!raw) { painted.push('field:skip'); break; }
        const d = { width: raw.width ?? raw.w, height: raw.height ?? raw.h, rgba: raw.rgba };
        const p = describeRoP6Blit({
          imgW: d.width, imgH: d.height,
          sx: 0, sy: 0, sw: d.width, sh: d.height,
          dx: op.req.x || 0, dy: op.req.y || 0,
          flip: op.req.flip || 0, fx: op.req.fx || null,
          align: op.req.align || 0, clip: op.req.clip || null,
        });
        if (p.draw) { paintRoP6Blit(ctx, p, d); painted.push('field'); } else painted.push(`field:${p.skipped}`);
        break;
      }
      case 'field-sprite':
      case 'sprite': {
        const isNumeric = op.op === 'field-sprite' || (op.set !== undefined && !op.parsed);
        if (isNumeric) {
          const n = paintNumericSpriteRoP6(ctx, op, deps);
          painted.push(n > 0 ? (op.op === 'field-sprite' ? 'field-sprite' : 'sprite') : `${op.op}:empty`);
          break;
        }
        const framePlan = { pt: op.pt, images: op.images, fx: op.fx, extra: op.extra };
        const fp = (op.parsed && op.parsed.frames) ? { parts: describeRoP6Parts(op.parsed, op.frameIdx, framePlan) } : null;
        if (fp && fp.parts.length) { paintRoP6Frame(ctx, { parts: fp.parts }, op.assets); painted.push('sprite'); }
        else painted.push('sprite:empty');
        break;
      }
      case 'eff0':
      case 'eff1': {
        const e = op.req;
        if (e.op === 'cover') {
          paintRoP6Rect(ctx, e.rgb, e.alpha, painted, `eff${op.op.slice(-1)}:cover`);
        } else if (e.op === 'sprite') {
          const n = paintNumericSpriteRoP6(ctx, { ...e, op: 'sprite' }, deps);
          painted.push(n > 0 ? `eff${op.op.slice(-1)}:sprite` : `eff${op.op.slice(-1)}:empty`);
        } else painted.push(`${op.op}:${e.op === 'cover-dummy' ? 'dummy' : e.op}`);
        break;
      }
      case 'rect': {
        paintRoP6Rect(ctx, op.rgb || [0, 0, 0], op.alpha, painted, op.tag || 'rect');
        break;
      }
      case 'cutin': {
        const raw = deps && deps.image ? deps.image(op.req.set, op.req.img) : null;
        if (!raw) { painted.push('cutin:skip'); break; }
        const d = { width: raw.width ?? raw.w, height: raw.height ?? raw.h, rgba: raw.rgba };
        const p = describeRoP6Blit({
          imgW: d.width, imgH: d.height,
          sx: 0, sy: 0, sw: d.width, sh: d.height,
          dx: op.req.x || 0, dy: op.req.y || 0,
          fx: op.req.fx || (op.alpha !== undefined && op.alpha < 100 ? { flags: 0, alpha: op.alpha, scaleX: 100, scaleY: 100 } : null),
          clip: op.req.clip || null,
        });
        if (p.draw) { paintRoP6Blit(ctx, p, d); painted.push('cutin'); } else painted.push(`cutin:${p.skipped}`);
        break;
      }
      case 'text': {
        const laid = layoutRoP6Text(op.bytes, op.x, op.y, op.align | 0, op.font, op.measure, op.maxWidth, op.maxLines);
        paintRoP6Text(ctx, laid, op.style);
        painted.push('text');
        break;
      }
      case 'fade': {
        if (op.alpha > 0) {
          const [r, g, b] = op.rgb || [0, 0, 0]; // C1->R proven (fade.js @0x1a062e)
          paintRoP6Rect(ctx, [r, g, b], op.alpha, painted, `fade${op.phase}:on`);
          break;
        }
        painted.push(`fade${op.phase}:off`);
        break;
      }
      default:
        break;
    }
  }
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
function paintNumericSpriteRoP6(ctx, op, deps) {
  if (!deps || !deps.set) return 0;
  const parsed = deps.set(op.set);
  if (!parsed || !parsed.frames || !parsed.frames.length) return 0;
  const datas = parsed.spriteDatas || [];
  const dataIdx = op.motion | 0; // [p6-FA] positional; out of range draws nothing
  const data = dataIdx >= 0 && dataIdx < datas.length ? datas[dataIdx] : null;
  const cut = data && data.cuts && data.cuts.length ? data.cuts[0] : null;
  const plan = describeRoP6Cut(parsed, { x: op.x | 0, y: op.y | 0 }, cut, { set: op.set });
  if (!plan) return 0;
  const images = new Map();
  for (const part of (parsed.frames[plan.frameIdx] || { parts: [] }).parts) {
    const raw = deps.image ? deps.image(parsed.header.imageSetNo, part.image) : null;
    images.set(part.image, raw ? { w: raw.width ?? raw.w, h: raw.height ?? raw.h } : null);
  }
  const framePlan = describeRoP6Frame(parsed, plan.frameIdx, { pt: { x: op.x | 0, y: op.y | 0 }, images, fx: freshRoP6Fx(), extra: plan.cutExtra });
  if (!framePlan || !framePlan.parts.length) return 0;
  if ((data.data1 & 1) !== 0) mirrorRoP6PartsX(framePlan.parts, op.x | 0); // [p6-FA] data1 bit 0 mirror (DrawCut @0x24d2b8)
  const assets = {
    image(i) {
      const raw = deps.image ? deps.image(parsed.header.imageSetNo, i) : null;
      return raw ? { width: raw.width ?? raw.w, height: raw.height ?? raw.h, rgba: raw.rgba } : null;
    },
  };
  return paintRoP6Frame(ctx, { parts: framePlan.parts }, assets);
}
