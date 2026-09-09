/** Pack-2 OWN options persistence across game-data management
 *  (Approved ROP2-B03).
 *
 *  Native rule: NetMenu_clearKey @0x6c8e4 (state 4 CLR) reopens
 *  OptMenu_OnMsgOpen(1,7), which always runs OptMenu_synch @0x45a38
 *  (0x46da8). OptMenu_synch copies the eight current bytes over
 *  _iOptBefSel (0x45a54-0x45a64), so the later OptMenu_ifChangeThenSave
 *  @0x46724 compares equal and skips saveFile — the APK loses the edit on
 *  restart. Owner-approved deviation ROP2-B03: the port keeps the original
 *  dirty snapshot, so the ordinary Options close persists the change.
 *
 *  The tests execute the real app.js host branches (extracted) and then the
 *  real ifChangeThenSave reducer the close path uses.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import {
  createRoP2Options, cycleOption, synchOptions, ifChangeThenSave,
} from '../src/game/rop2/options.js';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));

function functionSource(name) {
  let start = appSrc.indexOf(`async function ${name}(`);
  if (start < 0) start = appSrc.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `app.js contains ${name}`);
  const bodyStart = appSrc.indexOf('{', appSrc.indexOf(')', start));
  let depth = 0;
  for (let i = bodyStart; i < appSrc.length; i += 1) {
    if (appSrc[i] === '{') depth += 1;
    else if (appSrc[i] === '}') {
      depth -= 1;
      if (depth === 0) return appSrc.slice(start, i + 1);
    }
  }
  throw new Error(`unbalanced ${name}`);
}

test('ROP2-B03 title Options: the data-management CLR return keeps the dirty snapshot', () => {
  const dirty = cycleOption(synchOptions(createRoP2Options()), 0, 'right').state; // sound ON -> OFF
  assert.equal(ifChangeThenSave(dirty).changed, true, 'the edit is dirty before the detour');
  const overlay = { sel: 0, state: dirty, netmanage: { netState: 4, cursor: 1 } };
  const paints = [];
  const sandbox = {
    rop2OptOverlay: overlay,
    synchOptions,
    paintRoP2TitleOptions: () => { paints.push('paint'); },
    closeRoP2TitleOptions: () => { paints.push('close'); },
    Math,
    Number,
    JSON,
    String,
  };
  vm.runInNewContext(`${functionSource('applyRoP2TitleNetManage')}; this.apply = applyRoP2TitleNetManage;`, sandbox);

  assert.equal(sandbox.apply({ effect: 'options' }), 'options:netmanage-back');
  assert.equal(sandbox.rop2OptOverlay.netmanage, null, 'the net-manage leaf closed');
  assert.equal(sandbox.rop2OptOverlay.sel, 7, 'NetMenu_clearKey @0x6c8e0 -> OptMenu_OnMsgOpen(1,7) @0x46d60 selects row 7');
  assert.equal(paints.length, 0,
    'NetMenu_clearKey @0x6c880 -> OptMenu_OnMsgOpen(1,7) @0x46d60 defers painting to scheduled OptMenu_Render @0x49110');
  // Approved ROP2-B03: the before-bytes are NOT re-synchronised, so the
  // ordinary close (closeRoP2TitleOptions -> ifChangeThenSave) saves it.
  assert.equal(ifChangeThenSave(sandbox.rop2OptOverlay.state).changed, true,
    'closing Options after the data-management detour persists the edit');
  assert.equal(sandbox.rop2OptOverlay.state.values[0], 0, 'the native RAM value is kept');
});

test('ROP2-B03 in-game Options: the net-manage-options intent keeps the dirty snapshot', async () => {
  const menu = createRoP2NativeMenu({ getContent: () => content });
  menu.open(4); // Options leaf
  for (let i = 0; i < 7; i += 1) menu.key('down');
  assert.equal(menu.snapshot().sel, 7);
  menu.key('OK');
  assert.equal(menu.snapshot().netmanage.netState, 4);
  const clr = menu.key('CLR');
  assert.deepEqual(clr.intent, { type: 'netmanage-options' });

  const dirty = cycleOption(synchOptions(createRoP2Options()), 0, 'right').state;
  const holder = { state: dirty };
  const sandbox = {
    rop2MenuOpt: holder,
    synchOptions,
    Math,
    Number,
    JSON,
    String,
    Promise,
  };
  vm.runInNewContext(`${functionSource('executeRoP2MenuIntent')}; this.run = executeRoP2MenuIntent;`, sandbox);

  await sandbox.run(clr.intent);
  assert.equal(ifChangeThenSave(sandbox.rop2MenuOpt.state).changed, true,
    'the host return keeps the edit visible to the leaf-exit ifChangeThenSave');
  assert.equal(sandbox.rop2MenuOpt.state.values[0], 0);
});
