#!/usr/bin/env node
/** Unified 6-APK Knowledge Base & Asset Completeness Verifier (`npm run kb:verify`).
 *
 * Single 1-command verification gate covering all 6 packs:
 *   1. Tracked `reference/kb/rop{1..6}/` schema, self-hash pins & <= 30 MiB budget
 *   2. Exact SHA-256 bindings between APKs (streamed, never loaded into RAM),
 *      `reference/kb/rop{1..6}/`, `reference/assets/rop{1..6}/`, and `.cache/apk-kb/`
 *   3. Deep asset completeness across Packs 1–6 (including the canonical Pack 4
 *      completeness verifier `pack4-completeness.mjs`)
 *
 * Usage:
 *   node tools/apk-kb/verify.mjs [--pack 1..6|all] [--apk-dir <dir>] [--with-apks]
 *                                [--no-hash] [--deep] [--build] [--json <file>] [--quiet]
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  KB_BUDGET_BYTES,
  KB_FORMAT,
  REPO_ROOT,
  getPack,
  kbPackDir,
  measureDir,
  parsePackList,
} from './packs.mjs';
import { runPack4Completeness } from './pack4-completeness.mjs';
import { runAll as runPack123Completeness } from '../asset-completeness-rop123.mjs';
import { runRop5AssetCompleteness } from '../asset-completeness-rop5.mjs';
import { runChecks as runPack6Completeness } from '../asset-completeness-rop6.mjs';

const SHA_RE = /^[0-9a-f]{64}$/;
const REQUIRED_KB_FILES = Object.freeze([
  'symbols.json',
  'dwarf.json',
  'dex-bridge.json',
  'strings.json',
  'xrefs-summary.json',
  'opcodes-and-formats.json',
  'assets-index.json',
]);

function sha256FileStream(filePath) {
  return new Promise((resolve, reject) => {
    const h = createHash('sha256');
    let bytes = 0;
    const stream = fs.createReadStream(filePath, { highWaterMark: 1 << 20 });
    stream.on('data', (chunk) => { bytes += chunk.length; h.update(chunk); });
    stream.on('error', reject);
    stream.on('end', () => resolve({ bytes, sha256: h.digest('hex') }));
  });
}

function sha256Buf(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

async function verifyPackKb(packId, { root, apkDir, withApks }) {
  const t0 = Date.now();
  const pack = getPack(packId);
  const dir = kbPackDir(packId, root);
  const failures = [];
  const notes = [];
  const fail = (msg) => failures.push(msg);

  const manifestPath = path.join(dir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    return { pack: packId, ok: false, ms: Date.now() - t0, failures: [`missing ${manifestPath}`], notes };
  }

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    return { pack: packId, ok: false, ms: Date.now() - t0, failures: [`invalid manifest.json: ${err.message}`], notes };
  }

  if (manifest.format !== KB_FORMAT) fail(`manifest.format ${manifest.format} != ${KB_FORMAT}`);
  if (manifest.pack !== packId) fail(`manifest.pack ${manifest.pack} != ${packId}`);
  if (manifest.slug !== pack.slug) fail(`manifest.slug ${manifest.slug} != ${pack.slug}`);

  // 1. Validate all 7 sibling KB files + SHA-256 self-pins
  const parsedSiblings = {};
  for (const name of REQUIRED_KB_FILES) {
    const pin = manifest.kbFiles?.[name];
    if (!pin || !Number.isInteger(pin.bytes) || !SHA_RE.test(pin.sha256 ?? '')) {
      fail(`kbFiles[${name}]: missing or malformed pin`);
      continue;
    }
    const full = path.join(dir, name);
    if (!fs.existsSync(full)) {
      fail(`missing KB file ${name}`);
      continue;
    }
    const raw = fs.readFileSync(full);
    if (raw.length !== pin.bytes) fail(`${name}: size ${raw.length} != pinned ${pin.bytes}`);
    if (sha256Buf(raw) !== pin.sha256) fail(`${name}: sha256 mismatch against manifest.kbFiles`);
    try {
      parsedSiblings[name] = JSON.parse(raw.toString('utf8'));
    } catch (err) {
      fail(`${name}: invalid JSON (${err.message})`);
    }
  }

  // 2. Cross-check against reference/assets/ropN/manifest.json
  const refPath = path.join(root, pack.referenceDir, 'manifest.json');
  if (!fs.existsSync(refPath)) {
    fail(`missing reference manifest ${refPath}`);
  } else {
    const ref = JSON.parse(fs.readFileSync(refPath, 'utf8'));
    if (manifest.apk?.name !== ref.source?.apk?.name
      || manifest.apk?.bytes !== ref.source?.apk?.bytes
      || manifest.apk?.sha256 !== ref.source?.apk?.sha256) {
      fail(`apk binding mismatch vs ${pack.referenceDir}/manifest.json`);
    }
    if (manifest.container?.entry !== ref.source?.container?.entry
      || manifest.container?.bytes !== ref.source?.container?.bytes
      || manifest.container?.sha256 !== ref.source?.container?.sha256) {
      fail(`container binding mismatch vs ${pack.referenceDir}/manifest.json`);
    }
  }

  // 3. Domain invariants across symbols, DWARF, DEX/JNI, xrefs, assets
  const symDoc = parsedSiblings['symbols.json'];
  const dwarfDoc = parsedSiblings['dwarf.json'];
  const dexDoc = parsedSiblings['dex-bridge.json'];
  const xrefDoc = parsedSiblings['xrefs-summary.json'];

  if (symDoc) {
    for (const g of pack.guests) {
      const bin = symDoc.binaries?.[g.role];
      if (!bin || !Array.isArray(bin.symbols) || bin.symbols.length === 0) {
        fail(`symbols.json missing non-empty ${g.role}`);
      }
      if (packId <= 4 && (bin?.symtabCount ?? 0) === 0) {
        fail(`symbols.json[${g.role}] expected non-zero .symtab for Pack ${packId}`);
      }
      if (g.referenceAssetPath) {
        const refBinAbs = path.join(root, g.referenceAssetPath);
        if (!fs.existsSync(refBinAbs)) {
          fail(`missing reference guest binary ${g.referenceAssetPath}`);
        } else {
          const got = await sha256FileStream(refBinAbs);
          if (got.sha256 !== bin?.sha256) {
            fail(`${g.role} sha256 mismatch vs ${g.referenceAssetPath}`);
          }
        }
      }
    }
    const bridge = symDoc.binaries?.bridge;
    if (!bridge || bridge.arch !== 'aarch64' || (bridge.dynsymCount ?? 0) < 5000 || (bridge.jniExports?.length ?? 0) < 12) {
      fail(`symbols.json[bridge] invalid AArch64 bridge table`);
    }
  }

  if (dwarfDoc) {
    if (pack.hasDwarf) {
      if (dwarfDoc.stripped !== false) fail(`dwarf.json expected stripped=false for Pack ${packId}`);
      if ((dwarfDoc.functions?.length ?? 0) === 0) fail(`dwarf.json has 0 functions for Pack ${packId}`);
      if ((dwarfDoc.structs?.length ?? 0) === 0) fail(`dwarf.json has 0 structs for Pack ${packId}`);
    } else if (dwarfDoc.stripped !== true) {
      fail(`dwarf.json expected stripped=true for Pack ${packId}`);
    }
  }

  if (dexDoc) {
    if ((dexDoc.stats?.hostClasses ?? 0) === 0) fail(`dex-bridge.json has 0 host classes`);
    if ((dexDoc.stats?.nativeMethods ?? 0) === 0) fail(`dex-bridge.json has 0 native methods`);
    if (dexDoc.stats?.matchedJniBindings !== dexDoc.stats?.nativeMethods) {
      fail(`dex-bridge.json matched ${dexDoc.stats?.matchedJniBindings}/${dexDoc.stats?.nativeMethods} JNI bindings`);
    }
  }

  if (xrefDoc) {
    for (const g of pack.guests) {
      if ((xrefDoc.binaries?.[g.role]?.stats?.totalEdges ?? 0) === 0) {
        fail(`xrefs-summary.json[${g.role}] has 0 edges`);
      }
    }
  }

  // 4. Live APK SHA-256 verification (streamed O(1 MiB) RAM)
  const apkAbs = path.join(apkDir, pack.apkName);
  let apkLiveStatus = 'skipped';
  if (fs.existsSync(apkAbs)) {
    const got = await sha256FileStream(apkAbs);
    if (got.bytes !== manifest.apk?.bytes || got.sha256 !== manifest.apk?.sha256) {
      fail(`live APK ${pack.apkName} size/sha256 mismatch (${got.bytes} B, ${got.sha256.slice(0, 12)})`);
      apkLiveStatus = 'mismatch';
    } else {
      apkLiveStatus = 'verified';
    }
  } else if (pack.apkTracked || withApks) {
    fail(`APK not found on disk: ${apkAbs}`);
    apkLiveStatus = 'missing';
  } else {
    notes.push(`gitignored APK absent on disk (${pack.apkName}); verified via reference/assets binding`);
    apkLiveStatus = 'absent-gitignored';
  }

  // 5. Verify any locally cached binaries under .cache/apk-kb/ropN/binaries/ are never stale
  let cacheChecked = 0;
  for (const binEntry of [...(manifest.guests ?? []), manifest.bridge, manifest.dex].filter(Boolean)) {
    if (!binEntry.cachePath) continue;
    const abs = path.join(root, binEntry.cachePath);
    if (fs.existsSync(abs)) {
      const got = await sha256FileStream(abs);
      if (got.bytes !== binEntry.bytes || got.sha256 !== binEntry.sha256) {
        fail(`stale cached binary ${binEntry.cachePath} (re-run \`npm run kb:build -- --pack ${packId} --force\`)`);
      }
      cacheChecked += 1;
    }
  }

  return {
    pack: packId,
    ok: failures.length === 0,
    ms: Date.now() - t0,
    apkLiveStatus,
    cacheChecked,
    apkSha256: manifest.apk?.sha256 ?? null,
    failures,
    notes,
  };
}

export async function runVerify({
  root = REPO_ROOT,
  apkDir = root,
  packs = [1, 2, 3, 4, 5, 6],
  withApks = false,
  hash = true,
  deep = false,
  build = false,
  skipAssets = false,
  quiet = false,
} = {}) {
  const t0 = Date.now();
  const failures = [];
  const kbResults = {};
  const assetResults = {};

  // Global KB schema & budget check
  const schemaPath = path.join(root, 'reference', 'kb', 'schema-v1.json');
  if (!fs.existsSync(schemaPath)) failures.push('global: missing reference/kb/schema-v1.json');
  const kbSize = measureDir(path.join(root, 'reference', 'kb'));
  if (kbSize.bytes > KB_BUDGET_BYTES) {
    failures.push(`global: reference/kb/ size ${kbSize.bytes} B exceeds 30 MiB budget (${KB_BUDGET_BYTES} B)`);
  }

  // Per-pack KB & APK SHA-256 verification
  for (const packId of packs) {
    const r = await verifyPackKb(packId, { root, apkDir, withApks });
    kbResults[packId] = r;
    for (const f of r.failures) failures.push(`kb.rop${packId}: ${f}`);
  }

  // Per-pack asset completeness verification
  if (!skipAssets) {
    const p123 = packs.filter((p) => p <= 3);
    if (p123.length > 0) {
      const r123 = await runPack123Completeness({ root, packs: p123, build });
      for (const n of p123) {
        const packFails = r123.failures.filter((f) => f.startsWith(`pack${n}`) || !/^pack[123]/.test(f));
        assetResults[n] = { ok: packFails.length === 0, failures: packFails };
      }
      for (const f of r123.failures) failures.push(`assets.rop123: ${f}`);
    }

    if (packs.includes(4)) {
      const r4 = await runPack4Completeness({ root, hash, build });
      assetResults[4] = { ok: r4.ok, ms: r4.ms, checks: r4.checks.length, failures: r4.failures };
      for (const f of r4.failures) failures.push(`assets.rop4: ${f}`);
    }

    if (packs.includes(5)) {
      const r5 = await runRop5AssetCompleteness({ root, deep });
      const r5Fails = r5.findings.filter((f) => f.severity === 'fail').map((f) => `${f.id}: ${f.msg}`);
      assetResults[5] = { ok: r5.ok, checks: r5.checks.length, failures: r5Fails };
      for (const f of r5Fails) failures.push(`assets.rop5: ${f}`);
    }

    if (packs.includes(6)) {
      const r6 = await runPack6Completeness({ repo: root, hash, deep, build });
      assetResults[6] = { ok: r6.ok, ms: r6.ms, failures: r6.failures };
      for (const f of r6.failures) failures.push(`assets.rop6: ${f}`);
    }
  }

  const ok = failures.length === 0;
  const elapsedMs = Date.now() - t0;
  const passedPacks = packs.filter((p) => kbResults[p]?.ok && (skipAssets || assetResults[p]?.ok)).length;

  const report = {
    tool: 'apk-kb-verify',
    ok,
    elapsedMs,
    packsChecked: packs.length,
    packsPassed: passedPacks,
    kbSize,
    kbBudgetBytes: KB_BUDGET_BYTES,
    kb: kbResults,
    assets: assetResults,
    failures,
  };

  if (!quiet) {
    for (const p of packs) {
      const kb = kbResults[p];
      const as = assetResults[p];
      const kbTag = kb.ok ? 'OK' : 'FAIL';
      const asTag = skipAssets ? 'SKIP' : (as?.ok ? 'OK' : 'FAIL');
      console.log(
        `pack ${p}: KB=${kbTag} (apk:${kb.apkLiveStatus}, cache:${kb.cacheChecked}) | ASSETS=${asTag} | sha=${String(kb.apkSha256 || '').slice(0, 12)}`,
      );
      for (const n of kb.notes) console.log(`  note: ${n}`);
    }
    console.log(
      `kb:verify ${ok ? 'PASS' : 'FAIL'} — ${passedPacks}/${packs.length} packs | reference/kb/: ${(kbSize.bytes / 1048576).toFixed(2)} MiB / 30.00 MiB | ${elapsedMs} ms`,
    );
    for (const f of failures) console.error(`  FAILURE: ${f}`);
  }

  return report;
}

function parseCliArgs(argv) {
  const opts = {
    packs: [1, 2, 3, 4, 5, 6],
    apkDir: REPO_ROOT,
    withApks: false,
    hash: true,
    deep: false,
    build: false,
    skipAssets: false,
    json: null,
    quiet: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--pack') { opts.packs = parsePackList(argv[++i]); }
    else if (a === '--apk-dir') { opts.apkDir = path.resolve(argv[++i]); }
    else if (a === '--with-apks') { opts.withApks = true; }
    else if (a === '--no-hash') { opts.hash = false; }
    else if (a === '--deep') { opts.deep = true; }
    else if (a === '--build') { opts.build = true; }
    else if (a === '--kb-only') { opts.skipAssets = true; }
    else if (a === '--json') { opts.json = path.resolve(argv[++i]); }
    else if (a === '--quiet') { opts.quiet = true; }
    else { throw new Error(`Unknown option: ${a}`); }
  }
  return opts;
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    const report = await runVerify(opts);
    if (opts.json) fs.writeFileSync(opts.json, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    process.exit(report.ok ? 0 : 1);
  } catch (err) {
    console.error(`kb:verify FAIL: ${err.message}`);
    process.exit(1);
  }
}
