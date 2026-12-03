// @ts-check
/**
 * Dynamic `import()` platform boot kernel (`E5` §2.3, `PORT_COMPLETION_PLAN` §3.1).
 *
 * Ready for Phase 2C pack cutover (`Pack 5 -> 6 -> 4 -> 3 -> 2 -> 1`). Resolves
 * `?game=N`, loads only the selected pack plugin lazily via `import()`, builds
 * and validates the 8 frozen `HostPorts`, boots the `PackInstance`, wires page
 * lifecycle hooks, and owns clean teardown.
 */

import { PackError } from '../primitives/errors.js';
import { VALID_PACK_IDS, validatePackPlugin } from '../contracts/pack-plugin.js';
import { validateHostPorts } from '../contracts/ports.js';
import { bindShellLifecycle } from './lifecycle.js';

/** Parse `?game=N`, `?select`, `?inspect=1`, and `?patch=strict-original|patched`. */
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
  const gameId = Number.isInteger(parsedId) && VALID_PACK_IDS.includes(parsedId) ? parsedId : null;
  const select = params.has('select') || gameId === null;
  const inspect = params.has('inspect');
  const rawPatch = params.get('patch');
  const patchMode = rawPatch === 'strict-original' ? 'strict-original' : 'patched';
  return Object.freeze({ gameId, select, inspect, patchMode, searchParams: params });
}

/** Compute the canonical Phase 2C module path for a pack id (1..6). */
export function packEntrySpecifier(packId) {
  if (!VALID_PACK_IDS.includes(packId)) {
    throw new PackError('BOOT_INVALID_PACK', `unsupported pack id ${String(packId)}`, {
      detail: { packId },
    });
  }
  return `../../packs/rop${packId}/index.js`;
}

/** Dynamically load a pack plugin via injected loader table or canonical ESM path. */
export async function loadPackPlugin(packId, loaders = null) {
  if (!VALID_PACK_IDS.includes(packId)) {
    throw new PackError('BOOT_INVALID_PACK', `unsupported pack id ${String(packId)}`, {
      detail: { packId },
    });
  }
  const loader = loaders && typeof loaders[packId] === 'function'
    ? loaders[packId]
    : () => import(packEntrySpecifier(packId));
  let mod;
  try {
    mod = await loader(packId);
  } catch (err) {
    throw new PackError('BOOT_LOAD_FAILED', `failed to load pack ${packId}`, {
      cause: err,
      detail: { packId },
    });
  }
  const plugin = mod?.default ?? mod?.plugin ?? mod;
  return validatePackPlugin(plugin);
}

/**
 * Boot one game pack lazily through the canonical `PackPlugin` + `HostPorts`
 * contract. Returns `{ descriptor, instance, ports, lifecycle, dispose }`.
 * @param {{
 *   packId?: number,
 *   loaders?: Record<number, (packId: number) => Promise<any>> | null,
 *   createPorts?: (descriptor: import('../contracts/pack-plugin.js').PackDescriptor, options: { inspect: boolean, patchMode: 'strict-original' | 'patched' }) => import('../contracts/ports.js').HostPorts,
 *   patchMode?: 'strict-original' | 'patched',
 *   inspect?: boolean,
 *   win?: EventTarget | null,
 *   doc?: (EventTarget & { visibilityState?: string, hidden?: boolean }) | null,
 * }} [options]
 */
export async function bootPack({
  packId,
  loaders = null,
  createPorts,
  patchMode = 'patched',
  inspect = false,
  win = null,
  doc = null,
} = {}) {
  if (typeof createPorts !== 'function') {
    throw new PackError('BOOT_INVALID_CONFIG', 'bootPack requires createPorts(descriptor, options)');
  }
  const plugin = await loadPackPlugin(packId, loaders);
  const ports = validateHostPorts(createPorts(plugin.descriptor, { inspect, patchMode }));
  const instance = plugin.create(ports, { inspect, patchMode });
  let disposed = false;

  const lifecycle = bindShellLifecycle({
    win,
    doc,
    onHidden: () => instance.onLifecycle('hidden'),
    onVisible: () => instance.onLifecycle('visible'),
    onResize: () => instance.onLifecycle('resize'),
    onPageHide: () => instance.onLifecycle('pagehide'),
  });

  try {
    await instance.boot();
  } catch (err) {
    lifecycle.dispose();
    try {
      instance.dispose();
    } catch {
      /* expected: best-effort cleanup after failed boot */
    }
    throw new PackError('BOOT_INIT_FAILED', `pack ${packId} boot failed`, {
      cause: err,
      detail: { packId },
    });
  }

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    lifecycle.dispose();
    instance.dispose();
  };

  return Object.freeze({
    descriptor: plugin.descriptor,
    instance,
    ports,
    lifecycle,
    dispose,
  });
}
