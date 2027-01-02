#!/usr/bin/env node

import { existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..', '..');
const helper = join(here, 'native_elf.py');
const argv = process.argv.slice(2);
let binary = null;
let probeOnly = false;
const forwarded = [];
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === '--bin') {
    binary = resolve(argv[++i] || '');
  } else if (argv[i] === '--probe') {
    probeOnly = true;
  } else {
    forwarded.push(argv[i]);
  }
}

function addCandidate(list, file, prefix = []) {
  if (!file) return;
  const key = `${file}\0${prefix.join('\0')}`.toLowerCase();
  if (!list.some((candidate) => candidate.key === key)) list.push({ key, file, prefix });
}

function pythonCandidates() {
  const candidates = [];
  addCandidate(candidates, process.env.ROOMOFPREY_PYTHON);
  addCandidate(candidates, join(repoRoot, '.venv', 'Scripts', 'python.exe'));
  addCandidate(candidates, join(repoRoot, '.venv', 'bin', 'python'));
  addCandidate(candidates, join(repoRoot, '.venv-audit', 'Scripts', 'python.exe'));
  addCandidate(candidates, join(repoRoot, '.venv-audit', 'bin', 'python'));

  const pyList = spawnSync('py', ['-0p'], { encoding: 'utf8', windowsHide: true });
  if (pyList.status === 0) {
    for (const line of String(pyList.stdout || '').split(/\r?\n/)) {
      const match = line.match(/([A-Za-z]:\\.*?python(?:\.exe)?)\s*$/i);
      if (match) addCandidate(candidates, match[1]);
    }
  }

  const uvRoot = process.env.APPDATA ? join(process.env.APPDATA, 'uv', 'python') : null;
  if (uvRoot && existsSync(uvRoot)) {
    for (const entry of readdirSync(uvRoot, { withFileTypes: true })) {
      if (entry.isDirectory()) addCandidate(candidates, join(uvRoot, entry.name, 'python.exe'));
    }
  }

  addCandidate(candidates, 'py', ['-3']);
  addCandidate(candidates, 'python3');
  addCandidate(candidates, 'python');
  return candidates;
}

function selectPython() {
  for (const candidate of pythonCandidates()) {
    if (isAbsolute(candidate.file) && !existsSync(candidate.file)) continue;
    const probe = spawnSync(
      candidate.file,
      [...candidate.prefix, '-c', 'import capstone,sys; print(sys.executable); print(capstone.__version__)'],
      { encoding: 'utf8', windowsHide: true },
    );
    if (probe.status === 0) {
      const lines = String(probe.stdout || '').trim().split(/\r?\n/);
      return { ...candidate, executable: lines[0] || candidate.file, capstone: lines[1] || 'unknown' };
    }
  }
  return null;
}

const python = selectPython();
if (!python) {
  console.error('run-native-elf: no Python interpreter with the capstone module was found; set ROOMOFPREY_PYTHON');
  process.exit(2);
}
if (probeOnly) {
  process.stdout.write(`${JSON.stringify({ python: python.executable, capstone: python.capstone, helper })}\n`);
  process.exit(0);
}
if (forwarded.length === 0) {
  console.error('run-native-elf: missing native_elf.py command (sym|at|dis|xref|table|got|str|read)');
  process.exit(2);
}
if (binary && !existsSync(binary)) {
  console.error(`run-native-elf: binary not found: ${binary}`);
  process.exit(2);
}

const result = spawnSync(
  python.file,
  [...python.prefix, helper, ...forwarded],
  {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PYTHONIOENCODING: 'utf-8',
      ...(binary ? { NAT_BIN: binary } : {}),
    },
    stdio: 'inherit',
    windowsHide: true,
  },
);
if (result.error) {
  console.error(`run-native-elf: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
