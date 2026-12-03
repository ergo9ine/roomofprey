// @ts-check
/** Shared pack asset staging helpers (media dir sync, manifest URL rewrite,
 *  SFNT/TrueType header verification, and child tool execution). */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

/** Structural SFNT verification (`0x00010000` TrueType glyf or `'OTTO'` CFF).
 *  Verifies table count, bounds, `OS/2`, `cmap`, and `CFF ` when flavor is CFF. */
export function verifySfntHeader(bytes, what, { allowCff = true } = {}) {
  const b = Buffer.isBuffer(bytes)
    ? bytes
    : Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (b.length < 12) {
    throw new Error(`${what}: truncated sfnt (${b.length} bytes)`);
  }
  const magic = b.readUInt32BE(0);
  const flavor = magic === 0x00010000
    ? 'glyf'
    : (allowCff && magic === 0x4f54544f ? 'CFF' : null);
  if (!flavor) {
    throw new Error(`${what}: not a supported sfnt (magic 0x${magic.toString(16).padStart(8, '0')})`);
  }
  const numTables = b.readUInt16BE(4);
  if (numTables < 1 || numTables > 64 || 12 + numTables * 16 > b.length) {
    throw new Error(`${what}: bad table count ${numTables}`);
  }
  const tags = new Set();
  for (let i = 0; i < numTables; i += 1) {
    const at = 12 + i * 16;
    const tag = b.subarray(at, at + 4).toString('ascii');
    const offset = b.readUInt32BE(at + 8);
    const length = b.readUInt32BE(at + 12);
    if (offset + length > b.length) throw new Error(`${what}: table ${tag} overruns EOF`);
    tags.add(tag);
  }
  const required = ['OS/2', 'cmap', ...(flavor === 'CFF' ? ['CFF '] : [])];
  for (const need of required) {
    if (!tags.has(need)) {
      throw new Error(`${what}: sfnt table '${need.trim()}' missing (flavor ${flavor})`);
    }
  }
  return { tables: numTables, flavor };
}

/** Rewrite RoP1 extraction `/assets/{images,audio}/` URLs to a pack-local `/assetsN/` prefix. */
export function rewriteManifestAssetPrefix(text, assetDirName) {
  return text
    .replaceAll('/assets/images/', `/${assetDirName}/images/`)
    .replaceAll('/assets/audio/', `/${assetDirName}/audio/`);
}

/** Copy pack media directories (`images/`, `audio/`) from source corpus to `destDir`. */
export function copyMediaDirs({ srcDir, destDir, dirs = ['images', 'audio'], force = false, packLabel = 'pack' }) {
  mkdirSync(destDir, { recursive: true });
  if (force) {
    for (const dir of dirs) rmSync(join(destDir, dir), { recursive: true, force: true });
  }
  for (const dir of dirs) {
    const to = join(destDir, dir);
    if (existsSync(to) && readdirSync(to).length) continue;
    const from = join(srcDir, dir);
    if (!existsSync(from)) throw new Error(`missing ${dir}/ in ${packLabel} corpus`);
    cpSync(from, to, { recursive: true });
  }
}

/** Stage declarative pack assets: optional media dirs, JSON files (with manifest prefix rewrite
 *  and optional per-file transform), and optional `content.json`. */
export function stagePackAssets({
  srcDir,
  destDir,
  jsonFiles,
  assetDirName,
  contentSrc = null,
  force = false,
  jsonOnly = false,
  packLabel = 'pack',
  stageLabel = 'stage-pack',
  onJson = null,
}) {
  mkdirSync(destDir, { recursive: true });
  if (!jsonOnly) {
    copyMediaDirs({ srcDir, destDir, force, packLabel });
  }
  for (const name of jsonFiles) {
    const from = join(srcDir, name);
    if (!existsSync(from)) throw new Error(`missing ${name} in ${packLabel} corpus`);
    if (onJson && onJson(name, from, join(destDir, name)) === true) continue;
    let text = readFileSync(from, 'utf8');
    if (name === 'manifest.json' && assetDirName) {
      text = rewriteManifestAssetPrefix(text, assetDirName);
    }
    writeFileSync(join(destDir, name), text, 'utf8');
  }
  if (contentSrc) {
    if (existsSync(contentSrc)) {
      writeFileSync(join(destDir, 'content.json'), readFileSync(contentSrc, 'utf8'), 'utf8');
      console.log(`${stageLabel}: content.json staged`);
    } else {
      console.warn(`${stageLabel}: content.json source missing at ${contentSrc} (skipped)`);
    }
  }
}

/**
 * Run a helper Node script synchronously and throw on non-zero exit status.
 * @param {readonly string[]} args
 * @param {{ cwd?: string, errorMessage?: string }} [options]
 */
export function runNodeHelper(args, { cwd, errorMessage } = {}) {
  const res = spawnSync(process.execPath, args, { cwd, stdio: 'inherit' });
  if (res.status !== 0) throw new Error(errorMessage ?? `helper failed: ${args.join(' ')}`);
}
