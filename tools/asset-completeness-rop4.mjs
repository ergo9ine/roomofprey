#!/usr/bin/env node
/** Pack 4 (검은방 4 / Room of Prey 4) standalone asset COMPLETENESS checker.
 *
 * Canonical Phase 4 asset completeness entrypoint mirroring
 * `tools/asset-completeness-rop123.mjs`, `tools/asset-completeness-rop5.mjs`,
 * and `tools/asset-completeness-rop6.mjs`.
 *
 * Combines the 10-check Pack 4 KB/asset verifier (`tools/apk-kb/pack4-completeness.mjs`)
 * with standalone Phase 4 structural checks using `tools/lib/asset-check-common.mjs`:
 *
 *   1–10. pack4.*                       all 10 canonical checks (tree, vfs-reconstruct,
 *                                       images, sprites, tables-and-text, audio,
 *                                       structured-lanes, coverage, code, pins-and-delivery)
 *   11.   rop4.manifest-vs-reference    2,056 tracked files (45,690,331 B) in public/assets4/
 *                                       against public/assets4/manifest.json & 2,206 VFS records
 *                                       (2,201 resource IDs 0..2200) in reference/assets/rop4/
 *   12.   rop4.source-literals-case     every literal `assets4/` path across src/packs/rop4/**
 *                                       and public/styles.css resolves on disk with exact case
 *   13.   rop4.sprite-staging-contract  verifies Pack 4's 3-lane sprite staging contract
 *                                       (defs/ + rest/defs/ + ui/sprites.json; NO top-level
 *                                       public/assets4/sprites.json so -text-sealed manifest.json
 *                                       and tests/rop6-build.test.js staticTotal pin 1,665,232,437
 *                                       remain intact)
 *   14.   rop4.bucket-b-live-coverage   all 109 Bucket B live frame/event assets exist on disk
 *                                       (23 ui-auto-framed + 3 direct-load preloaded by
 *                                       createFrontEnd with 0 missing; 83 df531..df613 wired via
 *                                       eventpresenter op63/64/69/70 & CollectDetail)
 *   15.   rop4.bucket-au-cut-content    all 248 Bucket A + 13 Bucket U (7 CGs + 6 banners)
 *                                       cut-content records remain preserved on disk & in
 *                                       reference/assets/rop4/ (NEVER flagged as errors)
 *
 * Usage:
 *   node tools/asset-completeness-rop4.mjs [--no-hash] [--build] [--json out.json] [--quiet]
 *
 * Exit 0 = every check passed, 1 = at least one `fail` finding.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  Report,
  SHA256_RE,
  safeRel,
  walkTreeAsync,
} from './lib/asset-check-common.mjs';
import {
  runPack4Completeness,
  PACK4_PINS,
} from './apk-kb/pack4-completeness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ROOT = path.resolve(HERE, '..');
export { PACK4_PINS };

/**
 * Exact Pack 4 sprite staging contract:
 * Pack 4 intentionally stages per-record sprite defs across three lanes rather
 * than generating a duplicate top-level `public/assets4/sprites.json` (which
 * would mutate `-text`-sealed `public/assets4/manifest.json` and break the
 * `tests/rop6-build.test.js` `staticTotal` pin `1,665,232,437`).
 */
export const ROP4_SPRITE_STAGING_CONTRACT = Object.freeze({
  topLevelSpritesJson: false,
  lanes: Object.freeze([
    'defs/df<id>_0.json (indexed by defs/manifest.json)',
    'rest/defs/df<id>_0.json (indexed by rest/manifest.json)',
    'ui/sprites.json (bundled UI sprite defs)',
  ]),
  staticTotalPin: 1665232437,
});

/** Independent Bucket A / B / U census pins matching docs/CUT_CONTENT_CATALOG.md. */
export const ROP4_BUCKET_PINS = Object.freeze({
  total: 370,
  bucketB: 109,
  bucketB_uiAutoFramed: 23,
  bucketB_directLoad: 3,
  bucketB_closeCutIn: 83,
  bucketA: 248,
  bucketC: 0,
  bucketU: 13,
  bucketU_cgs: 7,
  bucketU_banners: 6,
});

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

function collectJsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectJsFiles(full, out);
    else if (entry.isFile() && /\.(?:js|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
}

function extractLiteralAssets4Paths(source) {
  const clean = stripComments(source);
  const found = new Set();
  const quoted = /(['"`])(\/?assets4\/[A-Za-z0-9_./-]+\.(?:json|ogg|png|webp|jpg))\1/g;
  let match;
  while ((match = quoted.exec(clean)) !== null) {
    found.add(match[2].replace(/^\/?assets4\//, ''));
  }
  return [...found];
}

function resolveContainerOnDisk(diskFiles, assetName) {
  for (const dir of ['rest/images', 'ui/images', 'images']) {
    const rel = `${dir}/${assetName}.json`;
    if (diskFiles.has(rel)) return rel;
  }
  return null;
}

async function checkCore10(rep, opts) {
  const core = await runPack4Completeness(opts);
  for (const item of core.checks) {
    await rep.check(item.id, item.title, (t) => {
      for (const err of item.failures) t.fail(err);
      for (const note of item.notes) t.info(note);
      return item.evidence;
    });
  }
  return core;
}

async function checkManifestVsReference(rep, root, diskFiles) {
  await rep.check(
    'rop4.manifest-vs-reference',
    'public/assets4/ (2,056 files) & manifest.json align with reference/assets/rop4/manifest.json (2,206 VFS records)',
    (t) => {
      const a4Dir = path.join(root, 'public', 'assets4');
      const pubManifest = readJson(path.join(a4Dir, 'manifest.json'));
      const refManifest = readJson(path.join(root, 'reference', 'assets', 'rop4', 'manifest.json'));
      const runtimeEntries = Object.entries(refManifest.runtime?.files ?? {});
      t.equal(runtimeEntries.length, PACK4_PINS.wholeTreeFiles, 'reference runtime.files count');
      t.equal(diskFiles.size, PACK4_PINS.wholeTreeFiles, 'disk file count under public/assets4/');

      let totalBytes = 0;
      for (const [rel, pin] of runtimeEntries) {
        if (!safeRel(rel)) t.fail(`unsafe manifest path: ${rel}`);
        if (!SHA256_RE.test(pin?.sha256 ?? '')) t.fail(`${rel}: malformed sha256 pin`);
        const onDiskBytes = diskFiles.get(rel);
        if (onDiskBytes === undefined) t.fail(`manifest entry missing on disk (exact case): ${rel}`);
        else if (onDiskBytes !== pin.bytes) t.fail(`${rel}: size ${onDiskBytes} != manifest ${pin.bytes}`);
        totalBytes += pin?.bytes ?? 0;
      }
      t.equal(totalBytes, PACK4_PINS.wholeTreeBytes, 'total public/assets4/ bytes');

      const pubRecords = Array.isArray(pubManifest.records) ? pubManifest.records : [];
      const vfsEntries = Array.isArray(refManifest.entries) ? refManifest.entries : [];
      t.equal(pubRecords.length, PACK4_PINS.vfsRecords, 'public/assets4/manifest.json VFS record count');
      t.equal(vfsEntries.length, PACK4_PINS.vfsRecords, 'reference/assets/rop4 VFS record count');
      const ids = new Set();
      for (let i = 0; i < Math.min(pubRecords.length, vfsEntries.length); i += 1) {
        const pub = pubRecords[i];
        const ref = vfsEntries[i];
        if ((pub.name ?? null) !== (ref.name ?? null) || pub.size !== ref.bytes || pub.sha256 !== ref.sha256) {
          t.fail(`VFS record ${i} mismatch between public and reference manifests (${pub.name} vs ${ref.name})`);
          break;
        }
        const m = /^df(\d+)_0$/.exec(ref?.name ?? '');
        if (m) ids.add(Number(m[1]));
      }
      t.equal(ids.size, PACK4_PINS.resourceIds, 'distinct native resource IDs (0..2200)');
      t.count('trackedFiles', diskFiles.size);
      t.count('totalBytes', totalBytes);
      t.count('vfsRecords', vfsEntries.length);
      t.count('resourceIds', ids.size);
      return {
        trackedFiles: diskFiles.size,
        totalBytes,
        vfsRecords: vfsEntries.length,
        resourceIds: ids.size,
      };
    },
  );
}

async function checkSourceLiteralsExactCase(rep, root, diskFiles) {
  await rep.check(
    'rop4.source-literals-case',
    'every literal assets4/ path across src/packs/rop4/** and public/styles.css resolves on disk with exact case',
    (t) => {
      const files = collectJsFiles(path.join(root, 'src', 'packs', 'rop4'));
      const css = path.join(root, 'public', 'styles.css');
      if (fs.existsSync(css)) files.push(css);
      const refs = new Map();
      for (const full of files) {
        const relSrc = path.relative(root, full).replace(/\\/g, '/');
        const src = fs.readFileSync(full, 'utf8');
        for (const assetRel of extractLiteralAssets4Paths(src)) {
          const list = refs.get(assetRel) ?? [];
          list.push(relSrc);
          refs.set(assetRel, list);
        }
      }
      let missing = 0;
      for (const [assetRel, owners] of refs) {
        if (!diskFiles.has(assetRel)) {
          missing += 1;
          t.fail(`exact-case asset missing: assets4/${assetRel} (referenced by ${owners[0]})`);
        }
      }
      return { scannedFiles: files.length, literalPaths: refs.size, missing };
    },
  );
}

async function checkSpriteStagingContract(rep, root, diskFiles) {
  await rep.check(
    'rop4.sprite-staging-contract',
    'Pack 4 3-lane sprite staging contract (defs/ + rest/defs/ + ui/sprites.json; no top-level sprites.json)',
    (t) => {
      const a4Dir = path.join(root, 'public', 'assets4');
      t.expect(!diskFiles.has('sprites.json'), 'top-level public/assets4/sprites.json must stay absent (protects -text manifest & staticTotal pin)');
      t.expect(diskFiles.has('defs/manifest.json'), 'defs/manifest.json present');
      t.expect(diskFiles.has('rest/manifest.json'), 'rest/manifest.json present');
      t.expect(diskFiles.has('ui/sprites.json'), 'ui/sprites.json present');

      const defsManifest = readJson(path.join(a4Dir, 'defs', 'manifest.json'));
      const restManifest = readJson(path.join(a4Dir, 'rest', 'manifest.json'));
      const uiSprites = readJson(path.join(a4Dir, 'ui', 'sprites.json'));

      const defsDisk = [...diskFiles.keys()].filter((k) => /^defs\/df\d+_0\.json$/.test(k));
      const restDefsDisk = [...diskFiles.keys()].filter((k) => /^rest\/defs\/df\d+_0\.json$/.test(k));
      const uiDefIds = Object.keys(uiSprites.defs ?? {});

      t.expect(defsDisk.length > 0, 'defs/ contains staged per-record defs');
      t.expect(restDefsDisk.length > 0, 'rest/defs/ contains staged per-record defs');
      t.expect(uiDefIds.length > 0, 'ui/sprites.json contains bundled UI defs');

      const listedDefs = Array.isArray(defsManifest.defs) ? defsManifest.defs : Object.keys(defsManifest.defs ?? {});
      const listedRestDefs = Array.isArray(restManifest.defs) ? restManifest.defs : [];
      for (const entry of listedRestDefs) {
        const name = typeof entry === 'string' ? entry : entry.name;
        if (!diskFiles.has(`rest/defs/${name}.json`)) {
          t.fail(`rest/manifest.json def missing on disk: rest/defs/${name}.json`);
        }
      }
      t.info('Sprite staging contract: defs/ + rest/defs/ + ui/sprites.json (no top-level sprites.json; staticTotal pin 1,665,232,437 preserved)');
      return {
        topLevelSpritesJson: false,
        defsLaneFiles: defsDisk.length,
        defsManifestEntries: listedDefs.length,
        restDefsLaneFiles: restDefsDisk.length,
        uiSpritesDefs: uiDefIds.length,
      };
    },
  );
}

async function checkBucketBLiveCoverage(rep, root, diskFiles) {
  await rep.check(
    'rop4.bucket-b-live-coverage',
    'all 109 Bucket B live frame/event assets exist on disk and resolve through frontend/eventpresenter',
    async (t) => {
      const bucketsPath = path.join(root, 'tests', 'fixtures', 'rop4-unreferenced', 'buckets.json');
      const buckets = readJson(bucketsPath);
      const listB = buckets?.buckets?.B ?? [];
      t.equal(listB.length, ROP4_BUCKET_PINS.bucketB, 'Bucket B census count');

      let uiAuto = 0;
      let directLoad = 0;
      let closeCutIn = 0;
      const missingOnDisk = [];
      for (const rec of listB) {
        if (!resolveContainerOnDisk(diskFiles, rec.asset)) missingOnDisk.push(rec.asset);
        if (rec.via === 'ui-auto-framed') uiAuto += 1;
        else if (rec.via === 'direct-load') directLoad += 1;
        else if (rec.via === 'table-driven-charface') closeCutIn += 1;
      }
      t.equal(uiAuto, ROP4_BUCKET_PINS.bucketB_uiAutoFramed, 'Bucket B ui-auto-framed count');
      t.equal(directLoad, ROP4_BUCKET_PINS.bucketB_directLoad, 'Bucket B direct-load count');
      t.equal(closeCutIn, ROP4_BUCKET_PINS.bucketB_closeCutIn, 'Bucket B close/cut-in/keyword range (df531..df613)');
      for (const name of missingOnDisk) t.fail(`Bucket B asset missing on disk: ${name}`);

      // Verify live frontend preloading of all 26 UI-frame Bucket B containers (23 ui-auto + 3 direct-load)
      const feMod = await import(pathToFileURL(path.join(root, 'src', 'packs', 'rop4', 'presentation', 'ui', 'frontend.js')).href);
      const pubDir = path.join(root, 'public');
      const fetchJson = async (rel) => readJson(path.join(pubDir, rel.replace(/^\/+/, '')));
      const fe = await feMod.createFrontEnd({ fetchJson, root: 'assets4' });
      t.equal(fe.missing.length, 0, 'createFrontEnd preload missing containers');

      const uiFrameB = listB.filter((r) => r.via !== 'table-driven-charface');
      let preloadedUiB = 0;
      for (const rec of uiFrameB) {
        if (fe.host.images.has(rec.asset)) preloadedUiB += 1;
        else t.fail(`Bucket B UI-frame container not preloaded by frontend.js: ${rec.asset} (${rec.frame})`);
      }

      // Verify the 83 df531..df613 assets are wired by eventpresenter.js (op63/64 0x257+id, op69/70 0x213+id) & rest/manifest.json
      const restManifest = readJson(path.join(root, 'public', 'assets4', 'rest', 'manifest.json'));
      const restImageSet = new Set((restManifest.images ?? []).map((e) => e.name));
      let indexedCloseCutIn = 0;
      for (let id = 531; id <= 613; id += 1) {
        const name = `df${id}_0`;
        if (restImageSet.has(name)) indexedCloseCutIn += 1;
        else t.fail(`Bucket B close/cut-in container missing from rest/manifest.json: ${name}`);
      }
      const evSrc = fs.readFileSync(path.join(root, 'src', 'packs', 'rop4', 'presentation', 'ui', 'event-presenter.js'), 'utf8');
      t.expect(evSrc.includes('0x257 +'), 'eventpresenter.js wires LoadCutInImage (0x257 + id = df599..df613)');
      t.expect(evSrc.includes('0x213 +'), 'eventpresenter.js wires LoadCloseImage (0x213 + id = df531..df598)');

      return {
        bucketBTotal: listB.length,
        onDisk: listB.length - missingOnDisk.length,
        frontendPreloadedUi: preloadedUiB,
        restManifestCloseCutIn: indexedCloseCutIn,
      };
    },
  );
}

async function checkBucketAUCutContentPreserved(rep, root, diskFiles) {
  await rep.check(
    'rop4.bucket-au-cut-content',
    'Bucket A (248) and Bucket U (13) cut-content assets remain preserved on disk and in reference/ (never flagged as errors)',
    (t) => {
      const bucketsPath = path.join(root, 'tests', 'fixtures', 'rop4-unreferenced', 'buckets.json');
      const buckets = readJson(bucketsPath);
      const listA = buckets?.buckets?.A ?? [];
      const listU = buckets?.buckets?.U ?? [];
      t.equal(listA.length, ROP4_BUCKET_PINS.bucketA, 'Bucket A cut-content count');
      t.equal(listU.length, ROP4_BUCKET_PINS.bucketU, 'Bucket U cut-content count');

      const refManifest = readJson(path.join(root, 'reference', 'assets', 'rop4', 'manifest.json'));
      const refEntries = Array.isArray(refManifest.entries) ? refManifest.entries : [];
      const refNames = new Set(refEntries.map((r) => r.name));

      let preservedA = 0;
      for (const rec of listA) {
        const onDisk = resolveContainerOnDisk(diskFiles, rec.asset);
        const inRef = refNames.has(rec.asset);
        if (!onDisk) t.fail(`Bucket A cut-content deleted/missing from public/assets4/: ${rec.asset}`);
        if (!inRef) t.fail(`Bucket A cut-content missing from reference/assets/rop4/: ${rec.asset}`);
        if (onDisk && inRef) preservedA += 1;
      }

      let preservedU = 0;
      for (const rec of listU) {
        const onDisk = resolveContainerOnDisk(diskFiles, rec.asset);
        const inRef = refNames.has(rec.asset);
        if (!onDisk) t.fail(`Bucket U cut-content deleted/missing from public/assets4/: ${rec.asset}`);
        if (!inRef) t.fail(`Bucket U cut-content missing from reference/assets/rop4/: ${rec.asset}`);
        if (onDisk && inRef) preservedU += 1;
      }

      t.info(`Cut-content preserved without error: Bucket A ${preservedA}/${listA.length}, Bucket U ${preservedU}/${listU.length}`);
      t.count('bucketAPreserved', preservedA);
      t.count('bucketUPreserved', preservedU);
      return {
        bucketAPreserved: preservedA,
        bucketUPreserved: preservedU,
        totalCutContentPreserved: preservedA + preservedU,
      };
    },
  );
}

/**
 * Run the complete Pack 4 standalone asset completeness suite.
 *
 * @param {{ root?: string, hash?: boolean, build?: boolean }} [options]
 */
export async function runRoP4AssetCompleteness({
  root = DEFAULT_ROOT,
  hash = true,
  build = false,
} = {}) {
  const t0 = Date.now();
  const rep = new Report();
  const a4Dir = path.join(root, 'public', 'assets4');
  const { files: diskFiles } = await walkTreeAsync(a4Dir);

  await checkCore10(rep, { root, hash, build });
  await checkManifestVsReference(rep, root, diskFiles);
  await checkSourceLiteralsExactCase(rep, root, diskFiles);
  await checkSpriteStagingContract(rep, root, diskFiles);
  await checkBucketBLiveCoverage(rep, root, diskFiles);
  await checkBucketAUCutContentPreserved(rep, root, diskFiles);

  const checks = rep.checks.map((c) => ({
    id: c.id,
    title: c.title,
    ok: c.ok,
    status: c.ok ? 'pass' : 'fail',
    ms: c.ms,
    evidence: c.evidence,
    failures: c.findings.filter((f) => f.severity === 'fail').map((f) => f.msg),
    notes: c.findings.filter((f) => f.severity !== 'fail').map((f) => f.msg),
  }));
  return {
    tool: 'asset-completeness-rop4',
    pack: 4,
    ok: rep.ok,
    ms: Date.now() - t0,
    checks,
    counts: rep.counts,
    failures: checks.flatMap((c) => c.failures.map((f) => `${c.id}: ${f}`)),
    spriteStagingContract: ROP4_SPRITE_STAGING_CONTRACT,
    bucketPins: ROP4_BUCKET_PINS,
  };
}

function parseCliArgs(argv) {
  const opts = { hash: true, build: false, quiet: false, jsonOut: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--no-hash') opts.hash = false;
    else if (arg === '--build') opts.build = true;
    else if (arg === '--quiet') opts.quiet = true;
    else if (arg === '--json' && i + 1 < argv.length) {
      opts.jsonOut = argv[i + 1];
      i += 1;
    }
  }
  return opts;
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  const opts = parseCliArgs(process.argv.slice(2));
  const result = await runRoP4AssetCompleteness({
    root: DEFAULT_ROOT,
    hash: opts.hash,
    build: opts.build,
  });
  if (opts.jsonOut) {
    fs.writeFileSync(path.resolve(opts.jsonOut), `${JSON.stringify(result, null, 2)}\n`, 'utf8');
  }
  if (!opts.quiet) {
    for (const c of result.checks) {
      const label = c.status === 'pass' ? 'PASS' : 'FAIL';
      console.log(`${label}  ${c.id}  (${c.ms} ms)  ${c.title}`);
      for (const f of c.failures) console.log(`      FAIL: ${f}`);
    }
    const passed = result.checks.filter((c) => c.status === 'pass').length;
    console.log(`pack 4 standalone asset completeness: ${result.ok ? 'OK' : 'FAILED'} (${passed}/${result.checks.length} checks, ${result.ms} ms)`);
  }
  process.exit(result.ok ? 0 : 1);
}
