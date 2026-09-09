// [p6-PH2] PH2 boot reality (record .analysis/rop6/audit/PH2-boot-reality.md):
// (a) the storage-denied fallback, (b) the decode worker protocol + its
// main-thread fallback, (c) the cold-boot loader order (Range child reads,
// one shared container store, title first / the rest in the background).
// Pure node: no browser. Real staged bytes are read from public/assets6
// (READ-ONLY) where a byte claim needs them.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ROP6_PH2_STORAGE_PROBE_KEY,
  ROP6_PH2_STORAGE_NOTICE,
  ROP6_PH2_NOTICE_PLAY_MS,
  ROP6_PH2_NOTICE_SAVE_MS,
  createRoP6MemoryStorage,
  rop6Ph2ProbeStorage,
  rop6Ph2EnsureStorage,
  rop6Ph2NoticeVisible,
  rop6Ph2MountStorageNotice,
  rop6Ph2IsQuotaError,
} from '../src/game/rop6/storage-fallback.js';
import { createRoP6GameSwitch, writeRoP6Save, readRoP6Save } from '../src/game/rop6/save.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ROP6_DECODE_PROTOCOL,
  rop6FrameChildSpan,
  rop6DecodeChildSpan,
  createRoP6DecodeCore,
} from '../src/render/rop6/decode-core.js';
import { createRoP6DecodeClient } from '../src/render/rop6/decode-client.js';
import {
  ROP6_PH2_HEAD_BYTES,
  ROP6_PH2_SPAN_SLACK,
  ROP6_PH2_DEFER_AFTER_MS,
  rop6Ph2ParseContentRange,
  rop6Ph2ParseHead,
  createRoP6RangeFetch,
  createRoP6FetchScheduler,
  createRoP6Ph2Profile,
  rop6Ph2RegisterProfile,
  rop6Ph2ProfileOf,
} from '../src/render/rop6/asset-transport.js';
import { rop6Ph2XlsxPayloads, rop6Ph2ScriptPayloads, rop6Ph2Predecompress } from '../src/game/rop6/boot-ph2.js';
import { parseFttContainer, decodeFttEntry, decodeImageRgba, parseImageMappings, parseImageInfos, setPixelSource, splitSetPixels } from '../src/render/rop6/ftt.js';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';
import { createRoP6Boot, rop6DecodeScript } from '../src/game/rop6/boot.js';
import { parseRoP6Tables } from '../src/game/rop6/tables.js';

// ---------------------------------------------------------------------------
// (a) storage denied -> in-memory store + notice
// ---------------------------------------------------------------------------

const domErr = (name) => Object.assign(new Error(name), { name });

function realishStore(init = {}, { failWrite = null } = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { if (failWrite) throw domErr(failWrite); m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
    clear: () => m.clear(),
    _m: m,
  };
}

test('PH2 storage: the memory store keeps Web Storage semantics (strings, null for missing, key order, length, clear)', () => {
  const s = createRoP6MemoryStorage();
  assert.equal(s.getItem('a'), null);
  s.setItem('a', 1);
  s.setItem('b', { toString: () => 'B' });
  assert.equal(s.getItem('a'), '1');
  assert.equal(s.getItem('b'), 'B');
  assert.equal(s.length, 2);
  assert.equal(s.key(0), 'a');
  assert.equal(s.key(1), 'b');
  assert.equal(s.key(2), null);
  s.removeItem('a');
  assert.equal(s.length, 1);
  assert.equal(s.key(0), 'b');
  s.clear();
  assert.equal(s.length, 0);
  assert.equal(s.rop6Ph2Memory, true);
});

test('PH2 storage: the probe names every failure class and never throws', () => {
  const denied = { get localStorage() { throw domErr('SecurityError'); } };
  assert.deepEqual(
    { ok: rop6Ph2ProbeStorage(denied).ok, kind: rop6Ph2ProbeStorage(denied).kind, reason: rop6Ph2ProbeStorage(denied).reason },
    { ok: false, kind: 'denied', reason: 'denied:SecurityError' },
  );
  assert.equal(rop6Ph2ProbeStorage({ localStorage: null }).kind, 'null');
  assert.equal(rop6Ph2ProbeStorage({ localStorage: { nope: 1 } }).reason, 'not-a-store');
  const readThrows = { localStorage: { getItem() { throw domErr('SecurityError'); }, setItem() {} } };
  assert.equal(rop6Ph2ProbeStorage(readThrows).kind, 'read');
  const quota = rop6Ph2ProbeStorage({ localStorage: realishStore({}, { failWrite: 'QuotaExceededError' }) });
  assert.equal(quota.kind, 'quota');
  assert.ok(quota.readable, 'a readable-but-unwritable store is kept to seed the memory copy');
  assert.equal(rop6Ph2ProbeStorage({ localStorage: realishStore({}, { failWrite: 'InvalidStateError' }) }).kind, 'write');
  const ok = realishStore();
  const p = rop6Ph2ProbeStorage({ localStorage: ok });
  assert.equal(p.ok, true);
  assert.equal(ok._m.has(ROP6_PH2_STORAGE_PROBE_KEY), false, 'the probe key is removed again');
  assert.equal(rop6Ph2IsQuotaError({ name: 'QuotaExceededError' }), true);
  assert.equal(rop6Ph2IsQuotaError({ code: 22 }), true);
  assert.equal(rop6Ph2IsQuotaError({ name: 'SecurityError' }), false);
});

test('PH2 storage: a denied store is replaced by the memory store on the window, and a real save round-trips through it', () => {
  const win = {};
  Object.defineProperty(win, 'localStorage', { configurable: true, enumerable: true, get() { throw domErr('SecurityError'); } });
  const r = rop6Ph2EnsureStorage({ win });
  assert.equal(r.mode, 'memory');
  assert.equal(r.reason, 'denied:SecurityError');
  assert.equal(win.localStorage, r.store, 'window.localStorage now answers the memory store');
  assert.equal(typeof win.localStorage, 'object');
  assert.equal(rop6Ph2EnsureStorage({ win }), r, 'idempotent per window');
  // the real envelope writer/reader (save.js) work unchanged against it
  const gs = createRoP6GameSwitch({ charCount: 59, profileCount: 597 });
  gs.epiNum = 3;
  const vm = new TextEncoder().encode(JSON.stringify({ block: 21000, frame: 0 }));
  writeRoP6Save(win.localStorage, gs, vm, 1234);
  const back = readRoP6Save(win.localStorage);
  assert.ok(back.gs, 'the saved switch store reads back');
  assert.equal(back.gs.epiNum, 3);
  assert.equal(JSON.parse(new TextDecoder().decode(back.vm)).block, 21000);
});

test('PH2 storage: a null store and a zero-quota store fall back too; a working store is left alone', () => {
  const nullWin = { localStorage: null };
  Object.defineProperty(nullWin, 'localStorage', { configurable: true, value: null, writable: true });
  const n = rop6Ph2EnsureStorage({ win: nullWin });
  assert.equal(n.mode, 'memory');
  assert.equal(n.kind, 'null');
  // zero quota with an existing save: the save is still readable (seeded), new writes land in memory
  const legacy = realishStore({ 'roomofprey6.pos': '{"block":4000}', other: 'x' }, { failWrite: 'QuotaExceededError' });
  const qWin = {};
  Object.defineProperty(qWin, 'localStorage', { configurable: true, get: () => legacy });
  const q = rop6Ph2EnsureStorage({ win: qWin });
  assert.equal(q.mode, 'memory');
  assert.equal(q.kind, 'quota');
  assert.equal(qWin.localStorage.getItem('roomofprey6.pos'), '{"block":4000}', 'the old save survives into the memory copy');
  qWin.localStorage.setItem('roomofprey6.pos', '{"block":8047}');
  assert.equal(qWin.localStorage.getItem('roomofprey6.pos'), '{"block":8047}');
  // a working store: untouched
  const good = realishStore({ k: 'v' });
  const gWin = {};
  Object.defineProperty(gWin, 'localStorage', { configurable: true, get: () => good });
  const g = rop6Ph2EnsureStorage({ win: gWin });
  assert.equal(g.mode, 'local');
  assert.equal(gWin.localStorage, good);
});

test('PH2 storage: a window that refuses the redefinition is reported, never thrown', () => {
  const win = {};
  Object.defineProperty(win, 'localStorage', { configurable: false, get() { throw domErr('SecurityError'); } });
  const r = rop6Ph2EnsureStorage({ win });
  assert.equal(r.mode, 'unavailable');
  assert.match(r.reason, /denied:SecurityError:redefine-refused/);
});

test('PH2 storage: the notice shows on every non-play screen, for the first seconds of play and briefly after an in-memory save', () => {
  const v = (o) => rop6Ph2NoticeVisible({ mode: 'memory', ...o });
  assert.equal(rop6Ph2NoticeVisible({ mode: 'local', state: 'title' }), false);
  for (const state of ['boot', 'title', 'screenrate', 'mainmenu', 'episode', 'refused']) assert.equal(v({ state }), true, state);
  assert.equal(v({ state: 'play', playSinceMs: 0 }), true);
  assert.equal(v({ state: 'play', playSinceMs: ROP6_PH2_NOTICE_PLAY_MS - 1 }), true);
  assert.equal(v({ state: 'play', playSinceMs: ROP6_PH2_NOTICE_PLAY_MS }), false);
  assert.equal(v({ state: 'play', playSinceMs: 60000, saveSinceMs: ROP6_PH2_NOTICE_SAVE_MS - 1 }), true);
  assert.equal(v({ state: 'play', playSinceMs: 60000, saveSinceMs: ROP6_PH2_NOTICE_SAVE_MS }), false);
  assert.equal(rop6Ph2NoticeVisible({ mode: 'unavailable', state: 'title' }), true);
});

function fakeDom() {
  const els = new Map();
  const mk = (tag) => {
    const attrs = new Map();
    const el = {
      tagName: tag.toUpperCase(), id: '', style: { cssText: '' }, textContent: '', children: [], parentElement: null, dataset: {},
      setAttribute(k, val) { attrs.set(k, String(val)); }, getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      appendChild(c) { this.children.push(c); c.parentElement = this; if (c.id) els.set(c.id, c); return c; },
    };
    return el;
  };
  const doc = { createElement: mk, getElementById: (id) => els.get(id) ?? null, defaultView: {} };
  const wrap = mk('div');
  const canvas = mk('canvas');
  wrap.appendChild(canvas);
  return { doc, wrap, canvas };
}

test('PH2 storage: the notice mounts over the frame with pointer-events none (it never eats a canvas touch) and follows the oracle', () => {
  const { doc, wrap, canvas } = fakeDom();
  let t = 0;
  canvas.dataset.rop6State = 'title';
  const n = rop6Ph2MountStorageNotice({ doc, canvas, storage: { mode: 'memory' }, now: () => t });
  assert.ok(n.el, 'mounted');
  assert.equal(wrap.children.includes(n.el), true, 'inside the frame wrap (position:relative)');
  assert.match(n.el.style.cssText, /pointer-events:none/);
  assert.equal(n.el.textContent, ROP6_PH2_STORAGE_NOTICE);
  assert.equal(canvas.dataset.rop6Ph2Notice, 'shown');
  canvas.dataset.rop6State = 'play';
  assert.equal(n.update(), true, 'entering play: still shown');
  t += ROP6_PH2_NOTICE_PLAY_MS + 1;
  assert.equal(n.update(), false, 'hidden after the play window');
  assert.equal(canvas.dataset.rop6Ph2Notice, 'hidden');
  canvas.dataset.rop6Save = 'saved:21000';
  assert.equal(n.update(), true, 'an in-memory autosave re-shows it');
  t += ROP6_PH2_NOTICE_SAVE_MS + 1;
  assert.equal(n.update(), false);
  n.stop();
  // a working store mounts nothing
  const d2 = fakeDom();
  assert.equal(rop6Ph2MountStorageNotice({ doc: d2.doc, canvas: d2.canvas, storage: { mode: 'local' } }).el, null);
});

// ---------------------------------------------------------------------------
// shared fixtures: the staged pack-6 bytes (READ-ONLY) and a fake HTTP host
// ---------------------------------------------------------------------------

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const A6 = path.join(ROOT, 'public', 'assets6');
const fileBytes = (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
const fileJson = (rel) => JSON.parse(fs.readFileSync(path.join(A6, rel), 'utf8'));
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

/** A static host over public/assets6: honours one `bytes=a-b` Range with 206 + Content-Range (or ignores it: 200 whole). */
function fakeHost({ honorRange = true, totalSkew = 0, log = [] } = {}) {
  const fetchImpl = async (url, init) => {
    const rel = decodeURIComponent(new URL(url).pathname.replace(/^\/assets6\//, ''));
    const all = fileBytes(rel);
    const range = init && init.headers ? init.headers.Range : null;
    log.push({ rel, range });
    if (honorRange && range) {
      const m = /^bytes=(\d+)-(\d+)$/.exec(range);
      const a = Number(m[1]);
      const b = Math.min(Number(m[2]), all.length - 1);
      const body = all.slice(a, b + 1);
      const headers = new Map([['content-range', `bytes ${a}-${b}/${all.length + totalSkew}`]]);
      return { status: 206, headers, arrayBuffer: async () => body.buffer };
    }
    return { status: 200, headers: new Map(), arrayBuffer: async () => all.slice().buffer };
  };
  return { fetchImpl, log };
}

/** The image index (image.png /0 mappings + /1 infos), read the legacy way. */
function readIndex() {
  const bytes = fileBytes('containers/image.png');
  const parsed = parseFttContainer(bytes, { name: 'image.png' });
  const kid = (p) => decodeFttEntry(bytes, parsed.entries.find((e) => e.path === p), { name: 'image.png' }).data;
  const mappings = parseImageMappings(kid('/0'));
  const { sets } = parseImageInfos(kid('/1'), mappings.count);
  return { mappings, sets: new Map(sets.map((s) => [s.index, s])) };
}

// ---------------------------------------------------------------------------
// (b) the decode worker: same readers, a span framed alone, a protocol
// ---------------------------------------------------------------------------

test('PH2 decode: every child of a real container, framed alone from its span, decodes byte-identically to the whole-container read', () => {
  const name = 'image09.png';
  const whole = fileBytes(`containers/${name}`);
  const parsed = parseFttContainer(whole, { name });
  const files = [];
  const walk = (l) => { for (const e of l) { if (e.file) files.push(e); else if (e.children) walk(e.children); } };
  walk(parsed.entries);
  assert.ok(files.length >= 2, `${name} has children (${files.length})`);
  for (const e of files) {
    const ref = decodeFttEntry(whole, e, { name });
    // the span a Range read hands over: the tiled span + the 8-byte read slack (never past EOF)
    const span = whole.subarray(e.offset, Math.min(whole.length, e.offset + e.spanBytes + ROP6_PH2_SPAN_SLACK));
    const got = rop6DecodeChildSpan(span, name);
    assert.equal(got.data.length, ref.data.length, `${e.path} outSize`);
    assert.equal(Buffer.compare(Buffer.from(got.data), Buffer.from(ref.data)), 0, `${e.path} bytes`);
    assert.equal(got.codec, ref.codec);
    assert.deepEqual(got.checksum, ref.checksum, `${e.path} the fold is verified on the same payload bytes`);
  }
  // the framing is a one-child container the shipped parser accepts as-is
  const syn = rop6FrameChildSpan(new Uint8Array([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
  assert.equal(parseFttContainer(syn, { name: 'syn' }).entries.length, 1);
});

test('PH2 decode: the 4 KiB head read finds exactly the root child spans of the whole-container parse (title container image46.png)', () => {
  const whole = fileBytes('containers/image46.png');
  const head = rop6Ph2ParseHead(whole.subarray(0, ROP6_PH2_HEAD_BYTES), whole.length);
  const parsed = parseFttContainer(whole, { name: 'image46.png' });
  assert.ok(head, 'the head frames');
  assert.equal(head.count, parsed.entries.length);
  for (let i = 0; i < head.count; i += 1) {
    const e = parsed.entries[i];
    const start = head.base + head.offsets[i];
    const end = i + 1 < head.count ? head.base + head.offsets[i + 1] : whole.length;
    assert.equal(start, e.offset, `/${i} offset`);
    assert.equal(end - start, e.spanBytes, `/${i} span`);
  }
  // the title's art child (set 463 -> image46 /3) is 2,748,156 B at 330,760 of the 7,080,208-B file
  // (PH1's 7,080,441 is the WIRE size: + the response headers)
  assert.equal(whole.length, 7080208);
  assert.deepEqual([parsed.entries[3].offset, parsed.entries[3].spanBytes], [330760, 2748156]);
  assert.equal(rop6Ph2ParseHead(whole.subarray(0, 14), whole.length), null, 'a head that does not cover the table is refused (the whole-file reader names it)');
});

test('PH2 decode: the core protocol answers child/image/alone/drop/stats by id; errors keep their name; an evicted child says so', () => {
  const core = createRoP6DecodeCore();
  assert.deepEqual(core.handle({ id: 7, op: 'ping' }).message, { id: 7, ok: true, protocol: ROP6_DECODE_PROTOCOL });
  const bad = core.handle({ id: 8, op: 'nope' }).message;
  assert.equal(bad.ok, false);
  assert.equal(bad.error.name, 'Rop6DecodeError');
  const miss = core.handle({ id: 9, op: 'image', key: 'x', info: {}, offset: 0, byteLength: 0 }).message;
  assert.equal(miss.error.name, 'Rop6DecodeEvicted');
  // a real set out of image09.png: child decode in the core, one image out of it == the legacy decode
  const { mappings, sets } = readIndex();
  let set = null;
  let src = null;
  for (const s of sets.values()) {
    const p = setPixelSource(mappings, s.index);
    if (p.file === 'image09.png' && s.images.length) { set = s; src = p; break; }
  }
  assert.ok(set, 'a set lives in image09.png');
  const whole = fileBytes('containers/image09.png');
  const e = parseFttContainer(whole, { name: 'image09.png' }).entries.find((x) => x.path === `/${src.sub}`);
  const ref = decodeFttEntry(whole, e, { name: 'image09.png' }).data;
  const span = whole.subarray(e.offset, Math.min(whole.length, e.offset + e.spanBytes + ROP6_PH2_SPAN_SLACK));
  const key = `image09.png/${src.sub}`;
  const c = core.handle({ id: 10, op: 'child', key, name: 'image09.png', span }).message;
  assert.equal(c.ok, true);
  assert.equal(c.outSize, ref.length);
  assert.equal(c.data, undefined, 'without `want` the child stays in the core');
  const split = splitSetPixels(set, ref.length);
  const pl = split.placements[0];
  const info = set.images[pl.imageIndex];
  const im = core.handle({ id: 11, op: 'image', key, info, offset: pl.offset, byteLength: pl.byteLength, atlasBit12: false });
  const want = decodeImageRgba(info, ref.subarray(pl.offset, pl.offset + pl.byteLength), { atlasBit12: false });
  assert.equal(im.message.width, want.width);
  assert.equal(Buffer.compare(Buffer.from(im.message.rgba), Buffer.from(want.rgba)), 0, 'RGBA identical');
  assert.deepEqual(im.transfer, [im.message.rgba.buffer], 'the RGBA buffer is handed over (transferable), never a view of the child');
  // LZMA-alone payloads (the xlsx tables) == decompressLzmaAlone
  const xlsx = fileBytes('blobs/xlsx.png/container.bin');
  const pays = rop6Ph2XlsxPayloads(xlsx);
  assert.ok(pays.length >= 2, `xlsx LZMA leaves (${pays.length})`);
  const al = core.handle({ id: 12, op: 'alone', items: pays.slice(0, 3).map((b, i) => ({ key: i, bytes: b })) }).message;
  for (const it of al.items) assert.equal(Buffer.compare(Buffer.from(it.out), Buffer.from(decompressLzmaAlone(pays[it.key]))), 0);
  assert.equal(core.handle({ id: 13, op: 'stats' }).message.stats.resident, 1);
  assert.equal(core.handle({ id: 14, op: 'drop', key: 'image09.png*' }).message.dropped, 1);
  assert.equal(core.handle({ id: 15, op: 'image', key, info, offset: pl.offset, byteLength: pl.byteLength }).message.error.name, 'Rop6DecodeEvicted');
  // the core's LRU keeps it under budget: a tiny budget evicts the older child
  const small = createRoP6DecodeCore({ budgetBytes: ref.length + 1 });
  small.handle({ id: 1, op: 'child', key: 'a', name: 'image09.png', span });
  small.handle({ id: 2, op: 'child', key: 'b', name: 'image09.png', span });
  assert.equal(small.has('a'), false);
  assert.equal(small.has('b'), true);
  assert.equal(small.stats().evictions, 1);
});

/** A Worker stand-in that runs the REAL core asynchronously with structured-clone + transfer semantics. */
function fakeWorkerClass({ ready = true, failBeforeReady = false, dieOnRequest = 0 } = {}) {
  const instances = [];
  class FakeWorker {
    constructor(url, opts) {
      this.url = String(url);
      this.opts = opts;
      this.core = createRoP6DecodeCore();
      this.terminated = false;
      this.seen = 0;
      instances.push(this);
      setTimeout(() => {
        if (failBeforeReady) { if (this.onerror) this.onerror({ message: 'module load failed', preventDefault() {} }); return; }
        if (ready) this.emit({ id: 0, ok: true, ready: true, protocol: ROP6_DECODE_PROTOCOL });
      }, 1);
    }

    emit(data) { if (!this.terminated && this.onmessage) this.onmessage({ data }); }

    postMessage(msg) {
      const clone = structuredClone(msg);
      this.seen += 1;
      if (dieOnRequest && this.seen === dieOnRequest) {
        setTimeout(() => { if (this.onerror) this.onerror({ message: 'worker crashed', preventDefault() {} }); }, 1);
        return;
      }
      setTimeout(() => {
        if (this.terminated) return;
        const { message, transfer } = this.core.handle(clone);
        this.emit(structuredClone(message, { transfer }));
      }, 1);
    }

    terminate() { this.terminated = true; }
  }
  FakeWorker.instances = instances;
  return FakeWorker;
}

test('PH2 decode client: a module worker is started, requests made while it starts are queued and then answered by it', async () => {
  const W = fakeWorkerClass();
  const dc = createRoP6DecodeClient({ WorkerCtor: W, workerUrl: 'http://x/src/render/rop6/decode-worker.js' });
  assert.equal(dc.mode(), 'starting');
  assert.equal(W.instances[0].opts.type, 'module', 'a MODULE worker (it imports the same readers)');
  const pays = rop6Ph2XlsxPayloads(fileBytes('blobs/xlsx.png/container.bin')).slice(0, 2);
  const p = dc.alone(pays.map((b, i) => ({ key: i, bytes: b })));
  assert.equal(dc.stats().queued, 1, 'queued, not sent, before ready');
  const outs = await p;
  assert.equal(await dc.settled(), 'worker');
  assert.equal(outs.length, 2);
  for (const o of outs) assert.equal(Buffer.compare(Buffer.from(o.out), Buffer.from(decompressLzmaAlone(pays[o.key]))), 0);
  assert.match(dc.describe(), /^worker:s1\/a1\/m0\/r0$/);
  assert.equal(W.instances[0].core.stats().alone, 2, 'the WORKER decoded them');
  // an error inside the worker keeps its name across the protocol
  await assert.rejects(() => dc.image('missing', { info: {}, offset: 0, byteLength: 0 }), (err) => err.name === 'Rop6DecodeEvicted');
});

test('PH2 decode client: no Worker / a worker that fails to load / never says ready / dies mid-request -> the same core on the main thread, nothing lost', async () => {
  const pay = rop6Ph2XlsxPayloads(fileBytes('blobs/xlsx.png/container.bin'))[0];
  const want = decompressLzmaAlone(pay);
  const same = (outs) => assert.equal(Buffer.compare(Buffer.from(outs[0].out), Buffer.from(want)), 0);
  // 1) no Worker at all (an old WebView, a CSP that forbids workers)
  const none = createRoP6DecodeClient({ WorkerCtor: null, workerUrl: 'x' });
  assert.equal(none.mode(), 'main');
  same(await none.alone([{ key: 0, bytes: pay }]));
  assert.match(none.describe(), /^main:no-worker:s0\/a0\/m1\/r0$/);
  // 2) the module fails to load: the queued request replays in-process
  const failing = createRoP6DecodeClient({ WorkerCtor: fakeWorkerClass({ failBeforeReady: true }), workerUrl: 'x' });
  same(await failing.alone([{ key: 0, bytes: pay }]));
  assert.equal(await failing.settled(), 'main');
  assert.match(failing.describe(), /^main:error:module load failed:s0\/a0\/m1\/r1$/);
  // 3) never ready: the ready timeout falls back
  const silent = createRoP6DecodeClient({ WorkerCtor: fakeWorkerClass({ ready: false }), workerUrl: 'x', readyTimeoutMs: 20 });
  same(await silent.alone([{ key: 0, bytes: pay }]));
  assert.match(silent.describe(), /^main:ready-timeout:/);
  // 4) the worker dies with a request in flight: its input was a copy, it is replayed in-process
  const dying = createRoP6DecodeClient({ WorkerCtor: fakeWorkerClass({ dieOnRequest: 1 }), workerUrl: 'x' });
  await dying.settled();
  same(await dying.alone([{ key: 0, bytes: pay }]));
  assert.match(dying.describe(), /^main:error:worker crashed:s1\/a0\/m1\/r1$/);
  // 5) forced main (?rop6decode=main)
  const forced = createRoP6DecodeClient({ mode: 'main', WorkerCtor: fakeWorkerClass(), workerUrl: 'x' });
  assert.match(forced.describe(), /^main:forced:/);
});

test('PH2 boot LZMA: the xlsx tables and the 367-chunk script decoded through the decoder replay into the unchanged parsers with identical results', async () => {
  const dc = createRoP6DecodeClient({ mode: 'main' });
  const xlsx = fileBytes('blobs/xlsx.png/container.bin');
  const xPre = await rop6Ph2Predecompress(dc, rop6Ph2XlsxPayloads(xlsx));
  assert.deepStrictEqual(parseRoP6Tables(xlsx, { decompress: xPre.decompress }), parseRoP6Tables(xlsx));
  assert.equal(xPre.stats.misses, 0, 'every leaf came from the decoder');
  assert.equal(xPre.stats.hits, xPre.stats.payloads);
  const script = fileBytes('blobs/script000.png/container.bin');
  const sPre = await rop6Ph2Predecompress(dc, rop6Ph2ScriptPayloads(script));
  const viaPre = rop6DecodeScript(script, { decompress: sPre.decompress });
  const legacy = rop6DecodeScript(script, { decompress: (p) => decompressLzmaAlone(p) });
  assert.equal(sPre.stats.payloads, 366);
  assert.deepEqual([sPre.stats.hits, sPre.stats.misses], [366, 0]);
  assert.deepEqual([viaPre.decoded.file.count, viaPre.blocks, viaPre.commands], [367, 39618, 303665]);
  assert.deepEqual([legacy.blocks, legacy.commands], [viaPre.blocks, viaPre.commands]);
  for (const [idx, ch] of legacy.chunks) {
    assert.equal(Buffer.compare(Buffer.from(viaPre.chunks.get(idx).stream), Buffer.from(ch.stream)), 0, `chunk ${idx} stream`);
  }
  // a payload the hook does not know (another buffer) decodes in-process exactly as before
  const foreign = rop6Ph2XlsxPayloads(xlsx.slice())[0];
  assert.equal(Buffer.compare(Buffer.from(xPre.decompress(foreign)), Buffer.from(decompressLzmaAlone(foreign))), 0);
  assert.equal(xPre.stats.misses, 1);
});

// ---------------------------------------------------------------------------
// (c) the cold-boot loader: Range children, one store, title first
// ---------------------------------------------------------------------------

test('PH2 loader: the scheduler holds background work until the title, runs it by priority then FIFO, never above the concurrency limit, and yields to the foreground', async () => {
  const s = createRoP6FetchScheduler({ bgConcurrency: 2 });
  const order = [];
  let live = 0;
  let peak = 0;
  const job = (label, ms) => async () => { live += 1; peak = Math.max(peak, live); order.push(label); await sleep(ms); live -= 1; return label; };
  const ps = [
    s.bg(job('prefetch-c', 15), { prio: 5, label: 'prefetch-c' }),
    s.bg(job('script', 15), { prio: 0, label: 'script' }),
    s.bg(job('screenrate', 15), { prio: 1, label: 'screenrate' }),
    s.bg(job('prefetch-d', 15), { prio: 5, label: 'prefetch-d' }),
  ];
  await sleep(20);
  assert.deepEqual(order, [], 'nothing runs before the title milestone');
  const fgDone = s.fg(() => sleep(30));
  s.milestone('title');
  await sleep(5);
  assert.deepEqual(order, [], 'a foreground fetch in flight holds the background lane');
  await fgDone;
  assert.deepEqual(await Promise.all(ps), ['prefetch-c', 'script', 'screenrate', 'prefetch-d']);
  assert.deepEqual(order, ['script', 'screenrate', 'prefetch-c', 'prefetch-d']);
  assert.equal(peak, 2, 'concurrency limit 2');
  assert.deepEqual(s.stats().order, order);
  assert.equal(s.reached('title'), true);
});

test('PH2 loader: the Range transport checks Content-Range, takes a 200 as the whole file, backs a failing key off, and forgets the backoff when the link returns', async () => {
  assert.deepEqual(rop6Ph2ParseContentRange('bytes 10-19/100'), { start: 10, end: 20, total: 100 });
  assert.equal(rop6Ph2ParseContentRange('bytes */100'), null);
  let t = 1000;
  let calls = 0;
  let mode = '206';
  const listeners = {};
  const win = { addEventListener: (k, fn) => { listeners[k] = fn; } };
  const fr = createRoP6RangeFetch({
    base: 'http://h/assets6/',
    now: () => t,
    win,
    fetchImpl: async (url, init) => {
      calls += 1;
      if (mode === 'fail') throw new TypeError('Failed to fetch');
      if (mode === 'liar') return { status: 206, headers: new Map([['content-range', 'bytes 0-9/100']]), arrayBuffer: async () => new ArrayBuffer(10) };
      if (mode === '200') return { status: 200, headers: new Map(), arrayBuffer: async () => new ArrayBuffer(100) };
      assert.equal(init.headers.Range, 'bytes=10-19');
      return { status: 206, headers: new Map([['content-range', 'bytes 10-19/100']]), arrayBuffer: async () => new ArrayBuffer(10) };
    },
  });
  assert.deepEqual(await fr('c.png', 10, 20).then((r) => [r.whole, r.total, r.start, r.end, r.bytes.length]), [false, 100, 10, 20, 10]);
  mode = 'liar';
  await assert.rejects(() => fr('c.png', 10, 20), /rop6-asset-bad-record/);
  mode = '200';
  assert.deepEqual(await fr('c.png', 10, 20).then((r) => [r.whole, r.bytes.length]), [true, 100]);
  mode = 'fail';
  await assert.rejects(() => fr('d.png', 0, 4), /rop6-asset-missing: cannot fetch d\.png/);
  const before = calls;
  await assert.rejects(() => fr('d.png', 0, 4), /backing off after 1 failure/);
  assert.equal(calls, before, 'no request while backing off (never a per-frame storm)');
  t += 500;
  await assert.rejects(() => fr('d.png', 0, 4), /cannot fetch/);
  t += 100;
  await assert.rejects(() => fr('d.png', 0, 4), /backing off after 2 failure/);
  listeners.online();
  mode = '206';
  await assert.rejects(() => fr('d.png', 0, 4), (err) => !/backing off/.test(err.message), 'the online event forgets the backoff: the request goes out');
  assert.equal(fr.stats().backoffRefusals, 2);
  // a host body reader (e.g. a loading indicator's streaming counter) replaces arrayBuffer() when given
  let readerCalls = 0;
  const counted = createRoP6RangeFetch({
    base: 'http://h/assets6/',
    win: null,
    readBody: async (res) => { readerCalls += 1; return new Uint8Array(await res.arrayBuffer()); },
    fetchImpl: async () => ({ status: 206, headers: new Map([['content-range', 'bytes 0-3/9']]), arrayBuffer: async () => new ArrayBuffer(4) }),
  });
  assert.deepEqual(await counted('e.png', 0, 4).then((r) => [r.total, r.bytes.length]), [9, 4]);
  assert.equal(readerCalls, 1);
});

function ph2Rig({ honorRange = true, totalSkew = 0, defer = false, deferAfterMs = 0, manifestDelayMs = 0 } = {}) {
  const host = fakeHost({ honorRange, totalSkew });
  const wholeLog = [];
  const fetchBytes = async (rel) => { wholeLog.push(rel); return fileBytes(rel); };
  const fetchJson = async (rel) => {
    wholeLog.push(rel);
    if (rel === 'manifest.json' && manifestDelayMs) await sleep(manifestDelayMs);
    return fileJson(rel);
  };
  const profile = rop6Ph2RegisterProfile(fetchBytes, createRoP6Ph2Profile({
    fetchBytes,
    fetchJson,
    fetchRange: createRoP6RangeFetch({ base: 'http://h/assets6/', fetchImpl: host.fetchImpl, win: null }),
    decoder: createRoP6DecodeClient({ mode: 'main' }),
    defer,
    deferAfterMs, // 0 = always the slow-link path (the deferral tests); the fast-link test sets a real threshold
  }));
  return { host, wholeLog, fetchBytes, fetchJson, profile };
}

test('PH2 boot order: the deferral is ADAPTIVE — a fast manifest (under deferAfterMs) loads the script before the title as before, a slow one defers it', async () => {
  assert.equal(ROP6_PH2_DEFER_AFTER_MS, 2500);
  const fast = ph2Rig({ defer: true, deferAfterMs: 60000 });
  const b = await createRoP6Boot({ fetchJson: fast.fetchJson, fetchBytes: fast.fetchBytes, surface: { width: 1280, height: 768 } });
  assert.equal(b.lateReady(), true, 'fast link: the script is there at boot (a first title tap is never held)');
  assert.deepEqual(fast.wholeLog, ['manifest.json', 'image-index.json', 'blobs/xlsx.png/container.bin', 'blobs/script000.png/container.bin'], 'the old order');
  assert.match(fast.profile.deferState, /^fast:\d+ms$/);
  assert.match(fast.profile.describe(), /:defer:fast:\d+ms:/);
  assert.equal(b.ph2Stats().defer, false);
  assert.equal(b.ph2Stats().script.hits, 366, 'still decoded in the decoder');
  const slow = ph2Rig({ defer: true, deferAfterMs: 40, manifestDelayMs: 60 });
  const s = await createRoP6Boot({ fetchJson: slow.fetchJson, fetchBytes: slow.fetchBytes, surface: { width: 1280, height: 768 } });
  assert.equal(s.lateReady(), false, 'slow link: deferred behind the title');
  assert.match(slow.profile.deferState, /^on:\d+ms$/);
  assert.ok(s.ph2Stats().manifestMs >= 60);
  slow.profile.milestone('title');
  await s.ready();
  assert.equal(s.lateReady(), true);
});

test('PH2 loader: the title art (set 463) comes from ONE Range-read child span of image46.png, byte-identical to the legacy loader, and a second loader shares the store', async () => {
  const manifest = fileJson('manifest.json');
  const rig = ph2Rig();
  const loader = createRop6AssetLoader({ fetchBytes: rig.fetchBytes, fetchJson: rig.fetchJson, manifest });
  assert.equal(loader.stats.ph2, true, 'a registered transport gets the PH2 loader');
  const legacy = createRop6AssetLoader({ fetchBytes: async (rel) => fileBytes(rel), fetchJson: async (rel) => fileJson(rel), manifest });
  assert.equal(legacy.stats.ph2, undefined, 'an unregistered transport keeps the legacy loader');
  const { sets } = readIndex();
  const n = sets.get(463).images.length;
  let compared = 0;
  for (let img = 0; img < n; img += 1) {
    let a;
    try { a = await legacy.loadImage(463, img); } catch { continue; }
    const b = await loader.loadImage(463, img);
    assert.equal(b.path, a.path);
    assert.deepEqual([b.w, b.h], [a.w, a.h]);
    assert.equal(Buffer.compare(Buffer.from(b.rgba), Buffer.from(a.rgba)), 0, `463/${img} RGBA`);
    assert.deepEqual(b.src, a.src);
    compared += 1;
  }
  assert.ok(compared >= 1, `compared ${compared} title images`);
  const reads = rig.host.log.filter((r) => r.rel === 'containers/image46.png');
  assert.deepEqual(reads.map((r) => r.range), ['bytes=0-4095', `bytes=330760-${330760 + 2748156 + ROP6_PH2_SPAN_SLACK - 1}`], 'head + the /3 span, never the whole 7,080,208 B');
  assert.ok(!rig.wholeLog.includes('containers/image46.png'), 'no whole-file read of the title container');
  // the ScreenRate art (set 465 = /5) through ANOTHER loader over the same transport: one more span, no head, no refetch of /3
  const second = createRop6AssetLoader({ fetchBytes: rig.fetchBytes, fetchJson: rig.fetchJson, manifest });
  const r0 = rig.host.log.length;
  await second.loadImage(463, 0);
  assert.equal(rig.host.log.length, r0, 'the shared store answers a second loader without a fetch');
  const s465 = await second.loadImage(465, 0);
  const l465 = await legacy.loadImage(465, 0);
  assert.equal(Buffer.compare(Buffer.from(s465.rgba), Buffer.from(l465.rgba)), 0, '465/0 RGBA');
  assert.deepEqual(rig.host.log.slice(r0).map((r) => `${r.rel} ${r.range}`), [`containers/image46.png bytes=3749728-${3749728 + 1598296 + ROP6_PH2_SPAN_SLACK - 1}`]);
  const st = rig.profile.store.stats();
  assert.deepEqual([st.headFetches, st.spanFetches, st.wholeFetches, st.rangeIgnored], [1, 2, 1, 0], 'image.png (28,831 B) whole, image46 head + 2 spans');
  assert.match(rig.profile.describe(), /^range:on:h1\/s2\/w1\/i0:/);
});

test('PH2 loader: a host that ignores Range gets the whole file used as-is (same RGBA); a Content-Range total that contradicts the manifest pin is refused by name', async () => {
  const manifest = fileJson('manifest.json');
  const rig = ph2Rig({ honorRange: false });
  const loader = createRop6AssetLoader({ fetchBytes: rig.fetchBytes, fetchJson: rig.fetchJson, manifest });
  const legacy = createRop6AssetLoader({ fetchBytes: async (rel) => fileBytes(rel), manifest });
  const a = await legacy.loadImage(465, 0);
  const b = await loader.loadImage(465, 0);
  assert.equal(Buffer.compare(Buffer.from(b.rgba), Buffer.from(a.rgba)), 0);
  const st = rig.profile.store.stats();
  assert.equal(st.rangeIgnored, 1, 'the 200 answer to the head read was adopted whole');
  assert.equal(rig.host.log.filter((r) => r.rel === 'containers/image46.png').length, 1, 'one request, not a head + a re-read');
  const liar = ph2Rig({ totalSkew: 1 });
  const bad = createRop6AssetLoader({ fetchBytes: liar.fetchBytes, fetchJson: liar.fetchJson, manifest });
  await assert.rejects(() => bad.loadImage(465, 0), /rop6-asset-bad-record: container image46\.png: Content-Range total 7080209 B, manifest pins 7080208 B/);
});

test('PH2 loader: a sparse container that upgrades to its whole file releases the spans it held (the store budget counts the whole file once)', async () => {
  const rig = ph2Rig();
  const store = rig.profile.store;
  const rec = await store.container('image46.png', 'containers/image46.png', 7080208);
  await store.decodeChild(rec, '/5');
  assert.equal(store.heldBytes(), 1598296 + ROP6_PH2_SPAN_SLACK, 'one span held');
  // a nested path cannot be framed from the root table: the store reads the whole file (and names the missing child)
  await assert.rejects(() => store.decodeChild(rec, '/5/0'), /rop6-asset-missing: container image46\.png has no file child \/5\/0/);
  assert.equal(store.heldBytes(), 7080208, 'the whole file, counted once (the released span is not double-counted)');
  assert.equal(store.stats().upgrades, 1);
});

test('PH2 boot order: with a deferring profile the boot reaches its title-time state WITHOUT the script and image index; they load after the title milestone and match the legacy boot', async () => {
  const rig = ph2Rig({ defer: true });
  const b = await createRoP6Boot({ fetchJson: rig.fetchJson, fetchBytes: rig.fetchBytes, surface: { width: 1280, height: 768 } });
  assert.equal(rop6Ph2ProfileOf(rig.fetchBytes), rig.profile);
  assert.deepEqual(rig.wholeLog, ['manifest.json', 'blobs/xlsx.png/container.bin'], 'before the title: the manifest and the tables only');
  assert.equal(b.lateReady(), false);
  assert.equal(b.chunks, null);
  assert.equal(b.status().script.pending, true);
  assert.equal(b.status().entry.note, 'rop6-ph2-script-pending');
  assert.equal(b.status().tables.sets, 34, 'the tables (LZMA through the decoder) are there at once');
  await sleep(30);
  assert.equal(rig.wholeLog.length, 2, 'the background lane stays shut until the title');
  rig.profile.milestone('title');
  await b.ready();
  assert.deepEqual(rig.wholeLog.slice(2), ['image-index.json', 'blobs/script000.png/container.bin'], 'then the index and the script, in the old order');
  const s = b.status();
  assert.deepEqual([s.script.chunks, s.script.blocks, s.script.commands], [367, 39618, 303665]);
  assert.equal(`${s.entry.bootBlock}->${s.entry.target}:${s.entry.targetShips ? 'ships' : 'absent'}`, '1->1001:absent');
  assert.equal(b.ph2Stats().script.hits, 366);
  assert.equal(b.ph2Stats().script.misses, 0);
  // the legacy boot (no profile) over the same bytes: identical chunk streams
  const legacy = await createRoP6Boot({ fetchJson: async (rel) => fileJson(rel), fetchBytes: async (rel) => fileBytes(rel), surface: { width: 1280, height: 768 } });
  assert.equal(legacy.lateReady(), true);
  assert.equal(legacy.chunks.size, b.chunks.size);
  for (const [idx, ch] of legacy.chunks) assert.equal(Buffer.compare(Buffer.from(b.chunks.get(idx).stream), Buffer.from(ch.stream)), 0, `chunk ${idx}`);
  assert.deepEqual(Object.keys(b.imageIndex).sort(), Object.keys(legacy.imageIndex).sort());
});

test('PH2 boot order: a script that cannot be fetched is retried, then refused BY NAME through boot.ready() (never a silent hang); the next ready() tries again', async () => {
  const rig = ph2Rig({ defer: true });
  let scriptTries = 0;
  let healthy = false;
  const real = rig.fetchBytes;
  const flaky = async (rel) => {
    if (rel === 'blobs/script000.png/container.bin') { scriptTries += 1; if (!healthy) throw new Error('HTTP 503'); }
    return real(rel);
  };
  rop6Ph2RegisterProfile(flaky, rig.profile);
  const b = await createRoP6Boot({ fetchJson: rig.fetchJson, fetchBytes: flaky, surface: { width: 1280, height: 768 } });
  rig.profile.milestone('title');
  await assert.rejects(() => b.ready(), /rop6-script-bytes-unstaged .*HTTP 503/);
  assert.equal(scriptTries, 3, 'tried at 0 s, +1 s, +3 s');
  assert.match(b.ph2Stats().error, /rop6-script-bytes-unstaged/);
  assert.equal(b.lateReady(), false);
  // the link comes back: the next boot.ready() (the player's next title tap) queues the script again and lands it
  healthy = true;
  await b.ready();
  assert.equal(b.lateReady(), true);
  assert.equal(scriptTries, 4, 'one more fetch, which landed');
  assert.equal(b.status().script.blocks, 39618);
  assert.equal(b.ph2Stats().error, null);
});
