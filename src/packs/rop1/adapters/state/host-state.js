// @ts-check
/**
 * Assembly of the explicit Pack-1 host state containers.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { createChoicePaintTracker } from '../../domain/native-choice-state.js';
import { initOverviewPresentation } from '../../presentation/render/native-menu-overview.js';
import { createRop1DomState, createRop1AssetsState, createRop1ScreenState, createRop1SessionState, createRop1ChoiceState, createRop1TerminalState, createRop1AcquireState, createRop1OptionsState, createRop1SecondaryState } from './host-state-core.js';
import { createRop1QuicksaveState, createRop1TitleState, createRop1TimersState, createRop1MinigameState, createRop1MenuState, createRop1InputState, createRop1ChromeState, createRop1InspectorState, createRop1AudioState, createRop1PolicyState } from './host-state-more.js';

/**
 * Create the explicit Pack-1 host state containers shared by every
 * `installRop1*Lane(c)` module. All 148 former app.js module-level `let`s
 * live in exactly one named domain here.
 *
 * Accepts an options bag `{ dom, patchPolicy, policy, createChoicePaintTracker,
 * initOverviewPresentation }`; a bare PatchPolicy object is also accepted for
 * parity with the older host factories.
 * @param {any} [options]
 * @returns {any}
 */
export function createRop1HostState(options = {}) {
  const barePolicy = options && typeof options.isEnabled === 'function'
    && typeof options.patchFired === 'function';
  const opts = barePolicy ? { patchPolicy: options } : (options && typeof options === 'object' ? options : {});
  const createTracker = typeof opts.createChoicePaintTracker === 'function'
    ? opts.createChoicePaintTracker
    : createChoicePaintTracker;
  const initOverview = typeof opts.initOverviewPresentation === 'function'
    ? opts.initOverviewPresentation
    : initOverviewPresentation;
  const dom = createRop1DomState(opts.dom);
  const policy = opts.patchPolicy ?? opts.policy ?? null;
  return {
    dom,
    assets: createRop1AssetsState(),
    screen: createRop1ScreenState(),
    session: createRop1SessionState(policy),
    choice: createRop1ChoiceState(createTracker),
    terminal: createRop1TerminalState(),
    acquire: createRop1AcquireState(),
    options: createRop1OptionsState(),
    secondary: createRop1SecondaryState(initOverview),
    quicksave: createRop1QuicksaveState(),
    title: createRop1TitleState(),
    timers: createRop1TimersState(),
    minigame: createRop1MinigameState(),
    menu: createRop1MenuState(),
    input: createRop1InputState(),
    chrome: createRop1ChromeState(),
    inspector: createRop1InspectorState(),
    audio: createRop1AudioState(),
    policy: createRop1PolicyState(policy),
  };
}
