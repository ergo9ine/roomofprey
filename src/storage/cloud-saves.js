/**
 * Optional account save transport. Importing this module does not access storage
 * or the network. A future host may create and initialize an instance before
 * injecting it into the games' existing Storage-compatible save seams.
 *
 * Authenticated data lives in an account-specific cache and durable pending
 * journal. Guest saves remain separate and are uploaded only by an explicit
 * importGuestSaves() call. Remote writes use revision CAS; overlapping edits
 * stop for conflict resolution instead of silently overwriting another device.
 */

const CACHE_FORMAT = 'roomofprey.cloud-cache/1';
const CACHE_PREFIX = 'roomofprey.cloud-cache.';
const OWN = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/** Shared client/server allowlist. Chooser, debug mirrors and probes stay local. */
export function isCloudSaveKey(key) {
  if (typeof key !== 'string') return false;
  return /^(?:roomofprey\.(?:profile|rank|endings|save\.(?:quick:0|manual:[0-2]))|roomofprey2\.(?:profile|save\.(?:at|sob))|roomofprey3\.(?:profile|save\.(?:run|o_g))|roomofprey4\.(?:profile|save\.(?:run|slot[0-2]|slotEvent[0-2]|kgame[0-2]|first|cash|costume))|roomofprey5\.(?:sfa|agree|pos|(?:b|dg)\.(?:0|[1-9]\d{0,2}))|roomofprey6\.(?:save|pos|files\.(?:moderncity_state_v1\.dat|roomofprey6\.(?:port|pos)\.json))|rop6\.theater\.dat\.v1)$/.test(key);
}

export function cloudSaveCacheKey(userId) {
  return `${CACHE_PREFIX}${encodeURIComponent(String(userId))}`;
}

function createMemoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(String(key)) ?? null,
    setItem: (key, value) => { values.set(String(key), String(value)); },
    removeItem: (key) => { values.delete(String(key)); },
    clear: () => { values.clear(); },
    key: (index) => [...values.keys()][index] ?? null,
    get length() { return values.size; },
  };
}

function browserStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

function ownEntries(input, allowNull = false) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid save entries');
  const entries = Object.create(null);
  for (const [key, value] of Object.entries(input)) {
    if (!isCloudSaveKey(key) || (typeof value !== 'string' && !(allowNull && value === null))) {
      throw new Error('Invalid save entry');
    }
    entries[key] = value;
  }
  return entries;
}

function valueAt(entries, key) {
  return OWN(entries, key) ? entries[key] : null;
}

function applyChanges(entries, changes) {
  const result = Object.assign(Object.create(null), entries);
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) delete result[key];
    else result[key] = value;
  }
  return result;
}

function validateSnapshot(value) {
  if (!Number.isSafeInteger(value?.revision) || value.revision < 0) throw new Error('Invalid save revision');
  return { revision: value.revision, entries: ownEntries(value.entries) };
}

/**
 * @param {{storage?: object|null, fetch?: Function, debounceMs?: number,
 * requestTimeoutMs?: number, maxChanges?: number, maxBodyBytes?: number,
 * maxValueBytes?: number, keyFilter?: Function, cacheNamespace?: string,
 * sessionUrl?: string}} options
 * @returns {object} Storage-shaped object with initialize/getState/subscribe/
 * flush/retry/importGuestSaves/resolveConflicts/dispose methods.
 */
export function createCloudSaveStorage(options = {}) {
  const acceptsKey = (key) => isCloudSaveKey(key) && (!options.keyFilter || options.keyFilter(key));
  const namespace = options.cacheNamespace === undefined ? '' : String(options.cacheNamespace);
  if (namespace && !/^[a-z0-9-]{1,40}$/.test(namespace)) throw new TypeError('Invalid save cache namespace');
  const scopedCacheKey = (userId) => `${cloudSaveCacheKey(userId)}${namespace ? `.scope.${namespace}` : ''}`;
  const sessionUrl = options.sessionUrl ?? '/api/session';
  const backing = options.storage === undefined ? browserStorage() : options.storage;
  const fetcher = options.fetch ?? globalThis.fetch;
  const debounceMs = options.debounceMs ?? 300;
  const requestTimeoutMs = options.requestTimeoutMs ?? 10000;
  // D1 Free permits 50 queries/request; writes cost changed keys + 3.
  const maxChanges = Math.max(1, Math.min(32, options.maxChanges ?? 32));
  const maxBodyBytes = options.maxBodyBytes ?? 4 * 1024 * 1024;
  const maxValueBytes = options.maxValueBytes ?? 1.5 * 1024 * 1024;
  const writerId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const journalPrefix = `roomofprey.cloud-journal.${namespace ? `scope-${namespace}.` : ''}`;
  const journalFormat = 'roomofprey.cloud-journal/1';
  const ackFormat = 'roomofprey.cloud-ack/1';
  const memory = createMemoryStorage();
  const localOverrides = new Map();
  const listeners = new Set();
  let user = null;
  // A login route is offered only after the server confirms it is available.
  let loginUrl = null;
  let logoutUrl = null;
  let phase = 'loading';
  let error = null;
  let errorCode = null;
  let cacheAvailable = !!backing;
  let revision = 0;
  let sequence = 0;
  let journalGeneration = 0;
  let currentJournalKey = null;
  let lastJournalText = null;
  const ownedJournalKeys = new Set();
  const cleanupJournals = new Set();
  let baseEntries = Object.create(null);
  let ownChanges = Object.create(null);
  let ownAcks = Object.create(null);
  let pending = Object.create(null);
  let entries = Object.create(null);
  let sources = new Map();
  let localConflicts = Object.create(null);
  let remoteConflicts = [];
  let loadedRemote = false;
  let initialized = false;
  let initializePromise = null;
  let flushPromise = null;
  let timer = null;
  let disposed = false;
  let signedOut = false;

  const privateKey = (key) => key.startsWith(CACHE_PREFIX) || key.startsWith('roomofprey.cloud-journal.');
  const scopedSnapshot = (value) => {
    const snapshot = validateSnapshot(value);
    snapshot.entries = Object.fromEntries(Object.entries(snapshot.entries).filter(([key]) => acceptsKey(key)));
    return snapshot;
  };
  const accountJournalPrefix = () => `${journalPrefix}${encodeURIComponent(user.id)}.`;
  const journalKey = () => currentJournalKey ?? `${accountJournalPrefix()}${writerId}.0`;
  const ackKey = () => `${accountJournalPrefix()}${writerId}.ack`;
  const conflictKeys = () => [...new Set([...Object.keys(localConflicts), ...remoteConflicts])];
  const state = () => ({
    state: phase,
    user: user ? { ...user } : null,
    loginUrl,
    logoutUrl,
    pendingCount: Object.keys(pending).length,
    revision,
    error,
    errorCode,
    cacheAvailable,
    conflictKeys: conflictKeys(),
    // Caller may offer an explicit choice later; no choice is made by this module.
    localConflictValues: Object.fromEntries(Object.entries(localConflicts).map(([key, values]) => [key, [...values]])),
  });
  const publish = (nextPhase = phase, nextError = null, nextCode = null) => {
    phase = nextPhase;
    error = nextError;
    errorCode = nextCode;
    for (const listener of listeners) {
      try { listener(state()); } catch { /* UI subscribers cannot break saving. */ }
    }
  };
  const localGet = (key) => {
    if (localOverrides.has(key)) return localOverrides.get(key);
    try {
      const value = backing?.getItem(key);
      if (value !== null && value !== undefined) return String(value);
    } catch { cacheAvailable = false; }
    return memory.getItem(key);
  };
  const localSet = (key, value) => {
    localOverrides.set(key, value);
    memory.setItem(key, value);
    try {
      if (!backing) { cacheAvailable = false; return false; }
      backing.setItem(key, value);
      return true;
    } catch { cacheAvailable = false; return false; }
  };
  const localRemove = (key) => {
    localOverrides.set(key, null);
    memory.removeItem(key);
    try {
      if (!backing) { cacheAvailable = false; return false; }
      backing.removeItem(key);
      return true;
    } catch { cacheAvailable = false; return false; }
  };
  const localKeys = () => {
    const keys = new Set();
    try {
      for (let index = 0; index < (Number(backing?.length) || 0); index += 1) {
        const key = backing.key(index);
        if (typeof key === 'string') keys.add(key);
      }
    } catch { cacheAvailable = false; }
    for (let index = 0; index < memory.length; index += 1) keys.add(memory.key(index));
    return [...keys].filter((key) => !localOverrides.has(key) || localOverrides.get(key) !== null);
  };
  const cache = () => {
    if (!user) return;
    let durableJournal = true;
    const nextText = JSON.stringify(ownChanges);
    if (Object.keys(ownChanges).length) {
      if (lastJournalText !== nextText) {
        currentJournalKey = `${accountJournalPrefix()}${writerId}.${++journalGeneration}`;
        ownedJournalKeys.add(currentJournalKey);
        lastJournalText = nextText;
      }
      durableJournal = localSet(journalKey(), JSON.stringify({
        format: journalFormat, userId: user.id, writerId, generation: journalGeneration, changes: ownChanges,
      }));
      // New snapshots are immutable. Only this writer replaces its own old
      // generation, and only after the new generation is durably available.
      if (durableJournal) for (const key of ownedJournalKeys) {
        if (key !== journalKey()) { localRemove(key); ownedJournalKeys.delete(key); }
      }
    } else {
      for (const key of ownedJournalKeys) { localRemove(key); ownedJournalKeys.delete(key); }
      lastJournalText = null;
    }
    // A conflict choice can supersede durable foreign variants. Do not make
    // rejection ACKs durable (or remove those variants) before the replacement
    // journal is durable. Once the server confirms it, ownChanges is empty and
    // the remote save itself is the durable replacement.
    if (durableJournal) {
      if (Object.keys(ownAcks).length) localSet(ackKey(), JSON.stringify({ format: ackFormat, userId: user.id, acknowledged: ownAcks }));
      else localRemove(ackKey());
    }
    // Fully acknowledged immutable foreign generations are safe to remove:
    // a later write from their owner always uses a different generation key.
    if (durableJournal) {
      for (const key of cleanupJournals) localRemove(key);
      cleanupJournals.clear();
    }
    // An old cache can carry a legacy pending journal; replace it only after
    // this writer's migrated journal has been durably persisted.
    if (durableJournal) {
      const record = { format: CACHE_FORMAT, userId: user.id, revision, entries: baseEntries };
      const baselinePrefix = `${scopedCacheKey(user.id)}.revision.`;
      localSet(`${baselinePrefix}${revision}`, JSON.stringify(record));
      let highest = revision;
      for (const key of localKeys().filter((name) => name.startsWith(baselinePrefix))) {
        const candidate = Number(key.slice(baselinePrefix.length));
        if (Number.isSafeInteger(candidate) && candidate >= 0) highest = Math.max(highest, candidate);
      }
      // Canonical key remains a convenience pointer; reload reads immutable
      // revision snapshots, so an older tab can never replace a newer baseline.
      if (highest === revision) localSet(scopedCacheKey(user.id), JSON.stringify(record));
      for (const key of localKeys().filter((name) => name.startsWith(baselinePrefix))) {
        if (Number(key.slice(baselinePrefix.length)) < highest) localRemove(key);
      }
    }
  };
  const readCache = () => {
    const cacheKey = scopedCacheKey(user.id);
    const candidates = [cacheKey, ...localKeys().filter((key) => key.startsWith(`${cacheKey}.revision.`))];
    let best = null;
    let legacy = Object.create(null);
    for (const key of candidates) {
      const raw = localGet(key);
      if (!raw) continue;
      try {
        const record = JSON.parse(raw);
        if (record.format !== CACHE_FORMAT || record.userId !== user.id) throw new Error('Invalid account cache');
        const snapshot = scopedSnapshot(record);
        if (key === cacheKey && record.pending !== undefined) legacy = ownEntries(record.pending, true);
        if (!best || snapshot.revision > best.revision) best = snapshot;
      } catch { error = '이 계정의 브라우저 저장 사본을 읽지 못했습니다.'; }
    }
    if (!best) return;
    try {
      revision = best.revision;
      baseEntries = best.entries;
      for (const [key, value] of Object.entries(legacy)) {
        ownChanges[key] = { value, base: valueAt(baseEntries, key), version: ++sequence };
      }
      entries = applyChanges(baseEntries, legacy);
    } catch { error = '이 계정의 브라우저 저장 사본을 읽지 못했습니다.'; }
  };
  const validChange = (key, change) => acceptsKey(key) && change
    && (typeof change.value === 'string' || change.value === null)
    && (typeof change.base === 'string' || change.base === null)
    && Number.isSafeInteger(change.version) && change.version > 0;
  const ackMatches = (ack, change) => ack?.version === change.version;
  const acknowledge = (source) => {
    if (source.writerId === writerId) {
      if (ackMatches(ownChanges[source.key], source.change)) delete ownChanges[source.key];
    } else {
      ownAcks[source.writerId] ??= Object.create(null);
      ownAcks[source.writerId][source.key] = { version: source.change.version };
    }
  };
  const refreshJournals = () => {
    if (!user) return;
    const journals = new Map();
    const generations = new Map();
    const allJournals = new Map();
    const ackRecords = [ownAcks];
    for (const key of localKeys().filter((name) => name.startsWith(accountJournalPrefix()))) {
      if (key.startsWith(`${accountJournalPrefix()}${writerId}.`)) continue;
      try {
        const record = JSON.parse(localGet(key));
        if (record.userId !== user.id) continue;
        if (record.format === ackFormat && key.endsWith('.ack')) {
          if (record.acknowledged && typeof record.acknowledged === 'object') ackRecords.push(record.acknowledged);
        } else if (record.format === journalFormat && !key.endsWith('.ack') && record.changes
          && typeof record.writerId === 'string' && Number.isSafeInteger(record.generation)) {
          const changes = Object.create(null);
          for (const [name, change] of Object.entries(record.changes)) {
            if (!validChange(name, change)) throw new Error('Invalid journal entry');
            changes[name] = change;
          }
          const parsed = { writerId: record.writerId, generation: record.generation, changes };
          allJournals.set(key, parsed);
          if ((generations.get(record.writerId)?.generation ?? -1) < record.generation) generations.set(record.writerId, { key, ...parsed });
        }
      } catch { /* Keep unreadable records intact; never replace another writer's data. */ }
    }
    for (const record of generations.values()) journals.set(record.key, record);
    journals.set(journalKey(), { writerId, changes: ownChanges });
    const nextSources = new Map();
    for (const [journal, record] of journals) {
      for (const [key, change] of Object.entries(record.changes)) {
        const source = { journal, writerId: record.writerId, key, change: { ...change } };
        if (ackRecords.some((acks) => ackMatches(acks?.[record.writerId]?.[key], change))) {
          if (record.writerId === writerId) acknowledge(source);
          continue;
        }
        if (loadedRemote && valueAt(baseEntries, key) === change.value) {
          acknowledge(source); // Exact value is confirmed in the remote snapshot.
          continue;
        }
        if (!nextSources.has(key)) nextSources.set(key, []);
        nextSources.get(key).push(source);
      }
    }
    sources = nextSources;
    pending = Object.create(null);
    localConflicts = Object.create(null);
    remoteConflicts = [];
    for (const [key, variants] of sources) {
      const distinct = [...new Set(variants.map((source) => source.change.value))];
      if (distinct.length > 1) localConflicts[key] = distinct;
      const preferred = variants.find((source) => source.writerId === writerId) ?? variants[0];
      pending[key] = preferred.change.value;
      if (loadedRemote && variants.some(({ change }) => valueAt(baseEntries, key) !== change.base
        && valueAt(baseEntries, key) !== change.value)) remoteConflicts.push(key);
    }
    entries = applyChanges(baseEntries, pending);
    for (const [key, record] of allJournals) {
      if (Object.entries(record.changes).every(([name, change]) => ackRecords.some((acks) => ackMatches(acks?.[record.writerId]?.[name], change)))) cleanupJournals.add(key);
    }
  };
  const cancelTimer = () => { if (timer !== null) clearTimeout(timer); timer = null; };
  const schedule = () => {
    if (disposed || !initialized || !user || signedOut || conflictKeys().length || !Object.keys(pending).length) return;
    cancelTimer();
    timer = setTimeout(() => { timer = null; void adapter.flush(); }, debounceMs);
    timer.unref?.();
  };
  const request = async (path, { method = 'GET', body, keepalive = false } = {}) => {
    if (typeof fetcher !== 'function') throw new Error('저장 서버에 연결할 수 없습니다.');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
    timeout.unref?.();
    try {
      const response = await fetcher(path, {
        method, credentials: 'same-origin', cache: 'no-store', signal: controller.signal, keepalive,
        headers: {
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(user && path === '/api/saves' ? { 'X-Save-User-Id': user.id } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      if (!response.ok) {
        let body = null;
        try { body = await response.json(); } catch { /* Failed proxy responses can be non-JSON. */ }
        const permanent = [400, 413, 415, 422].includes(response.status);
        const message = response.status === 401 ? '로그인이 만료되었거나 계정이 변경되었습니다.'
          : response.status === 413 ? '저장 데이터가 서버의 크기 제한을 초과했습니다.'
            : permanent ? '저장 데이터 형식을 확인하지 못했습니다. 저장 데이터를 보존하고 다시 확인해 주세요.'
              : '서버 저장을 완료하지 못했습니다.';
        const failure = new Error(message);
        failure.status = response.status;
        failure.code = typeof body?.error === 'string' ? body.error : `http_${response.status}`;
        throw failure;
      }
      return await response.json();
    } finally { clearTimeout(timeout); }
  };
  const currentSession = async () => {
    const session = await request(sessionUrl);
    const identity = session?.user;
    if (identity !== null && (!identity || typeof identity.id !== 'string' || !identity.id)) {
      throw new Error('로그인 상태를 확인하지 못했습니다.');
    }
    loginUrl = typeof session.loginUrl === 'string' && session.loginUrl.startsWith('/') && !session.loginUrl.startsWith('//') ? session.loginUrl : null;
    logoutUrl = typeof session.logoutUrl === 'string' && session.logoutUrl.startsWith('/') && !session.logoutUrl.startsWith('//') ? session.logoutUrl : null;
    return identity ? {
      id: identity.id,
      ...(typeof identity.email === 'string' ? { email: identity.email } : {}),
      ...(typeof identity.name === 'string' ? { name: identity.name } : {}),
    } : null;
  };
  const verifyIdentity = async () => {
    const identity = await currentSession();
    if (!identity || identity.id !== user.id) {
      signedOut = true;
      const failure = new Error('로그인이 변경되었습니다. 새로고침 후 다시 로그인해 주세요.');
      failure.status = 401;
      failure.code = 'account_changed';
      throw failure;
    }
  };
  const publishConflict = () => publish('conflict', Object.keys(localConflicts).length
    ? '이 브라우저의 여러 탭에서 같은 저장 데이터를 변경했습니다.'
    : '다른 기기에서 같은 저장 데이터를 변경했습니다.', Object.keys(localConflicts).length ? 'local_journal_conflict' : 'revision_conflict');
  const reconcile = (snapshot) => {
    const next = scopedSnapshot(snapshot);
    revision = next.revision;
    baseEntries = next.entries;
    loadedRemote = true;
    refreshJournals();
    cache();
    if (conflictKeys().length) { publishConflict(); return false; }
    return true;
  };
  const fail = (failure) => {
    cache();
    if (failure?.status === 401) signedOut = true;
    const permanent = [400, 413, 415, 422].includes(failure?.status);
    if (!signedOut && conflictKeys().length) publishConflict();
    else publish(signedOut ? 'signed-out' : permanent ? 'error' : 'offline', String(failure?.message ?? failure), failure?.code ?? null);
  };
  const visibleKeys = () => {
    const local = localKeys().filter((key) => !privateKey(key) && (!user || !acceptsKey(key)));
    return user ? [...new Set([...local, ...Object.keys(entries)])] : local;
  };
  const change = (key, value) => {
    ownChanges[key] = { value, base: OWN(ownChanges, key) ? ownChanges[key].base : valueAt(baseEntries, key), version: ++sequence };
    cache();
    refreshJournals();
    if (signedOut) publish('signed-out', error, errorCode);
    else if (conflictKeys().length) publishConflict();
    else publish('pending', error, errorCode);
    schedule();
  };

  const adapter = {
    getItem(key) {
      const name = String(key);
      if (privateKey(name)) return null;
      return user && acceptsKey(name) ? valueAt(entries, name) : localGet(name);
    },
    setItem(key, value) {
      const name = String(key);
      if (privateKey(name)) throw new Error('Account caches are managed internally');
      const text = String(value);
      if (!user || !acceptsKey(name)) {
        if (!localSet(name, text)) publish(phase, '브라우저 저장소를 쓸 수 없어 이번 접속 동안만 저장됩니다.', 'local_cache_unavailable');
        return;
      }
      if (valueAt(entries, name) !== text) change(name, text);
    },
    removeItem(key) {
      const name = String(key);
      if (privateKey(name)) throw new Error('Account caches are managed internally');
      if (!user || !acceptsKey(name)) { localRemove(name); return; }
      if (valueAt(entries, name) !== null || OWN(pending, name)) change(name, null);
    },
    clear() { for (const key of visibleKeys().filter(acceptsKey)) adapter.removeItem(key); },
    key(index) {
      const value = Number(index);
      return Number.isInteger(value) && value >= 0 ? visibleKeys()[value] ?? null : null;
    },
    get length() { return visibleKeys().length; },
    getState: state,
    subscribe(listener) {
      if (typeof listener !== 'function') throw new TypeError('listener must be a function');
      listeners.add(listener);
      listener(state());
      return () => listeners.delete(listener);
    },
    initialize() {
      if (initializePromise) return initializePromise;
      initializePromise = (async () => {
        try {
          user = await currentSession();
          if (!user) { publish('guest'); return state(); }
          readCache();
          refreshJournals();
          reconcile(await request('/api/saves'));
          if (!conflictKeys().length) publish(Object.keys(pending).length ? 'pending' : 'ready');
        } catch (failure) {
          if (user) fail(failure);
          else publish('guest', '로그인 상태를 확인하지 못해 이 브라우저에 저장합니다.');
        } finally { initialized = true; schedule(); }
        return state();
      })();
      return initializePromise;
    },
    flush({ keepalive = false } = {}) {
      cancelTimer();
      if (flushPromise) return flushPromise;
      flushPromise = (async () => {
        if (!initialized) await adapter.initialize();
        if (disposed || !user || signedOut) return state();
        try {
          await verifyIdentity();
          // Read the latest snapshot on each attempt. Another tab may have saved
          // or created a journal since this adapter last synchronized.
          if (!reconcile(await request('/api/saves'))) return state();
          let conflictRetries = 0;
          while (Object.keys(pending).length && !disposed) {
            const changes = Object.create(null);
            const sentSources = new Map();
            for (const [key, value] of Object.entries(pending).slice(0, maxChanges)) {
              if (value !== null && new TextEncoder().encode(value).byteLength > maxValueBytes) {
                const failure = new Error('저장 데이터가 서버의 개별 저장 크기 제한을 초과했습니다.');
                failure.status = 413; failure.code = 'value_too_large'; throw failure;
              }
              changes[key] = value;
              const bytes = new TextEncoder().encode(JSON.stringify({ baseRevision: revision, changes })).byteLength;
              if (bytes > maxBodyBytes) {
                delete changes[key];
                if (!Object.keys(changes).length) {
                  const failure = new Error('저장 데이터가 서버의 요청 크기 제한을 초과했습니다.');
                  failure.status = 413; failure.code = 'body_too_large'; throw failure;
                }
                break;
              }
              sentSources.set(key, (sources.get(key) ?? []).map((source) => ({ ...source, change: { ...source.change } })));
            }
            publish('saving');
            let saved;
            try {
              saved = await request('/api/saves', { method: 'PUT', body: { baseRevision: revision, changes }, keepalive });
            } catch (failure) {
              if (failure?.status !== 409) throw failure;
              if (++conflictRetries > 3) throw new Error('다른 기기의 저장이 계속 변경되어 나중에 다시 시도합니다.');
              await verifyIdentity();
              if (!reconcile(await request('/api/saves'))) return state();
              continue;
            }
            if (!Number.isSafeInteger(saved?.revision) || saved.revision <= revision) throw new Error('저장 서버 응답을 확인하지 못했습니다.');
            revision = saved.revision;
            baseEntries = applyChanges(baseEntries, changes);
            for (const accepted of sentSources.values()) for (const source of accepted) {
              acknowledge(source);
              // A newer value made by this writer while this request was in
              // flight builds on our accepted write, rather than conflicting
              // with it as if another device had changed its original base.
              if (source.writerId === writerId && ownChanges[source.key]
                && ownChanges[source.key].base === source.change.base) ownChanges[source.key].base = source.change.value;
            }
            cache();
            refreshJournals();
            cache();
            if (conflictKeys().length) { publishConflict(); return state(); }
            if (Object.keys(pending).length) await verifyIdentity();
          }
          publish('ready');
        } catch (failure) { fail(failure); }
        return state();
      })().finally(() => { flushPromise = null; });
      return flushPromise;
    },
    retry() { return adapter.flush(); },
    importGuestSaves() {
      if (!initialized || !user || signedOut) throw new Error('먼저 로그인해 주세요.');
      let count = 0;
      for (const key of localKeys().filter(acceptsKey)) {
        const value = localGet(key);
        if (value !== null && valueAt(entries, key) === null && !OWN(pending, key)) { adapter.setItem(key, value); count += 1; }
      }
      return count;
    },
    resolveConflicts(choice) {
      if (choice !== 'local' && choice !== 'cloud') throw new Error('Choose local or cloud saves');
      if (!conflictKeys().length) return state();
      if (!loadedRemote) throw new Error('먼저 서버 저장을 확인해 주세요.');
      if (choice === 'local' && Object.keys(localConflicts).length) throw new Error('여러 탭의 저장 중 보존할 값을 명시해 주세요.');
      if (choice === 'cloud') {
        for (const key of conflictKeys()) for (const source of sources.get(key) ?? []) acknowledge(source);
      } else {
        // Explicit overwrite updates this writer's baseline, preserving other
        // writer journals until the selected value is confirmed by the server.
        for (const key of remoteConflicts) {
          const value = pending[key];
          for (const source of sources.get(key) ?? []) acknowledge(source);
          ownChanges[key] = { value, base: valueAt(baseEntries, key), version: ++sequence };
        }
      }
      cache(); refreshJournals(); cache();
      publish(Object.keys(pending).length ? 'pending' : 'ready'); schedule();
      return state();
    },
    resolveLocalConflicts(selections) {
      if (!selections || typeof selections !== 'object' || Array.isArray(selections)) throw new Error('Specify save values to keep');
      for (const [key, value] of Object.entries(selections)) {
        if (!OWN(localConflicts, key) || !localConflicts[key].includes(value)) throw new Error('Choose an existing local save version');
      }
      for (const [key, value] of Object.entries(selections)) {
        for (const source of sources.get(key) ?? []) acknowledge(source);
        ownChanges[key] = { value, base: valueAt(baseEntries, key), version: ++sequence };
      }
      cache(); refreshJournals(); cache();
      if (conflictKeys().length) publishConflict();
      else { publish(Object.keys(pending).length ? 'pending' : 'ready'); schedule(); }
      return state();
    },
    dispose() { disposed = true; cancelTimer(); listeners.clear(); },
  };
  return adapter;
}
