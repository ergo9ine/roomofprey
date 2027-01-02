// @ts-check
const tracked = new WeakSet();

/** Attach Pack 1's transient EventMgr text-color state to a host session. */
export function trackNativeNotebookColor(/** @type {any} */ session) {
  if (session?.gamePack?.id !== 1 || tracked.has(session)) return session;
  tracked.add(session);
  // A restored room checkpoint may already have started its first dialogue.
  session.nativeCheckColorPrv = session.wait === 'dialogue' && session.dialogue != null;
  for (const name of ['resetTransient', 'enterMap', 'endEventToIdle']) {
    const original = session[name];
    session[name] = function (/** @type {any} */ ...args) {
      // EventMgr_setEvent 0x398dc / endEvent 0x38014 call initTemp;
      // its 0x37fa4..0x37fb4 clears _checkColorPrv.
      this.nativeCheckColorPrv = false;
      return original.apply(this, args);
    };
  }
  const execute = session.execute;
  session.execute = function (/** @type {any} */ entry, /** @type {any} */ instruction) {
    const self = /** @type {any} */ (this);
    // onFunctions 0x3894c..0x38964 routes 34..40 to setTextScript.
    // 0x375a8 bypasses skipped text; 0x37664..0x37670 sets the flag.
    if (!self.skipping && instruction.opcode >= 34 && instruction.opcode <= 40) {
      self.nativeCheckColorPrv = true;
    }
    return execute.call(self, entry, instruction);
  };
  return session;
}
