/**
 * Cross-pack `#boot-loading` retirement (X-05).
 *
 * `html[data-pack] #boot-loading` shows the loading sentence for every pack
 * once `data-pack` is set. Pack 1 removes it in `enterStartupSplash` (and
 * Pack 2 in its session host), but Packs 4, 5, and 6 never did, leaving the
 * sentence stuck over the rendered canvas. `createPackRuntime.boot()` now
 * retires the node unconditionally after a successful pack boot: Pack 1's
 * `boot()` completes after `enterStartupSplash` has already removed it
 * synchronously, so the runtime removal is an idempotent no-op there.
 *
 * Pack 6 regression: `bootPack6` must route through `createPackRuntime`
 * (like Packs 4/5) instead of calling `startRoP6` directly, with
 * `media.unlockOnGesture: false` + `storage.storageMode: 'memory'` port
 * defaults (Pack 6's `startRoP6` solely owns its audio unlock listeners and
 * IndexedDB session store), and `ROP6_PLUGIN.create` must unwrap the
 * runtime's `hostOptions` envelope.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { validatePackPlugin } from '../../../src/platform/contracts/pack-plugin.js';
import { ROP6_DESCRIPTOR, ROP6_PLUGIN, bootPack6 } from '../../../src/packs/rop6/index.js';
import { createPackRuntime } from '../../../src/runtime/runtime.js';
import { createMockPorts } from '../../helpers/runtime-mock-ports.js';

/** @param {number} id @returns {any} */
function descriptorFor(id) {
  return Object.freeze({
    id,
    slug: `rop${id}`,
    title: `Pack ${id}`,
    subtitle: 'boot-loading retire test',
    playable: true,
    logical: Object.freeze({ width: 960, height: 640 }),
    orientation: 'landscape',
    dataBase: `assets${id}/`,
    audioBuses: Object.freeze(['bgm', 'sfx']),
    storageNamespace: `roomofprey${id}.`,
  });
}

/** @param {any} descriptor @returns {any} */
function pluginFor(descriptor) {
  return {
    descriptor,
    create() {
      return {
        async boot() {},
        step() {},
        paint() {},
        handleInput() {},
        onLifecycle() {},
        getSnapshot() { return { pack: descriptor.id, state: 'booted' }; },
        dispose() {},
      };
    },
  };
}

/**
 * Install a `#boot-loading` stub in the mock document whose `remove()`
 * actually drops it from the mock element map, like a real DOM removal.
 * @param {any} mock
 * @returns {{ element: any, getRemoveCount: () => number }}
 */
function installBootLoading(mock) {
  let removeCount = 0;
  const element = {
    id: 'boot-loading',
    remove() {
      removeCount += 1;
      mock.elements.delete('boot-loading');
    },
  };
  mock.elements.set('boot-loading', element);
  return { element, getRemoveCount: () => removeCount };
}

/**
 * Minimal stub host shell for exercising the real `ROP6_PLUGIN.boot()` path
 * (which calls `startRoP6`) in Node without any browser globals: the stub
 * canvas/gate/notify are plain closures, `startRoP6` records the resolved
 * patch mode on the canvas dataset before its DOM-bound boot body refuses
 * cleanly, and nothing touches `globalThis`.
 * @returns {any}
 */
function createStubShell() {
  const canvas = {
    dataset: {},
    width: 0,
    height: 0,
    getContext() { return null; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 }; },
    addEventListener() {},
    removeEventListener() {},
  };
  let generation = 0;
  const gate = {
    issue() { generation += 1; return generation; },
    isCurrent(token) { return Number.isInteger(token) && token === generation && token > 0; },
    current() { return generation; },
  };
  /** @type {string[]} */
  const notices = [];
  const shell = {
    canvas,
    startBtn: null,
    newcycleBtn: null,
    gate,
    issueRequest: () => gate.issue(),
    isCurrent: (token) => gate.isCurrent(token),
    notify: (/** @type {any} */ message) => { notices.push(String(message ?? '')); },
    inspect: true,
    installFirstGestureImmersive: () => false,
  };
  return { shell, canvas, notices, getIssueCount: () => generation };
}

for (const packId of [4, 5, 6]) {
  test(`createPackRuntime.boot() removes #boot-loading for pack ${packId}`, async () => {
    const descriptor = descriptorFor(packId);
    const mock = createMockPorts({ descriptor });
    try {
      const bootLoading = installBootLoading(mock);
      assert.equal(mock.doc.getElementById('boot-loading'), bootLoading.element, 'boot text present before boot');
      const runtime = createPackRuntime({ plugin: pluginFor(descriptor), ports: mock.ports, win: mock.win, doc: mock.doc });
      try {
        assert.deepEqual(await runtime.boot(), { pack: packId, state: 'booted' });
        assert.equal(bootLoading.getRemoveCount(), 1, 'boot() removed #boot-loading exactly once');
        assert.equal(mock.doc.getElementById('boot-loading'), null, '#boot-loading is gone from the document after boot');
      } finally {
        runtime.dispose();
      }
    } finally {
      mock.dispose();
    }
  });
}

test('createPackRuntime.boot() is safe when #boot-loading is absent', async () => {
  const descriptor = descriptorFor(6);
  const mock = createMockPorts({ descriptor });
  try {
    assert.equal(mock.doc.getElementById('boot-loading'), null, 'no boot text in the document');
    const runtime = createPackRuntime({ plugin: pluginFor(descriptor), ports: mock.ports, win: mock.win, doc: mock.doc });
    try {
      assert.deepEqual(await runtime.boot(), { pack: 6, state: 'booted' });
    } finally {
      runtime.dispose();
    }
  } finally {
    mock.dispose();
  }
});

test('createPackRuntime.boot() is safe when docRef has no getElementById', async () => {
  const descriptor = descriptorFor(4);
  const mock = createMockPorts({ descriptor });
  try {
    const docWithoutLookup = {
      hidden: false,
      visibilityState: 'visible',
      addEventListener() {},
      removeEventListener() {},
    };
    const runtime = createPackRuntime({ plugin: pluginFor(descriptor), ports: mock.ports, win: mock.win, doc: docWithoutLookup });
    try {
      assert.deepEqual(await runtime.boot(), { pack: 4, state: 'booted' });
    } finally {
      runtime.dispose();
    }
  } finally {
    mock.dispose();
  }
});

test('createPackRuntime.boot() is safe when #boot-loading has no remove method', async () => {
  const descriptor = descriptorFor(5);
  const mock = createMockPorts({ descriptor });
  try {
    mock.elements.set('boot-loading', { id: 'boot-loading' });
    const runtime = createPackRuntime({ plugin: pluginFor(descriptor), ports: mock.ports, win: mock.win, doc: mock.doc });
    try {
      assert.deepEqual(await runtime.boot(), { pack: 5, state: 'booted' });
    } finally {
      runtime.dispose();
    }
  } finally {
    mock.dispose();
  }
});

test('Pack 6 bootPack6 routes through createPackRuntime with single-ownership port defaults', () => {
  const src = readFileSync(new URL('../../../src/packs/rop6/index.js', import.meta.url), 'utf8');
  const startAt = src.indexOf('export async function startRoP6(');
  const bootAt = src.indexOf('\nexport async function bootPack6(', startAt);
  assert.ok(startAt > 0 && bootAt > startAt, 'startRoP6 stays before bootPack6 (source-slice anchors intact)');
  const pluginAt = src.indexOf('\nexport const ROP6_PLUGIN', bootAt);
  assert.ok(pluginAt > bootAt, 'ROP6_PLUGIN declaration follows bootPack6');
  const bootSrc = src.slice(bootAt, pluginAt);
  const hostSrc = src.slice(startAt, bootAt);

  assert.match(src, /import \{ createPackRuntime \} from '\.\.\/\.\.\/runtime\/runtime\.js';/, 'canonical runtime kernel is imported');
  assert.match(bootSrc, /createPackRuntime\(\{/);
  assert.match(bootSrc, /plugin:\s*ROP6_PLUGIN/);
  assert.match(bootSrc, /ports:\s*options\.ports \?\? null/);
  assert.match(bootSrc, /await runtime\.boot\(\);/, 'bootPack6 boots through the runtime (which retires #boot-loading)');
  assert.doesNotMatch(bootSrc, /startRoP6\(/, 'bootPack6 must not bypass the runtime via a direct startRoP6 call');

  // Single ownership: Pack 6's startRoP6 owns gesture audio unlock and its
  // IndexedDB session store, so browser ports must do neither by default.
  // The defaults come first so explicit caller portOptions may override.
  assert.match(bootSrc, /media:\s*\{ unlockOnGesture: false,\s*\.\.\.\(options\.portOptions\?\.media \?\? \{\}\) \}/, 'media.unlockOnGesture defaults to false');
  assert.match(bootSrc, /storage:\s*\{ storageMode: 'memory',\s*\.\.\.\(options\.portOptions\?\.storage \?\? \{\}\) \}/, 'storage.storageMode defaults to memory');

  // Declaration-order constraint: no lifecycle listeners inside startRoP6.
  for (const ev of ['visibilitychange', 'pagehide', 'pageshow', 'freeze', 'resume']) {
    assert.doesNotMatch(hostSrc, new RegExp(`addEventListener\\(\\s*'${ev}'`), `startRoP6 adds no '${ev}' listener of its own`);
  }
});

test('ROP6_PLUGIN passes validatePackPlugin with the canonical Pack 6 descriptor', () => {
  assert.equal(validatePackPlugin(ROP6_PLUGIN), ROP6_PLUGIN);
  assert.equal(ROP6_DESCRIPTOR.id, 6);
  assert.equal(ROP6_PLUGIN.descriptor.id, 6);
  assert.equal(ROP6_PLUGIN.descriptor.slug, 'rop6');
  assert.deepEqual([...ROP6_PLUGIN.descriptor.audioBuses], ['bgm', 'sfx', 'voice']);
  assert.equal(ROP6_PLUGIN.descriptor.storageNamespace, 'roomofprey6.');
});

test('ROP6_PLUGIN.create unwraps hostOptions (shell + patchMode) from the runtime envelope', async () => {
  const mock = createMockPorts({ descriptor: ROP6_DESCRIPTOR });
  try {
    const stub = createStubShell();
    // No top-level patchMode: only the unwrapped hostOptions carries
    // 'strict-original', so a non-unwrapping boot would publish 'patched'
    // (the createPackPlugin wrapper default) instead.
    const instance = ROP6_PLUGIN.create(mock.ports, {
      hostOptions: { shell: stub.shell, patchMode: 'strict-original' },
    });
    try {
      assert.deepEqual(instance.getSnapshot(), { pack: 6, state: 'idle', ports: true }, 'snapshot is clean before boot');
      await instance.boot();
      assert.equal(stub.canvas.dataset.rop6PatchMode, 'strict-original', 'rememberRoP6BootOptions received the unwrapped hostOptions');
      assert.ok(stub.getIssueCount() >= 1, 'the stub shell from hostOptions was used');
      assert.ok(stub.notices.length >= 1, 'startRoP6 notified through the stub shell');
      assert.deepEqual(instance.getSnapshot(), { pack: 6, state: 'idle', ports: true }, 'snapshot is clean after boot');
      assert.equal(instance.step(), null);
      assert.equal(instance.paint(), null);
      assert.equal(instance.handleInput(), false);
      assert.equal(instance.onLifecycle(), null);
    } finally {
      instance.dispose();
    }
    assert.deepEqual(instance.getSnapshot(), { pack: 6, state: 'disposed', ports: true });
    instance.dispose();
  } finally {
    mock.dispose();
  }
});

test('Pack 6 through createPackRuntime with ROP6_PLUGIN retires #boot-loading', async () => {
  const mock = createMockPorts({ descriptor: ROP6_DESCRIPTOR });
  try {
    const bootLoading = installBootLoading(mock);
    const stub = createStubShell();
    const runtime = createPackRuntime({
      plugin: ROP6_PLUGIN,
      ports: mock.ports,
      win: mock.win,
      doc: mock.doc,
      options: { shell: stub.shell, search: '?game=6' },
    });
    try {
      const snapshot = await runtime.boot();
      assert.equal(snapshot.pack, 6);
      assert.equal(bootLoading.getRemoveCount(), 1, 'runtime boot removed #boot-loading exactly once');
      assert.equal(mock.doc.getElementById('boot-loading'), null, '#boot-loading is gone after Pack 6 runtime boot');
      assert.ok(stub.getIssueCount() >= 1, 'the hostOptions shell reached startRoP6');
    } finally {
      runtime.dispose();
    }
  } finally {
    mock.dispose();
  }
});

test('bootPack6 delegates to the runtime, retires #boot-loading, and disposes idempotently', async () => {
  const mock = createMockPorts({ descriptor: ROP6_DESCRIPTOR });
  try {
    const bootLoading = installBootLoading(mock);
    const stub = createStubShell();
    const handle = await bootPack6({
      ports: mock.ports,
      win: mock.win,
      doc: mock.doc,
      shell: stub.shell,
      search: '?game=6',
    });
    assert.equal(handle.pack, 6);
    assert.equal(handle.runtime.descriptor.id, 6);
    assert.equal(Object.isFrozen(handle), true);
    assert.equal(bootLoading.getRemoveCount(), 1, 'bootPack6 boot removed #boot-loading exactly once');
    assert.equal(mock.doc.getElementById('boot-loading'), null);
    handle.dispose();
    handle.dispose();
    assert.equal(handle.runtime.scope.disposed, true, 'runtime disposed exactly once');
  } finally {
    mock.dispose();
  }
});

test('bootPack6 browser-port defaults: memory storage and no media gesture unlock', async () => {
  const mock = createMockPorts({ descriptor: ROP6_DESCRIPTOR });
  try {
    const bootLoading = installBootLoading(mock);
    const stub = createStubShell();
    const handle = await bootPack6({ win: mock.win, doc: mock.doc, shell: stub.shell, search: '?game=6' });
    try {
      assert.equal(handle.runtime.ports.storage.status().mode, 'memory', 'no spurious IndexedDB connection from browser ports');
      assert.equal(handle.runtime.ports.media.snapshot().unlocked, false);
      mock.doc.dispatch('click', { isTrusted: true });
      mock.doc.dispatch('pointerup', { isTrusted: true });
      mock.doc.dispatch('keydown', { isTrusted: true });
      assert.equal(handle.runtime.ports.media.snapshot().unlocked, false, 'media port installed no gesture-unlock listener (Pack 6 owns unlock)');
      assert.equal(bootLoading.getRemoveCount(), 1, 'browser-port boot also retires #boot-loading');
      assert.equal(mock.doc.getElementById('boot-loading'), null);
    } finally {
      handle.dispose();
    }
  } finally {
    mock.dispose();
  }
});
