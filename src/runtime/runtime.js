// @ts-check
/**
 * Pack runtime kernel (Rewrite Wave 1 Step 1A).
 *
 * Resolves the pack selection from the query string, builds or validates the
 * six frozen runtime ports, instantiates the pack plugin, wires page
 * lifecycle, and owns deterministic teardown (including failed-boot rollback).
 */

import { PackError } from '../platform/primitives/errors.js';
import { VALID_PACK_IDS, validatePackPlugin } from '../platform/contracts/pack-plugin.js';
import { ResourceScope } from '../platform/adapters/resource-scope.js';
import { validateRuntimePorts } from './ports.js';
import { bindRuntimeLifecycle } from './lifecycle.js';
import { createBrowserPorts } from './browser-ports.js';

/** Parse `?game=N`, `?select`, `?inspect=1`, and `?patchMode|?patch=strict-original|patched`. */
export function resolvePackSelection(search = '') {
  let params;
  try {
    params = new URLSearchParams(search);
  } catch {
    /* expected: malformed query string defaults to chooser */
    params = new URLSearchParams();
  }
  const rawGame = params.get('game');
  const parsedId = rawGame !== null ? Number(rawGame) : null;
  const gameId = parsedId !== null && Number.isInteger(parsedId) && VALID_PACK_IDS.includes(parsedId) ? parsedId : null;
  const select = params.has('select') || gameId === null;
  const inspect = params.has('inspect');
  const rawPatch = params.get('patchMode') ?? params.get('patch');
  const patchMode = rawPatch === 'strict-original' || rawPatch === 'original' ? 'strict-original' : 'patched';
  return Object.freeze({ gameId, select, inspect, patchMode, searchParams: params });
}

/**
 * @param {{
 *   plugin: any,
 *   ports?: any,
 *   portOptions?: Record<string, any>,
 *   options?: Record<string, any>,
 *   win?: any,
 *   doc?: any,
 * }} args
 * @returns {{
 *   descriptor: any,
 *   instance: any,
 *   ports: import('./ports.js').RuntimePorts,
 *   lifecycle: any,
 *   scope: any,
 *   boot: () => Promise<any>,
 *   step: (...args: any[]) => any,
 *   paint: (...args: any[]) => any,
 *   handleInput: (...args: any[]) => any,
 *   getSnapshot: () => any,
 *   dispose: () => void,
 * }}
 */
export function createPackRuntime({
  plugin,
  ports = null,
  portOptions = {},
  options = {},
  win = null,
  doc = null,
}) {
  const validPlugin = validatePackPlugin(plugin);
  const descriptor = validPlugin.descriptor;
  const winRef = win ?? globalThis.window ?? null;
  const docRef = doc ?? globalThis.document ?? null;
  const search = typeof options.search === 'string' ? options.search : (winRef?.location?.search ?? '');
  const selection = resolvePackSelection(search);
  const inspect = options.inspect === true || selection.inspect;
  const patchMode = options.patchMode === 'strict-original' || options.patchMode === 'original' ? 'strict-original' : options.patchMode === 'patched' ? 'patched' : selection.patchMode;

  const portBundle = ports ? null : createBrowserPorts({
    descriptor,
    win: winRef,
    doc: docRef,
    ...portOptions,
  });
  const resolvedPorts = portBundle ? portBundle.ports : validateRuntimePorts(ports);
  const runtimeScope = new ResourceScope(portBundle?.scope ?? options.parentScope ?? null);
  const instance = validPlugin.create(resolvedPorts, {
    inspect,
    patchMode,
    runtimeScope,
    hostOptions: { ...options, win: winRef, doc: docRef },
  });
  let booted = false;
  let disposed = false;

  const lifecycle = bindRuntimeLifecycle({
    win: winRef,
    doc: docRef,
    packId: descriptor.id,
    scope: runtimeScope,
    onHidden: () => instance.onLifecycle('hidden'),
    onVisible: () => instance.onLifecycle('visible'),
    onResize: () => instance.onLifecycle('resize'),
    onPageHide: () => instance.onLifecycle('pagehide'),
    onPageShow: () => instance.onLifecycle('pageshow'),
    onOnline: () => instance.onLifecycle('online'),
    onOffline: () => instance.onLifecycle('offline'),
  });

  async function boot() {
    if (disposed) {
      throw new PackError('RUNTIME_DISPOSED', `pack ${descriptor.id} runtime is disposed`, {
        detail: { packId: descriptor.id },
      });
    }
    if (booted) return instance.getSnapshot();
    try {
      await instance.boot();
      booted = true;
      docRef?.getElementById?.('boot-loading')?.remove?.();
      lifecycle.probeInitialVisibility();
      return instance.getSnapshot();
    } catch (err) {
      lifecycle.dispose();
      try {
        instance.dispose();
      } catch {
        /* expected: best-effort cleanup after failed boot */
      }
      if (portBundle) portBundle.dispose();
      runtimeScope.dispose();
      throw new PackError('BOOT_INIT_FAILED', `pack ${descriptor.id} boot failed`, {
        cause: err,
        detail: { packId: descriptor.id },
      });
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    lifecycle.dispose();
    try {
      instance.dispose();
    } catch {
      /* expected: instance teardown is best-effort */
    }
    if (portBundle) portBundle.dispose();
    runtimeScope.dispose();
  }

  return Object.freeze({
    descriptor,
    instance,
    ports: resolvedPorts,
    lifecycle,
    scope: runtimeScope,
    boot,
    step: (...args) => instance.step(...args),
    paint: (...args) => instance.paint(...args),
    handleInput: (...args) => instance.handleInput(...args),
    getSnapshot: () => instance.getSnapshot(),
    dispose,
  });
}
