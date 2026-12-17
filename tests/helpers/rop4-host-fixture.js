// @ts-check
/**
 * Real Pack 4 host fixtures for the Wave 1 Step 1C tests.
 *
 * Boots `ROP4_PLUGIN` through `createPackRuntime` over `createMockPorts`
 * while the net port reads the genuine staged `public/assets4/` bytes. The
 * clock stays the mock clock, so the runtime kernel's scheduling is
 * deterministic.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ROP4_DESCRIPTOR, ROP4_PLUGIN } from '../../src/packs/rop4/index.js';
import { createPackRuntime } from '../../src/runtime/runtime.js';
import { createRuntimePorts } from '../../src/runtime/ports.js';
import { createMockPorts } from './runtime-mock-ports.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const ASSETS4 = path.join(ROOT, 'public', 'assets4');

/** @param {string} rel @returns {Promise<any>} */
export async function diskFetchJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ASSETS4, String(rel)), 'utf8'));
}

/** @param {string} rel @returns {Promise<Uint8Array>} */
export async function diskFetchBytes(rel) {
  return new Uint8Array(fs.readFileSync(path.join(ASSETS4, String(rel))));
}

/**
 * @param {{
 *   rect?: { width?: number, height?: number },
 *   hidden?: boolean,
 *   storageMode?: string,
 *   storageSeed?: Record<string, string>,
 *   fonts?: any,
 * }} [options]
 * @returns {any}
 */
export function createRop4HostPorts(options = {}) {
  const rect = {
    width: Number.isInteger(options.rect?.width) ? Number(options.rect.width) : 400,
    height: Number.isInteger(options.rect?.height) ? Number(options.rect.height) : 240,
  };
  const mock = createMockPorts({
    descriptor: ROP4_DESCRIPTOR,
    rect,
    storageMode: options.storageMode ?? 'memory',
    storageSeed: options.storageSeed ?? {},
  });
  if (options.hidden === true) {
    mock.doc.hidden = true;
    mock.doc.visibilityState = 'hidden';
  }
  if (options.fonts !== undefined) mock.doc.fonts = options.fonts;
  const base = mock.ports;
  const net = {
    ...base.net,
    fetchJson: diskFetchJson,
    fetchBytes: diskFetchBytes,
    loadFonts: async (/** @type {any} */ fonts) => (Array.isArray(fonts) ? fonts : [fonts]),
  };
  const ports = createRuntimePorts({
    media: base.media,
    input: base.input,
    surface: base.surface,
    storage: base.storage,
    net,
    diag: base.diag,
  });
  return { mock, ports };
}

/**
 * @param {{
 *   rect?: { width?: number, height?: number },
 *   hidden?: boolean,
 *   storageMode?: string,
 *   storageSeed?: Record<string, string>,
 *   fonts?: any,
 *   runtimeOptions?: Record<string, any>,
 *   bootPack?: typeof ROP4_PLUGIN,
 * }} [options]
 * @returns {Promise<{ runtime: any, mock: any, ports: any, handle: any }>}
 */
export async function bootRop4Host(options = {}) {
  const { mock, ports } = createRop4HostPorts(options);
  // The port-4 front-end mirror predates the runtime kernel and reads the page
  // globals; point them at the same injected document/window for this boot and
  // restore them on teardown.
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  globalThis.document = mock.doc;
  globalThis.window = mock.win;
  const restoreGlobals = () => {
    if (globalThis.document === mock.doc) globalThis.document = prevDoc;
    if (globalThis.window === mock.win) globalThis.window = prevWin;
  };
  try {
    const runtime = createPackRuntime({
      plugin: options.bootPack ?? ROP4_PLUGIN,
      ports,
      win: mock.win,
      doc: mock.doc,
      options: {
        now: mock.clock.now,
        requestFrame: mock.clock.requestFrame,
        cancelFrame: mock.clock.cancelFrame,
        ...(options.runtimeOptions ?? {}),
      },
    });
    runtime.scope.addCleanup(restoreGlobals);
    await runtime.boot();
    return { runtime, mock, ports, handle: runtime.getSnapshot() };
  } catch (error) {
    restoreGlobals();
    throw error;
  }
}
