/** Pack-4 native-parity pins - the in-game Inventory frame (frame 3, UI scene 3: the 16-slot bag, paging, selection, the two-tap take rule,
 *  disassemble / merge / pass-to-character, the item-get notice, the close animation).  Scripted sessions of the SHIPPED Inventory under
 *  Unicorn (tools/rop-audit/rop4-inventory-cpu.py -> tests/fixtures/rop4-parity-inventory/inv-<scenario>.json) replayed frame by frame against
 *  src/ui/rop4/frames/inventory.js + src/game/rop4/itemobj4.js: the full draw list, platform / GameData requests, Inventory cells, UI component
 *  table and the Item / Cursor / GameData / EvtPopup cells of every native frame. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import { makeInvHost, replayInventory } from './helpers/rop4-inv-host.js';

const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-inventory');
const report = (bad) => bad.map((b) => ({ step: b.step, what: b.what, got: JSON.stringify(b.got).slice(0, 900), want: JSON.stringify(b.want).slice(0, 400) }));
const NAMES = fs.readdirSync(FIX).filter((f) => f.startsWith('inv-') && f.endsWith('.json')).map((f) => f.slice(4, -5)).sort();

test('the oracle scenarios are present', () => {
  assert.ok(NAMES.length >= 8, NAMES.join(','));
});

for (const name of NAMES) {
  test(`inventory_${name}`, () => {
    const doc = JSON.parse(fs.readFileSync(path.join(FIX, `inv-${name}.json`), 'utf8'));
    const host = makeInvHost(doc.meta);
    const bad = replayInventory(doc, host);
    assert.deepEqual(report(bad), []);
  });
}
