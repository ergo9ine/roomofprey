/** GAME-PACK 2 (RoP2) G5 route lock — model evidence, exit 0.
 *
 * Runs every frozen VERIFIED-MODEL route in `tests/fixtures/rop2-routes` (the
 * tracked route chain — FAILS, never skips, when the fixtures are missing)
 * through
 * the self-checking replayer (`_replay.mjs`: fresh RoP2GameSession, legal
 * facades only, full per-step bank oracles + terminal + 4-byte profile bit).
 * The G5 headline assertions: endings 16 and 19 — dead-blocked while the
 * merged item-cursor writer (QuickMenu_MergeDisasmSuc @0x6f6f0 ->
 * Cursor_setItemCursor @0x30280) was unmodeled — replay exit 0 to their exact
 * death sites (93/F29@66 op15[16], 90/F53@118 op15[19]), their merge chains
 * (`r20+r29 -> reader 135`; `battery 102+106 -> r16 -> 101`) driving the
 * cursor gates. The five TIME-GAMEOVER routes (3/4/6/22/27) end in the
 * first-class {waitTimer:'expire'} clock step — the VM's OWN chapter timer
 * runs to zero under accelerated ticking and the replayer asserts the native
 * consequence (event bit 44 + TimerOff + the trigger-255 dispatch of the
 * expiry chunk), never a faked door. RoP1 is untouched.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ROUTES_DIR = path.join(ROOT, 'tests', 'fixtures', 'rop2-routes');
// Tracked fixtures: this lock FAILS (never skips) when they are missing.
assert.ok(fs.existsSync(path.join(ROUTES_DIR, 'freeze.mjs')), 'tracked route chain missing under tests/fixtures/rop2-routes');
const HAS_ROUTES = true;

const routeIds = HAS_ROUTES
  ? fs.readdirSync(ROUTES_DIR)
    .map((name) => /^ending-(\d+)\.json$/.exec(name))
    .filter(Boolean)
    .map((m) => Number(m[1]))
    .sort((a, b) => a - b)
  : [];

test('G5: the merged-cursor endings 16 + 19 are frozen VERIFIED-MODEL routes', { skip: !HAS_ROUTES }, async () => {
  assert.ok(routeIds.includes(16), 'ending-16.json exists (DI_3 reader merge -> 93/F29@66)');
  assert.ok(routeIds.includes(19), 'ending-19.json exists (DI_3 r16 battery merge 102+106 -> 101 -> 90/F53@118)');
  const d16 = JSON.parse(fs.readFileSync(path.join(ROUTES_DIR, 'ending-16.json'), 'utf8'));
  assert.equal(d16.status, 'VERIFIED-MODEL');
  assert.equal(d16.site.scene, 93);
  assert.equal(d16.site.funcChunk, 29);
  assert.equal(d16.site.byteOffset, 66);
  assert.equal(d16.terminal.gameoverId, 16);
  const d19 = JSON.parse(fs.readFileSync(path.join(ROUTES_DIR, 'ending-19.json'), 'utf8'));
  assert.equal(d19.site.funcChunk, 53);
  assert.equal(d19.site.byteOffset, 118);
  assert.equal(d19.terminal.gameoverId, 19);
  // G5 verbs really in the frozen step streams:
  assert.ok(d16.steps.some((s) => s.action.mix !== undefined), 'ending 16 mixes readers (combineSlots)');
  assert.ok(d19.steps.some((s) => s.action.mix !== undefined), 'ending 19 mixes the battery set (r16)');
});

test('G5: every frozen RoP2 route replays exit 0 (VERIFIED-MODEL) on the live engine', { skip: !HAS_ROUTES }, async () => {
  const { replayEnding } = await import(pathToFileURL(path.join(ROUTES_DIR, '_replay.mjs')).href);
  const results = [];
  for (const id of routeIds) {
    const summary = await replayEnding(id, { quiet: true });
    assert.equal(summary.status, 'VERIFIED-MODEL', `ending ${id} replay status`);
    results.push(id);
  }
  assert.deepEqual(results.sort((a, b) => a - b), [...Array(30).keys()], 'all 30 frozen routes replayed exit 0');
});

test('G5: the five TIME-GAMEOVER routes end in the honest clock-expiry step (no door:13 anywhere)', { skip: !HAS_ROUTES }, () => {
  for (const id of [3, 4, 6, 22, 27]) {
    const doc = JSON.parse(fs.readFileSync(path.join(ROUTES_DIR, `ending-${id}.json`), 'utf8'));
    assert.ok(!doc.steps.some((s) => s.action.door === 13), `ending ${id}: no {door:13} facade step (the plan validator bans it in every scene)`);
    const last = doc.steps.at(-1);
    assert.equal(last.action.waitTimer, 'expire', `ending ${id}: the tail ends with the VM's own chapter clock reaching zero`);
    assert.deepEqual(last.expiry, { chunk: 13, trigger: 255, eventBit: 44 }, `ending ${id}: native expiry proof frozen`);
    assert.equal((last.bank.events[5] >>> 4) & 1, 1, `ending ${id}: event bit 44 (the native expiry write) in the final bank`);
  }
});

test('G5: the hub-open chain artifact replays in-engine (item 11 via disassemble)', { skip: !HAS_ROUTES }, async (t) => {
  const doc = JSON.parse(fs.readFileSync(path.join(ROUTES_DIR, 'hub-open.json'), 'utf8'));
  // Static shape: exactly one DISASSEMBLE of DI_4 row 0 (item 10 -> item 11).
  const disasms = doc.chain.filter((a) => a.disasm !== undefined);
  assert.equal(disasms.length, 1, 'exactly one DISASSEMBLE (DI_4 row 0: item 10 -> item 11)');
  assert.deepEqual(disasms[0].disasm.row, { id: 0, parentItem: 10, outputs: [11], itemDisAsm: 0 });
  assert.equal(disasms[0].disasm.slot, 0, 'item 10 is the sole inventory entry at DISASSEMBLE time, so slot 0 is the only legal slot');
  assert.equal(doc.chain.at(-1).door, 2, 'hub door (2/C2 F6 op46[3]) is the final in-engine hop');
  // The corrected chain crosses the maze by CharSelMenu actor beats (cond 6 =
  // _useData+3 actor), so the artifact must carry the charMenu verb too.
  assert.ok(doc.chain.some((a) => a.charMenu !== undefined), 'chain switches the item-use actor via CharSelMenu');
  // Behavioural lock: replay the frozen chain on a fresh session through legal
  // facades only, checking the artifact's own assert block against the live
  // engine. A future move of item 10 to another inventory slot must update the
  // chain's slot here — disassembleSlot throws unless slots[slot] === parentItem.
  const lib = await import(pathToFileURL(path.join(ROUTES_DIR, 'lib.mjs')).href);
  let world;
  try { world = lib.loadWorld(); } catch { return t.skip('RoP2 corpus not staged'); }
  const s = lib.newSession(world);
  const picks = [...doc.picks];
  const drain = (limit = 9000) => {
    let n = 0;
    for (;;) {
      if (n++ > limit) throw new Error(`drain stall: wait=${s.wait} map=${s.mapId}`);
      if (s.error) throw new Error(`VM halt: ${s.error.message}`);
      if (s.wait === 'dialogue') { s.advanceDialogue(); continue; }
      if (s.wait === 'popup') { s.dismissPopup(); continue; }
      if (s.wait === 'select') {
        if (!picks.length) throw new Error('drain: unanswered select');
        s.respondSelect(picks.shift());
        continue;
      }
      if (s.wait === 'minigame') throw new Error('drain: minigame handoff');
      if (s.wait === 'gameover') return;
      if (s.wait === null && s.funcQueue.length === 0) return;
      s.tick();
    }
  };
  const bitEv = (id) => ((s.game.eventBytes[id >> 3] ?? 0) >> (id & 7)) & 1;
  s.loadMap(0); drain(); // NEW GAME loader frame — the only loadMap ever
  const fxBase = s.effects.length;
  let disasmSeen = null;
  doc.chain.forEach((a, i) => {
    if (a.door !== undefined) s.inspect(a.door);
    else if (a.dispatch !== undefined) s.dispatchEvent(a.trigger ?? 1, a.dispatch);
    else if (a.use !== undefined) s.selectUseSlot(a.use);
    else if (a.charMenu !== undefined) s.charMenuSelect(a.charMenu);
    else if (a.mix !== undefined) s.combineSlots(a.mix.slots[0], a.mix.slots[1], a.mix.recipe);
    else if (a.disasm !== undefined) {
      assert.equal(s.game.itemSlots[a.disasm.slot], a.disasm.row.parentItem, `step ${i}: the parent item sits in the recorded slot`);
      s.disassembleSlot(a.disasm.slot, a.disasm.row);
      disasmSeen = { inventory: [...s.game.itemSlots], cursorType: s.game.cursorType, useData0: s.game.useData[0] };
    } else throw new Error(`hub-open step ${i}: unknown verb ${JSON.stringify(a)}`);
    drain();
    if (a.door === 8) {
      assert.equal(bitEv(19), 1, 'hub door event bit 19 latched by F29 (op71[19,0,1])');
      assert.ok(!s.game.itemSlots.includes(11), 'item 11 consumed by the hub door');
    }
  });
  assert.ok(disasmSeen, 'the DISASSEMBLE step ran');
  assert.ok(disasmSeen.inventory.includes(11), 'DI_4 row 0 produced item 11');
  assert.equal(disasmSeen.cursorType, doc.assert.afterDisasm.cursorType, 'disasm arms the cursor TYPE (enum 1)');
  assert.equal(disasmSeen.cursorType, 1, 'disasm arms the cursor TYPE (enum 1), never the item type');
  assert.equal(disasmSeen.useData0, doc.assert.afterDisasm.useData0, 'the armed item TYPE is useData[0]');
  assert.equal(s.mapId, doc.assert.terminal.mapId, 'the hub door walked INTO scene 3 in-engine');
  assert.equal(s.rop2RoomId, doc.assert.terminal.room, 'room core re-keyed');
  const transitions = s.effects.slice(fxBase).filter((e) => e.type === 'transition');
  assert.ok(transitions.length >= 3, `multiple real op46 transitions on the walk (${transitions.length})`);
  assert.equal(transitions.at(-1).targetMapId, doc.assert.terminal.lastTransition, 'final hop lands scene 3 via op46');
});
