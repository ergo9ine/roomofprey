/** Pack-4 native-parity pins - the in-game HUD (GameFrame UI scene 0): the room's side bar of buttons (state 3), the system menu
 *  (state 4: slide-in / slide-out, the two-tap rows, the back button, Title / Save / Option / Help requests) and the menu lock
 *  popup. Scripted sessions of the SHIPPED GameFrame under Unicorn (tools/rop-audit/rop4-ui-hud-cpu.py ->
 *  tests/fixtures/rop4-parity-ui/hud-<scenario>.json) replayed frame by frame against src/ui/rop4/frames/gamehud.js: HUD draw list,
 *  platform requests, GameFrame cells and the UI component table of every native frame. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import { makeHudHost, replayHud } from './helpers/rop4-hud-host.js';

const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui');
const load = (n) => JSON.parse(fs.readFileSync(path.join(FIX, `hud-${n}.json`), 'utf8'));
const report = (bad) => bad.map((b) => ({ step: b.step, what: b.what, got: JSON.stringify(b.got).slice(0, 900), want: JSON.stringify(b.want).slice(0, 300) }));

const SCENARIOS = fs.readdirSync(FIX).filter((f) => f.startsWith('hud-') && f.endsWith('.json')).map((f) => f.slice(4, -5)).sort();

test('the oracle scenarios are present', () => {
  assert.ok(SCENARIOS.length >= 20, SCENARIOS.join(','));
});

for (const name of SCENARIOS) {
  test(`hud_${name}`, () => {
    const doc = load(name);
    const host = makeHudHost(doc.meta);
    const bad = replayHud(doc, host);
    assert.deepEqual(report(bad), []);
  });
}
