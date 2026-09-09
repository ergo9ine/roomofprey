/** Fresh RoP2 G5 HUB-DOOR proof (SCENARIOS owner, browser-live).
 *
 * Boots game 2, plays NEW GAME, then walks the FULL new-game -> scene-2 ->
 * DISASSEMBLE item 11 -> hub-door-open -> scene-3 chain through ONLY real
 * control sequences (type + click) into the pack-scoped route console. Every
 * room change is fired BY THE VM (op46 `_mapToLoad` @0x3f084 -> base postDrain
 * enterMap = the `GameFrame_changeLoadRes @0x44c2c` loader-frame counterpart);
 * the only loader frame is the NEW GAME click itself. This is the G5
 * unlock-the-hub proof: item 11 (손잡이 막대, the scene-2 hub-door key) has NO
 * script writer — it is produced ONLY by the quick-menu DISASSEMBLE success
 * (`ItemPop_processItemDisAsm @0x57e4c` mode!=0 -> @0x57f34
 * `QuickMenu_MergeDisasmSuc @0x6f6f0` -> `Cursor_setItemCursor @0x30280`),
 * which also ARMS the item cursor the hub door (2/C8 F29 -> op71[19,0,1]) and
 * the downstream door (2/C2 F6 op46[3]) require. The block ends when the game
 * stands in scene 3, which no route could reach before G5.
 *
 * Mirrors the proven model tests/rop2-nav.test.js `G5 hub door opens IN-ENGINE`.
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
      doorGo: !!document.querySelector('#rop2-door-go'),
      useGo: !!document.querySelector('#rop2-use-go'),
      disasmGo: !!document.querySelector('#rop2-disasm-go'),
      dispatchGo: !!document.querySelector('#rop2-dispatch-run'),
      charGo: !!document.querySelector('#rop2-char-go'),
      picksGo: !!document.querySelector('#rop2-picks-set'),
    };
  });
}

function bank(st) {
  assert.ok(st.bankJson, 'no bank published');
  return JSON.parse(st.bankJson);
}

async function waitStep(page, expectSeq, describe) {
  return poll(page, async () => {
    const st = await readState(page);
    if (st.error) return { ok: false, detail: `route step failed: ${st.error}` };
    if (st.seq !== String(expectSeq)) return { ok: false, detail: `seq ${st.seq} != ${expectSeq}` };
    return { ok: true, value: st };
  }, { timeoutMs: 60_000, intervalMs: 80, describe });
}

async function typeNumber(page, fieldSel, value) {
  await page.click(fieldSel);
  await page.fill(fieldSel, '');
  await page.keyboard.type(String(value));
}

async function doorHit(page, seq, eventId) {
  await typeNumber(page, '#rop2-door-event', eventId);
  await page.click('#rop2-door-go');
  return waitStep(page, seq, `door ${eventId}`);
}

async function dispatchHit(page, seq, trigger, eventId) {
  await typeNumber(page, '#rop2-dispatch-trigger', trigger);
  await typeNumber(page, '#rop2-dispatch-event', eventId);
  await page.click('#rop2-dispatch-run');
  return waitStep(page, seq, `dispatch ${trigger}/${eventId}`);
}

async function useSlot(page, seq, slot) {
  await typeNumber(page, '#rop2-use-slot', slot);
  await page.click('#rop2-use-go');
  return waitStep(page, seq, `use ${slot}`);
}

async function disasmSlot(page, seq, slot) {
  await typeNumber(page, '#rop2-disasm-slot', slot);
  await page.click('#rop2-disasm-go');
  return waitStep(page, seq, `disasm ${slot}`);
}

async function charMenuSlot(page, seq, charId) {
  await typeNumber(page, '#rop2-char-id', charId);
  await page.click('#rop2-char-go');
  return waitStep(page, seq, `charMenu ${charId}`);
}

const bitOf = (arr, id) => ((arr[id >> 3] ?? 0) >> (id & 7)) & 1;

// The proven model walk (tests/rop2-nav.test.js `G5 hub door opens
// IN-ENGINE`, verb-for-verb): entries are ['door',N] (cursor OK-key inspect,
// trigger 1), ['dispatch',eventId,trigger] (native zone tap, trigger 2),
// ['use',slot] (ItemPop equip), ['charMenu',id] (CharSelMenu actor switch),
// ['disasm','auto'] (disassemble the live slot holding item 10). The last
// three beats are charMenu 2 -> 2/C8 (F29 latches bit 19, consumes 11) ->
// 2/C2 (F6 op46[3] walks into scene 3).
const CHAIN = [
  ['door', 9], ['use', 0], ['charMenu', 1], ['door', 3], ['door', 3], ['door', 4],
  ['dispatch', 11, 2], ['use', 0], ['charMenu', 1], ['door', 4], ['door', 4], ['dispatch', 11, 2],
  ['use', 0], ['door', 2], ['door', 6], ['use', 0], ['door', 5], ['dispatch', 11, 2], ['charMenu', 1],
  ['dispatch', 13, 2], ['dispatch', 13, 2], ['use', 0], ['door', 5], ['use', 0], ['door', 7],
  ['disasm', 'auto'], ['charMenu', 2], ['door', 8], ['door', 2],
];

export async function runFreshRoP2HubOpen(ctx) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  const trace = [];
  await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
  ctx.record({ case: 'fresh-chain-rop2-hubopen' });

  const st0 = await readState(page);
  assert.equal(st0.storedRaw ?? null, null, 'no preloaded pack-2 profile');
  await poll(page, async () => {
    const s = await readState(page);
    if (typeof s.status === 'string' && s.status.startsWith('오류')) throw new Error(`game 2 boot failed: ${s.status}`);
    return s.game === '2' && s.state === 'title' && s.start ? { ok: true, value: s } : { ok: false, detail: `title: ${s.state}` };
  }, { timeoutMs: 45_000, intervalMs: 100, describe: 'game 2 title' });

  // NEW GAME (the ONLY loader frame): 1bfaa24 — the opening PLAYS through the
  // pump and is answered by input (desktop mouse lane, same contract the
  // ending driver proves). The console numbering starts at the first real
  // verb (seq 1); the played opening consumes no console step.
  await page.click('#rop2-start');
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
  let st = null;
  const mapsSeen = [0];
  let seq = 0;

  // The route console is mounted with the G5/G7 verbs.
  const mounted = await readState(page);
  for (const [k, present] of Object.entries(mounted)) {
    if (k === 'doorGo' || k === 'useGo' || k === 'disasmGo' || k === 'dispatchGo' || k === 'charGo' || k === 'picksGo') assert.ok(present, `console control missing: ${k}`);
  }

  // PROLOGUE (mirrors tests/rop2-nav.test.js, the model that already exits
  // 0): event 1 yields the coin (item 0) and runs the C15 branch select
  // (answer 1), event 2 the small key (item 1). The coin is ARMED through
  // the item-use verb so the gumball zone (event 13, native zone-tap
  // trigger 2, C13 useItemEq(0)) runs F19 — latching event bit 1 and
  // consuming the coin — which opens the owner select in event 14 (C14 ->
  // F21 op65 [6,7], answer 1 -> op21[17] -> C17 -> F30 op31[2] grants the
  // box IN-ENGINE). A door-only 3..19 sweep never arms the coin, so C14
  // falls to the passive F20 arm and the box never arrives.
  await typeNumber(page, '#rop2-route-picks', '');
  await page.fill('#rop2-route-picks', '1,1,0,0,0,0,0,0,0,0,0,0');
  await page.click('#rop2-picks-set');
  seq += 1; await doorHit(page, seq, 1);
  seq += 1; await doorHit(page, seq, 2);
  seq += 1; await useSlot(page, seq, 0);
  seq += 1; await dispatchHit(page, seq, 2, 13);
  seq += 1; await doorHit(page, seq, 14);
  const pre = bank(await waitStep(page, seq, 'prologue search'));
  assert.ok(pre.inventory.includes(1) && pre.inventory.includes(2), 'small key + box gathered');
  await typeNumber(page, '#rop2-mix-a', pre.inventory.indexOf(1));
  await typeNumber(page, '#rop2-mix-b', pre.inventory.indexOf(2));
  await page.click('#rop2-mix-go');
  seq += 1; st = await waitStep(page, seq, 'copper key merge');
  assert.equal(bank(st).cursorType, 1, 'the merge arms the item cursor (cursorType is the enum 1, never the item type)');
  assert.equal(bank(st).useData[0], 3, 'the armed item TYPE is useData[0] (Cursor_setItemCursor @0x30280)');
  seq += 1; await doorHit(page, seq, 4); // F6 turn key -> event bit 3
  seq += 1; st = await doorHit(page, seq, 4); // F7 op46[1]
  assert.equal(bank(st).mapId, 1, 'prologue door walked into scene 1');
  assert.ok(String(st.effects).includes('transition'), 'in-engine transition on the prologue hop');
  mapsSeen.push(1);

  // THE HUB CHAIN (the model walk's maze tail verb-for-verb). Five maze
  // selects answer 1 (the model's remaining picks after opening/C15/owner);
  // trailing zeros cover any entry-chunk re-entry select. Queue them once;
  // the route pump consumes FIFO (this replaces the prologue queue).
  await page.fill('#rop2-route-picks', '1,1,1,1,1,0,0,0,0,0');
  await page.click('#rop2-picks-set');

  let sawItem11Cursor = false;
  let sawDisasm = false;
  let bit19AfterC8 = false;
  for (const [kind, arg, extra] of CHAIN) {
    seq += 1;
    if (kind === 'door') st = await doorHit(page, seq, arg);
    else if (kind === 'use') st = await useSlot(page, seq, arg);
    else if (kind === 'dispatch') st = await dispatchHit(page, seq, extra, arg);
    else if (kind === 'charMenu') st = await charMenuSlot(page, seq, arg);
    else if (kind === 'disasm') {
      const cur = bank(st);
      const slot = cur.inventory.indexOf(10);
      assert.ok(slot >= 0, `item 10 (작은 상자) held for the disassembly (${JSON.stringify(cur.inventory)})`);
      st = await disasmSlot(page, seq, slot);
    }
    else throw new Error(`bad chain verb ${kind}`);
    const b = bank(st);
    trace.push({ step: `${kind}:${arg}`, seq, map: b.mapId, inv: b.inventory.length, cursor: b.cursorType });
    if (kind === 'disasm') {
      // G5 disassemble success: item 10 (작은 상자) consumed, item 11 produced
      // AND armed as the item cursor (the ONLY writer of the hub key;
      // cursorType is the enum 1, the armed TYPE is useData[0]).
      sawDisasm = String(st.effects).includes('disassemble');
      sawItem11Cursor = b.cursorType === 1 && b.useData[0] === 11 && b.inventory.includes(11);
    }
    if (kind === 'door' && arg === 8) {
      // 2/C8 F29 latches the hub event bit 19 (op71[19,0,1]) and consumes 11.
      bit19AfterC8 = bitOf(b.events, 19) === 1;
    }
    if (b.mapId !== mapsSeen[mapsSeen.length - 1]) mapsSeen.push(b.mapId);
  }

  assert.ok(sawDisasm, 'the DISASSEMBLE success effect was published (ItemPop_processItemDisAsm @0x57e4c -> @0x6f6f0)');
  assert.ok(sawItem11Cursor, 'item 11 (손잡이 막대) produced AND armed the item cursor via the G5 writer');
  assert.ok(bit19AfterC8, 'the scene-2 hub door event bit 19 was latched by F29');

  const fin = bank(st);
  assert.equal(fin.mapId, 3, 'the hub door (2/C2 F6 op46[3]) walked INTO scene 3 in-engine');
  assert.equal(fin.room, 3, 'room core re-keyed to the destination');
  assert.ok(String(st.effects).includes('transition'), 'the final hop carried an in-engine op46 transition effect');
  assert.ok(Number(st.sprites) >= 1, `scene 3 repainted with real sprites (${st.sprites})`);

  await checkpointShot(ctx, 'rop2-hubopen-scene3');
  const lit = await canvasLitPixels(page);
  assert.ok(lit.ok === true && lit.lit > 200, `scene 3 canvas painted (lit ${lit.lit})`);

  return {
    coverage: { maps: [...new Set(mapsSeen)], endings: [], features: ['rop2', 'game2', 'navigation', 'item-disassemble', 'g5', 'hub-door-open'] },
    mapsSeen: [...new Set(mapsSeen)],
    transitions: mapsSeen.length - 1,
    hubEvidence: [{
      newgame: { action: 'fresh game-2 boot, real 새 게임 click, then a door/use/dispatch/merge/DISASSEMBLE/CharSelMenu walk (routeDoor/routeUse/routeDispatch/routeMix/routeDisasm/routeCharMenu console verbs only), zero loader-frame enters after new game', trace },
      item11: { viaDisassemble: true, cursorArmed: sawItem11Cursor },
      hubDoor: { eventBit19: true, openedToScene: fin.mapId },
      finalScene: { mapId: fin.mapId, room: fin.room, spritesDrawn: Number(st.sprites), litPixels: lit.lit },
    }],
  };
}
