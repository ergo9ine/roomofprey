import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { makeSoftwareRoom } from '../tools/rop-audit/rop1-scene-cpu-audit.mjs';
import { entryFrameLabel, nativeCursorFrames } from '../tools/rop-audit/rop1-entry-pixel-cpu-audit.mjs';
import { compare565, nativeFrameBytes } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { compareExpanded565 } from '../tools/rop-audit/rop1-mini-action-pixel-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const auditPath = resolve(root, 'tools/rop-audit/rop1-entry-pixel-cpu-audit.mjs');
const auditSource = readFileSync(auditPath, 'utf8');
const appSource = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const plain = value => JSON.parse(JSON.stringify(value));
const getters = ['getCursorX', 'getCursorY', 'getCursorShow', 'Cursor_getCursorType', 'getCursorMotion'];

// These are orchestration fixtures, NOT native evidence. Only the audited
// function is extracted; its algorithm is not copied into an expected model.
function compile(name, globals, source = auditSource) {
  // JSON fixture arrays cross VM realms. Normalize only this extracted
  // orchestration function's structural assertions, never pixel comparators.
  const realmAssert = Object.assign((...args) => assert(...args), assert, {
    deepEqual: (actual, expected, ...args) => assert.deepEqual(plain(actual), plain(expected), ...args),
  });
  const c = vm.createContext({ assert: realmAssert, resolve, fileURLToPath, pathToFileURL, vm,
    extractHostFunctions, readFileSync, sha, AUDIT_URL: pathToFileURL(auditPath).href, ...globals });
  const fn = extractHostFunctions(source, [name]).source.replaceAll('import.meta.url', 'AUDIT_URL');
  vm.runInContext(fn, c, { filename: auditPath,
    importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER });
  return c[name];
}

function frames(ids, count, reds = []) {
  const observations = [];
  for (const map of ids) for (let frame = 0; frame < count; frame++) {
    const index = observations.filter(r => r.frame).length;
    const bytes = Buffer.alloc(240 * 400 * 2);
    bytes.writeUInt16LE(((reds[index] ?? 16) >> 3) << 11, 0);
    getters.forEach((call, i) => observations.push({ call, r0: [16, 0, 1, 0, 0][i] }));
    observations.push({ frame: `entry-${map}-${frame}`, width: 240, height: 400, format: 'RGB565LE',
      sha256: sha(bytes), deflate_base64: deflateSync(bytes).toString('base64') });
  }
  return { status: 'CALLS_RETURNED', observations };
}

function ownerHost(plan) {
  const log = [], data = new Uint8ClampedArray(240 * 400 * 4);
  let next = 0, state = { mapId: 7, wait: null, error: null,
    cursor: { x: 8, y: 0, visible: true, type: 0 } };
  const ctx = { fillStyle: '#000', fillRect(x, y, w, h) {
    assert.deepEqual([x, y, w, h], [0, 0, 240, 400]);
    assert.ok(['#000', '#000000', 'black'].includes(this.fillStyle));
    data.fill(0); for (let i = 3; i < data.length; i += 4) data[i] = 255;
    log.push(['boot-black']);
  }, getImageData() { return { width: 240, height: 400, data: new Uint8ClampedArray(data) }; },
  putImageData(image) { data.set(image.data); log.push(['restore-primary']); } };
  const session = {
    evaluateAndQueue() { throw new Error('pre-C0 stub leaked'); }, pump() { throw new Error('pre-C0 stub leaked'); },
    enterMap(mapId) { state = { ...state, mapId }; log.push(['enter', mapId]); },
    drainEffects() { log.push(['drain']); return [{ type: 'mapEnter', mapId: state.mapId }]; },
    snapshot() { return { ...state, cursor: { ...state.cursor } }; },
    tick() { throw new Error('audit must call the supplied app owner, not session.tick directly'); },
    didRender() { log.push(['receipt']); },
  };
  const c = vm.createContext({ session, gameFrame: 99,
    processEffects(effects, token) { assert.equal(token, 1); log.push(['effects', effects[0]?.type]); },
    placedSprites: { reset() { log.push(['placed-reset']); }, commit(...args) { log.push(['placed-commit', ...args]); } },
    portraits: { reset() { log.push(['portrait-reset']); }, step() { log.push(['portrait-step']); } },
    buildSceneState(snapshot) {
      log.push(['build', next, snapshot.cursor.x]);
      return { cursor: { ...snapshot.cursor }, face: {}, placedAdvances: [{ resourceId: 9, rendered: next + 2 }] };
    },
    gameStep(token) {
      assert.equal(token, 1); assert.equal(Object.hasOwn(session, 'pump'), false);
      assert.equal(Object.hasOwn(session, 'evaluateAndQueue'), false);
      const step = plan[next++]; assert.ok(step); log.push(['step', next]);
      this.gameFrame = step.phase ?? 1;
      state = { ...state, wait: step.wait ?? null, skipping: step.skipping ?? false };
      this.lastSnap = session.snapshot();
      if (!step.held) this.renderGame(token);
    },
  });
  const h = { c, session, canvas: { getContext: () => ctx },
    renderer: { async render(scene) {
      log.push(['paint-start', scene.cursor.x]); await Promise.resolve();
      if (plan[next - 1]?.stale) return { status: 'stale' };
      data.fill(0); for (let i = 3; i < data.length; i += 4) data[i] = 255;
      data[0] = scene.cursor.x; log.push(['paint-end', scene.cursor.x]); return { status: 'painted' };
    } }, env: { runtime: { testFixture: true }, restore() { log.push(['env-restore']); } } };
  const compare = compile('compareEntryGroup', { makeSoftwareRoom: async () => h,
    nativeCursorFrames, entryFrameLabel, nativeFrameBytes, compare565, compareExpanded565,
    saveNativeFrame() { assert.fail('no screenshot writes in owner tests'); },
    writeFileSync() { assert.fail('no artifact writes in owner tests'); } });
  return { h, log, data, run: (native, ids, count) => compare(root, native, ids, count, '', new Set()) };
}

test('shared software host carries actual app gameStep and processEffects functions', async () => {
  const h = await makeSoftwareRoom(root);
  try {
    for (const name of ['gameStep', 'processEffects']) {
      const actual = extractHostFunctions(appSource, [name]).source;
      assert.equal(h.c[name].toString().replaceAll('\r\n', '\n'), actual.replaceAll('\r\n', '\n'));
    }
    assert.ok(Object.hasOwn(h.session, 'pump') && Object.hasOwn(h.session, 'evaluateAndQueue'),
      'compareEntryGroup must explicitly retire the shared pre-C0 seams');
  } finally { h.env.restore(); }
});

test('entry adapter calls one app tick, processes entry effects, and acknowledges only the actual paint', async () => {
  const h = ownerHost([{ phase: 1 }, { phase: 2 }]);
  const result = await h.run(frames([7], 2), [7], 2);
  assert.deepEqual(plain(result.rows.map(r => r.web_mainframe)), [1, 2]);
  assert.equal(h.log.filter(r => r[0] === 'step').length, 2);
  assert.equal(h.log.filter(r => r[0] === 'effects').length, 1);
  assert.ok(h.log.findIndex(r => r[0] === 'effects') < h.log.findIndex(r => r[0] === 'step'));
  assert.equal(h.log.filter(r => r[0] === 'receipt').length, 2);
  assert.equal(h.log.filter(r => r[0] === 'portrait-step').length, 1);
  assert.equal(h.log.filter(r => r[0] === 'placed-commit').length, 2);
  const firstReceipt = h.log.findIndex(r => r[0] === 'receipt');
  assert.equal(h.log.slice(0, firstReceipt).filter(r => r[0] === 'paint-end').length, 2,
    'both primary/control finish before the single animation receipt');
  assert.equal(h.log.at(-1)[0], 'env-restore');
});

test('cursor control never replaces primary pixels, live cursor, or next held framebuffer', async () => {
  const h = ownerHost([{ phase: 1 }, { held: true, phase: 0 }, { phase: 4 }]);
  const result = await h.run(frames([7], 3), [7], 3);
  assert.deepEqual(plain(result.rows.map(r => r.different_pixels)), [1, 1, 1]);
  assert.deepEqual(plain(result.rows.map(r => r.cursor_aligned.different_pixels)), [0, 1, 0]);
  assert.deepEqual(plain(result.rows.map(r => r.web_frame_held)), [false, true, false]);
  assert.ok(result.rows.every(r => r.web_cursor.x === 8 && r.native_cursor.x === 16));
  assert.equal(h.data[0], 8, 'keep actual web pixels after control paint');
  assert.equal(h.log.filter(r => r[0] === 'receipt').length, 2);
  assert.equal(h.log.filter(r => r[0] === 'placed-commit').length, 2);
});

test('held/skip/loader frames do not even build a speculative control scene', async () => {
  for (const step of [{ held: true }, { skipping: true }, { wait: 'loader' }]) {
    const h = ownerHost([step]);
    await h.run(frames([7], 1, [0]), [7], 1);
    assert.equal(h.log.filter(r => r[0] === 'build').length, 0,
      'real buildSceneState can initialize pages or mutate portrait expression; no-paint must not build');
    assert.equal(h.log.filter(r => r[0] === 'paint-start' || r[0] === 'receipt').length, 0);
  }
});

test('opaque black boot fixture is initialized once per host, never again for another supplied map', async () => {
  const h = ownerHost([{ held: true }, {}, { held: true }, { held: true }]);
  const result = await h.run(frames([7, 8], 2, [0, 8, 8, 8]), [7, 8], 2);
  assert.deepEqual(plain(result.rows.map(r => r.different_pixels)), [0, 0, 0, 0]);
  assert.equal(h.log.filter(r => r[0] === 'boot-black').length, 1);
  assert.equal(h.data[0], 8, 'map8 retains map7 actual frame, not boot black or native cursor control');
});

test('stale paint fails closed and sends no receipt; environment always restores', async () => {
  const h = ownerHost([{ stale: true }]);
  await assert.rejects(h.run(frames([7], 1), [7], 1), /stale|painted/);
  assert.equal(h.log.filter(r => r[0] === 'receipt' || r[0] === 'placed-commit').length, 0);
  assert.equal(h.log.at(-1)[0], 'env-restore');
});

test('truncated/misordered native frames fail rather than reducing the planned denominator', async () => {
  const short = ownerHost([{}]);
  await assert.rejects(short.run(frames([7], 1), [7], 2), /frame count/);
  const wrongOrder = ownerHost([{}, {}]), native = frames([7], 2);
  native.observations.find(r => r.frame).frame = 'entry-7-1';
  await assert.rejects(wrongOrder.run(native, [7], 2), /frame order/);
  assert.equal(wrongOrder.log.at(-1)[0], 'env-restore');
});

// In-memory filesystem/fingerprint dependencies isolate source/evidence sealing.
// No native CPU, real writes, temporary checkout or altered product is used.
function sealFixture({ race = null, drift = null } = {}) {
  const cache = resolve(root, 'scratch/test-parent.json'), nativePath = resolve(root, 'scratch/test-native.json');
  const alternate = resolve(root, 'scratch/test-native-alternate.json');
  const output = resolve(root, 'scratch/test-output-never-written.json');
  const good = Buffer.from(JSON.stringify({ marker: 'original', guest_sha256: 'guest' }));
  const bad = Buffer.from(JSON.stringify({ marker: 'changed', guest_sha256: 'guest' }));
  const apk = Buffer.from('test apk');
  const parent = artifact => Buffer.from(JSON.stringify({ status: 'CHECKED_DOMAINS_MATCH',
    source_before: { fingerprint: 'old' }, source_after: { fingerprint: 'old' }, tools_unchanged: true,
    apk_unchanged: true, apk_sha256: sha(apk), supplied_maps: [7], frame_count_per_map: 1,
    native_artifacts: [{ maps: [7], path: artifact, sha256: sha(artifact === nativePath ? good : bad) }] }));
  const reads = new Map(), consumed = [], writes = [];
  let fpCalls = 0;
  const read = file => {
    const p = resolve(file), count = (reads.get(p) ?? 0) + 1; reads.set(p, count);
    if (p === resolve(root, 'public/assets/maps.json')) return Buffer.from('{"maps":[{"id":7}]}');
    if (p === resolve(root, 'roomofprey1_64bit_v6.apk')) return apk;
    if (p === cache) return parent(race === 'parent' && count === 2 ? alternate : nativePath);
    if (p === nativePath) return race === 'native' && count === 2 ? bad
      : drift === 'native' && count >= 2 ? bad : good;
    if (p === alternate) return bad;
    return Buffer.from(drift === 'tool' && p === auditPath && count > 1 ? 'changed tool' : 'stable tool');
  };
  const compareRows = [{ supplied_map: 7, frame: 0, different_pixels: 0, web_error: null,
    web_cursor: { x: 0 }, native_cursor: { x: 0 },
    exported_rgba_control: { different_pixels: 0 }, cursor_aligned: { different_pixels: 0 } }];
  const run = compile('runEntryPixelAudit', { HERE: resolve(root, 'tools/rop-audit'), performance,
    readFileSync: read, existsSync: () => false, mkdirSync() {},
    writeFileSync(path, bytes) { writes.push([path, bytes]); },
    fingerprint: () => ({ fingerprint: drift === 'source' && ++fpCalls > 1 ? 'changed' : 'current' }),
    runAuditPool: async (groups, concurrency, callback) => Promise.all(groups.map(async (group, i) => {
      try { return { value: await callback(group, i) }; }
      catch (error) { return { job: group, error: String(error) }; }
    })),
    runCpuJob() { assert.fail('cached sealing tests must never start a CPU job'); },
    verifyEntryNative() {}, entryCursorCommands() { assert.fail('cache expected'); },
    compareEntryGroup: async (_root, native) => {
      consumed.push(native.marker); return { rows: compareRows, images: [], canvas_runtime: { fixture: true } };
    },
  });
  return { consumed, reads, writes, cache, nativePath, output,
    run: () => run(root, output, { ids: [7], frameCount: 1, nativeAudit: cache }) };
}

test('cache parent parse/hash must consume the same bytes even if a later read changes', async () => {
  const h = sealFixture({ race: 'parent' });
  const result = await h.run();
  assert.ok(result.status === 'INCOMPLETE' || h.consumed.every(marker => marker === 'original'),
    'cannot claim the original parent hash while taking its artifact list from different bytes');
});

test('native cache parse/hash must consume the same bytes even if a later read changes', async () => {
  const h = sealFixture({ race: 'native' });
  const result = await h.run();
  assert.ok(result.status === 'INCOMPLETE' || h.consumed.every(marker => marker === 'original'),
    'cannot compare a changed parsed native payload while recording the original file hash');
});

test('source/tool/native changes during comparison invalidate a would-be all-pixel-match seal', async () => {
  for (const drift of ['source', 'tool', 'native']) {
    const h = sealFixture({ drift });
    const result = await h.run();
    assert.equal(result.status, 'INCOMPLETE', drift);
    assert.equal(h.writes.length, 1);
  }
});

test('a persistent native replacement after parsing cannot re-stamp the compared bytes', async () => {
  const h = sealFixture({ drift: 'native' });
  const result = await h.run();
  assert.deepEqual(h.consumed, ['original']);
  assert.equal(result.status, 'INCOMPLETE',
    'the consumed A payload must retain its digest even if all later reads return B');
  assert.equal(result.native_artifacts[0].sha256,
    sha(Buffer.from(JSON.stringify({ marker: 'original', guest_sha256: 'guest' }))));
});

test('stable sealing fixture succeeds and retains explicit non-parity limits', async () => {
  const h = sealFixture(); const result = await h.run();
  assert.equal(result.status, 'CHECKED_DOMAINS_MATCH');
  assert.equal(result.full_pack_parity, 'NOT_PROVEN');
  assert.equal(result.summary.planned_frames, 1);
  assert.equal(result.summary.compared_frames, 1);
  assert.ok(result.not_checked.some(s => /asynchronous ownership/.test(s)));
  assert.deepEqual(h.consumed, ['original']);
});
