/** Canonical 6-APK registry and runtime helpers for `tools/apk-kb/`.
 *
 * Single source of truth for APK filenames, embedded guest/bridge/DEX paths,
 * tracked KB paths (`reference/kb/rop1..6/`), and gitignored binary cache paths
 * (`.cache/apk-kb/rop1..6/`).
 */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const KB_FORMAT = 'roomofprey-apk-kb-v1';
export const KB_BUDGET_BYTES = 30 * 1024 * 1024; // 30 MiB hard ceiling for tracked reference/kb/

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, '..', '..');
export const KB_ROOT = path.join(REPO_ROOT, 'reference', 'kb');
export const CACHE_ROOT = path.join(REPO_ROOT, '.cache', 'apk-kb');

export const PACKS = Object.freeze({
  1: Object.freeze({
    id: 1,
    slug: 'rop1',
    title: '검은방',
    apkName: 'roomofprey1_64bit_v6.apk',
    apkTracked: true,
    containerEntry: 'assets/data.vfs.mp3',
    guests: Object.freeze([
      Object.freeze({ role: 'guest', entry: 'assets/guest/libroomofprey1.arm32', arch: 'arm32' }),
    ]),
    bridge: Object.freeze({ role: 'bridge', entry: 'lib/arm64-v8a/libmidas_bridge.so', arch: 'aarch64' }),
    dexEntry: 'classes.dex',
    packagePrefix: 'Lio/github/kimd0/modernroomofprey',
    publicDir: 'public/assets',
    referenceDir: 'reference/assets/rop1',
    hasDwarf: true,
    sizePin: Object.freeze({ files: 719, bytes: 7910140 }),
  }),
  2: Object.freeze({
    id: 2,
    slug: 'rop2',
    title: '검은방 2',
    apkName: 'roomofprey2_64bit_v6.apk',
    apkTracked: true,
    containerEntry: 'assets/data.vfs.mp3',
    guests: Object.freeze([
      Object.freeze({ role: 'guest', entry: 'assets/guest/libroomofprey2.arm32', arch: 'arm32' }),
    ]),
    bridge: Object.freeze({ role: 'bridge', entry: 'lib/arm64-v8a/libmidas_bridge.so', arch: 'aarch64' }),
    dexEntry: 'classes.dex',
    packagePrefix: 'Lio/github/kimd0/modernroomofprey',
    publicDir: 'public/assets2',
    referenceDir: 'reference/assets/rop2',
    hasDwarf: true,
    sizePin: Object.freeze({ files: 1358, bytes: 11703521 }),
  }),
  3: Object.freeze({
    id: 3,
    slug: 'rop3',
    title: '검은방 3',
    apkName: 'roomofprey3_64bit_v6.apk',
    apkTracked: true,
    containerEntry: 'assets/data.vfs.mp3',
    guests: Object.freeze([
      Object.freeze({ role: 'guest', entry: 'assets/guest/libroomofprey3.arm32', arch: 'arm32' }),
    ]),
    bridge: Object.freeze({ role: 'bridge', entry: 'lib/arm64-v8a/libmidas_bridge.so', arch: 'aarch64' }),
    dexEntry: 'classes.dex',
    packagePrefix: 'Lio/github/kimd0/modernroomofprey',
    publicDir: 'public/assets3',
    referenceDir: 'reference/assets/rop3',
    hasDwarf: true,
    sizePin: Object.freeze({ files: 1712, bytes: 15123785 }),
  }),
  4: Object.freeze({
    id: 4,
    slug: 'rop4',
    title: '검은방 4',
    apkName: 'roomofprey4_64bit_v6.apk',
    apkTracked: true,
    containerEntry: 'assets/data.vfs.mp3',
    guests: Object.freeze([
      Object.freeze({ role: 'guest', entry: 'assets/guest/libroomofprey4.arm32', arch: 'arm32' }),
    ]),
    bridge: Object.freeze({ role: 'bridge', entry: 'lib/arm64-v8a/libmidas_bridge.so', arch: 'aarch64' }),
    dexEntry: 'classes.dex',
    packagePrefix: 'Lio/github/kimd0/modernroomofprey',
    publicDir: 'public/assets4',
    referenceDir: 'reference/assets/rop4',
    hasDwarf: true,
    sizePin: Object.freeze({ files: 2056, bytes: 45690331 }),
  }),
  5: Object.freeze({
    id: 5,
    slug: 'rop5',
    title: '회색도시',
    apkName: '회색도시_64bit_v5.apk',
    apkTracked: false,
    containerEntry: 'assets/game/city1.offline.pack',
    guests: Object.freeze([
      Object.freeze({ role: 'guest', entry: 'assets/guest/libmyst.original.arm32', arch: 'arm32' }),
    ]),
    bridge: Object.freeze({ role: 'bridge', entry: 'lib/arm64-v8a/libmoderncity_bridge.so', arch: 'aarch64' }),
    dexEntry: 'classes.dex',
    packagePrefix: 'Lio/github/kimd0/moderncity',
    publicDir: 'public/assets5',
    referenceDir: 'reference/assets/rop5',
    hasDwarf: false,
    sizePin: Object.freeze({ files: 6004, bytes: 419390288 }),
  }),
  6: Object.freeze({
    id: 6,
    slug: 'rop6',
    title: '회색도시 2',
    apkName: '회색도시2_64bit_v5.apk',
    apkTracked: false,
    containerEntry: 'assets/game/city2.offline.pack',
    guests: Object.freeze([
      Object.freeze({ role: 'guest', entry: 'assets/guest/libmyst2.original.4a6c17d3.arm32', arch: 'arm32' }),
      Object.freeze({
        role: 'guest_theater',
        entry: 'assets/guest/libmyst2.theater.5579f076.arm32',
        arch: 'arm32',
        referenceAssetPath: 'reference/assets/rop6/files/004566.bin',
      }),
    ]),
    bridge: Object.freeze({ role: 'bridge', entry: 'lib/arm64-v8a/libmoderncity2_bridge.so', arch: 'aarch64' }),
    dexEntry: 'classes.dex',
    packagePrefix: 'Lio/github/kimd0/moderncity/city2',
    publicDir: 'public/assets6',
    referenceDir: 'reference/assets/rop6',
    hasDwarf: false,
    sizePin: Object.freeze({ files: 14973, bytes: 1165367535 }),
  }),
});

export const ALL_PACK_IDS = Object.freeze([1, 2, 3, 4, 5, 6]);

export function getPack(id) {
  const n = Number(id);
  const pack = PACKS[n];
  if (!pack) throw new Error(`Invalid pack id ${JSON.stringify(id)} (expected 1..6)`);
  return pack;
}

export function parsePackList(spec) {
  if (!spec || spec === 'all') return [...ALL_PACK_IDS];
  const out = [];
  for (const part of String(spec).split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const p = getPack(trimmed).id;
    if (!out.includes(p)) out.push(p);
  }
  if (out.length === 0) throw new Error(`Empty --pack list: ${JSON.stringify(spec)}`);
  return out;
}

export function kbPackDir(packId, root = REPO_ROOT) {
  return path.join(root, 'reference', 'kb', getPack(packId).slug);
}

export function cachePackDir(packId, root = REPO_ROOT) {
  return path.join(root, '.cache', 'apk-kb', getPack(packId).slug);
}

/** Locate the canonical Python interpreter carrying `elftools` (preferring `.venv-audit/`). */
export function selectAuditPython({ root = REPO_ROOT, requireCapstone = false } = {}) {
  const candidates = [];
  const add = (exe, prefix = []) => {
    if (!exe) return;
    const key = `${exe}\0${prefix.join('\0')}`.toLowerCase();
    if (!candidates.some((c) => c.key === key)) candidates.push({ key, exe, prefix });
  };
  add(process.env.ROOMOFPREY_PYTHON);
  add(path.join(root, '.venv', 'Scripts', 'python.exe'));
  add(path.join(root, '.venv', 'bin', 'python'));
  add(path.join(root, '.venv-audit', 'Scripts', 'python.exe'));
  add(path.join(root, '.venv-audit', 'bin', 'python'));
  add('py', ['-V:Astral/CPython3.11.15']);
  add('py', ['-3']);
  add('python3');
  add('python');

  const checkExpr = requireCapstone
    ? 'import elftools, capstone, sys; print(sys.executable)'
    : 'import elftools, sys; print(sys.executable)';

  for (const c of candidates) {
    if ((c.exe.includes('\\') || c.exe.includes('/')) && !existsSync(c.exe)) continue;
    const probe = spawnSync(c.exe, [...c.prefix, '-c', checkExpr], {
      encoding: 'utf8',
      windowsHide: true,
    });
    if (probe.status === 0) {
      return { exe: c.exe, prefix: c.prefix, resolved: probe.stdout.trim() || c.exe };
    }
  }
  return null;
}

/** Measure recursive byte total and file count of a directory. */
export function measureDir(dir) {
  let files = 0;
  let bytes = 0;
  if (!existsSync(dir)) return { files, bytes };
  const walk = (d) => {
    for (const ent of readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile()) {
        files += 1;
        bytes += statSync(full).size;
      }
    }
  };
  walk(dir);
  return { files, bytes };
}
