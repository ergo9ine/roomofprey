/** S09-38 — the SMS consent counter gates re-entry after three failures.
 *
 *  Native:
 *  - NetMenu_KeyPressed state-23 OK @0x6ce3c-0x6ce54 branches to
 *    @0x6d118-0x6d128 which increments _iDidAgreeSmsCnt (strb), then runs
 *    OptMenu_saveFile @0x46690 and MenuFrame_OnMsgOpen(1).
 *  - OptMenu_saveFile @0x466ec stores that byte at offset 11 of the 12-byte
 *    "sob" record; OptMenu_ReadFile @0x4693c-0x46948 restores it.
 *  - NetMenu_select @0x6cad4-0x6cae4 compares the SIGNED counter with 2
 *    after acknowledging the no-save state 6: <= 2 opens the consent
 *    question (state 20), 3+ returns to the root instead.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createRoP2NetManage, netManageKey, netManageFrame } from '../src/ui/rop2/netmanage.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { decodeOptionSave } from '../src/game/rop2/saves.js';
import { createRoP2SavesAdapter } from '../src/ui/rop2/host/saves.js';

function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

/** One normal no-save visit: state 4 -> 6 -> consent 20 -> failure 23 -> OK. */
function visit(smsCount) {
  let machine = createRoP2NetManage({ hasRunSave: false, smsCount });
  let r = netManageKey(machine, 'OK'); // state 4 -> 6
  assert.equal(r.state.netState, 6);
  machine = r.state;
  r = netManageKey(machine, 'OK'); // state 6 gate
  if (r.effect === 'exit-root') return { openedConsent: false, count: r.state.smsAgreeCount };
  assert.equal(r.state.netState, 20);
  machine = r.state;
  r = netManageKey(machine, 'OK'); // consent Yes -> SMS request state 24
  assert.equal(r.state.netState, 24);
  machine = netManageFrame(r.state, 60001).state; // timeout -> failure notice 23
  assert.equal(machine.netState, 23);
  r = netManageKey(machine, 'OK'); // acknowledge failure: increment + root
  assert.equal(r.effect, 'exit-root');
  return { openedConsent: true, count: r.state.smsAgreeCount };
}

test('first three no-save visits ask consent; the fourth returns to the root (@0x6cad4)', () => {
  let count = 0;
  const opened = [];
  for (let i = 0; i < 4; i += 1) {
    const v = visit(count);
    opened.push(v.openedConsent);
    count = v.count;
  }
  assert.deepEqual(opened, [true, true, true, false]);
  assert.equal(count, 3); // three acknowledgements increment once each
});

test('the counter rides the sob byte 11 through save/load and the VM profile', () => {
  const vm = new RoP2GameSession({ maps: [], sprites: [], gamePack: ROP2_PACK, clearCount: 0 });
  assert.equal(vm.getRoP2SmsAgreeCount(), 0);
  vm.setRoP2SmsAgreeCount(3);
  const exported = vm.exportProfile();
  assert.equal(exported.smsAgreeCount, 3);

  const storage = fakeStorage();
  const published = {};
  const saves = createRoP2SavesAdapter({ storage, publish: (k, v) => { published[k] = String(v); } });
  assert.equal(saves.saveProfile(exported), true, published.rop2SaveError);
  const env = JSON.parse(storage.map.get('roomofprey2.save.sob'));
  const bytes = Uint8Array.from(env.sob.match(/../g), (h) => Number.parseInt(h, 16));
  assert.equal(decodeOptionSave(bytes).smsAgreeCount, 3); // OptMenu_saveFile 0x466ec

  const loaded = saves.loadProfile();
  assert.equal(loaded.smsAgreeCount, 3); // OptMenu_ReadFile 0x4693c

  const next = new RoP2GameSession({ maps: [], sprites: [], gamePack: ROP2_PACK, clearCount: 0 });
  next.importRoP2Profile(loaded);
  assert.equal(next.getRoP2SmsAgreeCount(), 3);
  assert.equal(next.exportProfile().smsAgreeCount, 3);
  assert.throws(() => next.setRoP2SmsAgreeCount(256), /u8/);
});
