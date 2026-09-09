import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const functions = ['createAudioOwner', 'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf'].map(name => {
  const n = ast.body.map(n => n.type === 'ExportNamedDeclaration' ? n.declaration : n)
    .find(n => n?.type === 'FunctionDeclaration' && n.id.name === name);
  assert.ok(n, name); return source.slice(...n.range);
}).join('\n');

// Approved ROP1-B23 (S08-13): OptionMenu_SetValue 0x5afb0 scales level by 20; SetEffectVolume
// 0x5c4c0 and SetBgmVolume 0x5c4fc scale again. classes.dex
// AudioBridge.volume method158/code0x3c030 clamps at 100; outputGain
// method142/code0x3b670 divides by 100. Port corrects double scaling to linear 0..5 steps.
for (const webAudio of [false, true]) test(`ROP1-B23 (S08-13): six stored volume levels scale linearly (${webAudio ? 'gain node' : 'media fallback'})`, () => {
  const gains = [], players = [];
  const c = vm.createContext({ NATIVE_EFFECT_HANDLES: 11 }); vm.runInContext(functions, c);
  const owner = c.createAudioOwner({ nativeSoundPool: true,
    createPlayer(src) { const el = { src, readyState: 4, volume: 1, play: () => Promise.resolve(), pause() {}, load() {} }; players.push(el); return el; },
    ...(webAudio ? { createAudioContext: () => ({ state: 'running', destination: {},
      createMediaElementSource: () => ({ connect() {} }),
      createGain() { const node = { gain: { value: -1 }, connect() {} }; gains.push(node); return node; } }) } : {}),
  });
  const outputs = [];
  for (let level = 0; level <= 5; level++) {
    assert.equal(owner.setVolume(level), level);
    owner.playSfx(`effect-${level}`);
    outputs.push(webAudio ? gains.at(-1).gain.value : players.at(-1).volume);
  }
  assert.deepEqual(outputs, [0, 0.2, 0.4, 0.6, 0.8, 1]);
});

// SetEffectVolume 0x5c4b4 stores the scaled byte, then 0x5c4c4 multiplies by 20 again.
// Approved ROP1-B23 (S08-13): gainFor's first write is volumeLevel/5, the same value applyVolume stores.
test('ROP1-B23 (S08-13): the GainNode is created at volumeLevel/5', () => {
  const writes = [];
  const c = vm.createContext({ NATIVE_EFFECT_HANDLES: 11 });
  vm.runInContext(functions, c);
  const owner = c.createAudioOwner({
    nativeSoundPool: true,
    createPlayer(src) {
      const el = { src, readyState: 4, volume: 1, play: () => Promise.resolve(), pause() {}, load() {} };
      return el;
    },
    createAudioContext: () => ({
      state: 'running',
      destination: {},
      createMediaElementSource: () => ({ connect() {} }),
      createGain() {
        let value = -1;
        const node = { connect() {}, gain: {} };
        Object.defineProperty(node.gain, 'value', {
          get() { return value; },
          set(next) { writes.push(next); value = next; },
        });
        return node;
      },
    }),
  });
  assert.equal(owner.setVolume(2), 2);
  owner.playSfx('effect-mid');
  assert.equal(writes[0], 0.4, 'the first gain assignment is the linear level');
  assert.deepEqual(writes, [0.4, 0.4]);
});
