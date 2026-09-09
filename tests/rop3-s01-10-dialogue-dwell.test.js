/** S01-10 — the counted-dialogue hold sees the frame's own text reveal.
 *
 *  Native rule (guest3.arm32): EventMgr_tickMovie @0x49d48 counted arms
 *  44/45/48/54/55 (@0x49f18) call tickTextBox/setCurLineLength FIRST
 *  (@0x49f34), then compare the newly updated +0x90 + +0x98 against +0x94
 *  (@0x49f40-0x49f50), decrement the hold byte [em+0x80] in that same frame
 *  (@0x49f5c) and resume when it reaches 0. EventMgr_Render @0x4bfe4 runs
 *  tickEvent @0x4c024 before drawText, so the reveal progress is available to
 *  the hold countdown. The port's VM polled the previous paint's reveal and
 *  lost one frame per counted box.
 *
 *  The two shipped sites exercised here are SCR_M_00 F0 byte 241
 *  op48(13,20) and SCR_M_22 F8 byte 32 op54(39,10), driven through the real
 *  createRoP3Boot textbox + RoP3GameSession.tick in the host's native order
 *  (tick then paint).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { decodeRoP3FunctionChunk } from '../src/game/rop3/opcode.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAPS = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'maps.json'), 'utf8'));
const fetchJson = async (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', name), 'utf8'));

function stubRenderer() {
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {}, rect() {}, roundRect() {}, strokeRect() {}, clearRect() {},
    fillRect() {}, putImageData() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage() {},
  };
  return { ctx, async loadImage() { return { width: 16, height: 16 }; } };
}

function shippedSite(sceneId, funcId, byteOffset) {
  const scene = MAPS.scenes.find((s) => s.id === sceneId);
  assert.ok(scene, `scene ${sceneId} is shipped`);
  const chunk = scene.functions.chunks.find((c) => c.id === funcId);
  assert.ok(chunk, `scene ${sceneId} function ${funcId} is shipped`);
  const ins = Object.values(decodeRoP3FunctionChunk(
    Uint8Array.from(Buffer.from(chunk.hex, 'hex')), { mapId: sceneId, chunkId: funcId }, null,
  )).find((i) => i.byteOffset === byteOffset);
  assert.ok(ins, `the instruction at byte ${byteOffset} exists`);
  const text = scene.strings.entries.find((e) => e.id === ins.operands[0])?.text;
  assert.ok(typeof text === 'string' && text.length > 0, 'the opcode names a shipped string');
  return { ins, text };
}

let mapSeq = 900000;
/** One counted box in the app's pump order: session.tick(50) -> reveal paint. */
async function runCountedBox(boot, site, hold) {
  const s = boot.session;
  const mapId = mapSeq++;
  s.mapsById.set(mapId, {
    id: mapId, imageId: 0, doors: [], conditions: { count: 0, chunks: [] },
    functions: { count: 0, chunks: [] },
    strings: { count: 1, entries: [{ id: site.ins.operands[0], text: site.text }] },
    objects: { top: [], bottom: [], default: [] }, sprites: [], imageResources: [],
  });
  s.enterMap(mapId);
  const operands = Array.from(site.ins.operands);
  assert.equal(operands[1], hold, 'the shipped hold byte');
  s.execute({ id: 0, pc: 0, instructions: [] }, { opcode: site.ins.opcode, operands, offset: site.ins.byteOffset });
  assert.equal(s.wait, 'dialogue');
  assert.equal(s.dialogue.dwell, hold);

  let iterations = 0;
  let steps = 0;
  let cursor = 0;
  while (s.wait === 'dialogue' && iterations < 500) {
    iterations += 1;
    s.tick(50); // tickMovie: reveal step then the +0x80 hold check
    if (s.wait !== 'dialogue') break; // the release frame draws no box
    boot.tickDialogueReveal(); // EventMgr_Render drawText for this frame
    const next = boot.dialogueRevealState().cursor;
    if (next !== cursor) { steps += 1; cursor = next; }
  }
  assert.notEqual(s.wait, 'dialogue', 'the counted box released');
  return { iterations, steps, hold };
}

test('S01-10: counted holds resume on the frame that reveals the last glyph', async () => {
  const boot = await createRoP3Boot({ renderer: stubRenderer(), fetchJson, href: 'http://localhost/' });

  // SCR_M_00 F0 byte 241: op48(13,20), slow reveal (14 glyph steps).
  const slow = shippedSite(0, 0, 241);
  assert.deepEqual([slow.ins.opcode, ...Array.from(slow.ins.operands)], [48, 13, 20]);
  const slowRun = await runCountedBox(boot, slow, 20);
  assert.deepEqual([slowRun.steps, slowRun.iterations], [14, 33 + 1],
    'native: the last reveal frame also consumes the first hold tick (33 ticks after the opening Render)');

  // SCR_M_22 F8 byte 32: op54(39,10), the instant-reveal arm of op54.
  const instant = shippedSite(22, 8, 32);
  assert.deepEqual([instant.ins.opcode, ...Array.from(instant.ins.operands)], [54, 39, 10]);
  const instantRun = await runCountedBox(boot, instant, 10);
  assert.deepEqual([instantRun.steps, instantRun.iterations], [1, 10 + 1],
    'native: 10 subsequent ticks for op54(...,10)');
});
