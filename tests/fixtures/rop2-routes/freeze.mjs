/** Freeze verified derived routes into routes/ending-N.json (+ per-ending replay
 *  scripts). Run: node tests/fixtures/rop2-routes/freeze.mjs
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROP2_PACK } from '../../../src/game/registry.js';

const HERE = new URL('.', import.meta.url);
const derived = JSON.parse(fs.readFileSync(new URL('derived.json', HERE), 'utf8'));
const ENDINGS = JSON.parse(fs.readFileSync(new URL('endings-meta.json', HERE), 'utf8')).endings;

const KIND_NOTE = (id) => (id >= 3 && id <= 9 ? 'time-reset (freeGameOver id in [3,9])' : 'plain (single gameover presentation)');
const TIMER_ENDINGS = new Set([3, 4, 6, 22, 27]);

const prefixOf = (route, id) => {
  if (route?.navigated) return { id: `nav-ending-${id}`, note: 'opening -> real door/edge/merge/character-switch navigation from new game (op46 @0x3f084 in-engine transitions + CharSelMenu @0x2ffdc actor beats), no loader-frame enter' };
  if ((route?.transitions ?? 0) > 0) {
    const shape = TIMER_ENDINGS.has(id) ? ' + armed chapter clock + {waitTimer:expire} tail (the VM clock reaches zero; bit 44 + TimerOff + trigger-255 C13 dispatch are the native consequence)'
      : [25, 26, 29, 12, 23, 28].includes(id) ? ' + gallery tail (staffRoll/op10 store/op70 unlock)' : '';
    return { id: `hub-walk-ending-${id}`, note: `new game -> G7 beam-solved hub walk (prologue quiz answers unlock the op22[1] roster; pipe maze crossed by ACTING AS chars 1/2 via CharSelMenu) -> guided best-first walk segments -> ${route.facadeEnters ?? '?'} documented loader enter(s)${shape}` };
  }
  if (TIMER_ENDINGS.has(id)) return { id: 'timer-expiry', note: 'opening -> loader entry (loadMap facade) -> armed clock -> {waitTimer:expire}; differs only by the trigger scene' };
  if ([25, 26, 29, 12, 23, 28].includes(id)) return { id: 'gallery-op70', note: 'opening -> loader entry -> gallery tail (staffRoll/op10 store/op70 unlock), no gameover' };
  return { id: `ending-${id}`, note: 'single-scene route' };
};

const navNote = (r) => {
  const fe = (r.seq ?? []).filter((a) => a.enter !== undefined).length;
  const trans = r.transitions ?? 0;
  if (r.navigated) return 'FULL NAVIGATION: new game -> real door/edge/merge/disasm/CHARACTER-SWITCH navigation (op46 _mapToLoad transitions @0x3f084; cond-6 doors opened by acting as the gated actor via CharSelMenu OK @0x2ffdc -> setUseChar @0x400d0, roster op22 @0x3ec30 -> _switchPassCharIdx @0xa1460) -> ending, ZERO loader enters.';
  if (trans > 0) return `G7 GUIDED FULL-NAV PREFIX: the route WALKS new game -> beam-solved hub walk -> walk segments with ${trans} in-engine op46 transitions and ZERO enters; the remaining ${fe} loader enter(s) are the GENUINELY unreachable hops (no scripted door/edge reaches the site from the walkable component — documented per route). The old "cond-6 curMapEq wall" is GONE: cond 6 is the item-use ACTOR (_useData+3 @0xa1613, cond6-determination.md), openable by legal character switching.`;
  return `G7: this (legacy GATHER_SEEDS) plan opens with ${fe} loader enter(s); no in-engine door chain reaches the site from the walkable component.`;
};

/** Endings the project has NOT DERIVED under the legal verb model, so their
 *  on-disk fixture is a status record, not a route. This is a claim about the
 *  SEARCH ("we cannot find the route"), never about the GAME ("no route
 *  exists"): a static pass chased every terminal-gate value of 9/16/19 to a
 *  scenario producer with zero dead ends, so the stranded marker must not say
 *  UNREACHABLE. Keep this in step with NOT_DERIVED in
 *  tests/rop2-ending-invariants.test.js: that test fails loudly if one of
 *  these ever derives. Adding an id here is a search-status record; never add
 *  one merely to quiet a failing freeze.
 *  8 was recorded here under the per-enter loader-hop gate (every default-budget
 *  beam proposal was a teleport-first loader hop the gate vetoes), but the
 *  static need-closure showed every gate value has a scenario producer, and an
 *  escalated beam (ROP2_NAV_BUDGET=400000, A0 W128/D26 W1-192/D1-32 W2-192/D2-34)
 *  derived an honest 12-transition 2-enter route into scene 45 — a mid-route
 *  loader hop into a scene with no scripted inbound hops is R3-vacuous, so the
 *  gate admits it. 8 is VERIFIED-MODEL again.
 *  19 derived the same way the gate demanded: the C0 tail's site-only pool
 *  plus teleport-first gather seeds could only offer R1/R2-doomed shapes, but
 *  walk-anchoring the 89 seed on the cached scene-23 walk (11 walk transitions
 *  before the first hop) let an A0.3 E2 beam walk 89 (edge2/door10/door8) to a
 *  second hop into 90 and merge r16 (102+106->101) to the 90/F53 death —
 *  enters=2, transitions=12, mg9 SUCCESS, verified cold. 19 is VERIFIED-MODEL.
 *  16 derived the RoP3-E11 way: its 116/116 R2-unanimous vetoes were a
 *  bank-keyed visited shadowing (the R2-doomed enter101->enter93 twin claimed
 *  the key ahead of the honest walk), and the C0 tail now prunes doomed
 *  lineages before any dedup key is claimed, breaks enters ties, niches the
 *  frontier per scene, ranks one-step-fireable needs, and searches the
 *  path-closed need set (93/F29's door2-walk gate ev315 included) — C0
 *  W128/D32 found the re-grant loop (enter101, merge r20 115+116->120, merge
 *  r29 120+114->135 auto-armed, enter93, C14/C15/C16, door2, enter93, C17
 *  popup row 0) at enters=4, transitions=14, verified cold. 16 is
 *  VERIFIED-MODEL; the C0 tail's within-site rung niche (round-robin over
 *  (site, rung-signature) buckets so 41-campers cannot crowd out the
 *  171-bank) chained all eight rungs at C0 W128/D32 — enter39, enter41,
 *  arm16+door7 (171), door9 (178), arm36+door2 (176), charMenu7+door2 (177),
 *  door2 (179), mg-FAIL tail into 41/F36 gameover-9 — at enters=2,
 *  transitions=12, verified cold. 9 is VERIFIED-MODEL; the set below is
 *  empty (every RoP2 ending derives under the legal verb model). */
const RECORDED_NOT_DERIVED = new Set([]);

let frozen = 0;
let stale = 0;
let disagree = 0;
for (let id = 0; id < 30; id++) {
  const r = derived[id];
  if (!r?.ok) {
    // A failed derivation used to `continue`, which LEFT THE PRE-FIX FIXTURE
    // ON DISK still claiming `status: "VERIFIED-MODEL"` — ending 9 sat that
    // way for two re-derivations, a stale route masquerading as a fresh one.
    //
    // But "the derivator failed" is NOT the same as "the route is bad". For
    // 11/15/20 the fixtures are replay-green and it is derive.mjs that is
    // wrong: its terminalGateOk resolves only DIRECT cond refs, so it rejects
    // the legitimate op21 func->cond chains those three reach their terminal
    // through. Rewriting them would have destroyed three good routes.
    //
    // So only an ending RECORDED not-derived gets rewritten. Any other
    // disagreement is surfaced loudly and fails the freeze instead of being
    // resolved silently in either direction.
    if (!RECORDED_NOT_DERIVED.has(id)) {
      process.stdout.write(`ending ${id}: DISAGREEMENT — derived.json says not-ok (${String(r?.fail ?? '?').slice(0, 90)}) but ending-${id}.json is still on disk. Either the route is stale (record it in RECORDED_NOT_DERIVED) or the derivator's gate is wrong (fix derive.mjs). Not resolving this silently.\n`);
      disagree += 1;
      continue;
    }
    const e = ENDINGS[id];
    fs.writeFileSync(new URL(`ending-${id}.json`, HERE), JSON.stringify({
      ending: id,
      title: e.title,
      route: e.route,
      subtitle: e.subtitle,
      kind: e.kind,
      status: 'NOT-DERIVED',
      fail: String(r?.fail ?? 'derivation failed (no reason recorded)'),
      note: 'NOT a route: the beam has not found an honest route under the legal verb model (see NOT_DERIVED in tests/rop2-ending-invariants.test.js for the static chain evidence and the search parameters tried). The static need-closure closes, so this record says "we cannot find the route", never "the game has no route". tests/rop2-ending-invariants.test.js FAILS LOUDLY if it ever derives — delete that record and re-freeze when it does.',
    }, null, 1) + '\n');
    try { fs.rmSync(new URL(`replay-ending-${id}.mjs`, HERE), { force: true }); } catch { /* never frozen */ }
    stale += 1;
    continue;
  }
  const e = ENDINGS[id];
  const isGallery = r.site.op === 70;
  const steps = [];
  let n = 0;
  const openingStep = r.steps[0];
  steps.push({ n: n++, beforeMap: 0, action: { opening: true }, bank: openingStep.bank });
  for (let i = 1; i < r.steps.length; i++) {
    const s = r.steps[i];
    const a = s.action;
    const step = {
      n: n++,
      beforeMap: steps[steps.length - 1].bank.mapId,
      action: a.enter !== undefined ? { enter: a.enter }
        : a.use !== undefined ? { use: a.use }
          : a.door !== undefined ? { door: a.door }
            : a.edge !== undefined ? { edge: a.edge }
              : a.charMenu !== undefined ? { charMenu: a.charMenu }
                : a.mix !== undefined ? { mix: a.mix }
                  : a.disasm !== undefined ? { disasm: a.disasm }
                    : a.waitTimer !== undefined ? { waitTimer: a.waitTimer }
                      : { dispatch: a.do, trigger: a.t ?? 1 },
      bank: s.bank,
    };
    if (a.waitTimer === 'expire') {
      step.expiry = { chunk: ROP2_PACK.timer.expiryChunk, trigger: ROP2_PACK.timer.expiryTrigger, eventBit: ROP2_PACK.timer.expiryEventBit };
    }
    steps.push(step);
  }
  const last = r.steps[r.steps.length - 1].bank;
  const terminal = isGallery
    ? { kind: 'unlock', mapId: last.mapId, room: last.room, profileEndings: last.profileEndings, note: 'op70 END-unlock + QuikSave prompt; no gameover (gallery ending)' }
    : { kind: 'gameover', mapId: r.terminal.mapId, room: last.room, funcChunk: r.terminal.funcId, opOffset: r.terminal.opOffset, gameoverId: r.terminal.id, gameoverKind: KIND_NOTE(id), profileEndings: last.profileEndings };
  const doc = {
    ending: id,
    title: e.title,
    route: e.route,
    subtitle: e.subtitle,
    kind: e.kind,
    status: 'VERIFIED-MODEL',
    site: { scene: r.site.scene, room: r.site.room, funcChunk: r.site.funcChunk, byteOffset: r.site.byteOffset, op: r.site.op, arg: r.site.arg },
    trigger: e.triggerEvent,
    bankBit: e.bankBit,
    prefix: prefixOf(r, id),
    facade: 'RoP2GameSession legal verbs only: inspect (door/object/zone OK-key @0x3f9e8 trigger 1), moveEdge (onMsgMoveEdge @0x3f994 + canMoveMap @0x398e8), combineSlots (QuickMenu merge @0x57f4c → @0x6f6f0 → Cursor_setItemCursor @0x30280), disassembleSlot (QuickMenu disasm @0x57e4c → @0x57f34 → @0x6f6f0 → @0x30280), charMenuSelect (CharSelMenu OK @0x2ffdc → GameData_setUseChar @0x400d0 re-homes the item-use actor _useData+3; roster getCountEnableChar @0x40a20 mode 0 over the op22 pass-char bank @0xa1460), loadMap (loader-frame scene entry — kept only for genuinely non-navigable hops; the in-engine transition is op46 @0x3f084, G1 closed), dispatchEvent (checkAndDoEvent @0x3f938), advanceDialogue, dismissPopup, respondSelect, resolveMinigame (MiniGame_ExitMiniGame @0x67ee8 verdict), selectUseSlot (item-use cursor @0x5888c→@0x30280; equipping re-homes the actor on the hero @0x5897c), tick. No direct switch writes; every bit change is a VM opcode or typed engine-handoff effect.',
    navigation: {
      navigated: r.navigated === true,
      inEngineTransitions: r.transitions ?? 0,
      facadeEnters: (r.seq ?? []).filter((a) => a.enter !== undefined).length,
      note: navNote(r),
    },
    picks: r.picks,
    steps,
    terminal,
  };
  fs.writeFileSync(new URL(`ending-${id}.json`, HERE), JSON.stringify(doc, null, 1) + '\n');
  const mjs = `// Self-checking replay for ending ${id} (${e.title}) — VERIFIED-MODEL, exit 0.
import { replayEnding } from './_replay.mjs';
replayEnding(${id}).then((s) => process.exit(s.status === 'VERIFIED-MODEL' ? 0 : 1)).catch((e) => { console.error(String(e.message || e)); process.exit(1); });
`;
  fs.writeFileSync(new URL(`replay-ending-${id}.mjs`, HERE), mjs);
  frozen += 1;
}
console.log(`froze ${frozen} route files; rewrote ${stale} recorded-not-derived fixture(s); ${disagree} unresolved disagreement(s)`);
if (disagree > 0) process.exitCode = 1;

// verify every replay exits 0
let pass = 0; let fail = 0;
for (let id = 0; id < 30; id++) {
  if (!derived[id]?.ok) continue;
  try {
    const out = execFileSync(process.execPath, [fileURLToPath(new URL(`replay-ending-${id}.mjs`, HERE))], { encoding: 'utf8' });
    pass += 1;
    process.stdout.write(`ending ${id}: ${out.trim()}\n`);
  } catch (e) {
    fail += 1;
    process.stdout.write(`ending ${id}: REPLAY FAIL ${e.stdout || ''}${e.message}\n`);
  }
}
console.log(`replays: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exitCode = 1;
