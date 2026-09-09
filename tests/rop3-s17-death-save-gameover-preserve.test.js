import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

import { createRoP3HostAdapters } from '../src/ui/rop3/index.js';

// Native QuickSave_KeyPressed @0x53020:
//   0x530a0-0x530ac: step 1 completed -> `mov r2,#4; strb r2,[em,#0x503]`
//   0x530b0: bl EventMgr_OnMsgEvent @0x41f54
// The write only moves em+0x503 to 4. EventMgr_Render @0x4c040 then dispatches
// the ALREADY ACTIVE gameover run to EventMgr_drawGameOver @0x442a8, whose
// state-4 tail calls EventMgr_freeGameOver @0x43548: 0x43568 stores 0xFF and
// EventMgr_tickMovie @0x4a04c-0x4a05c resumes the parked script tail. The
// acknowledgement therefore dismisses the live death; it never replaces its
// ending id or skips gameoverResolve.

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const hook = (() => {
  let text = null;
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'VariableDeclarator' && node.id?.name === 'rop3Session') {
      const prop = node.init?.properties?.find((p) => p.key?.name === 'onMsgEvent');
      if (prop) text = source.slice(...prop.range);
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  })(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  assert.ok(text, 'missing production rop3Session.onMsgEvent hook');
  return text;
})();

function harness() {
  const events = [];
  const session = {
    wait: 'gameover',
    gameoverId: () => 5,
    gameoverWait: () => ({ release: () => events.push('release') }),
    gameoverFlushEndings: () => events.push('flush'),
    gameoverResolve: () => { events.push('resolve'); session.wait = 'dialogue'; return {}; },
    gameoverCollectionSave: () => true,
  };
  const adapters = createRoP3HostAdapters({ session, content: () => ({ textBanks: { 't/T_SYS': { entries: [] } } }) }, { only: ['gameover'] });
  const rop3Host = { gameover: adapters.gameover };
  // The exact production hook source, wired to the real gameover adapter.
  session.onMsgEvent = vm.runInContext(`({${hook}}).onMsgEvent`, vm.createContext({ rop3Host }));
  return { session, gameover: adapters.gameover, events };
}

function reachDoneNotice(adapter) {
  assert.equal(adapter.mount({ endingId: 5 }), true);
  for (let f = 0; f < 81; f += 1) adapter.tick(50); // QuickSave_OnMsgOpen(1) on the state-3 entry frame
  assert.equal(adapter.status().saveDone, false, 'collection modal is open but not written');
  for (let f = 0; f < 3; f += 1) adapter.tick(50); // SysMenu_ProcessSave 3 -> 2 -> 1
  assert.equal(adapter.status().saveDone, true, 'collection write reached step 1');
}

test('S17-03: acknowledging a death collection save dismisses the live run and resolves it', () => {
  const { session, gameover, events } = harness();
  reachDoneNotice(gameover);

  assert.equal(gameover.status().endingId, 5, 'death run carries its ending id');
  assert.equal(gameover.status().state, 3, 'death run is parked in SAVE_WAIT');

  assert.equal(gameover.handleKey('OK'), 'accepted', 'step-1 ack writes em+0x503 = 4 on the live run');
  assert.equal(gameover.status().endingId, 5, 'the live death run keeps its ending id');
  assert.equal(gameover.status().state, 4, 'the live run advances to state 4 (FREE)');
  assert.equal(gameover.status().freed, false, 'the state-4 black frame is still drawn under the wait');

  gameover.tick(50);
  assert.equal(gameover.status().freed, false, 'EventMgr_drawGameOver @0x442a8 draws state 4 before freeGameOver');
  gameover.tick(50);
  assert.equal(gameover.status().freed, true, 'freeGameOver @0x43548 tears the run down');
  assert.deepEqual(events, ['release', 'flush', 'resolve'], 'the live wait is released and gameoverResolve still runs');
  assert.equal(session.wait, 'dialogue', 'the VM resumed the authored tail');
});
