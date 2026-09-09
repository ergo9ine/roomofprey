/** Fresh RoP2 IN-ENGINE navigation proof (SCENARIOS owner, browser-live).
 *
 * G1: boots game 2 in real Chromium, plays NEW GAME, then reaches a later
 * room through >=2 REAL door/edge transitions — every scene change is fired
 * BY THE VM (op46 `_mapToLoad` @0x3f084 -> base postDrain enterMap, the
 * `GameFrame_changeLoadRes @0x44c2c` counterpart), never the loader facade.
 *
 * Chain (mirrors tests/rop2-nav.test.js, the model that already exits 0):
 *   new game (scene 0 opening)
 *   -> search the restaurant (event 1 coin + event 2 small key, the coin
 *      ARMED via item-use so the gumball zone trigger-2 dispatch latches
 *      event bit 1 and the owner op65 select [6,7] answer 1 hands out the
 *      box via op21[17])
 *   -> ITEM MERGE small key + box = copper key (routeMix, arms the cursor)
 *   -> door event 4 twice: F6 turns the key (event bit 3), F7 op46[1]
 *      walks INTO scene 1                              << transition #1 (door)
 *   -> edge UP (event 1 -> F2 op46[0]) back to scene 0  << transition #2 (edge)
 *   -> door 4 again (bit 3 held -> F7 op46[1]) scene 1  << transition #3 (door)
 * asserts the map change + in-engine 'transition' effect at each hop, then
 * the final room render (scene 1 / room 1, real sprites) and a screenshot.
 *
 * Rules: every step is ONE real control sequence (type + click) into the
 * pack-scoped game-2 console (#rop2-door-event/#rop2-door-go, #rop2-mix-a/b/
 * #rop2-mix-go, #rop2-edge-dir/#rop2-edge-go, #rop2-route-picks/#rop2-picks-
 * set); no VM/session API call, no injected flags/maps/inventory, no
 * preloaded storage. The route console pump (boot.js pumpRoute) owns the
 * dialogue/popup/select resolution.
 */
import assert from 'node:assert/strict';
import { canvasLitPixels, checkpointShot, poll } from './helpers.mjs';
import { rop2PlayOpeningToMap0 } from './rop2-opening-play.mjs';

function readState(page) {
  return page.evaluate(() => {
    const d = document.getElementById('game')?.dataset ?? {};
    return {
      status: document.getElementById('status')?.textContent ?? null,
      game: d.game ?? null, state: d.rop2State ?? null,
      seq: d.rop2RouteSeq ?? null, label: d.rop2RouteLabel ?? null,
      error: d.rop2RouteError ?? null, wait: d.rop2RouteWait ?? null,
      bankJson: d.rop2BankJson ?? null, effects: d.rop2RouteEffects ?? null,
      sprites: d.rop2RouteSprites ?? null, map: d.rop2Map ?? null, room: d.rop2Room ?? null,
      picks: d.rop2RoutePicks ?? null,
      storedRaw: (() => { try { return window.localStorage.getItem('roomofprey2.profile'); } catch { return null; } })(),
      start: !!document.querySelector('#rop2-start'),
      doorField: !!document.querySelector('#rop2-door-event'),
      doorGo: !!document.querySelector('#rop2-door-go'),
      mixA: !!document.querySelector('#rop2-mix-a'),
      mixGo: !!document.querySelector('#rop2-mix-go'),
      edgeField: !!document.querySelector('#rop2-edge-dir'),
      edgeGo: !!document.querySelector('#rop2-edge-go'),
      picksField: !!document.querySelector('#rop2-route-picks'),
      picksGo: !!document.querySelector('#rop2-picks-set'),
    };
  });
}

async function waitStep(page, expectSeq, describe) {
  return poll(page, async () => {
    const st = await readState(page);
    if (st.error) return { ok: false, detail: `route step failed: ${st.error}` };
    if (st.seq !== String(expectSeq)) return { ok: false, detail: `seq ${st.seq} != ${expectSeq}` };
    return { ok: true, value: st };
  }, { timeoutMs: 60_000, intervalMs: 80, describe });
}

function bank(st) {
  assert.ok(st.bankJson, 'no bank published');
  return JSON.parse(st.bankJson);
}

async function typeNumber(page, fieldSel, value) {
  await page.click(fieldSel);
  await page.fill(fieldSel, '');
  await page.keyboard.type(String(value));
}

/** One item-use equip (real click on #rop2-use-slot + #rop2-use-go). */
async function useHit(page, ctx, slot, expectSeq, trace) {
  await typeNumber(page, '#rop2-use-slot', slot);
  await page.click('#rop2-use-go');
  const st = await waitStep(page, expectSeq, `use ${slot}`);
  trace.push({ step: `use-${slot}`, seq: expectSeq, map: bank(st).mapId });
  ctx.record({ navStep: `use-${slot}`, seq: expectSeq, mapId: bank(st).mapId });
  return st;
}

/** One native zone-tap dispatch (trigger + event into #rop2-dispatch-run). */
async function dispatchHit(page, ctx, trigger, eventId, expectSeq, trace) {
  await typeNumber(page, '#rop2-dispatch-trigger', trigger);
  await typeNumber(page, '#rop2-dispatch-event', eventId);
  await page.click('#rop2-dispatch-run');
  const st = await waitStep(page, expectSeq, `dispatch ${trigger}/${eventId}`);
  trace.push({ step: `dispatch-${trigger}-${eventId}`, seq: expectSeq, map: bank(st).mapId });
  ctx.record({ navStep: `dispatch-${trigger}-${eventId}`, seq: expectSeq, mapId: bank(st).mapId });
  return st;
}
/** One door/object inspect (real click on #rop2-door-event + #rop2-door-go). */
async function doorHit(page, ctx, eventId, expectSeq, trace) {
  await typeNumber(page, '#rop2-door-event', eventId);
  await page.click('#rop2-door-go');
  const st = await waitStep(page, expectSeq, `door ${eventId}`);
  trace.push({ step: `door-${eventId}`, seq: expectSeq, map: bank(st).mapId });
  ctx.record({ navStep: `door-${eventId}`, seq: expectSeq, mapId: bank(st).mapId, effects: st.effects });
  return st;
}

export async function runFreshRoP2Nav(ctx) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  const trace = [];
  await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
  ctx.record({ case: 'fresh-chain-rop2-nav' });

  const st0 = await readState(page);
  assert.equal(st0.storedRaw ?? null, null, 'no preloaded pack-2 profile');
  // game-2 title, then the real 새 게임 click drains the opening (step 1).
  await poll(page, async () => {
    const s = await readState(page);
    if (typeof s.status === 'string' && s.status.startsWith('오류')) throw new Error(`game 2 boot failed: ${s.status}`);
    return s.game === '2' && s.state === 'title' && s.start ? { ok: true, value: s } : { ok: false, detail: `title: ${s.state}` };
  }, { timeoutMs: 45_000, intervalMs: 100, describe: 'game 2 title' });
  await page.click('#rop2-start');
  // 1bfaa24: the opening PLAYS through the pump (the synthetic `opening`
  // route entry is gone — answered by input, desktop mouse lane, same
  // contract the ending driver proves). The console numbering starts at the
  // first real verb (seq 1).
  const played = await rop2PlayOpeningToMap0(ctx, {
    tap: async (x, y, l) => {
      const box = await page.locator('#game').boundingBox();
      assert.ok(box && box.width > 0 && box.height > 0, `${l}: canvas rect unreadable`);
      await page.mouse.click(box.x + (x * box.width) / 240, box.y + (y * box.height) / 400);
      ctx.record({ click: l, logical: { x, y } });
    },
  });
  assert.equal(played.dialogues, 49, `the opening played 49 distinct textboxes (${played.dialogues})`);
  assert.equal(played.selects, 1, 'the opening answered the op65 select once');
  assert.equal(played.popups, 3, 'the opening dismissed the three popups');
  assert.equal(played.state.map, '0', 'new game ends the played opening at scene 0');
  const mapsSeen = [0];

  // console mounted?
  const mounted = await readState(page);
  for (const [k, present] of Object.entries(mounted)) {
    if (k.endsWith('Field') || k.endsWith('Go')) assert.ok(present, `nav console control missing: ${k}`);
  }

  // Pick queue (mirrors the model drain): the two prologue selects answer 1
  // (the event-1 C15 branch select, then the owner op65 select [6,7] -> F30);
  // trailing zeros cover entry-chunk re-entry selects on the later walks.
  await typeNumber(page, '#rop2-route-picks', '');
  await page.fill('#rop2-route-picks', '1,1,0,0,0,0,0,0,0,0,0,0');
  await page.click('#rop2-picks-set');
  await poll(page, async () => {
    const s = await readState(page);
    return s.picks === '12' ? { ok: true, value: s } : { ok: false, detail: `picks=${s.picks}` };
  }, { timeoutMs: 8_000, intervalMs: 80, describe: 'pick queue preloaded' });

  // Prologue (mirrors tests/rop2-nav.test.js, the model that already exits
  // 0): event 1 yields the coin (item 0) and runs the C15 branch select
  // (answer 1), event 2 the small key (item 1). The coin is ARMED through
  // the item-use verb so the gumball zone (event 13, native zone-tap
  // trigger 2, C13 useItemEq(0)) runs F19 — latching event bit 1 and
  // consuming the coin — which opens the owner select in event 14 (C14 ->
  // F21 op65 [6,7], answer 1 -> op21[17] -> C17 -> F30 op31[2] grants the
  // box IN-ENGINE). A door-only 3..19 sweep never arms the coin, so C14
  // falls to the passive F20 arm and the box never arrives.
  // The played opening consumed NO console seq (1bfaa24): the first real
  // verb is the console's first publish (seq 1).
  let st = null;
  let seq = 0;
  seq += 1; st = await doorHit(page, ctx, 1, seq, trace);
  seq += 1; st = await doorHit(page, ctx, 2, seq, trace);
  assert.ok(bank(st).inventory.includes(1), 'small key acquired');
  seq += 1; st = await useHit(page, ctx, 0, seq, trace);
  seq += 1; st = await dispatchHit(page, ctx, 2, 13, seq, trace);
  seq += 1; st = await doorHit(page, ctx, 14, seq, trace);
  assert.ok(bank(st).inventory.includes(1) && bank(st).inventory.includes(2),
    'small key + box both in inventory before the merge');

  // ITEM MERGE: the box+small-key pair combines to the copper key (route
  // applies the content recipe; the merged type arms the item cursor @0x30280).
  const slots = bank(st).inventory;
  await typeNumber(page, '#rop2-mix-a', slots.indexOf(1));
  await typeNumber(page, '#rop2-mix-b', slots.indexOf(2));
  await page.click('#rop2-mix-go');
  seq += 1; st = await waitStep(page, seq, 'item merge');
  const merged = bank(st);
  assert.ok(merged.inventory.includes(3), 'copper key (item 3) merged in');
  assert.equal(merged.cursorType, 1, 'the merge arms the item cursor (cursorType is the enum 1, never the item type)');
  assert.equal(merged.useData[0], 3, 'the armed item TYPE is useData[0] (Cursor_setItemCursor @0x30280)');
  assert.ok(String(st.effects).includes('combine'), 'combine effect published');
  trace.push({ step: 'merge-copper-key', seq, map: merged.mapId });
  ctx.record({ navStep: 'merge-copper-key', seq, mapId: merged.mapId, cursorType: merged.cursorType });

  // TRANSITION 1 (door): event 4 pass A turns the key (latches event bit 3),
  // pass B runs the op46[1] store -> the VM enters scene 1 IN-ENGINE.
  seq += 1; await doorHit(page, ctx, 4, seq, trace); // F6 unlock beat
  const beforeT1 = await readState(page);
  seq += 1; st = await doorHit(page, ctx, 4, seq, trace); // F7 op46[1]
  assert.equal(bank(beforeT1).mapId, 0, 'still scene 0 before the walk');
  assert.equal(bank(st).mapId, 1, 'door op46 walked INTO scene 1');
  assert.ok(String(st.effects).includes('transition'), 'in-engine transition effect on the door hop');
  mapsSeen.push(1);
  await checkpointShot(ctx, 'rop2-nav-scene1');

  // TRANSITION 2 (edge): scene-1 entry C0 ran cond 13 [slot 1, event 1],
  // which writes the DOWN band (dir code 1 -> edgeMap[1]); moveEdge(DOWN=2)
  // dispatches event 1 -> F2 op46[0] -> back to scene 0. (The old UP=1 was
  // the off-by-one the model test pins: edgeMap[0] stays -1, so UP is gated.)
  await typeNumber(page, '#rop2-edge-dir', 2);
  await page.click('#rop2-edge-go');
  seq += 1; st = await waitStep(page, seq, 'edge walk UP');
  assert.equal(bank(st).mapId, 0, 'edge walk returned to scene 0');
  assert.ok(String(st.effects).includes('transition'), 'in-engine transition effect on the edge hop');
  mapsSeen.push(0);
  trace.push({ step: 'edge-DOWN-to-0', seq, map: bank(st).mapId });
  ctx.record({ navStep: 'edge-DOWN', seq, mapId: bank(st).mapId, effects: st.effects });

  // TRANSITION 3 (door): bit 3 persists across maps, so door 4 opens again
  // and walks back into scene 1 — the final, later room.
  seq += 1; st = await doorHit(page, ctx, 4, seq, trace);
  assert.equal(bank(st).mapId, 1, 'reached scene 1 again via a real door transition');
  assert.ok(String(st.effects).includes('transition'), 'in-engine transition effect on the final hop');
  mapsSeen.push(1);
  await checkpointShot(ctx, 'rop2-nav-final-scene1');

  // Final-scene render proof: the route re-anchored to the VM map (scene 1 /
  // room 1) and repainted its real sprites; canvas is not blank.
  const fin = bank(st);
  assert.equal(fin.room, 1, 'room core re-keyed to the destination');
  const lit = await canvasLitPixels(page);
  assert.ok(lit.ok === true && lit.lit > 200, `destination canvas painted (lit ${lit.lit})`);
  assert.ok(Number(st.sprites) >= 1, `destination room painted with real sprites (${st.sprites})`);

  const transitions = mapsSeen.length - 1;
  assert.ok(transitions >= 2, `expected >=2 real transitions, got ${transitions}`);
  return {
    coverage: { maps: [...new Set(mapsSeen)], endings: [], features: ['rop2', 'game2', 'navigation', 'door-transition', 'edge-transition', 'g1'] },
    mapsSeen: [...new Set(mapsSeen)],
    transitions,
    navEvidence: [{
      newgame: { action: 'fresh game-2 boot, real 새 게임 click, then a door/merge/edge walk (routeDoor/routeMix/routeEdge console verbs only)', trace },
      finalScene: { mapId: fin.mapId, room: fin.room, spritesDrawn: Number(st.sprites), litPixels: lit.lit },
    }],
  };
}
