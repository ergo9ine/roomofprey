// Pure, independently specified saved-popup protocol. No worker/product import,
// filesystem, Canvas, CPU construction or execution. PNG pixels are checked by
// the caller; direct SetPop/fixed-background coverage is not an earned route.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';

const APK = 'f59c1a42021bb78f36ab18706e0c29796f748ec5b1a0f70cfc348fc4e63a846a';
const GUEST = 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930';
// Reviewed literals, deliberately not imported from ROOM_BOOT, ENTRY, popup
// commands or verifyNativeCommands. Changes require independent review/tests.
const BOOT = ['AndroidInit_initGlobal', 'DM_Initialize', 'HF_Initialize', 'MainFrame_Initialize',
  'loadCommon', 'loadGameEtc', 'Cursor_loadCursor', 'initSwitch'];
const MAPS = [17, 19, 20, 22, 22, 25, 25];
const PHASES = [0, 1, 2, 6, 7], POPUPS = [0, 2, 3];
const HASH = /^[0-9a-f]{64}$/;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function shape(value, keys, message) {
  assert.ok(value && typeof value === 'object' && !Array.isArray(value), message);
  assert.deepEqual(Object.keys(value).sort(), [...keys].sort(), message);
}
function frameBytes(frame, checkpoint) {
  shape(frame, ['frame', 'width', 'height', 'format', 'sha256', 'deflate_base64'], 'Exact framebuffer observation');
  assert.deepEqual([frame.width, frame.height, frame.format], [240, 400, 'RGB565LE']);
  assert.match(frame.sha256, HASH);
  assert.equal(typeof frame.deflate_base64, 'string');
  assert.ok(frame.deflate_base64.length > 0 && frame.deflate_base64.length <= 1024 * 1024, 'Finite compressed frame');
  const packed = Buffer.from(frame.deflate_base64, 'base64');
  assert.equal(packed.toString('base64'), frame.deflate_base64, 'Canonical compressed frame wire');
  checkpoint();
  const decoded = inflateSync(packed, { maxOutputLength: 192000, info: true });
  assert.equal(decoded.engine.bytesWritten, packed.length, 'Trailing native compressed data');
  assert.equal(decoded.buffer.length, 192000); assert.equal(sha(decoded.buffer), frame.sha256);
  checkpoint(); return decoded.buffer;
}

/** One native artifact for one ID. Independent grammar consumes every observed
 * command and direct-call receipt; symbolic fill arguments must resolve to the
 * sole observed _lcdG descriptor. Returned buffers are transient verification
 * inputs, not report JSON. No pixel match or physical Android claim is made.
 */
export function verifyPopupNativeProtocol(native, id, { checkpoint = () => {} } = {}) {
  assert.ok(Number.isInteger(id) && id >= 0 && id <= 6);
  assert.equal(typeof checkpoint, 'function'); checkpoint();
  assert.equal(native.status, 'CALLS_RETURNED'); assert.equal(native.error, null);
  assert.equal(native.apk_sha256, APK); assert.equal(native.guest_sha256, GUEST);
  assert.ok(native.runtime_before && native.runtime_after); assert.deepEqual(native.runtime_before, native.runtime_after);
  assert.ok(native.runtime_before.files && typeof native.runtime_before.files === 'object' && !Array.isArray(native.runtime_before.files));
  const runtime = Object.entries(native.runtime_before.files); assert.ok(runtime.length > 0 && runtime.length <= 8192);
  for (const [path, hash] of runtime) { assert.ok(path.length > 0); assert.match(hash, HASH); }
  assert.ok(Array.isArray(native.observations) && native.observations.length === 95, 'Exactly 95 popup commands');
  assert.ok(Array.isArray(native.calls) && native.calls.length === 64, 'Exactly 64 popup calls');
  let at = 0, callAt = 0, mainFrame = 0, mainReads = 0;
  const takeCall = (name, args = []) => {
    checkpoint(); const observed = native.observations[at++];
    shape(observed, ['call', 'r0'], 'Exact call observation'); assert.equal(observed.call, name);
    assert.ok(Number.isSafeInteger(observed.r0) && observed.r0 >= 0 && observed.r0 <= 0xffffffff, 'Native return register');
    const receipt = native.calls[callAt++]; assert.ok(receipt && typeof receipt === 'object');
    assert.equal(receipt.name, name); assert.deepEqual(receipt.args, args); assert.equal(receipt.at_ms, 100000);
    // runCpuJob supplies neither execution-limit flag, so the pinned native
    // CLI defaults are count=0/30000ms. Bind recorded return R0 to the command
    // observation, and require the CPU's actual return trampoline. Additional
    // receipt fields are retained by caller but are not independently certified.
    assert.equal(receipt.instruction_limit, 0); assert.equal(receipt.timeout_ms, 30000);
    assert.ok(Number.isFinite(receipt.elapsed_ms) && receipt.elapsed_ms >= 0, 'Finite native elapsed time');
    assert.equal(receipt.pc, 0x200ff000, 'Native call reached return trampoline');
    const uint = value => Number.isSafeInteger(value) && value >= 0 && value <= 0xffffffff;
    assert.ok(uint(receipt.lr), 'Native link register shape');
    assert.ok(Array.isArray(receipt.args_at_return) && receipt.args_at_return.length === 4
      && receipt.args_at_return.every(uint), 'Four native return registers');
    assert.ok(Array.isArray(receipt.stack_tail) && receipt.stack_tail.length === 16
      && receipt.stack_tail.every(uint), 'Sixteen native return stack words');
    assert.equal(receipt.args_at_return[0], observed.r0, 'Call receipt/observation return R0 identity');
  };
  const takeRead = symbol => {
    const observed = native.observations[at++]; shape(observed, ['read', 'hex'], 'Exact pointer/counter read observation');
    assert.deepEqual(observed.read, { symbol, size: 4 }); assert.match(observed.hex, /^[0-9a-f]{8}$/);
    return Buffer.from(observed.hex, 'hex');
  };
  for (const name of BOOT) takeCall(name);
  takeCall('onMsgLoadMap', [MAPS[id]]); takeCall('MiniGame_LoadMiniGame', [id]);
  takeCall('MiniGame_LoadRes'); takeCall('MiniGame_SetElementFunc');
  const descriptor = takeRead('_lcdG').readUInt32LE();
  assert.ok(descriptor >= 0x30000000 && descriptor + 20 <= 0x34000000, 'Framebuffer descriptor heap range');
  const frames = [];
  for (const phase of PHASES) {
    while (mainFrame < phase) { takeCall('MainFrame_Process'); mainFrame++; }
    for (const popup of POPUPS) {
      takeCall('MiniGame_SetPop', [popup]);
      takeCall('DM_FillRectRGB', [descriptor, 0, 0, 240, 400, 56, 132, 216]);
      takeCall('MiniGame_DrawPopUp');
      assert.equal(takeRead('mainFrame').readInt32LE(), phase, 'Observed MainFrame phase'); mainReads++;
      const observed = native.observations[at++], label = `${id}-${popup}-${phase}`;
      assert.equal(observed?.frame, label, 'Popup frame order/label');
      const framebuffer = frameBytes(observed, checkpoint);
      frames.push({ id, popup, phase, label, framebuffer });
    }
  }
  assert.equal(at, native.observations.length); assert.equal(callAt, native.calls.length);
  assert.equal(mainFrame, 7); assert.equal(mainReads, 15); assert.equal(frames.length, 15); checkpoint();
  const counts = { commands: at, calls: callAt, lcd_pointer_reads: 1, mainframe_reads: mainReads, process_calls: 7, frames: frames.length };
  return { frames, framebuffer_descriptor: descriptor, counts, input_counts: counts,
    scope: 'Fixed popup primitive/direct-call recipe, not input-earned play', physical_android_rgba: 'NOT_PROVEN' };
}

/** nativeById is exactly Map<integer ID, raw native>, loaded/pinned by caller.
 * This only correlates all raw frames with row/screenshot descriptors. Caller
 * independently reads/pins PNGs and recomputes pixel/state report counters.
 */
export function verifyPopupEvidenceProtocol(result, nativeById, { checkpoint = () => {} } = {}) {
  assert.equal(typeof checkpoint, 'function'); checkpoint();
  assert.equal(result.schema_version, 1); assert.equal(result.pack, 1);
  assert.equal(result.audit_kind, 'original-arm-mini-popup-primitive-frame-comparison');
  assert.equal(result.full_pack_parity, 'NOT_PROVEN'); assert.deepEqual(result.failures, []);
  assert.equal(result.all_shots, true, 'All popup PNGs required');
  assert.ok(Array.isArray(result.rows) && result.rows.length === 105);
  assert.ok(nativeById instanceof Map && nativeById.size === 7);
  assert.deepEqual([...nativeById.keys()].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6]);
  assert.ok(Array.isArray(result.native_artifacts) && result.native_artifacts.length === 7);
  const frames = [], paths = new Set(); let screenshotPairs = 0;
  const totals = { commands: 0, calls: 0, lcd_pointer_reads: 0, mainframe_reads: 0, process_calls: 0, frames: 0 };
  for (let id = 0; id < 7; id++) {
    const artifact = result.native_artifacts[id]; assert.equal(artifact.id, id);
    assert.equal(typeof artifact.path, 'string'); assert.ok(artifact.path.length > 0);
    assert.match(artifact.sha256, HASH); assert.equal(artifact.guest_sha256, GUEST);
    const checked = verifyPopupNativeProtocol(nativeById.get(id), id, { checkpoint });
    for (const key of Object.keys(totals)) totals[key] += checked.input_counts[key];
    for (const [localIndex, frame] of checked.frames.entries()) {
      const index = id * 15 + localIndex, row = result.rows[index];
      assert.deepEqual([row.index, row.label, row.id, row.popup, row.phase, row.frame],
        [index, frame.label, frame.id, frame.popup, frame.phase, frame.phase], 'Raw-frame/row correlation');
      const shot = row.screenshots;
      assert.ok(shot, 'Missing popup screenshot');
      if (shot) {
        assert.deepEqual([shot.index, shot.label, shot.id, shot.popup, shot.phase],
          [index, frame.label, frame.id, frame.popup, frame.phase], 'Popup PNG tuple correlation');
        for (const kind of ['original', 'web']) {
          assert.equal(typeof shot[kind], 'string'); assert.ok(shot[kind].length > 0 && !paths.has(shot[kind]), 'Distinct popup PNG path');
          paths.add(shot[kind]); assert.match(shot[kind + '_sha256'], HASH);
        }
        screenshotPairs++;
      }
      frames.push(frame);
    }
  }
  assert.deepEqual(totals, { commands: 665, calls: 448, lcd_pointer_reads: 7, mainframe_reads: 105, process_calls: 49, frames: 105 });
  assert.equal(screenshotPairs, 105);
  assert.deepEqual(result.screenshot_coverage, { complete: screenshotPairs === 105, screenshot_pairs: screenshotPairs, png_files: screenshotPairs * 2 });
  checkpoint();
  return { frames, counts: totals, input_counts: totals, screenshot_pairs: screenshotPairs, all_frame_png_correspondence: true,
    raw_native_command_ledger: 'INDEPENDENT_FIXED_POPUP_GRAMMAR_VERIFIED',
    pixel_match: 'CALLER_MUST_REDERIVE_FROM_PINNED_PNGS', physical_android_rgba: 'NOT_PROVEN',
    full_pack_parity: 'NOT_PROVEN', scope: '105 explicit popup primitives on one fixed background; not normal-play reachability' };
}
