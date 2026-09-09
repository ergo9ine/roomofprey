// Stage "integrity": the gate (and every suite and lane it runs) must leave the
// working tree exactly as it found it. A snapshot is taken before stage 1 and
// after the last stage: every path `git status` lists (modified, added,
// untracked - ignored paths such as dist/ and .analysis/ are not listed),
// hashed by content. Any path that appeared, vanished or changed in between
// means the run saw a moving tree (a suite wrote into it, another agent edited
// it, a stage restaged assets) and proves nothing: the stage is INCOMPLETE.
//
// The staged asset trees public/assets, public/assets2 .. public/assets6 are
// gitignored, so git status never lists them - and in a private worktree they
// are HARD LINKS shared with every other worktree: a restage that rewrote one
// in place would corrupt them all. They are watched by stat instead (size,
// mtime in ns and file id of every file; ~26k files, seconds): a rewrite moves
// the mtime, a replace changes the file id. Junctions (public/assets6.next
// points into another tree) are not walked.

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { git } from './hygiene.mjs';

export const ASSET_DIR = /^assets\d*$/;

// `git status --porcelain=v1 -z`: "XY path\0"; a rename or copy adds the old path as one more token.
export function parsePorcelainZ(text) {
  const tokens = String(text).split('\0');
  const paths = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (t.length < 4) continue;
    const xy = t.slice(0, 2);
    paths.push(t.slice(3));
    if (xy.includes('R') || xy.includes('C')) i += 1;
  }
  return paths;
}

function hashOf(abs) {
  try {
    return createHash('sha256').update(readFileSync(abs)).digest('hex');
  } catch {
    return 'absent';
  }
}

// `exclude`: absolute directories whose content is not watched (the gate's own output dir when it sits inside the tree)
// -> Map(path -> sha256 | 'absent')
export function treeSnapshot(root, { exclude = [] } = {}) {
  const r = git(root, ['status', '--porcelain=v1', '-z', '--untracked-files=all'], { allowFail: true });
  const skip = exclude.map((d) => resolve(d).toLowerCase() + sep);
  const snap = new Map();
  for (const p of parsePorcelainZ(r.stdout)) {
    const abs = join(root, p);
    if (skip.some((d) => (abs.toLowerCase() + sep).startsWith(d))) continue;
    snap.set(p, hashOf(abs));
  }
  return snap;
}

// Every file under public/<assets dir> (real directories only; a junction or
// symlink is neither a watched root nor walked into).
// -> { dirs: ['public/assets', ...], files: Map('public/assets6/x' -> 'size:mtimeNs:fileId') }
export function assetsSnapshot(root) {
  const pub = join(root, 'public');
  const files = new Map();
  let entries = [];
  try {
    entries = readdirSync(pub, { withFileTypes: true });
  } catch {
    return { dirs: [], files };
  }
  const dirs = entries.filter((e) => e.isDirectory() && ASSET_DIR.test(e.name)).map((e) => `public/${e.name}`).sort();
  const walk = (rel) => {
    let list;
    try {
      list = readdirSync(join(root, rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of list) {
      const child = `${rel}/${e.name}`;
      if (e.isDirectory()) walk(child);
      else if (e.isFile()) {
        try {
          const st = statSync(join(root, child), { bigint: true });
          files.set(child, `${st.size}:${st.mtimeNs}:${st.ino}`);
        } catch {
          files.set(child, 'absent');
        }
      }
    }
  };
  for (const d of dirs) walk(d);
  return { dirs, files };
}

// -> [{ path, before, after }] sorted; before/after null = not listed by git status
export function diffSnapshots(before, after) {
  const out = [];
  for (const p of new Set([...before.keys(), ...after.keys()])) {
    const b = before.has(p) ? before.get(p) : null;
    const a = after.has(p) ? after.get(p) : null;
    if (b !== a) out.push({ path: p, before: b, after: a });
  }
  return out.sort((x, y) => (x.path < y.path ? -1 : x.path > y.path ? 1 : 0));
}

// assetsBefore / assetsAfter: assetsSnapshot() results (optional)
export function integrityStage({ before, after, assetsBefore = null, assetsAfter = null, durationMs = 0 }) {
  const changes = diffSnapshots(before, after);
  const assetChanges = assetsBefore && assetsAfter
    ? diffSnapshots(assetsBefore.files, assetsAfter.files).map((c) => ({ ...c, kind: 'assets' }))
    : [];
  const assetsWatched = assetsBefore ? assetsBefore.files.size : 0;
  const all = [...changes, ...assetChanges];
  const watchedNote = `${before.size} modified or untracked path(s) watched by content${assetsBefore ? `, ${assetsWatched} file(s) under ${assetsBefore.dirs.join(' ') || 'no public/assets* dir'} by size, mtime and file id` : ''}`;
  let note = `the working tree was unchanged from start to end (${watchedNote})`;
  if (all.length > 0) {
    const parts = [];
    if (changes.length > 0) parts.push(`${changes.length} path(s)`);
    if (assetChanges.length > 0) parts.push(`${assetChanges.length} staged asset file(s) (a restage? public/assets* is shared by every worktree through hard links)`);
    note = `the working tree changed while the gate ran (${parts.join('; ')}): results may mix versions`;
  }
  return {
    id: 'integrity',
    status: all.length === 0 ? 'pass' : 'incomplete',
    durationMs,
    watched: before.size,
    assetsWatched,
    assetDirs: assetsBefore ? assetsBefore.dirs : [],
    changes: all,
    note,
  };
}
