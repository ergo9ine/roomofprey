/** Selector identity only. Importing or constructing this adapter performs no I/O. */
import { ensureRoP1WorkerReady } from '../storage/rop1-worker-ready.js';

class SessionError extends Error {
  constructor(message, code, phase = 'error') {
    super(message);
    this.code = code;
    this.phase = phase;
  }
}

function abortable(promise, signal) {
  return new Promise((resolve, reject) => {
    const aborted = () => reject(signal.reason ?? new Error('Session request aborted'));
    Promise.resolve(promise).then(resolve, reject).finally(() => signal.removeEventListener('abort', aborted));
    if (signal.aborted) aborted();
    else signal.addEventListener('abort', aborted, { once: true });
  });
}

function pageUrl(win, doc) {
  try {
    const url = new URL(win?.location?.href ?? doc?.URL);
    return ['http:', 'https:'].includes(url.protocol) ? url : null;
  } catch { return null; }
}

function authenticationPath(raw, route, page) {
  if (!page || typeof raw !== 'string' || !raw || /[\\\u0000-\u001f\u007f]/.test(raw)) return null;
  try {
    const url = new URL(raw, page);
    if (url.origin !== page.origin || url.pathname !== route || url.username || url.password) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch { return null; }
}

function identityOf(payload) {
  const invalid = () => new SessionError('계정 정보를 확인하지 못했습니다. 다시 시도해 주세요.', 'invalid_session_response');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !Object.hasOwn(payload, 'user')) throw invalid();
  if (payload.user === null) return null;
  const user = payload.user;
  const text = (value, bytes) => typeof value === 'string' && value.trim() && new TextEncoder().encode(value).byteLength <= bytes;
  if (!user || typeof user !== 'object' || Array.isArray(user) || !text(user.id, 512) || !text(user.email, 512)
    || (user.name !== undefined && user.name !== null && !text(user.name, 1024))) throw invalid();
  return { id: user.id, email: user.email, name: user.name || user.email };
}

/** The account panel contract without save APIs, journals, or browser storage. */
export function createAccountSession(options = {}) {
  const win = options.window === undefined ? globalThis.window : options.window;
  const doc = options.document === undefined ? globalThis.document : options.document;
  const fetcher = options.fetch ?? (typeof win?.fetch === 'function' ? win.fetch.bind(win) : globalThis.fetch);
  const timeoutMs = options.requestTimeoutMs ?? 10000;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new TypeError('requestTimeoutMs must be positive');
  const listeners = new Set();
  let phase = 'loading';
  let user = null;
  let loginUrl = null;
  let logoutUrl = null;
  let error = null;
  let errorCode = null;
  let initialized = null;
  let inFlight = null;
  let controller = null;
  let timer = null;
  let disposed = false;
  let listening = false;

  const state = () => ({ state: phase, user: user ? { ...user } : null, loginUrl, logoutUrl, error, errorCode, pendingCount: 0, cacheAvailable: null });
  const publish = (nextPhase, nextError = null, nextCode = null) => {
    if (disposed) return;
    phase = nextPhase; error = nextError; errorCode = nextCode;
    for (const listener of listeners) { try { listener(state()); } catch { /* A panel cannot interrupt identity checks. */ } }
  };
  const clearTimer = () => { if (timer !== null) clearTimeout(timer); timer = null; };
  const refresh = () => {
    if (disposed) return Promise.resolve(state());
    if (inFlight) return inFlight;
    const requestController = new AbortController();
    controller = requestController;
    timer = setTimeout(() => requestController.abort(new SessionError('계정 서버의 응답이 늦습니다. 다시 시도해 주세요.', 'session_timeout', 'offline')), timeoutMs);
    timer.unref?.();
    inFlight = Promise.resolve().then(async () => {
      if (disposed) return state();
      publish('loading');
      try {
        if (disposed || requestController.signal.aborted) return state();
        await abortable(ensureRoP1WorkerReady(win), requestController.signal);
        if (disposed || requestController.signal.aborted) return state();
        if (typeof fetcher !== 'function') throw new SessionError('계정 서버에 연결할 수 없습니다.', 'session_unavailable', 'offline');
        const page = pageUrl(win, doc);
        const returnTo = page ? `${page.pathname}${page.search}${page.hash}` : '/';
        const path = `/api/session?${new URLSearchParams({ return_to: returnTo })}`;
        const response = await abortable(fetcher(path, {
          method: 'GET', credentials: 'same-origin', cache: 'no-store', signal: requestController.signal,
        }), requestController.signal);
        if (!response?.ok) {
          const status = response?.status;
          throw new SessionError(status === 401 ? '로그인 세션이 만료되었습니다. 다시 로그인해 주세요.' : '계정 정보를 확인하지 못했습니다. 다시 시도해 주세요.',
            `session_http_${status ?? 'invalid'}`, status === 401 ? 'signed-out' : status >= 500 ? 'offline' : 'error');
        }
        let payload;
        try { payload = await abortable(response.json(), requestController.signal); }
        catch (failure) {
          if (requestController.signal.aborted) throw failure;
          throw new SessionError('계정 서버 응답을 확인하지 못했습니다. 다시 시도해 주세요.', 'invalid_session_response');
        }
        const nextUser = identityOf(payload);
        if (disposed || requestController.signal.aborted) return state();
        user = nextUser;
        loginUrl = authenticationPath(payload.loginUrl, '/signin-with-chatgpt', page);
        logoutUrl = authenticationPath(payload.logoutUrl, '/signout-with-chatgpt', page);
        publish(user ? 'ready' : 'guest');
      } catch (failure) {
        if (!disposed) {
          const issue = requestController.signal.aborted ? requestController.signal.reason : failure;
          if (issue instanceof SessionError && issue.phase !== 'offline') { user = null; loginUrl = null; logoutUrl = null; }
          publish(issue instanceof SessionError ? issue.phase : 'offline', String(issue?.message ?? issue), issue?.code ?? 'session_unavailable');
        }
      }
      return state();
    }).finally(() => {
      clearTimer();
      if (controller === requestController) controller = null;
      inFlight = null;
    });
    return inFlight;
  };
  const onPageShow = (event) => { if (event.persisted && !disposed) void refresh(); };
  const adapter = {
    getState: state,
    subscribe(listener) {
      if (typeof listener !== 'function') throw new TypeError('listener must be a function');
      if (disposed) return () => {};
      listeners.add(listener); listener(state());
      return () => listeners.delete(listener);
    },
    initialize() {
      if (disposed) return Promise.resolve(state());
      if (!listening) { win?.addEventListener?.('pageshow', onPageShow); listening = true; }
      initialized ??= refresh();
      return initialized;
    },
    retry: refresh,
    flush: refresh,
    dispose() {
      if (disposed) return;
      disposed = true;
      clearTimer();
      controller?.abort(new Error('Account session disposed'));
      if (listening) win?.removeEventListener?.('pageshow', onPageShow);
      listening = false;
      listeners.clear();
    },
  };
  return adapter;
}
