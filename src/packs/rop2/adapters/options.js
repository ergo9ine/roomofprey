// @ts-check
/**
 * Pack-2 host options surfaces (facade).
 *
 * Split from the original module; behaviour preserved verbatim.
 * Implementation lives under `./options/`; this facade re-exports
 * the original public names unchanged.
 */

export {
  dispatchRoP2OptionIntent,
  applyRoP2OptionIntents,
  mirrorRop2OptionsApplied,
  rop2SecondaryDims,
} from './options/option-intents.js';
export { resolveRop2TitleOptPlan, paintRoP2TitleOptions } from './options/title-opt-plan.js';
export { openRoP2TitleOptions, closeRoP2TitleOptions } from './options/title-opt-overlay.js';
export {
  cycleRoP2TitleOption,
  cycleRoP2MenuOption,
  applyRoP2TitleNetManage,
} from './options/option-cycles.js';
export { rop2TitleOptionsTap, rop2TitleOptionsKey } from './options/title-opt-input.js';
export { createRop2OptionsHost } from './options/host.js';
