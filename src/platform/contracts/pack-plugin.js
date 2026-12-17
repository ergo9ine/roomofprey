// @ts-check
/**
 * Canonical `PackDescriptor`, `PackPlugin`, and `PackInstance` contracts
 * (`E5` §2.4, `PORT_COMPLETION_PLAN` §3.1).
 *
 * Pure, browser-global-free contract validators & frozen constructors.
 * Eliminates process-wide mutable singletons (`activeGamePack`,
 * global Pack 3 main-menu handoff state).
 */

import { PackError } from '../primitives/errors.js';

export const VALID_PACK_IDS = Object.freeze([1, 2, 3, 4, 5, 6]);
export const VALID_PACK_SLUGS = Object.freeze(['rop1', 'rop2', 'rop3', 'rop4', 'rop5', 'rop6']);
export const VALID_ORIENTATIONS = Object.freeze(['portrait', 'landscape']);
export const VALID_AUDIO_BUSES = Object.freeze(['bgm', 'sfx', 'voice']);
export const VALID_PATCH_MODES = Object.freeze(['strict-original', 'patched']);

const INSTANCE_METHODS = Object.freeze([
  'boot',
  'step',
  'paint',
  'handleInput',
  'onLifecycle',
  'getSnapshot',
  'dispose',
]);

/**
 * @typedef {Readonly<{
 *   id: number,
 *   slug: string,
 *   productSlug?: string,
 *   title: string,
 *   subtitle: string,
 *   playable: boolean,
 *   logical: Readonly<{ width: number, height: number }>,
 *   orientation: 'portrait' | 'landscape',
 *   dataBase: string,
 *   audioBuses: readonly string[],
 *   storageNamespace: string,
 *   capabilities?: Readonly<Record<string, any>>,
 * }>} PackDescriptor
 * @typedef {{
 *   boot: () => Promise<any> | any,
 *   step: (...args: any[]) => any,
 *   paint: (...args: any[]) => any,
 *   handleInput: (...args: any[]) => any,
 *   onLifecycle: (event: string) => any,
 *   getSnapshot: () => any,
 *   dispose: () => any,
 * }} PackInstance
 * @typedef {Readonly<{
 *   descriptor: PackDescriptor,
 *   create: (ports: import('../../runtime/ports.js').RuntimePorts, options?: { inspect?: boolean, patchMode?: 'strict-original' | 'patched', runtimeScope?: any, hostOptions?: Record<string, any> }) => PackInstance,
 * }>} PackPlugin
 */

/**
 * @param {string} code
 * @param {string} message
 * @param {unknown} [detail]
 * @returns {never}
 */
function fail(code, message, detail = null) {
  throw new PackError(code, message, { detail });
}

/** @param {any} buses @returns {void} */
function validateAudioBuses(buses) {
  if (!Array.isArray(buses) || buses.length === 0) {
    fail('PACK_DESCRIPTOR_INVALID', 'audioBuses must be a non-empty array');
  }
  const seen = new Set();
  for (const bus of buses) {
    if (!VALID_AUDIO_BUSES.includes(bus) || seen.has(bus)) {
      fail('PACK_DESCRIPTOR_INVALID', `invalid or duplicate audio bus '${String(bus)}'`, { bus });
    }
    seen.add(bus);
  }
}

/**
 * Validate a `PackDescriptor` shape (throws `PackError` on any violation).
 * @param {any} desc
 * @returns {PackDescriptor}
 */
export function validatePackDescriptor(desc) {
  if (!desc || typeof desc !== 'object') {
    fail('PACK_DESCRIPTOR_INVALID', 'descriptor must be an object');
  }
  if (!VALID_PACK_IDS.includes(desc.id)) {
    fail('PACK_DESCRIPTOR_INVALID', `invalid pack id ${String(desc.id)}`, { id: desc.id });
  }
  const expectedSlug = `rop${desc.id}`;
  if (desc.slug !== expectedSlug) {
    fail('PACK_DESCRIPTOR_INVALID', `slug '${String(desc.slug)}' must match '${expectedSlug}'`, {
      id: desc.id,
      slug: desc.slug,
    });
  }
  if (typeof desc.title !== 'string' || desc.title.trim().length === 0) {
    fail('PACK_DESCRIPTOR_INVALID', 'title must be a non-empty string');
  }
  if (typeof desc.subtitle !== 'string') {
    fail('PACK_DESCRIPTOR_INVALID', 'subtitle must be a string');
  }
  if (typeof desc.playable !== 'boolean') {
    fail('PACK_DESCRIPTOR_INVALID', 'playable must be a boolean');
  }
  if (!desc.logical || !Number.isInteger(desc.logical.width) || desc.logical.width <= 0
    || !Number.isInteger(desc.logical.height) || desc.logical.height <= 0) {
    fail('PACK_DESCRIPTOR_INVALID', 'logical.{width,height} must be positive integers');
  }
  if (!VALID_ORIENTATIONS.includes(desc.orientation)) {
    fail('PACK_DESCRIPTOR_INVALID', `invalid orientation '${String(desc.orientation)}'`);
  }
  if (typeof desc.dataBase !== 'string' || desc.dataBase.length === 0) {
    fail('PACK_DESCRIPTOR_INVALID', 'dataBase must be a non-empty string');
  }
  validateAudioBuses(desc.audioBuses);
  if (typeof desc.storageNamespace !== 'string' || desc.storageNamespace.length === 0) {
    fail('PACK_DESCRIPTOR_INVALID', 'storageNamespace must be a non-empty string');
  }
  return desc;
}

/**
 * Build and deep-freeze a canonical `PackDescriptor`.
 * @param {any} spec
 * @returns {PackDescriptor}
 */
export function createPackDescriptor(spec) {
  validatePackDescriptor(spec);
  const capabilities = spec.capabilities && typeof spec.capabilities === 'object'
    ? Object.freeze({ ...spec.capabilities })
    : Object.freeze({});
  const descriptor = {
    id: spec.id,
    slug: spec.slug,
    productSlug: typeof spec.productSlug === 'string' && spec.productSlug.length > 0
      ? spec.productSlug
      : spec.slug,
    title: spec.title,
    subtitle: spec.subtitle,
    playable: spec.playable,
    logical: Object.freeze({ width: spec.logical.width, height: spec.logical.height }),
    orientation: spec.orientation,
    dataBase: spec.dataBase,
    audioBuses: Object.freeze([...spec.audioBuses]),
    storageNamespace: spec.storageNamespace,
    capabilities,
  };
  return Object.freeze(descriptor);
}

/**
 * Validate a `PackInstance` returned by `PackPlugin.create(ports, opts)`.
 * @param {any} instance
 * @returns {PackInstance}
 */
export function validatePackInstance(instance) {
  if (!instance || typeof instance !== 'object') {
    fail('PACK_INSTANCE_INVALID', 'pack instance must be an object');
  }
  for (const name of INSTANCE_METHODS) {
    if (typeof instance[name] !== 'function') {
      fail('PACK_INSTANCE_INVALID', `pack instance missing required method '${name}'`, { method: name });
    }
  }
  return instance;
}

/**
 * Validate a `PackPlugin` contract (`descriptor` + `create(ports, opts)`).
 * @param {any} plugin
 * @returns {PackPlugin}
 */
export function validatePackPlugin(plugin) {
  if (!plugin || typeof plugin !== 'object') {
    fail('PACK_PLUGIN_INVALID', 'pack plugin must be an object');
  }
  validatePackDescriptor(plugin.descriptor);
  if (typeof plugin.create !== 'function') {
    fail('PACK_PLUGIN_INVALID', 'pack plugin must expose create(ports, options)');
  }
  return plugin;
}

/**
 * Create a frozen `PackPlugin` enforcing descriptor validity and instance
 * contract checks on creation.
 * @param {{ descriptor: any, create: (ports: import('../../runtime/ports.js').RuntimePorts, options?: { inspect?: boolean, patchMode?: 'strict-original' | 'patched', runtimeScope?: any, hostOptions?: Record<string, any> }) => PackInstance }} spec
 * @returns {PackPlugin}
 */
export function createPackPlugin({ descriptor, create }) {
  const frozenDescriptor = createPackDescriptor(descriptor);
  if (typeof create !== 'function') {
    fail('PACK_PLUGIN_INVALID', 'pack plugin create must be a function');
  }
  return Object.freeze({
    descriptor: frozenDescriptor,
    create(ports, options = {}) {
      const patchMode = options.patchMode ?? 'patched';
      if (!VALID_PATCH_MODES.includes(patchMode)) {
        fail('PACK_PATCH_MODE_INVALID', `unknown patchMode '${String(patchMode)}'`, { patchMode });
      }
      const instance = create(ports, { ...options, patchMode });
      return validatePackInstance(instance);
    },
  });
}
