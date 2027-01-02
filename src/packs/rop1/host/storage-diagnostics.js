// @ts-check
/**
 * Pack-1 storage failure diagnostics shared by host lanes.
 *
 * Pack-1 storage failures (options/save writes, run checkpoint writes, load
 * reads and the VM profile-save effect) keep player-facing UI unchanged and
 * report exactly one scrubbed diagnostic through the host diag port. The
 * shared diagnostic port exposes `reportError`; a legacy injected
 * `logError`-only stub is honored when `reportError` is absent, and the
 * console is used as a fallback only when no diag sink exists.
 */

/**
 * Scrub one diagnostic message string: first line only (no multi-line
 * stack detail), truncated before any embedded serialized JSON, control
 * characters removed, bounded length. Human-readable messages such as
 * quota faults pass through intact.
 * @param {string} raw
 * @returns {string}
 */
function scrubDiagnosticMessage(raw) {
  const firstLine = (raw.split(/[\r\n]/)[0] ?? '').trim();
  if (firstLine.startsWith('{') || firstLine.startsWith('[')) return '';
  const jsonAt = firstLine.search(/[{[]\s*["[{]/);
  const text = (jsonAt >= 0 ? firstLine.slice(0, jsonAt) : firstLine)
    .replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 300);
  return text;
}

/**
 * Guarded diagnostic message read: a hostile message getter falls back to
 * the safe category instead of throwing into the recovery path.
 * @param {any} error
 * @returns {string}
 */
function safeDiagnosticMessage(error) {
  let value;
  try {
    value = typeof error === 'string' ? error : error?.message;
  } catch {
    return 'Unknown error';
  }
  const raw = typeof value === 'string' ? value : '';
  return scrubDiagnosticMessage(raw) || 'Unknown error';
}

/**
 * Guarded diagnostic name read, sanitized to a bounded token.
 * @param {any} error
 * @returns {string}
 */
function safeDiagnosticName(error) {
  let value;
  try {
    value = typeof error === 'string' ? undefined : error?.name;
  } catch {
    return 'Error';
  }
  const rawName = typeof value === 'string' ? value : '';
  return rawName.replace(/[^\w.-]+/g, '').slice(0, 80) || 'Error';
}

/**
 * Safe diagnostic detail for a storage failure: name and bounded message
 * only, never a stack, raw save data, or other error payload fields.
 * @param {any} error
 * @returns {Error}
 */
export function safeDiagnosticError(error) {
  const detail = new Error(safeDiagnosticMessage(error));
  detail.name = safeDiagnosticName(error);
  try {
    delete detail.stack;
  } catch {
    /* expected: a non-configurable stack stays unread by diagnostics consumers */
  }
  return detail;
}

/**
 * Report one storage failure to exactly one sink: the diag port's
 * non-presenting diagnostic-only reportError when the host provides it
 * (the browser implementation logs bounded safe detail to the console
 * without presenting), else a legacy injected logError stub, else the
 * console fallback only when no diag sink exists. Never dual-output, and
 * diagnostics never throw into the caller's recovery path.
 * @param {any} c
 * @param {any} error
 * @returns {void}
 */
export function logStorageError(c, error) {
  try {
    const detail = safeDiagnosticError(error);
    const diag = c?.ports?.diag;
    if (typeof diag?.reportError === 'function') {
      diag.reportError(detail, undefined, { diagnosticOnly: true });
    } else if (typeof diag?.logError === 'function') {
      diag.logError(detail);
    } else {
      globalThis.console?.error?.(detail);
    }
  } catch {
    /* expected: diagnostics are best-effort and never block a storage error path */
  }
}
