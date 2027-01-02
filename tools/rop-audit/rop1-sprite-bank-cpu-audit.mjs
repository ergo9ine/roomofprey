#!/usr/bin/env node
// Finite Pack1 effect-bank lifetime and PNG-gamma audit. No observed pixels
// are supplied to the web renderer. The unhooked job is the APK. The corrected
// job keeps SS_DrawSpriteFrame and substitutes only the approved own bank.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { ROOM_BOOT, makeSoftwareRoom } from './rop1-scene-cpu-audit.mjs';
import { runCpuJob, nativeFrameBytes, compare565, verifyCpuRuntime, sha } from './rop1-cpu-render-harness.mjs';
import { entryCursorCommands, compareEntryGroup } from './rop1-entry-pixel-cpu-audit.mjs';
import { verifyNativeCommands } from './rop1-mini-action-pixel-audit.mjs';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const FB = { indirect: { symbol: '_lcdG' } };
export const BANK_ACTIONS = Object.freeze([1, 0, 1, 0, 'finish', 1, 0]);
const execute = (s, opcode, operands) => s.execute({ id: 0, pc: 0 },
  { opcode, offset: 0, operands: Uint8Array.from(operands) });
const diff565 = (a, b) => {
  let n = 0;
  for (let i = 0; i < a.length; i += 2) if (a[i] !== b[i] || a[i + 1] !== b[i + 1]) n += 1;
  return n;
};
const diff565Rect = (a, b, x0, y0, w, h) => {
  let n = 0;
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    const i = (y * 240 + x) * 2;
    if (a[i] !== b[i] || a[i + 1] !== b[i + 1]) n += 1;
  }
  return n;
};
const frameMap = native => new Map(native.observations.filter(row => row.frame).map(row => [row.frame, nativeFrameBytes(row)]));
const callNames = native => native.observations.filter(row => row.call).map(row => row.call);
const fingerprint = root => JSON.parse(execFileSync(process.execPath,
  [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));

export function spriteBankCommands() {
  const commands = ROOM_BOOT.map(call => ({ call }));
  commands.push({ read: { symbol: '_lcdG', size: 4 } });
  commands.push(...['EventMgr_loadSprite', 'Gbm_CreateImage', 'Gbm_DrawGbmImg',
    'GM_DrawImageMirrorClip565', 'EventMgr_releaseEffSprite'].map(watch => ({ watch })));
  for (const [index, action] of BANK_ACTIONS.entries()) {
    if (action === 'finish') {
      commands.push({ call: 'EventMgr_onFunctions', args: [21, { token_hex: '0000' }] },
        { read: { symbol: '_sprEvt', size: 32 } });
      // RCES0 sequence0 has11 frames. Real draw advances the counter;
      // the original tick, not a supplied state write, releases the bank.
      for (let n = 0; n < 11; n++) commands.push({ call: 'EventMgr_drawEffSprite' });
      commands.push({ call: 'EventMgr_tickEffSprite' }, { read: { symbol: '_imgEffect', size: 8 } });
      continue;
    }
    commands.push({ call: 'EventMgr_onFunctions', args: [15, { token_hex: `${action.toString(16).padStart(2, '0')}01` }] },
      { read: { symbol: '_sprEvt', size: 32 } },
      { read: { symbol: '_imgEffect', size: 8 } });
    for (let n = 0; n < 3; n++) commands.push(
      { call: 'DM_FillRectRGB', args: [FB, 0, 0, 240, 400, 40, 88, 152] },
      { call: 'EventMgr_drawEffSprite' }, { frame: `bank-${index}-${action}-${n}` });
  }
  return commands;
}

// Opt-in ARM reference for approved ROP1-B12 (S03-05). SS_LoadSprite
// 0x5db50..0x5db78 fills _imgEffect only for s/RMES0. The hook leaves that
// path alone and, for every other loaded effect id, presents a copy of
// _sprEvt+4 to SS_DrawSpriteFrame so 0x5d3e0 misses and 0x5d358 calls
// MI_DrawImage (0x5264c) on the MI group SS_LoadSpriteImage stored via
// MI_LoadImageAll (0x52400). Origin and part offsets stay in that function.
export function correctedSpriteCommands(commands) {
  return [{ own_effect_bank: true }, ...commands];
}

// Normal-entry ARM reference combines approved ROP1-B12 / ROP1-B74 own-bank
// effect draws with approved ROP1-B140 (S09-01, commit 6eaa748f4), which omits
// EventMgr_drawTextFrame's (0x36f34..0x36f68 -> EventMgr_drawDnArrow 0x36114)
// continue arrow on an uninitialized blank birth frame.
export function correctedEntryCommands(commands) {
  return [{ own_effect_bank: true }, { no_birth_arrow: true }, ...commands];
}

export function verifySpriteBankContract(root) {
  const elf = readReviewedNative(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  assert.equal(elf.read(0x6e980, 8).toString('ascii'), 's/RMES0\0');
  for (const [at, value] of [[0x5db28, 0xe1550003], [0x5db60, 0xe3500000],
    [0x5d3e0, 0xe154000e], [0x3f0a4, 0xe3560000], [0x3f0bc, 0xe1530001],
    [0x3f4e4, 0xe3530000], [0x35408, 0xe1500003], [0x36f34, 0xebfff92b],
    [0x36f68, 0xeafffc69]]) assert.equal(elf.read(at, 4).readUInt32LE(), value, `ARM@${at.toString(16)}`);
  return { elf_sha256: sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))), literal: 's/RMES0', bank: '_imgEffect',
    loader: 'SS_LoadSprite 0x5db50..78', draw: 'SS_DrawSpriteFrame 0x5d3dc..414',
    null_or_out_of_bank_return: 'Gbm_DrawGbmImg 0x3f0a4..c8' };
}

export function verifySpriteNative(root, native, commands) {
  // The shared verifier accepts literal ABI arguments. Resolve only these
  // two explicit symbolic forms, with independent original observations:
  // framebuffer pointer from _lcdG; token ID from EventMgr_loadSprite and
  // parsed mode/sequence from _sprEvt. Never accept an arbitrary pointer.
  const normalized = structuredClone(commands);
  const fb = native.observations.find(r => r.read?.symbol === '_lcdG');
  let callIndex = 0, loadIndex = 0;
  const loads = native.observed_calls.filter(r => r.name === 'EventMgr_loadSprite');
  normalized.forEach((command, index) => {
    if (!command.call) return;
    const actual = native.calls[callIndex++];
    command.args = (command.args ?? []).map((arg, argIndex) => {
      if (typeof arg === 'number') return arg;
      if (JSON.stringify(arg) === JSON.stringify(FB)) {
        assert.ok(fb); const pointer = Buffer.from(fb.hex, 'hex').readUInt32LE();
        assert.ok(pointer >= 0x30000000 && pointer < 0x34000000); return pointer;
      }
      assert.equal(command.call, 'EventMgr_onFunctions'); assert.equal(argIndex, 1);
      assert.deepEqual(Object.keys(arg), ['token_hex']); assert.match(arg.token_hex, /^[0-9a-f]{4}$/);
      const token = Buffer.from(arg.token_hex, 'hex'), stateRow = native.observations[index + 1];
      assert.deepEqual(stateRow.read, { symbol: '_sprEvt', size: 32 });
      const state = Buffer.from(stateRow.hex, 'hex');
      assert.equal(state[0], token[1], 'Native token mode');
      if (command.args[0] === 15) {
        assert.equal(loads[loadIndex++].args[0], token[0], 'Native loader parsed token ID');
        assert.equal(state[1], 0, 'Native new sequence');
      } else {
        assert.equal(command.args[0], 21); assert.equal(state[1], token[0], 'Native token sequence');
      }
      const pointer = actual.args[argIndex];
      assert.ok(Number.isInteger(pointer) && pointer >= 0x30000000 && pointer < 0x34000000);
      return pointer;
    });
  });
  assert.equal(loadIndex, loads.length);
  verifyNativeCommands(native, normalized);
  assert.equal(native.apk_sha256, sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))));
  assert.equal(native.guest_sha256, sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))));
  verifyCpuRuntime(native);
}

export async function compareSpriteBanks(root, native, corrected) {
  verifySpriteNative(root, native, spriteBankCommands());
  const apkFrames = frameMap(native);
  const correctedFrames = frameMap(corrected);
  assert.equal(apkFrames.size, 18);
  assert.equal(correctedFrames.size, 18);
  assert.deepEqual(callNames(corrected), callNames(native));
  // Three loads of effect 1, three draws each. Effect 0 stays on _imgEffect.
  assert.deepEqual(corrected.own_effect_bank_ids, [1, 1, 1, 1, 1, 1, 1, 1, 1]);
  for (const [index, action] of BANK_ACTIONS.entries()) {
    if (typeof action !== 'number') continue;
    for (let n = 0; n < 3; n++) {
      const label = `bank-${index}-${action}-${n}`;
      const gap = diff565(apkFrames.get(label), correctedFrames.get(label));
      if (action === 0) assert.equal(gap, 0, `${label} corrected frame changed the shared bank`);
      else assert.ok(gap > 0, `${label} corrected frame stayed on the shared bank`);
    }
  }
  const banks = native.observations.filter(r => r.read?.symbol === '_imgEffect').map(r => Buffer.from(r.hex, 'hex'));
  assert.equal(banks.length, BANK_ACTIONS.length);
  assert.deepEqual(banks.map(b => b.readUInt32LE(0) !== 0), [false, true, true, true, false, false, true]);
  assert.deepEqual(banks.slice(1, 4).map(b => b.toString('hex')), Array(3).fill(banks[1].toString('hex')));
  assert.equal(banks[1].readUInt16LE(4), 3);
  assert.equal(native.observed_calls.filter(r => r.name === 'Gbm_CreateImage').length, 2);
  assert.equal(native.observed_calls.filter(r => r.name === 'EventMgr_releaseEffSprite').length, 1);
  const h = await makeSoftwareRoom(root), rows = [], controls = [];
  try {
    h.session.enterMap(105);
    const paint = async sprite => {
      // Isolated original effect owner: same explicit backing as DM_FillRect.
      // This is not a whole-room composition or a naturally earned route.
      h.renderer.clear = () => { h.renderer.ctx.fillStyle = 'rgb(40,88,152)'; h.renderer.ctx.fillRect(0, 0, 240, 400); };
      await h.renderer.render({ screen: 'scene', effectSprite: sprite });
      return h.canvas.getContext('2d').getImageData(0, 0, 240, 400).data;
    };
    for (const [index, action] of BANK_ACTIONS.entries()) {
      if (action === 'finish') {
        execute(h.session, 21, [0, 0]);
        for (let n = 0; n < 11; n++) h.session.didRender();
        h.session.releaseFinishedSprite();
        assert.equal(h.session.effectSprite, null);
        continue;
      }
      execute(h.session, 15, [action, 1]);
      // Approved ROP1-B12 (S03-05) / ROP1-B74 (S19-01). SS_LoadSprite 0x5db50..0x5db78
      // fills _imgEffect (0x90fc0) only when the image name is s/RMES0 (0x6e980).
      // The corrected frame is SS_DrawSpriteFrame 0x5d3e0..0x5d414 with the
      // own MI group substituted. imageBankId is the loaded effect id.
      assert.equal(h.session.effectSprite.imageBankId, action);
      for (let n = 0; n < 3; n++) {
        const label = `bank-${index}-${action}-${n}`;
        const sprite = h.c.buildSceneState(h.session.snapshot()).effectSprite;
        const correctedFrame = correctedFrames.get(label);
        const apkFrame = apkFrames.get(label);
        const actual = await paint(sprite);
        rows.push({
          label,
          image_bank: h.session.effectSprite.imageBankId,
          approved_own_bank: action !== 0,
          approved_rop1_b74: action === 1,
          ...compare565(correctedFrame, actual),
          apk_different_pixels: compare565(apkFrame, actual).different_pixels,
        });
        if (action === 1 && n === 0) {
          const ownImages = h.m.assets.groupChildren(h.m.manifest, `s/RMES${action}`).map(i => ({ url: i.src, format: i.format }));
          // These two stay against the raw APK frame. Comparing them to the
          // corrected frame would let an in-range nativeGbm:false paint match.
          controls.push({ label, control: 'old-id-local-images', reference: 'apk',
            ...compare565(apkFrame, await paint({ ...sprite, images: ownImages, nativeGbm: false })) });
          controls.push({ label, control: 'displaced-+17+11', reference: 'corrected',
            ...compare565(correctedFrame, await paint({ ...sprite, x: sprite.x + 17, y: sprite.y + 11 })) });
          if (index === 2) controls.push({ label, control: 'incorrect-always-hide-id1', reference: 'apk',
            ...compare565(apkFrame, await paint({ ...sprite, images: [] })) });
        }
        h.session.didRender();
      }
    }
    assert.ok(rows.every(r => r.different_pixels === 0),
      rows.filter(r => r.different_pixels !== 0).map(r => `${r.label}:${r.different_pixels}`).join(' '));
    assert.ok(rows.filter(r => !r.approved_own_bank).every(r => r.apk_different_pixels === 0));
    assert.ok(rows.filter(r => r.approved_own_bank).every(r => r.apk_different_pixels > 0));
    assert.ok(controls.every(r => r.different_pixels > 0), 'Displaced, local-id and hidden paints differ from their reference frame');
    return { rows, controls, bank_pointers: banks.map(b => b.toString('hex')), canvas_runtime: h.env.runtime,
      own_effect_bank_ids: corrected.own_effect_bank_ids };
  } finally { h.env.restore(); }
}

export async function runSpriteBankAudit(root, output) {
  root = resolve(root); output = resolve(output);
  const bankPath = `${output}.bank-native.json`, entryPath = `${output}.entry-native.json`;
  const bankCorrectedPath = `${output}.bank-corrected-native.json`, entryCorrectedPath = `${output}.entry-corrected-native.json`;
  assert.ok(!existsSync(output) && [bankPath, entryPath, bankCorrectedPath, entryCorrectedPath].every(path => !existsSync(path)));
  const before = fingerprint(root), contract = verifySpriteBankContract(root);
  const apkPath = resolve(root, 'roomofprey1_64bit_v6.apk');
  const elfPath = resolve(root, '.analysis/rop4/native/libroomofprey1.arm32');
  const apkHash = sha(readFileSync(apkPath)), elfHash = sha(readFileSync(elfPath));
  const bankPlan = spriteBankCommands();
  await runCpuJob(root, bankPlan, bankPath);
  const bankBytes = readFileSync(bankPath), bankHash = sha(bankBytes), bank = JSON.parse(bankBytes);
  await runCpuJob(root, correctedSpriteCommands(bankPlan), bankCorrectedPath);
  const bankCorrectedBytes = readFileSync(bankCorrectedPath), bankCorrectedHash = sha(bankCorrectedBytes);
  const bankCorrected = JSON.parse(bankCorrectedBytes);
  const bankResult = await compareSpriteBanks(root, bank, bankCorrected);
  const entryPlan = entryCursorCommands([0, 3, 105], 12);
  await runCpuJob(root, entryPlan, entryPath);
  const entryBytes = readFileSync(entryPath), entryHash = sha(entryBytes), entry = JSON.parse(entryBytes);
  verifySpriteNative(root, entry, entryPlan);
  await runCpuJob(root, correctedEntryCommands(entryPlan), entryCorrectedPath);
  const entryCorrectedBytes = readFileSync(entryCorrectedPath), entryCorrectedHash = sha(entryCorrectedBytes);
  const entryCorrected = JSON.parse(entryCorrectedBytes);
  assert.equal(entryCorrected.status, 'CALLS_RETURNED');
  assert.deepEqual(callNames(entryCorrected), callNames(entry));
  // One SS_DrawSpriteFrame substitution per opening frame that paints effect 1,
  // and one EventMgr_drawDnArrow birth-frame skip on map 0 frame 11 and map 105 frame 10.
  assert.deepEqual(entryCorrected.own_effect_bank_ids, Array(15).fill(1));
  assert.deepEqual(entryCorrected.no_birth_arrow_skips, [{ x: 219, y: 377 }, { x: 219, y: 377 }]);
  const baseline = await compareEntryGroup(root, entryCorrected, [0, 3, 105], 12, null, new Set(), undefined,
    { dx: 17, dy: 11, whenId: 1 });
  const apkEntry = frameMap(entry), correctedEntry = frameMap(entryCorrected);
  for (const row of baseline.rows) {
    const apkFrame = apkEntry.get(`entry-${row.supplied_map}-${row.frame}`);
    const corrFrame = correctedEntry.get(`entry-${row.supplied_map}-${row.frame}`);
    row.apk_different_pixels = diff565(apkFrame, corrFrame);
    row.apk_birth_arrow_pixels = diff565Rect(apkFrame, corrFrame, 219, 376, 9, 8);
    row.approved_rop1_b140 = row.apk_birth_arrow_pixels > 0;
  }
  baseline.own_effect_bank_ids = entryCorrected.own_effect_bank_ids;
  baseline.no_birth_arrow_skips = entryCorrected.no_birth_arrow_skips;
  const { Renderer } = await import(pathToFileURL(resolve(root, 'tests/helpers/legacy-canvas2d-renderer.js')).href);
  const load = Renderer.prototype.loadImage;
  let gammaControl;
  try {
    // Gamma stays on the unhooked APK frames. Only the loader option changes.
    Renderer.prototype.loadImage = function (url, format, opts) { return load.call(this, url, format, { ...opts, discardGamma: false }); };
    gammaControl = await compareEntryGroup(root, entry, [0, 3, 105], 12, null, new Set());
  } finally { Renderer.prototype.loadImage = load; }
  // Approved ROP1-B12 (S03-05) / ROP1-B74 (S19-01) and Approved ROP1-B140 (S09-01).
  // Opening sprite 1 is drawn by SS_DrawSpriteFrame 0x5d3e0..0x5d414 from its
  // own MI group, and opening framed-dialogue birth frames (0:11 and 105:10)
  // suppress EventMgr_drawDnArrow's 23-pixel continue arrow until pageFullyRevealed.
  // Every entry frame must match that corrected ARM frame. Frames whose painted
  // id is not 1 must also still equal the raw APK.
  const entryOwn = baseline.rows.filter(r => r.painted_effect?.id === 1);
  const entryOther = baseline.rows.filter(r => r.painted_effect?.id !== 1);
  const entryBirthArrow = baseline.rows.filter(r => r.approved_rop1_b140);
  // Approved ROP1-B268 (S04-01, round 25): the room-title banner fade improves the
  // APK badge (alpha 0xff) and left divider (RGB 0xa3) to a/255 and 32/96 on
  // counters 21/20. Map-3 entry frames 9/10 land on those counters; the port
  // differs from the corrected ARM frame by exactly the banner box
  // [34,161,66,183] (126 badge+divider pixels, apk frames identical).
  for (const r of baseline.rows) r.approved_rop1_b268 = r.supplied_map === 3 && (r.frame === 9 || r.frame === 10)
    && r.different_pixels === 126 && r.apk_different_pixels === 0 && JSON.stringify(r.bounds) === '[34,161,66,183]';
  assert.equal(entryOwn.length, 15, entryOwn.map(r => `${r.supplied_map}:${r.frame}:${r.different_pixels}`).join(' '));
  assert.ok(entryOwn.every(r => r.painted_effect.imageBankId === 1 && r.different_pixels === 0 && r.apk_different_pixels > 0),
    entryOwn.filter(r => r.different_pixels !== 0 || !(r.apk_different_pixels > 0)).map(r => `${r.supplied_map}:${r.frame}:${r.different_pixels}:${r.apk_different_pixels}`).join(' '));
  assert.ok(entryOther.filter(r => !r.approved_rop1_b268).every(r => r.different_pixels === 0 && r.apk_different_pixels === 0),
    entryOther.filter(r => !r.approved_rop1_b268 && (r.different_pixels !== 0 || r.apk_different_pixels !== 0)).map(r => `${r.supplied_map}:${r.frame}:${r.different_pixels}:${r.apk_different_pixels}`).join(' '));
  assert.deepEqual(entryOther.filter(r => r.approved_rop1_b268).map(r => `${r.supplied_map}:${r.frame}:${r.different_pixels}:${r.apk_different_pixels}`),
    ['3:9:126:0', '3:10:126:0']);
  assert.deepEqual(entryBirthArrow.map(r => `${r.supplied_map}:${r.frame}:${r.apk_birth_arrow_pixels}:${r.apk_different_pixels}`),
    ['0:11:23:1670', '105:10:23:1670']);
  assert.ok(baseline.rows.filter(r => !r.approved_rop1_b140).every(r => r.apk_birth_arrow_pixels === 0));
  assert.equal(baseline.rows.filter(r => r.displaced_control).length, 1);
  assert.ok(baseline.rows.some(r => r.displaced_control && r.displaced_control.different_pixels > 0 && r.different_pixels === 0));
  assert.equal(gammaControl.rows.filter(r => r.supplied_map === 3).reduce((n, r) => n + r.different_pixels, 0), 28692);
  verifySpriteNative(root, bank, bankPlan); verifySpriteNative(root, entry, entryPlan);
  assert.equal(sha(readFileSync(apkPath)), apkHash); assert.equal(sha(readFileSync(elfPath)), elfHash);
  assert.equal(sha(readFileSync(bankPath)), bankHash); assert.equal(sha(readFileSync(entryPath)), entryHash);
  assert.equal(sha(readFileSync(bankCorrectedPath)), bankCorrectedHash);
  assert.equal(sha(readFileSync(entryCorrectedPath)), entryCorrectedHash);
  const after = fingerprint(root), result = { schema_version: 1, pack: 1,
    status: before.fingerprint === after.fingerprint ? 'CHECKED_DOMAINS_MATCH' : 'INCOMPLETE',
    full_pack_parity: 'NOT_PROVEN', pixel_domain: 'RGB565', contract, source_before: before, source_after: after,
    apk_sha256: apkHash, elf_sha256: elfHash, native_artifacts_unchanged: true,
    native_artifacts: [{ path: bankPath, sha256: bankHash }, { path: entryPath, sha256: entryHash },
      { path: bankCorrectedPath, sha256: bankCorrectedHash }, { path: entryCorrectedPath, sha256: entryCorrectedHash }],
    bank: bankResult, entry: baseline, gamma_control: gammaControl,
    not_checked: ['18 isolated effect-owner draws and 36 supplied normal-entry frames only, not full Pack1 gameplay',
      'RGB565 equality does not mean expanded RGBA, browser presentation, audio or Android OS parity',
      'Pre-change legacy continuation payloads do not encode an effect image-bank history'] };
  writeFileSync(output, JSON.stringify(result, null, 2), { flag: 'wx' });
  return result;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  assert.deepEqual(args.slice(0, 1), ['--output']); assert.equal(args.length, 2);
  const result = await runSpriteBankAudit(ROOT, args[1]);
  console.log(JSON.stringify({ status: result.status, bank_frames: result.bank.rows.length, entry_frames: result.entry.rows.length }));
  if (result.status === 'INCOMPLETE') process.exitCode = 2;
}
