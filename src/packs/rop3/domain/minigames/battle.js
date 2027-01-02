// @ts-check
/* RoP3 BATTLE OVERLAY — the op46/op47 pair (NEW family, no RoP2 equivalent).
 *
 *  WHAT IT IS (established from EventMgr_battleStart @0x4a0ec /
 *  EventMgr_battleEnd @0x48a78 and the sites in
 *  `.analysis/rop3/spec-minigames/evidence/launch-sites3.json`): a
 *  PRESENTATION-ONLY room overlay used by the six chase/escape sequences
 *  (op47 at scenes 2/9/37/91/162/217; op46 at their branch/timeout edges).
 *  It is NOT a game: there is no turn/tick model, no input, no switches, no
 *  timers, and both handlers return 1 (CONT) — the interpreter never yields
 *  and never suspends. "Battle" state is just seven _eventManager bytes plus
 *  one gbm pointer:
 *    battleStart: releaseAllFaceData(); if *_cBattleImg (@0xbca74) == 0 →
 *      Gbm_CreateGbmData(ptr, "i/MGR_BATTLE") @0x4a118; then
 *      +0x76 = 0xff (active-UI-kind byte — the same slot EventMgr_setSelect
 *      compares against 9; −1 here = battle owns the presentation),
 *      +0x77 = +0xcf = +0xc6 = +0xd0 = +0xc7 = 0 (drawBattleGra / face /
 *      select sub-counters, all zeroed @0x4a12c..0x4a140).
 *    battleEnd: releaseAllFaceData(); Gbm_ReleaseGbmData(&*_cBattleImg)
 *      @0x4a890; +0x76 = 0xff again, +0x75 = +0x74 = 0 (@0x48aa4..0x48aac).
 *  TERMINATION: scripted — op46 (or a scripted textbox switch). The battle
 *  textboxes restart the overlay: setTextBox_BattleSolo @0x4a158 and
 *  _BattleTwo @0x4a2c0 each contain `bl battleEnd; bl battleStart`
 *  (0x4a198/0x4a19c, 0x4a308/0x4a30c). It WRITES BACK nothing — no switch,
 *  no save field; it only drives EventMgr_Render's drawBattle* overlays
 *  while +0x76 == −1 (drawBattleGra @0x468f8, drawBattleFace @0x47b88,
 *  drawBattleText @0x479c0, drawBattleSelect @0x4949c).
 *
 *  The committed VM owns the interpreter-visible half (g.battle + the
 *  battleStart/battleEnd effects); this module mirrors the byte-accurate
 *  counter model for the painter/host and is driven from those effects.
 */
import { BATTLE_RECORD } from './contract.js';

export const BATTLE_UI_KIND = -1; // +0x76 value written by BOTH pair halves (mvn r1,#0)

/** Fresh overlay state (mirrors the pair's field writes exactly). */
export function createBattleOverlay() {
  return {
    active: false,
    uiKind: null,          // _eventManager +0x76
    counters: { gra: 0, faceA: 0, faceB: 0, selectA: 0, selectB: 0 }, // +0x77 +0xc6 +0xc7 +0xcf +0xd0
    endTail: { a: 0, b: 0 }, // +0x74 +0x75 (end-only fields)
    gbm: null,             // _cBattleImg — 'i/MGR_BATTLE' when created, null once released
    facesReleased: 0,      // releaseAllFaceData() call count
  };
}

/* EventMgr_battleStart @0x4a0ec. Idempotent-create: the gbm is only made
 *  when absent (0x4a108 `cmp r3,#0 / bne`), matching the native guard. */
/**
 * @param {any} ov
 */
export function applyBattleStart(ov) {
  ov.facesReleased += 1;                          // 0x4a0f4
  if (ov.gbm === null) ov.gbm = BATTLE_RECORD;    // 0x4a10c..0x4a118
  ov.active = true;
  ov.uiKind = BATTLE_UI_KIND;                     // strb mvn #0 → 0xff = −1
  ov.counters.gra = 0; ov.counters.faceA = 0; ov.counters.faceB = 0;
  ov.counters.selectA = 0; ov.counters.selectB = 0;
  return ov;
}

/* EventMgr_battleEnd @0x48a78. */
/**
 * @param {any} ov
 */
export function applyBattleEnd(ov) {
  ov.facesReleased += 1;                          // 0x4a080
  ov.gbm = null;                                  // Gbm_ReleaseGbmData @0x4a890
  ov.active = false;
  ov.uiKind = BATTLE_UI_KIND;                     // +0x76 = −1 again (@0x48aa4)
  ov.endTail.a = 0; ov.endTail.b = 0;             // +0x75, +0x74
  return ov;
}

/** op44/op45 (setTextBox_BattleTwo/Solo) RESTART the overlay: end-then-start
 *  (0x4a198+0x4a19c / 0x4a308+0x4a30c). 
 * @param {any} ov
 * @param {any} box
 */
export function restartForBattleBox(ov, box) {
  applyBattleEnd(ov);
  applyBattleStart(ov);
  ov.box = box === 'two' ? 'two' : 'solo';
  return ov;
}

/** Full lifecycle from a scripted effect stream: fold the VM's
 *  battleStart/battleEnd/textbox effects into an overlay (host/QA seam). 
 * @param {any} effects
 */
export function battleOverlayFromEffects(effects) {
  const ov = createBattleOverlay();
  for (const e of effects) {
    if (e.type === 'battleStart') applyBattleStart(ov);
    else if (e.type === 'battleEnd') applyBattleEnd(ov);
    else if (e.type === 'textbox' && e.battle) restartForBattleBox(ov, e.battle);
  }
  return ov;
}

/* Draw plan — EventMgr_Render's battle branch (BATTLE_BOX_X @0xa8060 =
 *  (−35,−16,5,25), BATTLE_BOX_Y @0xa8068 = (−160,−77,6,89) u16-pair boxes;
 *  strip via GM_DrawImage color keys 0x9d9d9d/0xe0e0e0 in drawBattleGra
 *  @0x468f8). Painted over the ROOM, not a black minigame frame. */
/**
 * @param {any} ov
 * @param {any} env
 */
export function describeRoP3BattleDraw(ov, env = {}) {
  if (!ov || !ov.active || ov.gbm === null) return null;
  return {
    kind: 'rop3-battle',
    draws: [{ op: 'battleGra', src: ov.gbm, boxX: [-35, -16], boxY: [-160, -77], scrollY: env.scrollY | 0, cite: 'drawBattleGra @0x468f8 (BATTLE_BOX_X/Y @0xa8060/0xa8068)' }],
  };
}
