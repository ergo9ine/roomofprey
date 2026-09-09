import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { describeNativeMenuDraw, validateNativeMenuAssets } from '../src/render/native-menu.js';
import { inventoryHost } from './helpers/s11-inventory-host.js';
import { fnSource } from './helpers/host-input-source.js';

// ItemPopupList_select 0x4b79c clears the tuple; branch0 0x4b7f4..0x4b804
// sets [item,slot,0] and calls setUseItemMode 0x4b750. That callback arms
// cursor1 at 0x4b768 and installs GameFrame at 0x4b76c, without Render.
test('S11-V01: original ARM commits cutter Use inside the confirming key callback', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s11-native-input.py'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  assert.equal(native.cutterUse[0].state, 1);
  assert.deepEqual(native.cutterUse[1].useData, [13, 0, 0]);
  assert.equal(native.cutterUse[1].cursorType, 1);
  assert.equal(native.cutterUse[1].room, true);
});

function pendingComposition(h) {
  const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
  const images = new Map(manifest.images.map(image => [image.id, image]));
  const records = new Map(manifest.records.map(record => [record.name, record]));
  let release;
  const imageReady = new Promise(resolve => { release = resolve; });
  const loads = [];
  Object.assign(h.c, {
    MENU_IMAGE_LOAD_CONCURRENCY: 8, describeNativeMenuDraw, validateNativeMenuAssets,
    childItems: group => records.get(group).imageIds.map(id => ({ url: images.get(id).src, format: images.get(id).format })),
    sprites: { get: () => ({}) }, directionParts: () => Array(81).fill({}),
    menuRecipients: () => [], notifyPreflightFailure: message => h.notices.push(message),
    lastPreflightFailure: null,
  });
  h.c.renderer.loadImage = async (url, format) => {
    loads.push({ url, format });
    await imageReady;
    return { width: 240, height: 400 }; // successful decode boundary
  };
  vm.runInContext(['resolveNativeMenuAssets', 'loadMenuImagesBounded',
    'preflightMenuComposition', 'overviewMenuOwnsPoint', 'overviewPointPaintTab']
    .map(name => fnSource(name)).join('\n'), h.c);
  assert.equal(h.c.paintOwner.begin(7), true);
  const preparation = h.c.preflightMenuComposition(7, h.menu.snapshot());
  assert.ok(loads.length > 0, 'actual production image awaits are pending');
  return { loads, release, preparation };
}

test('S11-V01: confirm then Down during successful image preflight cannot discard Use', async () => {
  const h = inventoryHost({ item: 13 });
  const pending = pendingComposition(h);
  try {
    h.send('5'); h.send('5'); h.send('ArrowDown');
    assert.equal(h.menu.isOpen(), false);
    assert.deepEqual([...h.session.game.useData], [13, 0, 0]);
    assert.equal(h.session.snapshot().cursor.type, 1);
    assert.equal(h.c.pendingActions.length, 0);
    assert.equal(h.roomKeys.length, 1, 'the following Down belongs to GameFrame');
    assert.equal(h.effects.filter(e => e.effect === 'use').length, 1);
  } finally {
    pending.release();
    const result = await pending.preparation;
    h.c.paintOwner.finish(7);
    if (!h.menu.isOpen()) assert.equal(result.status, 'stale', 'departed menu preflight paints nothing');
  }
  assert.equal(h.notices.some(text => text.includes('부족')), false, 'no failed-asset path was needed');
});

test('S11-V01: confirm applies before paint finishes even without a following key', () => {
  const h = inventoryHost({ item: 13 });
  h.send('5'); h.c.paintOwner.begin(7); h.send('5');
  assert.deepEqual([...h.session.game.useData], [13, 0, 0]);
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.c.paintOwner.busy(), true);
  assert.equal(h.c.pendingActions.length, 0);
  h.c.paintOwner.finish(7);
});

test('S11-V01: immediate menu effects retain visibility, lifecycle and modal guards', () => {
  for (const state of [
    { pack1InputLive: () => false }, { paused: true }, { halt: true }, { screen: 'title' },
    { nativeTitleReturnOwnsInput: () => true }, { quickSaveOwnsInput: () => true },
    { terminalOwnsCanvas: () => true }, { minimapController: { isOpen: () => true } },
  ]) {
    const h = inventoryHost(); Object.assign(h.c, state); h.c.paintOwner.begin(7);
    let effects = 0;
    h.c.runItemMenuEffectAction('use-select', () => effects++, null);
    assert.equal(effects, 0);
    h.c.paintOwner.finish(7);
  }
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = inventoryHost({ pack }); h.c.paintOwner.begin(7);
    let effects = 0;
    h.c.runItemMenuEffectAction('use-select', () => effects++, null);
    assert.equal(effects, 0);
    assert.equal(h.c.pendingActions.length, 1, `pack${pack} retains its queue`);
    h.c.paintOwner.finish(7);
  }
});
