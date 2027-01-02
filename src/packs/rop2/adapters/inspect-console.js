// @ts-check
/**
 * Pack-2 host inspect console (facade).
 *
 * Split from the original module; behaviour preserved verbatim.
 * Implementation lives under `./inspect-console/`; this facade re-exports
 * the original public names unchanged.
 */

export { publishRoute, publishRouteError, routeStep, liveLcd } from './inspect-console/route-publish.js';
export { cleanupRop2DomArtifacts } from './inspect-console/canvas-cleanup.js';
export { openRoP2Notebook, closeRoP2Notebook } from './inspect-console/notebook.js';
export { mountRoP2InspectHarness } from './inspect-console/inspect-harness.js';
export { createRop2InspectConsoleHost } from './inspect-console/host.js';
