/** Standalone account panel. Importing this module does not mount UI or start
 * authentication/storage. The caller initializes its cloud adapter first. */

const PANEL_CSS = `
.rop-account { position:fixed; top:max(8px,env(safe-area-inset-top)); right:max(8px,env(safe-area-inset-right)); z-index:2147483647; color:#eee; background:#191919; border:1px solid #777; border-radius:8px; font:14px/1.5 system-ui,sans-serif; box-shadow:0 2px 12px #0006; max-width:calc(100vw - 16px); }
.rop-account > summary { cursor:pointer; padding:8px 12px; user-select:none; }
.rop-account[open] { width:300px; }
.rop-account-body { padding:0 12px 12px; max-height:calc(100dvh - 72px); overflow:auto; }
.rop-account p { margin:8px 0; overflow-wrap:anywhere; }
.rop-account a { color:#b8dbff; text-decoration:underline; display:inline-block; padding:5px 0; }
.rop-account button { padding:6px 10px; margin:5px 8px 5px 0; font:inherit; color:#eee; background:#333; border:1px solid #888; border-radius:4px; cursor:pointer; }
.rop-account button:disabled { opacity:.6; cursor:wait; }
.rop-account :focus-visible { outline:2px solid #b8dbff; outline-offset:2px; }
.rop-account [hidden] { display:none !important; }
.rop-account-notice, .rop-account-cache-notice { color:#ffdb9f; }
`;

function makeElement(doc, tag, className, text = '') {
  const element = doc.createElement(tag);
  if (className) element.className = className;
  element.textContent = text;
  return element;
}

/** Accept only the same-origin authentication route supplied by the server. */
function authenticationHref(raw, route, doc) {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    // A <base> tag may change baseURI to another origin; it is never evidence
    // for the document's actual origin or authentication destination.
    const current = new URL(doc.defaultView?.location?.href || doc.URL);
    const url = new URL(raw, current);
    if (!['https:', 'http:'].includes(url.protocol)
      || url.origin !== current.origin || url.pathname !== route
      || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

function synchronizationText(state) {
  const pending = Math.max(0, Number(state.pendingCount) || 0);
  switch (state.state) {
    case 'loading': return '계정 정보를 확인하고 있습니다.';
    case 'guest': return state.cacheAvailable === true
      ? '현재 저장은 이 브라우저에 보관됩니다.'
      : state.cacheAvailable === false
        ? '현재 저장은 이 페이지에서만 유지됩니다. 브라우저에 보관하지 못했으므로 페이지를 닫으면 저장을 잃을 수 있습니다.'
        : '브라우저 저장 상태를 확인할 수 없습니다.';
    case 'ready': return pending > 0 ? '계정 저장 동기화 대기 중입니다.' : '계정 저장 동기화 완료';
    case 'saving': return '계정에 저장하고 있습니다.';
    case 'pending': return '계정 저장 동기화 대기 중입니다.';
    case 'offline': return '연결할 수 없어 계정 저장이 완료되지 않았습니다.';
    case 'conflict': return '다른 기기의 저장과 충돌했습니다. 동기화가 완료되지 않았습니다.';
    case 'signed-out': return '로그인 세션이 만료되었습니다. 다시 로그인해주세요.';
    case 'error': return '계정 저장을 완료하지 못했습니다.';
    default: return '계정 저장 상태를 확인할 수 없습니다.';
  }
}

function accountSummary(state) {
  if (state.state === 'signed-out') return '계정 · 재로그인';
  if (!state.user) return '계정';
  const label = {
    loading: '확인 중', ready: Number(state.pendingCount) > 0 ? '동기화 대기' : '연결됨',
    saving: '저장 중', pending: '동기화 대기', offline: '연결 오류',
    conflict: '저장 충돌', error: '저장 오류',
  }[state.state] || '로그인됨';
  return `계정 · ${label}`;
}

/**
 * Mount a collapsed Korean account panel when the host chooses to integrate it.
 * Adapter contract: getState(), subscribe(listener), retry(), flush() returning
 * {state,user,loginUrl,logoutUrl,pendingCount,error,cacheAvailable}.
 * Returns {element, dispose}. No guest-to-account save import is performed.
 */
export function mountAccountPanel({ cloud, document: doc = globalThis.document, sessionOnly = false } = {}) {
  if (!doc?.createElement || !doc.body) throw new TypeError('계정 패널에는 문서가 필요합니다.');
  for (const name of ['getState', 'subscribe', 'retry', 'flush']) {
    if (typeof cloud?.[name] !== 'function') throw new TypeError(`cloud.${name}가 필요합니다.`);
  }
  const style = makeElement(doc, 'style', '', PANEL_CSS);
  (doc.head || doc.documentElement).appendChild(style);
  const element = makeElement(doc, 'details', 'rop-account');
  element.setAttribute('aria-label', '계정 및 저장 상태');
  const summary = makeElement(doc, 'summary', '', '계정');
  const body = makeElement(doc, 'div', 'rop-account-body');
  const identity = makeElement(doc, 'p', 'rop-account-identity');
  const status = makeElement(doc, 'p', 'rop-account-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');
  const errorDetail = makeElement(doc, 'p', 'rop-account-error');
  const cacheNotice = makeElement(doc, 'p', 'rop-account-cache-notice',
    '브라우저에도 보관하지 못한 미동기화 저장이 있습니다. 이 페이지를 닫으면 저장을 잃을 수 있습니다.');
  cacheNotice.setAttribute('role', 'status');
  cacheNotice.setAttribute('aria-live', 'polite');
  const login = makeElement(doc, 'a', 'rop-account-login', 'ChatGPT로 로그인');
  const retry = makeElement(doc, 'button', 'rop-account-retry', sessionOnly ? '다시 확인' : '동기화 다시 시도');
  retry.type = 'button';
  const logout = makeElement(doc, 'a', 'rop-account-logout', '로그아웃');
  const notice = makeElement(doc, 'p', 'rop-account-notice');
  notice.setAttribute('role', 'status');
  notice.setAttribute('aria-live', 'polite');
  const leaveWithoutSync = makeElement(doc, 'a', 'rop-account-leave', '동기화 없이 로그아웃');
  for (const anchor of [login, logout, leaveWithoutSync]) anchor.target = '_top';
  body.append(identity, status, errorDetail, cacheNotice, login, retry, logout, notice, leaveWithoutSync);
  element.append(summary, body);
  doc.body.appendChild(element);

  let disposed = false;
  let busy = false;
  let allowLogout = false;
  let latest = cloud.getState();
  let failureNotice = '';
  let unsyncedLogoutHref = null;

  function render(next = cloud.getState()) {
    if (disposed) return;
    const previousUserId = latest?.user?.id;
    const previousLogoutUrl = latest?.logoutUrl;
    latest = next || {};
    const user = latest.user;
    if ((latest.state === 'ready' && Number(latest.pendingCount || 0) === 0)
      || previousUserId !== user?.id || previousLogoutUrl !== latest.logoutUrl) {
      failureNotice = '';
      unsyncedLogoutHref = null;
    }
    if (failureNotice) failureNotice = sessionOnly
      ? '로그인 상태를 확인하지 못했습니다. 다시 확인해 주세요.' : retentionNotice(latest);
    summary.textContent = sessionOnly && latest.state === 'ready' && user ? '계정 · 로그인됨' : accountSummary(latest);
    // Identity is always plain text, including values returned by the server.
    identity.textContent = user
      ? [user.name, user.email].filter((value) => typeof value === 'string' && value).join(' · ') || 'ChatGPT 계정'
      : '게스트';
    status.textContent = sessionOnly
      ? latest.state === 'loading' ? '로그인 상태를 확인하고 있습니다.'
        : latest.state === 'ready' && user ? 'ChatGPT 계정에 로그인했습니다.'
          : latest.state === 'guest' ? 'ChatGPT 계정으로 로그인하면 ROP1에서 계정 저장을 사용할 수 있습니다.'
            : '로그인 상태를 확인하지 못했습니다. 다시 확인해 주세요.'
      : synchronizationText(latest);
    if (latest.state === 'guest' && latest.error) {
      status.textContent += ' 계정 연결을 사용할 수 없습니다. 계정 정보를 다시 확인하려면 페이지를 새로고침해주세요.';
    }
    errorDetail.hidden = !['error', 'offline', 'conflict'].includes(latest.state)
      || typeof latest.error !== 'string' || !latest.error;
    errorDetail.textContent = errorDetail.hidden ? '' : latest.error;
    cacheNotice.hidden = sessionOnly || latest.cacheAvailable !== false || !(Number(latest.pendingCount) > 0)
      || latest.state === 'guest';
    const loginHref = authenticationHref(latest.loginUrl, '/signin-with-chatgpt', doc);
    const logoutHref = authenticationHref(latest.logoutUrl, '/signout-with-chatgpt', doc);
    login.hidden = (Boolean(user) && latest.state !== 'signed-out') || !loginHref || latest.state === 'loading';
    if (loginHref) login.href = loginHref;
    else login.removeAttribute('href');
    logout.hidden = !user || !logoutHref;
    if (logoutHref) logout.href = logoutHref;
    else logout.removeAttribute('href');
    logout.setAttribute('aria-disabled', String(busy));
    const canRetry = ['offline', 'pending', 'error'].includes(latest.state)
      || (latest.state === 'ready' && Number(latest.pendingCount) > 0);
    retry.hidden = !canRetry;
    retry.disabled = busy || latest.state === 'saving';
    notice.hidden = !failureNotice;
    notice.textContent = failureNotice;
    leaveWithoutSync.hidden = !unsyncedLogoutHref;
    if (unsyncedLogoutHref) leaveWithoutSync.href = unsyncedLogoutHref;
    else leaveWithoutSync.removeAttribute('href');
  }

  function retentionNotice(state) {
    if (state.cacheAvailable === true) return '서버 저장이 완료되지 않았습니다. 미동기화 저장은 이 브라우저에 남아 있습니다.';
    if (state.cacheAvailable === false) return '서버 저장이 완료되지 않았습니다. 브라우저에도 보관하지 못했으므로 이 페이지를 닫으면 저장을 잃을 수 있습니다.';
    return '서버 저장이 완료되지 않았습니다. 브라우저 보관 상태를 확인할 수 없으므로 이 페이지를 닫기 전에 다시 시도해주세요.';
  }

  async function onRetry() {
    if (busy || disposed) return;
    busy = true;
    failureNotice = '';
    unsyncedLogoutHref = null;
    render();
    try {
      const result = await cloud.retry();
      if (!disposed) render(result || cloud.getState());
    } catch {
      failureNotice = sessionOnly ? '로그인 상태를 확인하지 못했습니다. 다시 확인해 주세요.' : retentionNotice(cloud.getState());
    } finally {
      busy = false;
      render();
    }
  }

  async function onLogout(event) {
    if (sessionOnly || allowLogout || disposed) return;
    // Every intercepted activation is followed by an ordinary _top link
    // activation, so the browser handles navigation and frame boundaries.
    event.preventDefault();
    if (busy) return;
    const href = authenticationHref(latest.logoutUrl, '/signout-with-chatgpt', doc);
    if (!href) return;
    const userId = latest.user?.id;
    busy = true;
    failureNotice = '';
    unsyncedLogoutHref = null;
    render();
    try {
      await cloud.flush();
      if (disposed) return;
      // A new save can arrive between flush resolving and this continuation.
      // Navigation must use the current queue and authenticated identity.
      const state = cloud.getState();
      render(state);
      const currentHref = authenticationHref(state.logoutUrl, '/signout-with-chatgpt', doc);
      if (state.state === 'ready' && Number(state.pendingCount || 0) === 0
        && state.user && state.user.id === userId && currentHref) {
        allowLogout = true;
        logout.href = currentHref;
        try { logout.click(); } finally { allowLogout = false; }
      } else {
        failureNotice = retentionNotice(state);
        unsyncedLogoutHref = state.user?.id === userId ? currentHref : null;
        element.open = true;
      }
    } catch {
      if (disposed) return;
      const state = cloud.getState();
      failureNotice = retentionNotice(state);
      unsyncedLogoutHref = state.user?.id === userId
        ? authenticationHref(state.logoutUrl, '/signout-with-chatgpt', doc) : null;
      element.open = true;
    } finally {
      busy = false;
      render();
    }
  }

  // Panel controls keep their native keyboard defaults while bubbling game
  // shortcut handlers see only keyboard events originating outside the panel.
  // When the host integrates this component, document capture handlers also
  // need a target.closest('.rop-account') guard; descendants cannot stop them.
  const keyboardEvents = ['keydown', 'keyup', 'keypress'];
  const onKeyboardEvent = (event) => event.stopPropagation();
  const onFullscreen = () => {
    const fullscreen = doc.fullscreenElement || doc.webkitFullscreenElement;
    if (fullscreen && !fullscreen.contains(element)) fullscreen.appendChild(element);
    else if (!fullscreen && element.parentNode !== doc.body) doc.body.appendChild(element);
  };
  keyboardEvents.forEach((name) => element.addEventListener(name, onKeyboardEvent));
  retry.addEventListener('click', onRetry);
  logout.addEventListener('click', onLogout);
  doc.addEventListener('fullscreenchange', onFullscreen);
  doc.addEventListener('webkitfullscreenchange', onFullscreen);
  const unsubscribe = cloud.subscribe(render);
  render(latest);
  onFullscreen();

  return {
    element,
    dispose() {
      if (disposed) return;
      disposed = true;
      if (typeof unsubscribe === 'function') unsubscribe();
      keyboardEvents.forEach((name) => element.removeEventListener(name, onKeyboardEvent));
      retry.removeEventListener('click', onRetry);
      logout.removeEventListener('click', onLogout);
      doc.removeEventListener('fullscreenchange', onFullscreen);
      doc.removeEventListener('webkitfullscreenchange', onFullscreen);
      element.remove();
      style.remove();
    },
  };
}
