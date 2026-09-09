#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { resolve, relative, join } from 'node:path';
import { once } from 'node:events';

const argv = process.argv.slice(2);
let root = process.cwd();
let pack = 1;
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === '--root') {
    root = resolve(argv[++i] || '');
  } else if (argv[i] === '--pack') {
    pack = Number(argv[++i]);
  } else {
    throw new Error(`unknown argument: ${argv[i]}`);
  }
}
if (!Number.isInteger(pack) || pack < 1 || pack > 4) {
  throw new Error('--pack must be an integer from 1 through 4');
}

function git(args, options = {}) {
  return execFileSync('git', ['-c', 'core.safecrlf=false', '-C', root, ...args], {
    encoding: options.encoding ?? 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    windowsHide: true,
  });
}

function walkFiles(base) {
  if (!existsSync(base)) return [];
  const pending = [base];
  const files = [];
  while (pending.length > 0) {
    const dir = pending.pop();
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) pending.push(path);
      else if (entry.isFile()) files.push(path);
    }
  }
  return files.sort((a, b) => a.localeCompare(b));
}

async function hashFiles(paths) {
  const digest = createHash('sha256');
  for (const path of paths) {
    const rel = relative(root, path).replaceAll('\\', '/');
    const stat = statSync(path);
    digest.update(`${rel}\0${stat.size}\0`);
    const stream = createReadStream(path);
    stream.on('data', (chunk) => digest.update(chunk));
    await once(stream, 'end');
    digest.update('\0');
  }
  return digest.digest('hex');
}

const head = git(['rev-parse', 'HEAD']).trim();
const trackedPaths = [
  'src',
  'tests',
  'scripts',
  'tools',
  'package.json',
  'public/index.html',
  'public/styles.css',
];
const diff = git(['diff', '--no-ext-diff', '--binary', 'HEAD', '--', ...trackedPaths], { encoding: 'buffer' });
const trackedDiffSha256 = createHash('sha256').update(diff).digest('hex');

const untrackedRaw = git(['ls-files', '--others', '--exclude-standard', '--', ...trackedPaths]);
const untrackedFiles = untrackedRaw
  .split(/\r?\n/)
  .filter(Boolean)
  .map((path) => resolve(root, path))
  .filter((path) => existsSync(path));
const untrackedSha256 = await hashFiles(untrackedFiles);

const ignoredInputs = [
  ...walkFiles(resolve(root, `public/assets${pack === 1 ? '' : pack}`)),
  ...walkFiles(resolve(root, `.analysis/rop${pack}`)).filter((path) => /\.(?:md|json|txt)$/i.test(path)),
  // Pack 3's actual ELF is guest3.arm32, not libroomofprey3.arm32.
  // Include the whole original-input tree, not just guessed ELF names: DEX,
  // packaged data and native helper tables can also be read by an auditor.
  ...walkFiles(resolve(root, `.analysis/rop${pack}/native`)),
  // Original archive records (notably Pack 4's analysis/records/*.bin) are
  // additional native data oracles, not generated screenshots or test logs.
  ...walkFiles(resolve(root, `.analysis/rop${pack}/analysis`)),
];
const nativeCandidates = pack === 1
  ? ['.analysis/rop4/native/libroomofprey1.arm32']
  : [
      `.analysis/rop${pack}/native/libroomofprey${pack}.arm32`,
      `.analysis/rop${pack}/native/assets/guest/libroomofprey${pack}.arm32`,
      `.analysis/rop4/native/libroomofprey${pack}.arm32`,
    ];
for (const candidate of nativeCandidates) {
  const path = resolve(root, candidate);
  if (existsSync(path)) ignoredInputs.push(path);
}
const ignoredUnique = [...new Set(ignoredInputs.map((path) => resolve(path)))].sort((a, b) => a.localeCompare(b));
const ignoredInputsSha256 = await hashFiles(ignoredUnique);

const details = {
  version: 1,
  pack,
  head,
  tracked_diff_sha256: trackedDiffSha256,
  untracked_sha256: untrackedSha256,
  untracked_files: untrackedFiles.map((path) => relative(root, path).replaceAll('\\', '/')),
  ignored_inputs_sha256: ignoredInputsSha256,
  ignored_input_files: ignoredUnique.length,
};
const fingerprint = createHash('sha256').update(JSON.stringify(details)).digest('hex');
process.stdout.write(`${JSON.stringify({ fingerprint, ...details })}\n`);
