// @ts-check
/**
 * Canonical platform error hierarchy (`E9` §2.3, `PORT_COMPLETION_PLAN` §3.3).
 *
 * Pure, browser-global-free leaf primitive. Every error carries a stable
 * machine-readable `.code`, static `.name` (`new.target.name`), optional
 * `.detail`, and standard ES2022 `{ cause }` chaining.
 */

export class PackError extends Error {
  /**
   * @param {string} code
   * @param {string} [message]
   * @param {{
   *   cause?: unknown,
   *   detail?: unknown,
   *   pack?: string,
   *   kind?: string,
   *   info?: Record<string, unknown>,
   *   props?: Record<string, unknown>,
   * }} [options]
   */
  constructor(code, message, options = {}) {
    const normalizedCode = String(code ?? 'UNKNOWN_ERROR');
    const resolvedMessage = message !== undefined && message !== null
      ? String(message)
      : normalizedCode;
    const errorOpts = options && Object.hasOwn(options, 'cause') && options.cause !== undefined
      ? { cause: options.cause }
      : undefined;
    super(resolvedMessage, errorOpts);
    this.name = new.target.name;
    this.code = normalizedCode;
    this.detail = options && Object.hasOwn(options, 'detail') ? options.detail : null;
    if (options && Object.hasOwn(options, 'pack') && options.pack !== undefined) {
      this.pack = options.pack;
    }
    if (options && Object.hasOwn(options, 'kind') && options.kind !== undefined) {
      this.kind = options.kind;
    }
    if (options && Object.hasOwn(options, 'info') && options.info !== undefined) {
      this.info = options.info;
    }
    if (options && options.props && typeof options.props === 'object') {
      Object.assign(this, options.props);
    }
  }
}

/**
 * Convenience factory creating a `PackError`.
 * @param {string} code
 * @param {string} [message]
 * @param {{
 *   cause?: unknown,
 *   detail?: unknown,
 *   pack?: string,
 *   kind?: string,
 *   info?: Record<string, unknown>,
 *   props?: Record<string, unknown>,
 * }} [options]
 * @returns {PackError}
 */
export function createPackError(code, message, options) {
  return new PackError(code, message, options);
}

/**
 * Type guard checking whether `err` is a `PackError` (optionally matching `code`).
 * @param {unknown} err
 * @param {string} [code]
 * @returns {boolean}
 */
export function isPackError(err, code) {
  if (!(err instanceof PackError)) return false;
  if (code !== undefined) return err.code === String(code);
  return true;
}

/**
 * Wrap any thrown value in a `PackError`, preserving the original error as `cause`.
 * @param {string} code
 * @param {string} message
 * @param {unknown} cause
 * @param {unknown} [detail]
 * @returns {PackError}
 */
export function wrapPackError(code, message, cause, detail = null) {
  if (cause instanceof PackError && cause.code === String(code) && !message) {
    return cause;
  }
  return new PackError(code, message, { cause, detail });
}
