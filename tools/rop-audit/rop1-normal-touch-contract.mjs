#!/usr/bin/env node
// Source-byte metadata only. No DEX/JNI/ARM/Canvas/game/OS API execution.
// A JSON certificate is an output, never authority to invoke an input owner.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const BASE = 0x10000000, MAX_APK = 256 * 1024 * 1024;
const branded = new WeakSet();
const APK_SHA = 'f59c1a42021bb78f36ab18706e0c29796f748ec5b1a0f70cfc348fc4e63a846a';
const MEMBERS = Object.freeze({
  dex: { name: 'classes.dex', bytes: 2110052, sha256: '0decbbdf1525efd726c209acd914986126024fbfd881625c27d316d00f2fd639' },
  host: { name: 'lib/arm64-v8a/libmidas_bridge.so', bytes: 3877880, sha256: '06975fac9585a37b00875767bbff84fcf5dc27d17dc2491119b7a830a139e0f4' },
  guest: { name: 'assets/guest/libroomofprey1.arm32', bytes: 951498, sha256: 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930' },
});
const SURFACE = 'Lio/github/kimd0/modernroomofprey/MainActivity$GameSurface;';
const GEOMETRY = 'Lio/github/kimd0/modernroomofprey/FixedRenderGeometry;';
const LAMBDA3 = 'Lio/github/kimd0/modernroomofprey/MainActivity$GameSurface$$ExternalSyntheticLambda3;';
const JNI_NAME = 'Java_co_kr_eamobile_CletEntry_nativeTouchHandleEvent';
const HOST_JNI = 'Java_io_github_kimd0_modernroomofprey_NativeBridge_touch';
// Reviewed exact v6 DEX bodies (pack-1 classes.dex 0decbbdf...): gesture-gated
// onTouchEvent plus the FixedRenderGeometry math and the queueTouch chain.
const TOUCH_BODY = '080010000801110054023e005503420012143803ac0055033d003903a80055033c003803a40055033b003903a0003902040029009c006e104f0001000a031235335306007010b50000000f04390308007010b50000005c043900280655053900390503000f041305140013061300122738031400125833830300280f32430c001268338303002807337305001308150028050f04015828020168120933730400019a28056e104e0001000a0a337307006e10500001000a0b2802014b019c35bc4f00900d0a0c6e205100d1000a0e33680b00540f3a006e1049000f000a0f347f0300283632680b00540f3a006e204500ef000c0f390f0300282b6e205200d1000a0f6e10b90000000a066e30a100f2060a066e205300d1000a0d6e10b70000000a0f6e30a200d20f0a0d540f3a00335806006e204800ef00280824206b05d6000c056e304700ef05705eca0080d6d80c0c01130514001306130028b2334307005c0939006e10c70000000f04';
const GEOMETRY_INIT_BODY = '70102a0202003d032b003d0429003d0527003d0625005923280059242200592524005926230082338255a900030582448266a901040671200d0210000a0059202700c805c7531505003fc85359232500c806c764c854592426000e00220286001a03260e7020c50132002702';
const TOUCHX_BODY = '523024001211b110523228008222c82471200a0251000a058255c95452352500c75452332700c934874371200e0230000a03120471200a0234000a030f03';
const TOUCHY_BODY = '523023001211b110523222008222c82471200a0251000a058255c95452352600c75452332700c934874371200e0230000a03120471200a0234000a030f03';
const QUEUE_TOUCH_BODY = '22004c00076101720183019401a57606af0000006e20c80001000e00';
const LAMBDA3_INIT_BODY = '70102a0200005b013400590235005903360059043700590538000e00';
const LAMBDA3_RUN_BODY = '54403400524135005242360052433700524438006e54bd0010320e00';
const QUEUE_TOUCH_LAMBDA_BODY = '551042003800130055103d0039000f0055103f003800030028097140070132540e000d027020b60021000e00';
const CANCEL_BODY = '1200010154623a006e10490002000a0254633a0035211b006e204a0013000c021f026b054403020012144402020454643a006e20460014000a04130514007054ca005623d801010128de6e10440003005c6039000e00';
const GUEST_FUNCTIONS = Object.freeze({
  [JNI_NAME]: [0x65380, 84], handleCletEvent: [0x2ec74, 48], clsidAuthHandle: [0x2eb20, 340],
  onHandleEvent: [0x56964, 72], MainFrame_PointPress: [0x4d980, 40], MainFrame_PointRelease: [0x4d9a8, 40],
  MainFrame_PointElement: [0x4d9d0, 48], MainFrame_setTouchPoint: [0x4df0c, 60],
  MainFrame_initTouchPoint: [0x4df48, 52], MainFrame_ElementPointTime: [0x4dfdc, 56],
  MainFrame_setTouchPointTime: [0x4e140, 232], MainFrame_setTouchReleaseTime: [0x4e0c8, 120],
  GameFrame_checkTouchPoint: [0x3c700, 636], Cursor_forTouchMoveX: [0x31b3c, 124],
  Cursor_forTouchMoveY: [0x3109c, 124], Cursor_moveDirectX: [0x31b14, 40], Cursor_moveDirectY: [0x31074, 40],
});
const GUEST_GLOBALS = Object.freeze({ nBASE_PointPress: [0x8f588, 4], nBASE_PointRelease: [0x8f56c, 4] });
function dataRequest(value, keys, label) {
  assert.ok(value !== null && typeof value === 'object' && !Array.isArray(value), label);
  const prototype = Object.getPrototypeOf(value);
  assert.ok(prototype === Object.prototype || prototype === null, label + ' plain object prototype');
  const ownKeys = Reflect.ownKeys(value); assert.ok(ownKeys.every(key => typeof key === 'string'), label + ' no symbol keys');
  assert.deepEqual(ownKeys.sort(), [...keys].sort(), label + ' exact own keys');
  const descriptors = Object.getOwnPropertyDescriptors(value), result = {};
  for (const key of keys) {
    const descriptor = descriptors[key];
    assert.ok(descriptor && Object.hasOwn(descriptor, 'value') && !Object.hasOwn(descriptor, 'get') && !Object.hasOwn(descriptor, 'set'),
      label + ' own data descriptor: ' + key);
    // Capture each property once without invoking request getters. Subsequent
    // validation/argument construction never rereads the caller's object.
    result[key] = descriptor.value;
  }
  return result;
}
const freeze = value => { if (value !== null && typeof value === 'object') { for (const child of Object.values(value)) freeze(child); Object.freeze(value); } return value; };
function snapshot(bytes, maximum, label) {
  assert.ok(Buffer.isBuffer(bytes), label + ' Buffer required');
  assert.ok(!(bytes.buffer instanceof SharedArrayBuffer), label + ' shared memory refused');
  assert.ok(bytes.length > 0 && bytes.length <= maximum, label + ' bounded bytes');
  return Buffer.from(bytes);
}

// Exact defined-name ELF metadata, including section and mapped-byte bounds.
// Admission hashes are checked before this parser. No loader/relocation is run.
function symbols(bytes, bits, machine, wanted) {
  assert.equal(bytes.subarray(0, 7).toString('hex'), bits === 32 ? '7f454c46010101' : '7f454c46020101');
  const span = (at, size) => assert.ok(Number.isSafeInteger(at) && Number.isSafeInteger(size) && at >= 0 && size >= 0 && at + size <= bytes.length, 'ELF bounded range');
  const u16 = at => { span(at, 2); return bytes.readUInt16LE(at); };
  const u32 = at => { span(at, 4); return bytes.readUInt32LE(at); };
  const u64 = at => { span(at, 8); const n = Number(bytes.readBigUInt64LE(at)); assert.ok(Number.isSafeInteger(n), 'ELF64 safe integer'); return n; };
  assert.equal(u16(16), 3); assert.equal(u16(18), machine); assert.equal(u32(20), 1);
  const wide = bits === 64, phoff = wide ? u64(32) : u32(28), shoff = wide ? u64(40) : u32(32);
  const phsize = u16(wide ? 54 : 42), phnum = u16(wide ? 56 : 44), shsize = u16(wide ? 58 : 46), shnum = u16(wide ? 60 : 48);
  assert.equal(phsize, wide ? 56 : 32); assert.equal(shsize, wide ? 64 : 40);
  assert.ok(phnum > 0 && phnum <= 128 && shnum > 0 && shnum <= 1024, 'Ordinary bounded ELF tables');
  span(phoff, phsize * phnum); span(shoff, shsize * shnum);
  const loads = Array.from({ length: phnum }, (_, i) => { const at = phoff + i * phsize;
    const p = { type: u32(at), flags: u32(at + (wide ? 4 : 24)), offset: wide ? u64(at + 8) : u32(at + 4),
      address: wide ? u64(at + 16) : u32(at + 8), bytes: wide ? u64(at + 32) : u32(at + 16), memory: wide ? u64(at + 40) : u32(at + 20) };
    span(p.offset, p.bytes); assert.ok(p.bytes <= p.memory); return p;
  }).filter(p => p.type === 1);
  const sections = Array.from({ length: shnum }, (_, i) => { const at = shoff + i * shsize;
    const s = { type: u32(at + 4), flags: wide ? u64(at + 8) : u32(at + 8), address: wide ? u64(at + 16) : u32(at + 12),
      offset: wide ? u64(at + 24) : u32(at + 16), size: wide ? u64(at + 32) : u32(at + 20),
      link: u32(at + (wide ? 40 : 24)), stride: wide ? u64(at + 56) : u32(at + 36) };
    if (s.type !== 8) span(s.offset, s.size); return s;
  });
  const found = new Map(); let count = 0;
  for (const table of sections.filter(s => s.type === 2 || s.type === 11)) {
    assert.equal(table.stride, wide ? 24 : 16); assert.equal(table.size % table.stride, 0);
    assert.ok(table.link > 0 && table.link < sections.length); const strings = sections[table.link]; assert.equal(strings.type, 3);
    const seen = new Set(); count += table.size / table.stride; assert.ok(count <= 100000, 'Bounded symbol census');
    for (let at = table.offset; at < table.offset + table.size; at += table.stride) {
      const nameOffset = u32(at); assert.ok(nameOffset < strings.size); const begin = strings.offset + nameOffset, end = bytes.indexOf(0, begin);
      assert.ok(end >= begin && end < strings.offset + strings.size && end - begin <= 2048);
      const name = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(begin, end));
      const section = u16(at + (wide ? 6 : 14)); if (!wanted.has(name) || section === 0 || section >= 0xff00) continue;
      assert.ok(section < sections.length && !seen.has(name), 'Unique defined required symbol'); seen.add(name);
      const r = { offset: wide ? u64(at + 8) : u32(at + 4), size: wide ? u64(at + 16) : u32(at + 8),
        type: bytes[at + (wide ? 4 : 12)] & 15, binding: bytes[at + (wide ? 4 : 12)] >>> 4,
        visibility: bytes[at + (wide ? 5 : 13)], section_index: section };
      if (found.has(name)) assert.deepEqual(found.get(name), r, 'Exact cross-table symbol agreement'); else found.set(name, r);
    }
  }
  const out = {};
  for (const name of wanted) {
    const r = found.get(name); assert.ok(r, 'Missing original defined symbol ' + name);
    const code = r.type === 2, section = sections[r.section_index], offset = code && !wide ? r.offset & ~1 : r.offset;
    assert.ok(r.size > 0 && offset >= section.address && offset + r.size <= section.address + section.size);
    assert.ok(section.flags & 2, 'Required ALLOC symbol');
    assert.ok(loads.some(p => offset >= p.address && offset + r.size <= p.address + p.memory && (p.flags & (code ? 1 : 2))), 'Mapped symbol permissions');
    if (code) { assert.equal(section.type, 1); assert.ok(section.flags & 4);
      assert.ok(loads.some(p => offset >= p.address && offset + r.size <= p.address + p.bytes
        && p.offset + offset - p.address === section.offset + offset - section.address), 'Code section equals mapped file bytes'); }
    out[name] = { ...r, address: (wide ? 0 : BASE) + r.offset, code_offset: offset, thumb: !wide && code && Boolean(r.offset & 1) };
  }
  return out;
}

function deriveJava(dex, table) {
  const specs = [
    [159, GEOMETRY, '<init>', 'V', ['I', 'I', 'I', 'I'], 65536, 247340, 7, 5, GEOMETRY_INIT_BODY],
    [161, GEOMETRY, 'touchX', 'I', ['F', 'I'], 0, 247032, 6, 3, TOUCHX_BODY],
    [162, GEOMETRY, 'touchY', 'I', ['F', 'I'], 0, 247112, 6, 3, TOUCHY_BODY],
    [175, LAMBDA3, '<init>', 'V', [SURFACE, 'I', 'I', 'I', 'I'], 69633, 247840, 6, 6, LAMBDA3_INIT_BODY],
    [176, LAMBDA3, 'run', 'V', [], 17, 247884, 5, 1, LAMBDA3_RUN_BODY],
    [181, SURFACE, 'cancelActiveTouches', 'V', [], 2, 248528, 7, 1, CANCEL_BODY],
    [189, SURFACE, 'lambda$queueTouch$3$io-github-kimd0-modernroomofprey-MainActivity$GameSurface', 'V', ['I', 'I', 'I', 'I'], 4096, 249592, 6, 5, QUEUE_TOUCH_LAMBDA_BODY],
    [197, SURFACE, 'onTouchEvent', 'Z', ['Landroid/view/MotionEvent;'], 1, 247928, 18, 2, TOUCH_BODY],
    [202, SURFACE, 'queueTouch', 'V', ['I', 'I', 'I', 'I'], 2, 250360, 11, 5, QUEUE_TOUCH_BODY],
    [263, 'Lio/github/kimd0/modernroomofprey/NativeBridge;', 'touch', 'V', ['I', 'I', 'I', 'I'], 264, 0, 0, 0, ''],
  ];
  const methods = specs.map(([id, owner, name, returns, parameters, access, code, registers, ins, hex]) => {
    const matches = table.definitions.filter(m => m.id === id); assert.equal(matches.length, 1); const m = matches[0];
    assert.deepEqual({ id: m.id, owner: m.owner, name: m.name, returns: m.returns, parameters: m.parameters, access: m.access, code: m.code,
      registers: m.registers, ins: m.ins }, { id, owner, name, returns, parameters, access, code, registers, ins });
    const raw = code ? dex.subarray(code + 16, code + 16 + m.units.length * 2) : Buffer.alloc(0);
    assert.equal(raw.toString('hex'), hex, 'Reviewed exact DEX method body ' + id);
    return { id, owner, name, returns, parameters, access, code_offset: code, registers, incoming_words: ins,
      units: [...m.units], body: { offset: code ? code + 16 : 0, bytes: raw.length, sha256: sha(raw), hex } };
  });
  const fields = [[52, LAMBDA3, 'Lio/github/kimd0/modernroomofprey/MainActivity$GameSurface;', 'f$0'],
    [53, LAMBDA3, 'I', 'f$1'], [54, LAMBDA3, 'I', 'f$2'], [55, LAMBDA3, 'I', 'f$3'], [56, LAMBDA3, 'I', 'f$4'],
    [57, SURFACE, 'Z', 'acceptingGesture'], [58, SURFACE, 'Landroid/util/SparseArray;', 'activeTouches'],
    [59, SURFACE, 'Z', 'activityPauseRequested'], [60, SURFACE, 'Z', 'bufferReady'], [61, SURFACE, 'Z', 'failed'],
    [62, SURFACE, 'Lio/github/kimd0/modernroomofprey/FixedRenderGeometry;', 'geometry'], [63, SURFACE, 'Z', 'guestPaused'],
    [64, SURFACE, 'Z', 'guestResumeRequested'], [65, SURFACE, 'Z', 'nativeCreated'], [66, SURFACE, 'Z', 'started'],
    [34, GEOMETRY, 'I', 'height'], [35, GEOMETRY, 'I', 'logicalHeight'], [36, GEOMETRY, 'I', 'logicalWidth'],
    [37, GEOMETRY, 'F', 'marginX'], [38, GEOMETRY, 'F', 'marginY'], [39, GEOMETRY, 'F', 'scale'], [40, GEOMETRY, 'I', 'width']]
    .map(([id, owner, type, name]) => { const actual = table.fields[id]; assert.deepEqual(actual, { id, owner, type, name }); return actual; });
  const refs = [[78, 'Landroid/view/MotionEvent;', 'getActionIndex', 'I', []], [79, 'Landroid/view/MotionEvent;', 'getActionMasked', 'I', []],
    [80, 'Landroid/view/MotionEvent;', 'getPointerCount', 'I', []], [81, 'Landroid/view/MotionEvent;', 'getPointerId', 'I', ['I']],
    [82, 'Landroid/view/MotionEvent;', 'getX', 'F', ['I']], [83, 'Landroid/view/MotionEvent;', 'getY', 'F', ['I']],
    [200, SURFACE, 'queueEvent', 'V', ['Ljava/lang/Runnable;']], [522, 'Ljava/lang/Math;', 'max', 'I', ['I', 'I']],
    [524, 'Ljava/lang/Math;', 'min', 'D', ['D', 'D']], [525, 'Ljava/lang/Math;', 'min', 'F', ['F', 'F']],
    [526, 'Ljava/lang/Math;', 'min', 'I', ['I', 'I']], [535, 'Ljava/lang/Math;', 'round', 'J', ['D']]]
    .map(([id, owner, name, returns, parameters]) => { const actual = table.methods[id]; assert.deepEqual(actual, { id, owner, name, returns, parameters }); return actual; });
  return { methods, fields, invoked_methods: refs,
    gates: { method_id: 197, code_units: [6, 9, 11, 13, 15, 17, 19, 21, 23],
      expression: 'started && !failed && bufferReady && !activityPauseRequested && geometry != null' },
    events: { method_id: 197, code_units: [51, 53, 55, 56, 58, 59, 62, 64, 65, 68, 70, 73, 74, 76],
      action_to_event: { 0: 19, 5: 19, 1: 20, 6: 20, 2: 21 },
      cancel_action: 'CANCEL(3) runs cancelActiveTouches: UP(20) at the last tracked point per active id, then consumes',
      other_actions: 'consumed without NativeBridge.touch',
      move_pointer_rule: 'MOVE starts at index 0 across getPointerCount; DOWN is capped at two tracked ids; other admitted actions use getActionIndex and require a tracked id' },
    coordinates: { geometry_init_id: 159, touch_method_id: 197, logical: [240, 400], clamp: [[0, 239], [0, 399]],
      init_code_units: [19, 20, 21, 23, 24, 25, 27, 30, 31, 33, 34, 35, 37, 38, 40, 41, 42, 43],
      touchx_code_units: [0, 2, 3, 4, 6, 7, 8, 11, 12, 13, 14, 16, 17, 19, 20, 21, 24, 25, 26, 29, 30],
      scale: 'float32 min(float32(width/240), float32(height/400))',
      margins: ['float32((width-float32(240*scale))/2)', 'float32((height-float32(400*scale))/2)'],
      mapping: ['clamp(truncateToJavaInt(float32(float32(float32(rawX*width)/float32(max(1,viewW))-marginX)/scale)),0,239)',
        'clamp(truncateToJavaInt(float32(float32(float32(rawY*height)/float32(max(1,viewH))-marginY)/scale)),0,399)'] },
    queued_chain: { constructor: 175, runnable: 176, lambda: 189, native: 263, argument_order: ['event', 'x', 'y', 'pointerId'],
      enqueue_method: 200, execution_observed: false,
      execution_gates: 'started && !failed && !guestPaused at lambda$queueTouch$3; the activity-pause request gates entry, not delivery' } };
}

function deriveArm(guestBytes, hostBytes, native, host) {
  const guestSymbols = symbols(guestBytes, 32, 40, new Set([...Object.keys(GUEST_FUNCTIONS), ...Object.keys(GUEST_GLOBALS)]));
  for (const [name, [offset, size]] of Object.entries(GUEST_FUNCTIONS)) {
    const s = guestSymbols[name]; assert.equal(s.type, 2); assert.equal(s.offset, offset); assert.equal(s.size, size); assert.equal(s.thumb, false);
  }
  for (const [name, [offset, size]] of Object.entries(GUEST_GLOBALS)) {
    const s = guestSymbols[name]; assert.equal(s.type, 1); assert.equal(s.offset, offset); assert.equal(s.size, size);
  }
  const hostSymbols = symbols(hostBytes, 64, 183, new Set([HOST_JNI]));
  assert.equal(hostSymbols[HOST_JNI].offset, 0x1a8948); assert.equal(hostSymbols[HOST_JNI].size, 228); assert.equal(hostSymbols[HOST_JNI].type, 2);
  const gw = a => native.read(a, 4).readUInt32LE(), hw = a => host.read(a, 4).readUInt32LE();
  const branch = (reader, address, target, arm64 = false, link = false) => {
    const word = reader(address); assert.equal(arm64 ? (word >>> 26) & 31 : (word >>> 25) & 7, 5);
    assert.equal(arm64 ? Boolean(word >>> 31) : Boolean(word & 0x01000000), link);
    const observed = arm64 ? address + ((word & 0x03ffffff) << 6 >> 4) : (address + 8 + ((word & 0xffffff) << 8 >> 6)) >>> 0;
    assert.equal(observed, target, 'Instruction branch bound to original target'); return { address, word, target, link, condition: arm64 ? 'AL' : word >>> 28 };
  };
  const guestBranches = [[0x653a8, 0x1c758, true], [0x653bc, guestSymbols.handleCletEvent.offset, true], [0x653c8, 0x1c92c, false],
    [0x2eca0, guestSymbols.clsidAuthHandle.offset, false], [0x2ec54, guestSymbols.onHandleEvent.offset, false],
    [0x5699c, guestSymbols.MainFrame_PointPress.offset, false], [0x569a8, guestSymbols.MainFrame_PointRelease.offset, false],
    [0x4e004, guestSymbols.MainFrame_PointElement.offset, false], [0x3c844, guestSymbols.Cursor_forTouchMoveY.offset, true],
    [0x3c854, guestSymbols.Cursor_forTouchMoveX.offset, true], [0x31104, guestSymbols.Cursor_moveDirectY.offset, true],
    [0x31ba4, guestSymbols.Cursor_moveDirectX.offset, true]].map(([a, t, l]) => branch(gw, a, t, false, l));
  const guestWords = [[0x65384, 0xe92d41f0], [0x65388, 0xe1a07002], [0x65394, 0xe59d6018], [0x6539c, 0xe59d501c],
    [0x653a0, 0xe1a08003], [0x653ac, 0xe1a00007], [0x653b0, 0xe1a01008], [0x653b4, 0xe1a02006], [0x653b8, 0xe1a03005],
    [0x56964, 0xe3500013], [0x5696c, 0xe3500014], [0x56974, 0xe3500002], [0x5697c, 0xe3500003], [0x56980, 0x112fff1e],
    [0x56994, 0xe1a00001], [0x56998, 0xe1a01002], [0x569a0, 0xe1a00001], [0x569a4, 0xe1a01002],
    [0x3c864, 0xe3e00004], [0x3c870, 0xe593f000]].map(([address, expected]) => { assert.equal(gw(address), expected); return { address, word: expected }; });
  const hostBranches = [[0x1a89a8, 0x1aaca4], [0x1aacf0, 0x1a9f94], [0x1afe0c, 0x1b17b4], [0x1aa0c0, 0x1ac86c]]
    .map(([a, t]) => branch(hw, a, t, true, true));
  const hostWords = [[0x1a895c, 0x2a0503f4], [0x1a8960, 0x2a0403f5], [0x1a8964, 0x2a0303f6], [0x1a8968, 0x2a0203f7],
    [0x1a8984, 0xb4000140], [0x1a8990, 0x7100051f], [0x1a8994, 0x540000c1],
    [0x1a8998, 0x2a1703e1], [0x1a899c, 0x2a1603e2], [0x1a89a0, 0x2a1503e3], [0x1a89a4, 0x2a1403e4],
    [0x1aacb8, 0xd0fffc09], [0x1aacc0, 0xfd468d20], [0x1aacd0, 0x29010be1], [0x1aacd4, 0x290213e3],
    [0x1aacd8, 0x910003e3], [0x1aacdc, 0x528000c4], [0x1aace0, 0xb9403502], [0x1aace4, 0x91034100], [0x1aacec, 0xfd0003e0],
    [0x1afe08, 0x52800682], [0x1afe10, 0xb9003780], [0x1a9fb8, 0xaa0403f6], [0x1a9fbc, 0xaa0303f5], [0x1a9fdc, 0xb900bfe2],
    [0x1aa034, 0xf10016df], [0x1aa084, 0xb87c7ab7], [0x1aa090, 0xb83c7817], [0x1aa0a8, 0xd10012db],
    [0x1aa0b0, 0x910042b5], [0x1aa0b4, 0xb84046a2], [0x1aa0bc, 0x2a1603e1], [0x1aa0dc, 0xb9003418], [0x1aa100, 0xb9003c15]]
    .map(([address, expected]) => { assert.equal(hw(address), expected, 'Reviewed host word ' + address.toString(16)); return { address, word: expected }; });
  const adrp = hw(0x1afdfc), add = hw(0x1afe00); assert.equal((adrp & 0x9f000000) >>> 0, 0x90000000); assert.equal((add & 0xffc00000) >>> 0, 0x91000000);
  assert.equal(adrp & 31, (add >>> 5) & 31); const immediate = (((adrp >>> 5 & 0x7ffff) * 4 + (adrp >>> 29 & 3)) << 11 >> 11);
  const stringAddress = (0x1afdfc & ~4095) + immediate * 4096 + (add >>> 10 & 4095);
  assert.equal(host.read(stringAddress, JNI_NAME.length + 1).toString('ascii'), JNI_NAME + '\0');
  const constant = host.read(0x12cd18, 8); assert.equal(constant.toString('hex'), '0040003000000000');
  const span = (read, address, size) => { const bytes = read(address, size); return { address, bytes: size, sha256: sha(bytes), hex: bytes.toString('hex') }; };
  return { guest_symbols: guestSymbols, host_symbols: hostSymbols, guest_words: guestWords, guest_branches: guestBranches, host_words: hostWords, host_branches: hostBranches,
    guest_spans: Object.entries(GUEST_FUNCTIONS).map(([name]) => ({ name, ...span(native.read, guestSymbols[name].code_offset, guestSymbols[name].size) })),
    host_spans: [[0x1a8948, 228], [0x1aaca4, 112], [0x1afdfc, 28], [0x1a9f94, 0x1d4]].map(([a, n]) => span(host.read, a, n)),
    guest_export_lookup: { string_address: stringAddress, name: JNI_NAME, slot: 0x34, store_address: 0x1afe10, load_address: 0x1aace0,
      name_bytes: span(host.read, stringAddress, JNI_NAME.length + 1) },
    jni_arguments: { count: 6, env: constant.readUInt32LE(0), receiver: constant.readUInt32LE(4), order: ['env', 'receiver', 'event', 'x', 'y', 'pointerId'],
      constant: span(host.read, 0x12cd18, 8), host_to_guest: 'first four u32 to r0-r3; remaining u32 to guest stack',
      guest_entry: { event: 'r2', x: 'r3', y: 'entry sp[0]', pointerId: 'entry sp[4]', push_bytes_before_stack_read: 24 },
      handleCletEvent_arguments: ['event', 'x', 'y', 'pointerId'] },
    dispatch: { bridge_gate: 'bridge instance non-null and byte at 0x3ba238 equals 1',
      guest_gate: 'clsidAuthHandle requires active class 1; class5/IME branch and system input gate remain original',
      event19: 'MainFrame_PointPress(x,y) dispatches actual nBASE_PointPress callback',
      event20: 'MainFrame_PointRelease(x,y) dispatches actual nBASE_PointRelease callback',
      event21: 'onHandleEvent compares 19/20/2/3 and returns for 21; no move callback in this owner path',
      room_world: 'GameFrame_checkTouchPoint -> Cursor_forTouchMoveY -> Cursor_forTouchMoveX -> actual owner key(-5); geometry/HUD/object gates precede this branch' } };
}

/** Explicit byte request; imports parsers lazily, never imports a game runner. */
export async function deriveNormalTouchContract(apkBytes) {
  const apk = snapshot(apkBytes, MAX_APK, 'APK'); assert.equal(sha(apk), APK_SHA, 'Exact admitted original APK');
  const [{ readPack1ApkMember }, { readDexMembers, readArm64Host }, { readReviewedNative }] = await Promise.all([
    import('./rop1-opening-resource-fast-audit.mjs'), import('./rop1-mini-lifecycle-fast-audit.mjs'), import('./rop1-minigame-fast-audit.mjs'),
  ]);
  const members = Object.fromEntries(Object.entries(MEMBERS).map(([role, pin]) => { const bytes = readPack1ApkMember(apk, pin.name);
    assert.equal(bytes.length, pin.bytes); assert.equal(sha(bytes), pin.sha256); return [role, bytes]; }));
  const java = deriveJava(members.dex, readDexMembers(members.dex)), arm = deriveArm(members.guest, members.host,
    readReviewedNative(members.guest), readArm64Host(members.host));
  const result = freeze({ schema: 'rop1-normal-public-touch-contract-v1', status: 'SOURCE_DERIVED_NOT_EXECUTED',
    source: { apk: { bytes: apk.length, sha256: APK_SHA }, members: Object.values(MEMBERS).map(pin => ({ ...pin })) }, java, arm,
    execution: { dex: 0, host: 0, guest: 0, touch: 0, game: 0, canvas: 0, fingerprint: 0 },
    not_checked: ['actual OS/Java event delivery, queued callback execution and runtime input gates', 'actual touch owner, heap lineage, earned state, minigame entry/success/ACK/reentry',
      'historical Cursor_moveDirectX/Y + Cursor_doingOkKey route equivalence to public touch', 'normal route admission, graphics/parity and whole ROP1 scope'],
    normal_route: 'NOT_PROVEN', historical_cursor_equivalence: 'NOT_PROVEN' });
  branded.add(result); return result;
}

/** JSON is checked only by independently rederiving it from the admitted APK. */
export async function verifyNormalTouchContract(value, apkBytes) {
  const derived = await deriveNormalTouchContract(apkBytes); assert.deepEqual(value, derived, 'Saved contract equals independently derived source bytes'); return derived;
}

/** Finite logical argument plan only, not authorization or an executed input. */
export function planNormalTouchCall(contract, input) {
  assert.ok(branded.has(contract), 'Live byte-derived contract required; supplied certificate is not authority');
  input = dataRequest(input, ['event', 'x', 'y', 'pointerId'], 'Touch plan');
  for (const [name, minimum, maximum] of [['event', 19, 21], ['x', 0, 239], ['y', 0, 399], ['pointerId', 0, 0x7fffffff]]) {
    assert.ok(Number.isInteger(input[name]) && input[name] >= minimum && input[name] <= maximum, 'Strict logical ' + name + ' bounds');
  }
  return freeze({ schema: 'rop1-normal-public-touch-call-plan-v1', status: 'SOURCE_ARGUMENT_PLAN_NOT_EXECUTED',
    symbol: JNI_NAME, address: contract.arm.guest_symbols[JNI_NAME].address,
    args: [contract.arm.jni_arguments.env, contract.arm.jni_arguments.receiver, input.event, input.x, input.y, input.pointerId],
    source: contract.source, provenance: { method_id: 263, host_helper: 0x1aaca4, guest_export_slot: 0x34,
      guest_jni_call: 0x653bc, java_coordinates_observed: false, runtime_gates_observed: false },
    executed: false, execution_authorized: false, normal_route: 'NOT_PROVEN', historical_cursor_equivalence: 'NOT_PROVEN' });
}

/** File access occurs only on this explicit describe request; no output writes. */
export async function describeNormalTouchContract(options) {
  options = dataRequest(options, ['apkPath'], 'Describe options'); assert.ok(typeof options.apkPath === 'string' && options.apkPath.length > 0 && options.apkPath.length <= 4096 && !options.apkPath.includes('\0'));
  const path = resolve(options.apkPath), beforeStat = statSync(path); assert.ok(beforeStat.isFile() && beforeStat.size > 0 && beforeStat.size <= MAX_APK, 'Bounded APK file');
  const before = readFileSync(path); assert.equal(before.length, beforeStat.size); const contract = await deriveNormalTouchContract(before);
  const afterStat = statSync(path); assert.ok(afterStat.isFile()); const after = readFileSync(path);
  assert.equal(afterStat.size, beforeStat.size); assert.deepEqual(after, before, 'APK source bookends identical');
  return freeze({ schema: 'rop1-normal-public-touch-description-v1', status: 'SOURCE_SEALED_NOT_EXECUTED',
    apk_path: path, before: { bytes: before.length, sha256: sha(before) }, after: { bytes: after.length, sha256: sha(after) }, source_unchanged: true, contract });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assert.deepEqual(process.argv.slice(2, 3), ['--describe']); assert.equal(process.argv[3], '--apk'); assert.equal(process.argv.length, 5);
    process.stdout.write(JSON.stringify(await describeNormalTouchContract({ apkPath: process.argv[4] })) + '\n');
  } catch (error) { process.stderr.write(JSON.stringify({ status: 'INCOMPLETE', code: 'TOUCH_SOURCE_CONTRACT_REJECTED', message: String(error?.message ?? error), executed: 0 }) + '\n'); process.exitCode = 1; }
}
