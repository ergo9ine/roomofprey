/** [P4-C29, B-S11] CORRECTION: the ops 20/21 event sprites are drawn by `EventMgr::DrawEffSprite @0x837d4` (EventMgr::PreRender
 *  `bl DrawScreenEffect` @0x8abfc -> `b @0x837d4` @0x83b54), modelled below by `evtSprPos4` / `evtSprUnitOps` / `paintEvtSprUnit565`
 *  over the VM's slots (vm-rop4 drawEffSprite4); tests/rop4-draw-effsprite.test.js replays it against the original. `@0x811ac` is
 *  `EventMgr::DrawBattleFace` (PostRender @0x8a6b8 / DrawBattle @0x89730: the battle faces, ported in battle4.js / battlehost.js);
 *  the `evtSpr*` / `evm394` / `stepEvm3BE` helpers below model that face arm, have no live caller since B-S11 and stay only for
 *  the tests that pin them. The rest of this header predates the correction.
 *
 *  GAME-PACK 4 (RoP4) effect-sprite draws: ops 20/21 event sprites, op93
 *  focus line, op25 eye-play banners (build, no guesses).
 *
 *  Guest authority (all `libroomofprey4.arm32`; words pinned green in
 *  `tests/rop4-sprite-positions.test.js` + fixture
 *  `tests/fixtures/rop4-sprite-positions/positions-map.json`):
 *  - ops 20/21: `SetEffectImage @0x87a0c` -> `LoadEvtSpr @0x81100`
 *    (op20 N=4 `@0x87a48`, one call `@0x87a68`; op21 N=8 `@0x87a84`, two
 *    calls `@0x87aa4/@0x87ac0`); ids img = 1491+t0, def = 1527+t0
 *    (`@0x81150-0x8115c`); draw fn `@0x811ac` via PostRender `@0x8a6b8`
 *    and the battle one-shot `@0x89730`; blits `@0x81328/@0x813bc` ->
 *    `SP_DrawSprite_Res @0xca404`; final X/Y through the c9f2c join
 *    (`@0xca144-0xca170` -> `@0x9e6d4` r2/r3).
 *  - op93: `LoadFocusLine @0x810b4` (`@0x8b9d0`; def 1529 / img 1493
 *    immediates `@0x810d4-0x810e4`; slot `evm+0x2d0`; flag `+0x2ce:=0`;
 *    counter `+0x310:=0`); draw `@0x8373c` via PostRender `@0x8a558`;
 *    blit `@0x837a8` -> `@0xca404`.
 *  - op25: `LoadEyePlay @0x80fbc` (`@0x8b22c`; operand guard `cmp #8
 *    `@0x80fc0`; def 1573+operand; imgBase 1563; slot `evm+0xF8`;
 *    latch `+0xF7:=1`; match `+0x140:=(s16[0x3B0]==operand)`); draw
 *    `@0x819e8` <- `@0x8a730`, calling `@0xc9f2c` DIRECTLY `@0x81aa8`.
 *  - op101 draws NO image (shake amplitude via `SetEffShake @0xa81f8`);
 *    this module has no op101 path by design. op99 has NO case in the
 *    port (`vm-rop4.js` halts on it) and zero reachable sites; this
 *    module adds no case 99 speculatively.
 *
 *  LIVE-WORD CONTRACT (the whole point of this module): every coordinate
 *  origin is CONSTANT-RAM or DEVICE-DERIVED with ZERO immediates, so
 *  every position/child/gate function takes its words as explicit
 *  arguments read by the CALLER at draw time and holds NO coordinate
 *  constants itself — not even the display size. A missing word fails
 *  closed (throws, naming the word + address); the boot hook catches
 *  per record and reports a named skip, never a guessed pixel.
 *
 *  Caller -> word provenance (documented, never hidden):
 *  - display halves (d2/d4/d6/d8, disp = `[glob+#0x98]`): the host's live
 *    view-rect — paint arg -> live canvas -> registry logical (the
 *    dialogue-width precedent, `getGraphics @0x97c1c`). Origin halves
 *    (d2/d4) are structurally 0 on the host paint path (no scroll layer;
 *    the funnel passes zero scroll `@0xa9f10-0xa9f24`, boot paints no
 *    scroll) and are passed explicitly, never hidden in the math.
 *  - ops 20/21 evm words: `s16[evm+0x394]` IS banked as a last-writer
 *    marker (`session.game.evm394`: op60 BattleStart @0x83400, op58
 *    BattleTwo @0x89c34, op67 SetCenterFace @0x7e5b4; op66
 *    SetTextBoxWithFace @0x83134 fails closed on unmodelled gate cells —
 *    see `evm394LiveBase` + evm394-model.md), resolved here against the
 *    LIVE display halves; `s16[evm+0x3BE]` is the boot's render-tick
 *    counter (seed/reset 0, see boot.js); the action-frame extents
 *    (`@0xca02c/@0xca03c` via the s16 leaf `@0xd2818`) ARE now a port source:
 *    `evtSprDefPlacement` reads them from the staged definition resource
 *    (`src/render/rop4/spritedef.js`, def 1527+t0) and feeds them to
 *    `evtSprScreenPos`, so the 24 single/presentable-action-0 event sprites
 *    place on real decoded extents (child `actionByte & 0x1f`). The two
 *    blank-action definitions (df1491_0/def 1527, df1494_0/def 1530 — action 0
 *    is a single 0x7f blank) fail closed BY NAME on the action-index word
 *    (`@0x812c8`), never by absence, so they stay dark honestly; the slot
 *    selectors (`s16[0x3B0]/[0x39A]`) have no port source and the boot hook
 *    fails closed naming them (after the gate permits). The PostRender
 *    gate word `s8[evm+0x320]` DOES have a live source:
 *    `session.game.battleBusy4` (op60 arms 0 @0x834b8, op59 writes 4,
 *    `resolveBattle` writes the 2/3/5/0xff verdicts) — callers read it
 *    live and evaluate the gate BEFORE touching position words.
 *  - op93 gate (`[evm+0x2ce]`, free arm writes 0xff): the VM banks
 *    `focusLine{load}` per op93 — last-load wins, free/absent reads
 *    0xff. op93 child counter (`[evm+0x310]`, ++ per draw): the boot
 *    hook's live paint counter (byte-wrapped like the native).
 *  - op25 latch (`[evm+0xF7]`) + match (`[evm+0x140]`): the VM banks
 *    `battleCheck{applied,battleId,match}` — applied IS the F7 latch
 *    (guard/skip -> false), match IS the 0x140 cell. `[evm+0x10C]`,
 *    the banner-switch word, and the `[0x138]` bump condition have no
 *    port source — callers MUST fail closed naming them.
 *
 *  Pack-4 rule throughout: pixels expand via `expandStagedChild`'s
 *  DEFAULT key-only alpha (black `0x0000` OPAQUE, `SDKImage+0x2c`) and
 *  composite by skipping alpha-0 source bytes — shared code with the
 *  popup hook (`compositePopupIcon` / `countRop4PaintedPixels`), never a
 *  sibling transparent-black rule.
 *
 *  Pure: records in, frozen records out. No DOM, no VM import, no pixels
 *  viewed (counts/dims/ids only).
 */

import {
  effectCgAssetForImage,
  eyePlayCgAssets,
  expandStagedChild,
} from './images.js';
import {
  compositePopupIcon,
  countRop4PaintedPixels,
} from './itempopup.js';
import { spriteDefPresentableFrame } from './spritedef.js';
import { Gfx } from './uigfx.js';
import { spDrawEff } from './uisprite.js';
import { Fb565 } from './ui565.js';
import { fillRectColor4 } from './prim565.js';
import { rop4WideBox } from './wide-anchor.js';
import { buildRoP4TimerHud, paintRoP4TimerHud } from './timerhud.js';
import {
  ROP4_BATTLE_POSTRENDER_STATES,
  compositeBattlePostRender,
  rop4BattlePostRenderArm,
} from './battle.js';

function fail(what, msg) {
  throw new RangeError(`rop4 effect-sprites: ${what} ${msg}`);
}

function needInt(v, what) {
  if (!Number.isInteger(v)) fail('live-word', `${what} must be an integer, got ${String(v)}`);
  return v;
}

/** Signed 16-bit view of a live halfword (native `ldrsh`). */
function s16(v, what) {
  needInt(v, what);
  const u = v & 0xffff;
  return u >= 0x8000 ? u - 0x10000 : u;
}

/** Unsigned 16-bit view of a live halfword (native `ldrh`). */
function u16(v, what) {
  needInt(v, what);
  return v & 0xffff;
}

/** Signed 8-bit view of a live byte (native `ldrsb`). */
function s8(v, what) {
  needInt(v, what);
  const u = v & 0xff;
  return u >= 0x80 ? u - 0x100 : u;
}

/** Require one named live word on an object (fail-closed, address-named). */
function liveWord(obj, key, addr, what) {
  const v = obj?.[key];
  if (!Number.isInteger(v)) {
    fail('live-word', `${what} ${key} missing (native ${addr} — read it live, never baked)`);
  }
  return v;
}

/* ---------------- live display struct (disp = [glob+#0x98]) ----------------
 *
 *  Pack 4's display halfwords are device-queried (`nativeInitDisplay
 *  @0xdbf34`). The host equivalent is the live view size: explicit paint
 *  arg -> live canvas -> registry logical fallback (the dialogue live-W
 *  precedent). No dimension literal lives in this module.
 */

/**
 * Read the live display size. Precedence: explicit paint arg, then live
 * canvas, then the registry logical size passed in as fallback (the
 * caller reads the registry — this module holds no dims).
 */
export function readRoP4DisplayLive(src = {}) {
  const pick = (v) => (Number.isInteger(v) && v > 0 ? v : null);
  const w = pick(src.displayW) ?? pick(src.canvasW) ?? pick(src.fallbackW);
  const h = pick(src.displayH) ?? pick(src.canvasH) ?? pick(src.fallbackH);
  if (w === null || h === null) {
    fail('display-live', `no live view size (arg ${String(src.displayW)}x${String(src.displayH)}, canvas ${String(src.canvasW)}x${String(src.canvasH)}, fallback ${String(src.fallbackW)}x${String(src.fallbackH)} — read display W/H live per paint, getGraphics @0x97c1c, never bake)`);
  }
  return Object.freeze({ w, h });
}

/**
 * Display halves for the position formulas: origin (d2/d4, structurally
 * 0 on the host paint path — no scroll layer; funnel passes zero scroll
 * @0xa9f10-0xa9f24) + live size (d6/d8). Passed explicitly so the math
 * below never hides a constant.
 */
export function displayHalves(live, originX = 0, originY = 0) {
  if (!live || !Number.isInteger(live.w) || !Number.isInteger(live.h)) {
    fail('display-live', 'live view size {w,h} required (readRoP4DisplayLive first)');
  }
  needInt(originX, 'display origin x');
  needInt(originY, 'display origin y');
  return Object.freeze({ d2: originX, d4: originY, d6: live.w, d8: live.h });
}

/* ---------------- ops 20/21 event sprites (@0x811ac) ---------------- */

/** Native draw + record addresses for frame reports (ids, never pixels). */
export const ROP4_EVTSPR_DRAW = Object.freeze({
  draw: '@0x811ac',
  postRender: '@0x8a6b8',
  battleOneShot: '@0x89730',
  blits: Object.freeze(['@0x81328', '@0x813bc']),
  via: '@0xca404',
});

/**
 * `s16[evm+0x394]` last-writer protocol (mirror of `ROP4_EVM394_*` in
 * `src/game/rop4/vm-rop4.js` — identical strings, pinned equal by test so
 * the VM side and this resolver cannot drift; full writer map in
 * `.analysis/rop4/spec-content/evm394-model.md`):
 * - `centre`: plain display centre (`SetTextBoxWithFace @0x83134` via
 *   op66's slot — fail-closed in the VM, named — `BattleStart @0x83400`
 *   via op60, `SetTextBox_BattleTwo @0x89c34` via op58).
 * - `centreFace`: `SetCenterFace @0x7e5b4` via op67 (centre minus 0x4b).
 */
export const EVM394_CENTRE = 'centre';
export const EVM394_CENTRE_FACE = 'centreFace';

/**
 * Resolve the banked `evm+0x394` marker to a live X0 base integer.
 * Equation (task-directed live mapping): `[disp+0xa]` ≡ the live
 * origin-X half (d2) and `[disp+0xe]` ≡ the live width half (d6) of the
 * same `disp = [glob+#0x98]` struct whose +2/+4/+6/+8 halves feed
 * `focusScreenPos`/`eyeScreenPos` — the shape parallel is exact: native
 * focus X is `s16[d+2]+(s16[d+6]>>1)` (`@0x8376c-78`) and every 0x394
 * writer but one stores `s16[disp+0xa]+(s16[disp+0xe]>>1)`. So:
 * `centre` -> `d2+(d6>>1)`; `centreFace` -> `d2-0x4b+(d6>>1)` (the
 * `sub r3,r1,#0x4b @0x7e5ac` formula immediate — part of the pinned
 * words like the eye-play 0x69, never an origin). Both halves required
 * live; an unknown marker (including `undefined`, no writer ran) throws
 * naming `s16[evm+0x394] @0x81218` — never a guessed pixel.
 */
export function evm394LiveBase(marker, halves = {}) {
  const ox = s16(liveWord(halves, 'd2', '@0x7e5a4/@0x83128/@0x833f0/@0x89c08', 'evm394 origin half [disp+0xa]'), 's16[disp+0xa]');
  const w = s16(liveWord(halves, 'd6', '@0x7e5a8/@0x8312c/@0x833ec/@0x89c0c', 'evm394 width half [disp+0xe]'), 's16[disp+0xe]');
  if (marker === EVM394_CENTRE) return ox + (w >> 1);
  if (marker === EVM394_CENTRE_FACE) return ox - 0x4b + (w >> 1);
  fail('live-word', `evm394 writer marker ${String(marker)} unsourced (native s16[evm+0x394] @0x81218 — op60/op58/op67 bank it, op66 fails closed; read it live, never baked)`);
  return 0;
}

/**
 * Screen origin, main variant: X0 = `s16[evm+0x394] + 4*s16[evm+0x3BE]`
 * (`@0x81218/@0x811f4/@0x81230`) -> `[sp+0x08] @0x81304`; Y0 =
 * `s16[disp+8]+s16[disp+4]` (`@0x811dc/@0x811e0/@0x812ac`). The blit adds the
 * action-frame EXTENTS the def supplies, NOT a caller adjustment: `SP_DrawSpriteEff
 * @0xc9f2c` reads the width/height words at `@0xca150`/`@0xca170`
 * (`r2 = X0 + extentX`, `r3 = Y0 + extentY`, `bl @0x9e6d4 @0xca194`), the
 * extents themselves coming from the definition resource bytes via the s16
 * leaf `@0xd2818` (`@0xca02c` width, `@0xca03c` height), and `@0xca044/@0xca048`
 * negating the width when `bFlipX` is set. So `extentX`/`extentY` (the parsed
 * action-0 presentable frame, see `evtSprDefPlacement`) replace the old
 * `frameAdjX/frameAdjY` refusal — `X0`/`Y0` stay LIVE (X0 is now caller `[sp+0x94]`
 * = the already-modelled base; frameadj-chain.md §1). Every word required
 * live; a missing extent throws naming the extent read (`@0xca02c`). A `flipX`
 * word is honoured iff supplied (native `bFlipX` is hardwired 0 for EvtSpr,
 * `SP_DrawSprite_Res @0xca450` — so it is optional here and defaults 0).
 */
export function evtSprScreenPos(words = {}) {
  const evm394 = s16(liveWord(words, 'evm394', '@0x81218', 'X0 base'), 's16[evm+0x394] @0x81218');
  const evm3BE = s16(liveWord(words, 'evm3BE', '@0x811f4', 'X0 stride'), 's16[evm+0x3BE] @0x811f4');
  const d4 = s16(liveWord(words, 'd4', '@0x811e0', 'Y0 display half'), 's16[disp+4] @0x811e0');
  const d8 = s16(liveWord(words, 'd8', '@0x811dc', 'Y0 display half'), 's16[disp+8] @0x811dc');
  const flipX = words.flipX === undefined ? 0 : s8(liveWord(words, 'flipX', '@0xca044', 'bFlipX mirror flag'), 'bFlipX @0xca044');
  const extentX = s16(liveWord(words, 'extentX', '@0xca02c (leaf @0xd2818)', 'action-frame width extent'), 'extentX @0xca02c');
  const extentY = s16(liveWord(words, 'extentY', '@0xca03c (leaf @0xd2818)', 'action-frame height extent'), 'extentY @0xca03c');
  return Object.freeze({ x: evm394 + 4 * evm3BE + (flipX ? -extentX : extentX), y: d8 + d4 + extentY });
}

/**
 * The extents arm: from a parsed sprite definition
 * (`parseRoP4SpriteDef(bytes)`, `src/render/rop4/spritedef.js`), the frame the
 * action presents — the first NON-BLANK frame (the `0x7f` skip at `@0xc9ffc`
 * issues no blit), giving `extentX`/`extentY` (`@0xca02c/@0xca03c`), the raw
 * `actionByte` and the child index (`actionByte & 0x1f` @0xca00c). EvtSpr's
 * default action index is `mov lr,#0 @0x812c8`, so `actionIdx` defaults to 0.
 *
 * Fail-closed BY NAME (not by absence): when the action holds no presentable
 * frame — exactly the two definitions whose action 0 is a single `0x7f` blank,
 * def 1527 (image df1491_0) and def 1530 (image df1494_0) — this throws naming
 * the action-index word (`@0x812c8`) that the port has no source for, so those
 * two stay dark HONESTLY and no sprite is placed by a guessed extent. The op25
 * banners and the frame-init map sliver likewise stay failing closed on their
 * own words (`[0x10C] @0x819ec` / `MapSetBack @0x94b0c`), handled by the
 * existing gates, not here.
 *
 * Returns `Object.freeze({ extentX, extentY, actionByte, child })` — the words
 * `evtSprScreenPos` (extents) and `evtSprChildIndex` (actionByte) consume.
 */
export function evtSprDefPlacement(parsedDef, actionIdx = 0) {
  const f = spriteDefPresentableFrame(parsedDef, actionIdx);
  if (f === null) {
    fail('action-index', `sprite def presents no frame in action ${actionIdx} (every frame is the 0x7f blank, @0xc9ffc) — needs the action-index word (EvtSpr mov lr,#0 @0x812c8, no port source), never placed by a guessed extent`);
  }
  return Object.freeze({ extentX: f.extentX, extentY: f.extentY, actionByte: f.actionByte, child: f.child });
}

/**
 * Child index: action-data signed byte & `0x1f` (`@0xca00c` via `@0x9ad80`
 * `@0xca018` from res `[slot+#0x44]`; cursor+6/frame `@0xca090`).
 * Fail-closed at the native count gate (`@0xca19c-@0xca1ac`): a child
 * past the staged count throws naming it.
 */
export function evtSprChildIndex(actionByte, childCount) {
  const idx = s8(needInt(actionByte, 'action byte @0xca018'), 'action byte @0xca018') & 0x1f;
  needInt(childCount, 'staged child count @0xca19c');
  if (idx < 0 || idx >= childCount) {
    fail('child-gate', `child ${idx} (action byte ${String(actionByte)} & 0x1f @0xca00c) outside the staged count ${childCount} (count gate @0xca19c — never guessed past it)`);
  }
  return idx;
}

/**
* PostRender record gate `@0x8a6b8`: draws iff `s8[evm+0x320]` is NOT in
 * {0,1,4,5} (`@0x8a690-@0x8a6ac`). Required live; true = draw, false =
 * the gate says no (caller paints nothing). The battle one-shot
 * `@0x89730` (kill `0xff @0x89758`) is a separate arm, not this gate.
 *
 * The {0,1,4,5} arm is NOT a dead refusal anymore: the native routes those
 * states to `DrawBattle @0x89604` (`bl @0x8a6f0`) — the battle painter hook
 * `compositeBattlePostRender` (./battle.js, re-exported below) replaces the
 * old "paint nothing" arm. This gate stays the EVT-SPR gate exactly as the
 * native @0x8a6b8 site: it refuses {0,1,4,5} because DrawBattle takes the
 * frame there, never because the frame is blank.
 */
export function evtSprPostRenderGate(sprState320) {
  const s = s8(needInt(sprState320, 's8[evm+0x320] @0x8a690 (PostRender gate — read it live)'), 's8[evm+0x320]');
  return s !== 0 && s !== 1 && s !== 4 && s !== 5;
}

/* ---------------- battle PostRender arm (DrawBattle @0x89604) ------------ */

/**
 * Re-exported battle painter hook + arm from `./battle.js` (the module owns
 * the reader/plan/paint; this file owns the seam). The boot caller replaces
 * its old `{0,1,4,5}` refusal with:
 *
 *   if (rop4BattlePostRenderArm(session.game.battleBusy4)) {
 *     battlePaint = compositeBattlePostRender(composite, { w, h, battle, frame, assets });
 *   } else if (!evtSprPostRenderGate(session.game.battleBusy4)) {
 *     evtSpr = null;
 *   } else { ...ops 20/21 event sprite... }
 *
 * `compositeBattlePostRender` reads the plan (reader-decided), paints the
 * letterbox / faces / text back / gauge / fade, and never decides a verdict.
 */
export { ROP4_BATTLE_POSTRENDER_STATES, compositeBattlePostRender, rop4BattlePostRenderArm };

/**
 * Step the Draw-side `s16[evm+0x3BE]` animation counter by the NORMAL arm
 * (`+1 iff s16 <= 4`, `addle/strhle @0x81704-08`, saturating at 5): the
 * host calls this once per frame that reaches the event-sprite hook, from
 * the BattleStart/reset seed 0 (`strh 0 @0x83394`). NOT modelled here: the
 * facing-anim decrement arm (`-1 iff >= -4`, `strhge @0x81790-94`,
 * selected by unmodelled `[0x31d] == 1`) and the per-iteration decrement
 * (`strh @0x81514`) — named residual, see evm394-model.md.
 */
export function stepEvm3BE(counter3BE) {
  const s = s16(needInt(counter3BE, 's16[evm+0x3BE] @0x81708 (Draw-side step — seed/reset 0 only)'), 's16[evm+0x3BE] @0x81708');
  return s <= 4 ? s + 1 : s;
}

/* ---------------- op93 focus line (@0x8373c) ---------------- */

export const ROP4_FOCUS_DRAW = Object.freeze({
  draw: '@0x8373c',
  postRender: '@0x8a558',
  blit: '@0x837a8',
  via: '@0xca404',
  asset: 'df1493_0',
});

/**
 * Screen centre, device-derived: X = `s16[d+2]+(s16[d+6]>>1)` ->
 * `[sp+0x08]` (`@0x8376c-@0x83778`); Y = `s16[d+4]+(s16[d+8]>>1)` ->
 * `[sp+0x0c]` (`@0x8377c-@0x83790`); disp = `[glob+#0x98] @0x83758`.
 * Zero immediates — every half required live.
 */
export function focusScreenPos(halves = {}) {
  const d2 = s16(liveWord(halves, 'd2', '@0x8376c', 'focus X display half'), 's16[d+2] @0x8376c');
  const d6 = s16(liveWord(halves, 'd6', '@0x83774', 'focus X display half'), 's16[d+6] @0x83774');
  const d4 = s16(liveWord(halves, 'd4', '@0x8377c', 'focus Y display half'), 's16[d+4] @0x8377c');
  const d8 = s16(liveWord(halves, 'd8', '@0x83780', 'focus Y display half'), 's16[d+8] @0x83780');
  return Object.freeze({ x: d2 + (d6 >> 1), y: d4 + (d8 >> 1) });
}

/**
 * Record gate: PostRender draws `@0x8373c @0x8a558` iff `[evm+0x2ce]`
 * != 0xff (`@0x8a544-@0x8a54c`); the free arm (`FreeFocusLine @0x80a6c`)
 * writes 0xff. The caller passes the live latch (last `focusLine{load}`
 * wins; free/absent reads 0xff). True = draw.
 */
export function focusRecordGate(flag2CE) {
  const f = needInt(flag2CE, '[evm+0x2ce] @0x8a544 (focus record gate — read it live)');
  return (f & 0xff) !== 0xff;
}

/**
 * Child: counter byte `[evm+0x310]` (slotptr `[sp+0x04]`, ++ per draw
 * `@0x837ac-@0x837b8` — the caller owns the increment). Fail-closed
 * past the staged count.
 */
export function focusChildIndex(counter310, childCount) {
  const idx = needInt(counter310, 'counter [evm+0x310] @0x837ac') & 0xff;
  needInt(childCount, 'staged child count');
  if (idx >= childCount) {
    fail('child-gate', `focus child ${idx} ([evm+0x310] @0x837ac) outside the staged count ${childCount} — never guessed past it)`);
  }
  return idx;
}

/* ---------------- op25 eye-play (@0x819e8) ---------------- */

export const ROP4_EYE_DRAW = Object.freeze({
  draw: '@0x819e8',
  arm: '@0x8a730',
  direct: '@0x81aa8',
  via: '@0xc9f2c',
});

/**
 * Both position arms (path by `[evm+0x140] @0x81a08-@0x81a10`):
 * - main (`[0x140]==0`): X = `u16[d+2]+u16[d+6]-0x69` -> `[sp+0x0c]`
 *   (`@0x81a28-@0x81a3c`); Y = `u16[d+4]+0x11+(s16[d+8]>>1)` ->
 *   `[sp+0x10]` (`@0x81a20-@0x81a34`).
 * - alt (`[0x140]!=0 @0x81b0c`): X = `u16[d+2]+0x69`, Y =
 *   `u16[d+2]+0x36+(s16[d+6]>>1)` (`@0x81b18-@0x81b28`).
 * The 0x69/0x11/0x36 offsets are formula immediates (part of the
 * pinned words), not origins — origins stay live halves only.
 */
export function eyeScreenPos(halves = {}) {
  const match = liveWord(halves, 'match140', '@0x81a08', 'path cell [evm+0x140]');
  const d2 = liveWord(halves, 'd2', '@0x81a28/@0x81b18', 'eye X display half');
  const d6 = liveWord(halves, 'd6', '@0x81a2c/@0x81b20', 'eye X display half');
  if (match !== 0) {
    return Object.freeze({ x: u16(d2, 'u16[d+2] @0x81b18') + 0x69, y: u16(d2, 'u16[d+2] @0x81b20') + 0x36 + (s16(d6, 's16[d+6] @0x81b24') >> 1), arm: 'alt' });
  }
  const d4 = liveWord(halves, 'd4', '@0x81a20', 'eye Y display half');
  const d8 = liveWord(halves, 'd8', '@0x81a24', 'eye Y display half');
  return Object.freeze({ x: u16(d2, 'u16[d+2] @0x81a28') + u16(d6, 'u16[d+6] @0x81a2c') - 0x69, y: u16(d4, 'u16[d+4] @0x81a20') + 0x11 + (s16(d8, 's16[d+8] @0x81a24') >> 1), arm: 'main' });
}

/**
 * Record gates, both required: caller gate `[evm+0xF7]!=0`
 * (`@0x8a520-@0x8a528` -> `@0x8a728` -> `@0x819e8 @0x8a730`) AND draw
 * gate `[evm+0x10C]!=0` (`@0x819ec-@0x81a04`). True = draw; either zero
 * = the gate says no. A missing word throws naming it.
 */
export function eyeRecordGate(cells = {}) {
  const f7 = liveWord(cells, 'flagF7', '@0x8a520', 'caller latch [evm+0xF7]');
  const c10c = liveWord(cells, 'cell10C', '@0x819ec', 'draw gate [evm+0x10C]');
  return f7 !== 0 && c10c !== 0;
}

/**
 * Child: slot `evm+0xF8` (`@0x81a5c` -> c9f2c r2) + frame counter
 * `[evm+0x138]` (conditional bump `@0x81ab8-@0x81ad8`). Fail-closed
 * past the staged count.
 */
export function eyeChildIndex(slots = {}) {
  const slot = liveWord(slots, 'slotF8', '@0x81a5c', 'eye slot [evm+0xF8]');
  const frame = liveWord(slots, 'frame138', '@0x81ab8', 'eye frame counter [evm+0x138]');
  const childCount = liveWord(slots, 'childCount', '@0x81ac0', 'staged child count (bump-condition arm)');
  const idx = needInt(slot, 'slot [evm+0xF8] @0x81a5c') + needInt(frame, 'frame [evm+0x138] @0x81ab8');
  if (idx < 0 || idx >= childCount) {
    fail('child-gate', `eye child ${idx} (slot ${String(slot)} + frame ${String(frame)} @0x81a5c/@0x81ab8) outside the staged count ${childCount} — never guessed past it)`);
  }
  return idx;
}

/* ---------------- staged-pixel resolution (pack-4 rule) ---------------- */

/**
 * Resolve one staged effect-sprite child against a loaded CG pixel map:
 * frozen `{asset, child, w, h, rgba, key}` — ids, dims, and the pack-4
 * RGBA expansion (never a view). Fail-closed on unstaged assets
 * (`effectCgAssetForImage` throws) or absent children.
 */
function resolveStagedSpriteChild(cgPixelMap, asset, child, what) {
  if (!cgPixelMap || typeof cgPixelMap.get !== 'function') {
    fail('resolve', `${what}: cgPixelMap must be a Map from loadScenePixels`);
  }
  const doc = cgPixelMap.get(asset);
  if (!doc) fail('resolve', `${what}: pixel asset ${asset} not loaded (cg group under-fetched?)`);
  const staged = (doc.children ?? [])[child];
  if (!staged) fail('resolve', `${what}: ${asset} has no staged child ${child}`);
  return Object.freeze({
    asset,
    child,
    w: staged.w,
    h: staged.h,
    key: '0xF81F via expandStagedChild (transparentIndex; pack-4 black 0x0000 opaque)',
    rgba: expandStagedChild(staged),
  });
}

/** ops 20/21: image id (op20 t0 / op21 slot/slot2) -> staged asset. */
export function resolveEvtSprChild(cgPixelMap, imageId, child) {
  return resolveStagedSpriteChild(cgPixelMap, effectCgAssetForImage(imageId), child, 'evt-spr');
}

/** op93: img 1493 -> `df1493_0` (effectCgAssetForImage(2)). */
export function resolveFocusChild(cgPixelMap, child) {
  const want = effectCgAssetForImage(2);
  if (want !== ROP4_FOCUS_DRAW.asset) {
    fail('resolve', `focus asset moved to ${want} (pin says ${ROP4_FOCUS_DRAW.asset})`);
  }
  return resolveStagedSpriteChild(cgPixelMap, want, child, 'focus-line');
}

/**
 * op25: operand {0,1,8} -> staged banner pair `[slot0, slot1]`
 * (`eyePlayCgAssets`; slot0 `df1572_0` always). Anything else fails
 * closed (guard no-ops 9+, 2..7 unobserved).
 */
export function resolveEyeRow(cgPixelMap, operand, slotIdx, child) {
  const pair = eyePlayCgAssets(operand);
  if (slotIdx !== 0 && slotIdx !== 1) fail('resolve', `eye-play slot ${String(slotIdx)} is not a staged row (0/1)`);
  return resolveStagedSpriteChild(cgPixelMap, pair[slotIdx], child, 'eye-play');
}

/* ---------------- composite + describe (shared pack-4 path) ---------------- */

/**
 *  Composite a resolved effect sprite into an ImageData-like target
 *  (`{data, width, height}`): key-only alpha (alpha-0 source skipped,
 *  pack-4 black-opaque), clipped to bounds. Delegates to the audited
 *  popup composite — one compositing path for the whole pack. Returns
 *  frozen `{painted, placedAt, clipped, anchor}`.
 *
 *  [H9/V2-WIDE] {x,y} IS THE ANCHOR WORD — the coordinate the native caller
 *  hands the 0x12 chain (for the sprite joins the anchor already carries the
 *  def extents @0xca150/@0xca170, see `evtSprScreenPos`/`focusScreenPos`/
 *  `eyeScreenPos`/`rop4-sprite-positions`); the engine CENTRES the footprint
 *  on it (`GrpMgr::DrawImageRotateClip @0x9e49c` bakes the leaf anchor
 *  `mov r3,#0x12 @0x9e5c0`/`mov ip,#0x12 @0x9e618`; `SDKGraphics::drawRegion
 *  @0x682a4` subtracts `subne sl,r3,sl,asr #1 @0x6835c` (x -= w>>1) and
 *  `subne r1,r1,sb,asr #1 @0x68368` (y -= h>>1); rule + per-arm addresses in
 *  `./wide-anchor.js` and `.analysis/rop4/audit/H9-wide.md`). So `placedAt`
 *  is the CENTRED top-left (`rop4WideBox`), and `anchor` echoes the word the
 *  callers' reports pin. The anchor-9 family (room bg @0xa943c, popup
 *  kind-3 @0x95ba4, timer digits @0x9257c) is TOP-LEFT by construction and
 *  must keep using `compositePopupIcon` directly (boot kind-3 does).
 */
/** [P4-C29] LoadEvtSpr @0x81100: definition `t0 + 0x5f7` (@0x81154 / @0x81158), image `t0 + 0x5d3` (@0x81150 / @0x8115c). */
export const ROP4_EVTSPR_DEF_BASE = 0x5f7;
export const ROP4_EVTSPR_IMG_BASE = 0x5d3;
/** [P4-C29] DrawEffSprite, its one caller and its blit (frame receipts). */
export const ROP4_DRAW_EFFSPRITE = Object.freeze({ draw: '@0x837d4', arm: '@0x8abfc', blit: '@0x83944' });

const evtS16 = (v) => ((v & 0xffff) << 16) >> 16;

/**
 * [P4-C29] DrawEffSprite's position switch: `ldrsb r2,[slot+0x7ca]` @0x8382c, `cmp r2,#8; addls pc,pc,r2,lsl #2` @0x83830-@0x83834 over
 * the camera view `[[_cGVar]+0x98]` (+0xa x, +0xc y, +0xe w, +0x10 h), the sums stored u16 and passed s16. Cases: 0 (x, y) @0x83a14,
 * 1 (x + w, y) @0x83a30, 2 (x, y + h) @0x83a5c, 3 (x + w, y + h) @0x83a88, 4 (x + (w >> 1), y + (h >> 1)) @0x83aac, 5 (x + (w >> 1), y)
 * @0x83ad0, 6 (x + (w >> 1), y + h) @0x83afc, 7 (x, y + (h >> 1)) @0x83b20, 8 (x + w, y + (h >> 1)) @0x83860 (halves of s16 w / h, `asr
 * #1`). Any other case (negative or > 8: `addls` is unsigned) keeps `prev`, the X / Y of the previous drawn slot in this call, (0, 0)
 * for the first (`str r3(0),[sp,#0x1c]` / `[sp,#0x20]` @0x83804 / @0x83808). Run on the original: t3 4 / 5 / 7 draw on screen at
 * (180, 120) / (180, 0) / (18, 120) for the view (18, 0, 324, 240), slot 0 and slot 1 alike (no `lr` is read).
 */
export function evtSprPos4(pos, view, prev = { x: 0, y: 0 }) {
  const { x, y, w, h } = view;
  switch (pos) {
    case 0: return { x: evtS16(x), y: evtS16(y) };
    case 1: return { x: evtS16(x + w), y: evtS16(y) };
    case 2: return { x: evtS16(x), y: evtS16(y + h) };
    case 3: return { x: evtS16(x + w), y: evtS16(y + h) };
    case 4: return { x: evtS16(x + (evtS16(w) >> 1)), y: evtS16(y + (evtS16(h) >> 1)) };
    case 5: return { x: evtS16(x + (evtS16(w) >> 1)), y: evtS16(y) };
    case 6: return { x: evtS16(x + (evtS16(w) >> 1)), y: evtS16(y + h) };
    case 7: return { x: evtS16(x), y: evtS16(y + (evtS16(h) >> 1)) };
    case 8: return { x: evtS16(x + w), y: evtS16(y + (evtS16(h) >> 1)) };
    default: return { x: prev.x, y: prev.y };
  }
}

/**
 * [P4-C29] The black covers that bound the event sprites natively, as fill leaves (`{ op: 'fill', x, y, w, h, rgb: 0 }`): first
 * `GameFrame::PreRender`'s out-of-frame fills after EventMgr::PreRender (@0x96664-@0x966a4: (frameX + frameW, frameY, lcdW - frameW,
 * lcdH) when frameW != lcdW; @0x966b8-@0x966e8: (frameX, frameY + frameH, lcdW, lcdH - frameH) when frameH != lcdH), then
 * `EventMgr::PostRender`'s tail `Map::DrawTape @0xa9608` (@0x8a66c): viewW < frameW -> half = ((frameW - viewW) << 15) >> 16, (frameX,
 * frameY, half, frameH) and (frameX + frameW - half, frameY, half + 2, frameH); viewH < frameH -> (frameX, frameY, frameW, half) and
 * (frameX, frameY + frameH - half, frameW, half). The port's event layer draws neither (U-B11-2), so the sprite unit carries them.
 * @param {object} fx the camera cells (viewW / viewH, frameX / frameY / frameW / frameH)
 * @param {{w:number,h:number}} lcd the graphics size ([g+0x20] / [g+0x24])
 */
export function evtSprCoverOps(fx, lcd) {
  if (!Number.isInteger(lcd?.w) || !Number.isInteger(lcd?.h)) throw new TypeError("rop4 effect-sprites: the graphics size is required ([g+0x20] / [g+0x24], read live)");
  const fr = { x: fx.frameX | 0, y: fx.frameY | 0, w: fx.frameW | 0, h: fx.frameH | 0 };
  const fill = (x, y, w, h) => ({ op: 'fill', x, y, w, h, rgb: 0 });
  const ops = [];
  if (fr.w !== lcd.w) ops.push(fill(fr.x + fr.w, fr.y, lcd.w - fr.w, lcd.h));
  if (fr.h !== lcd.h) ops.push(fill(fr.x, fr.y + fr.h, lcd.w, lcd.h - fr.h));
  const vw = evtS16(fx.viewW);
  const vh = evtS16(fx.viewH);
  if (vw < fr.w) {
    const half = ((fr.w - vw) << 15) >> 16;
    ops.push(fill(fr.x, fr.y, half, fr.h));
    ops.push(fill(fr.x + fr.w - half, fr.y, half + 2, fr.h));
  }
  if (vh < fr.h) {
    const half = ((fr.h - vh) << 15) >> 16;
    ops.push(fill(fr.x, fr.y, fr.w, half));
    ops.push(fill(fr.x, fr.y + fr.h - half, fr.w, half));
  }
  return ops;
}

/**
 * [P4-C29] One frame of DrawEffSprite as leaf calls: per draw of the VM's record (vm-rop4 drawEffSprite4, slot order) the position
 * (evtSprPos4 at the live camera view), then `SP_DrawSprite(spr, action, 0, &frame, x, y, 0x12)` @0x83944 = `SP_DrawSpriteEff(...,
 * 0x12, -1, -1, flip 0)` (@0xca4bc-@0xca508), the verified `spDrawEff` player (uisprite.js); after the leaves, the covers
 * (evtSprCoverOps). The leaves equal the original's draw list (tests/rop4-draw-effsprite.test.js).
 * @param {object} p
 * @param {{slot:number, sprite:number, action:number, frame:number, pos:number}[]} p.draws the VM's frame record
 * @param {object} p.fx the camera cells (viewX / viewY / viewW / viewH, frameX / frameY / frameW / frameH)
 * @param {(sprite:number) => ({ def: object, gbm: (child:number, sub:number) => object } | null)} p.resOf the loaded resource of a
 *   sprite (definition 1527 + t0 and the image handle of its single relative image), or null while it is not loaded
 * @param {{w:number,h:number}} p.lcd the graphics size ([g+0x20] / [g+0x24]; boot passes ROP4_ROOM_LCD): required, no display literal here
 * @returns {{ ops: object[], draws: object[], missing: number[], unpainted: string[] }} `ops` = Gfx leaf records (uigfx.js) then the
 *   fills; `draws` = the record with `def`, `x`, `y`; `missing` = sprites without a loaded resource (not drawn); `unpainted` = draws
 *   the player refused (the scaled 90 / 270 degree leaf `rot2` paints since A-01: ui565.js drawRegionRotateScaled)
 */
export function evtSprUnitOps({ draws, fx, resOf, lcd }) {
  const view = { x: fx.viewX, y: fx.viewY, w: fx.viewW, h: fx.viewH };
  const ops = [];
  const placed = [];
  const missing = [];
  const unpainted = [];
  let prev = { x: 0, y: 0 };
  for (const d of draws) {
    const at = evtSprPos4(d.pos, view, prev);
    prev = at;
    const def = `df${ROP4_EVTSPR_DEF_BASE + d.sprite}_0`;
    placed.push({ slot: d.slot, sprite: d.sprite, def, action: d.action, frame: d.frame, pos: d.pos, x: at.x, y: at.y });
    const res = resOf(d.sprite);
    if (!res) { missing.push(d.sprite); continue; }
    const g = new Gfx();
    try {
      spDrawEff(g, res.def, res.gbm, d.action, 0, { value: d.frame }, at.x, at.y, -1, -1, false);
    } catch (error) {
      unpainted.push(`${def} action ${d.action} frame ${d.frame}: ${String(error?.message ?? error).slice(0, 120)}`);
      continue;
    }
    for (const o of g.ops) ops.push(o);
  }
  if (placed.length > 0) ops.push(...evtSprCoverOps(fx, lcd));
  return { ops, draws: placed, missing, unpainted };
}

/**
 * [P4-C29] Paint a sprite unit (evtSprUnitOps) on a 565 surface `{ w, h, px }` (prim565.js): the region / scaled / rotate /
 * scaled-rotate leaves with their alpha and blend slot (as the event presenter paints them), the fills opaque.
 * @param {(rec:string, child:number) => object} imageOf the prepared 565 image of a container child (ui565.js prepareImage)
 * @returns {{ parts: number, fills: number, skipped: number }} `skipped` is kept for the boot receipt; every leaf paints (A-01)
 */
export function paintEvtSprUnit565(surface, ops, imageOf) {
  const fb = new Fb565(surface.w, surface.h, surface.px);
  let parts = 0;
  let fills = 0;
  for (const op of ops) {
    if (op.op === 'fill') {
      fillRectColor4(surface, op.x, op.y, op.w, op.h, (op.rgb | 0xff000000) >>> 0);
      fills += 1;
      continue;
    }
    if (op.op !== 'region' && op.op !== 'region2' && op.op !== 'rot' && op.op !== 'rot2') throw new RangeError(`rop4 effect-sprites: no ${op.op} leaf in a sprite unit`);
    fb.alpha = op.alpha;
    fb.blendMode = op.mode;
    const img = imageOf(op.rec, op.child);
    if (op.op === 'region') fb.drawRegion(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.anchor);
    else if (op.op === 'rot') fb.drawRegionRotate(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.anchor);
    else if (op.op === 'rot2') fb.drawRegionRotateScaled(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.pctW, op.pctH, op.anchor);
    else fb.drawRegionScaled(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.pctW, op.pctH, op.anchor);
    fb.alpha = 0xff;
    fb.blendMode = 0;
    parts += 1;
  }
  return { parts, fills, skipped: 0 };
}

export function compositeEffectSprite(target, sprite, { x, y } = {}) {
  if (!sprite || !Number.isInteger(sprite.w) || !Number.isInteger(sprite.h)
    || (!(sprite.rgba instanceof Uint8ClampedArray) && !(sprite.rgba instanceof Uint8Array))) {
    fail('composite', 'resolved sprite with {w,h,rgba} required (resolve* first)');
  }
  if (!Number.isInteger(x) || !Number.isInteger(y)) {
    fail('composite', 'integer x/y required (reversed origin passed explicitly — never baked)');
  }
  const box = rop4WideBox(x, y, { w: sprite.w, h: sprite.h });
  const done = compositePopupIcon(target, sprite, { x: box.x, y: box.y });
  return Object.freeze({ ...done, anchor: Object.freeze({ x, y }) });
}

/** Re-export the paint predicate (one predicate for the whole pack). */
export { countRop4PaintedPixels };

/* ---------------- in-game stopwatch HUD (@0x92214 PostRender slot) ------- */

/**
 * PostRender seam for the in-game stopwatch HUD. The room painter calls this
 * AFTER the effect sprites and BEFORE the text — the native order: the timer
 * runs from `EventMgr::PostRender` (`bl @0x8a748` / `@0x8a898`) and
 * `GameFrame::PostRender` (`bl @0x9653c`) after the room/effect draw.
 *
 * The caller supplies the LIVE words (`w`/`h` from the live view, the
 * `remainingMs` clock read, the `show`/`run` gates, the live strip geometry)
 * and the resolved staged rasters in `assets` (`{frame:{w,h,rgba},
 * strip:{w,h,rgba}}` — the sprite child + the digit strip). This module never
 * names an asset id and never bakes a device size: a missing word or raster
 * fails closed in `timerhud.js` (a labelled fallback is not a decode).
 *
 * @returns frozen {visible, plan, receipt}; a gated frame (show/run 0) plans
 *   nothing and the receipt scores 0.
 */
export function compositeTimerHudPostRender(target, words = {}) {
  const plan = buildRoP4TimerHud(words);
  const receipt = paintRoP4TimerHud(target, plan, words.assets);
  return Object.freeze({ visible: plan.visible, plan, receipt });
}

/**
 * Describe one effect-sprite draw (assertable record, never pixels):
 * family/op/asset/child/origin/position plus the pinned native arm.
 */
export function describeEffectSpriteDraw(draw = {}) {
  for (const k of ['family', 'op', 'asset', 'child', 'x', 'y', 'draw', 'arm']) {
    if (draw[k] === undefined || draw[k] === null) fail('describe', `draw ${k} required`);
  }
  return Object.freeze({
    family: draw.family,
    op: draw.op,
    asset: draw.asset,
    child: draw.child,
    at: Object.freeze({ x: draw.x, y: draw.y }),
    draw: draw.draw,
    arm: draw.arm,
    position: draw.position ?? 'reversed origin, read live (see effect-sprites.js header)',
    key: '0xF81F via expandStagedChild (transparentIndex; pack-4 black 0x0000 opaque)',
  });
}
