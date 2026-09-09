/** RoP4 status line (walk finding: `#status` frozen on the boot room).
 *
 * Walk observation (tests/fixtures/rop4-statusline/walk-observation.json):
 * after an op41 route answer, three item-popup dismissals and three map
 * transitions by real taps, `#status` still read
 * `검은방 4 — 장면 163 (대기 idle)` while the session stood in map 1.
 *
 * Cause (see .analysis/rop4/spec-play/statusline.md): NEITHER a stale
 * variable NOR a wrong-time read — the line is written exactly once, at boot
 * (src/app.js `showFunnel`), and no tap path ever re-publishes it. Third of
 * the three bugs: never re-published after a map transition.
 *
 * Two tests below are RED against today's `src/app.js` and go green when the
 * specified diff lands (chunk-path sceneId re-anchor + notify inside
 * `publishRoP4Drain`); they pin that exact fix shape. The mechanism tests pin
 * the boot contract the fix relies on and stay green. Never opens an image:
 * structured numbers and source text only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { createRoP4Boot } from '../src/game/rop4/boot.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const stubCanvas = () => ({ width: 0, height: 0, getContext: () => null });
const APP_SRC = path.join(ROOT, 'src', 'app.js');
const OBS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-statusline', 'walk-observation.json'), 'utf8'));

test('statusline: walk fixture pins the reported stale pair (boot text vs live map)', () => {
  assert.match(OBS.statusLineVerbatim, /장면 163/, 'walk saw the boot-room scene id');
  assert.equal(OBS.liveMapAtObservation, 1, 'walk stood in map 1');
  assert.notEqual(163, OBS.liveMapAtObservation, 'the pair is stale by construction');
  assert.equal(OBS.expectedSceneAtObservation, OBS.liveMapAtObservation,
    'post-fix the line must name the live bank');
});

test('statusline mechanism: boot opens scene 163 idle (the frozen text is correct AT boot)', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas() });
  const drain = await boot.drainOpening();
  assert.equal(drain.sceneId, 163);
  assert.equal(drain.mapId, 163);
  assert.equal(drain.wait ?? 'idle', 'idle');
  assert.equal(
    `검은방 4 — 장면 ${drain.sceneId} (대기 ${drain.wait ?? 'idle'})`,
    OBS.statusLineVerbatim,
    'the boot notify format reproduces the walk string exactly');
});

test('statusline mechanism: runToIdle carries mapId but NO sceneId; only currentSceneId tracks', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas() });
  await boot.drainOpening();
  // Simulate the arrival the walk drove by real taps: the VM lands on map 1
  // (loadMap is the loader-frame entry; in-game arrivals come through op80 —
  // either way syncSceneFromVm is the re-anchor both paths share).
  boot.session.loadMap(1);
  boot.syncSceneFromVm();
  const after = boot.runToIdle({});
  assert.equal(after.mapId, 1, 'the drain knows the live map');
  assert.ok(!('sceneId' in after), 'the drain carries no sceneId (the trap)');
  assert.equal(boot.currentSceneId, 1, 'the host re-anchored to the live bank');
  // Verbatim mirror of src/app.js publishRoP4Drain's scene line: what the
  // UNPATCHED chunk path publishes for this drain.
  const published = String(after.sceneId);
  assert.equal(published, 'undefined', 'unpatched publish names no bank');
  assert.notEqual(published, String(boot.currentSceneId), 'published bank trails the live bank');
});

test('statusline guard: room-tap chunk path re-anchors sceneId (FAILS today at src/app.js:17841)', () => {
  const src = fs.readFileSync(APP_SRC, 'utf8');
  assert.ok(!src.includes('publishRoP4Drain(after, frame)'),
    'chunk path must publish { ...after, sceneId: rop4Boot.currentSceneId } like its 9 siblings');
});

test('statusline guard: every publish refreshes the status line (FAILS today: notify only at boot)', () => {
  const src = fs.readFileSync(APP_SRC, 'utf8');
  const start = src.indexOf('const publishRoP4Drain = (drain, frame) => {');
  assert.ok(start !== -1, 'publishRoP4Drain exists');
  const body = src.slice(start, start + 2500);
  assert.ok(body.includes('notify(') && body.includes('장면'),
    'publishRoP4Drain must notify `검은방 4 — 장면 …` so the line tracks every transition');
});
