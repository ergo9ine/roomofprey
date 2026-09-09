/** Fresh chained ending2 continuation after a real ending1 prefix (SCENARIOS owner, tracked).
 *
 * Second half of the `fresh-chain-ending2-native` browser case. The wrapper in
 * cases.mjs runs the existing unchanged `freshEnding1Native` prefix in the SAME
 * page/context first, then calls `runNewCycleEnding2` here with the prefix
 * result. This module owns ONLY the post-terminal steps from
 * `.analysis/opencode/next-cycle-ending2-route-plan.md`:
 *
 * - observe the native kind-1 automatic transition to 105/newcycle
 *   (no retired manual control click; the presentation auto-resolves),
 * - verify clearCount 1 / run reset / preserved ending-1 bit, then drain the
 *   normal 105->106->0 opening to room idle,
 * - four bounded map-0 operations: door inspect, box inspect, cutter use +
 *   box inspect to the explicit two-option choice, exact `이건 꿈이다` pick,
 * - drain to the typed gameover-3 boundary with the ending2-specific noter,
 *   requiring the visible exact `엔딩2 [시작되는 악몽]` sighting, then prove
 *   map110 / pending gameover 3 / profile [2,0,0]->[6,0,0] without clicking
 *   the terminal `메뉴로` offer.
 *
 * Rules honored here: node assert + Playwright page API only; every gameplay
 * step is browser-live via real DOM/canvas input; ?inspect=1 snapshots are
 * observation only; no preloaded/transplanted profiles or saves, no flag /
 * map / inventory writes, no VM/session API calls, no injected state. World
 * points are the plan's recorded first-room legal hit targets, converted with
 * the current viewport/camera (never page coordinates). If the observed
 * choice labels or offer buttons differ from the exact expected texts, the
 * helpers throw and report the discrepancy instead of guessing.
 */
import assert from 'node:assert/strict';
import {
  checkpointShot,
  eventBit,
  inventoryTypes,
  needSnapshot,
  poll,
  snapshotIdle,
  statusText,
  switch2bit,
} from './helpers.mjs';
import {
  armItemUse,
  awaitTerminalGameoverKindUi,
  chooseExactOption,
  closeNativeBag,
  driveToGameoverBoundary,
  driveToIdle,
  investigateWorldLegal,
  investigateWorldToSelect,
  nativeBagOpen,
  noteEnding2Sighting,
  slotOfItemName,
} from './routes.mjs';
import { ITEM_NAMES } from './routes-data.mjs';

/** Validated chained-case default run budget: ending1 prefix (~30min) + new cycle. */
export const CHAIN_TIMEOUT_MS = 2_100_000;

/** Retired manual new-cycle offer (native terminal now auto-resolves;
 * kept as a canary export: the live panel must NOT show it). */
export const NEWCYCLE_BUTTON = '새로운 시작 (2주차)';

/** Exact second-cycle choice texts (map0/F21 opcode51 [64,65,66,1,2]). */
export const DREAM_CHOICE_LABELS = Object.freeze(['이건 꿈이다', '아니, 현실이다']);
export const DREAM_CHOICE_PICK = '이건 꿈이다';

/** Exact ending2 fullscreen text (map110/F1 opcode38[37]). */
export const ENDING2_TEXT = '엔딩2 [시작되는 악몽]';

/** Bounded second-cycle map-0 route (world points from the route plan). */
export const ENDING2_CHAIN_ROUTE = Object.freeze({
  door: Object.freeze({ mapId: 0, world: Object.freeze({ x: 95.1, y: 127.2 }), eventId: 2 }),
  box: Object.freeze({ mapId: 0, world: Object.freeze({ x: 179.8, y: 150 }), eventId: 13 }),
});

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

/**
 * Run the post-ending1 new-cycle + four-step ending2 route in the live page.
 * `prefix` is the already-run ending1 prefix result (`{ mapsSeen }`); its
 * intermediate artifacts/evidence stay recorded and are summarized here but
 * never re-claimed. Returns drain diagnostics for the cases.mjs wrapper to
 * compose the final ending-2-only coverage + evidence object.
 */
export async function runNewCycleEnding2(ctx, { prefix } = {}) {
  const { page } = ctx;
  assert.ok(prefix && Array.isArray(prefix.mapsSeen), 'ending1 prefix result with mapsSeen required');
  const mapsSeen = [...prefix.mapsSeen];

  // Intermediate gate: the real ending1 terminal must have persisted profile
  // [2,0,0] before the new cycle is entered (read-only observation).
  const storeMid = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeMid.present, true, 'chain: intermediate profile persisted after ending1');
  assert.deepEqual(storeMid.value?.endings, [2, 0, 0], 'chain: intermediate profile is [2,0,0]');
  ctx.record({ caseStep: 'chain-intermediate-ending1', endings: storeMid.value?.endings, mapsSeen: [...mapsSeen] });

  // Native kind-1 automatic transition: the actual successful current
  // canvas presentation receipt resolves to 105/newcycle with no manual
  // control click. Observe the automatic outcome in the same context.
  const tNewcycle = Date.now();
  ctx.record({ traceStep: 'fresh-chain-newcycle-auto', t: tNewcycle });

  // New-cycle precondition: fresh current-run state with clearCount 1 on
  // map105, profile bit 1 preserved, empty run banks.
  const entered = await poll(page, async () => {
    const live = await needSnapshot(page, 'chain:newcycle-entered');
    if (live.mapId === 105) return { ok: true, value: live };
    return { ok: false, detail: `map=${live.mapId} wait=${live.wait}` };
  }, { timeoutMs: 60000, intervalMs: 50, describe: 'new-cycle enters map 105' });
  assert.equal(entered.clearCount, 1, 'chain: clearCount is 1 after real new-cycle start');
  assert.deepEqual(inventoryTypes(entered), [], 'chain: inventory reset by new-cycle start');
  assert.deepEqual([...(entered.useData ?? [])], [-1, -1, -1], 'chain: useData reset by new-cycle start');
  const storeCycle = await readStoreKey(page, 'roomofprey.profile');
  assert.deepEqual(storeCycle.value?.endings, [2, 0, 0], 'chain: ending-1 bit preserved across new-cycle start');
  ctx.record({ caseStep: 'chain-newcycle-entered', clearCount: entered.clearCount, endings: storeCycle.value?.endings });

  // Normal second-cycle opening drain: 105->106->0 to room idle. Ordinary
  // driveToIdle still rejects unexpected gameovers/selects/minigames.
  const opening = await driveToIdle(ctx, { label: 'chain-opening-settle' });
  for (const m of opening.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  assert.ok(opening.mapsSeen.includes(105), `chain: opening visits 105 (${opening.mapsSeen.join(',')})`);
  assert.ok(opening.mapsSeen.includes(106), `chain: opening visits 106 (${opening.mapsSeen.join(',')})`);
  assert.equal(opening.snap.mapId, 0, 'chain: second-cycle opening ends on map 0');
  assert.ok(snapshotIdle(opening.snap), `chain: map 0 entry reaches room idle (wait=${opening.snap.wait})`);
  await checkpointShot(ctx, 'chain-map0-idle');
  ctx.record({ caseStep: 'chain-opening-map0-idle', mapsSeen: [...mapsSeen] });

  // Step 1: inspect the only door (event2); character introductions, no items.
  const door = await investigateWorldLegal(ctx, { ...ENDING2_CHAIN_ROUTE.door, allowMinigame: false }, 'chain-door-register');
  for (const m of door.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  assert.equal(eventBit(door.snap, 2), 1, 'chain: door event switch 2 set');
  assert.deepEqual(inventoryTypes(door.snap), [], 'chain: inventory still empty after door');
  ctx.record({ caseStep: 'chain-door-register' });

  // Step 2: inspect the center box (event13); cutter13 in slot0, event151 set.
  // The cutter name is read from the ACTUAL native bag (painted slot
  // controls with original item names), never the hidden legacy panel.
  const box = await investigateWorldLegal(ctx, { ...ENDING2_CHAIN_ROUTE.box, allowMinigame: false }, 'chain-box-cutter');
  assert.deepEqual(inventoryTypes(box.snap), [13], 'chain: box grants cutter13');
  assert.equal(eventBit(box.snap, 151), 1, 'chain: event 151 set by box');
  await nativeBagOpen(ctx, 'chain-box-cutter-bag');
  const cutterSlot = await slotOfItemName(page, ITEM_NAMES[13], 'chain-box-cutter');
  assert.equal(cutterSlot, 0, 'chain: native bag paints the cutter in slot 0');
  await closeNativeBag(ctx, 'chain-box-cutter-bag');
  ctx.record({ caseStep: 'chain-box-cutter' });

  // Step 3: normal cutter use on the same box stops at the explicit choice.
  const armed = await armItemUse(ctx, ITEM_NAMES[13], 'chain-arm-cutter', [13, 0, 0]);
  assert.deepEqual([...(armed.snap.useData ?? [])], [13, 0, 0], 'chain: cutter armed [cutter, slot0, actor0]');
  const choice = await investigateWorldToSelect(ctx, { ...ENDING2_CHAIN_ROUTE.box }, 'chain-cutter-on-box');
  for (const m of choice.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  assert.equal(choice.stopped, 'select', 'chain: cutter-on-box stops at the choice');
  assert.equal(choice.snap.mapId, 0, 'chain: choice waits on map 0');

  // Step 4: click the actual exact `이건 꿈이다` option (index 0). Label
  // mismatch throws here and reports the discrepancy instead of guessing.
  const { tChoice } = await chooseExactOption(ctx, 'chain-dream-choice', {
    expectLabels: [...DREAM_CHOICE_LABELS],
    pickText: DREAM_CHOICE_PICK,
  });
  ctx.record({ traceStep: 'fresh-chain-choice-dream', t: tChoice });

  // Final drain DIRECTLY into the typed gameover-3 boundary with the
  // ending2-specific noter (never through driveToIdle, which must keep
  // throwing on gameover). No sightings are consumed beforehand.
  const terminal = await driveToGameoverBoundary(ctx, {
    label: 'chain-ending2-drain',
    expectId: 3,
    noteSighting: noteEnding2Sighting,
  });
  for (const m of terminal.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  assert.ok(terminal.endingSightings.length > 0, 'chain: visible ending2 text sighted during drain');
  assert.ok(
    terminal.endingSightings.some((s) => s.includes(ENDING2_TEXT)),
    `chain: exact ${ENDING2_TEXT} sighted (got: ${terminal.endingSightings.join('|')})`,
  );
  assert.equal(terminal.snap.mapId, 110, 'chain: terminal on map 110');
  assert.deepEqual(terminal.snap.pendingRequest, { type: 'gameover', id: 3 }, 'chain: terminal pending gameover 3');
  assert.equal(switch2bit(terminal.snap, 'quest', 1), 1, 'chain: quest1 set by the dream choice');
  assert.equal(switch2bit(terminal.snap, 'quest', 2), 0, 'chain: quest2 clear on the dream branch');
  assert.equal(eventBit(terminal.snap, 127), 0, 'chain: event127 clear on the fresh next cycle');
  assert.equal(eventBit(terminal.snap, 151), 0, 'chain: event151 cleared by the dream branch');
  assert.ok(inventoryTypes(terminal.snap).includes(13), `chain: cutter13 retained (inventory [${inventoryTypes(terminal.snap)}])`);

  // Actual native canvas terminal for kind 3: actually visible canvas,
  // hidden obsolete panel, zero manual buttons, matching current
  // inspector, plus one actual successful current paint receipt bound to
  // the same-observation identity. Observed only.
  const terminalUi = await awaitTerminalGameoverKindUi(ctx, 'chain-terminal', {
    expectId: 3, mapId: 110,
  });
  assert.equal(terminalUi.canvasVisible, true, 'chain: native canvas actually visible');
  assert.equal(terminalUi.panelVisible, false, 'chain: obsolete generic panel hidden');
  assert.deepEqual(terminalUi.buttons, [], 'chain: no retired manual offer visible');
  assert.deepEqual(terminalUi.pending, { type: 'gameover', id: 3 }, 'chain: terminal pending request');
  await checkpointShot(ctx, 'chain-terminal-gameover3');
  const tTerminal = Date.now();
  ctx.record({ traceStep: 'fresh-chain-terminal-gameover3-ending2', t: tTerminal });
  assert.ok(terminalUi.inspectorFull.includes('"mapId": 110'), 'chain: inspector shows map 110');
  assert.ok(terminalUi.inspectorFull.includes('"wait": "gameover"'), 'chain: inspector shows gameover wait');

  // Read-only profile proof: intermediate [2,0,0] became [6,0,0] (ending-2
  // mask 4 in byte 0, ending 1 preserved). The runner's own
  // context.storageState remains authoritative for the evidence gate.
  const storeAfter = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeAfter.present, true, 'chain: profile persisted');
  assert.deepEqual(storeAfter.value?.endings, [6, 0, 0], `chain: endings are [6,0,0] (got ${JSON.stringify(storeAfter.value?.endings)})`);
  const finalStatus = await statusText(page);
  ctx.record({
    caseStep: 'chain-terminal-gameover3-ending2',
    mapsSeen: [...mapsSeen],
    endings: storeAfter.value?.endings,
    status: finalStatus,
  });
  return {
    mapsSeen: [...new Set(mapsSeen)],
    tNewcycle,
    tChoice,
    tTerminal,
    endingSightings: [...terminal.endingSightings],
    terminalMapsSeen: [...terminal.mapsSeen],
    storeAfter: storeAfter.value?.endings,
  };
}
