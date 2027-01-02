// @ts-check
// Web Storage commits one key at a time. Pair each gallery/reset or inventory
// operation with its auxiliary record, committing the native run envelope last.
// An interrupted write leaves enough information to undo only its own change.
/**
 * @param {any} storage
 * @param {any} key
 * @param {any} raw
 * @returns {any}
 */
function put(storage, key, raw) {
  const result = raw === null ? storage.removeItem(key) : storage.setItem(key, raw);
  if (result === false) throw new Error('rop3 saves: storage rejected ' + key);
}

/**
 * @param {any} storageOf
 * @param {any} publish
 * @param {any} _
 * @returns {any}
 */
export function createRoP3SaveStorage(storageOf, publish, { runKey, profileKey, cashKey, pendingKey }) {
    /**
   * @param {any} error
   * @returns {any}
   */
  const report = (error) => publish('rop3SaveError', String(error?.message ?? error));

    /**
   * @param {any} storage
   * @param {any} _
   * @returns {any}
   */
  function recover(storage, { reading = false, rollback = false } = {}) {
    const raw = storage.getItem(pendingKey);
    if (raw == null) return;
    const tx = JSON.parse(raw);
    if (tx?.version !== 1 || (tx.key !== profileKey && tx.key !== cashKey)
      || (tx.before !== null && typeof tx.before !== 'string')
      || typeof tx.after !== 'string' || typeof tx.run !== 'string') {
      throw new Error('rop3 saves: invalid pending write');
    }
    if (tx.before !== tx.after && (rollback || storage.getItem(runKey) !== tx.run)
      && storage.getItem(tx.key) === tx.after) {
      put(storage, tx.key, tx.before);
    }
    // Once the two records agree, a read can safely continue even if the
    // browser refuses cleanup. Never start a new write against a stale journal.
    try { put(storage, pendingKey, null); } catch (error) {
      if (!reading) throw error;
      report(error);
    }
  }

    /**
   * @param {any} storage
   * @param {any} options
   * @returns {any}
   */
  function open(storage = storageOf(), options = {}) {
    if (!storage) throw new Error('rop3 saves: no storage available');
    recover(storage, options);
    return storage;
  }

    /**
   * @param {any} key
   * @returns {any}
   */
  function readEnvelope(key) {
    let raw;
    try {
      const storage = storageOf();
      if (!storage) return null;
      raw = open(storage, { reading: true }).getItem(key);
    } catch (error) {
      report(error);
      return { corrupt: true, readFailed: true };
    }
    if (raw == null) return null;
    try {
      const value = JSON.parse(raw);
      if (value && typeof value === 'object' && !Array.isArray(value)) return value;
    } catch (error) { report(error); }
    return { corrupt: true };
  }

    /**
   * @param {any} key
   * @param {any} envelope
   * @returns {any}
   */
  function writeEnvelope(key, envelope) {
    try {
      put(open(), key, JSON.stringify(envelope));
      return true;
    } catch (error) {
      report(error);
      return false;
    }
  }

    /**
   * @param {any} run
   * @param {any} key
   * @param {any} auxiliary
   * @returns {any}
   */
  function writePair(run, key, auxiliary) {
    const storage = open();
    const before = storage.getItem(key) ?? null;
    const after = JSON.stringify(auxiliary);
    const next = JSON.stringify(run);
    put(storage, pendingKey, JSON.stringify({ version: 1, key, before, after, run: next }));
    try {
      put(storage, key, after);
      put(storage, runKey, next);
    } catch (error) {
      // If rollback itself fails, leave the journal for the next open().
      try { recover(storage, { rollback: true }); } catch (recoveryError) { report(recoveryError); }
      throw error;
    }
    // Both records have landed. A cleanup failure is safe to retry on open.
    try { put(storage, pendingKey, null); } catch (error) { report(error); }
    return true;
  }

  return { readEnvelope, writeEnvelope, writePair, open };
}
