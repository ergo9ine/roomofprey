/** Shared asset-completeness verification primitives (`tools/asset-completeness-rop*.mjs`). */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

export const SHA256_RE = /^[0-9a-f]{64}$/;

export function sha256Bytes(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

/** Streamed size + SHA-256 (1 MiB chunks; never holds a whole file in RAM). */
export function sha256File(abs) {
  return new Promise((resolve, reject) => {
    const h = createHash('sha256');
    let bytes = 0;
    const s = fs.createReadStream(abs, { highWaterMark: 1 << 20 });
    s.on('data', (c) => { bytes += c.length; h.update(c); });
    s.on('error', reject);
    s.on('end', () => resolve({ bytes, sha256: h.digest('hex') }));
  });
}

/** Flat synchronous relative-path walker (POSIX forward slashes). */
export function walkFiles(dir, base = '') {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...walkFiles(path.join(dir, e.name), rel));
    else out.push(rel);
  }
  return out;
}

/** Synchronous tree walk categorizing regular files, directories, and non-regular/symlinks. */
export function walkTreeSync(dir, base = '') {
  const files = [];
  const dirs = [];
  const odd = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isSymbolicLink()) odd.push(rel);
    else if (e.isDirectory()) {
      dirs.push(rel);
      const sub = walkTreeSync(path.join(dir, e.name), rel);
      files.push(...sub.files);
      dirs.push(...sub.dirs);
      odd.push(...sub.odd);
    } else if (e.isFile()) files.push(rel);
    else odd.push(rel);
  }
  return { files, dirs, odd };
}

/** Async lstat-based tree walk: `{ files: Map<rel, size>, odd, emptyDirs }`. */
export async function walkTreeAsync(rootAbs) {
  const files = new Map();
  const odd = [];
  const emptyDirs = [];
  const rec = async (dirAbs, rel) => {
    const ents = await fsp.readdir(dirAbs, { withFileTypes: true });
    if (ents.length === 0 && rel) emptyDirs.push(rel);
    for (const e of ents) {
      const abs = path.join(dirAbs, e.name);
      const r = rel ? `${rel}/${e.name}` : e.name;
      const st = await fsp.lstat(abs);
      if (st.isSymbolicLink()) odd.push({ rel: r, why: 'symlink' });
      else if (st.isDirectory()) await rec(abs, r);
      else if (st.isFile()) files.set(r, st.size);
      else odd.push({ rel: r, why: 'not-a-regular-file' });
    }
  };
  await rec(rootAbs, '');
  return { files, odd, emptyDirs };
}

/** Validate a safe POSIX relative path (no backslashes, NUL, empty segments, or `..`). */
export function safeRel(rel) {
  return typeof rel === 'string'
    && rel.length > 0
    && !rel.includes('\\')
    && !rel.includes('\0')
    && rel.split('/').every((p) => p !== '' && p !== '.' && p !== '..');
}

/** Blob file name corresponding to a parsed `ftt\0` child path: `/0` -> `0.bin`, `/1/5` -> `1_5.bin`. */
export function blobNameOfPath(p) {
  return `${p.replace(/\//g, '_').replace(/^_/, '')}.bin`;
}

/** Depth-first file leaves of a parsed `ftt\0` entry tree. */
export function fileLeaves(entries, out = []) {
  for (const e of entries) {
    if (e.file) out.push(e);
    else if (e.children) fileLeaves(e.children, out);
  }
  return out;
}

/** Simple findings collector (Packs 1–3 style). */
export class Findings {
  constructor() {
    this.failures = [];
    this.notes = [];
  }
  fail(section, message) { this.failures.push(`${section}: ${message}`); }
  note(section, message) { this.notes.push(`${section}: ${message}`); }
}

/** Structured async check report collector (Pack 5 style). */
export class Report {
  constructor() {
    this.checks = [];
    this.findings = [];
    this.counts = {};
    this.explain = {};
  }

  async check(id, title, fn) {
    const t0 = Date.now();
    const local = [];
    const api = {
      fail: (msg) => local.push({ severity: 'fail', msg }),
      warn: (msg) => local.push({ severity: 'warn', msg }),
      info: (msg) => local.push({ severity: 'info', msg }),
      expect: (cond, msg) => { if (!cond) local.push({ severity: 'fail', msg }); return cond; },
      equal: (got, want, msg) => {
        const ok = Object.is(got, want);
        if (!ok) local.push({ severity: 'fail', msg: `${msg}: got ${String(got)}, want ${String(want)}` });
        return ok;
      },
      count: (k, v) => { this.counts[k] = v; },
    };
    let evidence = null;
    try {
      evidence = (await fn(api)) ?? null;
    } catch (error) {
      local.push({ severity: 'fail', msg: `threw ${error && error.stack ? error.stack.split('\n').slice(0, 3).join(' | ') : error}` });
    }
    const ok = !local.some((f) => f.severity === 'fail');
    this.checks.push({ id, title, ok, ms: Date.now() - t0, evidence, findings: local });
    for (const f of local) this.findings.push({ id, ...f });
    return ok;
  }

  get ok() { return this.checks.every((c) => c.ok); }
}

export function createReport() {
  return new Report();
}

/** Parse SFNT table directory + per-table checksums (both TrueType `glyf` and OpenType `OTTO`). */
export function parseSfntDirectory(u8) {
  const bytes = u8 instanceof Uint8Array ? u8 : new Uint8Array(u8.buffer, u8.byteOffset, u8.byteLength);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = String.fromCharCode(...bytes.subarray(0, 4));
  const numTables = dv.getUint16(4, false);
  const tables = [];
  const tableMap = new Map();
  const problems = [];
  const sum = (from, len) => {
    let s = 0;
    for (let o = from; o < from + len; o += 4) {
      let w = 0;
      for (let k = 0; k < 4; k += 1) w = (w * 256 + (o + k < from + len ? bytes[o + k] : 0)) >>> 0;
      s = (s + w) >>> 0;
    }
    return s;
  };
  for (let i = 0; i < numTables; i += 1) {
    const at = 12 + i * 16;
    const name = String.fromCharCode(...bytes.subarray(at, at + 4));
    const csum = dv.getUint32(at + 4, false);
    const off = dv.getUint32(at + 8, false);
    const len = dv.getUint32(at + 12, false);
    if (off + len > bytes.length) { problems.push(`table ${name} overruns the file`); continue; }
    let got = sum(off, len);
    if (name === 'head') got = (got - dv.getUint32(off + 8, false)) >>> 0;
    if (got !== csum) problems.push(`table ${name} checksum ${got.toString(16)} != ${csum.toString(16)}`);
    tables.push({ name, off, len });
    tableMap.set(name, { off, len });
  }
  const head = tableMap.get('head');
  if (!head) problems.push('no head table');
  else if (dv.getUint32(head.off + 12, false) !== 0x5f0f3cf5) problems.push('head magic 0x5F0F3CF5 missing');
  if (!tableMap.has('cmap')) problems.push('no cmap table');
  return { tag, numTables, tables: tables.map((t) => t.name), tableMap, problems };
}
