/**
 * RoP6 (회색도시 2) P6-FAN — the field moves like the device: per-object cut
 * animation + timed fades in guest ticks (never rAF; paint only reads).
 *
 * Device (THEATER): a field sprite advances inside its own Draw
 * (cSlmObj_Sprite::Draw @0x203cb4 draws main [+0x48] and second [+0x4c] with
 * advance = 1 @0x203d66/@0x203da2; cGameSprite::Draw @0x24de0c draws cut
 * [spr+6] then NextCut @0x24dc44). NextCut: cut of duration d paints on d+1
 * drawn frames, the list wraps to 0 with endFlag = 1 unconditionally; the
 * [+0x52]/[+0x53] loop byte only clears endFlag (no field-path reader uses
 * IsEnd — one-shot and loop are visually identical: everything loops). Fades
 * step once per script tick (ProcEvent_ChangeObjMotion @0x204ec8 from the
 * op122/123/124 wait leg @0x198932; Proc #1 runs in the arming tick):
 * Hide (@0x203758) starts its value at 0.0 = instant; Show (@0x2037ac) ramps
 * 0 -> 100; Change (@0x203430) cross-ramps and swaps the sprites. Rate and
 * accumulators are f32 (100.0f/(float)a): a=3/a=6 take one extra tick (the
 * out-leg's +7.62939453125e-06 residue). Proofs: fan-emu.py (NextCut 130/130
 * on real set-106 bytes, all fade legs, MoveField clamp), FAN1 §2.
 */

import { applyRoP6Patch, resolveRoP6PatchPolicy } from '../core/patches/policy.js';

function resolveFieldAnimPolicy(opts) {
  if (opts?.patchPolicy) return opts.patchPolicy;
  if (typeof opts?.patchMode === 'string') return resolveRoP6PatchPolicy(opts);
  return null;
}
import { describeRoP6NextCut } from './sprite.js';

/** Fresh per-object live state (one per (field, uid); cf. FAN1 §4). */
export function freshRoP6Fan(motion = 0) {
  return {
    motion, // the PAINTED main motion (pre-swap during a kind-2 fade)
    cut: 0, tick: 0, end: 0, // the cGameSprite cut clock ([spr+6]/[8]/[0x14])
    alpha: 100, loop: 0, // [obj+0x50]/[obj+0x52] (loop: ctor-zeroed, inert)
    second: null, // the kind-2 in-flight sprite {motion,cut,tick,end,alpha,loop}
    fade: null, // the active Proc state {kind,rate,out,inn} (f32 values)
    prevShow: undefined, // visibility last tick (the deferred post-draw advance)
  };
}

/**
 * SetActionIndex @0x24db94 on the fan cut clock: [4] always takes the index
 * (even out of range); the same index — or a negative one — only clears
 * endFlag (cut/tick preserved @0x24dbba); any other index resets cut/tick/end.
 */
export function fanSetAction(fan, idx) {
  if (!fan) return;
  const same = fan.motion === idx;
  fan.motion = idx;
  if (same || idx < 0) {
    fan.end = 0;
    return;
  }
  fan.cut = 0;
  fan.tick = 0;
  fan.end = 0;
}

/**
 * One deferred post-draw NextCut for the main sprite (and the in-flight second
 * sprite, which draws with advance = 1 @0x203da2). `data`/`data2` are the
 * spriteDatas entries (or null when the set is not resident / the index is out
 * of range: the device guards return 1 with the state untouched). `skip`
 * selects the arming-tick hold: {main} when SetActionIndex @0x24db94 RESET the
 * main clock this tick (a new index — the reset replaces the advance; a
 * same/negative index preserves cut/tick @0x24dbba and NextCut runs), {second}
 * when a fresh kind-2 second sprite was created this tick (its first draw is
 * pre-advance, like every fresh clock); kind-0 and kind-2-main arms never skip
 * (their sprites are untouched and advance every drawn frame).
 */
export function stepRoP6FanCut(fan, data, data2 = null, skip = null) {
  if (!fan) return;
  if (!skip || !skip.main) {
    const r = describeRoP6NextCut(data, { cutIdx: fan.cut, tick: fan.tick, endFlag: fan.end });
    fan.cut = r.state.cutIdx;
    fan.tick = r.state.tick;
    fan.end = r.state.endFlag ? 1 : 0;
  }
  if (fan.second && (!skip || !skip.second)) {
    const s = describeRoP6NextCut(data2, { cutIdx: fan.second.cut, tick: fan.second.tick, endFlag: fan.second.end });
    fan.second.cut = s.state.cutIdx;
    fan.second.tick = s.state.tick;
    fan.second.end = s.state.endFlag ? 1 : 0;
  }
}

const f32 = (x) => Math.fround(x);
const f32alpha = (v) => Math.trunc(f32(v + 0.5)); // vcvt.u32.f32 truncates

/** Rate = 100.0f/(float)a (@0x203baa-@0x203bb6). */
export function fanFadeRate(a) {
  return f32(100 / a);
}

/**
 * Initialize timed sprite fade state (`ChangeMotion @0x203b70`).
 * Under `ROP6-B17`, Hide (`kind === 0`) initializes `out` from `curAlpha`
 * (default 100) so `Hide(a > 1)` fades over `a` frames instead of snapping on
 * Proc #1; in `strict-original`, `out` starts at 0.
 */
export function beginRoP6SpriteFade(kind, a, opts = null) {
  const rate = fanFadeRate(a);
  const curAlpha = Number.isFinite(opts?.curAlpha) ? opts.curAlpha : 100;
  const patchPolicy = resolveFieldAnimPolicy(opts);
  if (kind === 0) {
    const patched = curAlpha > 0 && applyRoP6Patch(patchPolicy, 'ROP6-B17', 'field-animation.beginSpriteFadeHide', { a, curAlpha });
    return { kind: 0, rate, out: patched ? f32(curAlpha) : 0, inn: 0, started: true, patchPolicy };
  }
  if (kind === 1) return { kind: 1, rate, out: 0, inn: 0, started: true, patchPolicy };
  return { kind: 2, rate, out: f32(curAlpha), inn: 0, started: true, patchPolicy };
}

/**
 * __ProcChangeAction_Hide @0x203758: v = out - rate; v <= 0 -> alpha 0,
 * Show(0), done. Under `ROP6-B17`, an uninitialized `out === 0` hide fade
 * starts from `curAlpha` (100 default); in `strict-original`, it finishes on
 * Proc #1. Returns {done, alpha, show}.
 */
export function stepRoP6FadeHide(fade, opts = null) {
  if (!fade.started) {
    fade.started = true;
    const curAlpha = Number.isFinite(opts?.curAlpha)
      ? opts.curAlpha
      : (Number.isFinite(fade.curAlpha) ? fade.curAlpha : 100);
    const patchPolicy = resolveFieldAnimPolicy(opts) ?? fade.patchPolicy ?? null;
    if (fade.out === 0 && curAlpha > 0
      && applyRoP6Patch(patchPolicy, 'ROP6-B17', 'field-animation.stepFadeHide', { rate: fade.rate, curAlpha })) {
      fade.out = f32(curAlpha);
    }
  }
  const v = f32(fade.out - fade.rate);
  fade.out = v;
  if (v <= 0) return { done: true, alpha: 0, show: 0 };
  return { done: false, alpha: f32alpha(v), show: 1 };
}

/**
 * __ProcChangeAction_Show @0x2037ac: v = out + rate; v >= 100 -> alpha 100,
 * done. Returns {done, alpha}.
 */
export function stepRoP6FadeShow(fade) {
  const v = f32(fade.out + fade.rate);
  fade.out = v;
  if (v >= 100) return { done: true, alpha: 100 };
  return { done: false, alpha: f32alpha(v) };
}

/**
 * __ProcChangeAction_Change @0x203430: out fades down, inn fades up; when both
 * legs finish, the caller swaps the sprites (main := second, [0x50] := 100,
 * [0x52] := flag @0x20348e-@0x2034b2). Returns {done, alpha, alpha2}.
 */
export function stepRoP6FadeChange(fade) {
  const out = f32(fade.out - fade.rate);
  fade.out = out;
  let r0;
  let alpha;
  if (out > 0) {
    alpha = f32alpha(out);
    r0 = 0;
  } else {
    alpha = 0;
    r0 = 1;
  }
  const inn = f32(fade.inn + fade.rate);
  fade.inn = inn;
  let r3;
  let alpha2;
  if (inn < 100) {
    alpha2 = f32alpha(inn);
    r3 = 0;
  } else {
    alpha2 = 100;
    r3 = 1;
  }
  return { done: r0 !== 0 && r3 !== 0, alpha, alpha2 };
}
