/** Pack-6 (회색도시 2) effect + sprite + talent + QTE stages.
 *
 * Provenance (main binary `.analysis/rop6/native/assets/guest/
 * libmyst2.original.4a6c17d3.arm32`; record `.analysis/rop6/audit/N-field.md`).
 * Every address re-derived THIS round. Round 3 (K-draw) settled the ORDER of
 * the stages and the shared `cGameSprite` frame path; this module settles
 * WHAT each stage draws and from where.
 *
 * GameEffectManager (`bl` sites inside `IngameMain::Draw @0x17631d`:
 * Draw(0) @0x17635c, Update @0x17637c, Draw(1) @0x176384):
 * - `GameEffectManager::Draw(int level) @0x155434`: `cmp r1,#1; bls` —
 *   level>1 returns; walks the list `[mgr + (level+5)*8]` (@0x15543c:
 *   r5=level+5, `ldr r4,[r0,r5,lsl#3]`) = TWO linked lists at mgr+0x28
 *   (phase 0, BEHIND the field layer's chars) and mgr+0x30 (phase 1, in
 *   FRONT); each node calls obj vtbl+0xc Draw (@0x155450).
 * - `PlayEffect_CoverIn(i,i,i) @0x155b54` / `CoverOut @0x155aec`: gate
 *   `0x1555c8(level=1|0)`, `new GameEffectObj_Cover (0x48)` @0x155b74,
 *   ctor @0x14ca54, `__Set(s8 a1, s16 a2)` @0x14cf94, AddEffectObj(level)
 *   @0x155758. Cover::Draw @0x14bccd dispatches a 2-entry fn table by
 *   `state>>1` (@0x14bcd4/@0x14bcd8): states {0,1} -> __Draw_Dummy
 *   @0x14bbc8 (bx lr, paints NOTHING), state 2+ -> __Draw_Covered @0x14bcf4
 *   = graphics vtbl+0x9c fill (r1=0, r2=0xff000000 OPAQUE BLACK, r3=0) =
 *   full-target black. OP167/168 (vm.js 'cover', 808+758 shipped) drive it;
 *   the VM parks until the host resolves (round 3 census).
 * - `PlayEffect_QuickScrollLine @0x155ba4` (op163, 44) / `FocusLine
 *   @0x1557e1` (op164/180, 65+89) create 0x30/0x18-byte objects holding a
 *   cGameSprite* and draw it via `GameUtilDraw::DrawSprite @0x19ff10`
 *   (`cGameSprites::Draw` path of K-draw): FocusLine::Draw @0x14be60 places
 *   it at the VIEWBOX CENTRE — screen size @0x1d88d0 then `sbfx r2,[#1,#0x10]`
 *   /2 @0x14be86/@0x14be92 — QuickScrollLine::Draw @0x14beb0 places it at
 *   its OWN float x/y @+0x14/+0x18 (`vcvt.s32; sxth` @0x14bed4-@0x14bf00).
 *   SETTLED (round 10): the per-subtype {set,data} tables are the statics
 *   `FocusLine::s_arRscData @0x9538c4` (10 entries) and
 *   `QuickScrollLine::s_arRscData @0x953940` (8 entries), filled at runtime
 *   by `InitResourceDataTable @0x14d739-7a` / `@0x14c7d1-@0x14c800`
 *   (immediate stores — read the values there):
 *   FocusLine = [(55,0),(56,0),(57,0),(58,0),(59,0),(60,0),(55,1),(56,1),
 *   (57,1),(61,0)]; QuickScrollLine = [(49,0),(49,0),(48,0),(48,0),(50,0),
 *   (50,1),(50,1),(50,0)]. Subtype: FocusLine = 3a+b via
 *   `Init_LoactionPower @0x14d7fc-02` (op164/180 pass a=s16@10, b=s16@8 —
 *   SWAPPED vs operand order `@0x14b47e-82`); QSL = u8(first arg)
 *   (`uxtb @0x14c926`, >7 skips `@0x14c934`); Horizone (op165/166, 568+480)
 *   is ALWAYS subtype 9 = (61,0) (`Init_Horizone @0x14d7e9-ee`).
 *   Shipped subtypes: QSL 0..7 all hit (44); FocusLine 0/1/3/4/5/6/7 (420;
 *   sub-2 ships 0, no 8/9).
 * - `PlayEffect_FlashBack @0x1559c4` (op169, 44) is SPRITELESS: no
 *   s_arRscData exists for it; `Draw @0x14c3b1` builds a scale-100 fx with
 *   colour -1 and alpha = clamp([obj,#0x20] float) 0..255 (`@0x14c3f2-@0x14c414`)
 *   = a fullscreen blend flash. The port plans `{op:'flashback',alpha01}`
 *   (alpha = the host-stepped 0..1 value); the Update ramp is unmodelled.
 * - Gray @0x155d14 / Negative @0x15591c / Blur @0x155cb8 / Blending @0x155a28:
 *   shader-state objects (`cflOpenglGraphics`/GLSL path) — NO Canvas2D
 *   equivalent proven this round -> refused by name when a plan asks.
 *
 * EventSprite (`Singleton<EventSprite>`, DrawFixedSpr @0x15fe38 called from
 * IngameMain::Draw @0x176376, DrawEffSpr @0x16001d from IngameEvent::Draw
 * @0x16565c):
 * - FIXED sprites: three cGameSprite* slots at ES+0x60/0x64/0x68 (loop
 *   `cmp r4,#0xc` @0x15fe72), drawn at the SHARED position s16 ES+0x78/0x7c
 *   (@0x15fe58-@0x15fe68 -> DrawSprite @0x19ff10). Installed by
 *   `SetFixedSpr(s,s,s,s,s,s) @0x1603ec` — the ONLY caller is the op185
 *   installer case (bl @0x14b5a6) and op185 ships 0 instances (census) — so
 *   the fixed-sprite stage is armed-but-empty in the pack.
 *   `LoadPreSprite @0x15fdcd` (op234, 294 instances) fills three PRELOAD
 *   slots ES+0x90/0x94/0x98 via SetSprite (@0x15fdf2-@0x15fdf6); the shipped
 *   corpus calls it as (65535,65535,0) x294 = FREE-only (all three args -1 ->
 *   the `cmp #-1` skips @0x15fde4/@0x15fdfc/@0x15fe14 run FreePreSprite
 *   @0x15fda8 first). Preload never arms pixels in pack 6.
 * - EFFECT sprites: per-slot records; `LoadEffSpr @0x16062c` (op182, 350)
 *   SETTLED (round 10, see `describeRoP6LoadEffSpr`): args (s16 set @0,
 *   s16 data @2, s8 flag @4, s8 slot @5, s8 x% @6, s8 y% @7, s16 e @8) from
 *   the GetWord/GetByte chain `@0x149f12-@0x149f70`; set==4 && data==0 calls
 *   `IngameEvent::SetSkip(0) @0x15f380` first (`@0x14b906-14`); the real
 *   sprite set = SET_09 u16 row (`GetEffSprRealIdx @0x1602d4`, OOR -> -1
 *   via `itett gt @0x1602e8` (cmp count,idx `@0x1602e6`), count via
 *   `GetXlsCount(9) @0x19229c`); position =
 *   div100 percents (`GetEffSprRealPointValue @0x160488`, signed-div100
 *   magic `0x51eb851f @0x1604a2`); e>1 with a <=1-cut sprite arms a fade
 *   (step sdiv 100/e `@0x770818`, `@0x1606e4-@0x16070e`), else scale
 *   u16@+0x3a = 100 (`@0x1606dc`). Shipped: sets 0..59 (set 4 = 135),
 *   datas 0 (328), slots {0,1,2}, x%/y% {0,50,100} (9 grid points), e {0,6}.
 *   op183 ChangeEffSprMot @0x160300 (563) retargets a slot's MOTION
 *   (w1 ∈ {1,2}); op184 DeleteEffSprite @0x160274 (300) frees (exact p5
 *   join, round 3).
 * - DrawEffSpr @0x16001d walks the slot table, draws each live sprite via
 *   DrawSprite @0x19ff10 with `ldrsh r2,[rec,#0x3a]` scale (@0x160088).
 *
 * EventTalent (`EventTalent::DrawHeartBeat @0x15a710`, called from
 * IngameEvent::Draw @0x165634 — NEW stage, no pack-5 counterpart):
 * - `ProcessTalent @0x15a644` gate: state != 0 -> nothing (@0x15a71e).
 * - the heartbeat sprite lives at talent+0x44 (@0x15a722); armed by
 *   `SetHeartBeat(u16 level) @0x15a5a4`: levels 1..4 (`cmp #4; bhi` @0x15a5a6;
 *   level 0 = FREE @0x15a5b2) -> `SetSprite(&talent+0x44, 0x9B=SET 155,
 *   MOTION=level-1, true)` @0x15a5b4-@0x15a5ca; drawn at the VIEWBOX CENTRE:
 *   `GetViewBoxHW @0x19fa84` (viewBox W /2) + `GetViewBoxHHEv @0x19faac`
 *   (@0x15a72a/@0x15a734) -> DrawEventSprite @0x1a0018 with booleans 1/1
 *   (@0x15a73e-@0x15a74c). Set 155 ships: `blobs/sprite.png/1_155.bin` ->
 *   image set 174, 30 images, format 8 (RGBA) ONLY — the new talent art is
 *   one of the two shipped formats (no exotic tbh case).
 * - talent talk text colours: ARGB 0xff535e5f and 0xffacbbbd literals
 *   @0x1a775e-@0x1a776e / @0x1a7796-@0x1a779e (DrawTalkString text passes),
 *   laid out at the talk-box centre `>>1` @0x1a7786/@0x1a7788.
 * - StartTalent @0x15cdb0 (VM ops 142/151/152/153/154 — 76 commands shipped)
 *   sets beat = r2, timeout ints at +0xc/+0x10, state bytes +4=0/+5=5.
 *
 * MiniGame_QTE (`Update @0x1a9b94` / `Draw @0x1a9b4c`, called from
 * IngameMain::Draw @0x176368/@0x17636c — NEW stage):
 * - gate `IsActivated @0x1a9b34` (@0x1a9b50).
 * - FULL-SCREEN DIM: `GameUtilDraw::FillAlphaRect @0x1a057c` with
 *   (r1,r2,r3)=(0,0,0) and level 0x50=80 (@0x1a9b56-@0x1a9b74) — the QTE
 *   stage dims the scene to 80% BLACK while active.
 * - then the active element object (QTE+0x10) vtbl+0xc Draw (@0x1a9b80-
 *   @0x1a9b86). Kinds: Play_Timing @0x1a9c0c (new 0x188 + QTEElementTiming
 *   ctor @0x1a7d74), Play_Slide @0x1a9c8c (0x16c), Play_TabRush @0x1a9d04,
 *   Play_Tab @0x1a9d68, Play_Rush @0x1a9de8, Play_Release @0x1a9e60 — the
 *   VM's qte ops (135..141, 99 commands) arm them.
 * - QTEElementBase::__Draw @0x1a36f8: sprite [obj+0x30] drawn via DrawSprite
 *   @0x19ff10 at its s16 position [obj+0x3c]/[obj+0x40] (@0x1a371e/@0x1a3726),
 *   after the screen box (@0x1a3714); the timer bar sprite [obj+0x20] uses
 *   SetCutIdx-by-progress (@0x1a3744 via @0x1c35c8) + scale via vtbl+0x164.
 * - QTE ART: `QTEElementTiming::__Init @0x1a7b78` builds FIVE
 *   `UIHelper_StateSprite::Init @0x19e1d0` state-sprites ALL on
 *   SET 0xE1 = 225 (@0x1a7c84/@0x1a7cf c/... `movs r1,#0xe1` @0x1a7c84,
 *   @0x1a7cfc, @0x1a7d16, @0x1a7d28, @0x1a7d3c) with adjacent IMAGE pairs
 *   (16,15),(1,0),(4,3),(10,9),(13,12) — widget image-index pairs. Set 225
 *   ships: `blobs/sprite.png/1_225.bin` -> image set 294, 19 images,
 *   formats {1: 2, 8: 17} — again only the two shipped formats.
 *   The per-frame float positions are viewbox percentages (s32->float math
 *   @0x1a7cc4-@0x1a7cea; the divide constant sits at @0x1a7cb4-@0x1a7cb0);
 *   the port models the widget at (x,y) it is given and defaults to the
 *   viewbox centre — exact percentage anchors REFUSED BY NAME.
 */

import { ROP6_FADE_TABLE, roP6FadeRecord } from './fade.js';

/** Talent heartbeat: art set + motion proven above. */
export const ROP6_TALENT_HEARTBEAT_SET = 0x9b; // 155 @0x15a5c8
export const ROP6_TALENT_HEARTBEAT_MAX = 4; // cmp #4; bhi @0x15a5a6
export const ROP6_TALENT_TEXT_COLORS = Object.freeze([0xff535e5f, 0xffacbbbd]); // @0x1a775e / @0x1a7796

/** QTE: dim + art set proven above. */
export const ROP6_QTE_DIM = Object.freeze({ alpha: 0x50, rgb: [0, 0, 0] }); // @0x1a9b5e/@0x1a9b74
export const ROP6_QTE_ELEMENT_SET = 0xe1; // 225 @0x1a7c84
export const ROP6_QTE_KINDS = Object.freeze(['timing', 'slide', 'tabRush', 'tab', 'rush', 'release']); // @0x1a9c0c..@0x1a9e60

/** Eff-spr percent placement: GetEffSprRealPointValue @0x160488. */
export function roP6EffSprPoint(viewW, viewH, pctX, pctY) {
  return { x: Math.trunc((viewW * pctX) / 100), y: Math.trunc((viewH * pctY) / 100) };
}

/**
 * FocusLine subtype table: 10 {set,data} pairs = `s_arRscData @0x9538c4`
 * as filled by `InitResourceDataTable @0x14d739-7a` (immediate stores;
 * verified store-by-store). Row 9 = the Horizone row (`Init_Horizone
 * @0x14d7e8` calls `__SetSubType(9) @0x14d7ee-90`).
 */
export const ROP6_FOCUSLINE_SUBTYPES = Object.freeze([
  [55, 0], [56, 0], [57, 0], [58, 0], [59, 0],
  [60, 0], [55, 1], [56, 1], [57, 1], [61, 0],
]);

/**
 * QuickScrollLine subtype table: 8 {set,data} pairs = `s_arRscData
 * @0x953940` as filled by `InitResourceDataTable @0x14c7d1-@0x14c800`.
 */
export const ROP6_QUICKSCROLLLINE_SUBTYPES = Object.freeze([
  [49, 0], [49, 0], [48, 0], [48, 0], [50, 0], [50, 1], [50, 1], [50, 0],
]);

/** FocusLine subtype for op164/180 operands: 3*s16@10 + s16@8 (a/b SWAPPED
 *  vs operand order @0x14b47e-82, combined 3a+b @0x14d7fc-02). */
export function roP6FocusLineSubtype(s16at8, s16at10) {
  return 3 * s16at10 + s16at8;
}

/** Resolve a FocusLine subtype to {set,data} (null when OOR — the engine
 *  has no bound check in `__SetSubType @0x14d7ac`; shipped 0/1/3/4/5/6/7,
 *  sub-2 ships 0). */
export function roP6FocusLineRes(sub) {
  if (!Number.isInteger(sub) || sub < 0 || sub >= ROP6_FOCUSLINE_SUBTYPES.length) return null;
  const [set, data] = ROP6_FOCUSLINE_SUBTYPES[sub];
  return { set, data };
}

/** Resolve a QuickScrollLine first-arg byte to {set,data} (null when the u8
 *  exceeds 7 — the engine skips the sprite `@0x14c92a-34`). */
export function roP6QuickScrollLineRes(u8arg0) {
  const sub = (Number.isInteger(u8arg0) ? u8arg0 : 0) & 0xff; // uxtb @0x14c926
  if (sub > 7) return null;
  const [set, data] = ROP6_QUICKSCROLLLINE_SUBTYPES[sub];
  return { set, data };
}

/**
 * SET_09 (64 rows x 4B): op182 set -> real sprite set
 * (`GetEffSprRealIdx @0x1602d4` reads sxth[row*4], bound = GetXlsCount(9)).
 */
export const ROP6_EFFSPR_SETMAP = Object.freeze([
  400, 399, 401, 439, 440, 441, 442, 443, 444, 398, 525, 526, 519, 520, 521, 522,
  523, 524, 615, 616, 723, 986, 970, 944, 945, 946, 947, 948, 949, 950, 951, 952,
  953, 954, 955, 956, 957, 958, 959, 960, 961, 962, 963, 964, 965, 966, 967, 968,
  969, 897, 1014, 1015, 1019, 1017, 1018, 1018, 1018, 1014, 1015, 1019, 1025, 1026, 1027, 1062,
]);

/**
 * op182 set -> real sprite set (`GetEffSprRealIdx @0x1602d4`): -1 when
 * set >= count (`cmp count,idx @0x1602e6`, `itett gt @0x1602e8` falls to the
 * `movw r0,#0xffff` leg) or set < 0 (device reads OOB — refused by name).
 */
export function roP6EffSprRealIdx(set) {
  if (!Number.isInteger(set) || set < 0 || set >= ROP6_EFFSPR_SETMAP.length) return -1;
  return ROP6_EFFSPR_SETMAP[set];
}

/**
 * Describe one op182 LoadEffSpr command (`@0x149f12` chain + `LoadEffSpr
 * @0x16062c`, pure). `args` = the 12 command bytes (s16 set @0, s16 data
 * @2, s8 flag @4, s8 slot @5, s8 x% @6, s8 y% @7, s16 e @8); @10-11 are
 * NEVER read (no stage-1/2 consumer — the stage-2 slot is DEAD (u32 slot
 * 120 = 0x2897 `@0x149058`, never dispatched: stage-1 `@0x149f12-7e` never
 * branches to `@0x148e62`); 350-site census: -1 x200, 0 x85, 20 x32, 10 x27,
 * 4 x5, 8 x1 — authored dead bytes, ignored).
 * `cutCount` = the resolved (set,data) sprite's cut count (drives the fade
 * leg; pass null when unresolvable -> the scale-100 leg is assumed and
 * noted). Positions are div100 view percents (`@0x160488`).
 * @returns {{slot,set,data,realSet,x,y,flag,fade:{armed,step}|{armed:false},scale,skipCall,notes[]}}.
 */
export function describeRoP6LoadEffSpr(args, viewW, viewH, cutCount) {
  const notes = [];
  const at = (o) => (args && args.length > o ? args[o] : 0);
  const s16 = (o) => {
    const v = at(o) | (at(o + 1) << 8);
    return v >= 0x8000 ? v - 0x10000 : v;
  };
  const s8 = (o) => {
    const v = at(o);
    return v >= 0x80 ? v - 0x100 : v;
  };
  const set = s16(0);
  const data = s16(2);
  const flag = s8(4);
  const slot = s8(5);
  const pctX = s8(6);
  const pctY = s8(7);
  const e = s16(8);
  const realSet = roP6EffSprRealIdx(set);
  if (realSet < 0) notes.push(`effspr-set-OOR:${set} (GetEffSprRealIdx @0x1602d4 -> -1)`);
  const p = roP6EffSprPoint(viewW, viewH, pctX, pctY);
  const skipCall = set === 4 && data === 0; // SetSkip(0) @0x15f380 via @0x14b906-14
  let fade = { armed: false };
  let scale = 100;
  if (cutCount === null || cutCount === undefined) {
    notes.push('effspr-cutcount-unknown (scale-100 leg assumed)');
  } else if (cutCount > 1 || e <= 1) {
    scale = 100; // @0x1606ce-@0x1606dc / @0x1606e6 ble
  } else {
    const step = Math.trunc(100 / e); // sdiv 100/e, blx @0x770818 @0x16070a
    fade = { armed: true, step, count: e };
    scale = 0; // [slot,#0x3a] = 0 @0x160706, step stored @0x16070e
  }
  return { slot, set, data, realSet, x: p.x, y: p.y, flag, fade, scale, skipCall, notes };
}

/** Live state object for the two-phase effect manager lists (mgr+0x28 / +0x30,
 *  Draw @0x155434). Kinds with no proven pack-6 Canvas2D geometry carry
 *  `set:null` and plan WITHOUT painting (engine parity: NULL-sprite /
 *  dummy-state early-outs). */
export function createRoP6EffectManager() {
  return {
    lists: [[], []], // phase 0 (behind) / phase 1 (in front)
    add(phase, obj) {
      const p = phase === 1 ? 1 : 0;
      this.lists[p].push(obj);
      return obj;
    },
    /** One op per live object, per phase, in LIST order. */
    plan(phase) {
      const out = [];
      for (const o of this.lists[phase === 1 ? 1 : 0]) {
        switch (o.kind) {
          case 'cover':
            // [p6-FA] the ORIGINAL blob's two-state reading; the THEATER object the device
            // runs (wipe sprites 51-54 + covered-area fills) is render/rop6/cover.js (RC1 F4)
            if (o.covered) out.push({ op: 'cover', rgb: [0, 0, 0], alpha: 100 }); // @0x14bcf4
            else out.push({ op: 'cover-dummy' }); // paints nothing @0x14bbc8
            break;
          case 'focusline':
          case 'focusline-horizone':
          case 'quickscrollline':
            out.push({ op: 'sprite', set: o.set ?? null, data: o.data ?? 0, x: o.x, y: o.y, why: (o.set === null || o.set === undefined) ? 'effect-subtype-OOR' : undefined });
            break;
          case 'focusline-disable':
            out.push({ op: 'focusline-disable' }); // PlayEffect_DisableFocusLine @0x155c58
            break;
          case 'flashback':
            out.push({ op: 'flashback', alpha01: typeof o.alpha01 === 'number' ? o.alpha01 : null }); // spriteless @0x14c3b1
            break;
          case 'gray':
          case 'negative':
          case 'blur':
          case 'blending':
            out.push({ op: 'refused', name: `shadereffect-${o.kind}` }); // GLSL-only path
            break;
          default:
            out.push({ op: 'refused', name: `effect-${o.kind}` });
        }
      }
      return out;
    },
  };
}

/** Install an effect op (from the VM's emitted `k:'effect'`/`k:'cover'`
 *  events) into the manager. `phase` = draw list (1 => front). `args` = the
 *  op's payload bytes. Sets resolve through the subtype tables above
 *  (round 10 — no longer refused). x/y stay null: FocusLine/QSL take no
 *  position operands (`PlayEffect_FocusLine @0x1557e0` /
 *  `PlayEffect_QuickScrollLine @0x155ba4` carry none — placement is the
 *  effect Draw's, untraced). The arm-dedupe gate (`@0x1555c8` kind check,
 *  live-kind re-arm returns 0 `@0x1557f6/@0x155bbc`) is observed, not
 *  modelled — the manager still stacks duplicate adds. */
export function roP6EffectFromOp(op, args, phase = 1) {
  const u16 = (o) => (args && args.length >= o + 2 ? args[o] | (args[o + 1] << 8) : 0);
  const s16 = (o) => {
    const v = u16(o);
    return v >= 0x8000 ? v - 0x10000 : v;
  };
  const s8 = (o) => {
    const v = args && args.length > o ? args[o] : 0;
    return v >= 0x80 ? v - 0x100 : v;
  };
  switch (op) {
    case 167: return { kind: 'cover', dir: 'in', covered: false, phase }; // CoverIn @0x155b54
    case 168: return { kind: 'cover', dir: 'out', covered: true, phase }; // CoverOut @0x155aec
    case 163: { // QSL: subtype = u8(s16@8) @0x14c926 via @0x14b4a0
      const res = roP6QuickScrollLineRes(s16(0));
      return { kind: 'quickscrollline', set: res ? res.set : null, data: res ? res.data : null, x: null, y: null, phase };
    }
    case 164: // FocusLine: subtype = 3*s16@10+s16@8 (a/b swapped @0x14b47e-82)
    case 180: {
      const sub = roP6FocusLineSubtype(s16(0), s16(2));
      const res = roP6FocusLineRes(sub);
      return { kind: 'focusline', set: res ? res.set : null, data: res ? res.data : null, x: null, y: null, phase };
    }
    case 165: { // u8@8==1 -> FocusLine(a=s8@10,b=s8@9) @0x14b96e-80; else disable @0x14b8f8
      if (s8(0) !== 1) return { kind: 'focusline-disable', phase };
      const sub = 3 * s8(2) + s8(1);
      const res = roP6FocusLineRes(sub);
      return { kind: 'focusline', set: res ? res.set : null, data: res ? res.data : null, x: null, y: null, phase };
    }
    case 166: { // u8@8==1 -> Horizone (61,0) @0x14b466-72; else disable @0x14b8f8
      if (s8(0) !== 1) return { kind: 'focusline-disable', phase };
      return { kind: 'focusline-horizone', set: 61, data: 0, x: null, y: null, phase };
    }
    case 169: return { kind: 'flashback', alpha01: null, phase }; // spriteless fullscreen flash @0x14c3b1
    case 174: return { kind: 'gray', enabled: u16(0) === 1, phase }; // @0x155d14; remap |r1-1|==0
    case 173: return { kind: 'negative', phase }; // @0x15591c (cnt 0)
    case 172: return { kind: 'blur', phase }; // @0x155cb8 (cnt 0)
    case 175: return { kind: 'blending', phase }; // @0x155a28 (cnt 0)
    default:
      return null;
  }
}

/** The eff-spr slot table (EventSprite): install op182/183/184 records.
 *  Two install paths: `load(slot, {pctX, pctY, ...})` keeps the set
 *  unresolved (round-9 refusal row @0x149fa2); `install(desc)` takes the
 *  `describeRoP6LoadEffSpr` record whose set resolved through SET_09
 *  (`GetEffSprRealIdx @0x1602d4`) and plans real pixels. Shipped op182
 *  slots are {0,1,2} (350 sites). */
export function createRoP6EffSprTable() {
  const slots = new Map();
  return {
    slots,
    load(slot, { pctX = 50, pctY = 50, layer = 0, fade = 0 } = {}) {
      slots.set(slot, { slot, pctX, pctY, layer, fade, scale: 100, motion: 0 }); // scale @0x1606dc
    },
    install(desc, { layer = 0 } = {}) {
      const d = desc || {};
      slots.set(d.slot, {
        slot: d.slot, set: d.realSet ?? -1, data: d.data ?? 0, x: d.x ?? null, y: d.y ?? null,
        layer, fade: d.fade && d.fade.armed ? { ...d.fade } : null, scale: d.scale ?? 100, motion: 0,
      });
    },
    changeMotion(slot, motion) {
      const s = slots.get(slot);
      if (s) s.motion = motion; // @0x160300
    },
    del(slot) {
      slots.delete(slot); // @0x160274
    },
    plan(viewW, viewH) {
      const out = [];
      for (const s of [...slots.values()].sort((a, b) => a.layer - b.layer || a.slot - b.slot)) {
        if (s.set === undefined || s.set === null) {
          const p = roP6EffSprPoint(viewW, viewH, s.pctX, s.pctY);
          out.push({ op: 'sprite', set: s.set ?? null, x: p.x, y: p.y, motion: s.motion, why: s.set ? undefined : 'effspr-setno-refused(@0x149fa2)' });
        } else {
          out.push({
            op: 'sprite', set: s.set, data: s.data, x: s.x, y: s.y, motion: s.motion, scale: s.scale,
            why: s.set < 0 ? 'effspr-set-OOR(@0x1602d4)' : undefined,
          });
        }
      }
      return out;
    },
  };
}

/** Fade stage plan (EventFade lanes; see fade.js for the byte proof).
 *  `fades` = {0: liveFadeOrNull, 1: liveFadeOrNull} for passes 0/1
 *  (DrawFadeState @0x1609c0 bookends of IngameEvent::Draw @0x16562a/@0x165672). */
export function roP6FadeStageOps(fades) {
  const ops = [];
  for (const pass of [0, 1]) {
    const f = fades && fades[pass];
    if (!f || !f.rec) {
      ops.push({ op: 'fadePass', pass, draw: null });
      continue;
    }
    const rec = f.rec;
    const t = ROP6_FADE_TABLE[rec.op];
    if (!t || t.layer !== pass) {
      ops.push({ op: 'fadePass', pass, draw: null });
      continue;
    }
    // The gate is the LIVE struct state (flag != 0 && level != 0,
    // @0x1609f2-@0x1609fc) — a COMPLETED fade-out still covers the screen
    // (level 100, flag 2) until the next SetFadeState re-arms the layer.
    const active = f.flag !== 0 && f.level !== 0;
    ops.push({
      op: 'fadePass',
      pass,
      draw: active ? { rgb: [rec.c1, rec.c2, rec.c3], alpha: f.level } : null,
    });
  }
  return ops;
}

/** Talent plan: level 0 = free/nothing (@0x15a5b2); 1..4 = set-155 sprite,
 *  motion level-1 (@0x15a5b6-@0x15a5ca), at the viewbox centre
 *  (@0x15a72a/@0x15a734). Gate: ProcessTalent state must be 0 (@0x15a71e). */
export function roP6TalentPlan(level, state, viewW, viewH) {
  if (state !== 0 || !(level >= 1 && level <= ROP6_TALENT_HEARTBEAT_MAX)) return null;
  return {
    op: 'sprite',
    set: ROP6_TALENT_HEARTBEAT_SET,
    motion: level - 1,
    x: Math.trunc(viewW / 2),
    y: Math.trunc(viewH / 2),
  };
}

/** QTE plan: null unless activated (@0x1a9b50); else dim + element sprite op
 *  (art set 225; position supplied by the host model — default centre). */
export function roP6QtePlan(active, element, viewW, viewH) {
  if (!active) return null;
  const ops = [{ op: 'qteDim', ...ROP6_QTE_DIM }];
  if (element) {
    ops.push({
      op: 'sprite',
      set: element.set ?? ROP6_QTE_ELEMENT_SET,
      motion: element.motion ?? 0,
      x: element.x ?? Math.trunc(viewW / 2),
      y: element.y ?? Math.trunc(viewH / 2),
    });
  }
  return ops;
}

/** Fixed-sprite stage (ES+0x60..0x68 @0x15fe38): three slots at the SHARED
 *  position s16 ES+0x78/0x7c. op185 ships 0 instances — the stage is live but
 *  the pack never arms it; a null plan is the byte-faithful answer. */
export function roP6FixedSprPlan(slots, x, y) {
  const out = [];
  for (let i = 0; i < 3; i += 1) {
    const s = slots && slots[i];
    if (s) out.push({ op: 'sprite', set: s.set ?? null, motion: s.motion ?? 0, x, y });
  }
  return out;
}

/**
 * Pure plan for `GameFlashLightEffect::Draw` (`@T 0x1a58d4`, `__CreateLightImage
 * @T 0x1a5a80`, `__CreateSideImage @T 0x1a5ba8`): 256x256 radial cutout
 * (`r <= 80` clear, `80 < r <= 99` linear feather to `#000000`) scaled by
 * `size / 100`, plus aligned blackout `sideTiles` covering `[0..viewW, 0..viewH]`
 * outside the cutout tile. Returns `null` when inactive (`state === -1`).
 */
export function rop6FlashLightPlan(state, viewW = 1280, viewH = 768) {
  if (!state || state.active === false || state.state === -1) return null;
  const size = Number.isFinite(state.size) && state.size > 0 ? Math.trunc(state.size) : 100;
  const tileSize = Math.max(1, Math.trunc((size << 8) / 100));
  const half = tileSize >> 1;
  const cx = Math.trunc(state.cx ?? state.x ?? (viewW >> 1));
  const cy = Math.trunc(state.cy ?? state.y ?? (viewH >> 1));
  const lx = cx - half;
  const ly = cy - half;
  let sx = lx;
  while (sx > 0) sx -= tileSize;
  let sy = ly;
  while (sy > 0) sy -= tileSize;
  const sideTiles = [];
  for (let ty = sy; ty < viewH; ty += tileSize) {
    for (let tx = sx; tx < viewW; tx += tileSize) {
      if (tx === lx && ty === ly) continue;
      sideTiles.push({ x: tx, y: ty, w: tileSize, h: tileSize });
    }
  }
  return {
    op: 'flashLight',
    cx,
    cy,
    size,
    tileSize,
    cutout: {
      x: lx,
      y: ly,
      w: tileSize,
      h: tileSize,
      innerRadius: (80 * tileSize) / 256,
      outerRadius: (99 * tileSize) / 256,
    },
    sideTiles,
  };
}

/** Paint a planned `rop6FlashLightPlan` onto a 2D canvas context. */
export function paintRoP6FlashLight(ctx, plan) {
  if (!ctx || !plan) return 0;
  ctx.save();
  try {
    ctx.fillStyle = '#000000';
    for (const tile of plan.sideTiles) {
      ctx.fillRect(tile.x, tile.y, tile.w, tile.h);
    }
    const { x, y, w, h, innerRadius, outerRadius } = plan.cutout;
    if (typeof ctx.createRadialGradient === 'function') {
      const g = ctx.createRadialGradient(plan.cx, plan.cy, innerRadius, plan.cx, plan.cy, outerRadius);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,1)');
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
    }
    ctx.fillRect(x, y, w, h);
    return plan.sideTiles.length + 1;
  } finally {
    ctx.restore();
  }
}

function unpackFocusRgb(color) {
  if (Array.isArray(color) && color.length >= 3) {
    return [color[0] & 0xff, color[1] & 0xff, color[2] & 0xff];
  }
  if (Number.isInteger(color)) {
    return [(color >>> 16) & 0xff, (color >>> 8) & 0xff, color & 0xff];
  }
  return [0, 0, 0];
}

/**
 * Pure plan for `CameraFocusWithShader::Draw` (`@T 0x19f1e8`,
 * `cMystShaderFocus::ExecuteWithScreen @T 0x2402cc`, fragment shader `@T 0x860598`).
 * Returns `null` when inactive (`state === 0` or `active === false`).
 */
export function rop6CameraFocusPlan(state, viewW = 1280, viewH = 768) {
  if (!state || state.active === false || state.state === 0) return null;
  const big = state.big === true || state.state === 1;
  const cx = Math.trunc(state.cx ?? state.x ?? (viewW >> 1));
  const cy = Math.trunc(state.cy ?? state.y ?? (viewH >> 1));
  const minRadius = Number.isFinite(state.minRadius) ? Math.max(0, state.minRadius) : (big ? 230 : 120);
  const maxRadius = Number.isFinite(state.maxRadius)
    ? Math.max(minRadius + 1, state.maxRadius)
    : Math.max(minRadius + 1, big ? 550 : 360);
  const minAlpha = Math.max(0, Math.min(1, (state.minAlpha ?? 0) / 100));
  const maxAlpha = Math.max(0, Math.min(1, (state.alpha ?? 100) / 100));
  return {
    op: 'cameraFocus',
    cx,
    cy,
    minRadius,
    maxRadius,
    minAlpha,
    maxAlpha,
    rgb: unpackFocusRgb(state.color),
    viewW,
    viewH,
  };
}

/** Paint a planned `rop6CameraFocusPlan` vignette overlay onto a 2D context. */
export function paintRoP6CameraFocus(ctx, plan) {
  if (!ctx || !plan) return 0;
  ctx.save();
  try {
    const [r, g, b] = plan.rgb;
    if (typeof ctx.createRadialGradient === 'function') {
      const grad = ctx.createRadialGradient(plan.cx, plan.cy, plan.minRadius, plan.cx, plan.cy, plan.maxRadius);
      grad.addColorStop(0, `rgba(${r},${g},${b},${plan.minAlpha})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},${plan.maxAlpha})`);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = `rgba(${r},${g},${b},${plan.maxAlpha})`;
    }
    ctx.fillRect(0, 0, plan.viewW, plan.viewH);
    return 1;
  } finally {
    ctx.restore();
  }
}

export { roP6FadeRecord };
