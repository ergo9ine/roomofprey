/** [p6-SF2] XS-G10 proofs: the scene-exit Push (op76/op77/op79-tail -> arms
 *  4/2/4 -> LoadIngameState states 8/7 -> cEnvironmentWorld::Push(3,1) =
 *  MainMenuState @0x1e2ee8; op78's arm 3 -> state 9 -> Push(2,1) = title
 *  never fires shipped, cnt 0). The device pushes the SAME frame Proc
 *  consumes the arm (IngameEvent::Proc @0x1b622a-48, one-shot); the port
 *  exposes the arm (state().exitArm) and the app enters the hub the same
 *  tick (no touch ??the exit is automatic, like the Push). No save on
 *  exit (op79's own clear-save already landed; op77 saves nothing).
 *  Record: .analysis/rop6/audit/SF2-save-script.md §4.
 *
 *  BY NAME ONLY: node --test tests/rop6-playhub.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP6Boot, createRoP6PlayLoop } from '../src/game/rop6/boot.js';
import { ROP6_SAVE_NS } from '../src/game/rop6/save.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };
void ROP6_SAVE_NS;

const boot = () => createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });

function memStorage() {
  const store = new Map();
  return { store, setItem: (k, v) => store.set(k, String(v)), getItem: (k) => (store.has(k) ? store.get(k) : null), removeItem: (k) => store.delete(k) };
}

function drive(loop, { max = 4000 } = {}) {
  let r = null;
  for (let i = 0; i < max; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  return r;
}

test('sf2-exit: REAL PLAY ??2352 drains with exitArm 2 (op77 -> Push(3,1) = hub)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: memStorage() });
  loop.startBlock(2352); // [op1, op80 field-move, op64 text, op77, op2]
  const r = drive(loop);
  assert.equal(r.status, 'done', `2352 drains by player verbs (${JSON.stringify(r.refusal ?? null)})`);
  assert.equal(loop.crossState().exitArm, 2, 'op77 armed the hub exit (arm 2 -> state 7 -> Push(3,1))');
});

test('sf2-exit: a Continue re-entry clears the arm (no stale exit into the new scene)', async () => {
  const b = await boot();
  const storage = memStorage();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.startBlock(2352);
  assert.equal(drive(loop).status, 'done');
  assert.equal(loop.crossState().exitArm, 2, 'precondition: the exit armed');
  await loop.loadFieldBytes(1);
  loop.mapFirstScript(); // a Continue re-entry (hub -> play) must reset the one-shot
  assert.equal(loop.crossState().exitArm, 0, 'mapFirstScript clears lastExitArm (the startBlock rule)');
});

test('sf2-exit: REAL PLAY control ??the 2020 chain drains with exitArm 0 (no exit)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: memStorage() });
  loop.startBlock(2020);
  const r = drive(loop);
  assert.equal(r.status, 'done', `the 2020 chain drains (${JSON.stringify(r.refusal ?? null)})`);
  assert.equal(loop.crossState().exitArm, 0, 'no exit op -> idle-done, the field stays');
});
