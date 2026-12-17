/** Fresh ending-1 step driver (SCENARIOS owner, tracked).
 *
 * Step-executor loop extracted verbatim from the `fresh-ending1-native` case
 * body in `tests/headless/cases.mjs` (first-cycle continuation actions
 * 104..155 from `tests/headless/fresh-ending1-data.mjs` to the native
 * ending-1 game-over). Upcoming ending routes (endings 8, 11, 12) branch off
 * the first cycle in the MIDDLE of this route, so the executor stops right
 * BEFORE a given action number and hands the live page back at room idle.
 *
 * Exports:
 * - `selectEnding1Steps(route, { fromN, stopBeforeN })`: pure selection of
 *   the entries `fromN <= n < stopBeforeN` in route order. Invalid
 *   `stopBeforeN` (not a route action number, or <= fromN) throws, as does
 *   an unknown `fromN`.
 * - `runEnding1Steps(ctx, { fromN, stopBeforeN, mapsSeen, popupIdsSeen })`:
 *   drives the selected `ENDING1_ROUTE` entries with EXACTLY the same
 *   per-step assertions/oracles and helper calls as the original case body
 *   (minigame drivers, clear/combine/disassemble, edge, investigate, the
 *   terminal gameover boundary). When `stopBeforeN` is given it executes
 *   only `n < stopBeforeN` and returns at room idle after the last executed
 *   step WITHOUT touching the terminal-boundary logic (a stopped selection
 *   can never include action 155: `stopBeforeN` must itself be a route
 *   action number greater than `fromN`). Returns
 *   `{ snap, mapsSeen, popupIdsSeen, lastN, stoppedBefore, terminal }`
 *   where `terminal` is null when stopped and `{ tTerminal }` after the
 *   full terminal boundary.
 * - `runFreshEnding1(ctx, { stopBeforeN, prefixRun })`: the full existing
 *   behavior — fresh profile gate, the first-chapter prefix (`prefixRun`,
 *   defaulting to the registered `first-chapter-minigame0` case's `run`
 *   resolved through the `cases` registry), then `runEnding1Steps`, then
 *   (only when not stopped) the terminal result composition. The exact
 *   live `엔딩1 [종극]` sighting is kept as evidence of the title seen,
 *   while `endingEvidence.terminal.readback` is the verbatim terminal
 *   inspector slice captured in the same run after the dialogue has
 *   disappeared (map109/F1/`"wait": "gameover"`), which is the text the
 *   runner still observes at case end; stopped runs return the stepped
 *   state with no ending claim.
 *
 * Rules honored here: node assert + Playwright page API only; throw on
 * failed assertions; no fabricated pass/skipped state; all gameplay is
 * browser-live via real DOM/canvas/keyboard; ?inspect=1 snapshots are
 * observation only; no VM mutation, flags, mocks, cheats, or auto-wins.
 * No runtime `.analysis` import: the only route source is the tracked
 * `fresh-ending1-data.mjs`, and the prefix default resolves through the
 * tracked `cases` registry (dynamic import at call time, so this module
 * stays acyclic with `cases.mjs`).
 */
import assert from 'node:assert/strict';
import {
  checkpointShot,
  eventBit,
  gotoInspect,
  waitForInventoryNames,
  inventoryTypes,
  needSnapshot,
  snapshotIdle,
  switch2bit,
  waitForBoot,
} from './helpers.mjs';
import {
  armItemUse,
  awaitMinigameClose,
  awaitTerminalGameoverUi,
  clearUseViaEscape,
  combinePair,
  confirmTransferByRow,
  disassembleByName,
  driveEdgeToMap,
  driveLockDigits,
  driveMini1Steam,
  driveMini2Slide,
  driveMini3Slate,
  driveToIdle,
  investigateWorldLegal,
  minigameConfirm,
  minigameText,
  noteEnding1FullSighting,
  openTransfer,
  requireMinigamePanel,
} from './routes.mjs';
import { CHARACTERS, ITEM_NAMES } from './routes-data.mjs';
import { ENDING1_ROUTE } from './fresh-ending1-data.mjs';

const MINI1_HOLDS = Object.freeze([
  Object.freeze({ index: 0, ms: 1600 }),
  Object.freeze({ index: 1, ms: 1600 }),
  Object.freeze({ index: 2, ms: 1600 }),
  Object.freeze({ index: 5, ms: 1500 }),
]);
const MINI2_CELLS = Object.freeze([7, 6, 3, 0, 1, 4, 5, 2, 1, 4, 7, 6, 3, 4, 7, 8, 5, 2, 1, 4, 5, 8]);
const MINI3_LAYERS = Object.freeze([
  Object.freeze({ layer: 0, left: 77, up: 103 }),
  Object.freeze({ layer: 1, left: 69, up: 95 }),
  Object.freeze({ layer: 2, left: 23, up: 49 }),
]);
const MINI4_EDITS = Object.freeze([
  Object.freeze({ index: 0, dir: 'down', count: 1 }),
  Object.freeze({ index: 1, dir: 'up', count: 3 }),
  Object.freeze({ index: 2, dir: 'up', count: 1 }),
]);
const MINI5_EDITS = Object.freeze([
  Object.freeze({ index: 0, dir: 'up', count: 4 }),
  Object.freeze({ index: 1, dir: 'down', count: 2 }),
  Object.freeze({ index: 2, dir: 'down', count: 4 }),
]);

/** Exact live ending-1 title (map109 text31 `}엔딩1 [종극]&`). */
export const ENDING1_TEXT = '엔딩1 [종극]';
/** Terminal site for ending 1: map109 F1, gameover kind 1. */
export const ENDING1_TERMINAL_MAP = 109;
export const ENDING1_TERMINAL_FUNC = 1;
export const ENDING1_GAMEOVER_ID = 1;
/** Packed-bank bit for ending 1 (`endings.0`, mask `1 << 1`). */
export const ENDING1_BIT_MASK = 2;

/**
 * Pure exact-title check (testable): only the full bracketed title
 * counts. A bare `엔딩1` substring also matches 엔딩10..17 and other
 * `엔딩1…` lines, so evidence trust never uses the partial pattern.
 */
export function isEnding1FullSightingText(text) {
  return typeof text === 'string' && /엔딩1 \[종극\]/.test(text);
}

/**
 * Pure terminal-snapshot check (testable): the same-run gameover state
 * after the ending dialogue has disappeared — map109/F1, wait
 * `gameover`, exact pending `{type:'gameover',id:1}`, and no dialogue.
 * Any other map/func/wait/pending, or a still-visible dialogue, fails.
 */
export function isEnding1TerminalSnapshot(snap) {
  return Boolean(snap) && typeof snap === 'object'
    && snap.mapId === ENDING1_TERMINAL_MAP
    && snap.funcId === ENDING1_TERMINAL_FUNC
    && snap.wait === 'gameover'
    && snap.pendingRequest?.type === 'gameover'
    && snap.pendingRequest?.id === ENDING1_GAMEOVER_ID
    && snap.dialogue === null;
}

/**
 * Derive the verbatim terminal readback (pure, testable) from inspector
 * text captured at the gameover terminal in the SAME run: the slice from
 * the start of the inspector JSON through the `"wait": "gameover"`
 * marker. The slice therefore carries `"mapId": 109` and `"funcId": 1`
 * verbatim, and — unlike the transient ending dialogue line — is still
 * present in the inspector text the runner re-reads at case end, after
 * the dialogue has disappeared. Throws unless every marker is present.
 */
export function ending1TerminalReadback(inspectorFull) {
  assert.equal(typeof inspectorFull, 'string', 'ending1: terminal inspector text required');
  const waitMarker = '"wait": "gameover"';
  const waitAt = inspectorFull.indexOf(waitMarker);
  assert.ok(waitAt >= 0, 'ending1: terminal readback needs the gameover wait in the inspector text');
  const readback = inspectorFull.slice(0, waitAt + waitMarker.length);
  assert.ok(readback.includes('"mapId": 109'), 'ending1: terminal readback needs mapId 109 in the inspector slice');
  assert.ok(readback.includes('"funcId": 1'), 'ending1: terminal readback needs funcId 1 in the inspector slice');
  assert.ok(readback.trim().length >= 8, 'ending1: terminal readback must be substantive');
  return readback;
}

/**
 * Pure runner-style readback check (testable): the readback must be the
 * substantive terminal slice ending at the gameover-wait marker and must
 * appear verbatim in the given terminal text. The transient sighted
 * title line alone (dialogue long gone at case end) fails here.
 */
export function isEnding1TerminalReadback(readback, terminalText) {
  if (typeof readback !== 'string' || typeof terminalText !== 'string') return false;
  if (readback.trim().length < 8) return false;
  if (!readback.endsWith('"wait": "gameover"')) return false;
  if (!readback.includes('"mapId": 109') || !readback.includes('"funcId": 1')) return false;
  return terminalText.includes(readback.trim());
}

/**
 * Pure ending-evidence builder (testable): assembles the single ending-1
 * entry from the live-observed pieces of THIS run. The exact full-title
 * sighting is retained as `earlierLiveSighting`; `terminal.readback` is
 * the same-run terminal slice (never the transient title line). Throws
 * on a partial/wrong sighting, a non-terminal snapshot, a readback
 * without the map109/F1/gameover markers, or a profile byte without
 * exactly the fresh ending-1 bit set.
 */
export function buildEnding1Evidence({
  tNewgame, tTerminal, sighting, readback, snap, receipt, identity, endingsAfter,
} = {}) {
  assert.ok(isEnding1FullSightingText(sighting), `ending1: exact ${ENDING1_TEXT} sighting required (got ${JSON.stringify(sighting)})`);
  assert.ok(
    isEnding1TerminalSnapshot(snap),
    `ending1: terminal snapshot must be map109/F1 gameover1 with no dialogue (got map=${snap?.mapId} func=${snap?.funcId} wait=${snap?.wait} pending=${JSON.stringify(snap?.pendingRequest)} dialogue=${JSON.stringify(snap?.dialogue)})`,
  );
  assert.ok(
    typeof readback === 'string' && readback.trim().length >= 8
      && readback.endsWith('"wait": "gameover"')
      && readback.includes('"mapId": 109') && readback.includes('"funcId": 1'),
    'ending1: readback must be the same-run terminal slice (map109/F1/gameover wait)',
  );
  assert.ok(
    Array.isArray(endingsAfter) && endingsAfter[0] === 2,
    `ending1: fresh endings.0 byte must be exactly 2 (bit 1 set, got ${JSON.stringify(endingsAfter)})`,
  );
  return {
    ending: 1,
    newgame: {
      action: 'native title rows on title for a fresh first-cycle run (splash -> main game start -> new fresh -> yes)',
      trace: [
        { step: 'fresh-ending1-newgame-start', t: tNewgame },
        { step: 'terminal-gameover1-ending1', t: tTerminal },
      ],
    },
    terminal: {
      readback,
      boundary: 'gameover-ending1',
      earlierLiveSighting: sighting,
      gameover: {
        mapId: ENDING1_TERMINAL_MAP,
        funcId: ENDING1_TERMINAL_FUNC,
        wait: 'gameover',
        pending: { type: 'gameover', id: ENDING1_GAMEOVER_ID },
        sighting,
        receipt: receipt ?? null,
        identity: identity ?? null,
        endingsAfter: [...endingsAfter],
      },
    },
    store: { key: 'roomofprey.profile', path: 'endings.0', encoding: 'native-ending-bank', bitMask: ENDING1_BIT_MASK },
  };
}

/** Read one localStorage key (observation only, never a write). */
async function readStoreKey(page, key) {
  return page.evaluate((k) => {
    try {
      const raw = window.localStorage.getItem(k);
      if (raw === null) return { present: false };
      return { present: true, value: JSON.parse(raw) };
    } catch (error) {
      return { present: true, parseError: String(error) };
    }
  }, key);
}

/** Assert full native event + keyword banks equal the model-observed maps. */
function assertBanks(snap, expEvents, expKeywords, label) {
  for (const [id, want] of Object.entries(expEvents ?? {})) {
    assert.equal(eventBit(snap, Number(id)), want, `${label}: event ${id}`);
  }
  for (const [id, want] of Object.entries(expKeywords ?? {})) {
    assert.equal(switch2bit(snap, 'keywords', Number(id)), want, `${label}: keyword ${id}`);
  }
}

/** Assert panel names match expected types in order (real UI proof). */
async function assertInventoryNames(page, expectedTypes, label) {
  await waitForInventoryNames(page, expectedTypes.map((type) => ITEM_NAMES[type]), label);
}

/** Observed inventory slot of an item type (fresh after compaction). */
function slotOf(snap, type, label) {
  const slot = (snap?.inventory ?? []).indexOf(type);
  assert.ok(slot >= 0, `${label}: item type ${type} present in inventory [${inventoryTypes(snap)}]`);
  return slot;
}

/** 김주환 row shows the selected marker in the character panel. */
async function assertCharMarker(page, name, label) {
  const marker = await page.evaluate((wanted) => {
    const panel = document.getElementById('panel-chars');
    const li = [...(panel?.querySelectorAll('li') ?? [])]
      .find((row) => row.querySelector('strong')?.textContent.startsWith(wanted));
    return li?.querySelector('strong')?.textContent ?? null;
  }, name);
  assert.ok(marker && marker.includes('[선택됨]'), `${label}: ${name} row shows selected marker (got: ${marker})`);
  return marker;
}

/**
 * Pure selection of ending-1 route entries (page-free, testable): exactly
 * the entries with `fromN <= n < stopBeforeN` (or `n >= fromN` when
 * `stopBeforeN` is null/undefined), in route order.
 */
export function selectEnding1Steps(route = ENDING1_ROUTE, { fromN = 104, stopBeforeN = null } = {}) {
  const steps = Array.isArray(route) ? route : [...route];
  assert.ok(steps.length > 0, 'selectEnding1Steps: route is empty');
  const numbers = new Set(steps.map((s) => s.n));
  assert.ok(numbers.has(fromN), `selectEnding1Steps: fromN ${fromN} is not a route action number`);
  if (stopBeforeN !== null && stopBeforeN !== undefined) {
    assert.ok(numbers.has(stopBeforeN), `selectEnding1Steps: stopBeforeN ${stopBeforeN} is not a route action number`);
    assert.ok(stopBeforeN > fromN, `selectEnding1Steps: stopBeforeN ${stopBeforeN} must be after fromN ${fromN}`);
  }
  return steps.filter((s) => s.n >= fromN && (stopBeforeN === null || stopBeforeN === undefined || s.n < stopBeforeN));
}

/**
 * Drive the selected ending-1 steps in the live page (see module header).
 * `mapsSeen` (array) and `popupIdsSeen` (Set or array) seed the accumulators
 * (copied, never mutated); the returned accumulators are fresh.
 */
export async function runEnding1Steps(
  ctx,
  { fromN = 104, stopBeforeN = null, mapsSeen: seedMaps = null, popupIdsSeen: seedPopups = null } = {},
) {
  // Pure selection first (page-free validation): an invalid range throws
  // before any browser state is touched.
  const stopped = stopBeforeN !== null && stopBeforeN !== undefined;
  const selected = selectEnding1Steps(ENDING1_ROUTE, { fromN, stopBeforeN: stopped ? stopBeforeN : null });
  assert.ok(ctx && ctx.page, 'runEnding1Steps: ctx with page required');
  const { page } = ctx;
  const mapsSeen = [...(seedMaps ?? [])];
  const popupIdsSeen = seedPopups instanceof Set ? new Set(seedPopups) : new Set(seedPopups ?? []);
  const noteRoom = (mapId, stepN) => {
    if (!mapsSeen.includes(mapId)) mapsSeen.push(mapId);
    ctx.record({ progress: `room map ${mapId} after step ${stepN}`, mapsSeen: [...mapsSeen] });
  };
  let lastMap = 19;
  let lastSnap = null;
  const tupleOf = (snap) => [...(snap.useData ?? [])];

  for (const step of selected) {
    const label = `fe1-${step.n}`;
    if (step.action.mini === 1) {
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, 19, `${label}: minigame1 on map 19`);
      assert.deepEqual(inventoryTypes(before), step.inv, `${label}: inventory before mini1`);
      await requireMinigamePanel(ctx, label);
      assert.match(await minigameText(page), /뜨거운 김을 쐬어/, `${label}: steam instruction`);
      await minigameConfirm(ctx, `${label}:instructions`);
      await driveMini1Steam(ctx, label, { holds: MINI1_HOLDS });
      await minigameConfirm(ctx, `${label}:result`);
      await awaitMinigameClose(ctx, label);
      const settled = await driveToIdle(ctx, { label: `${label}:settle` });
      assert.ok(snapshotIdle(settled.snap), `${label}: settles to idle`);
      assert.deepEqual(inventoryTypes(settled.snap), step.expInv, `${label}: inventory after mini1`);
      await assertInventoryNames(page, step.expInv, label);
      assertBanks(settled.snap, { 80: 1, 105: 0 }, { 40: 2 }, `${label}: mini1 follow-up flags`);
      for (const p of settled.popupIds ?? []) popupIdsSeen.add(p);
      assert.ok(popupIdsSeen.has('2:40') || (settled.popupIds ?? []).includes('2:40'), `${label}: keyword40 popup evidence`);
      await checkpointShot(ctx, 'fe1-mini1-success');
      noteRoom(settled.snap.mapId, step.n);
      lastSnap = settled.snap;
      continue;
    }
    if (step.action.mini === 2) {
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, 20, `${label}: minigame2 on map 20`);
      await requireMinigamePanel(ctx, label);
      assert.match(await minigameText(page), /흩어진 블[록럭]을 순서대로 배열하라/, `${label}: slide instruction`);
      await minigameConfirm(ctx, `${label}:instructions`);
      await driveMini2Slide(ctx, label, { cells: MINI2_CELLS });
      const settled = await driveToIdle(ctx, { label: `${label}:settle` });
      assert.deepEqual(inventoryTypes(settled.snap), step.expInv, `${label}: inventory after mini2`);
      await assertInventoryNames(page, step.expInv, label);
      assertBanks(settled.snap, { 87: 1, 106: 0 }, {}, `${label}: mini2 follow-up flags`);
      await checkpointShot(ctx, 'fe1-mini2-success');
      noteRoom(settled.snap.mapId, step.n);
      lastSnap = settled.snap;
      continue;
    }
    if (step.action.mini === 3) {
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, 22, `${label}: minigame3 on map 22`);
      await requireMinigamePanel(ctx, label);
      assert.match(await minigameText(page), /문장 안에 숨겨진 힌트를 찾아라/, `${label}: slate instruction`);
      await minigameConfirm(ctx, `${label}:instructions`);
      await driveMini3Slate(ctx, label, { layers: MINI3_LAYERS });
      const settled = await driveToIdle(ctx, { label: `${label}:settle` });
      assert.deepEqual(inventoryTypes(settled.snap), step.expInv, `${label}: inventory after mini3`);
      await assertInventoryNames(page, step.expInv, label);
      assertBanks(settled.snap, { 107: 0 }, {}, `${label}: slate return leaves 107 clear`);
      await checkpointShot(ctx, 'fe1-mini3-return');
      noteRoom(settled.snap.mapId, step.n);
      lastSnap = settled.snap;
      continue;
    }
    if (step.action.mini === 4 || step.action.mini === 5) {
      const id = step.action.mini;
      const edits = id === 4 ? MINI4_EDITS : MINI5_EDITS;
      const answer = id === 4 ? [9, 3, 1] : [4, 8, 6];
      const before = await needSnapshot(page, `${label}:before`);
      assert.deepEqual(inventoryTypes(before), step.inv, `${label}: inventory before lock${id}`);
      await requireMinigamePanel(ctx, label);
      assert.match(await minigameText(page), /세 ?자리 숫자로 된 암호를 입력하라/, `${label}: lock instruction`);
      await minigameConfirm(ctx, `${label}:instructions`);
      await driveLockDigits(ctx, label, { edits, answer });
      const settled = await driveToIdle(ctx, { label: `${label}:settle` });
      assert.deepEqual(inventoryTypes(settled.snap), step.expInv, `${label}: inventory after lock${id}`);
      await assertInventoryNames(page, step.expInv, label);
      if (id === 4) assertBanks(settled.snap, { 103: 1, 108: 0 }, {}, `${label}: lock4 follow-up flags`);
      else assertBanks(settled.snap, { 109: 1, 115: 1 }, {}, `${label}: lock5 follow-up flags`);
      await checkpointShot(ctx, `fe1-lock${id}-success`);
      noteRoom(settled.snap.mapId, step.n);
      lastSnap = settled.snap;
      continue;
    }
    if (step.action.clear === true) {
      // Legitimate 사용 해제 before the lock: the still-selected slate43
      // must not be carried into the lock inspection.
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(tupleOf(before), step.useBefore, `${label}: useData before clear`);
      await clearUseViaEscape(ctx, label);
      const after = await needSnapshot(page, `${label}:after`);
      assert.deepEqual(tupleOf(after), step.expUse, `${label}: useData cleared`);
      assert.deepEqual(inventoryTypes(after), step.expInv, `${label}: inventory kept`);
      lastSnap = after;
      continue;
    }
    if (step.action.combine) {
      const [a, b] = step.action.combine;
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), step.inv, `${label}: inventory before combine`);
      assert.deepEqual(tupleOf(before), step.useBefore, `${label}: useData before combine`);
      const snap = await combinePair(ctx, ITEM_NAMES[a], ITEM_NAMES[b], label, step.expInv);
      assert.deepEqual(tupleOf(snap), step.expUse, `${label}: useData after combine`);
      await assertInventoryNames(page, step.expInv, label);
      assert.equal(snap.mapId, step.after, `${label}: after map ${step.after}`);
      noteRoom(snap.mapId, step.n);
      lastSnap = snap;
      continue;
    }
    if (step.action.disassemble !== undefined) {
      const type = step.action.disassemble;
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), step.inv, `${label}: inventory before disassemble`);
      const snap = await disassembleByName(ctx, ITEM_NAMES[type], label, step.expInv);
      assert.deepEqual(tupleOf(snap), step.expUse, `${label}: useData after disassemble`);
      await assertInventoryNames(page, step.expInv, label);
      assert.equal(snap.mapId, step.after, `${label}: after map ${step.after}`);
      noteRoom(snap.mapId, step.n);
      lastSnap = snap;
      continue;
    }
    if (step.action.edge !== undefined) {
      assert.equal(step.action.edge, 2, `${label}: route edge is native DOWN edge 2`);
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), step.inv, `${label}: inventory before edge`);
      assert.deepEqual(tupleOf(before), step.useBefore, `${label}: useData before edge`);
      const settled = await driveEdgeToMap(ctx, step.after, label, step.mapId);
      assert.deepEqual(tupleOf(settled.snap), step.expUse, `${label}: useData after edge`);
      assert.deepEqual(inventoryTypes(settled.snap), step.expInv, `${label}: inventory after edge`);
      await assertInventoryNames(page, step.expInv, label);
      await checkpointShot(ctx, `fe1-map${settled.snap.mapId}-step${step.n}`);
      lastMap = settled.snap.mapId;
      noteRoom(settled.snap.mapId, step.n);
      for (const m of settled.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      for (const p of settled.popupIds ?? []) popupIdsSeen.add(p);
      lastSnap = settled.snap;
      continue;
    }
    // World inspect (plain, normal use, or inline transferRow).
    const isTerminal = step.n === 155;
    const record = { mapId: step.mapId, world: step.world, eventId: step.eventId, allowMinigame: false };
    const before = await needSnapshot(page, `${label}:before`);
    assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
    assert.deepEqual(inventoryTypes(before), step.inv, `${label}: inventory before investigate`);
    assert.deepEqual(tupleOf(before), step.useBefore, `${label}: useData before investigate`);
    if (step.action.transferRow !== undefined) {
      // Extension-cord transfer: row14 여승아 -> profile5 via the chooser.
      const row = step.action.transferRow;
      const entry = CHARACTERS[row];
      assert.ok(entry, `${label}: known transfer row ${row}`);
      const itemType = step.action.use;
      const slot = slotOf(before, itemType, `${label}:transfer`);
      await openTransfer(ctx, ITEM_NAMES[itemType], `${label}:open`);
      const done = await confirmTransferByRow(ctx, row, `${label}:confirm`, [itemType, slot, entry.profile]);
      assert.deepEqual(tupleOf(done.snap), [itemType, slot, entry.profile], `${label}: transfer tuple`);
      await assertCharMarker(page, entry.name, `${label}:confirm`);
    } else if (step.action.use !== undefined) {
      const itemType = step.action.use;
      const slot = slotOf(before, itemType, `${label}:arm`);
      await armItemUse(ctx, ITEM_NAMES[itemType], `${label}:arm`, [itemType, slot, 0]);
    }
    if (isTerminal) {
      // The terminal gameover boundary belongs to the full run only: a
      // stopped prefix returns at room idle after its last executed step
      // and never touches this logic (selection validation already keeps
      // action 155 out of every stopped selection).
      assert.equal(stopped, false, `${label}: terminal step reached while stopped before ${stopBeforeN}`);
      // Map26 door inspection runs the original 26->108->109 chain: the
      // real final input drains DIRECTLY into the typed gameover boundary
      // driver (never through driveToIdle, which must keep throwing on
      // gameover). No sightings are consumed beforehand.
      const termRecord = {
        mapId: step.mapId, world: step.world, eventId: step.eventId,
        stopAtGameover: true, gameoverId: 1,
        // Exact full-title noter only: partial `엔딩1` sightings (which
        // would also match 엔딩10..17) are never recorded for evidence.
        noteSighting: noteEnding1FullSighting,
      };
      const terminal = await investigateWorldLegal(ctx, termRecord, `${label}:door`);
      assert.equal(terminal.stopped, 'gameover', `${label}: stopped at gameover boundary`);
      for (const m of terminal.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      for (const p of terminal.popupIds ?? []) popupIdsSeen.add(p);
      assert.ok(terminal.endingSightings.length > 0, `${label}: visible ending1 text sighted during drain`);
      assert.ok(
        terminal.endingSightings.some((s) => s.includes('엔딩1 [종극]')),
        `${label}: exact 엔딩1 [종극] sighted (got: ${terminal.endingSightings.join('|')})`,
      );
      // Terminal snapshot oracles (strict, model-observed).
      assert.equal(terminal.snap.mapId, 109, `${label}: terminal on map 109`);
      assert.deepEqual(tupleOf(terminal.snap), step.expUse, `${label}: terminal useData`);
      assert.deepEqual(inventoryTypes(terminal.snap), step.expInv, `${label}: terminal inventory`);
      assertBanks(terminal.snap, step.obsEvents, step.obsKeywords, `${label}: terminal banks`);
      // Actual native complete presentation for kind 1: actually visible
      // canvas, hidden obsolete generic panel, zero manual buttons, the
      // exact pending gameover-1 request, and one actual successful
      // current paint receipt bound to the same-observation identity.
      // The kind-1 presentation auto-resolves to 105/newcycle (never a
      // retired manual offer click). Observed only — never clicked.
      const terminalUi = await awaitTerminalGameoverUi(ctx, label);
      assert.equal(terminalUi.canvasVisible, true, `${label}: native canvas actually visible`);
      assert.equal(terminalUi.panelVisible, false, `${label}: obsolete generic panel hidden`);
      assert.deepEqual(terminalUi.buttons, [], `${label}: no retired manual offer visible`);
      assert.deepEqual(terminalUi.pending, { type: 'gameover', id: 1 }, `${label}: terminal pending request`);
      assert.ok(terminalUi.identity && typeof terminalUi.identity === 'object', `${label}: terminal identity observed`);
      assert.equal(terminalUi.identity.kind, 1, `${label}: terminal identity kind 1`);
      assert.equal(terminalUi.identity.mapId, 109, `${label}: terminal identity on map 109`);
      assert.ok(terminalUi.receipt && typeof terminalUi.receipt === 'object', `${label}: terminal receipt observed`);
      assert.equal(terminalUi.receipt.kind, 1, `${label}: terminal receipt kind 1`);
      // Same-run terminal state after the ending dialogue has
      // disappeared: map109/F1, wait gameover, exact pending
      // gameover-1, and no dialogue left in the snapshot.
      assert.ok(
        isEnding1TerminalSnapshot(terminal.snap),
        `${label}: terminal snapshot map109/F1 gameover1 after dialogue disappears (got map=${terminal.snap.mapId} func=${terminal.snap.funcId} wait=${terminal.snap.wait} pending=${JSON.stringify(terminal.snap.pendingRequest)} dialogue=${JSON.stringify(terminal.snap.dialogue)})`,
      );
      assert.ok(terminalUi.inspectorFull.includes('"mapId": 109'), `${label}: inspector shows map 109`);
      assert.ok(terminalUi.inspectorFull.includes('"wait": "gameover"'), `${label}: inspector shows gameover wait`);
      // Verbatim terminal readback derived from the inspector text
      // captured on the SAME terminal-UI observation above (never a
      // later re-read, never the transient sighted title line).
      const readback = ending1TerminalReadback(terminalUi.inspectorFull);
      assert.ok(
        isEnding1TerminalReadback(readback, terminalUi.inspectorFull),
        `${label}: terminal readback is the map109/F1 gameover slice of the captured inspector text`,
      );
      const exactSighting = terminal.endingSightings.find((s) => s.includes('엔딩1 [종극]')) ?? null;
      // Screenshot + evidence timestamp run AFTER the successful barrier,
      // so both observe the proven visible terminal (same typed gameover,
      // still no terminal click).
      await checkpointShot(ctx, 'fe1-terminal-gameover1');
      const tTerminal = Date.now();
      ctx.record({ traceStep: 'terminal-gameover1-ending1', t: tTerminal });
      // Read-only profile proof: endings.0 exact before unset, after 2.
      const storeAfter = await readStoreKey(page, 'roomofprey.profile');
      assert.equal(storeAfter.present, true, `${label}: profile persisted`);
      assert.equal(storeAfter.value?.endings?.[0], 2, `${label}: endings.0 is 2 (got ${JSON.stringify(storeAfter.value?.endings)})`);
      ctx.record({ case: 'fresh-ending1-native', mapsSeen, ending: 1, ending1Readback: readback, ending1Sighting: exactSighting });
      return {
        snap: terminal.snap,
        mapsSeen,
        popupIdsSeen,
        lastN: step.n,
        stoppedBefore: null,
        terminal: {
          tTerminal,
          sighting: exactSighting,
          readback,
          snap: {
            mapId: terminal.snap.mapId,
            funcId: terminal.snap.funcId,
            wait: terminal.snap.wait,
            dialogue: terminal.snap.dialogue,
            pendingRequest: terminal.snap.pendingRequest ?? null,
          },
          receipt: terminalUi.receipt ?? null,
          identity: terminalUi.identity ?? null,
          endingsAfter: [...(storeAfter.value?.endings ?? [])],
        },
      };
    }
    // Minigame-entry steps stop at the typed handoff; anything else must
    // settle to idle. Unexpected minigame/gameover/choice throws loudly.
    if (step.pend && step.pend.type === 'minigame') {
      const entryRecord = { mapId: step.mapId, world: step.world, eventId: step.eventId, allowMinigame: true };
      const result = await investigateWorldLegal(ctx, entryRecord, label);
      assert.equal(result.stopped, 'minigame', `${label}: stops at minigame handoff`);
      assert.deepEqual(result.snap.pendingRequest, step.pend, `${label}: pending minigame ${step.pend.id}`);
      assert.equal(result.snap.mapId, step.mapId, `${label}: minigame on map ${step.mapId}`);
      assert.deepEqual(tupleOf(result.snap), step.expUse, `${label}: useData at handoff`);
      assert.deepEqual(inventoryTypes(result.snap), step.expInv, `${label}: inventory at handoff`);
      await checkpointShot(ctx, `fe1-minigame${step.pend.id}-entry`);
      ctx.record({ caseStep: `minigame${step.pend.id}-entry`, via: result.via, mapsSeen });
      for (const m of result.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      for (const p of result.popupIds ?? []) popupIdsSeen.add(p);
      lastSnap = result.snap;
      continue;
    }
    const result = await investigateWorldLegal(ctx, record, label);
    assert.equal(result.snap.mapId, step.after, `${label}: after map ${step.after}`);
    assert.deepEqual(tupleOf(result.snap), step.expUse, `${label}: useData after`);
    assert.deepEqual(inventoryTypes(result.snap), step.expInv, `${label}: strict inventory after`);
    await assertInventoryNames(page, step.expInv, label);
    assertBanks(result.snap, step.obsEvents, step.obsKeywords, `${label}: banks`);
    for (const m of result.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
    for (const p of result.popupIds ?? []) popupIdsSeen.add(p);
    if (result.snap.mapId !== lastMap || result.via !== 'click') {
      await checkpointShot(ctx, `fe1-map${result.snap.mapId}-step${step.n}`);
      lastMap = result.snap.mapId;
    }
    noteRoom(result.snap.mapId, step.n);
    lastSnap = result.snap;
  }
  if (stopped) {
    // Stopped prefix: hand the live page back after the last executed step
    // (room idle by each step's own settle oracles) with no ending claim
    // and no terminal-boundary contact.
    return {
      snap: lastSnap,
      mapsSeen,
      popupIdsSeen,
      lastN: selected[selected.length - 1].n,
      stoppedBefore: stopBeforeN,
      terminal: null,
    };
  }
  throw new Error('fresh-ending1-native: route exhausted without reaching the gameover boundary');
}

/**
 * Run the full fresh ending-1 route in the live page (see module header).
 * `prefixRun` defaults to the registered `first-chapter-minigame0` case's
 * `run` (resolved through the `cases` registry at call time). With
 * `stopBeforeN` given, the first-chapter prefix still runs fully and the
 * ending-1 continuation stops early with no ending claim.
 */
export async function runFreshEnding1(ctx, { stopBeforeN = null, prefixRun } = {}) {
  assert.ok(ctx && ctx.page, 'runFreshEnding1: ctx with page required');
  if (prefixRun === undefined || prefixRun === null) {
    const registered = await import('./cases.mjs');
    const prefixCase = registered.cases.find((c) => c.id === 'first-chapter-minigame0');
    assert.ok(prefixCase, 'runFreshEnding1: first-chapter-minigame0 registered in cases.mjs');
    prefixRun = prefixCase.run;
  }
  assert.equal(typeof prefixRun, 'function', 'runFreshEnding1: first-chapter prefix run callback required');
  const { page } = ctx;
  // Fresh profile gate: read the profile BEFORE any new game. Read-only;
  // the runner independently snapshots before/after localStorage.
  await gotoInspect(ctx);
  await waitForBoot(page);
  const storeBefore = await readStoreKey(page, 'roomofprey.profile');
  const beforeBit = storeBefore.present && !storeBefore.parseError
    ? storeBefore.value?.endings?.[0] ?? undefined
    : undefined;
  assert.ok(beforeBit === undefined || beforeBit === 0, `profile endings.0 unset at start (got ${JSON.stringify(beforeBit)})`);
  const tNewgame = Date.now();
  ctx.record({ traceStep: 'fresh-ending1-newgame-start', t: tNewgame });

  // Prefix: identical fresh run through minigame0 to map19 idle, with all
  // of its strict oracles intact (never reimplemented here).
  const prefix = await prefixRun(ctx);
  const driven = await runEnding1Steps(ctx, {
    stopBeforeN,
    mapsSeen: prefix.mapsSeen,
  });
  if (driven.terminal === null) return driven;
  const sighting = driven.terminal.sighting;
  assert.ok(
    isEnding1FullSightingText(sighting),
    `fresh-ending1-native: exact sighted 엔딩1 [종극] line (got: ${JSON.stringify(sighting)})`,
  );
  // The sighted title proves what was seen live; the runner-facing
  // readback is the same-run terminal slice captured after the dialogue
  // disappeared (map109/F1/gameover wait), still present at case end.
  const evidence = buildEnding1Evidence({
    tNewgame,
    tTerminal: driven.terminal.tTerminal,
    sighting,
    readback: driven.terminal.readback,
    snap: driven.terminal.snap,
    receipt: driven.terminal.receipt,
    identity: driven.terminal.identity,
    endingsAfter: driven.terminal.endingsAfter,
  });
  return {
    coverage: { maps: [...new Set(driven.mapsSeen)], endings: [1], features: ['first-cycle', 'ending1', 'minigame1', 'minigame2', 'slate', 'lock4', 'lock5'] },
    mapsSeen: driven.mapsSeen,
    endingEvidence: [evidence],
  };
}
