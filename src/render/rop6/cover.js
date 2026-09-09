/** Pack-6 (회색도시 2) cover wipes — `GameEffectObj_Cover`, THEATER build.
 *
 * Provenance: `.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32`
 * (the build the device runs; every address below is a THEATER vaddr). Record:
 * `.analysis/rop6/audit/FA1-field-art.md` (RC1 F4: the port drew only the flat
 * fill of the original blob's two-state Draw and never the wipe sprites 51-54).
 * Proof: `tests/rop6-fa.test.js` replays this model against the THEATER code
 * itself, run under an ARM emulator for every shipped (subtype, speed) pair
 * (`tests/fixtures/rop6-cover/theater-cover-traces.json`, 108 pairs).
 *
 * Script side (opcodes.js, theater numbering): op167 = PlayEffect_CoverIn
 * (stage-2 @0x19b456 -> @0x1a6988), op168 = PlayEffect_CoverOut (@0x19b43e ->
 * @0x1a6920); a = s16@8 ([sp+0x68]), speed = s16@10 ([sp+0x6a]), level 0
 * (`movs r3,#0` @0x19b464 / @0x19b44c).
 *  - CoverIn @0x1a6988: an active cover (IsEffectActivated(kind 1, any level)
 *    @0x1a699a, slot [mgr+8]) makes it a no-op (@0x1a69a0); else a new object
 *    (ctor @0x19d27c), Init(sxtb(a), sxth(speed)) @0x1a69b8, AddEffectObj
 *    @0x1a69c2 (slot [mgr+4+4*kind] = obj, obj+8 = level @0x1a65b4-@0x1a65b6).
 *  - CoverOut @0x1a6920: subtype = a+10 (`adds r6,#0xa` @0x1a6932); an active
 *    cover on the SAME level is re-initialised in place (level compare
 *    @0x1a693c-@0x1a6942, Init @0x1a6974), another level is a no-op, none
 *    active makes a new object like CoverIn.
 *  - The script parks until the VM poll releases it (ScriptPlay::RunOneTickImpl
 *    @0x19881a-@0x198844): no active cover -> released; an active cover ->
 *    released iff its subtype is 20 (`sub.w r3,sb,#0x14` @0x19883c).
 *  - Per frame (IngameMain::Draw @0x1c7890): Map::Draw @0x1c78c4, then
 *    GameEffectManager::Draw(0) @0x1c78d0 (the cover: level 0), the talk layer
 *    (IngameEvent::Draw @0x1c7946), ... GameEffectManager::Update @0x1c78f0,
 *    which runs every object's Update and removes a finished one (+7 != 0,
 *    @0x1a6ad2-@0x1a6ade).
 *
 * Object (0x48 B): +5 subtype (u8), +7 finished, +8 level, +0xa speed,
 * +0xc counter, +0x10 DirPos A {x,y,vx,vy} f32, +0x20 DirPos B, +0x30/+0x34
 * the cGameSprite* A/B, +0x38/+0x40 the update/draw member pointers.
 *  - Init(sub, speed) @0x19d7bc: +0xa = speed, +0xc = 0, +5 = 0xff, then
 *    __ChangeSubType(sub) @0x19d5b8: frees both sprites, `cmp r6,#0x14; bhi`
 *    (unsigned: sub outside 0..20 keeps the ctor's Dummy pair — draws nothing,
 *    never finishes), tbb @0x19d5e6 (table bytes @0x19d5ea), then +5 = sub.
 *  - Normal subtypes (__InitParam_Normal @0x19d2f8): sprite A = SetSprite of
 *    s_arRscData[idx] when both halves >= 0 (@0x19d30c-@0x19d326), DirPos A by
 *    __SetDirPosData(dirX, dirY, speed, viewbox) @0x19cec0; Update_Normal
 *    @0x19d7cc / Draw_Normal @0x19dc8c.
 *  - Subtypes 8 / 18 (__InitParam_HorizontalSide @0x19d384): A = entry 8
 *    (@0x19d396), B = entry 18 (@0x19d3b4), A in the left half box
 *    {0,0,W>>1,H}, B in the right half {W>>1,0,W>>1,H}; dirA = idx==8 ? +1 : -1,
 *    dirB = -dirA (@0x19d3d2-@0x19d3e8). Subtypes 9 / 19 (VerticalSide
 *    @0x19d47c) read entries 9 / 19 (@0x19d48e / @0x19d4ac) = (-1,-1): no
 *    sprite, so Draw_SideType returns at @0x19db2e-@0x19db36 (never shipped).
 *    Update_SideType @0x19d750 / Draw_SideType @0x19db24.
 *  - Subtype 20 (__InitCovered @0x19d574): Draw_Covered @0x19c51c fills the
 *    whole target opaque black (graphics vtbl+0x9c, rect NULL, 0xff000000);
 *    Update_Covered @0x19c518 is `bx lr` (stays until a CoverOut re-inits it).
 *
 * Geometry lives in the 1280x768 design frame (flGetViewBox @0x274b20). The
 * covered-area band is Z = [cflUi+0x9c] (the UI zoom percent; exactly 100 on
 * the 1280 frame — roP6QteScaleFromWidth). Fill rects keep the device's
 * signed extents; a non-positive extent paints nothing here — pixel-neutral:
 * across all 108 shipped (sub, speed) traces no negative-extent rect's mirror
 * reaches the 1280x768 screen (2,172 such rects, 0 visible).
 *
 * NAMED, not modelled: the MoveField nudges Update_Normal makes on the shown
 * field during the first four updates (@0x19d7f8-@0x19d87a; magnitudes
 * 1,2,3,5 for subtypes <= 9 and 5,3,2,1 above, along sign(v)) are RETURNED by
 * `update()` but the lane does not move the live camera (the port releases
 * the cover park on the same tick, so ops after the cover would see a camera
 * the device has not moved yet); the save-data restore PlayEffect_Coverd
 * @0x1a68dc (SetEffect_bySaveData @0x1a6bb4) is not modelled.
 */

const f32 = Math.fround;

/** `s_arRscData @0xa06954` (21 x {s16 set, s16 data}, .bss) as filled by
 *  `InitResourceDataTable @0x19d1f4` (immediate stores; read back from the
 *  emulated call). */
export const ROP6_COVER_RSC = Object.freeze([
  [52, 1], [52, 0], [51, 1], [51, 0], [54, 1], [53, 1], [54, 0], [53, 0], [51, 0], [-1, -1],
  [52, 0], [52, 1], [51, 0], [51, 1], [53, 0], [54, 0], [53, 1], [54, 1], [51, 1], [-1, -1], [-1, -1],
].map((p) => Object.freeze(p)));

/** The fully covered subtype (tbb case 0x14 -> __InitCovered @0x19d574). */
export const ROP6_COVER_COVERED = 20;

/** Opaque black of every cover fill (`mov.w r2,#-0x1000000` @0x19c526 / @0x19d924). */
export const ROP6_COVER_ARGB = 0xff000000;

/** Direction threshold of the Draw legs (literals ±9.9999997e-05 @0x19dd64 /
 *  @0x19dd68 and @0x19dc7c / @0x19dc80). */
const EPS = f32(1e-4);

/** __ChangeSubType tbb @0x19d5e6: Normal subtypes -> [rsc idx, dirX, dirY]
 *  (the movs/mov.w immediates at the case targets @0x19d622-@0x19d746). */
const NORMAL = Object.freeze({
  0: [0, 0, -1], 1: [1, 0, 1], 2: [2, -1, 0], 3: [3, 1, 0],
  4: [4, -1, -1], 5: [5, -1, 1], 6: [6, 1, -1], 7: [7, 1, 1],
  10: [10, 0, -1], 11: [11, 0, 1], 12: [12, -1, 0], 13: [13, 1, 0],
  14: [14, -1, -1], 15: [15, -1, 1], 16: [16, 1, -1], 17: [17, 1, 1],
});

const s8 = (v) => ((v | 0) << 24) >> 24;
const s16 = (v) => ((v | 0) << 16) >> 16;
const sgn = (v) => (v > EPS ? 1 : v < -EPS ? -1 : 0);

/** `GameEffectObjBase::__SetDirPosData @0x19cec0`: per axis, speed > 1
 *  divides the box extent by the frame count (`vdiv` @0x19cf00/@0x19cf04);
 *  dir > 0 starts at the box origin moving +, 0 parks at the centre
 *  (`asr #1` @0x19cf58 / @0x19cf3e), < 0 starts at the far edge moving -. */
function dirPos(dirX, dirY, frames, box) {
  const ex = frames > 1 ? f32(f32(box.w) / f32(frames)) : f32(box.w);
  const ey = frames > 1 ? f32(f32(box.h) / f32(frames)) : f32(box.h);
  const d = { x: 0, y: 0, vx: 0, vy: 0 };
  if (dirX > 0) { d.vx = ex; d.x = f32(box.x); } else if (dirX === 0) { d.vx = 0; d.x = f32(box.x + (box.w >> 1)); } else { d.vx = f32(-ex); d.x = f32(box.x + box.w); }
  if (dirY > 0) { d.vy = ey; d.y = f32(box.y); } else if (dirY === 0) { d.vy = 0; d.y = f32(box.y + (box.h >> 1)); } else { d.vy = f32(-ey); d.y = f32(box.y + box.h); }
  return d;
}

function spriteOf(idx) {
  const p = ROP6_COVER_RSC[idx];
  return p && p[0] >= 0 && p[1] >= 0 ? { set: p[0], data: p[1] } : null;
}

/**
 * One cover object (pure; design-frame geometry). `init(sub, speed)` is
 * Init @0x19d7bc; `draw()` returns this frame's ops (the Draw PMF @0x19c4f4);
 * `update()` steps it once (the Update PMF @0x19c4d0) and returns
 * `{ nudge: {dx,dy} | null }`.
 * Ops: `{op:'sprite', set, data, x, y}` (GameUtilDraw::DrawSprite @0x1f4370,
 * x/y sxth'd) and `{op:'fill', rect:[x,y,w,h] | null (whole target), argb}`.
 */
export function createRoP6Cover({ viewW = 1280, viewH = 768, zoom = 100 } = {}) {
  const vb = { x: 0, y: 0, w: viewW | 0, h: viewH | 0 };
  const Z = zoom | 0;
  const o = {
    sub: 0, fin: 0, level: 0, speed: 0, cnt: 0, kind: 'dummy',
    a: { x: 0, y: 0, vx: 0, vy: 0 }, b: { x: 0, y: 0, vx: 0, vy: 0 }, sprA: null, sprB: null,
  };

  function changeSubType(sub) {
    const u = sub & 0xff;
    if (u === o.sub) return; // `cmp r5,r3; beq` @0x19d5c2-@0x19d5c4
    o.sprA = null; // both sprites freed @0x19d5c6-@0x19d5e0
    o.sprB = null;
    if ((sub >>> 0) > ROP6_COVER_COVERED) return; // `cmp r6,#0x14; bhi` @0x19d5e2-@0x19d5e4 (+5 stays as it was)
    const n = NORMAL[sub];
    if (n) {
      o.kind = 'normal';
      o.sprA = spriteOf(n[0]);
      o.a = dirPos(n[1], n[2], o.speed, vb);
    } else if (sub === 8 || sub === 18) {
      o.kind = 'side';
      o.sprA = spriteOf(8);
      o.sprB = spriteOf(18);
      const dA = sub === 8 ? 1 : -1;
      o.a = dirPos(dA, 0, o.speed, { x: 0, y: 0, w: vb.w >> 1, h: vb.h });
      o.b = dirPos(-dA, 0, o.speed, { x: vb.w >> 1, y: 0, w: vb.w >> 1, h: vb.h });
    } else if (sub === 9 || sub === 19) {
      o.kind = 'side'; // VerticalSide: entries 9/19 are (-1,-1) -> no sprite, nothing drawn
      o.sprA = spriteOf(9);
      o.sprB = spriteOf(19);
    } else {
      o.kind = 'covered'; // subtype 20
    }
    o.sub = u; // `strb r5,[r4,#5]` after every case
  }

  /** `__Draw_CoveredArea(x, y, dirX, dirY) @0x19d8c0`. */
  function coveredArea(ops, x, y, dirX, dirY) {
    const fill = (r) => ops.push({ op: 'fill', rect: r, argb: ROP6_COVER_ARGB });
    let dx = dirX;
    let dy = dirY;
    if (((o.sub - 10) & 0xff) <= 9) { dx = -dx; dy = -dy; } // CoverOut subtypes negate @0x19d8ce-@0x19d8e0
    const W = vb.w;
    const H = vb.h;
    if (dx !== 0 && dy === 0) { // @0x19d8f0-@0x19d90a
      if (dx > 0) fill([0, 0, x - Z, H]); // @0x19d912-@0x19d91e
      else fill([x + Z, 0, W - (x + Z), H]); // @0x19dade-@0x19daea
      return;
    }
    if (dx === 0 && dy !== 0) { // @0x19d93c-@0x19d950
      if (dy > 0) fill([0, 0, W, y - Z]); // `itete gt` @0x19d956-@0x19d976
      else fill([0, y + Z, W, H - (y + Z)]);
      return;
    }
    // Diagonal staircase @0x19d97a-@0x19dadc: bands of Z rows along the edge.
    const half = Math.trunc(Z / 2); // `add r3,r4,r4,lsr#31; asrs #1` @0x19d97a-@0x19d97e
    const y0 = (dy > 0 ? y - half : half + y) - (Z >> 1); // @0x19d98a / @0x19daec then `sub r3,r3,r4,asr#1`
    const flip = (dx > 0 && dy > 0) || (dx < 0 && dy < 0) ? 1 : 0; // [sp+4] @0x19d990-@0x19d994 / @0x19daf6-@0x19dafa
    const base = dx > 0 ? [0, y0, x, Z] : [x, y0, W - x, Z]; // @0x19d99c-@0x19d9b8 / @0x19db08-@0x19db12
    fill(base.slice());
    const bands = (num) => { // ceil(num / Z) via __aeabi_idiv/idivmod @0x19d9d8-@0x19d9f4
      const q = Math.trunc(num / Z);
      return num - q * Z === 0 ? q : q + 1;
    };
    const walk = (count, fp, stepY) => {
      const r = base.slice();
      for (let i = 0; i < count; i += 1) {
        r[1] += stepY;
        if (dx < 0) { r[0] += fp; r[2] = W - r[0]; } else { r[2] += fp; }
        fill(r.slice());
      }
    };
    walk(bands(H - y0), flip ? -Z : Z, Z); // the bands below @0x19da06-@0x19da54
    walk(bands(y0), flip ? Z : -Z, -Z); // the bands above @0x19da8a-@0x19dada
  }

  function drawSpriteAt(ops, spr, p) {
    const x = Math.trunc(p.x); // vcvt.s32.f32 (round toward zero)
    const y = Math.trunc(p.y);
    ops.push({ op: 'sprite', set: spr.set, data: spr.data, x: s16(x), y: s16(y) });
    return { x, y };
  }

  return {
    get sub() { return o.sub; },
    get fin() { return o.fin; },
    get level() { return o.level; },
    set level(v) { o.level = v | 0; },
    get speed() { return o.speed; },
    get cnt() { return o.cnt; },
    get kind() { return o.kind; },
    /** Init(s8 sub, s16 speed) @0x19d7bc. */
    init(sub, speed) {
      o.speed = s16(speed);
      o.cnt = 0;
      o.sub = 0xff;
      changeSubType(s8(sub));
      return this;
    },
    /**
     * [p6-FAN] Restore a snapshotted live state exactly (Continue inside a
     * cover): rebuilds kind/sprites through changeSubType, then overwrites the
     * f32-iterated positions (a/b) and the counter with the snapped floats.
     */
    load(s) {
      o.speed = s16(s.speed);
      o.sub = 0xff;
      changeSubType(s8(s.sub));
      o.cnt = s16(s.cnt);
      o.fin = s.fin ? 1 : 0;
      o.level = s.level | 0;
      o.a = { x: +s.a.x, y: +s.a.y, vx: +s.a.vx, vy: +s.a.vy };
      o.b = { x: +s.b.x, y: +s.b.y, vx: +s.b.vx, vy: +s.b.vy };
      return this;
    },
    /** [p6-FAN] The snapshot `load` restores (JSON-safe). */
    snap() {
      return {
        sub: o.sub, speed: o.speed, cnt: o.cnt, fin: o.fin, level: o.level,
        a: { ...o.a }, b: { ...o.b },
      };
    },
    /** The Draw PMF @0x19c4f4 for this frame (pure). */
    draw() {
      const ops = [];
      if (o.kind === 'covered') { ops.push({ op: 'fill', rect: null, argb: ROP6_COVER_ARGB }); return ops; } // @0x19c51c
      if (o.kind === 'normal') {
        if (!o.sprA) return ops; // `cmp r3,#0; beq` @0x19dc96-@0x19dc98
        const p = drawSpriteAt(ops, o.sprA, o.a);
        coveredArea(ops, p.x, p.y, sgn(o.a.vx), sgn(o.a.vy)); // @0x19dcea-@0x19dd2e
        return ops;
      }
      if (o.kind === 'side') {
        if (!o.sprA || !o.sprB) return ops; // @0x19db2a-@0x19db36
        const da = { x: sgn(o.a.vx), y: sgn(o.a.vy) }; // fp / [sp+0x2c] @0x19db66-@0x19dc78
        const pa = drawSpriteAt(ops, o.sprA, o.a);
        coveredArea(ops, pa.x, pa.y, da.x, da.y);
        const pb = drawSpriteAt(ops, o.sprB, o.b);
        coveredArea(ops, pb.x, pb.y, -da.x, -da.y); // B uses A's NEGATED directions (sl / sb)
        return ops;
      }
      return ops; // Dummy @0x19c3f0
    },
    /** The Update PMF @0x19c4d0: one frame. */
    update() {
      if (o.kind === 'normal') {
        if (o.speed > o.cnt) { // `cmp r1,r3; bgt` @0x19d7d8-@0x19d7da
          let nudge = null;
          if (o.cnt >= 0 && o.cnt <= 3) { // `cmp r3,#3; bhi` @0x19d7f8 + tbb @0x19d7fc
            const lo = s8(o.sub) <= 9; // `ldrsb; cmp r2,#9` @0x19d83a-@0x19d89e
            const m = [lo ? 1 : 5, lo ? 2 : 3, lo ? 3 : 2, lo ? 5 : 1][o.cnt];
            const ax = o.a.vx === 0 ? 0 : (o.a.vx > 0 ? m : -m); // exact-zero compares @0x19d84a-@0x19d8b8
            const ay = o.a.vy === 0 ? 0 : (o.a.vy > 0 ? m : -m);
            nudge = { dx: ax, dy: ay }; // MoveField(field, dx, dy) @0x19d87a ([p6-FAN] the loop applies it to the cam)
          }
          o.a.x = f32(o.a.x + o.a.vx); // @0x19d81a-@0x19d82a
          o.a.y = f32(o.a.y + o.a.vy);
          o.cnt = s16(o.cnt + 1);
          return { nudge };
        }
        if ((o.sub & 0xff) <= 7) changeSubType(ROP6_COVER_COVERED); // `cmp r3,#7; bls` -> ChangeSubType(0x14) @0x19d830
        else o.fin = 1; // `strb #1,[r0,#7]` @0x19d7e2-@0x19d7e6
        return { nudge: null };
      }
      if (o.kind === 'side') {
        if (o.speed > o.cnt) { // @0x19d758-@0x19d75a
          o.a.x = f32(o.a.x + o.a.vx);
          o.a.y = f32(o.a.y + o.a.vy);
          o.b.x = f32(o.b.x + o.b.vx);
          o.b.y = f32(o.b.y + o.b.vy);
          o.cnt = s16(o.cnt + 1);
          return { nudge: null };
        }
        if (((o.sub - 8) & 0xff) <= 1) changeSubType(ROP6_COVER_COVERED); // @0x19d75e-@0x19d766, @0x19d7b6
        else o.fin = 1; // @0x19d768-@0x19d76c
        return { nudge: null };
      }
      return { nudge: null }; // Update_Covered @0x19c518 / Update_Dummy @0x19c3ec: `bx lr`
    },
  };
}

/**
 * The cover lane of `GameEffectManager` + the VM poll, one device frame per
 * `step()`. `push(op, a, speed)` queues an op167/op168 the VM emitted; a queued
 * op is applied only while the previous cover op's park would have released
 * (the @0x19881a poll: no active cover, or its subtype is 20) — the device
 * script cannot reach the next cover op before that, so the wipes keep the
 * device's order ([p6-FAN] the loop's 'cover' park holds until the pre-step
 * poll releases, same as the device; was: the port released same-tick).
 * `step()` = script tick (apply), Draw(0), Update (+ removal of a
 * finished object); it returns `{ ops, nudge, applied, sub, kind, queued }`.
 */
export function createRoP6CoverLane(opts = {}) {
  let active = null;
  const queue = [];
  let last = { ops: [], nudge: null, applied: [], sub: null, kind: null, queued: 0, seg: null };
  // the run the live object draws since its last Init: {id, sub, speed, f = frames drawn - 1}
  // (QA: a frame is matched to the THEATER trace of (sub, speed) by f, never by arrival order)
  let segN = 0;
  let seg = null;
  const gateOpen = () => !active || active.sub === ROP6_COVER_COVERED;
  const apply = (q) => {
    if (q.op === 167) { // CoverIn @0x1a6988
      if (active) return `in:ignored-active:${active.sub}`; // @0x1a699a-@0x1a69a0
      active = createRoP6Cover(opts);
      active.level = 0;
      active.init(s8(q.a), q.speed); // `sxtb r1,r6` @0x1a69b2
      seg = { id: ++segN, sub: active.sub, speed: q.speed, f: -1 };
      return `in:${active.sub}/${q.speed}`;
    }
    const sub = s8(q.a + 10); // CoverOut @0x1a6920: `adds r6,#0xa` + `sxtb` @0x1a6932/@0x1a6956
    if (active) {
      if (active.level !== 0) return `out:ignored-level:${active.level}`; // @0x1a693c-@0x1a6946
      active.init(sub, q.speed); // re-init in place @0x1a6970-@0x1a6974
      seg = { id: ++segN, sub: active.sub, speed: q.speed, f: -1 };
      return `out:reinit:${active.sub}/${q.speed}`;
    }
    active = createRoP6Cover(opts);
    active.level = 0;
    active.init(sub, q.speed);
    seg = { id: ++segN, sub: active.sub, speed: q.speed, f: -1 };
    return `out:${active.sub}/${q.speed}`;
  };
  return {
    /** Queue one VM cover op (167 CoverIn / 168 CoverOut; other ops ignored). */
    push(op, a, speed) {
      if (op !== 167 && op !== 168) return false;
      queue.push({ op, a: s16(a), speed: s16(speed) });
      return true;
    },
    /** One device frame. */
    step() {
      const applied = [];
      while (queue.length && gateOpen()) applied.push(apply(queue.shift()));
      const ops = active ? active.draw() : [];
      if (active && seg) seg.f += 1;
      const segNow = active && seg ? { ...seg } : null;
      const up = active ? active.update() : null;
      if (active && active.fin) { active = null; seg = null; } // GameEffectManager::Update removal @0x1a6ad2-@0x1a6ade
      last = { ops, nudge: up ? up.nudge : null, applied, sub: active ? active.sub : null, kind: active ? active.kind : null, queued: queue.length, seg: segNow };
      return last;
    },
    /** The last stepped frame (ops to paint this frame). */
    view() { return last; },
    /** Whether the VM poll would release a cover park now (@0x19881a). */
    released() { return gateOpen() && queue.length === 0; },
    /** Whether a cover object is live or an op waits (the frame needs the cover art). */
    busy() { return !!active || queue.length > 0; },
    reset() {
      active = null;
      seg = null;
      queue.length = 0;
      last = { ops: [], nudge: null, applied: [], sub: null, kind: null, queued: 0, seg: null };
    },
    /**
     * [p6-FAN] `PlayEffect_Coverd(level) @0x1a68dc` (Continue inside a cover):
     * an active cover -> no-op (return false @0x1a68ec); else a new cover at
     * rest (Init(20, 0) @0x1a6900-@0x1a6904), fully covered, no animation.
     */
    coverd(level = 0) {
      if (active) return false;
      active = createRoP6Cover(opts);
      active.level = level | 0;
      active.init(ROP6_COVER_COVERED, 0);
      seg = { id: ++segN, sub: active.sub, speed: 0, f: -1 };
      return true;
    },
    /** [p6-FAN] The save[0] level (GetEffectSaveData @0x1a64b8): 0 busy, -1 idle. */
    saveLevel() { return this.busy() ? 0 : -1; },
    /** [p6-FAN] JSON-safe lane snapshot (null when idle); see FAN1 §2.4. */
    snapshot() {
      if (!active && queue.length === 0) return null;
      return {
        active: active ? active.snap() : null,
        queue: queue.map((q) => ({ op: q.op, a: q.a, speed: q.speed })),
        seg: seg ? { ...seg } : null,
        segN,
      };
    },
    /** [p6-FAN] Restore a `snapshot()` (false + untouched on malformed input). */
    restore(s) {
      const num = (v) => typeof v === 'number' && Number.isFinite(v);
      const pt = (p) => p && num(p.x) && num(p.y) && num(p.vx) && num(p.vy);
      if (!s || typeof s !== 'object') return false;
      if (s.active !== null && s.active !== undefined) {
        const a = s.active;
        if (!num(a.sub) || (a.sub | 0) !== a.sub || a.sub < 0 || a.sub > ROP6_COVER_COVERED) return false;
        if (!num(a.speed) || !num(a.cnt) || !pt(a.a) || !pt(a.b)) return false;
      }
      if (!Array.isArray(s.queue) || !s.queue.every((q) => q && (q.op === 167 || q.op === 168) && num(q.a) && num(q.speed))) return false;
      if (s.seg !== null && s.seg !== undefined && (!num(s.seg.id) || !num(s.seg.sub) || !num(s.seg.speed) || !num(s.seg.f))) return false;
      active = null;
      queue.length = 0;
      if (s.active) {
        active = createRoP6Cover(opts);
        active.load(s.active);
      }
      for (const q of s.queue) queue.push({ op: q.op, a: s16(q.a), speed: s16(q.speed) });
      seg = s.seg ? { ...s.seg } : null;
      if (num(s.segN)) segN = Math.max(segN, s.segN | 0);
      last = { ops: [], nudge: null, applied: [], sub: active ? active.sub : null, kind: active ? active.kind : null, queued: queue.length, seg: seg ? { ...seg } : null };
      return true;
    },
  };
}
