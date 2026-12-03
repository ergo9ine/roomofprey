// Consolidated unit suite (1 source file): tests/unit/rop1/rop1-qa-host.test.js
import { driveEdgeToMap, investigateWorldLegal, nativeBagOpen } from '../../headless/routes.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** Strict-idle canaries for the headless route drivers (no browser).
 *
 * Round-3 review (orchestrator ruling for S18-01): the strip-digit countdown
 * reader (a62c86fcf) stays, but the seven shared helper commits that made
 * the routes drain stray waits are reverted. This file pins the restored
 * strict behaviour by driving the REAL helpers in tests/headless/routes.mjs
 * through fake pages: a wait the route never asked for (a dialogue raised
 * by movement itself, a dialogue that opens at room idle with no input, a
 * dropped notebook key at room idle) must fail the old loud assert instead
 * of being acknowledged blindly. The headless helpers have no native
 * function (test harness only); the native citation for the kept reader
 * lives in tests/ending0-countdown-reader.test.js (GameFrame_drawTimer
 * 0x3d240). No scratch/ access here: the fake pages are self-contained.
 */

/** Inspector + game element document backing the edge/investigate fakes. */
function edgeDocument(snap, hooks) {
  return {
    getElementById: (id) => {
      if (id === 'inspector') {
        hooks.onInspectorRead();
        return {
          querySelector: () => ({ textContent: JSON.stringify(snap) }),
          textContent: '',
        };
      }
      if (id === 'status') return { textContent: '' };
      if (id === 'game') return { scrollIntoView() {}, focus() {} };
      return null;
    },
    querySelector: () => null,
    body: { focus() {} },
  };
}

function withDocument(doc, fn, arg) {
  const previous = globalThis.document;
  globalThis.document = doc;
  try {
    return fn(arg);
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
}

/** Fake page for driveEdgeToMap / investigateWorldLegal.
 * mode 'edge': the 2nd ArrowDown opens a dialogue (movement-raised wait).
 * mode 'idle': a dialogue opens by itself on the first inspector read.
 */
function edgeFakePage(mode) {
  const snap = {
    mapId: 10, funcId: null, pc: null, wait: null, queue: [],
    pendingRequest: null, pendingLoader: null, pendingMapId: null,
    error: null, dialogue: null, popup: null, edgeMap: [0, 7, 0, 0],
    viewport: { dims: { h: 300 } }, cursor: { x: 100, y: 200 },
    camera: { x: 0, y: 0 }, inventory: [], useData: [0, 0, 0],
  };
  let downs = 0;
  let enters = 0;
  let spontaneous = 0;
  const hooks = {
    onInspectorRead: () => {
      if (mode === 'idle' && spontaneous === 0 && snap.wait === null && enters === 0) {
        snap.wait = 'dialogue';
        snap.funcId = 99;
        snap.dialogue = { profileId: 1, textId: 777 };
      }
      spontaneous += 1;
    },
  };
  const doc = edgeDocument(snap, hooks);
  return {
    stats: () => ({ downs, enters, mapId: snap.mapId }),
    evaluate: async (fn, arg) => withDocument(doc, fn, arg),
    keyboard: {
      press: async (key) => {
        if (key === 'ArrowDown') {
          downs += 1;
          snap.cursor = { ...snap.cursor, y: Math.min(299, snap.cursor.y + 30) };
          if (mode === 'edge' && downs === 2) {
            snap.wait = 'dialogue';
            snap.funcId = 99;
            snap.dialogue = { profileId: 1, textId: 777 };
          }
        } else if (key === 'Enter') {
          enters += 1;
          snap.wait = null;
          snap.funcId = null;
          snap.dialogue = null;
        } else if (key === 'Numpad5') {
          snap.mapId = 7;
        }
      },
      down: async () => {},
      up: async () => {},
    },
    click: async () => {},
    mouse: { click: async () => {} },
    waitForTimeout: (ms) => new Promise((resolve) => setTimeout(resolve, Math.min(ms, 20))),
  };
}

/** Fake page for nativeBagOpen: room always idle, first 'i' dropped. */
function bagFakePage() {
  let iPresses = 0;
  let open = false;
  const idleSnap = {
    mapId: 5, funcId: null, pc: null, wait: null, queue: [],
    pendingRequest: null, pendingLoader: null, pendingMapId: null, error: null,
  };
  const attrs = {
    'data-menu-epoch': '1', 'data-menu-rev': '1',
    'data-paint-epoch': '1', 'data-paint-rev': '1', 'data-paint-seq': '1',
  };
  const slots = Array.from({ length: 15 }, () => ({}));
  const layer = {
    get hidden() { return !open; },
    querySelectorAll: (sel) => (open && sel.includes('"slot"') ? slots : []),
    getAttribute: (key) => attrs[key] ?? null,
  };
  const doc = {
    getElementById: (id) => {
      if (id === 'native-menu-layer') return layer;
      if (id === 'inspector') {
        return {
          querySelector: () => ({ textContent: JSON.stringify(idleSnap) }),
          textContent: '',
        };
      }
      if (id === 'status') return { textContent: '' };
      return null;
    },
    querySelector: () => null,
  };
  return {
    stats: () => ({ iPresses, open }),
    evaluate: async (fn, arg) => withDocument(doc, fn, arg),
    keyboard: {
      press: async (key) => {
        if (key !== 'i') return;
        iPresses += 1;
        if (iPresses === 1) return; // dropped at room idle
        open = true;
      },
      down: async () => {},
      up: async () => {},
    },
    click: async () => {},
    waitForTimeout: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  };
}

function fakeCtx(page) {
  const records = [];
  return { page, records, ctx: { page, record: (entry) => records.push(entry) } };
}

test('driveEdgeToMap fails loudly when DOWN movement itself opens a dialogue', async () => {
  const page = edgeFakePage('edge');
  const { ctx } = fakeCtx(page);
  await assert.rejects(
    driveEdgeToMap(ctx, 7, 'strict-edge', 10),
    /room busy during edge move \(wait=dialogue\)/,
  );
  assert.equal(page.stats().enters, 0, 'no Enter ack is sent to the movement-raised wait');
});

test('investigateWorldLegal fails loudly when a dialogue opens at room idle', async () => {
  const page = edgeFakePage('idle');
  const { ctx } = fakeCtx(page);
  await assert.rejects(
    investigateWorldLegal(ctx, { mapId: 10, world: { x: 99, y: 99 } }, 'strict-inv'),
    /room must be idle/,
  );
  assert.equal(page.stats().enters, 0, 'no Enter ack is sent to the spontaneous wait');
});

test('nativeBagOpen does not retry a dropped notebook key at room idle', async () => {
  const page = bagFakePage();
  const { ctx } = fakeCtx(page);
  await assert.rejects(
    nativeBagOpen(ctx, 'strict-bag'),
    /timeout waiting for strict-bag native notebook open/,
  );
  assert.equal(page.stats().iPresses, 1, 'the notebook key is pressed exactly once');
});

test('route helpers carry no stray-wait drain helpers', () => {
  const routesSource = fs.readFileSync(
    new URL('./headless/routes.mjs', __TESTS_URL), 'utf8',
  );
  assert.ok(!/drainIfStray|nativeBagPreIdle|nativeBagOpenRetry|investigatePreIdle|edgePreIdle|pre-idle/.test(routesSource),
    'routes.mjs must not drain stray waits before idle asserts');
  const helpersSource = fs.readFileSync(
    new URL('./headless/helpers.mjs', __TESTS_URL), 'utf8',
  );
  const start = helpersSource.indexOf('export function snapshotIdle');
  assert.ok(start >= 0, 'snapshotIdle defined in helpers.mjs');
  const body = helpersSource.slice(start, start + 800);
  assert.ok(!/pendingLoader|pendingMapId/.test(body),
    'snapshotIdle must not exclude queued map loads');
});
