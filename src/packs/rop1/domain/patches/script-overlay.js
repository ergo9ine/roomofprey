// @ts-check
/**
 * Pack 1 declarative script/bytecode overlay tables (E2 G3 / E4 S5 / E14 PERF-14).
 *
 * Extracted from `src/packs/rop1/application/vm.js` (L329–L2423 + L7367–L7375) so Phase 2B
 * (`createEventVmCore()`) can wire all Pack 1 condition-table AST patches,
 * corrected instruction sites, side effects, synthetic functions, and choice
 * label corrections through `PatchPolicy` with O(1) Map lookup.
 *
 * Pure ES2022 module: frozen tables, zero DOM / Node / I/O dependencies.
 */

import { getActivePatchPolicy } from './policy.js';

const SCRIPT_STATE_CHANNELS = Object.freeze(['state']);
const SCRIPT_STATE_PATHS = Object.freeze(['state']);
const SCRIPT_VISUAL_CHANNELS = Object.freeze(['visual']);
const SCRIPT_VISUAL_PATHS = Object.freeze(['visual.framebuffer', 'visual.draws']);
const SCRIPT_STATE_VISUAL_CHANNELS = Object.freeze(['state', 'visual']);
const SCRIPT_STATE_VISUAL_PATHS = Object.freeze(['state', 'visual.framebuffer', 'visual.draws']);

/**
 * Approved pack-1 condition-table corrections (round 21, ROP1-B167..B178).
 * The shipped VFS chunks in public/assets/maps.json are byte-equal to the APK
 * and are never edited; the parsed AST is normalized here for pack 1 only,
 * the same way loadFunctionChunk patches function chunks. Every patch first
 * checks that the whole chunk is byte-identical to the shipped asset it was
 * derived from (PACK1_CONDITION_HEX), then checks the exact shipped branch
 * table (condition codes, operands and function ids in file order) so a
 * different asset is left untouched.
 */
/**
 * @typedef {object} ScriptConditionNode
 * @property {string} kind
 * @property {number} code
 * @property {Uint8Array} operands
 * @property {boolean} [ifAbsent]
 */

/**
 * @typedef {object} Pack1ConditionPatch
 * @property {number} mapId
 * @property {number} chunkId
 * @property {string} approvedId
 * @property {(nodes: any[]) => void} apply
 */

/**
 * @param {number} code
 * @param {Iterable<number>} operands
 * @returns {ScriptConditionNode}
 */
function conditionNode(code, operands) {
  return { kind: 'cond', code, operands: Uint8Array.from(operands) };
}

/**
 * @param {any[]} branch
 * @returns {string}
 */
function conditionSignature(branch) {
  return branch.map((node) => {
    if (node.kind === 'func') return `f${node.id}`;
    if (node.kind === 'cond') return `c${node.code}[${Array.from(node.operands).join(',')}]`;
    return '?';
  }).join(' ');
}

/**
 * @param {{ kind?: string, branches: any[][] }} node
 * @param {string[]} signatures
 * @returns {boolean}
 */
function branchTableMatches(node, signatures) {
  return node?.kind === 'branch' && node.branches.length === signatures.length
    && node.branches.every((branch, index) => conditionSignature(branch) === signatures[index]);
}

/**
 * @param {Iterable<number>} bytes
 * @returns {string}
 */
function bytesToHex(bytes) {
  let hex = '';
  for (const byte of bytes) hex += byte.toString(16).padStart(2, '0');
  return hex;
}

/**
 * Wrap a bare shipped function stream (the only node) as the B202 two-arm
 * table: COND 6(1) -> wrongFn first, then the shipped stream. Used by the
 * Approved ROP1-B222/B223 corrections below; the guard is the caller's.
 */
/**
 * @param {any[]} nodes
 * @param {number} wrongFn
 * @returns {boolean}
 */
function wrapBareStreamWithItemGuard(nodes, wrongFn) {
  if (nodes.length !== 1 || nodes[0]?.kind !== 'func') return false;
  const target = nodes[0];
  nodes.length = 0;
  nodes.push({
    kind: 'branch',
    offset: 0,
    byteOffset: 0,
    count: 2,
    branchCount: 2,
    branches: [
      [conditionNode(6, [1]), { kind: 'func', id: wrongFn }],
      [{ kind: 'func', id: target.id, offset: target.offset, byteOffset: target.byteOffset }],
    ],
  });
  return true;
}

/** Insert COND 6(1) -> wrongFn as the first alternative of a shipped table. */
/**
 * @param {any} table
 * @param {number} wrongFn
 * @returns {boolean}
 */
function prependItemGuard(table, wrongFn) {
  if (table?.kind !== 'branch') return false;
  table.branches.unshift([conditionNode(6, [1]), { kind: 'func', id: wrongFn }]);
  return true;
}

// Approved ROP1-B272 (S02-06): these maps ship no wrong-item function, so the
// port synthesizes o37(255, 250) playing the standard line on load time.
export const SYNTHETIC_WRONG_ITEM_FUNC_ID = 90;
export const SYNTHETIC_WRONG_ITEM_TEXT_ID = 250;
export const SYNTHETIC_WRONG_ITEM_TEXT = '}별다른 반응을 얻을 수 없었다.&';
export const SYNTHETIC_WRONG_ITEM_HEX = '25fffa';
export const SYNTHETIC_WRONG_ITEM_MAPS = new Set([18, 23, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49]);

/**
 * @param {number} mapId
 * @param {number} funcId
 * @returns {boolean}
 */
export function isSyntheticWrongItem(mapId, funcId) {
  return SYNTHETIC_WRONG_ITEM_MAPS.has(mapId) && funcId === SYNTHETIC_WRONG_ITEM_FUNC_ID;
}

// Approved ROP1-B270 (S02-04): Map 3 chunk 0 re-hides zone 4 whenever switch
// 18 is on, independently of the shipped 4-arm table. The port synthesizes
// o33(6, 4, 0) (EventMgr_setObjScript 0x384ac -> Objects_setShow 0x5a5d4,
// kind 6 = zone, index 4 hidden) under the same synthetic id 90; Map 3 ships
// only functions 0..31, so the id collides nowhere.
export const SYNTHETIC_ZONE_HIDE_FUNC_ID = 90;
export const SYNTHETIC_ZONE_HIDE_HEX = '21060400';

/**
 * @param {number} mapId
 * @param {number} funcId
 * @returns {boolean}
 */
export function isSyntheticZoneHide(mapId, funcId) {
  return mapId === 3 && funcId === SYNTHETIC_ZONE_HIDE_FUNC_ID;
}

// Approved ROP1-B277 (S02-02): Map 1's completed-cabinet arm (c11(10) on
// event 9) reuses the bookshelf function F16, whose o2(165,86) scrolls the
// camera to the bookshelf (camera x 9) while every other cabinet line uses
// o2(98,87) (camera x 0). The port synthesizes F16 with the cabinet target
// (02 62 00 57 00 25 ff 17) under the same synthetic id 90; Map 1 ships only
// functions 0..32, so the id collides nowhere.
export const SYNTHETIC_CABINET_FUNC_ID = 90;
export const SYNTHETIC_CABINET_HEX = '026200570025ff17';

/**
 * @param {number} mapId
 * @param {number} funcId
 * @returns {boolean}
 */
export function isSyntheticCabinet(mapId, funcId) {
  return mapId === 1 && funcId === SYNTHETIC_CABINET_FUNC_ID;
}

/**
 * @param {number} mapId
 * @param {number} funcId
 * @param {unknown} [policy]
 * @returns {string | null}
 */
export function syntheticFunctionHex(mapId, funcId, policy = null) {
  const active = /** @type {ReturnType<typeof getActivePatchPolicy>} */ (policy ?? getActivePatchPolicy());
  if (active.isStrictOriginal) return null;
  if (isSyntheticWrongItem(mapId, funcId) && active.isEnabled('ROP1-B272')) {
    active.patchFired({
      id: 'ROP1-B272',
      site: 'script.syntheticFunction',
      detail: Object.freeze({ mapId, funcId, kind: 'wrong-item' }),
      channels: SCRIPT_STATE_VISUAL_CHANNELS,
      paths: SCRIPT_STATE_VISUAL_PATHS,
    });
    return SYNTHETIC_WRONG_ITEM_HEX;
  }
  if (isSyntheticZoneHide(mapId, funcId) && active.isEnabled('ROP1-B270')) {
    active.patchFired({
      id: 'ROP1-B270',
      site: 'script.syntheticFunction',
      detail: Object.freeze({ mapId, funcId, kind: 'zone-hide' }),
      channels: SCRIPT_STATE_CHANNELS,
      paths: SCRIPT_STATE_PATHS,
    });
    return SYNTHETIC_ZONE_HIDE_HEX;
  }
  if (isSyntheticCabinet(mapId, funcId) && active.isEnabled('ROP1-B277')) {
    active.patchFired({
      id: 'ROP1-B277',
      site: 'script.syntheticFunction',
      detail: Object.freeze({ mapId, funcId, kind: 'cabinet-camera' }),
      channels: SCRIPT_STATE_VISUAL_CHANNELS,
      paths: SCRIPT_STATE_VISUAL_PATHS,
    });
    return SYNTHETIC_CABINET_HEX;
  }
  return null;
}

/**
 * Exact shipped condition chunks the corrections below were derived from
 * (public/assets/maps.json, byte-equal to the APK VFS). A correction is only
 * applied when the complete chunk bytes match; the branch-table guards inside
 * each patch are a second, structural check.
 */
export const PACK1_CONDITION_HEX = /** @type {Readonly<Record<string, string>>} */ (Object.freeze({
  '0:2': 'ff07050b0b09050301f304ffff04f3010203f801f000f50105f701f3010203f801f00006f3010203f801f00007f302ffff08f701090a',
  '0:8': '10',
  '1:3': 'ff03050501f3090a0b07f801f0070809',
  '1:6': 'ff020501f307ffff0d0e',
  '1:7': 'ff020501f307ffff0d0e',
  '1:9': 'ff09050907050907050301f30affff10f801f701f501f00611f801f501f00612f801f00613f801f701f501f00514f801f501f00515f801f00516f8010a17',
  '1:10': '18',
  '1:16': '1e',
  '2:0': 'fc000e5dfc010732fe0202fba0007e000c1204fb440064001f0905fb3d008400260b06fa0e06ff06050505050301f327ffff00f310ffff01f30effff02f30cffff03f7010405',
  '2:3': 'ff0405070501f310ffff07f801f701f00808f801f008090a',
  '2:4': 'ff03050501f30effff0bf30dffff0c0d',
  '2:5': '0e',
  '2:6': '0f',
  '2:7': 'ff020505f30fffff10f30effff11',
  '3:0': 'ff0405070301f311121300f701f39fffff01f7010201fe0102fc001c3bfb01005900102804fb030028002e2305fb22006d00121206fb1c0084001b1207fb710002002d3f08fb6c0048001d0e09fb6f0073001c150afb71009f001d2d0bfbd500160019500cfb2c00500020180efb28000c002d1f11',
  '3:3': 'ff03050501f316ffff04f31213140506',
  '3:6': 'ff06050b09050301f312ffff0af801f701f31114fff00c0bf801f31114fff00c0cf801f00c0df801070e',
  '3:16': 'f10119',
  '3:17': 'ff050507050301f311ffff1af801f00bf5021bf801f00b1cf801071d',
  '3:18': 'ff03070507f101f31213ff1ef101f80107f101f312ffff1f',
  '4:3': 'ff03050501f31dffff07f31affff0809',
  '4:9': 'ff05050b090301f31affff16f701f319fffff801f01017f319fffff801f01018f8010a19',
  '4:11': '1a',
  '4:12': '1b',
  '4:13': '1c',
  '4:14': '1d',
  '4:15': '1e',
  '4:16': 'ff08050b090507050301f31affff16f701f319fffff801f01017f319fffff801f01018f319ffff19f801f00ff5071ff801f00f20f8010a21',
  '5:2': 'ff020703f101f325ffff05f10106',
  '5:12': 'ff0405050305f324ffff1bf801f0111cf80107f322ffff1d',
  '5:13': 'ff050305050501f80107f325ffff08f321ffff1ef320ffff111f',
  '5:16': 'ff020703f801f101f00c23f10124',
  '7:3': '0a',
  '7:10': 'ff0405050301f329ffff15f801f00c16f8011217',
  '8:4': 'ff0405050301f32affff08f801f01304f801090a',
  '9:4': 'ff0405050301f32bffff0af801f01507f8010b0c',
  '10:4': 'ff0405050301f32cffff09f801f01705f8010a0b',
  '11:4': 'ff0405050301f32dffff06f801f01603f8010708',
  '12:4': 'ff0405050301f32effff0af801f01406f8010b0c',
  '19:8': 'ff08050b090b09030505f353ffff15f801f352fffff505f01f16f801f352fffff01f17f801f351fffff701f02118f801f351fffff02119f80107f352ffff15f35051ff1a',
  '19:0': 'ff06050505050301f354ffff00f350ffff01f34c69ff02f34bffff03f7010405fc002020fc014a19fba00069000e0c04fb990048000f0d05fbb00007001f2c06fbbb003700133306fba30022002b1906fb77004100110807fb24001b001f1c08fb060069000f0d09fb26007c000f090cfb84000f000d1b0dfb56001e00111e0dfb6800790009110efb5500a50016180f',
  '19:6': 'ff0709050b05050301f801f350fffff0230ff350ffff10f801f34ffffff020f62011f801f02012f801f01e12f8010710',
  '20:2': 'ff0405070501f35bffff05f701f35affff06f35affff0708',
  '20:3': '09',
  '20:4': '0a',
  '21:2': '05',
  '22:0': 'ff0105f36cffff00ff0405050301f367ffff01f362ffff02f7010304fe0103fc003037fb30003a000d1304fb110084002a1205fb600046000c0c06fb84005a000c0e07fb20005b00211408fba2004b00222e0dfb9c008b0028280efbd10045000a170ffb970025002a0d10',
  '22:2': 'ff07090b0905070501f801f381fffff02905f801f701f367fffff02906f801f367fffff02907f801f02708f701f367ffff09f367ffff0a0b',
  '24:0': 'ff080705070505050301f3717772f70100f371777201f37172fff70102f37172ff03f376ffff04f36fffff05f7010607fe0104fc000a3afc011e66fb49005f000b0c08fb6a007d00180f09',
  '24:5': 'ff0403050301f80108f375ffff10f62c1011',
  '28:0': 'ff020501f3a4ffff0001fe0103fc001e5efb6c006a001f2005fb5f003300170e06fb210099000f0d07fba3001e002f1308fb340054000b160afb4d0080000f120bfbba009e000f180bfbdc00560010180cfb5d001500350c0d',
  '29:2': 'ff020501f391ffff0304',
  '31:7': 'ff0e0909050b090b0909050305050501f801f304fffff0320bf801f303fffff0320cf303ffff0df801f30102fff505f0350ef801f30102fff0350ff801f30102fff505f03410f801f30102fff0340ff801f302fffff03211f801f03212f80103f304ffff0bf303ffff0bf302ffff1113',
  '32:4': 'ff0405050505f316ffff02f3120dff06f3120cff07f31209ff08ff09050909090905030501f312ffff09f801f306fffff0430af801f306fffff0440bf801f306fffff03c0cf801f306fffff03402f801f0340df80102f306ffff0e0f',
  '32:5': 'ff0405050505f316ffff02f3130fff10f3130eff11f3130aff12ff09050909090905030501f313ffff09f801f307fffff04413f801f307fffff03c14f801f307fffff04315f801f307fffff03402f801f03416f80102f307ffff1718',
  '32:6': 'ff0405050505f316ffff02f31411ff19f31410ff1af3140bff1bff09050909090905030501f314ffff09f801f308fffff03c1cf801f308fffff0431df801f308fffff0441ef801f308fffff03402f801f0341ff80102f308ffff2021',
  '32:7': 'ff0c050f0b070709090305050501f316ffff22f801f3090a0bf3121314f034f50523f801f3121314f034f50524f801f508f03425f801f502f03426f801f3121314f03427f801f315fffff03428f80102f315ffff29f31213142af317ffff2b2c',
  '33:2': 'ff020501f399ffff0203',
  '1:2': '06',
  '2:2': '06',
  '3:2': '03',
  '4:2': '06',
  '7:2': '09',
  '8:2': '03',
  '9:2': '06',
  '10:2': '04',
  '11:2': '02',
  '12:2': '05',
  '13:2': '08',
  '14:2': '02',
  '22:3': '0c',
  '33:3': 'ff020501f399ffff0405',
  '34:5': '05',
  '18:2': '04',
  '18:3': 'ff020301f7010506',
  '18:4': 'ff020301f7010708',
  '23:2': '03',
  '45:3': '03',
  '35:2': '01',
  '36:3': '02',
  '37:2': '01',
  '38:2': '01',
  '39:2': '01',
  '40:2': '01',
  '41:2': '01',
  '42:2': '01',
  '47:2': 'ff03050501f201ffff02f202ffff0304',
  '35:4': '03',
  '36:5': '04',
  '37:4': '03',
  '38:4': '03',
  '39:4': '03',
  '40:3': '02',
  '41:5': '04',
  '42:4': '03',
  '43:2': '01',
  '44:2': '01',
  '45:2': '02',
  '46:2': '01',
  '47:3': '05',
  '48:2': '01',
  '49:2': '01',
  // Approved ROP1-B283 (S02-V01): fourteen multi-door open chunks without
  // a COND 6(1) guard (maps 7, 19, 35..42); each entry is the exact shipped
  // chunk bytes the guard below was derived from.
  '7:4': '0b',
  '7:5': '0c',
  '7:6': '0d',
  '7:7': 'ff020501f335ffff0e0f',
  '19:3': '0a',
  '35:3': '02',
  '36:2': '01',
  '36:4': '03',
  '37:3': '02',
  '38:3': '02',
  '39:3': '02',
  '41:3': '02',
  '41:4': '03',
  '42:3': '02',
  // Approved ROP1-B284 (S02-V02): three unlockable doors test COND 11
  // (opened) before COND 6(1); each entry is the exact shipped chunk bytes
  // the reordered guard below was derived from.
  '2:8': 'ff0405050301f327ffff12f801f01213f8011415',
  '7:8': 'ff0405050301f332ffff10f801f01811f8011213',
  '21:3': 'ff0405050301f361ffff06f801f02607f8010809',
  // Approved ROP1-B328 (S02-01): the opened-box cutter arm has no switch-3
  // test; this entry is the exact shipped chunk bytes it was derived from.
  '0:13': 'ff080705030705090703f801f00df70115f801f00d16f8010bf101f301020317f397ffff18f101f701f302ffff19f101f302ffff1af1011b',
}));

/** Exact shipped function chunks whose instructions a pack-1 correction rewrites. */
export const PACK1_FUNCTION_CORRECTION_HEX = /** @type {Readonly<Record<string, string>>} */ (Object.freeze({
  '4:4': '21040400210401002f00051c',
  '5:17': '25001f030086005d000e020425ff2025ff2125ff222106070021060901381a02372101',
  '22:0': '2f000525ff0002b00063000e021e000134030e022500012369020225ff032302060425000525ff060c2b376c003767012000',
  '22:25': '2f00050e0225ff0002b00063000e021e000134030e022500012369020225ff03236c023b23020604236c023c2302043d25003e25ff060c2b376c003767012000',
  // Approved ROP1-B275 (S12-V01): the four first-entry functions carrying the five unguarded op56(id,1) registrations.
  '27:5': '2e011e020106f900380005012f000525ff0025ff0125000206ce0088000e02069b0082000e020660009c000e021b050031020f00002c00865639ff2c00865639e12c00865639b92c008656399b25ff032c0186563900079b00820005011a1b25ff0425ff05236c0506378901382d01206420651c',
  '28:1': '2e010501384a0137a4012f000520001c',
  '30:2': '2f00052064384b0137a5011c',
  '31:2': '2f0005384c01384d0137a601206420651c',
  // Approved ROP1-B276 (S02-01): Map 25 first-entry functions 0, 1 and 2 write
  // door 0 open (op 32(0)) after the map 28 door brought the party through;
  // the port writes the closed state 32(100) so the examine cursor agrees
  // with the locked event.
  '25:0': '2e0105012f00052000200121060001210601011c',
  '25:1': '2e0105012f000520002001210600012106010125ff0023690201236c020225ff0323020604378c01384a021c',
  '25:2': '2e0105012f000520002001210600012106010125ff0023690201236c020225ff0323020604236c020525ff06378c01384a021c',
  // Approved ROP1-B383 (S02-V01): the APK's day-2 entry functions 0 and 1 leave door 5 open (state 1, foot cursor); the port closes door 5 with a side effect after the shipped op 41(5) head so the locked stairs door keeps the examine cursor like the re-entry branches. Side effects only: decoded instruction lists stay shipped (see APPROVED_SIDE_EFFECTS below).
  '7:0': '2905236c0200250001236c04022302020325ff042304020523020606250007373400373501',
  '7:1': '290525ff082302020325ff042304020523020606250007373400373501',
  // Approved ROP1-B384 (S02-V02): the APK's first-entry functions 3 and 4 hide zone 6 but not zone 7 (event 10, one pixel wider than zone 5), so zone 7 stays live while the mannequin hangs; the port hides zone 7 with a side effect after the shipped op 33(6,6,0) like re-entry function 2. No instruction is inserted (see APPROVED_SIDE_EFFECTS below).
  '15:3': '2e0125ff0025ff0125ff0225ff0325ff0425ff0525ff0625ff0725ff0825000925ff0a25ff0b0e0a340825000c25ff0d256b0e25ff0f25001025ff110e052369021230672f030225ff132f02020137008300340125691423040615340025ff1625001721060600373c0120641c',
  '15:4': '2e0125ff0025ff0125ff0225ff0325ff0425ff0525ff0625ff0725ff0825000925ff0a25ff0b0e0a340825000c25ff0d256b0e25ff0f25001025ff110e052302041230672f030225ff132f02020137008300340125691423040615340025ff1625001721060600373c0120641c',
  // Approved ROP1-B385 (S02-V03): the APK's entry function 1 never closes door 0 (c2(0,25,63) leaves it open, state 1, foot cursor) while the locked password door only inspects; the port closes door 0 with a side effect after the shipped op 30(0,1) head. No instruction is inserted (see APPROVED_SIDE_EFFECTS below).
  '47:1': '1e00011e01011e02012e0105012f0003',
}));

/**
 * Approved corrected instruction sites of pack 1 (round 21).
 * This is the one declaration of every instruction a correction in this module
 * executes in place of a shipped site: map, chunk, offset and opcode with the
 * shipped operands (originalOperands) and the corrected operands. An entry
 * with `insert: true` adds one instruction at the shipped byte offset before
 * the shipped instruction `beforeOpcode` (beforeOperands); it is accepted only
 * at that exact position. An entry with `suppressWrite: true` keeps the shipped
 * instruction but suppresses its keyword write while the clear count is 0
 * (Approved ROP1-B275, S12-01 yield-preserving); no corrected record is
 * produced and every executed instruction stays shipped. The
 * function patch below is driven by this list; the
 * audit tool accepts a corrected record only when the shipped instruction it
 * replaces (or precedes) is in the shipped maps.
 */
export const APPROVED_CORRECTED_INSTRUCTION_SITES = Object.freeze([
  Object.freeze({ map: 4, chunk: 4, offset: 8, opcode: 32, insert: true, beforeOpcode: 47,
    originalOperands: Object.freeze([]), correctedOperands: Object.freeze([100]),
    beforeOperands: Object.freeze([0, 5]), approved: 'ROP1-B208' }),
  Object.freeze({ map: 5, chunk: 17, offset: 21, opcode: 33,
    originalOperands: Object.freeze([6, 7, 0]), correctedOperands: Object.freeze([6, 7, 1]), approved: 'ROP1-B199' }),
  Object.freeze({ map: 5, chunk: 17, offset: 25, opcode: 33,
    originalOperands: Object.freeze([6, 9, 1]), correctedOperands: Object.freeze([6, 9, 0]), approved: 'ROP1-B199' }),
  Object.freeze({ map: 22, chunk: 0, offset: 48, opcode: 32,
    originalOperands: Object.freeze([0]), correctedOperands: Object.freeze([100]), approved: 'ROP1-B172' }),
  Object.freeze({ map: 22, chunk: 25, offset: 62, opcode: 32,
    originalOperands: Object.freeze([0]), correctedOperands: Object.freeze([100]), approved: 'ROP1-B172' }),
  // Approved ROP1-B272 (S02-06): wholly synthetic wrong-item functions
  // o37(255, 250) on maps that ship no wrong-item line; no shipped site is
  // replaced, so these entries carry synthetic: true and no boundary.
  ...[18, 23, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49].map((map) => Object.freeze({
    map, chunk: SYNTHETIC_WRONG_ITEM_FUNC_ID, offset: 0, opcode: 37, synthetic: true,
    originalOperands: Object.freeze([]), correctedOperands: Object.freeze([255, 250]), approved: 'ROP1-B272',
  })),
  // Approved ROP1-B270 (S02-04): wholly synthetic o33(6, 4, 0) zone re-hide
  // on Map 3, queued independently of the shipped chunk-0 branch table; no
  // shipped site is replaced, so this entry carries synthetic: true.
  Object.freeze({ map: 3, chunk: SYNTHETIC_ZONE_HIDE_FUNC_ID, offset: 0, opcode: 33, synthetic: true,
    originalOperands: Object.freeze([]), correctedOperands: Object.freeze([6, 4, 0]), approved: 'ROP1-B270' }),
  // Approved ROP1-B275 (S12-V01): the APK registers keywords 45, 74, 75, 76 and 77 as state 1 on first entry with no C7(1) test, so the port suppresses the write of these five op56(id,1) while the clear count is 0.
  // S12-01: the shipped instruction stays so its frame yield stays; only the store is skipped.
  Object.freeze({ map: 27, chunk: 5, offset: 108, opcode: 56, suppressWrite: true,
    originalOperands: Object.freeze([45, 1]), correctedOperands: Object.freeze([]), approved: 'ROP1-B275' }),
  Object.freeze({ map: 28, chunk: 1, offset: 4, opcode: 56, suppressWrite: true,
    originalOperands: Object.freeze([74, 1]), correctedOperands: Object.freeze([]), approved: 'ROP1-B275' }),
  Object.freeze({ map: 30, chunk: 2, offset: 5, opcode: 56, suppressWrite: true,
    originalOperands: Object.freeze([75, 1]), correctedOperands: Object.freeze([]), approved: 'ROP1-B275' }),
  Object.freeze({ map: 31, chunk: 2, offset: 3, opcode: 56, suppressWrite: true,
    originalOperands: Object.freeze([76, 1]), correctedOperands: Object.freeze([]), approved: 'ROP1-B275' }),
  Object.freeze({ map: 31, chunk: 2, offset: 6, opcode: 56, suppressWrite: true,
    originalOperands: Object.freeze([77, 1]), correctedOperands: Object.freeze([]), approved: 'ROP1-B275' }),
  // Approved ROP1-B277 (S02-02): wholly synthetic o2(98,87) camera +
  // o37(255,23) text on Map 1: F16 with the cabinet's camera target instead
  // of the bookshelf's; no shipped site is replaced, so these entries carry
  // synthetic: true and no boundary.
  Object.freeze({ map: 1, chunk: SYNTHETIC_CABINET_FUNC_ID, offset: 0, opcode: 2, synthetic: true,
    originalOperands: Object.freeze([]), correctedOperands: Object.freeze([98, 0, 87, 0]), approved: 'ROP1-B277' }),
  Object.freeze({ map: 1, chunk: SYNTHETIC_CABINET_FUNC_ID, offset: 5, opcode: 37, synthetic: true,
    originalOperands: Object.freeze([]), correctedOperands: Object.freeze([255, 23]), approved: 'ROP1-B277' }),
  // Approved ROP1-B276 (S02-01): Map 25 functions 0, 1 and 2 write door 0 open
  // (op 32(0)); the port writes the closed state (op 32(100)) so the examine
  // cursor agrees with the locked event (F8).
  Object.freeze({ map: 25, chunk: 0, offset: 7, opcode: 32,
    originalOperands: Object.freeze([0]), correctedOperands: Object.freeze([100]), approved: 'ROP1-B276' }),
  Object.freeze({ map: 25, chunk: 1, offset: 7, opcode: 32,
    originalOperands: Object.freeze([0]), correctedOperands: Object.freeze([100]), approved: 'ROP1-B276' }),
  Object.freeze({ map: 25, chunk: 2, offset: 7, opcode: 32,
    originalOperands: Object.freeze([0]), correctedOperands: Object.freeze([100]), approved: 'ROP1-B276' }),
]);

/**
 * Approved pack-1 side effects of pack 1 (round 37 review ruling).
 * This is the one declaration of the three corrections that change only
 * state / zone / cursor, never the instruction stream: each entry names a
 * shipped anchor instruction (map/chunk/offset/opcode/operands) after which
 * pump() applies one native state write (EvtObject_SetDoorState 0x3a1f4 or
 * Objects_setShow 0x5a5d4 kind-6 arm). Decoded instruction lists and queue
 * PCs stay exactly shipped, so a version-1 serialize()/deserialize()
 * continuation resumes at the same instruction with no version stamp and no
 * migration; a snapshot saved before the anchor runs the anchor and then the
 * effect, a snapshot saved after it already carries the effect's state.
 * Guards are kept with the implementation in pump(): B383 only with event
 * switch 52 set and switch 50 clear; B385 only with under-switch 1 clear;
 * B384 has no switch guard. The exact shipped bytes must match
 * PACK1_FUNCTION_CORRECTION_HEX for the chunk or no side effect runs, so a
 * legal authored opcode that merely shares the anchor's signature stays
 * inert. The audit tool accepts the resulting state / zone / cursor
 * differences as declared corrections; instruction provenance is unchanged
 * (no instruction-count difference).
 */
export const APPROVED_SIDE_EFFECTS = Object.freeze([
  // Approved ROP1-B383 (S02-V01): Map 7 day-2 entry functions 0 and 1 leave door 5 open (state 1, foot cursor); the port closes door 5 with a side effect after the shipped op 41(5) head like the re-entry branches 3, 5 and 6, so the cursor is the hand/item cursor while event 8 still plays F19. Guard: event switch 52 set and switch 50 clear (Map 7 C0 picks F0/F1 whenever switch 52 is set, even if F17 already unlocked door 5; the shipped stream then leaves the door at state 1, condition 2 at ELF 0x38db8).
  Object.freeze({ map: 7, chunk: 0, anchorOffset: 0, anchorOpcode: 41, anchorOperands: Object.freeze([5]),
    approved: 'ROP1-B383', kind: 'door', doorIndex: 5, doorState: 0 }),
  Object.freeze({ map: 7, chunk: 1, anchorOffset: 0, anchorOpcode: 41, anchorOperands: Object.freeze([5]),
    approved: 'ROP1-B383', kind: 'door', doorIndex: 5, doorState: 0 }),
  // Approved ROP1-B384 (S02-V02): Map 15 first-entry functions 3 and 4 hide zone 6 but not zone 7 (event 10 fits 35 cursor points while the mannequin hangs); the port hides zone 7 with a side effect after the shipped op 33(6,6,0) like re-entry function 2, until the mannequin is lowered. No switch guard.
  Object.freeze({ map: 15, chunk: 3, anchorOffset: 99, anchorOpcode: 33, anchorOperands: Object.freeze([6, 6, 0]),
    approved: 'ROP1-B384', kind: 'zone', zoneKind: 6, zoneIndex: 7, zoneVisible: 0 }),
  Object.freeze({ map: 15, chunk: 4, anchorOffset: 99, anchorOpcode: 33, anchorOperands: Object.freeze([6, 6, 0]),
    approved: 'ROP1-B384', kind: 'zone', zoneKind: 6, zoneIndex: 7, zoneVisible: 0 }),
  // Approved ROP1-B385 (S02-V03): Map 47 entry function 1 leaves door 0 open (state 1, foot cursor for the hand and an armed item) although the password door only inspects until under-switch 1; the port closes door 0 with a side effect after the shipped op 30(0,1) head so the cursor is the hand/item cursor while the F3/F4 inspects and the unlock path stay as shipped. Guard: under-switch 1 clear (Map 45 F3 sets it and Map 47 C0 still selects F1 afterwards, which must leave door 0 at state 1, condition 2 at ELF 0x38db8).
  Object.freeze({ map: 47, chunk: 1, anchorOffset: 0, anchorOpcode: 30, anchorOperands: Object.freeze([0, 1]),
    approved: 'ROP1-B385', kind: 'door', doorIndex: 0, doorState: 0 }),
]);

export const PACK1_CONDITION_PATCHES = /** @type {readonly Pack1ConditionPatch[]} */ (Object.freeze([
  {
    mapId: 32,
    chunkId: 7,
    approvedId: 'ROP1-B167',
    // Approved ROP1-B167 (S02-01): the APK's Muyeol (profile 8) and Seonho
    // (profile 2) screwdriver branches omit COND 11(18,19,20) and reach
    // Ending 14 with the panels still screwed shut; the port requires all
    // three chips like the sibling branches, falling through to fn 2/fn 40.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[22,255,255] f34',
        'c6[1] c11[9,10,11] c11[18,19,20] c14[52] c9[5] f35',
        'c6[1] c11[18,19,20] c14[52] c9[5] f36',
        'c6[1] c9[8] c14[52] f37',
        'c6[1] c9[2] c14[52] f38',
        'c6[1] c11[18,19,20] c14[52] f39',
        'c6[1] c11[21,255,255] c14[52] f40',
        'c6[1] f2',
        'c11[21,255,255] f41',
        'c11[18,19,20] f42',
        'c11[23,255,255] f43',
        'f44',
      ])) return;
      table.branches[3].splice(1, 0, conditionNode(11, [18, 19, 20]));
      table.branches[4].splice(1, 0, conditionNode(11, [18, 19, 20]));
    },
  },
  {
    mapId: 31,
    chunkId: 7,
    approvedId: 'ROP1-B168',
    // Approved ROP1-B168 (S02-02): the APK's post-repair sensor branch sub[2]
    // lacks the item-cursor guard COND 6(1) and calls the examine chunk 13,
    // so wrong-item uses and every bare-hand examine hit fn 13 while sub[10]
    // and sub[11] became unreachable; the port guards it and returns fn 3.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c6[1] c11[4,255,255] c14[50] f11',
        'c6[1] c11[3,255,255] c14[50] f12',
        'c11[3,255,255] f13',
        'c6[1] c11[1,2,255] c9[5] c14[53] f14',
        'c6[1] c11[1,2,255] c14[53] f15',
        'c6[1] c11[1,2,255] c9[5] c14[52] f16',
        'c6[1] c11[1,2,255] c14[52] f15',
        'c6[1] c11[2,255,255] c14[50] f17',
        'c6[1] c14[50] f18',
        'c6[1] f3',
        'c11[4,255,255] f11',
        'c11[3,255,255] f11',
        'c11[2,255,255] f17',
        'f19',
      ])) return;
      const target = table.branches[2][1];
      table.branches[2] = [conditionNode(6, [1]), conditionNode(11, [3, 255, 255]),
        { kind: 'func', id: 3, offset: target.offset, byteOffset: target.byteOffset }];
    },
  },
  {
    mapId: 19,
    chunkId: 6,
    approvedId: 'ROP1-B169',
    // Approved ROP1-B169 (S02-03): the APK's post-steam mirror branch sub[1]
    // lacks COND 6(1) and plays the examine chunk 16 instead of the
    // wrong-item chunk 7 whenever switch 80 is on; the port guards it and
    // keeps cursorType 0 falling through to the unconditional fn 16.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c6[1] c11[80,255,255] c14[35] f15',
        'c11[80,255,255] f16',
        'c6[1] c11[79,255,255] c14[32] c8[32] f17',
        'c6[1] c14[32] f18',
        'c6[1] c14[30] f18',
        'c6[1] f7',
        'f16',
      ])) return;
      const target = table.branches[1][1];
      table.branches[1] = [conditionNode(6, [1]), conditionNode(11, [80, 255, 255]),
        { kind: 'func', id: 7, offset: target.offset, byteOffset: target.byteOffset }];
    },
  },
  {
    mapId: 4,
    chunkId: 16,
    approvedId: 'ROP1-B170',
    // Approved ROP1-B170 (S02-04): the APK's post-rod examine branch sub[3]
    // (COND 11(25) -> fn 25) sits above the COND 6(1) wrong-item fallback
    // sub[6], so wrong-item uses on the lever replay the examine monologue;
    // the port moves sub[3] after sub[6], matching companion event 9.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[26,255,255] f22',
        'c7[1] c11[25,255,255] c6[1] c14[16] f23',
        'c11[25,255,255] c6[1] c14[16] f24',
        'c11[25,255,255] f25',
        'c6[1] c14[15] c9[7] f31',
        'c6[1] c14[15] f32',
        'c6[1] f10',
        'f33',
      ])) return;
      const [moved] = table.branches.splice(3, 1);
      table.branches.splice(6, 0, moved);
    },
  },
  {
    mapId: 19,
    chunkId: 0,
    approvedId: 'ROP1-B171',
    // Approved ROP1-B171 (S02-V01): orphaned Map 19 event 10 kept the
    // cycle >= 1 COND 7(1) -> fn 28 arm that room entry event 0 dropped;
    // the port inserts it before sub[2] so cycle >= 1 says Muyeol's line.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[84,255,255] f0',
        'c11[80,255,255] f1',
        'c11[76,105,255] f2',
        'c11[75,255,255] f3',
        'c7[1] f4',
        'f5',
      ])) return;
      table.branches.splice(2, 0, [conditionNode(7, [1]), conditionNode(11, [76, 105, 255]),
        { kind: 'func', id: 28 }]);
    },
  },
  {
    mapId: 22,
    chunkId: 0,
    approvedId: 'ROP1-B172',
    // Approved ROP1-B172 (S02-V02): the APK split Map 22's entry into two
    // top-level tables (COND 11(108) -> fn 0, then 103/98/7/4 -> fn 1..4),
    // dropping the cycle >= 1 fn 25 arm and queueing fn 2 after fn 0 (second
    // fade flash + room-title banner); the port merges them into one table
    // headed by the cycle >= 1 arm COND 7(1) & COND 11(108) -> fn 25 and
    // COND 11(108) -> fn 0.
    apply(nodes) {
      const table0 = nodes[0];
      const table1 = nodes[1];
      if (!branchTableMatches(table0, ['c11[108,255,255] f0'])) return;
      if (!branchTableMatches(table1, [
        'c11[103,255,255] f1',
        'c11[98,255,255] f2',
        'c7[1] f3',
        'f4',
      ])) return;
      const fn0 = table0.branches[0][1];
      table1.branches = [
        [conditionNode(7, [1]), conditionNode(11, [108, 255, 255]), { kind: 'func', id: 25 }],
        [conditionNode(11, [108, 255, 255]), fn0],
        ...table1.branches,
      ];
      table1.count = 6;
      table1.branchCount = 6;
      nodes.splice(0, 1);
    },
  },
  {
    mapId: 32,
    chunkId: 4,
    approvedId: 'ROP1-B173',
    // Approved ROP1-B173 (S02-V03): the APK's occupied-panel branches in
    // table 0 lack COND 6(1), so any item use on panel 0 extracts the chip;
    // the port inserts the wrong-item guard -> fn 2 and keeps examine
    // (cursorType 0) extracting the chip through the shipped branches.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[22,255,255] f2',
        'c11[18,13,255] f6',
        'c11[18,12,255] f7',
        'c11[18,9,255] f8',
      ])) return;
      table.branches.splice(1, 0, [conditionNode(6, [1]), conditionNode(11, [18, 255, 255]),
        { kind: 'func', id: 2 }]);
    },
  },
  {
    mapId: 32,
    chunkId: 5,
    approvedId: 'ROP1-B173',
    // Approved ROP1-B173 (S02-V03): same occupied-panel guard for panel 1 (switch 19).
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[22,255,255] f2',
        'c11[19,15,255] f16',
        'c11[19,14,255] f17',
        'c11[19,10,255] f18',
      ])) return;
      table.branches.splice(1, 0, [conditionNode(6, [1]), conditionNode(11, [19, 255, 255]),
        { kind: 'func', id: 2 }]);
    },
  },
  {
    mapId: 32,
    chunkId: 6,
    approvedId: 'ROP1-B173',
    // Approved ROP1-B173 (S02-V03): same occupied-panel guard for panel 2 (switch 20).
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[22,255,255] f2',
        'c11[20,17,255] f25',
        'c11[20,16,255] f26',
        'c11[20,11,255] f27',
      ])) return;
      table.branches.splice(1, 0, [conditionNode(6, [1]), conditionNode(11, [20, 255, 255]),
        { kind: 'func', id: 2 }]);
    },
  },
  {
    mapId: 0,
    chunkId: 2,
    approvedId: 'ROP1-B174',
    // Approved ROP1-B174 (S02-V04): Map 0's locked-room door event 2 omitted
    // the COND 6(1) -> fn 11 wrong-item fallback that all ten sibling object
    // events carry, so item 13/DNA or any wrong item replayed the bare
    // examine branch; the port inserts it before sub[4].
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[4,255,255] f4',
        'c11[1,2,3] c6[1] c14[0] c9[1] f5',
        'c7[1] c11[1,2,3] c6[1] c14[0] f6',
        'c11[1,2,3] c6[1] c14[0] f7',
        'c11[2,255,255] f8',
        'c7[1] f9',
        'f10',
      ])) return;
      table.branches.splice(4, 0, [conditionNode(6, [1]), { kind: 'func', id: 11 }]);
    },
  },
  {
    mapId: 1,
    chunkId: 3,
    approvedId: 'ROP1-B175',
    // Approved ROP1-B175 (S02-V05): Map 1's barricaded door event 3 omitted
    // the COND 6(1) -> fn 10 wrong-item fallback that ten sibling object
    // events carry, so any non-handsaw item replayed the examine dialogue;
    // the port inserts it between the handsaw branch and the examine fallback.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[9,10,11] f7',
        'c6[1] c14[7] f8',
        'f9',
      ])) return;
      table.branches.splice(2, 0, [conditionNode(6, [1]), { kind: 'func', id: 10 }]);
    },
  },
  {
    mapId: 2,
    chunkId: 3,
    approvedId: 'ROP1-B176',
    // Approved ROP1-B176 (S02-V06): Map 2's corridor door event 3 omitted the
    // COND 6(1) -> fn 20 wrong-item fallback that sibling door event 8 has,
    // so a wrong item ran the bare-examine camera/shake; the port inserts it
    // before the bare-examine fallback fn 10.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[16,255,255] f7',
        'c6[1] c7[1] c14[8] f8',
        'c6[1] c14[8] f9',
        'f10',
      ])) return;
      table.branches.splice(3, 0, [conditionNode(6, [1]), { kind: 'func', id: 20 }]);
    },
  },
  {
    mapId: 5,
    chunkId: 16,
    approvedId: 'ROP1-B177',
    // Approved ROP1-B177 (S02-V07): Map 5's cassette-player antenna event 16
    // omitted the COND 6(1) & COND 13(1) -> fn 7 wrong-item fallback present
    // on the 13 sibling object/prop events; a wrong item replayed the
    // antenna examine line fn 36. The port inserts it before sub[1].
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c6[1] c13[1] c14[12] f35',
        'c13[1] f36',
      ])) return;
      table.branches.splice(1, 0, [conditionNode(6, [1]), conditionNode(13, [1]),
        { kind: 'func', id: 7 }]);
    },
  },
  {
    mapId: 22,
    chunkId: 2,
    approvedId: 'ROP1-B178',
    // Approved ROP1-B178 (S02-V08): Map 22's shutter event 2 omitted the
    // COND 6(1) -> fn 13 wrong-item fallback present on the other 11 object
    // events; wrong items played the dark/examine branches. The port inserts
    // it after the unlit-flashlight branch and before the examine branches.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c6[1] c11[129,255,255] c14[41] f5',
        'c6[1] c7[1] c11[103,255,255] c14[41] f6',
        'c6[1] c11[103,255,255] c14[41] f7',
        'c6[1] c14[39] f8',
        'c7[1] c11[103,255,255] f9',
        'c11[103,255,255] f10',
        'f11',
      ])) return;
      table.branches.splice(4, 0, [conditionNode(6, [1]), { kind: 'func', id: 13 }]);
    },
  },
  {
    mapId: 0,
    chunkId: 2,
    approvedId: 'ROP1-B180',
    // Approved ROP1-B180 (S02-W01): the APK's unlocked-door branch sub[0]
    // COND 11(4) -> fn 4 has no COND 6(1) and answers before item handling,
    // so any held item walks through the open door; the port inserts the
    // wrong-item guard COND 11(4) & COND 6(1) -> fn 11 before it.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[4,255,255] f4',
        'c11[1,2,3] c6[1] c14[0] c9[1] f5',
        'c7[1] c11[1,2,3] c6[1] c14[0] f6',
        'c11[1,2,3] c6[1] c14[0] f7',
        'c6[1] f11',
        'c11[2,255,255] f8',
        'c7[1] f9',
        'f10',
      ])) return;
      table.branches.unshift([conditionNode(11, [4, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 11 }]);
    },
  },
  {
    mapId: 1,
    chunkId: 3,
    approvedId: 'ROP1-B181',
    // Approved ROP1-B181 (S02-W02): the APK's opened-door branch sub[0]
    // COND 11(9,10,11) -> fn 7 has no COND 6(1), so any held item walks
    // through the open door; the port inserts the wrong-item guard
    // COND 11(9,10,11) & COND 6(1) -> fn 10 before it.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[9,10,11] f7',
        'c6[1] c14[7] f8',
        'c6[1] f10',
        'f9',
      ])) return;
      table.branches.unshift([conditionNode(11, [9, 10, 11]), conditionNode(6, [1]),
        { kind: 'func', id: 10 }]);
    },
  },
  {
    mapId: 1,
    chunkId: 9,
    approvedId: 'ROP1-B182 + ROP1-B277',
    // Approved ROP1-B182 (S02-W03): the APK's completed-state branch sub[0]
    // COND 11(10) -> fn 16 has no COND 6(1), so any held item plays the
    // examine line; the port inserts the wrong-item guard COND 11(10) &
    // COND 6(1) -> fn 10 before it.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[10,255,255] f16',
        'c6[1] c7[1] c9[1] c14[6] f17',
        'c6[1] c9[1] c14[6] f18',
        'c6[1] c14[6] f19',
        'c6[1] c7[1] c9[1] c14[5] f20',
        'c6[1] c9[1] c14[5] f21',
        'c6[1] c14[5] f22',
        'c6[1] f10',
        'f23',
      ])) return;
      table.branches.unshift([conditionNode(11, [10, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 10 }]);
      // Approved ROP1-B277 (S02-02): the APK's completed-cabinet arm plays the
      // bookshelf function 16 (camera to the bookshelf, x 9), so the port plays
      // the synthetic equivalent with the cabinet target (x 0) instead.
      const target = table.branches[1][1];
      table.branches[1] = [conditionNode(11, [10, 255, 255]),
        { kind: 'func', id: SYNTHETIC_CABINET_FUNC_ID, offset: target.offset, byteOffset: target.byteOffset }];
    },
  },
  {
    mapId: 2,
    chunkId: 3,
    approvedId: 'ROP1-B183',
    // Approved ROP1-B183 (S02-W04): the APK's opened-door branch sub[0]
    // COND 11(16) -> fn 7 has no COND 6(1), so any held item walks through
    // the open door; the port inserts the wrong-item guard COND 11(16) &
    // COND 6(1) -> fn 20 before it.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[16,255,255] f7',
        'c6[1] c7[1] c14[8] f8',
        'c6[1] c14[8] f9',
        'c6[1] f20',
        'f10',
      ])) return;
      table.branches.unshift([conditionNode(11, [16, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 20 }]);
    },
  },
  {
    mapId: 3,
    chunkId: 6,
    approvedId: 'ROP1-B184',
    // Approved ROP1-B184 (S02-W05): the APK's flushed-sink branch sub[0]
    // COND 11(18) -> fn 10 has no COND 6(1), so any held item plays the
    // number-4 examine line; the port inserts the wrong-item guard
    // COND 11(18) & COND 6(1) -> fn 7 before it.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[18,255,255] f10',
        'c6[1] c7[1] c11[17,20,255] c14[12] f11',
        'c6[1] c11[17,20,255] c14[12] f12',
        'c6[1] c14[12] f13',
        'c6[1] f7',
        'f14',
      ])) return;
      table.branches.unshift([conditionNode(11, [18, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 7 }]);
    },
  },
  {
    mapId: 3,
    chunkId: 17,
    approvedId: 'ROP1-B185',
    // Approved ROP1-B185 (S02-W06): the APK's wall-writing branch sub[0]
    // COND 11(17) -> fn 26 has no COND 6(1), so any held item plays the
    // riddle line; the port inserts the wrong-item guard COND 11(17) &
    // COND 6(1) -> fn 7 before it.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[17,255,255] f26',
        'c6[1] c14[11] c9[2] f27',
        'c6[1] c14[11] f28',
        'c6[1] f7',
        'f29',
      ])) return;
      table.branches.unshift([conditionNode(11, [17, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 7 }]);
    },
  },
  {
    mapId: 3,
    chunkId: 18,
    approvedId: 'ROP1-B186',
    // Approved ROP1-B186 (S02-W07): the APK's pressed-button branch sub[0]
    // COND 13(1) & COND 11(18,19) -> fn 30 has no COND 6(1), so any held
    // item replays the no-reaction line; the port inserts the wrong-item
    // guard COND 13(1) & COND 11(18,19) & COND 6(1) -> fn 7 before it.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c13[1] c11[18,19,255] f30',
        'c13[1] c6[1] f7',
        'c13[1] c11[18,255,255] f31',
      ])) return;
      table.branches.unshift([conditionNode(13, [1]), conditionNode(11, [18, 19, 255]),
        conditionNode(6, [1]), { kind: 'func', id: 7 }]);
    },
  },
  {
    mapId: 4,
    chunkId: 9,
    approvedId: 'ROP1-B187',
    // Approved ROP1-B187 (S02-W08): the APK's completed-state branch sub[0]
    // COND 11(26) -> fn 22 has no COND 6(1), so any held item plays the
    // examine line; the port inserts the wrong-item guard COND 11(26) &
    // COND 6(1) -> fn 10 before it.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[26,255,255] f22',
        'c7[1] c11[25,255,255] c6[1] c14[16] f23',
        'c11[25,255,255] c6[1] c14[16] f24',
        'c6[1] f10',
        'f25',
      ])) return;
      table.branches.unshift([conditionNode(11, [26, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 10 }]);
    },
  },
  {
    mapId: 4,
    chunkId: 16,
    approvedId: 'ROP1-B188 + ROP1-B170',
    // Approved ROP1-B188 (S02-W09): the APK's opened-door branch sub[0]
    // COND 11(26) -> fn 22 has no COND 6(1), so any held item walks through
    // the open door; the port inserts the wrong-item guard COND 11(26) &
    // COND 6(1) -> fn 10 before it (on top of Approved ROP1-B170).
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[26,255,255] f22',
        'c7[1] c11[25,255,255] c6[1] c14[16] f23',
        'c11[25,255,255] c6[1] c14[16] f24',
        'c6[1] c14[15] c9[7] f31',
        'c6[1] c14[15] f32',
        'c6[1] f10',
        'c11[25,255,255] f25',
        'f33',
      ])) return;
      table.branches.unshift([conditionNode(11, [26, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 10 }]);
    },
  },
  {
    mapId: 5,
    chunkId: 12,
    approvedId: 'ROP1-B189',
    // Approved ROP1-B189 (S02-W10): the APK's opened-gap branch sub[0]
    // COND 11(36) -> fn 27 has no COND 6(1), so any held item plays the
    // empty-gap line; the port inserts the wrong-item guard COND 11(36) &
    // COND 6(1) -> fn 7 before it.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[36,255,255] f27',
        'c6[1] c14[17] f28',
        'c6[1] f7',
        'c11[34,255,255] f29',
      ])) return;
      table.branches.unshift([conditionNode(11, [36, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 7 }]);
    },
  },
  {
    mapId: 7,
    chunkId: 10,
    approvedId: 'ROP1-B190',
    // Approved ROP1-B190 (S02-W11): the APK's re-examined cabinet branch
    // sub[0] COND 11(41) -> fn 21 has no COND 6(1), so any held item plays
    // the empty-cabinet line; the port inserts the wrong-item guard
    // COND 11(41) & COND 6(1) -> fn 18 before it.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[41,255,255] f21',
        'c6[1] c14[12] f22',
        'c6[1] f18',
        'f23',
      ])) return;
      table.branches.unshift([conditionNode(11, [41, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 18 }]);
    },
  },
  {
    mapId: 8,
    chunkId: 4,
    approvedId: 'ROP1-B191',
    // Approved ROP1-B191 (S02-W12): the APK's stuck-rod table branch sub[0]
    // COND 11(42) -> fn 8 has no COND 6(1), so any held item replays the
    // stuck-rod examine line; the port inserts the wrong-item guard
    // COND 11(42) & COND 6(1) -> fn 5 before it.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[42,255,255] f8',
        'c6[1] c14[19] f4',
        'c6[1] f9',
        'f10',
      ])) return;
      table.branches.unshift([conditionNode(11, [42, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 5 }]);
    },
  },
  {
    mapId: 9,
    chunkId: 4,
    approvedId: 'ROP1-B192',
    // Approved ROP1-B192 (S02-W13): the APK's stuck-rod table branch sub[0]
    // COND 11(43) -> fn 10 has no COND 6(1), so any held item replays the
    // stuck-rod examine line; the port inserts the wrong-item guard
    // COND 11(43) & COND 6(1) -> fn 8 before it.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[43,255,255] f10',
        'c6[1] c14[21] f7',
        'c6[1] f11',
        'f12',
      ])) return;
      table.branches.unshift([conditionNode(11, [43, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 8 }]);
    },
  },
  {
    mapId: 10,
    chunkId: 4,
    approvedId: 'ROP1-B193',
    // Approved ROP1-B193 (S02-W14): the APK's stuck-rod table branch sub[0]
    // COND 11(44) -> fn 9 has no COND 6(1), so any held item replays the
    // stuck-rod examine line; the port inserts the wrong-item guard
    // COND 11(44) & COND 6(1) -> fn 6 before it.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[44,255,255] f9',
        'c6[1] c14[23] f5',
        'c6[1] f10',
        'f11',
      ])) return;
      table.branches.unshift([conditionNode(11, [44, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 6 }]);
    },
  },
  {
    mapId: 11,
    chunkId: 4,
    approvedId: 'ROP1-B194',
    // Approved ROP1-B194 (S02-W15): the APK's stuck-rod table branch sub[0]
    // COND 11(45) -> fn 6 has no COND 6(1), so any held item replays the
    // stuck-rod examine line; the port inserts the wrong-item guard
    // COND 11(45) & COND 6(1) -> fn 4 before it.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[45,255,255] f6',
        'c6[1] c14[22] f3',
        'c6[1] f7',
        'f8',
      ])) return;
      table.branches.unshift([conditionNode(11, [45, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 4 }]);
    },
  },
  {
    mapId: 12,
    chunkId: 4,
    approvedId: 'ROP1-B195',
    // Approved ROP1-B195 (S02-W16): the APK's stuck-rod table branch sub[0]
    // COND 11(46) -> fn 10 has no COND 6(1), so any held item replays the
    // stuck-rod examine line; the port inserts the wrong-item guard
    // COND 11(46) & COND 6(1) -> fn 7 before it.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[46,255,255] f10',
        'c6[1] c14[20] f6',
        'c6[1] f11',
        'f12',
      ])) return;
      table.branches.unshift([conditionNode(11, [46, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 7 }]);
    },
  },
  {
    mapId: 19,
    chunkId: 8,
    approvedId: 'ROP1-B196',
    // Approved ROP1-B196 (S02-W17): the APK's narrow-duct branch sub[0]
    // COND 11(83) -> fn 21 has no COND 6(1), so any held item plays the
    // narrow-duct line; the port inserts the wrong-item guard
    // COND 11(83) & COND 6(1) -> fn 7 before it.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[83,255,255] f21',
        'c6[1] c11[82,255,255] c9[5] c14[31] f22',
        'c6[1] c11[82,255,255] c14[31] f23',
        'c6[1] c11[81,255,255] c7[1] c14[33] f24',
        'c6[1] c11[81,255,255] c14[33] f25',
        'c6[1] f7',
        'c11[82,255,255] f21',
        'c11[80,81,255] f26',
      ])) return;
      table.branches.unshift([conditionNode(11, [83, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 7 }]);
    },
  },
  {
    mapId: 32,
    chunkId: 7,
    approvedId: 'ROP1-B197 + ROP1-B167',
    // Approved ROP1-B197 (S02-W18): the APK's thrown-main-lever branch
    // sub[0] COND 11(22) -> fn 34 has no COND 6(1), so any held item replays
    // the lever line; the port inserts the wrong-item guard COND 11(22) &
    // COND 6(1) -> fn 2 before it (on top of Approved ROP1-B167).
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[22,255,255] f34',
        'c6[1] c11[9,10,11] c11[18,19,20] c14[52] c9[5] f35',
        'c6[1] c11[18,19,20] c14[52] c9[5] f36',
        'c6[1] c11[18,19,20] c9[8] c14[52] f37',
        'c6[1] c11[18,19,20] c9[2] c14[52] f38',
        'c6[1] c11[18,19,20] c14[52] f39',
        'c6[1] c11[21,255,255] c14[52] f40',
        'c6[1] f2',
        'c11[21,255,255] f41',
        'c11[18,19,20] f42',
        'c11[23,255,255] f43',
        'f44',
      ])) return;
      table.branches.unshift([conditionNode(11, [22, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 2 }]);
    },
  },
  {
    mapId: 5,
    chunkId: 12,
    approvedId: 'ROP1-B199 + ROP1-B189',
    // Approved ROP1-B199 (S02-X01): the APK's antenna branch sub[1]
    // COND 6(1) & COND 14(17) -> fn 28 lacks the COND 11(34) precondition
    // its sibling fn 29 branch carries, so the antenna fishes the key out
    // while the cabinet is still in place; the port adds COND 11(34) after
    // COND 6(1), on top of Approved ROP1-B189's inserted wrong-item guard.
    apply(nodes) {
      const table = /** @type {{ kind?: string, branches: any[][] } | undefined} */ (nodes[0]);
      const branch = table?.kind === 'branch'
        ? table.branches.find((entry) => conditionSignature(entry) === 'c6[1] c14[17] f28')
        : undefined;
      if (branch === undefined) return;
      branch.splice(1, 0, conditionNode(11, [34, 255, 255]));
    },
  },
  {
    mapId: 1,
    chunkId: 6,
    approvedId: 'ROP1-B200',
    // Approved ROP1-B200 (S02-X02): the APK's overturned waste bin event 6
    // has no COND 6(1) item branch, so any held item takes the bare-hand
    // action F14 (the lighter) instead of the wrong-item line F10 the
    // neighbouring objects use; the port inserts COND 6(1) -> fn 10 first.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[7,255,255] f13',
        'f14',
      ])) return;
      table.branches.unshift([conditionNode(6, [1]), { kind: 'func', id: 10 }]);
    },
  },
  {
    mapId: 1,
    chunkId: 7,
    approvedId: 'ROP1-B201',
    // Approved ROP1-B201 (S02-X03): the APK's spilled waste event 7 (second
    // zone of the bin) has the same cursor-blind table as event 6, so any
    // held item takes the bare-hand action F14 (the lighter) instead of the
    // wrong-item line F10; the port inserts COND 6(1) -> fn 10 first.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[7,255,255] f13',
        'f14',
      ])) return;
      table.branches.unshift([conditionNode(6, [1]), { kind: 'func', id: 10 }]);
    },
  },
  {
    mapId: 3,
    chunkId: 16,
    approvedId: 'ROP1-B202',
    // Approved ROP1-B202 (S02-X04): the APK's bed-sheet event 16 is the bare
    // stream C13(1) -> F25 with no COND 6(1), so any held item takes the
    // spanner; the port replaces it with the map 4 event 7 form
    // C13(1) & C6(1) -> F7 / C13(1) -> F25.
    apply(nodes) {
      if (conditionSignature(nodes) !== 'c13[1] f25') return;
      const target = nodes[1];
      const table = {
        kind: 'branch',
        offset: 0,
        byteOffset: 0,
        count: 2,
        branchCount: 2,
        branches: [
          [conditionNode(13, [1]), conditionNode(6, [1]), { kind: 'func', id: 7 }],
          [conditionNode(13, [1]),
            { kind: 'func', id: 25, offset: target.offset, byteOffset: target.byteOffset }],
        ],
      };
      nodes.length = 0;
      nodes.push(table);
    },
  },
  {
    mapId: 33,
    chunkId: 2,
    approvedId: 'ROP1-B203',
    // Approved ROP1-B203 (S02-X05): the APK's closed front-door event 2 has
    // only C11(153) -> F2 (open door / ending) and the unconditional F3 (the
    // 58-line final scene), so any held item on the closed door starts the
    // ending instead of the wrong-item line F8; the port inserts
    // COND 6(1) -> fn 8 before the shipped branches.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[153,255,255] f2',
        'f3',
      ])) return;
      table.branches.unshift([conditionNode(6, [1]), { kind: 'func', id: 8 }]);
    },
  },
  {
    mapId: 2,
    chunkId: 0,
    approvedId: 'ROP1-B204',
    // Approved ROP1-B204 (S02-X06): function 17 puts the searched pile
    // (sprite 0, os/_SPR_ANI_06 motion 1) into a motion with no collision box
    // (checkCollision 0x2ff8c rejects it), so the C11(15) -> F16
    // already-searched branch can never be selected again. The port appends
    // an event zone at the sprite's former box; the C11(15) guard keeps a
    // fresh first-cycle room (before the search) on the sprite-only scan.
    apply(nodes) {
      const table = nodes[7];
      if (!branchTableMatches(table, [
        'c11[39,255,255] f0',
        'c11[16,255,255] f1',
        'c11[14,255,255] f2',
        'c11[12,255,255] f3',
        'c7[1] f4',
        'f5',
      ])) return;
      // The searched state always has bit 15. Bit 14 marks the revealed pile
      // and is the only gate on the visit-time search (chunk 7 branch 2), so
      // an entry after the reveal but before the search must create the zone
      // too. Both banks are global, so an unrelated room can clear bit 14
      // later while bit 15 stays set; test both bits in separate guarded
      // alternatives (a flat list would stop at the first false condition)
      // and let the ifAbsent guard drop the second identical zone.
      const zone = () => {
        const node = conditionNode(3, [98, 0, 151, 0, 13, 13, 7]);
        node.ifAbsent = true;
        return node;
      };
      nodes.push({
        kind: 'branch',
        offset: 0,
        byteOffset: 0,
        count: 2,
        branchCount: 2,
        branches: [
          [conditionNode(11, [15, 255, 255]), zone()],
          [conditionNode(11, [14, 255, 255]), zone()],
        ],
      });
    },
  },
  {
    mapId: 2,
    chunkId: 4,
    approvedId: 'ROP1-B204',
    // Approved ROP1-B204 (S02-X06): the same zone is created in the visit
    // where event 4 runs F13 (the light/search action that sets bit 14 and
    // _SPR_ANI_06 motion 0) so function 16 becomes selectable immediately
    // after function 17 without a room reload; the branch order and targets
    // stay shipped. ifAbsent covers the case where unrelated rooms cleared
    // bits 13/14 while the searched bit 15 survives: the entry already
    // created the zone, and F13 must not append a second one.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[14,255,255] f11',
        'c11[13,255,255] f12',
        'f13',
      ])) return;
      const zone = conditionNode(3, [98, 0, 151, 0, 13, 13, 7]);
      zone.ifAbsent = true;
      table.branches[2].unshift(zone);
    },
  },
  {
    mapId: 24,
    chunkId: 0,
    approvedId: 'ROP1-B205',
    // Approved ROP1-B205 (S02-X07): function 24 (the chair/lamp-tube scene)
    // puts the lamp frame sprite 2 (os/_SPR_ANI_64) into motion 1, which has
    // no collision box (checkCollision 0x2ff8c rejects it), so after bit 117
    // the C11(117) -> F21 branch of chunk 7 can never be selected. The port
    // appends one event zone at the sprite's former box; motion 0 still has
    // its shipped box, so the sprite wins until the pick-up.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[113,119,114] c7[1] f0',
        'c11[113,119,114] f1',
        'c11[113,114,255] c7[1] f2',
        'c11[113,114,255] f3',
        'c11[118,255,255] f4',
        'c11[111,255,255] f5',
        'c7[1] f6',
        'f7',
      ])) return;
      nodes.push(conditionNode(3, [85, 0, 43, 0, 58, 6, 7]));
    },
  },
  {
    mapId: 24,
    chunkId: 0,
    approvedId: 'ROP1-B248 + ROP1-B17 + ROP1-B207',
    // Approved ROP1-B248 (S02-01): function 17 puts the chair sprite 1
    // (os/_SPR_ANI_65 motion 1) into the degenerate -1x-1 box (141,192,-1,-1),
    // which checkCollision 0x2ff8c still accepts, so the APK answers the
    // already-emptied line F16 on later visits; the port rejects the negative
    // box (Approved ROP1-B17) and the line can never be shown. The port appends
    // a guarded event zone at the chair's former motion-0 box (113,158,56,31)
    // whenever bit 117 is set or item 44 is held; motion 0 keeps its shipped
    // box, so the sprite wins until the pick-up. This patch must run before
    // Approved ROP1-B207 below, which rewrites the entry table this guard reads.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[113,119,114] c7[1] f0',
        'c11[113,119,114] f1',
        'c11[113,114,255] c7[1] f2',
        'c11[113,114,255] f3',
        'c11[118,255,255] f4',
        'c11[111,255,255] f5',
        'c7[1] f6',
        'f7',
      ])) return;
      const zone = () => {
        const node = conditionNode(3, [113, 0, 158, 0, 56, 31, 5]);
        node.ifAbsent = true;
        return node;
      };
      nodes.push({
        kind: 'branch',
        offset: 0,
        byteOffset: 0,
        count: 2,
        branchCount: 2,
        branches: [
          [conditionNode(11, [117, 255, 255]), zone()],
          [conditionNode(8, [44]), zone()],
        ],
      });
    },
  },
  {
    mapId: 24,
    chunkId: 5,
    approvedId: 'ROP1-B248',
    // Approved ROP1-B248 (S02-01): the same chair-former-box zone is created in
    // the visit where event 5 runs F17 (the pick-up), so function 16 becomes
    // selectable immediately after the pick-up without a room reload; the
    // branch order and targets stay shipped. ifAbsent covers re-entry, where
    // the entry patch above already created the zone.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c6[1] f8',
        'c11[117,255,255] f16',
        'c8[44] f16',
        'f17',
      ])) return;
      const zone = conditionNode(3, [113, 0, 158, 0, 56, 31, 5]);
      zone.ifAbsent = true;
      table.branches[3].unshift(zone);
    },
  },
  {
    mapId: 28,
    chunkId: 0,
    approvedId: 'ROP1-B206',
    // Approved ROP1-B206 (S02-X08): function 11 puts the opened drawer
    // sprite 0 (os/_SPR_ANI_80) into motion 2, which has no collision box
    // (checkCollision 0x2ff8c rejects it), so after bit 199 the C11(199) ->
    // F12 "drawer is empty" branch of chunk 9 can never be selected. The port
    // appends one event zone at the sprite's former box; motion 0 keeps its
    // shipped box, so the sprite wins until the pick-up.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[164,255,255] f0',
        'f1',
      ])) return;
      nodes.push(conditionNode(3, [153, 0, 113, 0, 51, 14, 9]));
    },
  },
  {
    mapId: 24,
    chunkId: 0,
    approvedId: 'ROP1-B207',
    // Approved ROP1-B207 (S02-X09): os/_SPR_ANI_70 motion 1 (set by the
    // first-cycle entry functions 1 and 3) is a mirrored record (x 10, y 0,
    // w -20, h -13), so checkCollision 0x2ff8c never hits and event 10's
    // first-cycle arm F28 can never be selected. The port creates an event
    // zone at the motion-2 box (100,85,19,12) inside those two first-cycle
    // branches only, so later cycles keep the shipped sprite box.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[113,119,114] c7[1] f0',
        'c11[113,119,114] f1',
        'c11[113,114,255] c7[1] f2',
        'c11[113,114,255] f3',
        'c11[118,255,255] f4',
        'c11[111,255,255] f5',
        'c7[1] f6',
        'f7',
      ])) return;
      /** @type {(index: number, expected: string) => void} */
      const addZone = (index, expected) => {
        const branch = table.branches[index];
        if (conditionSignature(branch) !== expected) return;
        branch.splice(branch.length - 1, 0, conditionNode(3, [100, 0, 85, 0, 19, 12, 10]));
      };
      addZone(1, 'c11[113,119,114] f1');
      addZone(3, 'c11[113,114,255] f3');
    },
  },
  {
    mapId: 0,
    chunkId: 8,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's wall-speaker event 8 is the
    // bare stream F16 with no COND 6(1), so any held item plays the bare-hand
    // line instead of the room's wrong-item F11; the port wraps the stream
    // with COND 6(1) -> fn 11 ahead of it.
    apply(nodes) {
      if (conditionSignature(nodes) !== 'f16') return;
      wrapBareStreamWithItemGuard(nodes, 11);
    },
  },
  {
    mapId: 1,
    chunkId: 10,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's broken-wall event 10 is the
    // bare stream F24 with no COND 6(1), so any held item plays the bare-hand
    // line instead of the room's wrong-item F10; the port wraps the stream
    // with COND 6(1) -> fn 10 ahead of it.
    apply(nodes) {
      if (conditionSignature(nodes) !== 'f24') return;
      wrapBareStreamWithItemGuard(nodes, 10);
    },
  },
  {
    mapId: 1,
    chunkId: 16,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's half-open-drawer event 16 is
    // the bare stream F30 with no COND 6(1), so any held item plays the
    // bare-hand line instead of the room's wrong-item F10; the port wraps the
    // stream with COND 6(1) -> fn 10 ahead of it.
    apply(nodes) {
      if (conditionSignature(nodes) !== 'f30') return;
      wrapBareStreamWithItemGuard(nodes, 10);
    },
  },
  {
    mapId: 2,
    chunkId: 4,
    approvedId: 'ROP1-B222 + ROP1-B204',
    // Approved ROP1-B222 (S02-V01): the APK's light-switch event 4 has no
    // COND 6(1), so any held item takes the shipped switch arms instead of
    // the room's wrong-item F20; the port prepends COND 6(1) -> fn 20 to the
    // table Approved ROP1-B204 extends (the entry-zone branch stays last).
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[14,255,255] f11',
        'c11[13,255,255] f12',
        'c3[98,0,151,0,13,13,7] f13',
      ])) return;
      prependItemGuard(table, 20);
    },
  },
  {
    mapId: 2,
    chunkId: 5,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's barred-gap event 5 is the bare
    // stream F14 with no COND 6(1), so any held item plays the bare-hand line
    // instead of the room's wrong-item F20; the port wraps the stream with
    // COND 6(1) -> fn 20 ahead of it.
    apply(nodes) {
      if (conditionSignature(nodes) !== 'f14') return;
      wrapBareStreamWithItemGuard(nodes, 20);
    },
  },
  {
    mapId: 2,
    chunkId: 6,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's boxes-and-cans event 6 is the
    // bare stream F15 with no COND 6(1), so any held item plays the bare-hand
    // line instead of the room's wrong-item F20; the port wraps the stream
    // with COND 6(1) -> fn 20 ahead of it.
    apply(nodes) {
      if (conditionSignature(nodes) !== 'f15') return;
      wrapBareStreamWithItemGuard(nodes, 20);
    },
  },
  {
    mapId: 2,
    chunkId: 7,
    approvedId: 'ROP1-B222 + ROP1-B204',
    // Approved ROP1-B222 (S02-V01): the APK's searched-pile event 7 has no
    // COND 6(1), so any held item takes the shipped search arms instead of
    // the room's wrong-item F20; the port prepends COND 6(1) -> fn 20. The
    // pile itself is only selectable through the Approved ROP1-B204 zone.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[15,255,255] f16',
        'c11[14,255,255] f17',
      ])) return;
      prependItemGuard(table, 20);
    },
  },
  {
    mapId: 4,
    chunkId: 11,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's drawer event 11 is the bare
    // stream F26 with no COND 6(1), so any held item plays the bare-hand line
    // instead of the room's wrong-item F10; the port wraps the stream with
    // COND 6(1) -> fn 10 ahead of it.
    apply(nodes) {
      if (conditionSignature(nodes) !== 'f26') return;
      wrapBareStreamWithItemGuard(nodes, 10);
    },
  },
  {
    mapId: 4,
    chunkId: 12,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's planks event 12 is the bare
    // stream F27 with no COND 6(1), so any held item plays the bare-hand line
    // instead of the room's wrong-item F10; the port wraps the stream with
    // COND 6(1) -> fn 10 ahead of it.
    apply(nodes) {
      if (conditionSignature(nodes) !== 'f27') return;
      wrapBareStreamWithItemGuard(nodes, 10);
    },
  },
  {
    mapId: 4,
    chunkId: 13,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's fallen-lamp event 13 is the
    // bare stream F28 with no COND 6(1), so any held item plays the bare-hand
    // line instead of the room's wrong-item F10; the port wraps the stream
    // with COND 6(1) -> fn 10 ahead of it.
    apply(nodes) {
      if (conditionSignature(nodes) !== 'f28') return;
      wrapBareStreamWithItemGuard(nodes, 10);
    },
  },
  {
    mapId: 4,
    chunkId: 14,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's device-above-the-door event 14
    // is the bare stream F29 with no COND 6(1), so any held item plays the
    // bare-hand line instead of the room's wrong-item F10; the port wraps the
    // stream with COND 6(1) -> fn 10 ahead of it.
    apply(nodes) {
      if (conditionSignature(nodes) !== 'f29') return;
      wrapBareStreamWithItemGuard(nodes, 10);
    },
  },
  {
    mapId: 4,
    chunkId: 15,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's paint-can event 15 is the bare
    // stream F30 with no COND 6(1), so any held item plays the bare-hand line
    // instead of the room's wrong-item F10; the port wraps the stream with
    // COND 6(1) -> fn 10 ahead of it.
    apply(nodes) {
      if (conditionSignature(nodes) !== 'f30') return;
      wrapBareStreamWithItemGuard(nodes, 10);
    },
  },
  {
    mapId: 3,
    chunkId: 3,
    approvedId: 'ROP1-B223',
    // Approved ROP1-B223 (S02-V02): the APK's closed iron door event 3 has no
    // COND 6(1), so a held item on the closed door (the item cursor stays)
    // plays the bare-hand line F6 and a held item on the opened door walks
    // through (F4/F5); the port prepends COND 6(1) -> fn 7 (wrong item).
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[22,255,255] f4',
        'c11[18,19,20] f5',
        'f6',
      ])) return;
      prependItemGuard(table, 7);
    },
  },
  {
    mapId: 4,
    chunkId: 3,
    approvedId: 'ROP1-B223',
    // Approved ROP1-B223 (S02-V02): the APK's closed door event 3 has no
    // COND 6(1), so a held item on the closed door plays the bare-hand line
    // F9 and a held item on the opened door walks through (F7/F8); the port
    // prepends COND 6(1) -> fn 10 (wrong item).
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[29,255,255] f7',
        'c11[26,255,255] f8',
        'f9',
      ])) return;
      prependItemGuard(table, 10);
    },
  },
  {
    mapId: 5,
    chunkId: 2,
    approvedId: 'ROP1-B223',
    // Approved ROP1-B223 (S02-V02): the APK's closed door event 2 has no
    // COND 6(1), so a held item on the closed door plays the bare-hand line
    // F6 and a held item on the opened door walks through (F5); the port
    // inserts COND 13(1) & COND 6(1) -> fn 7 (wrong item) before its arms.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c13[1] c11[37,255,255] f5',
        'c13[1] f6',
      ])) return;
      table.branches.unshift([
        conditionNode(13, [1]), conditionNode(6, [1]), { kind: 'func', id: 7 },
      ]);
    },
  },
  {
    mapId: 7,
    chunkId: 3,
    approvedId: 'ROP1-B223',
    // Approved ROP1-B223 (S02-V02): the APK's door event 3 is the bare stream
    // F10 with no COND 6(1), so a held item on the closed door plays the
    // bare-hand line and a held item on the opened door walks through; the
    // port wraps the stream with COND 6(1) -> fn 18 (wrong item) ahead of it.
    apply(nodes) {
      if (conditionSignature(nodes) !== 'f10') return;
      wrapBareStreamWithItemGuard(nodes, 18);
    },
  },
  {
    mapId: 20,
    chunkId: 2,
    approvedId: 'ROP1-B223',
    // Approved ROP1-B223 (S02-V02): the APK's closed door event 2 has no
    // COND 6(1), so a held item on the closed door plays the bare-hand line
    // F8 (and F6/F7 with switch 90) and a held item on the opened door walks
    // through (F5); the port prepends COND 6(1) -> fn 11 (wrong item).
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[91,255,255] f5',
        'c7[1] c11[90,255,255] f6',
        'c11[90,255,255] f7',
        'f8',
      ])) return;
      prependItemGuard(table, 11);
    },
  },
  {
    mapId: 20,
    chunkId: 3,
    approvedId: 'ROP1-B223',
    // Approved ROP1-B223 (S02-V02): the APK's door event 3 is the bare stream
    // F9 with no COND 6(1), so any held item plays the bare-hand line instead
    // of the room's wrong-item F11; the port wraps the stream with
    // COND 6(1) -> fn 11 ahead of it.
    apply(nodes) {
      if (conditionSignature(nodes) !== 'f9') return;
      wrapBareStreamWithItemGuard(nodes, 11);
    },
  },
  {
    mapId: 20,
    chunkId: 4,
    approvedId: 'ROP1-B223',
    // Approved ROP1-B223 (S02-V02): the APK's door event 4 is the bare stream
    // F10 with no COND 6(1), so any held item plays the bare-hand line
    // instead of the room's wrong-item F11; the port wraps the stream with
    // COND 6(1) -> fn 11 ahead of it.
    apply(nodes) {
      if (conditionSignature(nodes) !== 'f10') return;
      wrapBareStreamWithItemGuard(nodes, 11);
    },
  },
  {
    mapId: 21,
    chunkId: 2,
    approvedId: 'ROP1-B223',
    // Approved ROP1-B223 (S02-V02): the APK's door event 2 is the bare stream
    // F5 with no COND 6(1), so a held item on the closed door plays the
    // bare-hand line and a held item on the opened door walks through; the
    // port wraps the stream with COND 6(1) -> fn 8 (wrong item) ahead of it.
    apply(nodes) {
      if (conditionSignature(nodes) !== 'f5') return;
      wrapBareStreamWithItemGuard(nodes, 8);
    },
  },
  {
    mapId: 29,
    chunkId: 2,
    approvedId: 'ROP1-B223',
    // Approved ROP1-B223 (S02-V02): the APK's closed door event 2 has no
    // COND 6(1), so a held item on the closed door plays the bare-hand line
    // F4 and a held item on the opened door walks through (F3); the port
    // prepends COND 6(1) -> fn 7 (wrong item).
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[145,255,255] f3',
        'f4',
      ])) return;
      prependItemGuard(table, 7);
    },
  },
  {
    mapId: 5,
    chunkId: 13,
    approvedId: 'ROP1-B269',
    // Approved ROP1-B269 (S02-01): the APK's Map 5 floor scratch mark queues empty F8 after bit 37, so the port drops the c11(37) arm and answers F30 (APK silent, port F30).
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c6[1] f7',
        'c11[37,255,255] f8',
        'c11[33,255,255] f30',
        'c11[32,255,255] f17',
        'f31',
      ])) return;
      table.branches.splice(1, 1);
      table.count = table.branches.length;
      table.branchCount = table.branches.length;
    },
  },
  {
    mapId: 3,
    chunkId: 18,
    approvedId: 'ROP1-B270',
    // Approved ROP1-B270 (S02-04): the APK's sprite-1 wait ends silent before switch 18, so the port appends c13(1) -> f16 as the bare-hand fallback (APK silent, port F16).
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c13[1] c11[18,19,255] c6[1] f7',
        'c13[1] c11[18,19,255] f30',
        'c13[1] c6[1] f7',
        'c13[1] c11[18,255,255] f31',
      ])) return;
      table.branches.push([conditionNode(13, [1]), { kind: 'func', id: 16 }]);
      table.count = table.branches.length;
      table.branchCount = table.branches.length;
    },
  },
  {
    mapId: 3,
    chunkId: 0,
    approvedId: 'ROP1-B270',
    // Approved ROP1-B270 (S02-04): the APK's re-entry resurrects zone 4 until switch 19, so the port hides it whenever switch 18 is on (APK zone back, port hidden). The shipped 4-arm table (F0/F1/F2 door[0].state and NG+ o55/o56) stays native: the re-hide is a separate trailing node the interpreter reaches only after the table and its always-succeeding setup commands, so it never diverts F0/F1/F2 (EventMgr_doInterpreteSubEvent 0x391a0..0x39290 first-queued-wins).
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[17,18,19] f0',
        'c7[1] c11[159,255,255] f1',
        'c7[1] f2',
        'f1',
      ])) return;
      nodes.push({
        kind: 'branch',
        offset: 0,
        byteOffset: 0,
        count: 1,
        branchCount: 1,
        branches: [
          [conditionNode(11, [18, 255, 255]), { kind: 'func', id: SYNTHETIC_ZONE_HIDE_FUNC_ID }],
        ],
      });
    },
  },
  {
    mapId: 1,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M1 edge f6 walks with an armed item, so the port answers f10 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f6') return; wrapBareStreamWithItemGuard(nodes, 10); },
  },
  {
    mapId: 2,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M2 edge f6 walks with an armed item, so the port answers f20 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f6') return; wrapBareStreamWithItemGuard(nodes, 20); },
  },
  {
    mapId: 3,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M3 edge f3 walks with an armed item, so the port answers f7 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, 7); },
  },
  {
    mapId: 4,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M4 edge f6 walks with an armed item, so the port answers f10 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f6') return; wrapBareStreamWithItemGuard(nodes, 10); },
  },
  {
    mapId: 7,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M7 edge f9 walks with an armed item, so the port answers f18 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f9') return; wrapBareStreamWithItemGuard(nodes, 18); },
  },
  {
    mapId: 8,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M8 edge f3 walks with an armed item, so the port answers f5 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, 5); },
  },
  {
    mapId: 9,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M9 edge f6 walks with an armed item, so the port answers f8 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f6') return; wrapBareStreamWithItemGuard(nodes, 8); },
  },
  {
    mapId: 10,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M10 edge f4 walks with an armed item, so the port answers f6 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f4') return; wrapBareStreamWithItemGuard(nodes, 6); },
  },
  {
    mapId: 11,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M11 edge f2 walks with an armed item, so the port answers f4 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, 4); },
  },
  {
    mapId: 12,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M12 edge f5 walks with an armed item, so the port answers f7 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f5') return; wrapBareStreamWithItemGuard(nodes, 7); },
  },
  {
    mapId: 13,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M13 edge f8 walks with an armed item, so the port answers f10 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f8') return; wrapBareStreamWithItemGuard(nodes, 10); },
  },
  {
    mapId: 14,
    chunkId: 2,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M14 edge f2 walks with an armed item, so the port answers f3 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, 3); },
  },
  {
    mapId: 22,
    chunkId: 3,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M22 edge f12 walks with an armed item, so the port answers f13 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f12') return; wrapBareStreamWithItemGuard(nodes, 13); },
  },
  {
    mapId: 33,
    chunkId: 3,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M33 edge f4/f5 walks with an armed item, so the port answers f8 (APK exit/line, port wrong-item line).
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[153,255,255] f4',
        'f5',
      ])) return;
      prependItemGuard(table, 8);
    },
  },
  {
    mapId: 34,
    chunkId: 5,
    approvedId: 'ROP1-B271',
    // Approved ROP1-B271 (S02-05): M34 edge f5 walks with an armed item, so the port answers f1 (APK exit/line, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f5') return; wrapBareStreamWithItemGuard(nodes, 1); },
  },
  {
    mapId: 18,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M18 door 0 f4 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f4') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 18,
    chunkId: 3,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M18 zone f5/f6 plays with an armed item, so the port answers the synthetic wrong-item line (APK shipped arms, port wrong-item line).
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, ['c7[1] f5', 'f6'])) return;
      prependItemGuard(table, SYNTHETIC_WRONG_ITEM_FUNC_ID);
      table.count = table.branches.length;
      table.branchCount = table.branches.length;
    },
  },
  {
    mapId: 18,
    chunkId: 4,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M18 zone f7/f8 plays with an armed item, so the port answers the synthetic wrong-item line (APK shipped arms, port wrong-item line).
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, ['c7[1] f7', 'f8'])) return;
      prependItemGuard(table, SYNTHETIC_WRONG_ITEM_FUNC_ID);
      table.count = table.branches.length;
      table.branchCount = table.branches.length;
    },
  },
  {
    mapId: 23,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M23 door 0 f3 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 45,
    chunkId: 3,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M45 sprite 3 f3 picks up the note with an armed item, so the port answers the synthetic wrong-item line (APK pickup, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 35,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M35 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 36,
    chunkId: 3,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M36 door 0 f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 37,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M37 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 38,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M38 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 39,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M39 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 40,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M40 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 41,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M41 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 42,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M42 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 47,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M47 door 0 password scene plays with an armed item, so the port answers the synthetic wrong-item line (APK scene, port wrong-item line).
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, ['c12[1,255,255] f2', 'c12[2,255,255] f3', 'f4'])) return;
      prependItemGuard(table, SYNTHETIC_WRONG_ITEM_FUNC_ID);
      table.count = table.branches.length;
      table.branchCount = table.branches.length;
    },
  },
  {
    mapId: 35,
    chunkId: 4,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M35 bottom edge f3 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 36,
    chunkId: 5,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M36 bottom edge f4 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f4') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 37,
    chunkId: 4,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M37 bottom edge f3 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 38,
    chunkId: 4,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M38 bottom edge f3 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 39,
    chunkId: 4,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M39 bottom edge f3 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 40,
    chunkId: 3,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M40 bottom edge f2 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 41,
    chunkId: 5,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M41 bottom edge f4 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f4') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 42,
    chunkId: 4,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M42 bottom edge f3 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 43,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M43 bottom edge f1 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 44,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M44 bottom edge f1 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 45,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M45 bottom edge f2 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 46,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M46 bottom edge f1 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 47,
    chunkId: 3,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M47 bottom edge f5 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f5') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 48,
    chunkId: 2,
    approvedId: 'ROP1-B272',
    // Approved ROP1-B272 (S02-06): M48 bottom edge f1 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 49,
    chunkId: 2,
    approvedId: 'ROP1-B272 + ROP1-B283',
    // Approved ROP1-B272 (S02-06): M49 bottom edge f1 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  // Approved ROP1-B283 (S02-V01): fourteen multi-door open chunks ship no
  // COND 6(1) guard, so an armed item walks through; the port answers each
  // room's wrong-item function (f18 on map 7, f7 on map 19, the synthetic
  // line on maps 35..42), leaving the bare-hand/walk arms unchanged.
  {
    mapId: 7,
    chunkId: 4,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M7 door f11 walks with an armed item, so the port answers the wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f11') return; wrapBareStreamWithItemGuard(nodes, 18); },
  },
  {
    mapId: 7,
    chunkId: 5,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M7 door f12 walks with an armed item, so the port answers the wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f12') return; wrapBareStreamWithItemGuard(nodes, 18); },
  },
  {
    mapId: 7,
    chunkId: 6,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M7 door f13 walks with an armed item, so the port answers the wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f13') return; wrapBareStreamWithItemGuard(nodes, 18); },
  },
  {
    mapId: 7,
    chunkId: 7,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M7 door BR(c11[53] f14 | f15) walks with an armed item on both arms, so the port answers the wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, ['c11[53,255,255] f14', 'f15'])) return;
      prependItemGuard(table, 18);
    },
  },
  {
    mapId: 19,
    chunkId: 3,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M19 door f10 walks with an armed item, so the port answers the wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f10') return; wrapBareStreamWithItemGuard(nodes, 7); },
  },
  {
    mapId: 35,
    chunkId: 3,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M35 door f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 36,
    chunkId: 2,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M36 door f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 36,
    chunkId: 4,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M36 door f3 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 37,
    chunkId: 3,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M37 door f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 38,
    chunkId: 3,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M38 door f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 39,
    chunkId: 3,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M39 door f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 41,
    chunkId: 3,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M41 door f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 41,
    chunkId: 4,
    approvedId: 'ROP1-B283',
    // Approved ROP1-B283 (S02-V01): M41 door f3 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 42,
    chunkId: 3,
    approvedId: 'ROP1-B283 + ROP1-B284 + ROP1-B183',
    // Approved ROP1-B283 (S02-V01): M42 door f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  // Approved ROP1-B284 (S02-V02): three unlockable doors test the opened
  // arm before COND 6(1), so an unlocked door walks with an armed wrong
  // item; the port inserts the wrong-item guard under the opened condition
  // ahead of it (the correct-item unlock arm c6 c14 still wins while
  // locked, exactly like Approved ROP1-B183).
  {
    mapId: 2,
    chunkId: 8,
    approvedId: 'ROP1-B284',
    // Approved ROP1-B284 (S02-V02): the APK's opened-door branch sub[0] COND 11(39) -> fn 18 has no COND 6(1), so any held item walks through the unlocked door; the port inserts the wrong-item guard COND 11(39) & COND 6(1) -> fn 20 before it.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[39,255,255] f18',
        'c6[1] c14[18] f19',
        'c6[1] f20',
        'f21',
      ])) return;
      table.branches.unshift([conditionNode(11, [39, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 20 }]);
    },
  },
  {
    mapId: 7,
    chunkId: 8,
    approvedId: 'ROP1-B284',
    // Approved ROP1-B284 (S02-V02): the APK's opened-door branch sub[0] COND 11(50) -> fn 16 has no COND 6(1), so any held item walks through the unlocked door; the port inserts the wrong-item guard COND 11(50) & COND 6(1) -> fn 18 before it.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[50,255,255] f16',
        'c6[1] c14[24] f17',
        'c6[1] f18',
        'f19',
      ])) return;
      table.branches.unshift([conditionNode(11, [50, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 18 }]);
    },
  },
  {
    mapId: 21,
    chunkId: 3,
    approvedId: 'ROP1-B284',
    // Approved ROP1-B284 (S02-V02): the APK's opened-door branch sub[0] COND 11(97) -> fn 6 has no COND 6(1), so any held item walks through the unlocked door; the port inserts the wrong-item guard COND 11(97) & COND 6(1) -> fn 8 before it.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[97,255,255] f6',
        'c6[1] c14[38] f7',
        'c6[1] f8',
        'f9',
      ])) return;
      table.branches.unshift([conditionNode(11, [97, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 8 }]);
    },
  },
  {
    mapId: 0,
    chunkId: 13,
    approvedId: 'ROP1-B328',
    // Approved ROP1-B328 (S02-01): the APK replays the box-opening scene on the already opened box because the two cutter arms omit the switch-3 test; the port answers COND 11(3) & COND 6(1) -> fn 11 (the generic wrong-item line) instead, so the storage-room cutter stays and the wallpaper can be cut.
    apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c6[1] c14[13] c7[1] f21',
        'c6[1] c14[13] f22',
        'c6[1] f11',
        'c13[1] c11[1,2,3] f23',
        'c11[151,255,255] f24',
        'c13[1] c7[1] c11[2,255,255] f25',
        'c13[1] c11[2,255,255] f26',
        'c13[1] f27',
      ])) return;
      table.branches.unshift(
        [conditionNode(11, [3, 255, 255]), conditionNode(6, [1]), { kind: 'func', id: 11 }],
      );
      table.count = table.branches.length;
      table.branchCount = table.branches.length;
    },
  },
]));

const CONDITION_PATCHES_BY_KEY = new Map();
for (const patch of PACK1_CONDITION_PATCHES) {
  const key = `${patch.mapId}:${patch.chunkId}`;
  if (!CONDITION_PATCHES_BY_KEY.has(key)) CONDITION_PATCHES_BY_KEY.set(key, []);
  CONDITION_PATCHES_BY_KEY.get(key).push(patch);
}
for (const [key, list] of CONDITION_PATCHES_BY_KEY) {
  CONDITION_PATCHES_BY_KEY.set(key, Object.freeze(list));
}

const CORRECTED_SITES_BY_KEY = new Map();
for (const site of APPROVED_CORRECTED_INSTRUCTION_SITES) {
  const key = `${site.map}:${site.chunk}`;
  if (!CORRECTED_SITES_BY_KEY.has(key)) CORRECTED_SITES_BY_KEY.set(key, []);
  CORRECTED_SITES_BY_KEY.get(key).push(site);
}
for (const [key, list] of CORRECTED_SITES_BY_KEY) {
  CORRECTED_SITES_BY_KEY.set(key, Object.freeze(list));
}

const SIDE_EFFECTS_BY_KEY = new Map();
for (const eff of APPROVED_SIDE_EFFECTS) {
  const key = `${eff.map}:${eff.chunk}`;
  if (!SIDE_EFFECTS_BY_KEY.has(key)) SIDE_EFFECTS_BY_KEY.set(key, []);
  SIDE_EFFECTS_BY_KEY.get(key).push(eff);
}
for (const [key, list] of SIDE_EFFECTS_BY_KEY) {
  SIDE_EFFECTS_BY_KEY.set(key, Object.freeze(list));
}

/**
 * @param {any[]} nodes
 * @returns {string}
 */
function conditionNodesFingerprint(nodes) {
  return nodes.map((node) => {
    if (!node) return 'null';
    if (node.kind === 'branch') {
      return `B(${node.branches.map(conditionSignature).join('|')})`;
    }
    if (node.kind === 'func') return `f${node.id}`;
    if (node.kind === 'cond') return `c${node.code}[${Array.from(node.operands).join(',')}]`;
    return node.kind ?? '?';
  }).join(';');
}

/**
 * Apply Pack 1 condition-table AST corrections under `PatchPolicy`.
 * O(1) lookup by `mapId:chunkId`, guarded by exact shipped chunk bytes.
 * No-op (0 `patchFired`) in `'strict-original'` mode.
 */
/**
 * @param {unknown[]} nodes
 * @param {number} mapId
 * @param {number} chunkId
 * @param {Uint8Array} bytes
 * @param {unknown} [policy]
 * @returns {boolean}
 */
export function applyPack1ConditionCorrections(nodes, mapId, chunkId, bytes, policy = null) {
  const active = /** @type {ReturnType<typeof getActivePatchPolicy>} */ (policy ?? getActivePatchPolicy());
  if (active.isStrictOriginal) return false;
  const key = `${mapId}:${chunkId}`;
  if (PACK1_CONDITION_HEX[key] !== bytesToHex(bytes)) return false;
  const patches = CONDITION_PATCHES_BY_KEY.get(key);
  if (!patches) return false;
  let applied = false;
  for (const patch of patches) {
    if (!active.isEnabled(patch.approvedId)) continue;
    const before = conditionNodesFingerprint(nodes);
    patch.apply(nodes);
    if (conditionNodesFingerprint(nodes) !== before) {
      applied = true;
      active.patchFired({
        id: patch.approvedId,
        site: 'script.condition',
        detail: Object.freeze({ mapId, chunkId }),
        channels: SCRIPT_STATE_CHANNELS,
        paths: SCRIPT_STATE_PATHS,
      });
    }
  }
  return applied;
}

/**
 * O(1) lookup of approved corrected instruction sites for `(mapId, chunkId)`.
 * @param {number} mapId
 * @param {number} chunkId
 * @param {unknown} [policy]
 * @returns {readonly unknown[]}
 */
export function getCorrectedInstructionSites(mapId, chunkId, policy = null) {
  const active = /** @type {ReturnType<typeof getActivePatchPolicy>} */ (policy ?? getActivePatchPolicy());
  if (active.isStrictOriginal) return Object.freeze([]);
  const sites = CORRECTED_SITES_BY_KEY.get(`${mapId}:${chunkId}`);
  if (!sites) return Object.freeze([]);
  return Object.freeze(sites.filter((/** @type {{ approved: string }} */ site) => active.isEnabled(site.approved)));
}

/**
 * O(1) lookup of approved post-instruction side effects for `(mapId, chunkId)`.
 * @param {number} mapId
 * @param {number} chunkId
 * @param {unknown} [policy]
 * @returns {readonly unknown[]}
 */
export function getApprovedSideEffects(mapId, chunkId, policy = null) {
  const active = /** @type {ReturnType<typeof getActivePatchPolicy>} */ (policy ?? getActivePatchPolicy());
  if (active.isStrictOriginal) return Object.freeze([]);
  const effects = SIDE_EFFECTS_BY_KEY.get(`${mapId}:${chunkId}`);
  if (!effects) return Object.freeze([]);
  return Object.freeze(effects.filter((/** @type {{ approved: string }} */ eff) => active.isEnabled(eff.approved)));
}

/**
 * Approved serve-time choice-label corrections of pack 1 (one declaration).
 * The route-audit Choice-identity check (tools/rop-audit/rop1-all-endings-
 * review.mjs) accepts a corrected label only when this table declares it;
 * every other label must match the shipped route data verbatim. Entries are
 * the full option strings exactly as shipped and as served.
 */
export const APPROVED_CHOICE_LABEL_CORRECTIONS = Object.freeze([
  Object.freeze({ mapId: 24, textId: 26, shipped: '범인은 셋중에', served: '범인은 셋 중에', approved: 'ROP1-B319' }),
  // Approved ROP1-B333 (S10-01): the APK EventMgr_drawSelectBar 0x358d0 draws the shipped strings verbatim via EventMgr_getString 0x35280, which carries the script spacing slips; pack 1 serves the standard spellings instead (each keeps one line at the 162px choice bar).
  Object.freeze({ mapId: 4, textId: 58, shipped: '다음방으로 이동', served: '다음 방으로 이동', approved: 'ROP1-B333' }),
  Object.freeze({ mapId: 18, textId: 15, shipped: '가만 두었다', served: '가만두었다', approved: 'ROP1-B333' }),
  Object.freeze({ mapId: 50, textId: 106, shipped: '못생긴게 당연', served: '못생긴 게 당연', approved: 'ROP1-B333' }),
  Object.freeze({ mapId: 116, textId: 54, shipped: '사건현장에 장치가 있었다', served: '사건 현장에 장치가 있었다', approved: 'ROP1-B333' }),
  Object.freeze({ mapId: 116, textId: 167, shipped: '제 3의 인물', served: '제3의 인물', approved: 'ROP1-B333' }),
]);


const CHOICE_LABELS_BY_KEY = new Map();
for (const entry of APPROVED_CHOICE_LABEL_CORRECTIONS) {
  CHOICE_LABELS_BY_KEY.set(`${entry.mapId}:${entry.textId}`, entry);
}

/**
 * O(1) Pack 1 serve-time choice-label overlay lookup under `PatchPolicy`.
 * @param {string} rawText
 * @param {{ packId?: number, mapId?: number | null, textId?: number | null, policy?: unknown }} [options]
 * @returns {string}
 */
export function lookupChoiceLabelOverlay(rawText, {
  packId = 1,
  mapId = null,
  textId = null,
  policy = null,
} = {}) {
  if (packId !== 1 || typeof rawText !== 'string') return rawText;
  const active = /** @type {ReturnType<typeof getActivePatchPolicy>} */ (policy ?? getActivePatchPolicy());
  if (active.isStrictOriginal) return rawText;
  if (mapId === null || textId === null) return rawText;
  const entry = CHOICE_LABELS_BY_KEY.get(`${mapId}:${textId}`);
  if (!entry || rawText !== entry.shipped || !active.isEnabled(entry.approved)) return rawText;
  if (entry.served !== rawText) {
    active.patchFired({
      id: entry.approved,
      site: 'script.choiceLabel',
      detail: Object.freeze({ mapId, textId }),
      channels: SCRIPT_VISUAL_CHANNELS,
      paths: SCRIPT_VISUAL_PATHS,
    });
  }
  return entry.served;
}
