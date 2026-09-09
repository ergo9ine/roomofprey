import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createPack1NativeRandom, PACK1_NATIVE_RANDOM_INITIAL, pack1NativeRandom } from '../src/game/native-random.js';
import { native565SurfaceFor } from '../src/render/native-presentation.js';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { GameSession } from '../src/game/vm.js';
import { ROP1_PACK } from '../src/game/registry.js';
import { loadMiniExitModules, HOST_NAMES, createMiniExitHost } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { createRasterMiniEnvironment } from '../tools/rop-audit/rop1-ui-cpu-audit.mjs';

const root = resolve(import.meta.dirname, '..');

test('Pack1 random initial words and pointer separation come from the hash-pinned original APK', () => {
  const guest = readPack1ApkMember(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk')), 'assets/guest/libroomofprey1.arm32');
  const native = readReviewedNative(guest), original = native.read(0x77f14, 124);
  assert.deepEqual(PACK1_NATIVE_RANDOM_INITIAL, Array.from({ length: 31 }, (_, i) => original.readUInt32LE(i * 4)));
  assert.equal(native.read(0x77f90, 4).readUInt32LE(), 0x77f20);
  assert.equal(native.read(0x77f94, 4).readUInt32LE(), 0x77f14);
  assert.ok(Object.isFrozen(PACK1_NATIVE_RANDOM_INITIAL));
});

test('independent original ARM CPU outputs and final ring state match across multiple wraps and clocks', () => {
  const { python } = JSON.parse(execFileSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'],
    { cwd: root, encoding: 'utf8', windowsHide: true }));
  const evidence = JSON.parse(execFileSync(python, ['tools/rop-audit/rop1_wall_rng_cpu.py', '--quick', '--samples', '128'],
    { cwd: root, encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024 }));
  assert.equal(evidence.status, 'CHECKED_DOMAINS_MATCH');
  assert.equal(evidence.summary.native_rng_replaced, false);
  assert.deepEqual(evidence.runtime_before, evidence.runtime_after);
  assert.ok(evidence.startup.cold_start_preserves_state);
  assert.ok(evidence.startup.second_start_preserves_advanced_state);
  for (const probe of evidence.cold_probes) {
    const rng = createPack1NativeRandom();
    assert.deepEqual(probe.raw_outputs.map(row => row.value), Array.from({ length: 128 }, () => rng.next()));
    const { draws, ...state } = rng.snapshot();
    assert.equal(draws, 128); assert.deepEqual(state, probe.final_state);
    assert.deepEqual(probe.non_prng_state_writes, []); assert.deepEqual(probe.host_by_name, {});
  }
});

test('inclusive modulo range consumes one shared draw per axis and never resets on a new consumer', () => {
  const shared = createPack1NativeRandom(), raw = createPack1NativeRandom();
  for (const [lo, hi] of [[-5, 0], [-5, 5], [-5, 0], [-5, 5], [-5, 5], [-5, 5]]) {
    assert.equal(shared.range(lo, hi), lo + raw.next() % (hi - lo + 1));
  }
  assert.equal(shared.snapshot().draws, 6);
  const freshWall = createPack1NativeRandom();
  assert.notDeepEqual([shared.range(-5, 5), shared.range(-5, 5)], [freshWall.range(-5, 5), freshWall.range(-5, 5)]);
  const count = shared.snapshot().draws;
  for (const [lo, hi] of [[0.5, 5], [5, 4], [NaN, 5], [-0x80000000, 0x7fffffff], [0, Infinity]]) {
    assert.throws(() => shared.range(lo, hi), RangeError);
  }
  assert.equal(shared.snapshot().draws, count);
});

test('snapshot cannot mutate the stream and factories do not mutate the process singleton', () => {
  const before = pack1NativeRandom.snapshot(), first = createPack1NativeRandom(), second = createPack1NativeRandom();
  const snapshot = first.snapshot(); snapshot.words.fill(0); snapshot.front = 0;
  assert.equal(first.next(), 2078917053); assert.equal(second.next(), 2078917053);
  assert.deepEqual(pack1NativeRandom.snapshot(), before);
  assert.ok(Object.isFrozen(pack1NativeRandom));
});

function cameraFixture(nativeRandom, gamePack = ROP1_PACK) {
  const map = { id: 900, musicId: 0, imageId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '' }] }, functions: { chunks: [] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 640, h: 640 } }, gamePack, nativeRandom });
  session.loadMap(900);
  session.execute({ id: 0, pc: 0 }, { opcode: 49, offset: 0, operands: Uint8Array.of(2) });
  return session;
}

test('actual Pack1 camera consumes x then y twice per frame; other-pack generic VM retains its existing LCG', () => {
  const nativeRandom = createPack1NativeRandom(), camera = cameraFixture(nativeRandom), rows = [];
  for (let i = 0; i < 3; i++) { camera.tick(); rows.push([camera.game.shake.dx, camera.game.shake.dy]); }
  // Raw final RNG outputs are still consumed, but original procCamera
  // stores zero at offsets0x42/43 before returning (0x50f48/0x50f4c).
  // Approved ROP1-B99 (S03-V01, round 9): Pack1 camera shakeX uses [-5, 5].
  assert.deepEqual(rows, [[-1, 2], [0, 5], [0, 0]], 'Pack1 camera heap offsets with symmetric [-5,5] X range, not the raw final random pair');
  const witness = createPack1NativeRandom();
  assert.deepEqual(Array.from({ length: 3 }, () => [witness.range(-5, 5), witness.range(-5, 5)]),
    [[-1, 2], [0, 5], [-5, 4]], 'The final random pair is consumed even though it is not displayed');
  assert.equal(nativeRandom.snapshot().draws, 6);
  camera.tick(); assert.equal(nativeRandom.snapshot().draws, 6, 'settle tick consumes no extra randomness');
  assert.equal(cameraFixture(nativeRandom).nativeRandom, nativeRandom, 'new VM does not recreate an injected process stream');

  const untouched = createPack1NativeRandom(), other = cameraFixture(untouched, { ...ROP1_PACK, id: 4 });
  let seed = ((2 * 2654435761 + 1) >>> 0);
  for (let i = 0; i < 3; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0; other.tick();
    assert.deepEqual([other.game.shake.dx, other.game.shake.dy], [-5 + seed % 6, -5 + (seed >>> 3) % 11]);
  }
  assert.equal(untouched.snapshot().draws, 0, 'this Pack1 correction cannot alter other-pack RNG ownership');
});

test('real app mount shares camera history with wall and preserves it across remount; split-stream negative control differs', async () => {
  const modules = await loadMiniExitModules(root);
  const host = extractHostFunctions(readFileSync(resolve(root, 'src/app.js'), 'utf8'), HOST_NAMES);
  async function replay(splitStream) {
    const stream = createPack1NativeRandom(), camera = cameraFixture(stream);
    for (let i = 0; i < 4; i++) camera.tick();
    assert.equal(stream.snapshot().draws, 6);
    // Explicit negative control: reproduce a bad per-mount reset without
    // changing the production files or any global RNG implementation.
    const m = splitStream ? { ...modules, miniView: { ...modules.miniView,
      mountMiniGame(container, deps) { return modules.miniView.mountMiniGame(container, { ...deps, nativeRandom: createPack1NativeRandom() }); },
    } } : modules;
    const env = createRasterMiniEnvironment(root); let h;
    try {
      h = createMiniExitHost(host, m, env, 0, { nativeRandom: stream, beforeMount(c) {
        c.childItems = name => m.assets.groupChildren(m.manifest, name).map(i => ({ url: i.src, format: i.format })); c.sprites = m.sprites;
      } });
      assert.equal(h.session.nativeRandom, stream);
      const runs = [];
      for (let mount = 0; mount < 2; mount++) {
        if (mount) h.ctx.mountMinigame(0);
        await env.raster.settle(); h.advanceFrame(0); h.click('확인'); h.advanceFrame(55);
        const canvas = h.walk(e => e.tagName === 'CANVAS' && e.width === 240 && e.height === 400)[0];
        const ctx = native565SurfaceFor(canvas, { enabled: true })?.ctx ?? canvas.getContext('2d');
        const draw = ctx.drawImage.bind(ctx); let xy;
        ctx.drawImage = (image, ...args) => {
          if (image.width === 240 && image.height === 400 && args.length === 2) xy = args;
          return draw(image, ...args);
        };
        for (let hit = 0; hit < 15; hit++) { h.click('확인'); h.advanceFrame(55); }
        const offsets = [xy];
        for (let i = 0; i < 4; i++) { h.advanceFrame(55); offsets.push(xy); }
        runs.push(offsets);
      }
      return { runs, draws: stream.snapshot().draws };
    } finally { try { h?.close(); } finally { env.restore(); } }
  }
  const positive = await replay(false), negative = await replay(true);
  assert.deepEqual(positive.runs[0], [[-3, 1], [-5, 1], [-3, 3], [-1, -1], [0, 0]], 'Independent original CPU camera→wall trace');
  const expected = createPack1NativeRandom(); for (let i = 0; i < 14; i++) expected.next();
  assert.deepEqual(positive.runs[1], [...Array.from({ length: 4 }, () => [expected.range(-5, 5), expected.range(-5, 5)]), [0, 0]]);
  assert.equal(positive.draws, 22, 'camera6 + two wall mounts8+8, no reset');
  assert.equal(negative.draws, 6, 'wrong separately-created mini streams disconnect the camera owner');
  assert.deepEqual(negative.runs[0], [[-1, 2], [0, 5], [-5, 4], [-3, 1], [0, 0]]);
  assert.deepEqual(negative.runs[1], negative.runs[0], 'bad remount reset repeats the cold sequence');
  assert.notDeepEqual(negative.runs[0], positive.runs[0]);
});
