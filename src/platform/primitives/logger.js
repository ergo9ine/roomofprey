// @ts-check
/**
 * Canonical scoped structured logger (`E9`, `PORT_COMPLETION_PLAN` §3.3).
 *
 * Pure, browser-global-free leaf primitive: never calls `console` directly.
 * Output goes only to an explicitly injected `sink` function (or an optional
 * bounded ring buffer / no-op by default), keeping core/primitive layers 100%
 * deterministic and silent in production unless opted in.
 */

export const LOG_LEVELS = Object.freeze({
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 99,
});

function resolveLevel(level) {
  if (typeof level === 'number' && Number.isFinite(level)) return level;
  if (typeof level === 'string' && Object.hasOwn(LOG_LEVELS, level)) {
    return LOG_LEVELS[level];
  }
  return LOG_LEVELS.info;
}

/**
 * Create a scoped structured logger.
 * @param {string} scope
 * @param {{
 *   sink?: ((entry: { ts: number, level: string, scope: string, message: string, data: unknown }) => void) | null,
 *   minLevel?: keyof typeof LOG_LEVELS | number,
 *   clock?: () => number,
 *   enabled?: boolean,
 * }} [options]
 */
export function createLogger(scope, options = {}) {
  const normalizedScope = String(scope || 'platform');
  const sink = typeof options.sink === 'function' ? options.sink : null;
  const clock = typeof options.clock === 'function' ? options.clock : () => 0;
  let minLevel = resolveLevel(options.minLevel ?? 'info');
  let enabled = options.enabled !== false;

  function emit(level, message, data = null) {
    if (!enabled || !sink) return false;
    const numeric = LOG_LEVELS[level] ?? LOG_LEVELS.info;
    if (numeric < minLevel) return false;
    sink(Object.freeze({
      ts: Number(clock()) || 0,
      level,
      scope: normalizedScope,
      message: String(message ?? ''),
      data: data === undefined ? null : data,
    }));
    return true;
  }

  return Object.freeze({
    scope: normalizedScope,
    get minLevel() { return minLevel; },
    get enabled() { return enabled; },
    setLevel(next) { minLevel = resolveLevel(next); },
    setEnabled(next) { enabled = Boolean(next); },
    debug(message, data) { return emit('debug', message, data); },
    info(message, data) { return emit('info', message, data); },
    warn(message, data) { return emit('warn', message, data); },
    error(message, data) { return emit('error', message, data); },
    child(subScope) {
      const childScope = subScope ? `${normalizedScope}:${String(subScope)}` : normalizedScope;
      return createLogger(childScope, { sink, minLevel, clock, enabled });
    },
  });
}
