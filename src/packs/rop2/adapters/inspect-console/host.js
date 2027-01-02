// @ts-check
/**
 * Pack-2 host inspect console — Inspect-console host installation on the shared context.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { mountRoP2InspectHarness } from './inspect-harness.js';
import { publishRoute, publishRouteError, routeStep, liveLcd } from './route-publish.js';

/**
 * Install the inspect-console lane on the shared host context.
 * @param {any} c
 * @returns {any}
 */
export function createRop2InspectConsoleHost(c) {
  const api = {
    publishRoute: /** @param {any} r @param {any} label */ (r, label) => publishRoute(c, r, label),
    publishRouteError: /** @param {any} error @param {any} label */ (error, label) => publishRouteError(c, error, label),
    routeStep: /** @param {any} fn @param {any} label */ (fn, label) => routeStep(c, fn, label),
    mountRoP2InspectHarness: () => mountRoP2InspectHarness(c),
    liveLcd: () => liveLcd(c),
  };
  Object.assign(c, api);
  return api;
}
