/** RoP4 four menu frames — buildability costing (PLAN, no src/ mount).
 *
 * New-file costing for Inventory (2,3), CharMenu hub (2,4), Timeline (2,14),
 * MiniMap (2,15). Pins every plan claim against a committed module or the
 * owned fixture `tests/fixtures/rop4-menuframes/frames.json`. Asserts facts,
 * never pixels; never opens an image.
 *
 * Address ledger (all libroomofprey4.arm32):
 * - CreateFrame table @0x97fb4, ChangeFrame @0x97bc8, CallFrame PUSH @0x4a728,
 *   ReturnFrame POP @0x4a138, TopState @0x49f98 (titleflow.js / titleflow.md).
 * - SelectMenu arms @0x97304/@0x97324/@0x973ec/@0x97364 (controls.js).
 * - Inventory draw @0xa1f04, release table @0xa3284, Touch_Proc @0xa2e5c,
 *   KeyPressed stub @0xa108c (notebook.js / input4.js).
 * - MiniMap entry points @0xb4368/@0xb4640/@0xb4290/@0xb41f4/@0xb41e4/@0xb47b8/
 *   @0xb41d8/@0xb4214, key stubs @0xb41d0/@0xb41d4 (disasm-scene.txt).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROP4_FRAME_CLASSES, ROP4_VERBS } from '../src/game/rop4/titleflow.js';
import { SELECT_MENU_ROP4, CONTROLS_ROP4 } from '../src/render/rop4/controls.js';
import { CHARMENU_FAIL_CLOSED_ROP4 } from '../src/render/rop4/charactermenu.js';
import { buildInventoryFrame } from '../src/render/rop4/notebook.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PLAN = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-menuframes', 'frames.json'), 'utf8'));

const byId = new Map(PLAN.frames.map((f) => [f.id, f]));

test('rop4 menuframes: CreateFrame fingerprint — (2,3)/(2,4)/(2,14)/(2,15) resolve, (2,4) is the hub not the gallery', () => {
  assert.equal(ROP4_FRAME_CLASSES[3].cls, 'Inventory');
  assert.equal(ROP4_FRAME_CLASSES[3].uiScene, '3_INVENTORY');
  assert.equal(ROP4_FRAME_CLASSES[4].cls, 'CharMenu');
  assert.equal(ROP4_FRAME_CLASSES[4].uiScene, '4_COLLEC_PRO01');
  assert.equal(ROP4_FRAME_CLASSES[14].cls, 'Timeline');
  assert.equal(ROP4_FRAME_CLASSES[14].uiScene, '10_GITA_TIMELINE');
  assert.equal(ROP4_FRAME_CLASSES[15].cls, 'MiniMap');
  assert.equal(ROP4_FRAME_CLASSES[15].uiScene, '11_GITA_MINIMAP');
  assert.equal(ROP4_VERBS[2].method, 'BaseFrame::CallFrame');
  assert.equal(ROP4_VERBS[2].semantics, 'push');
  assert.equal(ROP4_VERBS[3].semantics, 'pop');
  assert.equal(ROP4_VERBS[4].semantics, 'pop-to-root');
  for (const f of PLAN.frames) {
    assert.deepEqual(f.pair[0], 2, `id ${f.id} is PUSHed (verb 2)`);
  }
});

test('rop4 menuframes: SelectMenu arms pair comps to ChangeFrame destinations', () => {
  const arm = (i) => SELECT_MENU_ROP4.find((r) => r.index === i);
  assert.deepEqual(arm(1).changeFrame, [2, 3]);
  assert.deepEqual(arm(2).changeFrame, [2, 4]);
  assert.deepEqual(arm(3).changeFrame, [2, 14]);
  assert.deepEqual(arm(4).changeFrame, [2, 15]);
  // c8 is SERVED now — the inventory frame was ranked first to build and it
  // landed, so its fail-closed reason is gone rather than merely renamed. A
  // 'menu:unbuilt-inventory' reappearing here would mean the frame stopped
  // mounting.
  assert.equal(CHARMENU_FAIL_CLOSED_ROP4[8], undefined);
  // FIXED (timeline build): c10 now MOUNTS too — the row left the map and
  // became the live 'menu:timeline-open' alias (CHARMENU_
  // TIMELINE_OPEN_DISPATCH_ROP4; renderer/touch src/render/rop4/timeline.js
  // + src/ui/rop4/timeline.js; frame-buildplan.md §3 "do NOT build" is
  // superseded by timeline-qte-faithful §1 + timeline-build.md). Move BACK
  // means: restoring 10: 'menu:unbuilt-timeline' re-orphanes the frame and
  // this row returns to an honest decline.
  assert.equal(CHARMENU_FAIL_CLOSED_ROP4[10], undefined);
  // FIXED (system-menu build): 9 and 11 LEFT the map too — comp 9 routes the
  // hub (SelectMenu(2) @0x97324 -> ChangeFrame(2,4) @0x97358, gate gd+0x1878)
  // as 'menu:collect-open' and comp 11 routes the built minimap (SelectMenu(4)
  // @0x97364 -> ChangeFrame(2,15) @0x973b8, gate gd+0x187a + map row) as
  // 'menu:minimap-open'; comps 4/6/7/12 joined (icontalk/cursor/system-menu).
  // Move BACK means: restoring these reasons re-orphans the live routes.
  assert.equal(CHARMENU_FAIL_CLOSED_ROP4[9], undefined);
  assert.equal(CHARMENU_FAIL_CLOSED_ROP4[11], undefined);
  assert.deepEqual({ ...CHARMENU_FAIL_CLOSED_ROP4 }, {});
});

test('rop4 menuframes: inventory is the only MODEL-BUILT frame (geometry pinned, art staged, zero importers)', () => {
  const inv = CONTROLS_ROP4.find((c) => c.control === 'inventory');
  assert.ok(inv, 'controls.js pins the inventory control');
  assert.equal(typeof buildInventoryFrame, 'function');
  assert.equal(byId.get(3).geometry.split(' ')[0], 'AUDITED');
  assert.ok(byId.get(3).art.frameChrome.startsWith('STAGED'), 'inventory wire art staged');
  assert.ok(byId.get(3).art.itemIcons.startsWith('UNSTAGED'), 'item icons unstaged');
  assert.equal(byId.get(3).data.importers, 0);
});

test('rop4 menuframes: hub/timeline/minimap geometry is blob-audited but port-unpinned', () => {
  for (const id of [4, 14, 15]) {
    const names = CONTROLS_ROP4.map((c) => c.control);
    assert.ok(!names.includes(`scene-${id}`), `no controls.js entry for scene ${id}`);
    assert.ok(byId.get(id).geometry.includes('PORT-UNPINNED'));
    assert.ok(byId.get(id).art.frameChrome.startsWith('UNSTAGED'), `id ${id} art unlisted`);
  }
  assert.equal(byId.get(14).sceneComps, 106);
  assert.equal(byId.get(15).sceneComps, 14);
  assert.equal(byId.get(4).sceneComps, 35);
});

test('rop4 menuframes: close verbs — inventory (3,2) pop, hub (4,2) root, timeline/minimap trigger unknown', () => {
  assert.ok(byId.get(3).close.verb.includes('ReturnFrame'), 'inventory return = verb-3 pop');
  assert.ok(byId.get(4).close.verb.includes('TopState'), 'hub return = verb-4 pop-to-root');
  assert.equal(byId.get(14).close.triggerComp, 'UNKNOWN');
  assert.ok(byId.get(15).close.triggerComp.startsWith('UNKNOWN'), 'minimap trigger unproven');
  assert.equal(byId.get(3).data.status.split(',')[0], 'MODEL-BUILT');
  assert.equal(byId.get(14).data.status, 'UNBUILT, no module');
});

test('rop4 menuframes: ranking — inventory first, timeline not built', () => {
  assert.deepEqual(PLAN.ranking.map((r) => r.id), [3, 15, 4, 14]);
  assert.equal(PLAN.takeFirst, 3);
  assert.deepEqual(PLAN.doNotBuild, [14, 4]);
});
