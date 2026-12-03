// Regen tests/fixtures/rop6-vm/reachability.json — the pack-6 REACHABILITY CENSUS
// (built from round 3 on purpose: pack 5 only got one in round 4 and it steered
// everything after). Round 6 [p6-W] adds the ROUTE PASS (driveRoute) — the
// same population re-driven with the playthrough's cross chase.
//
// WHAT `done` MEANS: the block, fired ALONE in a FRESH session over the real
// shipped script000 bytes, ran to its outermost End (op2 -> ReturnFromBL with an
// empty stack) under the answer protocol below, within the frame cap. WHAT IT
// DOES NOT MEAN: it is not a playthrough proof — no UI/scene host is mounted,
// cross-block fires (select branches, RunEventScript tails, op211's block-10)
// are recorded, not chased; motion parks release via documented host verbs; and
// `ops` counts DISPATCHES per op across all drives (executed, not merely emitted).
//
// Answer protocol per wait kind (the p5 seams.json discipline, trap #4):
//   text        -> advanceText() every frame (tap)
//   delay       -> tick-driven (clock +33 ms/frame = ROP6_FRAME_PERIOD_MS, the
//                  guest period; [p6-VD] was +16 ms, a 60 Hz reading)
//   choice      -> answerChoice(0) when options exist, else timeoutChoice()
//                  (a choice is a FORK, any row is a legal press — row 0 is a
//                  documented press, never a won verdict)
//   printpopup/itempop -> close tap (resolvePrintPopup / closePopup)
//   mono/field/fieldzoom/camera/camera2/flashlightcam/obj/effect/cover/
//   effwait/staff/cutin/talk/goal/flashlight/fadestate
//               -> host motion-complete verb (ramps, not verdicts)
//   network/clear/costume
//               -> host release verb (resolveNet @0x1486c4). The round-4 gate
//                  (and round 5's T-gate2 re-derivation) proved none of these
//                  1,501 waits is truly network-bound: the [eng+0x36d] byte has
//                  6 WRITE SITES across 4 WRITER FUNCTIONS (@0x147c3a init,
//                  @0x148518 arm-clear, @0x148568/@0x14858a/@0x148596 NetCB legs,
//                  @0x1486c4 EndScript; round 4's "exactly five writers" miscounted),
//                  no opcode reads a response, and the engine releases the wait
//                  through its own resume path (GameScript::EndScript @0x1486bc
//                  writes strb 1,[r0,#0x36d]; reached by IngameMain::NotifyResume
//                  @0x17794a). So the harness drives them like any motion park —
//                  this is NOT a won player verdict.
//   qte/talent/minigame  -> NAMED SEAM, NEVER RESOLVED (the player must win, trap #4)
//                  [p6-AC] the player-lane release verbs (session.resolveQte/
//                  resolveTalent/resolveMinigame, R §4 hunk (1)) EXIST but are
//                  deliberately NOT in releaseVerb: the census never earns a
//                  verdict. The fixture's parked counts (181/315/88 blocks,
//                  198/321/88 routes) are the tripwire rop6-vm.test.js diffs.
//   refused:<name> -> a declared by-name park (tick() does not throw)
// Determinism: fresh session per block, clock 1000 + 33i, LCG rng (never a
// pinned constant — trap #5), frame cap 5880 (a cap hit lands as `stalled`).
// [p6-VD] cap 3000 -> 5880 by the arithmetic of the longest block: op121's
// operand is SECONDS (SetDelayT @0x1b061c stores x1000), so 145003's 96
// one-second waits take 31 polls each at 33 ms instead of 1 (+96 x 30 =
// +2880) and its 32 op120 waits one poll less each (ProcDelayFrm @0x1b0774:
// -32): 929 -> 3777 frames. The cap rises by the same +2880 (3000 -> 5880),
// keeping its headroom over the longest done block (2071 -> 2103).
//
// THE SECOND PASS (round 6, [p6-W]): driveRoute re-drives EVERY root with the
// playthrough's CROSS CHASE on top of the same protocol:
//   select-answer/timeout -> fire branch + defOffset (SelectAns @0x16465c ->
//     RunEventScript @0x17799c arg2=0 -> RunSavedScriptNum add @0x177990; a -1
//     branch fires NOTHING @0x1779aa), and
//   op72/73 ChangeMap -> at the scene end fire the defOffset once (Map::ShowField
//     @0x177ae6 -> RunMapFirstScript @0x177a28 slot -1 -> RunEventScript(0,0)).
// Same budget as the loop (400 chases, named stop) and a 12,000-frame cap — a
// chased story chain legitimately spans several blocks, so the 5,880-frame
// block-local cap applies only to the `done` definition above; a cap hit lands
// as `stalled` either way. A cross result encodes
// `<block-stop>+<crosses>` with `@<stop block>` appended when the walk left the
// root. This is the ROUTE view — deliberately NOT the `done` definition above:
// a per-block `done` stays a block-local upper bound, and the diff between the
// two arrays is the join coverage the story needs.
//
// Usage: node tests/fixtures/rop6-vm/regen-reachability.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import { parseRoP6ScriptFile, parseRoP6Script } from '../../../src/packs/rop6/core/script.js';
import { createRoP6Session, rop6ChunksFromDecode, ROP6_VM_SEAM_KINDS } from '../../../src/packs/rop6/core/vm.js';
import { ROP6_FRAME_PERIOD_MS } from '../../../src/packs/rop6/core/stepper.js'; // [p6-VD] the 33 ms guest frame

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const BLOB = path.join(root, 'public', 'assets6', 'blobs', 'script000.png', 'container.bin');

const releaseVerb = {
  text: 'advanceText',
  printpopup: 'resolvePrintPopup',
  itempop: 'closePopup',
  mono: 'resolveMono',
  field: 'resolveField',
  fieldzoom: 'resolveField',
  flashlightcam: 'resolveField',
  camera: 'resolveCamera',
  camera2: 'resolveCamera',
  obj: 'resolveObj',
  fadestate: 'resolveFade',
  effect: 'resolveEffect',
  cover: 'resolveCover',
  effwait: 'resolveEffWait',
  staff: 'resolveStaff',
  cutin: 'resolveCutIn',
  talk: 'resolveTalk',
  goal: 'resolveGoal',
  flashlight: 'resolveFlashLight',
  // net-family parks the round-4 gate proved release locally (see header):
  network: 'resolveNet',
  clear: 'resolveNet',
  costume: 'resolveNet',
};

/** Drive one block root to done / named seam / refusal / cap. */
export function driveBlock(session, id, cap = 5880) {
  session.fireBlock(id);
  for (let i = 0; i < cap; i++) {
    const st = session.tick(1000 + i * ROP6_FRAME_PERIOD_MS);
    if (st.status === 'refused' || (st.status === 'seam' && st.refusal)) {
      return `refused:${st.refusal.name}`;
    }
    if (st.status === 'done') return 'done';
    if (st.status === 'busy') {
      // [p6-AO round 10] an op151 retry park is NEVER auto-released
      // (QuitGameStart-only release @0x15bc54 — the player's retry press;
      // the session holds the mirror, the regen stops BY NAME like the
      // loop — trap #4: never let the harness replay a question).
      if (st.waits.includes('talk') && session.talentRetryHeld()) return 'refused:talent-retry-hold';
      let progressed = false;
      for (const w of st.waits) {
        if (ROP6_VM_SEAM_KINDS.verdict.includes(w)) return `seam:wait:${w}`;
        if (w === 'delay') continue; // tick-driven
        if (w === 'choice') {
          const opts = session.vmChoiceState();
          if (opts.answers.length > 0 && session.answerChoice(0) === null) progressed = true;
          else if (session.timeoutChoice() === null) progressed = true;
          continue;
        }
        const verb = releaseVerb[w];
        if (verb) { session[verb](); progressed = true; }
        else return `seam:wait:${w}`;
      }
      void progressed;
      continue;
    }
    // idle / yield: keep pumping (the game loop re-fires a running script every frame)
  }
  return 'stalled';
}

/** Chase budget — MUST stay equal to ROP6_PLAY_CROSS_BUDGET in boot.js (test pins it). */
export const ROUTE_CROSS_BUDGET = 400;

/**
 * Route pass (round 6 [p6-W], hub gate per [p6-AJ]): the same protocol as
 * driveBlock PLUS the playthrough's cross chase (header documents the byte
 * rules). Returns `<block-stop>` for 0 chases, `<block-stop>+<n>` when the walk
 * chased n cross fires, with `@<block>` appended if the final stop is not the
 * root. THE CHANGE-MAP DEBT IS THE ENGINE'S ONE-SHOT BYTE, not a counter: ops
 * 72/73 arm IngameEvent+4 = 1 (@0x15f30c), ops 76/77/78/79 arm it with the
 * ExitEvent value 4/2/3/4 (@0x15f324); the scene end consumes it (Proc
 * @0x1650e4/@0x165102) — only arm 1 re-shows the field (state 6 -> LoadIngame-
 * State cases 5/6 @0x177638 -> Map::ShowField @0x17764a -> RunMapFirstScript
 * tail @0x177ae6), and an ExitEvent arm VOIDs a ChangeMap from the same scene
 * (last writer wins, one fire per arm at most).
 */
export function driveRoute(session, id, cap = 12000) {
  let chases = 0;
  let crosses = 0;
  let firedFrame = false;
  let block = id;
  const encode = (base) => `${base}${crosses > 0 ? `+${crosses}` : ''}${block !== id ? `@${block}` : ''}`;
  const fire = (target) => {
    chases += 1; crosses += 1; firedFrame = true;
    block = target;
    session.fireBlock(target);
  };
  session.fireBlock(id);
  for (let i = 0; i < cap; i++) {
    firedFrame = false;
    const st = session.tick(1000 + i * ROP6_FRAME_PERIOD_MS);
    for (const e of session.takeEvents()) {
      // [p6-AJ] the ChangeMap leg no longer counts here: ops 72/73/76/77/78/79
      // arm the session's IngameEvent+4 one-shot byte (@0x15f30c/@0x15f324),
      // consumed at the scene end below exactly where IngameEvent::Proc @0x1650e4
      // does (@0x165102 clears — last arm wins, two ChangeMaps coalesce, an
      // ExitEvent arm VOIDs the field re-show).
      if ((e.k === 'select-answer' || e.k === 'select-timeout') && e.branch + 1 !== 0) {
        fire(e.branch + session.defOffsetState().defOffset);
      }
    }
    if (chases > ROUTE_CROSS_BUDGET) return encode('refused:rop6-play-cross-budget');
    if (st.status === 'refused' || (st.status === 'seam' && st.refusal)) {
      return encode(`refused:${st.refusal.name}`);
    }
    if (st.status === 'done' && !firedFrame) {
      if (session.consumeIngameArm() === 1) {
        fire(session.defOffsetState().defOffset); // RunEventScript(0,0): 0 + offset
        continue;
      }
      return encode('done');
    }
    if (st.status === 'busy') {
      // [p6-AO round 10] the op151 retry hold stops BY NAME on the route
      // pass too (QuitGameStart-only release @0x15bc54 — never auto-fired).
      if (st.waits.includes('talk') && session.talentRetryHeld()) return encode('refused:talent-retry-hold');
      let progressed = false;
      for (const w of st.waits) {
        if (ROP6_VM_SEAM_KINDS.verdict.includes(w)) return encode(`seam:wait:${w}`);
        if (w === 'delay') continue; // tick-driven
        if (w === 'choice') {
          const opts = session.vmChoiceState();
          if (opts.answers.length > 0 && session.answerChoice(0) === null) progressed = true;
          else if (session.timeoutChoice() === null) progressed = true;
          continue;
        }
        const verb = releaseVerb[w];
        if (verb) { session[verb](); progressed = true; }
        else return encode(`seam:wait:${w}`);
      }
      void progressed;
      continue;
    }
    // idle / yield: keep pumping
  }
  return encode('stalled');
}

export async function main() {
  if (!fs.existsSync(BLOB)) {
    console.error('run `node scripts/rop6-stage.mjs` first (script000.png stages as a whole container)');
    process.exitCode = 1;
    return null;
  }
  const bytes = new Uint8Array(fs.readFileSync(BLOB));
  const decoded = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const chunks = rop6ChunksFromDecode(decoded);

  const blocks = []; // {chunk, id} — population = every op-1 marker
  for (const c of decoded.chunks) {
    if (c.index === 0 || !c.stream) continue;
    const { blocks: cblocks } = parseRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index });
    for (const b of cblocks) if (b.id != null) blocks.push({ chunk: c.index, id: b.id });
  }
  const uniqueIds = new Set(blocks.map((b) => b.id));
  const shadowed = blocks.length - uniqueIds.size;

  const entry = driveBlock(createRoP6Session({ chunks }), 1); // boot block

  const results = [];
  const routeResults = [];
  const tally = { done: 0, seam: {}, refused: {}, stalled: 0 };
  const routeTally = { done: 0, seam: {}, refused: {}, stalled: 0, crossed: 0, maxCrosses: 0 };
  const opRun = new Map(); // op -> dispatches executed across all drives
  const t0 = Date.now();
  for (const b of blocks) {
    const sess = createRoP6Session({ chunks });
    const r = driveBlock(sess, b.id);
    results.push([b.chunk, b.id, r]);
    if (r === 'done') tally.done += 1;
    else if (r.startsWith('seam:')) tally.seam[r] = (tally.seam[r] ?? 0) + 1;
    else if (r.startsWith('refused:')) tally.refused[r.slice(8)] = (tally.refused[r.slice(8)] ?? 0) + 1;
    else tally.stalled += 1;
    for (const [op, n] of sess.executed()) opRun.set(op, (opRun.get(op) ?? 0) + n);
  }
  console.log('drove', results.length, 'blocks in', ((Date.now() - t0) / 1000).toFixed(1), 's');
  const t1 = Date.now();
  for (const b of blocks) {
    const sess = createRoP6Session({ chunks });
    const rr = driveRoute(sess, b.id);
    routeResults.push([b.chunk, b.id, rr]);
    const base = rr.replace(/\+\d+(@.*)?$/, '');
    const hops = /(?:\+(\d+))/.exec(rr);
    if (hops) { routeTally.crossed += 1; routeTally.maxCrosses = Math.max(routeTally.maxCrosses, Number(hops[1])); }
    if (base === 'done') routeTally.done += 1;
    else if (base.startsWith('seam:')) routeTally.seam[base] = (routeTally.seam[base] ?? 0) + 1;
    else if (base.startsWith('refused:')) routeTally.refused[base.slice(8)] = (routeTally.refused[base.slice(8)] ?? 0) + 1;
    else routeTally.stalled += 1;
  }
  console.log('route pass:', routeResults.length, 'roots in', ((Date.now() - t1) / 1000).toFixed(1), 's');

  const out = {
    meta: {
      corpus: 'public/assets6/blobs/script000.png/container.bin (303,665 cmds / 367 chunks / 39,618 block markers)',
      doneMeans: 'block fired ALONE in a fresh session over shipped bytes reached its outermost End under the answer protocol; NOT a playthrough (no UI/scene host; cross-block fires recorded, not chased; motion parks release via documented host verbs)',
      protocol: {
        tap: ['text', 'printpopup', 'itempop', 'choice(row0)'],
        motion: ['delay(tick)', 'mono', 'field', 'fieldzoom', 'camera', 'camera2', 'flashlightcam', 'obj', 'fadestate', 'effect', 'cover', 'effwait', 'staff', 'cutin', 'talk', 'goal', 'flashlight', 'network', 'clear', 'costume'],
        neverResolved: ['qte', 'talent', 'minigame'],
        netReleaseProof: 'resolveNet @0x1486c4 strb 1,[r0,#0x36d] (GameScript::EndScript; IngameMain::NotifyResume @0x17794a reaches it) — round-4 gate + round-5 re-derivation: 6 write sites across 4 writer functions (@0x147c3a init, @0x148518 arm-clear, @0x148568/@0x14858a/@0x148596 NetCB legs, @0x1486c4 EndScript), no opcode reads a response, 0/1501 truly network-bound',
      },
      routeMeans: 'ROUND 6 [p6-W], hub gate per [p6-AJ]: every root re-driven with the playthrough cross chase on top of the block protocol — select answers fire branch+defOffset (@0x16468c/@0x177990); the ChangeMap/ExitEvent debt is the session one-shot byte IngameEvent+4 (arm @0x15f30c/@0x15f324, consumed by the scene end as Proc @0x1650e4 does; only arm 1 -> ShowField @0x17764a re-fire, exit arms VOID it, arms coalesce); `<stop>+<chases>@<block>`; the diff vs `blocks` is the join between the census upper bound and the story route. Budget = ROP6_PLAY_CROSS_BUDGET (400).',
      clock: `tick(1000 + ${ROP6_FRAME_PERIOD_MS}i)`,
      rng: 'rop6MakeLcg default (trap #5: never pinned)',
      cap: 5880,
      blocks: results.length,
      uniqueIds: uniqueIds.size,
      shadowedIds: shadowed,
      entry,
    },
    tally,
    routeTally,
    ops: Object.fromEntries([...opRun.entries()].sort((a, b) => a[0] - b[0])), // op -> dispatch count
    blocks: results,
    routes: routeResults,
  };
  fs.writeFileSync(path.join(here, 'reachability.json'), `${JSON.stringify(out)}\n`);
  console.log('done', tally.done, '/', results.length);
  console.log('seams', JSON.stringify(tally.seam));
  console.log('refused', JSON.stringify(tally.refused));
  console.log('stalled', tally.stalled, 'entry(block1):', entry);
  console.log('route', JSON.stringify(routeTally.done), 'done', routeTally.crossed, 'roots crossed (max', routeTally.maxCrosses, 'chases)',
    'route seams', JSON.stringify(routeTally.seam), 'refused', JSON.stringify(routeTally.refused), 'stalled', routeTally.stalled);
  return out;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
