// @ts-check
/**
 * Boot payload fetching, gate, renderer, and storage seams.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { createGate } from '../../../../platform/classic/scene.js';
import { Rop1Renderer } from '../../presentation/render/index.js';
import { safeBrowserStorage } from '../../../../storage/safe-storage.js';
import { callLane, packOf } from './shared.js';
import { locationHrefOf } from './dom.js';

/**
 * Fetch implementation: explicit runtime port, then the page global.
 * @param {any} c
 * @returns {((input: any) => Promise<any>) | null}
 */
function fetchOf(c) {
  const injected = c?.runtime?.fetch ?? c?.ports?.fetch ?? null;
  if (typeof injected === 'function') return injected;
  try {
    return typeof fetch === 'function' ? fetch : null;
  } catch {
    /* expected: restricted harness denies the fetch global */
    return null;
  }
}

/**
 * Resolve one boot payload against the pack data base and the page href.
 * @param {any} c
 * @param {string} relative
 * @returns {any}
 */
function bootUrl(c, relative) {
  const href = locationHrefOf(c);
  try {
    return new URL(relative, href || 'http://localhost/');
  } catch {
    /* expected: detached harness carries no parseable href */
    return relative;
  }
}

/**
 * `fetchJson` equivalent bound to the host pack data base.
 * @param {any} c
 * @param {string} path
 * @returns {Promise<any>}
 */
export async function fetchBootJson(c, path) {
  const fetchFn = fetchOf(c);
  if (typeof fetchFn !== 'function') throw new Error('자료를 불러오지 못했습니다: fetch unavailable');
  const pack = packOf(c);
  const response = await fetchFn(bootUrl(c, `${pack?.dataBase ?? 'assets/'}${path}`));
  if (!response || !response.ok) throw new Error(`자료를 불러오지 못했습니다: ${path}`);
  return response.json();
}

/**
 * The six boot payloads fetched concurrently (app.js order preserved).
 * @param {any} c
 * @returns {Promise<{ manifest: any, sprites: any, maps: any, font: any, catalogs: any, linked: any }>}
 */
export async function fetchBootPayloads(c) {
  const [manifest, sprites, maps, font, catalogs, linked] = await Promise.all([
    fetchBootJson(c, 'manifest.json'),
    fetchBootJson(c, 'sprites.json'),
    fetchBootJson(c, 'maps.json'),
    fetchBootJson(c, 'font.json'),
    fetchBootJson(c, 'catalogs.json'),
    fetchBootJson(c, 'linked-text.json'),
  ]);
  return { manifest, sprites, maps, font, catalogs, linked };
}

/**
 * @param {any} c
 * @returns {any}
 */
export function ensureGate(c) {
  const gate = c?.gate;
  if (gate && typeof gate.issue === 'function' && typeof gate.isCurrent === 'function') return gate;
  c.gate = createGate();
  return c.gate;
}

/**
 * Install the renderer effects host the App wired at module scope. The App's
 * `playBg` / `playEffect` are no-ops (the host loop owns audio); `notify`
 * resolves lazily so the chrome lane may install after this one.
 * @param {any} c
 * @param {any} renderer
 * @returns {boolean}
 */
function installRendererEffectsHost(c, renderer) {
  if (!renderer || typeof renderer.setEffectsHost !== 'function') return false;
  renderer.setEffectsHost({
    playBg() {},
    playEffect() {},
    notify: /** @param {any} message */ (message) => {
      callLane(c, 'notify', message);
    },
  });
  return true;
}

/**
 * Reuse an injected renderer or build the App's renderer over `#game`; a
 * headless context without a 2d-capable canvas keeps `renderer === null`.
 * @param {any} c
 * @returns {any}
 */
export function ensureRenderer(c) {
  const existing = c?.renderer ?? c?.ports?.renderer ?? null;
  if (existing) {
    c.renderer = existing;
    if (c.ports && typeof c.ports === 'object') c.ports.renderer = existing;
    installRendererEffectsHost(c, existing);
    return existing;
  }
  const canvas = c?.dom?.canvas ?? null;
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  const pack = packOf(c);
  try {
    c.renderer = new Rop1Renderer(canvas, {
      nativeRgb565Presentation: pack?.id === 1,
      assetLoadTimeoutMs: pack?.id === 1 ? 30000 : 0,
    });
  } catch {
    /* expected: headless canvas stub has no usable 2d context */
    c.renderer = null;
  }
  if (c.renderer && c.ports && typeof c.ports === 'object') c.ports.renderer = c.renderer;
  if (c.renderer) installRendererEffectsHost(c, c.renderer);
  return c.renderer;
}

/**
 * Browser storage seam: explicit `c.storage` / `c.ports.storage`, then the
 * canonical blocked-storage-safe browser probe.
 * @param {any} c
 * @returns {any}
 */
export function resolveStorage(c) {
  const explicit = c?.storage ?? c?.ports?.storage ?? null;
  if (explicit) return explicit;
  return safeBrowserStorage(c?.runtime?.storage ?? null);
}
