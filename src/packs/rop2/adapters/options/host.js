// @ts-check
/**
 * Pack-2 host options surfaces — Options host installation on the shared context.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { cycleRoP2TitleOption, cycleRoP2MenuOption, applyRoP2TitleNetManage } from './option-cycles.js';
import { dispatchRoP2OptionIntent, applyRoP2OptionIntents, rop2SecondaryDims } from './option-intents.js';
import { rop2TitleOptionsTap, rop2TitleOptionsKey } from './title-opt-input.js';
import { openRoP2TitleOptions, closeRoP2TitleOptions } from './title-opt-overlay.js';
import { paintRoP2TitleOptions } from './title-opt-plan.js';

/**
 * The title-side OptMenu surface lane.
 * @param {any} c
 * @returns {any}
 */
export function createRop2OptionsHost(c) {
  const api = {
    dispatchRoP2OptionIntent: /** @param {any} intent @param {any} options */ (intent, options) => dispatchRoP2OptionIntent(c, intent, options),
    applyRoP2OptionIntents: /** @param {any} persisted7 */ (persisted7) => applyRoP2OptionIntents(c, persisted7),
    rop2SecondaryDims: () => rop2SecondaryDims(c),
    paintRoP2TitleOptions: /** @param {any} opts */ (opts) => paintRoP2TitleOptions(c, opts),
    openRoP2TitleOptions: /** @param {any} initialNetState @param {any} handoffOpts */ (initialNetState, handoffOpts) => openRoP2TitleOptions(c, initialNetState, handoffOpts),
    closeRoP2TitleOptions: /** @param {any} opts */ (opts) => closeRoP2TitleOptions(c, opts),
    cycleRoP2TitleOption: /** @param {any} row @param {any} direction */ (row, direction) => cycleRoP2TitleOption(c, row, direction),
    cycleRoP2MenuOption: /** @param {any} row @param {any} direction */ (row, direction) => cycleRoP2MenuOption(c, row, direction),
    applyRop2TitleNetManage: /** @param {any} r */ (r) => applyRoP2TitleNetManage(c, r),
    rop2TitleOptionsTap: /** @param {any} lx @param {any} ly */ (lx, ly) => rop2TitleOptionsTap(c, lx, ly),
    rop2TitleOptionsKey: /** @param {any} mapped */ (mapped) => rop2TitleOptionsKey(c, mapped),
  };
  Object.assign(c, api);
  return api;
}
