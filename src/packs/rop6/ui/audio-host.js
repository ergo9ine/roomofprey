// RoP6 (회색도시 2) phone audio HOST ([p6-AUA]): AU2's hunk H5 (the inline app.js IIFE of track AU) moved into a
// module so its rules are unit-testable (tests/rop6-audio-mobile.test.js). No logic change from the verified hunk
// except the stripped QA switch (window.__AU_FORCE_GAIN): the volume route is a pure feature test.
//
// It is the ONE owner of the six pack-6 channel <audio> elements (ids rop6-snd-bgm, rop6-snd-1:0..2, rop6-snd-2:0..1 =
// the device channels BGM{0} FX{0,1,2} VOICE{0,1}, IsNotUseChannel THEATER @0x18daa8 + EvtPlaySound's FX gate
// @0x18e5ee-0x18e606) and adds what a browser needs and the device gets from Android for free:
//  - unlock: on the first TRUSTED gesture every channel element is created and started once inside the gesture
//    (muted silent WAV) — WebKit lets an element start only inside a gesture until one play of it succeeded there;
//    the host AudioContext (the iOS GainNode route) is created there too ([p6-AUA] MF3), never at make() time;
//  - retry: a play() the autoplay policy rejected (NotAllowedError) is remembered and re-issued on the next gesture;
//    an AbortError (a new src replaced the clip) is not a block;
//  - background: cGameManager::NotifySuspend (THEATER @0x18faec) -> cSoundEngineController::NotifySuspend (@0x18d588) ->
//    cAndMediaMgr::NotifySuspend (@0x28ce74) = Pause() of every media object (vtbl+0x50 -> @0x28d9a8) + StopVib
//    (vtbl+0x2c); NotifyResume (@0x28ce88) = Resume() (vtbl+0x54 -> @0x28d958). The host pauses the channels the game
//    wants playing on visibilitychange(hidden)/pagehide and resumes exactly those on visible/pageshow/focus;
//  - interruption: a channel somebody else paused (an OS audio-focus loss) is recovered on the next gesture/visible;
//  - media end: `ended` (and `error`, which never fires `ended`) is reported to the controller (ChFreeWithObject
//    THEATER @0x18e038: frees the channel, releases the BGM duck);
//  - iOS: where element.volume is read-only (Safari keeps it at 1) each channel element is routed
//    MediaElementAudioSourceNode -> GainNode -> destination and the element's `volume` property is re-pointed at the
//    gain (same-origin assets).
// The module touches only the `doc`/`win` it is given (no other global).
//
// The host state lives in one explicit `h` object so the lanes below stay
// small module functions (the createRop6AssetsHost pattern).

export const ROP6_AUDIO_CHANNEL_IDS = Object.freeze(['rop6-snd-bgm', 'rop6-snd-1:0', 'rop6-snd-1:1', 'rop6-snd-1:2', 'rop6-snd-2:0', 'rop6-snd-2:1']);
export const ROP6_SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';

/** element id -> [bus, slot] (the controller's bus:slot key, boot.js `rop6-snd-${key}`), else null. */
export function rop6AudioChannelOf(domId) {
  const m = /^rop6-snd-(?:(\d+):(\d+)|bgm)$/.exec(String(domId || ''));
  if (!m) return null;
  return m[1] === undefined ? [0, 0] : [Number(m[1]), Number(m[2])];
}

/** @param {any} h @param {any} el */
function audioStateOf(h, el) {
  let s = h.live.get(el);
  if (!s) { s = { want: false, bg: false, blocked: false, srcNode: null, gain: null, vol: 1, listeners: null, cancelProbe: null }; h.live.set(el, s); }
  return s;
}

/** @param {any} h */
function audioEnsureCtx(h) {
  if (!h.ctx && h.AC && !h.volumeSettable) { try { h.ctx = new h.AC(); } catch { h.ctx = null; } }
  return h.ctx;
}

/** @param {any} h @param {any} el */
function audioAttachGain(h, el) {
  const s = audioStateOf(h, el);
  const c = audioEnsureCtx(h);
  if (!c || s.gain) return;
  try {
    const src = c.createMediaElementSource(el);
    s.srcNode = src;
    s.gain = c.createGain();
    s.gain.gain.value = s.vol;
    src.connect(s.gain);
    s.gain.connect(c.destination);
  } catch { s.srcNode = null; s.gain = null; }
}

/** @param {any} h */
function audioBox(h) {
  let b = h.doc.getElementById('rop6-audio');
  if (!b) {
    b = h.doc.createElement('div');
    b.id = 'rop6-audio';
    b.setAttribute('data-rop6-audio', '1');
    b.hidden = true;
    h.doc.body.appendChild(b);
  }
  return b;
}

// the controller's play(): remember the intent, never throw, never swallow a block silently
/** @param {any} h @param {any} el */
function audioStart(h, el) {
  const s = audioStateOf(h, el);
  // A real clip now owns this channel, even if the silent play is still pending.
  s.cancelProbe?.();
  s.want = true;
  el.muted = false;
  let p;
  try { p = h.nativePlay.call(el); } catch { s.blocked = true; return undefined; }
  if (p && typeof p.then === 'function') {
    try {
      const derived = p.then(() => { s.blocked = false; }, (err) => {
        let name = null;
        try { name = err && err.name ? String(err.name) : null; } catch { name = null; }
        if (name !== 'AbortError') s.blocked = true;
      });
      if (derived && typeof derived.catch === 'function') derived.catch(() => {});
    } catch { s.blocked = true; }
  }
  return p;
}

/** @param {any} h @param {any} el */
function audioEnded(h, el) {
  // A probe element (or one still carrying the silent unlock WAV) never
  // reports an end — and a hostile/throwing attribute read or controller
  // hook must never escape an `ended`/`error` event as an uncaught fault.
  let src = null;
  let probingEl = false;
  try { src = el.getAttribute('src'); } catch { src = null; }
  try { probingEl = h.probing.has(el); } catch { probingEl = false; }
  if (probingEl || src === ROP6_SILENT_WAV) return;
  try {
    const s = audioStateOf(h, el);
    s.want = false;
    const ch = rop6AudioChannelOf(el.id);
    if (ch && h.hooks.onEnded) {
      try { h.hooks.onEnded(ch[0], ch[1]); } catch { /* expected: a hook fault never escapes the event */ }
    }
  } catch { /* expected: the end-of-clip report is best-effort */ }
}

/** @param {any} h @param {any} el */
function audioWire(h, el) {
  const s = audioStateOf(h, el);
  el.play = function play() { return audioStart(h, el); };
  el.pause = function pause() { s.want = false; s.blocked = false; s.bg = false; return h.nativePause.call(el); };
  const onEnded = () => audioEnded(h, el);
  const onError = () => audioEnded(h, el);
  const onPause = () => { if (!h.probing.has(el) && s.want && !s.bg && !el.ended) s.blocked = true; };
  s.listeners = { onEnded, onError, onPause };
  el.addEventListener('ended', onEnded); // ChFreeWithObject @T 0x18e038: frees the channel, releases the duck
  el.addEventListener('error', onError); // a clip that fails to load never fires `ended`: free it the same way
  el.addEventListener('pause', onPause); // somebody else paused a wanted channel
  if (!h.volumeSettable) {
    Object.defineProperty(el, 'volume', {
      configurable: true,
      get: () => s.vol,
      set: (v) => { s.vol = Math.max(0, Math.min(1, Number(v) || 0)); if (s.gain) s.gain.gain.value = s.vol; },
    });
    // [p6-AUA] MF3: the host AudioContext is created INSIDE the unlock gesture (audioUnlock below calls
    // audioEnsureCtx() + audioAttachGain for every channel), never at make() time — the app makes its title element
    // before any gesture, which used to leave a suspended context around. A volume written before the
    // unlock is kept in s.vol and programmed onto the gain when it attaches (audioAttachGain copies s.vol).
    if (h.unlocked) audioAttachGain(h, el);
  }
  return el;
}

/** @param {any} h @param {any} domId */
function audioMake(h, domId) {
  const el = h.doc.createElement('audio');
  el.id = domId;
  el.preload = 'auto';
  audioBox(h).appendChild(el);
  return audioWire(h, el);
}

/** @param {any} h */
function audioResume(h) {
  if (h.ctx && h.ctx.state === 'suspended') { try { const r = h.ctx.resume(); if (r && r.catch) r.catch(() => {}); } catch { /* expected: resume is best-effort */ } }
  for (const [el, s] of h.live) {
    let retry = false;
    try { retry = !!(s.want && (s.blocked || s.bg) && el.paused && el.getAttribute('src')); } catch { retry = false; }
    if (retry) { s.bg = false; s.blocked = false; audioStart(h, el); }
  }
}

// One silent-WAV unlock probe. `finish` is the ONLY cleanup path (the
// play() promise settling, a synchronous play() throw, or an `error`
// event on the probe element) and it is idempotent and unthrowable:
// every DOM touch is individually guarded, the probe listeners are
// detached, and the derived promise always carries a catch — so a
// rejected play(), a load error fired by the cleanup itself, or a
// throwing attribute/muted/load call can never surface as an unhandled
// rejection or an exception out of the gesture handler, and a failed
// probe simply re-arms `unlocked` for the next gesture.
/** @param {any} h @param {any} el */
function audioProbeEl(h, el) {
  const state = audioStateOf(h, el);
  state.cancelProbe?.();
  let settled = false;
  const finish = (ok, err) => {
    if (settled) return;
    settled = true;
    let name = null;
    try { name = err && err.name ? String(err.name) : null; } catch { name = null; }
    try {
      let src = null;
      try { src = el.getAttribute('src'); } catch { src = null; }
      if (src === ROP6_SILENT_WAV) {
        try { h.nativePause.call(el); } catch { /* expected: pausing the probe clip is best-effort */ }
        try { el.removeAttribute('src'); } catch { /* expected: clearing the probe clip is best-effort */ }
        try { el.load(); } catch { /* expected: reloading after the probe is best-effort */ }
      }
      try { if (!state.want) el.muted = false; } catch { /* expected: unmuting after the probe is best-effort */ }
    } catch { /* expected: probe cleanup never throws */ } finally {
      cancelProbe();
    }
    if (!ok && name !== 'AbortError') h.unlocked = false;
  };
  const onProbeError = () => finish(false, null);
  // Cancellation is synchronous. A later promise settlement cannot touch a
  // disposed channel, unmute a replacement clip or re-arm the next gesture.
  function cancelProbe() {
    settled = true;
    if (state.cancelProbe !== cancelProbe) return;
    state.cancelProbe = null;
    h.probing.delete(el);
    try {
      if (el && typeof el.removeEventListener === 'function') el.removeEventListener('error', onProbeError);
    } catch { /* expected: probe listener cleanup is best-effort */ }
  }
  state.cancelProbe = cancelProbe;
  try { h.probing.add(el); } catch { /* expected: probe bookkeeping is best-effort */ }
  try {
    if (el && typeof el.addEventListener === 'function') el.addEventListener('error', onProbeError);
  } catch { /* expected: the permanent error listener still guards the probe */ }
  try { el.muted = true; } catch (err) { finish(false, err); return; }
  try { el.setAttribute('src', ROP6_SILENT_WAV); } catch (err) { finish(false, err); return; }
  let p;
  try {
    p = h.nativePlay.call(el);
  } catch (err) {
    finish(false, err);
    return;
  }
  try {
    if (p && typeof p.then === 'function') {
      const derived = p.then(() => finish(true, null), (err) => finish(false, err));
      if (derived && typeof derived.catch === 'function') derived.catch(() => {});
    } else {
      finish(true, null);
    }
  } catch (err) {
    finish(false, err);
  }
}

/** @param {any} h */
function audioUnlock(h) {
  if (h.unlocked) return;
  h.unlocked = true;
  audioEnsureCtx(h);
  for (const id of ROP6_AUDIO_CHANNEL_IDS) {
    const el = h.doc.getElementById(id) || audioMake(h, id);
    if (!h.volumeSettable) audioAttachGain(h, el);
    let inUse = false;
    try { inUse = !el.paused || !!el.getAttribute('src'); } catch { inUse = false; }
    if (inUse) continue; // in use: its own play already unlocked it
    audioProbeEl(h, el);
  }
  audioResume(h);
}

/** @param {any} h @param {any} e */
function audioOnGesture(h, e) {
  if (e && e.isTrusted === false) return;
  audioUnlock(h);
  audioResume(h);
}

/** @param {any} h */
function audioOnVis(h) {
  if (h.doc.visibilityState === 'hidden') audioHide(h); else audioResume(h);
}

/** @param {any} h */
function audioHide(h) {
  for (const [el, s] of h.live) { if (s.want && !el.paused && !el.ended) { s.bg = true; h.nativePause.call(el); } }
  if (h.ctx && h.ctx.state === 'running') { try { h.ctx.suspend(); } catch { /* expected: suspend is best-effort */ } }
  // cAndMediaMgr::NotifySuspend also stops the vibrator (T @0x28ce74, vtbl+0x2c)
  try { if (h.win.navigator && typeof h.win.navigator.vibrate === 'function') h.win.navigator.vibrate(0); } catch { /* expected: stopping vibration is best-effort */ }
}

/** @param {any} h */
function audioInstall(h) {
  if (h.installed) return;
  h.installed = true;
  for (const ev of ['pointerup', 'click', 'touchend', 'keydown']) h.doc.addEventListener(ev, h.onGesture, true);
  h.doc.addEventListener('visibilitychange', h.onVis);
  h.win.addEventListener('pagehide', h.onHide);
  h.win.addEventListener('pageshow', h.onResume);
  h.win.addEventListener('focus', h.onResume);
}

/** @param {any} h @param {any} el @param {any} s */
function audioDisposeEl(h, el, s) {
  s.cancelProbe?.();
  if (s.listeners && typeof el.removeEventListener === 'function') {
    try {
      el.removeEventListener('ended', s.listeners.onEnded);
      el.removeEventListener('error', s.listeners.onError);
      el.removeEventListener('pause', s.listeners.onPause);
    } catch { /* expected: detaching channel listeners is best-effort */ }
  }
  try { s.srcNode?.disconnect?.(); } catch { /* expected: disconnecting the source node is best-effort */ }
  try { s.gain?.disconnect?.(); } catch { /* expected: disconnecting the gain node is best-effort */ }
  s.srcNode = null;
  s.gain = null;
  s.listeners = null;
  s.want = false;
  s.bg = false;
  s.blocked = false;
  try { h.nativePause.call(el); } catch { /* expected: pausing a disposed channel is best-effort */ }
  try { el.removeAttribute?.('src'); } catch { /* expected: clearing a disposed channel is best-effort */ }
  try { el.src = ''; } catch { /* expected: clearing a disposed channel is best-effort */ }
  try { el.load?.(); } catch { /* expected: reloading a disposed channel is best-effort */ }
  try { el.remove?.(); } catch { /* expected: removing a disposed channel is best-effort */ }
}

/** @param {any} h */
function audioDispose(h) {
  if (h.installed) {
    h.installed = false;
    if (typeof h.doc.removeEventListener === 'function') {
      for (const ev of ['pointerup', 'click', 'touchend', 'keydown']) h.doc.removeEventListener(ev, h.onGesture, true);
      h.doc.removeEventListener('visibilitychange', h.onVis);
    }
    if (typeof h.win.removeEventListener === 'function') {
      h.win.removeEventListener('pagehide', h.onHide);
      h.win.removeEventListener('pageshow', h.onResume);
      h.win.removeEventListener('focus', h.onResume);
    }
  }
  // MEM-13 / LK-05: disconnect Web Audio nodes, release <audio> decoder buffers,
  // detach element listeners, and close the AudioContext unconditionally.
  for (const [el, s] of [...h.live.entries()]) audioDisposeEl(h, el, s);
  h.live.clear();
  h.hooks.onEnded = null;
  h.unlocked = false;
  try { h.doc.getElementById('rop6-audio')?.remove?.(); } catch { /* expected: removing the audio box is best-effort */ }
  if (h.ctx) {
    const c = h.ctx;
    h.ctx = null;
    try {
      const res = c.close?.();
      if (res && typeof res.catch === 'function') res.catch(() => {});
    } catch { /* expected: closing the AudioContext is best-effort */ }
  }
}

/**
 * @param {{doc: Document, win: Window}} env the document/window the host owns (a test passes fakes).
 * @returns {{make, install, unlock, resume, hide, live, hooks, volumeSettable, context}}
 */
export function createRoP6AudioHost({ doc, win } = {}) {
  if (!doc || !win) throw new Error('rop6 audio host: doc and win required');
  const proto = win.HTMLMediaElement && win.HTMLMediaElement.prototype;
  if (!proto || typeof proto.play !== 'function' || typeof proto.pause !== 'function') throw new Error('rop6 audio host: HTMLMediaElement.prototype.play/pause required');
  const volumeSettable = (() => {
    try { const t = new win.Audio(); t.volume = 0.5; return t.volume === 0.5; } catch { return true; }
  })();
  const h = {
    doc,
    win,
    nativePlay: proto.play,
    nativePause: proto.pause,
    AC: win.AudioContext || win.webkitAudioContext,
    volumeSettable,
    live: new Map(), // el -> { want, bg, blocked, gain, vol }
    probing: new WeakSet(), // elements running the silent-WAV unlock probe
    hooks: { onEnded: null }, // (bus, slot) -> controller.channelEnded (set where the controller exists)
    ctx: null,
    unlocked: false,
    installed: false,
    onGesture: null,
    onVis: null,
    onHide: null,
    onResume: null,
  };
  h.onGesture = (e) => audioOnGesture(h, e);
  h.onVis = () => audioOnVis(h);
  h.onHide = () => audioHide(h);
  h.onResume = () => audioResume(h);
  return {
    make: (domId) => audioMake(h, domId),
    install: () => audioInstall(h),
    dispose: () => audioDispose(h),
    unlock: () => audioUnlock(h),
    resume: () => audioResume(h),
    hide: () => audioHide(h),
    live: h.live,
    hooks: h.hooks,
    get volumeSettable() { return volumeSettable; },
    get context() { return h.ctx; },
  };
}
