// @ts-check
/**
 * Opt-in DOM `DiagnosticPort` adapter (`E5` §2.3–2.5).
 *
 * Replaces 1,203 unconditional `.dataset.*` mutations in normal gameplay with
 * a zero-cost disabled no-op unless `enabled: true` (`?inspect=1` or automated
 * QA harness). When enabled, publishes attributes onto `element.dataset` and
 * captures structured trace events into a bounded ring buffer.
 */

import { createDiagnosticPort } from '../contracts/ports.js';

/**
 * Create a frozen DOM/ring-buffer `DiagnosticPort` plus read-only inspection
 * accessors (`getTraces`, `clearTraces`).
 * @param {{
 *   enabled?: boolean,
 *   element?: { dataset?: Record<string, string | undefined> } | null,
 *   traceLimit?: number,
 *   onTrace?: ((entry: Readonly<{ ts: number, event: string, data: unknown }>) => void) | null,
 *   clock?: () => number,
 * }} [options]
 * @returns {Readonly<{
 *   port: import('../contracts/ports.js').DiagnosticPort,
 *   getTraces: () => readonly Readonly<{ ts: number, event: string, data: unknown }>[],
 *   clearTraces: () => void,
 * }>}
 */
export function createDiagnosticDomPort({
  enabled = false,
  element = null,
  traceLimit = 256,
  onTrace = null,
  clock = () => Date.now(),
} = {}) {
  const isEnabled = Boolean(enabled);
  const limit = Number.isInteger(traceLimit) && traceLimit > 0 ? traceLimit : 256;
  const traces = [];

  const port = createDiagnosticPort({
    enabled: isEnabled,
    publish(key, value) {
      if (!isEnabled) return;
      const dataset = element?.dataset;
      if (!dataset) return;
      try {
        if (value === null || value === undefined) delete dataset[key];
        else dataset[key] = String(value);
      } catch {
        /* expected: detached or read-only dataset node */
      }
    },
    emitTrace(event, data = null) {
      if (!isEnabled) return;
      const entry = Object.freeze({
        ts: Number(clock()) || 0,
        event: String(event ?? ''),
        data: data === undefined ? null : data,
      });
      if (traces.length >= limit) traces.shift();
      traces.push(entry);
      if (typeof onTrace === 'function') onTrace(entry);
    },
  });

  return Object.freeze({
    port,
    getTraces: () => Object.freeze([...traces]),
    clearTraces: () => { traces.length = 0; },
  });
}
