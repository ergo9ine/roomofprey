/**
 * rop6-route-verify — FAST, ACCURATE, PARALLEL route verification for pack 6
 * (회색도시 2 / Gray City 2), the sibling of scripts/rop5-route-verify.mjs.
 *
 * WHAT IT IS
 * ----------
 * An in-process walk of the REAL pack-6 play loop (`createRoP6PlayLoop` over
 * the staged `public/assets6` bytes — no browser, no frame pacing): about a
 * second a route instead of the browser lane's ~95 s. A POLICY is a player:
 * which choice row to tap, whether a quick-time press lands inside the window
 * the model reports or outside it, which talent answer to press, what the
 * minigame hands do, and — the pack-6-specific axis pack 5 never had — which
 * field object to tap when the scene drains into the hub (the collision fire
 * `cSlmObj_Field::__InputProc_Collision @0x1aca08` -> RunEventScript @0x1aca80).
 * The verifier supplies INPUTS only; the loop and the committed verdict models
 * (`src/render/rop6/{qte,talent,minigame}.js`) JUDGE them. Nothing here ever
 * resolves a verdict by fiat (trap #4): a press lands where the model's own
 * plan() widget says (a tab/tabRush ring: its x%,y% centre, pressed only once
 * the ring is CURRENT — P6-QT, THEATER rules, QT1-tabrush.md; an outside press
 * costs nothing and an idle ring times out = LOSE), a
 * careful lockpick drive wins only where the model's own boxes allow, and the
 * parks whose numbers the bytes REFUSE STOP the walk BY NAME (tabRush is
 * JUDGED since round 10: the op139+Nxop140 group executes as a unit; P6-QT:
 * each node is pressed at its own position inside its own window, or left to
 * time out). Rush/release/timing are JUDGED since P6-BA (the
 * scale @0x1b31a6/@0x141d08/@0x1b4c1e, the staged widget frames set-27/28
 * img0 = 288x288, the timing map @0x1a7b78 — BA-qte.md; the walk pins the
 * H-BA2 geometry and drives the §6 recipes, and the model's compare
 * decides). Lockpick pins @0x1a27fc + dial-lock key s8(cmd+10..13) are
 * JUDGED since P6-AW; keypad keyText rides the loop door since P6-AB.
 * Round-10 T band: keypad (T228/229/230) + passDecode (T233) are JUDGED
 * through self-tick drives (AW §9.9: intro + type + ENTER + 71/42 ticks;
 * wrong ENTER loses @0x1ff216) and cancel pumps the 11-tick outro.
 * Talent answers are modeless presses since P6-AS step 5 (H-BB3):
 * op142/151-154 parks are 'talk' motion (the 'talent' wait kind is
 * RETIRED), a fresh/stale hold stops BY NAME (talent-fresh-hold /
 * talent-stale-hold — the rescue is disproven, AO-play4 step 6), and the
 * walk presses Yes/No when a question is armed (op145, shadow > 4) —
 * credit counts RELEASES (observed verdict:talent: crosses), not receipts.
 *
 * THE MENU DIGIT (P6-AR round 2, PLAYER-gated P6-AT round 9)
 * ----------------------------------------------------------
 * A walk drained at a HUB CYCLE — the named `cycle [block:2000]` map-1 wall
 * (round-8 gate) and every later episode's hub band alike — may spend its
 * next digit on the EPISODE MENU, steered by the ladder map (H-AU4: +8 order,
 * hub-first per episode): the lowest-+8 unfired TYPE-0 goal row the device
 * LISTS NOW (clear != 0 — the @0x18b0c2 beq gate — armed by real op220/223
 * play, read through the loop's own GetClearGoalState @0x152458) fires
 * through the landed `play.startEpisode({goalIdx})` verb — exactly the engine
 * lane of a mission-row tap (`EpisodeMenu @0x188d10` passes the ROW INDEX with
 * enable 1, @0x188d48-@0x188d50 -> `IngameMain::StartGame @0x177784` -> the
 * TRUE arm @0x176424 stores Map+0x18 = SET_16[row].word+8 RAW and Map+8 = 0
 * (@0x176428) -> SetIngameState(5) @0x17780e -> ShowField's `itte eq` leg
 * @0x177aa6-@0x177aaa shows (Map+8, -1) = MAP 0 (whose record ships:
 * 1_0.bin, band 1000) -> RunMapFirstScript @0x177ae6 fires the armed slot
 * RAW (@0x177a42-@0x177a44, one-shot clear @0x177a4e). With no listed unfired
 * row, the digit FALSE-arms the lowest episode with unfired rows whose hub is
 * unentered (hub map from SET_15 s16@+0x14 @0x17644e, slot -1 @0x17643c) —
 * the episode-entry tap (NewStart @0x1877ec lane) whose prologue arms that
 * episode's first row. The lane is NOT map-1-bound in the bytes: StartGame's
 * ONLY callers are the in-game forms EpisodeMenu::OnSpriteEnd_CheckClose
 * @0x188216/@0x188270 and MainMenu::OnSpriteEnd_CheckClose @0x19107c (AQ §1d
 * — exactly 3 callers), so the digit rides any named cycle stop; DECLINING
 * keeps the old `cycle` stop, and every fire still goes through the loop's
 * own verb + the RunMapFirstScript slot leg — the walk supplies input, never
 * a verdict. TYPE DISCIPLINE lives HERE: `GetGoalType @0x152ba4` reads the
 * row TYPE at byte+4 (`ldrb r0,[r4,#4] @0x152bd0`, `sxtb @0x152bd2`; bounds
 * blt @0x152bbc -> -1 leg @0x152bbe). The FIRE path @0x176422 checks NOTHING,
 * so the verifier arms ONLY type-0 rows — 94 of them, whose +8 values are the
 * contiguous ladder 1010..1103 in +8 order (measured over all 278 shipped
 * rows; a positional rotation swaps 1092 behind 1093..1099) — and a type-1
 * row on the fire path stops BY NAME (`menu-type1-refused`), never fires a
 * small ordinal raw. A hidden row (clear 0) is never fired; when no listed
 * row and no hub remain, the walk stops `menu-listed-exhausted`, named.
 * Positional mode (listingGate false) fires the ladder regardless of listing
 * — NOT a player route, reported separately (H-AU4/H-AX7 measure).
 *
 * GATE-5 NOTES ON THIS FILE (H-AQ6, applied): the round-8 "0 of 9" is kept
 * footnoted below as measured under the menu-input-excluded script surface —
 * WITH the digit the count is what --climb prints. The walk's tap space is a
 * SUPERSET of tappable objects (record-uid fire vs the field lane's
 * 2,239-trigger / 279-sprite split; map 1's seven are all triggers, so the
 * anchor prefix carries ZERO record-box false hits). The cycle digest sees
 * event bits + armed offset/lock ONLY — VM-variable-only changes hide behind
 * it (an 8-streak plus the loop's 400-chase budget cover the hole); the hub's
 * own re-fire body was measured op127-constant + op203-event-read, so the
 * cycle stop is faithful on this population, but the blind spot stays named.
 *
 * WHAT IT ANSWERS
 * ---------------
 * Which of the NINE enumerated endings (Y-endings §2, confirmed by Z-gate3) a
 * player reaches TODAY from New Game, and where every other route stops.
 *
 * THE NINE ENDINGS (static census over all 367 chunks; op189 `StartStaff
 * @0x165970`, 18 sites, 9 blocks): 30006, 68012, 112150, 224003, 311003,
 * 393010 (the six that also call SetSwitchClear @0x14a312/@0x14b34e) plus the
 * staff-only beats 390002, 394004, 395002. FIVE of them (30006, 68012,
 * 112150, 393010, 394004) have ZERO op3 callers and ride only the
 * ChangeMap+arm lane of blocks 30005 / 68011 / 112013 / 393009 / 394003
 * (op73 @0x14a3d0: SetScriptOffset(u32@12,1) @0x176462 + ChangeMap(u32@8,-1)
 * @0x15f2f8 — the locked offset survives ShowField @0x177ac4 and fires
 * absolute through RunMapFirstScript @0x177a28). Those five ARM HEADS are
 * therefore walked as heads too, exactly as pack 5 walked its sixteen
 * corpus-proven node heads.
 *
 * USAGE
 *   node scripts/rop6-route-verify.mjs --anchor            # New Game walk, agreement check
 *   node scripts/rop6-route-verify.mjs --probe             # the 5 arm heads + 9 ending heads, default policy
 *   node scripts/rop6-route-verify.mjs --ladder            # the typed 94-row ladder from the shipped sheet
 *   node scripts/rop6-route-verify.mjs --climb [--shard]   # PLAYER climb from New Game, main-thread (+ sharded second count)
 *   node scripts/rop6-route-verify.mjs --climb --positional [--shard] # H-BB1 fresh-VM-per-row drive, main-thread (+ sharded second count; NOT a player route)
 *   node scripts/rop6-route-verify.mjs --sweep --depth 3 --width 3 --workers 8
 *   node scripts/rop6-route-verify.mjs --sweep --json out.json
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createRoP6SlmResolver, ROP6_SLM_DIR } from '../src/packs/rop6/render/field.js'; // [p6-ID] the ONE map-id -> slm record resolver
import { createRoP6TickClock } from '../src/packs/rop6/core/stepper.js';
import { createSolveEnv } from './lib/rop6-solve/env.mjs';
import { executePlan } from './lib/rop6-solve/plan.mjs';
import { playQteWin, playMinigameWin } from './lib/rop6-solve/hands.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const ASSETS6 = path.join(root, 'public', 'assets6');
const SURFACE = { width: 1280, height: 768 }; // design == surface px, no resize entry (round 3)

/**
 * THE ROUTE HEADS — every one corpus-proven, none invented:
 *  - 1010: New Game's tutorial intro (op195 SetSwitchEvent(1013,1) + op72
 *    ChangeMap(1,-1) @0x14a40c; the d6ace74 earned playthrough heads here).
 *  - the nine op189 staff blocks (Y §2).
 *  - the five arm blocks that alone wire the five record-only endings (Y §2).
 */
export const ROP6_ENDINGS = Object.freeze([
  30006, 68012, 112150, 224003, 311003, 393010, 390002, 394004, 395002,
]);
export const ROP6_CLEAR_ENDINGS = Object.freeze([30006, 68012, 112150, 224003, 311003, 393010]); // op79/op197 -> SetSwitchClear @0x14a312/@0x14b34e
export const ROP6_ARMS = Object.freeze([
  { arm: 30005, map: 30, ending: 30006 },
  { arm: 68011, map: 157, ending: 68012 },
  { arm: 112013, map: 164, ending: 112150 },
  { arm: 393009, map: 401, ending: 393010 },
  { arm: 394003, map: 393, ending: 394004 },
]);
export const ROP6_ROUTE = Object.freeze([
  { kind: 'newgame', head: 1010 },
  ...ROP6_ARMS.map((a) => ({ kind: 'arm', head: a.arm, ending: a.ending })),
  ...ROP6_ENDINGS.map((e) => ({ kind: 'ending', head: e })),
]);
export const ROP6_UNREACHABLE_ENDINGS = Object.freeze([
  Object.freeze({
    id: 390002,
    episode: 5,
    reason: 'unreferenced-cut-draft-of-395002',
    shippedOp72Callers: 0,
    shippedScriptCallers: 0,
    backdropOnlyOp73: Object.freeze([129005, 393007]),
    headVerified: true,
  }),
]);
export const ROP6_ENDING_CLIMB_SPECS = Object.freeze([
  Object.freeze({ id: 30006, episode: 0, row: 111, head: 1049, mode: 'player', planKind: 'ep0-serial0-12' }),
  Object.freeze({ id: 68012, episode: 1, row: 52, head: 1030, mode: 'player', planKind: 'ep1-s30' }),
  Object.freeze({ id: 112150, episode: 2, row: 166, head: 1064, mode: 'player', planKind: 'ep2-climax' }),
  Object.freeze({ id: 224003, episode: 3, row: 190, head: 1074, mode: 'player', planKind: 'ep3-climax' }),
  Object.freeze({ id: 311003, episode: 4, row: 231, head: 1089, mode: 'player', planKind: 'ep4-climax' }),
  Object.freeze({ id: 393010, episode: 5, row: 265, head: 1102, mode: 'player', planKind: 'ep5-revolver-4', bullets: 4 }),
  Object.freeze({ id: 394004, episode: 5, row: 265, head: 1102, mode: 'player', planKind: 'ep5-revolver-2', bullets: 2 }),
  Object.freeze({ id: 395002, episode: 5, row: null, head: 322000, mode: 'bridge-clear-all', planKind: 'ep5-secret-bridge' }),
]);

/** Fresh flag store per walk (boot.gameSwitch is shared by the boot object; the
 *  loop's session mutates it, so every route walks on its own clone-shaped gs). */
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SLM_CACHE = new Map();
let SLM_RESOLVER = null;
/** Load a field record by LOGICAL map id. Filenames are table INDEXES, not
 *  ids: [p6-ID] the file comes from the ONE resolver (src/render/rop6/
 *  field.js createRoP6SlmResolver over the shipped 0.bin — THEATER
 *  `LoadFieldData @0x2057b0` keys child index i by ids[i] @0x2057d6;
 *  ids[i] = i to 311, then i + 1, so map id 312 has NO record; every
 *  record's uid @+0x0e equals its table value, 542/542). An id with no
 *  record (312, > 542, < 0, non-integer) is null — never a wrong file (the
 *  loop's uid gate `rop6-field-record-uid-mismatch` refuses a mismatch BY
 *  NAME).
 */
function readSlmRecord(mapNo) {
  if (SLM_CACHE.has(mapNo)) return SLM_CACHE.get(mapNo);
  SLM_RESOLVER ??= createRoP6SlmResolver(new Uint8Array(fs.readFileSync(path.join(ASSETS6, ROP6_SLM_DIR, '0.bin'))));
  const f = SLM_RESOLVER.fileOf(mapNo);
  const p = f.refusal ? null : path.join(ASSETS6, f.path);
  const bytes = p && fs.existsSync(p) ? new Uint8Array(fs.readFileSync(p)) : null;
  SLM_CACHE.set(mapNo, bytes);
  return bytes;
}

/** LCG per walk, never a pinned constant (trap #5 — vm.js rop6MakeLcg). */
export { rop6MakeLcg as makeRng } from '../src/packs/rop6/core/vm.js';

/**
 * Classify a walk stop into the census's taxonomy. Accepts the loop's
 * `{kind,name,why}` refusal objects, bare verb-refusal strings, and the
 * walker's own `class:detail` stops.
 */
export function classifyRefusal(r) {
  if (r == null) return null;
  const name = typeof r === 'string' ? r : r.name ?? null;
  if (!name) return 'other';
  let m;
  if ((m = /^seam:wait:(\w+)/.exec(name))) return `verdict:${m[1]}`; // qte/talent/minigame parks (never auto-resolved)
  if (name === 'rop6-play-cross-budget') return 'cross-budget';
  if ((m = /^rop6-entry-block-unnamed:/.exec(name))) return 'entry-refused';
  if ((m = /^opcode:(\d+)/.exec(name))) return `opcode:${m[1]}`;
  if ((m = /^query:([\w.]+)/.exec(name))) return `query:${m[1]}`;
  if (/^(var-oob|text|chunk-missing|unknown-block|cursor-oob|cursor-eof|if-scan|goto-|thread-overflow|op3-argc)/.test(name)) return `vm:${name.split(':')[0]}`;
  if ((m = /^rop6-play-([\w:.\-]+)/.exec(name))) return `play:${m[1]}`;
  if (name.startsWith('ending:')) return name;
  return name; // named, never swallowed
}

const HANGUL = (s) => typeof s === 'string' && [...s].some((ch) => ch.codePointAt(0) >= 0xac00 && ch.codePointAt(0) <= 0xd7a3);
const fnv = (bytes) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 1) { h ^= bytes[i]; h = Math.imul(h, 0x01000193); }
  return h >>> 0;
};

/** Boot once per worker: decode script000 + parse tables (the loop's only deps). */
export async function buildDeps() {
  const bootMod = await import('../src/packs/rop6/host/boot.js');
  const { rop6MakeLcg } = await import('../src/packs/rop6/core/vm.js');
  const { createRoP6GameSwitch } = await import('../src/packs/rop6/core/save.js');
  const solveEnv = await createSolveEnv({ assets6: ASSETS6, surface: SURFACE });
  return { boot: solveEnv.boot, solveEnv, createRoP6PlayLoop: bootMod.createRoP6PlayLoop, rop6MakeLcg, createRoP6GameSwitch };
}

/**
 * THE TYPED MISSION LADDER — the SET_16 type-0 rows, read HERE from the
 * shipped sheet (278 rows x 20 B; the row TYPE is byte+4, `GetGoalType
 * @0x152ba4`: `ldrb r0,[r4,#4] @0x152bd0` + `sxtb @0x152bd2`, enum-16 count
 * `bl 0x19229c @0x152bb6`, bounds `blt @0x152bbc` -> the -1 leg @0x152bbe).
 * Exactly 94 rows carry type 0 and their word+8 (the @0x176422 fire word) is
 * the contiguous block ladder 1010..1103 in ROW-INDEX order — one positional
 * rotation parks 1092 at row 253, behind rows 236..251 carrying 1093..1099
 * (all measured over the shipped bytes, never sampled). The 184 type-1 rows'
 * +8 are small-goal ordinals (measured range 1..43 over the sheet) and NEVER
 * belong on the fire path. `epi` is the row's episode word s32@+0xc (values
 * 0..5 on type-0 rows; consumed by EpisodeMenu::__Init `ldr r3,[r5,#0xc]`
 * @0x18bd98) — the FALSE-arm hub picker reads it, never a constant.
 */
export function rop6MenuLadder(deps) {
  if (deps.menuLadder) return deps.menuLadder;
  const s16 = deps.boot.tables.sheets.SET_16;
  if (!s16 || s16.count !== 278 || s16.stride !== 20) {
    return (deps.menuLadder = Object.freeze([])); // the sheet refused to stage: no digit, never a guess
  }
  const rows = [];
  for (let i = 0; i < s16.count; i += 1) {
    const dv = new DataView(s16.rows.buffer, s16.rows.byteOffset + i * s16.stride, s16.stride);
    if (dv.getInt8(4) !== 0) continue; // type-1 rows: small-goal ordinals, refused on the fire path
    rows.push({ goalIdx: i, firstScript: dv.getInt32(8, true), epi: dv.getInt32(12, true) });
  }
  return (deps.menuLadder = Object.freeze(rows));
}

// Strict-edge box overlap, the CheckCollision_BoxToBox @0x1a20e8 shape the
// lockpick model judges with (zero boxes never overlap).
const mgXov = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w;
const mgYov = (a, b) => a.y < b.y + b.h && b.y < a.y + a.h;

/** Careful lockpick WIN drive (P6-AW model API, AW-minigame.md §1.4): press
 *  inside the fat pick box (grab @0x1a29f8), advance only into provably
 *  pin-clear poses (rightward ratchet @0x1a2894), wait out armed frames, rush
 *  the end zone once idx >= count (winLeg @0x1a2a82; the bgt.w EXIT gate
 *  @0x1a2a76-7e), tick through the win-anim + outro to the fire (29 frames
 *  after the crossing). Every step reads ONLY the live observable (read()) a
 *  player sees on screen. Runs as a minigameInput callback (`this` = state).
 */
function driveLockpickWin() {
  const st = this;
  if (!st || typeof st.tick !== 'function' || typeof st.read !== 'function') return;
  for (let i = 0; i < 11; i += 1) st.tick(); // intro mode 4 -> play on the 11th tick
  if (st.read().mode !== 0 || typeof st.press !== 'function') return;
  const r0 = st.read();
  const fb = r0.pickFat;
  const pressX = Math.floor(fb.x + fb.w / 2);
  const pressY = Math.floor(fb.y + fb.h / 2);
  const grabbed = st.press(pressX, pressY);
  if (!grabbed || !grabbed.hit) return; // no grab, no drive — the model stays playing
  const off = pressX - r0.pos; // fixed while dragging rightward only
  let touchX = pressX;
  for (let t = 0; t < 6000; t += 1) {
    const r = st.read();
    if (r.mode !== 0) {
      st.tick();
      if (st.verdict().decided) return;
      continue;
    }
    if (r.idx >= r.count) {
      touchX += 25; // all pins passed: the win-leg only
      st.dragTo(touchX);
      st.tick();
      continue;
    }
    const pin = r.pins[r.idx];
    const posAfter = (touchX + 2) - off;
    const nb = { x: r.pickThin.x + (posAfter - r.pos), y: r.pickThin.y, w: r.pickThin.w, h: r.pickThin.h };
    if (!(mgXov(nb, pin.box) && mgYov(nb, pin.box) && pin.rec7 !== 1)) {
      touchX += 2;
      st.dragTo(touchX);
    }
    st.tick();
  }
}

/** Careless lockpick LOSE drive: press, approach the first pin's left edge in
 *  +1 touch steps to the last no-overlap pose, wait for an armed AND
 *  y-overlapping frame (the pin cycle recurs), step in (+2) — the check sees
 *  the overlap and takes the death leg (ChangeState(2) @0x1a2a84), ticked
 *  through the death-anim + outro to the lose fire (30 frames after the
 *  touch). What a mashing player earns; the model's boxes decide.
 */
function driveLockpickLose() {
  const st = this;
  if (!st || typeof st.tick !== 'function' || typeof st.read !== 'function') return;
  for (let i = 0; i < 11; i += 1) st.tick();
  if (st.read().mode !== 0 || typeof st.press !== 'function') return;
  const r0 = st.read();
  const fb = r0.pickFat;
  const pressX = Math.floor(fb.x + fb.w / 2);
  const grabbed = st.press(pressX, Math.floor(fb.y + fb.h / 2));
  if (!grabbed || !grabbed.hit) return;
  let touchX = pressX;
  const pinL = r0.pins.length ? r0.pins[0].box.x : Infinity;
  const overlapAt = (p) => p + 1 > pinL;
  for (let t = 0; t < 4000 && st.read().mode === 0; t += 1) {
    if (overlapAt(st.read().pos + 1)) break;
    touchX += 1;
    st.dragTo(touchX);
    st.tick();
  }
  for (let t = 0; t < 6000; t += 1) {
    const r = st.read();
    if (r.mode !== 0) break;
    const pin = r.pins[r.idx];
    if (!pin) break;
    const nb = { x: r.pickThin.x + 2, y: r.pickThin.y, w: r.pickThin.w, h: r.pickThin.h };
    if (pin.rec7 !== 1 && mgXov(nb, pin.box) && mgYov(nb, pin.box)) break;
    st.tick();
  }
  if (st.read().mode === 0) {
    touchX += 2;
    st.dragTo(touchX);
    st.tick(); // the check sees the overlap -> ChangeState(2)
  }
  for (let t = 0; t < 60 && !st.verdict().decided; t += 1) st.tick();
}

/** Dial the model's OWN key (state.key = the shipped s8(cmd+10..13) bytes):
 *  one detent per rotate (d = ±7.3 − remainder sheds exactly one 7.2° step
 *  through the byte-exact shedder @0x1a7056-@0x1a70da), the r5 preview
 *  @0x1a6b58-@0x1a6c12 steering each wheel, lift commits (@0x1a6d20), and the
 *  terminal memcmp @0x1a6bf4-@0x1a6c0e judges. A wheel whose key byte exceeds
 *  49 is UNREACHABLE (the r5 clamp @0x1a6b8c forces >49 to 0 — the c3/c207
 *  key byte 95): the drive commits the shown value and the lose leg fires —
 *  the engine's own escape, same script as cancel. Ticks the outro to the fire.
 */
function driveDialSolve() {
  const st = this;
  if (!st || typeof st.tick !== 'function' || typeof st.read !== 'function') return;
  for (let i = 0; i < 11; i += 1) st.tick(); // intro mode 3 -> play on the 11th tick
  const key = Array.isArray(st.key) ? st.key.slice(0, 4) : null;
  if (!key || typeof st.press !== 'function' || typeof st.enter !== 'function') return;
  for (const target of key) {
    if (st.read().mode !== 0) break;
    st.press(); // zeroes +0x160 @0x1a6f70, latches +0x1d9 @0x1a6f76
    const goal = target & 0xff;
    let guard = 0;
    while (st.preview() !== goal && guard++ < 140) {
      if (goal > 49) break; // unreachable wheel: commit the shown value (lose leg)
      const cur = st.preview();
      const fwd = (((goal - cur) % 50) + 50) % 50; // negative rotation climbs 0,1,2..
      const back = (((cur - goal) % 50) + 50) % 50;
      const rem = st.read().angle160;
      st.rotate(fwd <= back ? -7.3 - rem : 7.3 - rem);
    }
    st.enter();
  }
  for (let t = 0; t < 30 && !st.verdict().decided; t += 1) st.tick();
}

/** Dial cancel: the m_sgCancelBtn__OnAction leg @0x1a7198 (pending = lose,
 *  ChangeState(4)) ticked through the 11-tick outro to the fire. On all three
 *  shipped dial rows lose = s16(cmd+16) = 0, so cancel fires script 0.
 */
function driveDialCancel() {
  const st = this;
  if (!st || typeof st.tick !== 'function') return;
  for (let i = 0; i < 11; i += 1) st.tick();
  if (typeof st.cancel === 'function') st.cancel();
  for (let t = 0; t < 30 && !st.verdict().decided; t += 1) st.tick();
}

/** Keypad WIN drive (T228/T229/T230 normal/type2/morse — AW §9.9 hunk):
 *  intro 2 ticks (mode 3 @0x1ff286), type the model's OWN key (digit ids
 *  0..9, 10, 11 for keys 0-9, star, hash @0x1fcf9c), ENTER, then ticks to
 *  the fire (pause 60
 *  @0x1ff26a + outro 11 @0x1ff296 = 71). The model's byte-exact compare
 *  @0x1ff1d8-@0x1ff1e8 judges — a wrong ENTER LOSES (@0x1ff216 T /
 *  @0x1a9688 O), so only the true key wins. Runs as a minigameInput
 *  callback (`this` = state); an untypeable key drives nothing and the
 *  park holds (named, never a fiat win).
 */
function driveKeypadWin() {
  const st = this;
  if (!st || typeof st.tick !== 'function' || typeof st.digit !== 'function' || typeof st.enter !== 'function') return;
  st.tick(); st.tick(); // intro mode 3 = 2 ticks
  const key = String(st.key ?? '');
  if (!key) return; // no key, no drive — the park holds
  for (const c of key) {
    const id = c === '*' ? 10 : c === '#' ? 11 : Number(c);
    if (!Number.isInteger(id) || id < 0 || id > 11) return; // untypeable char — the park holds
    st.digit(id);
  }
  st.enter();
  for (let t = 0; t < 75 && !st.verdict().decided; t += 1) st.tick();
}

/** PassDecode WIN drive (T233 — AW §9.9 hunk): intro 11 ticks (mode 4),
 *  type the 3 kept chars via keyPress (ids 0..9, 10, 11 for keys 0-9,
 *  star, hash @0x1fcf9c), ENTER, then ticks to the fire (pause 31 +
 *  outro 11 @0x1fce04 = 42).
 *  The strike/ball/miss judge @0x1fd3d0-@0x1fd400 decides. Runs as a
 *  minigameInput callback; a short/unreadable key drives nothing.
 */
function drivePassDecodeWin() {
  const st = this;
  if (!st || typeof st.tick !== 'function' || typeof st.keyPress !== 'function' || typeof st.enter !== 'function') return;
  for (let i = 0; i < 11; i += 1) st.tick(); // intro mode 4 = 11 ticks
  const key = Array.isArray(st.key) ? st.key : String(st.key ?? '').split('');
  if (key.length < 3) return; // no key, no drive — the park holds
  for (const c of key.slice(0, 3)) {
    const id = c === '*' ? 10 : c === '#' ? 11 : Number(c);
    if (!Number.isInteger(id) || id < 0 || id > 11) return;
    st.keyPress(id);
  }
  st.enter();
  for (let t = 0; t < 46 && !st.verdict().decided; t += 1) st.tick();
}

/**
 * WALK ONE ROUTE: a continuous play-loop drive from a caller-named head (the
 * port's position record — startBlock is the engine FireScript @0x13f5b0 lane;
 * the d6ace74 playthrough and the census both name heads this way). The loop
 * chases its own crosses (a77406f); every ChangeMap map gets its STAGED slm
 * record applied exactly like Map::ShowField (band armed only while unlocked
 * @0x177ac4-@0x177ad4); drained scenes continue through the field lane — the
 * pack-6 analogue of an overworld walk: tap an eventable object (@0x1aca80) or
 * re-enter the map (RunMapFirstScript @0x177a28, the id-0 band leg @0x177a70).
 *
 * `policy` is an array of decision digits consumed in chronological order at
 * EVERY branch point (choice rows, quick-time in/out, talent TRUE/LIE,
 * minigame hands, field-tap selection, THE MENU digit: 0 = climb through the
 * episode menu, 1 = decline). Digits beyond the array default to 0
 * (row 0 / the inside press / TRUE / first unseen object / keep climbing) —
 * the greedy progress default the d6ace74 anchor walks. The in-game menu
 * close (mode 2) consumes NO digit: it is deterministic (op196-armed fires,
 * unarmed fires nothing) like a text tap.
 * `steer` is a block-routed OVERRIDE (Map, or a plain {tag: digit} object):
 * at a tagged decision (choice / quick-time / talent / minigame hand at
 * loop.block B; the menu digit at cycle C reads tag `menu:C`), the steered
 * digit wins and consumes NO positional digit — so a steered walk is
 * "greedy everywhere except HERE", the directed policy search the ladder map
 * asks for (H-AU4 chains name blocks, not positions). Field taps steer by
 * tag `tap:F` (field F) whose value is a uid (or uid array, in order): the
 * first steered uid still unseen is tapped first, consuming no digit; past
 * the steered uids the walk falls back to positional. Tap order GATES arms:
 * the walk drains each map only while shown, so a uid tapped after departure
 * never fires (T(69:uid2)->69020->69028->69029->map70->128 is the proof).
 * Out-of-range steers clamp to the width; steers that never fire are
 * silently unused. The result's `steerHits` records every steer that fired
 * (tag -> digit taken).
 *
 * POSITIONAL ROWS ([p6-BB] H-BB1): a positional row start ("fresh process,
 * tap mission X") is a FRESH loop carrying ONLY the GameSwitch flag store +
 * EpiState/clear pool (SaveDData @0x153ad5 / SetEpiState @0x152e70 bytes) —
 * never a reused session (Event+4/+8 are runtime-only: creation init
 * @0x176ff6-@0x177002; no save lane carries them). `singleRow` drives ONE
 * ladder row: `startRow` (a goalIdx) enters through the episode lane
 * (startEpisode + field 0 + mapFirstScript — the mission-row tap), the menu
 * digit is OFF (a cycle ends the ROW, terminally — the driver advances
 * rows itself), and `carriedGameSwitch` (live object, main thread) or
 * `carriedSnapshot` (plain-data snap, workers) carries the store. A row
 * whose fresh loop is NOT fresh (lock set or offset != 0 — vm.js:820)
 * stops BY NAME (`hub-after-lock:<band>`), never cleared to proceed (a
 * reset DIVERGES, BB §6). Arms taken under a CARRIED lock are RECORDED
 * (result.carriedLocks — observation only; the TRUE fire is RAW-immune
 * @0x177a42, only later band legs feel the stale offset).
 */
/** [p6-BB] H-BB1 store snapshots: the GameSwitch DATA fields as plain
 *  structured-cloneable data (typed arrays ride workerData as-is). The
 *  methods (setSwitchEvent et al.) are closures over the live object and are
 *  NOT snapshotted — restore() rebuilds them via createRoP6GameSwitch and
 *  overwrites the data fields, so a worker replays a row from EXACTLY the
 *  carried store the main thread recorded. Field list mirrors
 *  createRoP6GameSwitch (save.js) — every data field, none invented. */
const ROP6_GS_U8_FIELDS = ['events', 'sideBlock', 'flags68', 'flags6a', 'block1952', 'block1a1a', 'block1ab1', 'tailBlock', 'challengeInD', 'epiStates', 'goalStates', 'clearGoals', 'summaryBits', 'option', 'popupTuto', 'kData', 'challenge', 'tutorial', 'cosBuy'];
const ROP6_GS_I32_FIELDS = ['charPositions', 'bigGoal'];
const ROP6_GS_SCALAR_FIELDS = ['headSlot', 'headSeq', 'tailSlot', 'talent', 'epiNum', 'summaryMaxEpi', 'agree', 'netServer'];
export function snapGameSwitch(gs) {
  const snap = { v: 1 };
  for (const f of ROP6_GS_U8_FIELDS) snap[f] = gs[f] ? Uint8Array.from(gs[f]) : gs[f];
  for (const f of ROP6_GS_I32_FIELDS) snap[f] = gs[f] ? Int32Array.from(gs[f]) : gs[f];
  for (const f of ROP6_GS_SCALAR_FIELDS) snap[f] = gs[f];
  snap.extra = Array.isArray(gs.extra) ? gs.extra.map((e) => Uint8Array.from(e)) : gs.extra;
  snap.lastDSave = gs.lastDSave ? { ...gs.lastDSave } : gs.lastDSave;
  snap.mapRecords = gs.mapRecords;
  snap.costume = gs.costume ? { wear: Int32Array.from(gs.costume.wear), buy: Int32Array.from(gs.costume.buy) } : gs.costume;
  return snap;
}
export function restoreGameSwitch(createFn, snap) {
  const gs = createFn({});
  for (const f of ROP6_GS_U8_FIELDS) if (snap[f] !== undefined) gs[f] = Uint8Array.from(snap[f]);
  for (const f of ROP6_GS_I32_FIELDS) if (snap[f] !== undefined) gs[f] = Int32Array.from(snap[f]);
  for (const f of ROP6_GS_SCALAR_FIELDS) if (snap[f] !== undefined) gs[f] = snap[f];
  if (snap.extra !== undefined) gs.extra = snap.extra.map((e) => Uint8Array.from(e));
  if (snap.lastDSave !== undefined) gs.lastDSave = { ...snap.lastDSave };
  if (snap.mapRecords !== undefined) gs.mapRecords = snap.mapRecords;
  if (snap.costume !== undefined) gs.costume = { wear: Int32Array.from(snap.costume.wear), buy: Int32Array.from(snap.costume.buy) };
  return gs;
}

/** Drive the PG6-30 Timing QTE lose leg: wait for 9-cut appear (phase 1), tap outside window, hold 30 frames. */
function driveTimingQteLose({ loop, tapAt, qteLive, innerTick, afterVerdictTry }) {
  for (let i = 0; i < 60 && qteLive(); i += 1) {
    const q = loop.verdictState().qte;
    if (!q || q.state.phase === 1) break;
    innerTick();
  }
  if (qteLive()) tapAt(0, 0);
  for (let i = 0; i < 60 && qteLive(); i += 1) innerTick();
  return afterVerdictTry(() => !qteLive(), 'qte');
}

/** Drive the PG6-30 Timing QTE win leg: wait for phase 1 && inWindow, tap, hold 30 frames. */
function driveTimingQteWin({ loop, tapAt, qteLive, innerTick, afterVerdictTry }) {
  for (let i = 0; i < 500; i += 1) {
    const q = loop.verdictState().qte;
    if (!q || (q.state.phase === 1 && q.state.inWindow)) break;
    innerTick();
  }
  const q = loop.verdictState().qte;
  if (q && q.state.phase === 1 && q.state.inWindow) tapAt(0, 0);
  for (let i = 0; i < 60 && qteLive(); i += 1) innerTick();
  return afterVerdictTry(() => !qteLive(), 'qte');
}

export function walkRoute(deps, {
  head = 1010,
  policy = [],
  capFrames = 50000,
  rngSeed = 0x2f6e2b1,
  cycleStreak = 8,
  fieldSkips = null, // Set of `${fieldNo}:${uid}` the player simply never taps (climb search)
  endingSkips = null, // Set of ending ids ALREADY collected: the walk plays on past them
  retapOnCycle = false, // drain a hub by RE-TAPPING every object once before the menu digit
  menuWrap = false, // positional mode only: after the last row, cycle back to row 0 (legal: @0x176424 has NO state check)
  listingGate = true, // PLAYER RULE (round 9): a TRUE arm fires ONLY a row the device lists NOW (clear != 0 from real op220/223 play, read through the loop's own GetClearGoalState @0x152458). false = positional drive (NOT a player route: rows the device hides offline)
  closeSkips = null, // Set of cycle-block ids where the player does NOT open the in-game menu (climb search)
  steer = null, // Map (or plain object) blockId -> digit: block-routed policy overrides (H-AU4 steering)
  onSeam = null, // optional probe: called at every verdict park with the live model state
  carriedGameSwitch = null, // [p6-BB] H-BB1: the live store a positional row carries (main thread; mutations ride forward to the next row)
  carriedSnapshot = null, // [p6-BB] H-BB1: the snapshotted store (workers; restored, never shared)
  startRow = null, // [p6-BB] H-BB1: a goalIdx to enter through the episode lane (the mission-row tap) instead of startBlock(head)
  singleRow = false, // [p6-BB] H-BB1: drive ONE row — the menu digit is OFF (a cycle ends the row; the driver advances rows itself, fresh VM each)
} = {}) {
  const { boot, createRoP6PlayLoop, rop6MakeLcg, createRoP6GameSwitch } = deps;
  const loop = createRoP6PlayLoop({
    boot: { ...boot, gameSwitch: carriedSnapshot ? restoreGameSwitch(createRoP6GameSwitch, carriedSnapshot) : (carriedGameSwitch ?? createRoP6GameSwitch({})) }, // fresh store per route (SaveDData @0x153ad5 bytes) unless a positional row carries one (H-BB1)
    tables: boot.tables,
    surface: SURFACE,
    storage: memStorage(),
    rng: rop6MakeLcg(rngSeed >>> 0),
    // [p6-BA] H-BA2: the rush/release/timing geometry the models resolve
    // scale/rate/window from — pinned to staged bytes (tests/rop6-qte-judges
    // pins set-27/28 img0 = 288x288, radius 144; 1280x768 -> scale 100), read
    // synchronously (no transport wait). A host pin still wins per-spec.
    qteGeomFor: (spec) => (spec.kind === 'rush' || spec.kind === 'release' || spec.kind === 'timing')
      ? { surfaceW: 1280, surfaceH: 768, radius: 144, widgetH: 288 } : null,
  });
  const ladder = rop6MenuLadder(deps);
  // Rows the walk has STARTED (the head row + TRUE arms) and hubs it has
  // ENTERED (FALSE arms). New Game's head consumed row 0 (+8 = 1010, the TRUE
  // arm the story lane wired) — it counts as fired so the digit never re-fires it.
  const firedRows = new Set();
  for (const r of ladder) if (r.firstScript === head) firedRows.add(r.goalIdx);
  const enteredHubs = new Set();
  const menuFires = []; // [{goalIdx, firstScript}] — the player's mission-row taps
  const hubFires = []; // [{epi, hubMap}] — the player's episode-entry taps (FALSE arms)
  let menuCloses = 0; // mode-2 closes that FIRED (op196-armed mission codes through @0x15e1a0)
  let lastClose = null; // {key, digest} of the last menu-close fire — the same-key-same-store refire guard
  let lastCloseFire = null; // {key, fired} — the LAST menu-close fire a later verdict park rode (climb search; a field tap supersedes it, a hub does not)
  let prefix = null; // blocks/lines/taps/frames AT the first menu step — the anchor pins the d6ace74/AJ prefix EXACTLY
  const verdictsEarned = { qte: 0, talent: 0, minigame: 0 }; // releases the MODELS judged
  const verdictTrail = []; // [p6-AT round 10] every `verdict:<kind>:<scp>` cross, in order — attribution (which scp each release fired), never a floor
  const carriedLocks = []; // [p6-BB] H-BB1: arms taken under a CARRIED lock — {row|epi, band} observations (device-true continuous session; never a stop — the TRUE fire is RAW-immune @0x177a42, only later band legs feel the stale offset)

  let di = 0;
  const steerMap = steer instanceof Map ? steer : (steer && typeof steer === 'object' ? new Map(Object.entries(steer).map(([k, v]) => [String(Number(k)) === k ? Number(k) : k, v])) : null);
  const steerHits = new Map(); // tag -> digit taken (every steer that fired)
  const pick = (options, tag = null) => {
    if (tag !== null && steerMap?.has(tag)) {
      const d = Math.max(0, Math.min(options - 1, steerMap.get(tag) | 0));
      steerHits.set(tag, d);
      return d; // steered decisions consume NO positional digit
    }
    const d = policy[di] ?? 0;
    di += 1;
    return Math.max(0, Math.min(options - 1, d | 0));
  };

  const visited = new Set();
  const firedList = [];
  const seenObjects = new Set(); // `${fieldNo}:${uid}` tapped this walk
  let lastFieldTap = null; // the LAST field-tap verb — a later verdict park rode it (climb search)
  const verbTrace = []; // the walk's verdict-hand receipts (debug + report)
  const crossSeen = { n: 0 };
  let ending = null;
  let cycleBlock = null;
  let silentMisses = 0; // fired ids with no shipped block: the engine's own
  // SearchScriptNo silent-miss lane (FireScript @0x13f5b0); the walker's record
  // load can land AFTER a ChangeMap+done frame pair — the hub door then re-fires
  // the ARMED band correctly, exactly like a player walking back into the map.
  let lines = 0;
  let taps = 0;
  let choices = 0;
  let clears = 0;
  let frames = 0;
  const digest = () => `${fnv(loop.gameSwitch().events)}|${loop.defOffsetState().defOffset}|${loop.defOffsetState().defLocked ? 1 : 0}`;
  const fireStreak = new Map(); // block -> {digest, streak} — a block RE-FIRED on an
  // UNCHANGED visible store (event bits + armed offset) is the hub cycle the route
  // census named (162 stalls, W §3); it stops BY NAME, never spins to the budget.
  const fire = (id) => {
    if (!Number.isInteger(id)) return;
    if (id < 1000) { silentMisses += 1; return; } // no scene block below 1000 ships (startBlock's own gate)
    firedList.push(id);
    visited.add(id);
    // First ending NOT already consumed by this climb — endingSkips lets the
    // escalation search walk PAST the endings a player has already seen.
    if (ROP6_ENDINGS.includes(id) && ending === null && !endingSkips?.has(id)) ending = id;
    const d = digest();
    const prev = fireStreak.get(id);
    if (prev && prev.digest === d) {
      prev.streak += 1;
      if (prev.streak >= cycleStreak && cycleBlock === null) cycleBlock = id;
    } else {
      fireStreak.set(id, { digest: d, streak: 1 });
    }
  };

  const blankResult = (stop, detail) => ({ head, stop, detail, ending: null, blocks: 0, lines: 0, taps: 0, frames: 0, chases: 0, clears: 0, choices: 0, silentMisses: 0, menuSteps: 0, menuFires: [], hubSteps: 0, hubFires: [], menuCloses: 0, menuListed: [], prefix: null, verdictsEarned: { ...verdictsEarned }, verdictTrail: [], carriedLocks: [], blockSet: [], pathHead: [], pathTail: [], finalBlock: null });
  // [p6-BB] H-BB1 backstop: a positional row is a FRESH process (Event+4/+8
  // are runtime-only — creation init @0x176ff6-@0x177002; no save lane
  // carries them), so the lock must be clear and the offset 0 (gstate init
  // vm.js:820) BEFORE the row fires. A violation stops BY NAME
  // (hub-after-lock), never cleared to proceed (a reset DIVERGES, BB §6).
  if (singleRow) {
    const st0 = loop.defOffsetState();
    if (st0.defLocked || st0.defOffset !== 0) {
      return blankResult(`hub-after-lock:${st0.defOffset}`, `row:${startRow}`);
    }
  }
  const started = startRow !== null ? null : loop.startBlock(head);
  if (started && started.status === 'refused') {
    return blankResult('entry-refused', started.refusal?.name ?? null);
  }
  // New Game enters map 1 (1010's op72 ChangeMap(1,-1) @0x14a40c carries
  // map = u16@8 = 1 — the d6ace74 anchor pre-loads the same staged record).
  // ShowField loads the shown map's record BEFORE the hub fires; applying it
  // at the door avoids the walker's one-frame record-load race (whose only
  // cost is a FireScript silent-miss @0x13f5b0 on id 0 + a hub-door retry).
  if (started && head === 1010) { const b = readSlmRecord(1); if (b) loop.loadFieldBytes(b, 1); }
  if (started) fire(head);

  /** Consume the loop's cross log: every chase is a fire (select/verdict/
   *  show-field/map-first/field-tap/exit lanes) — catches multi-cross frames.
   *  Talent credit counts RELEASES (observed `verdict:talent:` crosses — the
   *  modeless QuitSelectState @0x15bcc0 fire), never press receipts (AV3a §9
   *  defect 2; the -1 sentinel leg fires nothing @0x15bcb0, so it earns no
   *  credit either). */
  const drainCrosses = () => {
    const pathNow = loop.crossState().path;
    while (crossSeen.n < pathNow.length) {
      const entry = pathNow[crossSeen.n++];
      const m = /:(-?\d+)$/.exec(entry);
      if (m) fire(Number(m[1]) | 0);
      if (entry.startsWith('verdict:talent:')) verdictsEarned.talent += 1;
      if (entry.startsWith('verdict:')) verdictTrail.push(entry);
    }
  };

  // [p6-BB] H-BB1: the mission-row tap entry (startRow) — the same lane
  // as a TRUE arm (startEpisode + field 0 + mapFirstScript), run once at
  // walk start instead of startBlock(head). The map-first cross fires the
  // row's +8 through drainCrosses (no explicit fire() — the armed slot
  // fires RAW @0x177a42, immune to any lock by construction here).
  if (startRow !== null) {
    const row = ladder.find((r) => r.goalIdx === startRow);
    if (!row) return blankResult('menu-row-oob', String(startRow));
    const se = loop.startEpisode({ epiNum: row.epi, goalIdx: startRow }); // [p6-AV28] V1: the episode rides with the row (device tap (1,1,epi,row))
    if (se.refusal) return blankResult('menu-arm-refused', `${startRow}:${se.refusal}`);
    firedRows.add(startRow);
    menuFires.push(row);
    taps += 1; // the row tap is a real touch too
    const b0 = readSlmRecord(0);
    if (b0) {
      const lr = loop.loadFieldBytes(b0, 0);
      if (lr?.refusal) return blankResult('menu-field-refused', String(lr.refusal));
    }
    const mf = loop.mapFirstScript();
    if (mf.refusal) return blankResult('menu-fire-refused', String(mf.refusal));
    drainCrosses();
  }

  /** Drain every live tap wait with the plain player verbs (text advance,
   *  popup close). Returns false if the choice wait has NO rows (the loop
   *  exposes no SelectAns(-1) timeout verb — named, never swallowed). */
  const drainTapWaits = () => {
    const w = loop.waits();
    if (w.includes('text')) { loop.advanceText(); taps += 1; return true; }
    if (w.includes('printpopup')) { loop.resolvePrintPopup(); taps += 1; return true; }
    if (w.includes('itempop')) { loop.closePopup(); taps += 1; return true; }
    return true;
  };

  const answerChoiceIfOpen = () => {
    if (!loop.waits().includes('choice')) return true;
    const rows = loop.published.choice?.answers?.length ?? 0;
    if (rows === 0) return false; // no timeout door on the loop: named stop below
    const row = pick(rows, loop.block);
    loop.answerChoice(row);
    taps += 1;
    choices += 1;
    return true;
  };

  /** THE VERDICT HANDS — each returns 'advanced' (input applied; the loop
   *  judged it) | 'stop:<class>' (a named, byte-honest terminal). */
  const doQte = () => {
    const v = loop.verdictState().qte;
    if (!v) return 'stop:qte-no-model';
    const kind = v.kind;
    const widget = (v.plan || []).find((o) => o.op === 'sprite') || { x: SURFACE.width / 2, y: SURFACE.height / 2 };
    // [p6-QX] the finger is the device's touch parser (QX1 §2): a TAP is a down + a lift between two frames, read
    // by the NEXT frame tick (never a frame itself); a HOLD is a down whose lift comes later, read as the pressed
    // point every frame. Every press below is lifted again, so no pressed point outlives the hand that made it.
    const tapAt = (x, y) => { loop.qteTouch('press', x, y); loop.qteTouch('release', x, y); };
    const qteLive = () => loop.verdictState().qte !== null;
    if (kind === 'tabRush' || kind === 'tab') {
      // [p6-QT] THE TAB FAMILY IS PLAYED BY ITS OWN RULE (THEATER; QT1-tabrush.md): a ring takes a
      // touch only in its CURRENT state (11 APPEAR frames ignore it, @0x1f7cd0), a touch counts iff it
      // lands within 75 design px of the ring centre (@0x1f76cc/@0x1f8148) — the centre is published by
      // the model's plan() sprite (x%,y% of the 1280x768 view, @0x1f8c32-@0x1f8c52) — and an idle ring
      // TIMES OUT after its budget of CURRENT frames (@0x1f76b4) = LOSE. Digit 0 plays it right (one
      // tap at each ring's centre while it is current — a press is judged by the NEXT frame tick,
      // @0x27b844); digit 1 never touches it, so every ring times out and the chain/tab LOSES (a real
      // branch: both legs release through the band lane). The chain is the op140 rows the op139+Nxop140
      // group added as a unit (all N are present when the park lands — R10.1); the op139 count is only
      // a vector::reserve hint (@0x1f8db8), so a declared count the rows do not match stops BY NAME
      // (tabRush-node:N, unobserved). Credit = the observed release only.
      const opt = pick(2, loop.block);
      if (kind === 'tabRush') {
        const have = v.state?.nodes?.length ?? 0;
        if (have < (v.spec?.nodes ?? 1)) return `stop:qte-unjudged:tabRush-node:${have + 1}`;
      }
      for (let i = 0; i < 4000 && qteLive(); i += 1) {
        if (opt === 0) {
          const q = loop.verdictState().qte;
          const ring = (q.plan || []).find((o) => o.op === 'sprite' && o.state === 'current');
          if (ring) tapAt(ring.x, ring.y);
        }
        innerTick();
      }
      return afterVerdictTry(() => !qteLive(), 'qte');
    }
    if (kind === 'slide') {
      // [p6-QX] THE SLIDE IS A CHECKPOINT CHAIN (THEATER QTEElementSlide @0x200844): the nodes of the key are struck in
      // order by the frame's move (else down) edge within 110·zoom px (@0x2007d4), one node a frame; the device shows
      // the path itself (the guide, @0x200328) and the timer sprite FAILS the slide after +8 frames of its countdown
      // (@0x1ffe74). Digit 0 drags the finger node to node as the model publishes them (state.nodes, framebuffer =
      // design units at scale 100); digit 1 never touches it and the timer LOSES it (a real branch). No distance, no lift.
      const opt = pick(2, loop.block);
      if (opt === 0) {
        let down = false;
        for (let i = 0; i < 2000 && qteLive(); i += 1) {
          const q = loop.verdictState().qte;
          const n = (q.state.nodes || [])[q.state.nodesDone];
          if (n) {
            if (!down) { loop.qteTouch('press', n.x, n.y); down = true; } else loop.qteTouch('moved', n.x, n.y);
          }
          innerTick();
        }
        if (down) loop.qteTouch('release', 0, 0);
      } else {
        for (let i = 0; i < 2000 && qteLive(); i += 1) innerTick();
      }
      return afterVerdictTry(() => !qteLive(), 'qte');
    }
    // [p6-QX] RUSH / RELEASE are THEATER Timer elements (QX1 §3): an 18-frame APPEAR, then a time limit of +8 =
    // the op's first operand in CURRENT frames (@0x1f7e4e arms, @0x1f7e96 FAILS) — idleness LOSES, it never waits
    // forever. Rush fills on each frame's touch-DOWN inside the circle (@0x1f8180), release on the pressed point
    // polled every frame (@0x1f801e), and the release clock stands while the finger holds inside (@0x1f80c8).
    if (kind === 'rush') {
      // digit 0 taps inside once a frame; digit 1 taps far outside (fills nothing) and the clock LOSES it.
      const opt = pick(2, loop.block);
      for (let i = 0; i < 2000 && qteLive(); i += 1) {
        const q = loop.verdictState().qte;
        if (q.state.el === 0) tapAt(opt === 0 ? widget.x : widget.x + 9000, widget.y); // (9000)^2 > r^2 for ANY r the bytes arm
        innerTick();
      }
      return afterVerdictTry(() => !qteLive(), 'qte');
    }
    if (kind === 'release') {
      // digit 0 holds the finger inside until the verdict, then lifts; digit 1 taps once and lets go — the bar
      // drains and the clock LOSES it.
      const opt = pick(2, loop.block);
      if (opt === 0) loop.qteTouch('press', widget.x, widget.y); else tapAt(widget.x, widget.y);
      for (let i = 0; i < 2000 && qteLive(); i += 1) innerTick();
      if (opt === 0) loop.qteTouch('release', widget.x, widget.y);
      return afterVerdictTry(() => !qteLive(), 'qte');
    }
    if (kind === 'timing') {
      // The marker oscillates after the 9-cut appear phase (PG6-30, phase 0 -> 1); a PRESS verdicts against
      // the window the last frame showed (P6-TQ: THEATER __ResultCheck @0x1fbc9c reads the down edge before the
      // marker moves) and enters the 30-frame ResultCommon hold (phase 2 WIN u32@16 / phase 3 LOSE u32@20,
      // @0x1fc2a4). Digit 0 waits for phase === 1 && inWindow; digit 1 waits for phase === 1 (pos 0 — outside
      // every shipped window) and presses. The press is position-free; never press -> never judges (@0x1fc1c8).
      const opt = pick(2, loop.block);
      return opt === 1
        ? driveTimingQteLose({ loop, tapAt, qteLive, innerTick, afterVerdictTry })
        : driveTimingQteWin({ loop, tapAt, qteLive, innerTick, afterVerdictTry });
    }
    return `stop:qte-unjudged:${kind}`;
  };
  /** THE TALENT POLL ([p6-AS step 5] H-BB3: the script parks are 'talk'
   *  motion now — the 'talent' wait kind is RETIRED (ROP6_PLAY_VERDICT_WAITS
   *  = [qte,minigame]) — and the press fires MODELESSLY (QuitSelectState
   *  @0x15bc9c runs triple[answer] whenever the panel is open). A fresh
   *  question (op145 @0x15c784: resolved=false, shadow 7) with the panel
   *  open (shadow > 4, the @0x15b39e gate) is answerable: the walk presses
   *  pick(2, block) (greedy TRUE, steered per question — the 98-belt key
   *  rides here as block steers). Returns true iff a press FIRED (its
   *  chase lands next tick, so the caller skips the rest of this
   *  iteration). Credit counts RELEASES (observed verdict:talent: crosses
   *  in drainCrosses), never receipts (AV3a §9 defect 2). */
  const answerTalentIfOpen = () => {
    const t = loop.verdictState().talent;
    if (!t || t.resolved || !(t.shadow > 4)) return false;
    const opt = pick(2, loop.block); // 0 = TRUE/_sgYesBut @0x15b45d, 1 = LIE/_sgNoBut @0x15b445
    const r = loop.talentPress(opt);
    verbTrace.push({ kind: 'talent', opt, status: r.status, scp: r.scp ?? null });
    return r.status === 'answered';
  };
  const cancelMinigameWithOutro = (game) => {
    const intro = game === 'keypad' ? 2 : (game === 'passDecode' ? 11 : 0);
    for (let i = 0; i < intro && loop.verdictState().minigame; i += 1) loop.minigameInput('tick');
    loop.minigameInput('cancel');
    if (game === 'keypad' || game === 'passDecode') {
      for (let i = 0; i < 11 && loop.verdictState().minigame; i += 1) loop.minigameInput('tick');
    }
    return afterVerdictTry(() => loop.verdictState().minigame === null, 'minigame');
  };
  const doMinigame = () => {
    const v = loop.verdictState().minigame;
    if (!v) return 'stop:minigame-no-model';
    const game = v.game;
    // [P6-AT] lockpick (op225) + dialLock (op230) are JUDGED since P6-AW: the
    // walk drives the model's own player-action API (AW-minigame.md §4) and the
    // model's compare decides — inputs only, never a harness win (trap #4). A
    // game the MODEL refuses (bad cylinder-set idx @0x1a2ab6 / dial SetDead
    // @0x1a71b4 — both unshipped) stays a NAMED stop, never a crash.
    if ((game === 'lockpick' || game === 'dialLock') && v.refused) return `stop:minigame-refused:${game}`;
    if (game === 'jigsaw') return 'stop:minigame-unjudged:jigsaw'; // op226 ships 0 commands — never armed
    if (game === 'lockpick') {
      const opt = pick(2, loop.block); // 0 = the careful win, 1 = the careless touch — both are legal players
      loop.minigameInput(opt === 0 ? driveLockpickWin : driveLockpickLose);
      return afterVerdictTry(() => loop.verdictState().minigame === null, 'minigame');
    }
    if (game === 'dialLock') {
      const opt = pick(2, loop.block); // 0 = dial the key (a winnable game's earned win; an unwinnable game's escapes fire 0), 1 = cancel
      loop.minigameInput(opt === 0 ? driveDialSolve : driveDialCancel);
      return afterVerdictTry(() => loop.verdictState().minigame === null, 'minigame');
    }
    // [P6-AT round 10] keypad (T228/T229/T230) + passDecode (T233) are JUDGED
    // through the AW §9.9 tick drives below (the models SELF-TICK: nothing in
    // the loop pumps state.tick(); a wrong ENTER LOSES @0x1ff216/@0x1a9688).
    // A game whose key did NOT materialise (v.refused) has no judgement
    // available at all: the digit space collapses to cancel + the 11-tick
    // outro (@0x1ff296 keypad / @0x1fce46 passDecode).
    if ((game === 'keypad' || game === 'passDecode') && v.refused) {
      pick(1, loop.block);
      return cancelMinigameWithOutro(game);
    }
    const solveFirst = game === 'rollNumber' || game === 'keypad' || game === 'passDecode' ? 2 : 1; // [0 = solve, 1 = cancel]
    if (pick(solveFirst, loop.block) === 1) return cancelMinigameWithOutro(game);
    if (game === 'keypad') {
      // type the model's OWN key digit-by-digit + ENTER + 71 ticks — the
      // model's compare decides, not the walk (driveKeypadWin, AW §9.9).
      loop.minigameInput(driveKeypadWin);
      return afterVerdictTry(() => loop.verdictState().minigame === null, 'minigame');
    }
    if (game === 'passDecode') {
      // type the 3 kept chars + ENTER + 42 ticks — the strike judge decides
      // (drivePassDecodeWin, AW §9.9).
      loop.minigameInput(drivePassDecodeWin);
      return afterVerdictTry(() => loop.verdictState().minigame === null, 'minigame');
    }
    if (game === 'rollNumber') {
      // roll each wheel to the key digit — the model's OWN compare judges
      loop.minigameInput(function solve() {
        const st = this;
        if (!st.key || typeof st.roll !== 'function') return;
        for (let i = 0; i < st.wheels.length; i += 1) {
          const delta = (st.key[i] - st.wheels[i] + 10) % 10;
          if (delta) st.roll(i, delta);
        }
      });
      return afterVerdictTry(() => loop.verdictState().minigame === null, 'minigame');
    }
    if (game === 'scratch') {
      // rub both FG tiles until the model's tile-average 80% gate completes
      // ([p6-C24] native raster @T 0x1f92d8; area-local press/move stream)
      for (const x0 of [0, 448]) {
        for (let y = -10; y <= 310 && loop.verdictState().minigame; y += 35) {
          loop.minigameInput('scratchPress', x0 - 20, y);
          loop.minigameInput('scratchMove', x0 + 120, y);
        }
      }
      return afterVerdictTry(() => loop.verdictState().minigame === null, 'minigame');
    }
    return `stop:minigame-unjudged:${game}`;
  };
  const afterVerdictTry = (released, kind = null) => {
    if (!released()) return 'stop:verdict-inert';
    if (kind) verdictsEarned[kind] += 1; // a release the MODEL judged — earned, never gifted
    return 'advanced';
  };

  // The re-tap round (retapOnCycle): a player whose objects are all tapped
  // taps THEM AGAIN before opening the menu — every re-fire runs against the
  // CURRENT flag store (the collision fire is unconditional @0x1aca80; blocks
  // like 309005 replay through their op195/CheckEvent legs and DO advance).
  // The round is bounded (one extra tap per listed object per field change /
  // per menu step), so a truly stuck hub still surfaces as the named cycle.
  let retapCursor = 0;
  let retapBudget = 0;
  let lastDrainField = null;
  /** A drained scene continues through the FIELD lane (or ends the walk).
   *  (The in-game menu close is NOT tried here: it rides the menu digit
   *  below, so the d6ace74/AJ prefix plays exactly as the live lanes drove
   *  it — taps only — and the close fires at the cycle as same-scene menu
   *  progress before any episode step.) */
  const drained = () => {
    const fs2 = loop.fieldState();
    if (!fs2.loaded) return 'stop:drained-no-field';
    // fieldSkips: objects the player walks PAST — skipping is a legal input
    // choice (the engine never forces a tap); whatever gate their completion
    // arms stays closed and the loop judges the story around it, honestly.
    const tappable = fs2.objects.filter((o) => !fieldSkips?.has(`${fs2.fieldNo}:${o.uid}`));
    if (fs2.fieldNo !== lastDrainField) { lastDrainField = fs2.fieldNo; retapCursor = 0; retapBudget = tappable.length; }
    const unseen = tappable.filter((o) => !seenObjects.has(`${fs2.fieldNo}:${o.uid}`));
    if (unseen.length === 0 && retapOnCycle && retapBudget > 0 && tappable.length > 0) {
      retapBudget -= 1;
      const o = tappable[retapCursor % tappable.length];
      retapCursor += 1;
      const r = loop.fieldTap({ objectId: o.uid }); // @0x1aca80, again, on the changed store
      if (!r.refusal) {
        lastFieldTap = { key: `${fs2.fieldNo}:${o.uid}`, uid: o.uid, fieldNo: fs2.fieldNo };
        lastCloseFire = null; // the tap supersedes the menu as the park's ride
        drainCrosses();
        return 'advanced';
      }
    }
    const options = [...unseen.map((o) => o.uid), 'hub'];
    // Tap steer: tag `tap:F` names the uid (or uid order) to tap FIRST on
    // field F — the first steered uid still unseen wins, consuming no digit.
    // Past the steered uids (or with no steer for this field) the walk falls
    // back to the positional pick. A steered uid that never appears is
    // silently unused, like any other steer.
    let sel;
    const tapSteer = steerMap?.get(`tap:${fs2.fieldNo}`);
    const tapOrder = tapSteer === undefined ? null : (Array.isArray(tapSteer) ? tapSteer : [tapSteer]);
    const steeredUid = tapOrder?.find((u) => options.includes(u));
    if (steeredUid !== undefined && steeredUid !== null) {
      sel = steeredUid;
      steerHits.set(`tap:${fs2.fieldNo}`, sel);
    } else {
      sel = options[pick(options.length)];
    }
    if (sel === 'hub') {
      lastFieldTap = null;
      const r = loop.mapFirstScript(); // @0x177a70 id-0 band leg (the hub re-entry the census calls a cycle without this door)
      if (r.refusal) return 'stop:hub-refused';
      drainCrosses();
      return 'advanced';
    }
    seenObjects.add(`${fs2.fieldNo}:${sel}`);
    const r = loop.fieldTap({ objectId: sel }); // @0x1aca80 collision fire
    if (r.refusal) return `stop:field-refused:${String(r.refusal).split(' ')[0]}`;
    lastFieldTap = { key: `${fs2.fieldNo}:${sel}`, uid: sel, fieldNo: fs2.fieldNo };
    lastCloseFire = null; // the tap supersedes the menu as the park's ride
    drainCrosses();
    return 'advanced';
  };

  /** Account one loop.tick() the same way everywhere (the outer frame
   *  loop AND the verdict recipes' inner ticks — a held release / a waited
   *  timing window costs real frames, and its verdict-fire chases land
   *  through the same drain). */
  const accountTick = () => {
    frames += 1;
    for (const e of loop.events()) {
      if (e.k === 'print' && HANGUL(e.text)) lines += 1;
      if (e.k === 'chapter-clear') clears += 1;
      if (e.k === 'map') {
        const bytes = readSlmRecord(e.args?.[0]); // Map::ShowField loads the shown map's OWN record
        if (bytes) loop.loadFieldBytes(bytes, e.args?.[0]);
      }
    }
    drainCrosses();
  };
  const innerTick = () => { const r = loop.tick(); accountTick(); return r; };

  let stop = 'frame-cap';
  let detail = null;
  for (let i = 0; i < capFrames; i += 1) {
    const r = loop.tick();
    accountTick();
    // A modeless talent press IS the progress (its chase lands next tick):
    // skip the rest of this iteration so no field tap fires alongside it.
    if (r.status !== 'refused' && answerTalentIfOpen()) continue;
    if (cycleBlock !== null) {
      // THE MENU DIGIT (P6-AR, PLAYER-gated P6-AT): a walk drained at a HUB
      // CYCLE — named at block:2000 on map 1 (the round-8 wall; band = record
      // u32@+0x20, map 1's is 2000) or at any later episode's hub band — may
      // spend its next digit on the episode menu, steered by the ladder map
      // (H-AU4: +8 order, hub-first per episode):
      //  - TRUE arm: the mission-row tap @0x188d10 (row idx with enable 1,
      //    @0x188d48-@0x188d50) -> StartGame @0x177784 -> TRUE arm @0x176424
      //    (Map+0x18 = SET_16[row].word+8 RAW, Map+8 = 0 @0x176428, the
      //    save-Lane `bl @0x19c920` Load is the port's named no-op) ->
      //    SetIngameState(5) @0x17780e -> ShowField itte-EQ @0x177aa6-@0x177aaa
      //    shows (Map+8, -1) = MAP 0 (1_0.bin ships, band 1000) ->
      //    RunMapFirstScript @0x177ae6 fires the slot RAW (@0x177a42-@0x177a44,
      //    cleared @0x177a4e). Fires the lowest-+8 unfired row the DEVICE
      //    LISTS NOW (clear != 0 — the @0x18b0c2 beq gate, read through the
      //    loop's own GetClearGoalState @0x152458; armed by real op220/223
      //    play, never gifted). A hidden row is never fired.
      //  - FALSE arm: with no listed unfired row, the episode-entry tap
      //    (NewStart @0x1877ec lane: goalIdx -1, enable 0) FALSE-arms the
      //    lowest episode with unfired rows whose hub is unentered — hub map
      //    from SET_15 s16@+0x14 @0x17644e, slot -1 @0x17643c — and the hub
      //    prologue arms that episode's first row (hub-31 also dones
      //    101/102/120 through the menu-close legs above).
      // The lane is NOT map-1-bound in the engine: StartGame's only callers
      // are the IN-GAME forms (EpisodeMenu OnSpriteEnd_CheckClose
      // @0x188216/@0x188270, MainMenu @0x19107c), so the digit rides every
      // named cycle. Digit 1 DECLINES and the AL-named cycle stop stands.
      // Positional mode (listingGate false) fires the ladder in +8 order
      // regardless of listing — NOT a player route (H-AU4/H-AX7 measure).
      // THE IN-GAME MENU CLOSE rides first, before any episode step: a player
      // whose taps are exhausted tries the menu (talk button -> mode 2,
      // _sgTalkBut__OnAction @0x15e686; IngameClose @0x15e13c dispatches on
      // [IngameGame+0x114] @0x15e140). With no op196 arming ([GS+0x330] = -1,
      // InitSaveDGameData @0x15356a) the close fires NOTHING (the
      // RunEventScript -1 skip @0x1779aa) and the digit falls through to the
      // episode menu; with an arming (op196(1,code) @0x14b356) it fires the
      // mission code through the band lane (@0x15e1a0 -> RunEventScript
      // @0x15e1a8 -> the +band add @0x177990) — the ONLY entry to 2014
      // (op196(1,14)@2012; the menu-gated epi-0 chapter the AJ walk missed),
      // to 34004/35004 (H-AU2; AO-play4 §H-AU2) and to every other op196-gated
      // block. Deterministic (armed -> fire, unarmed -> nothing): no policy
      // digit — like a text tap. The menu-fire chases at the next tick's
      // event scan (the loop's menu-fire leg), exactly like a verdict-fire.
      // GUARD: a close that would re-fire the SAME (headSeq, band) on the
      // SAME visible store is skipped — the fire-streak would count it as a
      // cycle anyway, and without the guard an unconsumed arming spins the
      // cycle->close->fire loop to the frame cap instead of stopping BY NAME.
      // closeSkips (climb search): the player does NOT open the menu at this
      // cycle — a close that led to an unjudgeable park is declined on the
      // re-walk, exactly like walking past a field object.
      if (prefix === null) prefix = { blocks: visited.size, lines, taps, frames }; // the d6ace74/AJ prefix, frozen at the FIRST cycle
      {
        const gs = loop.gameSwitch();
        const closeKey = `${gs.headSeq | 0}:${loop.defOffsetState().defOffset}`;
        const closeDigest = digest();
        const refire = lastClose !== null && lastClose.key === closeKey && lastClose.digest === closeDigest;
        if (!refire && !closeSkips?.has(cycleBlock)) {
          const mo = loop.openIngameMenu(2);
          if (mo.armed) {
            const mc = loop.closeIngameMenu();
            if (mc.fired !== null && mc.fired !== undefined) {
              menuCloses += 1;
              taps += 1; // the menu open+close is real touches too
              lastClose = { key: closeKey, digest: closeDigest };
              lastCloseFire = { key: cycleBlock, fired: mc.fired };
              lastFieldTap = null; // a later park rode the menu, not a tap — no tap-skip escalation
              verbTrace.push({ kind: 'menu-close', mode: mc.mode, fired: mc.fired });
              cycleBlock = null; // the menu fire IS the progress; the streak re-measures from here
              lastDrainField = null;
              drainCrosses();
              continue;
            }
          }
        }
      }
      // [p6-BB] H-BB1: a single-row drive has NO menu digit — the cycle ends
      // the ROW (terminally; the driver advances rows itself, fresh VM each).
      if (singleRow) { stop = 'cycle'; detail = `block:${cycleBlock}`; break; }
      const unfired = ladder.filter((r) => !firedRows.has(r.goalIdx)).sort((a, b) => a.firstScript - b.firstScript);
      const listed = listingGate ? unfired.filter((r) => loop.getClearGoalState(r.goalIdx) !== 0) : unfired;
      let action = null; // {t:'true',row} | {t:'false',epi} | {t:'wrap'}
      if (listed.length > 0) action = { t: 'true', row: listed[0] };
      else if (!listingGate && menuWrap && ladder.length) action = { t: 'wrap' };
      else if (listingGate && unfired.length > 0) {
        const epis = [...new Set(unfired.map((r) => r.epi))].sort((a, b) => a - b);
        const hubEpi = epis.find((e) => !enteredHubs.has(e)) ?? null;
        if (hubEpi !== null) action = { t: 'false', epi: hubEpi };
      }
      if (!action) {
        stop = unfired.length === 0 ? 'cycle-menu-exhausted' : 'menu-listed-exhausted';
        detail = `block:${cycleBlock}`;
        break;
      }
      const opt = pick(2, `menu:${cycleBlock}`);
      if (opt !== 0) { stop = 'cycle'; detail = `block:${cycleBlock}`; break; }
      if (action.t === 'true') {
        const next = action.row;
        if (next.goalIdx < 0 || next.goalIdx >= 278) { stop = 'menu-row-oob'; detail = String(next.goalIdx); break; }
        // THE TYPE DISCIPLINE ON THE FIRE PATH (H-AQ3): @0x176422 arms word+8
        // with NO type or bounds test, so a type-1 row would fire its small
        // ordinal raw. The row's type byte is re-read from the sheet at every
        // arm (the loop's verb refuses type-1 too since P6-AS; the verifier
        // never tries one either way).
        const s16 = boot.tables.sheets.SET_16;
        const rowType = new DataView(s16.rows.buffer, s16.rows.byteOffset + next.goalIdx * s16.stride, s16.stride).getInt8(4); // GetGoalType @0x152bd0 (ldrb+sxtb)
        if (rowType !== 0) { stop = 'menu-type1-refused'; detail = `row:${next.goalIdx}:type:${rowType}`; break; }
        const preArm = loop.defOffsetState();
        // [p6-AV28] V1: the device's row tap is StartGame(1, 1, epi, row) (BB
        // §5) — the episode index rides WITH the row, arming [GS+6] so the
        // clear's EpiState write lands and the T34 door opens. Goal-only left
        // [GS+6] at -1 (write refused, door closed) in every walk.
        const se = loop.startEpisode({ epiNum: next.epi, goalIdx: next.goalIdx }); // the landed verb — the loop ARMED, not the walk
        if (se.refusal) { stop = 'menu-arm-refused'; detail = `${next.goalIdx}:${se.refusal}`; break; }
        if (preArm.defLocked) carriedLocks.push({ row: next.goalIdx, band: preArm.defOffset }); // [p6-BB] H-BB1: armed under a CARRIED lock (observation only — the TRUE fire is RAW-immune @0x177a42)
        firedRows.add(next.goalIdx);
        menuFires.push(next);
        taps += 1; // the row tap is a real touch too
        const b0 = readSlmRecord(0);
        if (b0) {
          const lr = loop.loadFieldBytes(b0, 0); // ShowField's load @0x177aba (band arms only while unlocked @0x177ac4-@0x177ad4)
          if (lr?.refusal) { stop = 'menu-field-refused'; detail = String(lr.refusal); break; }
        }
        const mf = loop.mapFirstScript(); // slot >= 0 -> RunEventScript(slot, 1) RAW @0x177a42-@0x177a44
        if (mf.refusal) { stop = 'menu-fire-refused'; detail = String(mf.refusal); break; }
        cycleBlock = null; // the episode start IS the progress; the streak re-measures from here
        lastDrainField = null; // a fresh episode gets a fresh re-tap round
        lastFieldTap = null; // a later park rode the menu, not a tap — no skip escalation
        lastCloseFire = null;
        drainCrosses();
        continue;
      }
      if (action.t === 'wrap') {
        const next = ladder[0];
        const se = loop.startEpisode({ goalIdx: next.goalIdx });
        if (se.refusal) { stop = 'menu-arm-refused'; detail = `${next.goalIdx}:${se.refusal}`; break; }
        menuFires.push(next);
        taps += 1;
        const b0 = readSlmRecord(0);
        if (b0) loop.loadFieldBytes(b0, 0);
        const mf = loop.mapFirstScript();
        if (mf.refusal) { stop = 'menu-fire-refused'; detail = String(mf.refusal); break; }
        cycleBlock = null;
        lastDrainField = null;
        lastFieldTap = null;
        lastCloseFire = null;
        drainCrosses();
        continue;
      }
      // FALSE arm: the episode-entry tap for the lowest episode with unfired
      // rows whose hub is unentered (hub map from SET_15, slot -1).
      const preHub = loop.defOffsetState();
      const fe = loop.startEpisode({ epiNum: action.epi, goalIdx: -1 });
      if (fe.refusal) { stop = 'menu-hub-refused'; detail = `epi:${action.epi}:${fe.refusal}`; break; }
      if (preHub.defLocked) carriedLocks.push({ epi: action.epi, band: preHub.defOffset }); // [p6-BB] H-BB1: hub entered under a CARRIED lock (observation only — the slot -1 leg fires the stale band device-truly @0x177a70)
      enteredHubs.add(action.epi);
      hubFires.push({ epi: action.epi, hubMap: fe.hubMap });
      taps += 1; // the episode tap is a real touch too
      const bh = readSlmRecord(fe.hubMap); // ShowField's load @0x177aba for the hub map
      if (!bh) { stop = 'menu-hub-refused'; detail = `epi:${action.epi}:record-missing:${fe.hubMap}`; break; }
      const lh = loop.loadFieldBytes(bh, fe.hubMap);
      if (lh?.refusal) { stop = 'menu-hub-refused'; detail = `epi:${action.epi}:${lh.refusal}`; break; }
      const mh = loop.mapFirstScript(); // slot -1 -> the hub band head ABSOLUTE @0x177a70-@0x177a74
      if (mh.refusal) { stop = 'menu-hub-fire-refused'; detail = `epi:${action.epi}:${mh.refusal}`; break; }
      cycleBlock = null;
      lastDrainField = null;
      lastFieldTap = null;
      lastCloseFire = null;
      drainCrosses();
      continue;
    }
    if (r.status === 'refused' || r.status === 'seam') {
      // A seam may still carry live tap waits — drain them first (text under a
      // qte park is a real player tap too), and answer an open choice.
      if (!answerChoiceIfOpen()) { stop = 'choice-no-rows'; detail = String(r.block); break; }
      if (!drainTapWaits()) { stop = 'choice-no-rows'; detail = String(r.block); break; }
      if (r.status === 'refused') {
        stop = classifyRefusal(r.refusal) ?? 'refused';
        // Talent motion holds name their park block (like every verdict
        // stop) — the belt-entry block is the finding, not the refusal name.
        detail = (stop === 'talent-fresh-hold' || stop === 'talent-stale-hold') ? `block:${r.block}` : (r.refusal?.name ?? null);
        break;
      }
      const kind = /seam:wait:(\w+)/.exec(r.refusal?.name ?? '')?.[1];
      onSeam?.({ block: r.block, kind, qte: loop.verdictState().qte?.kind ?? null, qteSpec: loop.verdictState().qte?.spec?.kind ?? loop.verdictState().qte?.spec ?? null, mg: loop.verdictState().minigame?.game ?? null, mgRefused: loop.verdictState().minigame?.refused ?? null, waits: loop.waits() });
      // [p6-AS step 5] H-BB3: a seam:wait:talent never occurs anymore (the
      // 'talent' wait kind is RETIRED — talent answers ride the modeless
      // poll above); if one ever appears the walk stops NAMED (no verdict
      // model exists to judge it), never crashes.
      const did = kind === 'qte' ? doQte() : kind === 'talent' ? 'stop:talent-no-model' : kind === 'minigame' ? doMinigame() : `stop:seam-other:${kind}`;
      if (did.startsWith('stop:')) { stop = did.slice(5); detail = `block:${r.block}`; break; }
      continue;
    }
    // live frame: answer the plain tap waits
    if (!answerChoiceIfOpen()) { stop = 'choice-no-rows'; detail = String(r.block); break; }
    if (!drainTapWaits()) { stop = 'choice-no-rows'; detail = String(r.block); break; }
    if (r.status === 'done') {
      if (ending !== null) { stop = `ending:${ending}`; detail = `block:${r.block}`; break; }
      const did = drained();
      if (did.startsWith('stop:')) { stop = did.slice(5); detail = `block:${r.block}`; break; }
    }
    const cs = loop.crossState();
    if (cs.chases > 400) { stop = 'cross-budget'; detail = `block:${r.block}`; break; } // the loop names it too; belt + braces
  }

  const cs = loop.crossState();
  return {
    head,
    stop,
    detail,
    ending,
    cleared: ROP6_CLEAR_ENDINGS.includes(ending ?? -1) && clears > 0,
    clears,
    silentMisses,
    menuSteps: menuFires.length,
    menuFires: menuFires.map((r) => `${r.goalIdx}>${r.firstScript}`),
    hubSteps: hubFires.length,
    hubFires: hubFires.map((h) => `epi${h.epi}>hub${h.hubMap}`),
    menuCloses,
    menuListed: ladder.filter((r) => loop.getClearGoalState(r.goalIdx) !== 0).map((r) => r.goalIdx), // type-0 rows the device lists at the stop
    prefix: prefix ? { ...prefix } : null,
    lastFieldTap,
    lastCloseFire,
    carriedLocks: carriedLocks.map((c) => ({ ...c })),
    steerHits: Object.fromEntries(steerHits),
    verbTrace: verbTrace.slice(-12),
    fireTail: firedList.slice(-40),
    executedTail: loop.executedBlocks().slice(-16), // [p6-AT round 10] H-AT2: the TRUE execution tail (op3-invisible included) at the stop — attribution, never a floor
    verdictsEarned: { ...verdictsEarned },
    verdictTrail, // [p6-AT round 10] every `verdict:<kind>:<scp>` cross, in order — attribution, never a floor
    blocks: visited.size,
    blockSet: [...visited].sort((a, b) => a - b),
    lines,
    taps,
    choices,
    frames,
    chases: cs.chases,
    crosses: cs.crosses,
    pathHead: cs.path.slice(0, 6),
    pathTail: cs.path.slice(-8),
    finalBlock: loop.block,
  };
}

function memStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

/** Enumerate policies: every branch of the first `depth` decision points,
 *  each with at most `width` options (clamped per-point during the walk).
 *  BOUND (stated, not implied): width^depth routes; decision `i` of a walk is
 *  clamped to the real arity the shipped bytes expose at that point (a 2-row
 *  choice never sees digit 2), so every route is a legal player, never a
 *  phantom branch. */
export function enumeratePolicies(depth, width = 3) {
  if (depth <= 0) return [[]];
  const out = [];
  const rec = (prefix) => {
    if (prefix.length === depth) { out.push(prefix.slice()); return; }
    for (let k = 0; k < width; k += 1) { prefix.push(k); rec(prefix); prefix.pop(); }
  };
  rec([]);
  return out;
}

/**
 * THE CLIMB SEARCH (P6-AR round 2) — one player's policy, escalated only
 * where the bytes REFUSE a verdict. Every segment is a FRESH greedy walk
 * (digit 0: climb the ladder, first-unseen tap, inside press, TRUE): the loop
 * and the committed models judge every one of its inputs. A segment that
 * STOPS on an un-judgeable park entered by a field tap re-walks with that
 * object skipped — walking past a minigame is a legal player input (the
 * engine never forces the tap); whatever the skip costs the story, the VM
 * decides through its own flag checks, never this harness. A segment that
 * STOPS on an un-judgeable park entered by an IN-GAME MENU CLOSE re-walks
 * with that close declined (closeSkips) — not opening the menu at that drain
 * is equally legal. A segment that STOPS on an ending re-walks past it
 * (endingSkips) so the same climb can collect the later endings — the nine
 * heads are nine beats of ONE story.
 * Nothing is ever resolved by fiat (trap #4): judgeable parks (tab/slide/
 * rush/release/timing/keypad-with-materialised-key/rollNumber/scratch/
 * lockpick/dialLock) are ENTERED and played to the model's verdict, win or
 * lose; talent questions are answered by modeless press (H-BB3).
 * `listingGate` true (default) = the PLAYER climb: TRUE arms fire ONLY listed
 * rows and FALSE arms enter hubs (H-AU4). false = the positional drive
 * through the ladder regardless of listing — NOT a player route, reported
 * separately (rows the device hides offline).
 */
const UNJUDGED_STOP = /^(qte-unjudged|minigame-unjudged|verdict-inert|qte-no-model|minigame-no-model|talent-no-model)/;

const ENDING_PLAN_CACHE = new Map();
export const ENDING_ACTION_PLANS = Object.freeze({
  'ep2-climax': Object.freeze([{ a: 'choice', row: 0 }, { a: 'tap', uid: 5 }]),
  'ep3-climax': Object.freeze([
    { a: 'pass', item: 163, char: 1 }, { a: 'pass', item: 171, char: 0 },
    { a: 'merge', x: 164, y: 166 }, { a: 'choice', row: 0 },
    { a: 'merge', x: 165, y: 167 }, { a: 'choice', row: 1 },
    { a: 'merge', x: 168, y: 169 }, { a: 'merge', x: 171, y: 170 },
    { a: 'choice', row: 1 }, { a: 'merge', x: 172, y: 170 },
    { a: 'choice', row: 0 }, { a: 'merge', x: 173, y: 170 },
    { a: 'choice', row: 2 }, { a: 'pass', item: 175, char: 0 },
    { a: 'choice', row: 0 }, { a: 'choice', row: 0 }, { a: 'choice', row: 2 },
  ]),
  'ep4-climax': Object.freeze([{ a: 'menu', mode: 2 }]),
  'ep5-secret-bridge': Object.freeze([]),
});

function itemPassScriptOf(tables, item) {
  const s11 = tables?.sheets?.SET_11;
  if (!s11 || item < 0 || item >= s11.count) return -1;
  const v = new DataView(s11.rows.buffer, s11.rows.byteOffset + item * s11.stride, s11.stride).getUint32(0xc, true);
  return v === 0xffffffff ? -1 : v;
}

function loadEndingPlan(planKind) {
  if (ENDING_PLAN_CACHE.has(planKind)) return ENDING_PLAN_CACHE.get(planKind);
  const libDir = path.join(root, 'tests', 'headless', 'lib');
  let plan = null;
  if (planKind === 'ep0-serial0-12') {
    const s0 = JSON.parse(fs.readFileSync(path.join(libDir, 'rop6-newgame-serial0.plan.json'), 'utf8')).plan;
    const s12 = JSON.parse(fs.readFileSync(path.join(libDir, 'rop6-newgame-serial12.plan.json'), 'utf8')).plan;
    const steps0 = s0.steps.map((s, idx) => (idx >= 1231 && s.a === 'tap' && s.uid === 2 && s.expect?.map === 20 ? { ...s, uid: 5 } : s));
    plan = { dsl: '1.1', start: s0.start, steps: [...steps0, ...s12.steps] };
  } else if (planKind === 'ep1-s30') {
    const lad = JSON.parse(fs.readFileSync(path.join(libDir, 'rop6-ladder-samples.plan.json'), 'utf8'));
    const sample = lad.samples.find((s) => s.serial === 30 && s.row === 52);
    plan = sample?.plan ?? null;
  }
  ENDING_PLAN_CACHE.set(planKind, plan);
  return plan;
}

function createEndingLoop(solveEnv, rngSeed, { bridgeClearAll = false } = {}) {
  const gs = solveEnv.freshGameSwitch();
  if (bridgeClearAll) gs.setChallengeGrade(22, 2); // Theater bridge `clear all` write #12 (@0x1e0f7c)
  const loop = createRoP6PlayLoopOf(solveEnv, gs, rngSeed);
  return { gs, loop };
}

function createRoP6PlayLoopOf(solveEnv, gs, rngSeed) {
  return solveEnv._createLoop({
    boot: { chunks: solveEnv.chunks, gameSwitch: gs, entry: solveEnv.boot.entry, ctx2dOf: () => null },
    tables: solveEnv.tables,
    surface: SURFACE,
    storage: memStorage(),
    rng: solveEnv._makeLcg(rngSeed >>> 0),
    now: createRoP6TickClock().now,
    sprites: solveEnv.sprites,
    talentUi: true,
    qteGeomFor: (spec) => (spec.kind === 'rush' || spec.kind === 'release' || spec.kind === 'timing'
      ? { surfaceW: 1280, surfaceH: 768, radius: 144, widgetH: 288 } : null),
  });
}

function tickEndingOnce(loop, solveEnv, acc) {
  const r = loop.tick();
  acc.frames += 1;
  for (const e of loop.events()) {
    if (e.k === 'print' && HANGUL(e.text)) acc.lines += 1;
    if (e.k === 'chapter-clear') acc.clears += 1;
  }
  if (r.holdField !== undefined && r.holdField !== null) {
    const b = solveEnv.slmBytes(r.holdField);
    if (b) {
      solveEnv.ensureSprites(b);
      loop.preloadFieldBytes(b, r.holdField);
    }
  }
  return r;
}

function drainEndingLoop(loop, solveEnv, acc, { stopOnChoice = false, allowTimerBit = null, gs = null, maxTicks = 8000 } = {}) {
  const tickFn = () => tickEndingOnce(loop, solveEnv, acc);
  for (let i = 0; i < maxTicks; i += 1) {
    const r = tickFn();
    const w = loop.waits();
    if (w.includes('text')) { loop.advanceText(); acc.taps += 1; continue; }
    if (w.includes('itempop')) { loop.closePopup(); acc.taps += 1; continue; }
    if (w.includes('printpopup')) { loop.resolvePrintPopup(); acc.taps += 1; continue; }
    if (w.includes('choice')) {
      if (stopOnChoice) return { status: 'choice' };
      loop.answerChoice(0);
      acc.taps += 1;
      acc.choices += 1;
      continue;
    }
    if (r.status === 'seam' && r.refusal?.name === 'seam:wait:qte') { playQteWin(loop, tickFn); acc.taps += 1; continue; }
    if (r.status === 'seam' && r.refusal?.name === 'seam:wait:minigame') { playMinigameWin(loop, { scratch: solveEnv.scratchGeometry() }); acc.taps += 1; continue; }
    if (r.status === 'done' || r.status === 'idle') {
      if (allowTimerBit !== null && gs && gs.getSwitchEvent(allowTimerBit) !== 0) {
        loop.timerHudDraw();
        continue;
      }
      return { status: r.status };
    }
    if (r.status === 'refused') return { status: 'refused', refusal: r.refusal };
  }
  return { status: 'frame-cap' };
}

function collectCrossMetrics(loop, targetEnding) {
  const pathLog = loop.crossState().path;
  const visited = new Set();
  const verdictsEarned = { qte: 0, talent: 0, minigame: 0 };
  const verdictTrail = [];
  let ending = null;
  for (const entry of pathLog) {
    const m = /:(-?\d+)$/.exec(entry);
    const blk = m ? (Number(m[1]) | 0) : null;
    if (blk !== null && blk >= 1000) visited.add(blk);
    if (blk === targetEnding) ending = targetEnding;
    if (entry.startsWith('verdict:')) {
      verdictTrail.push(entry);
      if (entry.startsWith('verdict:qte:')) verdictsEarned.qte += 1;
      else if (entry.startsWith('verdict:talent:')) verdictsEarned.talent += 1;
      else if (entry.startsWith('verdict:minigame:')) verdictsEarned.minigame += 1;
    }
  }
  const executed = loop.executedBlocks();
  if (ending === null && executed.includes(targetEnding)) {
    ending = targetEnding;
    visited.add(targetEnding);
  }
  return { pathLog, visited, verdictsEarned, verdictTrail, ending };
}

function summarizeEndingWalk(spec, loop, acc, failStop = null) {
  const { pathLog, visited, verdictsEarned, verdictTrail, ending } = collectCrossMetrics(loop, spec.id);
  const cs = loop.crossState();
  const stop = failStop ?? (ending !== null ? `ending:${ending}` : 'ending-missed');
  return {
    kind: 'ending-climb',
    mode: spec.mode,
    episode: spec.episode,
    row: spec.row,
    head: spec.head,
    stop,
    detail: `block:${loop.block}`,
    ending,
    cleared: ROP6_CLEAR_ENDINGS.includes(ending ?? -1) && acc.clears > 0,
    clears: acc.clears,
    silentMisses: 0,
    menuSteps: spec.row !== null ? 1 : 0,
    menuFires: spec.row !== null ? [`${spec.row}>${spec.head}`] : [],
    hubSteps: spec.row === null ? 1 : 0,
    hubFires: spec.row === null ? [`epi${spec.episode}>hub322`] : [],
    menuCloses: acc.menuCloses,
    menuListed: [],
    prefix: null,
    lastFieldTap: null,
    lastCloseFire: null,
    carriedLocks: [],
    steerHits: {},
    verbTrace: [],
    fireTail: [...visited].slice(-40),
    executedTail: loop.executedBlocks().slice(-16),
    verdictsEarned,
    verdictTrail,
    blocks: visited.size,
    blockSet: [...visited].sort((a, b) => a - b),
    lines: acc.lines,
    taps: acc.taps,
    choices: acc.choices,
    frames: acc.frames,
    chases: cs.chases,
    crosses: cs.crosses,
    pathHead: pathLog.slice(0, 6),
    pathTail: pathLog.slice(-8),
    finalBlock: loop.block,
  };
}

function runPlanEndingRoute(solveEnv, spec, rngSeed) {
  const plan = loadEndingPlan(spec.planKind);
  if (!plan) return { kind: 'ending-climb', mode: spec.mode, row: spec.row, head: spec.head, stop: 'plan-missing', detail: spec.planKind, ending: null, blocks: 0, blockSet: [], verdictsEarned: { qte: 0, talent: 0, minigame: 0 } };
  const startState = { setup: [{ startEpisode: { epiNum: spec.episode, goalIdx: spec.row } }, { loadField: 0 }, { mapFirst: true }], seed: rngSeed };
  const ex = executePlan(solveEnv, startState, plan, { stopAtFirstFailure: true });
  const acc = {
    frames: ex.sim.ticks,
    lines: plan.steps.filter((s) => s.a === 'advance').length,
    taps: ex.stepsRun,
    choices: plan.steps.filter((s) => s.a === 'choice').length,
    clears: ex.sim.cleared,
    menuCloses: plan.steps.filter((s) => s.a === 'menu' && s.mode === 2).length,
  };
  if (!ex.ok) return summarizeEndingWalk(spec, ex.sim.loop, acc, `plan-failed:${ex.failures[0]?.why ?? 'unknown'}`);
  drainEndingLoop(ex.sim.loop, solveEnv, acc, { stopOnChoice: false });
  return summarizeEndingWalk(spec, ex.sim.loop, acc);
}

function applyEndingAction(loop, solveEnv, acc, step) {
  if (step.a === 'choice') {
    loop.answerChoice(step.row);
    acc.taps += 1;
    acc.choices += 1;
    return null;
  }
  if (step.a === 'tap') {
    const r = loop.fieldTap({ objectId: step.uid });
    acc.taps += 1;
    return r.refusal ? `tap-refused:${step.uid}` : null;
  }
  if (step.a === 'menu') {
    const o = loop.openIngameMenu(step.mode ?? 2);
    const c = o.armed ? loop.closeIngameMenu() : null;
    acc.taps += 1;
    if (!c || c.fired === null || c.fired === undefined) return 'menu-fires-nothing';
    acc.menuCloses += 1;
    return null;
  }
  if (step.a === 'pass') {
    const slot = loop.itemState().slots.lastIndexOf(step.item);
    if (slot < 0) return `pass-not-held:${step.item}`;
    const ps = itemPassScriptOf(solveEnv.tables, step.item);
    loop.invenPass(slot, ps, step.char);
    acc.taps += 1;
    return null;
  }
  if (step.a === 'merge') {
    const slots = loop.itemState().slots;
    const i = slots.indexOf(step.x);
    const j = step.x === step.y ? slots.indexOf(step.y, i + 1) : slots.indexOf(step.y);
    if (i < 0 || j < 0) return `merge-not-held:${step.x}+${step.y}`;
    const m = loop.invenMerge(i, j);
    if (m.popup?.itempop) loop.invenMergePopClose();
    acc.taps += 1;
    return null;
  }
  return `unknown-action:${step.a}`;
}

function runActionEndingRoute(solveEnv, spec, rngSeed) {
  const { loop } = createEndingLoop(solveEnv, rngSeed, { bridgeClearAll: spec.mode === 'bridge-clear-all' });
  const acc = { frames: 0, lines: 0, taps: 1, choices: 0, clears: 0, menuCloses: 0 };
  if (spec.row !== null) {
    loop.startEpisode({ epiNum: spec.episode, goalIdx: spec.row });
    loop.loadFieldBytes(solveEnv.slmBytes(0), 0);
  } else {
    const se = loop.startEpisode({ epiNum: spec.episode, goalIdx: -1 });
    const hb = solveEnv.slmBytes(se.hubMap);
    if (hb) { solveEnv.ensureSprites(hb); loop.loadFieldBytes(hb, se.hubMap); }
  }
  loop.mapFirstScript();
  const steps = ENDING_ACTION_PLANS[spec.planKind] ?? [];
  drainEndingLoop(loop, solveEnv, acc, { stopOnChoice: steps.length > 0 });
  for (let i = 0; i < steps.length; i += 1) {
    const err = applyEndingAction(loop, solveEnv, acc, steps[i]);
    if (err) return summarizeEndingWalk(spec, loop, acc, err);
    drainEndingLoop(loop, solveEnv, acc, { stopOnChoice: i + 1 < steps.length && steps[i + 1].a === 'choice' });
  }
  return summarizeEndingWalk(spec, loop, acc);
}

function runEp5RevolverRoute(solveEnv, spec, rngSeed) {
  const { gs, loop } = createEndingLoop(solveEnv, rngSeed);
  const acc = { frames: 0, lines: 0, taps: 1, choices: 0, clears: 0, menuCloses: 0 };
  loop.startEpisode({ epiNum: 5, goalIdx: 265 });
  loop.loadFieldBytes(solveEnv.slmBytes(0), 0);
  loop.mapFirstScript();
  // Map 378 op218 stealth timer: EventTimer starts paused until timerHudDraw() runs on quiet ticks (@0x1af7a2).
  drainEndingLoop(loop, solveEnv, acc, { allowTimerBit: 3026, gs });
  loop.fieldTap({ objectId: 7 }); acc.taps += 1;
  drainEndingLoop(loop, solveEnv, acc, { allowTimerBit: 3026, gs });
  for (let b = 0; b < spec.bullets; b += 1) {
    loop.fieldTap({ objectId: 2 + b }); acc.taps += 1;
    drainEndingLoop(loop, solveEnv, acc, { allowTimerBit: 3026, gs });
  }
  let rev = 240;
  for (let b = 0; b < spec.bullets; b += 1) {
    const err = applyEndingAction(loop, solveEnv, acc, { a: 'merge', x: 239, y: rev });
    if (err) return summarizeEndingWalk(spec, loop, acc, err);
    drainEndingLoop(loop, solveEnv, acc, { allowTimerBit: 3026, gs });
    rev += 1;
  }
  const passErr = applyEndingAction(loop, solveEnv, acc, { a: 'pass', item: rev, char: 0 });
  if (passErr) return summarizeEndingWalk(spec, loop, acc, passErr);
  drainEndingLoop(loop, solveEnv, acc, { stopOnChoice: false });
  for (let round = 0; round < 20; round += 1) {
    const hit = loop.crossState().path.some((p) => p.endsWith(`:${spec.id}`));
    if (hit) break;
    const mo = loop.openIngameMenu(2);
    if (mo.armed) {
      loop.closeIngameMenu();
      acc.taps += 1;
      acc.menuCloses += 1;
      drainEndingLoop(loop, solveEnv, acc, { stopOnChoice: false });
      continue;
    }
    const objs = loop.fieldState().objects;
    if (!objs.length) break;
    loop.fieldTap({ objectId: objs[0].uid });
    acc.taps += 1;
    drainEndingLoop(loop, solveEnv, acc, { stopOnChoice: false });
  }
  return summarizeEndingWalk(spec, loop, acc);
}

/** Drive ONE player ending route through real public `createRoP6PlayLoop` inputs (0 verdict cheats). */
export function walkEndingClimbRoute(deps, specOrId, { rngSeed = null } = {}) {
  const spec = typeof specOrId === 'object' ? specOrId : ROP6_ENDING_CLIMB_SPECS.find((s) => s.id === specOrId);
  if (!spec) throw new Error(`unknown ending climb spec: ${specOrId}`);
  const solveEnv = deps.solveEnv;
  solveEnv._createLoop = deps.createRoP6PlayLoop;
  solveEnv._makeLcg = deps.rop6MakeLcg;
  const seed = (rngSeed ?? (0x2f6e2b1 + spec.id)) >>> 0;
  if (spec.planKind === 'ep0-serial0-12' || spec.planKind === 'ep1-s30') return runPlanEndingRoute(solveEnv, spec, seed);
  if (spec.planKind === 'ep5-revolver-4' || spec.planKind === 'ep5-revolver-2') return runEp5RevolverRoute(solveEnv, spec, seed);
  return runActionEndingRoute(solveEnv, spec, seed);
}

/** Drive the escalation ON MAIN THREAD and record every segment's inputs:
 *  a segment depends only on its skip lists (or ending-climb spec), never on
 *  the previous walk's mutable state (each walk builds a fresh loop +
 *  gameSwitch), so the recorded segment list can be re-walked SHARDED for the
 *  second count. */
export function runClimb(deps, { head = 1010, maxSkips = 400, rngSeed = null, retapOnCycle = true, listingGate = true, steer = null, includeEndingRoutes = true } = {}) {
  const seed = rngSeed ?? 0x2f6e2b1 + head;
  const fieldSkips = new Set();
  const closeSkips = new Set();
  const endingSkips = new Set();
  const steerPairs = (steer instanceof Map ? [...steer.entries()] : (steer && typeof steer === 'object' ? Object.entries(steer) : []))
    .map(([k, v]) => [String(Number(k)) === String(k) ? Number(k) : k, v]); // numeric tags ride as numbers (worker-safe)
  const results = [];
  const segments = [];
  for (let n = 0; n <= maxSkips + 12; n += 1) {
    const segment = { jobKind: 'walk', head, policy: [], rngSeed: seed, retapOnCycle, listingGate, steer: steerPairs, fieldSkips: [...fieldSkips].sort(), closeSkips: [...closeSkips].sort((a, b) => a - b), endingSkips: [...endingSkips].sort() };
    segments.push(segment);
    const r = walkRoute(deps, { ...segment, steer: new Map(segment.steer), fieldSkips: new Set(segment.fieldSkips), closeSkips: new Set(segment.closeSkips), endingSkips: new Set(segment.endingSkips) });
    results.push({ ...r, fieldSkipsSize: segment.fieldSkips.length, closeSkipsSize: segment.closeSkips.length, endingSkipsSize: segment.endingSkips.length });
    if (r.stop.startsWith('ending:') && r.ending != null && !endingSkips.has(r.ending)) { endingSkips.add(r.ending); continue; }
    if (UNJUDGED_STOP.test(r.stop) && r.lastFieldTap && !fieldSkips.has(r.lastFieldTap.key)) { fieldSkips.add(r.lastFieldTap.key); continue; }
    if (UNJUDGED_STOP.test(r.stop) && r.lastCloseFire && !closeSkips.has(r.lastCloseFire.key)) { closeSkips.add(r.lastCloseFire.key); continue; }
    break; // terminal stop, or an escalation that would add nothing new
  }
  if (listingGate && includeEndingRoutes && head === 1010) {
    for (const spec of ROP6_ENDING_CLIMB_SPECS) {
      const seg = { jobKind: 'ending-climb', specId: spec.id, head: spec.head, rngSeed: (seed + spec.id) >>> 0, fieldSkips: [], closeSkips: [], endingSkips: [] };
      segments.push(seg);
      const r = walkEndingClimbRoute(deps, spec, { rngSeed: seg.rngSeed });
      results.push({ ...r, fieldSkipsSize: 0, closeSkipsSize: 0, endingSkipsSize: 0 });
    }
  }
  return { ...collectClimb(head, results), fieldSkips: [...fieldSkips].sort(), closeSkips: [...closeSkips].sort((a, b) => a - b), endingSkips: [...endingSkips].sort(), segments, results };
}

/** THE SECOND COUNTING (sharded): re-walk the RECORDED segments on worker
 *  threads and replay the SAME collectClimb decisions over the worker result
 *  stream in segment order. Agreement with the main-thread count is then a
 *  measurement, not a construction. */
export async function runClimbSharded(climb, { workers = 8 } = {}) {
  const rep = await runSweepJobs(climb.segments, workers);
  const results = rep.results.map((r, i) => ({ ...r, fieldSkipsSize: (climb.segments[i].fieldSkips ?? []).length, closeSkipsSize: (climb.segments[i].closeSkips ?? []).length, endingSkipsSize: (climb.segments[i].endingSkips ?? []).length }));
  return { ...collectClimb(climb.head, results), ms: rep.wallMs, workers: rep.workers, results };
}

export function collectClimb(head, results) {
  const endings = [];
  const steps = [];
  const listing = results[0] ?? null;
  let final = listing;
  for (const r of results) {
    if (r.kind !== 'ending-climb') final = r;
    steps.push({ stop: r.stop, detail: r.detail, blocks: r.blocks, menuSteps: r.menuSteps ?? 0, hubSteps: r.hubSteps ?? 0, mode: r.mode ?? 'listing' });
    if (r.stop.startsWith('ending:') && r.ending != null) {
      endings.push({
        id: r.ending,
        mode: r.mode ?? 'player',
        row: r.row ?? null,
        bridgeClearAll: r.mode === 'bridge-clear-all',
        cleared: ROP6_CLEAR_ENDINGS.includes(r.ending) && r.clears >= 1,
        blocks: r.blocks,
        lines: r.lines,
        taps: r.taps,
        frames: r.frames,
        menuSteps: r.menuSteps ?? 0,
        hubSteps: r.hubSteps ?? 0,
        menuCloses: r.menuCloses ?? 0,
        skips: (r.fieldSkipsSize ?? 0),
        verdictsEarned: { ...r.verdictsEarned },
      });
    }
  }
  const playerEndings = endings.filter((e) => !e.bridgeClearAll);
  const bridgeEndings = endings.filter((e) => e.bridgeClearAll);
  return {
    head,
    endings,
    playerEndings,
    bridgeEndings,
    unreachableEndings: ROP6_UNREACHABLE_ENDINGS,
    walks: results.length,
    stops: steps,
    listing,
    final,
  };
}

/**
 * THE POSITIONAL DRIVE ([p6-BB] H-BB1) — each of the 94 type-0 rows started
 * from a FRESH VM in +8 order, carrying ONLY the GameSwitch flag store +
 * EpiState/clear pool forward (the live object on the main thread; the
 * recorded input snapshots on workers). NOT a player route (rows the device
 * hides offline fire anyway) — per-row EARNABILITY evidence, never floors.
 * Every row outcome is terminal for that row (cycle / ending / named stop);
 * the driver always advances to the next row. `steer` rides every row (the
 * 98-belt key fires only where its blocks play; elsewhere silently unused).
 * `carry=false` is the no-carry control (every row from a FRESH store —
 * per-row earnability in isolation); `carry=true` (default) is the H-BB1
 * sequential-taps shape (a row's outcome may depend on earlier rows' bits).
 */
export function runPositional(deps, { rngSeed = null, retapOnCycle = true, steer = null, carry = true } = {}) {
  const seed = (rngSeed ?? 0x2f6e2b1) >>> 0;
  const ladder = [...rop6MenuLadder(deps)].sort((a, b) => a.firstScript - b.firstScript);
  const carried = deps.createRoP6GameSwitch({});
  const steerPairs = (steer instanceof Map ? [...steer.entries()] : (steer && typeof steer === 'object' ? Object.entries(steer) : []))
    .map(([k, v]) => [String(Number(k)) === String(k) ? Number(k) : k, v]);
  const rows = [];
  const jobs = [];
  for (const row of ladder) {
    // carry=false: every row starts from a FRESH store (the no-carry
    // control — per-row earnability in isolation; carry=true is the H-BB1
    // sequential-taps shape whose outcomes may depend on earlier rows' bits).
    const store = carry ? carried : deps.createRoP6GameSwitch({});
    const inputSnap = snapGameSwitch(store);
    const job = { head: row.firstScript, startRow: row.goalIdx, singleRow: true, listingGate: false, policy: [], rngSeed: (seed + row.goalIdx) >>> 0, retapOnCycle, steer: steerPairs, carriedSnapshot: inputSnap };
    jobs.push(job);
    const r = walkRoute(deps, { ...job, steer: new Map(job.steer), carriedGameSwitch: store, carriedSnapshot: null });
    rows.push({ goalIdx: row.goalIdx, firstScript: row.firstScript, stop: r.stop, detail: r.detail, ending: r.ending ?? null, cleared: ROP6_CLEAR_ENDINGS.includes(r.ending ?? -1) && r.clears > 0, blocks: r.blocks, blockSet: r.blockSet, lines: r.lines, taps: r.taps, frames: r.frames, menuCloses: r.menuCloses, verdictsEarned: { ...r.verdictsEarned }, steerHits: { ...r.steerHits }, carriedLocks: r.carriedLocks.map((c) => ({ ...c })), fireTail: r.fireTail.slice(-8) });
  }
  return { ...collectPositional(rows), jobs, rowOutcomes: rows };
}

/** THE POSITIONAL SECOND COUNT (sharded): re-walk the RECORDED row jobs on
 *  workers — each job carries its row's RECORDED input snapshot, so the
 *  replay is independent of walk order. Agreement with the main-thread
 *  count is then a measurement, not a construction. */
export async function runPositionalSharded(pos, { workers = 8 } = {}) {
  const rep = await runSweepJobs(pos.jobs, workers);
  const rows = rep.results.map((r) => ({ goalIdx: r.startRow, firstScript: r.head, stop: r.stop, detail: r.detail, ending: r.ending ?? null, cleared: ROP6_CLEAR_ENDINGS.includes(r.ending ?? -1) && r.clears > 0, blocks: r.blocks, blockSet: r.blockSet, lines: r.lines, taps: r.taps, frames: r.frames, menuCloses: r.menuCloses, verdictsEarned: { ...r.verdictsEarned }, steerHits: { ...(r.steerHits ?? {}) }, carriedLocks: (r.carriedLocks ?? []).map((c) => ({ ...c })), fireTail: (r.fireTail ?? []).slice(-8) }));
  return { ...collectPositional(rows), ms: rep.wallMs, workers: rep.workers, rowOutcomes: rows };
}

export function collectPositional(rows) {
  const endings = [];
  const union = new Set();
  let stopsByClass = {};
  for (const r of rows) {
    for (const b of r.blockSet) union.add(b);
    const key = `${r.stop}${r.detail ? ` [${r.detail}]` : ''}`;
    stopsByClass[key] = (stopsByClass[key] ?? 0) + 1;
    if (r.stop.startsWith('ending:') && r.ending != null) {
      endings.push({ id: r.ending, row: r.goalIdx, head: r.firstScript, cleared: r.cleared, blocks: r.blocks, lines: r.lines, taps: r.taps, frames: r.frames, verdictsEarned: { ...r.verdictsEarned } });
    }
  }
  return {
    rows: rows.length,
    endings,
    unionBlocks: union.size,
    sumBlocks: rows.reduce((a, r) => a + r.blocks, 0),
    sumLines: rows.reduce((a, r) => a + r.lines, 0),
    sumTaps: rows.reduce((a, r) => a + r.taps, 0),
    sumFrames: rows.reduce((a, r) => a + r.frames, 0),
    verdictsEarned: rows.reduce((a, r) => ({ qte: a.qte + r.verdictsEarned.qte, talent: a.talent + r.verdictsEarned.talent, minigame: a.minigame + r.verdictsEarned.minigame }), { qte: 0, talent: 0, minigame: 0 }),
    stopsByClass,
  };
}

// ---- worker side -----------------------------------------------------------

if (!isMainThread && workerData?.kind === 'rop6-route-verify') {
  const deps = await buildDeps();
  const out = workerData.jobs.map((job) => {
    const t0 = process.hrtime.bigint();
    const r = job.jobKind === 'ending-climb'
      ? walkEndingClimbRoute(deps, job.specId, { rngSeed: job.rngSeed })
      : walkRoute(deps, {
        head: job.head,
        policy: job.policy,
        rngSeed: job.rngSeed ?? 0x2f6e2b1 + job.head,
        retapOnCycle: job.retapOnCycle ?? false,
        menuWrap: job.menuWrap ?? false,
        listingGate: job.listingGate ?? true, // the PLAYER climb is gated; positional rides opt-in
        steer: job.steer ? new Map(job.steer) : null, // block-routed overrides ride the worker too
        fieldSkips: job.fieldSkips ? new Set(job.fieldSkips) : null, // climb segments ride the worker too
        closeSkips: job.closeSkips ? new Set(job.closeSkips) : null,
        endingSkips: job.endingSkips ? new Set(job.endingSkips) : null,
        startRow: job.startRow ?? null, // positional rows ride the worker too (H-BB1)
        singleRow: job.singleRow ?? false,
        carriedSnapshot: job.carriedSnapshot ?? null,
      });
    return { jobIdx: job.jobIdx ?? null, policy: job.policy, startRow: job.startRow ?? null, ms: Number((process.hrtime.bigint() - t0) / 1000000n), ...r };
  });
  parentPort.postMessage(out);
}

// ---- main ------------------------------------------------------------------

/** Shard an EXPLICIT job list over workers; results come back in JOB ORDER
 *  (segments of a climb are consumed sequentially, so the order is the point). */
export async function runSweepJobs(jobs, workers = Math.min(8, Math.max(1, os.cpus().length - 2))) {
  const tagged = jobs.map((j, i) => ({ ...j, jobIdx: i }));
  const shards = Array.from({ length: Math.min(workers, tagged.length) }, () => []);
  tagged.forEach((j, i) => shards[i % shards.length].push(j));
  const t0 = Date.now();
  const results = (await Promise.all(shards.map((shard) => new Promise((resolve, reject) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { kind: 'rop6-route-verify', jobs: shard } });
    w.once('message', (m) => { resolve(m); w.terminate(); });
    w.once('error', reject);
  })))).flat().sort((a, b) => a.jobIdx - b.jobIdx);
  return { wallMs: Date.now() - t0, workers: shards.length, routes: results.length, results };
}

export async function runSweep({
  workers = Math.min(8, Math.max(1, os.cpus().length - 2)),
  depth = 0,
  width = 3,
  heads = [1010],
} = {}) {
  const policies = enumeratePolicies(depth, width);
  const jobs = [];
  for (const head of heads) for (const policy of policies) jobs.push({ head, policy });
  return runSweepJobs(jobs, workers);
}

export function summarize(results) {
  const endingsReached = new Map();
  const stops = new Map();
  const verdictsEarned = { qte: 0, talent: 0, minigame: 0 };
  let menuSteps = 0;
  let hubSteps = 0;
  let menuCloses = 0;
  for (const r of results) {
    if (r.ending != null) endingsReached.set(r.ending, (endingsReached.get(r.ending) ?? 0) + 1);
    const key = `${r.stop}${r.detail ? ` [${r.detail}]` : ''}`;
    stops.set(key, (stops.get(key) ?? 0) + 1);
    menuSteps += r.menuSteps ?? 0;
    hubSteps += r.hubSteps ?? 0;
    menuCloses += r.menuCloses ?? 0;
    for (const k of Object.keys(verdictsEarned)) verdictsEarned[k] += r.verdictsEarned?.[k] ?? 0;
  }
  return {
    routes: results.length,
    endingsReached: Object.fromEntries([...endingsReached].sort((a, b) => a[0] - b[0])),
    stopsByClass: Object.fromEntries([...stops].sort((a, b) => b[1] - a[1])),
    maxBlocks: Math.max(0, ...results.map((r) => r.blocks)),
    maxChases: Math.max(0, ...results.map((r) => r.chases)),
    menuSteps,
    hubSteps,
    menuCloses,
    verdictsEarned,
  };
}

if (isMainThread && process.argv[1] && path.resolve(process.argv[1]).endsWith('rop6-route-verify.mjs')) {
  const argv = process.argv.slice(2);
  const flag = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
  const bootDeps = await buildDeps();
  if (argv.includes('--ladder')) {
    const lad = rop6MenuLadder(bootDeps);
    console.log(JSON.stringify({
      rows: lad.length,
      first: lad[0]?.firstScript,
      last: lad[lad.length - 1]?.firstScript,
      ladder: lad.map((r) => r.firstScript),
      goalIdxs: lad.map((r) => r.goalIdx),
    }, null, 2));
  } else if (argv.includes('--climb')) {
    const head = Number(flag('--head', 1010));
    const positional = argv.includes('--positional'); // --positional = the H-BB1 fresh-VM-per-row drive (NOT a player route)
    const steerRaw = flag('--steer', null); // "3010:1,tap:69:2" — block-routed overrides (H-AU4 steering)
    const steer = steerRaw ? new Map(steerRaw.split(',').map((p) => { const q = p.split(':'); const v = q.pop(); const k = q.join(':'); return [String(Number(k)) === k ? Number(k) : k, Number(v)]; })) : null;
    if (steer) console.log(`steer: ${JSON.stringify([...steer.entries()])}`);
    if (positional) {
      const t0 = Date.now();
      const pos = runPositional(bootDeps, { steer, carry: !argv.includes('--no-carry') });
      const mainMs = Date.now() - t0;
      console.log('mode: POSITIONAL (fresh VM per row, GameSwitch carried — rows the device hides offline; NOT a player route)');
      const showP = (tag, c) => {
        console.log(`${tag}: rows=${c.rows} endings=${JSON.stringify(c.endings.map((e) => e.id))} union=${c.unionBlocks} sum=${c.sumBlocks}/${c.sumLines}/${c.sumTaps}/${c.sumFrames} verdicts=${JSON.stringify(c.verdictsEarned)}`);
        for (const e of c.endings) console.log(`  ending ${e.id} row=${e.row} head=${e.head} cleared=${e.cleared} blocks=${e.blocks} lines=${e.lines} taps=${e.taps} frames=${e.frames} verdicts=${JSON.stringify(e.verdictsEarned)}`);
        console.log(`  stops: ${JSON.stringify(c.stopsByClass)}`);
      };
      showP('main   ', pos);
      let mismatch = null;
      if (argv.includes('--shard')) {
        const c2 = await runPositionalSharded(pos, { workers: Number(flag('--workers', 8)) || undefined });
        showP('sharded', c2);
        const same = c2.endings.length === pos.endings.length
          && c2.endings.every((e, i) => e.id === pos.endings[i].id && e.blocks === pos.endings[i].blocks)
          && c2.rowOutcomes.every((r, i) => r.stop === pos.rowOutcomes[i].stop && r.blocks === pos.rowOutcomes[i].blocks && JSON.stringify(r.blockSet) === JSON.stringify(pos.rowOutcomes[i].blockSet));
        mismatch = same ? null : 'ROW RESULTS DIVERGE';
        console.log(`sharded agreement: ${same ? 'EXACT per-row (stop/blocks/blockSet)' : 'DIVERGED'} in ${c2.ms} ms on ${c2.workers} workers`);
      }
      console.log(JSON.stringify({ ms: mainMs, mismatch, endingsReached: pos.endings.map((e) => e.id) }, null, 2));
    } else {
      const t0 = Date.now();
      const climb = runClimb(bootDeps, { head, listingGate: true, steer });
      const mainMs = Date.now() - t0;
      console.log('mode: PLAYER (listing-gated TRUE arms + FALSE-arm hubs)');
      const show = (tag, c) => {
        console.log(`${tag}: walks=${c.walks} playerEndings=${c.playerEndings.length}/7 bridgeEndings=${c.bridgeEndings.length}/1 unreachable=${c.unreachableEndings.length} endings=${JSON.stringify(c.endings.map((e) => e.id))}`);
        for (const e of c.endings) console.log(`  ending ${e.id} mode=${e.mode} row=${e.row ?? 'hub'} cleared=${e.cleared} blocks=${e.blocks} lines=${e.lines} taps=${e.taps} frames=${e.frames} menu=${e.menuSteps} hubs=${e.hubSteps} closes=${e.menuCloses} verdicts=${JSON.stringify(e.verdictsEarned)}`);
        for (const u of c.unreachableEndings) console.log(`  unreachable ${u.id} reason=${u.reason} shippedOp72=${u.shippedOp72Callers} headVerified=${u.headVerified}`);
        console.log(`  listing: ${c.final?.stop}${c.final?.detail ? ` (${c.final.detail})` : ''} blocks=${c.final?.blocks} menu=${c.final?.menuSteps} hubs=${c.final?.hubSteps} closes=${c.final?.menuCloses} skips=${climb.fieldSkips.length}`);
        console.log(`  menuFires: ${JSON.stringify(c.final?.menuFires)} hubs: ${JSON.stringify(c.final?.hubFires)}`);
      };
      show('main   ', climb);
      let mismatch = null;
      if (argv.includes('--shard')) {
        const c2 = await runClimbSharded(climb, { workers: Number(flag('--workers', 8)) || undefined });
        show('sharded', c2);
        const same = c2.endings.length === climb.endings.length
          && c2.endings.every((e, i) => e.id === climb.endings[i].id && e.blocks === climb.endings[i].blocks && e.mode === climb.endings[i].mode)
          && c2.results.every((r, i) => r.stop === climb.results[i].stop && r.blocks === climb.results[i].blocks && JSON.stringify(r.blockSet) === JSON.stringify(climb.results[i].blockSet));
        mismatch = same ? null : 'SEGMENT RESULTS DIVERGE';
        console.log(`sharded agreement: ${same ? 'EXACT per-segment (stop/blocks/blockSet)' : 'DIVERGED'} in ${c2.ms} ms on ${c2.workers} workers`);
      }
      console.log(JSON.stringify({
        ms: mainMs,
        mismatch,
        playerEndingsReached: climb.playerEndings.map((e) => e.id),
        bridgeEndingsReached: climb.bridgeEndings.map((e) => e.id),
        endingsReached: climb.endings.map((e) => e.id),
        unreachableEndings: climb.unreachableEndings,
        stops: climb.stops,
        fieldSkips: climb.fieldSkips,
        closeSkips: climb.closeSkips,
      }, null, 2));
    }
  } else if (argv.includes('--anchor')) {
    const t0 = Date.now();
    const steerRaw = flag('--steer', null);
    const steer = steerRaw ? new Map(steerRaw.split(',').map((p) => { const q = p.split(':'); const v = q.pop(); const k = q.join(':'); return [String(Number(k)) === k ? Number(k) : k, Number(v)]; })) : null;
    const r = walkRoute(bootDeps, { head: 1010, ...(steer ? { steer } : {}) });
    console.log(JSON.stringify({ ms: Date.now() - t0, ...r }, null, 2));
  } else if (argv.includes('--probe')) {
    const rows = [];
    for (const step of ROP6_ROUTE) {
      const t0 = Date.now();
      const r = walkRoute(bootDeps, { head: step.head, rngSeed: 0x2f6e2b1 + step.head });
      rows.push({ kind: step.kind, ...r, ms: Date.now() - t0 });
      console.log(`${String(step.kind).padEnd(8)} head ${String(step.head).padEnd(7)} ${String(r.stop).padEnd(28)} ending=${r.ending ?? '-'} blocks=${r.blocks} lines=${r.lines} taps=${r.taps} frames=${r.frames} chases=${r.chases} tail=${JSON.stringify(r.pathTail.slice(-3))}`);
    }
    console.log(JSON.stringify(summarize(rows), null, 2));
  } else {
    const heads = argv.includes('--sweep')
      ? ROP6_ROUTE.filter((s) => (flag('--heads', 'newgame') === 'all' ? true : s.kind === flag('--heads', 'newgame'))).map((s) => s.head)
      : [1010];
    const rep = await runSweep({
      workers: Number(flag('--workers', 0)) || undefined,
      depth: Number(flag('--depth', 0)) || 0,
      width: Number(flag('--width', 3)) || 3,
      heads,
    });
    const sum = summarize(rep.results);
    const out = flag('--json', null);
    if (out) fs.writeFileSync(out, `${JSON.stringify({ ...rep, summary: sum }, null, 2)}\n`);
    console.log(`${rep.routes} route(s) on ${rep.workers} worker(s) in ${rep.wallMs} ms (${Math.round(rep.wallMs / Math.max(1, rep.routes))} ms/route)`);
    console.log(JSON.stringify(sum, null, 2));
    for (const r of rep.results) {
      console.log(`  ${r.head} [${r.policy.join('') || '-'}] -> ${r.stop}${r.detail ? ` (${r.detail})` : ''} blocks=${r.blocks} chases=${r.chases}`);
    }
  }
}
