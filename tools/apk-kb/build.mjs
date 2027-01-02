#!/usr/bin/env node
/** Canonical 6-APK Knowledge Base builder (`npm run kb:build`).
 *
 * Streams all 6 APKs via `extract_kb.py` (never loading 1.21 GB APKs into RAM),
 * populates gitignored `.cache/apk-kb/rop{1..6}/` (SHA-verified raw binaries,
 * full DEX disasm, SQLite full instruction-level xref & string index), and
 * emits deterministic minified JSON under tracked `reference/kb/rop{1..6}/`
 * strictly within the 30 MiB budget.
 *
 * Usage:
 *   node tools/apk-kb/build.mjs [--pack 1..6|all] [--apk-dir <dir>] [--force] [--quiet]
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  KB_BUDGET_BYTES,
  KB_FORMAT,
  REPO_ROOT,
  getPack,
  kbPackDir,
  measureDir,
  parsePackList,
  selectAuditPython,
} from './packs.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXTRACT_PY = path.join(HERE, 'extract_kb.py');

const sha256Buf = (buf) => createHash('sha256').update(buf).digest('hex');

function writeMinifiedJson(filePath, obj) {
  mkdirSync(path.dirname(filePath), { recursive: true });
  const raw = Buffer.from(`${JSON.stringify(obj)}\n`, 'utf8');
  writeFileSync(filePath, raw);
  return { bytes: raw.length, sha256: sha256Buf(raw) };
}

/** Build `opcodes-and-formats.json` directly from the tracked JS source tables. */
async function buildOpcodesAndFormats(packId, root) {
  const imp = (rel) => import(pathToFileURL(path.join(root, rel)).href);

  if (packId === 1) {
    const m = await imp('src/platform/classic/script.js');
    return {
      format: KB_FORMAT,
      pack: 1,
      vmFamily: 'event-mgr',
      sourceModules: {
        opcodes: 'src/platform/classic/script.js',
        vm: 'src/packs/rop1/application/vm.js',
        loader: 'scripts/extract_assets.py',
        sprites: 'scripts/inspect_sprites.py',
      },
      functionOpcodeMax: m.FUNCTION_OPCODE_MAX,
      conditionCodeMax: m.CONDITION_CODE_MAX,
      functionWidths: Object.fromEntries(m.FUNCTION_WIDTHS instanceof Map ? m.FUNCTION_WIDTHS : Object.entries(m.FUNCTION_WIDTHS)),
      conditionWidths: Object.fromEntries(m.CONDITION_WIDTHS instanceof Map ? m.CONDITION_WIDTHS : Object.entries(m.CONDITION_WIDTHS)),
      geometry: m.ROP1_GEOMETRY ?? null,
      containerFormats: ['VFS (assets/data.vfs.mp3)', 'SCR', 'MF', 'SPR', 'PNG/RGB565-indexed', 'OGG'],
    };
  }
  if (packId === 2) {
    const m = await imp('src/packs/rop2/domain/opcode.js');
    return {
      format: KB_FORMAT,
      pack: 2,
      vmFamily: 'event-mgr',
      sourceModules: {
        opcodes: 'src/packs/rop2/domain/opcode.js',
        conditions: 'src/packs/rop2/domain/cond.js',
        vm: 'src/packs/rop2/application/vm.js',
        extractor: 'scripts/build_rop2_assets.py',
      },
      functionOpcodeMax: m.FUNCTION_OPCODE_MAX_ROP2,
      conditionCodeMax: m.CONDITION_CODE_MAX_ROP2,
      functionWidths: m.FUNCTION_WIDTHS_ROP2,
      conditionWidths: m.CONDITION_WIDTHS_ROP2,
      conditionNames: m.CONDITION_NAMES_ROP2,
      functionSemantics: m.FUNCTION_SEMANTICS_ROP2 ?? null,
      geometry: m.ROP2_GEOMETRY ?? null,
      containerFormats: ['VFS (assets/data.vfs.mp3)', 'SCR (8-byte hdr)', 'MF', 'SPR', 'PNG/RGB565-indexed', 'OGG'],
    };
  }
  if (packId === 3) {
    const m = await imp('src/packs/rop3/domain/opcode.js');
    return {
      format: KB_FORMAT,
      pack: 3,
      vmFamily: 'event-mgr',
      sourceModules: {
        opcodes: 'src/packs/rop3/domain/opcode.js',
        conditions: 'src/packs/rop3/domain/cond.js',
        vm: 'src/packs/rop3/application/vm.js',
        extractor: 'scripts/build_rop3_assets.py',
      },
      functionOpcodeMax: m.FUNCTION_OPCODE_MAX_ROP3,
      conditionCodeMax: m.CONDITION_CODE_MAX_ROP3,
      functionWidths: m.FUNCTION_WIDTHS_ROP3,
      conditionWidths: m.CONDITION_WIDTHS_ROP3,
      conditionNames: m.CONDITION_NAMES_ROP3,
      deadFunctionOps: [...(m.DEAD_FUNCTION_OPS_ROP3 ?? [])],
      geometry: m.ROP3_GEOMETRY ?? null,
      containerFormats: ['VFS (assets/data.vfs.mp3)', 'SCR (7-byte hdr)', 'MF', 'SPR', 'PNG/RGB565-indexed', 'OGG'],
    };
  }
  if (packId === 4) {
    const m = await imp('src/packs/rop4/domain/opcode.js');
    return {
      format: KB_FORMAT,
      pack: 4,
      vmFamily: 'event-mgr',
      sourceModules: {
        opcodes: 'src/packs/rop4/domain/opcode.js',
        conditions: 'src/packs/rop4/domain/cond.js',
        vm: 'src/packs/rop4/application/vm.js',
        imageCodec: 'src/packs/rop4/presentation/render/image-codec.js',
        spriteDef: 'src/packs/rop4/presentation/render/sprite-def.js',
      },
      functionOpcodeMax: m.FUNCTION_OPCODE_MAX_ROP4,
      conditionCodeMax: m.CONDITION_CODE_MAX_ROP4,
      functionWidths: m.FUNCTION_WIDTHS_ROP4,
      conditionWidths: m.CONDITION_WIDTHS_ROP4,
      conditionNames: m.CONDITION_NAMES_ROP4,
      functionSemantics: m.FUNCTION_SEMANTICS_ROP4 ?? null,
      geometry: m.ROP4_GEOMETRY ?? null,
      containerFormats: ['VFS (assets/data.vfs.mp3, df0_0..df2200_0)', 'Merged scene bank', 'GBM RGB565', 'MXFont', 'OGG'],
    };
  }
  if (packId === 5) {
    const m = await imp('src/packs/rop5/core/opcodes.js');
    const ops = {};
    for (const [id, row] of Object.entries(m.ROP5_OPCODES)) {
      ops[id] = { n: row.n, via: row.via, cs: row.cs, fwd: row.fwd, argc: row.argc, calls: row.calls ?? [] };
    }
    return {
      format: KB_FORMAT,
      pack: 5,
      vmFamily: 'cflScript',
      sourceModules: {
        opcodes: 'src/packs/rop5/core/opcodes.js',
        script: 'src/packs/rop5/core/script.js',
        tables: 'src/packs/rop5/core/tables.js',
        vm: 'src/packs/rop5/core/vm.js',
        ftt: 'src/platform/primitives/ftt-container.js',
      },
      maxOpcode: m.ROP5_MAX_OP,
      opcodeCount: Object.keys(ops).length,
      opcodes: ops,
      containerFormats: ['city1.offline.pack (ZIP)', 'FTT container (.png)', 'LZMA-alone', 'cflScript (script000.png)', 'XLSX (xlsx.png)', 'SLM', 'MP3', 'TTF'],
    };
  }
  const m = await imp('src/packs/rop6/core/opcodes.js');
  const ops = {};
  for (const [id, row] of Object.entries(m.ROP6_OPCODES)) {
    ops[id] = {
      n: row.n,
      via: row.via,
      cs: row.cs ?? null,
      park: Boolean(row.park),
      cnt: row.cnt ?? 0,
      calls: row.calls ?? [],
    };
  }
  return {
    format: KB_FORMAT,
    pack: 6,
    vmFamily: 'cflScript',
    sourceModules: {
      opcodes: 'src/packs/rop6/core/opcodes.js',
      script: 'src/packs/rop6/core/script.js',
      tables: 'src/packs/rop6/core/tables.js',
      vm: 'src/packs/rop6/core/vm.js',
      offlineServer: 'src/packs/rop6/core/offline-server.js',
      ftt: 'src/platform/primitives/ftt-container.js',
    },
    maxOpcode: m.ROP6_MAX_OP,
    opcodeCount: Object.keys(ops).length,
    corpus: m.ROP6_CORPUS ?? null,
    opcodes: ops,
    containerFormats: ['city2.offline.pack (ZIP)', 'FTT container (.png)', 'LZMA-alone', 'cflScript (script000.png)', 'XLSX (xlsx.png)', 'SLM', 'MP3', 'TTF/OTF'],
  };
}

/** Build compact `assets-index.json` from tracked `reference/assets/ropN/manifest.json`. */
function buildAssetsIndex(packId, root) {
  const pack = getPack(packId);
  const refPath = path.join(root, pack.referenceDir, 'manifest.json');
  const ref = JSON.parse(readFileSync(refPath, 'utf8'));
  const runtimeFiles = ref.runtime?.files ?? {};
  let runtimeBytes = 0;
  const runtimeByDir = {};
  for (const [rel, meta] of Object.entries(runtimeFiles)) {
    runtimeBytes += meta.bytes;
    const top = rel.includes('/') ? rel.slice(0, rel.indexOf('/')) : '(root)';
    runtimeByDir[top] = (runtimeByDir[top] ?? 0) + 1;
  }

  // Compact tuple format: [index, name, bytes, sha256[0:12], locationTag, relSubpath]
  // locationTag: "r" = reference/assets/ropN/..., "p" = public/assetsN/...
  const refPrefix = `${pack.referenceDir}/`;
  const pubPrefix = `${pack.publicDir}/`;
  let ownRefFiles = 0;
  let publicPointers = 0;
  const records = ref.entries.map((e) => {
    let loc = 'o';
    let sub = e.path;
    if (e.path.startsWith(refPrefix)) {
      loc = 'r';
      sub = e.path.slice(refPrefix.length);
      ownRefFiles += 1;
    } else if (e.path.startsWith(pubPrefix)) {
      loc = 'p';
      sub = e.path.slice(pubPrefix.length);
      publicPointers += 1;
    }
    return [e.index, e.name ?? '', e.bytes, e.sha256.slice(0, 12), loc, sub];
  });

  return {
    format: KB_FORMAT,
    pack: packId,
    referenceRoot: pack.referenceDir,
    runtimeRoot: pack.publicDir,
    sourceApk: ref.source.apk,
    sourceContainer: ref.source.container,
    counts: {
      originalEntries: ref.entries.length,
      ownReferenceFiles: ownRefFiles,
      publicPointers,
      runtimeFiles: Object.keys(runtimeFiles).length,
      runtimeBytes,
      runtimeByDir,
    },
    sizePin: pack.sizePin,
    recordFields: ['index', 'name', 'bytes', 'sha12', 'loc', 'subpath'],
    locLegend: { r: pack.referenceDir, p: pack.publicDir },
    records,
  };
}

/** Finalize `kbFiles` self-consistency SHA-256 table inside `manifest.json`. */
function finalizePackManifest(packId, root) {
  const dir = kbPackDir(packId, root);
  const manifestPath = path.join(dir, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const siblingNames = [
    'symbols.json',
    'dwarf.json',
    'dex-bridge.json',
    'strings.json',
    'xrefs-summary.json',
    'opcodes-and-formats.json',
    'assets-index.json',
  ];
  const kbFiles = {};
  for (const name of siblingNames) {
    const full = path.join(dir, name);
    if (!existsSync(full)) throw new Error(`Missing KB artifact: ${full}`);
    const raw = readFileSync(full);
    kbFiles[name] = { bytes: raw.length, sha256: sha256Buf(raw) };
  }
  manifest.kbFiles = kbFiles;
  return writeMinifiedJson(manifestPath, manifest);
}

export async function runBuild({
  root = REPO_ROOT,
  apkDir = root,
  packs = [1, 2, 3, 4, 5, 6],
  force = false,
  quiet = false,
} = {}) {
  const t0 = Date.now();
  const py = selectAuditPython({ root, requireCapstone: false });
  if (!py) {
    throw new Error('No Python interpreter with pyelftools found (expected .venv-audit or ROOMOFPREY_PYTHON)');
  }

  const pyArgs = [
    ...py.prefix,
    EXTRACT_PY,
    '--root', root,
    '--apk-dir', apkDir,
    '--pack', packs.join(','),
    ...(force ? ['--force'] : []),
  ];
  const res = spawnSync(py.exe, pyArgs, {
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (res.status !== 0) {
    throw new Error(`extract_kb.py failed (exit ${res.status}):\n${res.stderr || res.stdout}`);
  }
  const pySummary = JSON.parse(res.stdout.trim());

  const packReports = [];
  for (const packId of packs) {
    const dir = kbPackDir(packId, root);
    const opDoc = await buildOpcodesAndFormats(packId, root);
    writeMinifiedJson(path.join(dir, 'opcodes-and-formats.json'), opDoc);
    const assetsDoc = buildAssetsIndex(packId, root);
    writeMinifiedJson(path.join(dir, 'assets-index.json'), assetsDoc);
    finalizePackManifest(packId, root);

    const sz = measureDir(dir);
    const pyRow = pySummary.packs.find((r) => r.pack === packId) ?? {};
    packReports.push({ pack: packId, ...pyRow, kbFiles: sz.files, kbBytes: sz.bytes });
  }

  const total = measureDir(path.join(root, 'reference', 'kb'));
  const elapsedMs = Date.now() - t0;
  if (total.bytes > KB_BUDGET_BYTES) {
    throw new Error(
      `reference/kb/ total size ${(total.bytes / 1048576).toFixed(2)} MiB exceeds 30 MiB budget (${KB_BUDGET_BYTES} B)`,
    );
  }

  if (!quiet) {
    for (const r of packReports) {
      const mib = (r.kbBytes / 1048576).toFixed(2);
      console.log(
        `pack ${r.pack}: ${r.skipped ? 'up-to-date' : 'built'} | ${r.kbFiles} files / ${mib} MiB | apk=${String(r.apkSha256 || '').slice(0, 12)}`,
      );
    }
    console.log(
      `kb:build OK — reference/kb/: ${total.files} files / ${(total.bytes / 1048576).toFixed(2)} MiB (budget 30.00 MiB) in ${elapsedMs} ms`,
    );
  }
  return { ok: true, elapsedMs, total, packs: packReports };
}

function parseCliArgs(argv) {
  const opts = { packs: [1, 2, 3, 4, 5, 6], apkDir: REPO_ROOT, force: false, quiet: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--pack') { opts.packs = parsePackList(argv[++i]); }
    else if (a === '--apk-dir') { opts.apkDir = path.resolve(argv[++i]); }
    else if (a === '--force') { opts.force = true; }
    else if (a === '--quiet') { opts.quiet = true; }
    else { throw new Error(`Unknown option: ${a}`); }
  }
  return opts;
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  try {
    await runBuild(parseCliArgs(process.argv.slice(2)));
  } catch (err) {
    console.error(`kb:build FAIL: ${err.message}`);
    process.exit(1);
  }
}
