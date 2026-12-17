/**
 * Pack-6 save-transfer stores, coupon/recommend/console surfaces, transfer
 * dialog host, storage-reset confirm and modal/guest input predicates.
 *
 * The stores are a standalone factory (`createRop6DcStores`) so the archive
 * rollback contract is unit-testable without slicing `index.js`; the host
 * factory wires the same stores into the browser surfaces. Both are assembled
 * from small units sharing one explicit context object.
 */

import {
  ROP6_SAVE_NS,
  ROP6_SAVE_FORMAT,
  rop6NormalizeSaveEnvelope,
  rop6SaveGameList,
  rop6SaveGameRead,
  rop6SaveGameWrite,
  rop6SaveGameClear,
  rop6SaveGameSnapshot,
  rop6SaveGameRestore,
} from '../core/save.js';
import {
  ROP6_ARCHIVE_UNDO_DIR,
  ROP6_ARCHIVE_UNDO_NAME,
  rop6ArchiveB64Encode,
  rop6ArchiveB64Decode,
  rop6ArchiveUtf8Bytes,
  rop6ArchiveUtf8Text,
} from '../core/save-archive.js';
import { getRoP6Text, getRoP6Cell } from '../core/tables.js';

const ROP6_DC_FILES_PREFIX = `${ROP6_SAVE_NS}files.`;
const ROP6_DC_UNDO_KEY = `${ROP6_SAVE_NS}${ROP6_ARCHIVE_UNDO_DIR}.${ROP6_ARCHIVE_UNDO_NAME}`;
const ROP6_DC_POS_KEY = `${ROP6_SAVE_NS}pos`;
const ROP6_DC_SAVE_KEY = `${ROP6_SAVE_NS}save`;

/** @param {() => any} storageFn */
function readDcEnvelope(storageFn) {
  const store = storageFn();
  if (!store) return null;
  try {
    const raw = store.getItem(ROP6_DC_SAVE_KEY);
    if (!raw) return null;
    const env = JSON.parse(raw);
    return env && typeof env === 'object' ? rop6NormalizeSaveEnvelope(env) : null;
  } catch {
    return null;
  }
}

/** @param {any} ctx */
function createDcFileStore(ctx) {
  const files = {
    list: () => {
      const out = [];
      const store = ctx.dcStorage();
      if (!store || typeof store.length !== 'number') return out;
      for (let i = 0; i < store.length; i += 1) {
        try {
          const k = store.key(i);
          if (typeof k === 'string' && k.startsWith(ROP6_DC_FILES_PREFIX)) out.push(k.slice(ROP6_DC_FILES_PREFIX.length));
        } catch { /* expected: skip unreadable storage keys */ }
      }
      return out;
    },
    read: (rel) => {
      const store = ctx.dcStorage();
      if (!store) return null;
      try {
        const raw = store.getItem(`${ROP6_DC_FILES_PREFIX}${rel}`);
        if (raw === null || raw === undefined) return null;
        return rop6ArchiveB64Decode(String(raw));
      } catch {
        return null;
      }
    },
    write: (rel, bytes) => {
      const store = ctx.dcStorage();
      if (!store || ctx.dcMemory()) throw new Error('rop6-transfer-no-host:storage');
      store.setItem(`${ROP6_DC_FILES_PREFIX}${rel}`, rop6ArchiveB64Encode(bytes));
    },
    clear: () => {
      const store = ctx.dcStorage();
      if (!store) return;
      for (const rel of files.list()) store.removeItem(`${ROP6_DC_FILES_PREFIX}${rel}`);
    },
    snapshot: () => {
      const snap = new Map();
      for (const rel of files.list()) snap.set(rel, files.read(rel));
      return snap;
    },
    restore: (snap) => {
      files.clear();
      for (const [rel, bytes] of snap) {
        if (bytes instanceof Uint8Array) files.write(rel, bytes);
      }
    },
  };
  return files;
}

/** @param {any} ctx */
function createDcGameStore(ctx) {
  return {
    list: () => {
      const env = ctx.readEnvelope();
      return env ? rop6SaveGameList(env) : [];
    },
    read: (rel) => {
      const env = ctx.readEnvelope();
      if (!env) return null;
      const b64 = rop6SaveGameRead(env, rel);
      return typeof b64 === 'string' ? rop6ArchiveB64Decode(b64) : null;
    },
    write: (rel, bytes) => {
      const store = ctx.dcStorage();
      if (!store || ctx.dcMemory()) throw new Error('rop6-transfer-no-host:storage');
      const env = ctx.readEnvelope() || { format: ROP6_SAVE_FORMAT, dFiles: {} };
      store.setItem(ROP6_DC_SAVE_KEY, JSON.stringify(rop6SaveGameWrite(env, rel, rop6ArchiveB64Encode(bytes), Date.now())));
    },
    clear: () => {
      const store = ctx.dcStorage();
      if (!store) return;
      const env = ctx.readEnvelope();
      if (!env) return;
      store.setItem(ROP6_DC_SAVE_KEY, JSON.stringify(rop6SaveGameClear(env)));
    },
    snapshot: () => {
      const env = ctx.readEnvelope();
      const snap = new Map(env ? rop6SaveGameList(env).map((rel) => [rel, rop6ArchiveB64Decode(rop6SaveGameRead(env, rel))]) : []);
      snap.game = rop6SaveGameSnapshot(env);
      return snap;
    },
    restore: (snap) => {
      const store = ctx.dcStorage();
      const restored = rop6SaveGameRestore(ctx.readEnvelope(), snap);
      if (!restored) {
        if (store) store.removeItem(ROP6_DC_SAVE_KEY);
        return;
      }
      if (!store || ctx.dcMemory()) throw new Error('rop6-transfer-no-host:storage');
      store.setItem(ROP6_DC_SAVE_KEY, JSON.stringify(restored));
    },
  };
}

function createDcUndoSlot(ctx) {
  return {
    has: () => {
      const store = ctx.dcStorage();
      if (!store) return false;
      try {
        return store.getItem(ROP6_DC_UNDO_KEY) !== null;
      } catch {
        return false;
      }
    },
    read: () => {
      const store = ctx.dcStorage();
      if (!store) return null;
      try {
        const raw = store.getItem(ROP6_DC_UNDO_KEY);
        return raw === null ? null : rop6ArchiveB64Decode(String(raw));
      } catch {
        return null;
      }
    },
    write: (bytes) => {
      const store = ctx.dcStorage();
      if (!store || ctx.dcMemory()) throw new Error('rop6-transfer-no-host:storage');
      store.setItem(ROP6_DC_UNDO_KEY, rop6ArchiveB64Encode(bytes));
    },
    clear: () => {
      const store = ctx.dcStorage();
      if (store) store.removeItem(ROP6_DC_UNDO_KEY);
    },
  };
}

/** @param {any} ctx */
function createDcMirror(ctx) {
  const portLanes = (env) => {
    const { a: dropA, srv: dropSrv, dFiles, format: dropFormat, ...shared } = env;
    void dropA;
    void dropSrv;
    void dropFormat;
    const records = {};
    for (const [name, rec] of Object.entries(dFiles || {})) {
      const { d: dropD, ...rest } = rec || {};
      void dropD;
      records[name] = rest;
    }
    return { ...shared, dFiles: records };
  };
  const mirrorFiles = (env) => {
    const store = ctx.dcStorage();
    if (!store || !env || typeof env !== 'object') return;
    if (typeof env.srv === 'string') ctx.files.write('moderncity_state_v1.dat', rop6ArchiveUtf8Bytes(env.srv));
    else store.removeItem(`${ROP6_DC_FILES_PREFIX}moderncity_state_v1.dat`);
    ctx.files.write('roomofprey6.port.json', rop6ArchiveUtf8Bytes(JSON.stringify(portLanes(env))));
    let posRaw = null;
    try {
      posRaw = store.getItem(ROP6_DC_POS_KEY);
    } catch { /* expected: pos metadata is best-effort */ }
    if (typeof posRaw === 'string') ctx.files.write('roomofprey6.pos.json', rop6ArchiveUtf8Bytes(posRaw));
    else store.removeItem(`${ROP6_DC_FILES_PREFIX}roomofprey6.pos.json`);
  };
  const flushEnvelope = () => {
    const play = ctx.playFn();
    try {
      if (!play || typeof play.doSave !== 'function') return false;
      const out = play.doSave({ via: 'transfer-commit' });
      if (!(out && out.saved === true)) return false;
    } catch {
      return false;
    }
    try {
      mirrorFiles(ctx.readEnvelope());
    } catch { /* expected: the envelope commit already landed; mirror is best-effort */ }
    return true;
  };
  return { portLanes, mirrorFiles, flushEnvelope };
}

/** @param {any} ctx */
function createDcLiveCollector(ctx) {
  return () => {
    if (ctx.dcMemory()) {
      const err = new Error('rop6-transfer-no-host:storage');
      err.refusal = 'rop6-transfer-no-host:storage';
      throw err;
    }
    if (!ctx.flushEnvelope()) return null;
    const env = ctx.readEnvelope();
    const dNames = env ? rop6SaveGameList(env).filter((rel) => rel !== 'a') : [];
    if (!env || typeof env.a !== 'string' || !dNames.length) return null;
    const gameA = rop6ArchiveB64Decode(env.a);
    const gameDs = new Map();
    for (const rel of dNames) {
      const bytes = rop6ArchiveB64Decode(rop6SaveGameRead(env, rel));
      if (bytes instanceof Uint8Array) gameDs.set(rel, bytes);
    }
    if (!(gameA instanceof Uint8Array) || !gameDs.size) return null;
    const files = new Map();
    if (typeof env.srv === 'string') files.set('moderncity_state_v1.dat', rop6ArchiveUtf8Bytes(env.srv));
    files.set('roomofprey6.port.json', rop6ArchiveUtf8Bytes(JSON.stringify(ctx.portLanes(env))));
    try {
      const store = ctx.dcStorage();
      const posRaw = store ? store.getItem(ROP6_DC_POS_KEY) : null;
      if (typeof posRaw === 'string') files.set('roomofprey6.pos.json', rop6ArchiveUtf8Bytes(posRaw));
    } catch { /* expected: pos metadata is best-effort */ }
    for (const rel of ctx.files.list()) {
      if (rel === 'moderncity_state_v1.dat' || rel === 'roomofprey6.port.json' || rel === 'roomofprey6.pos.json') continue;
      const bytes = ctx.files.read(rel);
      if (bytes instanceof Uint8Array) files.set(rel, bytes);
    }
    return { gameA, gameDs, files };
  };
}

/** @param {any} ctx */
function createDcApplyOps(ctx) {
  const afterApply = async () => {
    const store = ctx.dcStorage();
    if (!store || ctx.dcMemory()) throw new Error('rop6-transfer-no-host:storage');
    const root = ctx.stores();
    const a = root.game.read('a');
    const appliedEnv = ctx.readEnvelope();
    const portRaw = root.files.read('roomofprey6.port.json');
    const dat = root.files.read('moderncity_state_v1.dat');
    const pos = root.files.read('roomofprey6.pos.json');
    let port = null;
    if (portRaw) {
      try {
        port = JSON.parse(rop6ArchiveUtf8Text(portRaw));
      } catch {
        port = null;
      }
    }
    let base = null;
    try { base = port && typeof port === 'object' ? rop6NormalizeSaveEnvelope(port) : null; } catch { base = null; }
    const env = base ? { ...base } : {};
    env.format = ROP6_SAVE_FORMAT;
    env.dFiles = {};
    for (const rel of appliedEnv ? rop6SaveGameList(appliedEnv).filter((n) => n !== 'a') : []) {
      const { d: dropD, ...extras } = (base && base.dFiles && base.dFiles[rel]) || {};
      void dropD;
      const rec = { ...extras, d: rop6SaveGameRead(appliedEnv, rel) };
      if (typeof rec.savedAtMs !== 'number') rec.savedAtMs = Date.now();
      env.dFiles[rel] = rec;
    }
    if (a instanceof Uint8Array) env.a = rop6ArchiveB64Encode(a);
    else delete env.a;
    if (dat instanceof Uint8Array) env.srv = rop6ArchiveUtf8Text(dat);
    else delete env.srv;
    store.setItem(ROP6_DC_SAVE_KEY, JSON.stringify(env));
    if (pos instanceof Uint8Array) store.setItem(ROP6_DC_POS_KEY, rop6ArchiveUtf8Text(pos));
    else store.removeItem(ROP6_DC_POS_KEY);
  };
  const clearAll = () => {
    const store = ctx.dcStorage();
    if (!store) return false;
    if (ctx.dcMemory()) {
      if (typeof ctx.onClearInMemory === 'function') ctx.onClearInMemory();
      return false;
    }
    ctx.files.clear();
    ctx.undo.clear();
    try { store.removeItem(ROP6_DC_SAVE_KEY); } catch { /* expected: best-effort */ }
    try { store.removeItem(ROP6_DC_POS_KEY); } catch { /* expected: best-effort */ }
    return true;
  };
  return { afterApply, clearAll };
}

/**
 * Create the production DC stores.
 * @param {any} deps
 * @returns {any}
 */
export function createRop6DcStores(deps) {
  const { storage, storageState = null, getPlay = null, onClearInMemory = null } = deps;
  const storageFn = typeof storage === 'function' ? storage : () => storage;
  const stateFn = typeof storageState === 'function' ? storageState : () => null;
  const playFn = typeof getPlay === 'function' ? getPlay : () => null;
  const ctx = {
    dcStorage: () => storageFn(),
    dcMemory: () => stateFn()?.memoryRefusal || null,
    readEnvelope: () => readDcEnvelope(storageFn),
    playFn,
    onClearInMemory,
  };
  ctx.files = createDcFileStore(ctx);
  ctx.game = createDcGameStore(ctx);
  ctx.undo = createDcUndoSlot(ctx);
  ctx.stores = () => ({ files: ctx.files, game: ctx.game, undo: ctx.undo });
  Object.assign(ctx, createDcMirror(ctx));
  ctx.collectLive = createDcLiveCollector(ctx);
  Object.assign(ctx, createDcApplyOps(ctx));
  return {
    files: ctx.files, game: ctx.game, undo: ctx.undo, stores: ctx.stores,
    readEnvelope: ctx.readEnvelope, flushEnvelope: ctx.flushEnvelope,
    portLanes: ctx.portLanes, mirrorFiles: ctx.mirrorFiles, collectLive: ctx.collectLive,
    afterApply: ctx.afterApply, memoryRefusal: ctx.dcMemory, clearAll: ctx.clearAll,
    ROP6_DC_FILES_PREFIX, ROP6_DC_UNDO_KEY, ROP6_DC_POS_KEY, ROP6_DC_SAVE_KEY,
  };
}

/** @param {any} h */
function installToolsState(h) {
  const { canvas, ROP6_DESIGN, getPlay } = h;
  let couponNet = null;
  let couponNetReady = null;
  let couponScreen = null;
  let consoleScreen = null;
  let couponInputs = null;
  const couponNetEnsure = () => {
    if (couponNet) return couponNet;
    const play = getPlay();
    if (!play || !play.net) return null;
    const net = play.net;
    couponNet = net;
    const gs = play.gameSwitch();
    if ((typeof gs?.netServer === 'string' && gs.netServer.length) || net.sd?.loggedIn) {
      couponNetReady = 'carried';
      canvas.dataset.rop6CouponNet = 'carried';
    } else {
      try {
        const login = net.runLoginChain();
        couponNetReady = 'login';
        canvas.dataset.rop6CouponNet = `login:${login.ok === true ? 'ok' : 'fail'}:${login.steps.map((s) => s.task).join(',')}`;
      } catch (error) {
        canvas.dataset.rop6CouponNet = `login-refused:${h.refusalOf(error)}`;
      }
    }
    return couponNet;
  };
  const couponCssBox = (rect) => {
    const r = canvas.getBoundingClientRect();
    const sx = r.width / ROP6_DESIGN.w;
    const sy = r.height / ROP6_DESIGN.h;
    return {
      left: r.left + rect.x * sx, top: r.top + rect.y * sy,
      width: Math.max(8, rect.w * sx), height: Math.max(8, rect.h * sy),
    };
  };
  const couponPlaceInput = (el, designRect) => {
    const box = couponCssBox(designRect);
    el.style.left = `${box.left}px`;
    el.style.top = `${box.top}px`;
    el.style.width = `${box.width}px`;
    el.style.height = `${box.height}px`;
    el.style.display = 'block';
  };
  const couponInputsEnsure = () => {
    if (couponInputs) return couponInputs;
    const root = document.createElement('div');
    root.id = 'rop6-eb-inputs';
    root.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:30;';
    const mk = (id, onEnter, onEscape) => {
      const el = document.createElement('input');
      el.id = id;
      el.type = 'text';
      el.autocomplete = 'off';
      el.spellcheck = false;
      el.style.cssText = 'position:fixed;display:none;pointer-events:auto;background:#ffffff;color:#111111;border:2px solid #3a4356;font:16px sans-serif;padding:2px 6px;box-sizing:border-box;';
      el.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); onEnter(); } else if (ev.key === 'Escape') { ev.preventDefault(); onEscape(); }
      });
      root.appendChild(el);
      return el;
    };
    const field = mk('rop6-eb-field', () => h.recommendSubmitDom(), () => h.recommendClose('field-escape'));
    field.addEventListener('input', () => {
      if (couponScreen && couponScreen.mount) couponScreen.mount.type(field.value);
    });
    const cmd = mk('rop6-eb-cmd', () => h.consoleSubmitDom(), () => h.consoleDismissDom());
    cmd.addEventListener('input', () => {
      if (consoleScreen) consoleScreen.type(cmd.value);
    });
    document.body.appendChild(root);
    couponInputs = { root, field, cmd };
    return couponInputs;
  };
  Object.assign(h, { couponNetEnsure, couponCssBox, couponPlaceInput, couponInputsEnsure, resetCouponInputs: () => { couponInputs = null; } });
  Object.defineProperties(h, {
    couponNet: { get: () => couponNet, enumerable: true, configurable: true },
    couponNetReady: { get: () => couponNetReady, enumerable: true, configurable: true },
    couponScreen: { get: () => couponScreen, set: (value) => { couponScreen = value; }, enumerable: true, configurable: true },
    consoleScreen: { get: () => consoleScreen, set: (value) => { consoleScreen = value; }, enumerable: true, configurable: true },
    couponInputs: { get: () => couponInputs, enumerable: true, configurable: true },
  });
}

/** [P1-22] Form 37 Recommend strings off SET_07 rows 167..173 (the shipped
 *  recommend block): title / code input / once-only guide / reward /
 *  my-ID label / coupon-to-go / received-count. Named slots mirror the
 *  array slots so the coupon painter can address either shape. */
function rop6CouponRecommendStrings(tables, meta) {
  const rowText = (row) => {
    try { return tables ? getRoP6Text(tables, getRoP6Cell(tables, 7, row, 0)) : ''; } catch { return ''; }
  };
  const strings = [167, 168, 169, 170, 171, 172, 173].map(rowText);
  // Format the C `printf` placeholders in rows 170/172/173 from `meta`,
  // preserving the inline NOL colour controls (`\u0007…` / `\u000b`).
  const rewardPoint = (meta?.rewardPoint > 0) ? meta.rewardPoint : 100;
  strings[3] = strings[3].replace('%d', String(rewardPoint));
  const referLimit = (meta?.referLimit > 0) ? meta.referLimit : 5;
  const referCount = Math.max(0, meta?.referrerCount | 0);
  const referRemain = (meta?.referRemain > 0) ? meta.referRemain : Math.max(0, referLimit - referCount);
  strings[5] = strings[5].replace(/%%/gu, '%').replace('%d', String(referRemain));
  strings[6] = strings[6].replace('%d', String(referCount)).replace('%d', String(referLimit));
  strings.title = strings[0];
  strings.inputLabel = strings[1];
  strings.codeLabel = strings[1];
  strings.recommendedTitle = strings[1];
  strings.onceGuide = strings[2];
  strings.limitGuide = strings[2];
  strings.reward = strings[3];
  strings.rewardText = strings[3];
  strings.recommendedRewardText = strings[3];
  strings.myIdLabel = strings[4];
  strings.referrerLabel = strings[4];
  strings.recommendingTitle = strings[4];
  strings.toReward = strings[5];
  strings.couponProgress = strings[5];
  strings.recommendingRewardText = strings[5];
  strings.recommendingRewordText = strings[5];
  strings.countGuide = strings[6];
  strings.countLabel = strings[6];
  strings.bottomGuide = strings[6];
  strings.bottomNoticeText = strings[6];
  strings.noticeText = strings[6];
  return strings;
}

/** [P1-22] Form 37 meta off the coupon net mirror (`sd.point` cash,
 *  `sd.couponCount`, `sd.recommend.referrer_code` + `referree_reward_done`). */
function rop6CouponRecommendMeta(h) {
  let net = h.couponNet ?? null;
  if (!net && typeof h.couponNetEnsure === 'function') {
    try { net = h.couponNetEnsure(); } catch { net = null; }
  }
  if (!net) {
    const play = typeof h.getPlay === 'function' ? h.getPlay() : null;
    net = play?.net ?? null;
  }
  const sd = net?.sd ?? {};
  const rec = sd.recommend && typeof sd.recommend === 'object' ? sd.recommend : {};
  const myCode = String(rec.referrer_code ?? sd.referrer_code ?? rec.referrerCode ?? sd.recommendCode ?? '');
  const doneRaw = rec.referree_reward_done ?? sd.referree_reward_done ?? false;
  const alreadyRecommended = doneRaw === true || Number(doneRaw) === 1;
  const cashPoint = sd.point | 0;
  const couponCount = sd.couponCount | 0;
  return {
    cashPoint,
    point: cashPoint,
    couponCount,
    coupons: couponCount,
    myCode,
    referrerCode: myCode,
    recommendCode: myCode,
    alreadyRecommended,
    recommended: alreadyRecommended,
    referreeRewardDone: doneRaw,
    rewardPoint: rec.referree_reward_point | 0,
    referrerCount: rec.refer_reward_count | 0,
    recommendCount: rec.refer_reward_count | 0,
    referLimit: rec.refer_reward_limit | 0,
    referRemain: rec.refer_remain_count | 0,
  };
}

/** @param {any} h */
function installCouponOpen(h) {
  const { canvas, getPlay, getInfoBytes } = h;
  const recommendOpen = () => {
    if (!getPlay()) return { refusal: 'rop6-menu-no-play' };
    if (h.couponScreen) return { opened: 'recommend', already: true };
    const f = h.rop6FetchForm(36);
    if (f.st !== 'ready' || !getInfoBytes()) {
      canvas.dataset.rop6Coupon = f.st === 'refused' ? `refused:${String(f.why ?? 'fetch').slice(0, 60)}` : 'forms-pending';
      return { refusal: 'rop6-recommend-forms-pending' };
    }
    const mount = h.mountRecommend(f.bytes, getInfoBytes(), {});
    if (mount.refusal) {
      canvas.dataset.rop6Coupon = `refused:${String(mount.refusal).slice(0, 80)}`;
      return mount;
    }
    const tables = (typeof h.getTables === 'function' ? h.getTables() : null) ?? h.tables ?? h.boot?.tables ?? null;
    const meta = rop6CouponRecommendMeta(h);
    const strings = rop6CouponRecommendStrings(tables, meta);
    // Panel-ready runtime values (`rop6PaintCouponArt` reads screen.strings
    // keys + the screen-level already-recommended flag).
    strings.cashPoint = String(meta.cashPoint);
    strings.point = String(meta.cashPoint);
    strings.couponCount = String(meta.couponCount);
    strings.coupons = String(meta.couponCount);
    strings.recommendingID = meta.myCode;
    strings.myID = meta.myCode;
    h.couponScreen = {
      kind: 'recommend',
      mount,
      strings,
      meta,
      alreadyRecommended: meta.alreadyRecommended,
      cashPoint: meta.cashPoint,
      couponCount: meta.couponCount,
      myCode: meta.myCode,
    };
    canvas.dataset.rop6Coupon = 'recommend:shown';
    canvas.dataset.rop6CouponTap = '';
    return { opened: 'recommend' };
  };
  const recommendClose = (reason) => {
    h.couponScreen = null;
    if (h.couponInputs) h.couponInputs.field.style.display = 'none';
    canvas.dataset.rop6Coupon = `closed:${String(reason ?? 'close')}`;
    return { closed: String(reason ?? 'close') };
  };
  const recommendSubmit = (id) => {
    const net = h.couponNetEnsure();
    if (!net) return { refusal: 'rop6-coupon-net-hostless' };
    let task48 = null;
    try {
      task48 = net.referralSubmit();
    } catch (error) {
      return { refusal: `rop6-coupon-submit-threw:${h.refusalOf(error)}` };
    }
    const url = h.couponVerifyUrl(0, id);
    const shown = h.consoleShow({ token: h.consoleToken, url, ready: true });
    return { task48: task48 && task48.result !== undefined ? task48.result : null, url, console: shown };
  };
  const recommendSubmitDom = () => {
    if (!h.couponScreen) return { refusal: 'rop6-recommend-none' };
    if (h.couponInputs) h.couponScreen.mount.type(h.couponInputs.field.value);
    const out = h.couponScreen.mount.submit();
    return h.recommendRoute(out.intents ?? [], out.hit);
  };
  Object.assign(h, { recommendOpen, recommendClose, recommendSubmit, recommendSubmitDom });
}

/** @param {any} h */
function installCouponRoute(h) {
  const { canvas } = h;
  const recommendRouteFocus = (hit) => {
    const io = h.couponInputsEnsure();
    if (!h.couponScreen) return null;
    h.couponPlaceInput(io.field, h.couponScreen.mount.twins.field);
    io.field.value = h.couponScreen.mount.field.text;
    io.field.focus();
    canvas.dataset.rop6CouponTap = `recommend:${hit}:focus`;
    return { focus: true };
  };
  const recommendRouteSubmit = (it, hit) => {
    const r = h.recommendSubmit(it.id);
    canvas.dataset.rop6CouponTap = `recommend:${hit}:submit:${r.task48 ?? r.refusal ?? 'none'}`;
    return r;
  };
  const recommendRouteOne = (it, hit) => {
    if (it.type === 'recommend-focus') return recommendRouteFocus(hit);
    if (it.type === 'recommend-submit') return recommendRouteSubmit(it, hit);
    if (it.type === 'recommend-submit-empty') {
      canvas.dataset.rop6CouponTap = `recommend:${hit}:submit-empty`;
      return { empty: true };
    }
    if (it.type === 'recommend-copy') {
      try {
        if (navigator.clipboard && h.couponScreen) void navigator.clipboard.writeText(h.couponScreen.mount.field.text);
      } catch { /* expected: clipboard is best-effort */ }
      canvas.dataset.rop6CouponTap = `recommend:${hit}:copy`;
      return { copied: true };
    }
    if (it.type === 'recommend-close') return h.recommendClose('close-twin');
    if (it.type === 'recommend-help') {
      canvas.dataset.rop6CouponTap = `recommend:${hit}:help`;
      return { help: true };
    }
    if (it.type === 'recommend-refused') {
      canvas.dataset.rop6CouponRefused = it.name;
      canvas.dataset.rop6CouponTap = `recommend:${hit}:${it.name}`;
      return { refused: it.name };
    }
    return null;
  };
  const recommendRoute = (intents, hit) => {
    let routed = null;
    for (const it of intents) {
      if (!it) continue;
      const one = recommendRouteOne(it, hit);
      if (one) routed = one;
    }
    return routed;
  };
  Object.assign(h, { recommendRoute });
}

/** @param {any} h */
function installCouponTap(h) {
  const { canvas, getPlay, getInfoBytes } = h;
  const recommendTap = (dx, dy) => {
    if (!h.couponScreen) return { refusal: 'rop6-recommend-none' };
    const out = h.couponScreen.mount.tap(dx, dy);
    if (!out.hit) return out;
    const routed = h.recommendRoute(out.intents ?? [], out.hit);
    return { ...out, routed };
  };
  const couponPanelTap = (dx, dy) => {
    if (!getPlay()) return { refusal: 'rop6-menu-no-play' };
    const f = h.rop6FetchForm(27);
    if (f.st !== 'ready' || !getInfoBytes()) {
      canvas.dataset.rop6CouponTap = 'coupon:pending';
      return { hit: null, intents: [], pending: true };
    }
    const net = h.couponNetEnsure();
    const w = h.rebuildEpisode();
    const rows = w && w.model ? w.model.rows : [];
    const panel = h.mountCouponPanel(f.bytes, getInfoBytes(), {
      count: net ? net.sd.couponCount | 0 : 0,
      selected: h.getEpisodeSelected(),
      indexCount: rows.length,
      entryType: -1,
      busy254: 0,
    });
    if (panel.refusal) return { hit: null, intents: [], refusal: panel.refusal };
    const out = panel.tap(dx, dy);
    if (!out.hit) return out;
    const it = (out.intents ?? [])[0];
    if (it) {
      if (it.type === 'coupon-add') {
        canvas.dataset.rop6CouponTap = `coupon:${out.hit}:add`;
        return { ...out, routed: h.recommendOpen() };
      }
      if (it.type === 'coupon-use' && net) {
        try {
          const use = net.applyCoupon(it.index);
          canvas.dataset.rop6CouponTap = `coupon:${out.hit}:use:${use && use.result !== undefined ? use.result : 'none'}`;
          return { ...out, routed: { use } };
        } catch (error) {
          canvas.dataset.rop6CouponTap = `coupon:${out.hit}:use-threw`;
          return { ...out, routed: { refusal: `rop6-coupon-use-threw:${h.refusalOf(error)}` } };
        }
      }
      canvas.dataset.rop6CouponTap = `coupon:${out.hit}:${it.type}${it.why ? `:${it.why}` : ''}`;
      return { ...out, routed: { [it.type]: it.why ?? true } };
    }
    return out;
  };
  Object.assign(h, { recommendTap, couponPanelTap });
}

/** @param {any} h */
function installConsole(h) {
  const { canvas, ROP6_EB_CONSOLE_INPUT } = h;
  const consoleShow = (exchange) => {
    const net = h.couponNetEnsure();
    if (!net) return { refusal: 'rop6-coupon-net-hostless' };
    if (!h.consoleScreen) h.consoleScreen = h.mountConsoleScreen({ hooks: net.consoleHooks() });
    const out = h.consoleScreen.show(exchange ?? {});
    if (out.opened) {
      const io = h.couponInputsEnsure();
      h.couponPlaceInput(io.cmd, ROP6_EB_CONSOLE_INPUT);
      io.cmd.value = '';
      canvas.dataset.rop6Console = 'open';
      canvas.dataset.rop6ConsoleOut = '';
    } else if (!out.already) {
      canvas.dataset.rop6Console = 'miss';
    }
    return out;
  };
  const consoleSubmitDom = () => {
    if (!h.consoleScreen || !h.consoleScreen.view.showing) return { refusal: 'rop6-console-none' };
    const typed = h.couponInputs ? String(h.couponInputs.cmd.value ?? '') : '';
    if (typed.length > 0) h.consoleScreen.type(typed);
    const r = h.consoleScreen.submit();
    if (h.couponInputs) h.couponInputs.cmd.value = '';
    canvas.dataset.rop6ConsoleOut = `${r.head}:${new TextEncoder().encode(r.body ?? '').length}`;
    if (r.dismissed) {
      if (h.couponInputs) h.couponInputs.cmd.style.display = 'none';
      canvas.dataset.rop6Console = `closed:${r.head}`;
      if (r.head === 'RESTART') h.publishEpisode(h.rebuildEpisode());
    }
    return r;
  };
  const consoleDismissDom = () => {
    if (!h.consoleScreen) return { dismissed: false };
    const r = h.consoleScreen.dismiss();
    if (h.couponInputs) h.couponInputs.cmd.style.display = 'none';
    canvas.dataset.rop6Console = 'closed:dismiss';
    return r;
  };
  Object.assign(h, { consoleShow, consoleSubmitDom, consoleDismissDom });
}

/** @param {any} h */
function installTransferBase(h) {
  const { canvas } = h;
  const result = {};
  result.rop6DcDownload = (name, mime, bytes) => new Promise((resolve) => {    let url = null;
    let a = null;
    let scheduledRevoke = false;
    try {
      const blob = new Blob([bytes], { type: mime });
      url = URL.createObjectURL(blob);
      a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      const revokeUrl = url;
      scheduledRevoke = true;
      setTimeout(() => { try { URL.revokeObjectURL(revokeUrl); } catch { /* expected: already gone */ } }, 4000);
      try {
        canvas.dataset.rop6TransferFile = `${name}:${bytes.length}`;
      } catch { /* expected: dataset is best-effort */ }
      resolve(true);
    } catch {
      resolve(false);
    } finally {
      try { if (a) a.remove(); } catch { /* expected: best-effort */ }
      if (url && !scheduledRevoke) {
        try { URL.revokeObjectURL(url); } catch { /* expected: already gone */ }
      }
    }
  });
  const rop6PickFile = h.rop6PickFile;
  const rop6DcPickFile = () => rop6PickFile({
    doc: document,
    win: window,
    accept: h.transferMime.save,
    isAlive: () => h.gate.isCurrent(h.token),
  });
  return { ...result, rop6DcPickFile };
}

/** @param {any} h */
function installTransferHandlers(h) {
  const { canvas } = h;
  const rop6DcTransfer = h.createRoP6Transfer({
    archive: {
      collect: h.archiveCollect,
      exportSave: h.archiveExportSave,
      stage: h.archiveStage,
      apply: async (staged, stores) => {
        h.dc.flushEnvelope();
        const out = await h.archiveApply(staged, stores);
        await h.dc.afterApply();
        return out;
      },
      hasUndo: h.archiveHasUndo,
      stageUndo: h.archiveStageUndo,
    },
    stores: h.dc.stores,
    collectLive: h.dc.collectLive,
    pickSaveTarget: async ({ name, mime }) => ({ write: async (bytes) => { await h.rop6DcDownload(name, mime, bytes); } }),
    pickOpenFile: async () => h.rop6DcPickFile(),
    beginMaintenance: () => { h.dcMaintenance = true; h.rop6LatchGuestStop('maintenance'); },
    onModalOpen: () => { if (typeof h.getGestureCancelHook() === 'function') h.getGestureCancelHook()('modal'); },
    stopGuest: () => {
      h.rop6LatchGuestStop('maintenance');
      try {
        canvas.dataset.rop6TransferMaintenance = 'stop';
      } catch { /* expected: dataset is best-effort */ }
      return true;
    },
    restart: () => { try { window.location.reload(); } catch { /* expected: headless owns navigation */ } },
    clipboardWrite: async (text) => {
      const str = String(text ?? ''); try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(str);
          try { canvas.dataset.rop6TransferClip = str.slice(0, 64); } catch { /* expected: dataset is best-effort */ }
          return true;
        }
      } catch {
        return false;
      }
      try {
        if (typeof document.execCommand === 'function') {
          const ta = document.createElement('textarea');
          ta.value = str;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          const ok = Boolean(document.execCommand('copy'));
          ta.remove();
          if (ok) {
            try { canvas.dataset.rop6TransferClip = str.slice(0, 64); } catch { /* expected: dataset is best-effort */ }
          }
          return ok;
        }
      } catch { /* expected: clipboard is best-effort */ }
      return false;
    },
    toast: (text) => {
      try {
        canvas.dataset.rop6TransferToast = text;
      } catch { /* expected: dataset is best-effort */ }
    },
    now: () => new Date(),
    portVersion: 'roomofprey-web/6',
    runtimeStatus: () => {
      try {
        const nets = [];
        const play = h.getPlay();
        if (play && play.net) nets.push('loop');
        if (h.couponNet) nets.push('coupon');
        return `port=nets:${nets.join(',') || 'none'}`;
      } catch {
        return 'port=nets:unknown';
      }
    },
    appFacts: {
      diagnostics: () => h.transferCollectDiagnostics({
        utcNow: h.archiveUtcNow(new Date()),
        appId: 'roomofprey-web/6',
        android: (typeof navigator !== 'undefined' ? navigator.userAgent : 'node') || 'node',
        api: (typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? String(navigator.hardwareConcurrency) : '1'),
        device: 'web',
        abis: ['js'],
        runtimeStatus: (() => { try { const play = h.getPlay(); return `nets:${play && play.net ? 'loop' : ''}${h.couponNet ? '+coupon' : ''}\n`; } catch { return 'nets:?\n'; } })(),
        runtimeReport: h.dc.files.read('last_runtime_error.txt'),
        httpReport: h.dc.files.read('last_http_error.txt'),
        logText: `transfer-notes:${(() => { try { return rop6DcTransfer.notes.join(';'); } catch { return ''; } })() || 'none'}\n`,
        logCapped: false,
      }),
      http: () => ({
        appId: 'roomofprey-web/6', appVersion: '6', appCode: '6', device: 'web',
        android: (typeof navigator !== 'undefined' ? navigator.userAgent : 'node') || 'node', api: 'web',
      }),
      fatal: () => ({
        appId: 'roomofprey-web/6', appVersion: '6', appCode: '6', device: 'web',
        android: (typeof navigator !== 'undefined' ? navigator.userAgent : 'node') || 'node', api: 'web',
        abis: 'js', memFree: '?', memTotal: '?', memMax: '?', thread: 'main', tid: '1',
      }),
    },
    persistReport: (path, bytes) => {
      try {
        if (path !== h.archiveHttpReport && path !== h.archiveRuntimeReport) return false;
        h.dc.files.write(path.slice('files/'.length), bytes);
        return true;
      } catch {
        return false;
      }
    },
    readReport: (path) => {
      try {
        return h.dc.files.read(path.slice('files/'.length));
      } catch {
        return null;
      }
    },
  });
  return rop6DcTransfer;
}

/** @param {any} h */
function installTransferPaint(h) {
  const { canvas, ROP6_DESIGN } = h;
  const measure = (size) => (s) => {
    if (!h.ctx2d) return s.length * size * 0.6;
    const sx = canvas.width / ROP6_DESIGN.w;
    try {
      h.ctx2d.font = `${size * sx}px monospace`;
      return h.ctx2d.measureText(s).width / sx;
    } catch {
      return s.length * size * 0.6;
    }
  };
  const paintOne = (plan) => {
    if (!h.ctx2d) return;
    const sx = canvas.width / ROP6_DESIGN.w;
    const sy = canvas.height / ROP6_DESIGN.h;
    h.dcHits = plan.hits;
    h.paintTransferOps(plan.ops, {
      fillRect: (x, y, w, hh, fill) => {
        h.ctx2d.fillStyle = fill;
        h.ctx2d.fillRect(x * sx, y * sy, w * sx, hh * sy);
      },
      text: (str, x, y, opts) => {
        h.ctx2d.fillStyle = opts.color;
        h.ctx2d.font = `${opts.bold ? 'bold ' : ''}${opts.size * sy}px ${opts.mono ? 'monospace' : 'sans-serif'}`;
        h.ctx2d.textAlign = opts.align || 'left';
        h.ctx2d.textBaseline = 'top';
        if (opts.align === 'center') h.ctx2d.textBaseline = 'middle';
        h.ctx2d.fillText(str, x * sx, y * sy);
        h.ctx2d.textAlign = 'left';
      },
    });
  };
  const paintInto = () => {
    if (!h.ctx2d) return;
    const vb = { x: 0, y: 0, w: ROP6_DESIGN.w, h: ROP6_DESIGN.h };
    if (h.rop6DcTransfer.fatal) return paintOne(h.transferPlans.fatal(h.rop6DcTransfer.fatal, vb, measure(22)));
    if (h.rop6DcTransfer.http) return paintOne(h.transferPlans.http(h.rop6DcTransfer.http, vb, measure(22)));
    if (h.dcResetDialog) { h.dcResetHits = h.paintResetDialog(h.dcResetDialog, h.ctx2d, canvas); return; }
    const dialog = h.rop6DcTransfer.dialog;
    if (!dialog) { h.dcHits = []; return; }
    if (dialog.kind === 'busy') paintOne(h.transferPlans.busy(dialog, vb, measure(28)));
    else if (dialog.kind === 'confirm') paintOne(h.transferPlans.confirm(dialog, vb, measure(26)));
    else if (dialog.kind === 'result') paintOne(h.transferPlans.result(dialog, vb, measure(26)));
  };
  const publish = () => {
    try {
      const dialog = h.rop6DcTransfer.dialog;
      const parts = [];
      if (dialog) parts.push(`${dialog.kind}:${(dialog.title || dialog.text || '').slice(0, 24)}`);
      if (h.rop6DcTransfer.http) parts.push(`http:${h.rop6DcTransfer.http.id}`);
      if (h.rop6DcTransfer.fatal) parts.push('fatal');
      if (h.dcPoll.unwiredRst0) parts.push(`rst0:${h.dcPoll.unwiredRst0}`);
      canvas.dataset.rop6Transfer = parts.join('|') || 'idle';
    } catch { /* expected: dataset is best-effort */ }
  };
  const openReset = () => {
    h.dcResetDialog = h.makeResetDialog();
    paintInto();
    publish();
  };
  Object.assign(h, { paintInto, publish, openReset });
}

/** @param {any} h */
function installTransferPoll(h) {
  const { canvas } = h;
  const dcDetailFor = (rec) => {
    const url = String(rec.url || '');
    const slash = url.indexOf('/', url.indexOf('://') + 3);
    const endpoint = slash >= 0 ? url.slice(slash) : url;
    const theater = endpoint.startsWith('/theater');
    const body = typeof rec.body === 'string' ? rec.body : JSON.stringify(rec.json ?? null);
    const handler = theater && rec.result === 9001 ? '<unmapped-theater-route>' : `offline:${endpoint}`;
    h.dcPoll.exchangeId.n += 1;
    return h.transferBuildDetail({
      exchange: String(h.dcPoll.exchangeId.n),
      transport: theater ? 'localhost:12004' : 'localhost:12001',
      method: rec.method || 'POST', endpoint, handler,
      requestBody: typeof rec.params === 'string' ? rec.params : '', response: body,
    });
  };
  const dcPollNet = (net) => {
    if (!net || !Array.isArray(net.exchanges)) return;
    const tag = net === (h.getPlay() && h.getPlay().net) ? 'loop' : 'coupon';
    let seen = h.dcPoll.seen[tag] || 0;
    if (seen > net.exchanges.length) seen = 0;
    for (let i = seen; i < net.exchanges.length; i += 1) {
      const rec = net.exchanges[i];
      if (!rec) continue;
      if (rec.failed && rec.popup && rec.popup.kind === 'fail:no-result-code') h.dcPoll.unwiredRst0 += 1;
      else if (rec.failed === true) h.rop6DcTransfer.reportHttpFailure(dcDetailFor(rec));
    }
    h.dcPoll.seen[tag] = net.exchanges.length;
  };
  const pollConsoleLatch = () => {
    try {
      const view = h.consoleScreen ? h.consoleScreen.view : null;
      const last = view ? view.last : null;
      const key = last && last.head ? `${last.seq}:${last.head}\n${last.body ?? ''}` : '';
      if (view && view.showing) {
        h.dcPoll.lastConsole = key;
      } else if (key && key !== h.dcPoll.lastConsole) {
        h.dcPoll.lastConsole = key;
        h.handleConsoleHead(last, {
          requestExport: (kind) => void h.rop6DcTransfer.requestExport(kind),
          requestImport: () => void h.rop6DcTransfer.requestImport(),
          requestUndo: () => void h.rop6DcTransfer.requestUndo(),
          flushEnvelope: () => h.dc.flushEnvelope(),
          openReset: () => h.openReset(),
        });
      }
    } catch { /* expected: latch is best-effort */ }
  };
  const pollSixthFrame = () => {
    try {
      const play = h.getPlay();
      if (play && play.net) dcPollNet(play.net);
    } catch { /* expected: a sick net never breaks the poll */ }
    try {
      if (h.couponNet && h.couponNet !== (h.getPlay() && h.getPlay().net)) dcPollNet(h.couponNet);
    } catch { /* expected: a sick net never breaks the poll */ }
    try {
      h.rop6DcTransfer.pollHttp();
    } catch { /* expected: poll never throws */ }
  };
  const poll = () => {
    try {
      h.dcPoll.frame += 1;
      try {
        h.stepCollectionArt(h.getHubScreen(), h.getMenuMode());
      } catch { /* expected: art stepping never breaks the frame */ }
      pollConsoleLatch();
      if (h.dcPoll.frame % 6 === 0) pollSixthFrame();
      h.paintInto();
      h.publish();
    } catch { /* expected: the poll never breaks the frame */ }
  };
  void canvas;
  Object.assign(h, { dcPollNet, poll });
}

/** @param {any} h */
function installTransferModal(h) {
  const { canvas, ROP6_DESIGN } = h;
  const rop6LatchGuestStop = h.rop6LatchGuestStop;
  const rop6DcTransfer = h.rop6DcTransfer;
  const confirmResetStorage = () => {
    h.resetStorageKeys(h.robustHost.storage.handle());
    h.dcResetDialog = null;
    h.dcResetHits = [];
    try { window.location.reload(); } catch { /* expected: headless owns navigation */ }
    h.onResetState();
    canvas.dataset.rop6State = 'title';
    canvas.dataset.rop6Reset = 'done';
  };
  const modalActive = () => !!(h.rop6DcTransfer.fatal || h.rop6DcTransfer.http || h.rop6DcTransfer.dialog || h.dcResetDialog);
  const modalPointer = (ev) => {
    try {
      if (!modalActive()) return;
      ev.stopImmediatePropagation();
      ev.preventDefault();
      if (ev.type === 'pointerdown') {
        try { if (typeof h.getGestureCancelHook() === 'function') h.getGestureCancelHook()('modal'); } catch { /* expected: cancel never throws */ }
      }
      if (ev.type !== 'pointerup') return;
      const r = canvas.getBoundingClientRect();
      const dx = ((ev.clientX - r.left) / Math.max(1, r.width)) * ROP6_DESIGN.w;
      const dy = ((ev.clientY - r.top) / Math.max(1, r.height)) * ROP6_DESIGN.h;
      if (h.dcResetDialog) {
        if (h.dcResetHits.length) {
          h.handleResetDialogTap(h.dcResetDialog, h.dcResetHits, dx, dy, {
            onConfirm: confirmResetStorage,
            onCancel: () => { h.dcResetDialog = null; h.dcResetHits = []; },
          });
        }
        return;
      }
      if (!h.dcHits.length) return;
      const hit = h.transferHit(h.dcHits, dx, dy);
      if (!hit) return;
      canvas.dataset.rop6TransferTap = hit;
      void h.transferTapAction(h.rop6DcTransfer, hit);
    } catch { /* expected: tap routing never throws */ }
  };
  const reportFatal = (message, stack) => {
    try {
      rop6LatchGuestStop('fatal');
      rop6DcTransfer.reportFatal({ stack: String(stack || message || 'fatal') });
      h.paintInto();
      h.publish();
    } catch { /* expected: the boundary never throws */ }
  };
  const installFatalHooks = () => {
    try {
      window.addEventListener('error', (ev) => reportFatal(ev.message, ev.error && ev.error.stack ? ev.error.stack : ev.message), h.listenerOpts);
      window.addEventListener('unhandledrejection', (ev) => reportFatal('unhandledrejection', ev.reason && ev.reason.stack ? ev.reason.stack : ev.reason), h.listenerOpts);
    } catch { /* expected: hooks are best-effort */ }
  };
  Object.assign(h, { confirmResetStorage, modalActive, modalPointer, installFatalHooks });
}

/** @param {any} h */
function installCouponPaint(h) {
  const { canvas, ROP6_DESIGN, ROP6_EB_CONSOLE_DIALOG, ROP6_EB_CONSOLE_INPUT } = h;
  const couponPaintFrame = () => {
    if (!h.ctx2d) return;
    const sx = canvas.width / ROP6_DESIGN.w;
    const sy = canvas.height / ROP6_DESIGN.h;
    if (h.couponScreen && h.couponScreen.kind === 'recommend') {
      h.paintCouponArt(h.uiArtHost(), { screen: h.couponScreen, tick: h.tkRun() });
    }
    if (h.consoleScreen && h.consoleScreen.view.showing) {
      const ops = h.consoleScreen.ops();
      const box = ROP6_EB_CONSOLE_DIALOG;
      h.ctx2d.fillStyle = 'rgba(0,0,0,0.55)';
      h.ctx2d.fillRect(0, 0, canvas.width, canvas.height);
      h.ctx2d.fillStyle = '#101319';
      h.ctx2d.fillRect(box.x * sx, box.y * sy, box.w * sx, box.h * sy);
      h.ctx2d.strokeStyle = '#3a4356';
      h.ctx2d.lineWidth = 2;
      h.ctx2d.strokeRect(box.x * sx, box.y * sy, box.w * sx, box.h * sy);
      h.ctx2d.fillStyle = '#f2f4f8';
      h.ctx2d.font = `${Math.max(8, Math.round(30 * sy))}px sans-serif`;
      h.ctx2d.fillText(String(ops.title).slice(0, 40), (box.x + 24) * sx, (box.y + 44) * sy);
      const rgb = `#${(ops.output.color & 0xffffff).toString(16).padStart(6, '0')}`;
      h.ctx2d.fillStyle = rgb;
      h.ctx2d.font = `${Math.max(8, Math.round(22 * sy))}px sans-serif`;
      const lines = String(ops.output.text).split('\n').slice(-12);
      for (let i = 0; i < lines.length; i += 1) {
        h.ctx2d.fillText(lines[i].slice(0, 90), (box.x + 24) * sx, (box.y + 100 + i * 30) * sy);
      }
      const ib = ROP6_EB_CONSOLE_INPUT;
      h.ctx2d.strokeStyle = '#7fd4a8';
      h.ctx2d.strokeRect(ib.x * sx, ib.y * sy, ib.w * sx, ib.h * sy);
      h.ctx2d.fillStyle = '#f2f4f8';
      h.ctx2d.fillText(`${String(ops.input).slice(0, 60)}_`, (ib.x + 8) * sx, (ib.y + 38) * sy);
    }
    h.paintInto();
  };
  Object.assign(h, { couponPaintFrame });
}

/** @param {any} h */
function buildToolsApi(h) {
  const rop6GuestStopped = h.getGuestStopped;
  const shellTransferHandle = () => ({
    transfer: h.rop6DcTransfer,
    stores: h.dc.stores,
    collectLive: h.dc.collectLive,
    maintenanceStatus: () => h.archiveMaintenanceStatus(h.archiveHasUndo(h.dc.stores().undo), {
      yes: h.transferStrings.T_MNT_YES.text,
      no: h.transferStrings.T_MNT_NO.text,
    }),
    state: () => ({
      dialog: h.rop6DcTransfer.dialog,
      http: h.rop6DcTransfer.http ? { id: h.rop6DcTransfer.http.id, detail: h.rop6DcTransfer.http.detail } : null,
      fatal: !!h.rop6DcTransfer.fatal,
      stopped: rop6GuestStopped(), // [p6-HL] P6-C14
      stopReason: h.robustHost.guestStop.reason(),
      queued: h.rop6DcTransfer.httpQueued,
      unwiredRst0: h.dcPoll.unwiredRst0,
      notes: h.rop6DcTransfer.notes,
      hits: h.dcHits.map((hit) => ({ ...hit })),
    }),
  });
  const cleanupDom = () => {
    try { if (h.couponInputs) h.couponInputs.root.remove(); } catch { /* expected: node may already be detached */ }
    h.resetCouponInputs();
    h.couponScreen = null;
  };
  return {
    dc: h.dc,
    dcTransfer: h.rop6DcTransfer,
    dcPickFile: h.rop6DcPickFile,
    couponNetEnsure: h.couponNetEnsure,
    recommendOpen: h.recommendOpen,
    recommendClose: h.recommendClose,
    recommendSubmit: h.recommendSubmit,
    recommendSubmitDom: h.recommendSubmitDom,
    recommendRoute: h.recommendRoute,
    recommendTap: h.recommendTap,
    couponPanelTap: h.couponPanelTap,
    consoleShow: h.consoleShow,
    consoleSubmitDom: h.consoleSubmitDom,
    consoleDismissDom: h.consoleDismissDom,
    dcDownload: h.rop6DcDownload,
    dcPollNet: h.dcPollNet,
    paintInto: h.paintInto,
    publish: h.publish,
    poll: h.poll,
    confirmResetStorage: h.confirmResetStorage,
    modalActive: h.modalActive,
    modalPointer: h.modalPointer,
    couponPaintFrame: h.couponPaintFrame,
    cleanupDom,
    installFatalHooks: h.installFatalHooks,
    shellTransferHandle,
    get couponNet() { return h.couponNet; },
    get couponNetReady() { return h.couponNetReady; },
    get couponScreen() { return h.couponScreen; },
    get consoleScreen() { return h.consoleScreen; },
    get couponInputs() { return h.couponInputs; },
    get dcMaintenance() { return h.dcMaintenance; },
    get dcResetDialog() { return h.dcResetDialog; },
    ROP6_DC_FILES_PREFIX, ROP6_DC_UNDO_KEY, ROP6_DC_POS_KEY, ROP6_DC_SAVE_KEY,
  };
}

/**
 * @param {any} deps
 * @returns {any}
 */
export function createRop6ToolsHost(deps) {
  const h = { ...deps };
  h.dc = createRop6DcStores({ storage: () => h.robustHost.storage.handle(), storageState: () => h.robustHost.storage.state(), getPlay: h.getPlay, onClearInMemory: h.onClearInMemory });
  h.dcMaintenance = false;
  h.dcResetHits = [];
  h.dcResetDialog = null;
  h.dcHits = [];
  h.dcPoll = { seen: { loop: 0, coupon: 0 }, exchangeId: { n: 0 }, lastConsole: '', frame: 0, unwiredRst0: 0 };
  h.ROP6_EB_CONSOLE_DIALOG = Object.freeze({ x: 190, y: 84, w: 900, h: 600 });
  h.ROP6_EB_CONSOLE_INPUT = Object.freeze({ x: 230, y: 600, w: 820, h: 56 });
  h.rop6PickFile = h.pickFile;
  h.createRoP6Transfer = h.createTransfer;
  h.rop6LatchGuestStop = h.latchGuestStop;
  installToolsState(h);
  installCouponOpen(h);
  installCouponRoute(h);
  installCouponTap(h);
  installConsole(h);
  Object.assign(h, installTransferBase(h));
  h.rop6DcTransfer = installTransferHandlers(h);
  installTransferPaint(h);
  installTransferPoll(h);
  installTransferModal(h);
  installCouponPaint(h);
  return buildToolsApi(h);
}
