// @ts-check
/**
 * Canonical 8 Frozen Hexagonal Port factories & validators (`E5` §2.4,
 * `PORT_COMPLETION_PLAN` §3.1).
 *
 * Pure, browser-global-free contract module. Every port is a plain frozen
 * object validated at the host boundary (zero DI containers, zero classes,
 * zero per-frame allocation).
 */

import { PackError } from '../primitives/errors.js';

export const PORT_NAMES = Object.freeze([
  'host',
  'clock',
  'input',
  'audio',
  'storage',
  'render',
  'offline',
  'diag',
]);

const PORT_METHOD_SPECS = Object.freeze({
  host: Object.freeze([
    'fetchJson',
    'fetchBytes',
    'lockOrientation',
    'toggleFullscreen',
    'showFrameError',
    'hideFrameError',
    'setStatusText',
    'setLiveDialogue',
  ]),
  clock: Object.freeze(['now', 'requestFrame', 'cancelFrame', 'scheduleDeferred']),
  input: Object.freeze(['subscribe', 'toLogical', 'flushGestures', 'getFocusModality']),
  audio: Object.freeze(['play', 'stop', 'setBusVolume', 'setMuted', 'unlock', 'suspend', 'resume', 'snapshot']),
  storage: Object.freeze(['getItem', 'setItem', 'removeItem', 'flush', 'isQuotaError']),
  render: Object.freeze(['getPrimaryContext', 'createOffscreenSurface', 'decodeImage', 'present']),
  offline: Object.freeze(['request', 'readRecords', 'recordResult']),
  diag: Object.freeze(['publish', 'emitTrace']),
});

/**
 * @typedef {Readonly<{
 *   pack: Readonly<Record<string, any>>,
 *   inspect: boolean,
 *   searchParams: URLSearchParams,
 *   fetchJson: (relPath: string, opts?: Record<string, any>) => Promise<any>,
 *   fetchBytes: (relPath: string, opts?: Record<string, any>) => Promise<Uint8Array>,
 *   lockOrientation: (orientation: string) => Promise<boolean>,
 *   toggleFullscreen: () => Promise<boolean>,
 *   showFrameError: (message: string, recovery?: string) => void,
 *   hideFrameError: () => void,
 *   setStatusText: (text: string) => void,
 *   setLiveDialogue: (text: string) => void,
 *   spawnWorker?: (...args: any[]) => any,
 * }>} HostPort
 * @typedef {Readonly<{
 *   now: () => number,
 *   requestFrame: (cb: (nowMs: number) => void) => any,
 *   cancelFrame: (handle: any) => void,
 *   scheduleDeferred: (cb: () => void, delayMs?: number) => () => void,
 * }>} ClockPort
 * @typedef {Readonly<{
 *   subscribe: (listener: (ev: any) => void) => () => void,
 *   toLogical: (clientX: number, clientY: number) => { x: number, y: number } | null,
 *   flushGestures: () => void,
 *   getFocusModality: () => string,
 * }>} InputPort
 * @typedef {Readonly<{
 *   play: (bus: string, trackKey: string, opts?: Record<string, any>) => void,
 *   stop: (bus: string) => void,
 *   setBusVolume: (bus: string, level01: number) => void,
 *   setMuted: (nextMuted: boolean) => void,
 *   unlock: () => void,
 *   suspend: () => void,
 *   resume: () => void,
 *   snapshot: () => Readonly<Record<string, any>>,
 * }>} AudioPort
 * @typedef {Readonly<{
 *   getState: () => any,
 *   subscribe: (listener: (state: any) => void) => () => void,
 *   retry: () => any,
 * }>} StorageAccountPort
 * @typedef {Readonly<{
 *   getItem: (key: string) => string | null,
 *   setItem: (key: string, value: string) => void,
 *   removeItem: (key: string) => void,
 *   flush: () => Promise<void>,
 *   isQuotaError: (err: unknown) => boolean,
 *   account?: StorageAccountPort,
 * }>} StoragePort
 * @typedef {Readonly<{
 *   logicalWidth: number,
 *   logicalHeight: number,
 *   getPrimaryContext: () => CanvasRenderingContext2D,
 *   createOffscreenSurface: (width: number, height: number) => any,
 *   decodeImage: (bytes: Uint8Array, mime?: string) => Promise<any>,
 *   present: (meta?: Record<string, any>) => void,
 * }>} RenderPort
 * @typedef {Readonly<{
 *   request: (...args: any[]) => any,
 *   readRecords: (...args: any[]) => any,
 *   recordResult: (...args: any[]) => any,
 * }>} OfflineServicePort
 * @typedef {Readonly<{
 *   enabled: boolean,
 *   publish: (key: string, value: unknown) => void,
 *   emitTrace: (event: string, data?: unknown) => void,
 * }>} DiagnosticPort
 * @typedef {Readonly<{
 *   host: HostPort,
 *   clock: ClockPort,
 *   input: InputPort,
 *   audio: AudioPort,
 *   storage: StoragePort,
 *   render: RenderPort,
 *   offline: OfflineServicePort,
 *   diag: DiagnosticPort,
 * }>} HostPorts
 */

/**
 * @param {unknown} value
 * @param {string} portName
 */
function assertObject(value, portName) {
  if (!value || typeof value !== 'object') {
    throw new PackError('PORT_INVALID', `${portName} port must be an object`, {
      detail: { port: portName },
    });
  }
}

function assertMethods(port, portName, methods) {
  for (const name of methods) {
    if (typeof port[name] !== 'function') {
      throw new PackError('PORT_INVALID', `${portName} port missing required method '${name}'`, {
        detail: { port: portName, method: name },
      });
    }
  }
}

/**
 * @param {Record<string, any>} port
 * @returns {HostPort}
 */
export function validateHostPort(port) {
  assertObject(port, 'host');
  if (!port.pack || typeof port.pack !== 'object') {
    throw new PackError('PORT_INVALID', 'host port requires frozen pack descriptor', {
      detail: { port: 'host', field: 'pack' },
    });
  }
  if (typeof port.inspect !== 'boolean') {
    throw new PackError('PORT_INVALID', 'host port requires boolean inspect flag', {
      detail: { port: 'host', field: 'inspect' },
    });
  }
  if (!(port.searchParams instanceof URLSearchParams)) {
    throw new PackError('PORT_INVALID', 'host port requires URLSearchParams searchParams', {
      detail: { port: 'host', field: 'searchParams' },
    });
  }
  assertMethods(port, 'host', PORT_METHOD_SPECS.host);
  if (port.spawnWorker !== undefined && port.spawnWorker !== null && typeof port.spawnWorker !== 'function') {
    throw new PackError('PORT_INVALID', 'host port spawnWorker must be a function when provided', {
      detail: { port: 'host', field: 'spawnWorker' },
    });
  }
  return /** @type {HostPort} */ (port);
}

/**
 * @param {Record<string, any>} impl
 * @returns {HostPort}
 */
export function createHostPort(impl) {
  validateHostPort(impl);
  /** @type {Record<string, any>} */
  const port = {
    pack: impl.pack,
    inspect: impl.inspect,
    searchParams: impl.searchParams,
    fetchJson: impl.fetchJson,
    fetchBytes: impl.fetchBytes,
    lockOrientation: impl.lockOrientation,
    toggleFullscreen: impl.toggleFullscreen,
    showFrameError: impl.showFrameError,
    hideFrameError: impl.hideFrameError,
    setStatusText: impl.setStatusText,
    setLiveDialogue: impl.setLiveDialogue,
  };
  if (typeof impl.spawnWorker === 'function') port.spawnWorker = impl.spawnWorker;
  return /** @type {HostPort} */ (Object.freeze(port));
}

/**
 * @param {Record<string, any>} port
 * @returns {ClockPort}
 */
export function validateClockPort(port) {
  assertObject(port, 'clock');
  assertMethods(port, 'clock', PORT_METHOD_SPECS.clock);
  return /** @type {ClockPort} */ (port);
}

/**
 * @param {Record<string, any>} impl
 * @returns {ClockPort}
 */
export function createClockPort(impl) {
  validateClockPort(impl);
  return Object.freeze({
    now: impl.now,
    requestFrame: impl.requestFrame,
    cancelFrame: impl.cancelFrame,
    scheduleDeferred: impl.scheduleDeferred,
  });
}

/**
 * @param {Record<string, any>} port
 * @returns {InputPort}
 */
export function validateInputPort(port) {
  assertObject(port, 'input');
  assertMethods(port, 'input', PORT_METHOD_SPECS.input);
  return /** @type {InputPort} */ (port);
}

/**
 * @param {Record<string, any>} impl
 * @returns {InputPort}
 */
export function createInputPort(impl) {
  validateInputPort(impl);
  return Object.freeze({
    subscribe: impl.subscribe,
    toLogical: impl.toLogical,
    flushGestures: impl.flushGestures,
    getFocusModality: impl.getFocusModality,
  });
}

/**
 * @param {Record<string, any>} port
 * @returns {AudioPort}
 */
export function validateAudioPort(port) {
  assertObject(port, 'audio');
  assertMethods(port, 'audio', PORT_METHOD_SPECS.audio);
  return /** @type {AudioPort} */ (port);
}

/**
 * @param {Record<string, any>} impl
 * @returns {AudioPort}
 */
export function createAudioPort(impl) {
  validateAudioPort(impl);
  return Object.freeze({
    play: impl.play,
    stop: impl.stop,
    setBusVolume: impl.setBusVolume,
    setMuted: impl.setMuted,
    unlock: impl.unlock,
    suspend: impl.suspend,
    resume: impl.resume,
    snapshot: impl.snapshot,
  });
}

/**
 * @param {Record<string, any>} port
 * @returns {StoragePort}
 */
export function validateStoragePort(port) {
  assertObject(port, 'storage');
  assertMethods(port, 'storage', PORT_METHOD_SPECS.storage);
  if (port.account !== undefined && port.account !== null) {
    assertObject(port.account, 'storage.account');
    assertMethods(port.account, 'storage.account', ['getState', 'subscribe', 'retry']);
  }
  return /** @type {StoragePort} */ (port);
}

/**
 * @param {Record<string, any>} impl
 * @returns {StoragePort}
 */
export function createStoragePort(impl) {
  validateStoragePort(impl);
  /** @type {Record<string, any>} */
  const port = {
    getItem: impl.getItem,
    setItem: impl.setItem,
    removeItem: impl.removeItem,
    flush: impl.flush,
    isQuotaError: impl.isQuotaError,
  };
  if (impl.account) {
    port.account = Object.freeze({
      getState: impl.account.getState,
      subscribe: impl.account.subscribe,
      retry: impl.account.retry,
    });
  }
  return /** @type {StoragePort} */ (Object.freeze(port));
}

/**
 * @param {Record<string, any>} port
 * @returns {RenderPort}
 */
export function validateRenderPort(port) {
  assertObject(port, 'render');
  if (!Number.isInteger(port.logicalWidth) || port.logicalWidth <= 0) {
    throw new PackError('PORT_INVALID', 'render port requires positive integer logicalWidth', {
      detail: { port: 'render', field: 'logicalWidth' },
    });
  }
  if (!Number.isInteger(port.logicalHeight) || port.logicalHeight <= 0) {
    throw new PackError('PORT_INVALID', 'render port requires positive integer logicalHeight', {
      detail: { port: 'render', field: 'logicalHeight' },
    });
  }
  assertMethods(port, 'render', PORT_METHOD_SPECS.render);
  return /** @type {RenderPort} */ (port);
}

/**
 * @param {Record<string, any>} impl
 * @returns {RenderPort}
 */
export function createRenderPort(impl) {
  validateRenderPort(impl);
  return Object.freeze({
    logicalWidth: impl.logicalWidth,
    logicalHeight: impl.logicalHeight,
    getPrimaryContext: impl.getPrimaryContext,
    createOffscreenSurface: impl.createOffscreenSurface,
    decodeImage: impl.decodeImage,
    present: impl.present,
  });
}

/**
 * @param {Record<string, any>} port
 * @returns {OfflineServicePort}
 */
export function validateOfflineServicePort(port) {
  assertObject(port, 'offline');
  assertMethods(port, 'offline', PORT_METHOD_SPECS.offline);
  return /** @type {OfflineServicePort} */ (port);
}

/**
 * @param {Record<string, any>} impl
 * @returns {OfflineServicePort}
 */
export function createOfflineServicePort(impl) {
  validateOfflineServicePort(impl);
  return Object.freeze({
    request: impl.request,
    readRecords: impl.readRecords,
    recordResult: impl.recordResult,
  });
}

/**
 * @param {Record<string, any>} port
 * @returns {DiagnosticPort}
 */
export function validateDiagnosticPort(port) {
  assertObject(port, 'diag');
  if (typeof port.enabled !== 'boolean') {
    throw new PackError('PORT_INVALID', 'diag port requires boolean enabled flag', {
      detail: { port: 'diag', field: 'enabled' },
    });
  }
  assertMethods(port, 'diag', PORT_METHOD_SPECS.diag);
  return /** @type {DiagnosticPort} */ (port);
}

/**
 * @param {Record<string, any>} impl
 * @returns {DiagnosticPort}
 */
export function createDiagnosticPort(impl) {
  validateDiagnosticPort(impl);
  return Object.freeze({
    enabled: impl.enabled,
    publish: impl.publish,
    emitTrace: impl.emitTrace,
  });
}

/**
 * Zero-cost disabled diagnostic port (single no-op for normal play).
 * @returns {DiagnosticPort}
 */
export function createNoopDiagnosticPort() {
  return Object.freeze({
    enabled: false,
    publish() {},
    emitTrace() {},
  });
}

/**
 * Validate a full 8-port `HostPorts` struct without copying.
 * @param {Record<string, any>} ports
 * @returns {HostPorts}
 */
export function validateHostPorts(ports) {
  assertObject(ports, 'HostPorts');
  validateHostPort(ports.host);
  validateClockPort(ports.clock);
  validateInputPort(ports.input);
  validateAudioPort(ports.audio);
  validateStoragePort(ports.storage);
  validateRenderPort(ports.render);
  validateOfflineServicePort(ports.offline);
  validateDiagnosticPort(ports.diag);
  return /** @type {HostPorts} */ (ports);
}

/**
 * Construct and deep-freeze a complete 8-port `HostPorts` bundle.
 * @param {Record<string, any>} parts
 * @returns {HostPorts}
 */
export function createHostPorts(parts) {
  assertObject(parts, 'HostPorts');
  return Object.freeze({
    host: createHostPort(parts.host),
    clock: createClockPort(parts.clock),
    input: createInputPort(parts.input),
    audio: createAudioPort(parts.audio),
    storage: createStoragePort(parts.storage),
    render: createRenderPort(parts.render),
    offline: createOfflineServicePort(parts.offline),
    diag: createDiagnosticPort(parts.diag),
  });
}
