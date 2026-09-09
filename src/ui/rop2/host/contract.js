/** RoP2 host-adapter LAYER — shared contract (adapter owner).
 *
 * Every adapter in this directory is a factory `create(...ctx)` returning the
 * UNIFORM lifecycle documented here. Adapters own NO geometry and NO policy:
 * all numbers/plan builders come from the committed pure modules
 * (src/render/rop2/*, src/game/rop2/*, src/resources/rop2/*) which are
 * imported, never duplicated.
 *
 * ctx contract (all adapters):
 *  - ctx.ctx            2D context already scaled to the 240x400 logical space
 *  - ctx.canvas         canvas element (dataset fallback publisher)
 *  - ctx.publish(key, value)   dataset publisher (preferred over ctx.canvas)
 *  - ctx.mapper         { toLogical(clientX, clientY) -> {x, y} } — the host
 *                       maps client pointer coords; adapters never read
 *                       getBoundingClientRect themselves. handlePointer is
 *                       called with LOGICAL coords (0..240 / 0..400).
 *  - ctx.gameTickMs     native frame pitch (default 50 ms = MyTimer 20 fps,
 *                       MenuFrame frame rate 0x68b4c `mov r0,#0x14`)
 *  - ctx.content()      the loadRoP2Content index (text banks / catalogs) or null
 *  - ctx.assets()       resolved art bundle {banks, sprites, spriteImages,
 *                       font} or null while the host loader is still pending
 *  - ctx.session        SINGLE seam to the live game controller — every
 *                       session-facing call goes through a documented optional
 *                       method on this object (callSeam below). The boot/VM
 *                       modules are being refactored in parallel; adapters
 *                       must never touch session fields directly.
 *
 * Uniform lifecycle (returned object):
 *  mount() -> boolean      attach, publish initial dataset state
 *  tick(dtMs) -> frames    advance the pure state machine by dtMs (frame
 *                          accumulator, one due step per ctx.gameTickMs)
 *  paint() -> audit|null   build the plan from pure state + replay it on
 *                          ctx.ctx via the committed painter; null while the
 *                          surface shows nothing or art is pending
 *  handlePointer(lx, ly) -> verdict string | null   LOGICAL coords
 *  handleClientPointer(cx, cy) -> verdict           maps via ctx.mapper first
 *  handleKey(key) -> verdict string | null   'up'|'down'|'left'|'right'|'OK'|'CLR'
 *  dismiss() -> boolean    back/close gesture for the surface
 *  unmount() -> boolean    detach; the adapter stays inert afterwards
 *  status() -> object      small serialisable summary (harness mirror)
 *
 * Surfaces that have no visuals or no input (audio, saves) still expose the
 * full lifecycle; the absent legs are documented no-ops, so the controller
 * may drive every adapter with one pump.
 *
 * Failure policy: committed painters THROW on malformed plans/art (fail
 * closed). Adapters catch at the paint boundary, publish the message on the
 * surface's `rop2*Error` dataset key and return null — the browser host never
 * dies inside a rAF paint, and the headless harness sees the failure.
 */

/** MyTimer_setFrameRateMenu @0x68b4c: menus/title/overlays run at 20 fps. */
export const ROP2_HOST_TICK_MS = 50;

/** Skip-drive step bound (drainSkipDrive parity in src/game/rop2/boot.js). */
export const ROP2_SKIP_LIMIT = 300;

/** Frame accumulator: converts wall dt into whole native frames. */
export function makeFrameClock(ctx = {}, options = {}) {
  const fixed = options.fixed ?? false;
  let customTickMs = null;
  const clock = {
    get tickMs() {
      if (customTickMs !== null) return customTickMs;
      if (fixed) return ROP2_HOST_TICK_MS;
      if (typeof ctx.gameTickMs === 'function') {
        const v = ctx.gameTickMs();
        if (Number.isFinite(v) && v > 0) return v;
      }
      if (Number.isFinite(ctx.gameTickMs) && ctx.gameTickMs > 0) return ctx.gameTickMs;
      return ROP2_HOST_TICK_MS;
    },
    set tickMs(val) {
      customTickMs = val;
    },
    frames: 0,
    carry: 0,
    get tick() { return clock.frames; },
    /** Run `onDue(frameIndex)` once per due frame; returns the count run. */
    advance(dtMs, onDue) {
      if (!Number.isFinite(dtMs) || dtMs <= 0) return 0;
      const target = clock.tickMs;
      // S07-02: MIDASKernelManager::timerLoop @0x80a98-0x80aa4 / @0x80b7c-0x80b80
      // admits a scheduled callback when unsigned now+10 > deadline (up to 9 ms
      // early) and MyTimer_setTimerAfterPaint @0x68b64 re-arms fresh without
      // negative carry debt, so an early-admitted callback still runs its full
      // timerCB (MainFrame_Process @0x68c80 + MainFrame_Render @0x68c84).
      if (clock.carry === 0 && dtMs < target && dtMs + 10 > target) {
        clock.frames += 1;
        if (onDue) onDue(clock.frames);
        return 1;
      }
      clock.carry += dtMs;
      let run = 0;
      while (clock.carry >= target) {
        clock.carry -= target;
        clock.frames += 1;
        run += 1;
        if (onDue) onDue(clock.frames);
      }
      return run;
    },
    /** Step exactly one native frame regardless of accumulated carry. */
    step(onDue) {
      clock.frames += 1;
      if (onDue) onDue(clock.frames);
      return 1;
    },
  };
  return clock;
}

/** Dataset publisher: ctx.publish wins; else canvas.dataset; else silent. */
export function makePublisher(ctx = {}) {
  if (typeof ctx.publish === 'function') {
    return (key, value) => { ctx.publish(key, String(value)); };
  }
  const dataset = ctx.canvas?.dataset;
  if (dataset) {
    return (key, value) => {
      try { dataset[key] = String(value); } catch { /* detached node */ }
    };
  }
  return () => {};
}

/** The ONLY session-facing access: optional, guarded, documented per adapter. */
export function callSeam(session, name, ...args) {
  if (!session || typeof session[name] !== 'function') return null;
  return session[name](...args);
}

/** Client->logical bridge built on the ctx.mapper contract. */
export function clientPointer(ctx, handlePointer) {
  return (clientX, clientY) => {
    const p = ctx.mapper?.toLogical?.(clientX, clientY);
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
    return handlePointer(p.x, p.y);
  };
}

/** JSON with a size cap (dataset values stay bounded). */
export function jsonCap(value, limit = 900) {
  let s;
  try { s = JSON.stringify(value); } catch { s = String(value); }
  if (typeof s !== 'string') s = String(s);
  return s.length > limit ? `${s.slice(0, limit)}…` : s;
}

/** Text-bank lookup over the content index (t/T_SYS / t/T_GM / t/T_MAINM /
 *  t/T_S). Returns null (never a placeholder) so callers can fail closed. */
export function bankText(content, bankName, id) {
  const v = content?.textBanks?.[bankName]?.entries?.[id];
  return typeof v === 'string' && v.length > 0 ? v : null;
}

/** Uniform-shape guard for the returned adapter objects (tests + wiring). */
export const ROP2_ADAPTER_LIFECYCLE = Object.freeze([
  'mount', 'tick', 'paint', 'handlePointer', 'handleClientPointer',
  'handleKey', 'dismiss', 'unmount', 'status',
]);
