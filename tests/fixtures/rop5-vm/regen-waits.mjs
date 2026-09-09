// Regen tests/fixtures/rop5-vm/waits.json — the dispatch/poll census.
//
// Sources (independent of src/game/rop5/vm.js):
// - tbh bytes: read from the guest binary (table @0x11013e, 195 u16).
// - thread bit: second transcription of IsThisFuncForThread @0x110561
//   (constant-1 set + conditional leaves; J-vm §1). The sweep fails if it
//   disagrees with the session.
// - tbh target -> wait kind: from the branchlet dumps (J-vm §4).
// - refused set: second transcription of the unimplemented list (effects
//   unproven or witness bytes never shipped).
// Usage: node tests/fixtures/rop5-vm/regen-waits.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const guest = fs.readFileSync(path.join(
  root, '.analysis/rop5/native/assets/guest/libmyst.original.arm32',
));
const TBH_BASE = 0x11013e;
const tbhOf = (op) => {
  if (op < 65 || op > 259) return null;
  const o = TBH_BASE + (op - 65) * 2;
  return guest[o] | (guest[o + 1] << 8);
};

// Constant-1 ops of the @0x110561 tree (1 = install waiter).
const THREAD1 = new Set([
  65, 66, 69, 71, 72, 73, 74, 79, 83, 84, 85, 86, 87, 89, 90, 91,
  94, 99, 105, 113, 125, 126, 127, 128, 129, 140, 141, 142, 143,
  145, 146, 148, 150, 152, 153, 154, 155, 156, 158, 159, 160, 161,
  163, 164, 165, 166, 167, 168, 169, 170, 171, 174, 175, 177, 178,
  179, 181, 184, 185, 186, 195, 196, 197, 198, 199, 200, 201, 208,
  210, 236, 239, 240, 241, 242, 243, 244, 245, 247, 250, 251, 255,
  256, 258,
]);
// Conditional leaves: op -> rule tag.
const COND = new Map([
  [109, 'flag'], [110, 'flag'], [111, 'flag'], [112, 'flag'],
  [117, 'flag'], [118, 'flag'], [119, 'guard'], [121, 'guard'],
  [162, 'flag'], [204, 'flag2'], [235, 'list'], [238, 'list'], [259, 'extra'],
]);
const REFUSED = new Set([
  18, 19, 23, 24, 25, 28, 29, 30, 31, 32, 33, 34, 40, 41, 43, 44,
  45, 46, 51, 52, 53, 54, 55, 56, 57, 61,
  // [p5-S04] P5-C05 RELEASED 156/161/162/164 (see regen-coverage.mjs).
  // 247 released [p5-CA]: ActivateFlashLight is a wait now (TARGET @0x110478).
  // 239-245 released [p5-S01] P5-C06: the seven minigame waits (TARGET below).
  259,
]);
// tbh target -> [kind, verb]. 0x1104ca splits by op (network vs switch).
const TARGET = new Map([
  [0x1102c4, ['text', 'advanceText']],
  [0x1102d4, ['printbox', 'resolvePrintBox']],
  [0x1102cc, ['printpopup', 'resolvePrintPopup']],
  [0x1102dc, ['mono', 'resolveMonoFade']],
  [0x1102e4, ['mapname', 'resolveMapName']],
  [0x1102ec, ['field', 'resolveField']],
  [0x1102fa, ['camera', 'resolveCamera']],
  [0x110308, ['voice', 'resolveVoice']],
  [0x11032c, ['choice', 'answerChoice']],
  [0x110334, ['delay-frames', null]],
  [0x11033c, ['delay-ms', null]],
  [0x110344, ['obj', 'resolveObj']],
  [0x110386, ['inquiry', 'resolveInquiry']],
  [0x1103b2, ['fadestate', 'resolveFadeState']],
  [0x1103c2, ['bgeffect', 'resolveBGEffect']],
  [0x1103d8, ['focusline', 'resolveFocusLine']],
  [0x1103e4, ['effect', 'resolveEffect']],
  [0x1103f0, ['effect', 'resolveEffect']],
  [0x1103fc, ['effect', 'resolveEffect']],
  [0x110408, ['effect', 'resolveEffect']],
  [0x110414, ['effdelay', 'notifyEffCutEnd']],
  [0x110424, ['cutin', 'resolveCutIn']],
  [0x11042c, ['closeup', 'resolveCloseup']],
  [0x110480, ['subfield', 'resolveSubField']],
  [0x1104ae, ['subfield', 'resolveSubField']],
  [0x1104ca, ['network/switch', 'resolveNet/resolveSwitch']],
  [0x1104d0, ['network', 'resolveNet']],
  [0x110314, ['popup', 'closePopup+resolveSwitch']],
  [0x110324, ['popup', 'closePopup']],
  // Round N (P5-N) parks (thunk targets re-decoded from tbh @0x11013e).
  [0x11035e, ['qte', 'resolveQTE']], // 140-143/145/146 -> @0x140010/@0x11dedc
  [0x11036e, ['inq-open', 'resolveInquiryOpen']], // 150 -> [0x15f]^1 @0x140c64
  [0x110376, ['inq-ans', 'resolveInquiryAns']], // 152 -> [0x161]^1 @0x140c76
  [0x11039a, ['subs', 'resolveSubs']], // 158-160/162 -> form 0x22 @0x140e38
  // [p5-S04] P5-C05: op161's 8-poll damage countdown [ev+0x183] (ProcSubsDamage
  // @0x140e5c) — a self-polling park released by resolveSubsDamage.
  [0x1103a2, ['subs-damage', 'resolveSubsDamage']], // 161
  // [p5-BA]/[p5-S04] round-BA parks: 155 clue ramp + 156 GetClue (thunk
  // @0x140dd4 -> @0x17fb78), 196 staff roll [ev+0x1f8]^1 (@0x14163c, cleared
  // @0x1497c6 by the staff teardown the DRAW lane drives).
  [0x110392, ['clue', 'resolveClue']], // 155 + 156
  [0x11041c, ['staff', 'resolveStaff']], // 196
  [0x110478, ['flashlight', 'resolveFlashLight']], // 247 [p5-CA] ActivateFlashLight proc @0x117355
  [0x1103aa, ['insight', 'resolveInsight']], // 163/164 -> [0x184]^1 @0x140ea0
  [0x110434, ['bigoal', 'resolveBigGoal']], // 235/236 -> [0xcd]^1 @0x13fccc
  [0x11043c, ['bigoal', 'resolveBigGoal']], // 238 -> [0xcd]^1 AND [0x36d]
  [0x1104ba, ['retry', 'resolveGameOverRetry']], // 255 -> [0x23c] raw
  [0x1104c2, ['timeup', 'resolvePopupTimeUp']], // 256 -> [0x248] raw @0x14259c
  // Round Q (P5-Q) progression parks.
  [0x110366, ['fight', 'resolveFight']], // 148 -> bl @0x140a90
  [0x11037e, ['inq-damage', 'resolveInquiryDamage']], // 153 -> [0x162]^1
  [0x1103d0, ['deadscreen', 'resolveDeadScreen']], // 186 -> [0x215]^1
  // [p5-S01] P5-C06 minigame parks (tbh @0x11044e-72 -> per-game ::Proc =
  // instance-null check; tbh bytes cross-checked at regen).
  [0x11044e, ['minigame-lockpick', 'resolveMinigameLockpick']], // 239
  [0x110454, ['minigame-jigsow', 'resolveMinigameJigsow']], // 240
  [0x11045a, ['minigame-montage', 'resolveMinigameMontage']], // 241
  [0x110460, ['minigame-scratch', 'resolveMinigameScratch']], // 242
  [0x110466, ['minigame-keypad', 'resolveMinigameKeypad']], // 243
  [0x11046c, ['minigame-roll-number-lock', 'resolveMinigameRollNumberLock']], // 244
  [0x110472, ['minigame-dial-lock', 'resolveMinigameDialLock']], // 245
]);
const SWITCH_OPS = new Set([117, 118, 210]);

const hex = (v, w) => `0x${v.toString(16).padStart(w, '0')}`;
const ops = {};
for (let op = 0; op <= 259; op++) {
  const tbh = tbhOf(op);
  const target = tbh === null ? null : TBH_BASE + 2 * tbh;
  const e = { thread: THREAD1.has(op) ? 1 : (COND.get(op) ?? 0) };
  if (tbh !== null) {
    e.tbh = hex(tbh, 4);
    e.target = hex(target, 8);
  }
  if (REFUSED.has(op)) {
    e.expect = 'refuse';
  } else if (op === 1 || op === 2 || op === 26) {
    e.expect = 'structural'; // markers/End: runtime no-op, covered per-block
  } else if (op === 3) {
    e.expect = 'skip-stale'; // miss: skip + stale push (15× in corpus)
  } else if (op === 4 || op === 5) {
    e.expect = 'finish-miss'; // miss: terminate @0x1d7e08
  } else if (op === 93) {
    e.expect = 'sync'; // implemented (round W): field-shake + PlayVib(1,500,0)
    e.note = 'zero args -> u16@8=0 != 1: shake off, no PlayVib leg (audio null)';
  } else if (op === 105) {
    e.expect = 'choice';
  } else if (op === 106) {
    e.expect = 'group-open';
  } else if (op === 107) {
    e.expect = 'group-empty';
  } else if (e.thread === 1) {
    const t = TARGET.get(target);
    if (!t) throw new Error(`op ${op}: thread-1 but tbh target ${hex(target, 8)} unmapped`);
    let [kind, verb] = t;
    if (target === 0x1104ca) {
      kind = SWITCH_OPS.has(op) ? 'switch' : 'network';
      verb = SWITCH_OPS.has(op) ? 'resolveSwitch' : 'resolveNet';
    }
    e.kind = kind;
    e.verb = verb;
    e.expect = 'wait';
    if (kind === 'delay-frames' || kind === 'delay-ms') e.resolve = 'tick';
    else if (op === 69 || op === 154 || op === 195) e.resolve = verb === null ? 'tick' : 'tick';
    else e.resolve = 'verb';
  } else if (typeof e.thread === 'string') {
    e.expect = 'sync';
    e.note = 'sweep uses all-zero args (flag 0 / guard 1); 1-branch targeted';
  } else {
    e.expect = 'sync';
  }
  ops[op] = e;
}

// Cross-checks (binary vs transcription; loud on drift).
for (const op of THREAD1) {
  if (tbhOf(op) === 0x01f2) throw new Error(`op ${op}: thread-1 but tbh default`);
}
for (let op = 65; op <= 259; op++) {
  if (THREAD1.has(op) || COND.has(op) || REFUSED.has(op)) continue;
  if (tbhOf(op) !== 0x01f2 && op !== 183) {
    throw new Error(`op ${op}: sync but tbh ${hex(tbhOf(op), 4)}`);
  }
}
if (tbhOf(183) === 0x01f2) throw new Error('op 183: expected real tbh (0142)');

fs.writeFileSync(
  path.join(here, 'waits.json'),
  `${JSON.stringify({ meta: { tbhBase: '0x11013e', tbhDefault: '0x01f2' }, ops }, null, 1)}\n`,
);
console.log('wrote waits.json');
