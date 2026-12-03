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

export const ROP6_AUDIO_CHANNEL_IDS = Object.freeze(['rop6-snd-bgm', 'rop6-snd-1:0', 'rop6-snd-1:1', 'rop6-snd-1:2', 'rop6-snd-2:0', 'rop6-snd-2:1']);
export const ROP6_SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';

/** element id -> [bus, slot] (the controller's bus:slot key, boot.js `rop6-snd-${key}`), else null. */
export function rop6AudioChannelOf(domId) {
  const m = /^rop6-snd-(?:(\d+):(\d+)|bgm)$/.exec(String(domId || ''));
  if (!m) return null;
  return m[1] === undefined ? [0, 0] : [Number(m[1]), Number(m[2])];
}

/**
 * @param {{doc: Document, win: Window}} env the document/window the host owns (a test passes fakes).
 * @returns {{make, install, unlock, resume, hide, live, hooks, volumeSettable, context}}
 */
export function createRoP6AudioHost({ doc, win } = {}) {
  if (!doc || !win) throw new Error('rop6 audio host: doc and win required');
  const proto = win.HTMLMediaElement && win.HTMLMediaElement.prototype;
  if (!proto || typeof proto.play !== 'function' || typeof proto.pause !== 'function') throw new Error('rop6 audio host: HTMLMediaElement.prototype.play/pause required');
  const nativePlay = proto.play;
  const nativePause = proto.pause;
  const AC = win.AudioContext || win.webkitAudioContext;
  const volumeSettable = (() => {
    try { const t = new win.Audio(); t.volume = 0.5; return t.volume === 0.5; } catch { return true; }
  })();
  const live = new Map(); // el -> { want, bg, blocked, gain, vol }
  const probing = new WeakSet(); // elements running the silent-WAV unlock probe
  const hooks = { onEnded: null }; // (bus, slot) -> controller.channelEnded (set where the controller exists)
  let ctx = null;
  let unlocked = false;
  let installed = false;
  const st = (el) => {
    let s = live.get(el);
    if (!s) { s = { want: false, bg: false, blocked: false, srcNode: null, gain: null, vol: 1, listeners: null }; live.set(el, s); }
    return s;
  };
  const ensureCtx = () => {
    if (!ctx && AC && !volumeSettable) { try { ctx = new AC(); } catch { ctx = null; } }
    return ctx;
  };
  const attachGain = (el) => {
    const s = st(el);
    const c = ensureCtx();
    if (!c || s.gain) return;
    try {
      const src = c.createMediaElementSource(el);
      s.srcNode = src;
      s.gain = c.createGain();
      s.gain.gain.value = s.vol;
      src.connect(s.gain);
      s.gain.connect(c.destination);
    } catch { s.srcNode = null; s.gain = null; }
  };
  const box = () => {
    let b = doc.getElementById('rop6-audio');
    if (!b) {
      b = doc.createElement('div');
      b.id = 'rop6-audio';
      b.setAttribute('data-rop6-audio', '1');
      b.hidden = true;
      doc.body.appendChild(b);
    }
    return b;
  };
  // the controller's play(): remember the intent, never throw, never swallow a block silently
  const start = (el) => {
    const s = st(el);
    probing.delete(el);
    s.want = true;
    el.muted = false;
    let p;
    try { p = nativePlay.call(el); } catch { s.blocked = true; return undefined; }
    if (p && typeof p.then === 'function') p.then(() => { s.blocked = false; }, (err) => { if (!err || err.name !== 'AbortError') s.blocked = true; });
    return p;
  };
  const ended = (el) => {
    if (probing.has(el) || el.getAttribute('src') === ROP6_SILENT_WAV) return;
    const s = st(el);
    s.want = false;
    const ch = rop6AudioChannelOf(el.id);
    if (ch && hooks.onEnded) hooks.onEnded(ch[0], ch[1]);
  };
  const wire = (el) => {
    const s = st(el);
    el.play = function play() { return start(el); };
    el.pause = function pause() { s.want = false; s.blocked = false; s.bg = false; return nativePause.call(el); };
    const onEnded = () => ended(el);
    const onError = () => ended(el);
    const onPause = () => { if (!probing.has(el) && s.want && !s.bg && !el.ended) s.blocked = true; };
    s.listeners = { onEnded, onError, onPause };
    el.addEventListener('ended', onEnded); // ChFreeWithObject @T 0x18e038: frees the channel, releases the duck
    el.addEventListener('error', onError); // a clip that fails to load never fires `ended`: free it the same way
    el.addEventListener('pause', onPause); // somebody else paused a wanted channel
    if (!volumeSettable) {
      Object.defineProperty(el, 'volume', {
        configurable: true,
        get: () => s.vol,
        set: (v) => { s.vol = Math.max(0, Math.min(1, Number(v) || 0)); if (s.gain) s.gain.gain.value = s.vol; },
      });
      // [p6-AUA] MF3: the host AudioContext is created INSIDE the unlock gesture (unlock() below calls
      // ensureCtx() + attachGain for every channel), never at make() time — the app makes its title element
      // before any gesture, which used to leave a suspended context around. A volume written before the
      // unlock is kept in s.vol and programmed onto the gain when it attaches (attachGain copies s.vol).
      if (unlocked) attachGain(el);
    }
    return el;
  };
  const make = (domId) => {
    const el = doc.createElement('audio');
    el.id = domId;
    el.preload = 'auto';
    box().appendChild(el);
    return wire(el);
  };
  const resume = () => {
    if (ctx && ctx.state === 'suspended') { try { const r = ctx.resume(); if (r && r.catch) r.catch(() => {}); } catch { /* best-effort */ } }
    for (const [el, s] of live) {
      if (s.want && (s.blocked || s.bg) && el.paused && el.getAttribute('src')) { s.bg = false; s.blocked = false; start(el); }
    }
  };
  const unlock = () => {
    if (unlocked) return;
    unlocked = true;
    ensureCtx();
    for (const id of ROP6_AUDIO_CHANNEL_IDS) {
      const el = doc.getElementById(id) || make(id);
      if (!volumeSettable) attachGain(el);
      if (!el.paused || el.getAttribute('src')) continue; // in use: its own play already unlocked it
      const finish = (ok, err) => {
        try {
          if (el.getAttribute('src') === ROP6_SILENT_WAV) {
            try { nativePause.call(el); } catch { /* best-effort */ }
            el.removeAttribute('src');
            try { el.load(); } catch { /* best-effort */ }
          }
          if (!st(el).want) el.muted = false;
        } finally {
          probing.delete(el);
        }
        if (!ok && (!err || err.name !== 'AbortError')) unlocked = false;
      };
      probing.add(el);
      el.muted = true;
      el.setAttribute('src', ROP6_SILENT_WAV);
      let p;
      try {
        p = nativePlay.call(el);
      } catch (err) {
        finish(false, err);
        continue;
      }
      if (p && typeof p.then === 'function') p.then(() => finish(true, null), (err) => finish(false, err));
      else finish(true, null);
    }
    resume();
  };
  const onGesture = (e) => { if (e && e.isTrusted === false) return; unlock(); resume(); };
  const onVis = () => { if (doc.visibilityState === 'hidden') hide(); else resume(); };
  const hide = () => {
    for (const [el, s] of live) { if (s.want && !el.paused && !el.ended) { s.bg = true; nativePause.call(el); } }
    if (ctx && ctx.state === 'running') { try { ctx.suspend(); } catch { /* ok */ } }
    // cAndMediaMgr::NotifySuspend also stops the vibrator (T @0x28ce74, vtbl+0x2c)
    try { if (win.navigator && typeof win.navigator.vibrate === 'function') win.navigator.vibrate(0); } catch { /* best-effort */ }
  };
  const install = () => {
    if (installed) return;
    installed = true;
    for (const ev of ['pointerup', 'click', 'touchend', 'keydown']) doc.addEventListener(ev, onGesture, true);
    doc.addEventListener('visibilitychange', onVis);
    win.addEventListener('pagehide', hide);
    win.addEventListener('pageshow', resume);
    win.addEventListener('focus', resume);
  };
  const dispose = () => {
    if (installed) {
      installed = false;
      if (typeof doc.removeEventListener === 'function') {
        for (const ev of ['pointerup', 'click', 'touchend', 'keydown']) doc.removeEventListener(ev, onGesture, true);
        doc.removeEventListener('visibilitychange', onVis);
      }
      if (typeof win.removeEventListener === 'function') {
        win.removeEventListener('pagehide', hide);
        win.removeEventListener('pageshow', resume);
        win.removeEventListener('focus', resume);
      }
    }
    // MEM-13 / LK-05: disconnect Web Audio nodes, release <audio> decoder buffers,
    // detach element listeners, and close the AudioContext unconditionally.
    for (const [el, s] of [...live.entries()]) {
      if (s.listeners && typeof el.removeEventListener === 'function') {
        try {
          el.removeEventListener('ended', s.listeners.onEnded);
          el.removeEventListener('error', s.listeners.onError);
          el.removeEventListener('pause', s.listeners.onPause);
        } catch { /* best-effort */ }
      }
      try { s.srcNode?.disconnect?.(); } catch { /* best-effort */ }
      try { s.gain?.disconnect?.(); } catch { /* best-effort */ }
      s.srcNode = null;
      s.gain = null;
      s.listeners = null;
      s.want = false;
      s.bg = false;
      s.blocked = false;
      try { nativePause.call(el); } catch { /* best-effort */ }
      try { el.removeAttribute?.('src'); } catch { /* best-effort */ }
      try { el.src = ''; } catch { /* best-effort */ }
      try { el.load?.(); } catch { /* best-effort */ }
      try { el.remove?.(); } catch { /* best-effort */ }
    }
    live.clear();
    hooks.onEnded = null;
    unlocked = false;
    try { doc.getElementById('rop6-audio')?.remove?.(); } catch { /* best-effort */ }
    if (ctx) {
      const c = ctx;
      ctx = null;
      try {
        const res = c.close?.();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch { /* best-effort */ }
    }
  };
  return {
    make, install, dispose, unlock, resume, hide, live, hooks,
    get volumeSettable() { return volumeSettable; },
    get context() { return ctx; },
  };
}
