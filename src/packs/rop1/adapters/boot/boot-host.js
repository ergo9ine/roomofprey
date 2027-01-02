// @ts-check
/**
 * Boot host pipeline (fetch, install, splash, preflights).
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { isFontData } from '../../../../platform/classic/font.js';
import { bootInspectMode, captureBootDom, stampBootDocument } from './dom.js';
import { applyBootPayloads, bootstrapBootPreferences } from './payloads.js';
import { callLane, ensureBootState } from './shared.js';
import { ensureGate, ensureRenderer, fetchBootPayloads, resolveStorage } from './fetch.js';
import { startBootSplash } from './frame-pump.js';
import { disableBootStart, reportBootError, startBootPreflights } from './preflights.js';

/**
 * Boot the Pack-1 host through the native asset pipeline. Mirrors
 * `src/app.js` `boot()`: issue a fresh gate token, load the six payloads,
 * validate the font and map dimensions, install the assets/profile/options,
 * enter the startup splash, start the frame pump, attach the three startup
 * preflights and trigger the inspector in `?inspect=1`.
 *
 * Every post-await commit is generation-guarded; failures disable the legacy
 * start button and route the real error through the chrome lane. The boot
 * flow contains no patch site, so both policy modes are identical and emit
 * zero `patchFired` events.
 * @param {any} c
 * @returns {Promise<boolean>}
 */
export async function bootRop1Host(c) {
  if (!c || typeof c !== 'object') return false;
  ensureBootState(c);
  captureBootDom(c);
  stampBootDocument(c);
  ensureRenderer(c);
  const storage = resolveStorage(c);
  if (storage) {
    c.storage = storage;
    c.ports.storage = storage;
  }
  const gate = ensureGate(c);
  const token = gate.issue();
  c.state.session.request = token;
  try {
    const payloads = await fetchBootPayloads(c);
    if (!gate.isCurrent(token)) return false;
    if (!isFontData(payloads.font)) throw new Error('font.json: recovered font data invalid');
    applyBootPayloads(c, payloads);
    bootstrapBootPreferences(c);
    // Unconditional startup splash (HandsOnFrame): every true appboot owns
    // the screen once in memory before the title. Splash art and title art
    // preflight concurrently; Pack1's two startup loader Process stages
    // precede the first counter-0 splash frame, while the handoff additionally
    // waits for the accepted counter-51 paint AND resolved title art, so a
    // slow network keeps at least one complete splash frame and never
    // exposes partial splash/title. Failures stay honest on the boot error
    // path (start stays disabled, no silent skip-as-success).
    startBootSplash(c, token);
    startBootPreflights(c, token);
    if (bootInspectMode(c)) callLane(c, 'buildInspector');
    return true;
  } catch (error) {
    disableBootStart(c);
    reportBootError(c, error, token);
    return false;
  }
}
