// SUPERSEDED (not used by the app any more): the battle lane runs as src/game/rop4/battle4.js on the event frame (src/ui/rop4/battlehost.js),
// replayed against the shipped code under Unicorn (tests/rop4-parity-battle.test.js). This reader-decided plan model (DrawBattle states 4 / 5 with a
// teardown slide and fade, an unsourced face slot) is kept only for the legacy pin tests: BattleEnd @0x898ac ends in ReleaseBattle @0x80c88, so
// states 4 / 5 are never drawn natively.
/** GAME-PACK 4 (RoP4) BATTLE DRAW — DrawBattle @0x89604 over the live VM
 *  battle model (reader-decided presentation, never a second verdict).
 *
 *  Native ground (`libroomofprey4.arm32`; words pinned green in
 *  `tests/rop4-battle-draw-faithful.test.js` + spec
 *  `.analysis/rop4/spec-content/battle-draw.md`; every `B/BL` target is
 *  PC+8):
 *  - PostRender @0x8a690-@0x8a6ac reads `s8[evm+0x320]` (battleBusy4) and
 *    routes states {0,1,4,5} to `DrawBattle @0x89604` (`bl @0x8a6f0`);
 *    states 2/3 fall through to `DrawBattleFace @0x8a6b8`,
 *    `DrawTextBackGround @0x8a6c4`, `DrawBattleNameTag` (comps 5/6) and
 *    `DrawBattleGauge @0x8a6e0` (comp 3).
 *  - DrawBattle state machine (jump table @0x8967c, base PC+8 = 0x89684):
 *      state 0 -> DrawBattleBack @0x802c4 letterbox bars, timer 10 -> 0,
 *                 expiry `@0x8969c`: timer 10, battleBusy4 = 1;
 *      state 1 -> DrawBattleFace @0x811ac (sprites 1/2) + DrawBattleGauge
 *                 @0x7f318, timer 10 -> 0, expiry `@0x897b4`: busy = 2,
 *                 SetBattleGaugeMot @0x7ec98;
 *      state 2 -> interactive: face + text back + name tags + gauge;
 *      state 3 -> SetTextBox_BattleTwo dialogue: same draw set;
 *      state 4 -> BattleEnd teardown slide: face with the per-iteration
 *                 `s16[evm+0x3BE]--` @0x81514 + gauge, timer 5 -> 0, expiry
 *                 `@0x89788`: timer 10, busy = 5;
 *      state 5 -> fade FillRect @0x9dc1c, alpha 255 - min(255, 30*[0x31b])
 *                 `@0x89720`, + gauge, timer 10 -> 0, expiry `@0x89738`:
 *                 StopScript @0x847e8 + ReleaseBattle @0x80c88 -> 0xff.
 *  - DrawBattleFace action index selection (`@0x81278-@0x812a4`,
 *    `@0x812d8` add #12): actor [0x31d] == 0 -> player = [0x3b2]+12 iff
 *    gP >= gE else [0x3b4]+12, opponent = [0x39c]; actor == 1 ->
 *    player = [0x3b2]+12, opponent = [0x39c] iff gP >= gE else [0x39e].
 *    BattleStart @0x83320 derives [0x3b2]/[0x3b4] from op60 b1 and
 *    [0x39c]/[0x39e] from b3 (even: +1 / b; odd: b / -1).
 *  - DrawBattleGauge @0x7f318 reads comp 3 and blits via UIInterpreter
 *    @0x49964; SetBattleGaugeMot @0x7ec98 sets its state to param0 + 1.
 *  - Input: onReleasedComponent @0x86480 comps 0x14/0x15 -> battle select
 *    @0x82d60; comp 0x16 -> key release 0x10 @0x861f0. CalcBattleParam
 *    @0x89b44 -> BattleEnd(evm, 20) @0x898ac is the verdict path, owned by
 *    the VM (`session.resolveBattle`), NEVER by this presentation.
 *
 *  This module is the presentation READER over the live cells. It decides
 *  NO verdict and writes NO VM cell: `buildRoP4BattlePlan` is pure data,
 *  `paintRoP4Battle` composites it. Anything the VM does not expose is a
 *  named vm-rop4.js DIFF and the reader/plan fails closed by native cell
 *  name meanwhile (never a guessed pixel). Two cells ARE exposed and read
 *  live: `s8[evm+0x320]` (`session.game.battleBusy4`) and the op60 operand
 *  bank (`battleStart.operands` -> the [0x3b2]/[0x3b4]/[0x39c]/[0x39e] /
 *  [0x39a] derivations BattleStart @0x83320 computes).
 *
 *  HARD RULE honored: no image is ever opened/viewed — ids, counts, bytes.
 */

import { expandStagedChild } from '../../render/images.js';
import { compositePopupIcon, countRop4PaintedPixels } from '../../render/layout-helpers.js';
import { rop4WideBox } from '../../render/wide-anchor.js';
import { spriteDefPresentableFrame } from '../../render/spritedef.js';
import {
  ACHIEVEMENT_BAR_FILL_ASSET,
  ACHIEVEMENT_BAR_HEIGHT,
  ACHIEVEMENT_BAR_MAX_BUDGET,
  ACHIEVEMENT_BAR_TAIL_ASSET,
  buildAchievementBarSegments,
  renderAchievementBar,
} from './achievement.js';

function fail(what, msg) {
  throw new RangeError(`rop4 battle: ${what} ${msg}`);
}

function needInt(v, what) {
  if (!Number.isInteger(v)) fail('cell', `${what} must be an integer, got ${String(v)}`);
  return v;
}

function s8(v, what) {
  needInt(v, what);
  const u = v & 0xff;
  return u >= 0x80 ? u - 0x100 : u;
}

function s16(v, what) {
  needInt(v, what);
  const u = v & 0xffff;
  return u >= 0x8000 ? u - 0x10000 : u;
}

/* ---------------- native addresses (report surface, pinned in the test) -- */

export const ROP4_BATTLE_DRAW = Object.freeze({
  postRender: '@0x8a690',
  drawBattle: '@0x89604',
  jumpTableBase: 0x89684,
  face: '@0x811ac',
  back: '@0x802c4',
  gauge: '@0x7f318',
  gaugeMot: '@0x7ec98',
  nameTag: '@0x7f200',
  textBack: '@0x8450c',
  battleStart: '@0x83320',
  battleEnd: '@0x898ac',
  releaseBattle: '@0x80c88',
  fadeFill: '@0x9dc1c',
  fadeCall: '@0x89720',
  perIteration3BE: '@0x81514',
  blit: '@0xca404',
});

/** PostRender arms: states drawn by DrawBattle (native `bls @0x8a6a4` for
 *  {0,1,4} and `beq @0x8a6ac` for 5) vs the face/text/gauge fall-through. */
export const ROP4_BATTLE_POSTRENDER_STATES = Object.freeze([0, 1, 4, 5]);

/** True iff PostRender @0x8a690 routes this battleBusy4 value to
 *  DrawBattle @0x89604 (the {0,1,4,5} arm). Never a verdict. */
export function rop4BattlePostRenderArm(state) {
  const s = s8(needInt(state, 's8[evm+0x320] @0x8a690 (PostRender battle arm)'), 's8[evm+0x320] @0x8a690');
  return s === 0 || s === 1 || s === 4 || s === 5;
}

/* ---------------- the cells: exposed vs VM DIFF ------------------------- */

/**
 * Native cells the presentation reads, with the port source that serves
 * each. `exposed:true` means the VM already banks it live; `exposed:false`
 * is a vm-rop4.js DIFF that fails closed by name until the VM exposes it
 * (the reader lists it in `missing`, the plan names it at the read site).
 */
export const ROP4_BATTLE_CELLS = Object.freeze({
  state: { cell: 's8[evm+0x320]', addr: '@0x89608/@0x8a690', exposed: true, source: 'session.game.battleBusy4' },
  playerChar: { cell: 's16[evm+0x3b0]', addr: '@0x8341c/@0x81258', exposed: true, source: 'session.game.battleId4' },
  opponentChar: { cell: 's16[evm+0x39a]', addr: '@0x83414/@0x81350', exposed: true, source: 'battleStart.operands[2]' },
  actionBase: { cell: 's16[evm+0x3b2]', addr: '@0x834a0/@0x8129c', exposed: true, source: 'op60 b1 derivation (BattleStart @0x83320)' },
  actionAlt: { cell: 's16[evm+0x3b4]', addr: '@0x834a8/@0x812a4', exposed: true, source: 'op60 b1 derivation' },
  oppActionBase: { cell: 's16[evm+0x39c]', addr: '@0x8342c/@0x812a4', exposed: true, source: 'op60 b3 derivation' },
  oppActionAlt: { cell: 's16[evm+0x39e]', addr: '@0x83480/@0x812a4', exposed: true, source: 'op60 b3 derivation' },
  param0: { cell: 's8[gd+0x2fa]', addr: '@0x833a0', exposed: true, source: 'session.game.paramBytes4[0] (op60 b4) / battleStart operand 4' },
  timer31b: { cell: 's8[evm+0x31b]', addr: '@0x89648/@0x83484', exposed: false, source: 'VM DIFF: per-state draw timer (op60/op59 arm it, DrawBattle decrements)' },
  actor31d: { cell: 's8[evm+0x31d]', addr: '@0x81278', exposed: false, source: 'VM DIFF: speaker/focus selector (SetTextBox_BattleTwo @0x89cec / BattleEnd @0x898e8)' },
  mode3a0: { cell: 's16[evm+0x3a0]', addr: '@0x8304c/@0x834b0', exposed: false, source: 'VM DIFF: 2 == battle mode (op66 gate)' },
  facing31f: { cell: 's8[evm+0x31f]', addr: '@0x811e8/@0x898f4', exposed: false, source: 'VM DIFF: facing flag (BattleEnd writes -1)' },
  offset3BE: { cell: 's16[evm+0x3be]', addr: '@0x811f4/@0x81514', exposed: false, source: 'VM DIFF: sprite-1 X stride (per-iteration -- in state 4)' },
  offset3A8: { cell: 's16[evm+0x3a8]', addr: '@0x81200', exposed: false, source: 'VM DIFF: sprite-2 X stride' },
  gaugePlayer: { cell: 's32[evm+0x34c]', addr: '@0x81284', exposed: false, source: 'VM DIFF: player gauge (gP)' },
  gaugeEnemy: { cell: 's32[evm+0x350]', addr: '@0x81288', exposed: false, source: 'VM DIFF: enemy gauge (gE)' },
  slotPlayer: { cell: 's16[evm+0x3c8+id*0x48]', addr: '@0x82e10/@0xcb014', exposed: false, source: 'VM DIFF: combatant face slot -> def (FaceLoad @0x82e10)' },
  slotOpponent: { cell: 's16[evm+0x3c8+id*0x48]', addr: '@0x82e10/@0xcb014', exposed: false, source: 'VM DIFF: combatant face slot -> def (FaceLoad @0x82e10)' },
  gaugeAnchor: { cell: 'comp-3 uiblob cell', addr: '@0x7f318 (UIInterpreter @0x49964)', exposed: false, source: 'VM DIFF: comp-3 blob anchor (reader anchors on the live centre)' },
});

/** The four combatant fields the op60 bank exposes (derived exactly like
 *  BattleStart @0x83320): b1 -> [0x3b2]/[0x3b4], b3 -> [0x39c]/[0x39e]. */
export function deriveRoP4BattleCells(operands = []) {
  if (!Array.isArray(operands) || operands.length < 5) {
    fail('op60', `op60 needs five bytes [b0,b1,b2,b3,b4], got ${JSON.stringify(operands)}`);
  }
  const [b0, b1, b2, b3, b4] = operands.map((v) => s8(needInt(v, 'op60 byte'), 'op60 byte'));
  const even = (v) => v % 2 === 0;
  return Object.freeze({
    playerChar: b0,
    opponentChar: b2,
    actionBase: even(b1) ? b1 + 1 : b1,
    actionAlt: even(b1) ? b1 : b1 - 1,
    oppActionBase: even(b3) ? b3 + 1 : b3,
    oppActionAlt: even(b3) ? b3 : b3 - 1,
    param0: b4,
  });
}

/**
 * Pure reader over the session's battle model. Reads ONLY live values (no
 * writes): `game.battleBusy4` / `game.battleId4` and the latest
 * `battleStart` effect's op60 operands. Every unexposed native cell is
 * named in `missing` (a vm-rop4.js DIFF), and stays `null` here so a plan
 * that needs it fails closed by cell name — never a guessed pixel.
 *
 * Optional live keys the VM may bank later (each flips `missing` to
 * sourced when present): `game.battleTimer4`, `game.battleActor4`,
 * `game.battleMode4`, `game.battleFacing4`, `game.battle3BE4`,
 * `game.battle3A84`, `game.battleGauge4 = {player, enemy}`,
 * `game.battleSlots4 = {charId: def}`.
 */
export function readRoP4BattleModel(session) {
  const game = session?.game ?? {};
  const state = s8(needInt(game.battleBusy4, 's8[evm+0x320] (read it live, never baked)'), 's8[evm+0x320]');
  const playerChar = s16(needInt(game.battleId4, 's16[evm+0x3b0] (read it live, never baked)'), 's16[evm+0x3b0]');
  const effects = Array.isArray(session?.effects) ? session.effects : [];
  const start = [...effects].reverse().find((e) => e?.type === 'battleStart');
  const derived = start ? deriveRoP4BattleCells(start.operands) : null;
  const slots = game.battleSlots4 && typeof game.battleSlots4 === 'object' ? game.battleSlots4 : {};
  const gauge = game.battleGauge4 && typeof game.battleGauge4 === 'object' ? game.battleGauge4 : {};
  const model = {
    state,
    playerChar,
    opponentChar: derived ? derived.opponentChar : null,
    actionBase: derived ? derived.actionBase : null,
    actionAlt: derived ? derived.actionAlt : null,
    oppActionBase: derived ? derived.oppActionBase : null,
    oppActionAlt: derived ? derived.oppActionAlt : null,
    param0: Number.isInteger(game.paramBytes4?.[0]) ? game.paramBytes4[0] & 0xff : (derived ? derived.param0 : null),
    playerDef: Number.isInteger(slots[playerChar]) ? slots[playerChar] : null,
    opponentDef: Number.isInteger(slots[derived?.opponentChar]) ? slots[derived.opponentChar] : null,
    timer31b: Number.isInteger(game.battleTimer4) ? game.battleTimer4 & 0xff : null,
    actor31d: Number.isInteger(game.battleActor4) ? game.battleActor4 & 0xff : null,
    mode3a0: Number.isInteger(game.battleMode4) ? game.battleMode4 & 0xffff : null,
    facing31f: Number.isInteger(game.battleFacing4) ? game.battleFacing4 & 0xff : null,
    offset3BE: Number.isInteger(game.battle3BE4) ? game.battle3BE4 & 0xffff : null,
    offset3A8: Number.isInteger(game.battle3A84) ? game.battle3A84 & 0xffff : null,
    gaugePlayer: Number.isInteger(gauge.player) ? gauge.player : null,
    gaugeEnemy: Number.isInteger(gauge.enemy) ? gauge.enemy : null,
  };
  const missing = [];
  for (const [key, def] of Object.entries(ROP4_BATTLE_CELLS)) {
    if (def.exposed) continue;
    const v = model[key];
    if (v === null) missing.push(`${key} (${def.cell} ${def.addr})`);
  }
  if (derived === null) missing.push('op60 bank (no live battleStart effect -> [0x3b2]/[0x3b4]/[0x39c]/[0x39e] unsourced)');
  return Object.freeze({ ...model, missing: Object.freeze(missing), exposed: Object.freeze(['state', 'playerChar', 'opponentChar', 'actionBase', 'actionAlt', 'oppActionBase', 'oppActionAlt', 'param0']) });
}

/* ---------------- action index selection (@0x81278-@0x812a4) ------------ */

/**
 * The two action indices DrawBattleFace @0x811ac presents for one draw,
 * EXACTLY per the native selection (actor [0x31d], gP vs gE):
 *  - actor 0: gP >= gE -> player [0x3b2]+12, opponent [0x39c];
 *             gP <  gE -> player [0x3b4]+12, opponent [0x39c];
 *  - actor 1: gP >= gE -> player [0x3b2]+12, opponent [0x39c];
 *             gP <  gE -> player [0x3b2]+12, opponent [0x39e].
 */
export function selectRoP4BattleActions(battle = {}) {
  const actor = s8(needInt(battle.actor31d, 's8[evm+0x31d] @0x81278 (battle focus selector)'), 's8[evm+0x31d] @0x81278');
  const gp = needInt(battle.gaugePlayer, 's32[evm+0x34c] @0x81284 (player gauge gP)');
  const ge = needInt(battle.gaugeEnemy, 's32[evm+0x350] @0x81288 (enemy gauge gE)');
  const base = s16(needInt(battle.actionBase, 's16[evm+0x3b2] @0x8129c'), 's16[evm+0x3b2]');
  const alt = s16(needInt(battle.actionAlt, 's16[evm+0x3b4] @0x812a4'), 's16[evm+0x3b4]');
  const oppBase = s16(needInt(battle.oppActionBase, 's16[evm+0x39c] @0x812a4'), 's16[evm+0x39c]');
  const oppAlt = s16(needInt(battle.oppActionAlt, 's16[evm+0x39e] @0x812a4'), 's16[evm+0x39e]');
  const ge_ = gp >= ge;
  if (actor === 0) {
    return Object.freeze({
      actor,
      player: ge_ ? base + 12 : alt + 12,
      opponent: oppBase,
    });
  }
  if (actor === 1) {
    return Object.freeze({ actor, player: base + 12, opponent: ge_ ? oppBase : oppAlt });
  }
  fail('actor', `s8[evm+0x31d] == ${actor} is not a battle focus (0 or 1 only — 2 is select/teardown @0x8755c/@0x898e8)`);
  return null;
}

/* ---------------- the gauges helper (comp 3) ---------------------------- */

/**
 * The battle gauge (comp 3, `DrawBattleGauge @0x7f318`, state param0 + 1
 * from `SetBattleGaugeMot @0x7ec98`) planned through the pack's staged
 * gauge-strip painter (`buildAchievementBarSegments` — the df2186_0 fill /
 * df2187_0 tail strips staged by e05a380 and wired by 38ac708, the pack's
 * ONE gauge primitive). The comp-3 uiblob anchor has no port source
 * (named VM DIFF), so the port anchors on the live centre; the reader
 * decides the budget from the two gauge cells, never the paint.
 */
export function planRoP4BattleGauge(battle = {}, { w, h } = {}) {
  needInt(w, 'plan gauge display w');
  needInt(h, 'plan gauge display h');
  const gp = needInt(battle.gaugePlayer, 's32[evm+0x34c] @0x81284 (player gauge gP)');
  const ge = needInt(battle.gaugeEnemy, 's32[evm+0x350] @0x81288 (enemy gauge gE)');
  const param0 = s8(needInt(battle.param0, 's8[gd+0x2fa] @0x833a0 (op60 b4)'), 'param0');
  const total = gp + ge;
  const scalar = total > 0 ? Math.trunc((gp * 100) / total) : 0;
  const anchorX = (w >> 1) - (ACHIEVEMENT_BAR_MAX_BUDGET >> 1);
  const anchorY = (h >> 1) + 0x36;
  const bar = buildAchievementBarSegments({ scalar, total: 100, anchorX, anchorY });
  return Object.freeze({
    family: 'gauge',
    comp: 3,
    state: param0 + 1,
    native: ROP4_BATTLE_DRAW.gauge,
    setMot: ROP4_BATTLE_DRAW.gaugeMot,
    via: '@0x49964',
    player: gp,
    enemy: ge,
    scalar,
    total,
    anchor: Object.freeze({ x: anchorX, y: anchorY }),
    anchorSource: 'VM DIFF comp-3 uiblob cell (@0x7f318); reader anchors on the live centre',
    bar,
    fillAsset: ACHIEVEMENT_BAR_FILL_ASSET,
    tailAsset: ACHIEVEMENT_BAR_TAIL_ASSET,
  });
}

/* ---------------- the per-state plan ----------------------------------- */

/** Native per-state draw set + timers (spec battle-draw.md §2 table). */
export const ROP4_BATTLE_STATES = Object.freeze({
  0: Object.freeze({ name: 'BattleStart_Init', draws: ['back'], timer: 10, next: 1, target: '0x8969c' }),
  1: Object.freeze({ name: 'BattleStart_FaceIn', draws: ['face', 'gauge'], timer: 10, next: 2, target: '0x897b4' }),
  2: Object.freeze({ name: 'Battle_Interactive', draws: ['face', 'textBack', 'nameTag', 'gauge'], timer: null, next: null, target: null }),
  3: Object.freeze({ name: 'Battle_Dialogue', draws: ['face', 'textBack', 'nameTag', 'gauge'], timer: null, next: null, target: null }),
  4: Object.freeze({ name: 'BattleEnd_TeardownSlide', draws: ['face', 'gauge'], timer: 5, next: 5, target: '0x89788' }),
  5: Object.freeze({ name: 'BattleEnd_FadeOut', draws: ['fade', 'gauge'], timer: 10, next: 255, target: '0x89738' }),
  255: Object.freeze({ name: 'Battle_Released', draws: [], timer: null, next: null, target: null }),
});

/** Letterbox bar height (DrawBattleBack @0x802c4, `40 - min(40, [0x31b]<<3)`). */
export function rop4BattleLetterboxBarH(timer31b) {
  const t = s8(needInt(timer31b, 's8[evm+0x31b] @0x802f0 (letterbox bar)'), 's8[evm+0x31b]');
  const t8 = Math.max(0, t) << 3;
  return 40 - Math.min(40, t8);
}

/** Fade alpha (FillRect @0x9dc1c, `255 - min(255, 30*[0x31b])` @0x89720). */
export function rop4BattleFadeAlpha(timer31b) {
  const t = s8(needInt(timer31b, 's8[evm+0x31b] @0x89720 (fade alpha)'), 's8[evm+0x31b]');
  return 255 - Math.min(255, 30 * Math.max(0, t));
}

/** Teardown slide offset: the per-iteration `s16[evm+0x3BE]--` @0x81514. */
export function stepRoP4BattleTeardownOffset(offset3BE, iterations = 1) {
  const o = s16(needInt(offset3BE, 's16[evm+0x3be] @0x81514 (teardown slide)'), 's16[evm+0x3be]');
  needInt(iterations, 'teardown iterations');
  return o - iterations;
}

/** The staged def/image pair a combatant face uses, derived from the sole
 *  loader arithmetic (LoadEvtSpr: def 1527+t0, image 1491+t0 -> image =
 *  def - 36). `def` null means the VM DIFF slot is unsourced. */
export function battleFaceAsset(def) {
  if (def === null || def === undefined) {
    fail('face-slot', `combatant face def unsourced (VM DIFF s16[evm+0x3c8+id*0x48] @0x82e10/@0xcb014) — never placed by a guessed slot`);
  }
  const d = needInt(def, 'combatant def id');
  if (d < 1527 || d > 1562) {
    fail('face-slot', `def ${d} is outside the staged battle-def range 1527..1562 (never guessed)`);
  }
  const image = d - 36;
  return Object.freeze({ def: d, defName: `df${d}_0`, image: `df${image}_0` });
}

function needCell(battle, key) {
  const v = battle?.[key];
  if (v === null || v === undefined || !Number.isInteger(v)) {
    const c = ROP4_BATTLE_CELLS[key];
    fail('cell', `${key} ${c ? c.cell : ''} ${c ? c.addr : ''} unexposed (VM DIFF — read it live, never baked)`);
  }
  return v;
}

/**
 * Pure per-state op plan. `w`/`h` are LIVE display size (never baked);
 * `battle` is a reader output (or a synthetic cell bag); `frame` is the
 * render-tick (state 4 uses it for the per-iteration slide). Returns a
 * frozen `{w,h,anchor,state,via,timer,frame,ops}` — no pixels, no VM.
 */
export function buildRoP4BattlePlan({ w, h, battle, frame = 0 } = {}) {
  if (!Number.isInteger(w) || w <= 0 || !Number.isInteger(h) || h <= 0) {
    fail('display', `live view size required (w=${String(w)} h=${String(h)} — read it live, never bake)`);
  }
  needInt(frame, 'render frame');
  const state = s8(needCell(battle, 'state'), 's8[evm+0x320]');
  const spec = ROP4_BATTLE_STATES[state & 0xff];
  if (!spec) fail('state', `battleBusy4 ${state} is not a DrawBattle state (0,1,2,3,4,5,0xff)`);
  const anchor = Object.freeze({ x: w >> 1, y: h >> 1 });
  const ops = [];
  const wants = spec.draws;
  if (wants.includes('back')) {
    const barH = rop4BattleLetterboxBarH(needCell(battle, 'timer31b'));
    ops.push(Object.freeze({
      kind: 'back',
      native: ROP4_BATTLE_DRAW.back,
      fill: ROP4_BATTLE_DRAW.fadeFill,
      color: '0xff000000 (black opaque, pack-4 rule)',
      barH,
      rects: Object.freeze([
        Object.freeze({ x: 0, y: 0, w, h: barH }),
        Object.freeze({ x: 0, y: h - barH, w, h: barH }),
      ]),
    }));
  }
  if (wants.includes('face')) {
    const actions = selectRoP4BattleActions(battle);
    const offBE = s16(needCell(battle, 'offset3BE'), 's16[evm+0x3be]');
    const offA8 = s16(needCell(battle, 'offset3A8'), 's16[evm+0x3a8]');
    const slide = state === 4 ? stepRoP4BattleTeardownOffset(offBE, frame) : offBE;
    const player = battleFaceAsset(battle.playerDef ?? null);
    const opponent = battleFaceAsset(battle.opponentDef ?? null);
    ops.push(Object.freeze({
      kind: 'face',
      native: ROP4_BATTLE_DRAW.face,
      blit: ROP4_BATTLE_DRAW.blit,
      combatant: 'player',
      charId: s16(needCell(battle, 'playerChar'), 's16[evm+0x3b0]'),
      action: actions.player,
      def: player.def,
      defName: player.defName,
      image: player.image,
      x: anchor.x + 4 * slide,
      y: anchor.y,
      stride: '4*s16[evm+0x3be] (evt-spr X0 stride, effect-sprites.js)',
    }));
    ops.push(Object.freeze({
      kind: 'face',
      native: ROP4_BATTLE_DRAW.face,
      blit: ROP4_BATTLE_DRAW.blit,
      combatant: 'opponent',
      charId: s16(needCell(battle, 'opponentChar'), 's16[evm+0x39a]'),
      action: actions.opponent,
      def: opponent.def,
      defName: opponent.defName,
      image: opponent.image,
      x: anchor.x + 4 * offA8,
      y: anchor.y,
      stride: '4*s16[evm+0x3a8]',
    }));
  }
  if (wants.includes('textBack')) {
    ops.push(Object.freeze({
      kind: 'textBack',
      native: ROP4_BATTLE_DRAW.textBack,
      inset: 0x2a,
      rect: Object.freeze({ x: 0x2a, y: h - 0x2a - 0x40, w: w - 0x2a * 2, h: 0x40 }),
    }));
  }
  if (wants.includes('nameTag')) {
    ops.push(Object.freeze({
      kind: 'nameTag',
      native: ROP4_BATTLE_DRAW.nameTag,
      via: '@0x49964',
      comps: Object.freeze([6, 5]),
      speaker: s8(needCell(battle, 'actor31d'), 's8[evm+0x31d]'),
      art: 'UNSTAGED uiblob comps 5/6 (fails closed by name)',
    }));
  }
  if (wants.includes('fade')) {
    const alpha = rop4BattleFadeAlpha(needCell(battle, 'timer31b'));
    ops.push(Object.freeze({
      kind: 'fade',
      native: ROP4_BATTLE_DRAW.fadeFill,
      call: ROP4_BATTLE_DRAW.fadeCall,
      rect: Object.freeze({ x: 0, y: 0, w, h }),
      alpha,
    }));
  }
  if (wants.includes('gauge')) {
    ops.push(Object.freeze({
      kind: 'gauge',
      native: ROP4_BATTLE_DRAW.gauge,
      setMot: ROP4_BATTLE_DRAW.gaugeMot,
      plan: planRoP4BattleGauge(battle, { w, h }),
    }));
  }
  return Object.freeze({
    w,
    h,
    anchor,
    state,
    via: spec.name,
    timer: spec.timer,
    frame,
    ops: Object.freeze(ops),
  });
}

/* ---------------- paint ------------------------------------------------ */

/** Resolve one staged battle-def child against the parsed def + pixel map
 *  (the effect-sprites path, pack-4 black-opaque). Fail closed by name on
 *  unstaged art. */
function resolveBattleFaceChild(defMap, pixelMap, op) {
  const def = defMap?.get?.(op.defName) ?? (defMap instanceof Map ? defMap.get(op.def) : null);
  if (!def) fail('face-def', `${op.defName} not staged/parsed (def map missing — unstaged art fails closed)`);
  const frame = spriteDefPresentableFrame(def, op.action);
  if (frame === null) {
    fail('face-def', `${op.defName} action ${op.action} presents no frame (0x7f blank @0xc9ffc — needs the action-index word)`);
  }
  const doc = pixelMap?.get?.(op.image);
  if (!doc) fail('face-def', `${op.image} pixel container not staged`);
  const staged = (doc.children ?? [])[frame.child];
  if (!staged) fail('face-def', `${op.image} has no staged child ${frame.child} (@0xca00c action byte & 0x1f)`);
  return Object.freeze({
    asset: op.image,
    child: frame.child,
    extentX: frame.extentX,
    extentY: frame.extentY,
    w: staged.w,
    h: staged.h,
    rgba: expandStagedChild(staged),
  });
}

function fillRect(target, rect, { r = 0, g = 0, b = 0, a = 255, blend = false } = {}) {
  let painted = 0;
  const x0 = Math.max(0, rect.x);
  const y0 = Math.max(0, rect.y);
  const x1 = Math.min(target.width, rect.x + rect.w);
  const y1 = Math.min(target.height, rect.y + rect.h);
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const i = (y * target.width + x) * 4;
      if (blend) {
        const k = 1 - a / 255;
        target.data[i] = Math.round(target.data[i] * k + r * (a / 255));
        target.data[i + 1] = Math.round(target.data[i + 1] * k + g * (a / 255));
        target.data[i + 2] = Math.round(target.data[i + 2] * k + b * (a / 255));
        target.data[i + 3] = 255;
      } else {
        target.data[i] = r;
        target.data[i + 1] = g;
        target.data[i + 2] = b;
        target.data[i + 3] = a;
      }
      painted += 1;
    }
  }
  return painted;
}

/**
 * Composite a battle plan into an ImageData-like buffer. The gauge goes
 * through the gauges helper (`renderAchievementBar` → `buildAchievementBar
 * Segments`, the SAME plan object the plan carries, so the pixels equal the
 * helper's plan); the faces resolve their staged def extents + child; the
 * letterbox/fade/text-back are fill rects. Unstaged art (name tags, a
 * missing def, an unparsed container) is recorded as a NAMED skip, never a
 * guessed pixel.
 *
 * `assets = { defs: Map<defName, parsedDef>, pixels: Map<asset, doc>,
 *  gauge: { fillRgba, tailRgba } }`.
 *
 * @returns frozen `{painted, ops, faces, gauge, skips, via}`.
 */
export function paintRoP4Battle(target, plan, assets = {}) {
  if (!target || !target.data || !Number.isInteger(target.width) || !Number.isInteger(target.height)) {
    fail('paint', 'target buffer {data,width,height} required');
  }
  if (!plan || !Array.isArray(plan.ops)) fail('paint', 'plan from buildRoP4BattlePlan required');
  const before = countRop4PaintedPixels(target.data, target.width * target.height);
  const skips = [];
  const faces = [];
  let gauge = null;
  let opsPainted = 0;
  for (const op of plan.ops) {
    if (op.kind === 'back') {
      for (const rect of op.rects) fillRect(target, rect, { r: 0, g: 0, b: 0, a: 255 });
      opsPainted += 1;
    } else if (op.kind === 'fade') {
      fillRect(target, op.rect, { r: 0, g: 0, b: 0, a: op.alpha, blend: true });
      opsPainted += 1;
    } else if (op.kind === 'textBack') {
      fillRect(target, op.rect, { r: 0, g: 0, b: 0, a: 255 });
      opsPainted += 1;
    } else if (op.kind === 'nameTag') {
      skips.push(Object.freeze({ op: 'nameTag', why: op.art }));
    } else if (op.kind === 'gauge') {
      const g = op.plan;
      const receipt = renderAchievementBar({
        scalar: g.scalar, total: 100,
        anchorX: g.anchor.x, anchorY: g.anchor.y,
        target,
        fillRgba: assets.gauge?.fillRgba,
        tailRgba: assets.gauge?.tailRgba,
        pixelMap: assets.pixels,
      });
      gauge = Object.freeze({
        comp: g.comp,
        state: g.state,
        budget: receipt.budget,
        placedAt: receipt.placedAt,
        paintedPixels: receipt.paintedPixels ?? g.bar.budget * ACHIEVEMENT_BAR_HEIGHT,
        fillAsset: g.fillAsset,
        tailAsset: g.tailAsset,
      });
      opsPainted += 1;
    } else if (op.kind === 'face') {
      try {
        const spr = resolveBattleFaceChild(assets.defs, assets.pixels, op);
        // [H9/V2-WIDE] the face rides the battle one-shot `@0x89730 -> @0x811ac`
        // EvtSpr draw -> `SP_DrawSprite_Res @0xca404` -> the @0xc9f2c join:
        // word + def extents (@0xca150/@0xca170) are the ANCHOR, the join's
        // hard `mov ip,#0x12 @0xca17c` CENTRES the child (@0x6835c/@0x68368).
        const faceBox = rop4WideBox(op.x + spr.extentX, op.y + spr.extentY, { w: spr.w, h: spr.h });
        const done = compositePopupIcon(target, spr, { x: faceBox.x, y: faceBox.y });
        faces.push(Object.freeze({
          combatant: op.combatant, charId: op.charId, action: op.action,
          def: op.def, asset: spr.asset, child: spr.child,
          placedAt: { x: op.x + spr.extentX, y: op.y + spr.extentY },
          drawnBox: faceBox,
          wrote: done.painted,
          paintedPixels: countRop4PaintedPixels(spr.rgba, spr.w * spr.h),
        }));
        opsPainted += 1;
      } catch (error) {
        skips.push(Object.freeze({ op: 'face', combatant: op.combatant, why: String(error?.message ?? error).slice(0, 180) }));
      }
    } else {
      skips.push(Object.freeze({ op: String(op.kind), why: 'unmodelled op' }));
    }
  }
  const after = countRop4PaintedPixels(target.data, target.width * target.height);
  return Object.freeze({
    painted: after - before,
    totalPainted: after,
    ops: opsPainted,
    faces: Object.freeze(faces),
    gauge,
    skips: Object.freeze(skips),
    via: plan.via,
  });
}

/* ---------------- the PostRender seam (boot.js hook / VM DIFF) ---------- */

/**
 * The ONE battle PostRender hook: on a 2D context (getImageData/putImage
 * Data) build the per-state plan for the live battle cells and paint it.
 * `words = { w, h, battle, frame, assets }`. Returns
 * `{visible, plan, receipt}`; when the state is not a DrawBattle arm
 * ({2,3,0xff}) nothing is planned or painted (`visible:false`, receipt
 * painted 0). The boot.js caller replaces the old `{0,1,4,5}` refusal with
 * this call (DIFF line recorded in battle-draw-build.md); this function
 * never decides a verdict.
 */
export function compositeBattlePostRender(ctx, words = {}) {
  if (!ctx || typeof ctx.getImageData !== 'function' || typeof ctx.putImageData !== 'function') {
    fail('postrender', 'ctx with getImageData/putImageData required');
  }
  const state = s8(needInt(words.battle?.state, 's8[evm+0x320] @0x8a690'), 's8[evm+0x320]');
  if (!rop4BattlePostRenderArm(state)) {
    return Object.freeze({ visible: false, plan: null, receipt: Object.freeze({ painted: 0, ops: 0, faces: Object.freeze([]), gauge: null, skips: Object.freeze([]), via: 'not-battle-arm' }) });
  }
  const plan = buildRoP4BattlePlan({ w: words.w, h: words.h, battle: words.battle, frame: words.frame ?? 0 });
  const img = ctx.getImageData(0, 0, plan.w, plan.h);
  const receipt = paintRoP4Battle(img, plan, words.assets ?? {});
  ctx.putImageData(img, 0, 0);
  return Object.freeze({ visible: true, plan, receipt });
}

/** Assertable record of one battle plan (ids/counts/native words only). */
export function describeRoP4BattlePlan(plan) {
  if (!plan || !Array.isArray(plan.ops)) fail('describe', 'plan required');
  return Object.freeze({
    state: plan.state,
    via: plan.via,
    anchor: plan.anchor,
    ops: Object.freeze(plan.ops.map((o) => o.kind)),
    native: Object.freeze(plan.ops.map((o) => o.native)),
    faces: Object.freeze(plan.ops.filter((o) => o.kind === 'face').map((o) => Object.freeze({
      combatant: o.combatant, charId: o.charId, action: o.action, def: o.def, x: o.x, y: o.y,
    }))),
    gauge: plan.ops.find((o) => o.kind === 'gauge')?.plan ?? null,
  });
}