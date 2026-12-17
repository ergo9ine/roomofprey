// @ts-check
/**
 * Real Pack 5 host fixtures for the Wave 1 Step 1B tests.
 *
 * Boots `ROP5_PLUGIN` through `createPackRuntime` over `createMockPorts`
 * while the net port reads the genuine staged `public/assets5/` bytes. The
 * clock stays the mock clock, so the 33 ms loop is deterministic.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ROP5_DESCRIPTOR, ROP5_PLUGIN } from '../../src/packs/rop5/index.js';
import { createPackRuntime } from '../../src/runtime/runtime.js';
import { createRuntimePorts } from '../../src/runtime/ports.js';
import { createMockPorts } from './runtime-mock-ports.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const ASSETS5 = path.join(ROOT, 'public', 'assets5');

/** @param {string} rel @returns {Promise<any>} */
export async function diskFetchJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ASSETS5, String(rel)), 'utf8'));
}

/** @param {string} rel @returns {Promise<Uint8Array>} */
export async function diskFetchBytes(rel) {
  return new Uint8Array(fs.readFileSync(path.join(ASSETS5, String(rel))));
}

/**
 * @param {{
 *   rect?: { width?: number, height?: number },
 *   hidden?: boolean,
 *   fonts?: any,
 *   storageMode?: string,
 *   bytesFallback?: boolean,
 * }} [options]
 * @returns {any}
 */
export function createRoP5HostPorts(options = {}) {
  const rect = {
    width: Number.isInteger(options.rect?.width) ? Number(options.rect.width) : 960,
    height: Number.isInteger(options.rect?.height) ? Number(options.rect.height) : 640,
  };
  const mock = createMockPorts({
    descriptor: ROP5_DESCRIPTOR,
    rect,
    storageMode: options.storageMode ?? 'memory',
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
 *   fonts?: any,
 *   storageMode?: string,
 *   runtimeOptions?: Record<string, any>,
 *   bootPack?: typeof ROP5_PLUGIN,
 * }} [options]
 * @returns {Promise<{ runtime: any, mock: any, ports: any, handle: any }>}
 */
export async function bootRoP5Host(options = {}) {
  const { mock, ports } = createRoP5HostPorts(options);
  const runtime = createPackRuntime({
    plugin: options.bootPack ?? ROP5_PLUGIN,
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
  await runtime.boot();
  return { runtime, mock, ports, handle: runtime.getSnapshot() };
}
