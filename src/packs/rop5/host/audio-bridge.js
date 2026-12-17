// @ts-check
/**
 * Pack 5 audio bridge: the `#btn-sound` toggle, frame-owned `<audio>`
 * elements (`#rop5-bgm` / `#rop5-sfx-*` / `#rop5-voice-*`), media-port
 * suspend/resume/flush, and the published `data-rop5-bgm` state.
 *
 * Every device action rides the runtime media port; only DOM nodes and the
 * shell's `bgm:` line live here.
 */

const ROP5_BGM_ACTIVE_STATES = new Set(['playing', 'deferred', 'starting']);
const ROP5_BGM_STOPPED_STATES = new Set(['stopped', 'idle', 'silent']);

/**
 * Attach an event listener through the runtime scope when available so
 * teardown is one scope disposal away.
 * @param {any} target
 * @param {string} type
 * @param {any} handler
 * @param {any} scope
 * @returns {void}
 */
function listen(target, type, handler, scope) {
  if (!target || typeof target.addEventListener !== 'function') return;
  if (scope && typeof scope.addEventListener === 'function') {
    scope.addEventListener(target, type, handler);
    return;
  }
  target.addEventListener(type, handler);
}

/** @param {any} audio @returns {string} */
function readRoP5BgmStateStr(audio) {
  const bgmState = audio?.bgmState?.();
  return typeof bgmState?.state === 'string' ? bgmState.state : '';
}

/** @param {any} ch0 @returns {boolean} */
function bgmChannelHasTrack(ch0) {
  return Boolean(ch0 && (ch0.playing || ch0.index >= 0));
}

/** @param {boolean} hasTrack @param {string} stateStr @returns {boolean} */
function isBgmActiveState(hasTrack, stateStr) {
  return hasTrack || ROP5_BGM_ACTIVE_STATES.has(stateStr);
}

/**
 * @param {boolean} suspended
 * @param {string} stateStr
 * @param {any} bgmEl
 * @returns {boolean}
 */
function isBgmPausedState(suspended, stateStr, bgmEl) {
  if (suspended || stateStr === 'paused') return true;
  return stateStr === 'playing' && Boolean(bgmEl?.paused);
}

/**
 * @param {any} audio
 * @param {boolean} suspended
 * @param {any} bgmEl
 * @returns {string}
 */
function resolveRoP5BgmChannelState(audio, suspended, bgmEl) {
  const stateStr = readRoP5BgmStateStr(audio);
  const ch0 = audio?.snapshot?.()?.ch?.[0];
  const hasTrack = bgmChannelHasTrack(ch0);
  if (stateStr.startsWith('refused:') && (!ch0 || hasTrack)) return stateStr;
  if ((ch0 && !hasTrack) || ROP5_BGM_STOPPED_STATES.has(stateStr)) return 'stopped';
  if (!isBgmActiveState(hasTrack, stateStr)) return stateStr === 'paused' ? 'paused' : 'stopped';
  return isBgmPausedState(suspended, stateStr, bgmEl) ? 'paused' : 'playing';
}

/**
 * Resolve the published BGM state from the audio host snapshot, the media
 * suspend flag, the sound toggle, or a named refusal.
 * @param {{
 *   audio?: any,
 *   suspended?: boolean,
 *   refusal?: any,
 *   muted?: boolean,
 *   bgmEl?: any,
 * }} [opts]
 * @returns {string}
 */
export function resolveRoP5BgmState(opts = {}) {
  const { audio, suspended = false, refusal = null, muted = false, bgmEl = null } = opts;
  if (refusal) {
    const msg = String(refusal);
    return msg.startsWith('refused:') ? msg : `refused:${msg}`;
  }
  if (muted || audio?.isMuted?.()) return 'muted';
  return resolveRoP5BgmChannelState(audio, suspended, bgmEl);
}

/** @param {any} button @param {boolean} muted @returns {void} */
function syncSoundButtonUi(button, muted) {
  if (!button) return;
  button.textContent = muted ? '소리 꺼짐' : '소리 켜짐';
  button.setAttribute('aria-pressed', String(!muted));
}

/** @param {any} doc @param {boolean} muted @returns {void} */
function syncAudioDomMuted(doc, muted) {
  if (!doc || typeof doc.getElementById !== 'function') return;
  const box = doc.getElementById('rop5-audio');
  const nodes = box && typeof box.querySelectorAll === 'function' ? [...box.querySelectorAll('audio')] : [];
  const bgmEl = doc.getElementById('rop5-bgm');
  if (bgmEl && !nodes.includes(bgmEl)) nodes.push(bgmEl);
  for (const el of nodes) el.muted = muted;
}

/** @param {any} shell @param {string} bgmValue @returns {void} */
function refreshShellBgmLine(shell, bgmValue) {
  const row = shell?.querySelector?.('[data-rop5-line="bgm"]');
  if (row) row.textContent = `bgm: ${bgmValue}`;
}

/**
 * DOM fallback for hosts whose media port does not create nodes: the BGM id
 * and `<audio>` shape stay identical to `rop5-cases.mjs` / `rop5-mobile.mjs`.
 * @param {any} doc
 * @param {string} domId
 * @param {boolean} muted
 * @returns {any}
 */
function createDomAudioElement(doc, domId, muted) {
  if (!doc || typeof doc.createElement !== 'function') return null;
  const found = typeof doc.getElementById === 'function' ? doc.getElementById(domId) : null;
  if (found) {
    found.muted = muted;
    return found;
  }
  let box = typeof doc.getElementById === 'function' ? doc.getElementById('rop5-audio') : null;
  if (!box) {
    box = doc.createElement('div');
    box.id = 'rop5-audio';
    box.setAttribute('data-rop5-audio', '1');
    box.hidden = true;
    doc.body?.appendChild?.(box);
  }
  const el = doc.createElement('audio');
  el.id = domId;
  el.setAttribute('data-rop5-audio', domId);
  el.preload = 'auto';
  el.muted = muted;
  box.appendChild(el);
  return el;
}

/** @param {any} audio @returns {void} */
function flushFirstAudio(audio) {
  try {
    if (audio && typeof audio.firstGesture === 'function') audio.firstGesture();
  } catch (err) {
    void err; // BGM state stays observable via the dataset; queued input drains normally.
  }
}

/**
 * Create the Pack 5 audio controller.
 * @param {{
 *   ports: import('../../../runtime/ports.js').RuntimePorts,
 *   doc?: any,
 *   shell?: any,
 *   canvas: any,
 *   scope?: any,
 *   getBoot?: () => any,
 *   getAudio?: () => any,
 * }} args
 * @returns {{
 *   isMuted: () => boolean,
 *   setMuted: (nextMuted: boolean) => void,
 *   createAudioElement: (spec: { domId: string }) => any,
 *   unlockAudio: () => void,
 *   suspend: () => void,
 *   resume: () => void,
 *   flushFirstAudio: (audio: any) => void,
 *   syncBgmDataset: (audio: any, refusal?: any, muted?: boolean, suspended?: boolean) => string,
 *   refreshShellLine: () => void,
 *   dispose: () => void,
 * }}
 */
export function createRoP5AudioController({
  ports,
  doc = null,
  shell = null,
  canvas,
  scope = null,
  getBoot = () => null,
  getAudio = null,
}) {
  let muted = false;
  let disposed = false;
  const button = doc && typeof doc.getElementById === 'function' ? doc.getElementById('btn-sound') : null;
  const mutedNow = () => disposed || getBoot()?.suspendedOf?.() === true;

  /** @returns {any} */
  function audioHost() {
    if (typeof getAudio === 'function') return getAudio();
    return getBoot()?.hosts?.audio ?? null;
  }

  /** @param {string} bgmValue @returns {void} */
  function publishBgm(bgmValue) {
    if (!canvas?.dataset) return;
    canvas.dataset.rop5Bgm = bgmValue;
    refreshShellBgmLine(shell, bgmValue);
  }

  /** @param {boolean} nextMuted @returns {void} */
  function applyMuted(nextMuted) {
    muted = nextMuted === true;
    syncSoundButtonUi(button, muted);
    syncAudioDomMuted(doc, muted);
    try { ports.media.setMuted(muted); } catch { /* expected: media teardown */ }
    const audio = audioHost();
    try { audio?.setMuted?.(muted); } catch { /* expected: audio host teardown */ }
    if (!muted && !mutedNow()) flushFirstAudio(audio);
    const state = resolveRoP5BgmState({
      audio,
      suspended: getBoot()?.suspendedOf?.() === true,
      muted,
      bgmEl: readBgmElement(doc),
    });
    publishBgm(state);
  }

  /** @param {any} audio @param {any} refusal @param {boolean} nextMuted @param {boolean} suspended @returns {string} */
  function syncBgmDataset(audio, refusal = null, nextMuted = muted, suspended = false) {
    const state = resolveRoP5BgmState({
      audio,
      suspended,
      refusal,
      muted: nextMuted,
      bgmEl: readBgmElement(doc),
    });
    publishBgm(state);
    return state;
  }

  syncSoundButtonUi(button, muted);
  syncAudioDomMuted(doc, muted);
  listen(button, 'click', () => {
    if (disposed) return;
    applyMuted(!muted);
  }, scope);

  return Object.freeze({
    isMuted: () => muted,
    setMuted: (nextMuted) => applyMuted(nextMuted),
    createAudioElement({ domId }) {
      const id = String(domId);
      const node = acquireMediaNode(ports, id, muted);
      return node ?? createDomAudioElement(doc, id, muted);
    },
    unlockAudio() {
      if (disposed) return;
      try { ports.media.unlock(); } catch { /* expected: media teardown */ }
      flushFirstAudio(audioHost());
      syncBgmDataset(audioHost(), null, muted, getBoot()?.suspendedOf?.() === true);
    },
    suspend() {
      if (disposed) return;
      try { ports.media.suspend(); } catch { /* expected: media teardown */ }
    },
    resume() {
      if (disposed) return;
      try { ports.media.resume(); } catch { /* expected: media teardown */ }
    },
    flushFirstAudio,
    syncBgmDataset,
    refreshShellLine() {
      refreshShellBgmLine(shell, canvas?.dataset?.rop5Bgm ?? 'none');
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      try { ports.media.dispose(); } catch { /* expected: media teardown */ }
    },
  });
}

/** @param {any} doc @returns {any} */
function readBgmElement(doc) {
  return doc && typeof doc.getElementById === 'function' ? doc.getElementById('rop5-bgm') : null;
}

/**
 * Ask the media port for the channel node; a custom harness port may return
 * a non-element, in which case the DOM fallback owns the node.
 * @param {any} ports
 * @param {string} id
 * @param {boolean} muted
 * @returns {any}
 */
function acquireMediaNode(ports, id, muted) {
  try {
    const node = ports.media.acquireChannel?.(id);
    if (node && typeof node.setAttribute === 'function') {
      if (!node.id) node.id = id;
      node.muted = muted;
      return node;
    }
  } catch {
    /* expected: non-media harness without channel nodes */
  }
  return null;
}
