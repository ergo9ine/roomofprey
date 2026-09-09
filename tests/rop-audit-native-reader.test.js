import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const probe = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'], {
  cwd: ROOT, encoding: 'utf8', windowsHide: true,
});
const python = probe.status === 0 ? JSON.parse(probe.stdout).python : null;
const nativeOnly = { skip: python ? false : 'requires Python with Capstone; native audit preflight is still mandatory' };

function fixture(t, edits = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'rop-native-got-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bytes = Buffer.alloc(0x400);
  bytes.set([0x7f, 0x45, 0x4c, 0x46, 1, 1, 1]);
  bytes.writeUInt16LE(3, 0x10); // ELF shared object
  bytes.writeUInt16LE(40, 0x12); // ARM
  bytes.writeUInt32LE(1, 0x14);
  bytes.writeUInt32LE(0x34, 0x1c);
  bytes.writeUInt16LE(0x34, 0x28);
  bytes.writeUInt16LE(32, 0x2a);
  bytes.writeUInt16LE(1, 0x2c);
  bytes.writeUInt16LE(40, 0x2e);
  [1, 0x100, 0x1000, 0x1000, 0x300, 0x300, 7, 4].forEach((word, i) => {
    bytes.writeUInt32LE(word, 0x34 + i * 4);
  });
  const words = {
    0x1034: 0xe59f4044, // ldr r4,[pc,#0x44] -> literal 0x1080
    0x1038: 0xe59f6044, // ldr r6,[pc,#0x44] -> slot 0x1084 (NOT the base)
    0x103c: 0xe1a00000, // nop
    0x1040: 0xe08f4004, // add r4,pc,r4
    0x1080: 0xb8,       // 0x1040+8+0xb8 = GOT base 0x1100
    0x1084: 0x20,
    0x1120: 0x1180,
    ...edits,
  };
  for (const [va, word] of Object.entries(words)) bytes.writeUInt32LE(word, Number(va) - 0x1000 + 0x100);
  const binary = join(dir, 'fixture.arm32');
  writeFileSync(binary, bytes);
  return binary;
}

function runGot(binary, address = '0x1040') {
  return spawnSync(python, ['tools/rop-audit/native_elf.py', 'got', address, '0x1084'], {
    cwd: ROOT, env: { ...process.env, NAT_BIN: binary }, encoding: 'utf8', windowsHide: true,
  });
}

test('GOT reader selects the literal for the ADD source register, not the neighbouring slot load', nativeOnly, (t) => {
  assert.ok(python, `native reader requires Python with Capstone: ${probe.stderr}`);
  const result = runGot(fixture(t));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /GOT base 0x1100 \(literal 0xb8 at 0x1080\); slot 0x20 -> entry 0x1120 -> value 0x1180/);
});

test('GOT reader handles negative PC-relative literal offsets', nativeOnly, (t) => {
  assert.ok(python, probe.stderr);
  const result = runGot(fixture(t, { 0x1034: 0xe51f403c, 0x1000: 0xb8 }));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /GOT base 0x1100 \(literal 0xb8 at 0x1000\)/);
});

for (const [name, edits, reason] of [
  ['register clobber', { 0x103c: 0xe3a04001 }, /non-literal\/clobbered definition/],
  ['conditional definition', { 0x1034: 0x159f4044 }, /non-literal\/clobbered definition/],
  ['intervening branch', { 0x103c: 0xea000000 }, /across control flow/],
  ['wrong ADD site', { 0x1040: 0xe3a04001 }, /expected unconditional unshifted/],
]) {
  test(`GOT reader rejects ${name} instead of returning a plausible address`, nativeOnly, (t) => {
    assert.ok(python, probe.stderr);
    const result = runGot(fixture(t, edits));
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, reason);
    assert.doesNotMatch(result.stdout, /GOT base/);
  });
}
