// @ts-check
/**
 * Six frozen runtime port contracts for the shared browser hosts
 * (`E5` §2.4, Rewrite Wave 1 Step 1A).
 *
 * Pure, browser-global-free contract module. Every port is a plain frozen
 * object validated at the host boundary (zero DI containers, zero classes,
 * zero per-frame allocation). The storage port is strictly offline: cloud /
 * account capabilities never ride on this bundle.
 */

import { PackError } from '../platform/primitives/errors.js';

export const RUNTIME_PORT_NAMES = Object.freeze(['media', 'input', 'surface', 'storage', 'net', 'diag']);

const MEDIA_METHODS = Object.freeze([
  'acquireChannel',
  'createElement',
  'unlock',
  'suspend',
  'resume',
  'setMuted',
  'isMuted',
  'vibrate',
  'snapshot',
  'dispose',
]);

const INPUT_METHODS = Object.freeze([
  'projectClientPoint',
  'bindGestureBoundary',
  'subscribe',
  'isEditableTarget',
  'isPlainEscape',
  'isPrimaryButton',
  'dispose',
]);

const SURFACE_METHODS = Object.freeze([
  'getContext2d',
  'getLogicalSize',
  'setLogicalSize',
  'syncBackingSize',
  'getBoundingRect',
  'createDrawable',
  'createOffscreenSurface',
  'observeLayout',
  'lockOrientation',
  'toggleFullscreen',
  'installFirstGestureImmersive',
  'setDataset',
  'deleteDataset',
  'getDataset',
  'dispose',
]);

const STORAGE_METHODS = Object.freeze([
  'getItem',
  'setItem',
  'removeItem',
  'keys',
  'key',
  'flush',
  'close',
  'status',
  'isQuotaError',
]);

const NET_METHODS = Object.freeze([
  'resolveUrl',
  'fetchJson',
  'fetchBytes',
  'loadFonts',
  'openExternalUrl',
  'navigateToSelector',
]);

const DIAG_METHODS = Object.freeze([
  'setStatus',
  'setLiveDialogue',
  'showFrameError',
  'hideFrameError',
  'reportError',
  'mountStorageNotice',
  'clearStorageNotice',
  'mountInspectShell',
  'publish',
  'emitTrace',
]);

/**
 * @typedef {Readonly<{
 *   acquireChannel: (domId: string, opts?: Record<string, any>) => any,
 *   createElement: (src: string) => any,
 *   unlock: () => void,
 *   suspend: () => void,
 *   resume: () => void,
 *   setMuted: (nextMuted: boolean) => void,
 *   isMuted: () => boolean,
 *   vibrate: (ms: number) => void,
 *   snapshot: () => Readonly<Record<string, any>>,
 *   dispose: () => void,
 *   hooks?: Record<string, any>,
 * }>} MediaChannelPort
 * @typedef {Readonly<{
 *   projectClientPoint: (event: any, logicalW?: number, logicalH?: number) => { x: number, y: number } | null,
 *   bindGestureBoundary: (options?: Record<string, any>) => { flush: () => void },
 *   subscribe: (listener: (event: any) => void) => () => void,
 *   isEditableTarget: (target: any) => boolean,
 *   isPlainEscape: (event: any) => boolean,
 *   isPrimaryButton: (event: any) => boolean,
 *   dispose: () => void,
 * }>} InputPort
 * @typedef {Readonly<{
 *   canvas: any,
 *   getContext2d: () => any,
 *   getLogicalSize: () => Readonly<{ width: number, height: number }>,
 *   setLogicalSize: (width: number, height: number) => void,
 *   syncBackingSize: () => Readonly<{ width: number, height: number }>,
 *   getBoundingRect: () => any,
 *   createDrawable: (spec?: { w?: number, h?: number, rgba?: any }) => any,
 *   createOffscreenSurface: (width: number, height: number) => any,
 *   observeLayout: (onChange: () => void) => any,
 *   lockOrientation: () => Promise<boolean>,
 *   toggleFullscreen: (opts?: Record<string, any>) => any,
 *   installFirstGestureImmersive: (opts?: Record<string, any>) => boolean,
 *   setDataset: (key: string, value: any) => void,
 *   deleteDataset: (key: string) => void,
 *   getDataset: (key: string) => string | undefined,
 *   dispose: () => void,
 * }>} SurfacePort
 * @typedef {Readonly<{
 *   ready: PromiseLike<any>,
 *   length: number,
 *   getItem: (key: string, opts?: { throwOnError?: boolean }) => string | null,
 *   setItem: (key: string, value: string) => any,
 *   removeItem: (key: string) => any,
 *   keys: () => string[],
 *   key: (index: number) => string | null,
 *   flush: () => Promise<void>,
 *   close: () => void,
 *   status: () => Readonly<Record<string, any>>,
 *   isQuotaError: (err: unknown) => boolean,
 * }>} StoragePort
 * @typedef {Readonly<{
 *   dataBase: string,
 *   resolveUrl: (relPath: string) => string,
 *   fetchJson: (relPath: string, opts?: Record<string, any>) => Promise<any>,
 *   fetchBytes: (relPath: string, opts?: Record<string, any>) => Promise<Uint8Array>,
 *   loadFonts: (fonts: any, probe?: ((ok: boolean) => void) | null) => Promise<any[]>,
 *   openExternalUrl: (url: string, kind?: string) => any,
 *   navigateToSelector: () => boolean,
 * }>} AssetNetPort
 * @typedef {{ diagnosticOnly?: boolean }} DiagnosticReportOptions
 * @typedef {Readonly<{
 *   inspect: boolean,
 *   setStatus: (text: string) => void,
 *   setLiveDialogue: (text: string) => void,
 *   showFrameError: (title: string, detail?: any) => boolean,
 *   hideFrameError: () => boolean,
 *   reportError: (error: unknown, token?: number, options?: DiagnosticReportOptions) => void,
 *   mountStorageNotice: (id: string, message: string) => any,
 *   clearStorageNotice: (id: string) => boolean,
 *   mountInspectShell: (id: string, attrName: string) => any,
 *   publish: (key: string, value: unknown) => void,
 *   emitTrace: (event: string, data?: unknown) => void,
 * }>} DiagnosticPort
 * @typedef {Readonly<{
 *   media: MediaChannelPort,
 *   input: InputPort,
 *   surface: SurfacePort,
 *   storage: StoragePort,
 *   net: AssetNetPort,
 *   diag: DiagnosticPort,
 * }>} RuntimePorts
 */

/**
 * @param {unknown} value
 * @param {string} portName
 * @returns {void}
 */
function assertObject(value, portName) {
  if (!value || typeof value !== 'object') {
    throw new PackError('PORT_INVALID', `${portName} port must be an object`, {
      detail: { port: portName },
    });
  }
}

/**
 * @param {Record<string, any>} port
 * @param {string} portName
 * @param {readonly string[]} methods
 * @returns {void}
 */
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
 * @returns {MediaChannelPort}
 */
export function validateMediaPort(port) {
  assertObject(port, 'media');
  assertMethods(port, 'media', MEDIA_METHODS);
  if (port.hooks !== undefined && port.hooks !== null && typeof port.hooks !== 'object') {
    throw new PackError('PORT_INVALID', 'media port hooks must be an object when provided', {
      detail: { port: 'media', field: 'hooks' },
    });
  }
  return /** @type {MediaChannelPort} */ (port);
}

/**
 * @param {Record<string, any>} impl
 * @returns {MediaChannelPort}
 */
export function createMediaPort(impl) {
  validateMediaPort(impl);
  /** @type {Record<string, any>} */
  const port = {
    acquireChannel: impl.acquireChannel,
    createElement: impl.createElement,
    unlock: impl.unlock,
    suspend: impl.suspend,
    resume: impl.resume,
    setMuted: impl.setMuted,
    isMuted: impl.isMuted,
    vibrate: impl.vibrate,
    snapshot: impl.snapshot,
    dispose: impl.dispose,
  };
  if (impl.hooks) port.hooks = impl.hooks;
  return /** @type {MediaChannelPort} */ (Object.freeze(port));
}

/**
 * @param {Record<string, any>} port
 * @returns {InputPort}
 */
export function validateInputPort(port) {
  assertObject(port, 'input');
  assertMethods(port, 'input', INPUT_METHODS);
  return /** @type {InputPort} */ (port);
}

/**
 * @param {Record<string, any>} impl
 * @returns {InputPort}
 */
export function createInputPort(impl) {
  validateInputPort(impl);
  return /** @type {InputPort} */ (Object.freeze({
    projectClientPoint: impl.projectClientPoint,
    bindGestureBoundary: impl.bindGestureBoundary,
    subscribe: impl.subscribe,
    isEditableTarget: impl.isEditableTarget,
    isPlainEscape: impl.isPlainEscape,
    isPrimaryButton: impl.isPrimaryButton,
    dispose: impl.dispose,
  }));
}

/**
 * @param {Record<string, any>} port
 * @returns {SurfacePort}
 */
export function validateSurfacePort(port) {
  assertObject(port, 'surface');
  if (!('canvas' in port) || !(port.canvas === null || typeof port.canvas === 'object')) {
    throw new PackError('PORT_INVALID', 'surface port requires a canvas element or null', {
      detail: { port: 'surface', field: 'canvas' },
    });
  }
  assertMethods(port, 'surface', SURFACE_METHODS);
  return /** @type {SurfacePort} */ (port);
}

/**
 * @param {Record<string, any>} impl
 * @returns {SurfacePort}
 */
export function createSurfacePort(impl) {
  validateSurfacePort(impl);
  return /** @type {SurfacePort} */ (Object.freeze({
    canvas: impl.canvas,
    getContext2d: impl.getContext2d,
    getLogicalSize: impl.getLogicalSize,
    setLogicalSize: impl.setLogicalSize,
    syncBackingSize: impl.syncBackingSize,
    getBoundingRect: impl.getBoundingRect,
    createDrawable: impl.createDrawable,
    createOffscreenSurface: impl.createOffscreenSurface,
    observeLayout: impl.observeLayout,
    lockOrientation: impl.lockOrientation,
    toggleFullscreen: impl.toggleFullscreen,
    installFirstGestureImmersive: impl.installFirstGestureImmersive,
    setDataset: impl.setDataset,
    deleteDataset: impl.deleteDataset,
    getDataset: impl.getDataset,
    dispose: impl.dispose,
  }));
}

/**
 * @param {Record<string, any>} port
 * @returns {StoragePort}
 */
export function validateStoragePort(port) {
  assertObject(port, 'storage');
  if (port.account !== undefined && port.account !== null) {
    throw new PackError('PORT_INVALID', 'storage port is offline-only and must not carry account');
  }
  if (!port.ready || typeof port.ready.then !== 'function') {
    throw new PackError('PORT_INVALID', 'storage port requires a ready promise', {
      detail: { port: 'storage', field: 'ready' },
    });
  }
  if (typeof port.length !== 'number') {
    throw new PackError('PORT_INVALID', 'storage port requires a numeric length', {
      detail: { port: 'storage', field: 'length' },
    });
  }
  assertMethods(port, 'storage', STORAGE_METHODS);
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
    ready: impl.ready,
    getItem: impl.getItem,
    setItem: impl.setItem,
    removeItem: impl.removeItem,
    keys: impl.keys,
    key: impl.key,
    flush: impl.flush,
    close: impl.close,
    status: impl.status,
    isQuotaError: impl.isQuotaError,
  };
  Object.defineProperty(port, 'length', {
    enumerable: true,
    get: () => impl.length,
  });
  return /** @type {StoragePort} */ (Object.freeze(port));
}

/**
 * @param {Record<string, any>} port
 * @returns {AssetNetPort}
 */
export function validateNetPort(port) {
  assertObject(port, 'net');
  if (typeof port.dataBase !== 'string') {
    throw new PackError('PORT_INVALID', 'net port requires a string dataBase', {
      detail: { port: 'net', field: 'dataBase' },
    });
  }
  assertMethods(port, 'net', NET_METHODS);
  return /** @type {AssetNetPort} */ (port);
}

/**
 * @param {Record<string, any>} impl
 * @returns {AssetNetPort}
 */
export function createNetPort(impl) {
  validateNetPort(impl);
  return /** @type {AssetNetPort} */ (Object.freeze({
    dataBase: impl.dataBase,
    resolveUrl: impl.resolveUrl,
    fetchJson: impl.fetchJson,
    fetchBytes: impl.fetchBytes,
    loadFonts: impl.loadFonts,
    openExternalUrl: impl.openExternalUrl,
    navigateToSelector: impl.navigateToSelector,
  }));
}

/**
 * @param {Record<string, any>} port
 * @returns {DiagnosticPort}
 */
export function validateDiagnosticPort(port) {
  assertObject(port, 'diag');
  if (typeof port.inspect !== 'boolean') {
    throw new PackError('PORT_INVALID', 'diag port requires boolean inspect flag', {
      detail: { port: 'diag', field: 'inspect' },
    });
  }
  assertMethods(port, 'diag', DIAG_METHODS);
  return /** @type {DiagnosticPort} */ (port);
}

/**
 * @param {Record<string, any>} impl
 * @returns {DiagnosticPort}
 */
export function createDiagnosticPort(impl) {
  validateDiagnosticPort(impl);
  return /** @type {DiagnosticPort} */ (Object.freeze({
    inspect: impl.inspect,
    setStatus: impl.setStatus,
    setLiveDialogue: impl.setLiveDialogue,
    showFrameError: impl.showFrameError,
    hideFrameError: impl.hideFrameError,
    reportError: impl.reportError,
    mountStorageNotice: impl.mountStorageNotice,
    clearStorageNotice: impl.clearStorageNotice,
    mountInspectShell: impl.mountInspectShell,
    publish: impl.publish,
    emitTrace: impl.emitTrace,
  }));
}

/** Zero-cost disabled diagnostic port (normal play never allocates traces). @returns {DiagnosticPort} */
export function createNoopDiagnosticPort() {
  const noop = () => {};
  return /** @type {DiagnosticPort} */ (Object.freeze({
    inspect: false,
    setStatus: noop,
    setLiveDialogue: noop,
    showFrameError: () => false,
    hideFrameError: () => false,
    reportError: noop,
    mountStorageNotice: () => null,
    clearStorageNotice: () => false,
    mountInspectShell: () => null,
    publish: noop,
    emitTrace: noop,
  }));
}

/**
 * Validate a complete six-port `RuntimePorts` struct without copying.
 * @param {Record<string, any>} ports
 * @returns {RuntimePorts}
 */
export function validateRuntimePorts(ports) {
  assertObject(ports, 'RuntimePorts');
  validateMediaPort(ports.media);
  validateInputPort(ports.input);
  validateSurfacePort(ports.surface);
  validateStoragePort(ports.storage);
  validateNetPort(ports.net);
  validateDiagnosticPort(ports.diag);
  return /** @type {RuntimePorts} */ (ports);
}

/**
 * Construct and deep-freeze a complete six-port `RuntimePorts` bundle.
 * @param {Record<string, any>} parts
 * @returns {RuntimePorts}
 */
export function createRuntimePorts(parts) {
  assertObject(parts, 'RuntimePorts');
  return Object.freeze({
    media: createMediaPort(parts.media),
    input: createInputPort(parts.input),
    surface: createSurfacePort(parts.surface),
    storage: createStoragePort(parts.storage),
    net: createNetPort(parts.net),
    diag: createDiagnosticPort(parts.diag),
  });
}
