/** Counted self-closing dialogue boxes (op 79 flag, native SetTextScript @0x8a078): the VM -> UI release glue.
 *  The frame behaviour (countdown @0x87030, KeyPressedInTextBox @0x87068, key swallow @0x8623c) is replayed against the guest in
 *  tests/rop4-parity-dialogue.test.js (scenes op79-counted, op79-counted-face, op79-counted-keys, op79-flag0-keys). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (r) => fs.readFileSync(path.join(ROOT, r), 'utf8');
const V = JSON.parse(read('tests/fixtures/rop4-parity-dialogue/dialogue-vectors.json'));

test('CB1: the guest vectors hold counted boxes that release with no key, and keys swallowed while the flag is set', () => {
  for (const n of ['op79-counted', 'op79-counted-face']) {
    const s = V.scenes[n];
    assert.ok(s.frames.every((f) => f.pre.length === 0), `${n}: no input`);
    assert.ok(s.frames.filter((f) => f.next).length >= 2, `${n}: the chain advances by itself`);
  }
  const keyed = (n) => V.scenes[n].frames.flatMap((f) => f.pre.flatMap((p) => p.log.map((l) => l[0]))).filter((x) => x === 'qkey').length;
  assert.equal(keyed('op79-counted-keys'), 0, 'KeyReleased @0x8623c swallows OK / skip keys and the tap while +0x368 is set (no KeyPressedInTextBox)');
  assert.ok(keyed('op79-flag0-keys') >= 3, 'with the flag clear the same keys turn pages');
  assert.deepEqual(V.scenes['op79-counted-keys'].frames.filter((f) => f.next).map((f) => f.f), [1, 102], 'the box closes by itself');
});

test('CB2: op 79 reaches the event frame and the frame release resumes the VM (host glue)', () => {
  const VM = read('src/game/rop4/vm-rop4.js');
  assert.match(VM, /type: 'textParams', mapId: this\.mapId, opcode: op, operands/);
  const APP = read('src/app.js');
  assert.match(APP, /e\?\.type === 'textParams'\) presenter\.em\.textParams\(/, 'effects replay into the EventMgr cells +0x368 / +0x36a / +0x36c');
  assert.match(APP, /em\.op === -1\) \{ \/\/ TickMovie released the text op[\s\S]{0,200}advanceDialogue\(\)/, 'TickMovie release (also the counted auto-advance) resumes the script');
  const EM = read('src/ui/rop4/eventmgr.js');
  assert.match(EM, /this\.f368 = \(tok\[0\] & 0xff\) !== 0 \? 1 : 0;/);
  assert.match(EM, /op === 0x49 \|\| op === 0x42 \|\| op === 0x43\) && this\.f368\) return true;/, 'KeyReleased swallow @0x8623c');
});
