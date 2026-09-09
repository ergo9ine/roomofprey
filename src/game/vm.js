/**
 * Generic native game VM: GameSession runs actual map bytecode over
 * recovered map data for all 71 maps, not hand-coded scenes.
 *
 * Contracts implemented (see .analysis/opencode/full-vm-conditions.md and
 * full-vm-dispatch.md; map-0 specifics in room0-native-contract.md):
 * - Map entry evaluates condition chunk 0 with trigger type 255; OK/inspect
 *   dispatches trigger 1 with the object's event id; map edges dispatch
 *   trigger 255 with the edge-mapped event id; opcode 20 redispatches
 *   trigger 255 with its signed operand.
 * - Condition streams queue EVERY function reference and keep evaluating
 *   subsequent conditions until false/EOF; side effects and queued
 *   functions survive a false. Branch tables stop at the first alternative
 *   that enqueued >= 1 function (enqueue-based win: a branch that queues
 *   and then hits false still wins; a side-effect-only branch does not).
 *   The FIFO runs functions in order in the same tick until an
 *   instruction yields; empty functions are consumed normally.
 * - Caller rule: handler return 1 continues in the same pump, 0 yields.
 *   S (skip-gated) and Y (yield) handlers resume on the next game tick
 *   unless a specialized wait (camera/cursor/animation/text/popup/select/
 *   title/fade/shake) owns them. M (mode) handlers continue iff mode == 1.
 * - Opcode 25 is deferred: it stores a pending map id and yields; the map
 *   loads only after the queue drains (plus the status-recheck lifecycle).
 * - Opcode 20 replaces the event: next tick ends the current event and
 *   evaluates the operand chunk with trigger 255 (no match -> room idle).
 * - Opcodes 18/19 raise typed gameover/minigame requests on the next tick
 *   and never auto-succeed. Choices (50/51) block on an explicit
 *   validated selection that sets the corresponding quest switch.
 * - Title (28) needs 24 render acknowledgements (counter 23 -> -1); ticks
 *   wait while the counter is >= 0. Condition 15 suppresses the title.
 * - After a normal queue drain the status latch is honored (condition
 *   chunk 1 with the retained trigger) exactly once; switch setters never
 *   raise it automatically. Room idle is interactive input state, not
 *   game completion.
 *
 * Ownership: this file plus src/game/state.js. Existing
 * src/game/opening.js is reused read-only (pure helpers) and never
 * modified; its behavior/tests stay intact.
 *
 * Browser-safe: no DOM/Audio/Buffer/process/fs.
 */
import { decodeFunctionChunk, parseConditionChunk } from './script.js';
import { ROP1_PACK } from './registry.js';
import { pack1NativeRandom } from './native-random.js';
import { NativeDirectionKeyState } from './native-direction-key.js';
import { NativeCursorInput, checkNativeCursorContact } from './player-actions.js';
import {
  hexToBytes,
  computeViewport,
  targetScroll,
  CAMERA_SMOOTH_STEP,
  MAX_AUTO_STEPS,
  VIEWPORT,
} from './opening.js';
import {
  createGameState,
  getSwitchEvent,
  setSwitchEvent,
  getSwitchUnder,
  setSwitchUnder,
  getSwitchChar,
  setSwitchChar,
  getSwitchQuest,
  setSwitchQuest,
  getSwitchKeyword,
  setSwitchKeyword,
  condDefaultSw,
  condUnderSw,
  setSwitchMiniMap,
  setEdgeMap,
  edgeEventFor,
  initUseData,
  setUseItemSlot,
  setUseChar,
  insertItem,
  removeItemAll,
  removeItemAt,
  haveItem,
  writeNpcSwitch,
  snapshotState,
  restoreState,
  STATE_VERSION,
  INVENTORY_MAX_SLOTS,
} from './state.js';
import {
  createProfile,
  getSwitchEnd,
  setSwitchEndOn,
  canStartNewCycle,
  exportProfile,
  PROFILE_VERSION,
  ENDING_MAX_ID,
} from './profile.js';
import { minimapAddress } from './minimap.js';

/** NEW GAME starts on map 105 (LoadFrame_Process 0x4d868). */
export const NEW_GAME_MAP_ID = 105;

/** Map-entry condition chunk and trigger (onMsgMapEvent 0x397c4). */
export const ENTRY_CONDITION_CHUNK = 0;
export const TRIGGER_ENTRY = 255;
export const TRIGGER_INSPECT = 1;

/** Timer-expiry event chunk/bit (GameFrame_drawTimer 0x3d620). */
export const TIMER_EVENT_CHUNK = 11;

/**
 * Native player-cursor deadzones (Cursor_InitCursorValue 0x30da8..dd0):
 * viewport-relative bounds around the displayed map area. While the cursor
 * stays inside, only it moves; past a deadzone edge the camera follows by
 * the same applied delta (ordinary move option 0), clamped to maxscroll.
 */
export const PLAYER_DEADZONE_X = 40;
export const PLAYER_DEADZONE_Y = 20;

/** Native cursor world bounds per axis: 4 .. mapSize - 10. */
export const PLAYER_CURSOR_MIN = 4;
export const PLAYER_CURSOR_MAX_MARGIN = 10;

/**
 * Pure ordinary-follow step (Cursor_moveX 0x31178..264 / Cursor_moveY
 * 0x30e9c..f88, move option 0): clamp the candidate to world bounds, then
 * apply the same movement delta to the camera only past the deadzone edge
 * in the pushed direction and only while scroll has room. Scripted camera
 * motion and edge probing are owned by the caller, never done here.
 * `view` is { dims, displayed, maxscroll } in the snapshot viewport shape.
 * `dxPx`/`dyPx` are raw pixel deltas (keyboard steps, touch deltas, glide
 * steps); the camera follows by the SAME applied (post-clamp) delta.
 */
export function applyCursorDelta(cursor, camera, view, dxPx, dyPx) {
  const lo = PLAYER_CURSOR_MIN;
  const hiX = Math.max(lo, view.dims.w - PLAYER_CURSOR_MAX_MARGIN);
  const hiY = Math.max(lo, view.dims.h - PLAYER_CURSOR_MAX_MARGIN);
  let x = cursor.x;
  let y = cursor.y;
  let camX = camera.x;
  let camY = camera.y;
  if (dxPx !== 0) {
    const cand = Math.max(lo, Math.min(hiX, x + dxPx));
    const applied = cand - x;
    if (applied > 0) {
      if (cand - camX > view.displayed.w - PLAYER_DEADZONE_X && camX < view.maxscroll.x) {
        camX = Math.min(view.maxscroll.x, camX + applied);
      }
    } else if (applied < 0) {
      if (cand - camX < PLAYER_DEADZONE_X && camX > 0) {
        camX = Math.max(0, camX + applied);
      }
    }
    x = cand;
  }
  if (dyPx !== 0) {
    const cand = Math.max(lo, Math.min(hiY, y + dyPx));
    const applied = cand - y;
    if (applied > 0) {
      if (cand - camY > view.displayed.h - PLAYER_DEADZONE_Y && camY < view.maxscroll.y) {
        camY = Math.min(view.maxscroll.y, camY + applied);
      }
    } else if (applied < 0) {
      if (cand - camY < PLAYER_DEADZONE_Y && camY > 0) {
        camY = Math.max(0, camY + applied);
      }
    }
    y = cand;
  }
  return { cursor: { x, y }, camera: { x: camX, y: camY } };
}

export function playerMoveStep(cursor, camera, view, dirX, dirY, step) {
  return applyCursorDelta(cursor, camera, view, dirX * step, dirY * step);
}

/**
 * Native tap-rejection predicate for PKG-C (Cursor_forTouchMoveX 0x31b3c /
 * Cursor_forTouchMoveY 0x3109c range check): a world point is on-map iff it
 * lies inside the native cursor clamp window 4..mapSize-10 per axis.
 * Pure; never mutates.
 */
export function isWorldPointOnMap(snapshot, x, y) {
  const dims = snapshot?.viewport?.dims;
  if (!dims || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (!Number.isFinite(dims.w) || !Number.isFinite(dims.h)) return false;
  const hiX = Math.max(PLAYER_CURSOR_MIN, dims.w - PLAYER_CURSOR_MAX_MARGIN);
  const hiY = Math.max(PLAYER_CURSOR_MIN, dims.h - PLAYER_CURSOR_MAX_MARGIN);
  return x >= PLAYER_CURSOR_MIN && x <= hiX && y >= PLAYER_CURSOR_MIN && y <= hiY;
}

/**
 * Native tap-accept window for PKG-C (Cursor_forTouchMoveX range check
 * 0x31b6c..0x31b8c: accept iff showX <= tap <= showX+showW, same for Y via
 * forTouchMoveY 0x3109c): in world coords the window is the displayed map
 * strip camera..camera+displayed per axis. showW/H are the FULL map dims,
 * not the viewport clamp: with camera 55 on a 350px map the accepted strip
 * is world 55..295 (screen 0..240) — the touch-scroll-right corridor past
 * screen originX+displayedW=185 must stay tappable, else the right strips
 * of all 20 wide maps (and deadzone-follow right, which needs screen hits
 * past displayed.w-40=200) would be dead in the original. Taps that pass
 * still land through touchMoveTo's 4..size-10 cursor clamp. Pure.
 */
export function isWorldPointInDisplayedMap(snapshot, x, y) {
  const viewport = snapshot?.viewport;
  const camera = snapshot?.camera;
  if (!viewport || !camera || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  const { dims, displayed } = viewport;
  if (!dims || !displayed || !Number.isFinite(dims.w) || !Number.isFinite(dims.h)
    || !Number.isFinite(displayed.w) || !Number.isFinite(displayed.h)
    || !Number.isFinite(camera.x) || !Number.isFinite(camera.y)) return false;
  return x >= camera.x && x <= camera.x + displayed.w
    && y >= camera.y && y <= camera.y + displayed.h;
}
export const TIMER_EVENT_BIT = 110;

/** Title counter initial value (op28, _mapTitleFrame = 23). */
export const TITLE_INITIAL = 23;

/** Effect sprite anchor: direction 1, base position. */
export const EFFECT_BASE_X = 120;
export const EFFECT_BASE_Y = 200;
export const EFFECT_DIRECTION = 1;

/** State snapshot version for serialize()/deserialize(). */
export const VM_VERSION = 1;

/** Room-checkpoint version for exportCheckpoint()/importCheckpoint(). */
export const CHECKPOINT_VERSION = 1;

/**
 * Minigame success event bits by ID (MINIGAME_SUC_SWITCH table @0x6e6a4,
 * native bytes [104, 105, 106, 107, 108, 109, 109] read from
 * libroomofprey1.arm32). Every id has a bit; IDs 5/6 deliberately share
 * bit 109. The slate (ID3) has no success path in play - its interaction
 * loop never opens the success popup - so bit 107 is latched only when an
 * explicit success result is resolved through the shared arm below.
 */
export const MINIGAME_SUCCESS_FLAGS = Object.freeze([104, 105, 106, 107, 108, 109, 109]);

/** Minigame origin maps by ID (reloaded after the handoff). */
export const MINIGAME_ORIGIN_MAPS = Object.freeze([17, 19, 20, 22, 22, 25, 25]);

/** Valid minigame completion outcomes. */
export const MINIGAME_OUTCOMES = Object.freeze(['success', 'failure', 'return', 'timeout']);

/** GameOver kinds with distinct progression outcomes (0x3ded0/0x3e41c). */
export const GAMEOVER_RETRY_MAP = 16;

/** Halt thrown (and retained in snapshot().error) on unsupported input. */
export class GameHaltError extends Error {
  constructor({ message, mapId = null, chunkId = null, offset = null, opcode = null, cause } = {}) {
    super(message ?? `Game halt at map ${mapId} chunk ${chunkId} offset ${offset}`, cause === undefined ? undefined : { cause });
    this.name = 'GameHaltError';
    this.mapId = mapId;
    this.chunkId = chunkId;
    this.offset = offset;
    this.opcode = opcode;
  }
}

const toSigned8 = (v) => (v > 127 ? v - 256 : v);
const toSigned16 = (lo, hi) => {
  const u = (lo & 0xff) | ((hi & 0xff) << 8);
  return u > 32767 ? u - 65536 : u;
};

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
function conditionNode(code, operands) {
  return { kind: 'cond', code, operands: Uint8Array.from(operands) };
}

function conditionSignature(branch) {
  return branch.map((node) => {
    if (node.kind === 'func') return `f${node.id}`;
    if (node.kind === 'cond') return `c${node.code}[${Array.from(node.operands).join(',')}]`;
    return '?';
  }).join(' ');
}

function branchTableMatches(node, signatures) {
  return node?.kind === 'branch' && node.branches.length === signatures.length
    && node.branches.every((branch, index) => conditionSignature(branch) === signatures[index]);
}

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
function prependItemGuard(table, wrongFn) {
  if (table?.kind !== 'branch') return false;
  table.branches.unshift([conditionNode(6, [1]), { kind: 'func', id: wrongFn }]);
  return true;
}

// Approved ROP1-B272 (S02-06): these maps ship no wrong-item function, so the
// port synthesizes o37(255, 250) playing the standard line on load time.
const SYNTHETIC_WRONG_ITEM_FUNC_ID = 90;
const SYNTHETIC_WRONG_ITEM_TEXT_ID = 250;
const SYNTHETIC_WRONG_ITEM_TEXT = '}별다른 반응을 얻을 수 없었다.&';
const SYNTHETIC_WRONG_ITEM_HEX = '25fffa';
const SYNTHETIC_WRONG_ITEM_MAPS = new Set([18, 23, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49]);

function isSyntheticWrongItem(mapId, funcId) {
  return SYNTHETIC_WRONG_ITEM_MAPS.has(mapId) && funcId === SYNTHETIC_WRONG_ITEM_FUNC_ID;
}

// Approved ROP1-B270 (S02-04): Map 3 chunk 0 re-hides zone 4 whenever switch
// 18 is on, independently of the shipped 4-arm table. The port synthesizes
// o33(6, 4, 0) (EventMgr_setObjScript 0x384ac -> Objects_setShow 0x5a5d4,
// kind 6 = zone, index 4 hidden) under the same synthetic id 90; Map 3 ships
// only functions 0..31, so the id collides nowhere.
const SYNTHETIC_ZONE_HIDE_FUNC_ID = 90;
const SYNTHETIC_ZONE_HIDE_HEX = '21060400';

function isSyntheticZoneHide(mapId, funcId) {
  return mapId === 3 && funcId === SYNTHETIC_ZONE_HIDE_FUNC_ID;
}

// Approved ROP1-B277 (S02-02): Map 1's completed-cabinet arm (c11(10) on
// event 9) reuses the bookshelf function F16, whose o2(165,86) scrolls the
// camera to the bookshelf (camera x 9) while every other cabinet line uses
// o2(98,87) (camera x 0). The port synthesizes F16 with the cabinet target
// (02 62 00 57 00 25 ff 17) under the same synthetic id 90; Map 1 ships only
// functions 0..32, so the id collides nowhere.
const SYNTHETIC_CABINET_FUNC_ID = 90;
const SYNTHETIC_CABINET_HEX = '026200570025ff17';

function isSyntheticCabinet(mapId, funcId) {
  return mapId === 1 && funcId === SYNTHETIC_CABINET_FUNC_ID;
}

function syntheticFunctionHex(mapId, funcId) {
  if (isSyntheticWrongItem(mapId, funcId)) return SYNTHETIC_WRONG_ITEM_HEX;
  if (isSyntheticZoneHide(mapId, funcId)) return SYNTHETIC_ZONE_HIDE_HEX;
  if (isSyntheticCabinet(mapId, funcId)) return SYNTHETIC_CABINET_HEX;
  return null;
}

/**
 * Exact shipped condition chunks the corrections below were derived from
 * (public/assets/maps.json, byte-equal to the APK VFS). A correction is only
 * applied when the complete chunk bytes match; the branch-table guards inside
 * each patch are a second, structural check.
 */
const PACK1_CONDITION_HEX = {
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
};

/** Exact shipped function chunks whose instructions a pack-1 correction rewrites. */
const PACK1_FUNCTION_CORRECTION_HEX = {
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
};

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

const PACK1_CONDITION_PATCHES = [
  {
    mapId: 32,
    chunkId: 7,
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
    // Approved ROP1-B199 (S02-X01): the APK's antenna branch sub[1]
    // COND 6(1) & COND 14(17) -> fn 28 lacks the COND 11(34) precondition
    // its sibling fn 29 branch carries, so the antenna fishes the key out
    // while the cabinet is still in place; the port adds COND 11(34) after
    // COND 6(1), on top of Approved ROP1-B189's inserted wrong-item guard.
    apply(nodes) {
      const table = nodes[0];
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
    // Approved ROP1-B271 (S02-05): M1 edge f6 walks with an armed item, so the port answers f10 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f6') return; wrapBareStreamWithItemGuard(nodes, 10); },
  },
  {
    mapId: 2,
    chunkId: 2,
    // Approved ROP1-B271 (S02-05): M2 edge f6 walks with an armed item, so the port answers f20 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f6') return; wrapBareStreamWithItemGuard(nodes, 20); },
  },
  {
    mapId: 3,
    chunkId: 2,
    // Approved ROP1-B271 (S02-05): M3 edge f3 walks with an armed item, so the port answers f7 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, 7); },
  },
  {
    mapId: 4,
    chunkId: 2,
    // Approved ROP1-B271 (S02-05): M4 edge f6 walks with an armed item, so the port answers f10 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f6') return; wrapBareStreamWithItemGuard(nodes, 10); },
  },
  {
    mapId: 7,
    chunkId: 2,
    // Approved ROP1-B271 (S02-05): M7 edge f9 walks with an armed item, so the port answers f18 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f9') return; wrapBareStreamWithItemGuard(nodes, 18); },
  },
  {
    mapId: 8,
    chunkId: 2,
    // Approved ROP1-B271 (S02-05): M8 edge f3 walks with an armed item, so the port answers f5 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, 5); },
  },
  {
    mapId: 9,
    chunkId: 2,
    // Approved ROP1-B271 (S02-05): M9 edge f6 walks with an armed item, so the port answers f8 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f6') return; wrapBareStreamWithItemGuard(nodes, 8); },
  },
  {
    mapId: 10,
    chunkId: 2,
    // Approved ROP1-B271 (S02-05): M10 edge f4 walks with an armed item, so the port answers f6 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f4') return; wrapBareStreamWithItemGuard(nodes, 6); },
  },
  {
    mapId: 11,
    chunkId: 2,
    // Approved ROP1-B271 (S02-05): M11 edge f2 walks with an armed item, so the port answers f4 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, 4); },
  },
  {
    mapId: 12,
    chunkId: 2,
    // Approved ROP1-B271 (S02-05): M12 edge f5 walks with an armed item, so the port answers f7 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f5') return; wrapBareStreamWithItemGuard(nodes, 7); },
  },
  {
    mapId: 13,
    chunkId: 2,
    // Approved ROP1-B271 (S02-05): M13 edge f8 walks with an armed item, so the port answers f10 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f8') return; wrapBareStreamWithItemGuard(nodes, 10); },
  },
  {
    mapId: 14,
    chunkId: 2,
    // Approved ROP1-B271 (S02-05): M14 edge f2 walks with an armed item, so the port answers f3 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, 3); },
  },
  {
    mapId: 22,
    chunkId: 3,
    // Approved ROP1-B271 (S02-05): M22 edge f12 walks with an armed item, so the port answers f13 (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f12') return; wrapBareStreamWithItemGuard(nodes, 13); },
  },
  {
    mapId: 33,
    chunkId: 3,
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
    // Approved ROP1-B271 (S02-05): M34 edge f5 walks with an armed item, so the port answers f1 (APK exit/line, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f5') return; wrapBareStreamWithItemGuard(nodes, 1); },
  },
  {
    mapId: 18,
    chunkId: 2,
    // Approved ROP1-B272 (S02-06): M18 door 0 f4 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f4') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 18,
    chunkId: 3,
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
    // Approved ROP1-B272 (S02-06): M23 door 0 f3 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 45,
    chunkId: 3,
    // Approved ROP1-B272 (S02-06): M45 sprite 3 f3 picks up the note with an armed item, so the port answers the synthetic wrong-item line (APK pickup, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 35,
    chunkId: 2,
    // Approved ROP1-B272 (S02-06): M35 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 36,
    chunkId: 3,
    // Approved ROP1-B272 (S02-06): M36 door 0 f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 37,
    chunkId: 2,
    // Approved ROP1-B272 (S02-06): M37 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 38,
    chunkId: 2,
    // Approved ROP1-B272 (S02-06): M38 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 39,
    chunkId: 2,
    // Approved ROP1-B272 (S02-06): M39 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 40,
    chunkId: 2,
    // Approved ROP1-B272 (S02-06): M40 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 41,
    chunkId: 2,
    // Approved ROP1-B272 (S02-06): M41 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 42,
    chunkId: 2,
    // Approved ROP1-B272 (S02-06): M42 door 0 f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 47,
    chunkId: 2,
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
    // Approved ROP1-B272 (S02-06): M35 bottom edge f3 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 36,
    chunkId: 5,
    // Approved ROP1-B272 (S02-06): M36 bottom edge f4 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f4') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 37,
    chunkId: 4,
    // Approved ROP1-B272 (S02-06): M37 bottom edge f3 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 38,
    chunkId: 4,
    // Approved ROP1-B272 (S02-06): M38 bottom edge f3 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 39,
    chunkId: 4,
    // Approved ROP1-B272 (S02-06): M39 bottom edge f3 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 40,
    chunkId: 3,
    // Approved ROP1-B272 (S02-06): M40 bottom edge f2 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 41,
    chunkId: 5,
    // Approved ROP1-B272 (S02-06): M41 bottom edge f4 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f4') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 42,
    chunkId: 4,
    // Approved ROP1-B272 (S02-06): M42 bottom edge f3 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 43,
    chunkId: 2,
    // Approved ROP1-B272 (S02-06): M43 bottom edge f1 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 44,
    chunkId: 2,
    // Approved ROP1-B272 (S02-06): M44 bottom edge f1 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 45,
    chunkId: 2,
    // Approved ROP1-B272 (S02-06): M45 bottom edge f2 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 46,
    chunkId: 2,
    // Approved ROP1-B272 (S02-06): M46 bottom edge f1 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 47,
    chunkId: 3,
    // Approved ROP1-B272 (S02-06): M47 bottom edge f5 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f5') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 48,
    chunkId: 2,
    // Approved ROP1-B272 (S02-06): M48 bottom edge f1 leaves with an armed item, so the port answers the synthetic wrong-item line (APK exit, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 49,
    chunkId: 2,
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
    // Approved ROP1-B283 (S02-V01): M7 door f11 walks with an armed item, so the port answers the wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f11') return; wrapBareStreamWithItemGuard(nodes, 18); },
  },
  {
    mapId: 7,
    chunkId: 5,
    // Approved ROP1-B283 (S02-V01): M7 door f12 walks with an armed item, so the port answers the wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f12') return; wrapBareStreamWithItemGuard(nodes, 18); },
  },
  {
    mapId: 7,
    chunkId: 6,
    // Approved ROP1-B283 (S02-V01): M7 door f13 walks with an armed item, so the port answers the wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f13') return; wrapBareStreamWithItemGuard(nodes, 18); },
  },
  {
    mapId: 7,
    chunkId: 7,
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
    // Approved ROP1-B283 (S02-V01): M19 door f10 walks with an armed item, so the port answers the wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f10') return; wrapBareStreamWithItemGuard(nodes, 7); },
  },
  {
    mapId: 35,
    chunkId: 3,
    // Approved ROP1-B283 (S02-V01): M35 door f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 36,
    chunkId: 2,
    // Approved ROP1-B283 (S02-V01): M36 door f1 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f1') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 36,
    chunkId: 4,
    // Approved ROP1-B283 (S02-V01): M36 door f3 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 37,
    chunkId: 3,
    // Approved ROP1-B283 (S02-V01): M37 door f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 38,
    chunkId: 3,
    // Approved ROP1-B283 (S02-V01): M38 door f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 39,
    chunkId: 3,
    // Approved ROP1-B283 (S02-V01): M39 door f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 41,
    chunkId: 3,
    // Approved ROP1-B283 (S02-V01): M41 door f2 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f2') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 41,
    chunkId: 4,
    // Approved ROP1-B283 (S02-V01): M41 door f3 walks with an armed item, so the port answers the synthetic wrong-item line (APK walkthrough, port wrong-item line).
    apply(nodes) { if (conditionSignature(nodes) !== 'f3') return; wrapBareStreamWithItemGuard(nodes, SYNTHETIC_WRONG_ITEM_FUNC_ID); },
  },
  {
    mapId: 42,
    chunkId: 3,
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
];

function applyPack1ConditionCorrections(nodes, mapId, chunkId, bytes) {
  if (PACK1_CONDITION_HEX[`${mapId}:${chunkId}`] !== bytesToHex(bytes)) return;
  for (const patch of PACK1_CONDITION_PATCHES) {
    if (patch.mapId === mapId && patch.chunkId === chunkId) patch.apply(nodes);
  }
}

/** Packed ids held by Approved ROP1-B30 until a pack-1 slot is free. */
function copyPendingAcquisitions(value, label) {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new TypeError(`${label}: pendingAcquisitions must be an array`);
  const out = [];
  for (const packed of value) {
    if (!Number.isInteger(packed) || packed < 0 || packed > 199) {
      throw new RangeError(`${label}: pending acquisition ${packed} outside 0..199`);
    }
    out.push(packed);
  }
  return out;
}

function normalizeMaps(input) {
  if (input instanceof Map) return new globalThis.Map(input);
  const list = Array.isArray(input) ? input : input?.maps;
  if (!Array.isArray(list)) throw new TypeError('GameSession: mapsJson must be { maps: [...] }, an array, or a Map');
  const byId = new Map();
  for (const map of list) {
    if (map == null || !Number.isInteger(map.id)) throw new TypeError('GameSession: map record without integer id');
    if (byId.has(map.id)) throw new Error(`GameSession: duplicate map id ${map.id}`);
    byId.set(map.id, map);
  }
  return byId;
}

function normalizeSpriteFrames(input) {
  const frames = new Map();
  const put = (name, record) => {
    const sequences = record?.parsed?.sequences;
    if (!Array.isArray(sequences)) return;
    frames.set(name, sequences.map((s) => s.frameCount));
  };
  if (input instanceof Map) {
    for (const [name, record] of input) put(name, record);
  } else if (Array.isArray(input)) {
    for (const record of input) put(record?.name, record);
  } else if (Array.isArray(input?.sprites)) {
    for (const record of input.sprites) put(record?.name, record);
  } else {
    throw new TypeError('GameSession: spritesJson must be { sprites: [...] }, an array, or a Map');
  }
  return frames;
}

function normalizeImageDimensions(input) {
  if (input === undefined) return new Map([[0, { w: 275, h: 206 }]]);
  const dims = new Map();
  const entries = input instanceof Map ? input.entries() : Object.entries(input);
  for (const [key, value] of entries) {
    const id = Number(key);
    if (!Number.isInteger(id) || value == null || !Number.isInteger(value.w) || !Number.isInteger(value.h)) {
      throw new TypeError('GameSession: imageDimensions must map image id to {w,h} integers');
    }
    dims.set(id, { w: value.w, h: value.h });
  }
  if (!dims.has(0)) dims.set(0, { w: 275, h: 206 });
  return dims;
}

/**
 * Character catalog dependency shape (explicit constructor injection,
 * backed by the host's catalogs loader; never hardcoded row names):
 * `{ profileOfRow(rowId): profileId|null, profileName(profileId): name|null }`.
 * Used for native same-profile row clearing (initSwitchCharOff) and
 * acquisition popup identity. Absent/unresolvable rows get null titles
 * and no cross-clearing (documented degraded mode).
 */
export function normalizeCharacterData(input) {
  if (input === null || input === undefined) return null;
  if (typeof input !== 'object') throw new TypeError('GameSession: characterData must be an object or null');
  const { profileOfRow, profileName } = input;
  if (typeof profileOfRow !== 'function' || typeof profileName !== 'function') {
    throw new TypeError('GameSession: characterData needs profileOfRow/profileName functions');
  }
  return { profileOfRow, profileName };
}

/** Pack1 _useData is three process-global signed bytes, not a run bank. */
function copyNativeUseData(value) {
  if (!Array.isArray(value) || value.length !== 3) {
    throw new TypeError('GameSession: nativeUseData must be a 3-tuple');
  }
  for (const byte of value) {
    if (!Number.isInteger(byte) || byte < -128 || byte > 127) {
      throw new RangeError('GameSession: nativeUseData must hold signed bytes');
    }
  }
  return [...value];
}

export class GameSession {
  constructor({ mapsJson, maps, spritesJson, sprites, imageDimensions, clearCount = 0, profile, characterData, gamePack = null, nativeRandom = pack1NativeRandom, nativeUseData } = {}) {
    const mapsInput = mapsJson ?? maps;
    const spritesInput = spritesJson ?? sprites;
    if (mapsInput === undefined) throw new TypeError('GameSession: mapsJson is required');
    if (spritesInput === undefined) throw new TypeError('GameSession: spritesJson is required');
    if (!Number.isInteger(clearCount)) {
      throw new TypeError('GameSession: clearCount must be an integer');
    }
    // Game-pack context (docs/MULTI_GAME.md): decode geometry and pack
    // bounds come from the registry; null selects the RoP1 pack so every
    // existing construction decodes exactly as before.
    if (gamePack !== null && gamePack !== undefined && !Number.isInteger(gamePack?.id)) {
      throw new TypeError('GameSession: gamePack must be a registry pack or null');
    }
    this.gamePack = gamePack ?? ROP1_PACK;
    if (!nativeRandom || typeof nativeRandom.range !== 'function') {
      throw new TypeError('GameSession: nativeRandom.range must be a function');
    }
    // Pack1's camera and minigame painters share the original process stream.
    // New sessions/checkpoint loads do not reset it; independent CPU fixtures
    // explicitly inject their own process instance.
    this.nativeRandom = nativeRandom;
    this.scriptGeometry = this.gamePack?.opcodes ?? null;
    this.mapsById = normalizeMaps(mapsInput);
    this.spriteFrames = normalizeSpriteFrames(spritesInput);
    this.nativeCursorSpriteDefs = this.gamePack.id === 1
      ? spritesInput instanceof Map ? spritesInput
        : new Map((Array.isArray(spritesInput) ? spritesInput : spritesInput.sprites).map(record => [record.name, record]))
      : null;
    this.imageDims = normalizeImageDimensions(imageDimensions);
    this.initialClearCount = clearCount;
    this.effects = [];
    this.game = createGameState({ clearCount });
    // Approved ROP1-B129 (S11-02, round 14): APK leaves cold .bss {0,0,0} so first key 3 arms slot 1; port starts _useData as {-1,-1,-1} at boot.
    // A replacement host session passes the existing process tuple here.
    if (this.gamePack.id === 1) this.game.useData = copyNativeUseData(nativeUseData === undefined ? [-1, -1, -1] : nativeUseData);
    this.profile = profile === undefined ? createProfile() : createProfile(exportProfile(profile));
    this.characterData = normalizeCharacterData(characterData ?? null);
    this.selectGen = 0;
    this.resetTransient();
  }

  /** Live persistent profile (ending bits/options; independent of run state). */
  getProfile() {
    return this.profile;
  }

  /** Validated profile export for host persistence. */
  exportProfile() {
    return exportProfile(this.profile);
  }

  /** Menu-gating helper: ending 1 unlocks the explicit new-cycle choice. */
  canStartNewCycle() {
    return canStartNewCycle(this.profile);
  }

  /** Ending bit test against the persistent profile bank. */
  hasEnding(id) {
    return getSwitchEnd(this.profile, id) === 1;
  }

  resetTransient() {
    this.nativeWaitAck = null;
    this.nativeDialogueServiceCount = 0;
    this.nativeDialoguePaintReceipt = null;
    this.mapId = null;
    this.funcQueue = [];
    this.wait = null;
    this.yieldTo = null;
    this.delayTicks = 0;
    this.effectImage = null;
    this.effectSprite = null;
    this.dialogue = null;
    this.black = false;
    this.alpha = -1;
    // Native EventMgr color struct (EventMgr_setColor 0x35594): black
    // default; opcode 47 selects black/white by kind, opcode 44 stores RGB.
    // Only alpha/screenColor publish the overlay; fade/screenAlpha stay as
    // wait bookkeeping.
    this.screenColor = { r: 0, g: 0, b: 0 };
    // Native _bSkipEvent (GOT 0x8bbd8): event fast-forward flag.
    this.skipping = false;
    // Approved ROP1-B252 (S09-02): '#' armed in the choice phase-0 frame or
    // in the one-frame opcode-20 yield survives that event replacement.
    this.nativeSkipKeepReplace = false;
    // Transient map-effect progress (procCamera states 3/5/6/7/8): the
    // persistent blind/cover/flash records stay untouched for readers.
    this.mapFx = null;
    // Transient cursor-glide target (Cursor_setCursorMoveType 0x31350).
    this.cursorGlide = null;
    // Host-owned transient GameFrame touch/key/OK presentation, never saved.
    // It is not an EventMgr wait: ordinary Process/timer service stays live.
    this.nativeCursorInput = null;
    this.nativeDirectionKeys = this.gamePack.id === 1 ? new NativeDirectionKeyState() : null;
    this.nativeCursorNeedsCheck = false;
    this.nativeCursorRoomActive = false;
    this.camera = { x: 0, y: 0 };
    this.cameraTarget = null;
    this.cameraKind = null;
    this.cameraEffOn = false;
    this.cameraPhase = null;
    // Pack1 Cursor_moveX/Y option 1 reserves camera state 1 without effOn.
    // Event waits do not process it; the ordinary room owner does.
    this.cursorCameraTarget = null;
    this.viewport = null;
    this.fade = null;
    this.popup = null;
    this.select = null;
    this.pendingRequest = null;
    this.pendingMapId = null;
    if (this.gamePack.id === 1) this.pendingLoader = null;
    // Approved ROP1-B30 (S11-02): held acquisitions do not survive a new run.
    this.pendingAcquisitions = [];
    this.pendingTimerExpiry = false;
    // S02-01: the held expiry is bound to its origin map; it never crosses an opcode-25 load.
    this.pendingTimerExpiryMapId = null;
    this.error = null;
  }

  // ---- construction / lifecycle ----

  /**
   * Load-frame entry to any map (fresh entry evaluation, global switch /
   * inventory state preserved). Used by tests and save/boot flows; the
   * normal in-game path is the deferred opcode-25 transition.
   */
  loadMap(mapId) {
    this.throwIfBlocked();
    if (!Number.isInteger(mapId)) throw new TypeError(`loadMap: mapId must be an integer, got ${mapId}`);
    if (this.wait !== null || this.funcQueue.length > 0
      || (this.gamePack.id === 1 && this.pendingLoader != null)) {
      throw new Error(`loadMap: event busy (wait=${this.wait})`);
    }
    this.enterMap(mapId);
    return this.snapshot();
  }

  /**
   * Start (or restart) NEW GAME: Loader case 6 with `_mapToLoad = -1`
   * (ordinary, route 0) or `-4` (explicit unlocked new-cycle, route 1).
   * Run state resets (initSwitch + createItem equivalents); the
   * persistent profile (endings/options) always survives. Then map 105.
   */
  startNewGame({ route, clearCount, deferLoader = false } = {}) {
    let next = clearCount ?? this.initialClearCount;
    if (route !== undefined) {
      if (route !== 0 && route !== 1) {
        throw new RangeError(`startNewGame: route must be 0 or 1, got ${route}`);
      }
      next = route;
    }
    if (this.gamePack.id === 1 && deferLoader) {
      // Title confirmation installs LoadFrame/NullKey only. Loader6 resets
      // the run and enters map105 on the next outer Process, not this key.
      if (next !== 0 && next !== 1) throw new RangeError('deferred new game route must be 0 or 1');
      this.effects = [];
      this.resetTransient();
      this.pendingLoader = { kind: 6, reason: 'new-game', originMapId: null, targetMapId: NEW_GAME_MAP_ID, route: next };
      this.wait = 'loader';
      return this.snapshot();
    }
    this.effects = [];
    this.game = createGameState({ clearCount: next });
    // Approved ROP1-B129 (S11-02, round 14): APK retains stale _useData across new game; port starts new game from reset tuple.
    if (this.gamePack.id === 1) initUseData(this.game);
    this.resetTransient();
    this.effects.push({ type: 'newGame', mapId: null, route: next });
    this.enterMap(NEW_GAME_MAP_ID);
    return this.snapshot();
  }

  /**
   * One game-logic tick. Releases finished mode-0 sprites first (the tick
   * owns resume, never the render ack), then services the active wait:
   * delays count down; image/yield/effect/cursor waits clear on the next
   * tick; camera/map-effect/focus/shake/fade/alpha44/title waits step per
   * their contracts; opcode-18/19/20 handoffs fire; dialogue/select/popup/
   * minigame/gameover waits need explicit host responses. While _bSkipEvent
   * is set the EventMgr_movieSkip 0x37a5c policy fast-finishes waits in the
   * same tick instead. Returns snapshot().
   */
  tick() {
    this.throwIfBlocked();
    // A native key only reserves an acknowledgement. A stale host generation
    // must not release a textbox/popup owned by a newer request or map.
    // A closed acquisition still owns its ACK when # arrives: the ROP1-B227
    // skip arm consumes it and continues the skip drain.
    if (this.nativeWaitAck && (!this.nativeWaitAckIsCurrent()
      || (this.skipping && !([1, 2].includes(this.gamePack.id) && this.nativeWaitAck.kind === 'popup')))) {
      this.cancelNativeWaitAck();
    }
    if (this.gamePack.id === 1 && this.wait === 'loader') {
      // EventMgr, MiniGame or GameOver Render installs loader5/6/7/8/10 without painting. Only
      // the NEXT outer frame's Process consumes it (LoadFrame_Process
      // 0x4d728 map / 0x4d7ec mini), never a skip/pump reentry.
      this.validatePendingLoader(this);
      const loader = this.pendingLoader;
      this.pendingLoader = null;
      const initialized = { type: 'frameBoundary', owner: 'loader', phase: 'initialized', ...loader };
      // Reserve the boundary before C0 can emit a subsequent retirement.
      // Complete its owner metadata synchronously before the host drains it.
      this.effects.push(initialized);
      if (loader.kind === 5) {
        // GO3's terminating Render reserves MenuFrame, without resetting
        // the shared phase or replacing its final surface. Only this next
        // LoadFrame_Process owns the menu installation.
        this.wait = null;
        this.returnToMenu(loader.gameOverId);
        initialized.destinationRenderOwner = 'main';
        initialized.dialogueReadyAtRenderStart = false;
        return this.snapshot();
      }
      if (loader.kind === 10) {
        // GO2's final Render only reserves loader10. Its next Process
        // installs credits; no map/event initialization or textbox reset.
        this.pendingRequest = { type: 'credits', gameOverId: 2 };
        this.wait = 'credits';
        initialized.destinationRenderOwner = 'credits';
        initialized.dialogueReadyAtRenderStart = false;
        this.effects.push({ type: 'credits', mapId: this.mapId, gameOverId: 2 });
        return this.snapshot();
      }
      if (loader.kind === 8) {
        // LoadRes -> Initialize -> Finalize installs MiniGame_Render in
        // this Process. It does not tick the new mini or the old script.
        this.pendingRequest = { type: 'minigame', id: loader.miniId };
        this.wait = 'minigame';
        initialized.destinationRenderOwner = 'minigame';
        initialized.dialogueReadyAtRenderStart = false;
        this.effects.push({ type: 'minigame', mapId: this.mapId, minigameId: loader.miniId });
        return this.snapshot();
      }
      if (loader.kind === 6 && (loader.reason === 'new-game' || loader.reason === 'gameover-nextcycle')) {
        this.startNewGame({ route: loader.route });
        if (loader.reason === 'gameover-nextcycle') {
          // Loader6/-3 reaches initSwitch/createItem and the playtime reset
          // here, not in GameOver_end's preceding no-draw Render. Retain
          // the typed GO1 clock effect instead of emitting a title start.
          this.effects = this.effects.map(effect => effect.type === 'newGame'
            ? { type: 'gameoverResolve', mapId: null, kind: 1, route: 1 } : effect);
        }
        // startNewGame clears the old effect queue. Restore this real
        // Process boundary before the new map's initialization effects.
        this.effects.unshift(initialized);
      } else {
        // S02-01: a hold armed while this loader waited still drains on its origin map instead of entering the destination; if the origin cannot fire it, the load proceeds.
        let heldExpiryResolved = false;
        if (this.gamePack.id === 1 && this.pendingTimerExpiry && loader.kind === 7 && loader.reason === 'event-map'
          && (this.pendingTimerExpiryMapId === null || this.pendingTimerExpiryMapId === loader.originMapId)) {
          this.wait = null;
          this.endEventToIdle();
          if (this.presentPendingTimerExpiry()) {
            heldExpiryResolved = true;
            initialized.destinationRenderOwner = this.wait === 'loader' ? 'loader'
              : this.wait !== null || this.funcQueue.length > 0 ? 'event' : 'room';
            initialized.dialogueReadyAtRenderStart = false;
            if (initialized.destinationRenderOwner !== 'event') return this.snapshot();
            const dialogueAtRenderStart = this.dialogue;
            const snapshot = this.releaseFinishedSprite() ? this.snapshot()
              : this.skipping ? this.tickSkipping() : this.tickNormal();
            initialized.dialogueReadyAtRenderStart = dialogueAtRenderStart !== null
              && this.dialogue === dialogueAtRenderStart;
            return snapshot;
          }
        }
        if (!heldExpiryResolved) {
          this.enterMap(loader.targetMapId);
        }
      }
      initialized.destinationRenderOwner = this.wait === 'loader' ? 'loader'
        : this.wait !== null || this.funcQueue.length > 0 ? 'event' : 'room';
      initialized.dialogueReadyAtRenderStart = false;
      // The same frame's destination EventMgr_Render services its wait once.
      // An idle destination only renders: LoadFrame_Process is not an extra
      // GameFrame_Process, so do not advance the idle cursor camera here.
      if (initialized.destinationRenderOwner !== 'event') return this.snapshot();
      const dialogueAtRenderStart = this.dialogue;
      const snapshot = this.releaseFinishedSprite() ? this.snapshot()
        : this.skipping ? this.tickSkipping() : this.tickNormal();
      initialized.dialogueReadyAtRenderStart = dialogueAtRenderStart !== null
        && this.dialogue === dialogueAtRenderStart;
      return snapshot;
    }
    if (this.gamePack.id === 1 && this.wait === null && this.funcQueue.length === 0) {
      this.progressCursorCamera();
      // GameFrame_Process checks objects once after SetElementFunc, not
      // on every stationary paint (0x3dd9c..0x3ddd0).
      // Approved ROP1-B230 (S05-V01): the APK's one-shot Cursor_CheckObject runs after
      // KeyProcess in the same Process and strands the OK latch in two shapes. On room
      // entry (saved type +0x34 = -1) a hit on ANY open sentinel door, door 0 included,
      // runs Cursor_ChangeFootCursor 0x2fd04 -> setGCurMotion(2,0,1) at 0x2fd40..0x2fd58:
      // motion drops to 0 while +0x4d stays 1. After an owner return with a foot cursor,
      // a skipped door index >= 1 runs setBeforeCursor 0x3013c -> 0x3019c..0x301a0
      // (saved motion 0, or 2/3 at 0x301cc..0x301d4), and Cursor_ChangeFootCursor
      // then sets motion 0 again. Neither leaves motion 1 for Cursor_doingOkKey, so
      // the port finishes the OK.
      if (this.nativeCursorNeedsCheck) {
        this.refreshNativeCursorContact(this.game.cursor, false);
        this.nativeCursorNeedsCheck = false;
      }
    }
    if (this.releaseFinishedSprite()) return this.snapshot();
    if (this.skipping) return this.tickSkipping();
    return this.tickNormal();
  }

  /** Non-skip wait servicing (EventMgr_tickMovie ordinary switch). */
  tickNormal() {
    switch (this.wait) {
      case null:
        // An already-idle tick drains nothing: not an event end (Pack 2
        // leaves MainFrame[0] counting). Every other pump call keeps the
        // event-end close.
        this.pump(false, this.funcQueue.length === 0 && !this.skipping);
        break;
      case 'delay':
        this.delayTicks -= 1;
        if (this.delayTicks <= 0) {
          this.delayTicks = 0;
          this.wait = null;
          this.pump();
        }
        break;
      case 'image':
      case 'yield':
      case 'effect':
        this.wait = null;
        this.pump();
        break;
      case 'cursor':
        this.progressCursor();
        break;
      case 'camera':
        this.progressCamera();
        break;
      case 'mapEffect':
        this.progressMapFx();
        break;
      case 'focus':
        this.progressFocus();
        break;
      case 'fade':
        this.progressFade();
        break;
      case 'fade44':
        this.progressScreenAlpha();
        break;
      case 'shake':
        this.progressShake();
        break;
      case 'title':
        this.progressTitle();
        break;
      case 'yieldTo': {
        const action = this.yieldTo;
        this.yieldTo = null;
        this.wait = null;
        this.fireYieldAction(action);
        break;
      }
      case 'dialogue':
      case 'popup':
        this.consumeNativeWaitAck();
        break;
      case 'select':
      case 'animation':
      case 'minigame':
      case 'gameover':
      case 'credits':
        break;
      case 'loader':
        if (this.gamePack.id !== 1 && this.gamePack.id !== 2) this.halt({ message: `Game: unsupported loader owner for pack ${this.gamePack.id}` });
        break; // Only a subsequent public tick may consume the handoff.
      default:
        this.halt({ message: `Game: unknown wait kind ${this.wait} at map ${this.mapId}` });
    }
    return this.snapshot();
  }

  /**
   * Skip-mode tick (EventMgr_movieSkip 0x37a5c): dialogue waits 34..40
   * discard the textbox and continue pumping in the same tick
   * (EventMgr_initTextBox 0x37be8), delay zeroes (0x37bac), mode-0 effect
   * sprites jump to their end (0x37bf4), camera/map-effect/focus/shake/
   * cursor/title waits finish instantly (0x37b64/0x37c08/0x37bd0), and
   * S-class handlers continue in the same pump instead of yielding. Under
   * Approved ROP1-B138 (S04-02), skipped 41/45 in-effects (packed <= 99) clear
   * covered via the Map in-skip arms while out-effects and 48/49 remain skipped; 44/47 and 50/51 stop skip in their dispatch
   * wrappers. Pack1 holds a new wait created by that skip drain until the
   * next outer tick; it must not also service it in the same Render. Packs
   * 2-6 still take one tickAlpha 0x352dc step for a fade that is already
   * running. Pack 1 finishes that fade in the skip tick (Approved
   * ROP1-B162) while EventMgr_Render 0x396b4..0x396c8 holds the painted
   * frame in the APK; the drain must never stall on it, because every key is
   * ignored while _bSkipEvent holds (0x37914..0x37920) and the only clear
   * is the end-of-event initTemp reset (0x37fbc..0x37fe0). The flag ends
   * with the event: room idle and terminal handoffs (gameover/minigame/
   * credits, native endEvent(0) equivalents) never carry skip over. The one
   * exception is Approved ROP1-B252 (S09-02): a '#' armed in the choice
   * phase-0 frame or the opcode-20 yield survives that replacement.
   */
  tickSkipping() {
    if (this.gamePack.id === 1 && this.skipping && ['yield', 'popup'].includes(this.wait)) {
      const current = this.funcQueue[0];
      const opcode = current?.instructions[current.pc - 1]?.opcode;
      // The APK's EventMgr_movieSkip 0x37a5c -> 0x37bc4 clears _bSkipEvent
      // through EvetMgr_stopSkip 0x35570, so a '#' that arrived in the
      // one-frame yield after a silent 23/24/53/56 (or in the frame of the
      // OK that closed an acquisition popup) had no effect. The queue PC
      // already follows its setter, including a popup closed between ticks.
      // Approved ROP1-B227 (S01-V01): the port keeps the skip instead: the
      // one-frame wait ends, a pending popup acknowledgement is consumed and
      // the ordinary skip drain continues, exactly as a '#' one frame
      // earlier or later does. With a popup still open '#' never sets the
      // flag (KeyPressed 0x379b4), so acquisitions stay interactive.
      // S01-01 review (held acquisition, Approved ROP1-B30): a held popup
      // is opened before its opcode 23 (VM 5450, PC unmoved) or at room
      // idle (empty queue), so the preceding opcode is never 23/24/53/56
      // and the loop below would return on case 'popup' with skipping held
      // forever (keys dropped, taps consumed): a permanent freeze. The APK
      // has no held state; every acquisition is owned by its own opcode
      // (EventMgr_movieSkip table 0x37a80 slots 23/24/53/56 -> 0x37bc4
      // EvetMgr_stopSkip 0x35570), so the port must ack any closed popup
      // whose ACK is current here too. The re-run opcode 23 then stops the
      // skip as acquisitions do, or the event ends at room idle.
      if ([23, 24, 53, 56].includes(opcode)
        || (this.wait === 'popup' && this.popup === null && this.nativeWaitAck?.kind === 'popup')) {
        if (this.wait === 'popup') {
          if (!this.nativeWaitAckIsCurrent()) {
            // No live owner to acknowledge: fall back to the APK's ordinary
            // NtPopup arm (stopSkip, then the normal wait service).
            this.skipping = false;
            return this.tickNormal();
          }
          // EventMgr_closeEvtPopup 0x354dc already retires the descriptor at
          // key time (0x379e4 -> 0x379c8); only its tick-owned ACK survives.
          this.nativeWaitAck = null;
        }
        this.wait = null;
      }
    }
    let guard = 0;
    for (;;) {
      if (guard++ > MAX_AUTO_STEPS) {
        this.halt({ message: `Game: skip budget ${MAX_AUTO_STEPS} exceeded at map ${this.mapId}` });
      }
      // EventMgr_tick stops at a newly dispatched handler returning 0
      // (0x393a4 / RoP2 @0x3f174), even while movieSkip is active. Only the
      // wait present at this Render's entry may be serviced by movieSkip.
      // RoP2: a yield parked by this drain's own pump (op69/73/75/77, op21,
      // op24, op46, op11/12/14, the op63 skip arm — every one with a movieSkip
      // arm returning 0) resumes on the NEXT event frame; the entry wait
      // still completes in this call. A title wait ALSO follows that rule:
      // EventMgr_onFunctions case 48 @0x3ec18 returns 0, so a title created by
      // this pump belongs to the NEXT event frame; a title already pending at
      // tick entry is serviced here by movieSkip case 0x48 (@0x3b550 →
      // @0x3b620 frees the art and sets step -1).
      // RoP3 [P3-C45]: EventMgr_doInterpreteScript returns on a handler's 0
      // whatever the skip byte (@0x4b500 cmp / @0x4b504 bne / @0x4b508 pop),
      // so every hard yield (vm-rop3 _yieldFrame, r5 = 0) ends the frame, and
      // the NEXT tickEvent tests the op23/op24 latch [em+8] (@0x4bef8/@0x4bf00)
      // before tickMovie (@0x4bf08). vm-rop3's tick head consumes that yield
      // (deferred stage first); this loop must never drain it.
      if (guard > 1
        && ((this.gamePack.id === 1 && ['animation', 'image', 'yield', 'yieldTo', 'title'].includes(this.wait))
          // P2-S24-R4-V02: EventMgr_onFunctions case 48 @0x3ec18 returns 0
          // (EventMgr_doInterpreteScript @0x3f174 ends the frame), so a title
          // wait created by this drain's pump belongs to the NEXT EventMgr
          // frame. Only a title already pending at tick entry is serviced here
          // (movieSkip case 0x48 @0x3b550 -> @0x3b620 frees it, step := -1).
          || (this.gamePack.id === 2 && (this.wait === 'yield' || this.wait === 'title'))
          || (this.gamePack.id === 3 && this.wait === 'yield'))) {
        return this.snapshot();
      }
      if (!this.skipping) {
        // movieSkip stops when an opcode wrapper clears skip. The newly
        // created wait has not received its next tickMovie/tickAlpha yet.
        // Preserve direct non-skipping helper calls and other packs' policy.
        if (this.gamePack.id === 1 && guard > 1) return this.snapshot();
        return this.tickNormal();
      }
      switch (this.wait) {
        case null: {
          this.pump();
          if (this.wait === null) {
            // True event terminus: pump() ran the queue to empty and
            // postDrain -> endEventToIdle already executed (native
            // EventMgr_initTemp 0x37fbc..0x37fe0 clears _bSkipEvent
            // 0x8bbd8 at ordinary event end). Not a transient null
            // between chained events: pump keeps executing while the
            // queue holds entries, so wait === null right after pump
            // means the room is back to interactive idle. Clear
            // defensively so a snapshot can never hold the render gate
            // (EventMgr_Render 0x396b4..0x396c8) with the room idle.
            this.skipping = false;
            this.nativeSkipKeepReplace = false;
            return this.snapshot();
          }
          if (!this.skipping) return this.snapshot();
          continue;
        }
        case 'dialogue':
          if (this.select !== null) return this.snapshot();
          // Pack 2: a skip-discarded dialogue runs EventMgr_initTextBox
          // (movieSkip @0x3b638), which zeroes MainFrame[0] (@0x3a410) — the
          // word the blink / face cells read. Other packs have no such word.
          if (this.gamePack?.id === 2) this.gameFrameCount = 0;
          // Pack 3: EventMgr_movieSkip @0x49b78 bl EventMgr_initTextBox
          // @0x48b8c, which zeroes MainFrame_Get()[0] (@0x48bd4-@0x48bdc).
          // Opcodes 44/45 do not take that arm: their table entries fall
          // through to @0x49b6c, which bl EventMgr_drawText @0x48874 and
          // returns 1. The # key already ran initBattleTextBox @0x48b10.
          if (this.gamePack?.id === 3 && this._battleMovieSkip === true) {
            this._battleMovieSkip = false;
            this.drawBattleMovieSkip?.();
          } else if (this.gamePack?.id === 3) {
            // S09-V01: Battle text (classes 44/45) branches to @0x49b6c without initTextBox.
            const isBattle = this.dialogue?.battleFace === true || this.dialogue?.opcode === 44 || this.dialogue?.opcode === 45;
            if (!isBattle) this._initTextBoxClock?.();
            // A close already acknowledged for the next tickEvent must not
            // also fire once movieSkip has discarded this same wait.
            this._rop3DialogueClosed = false;
          }
          this.dialogue = null;
          this.wait = null;
          this.pump();
          continue;
        case 'delay':
          this.delayTicks = 0;
          this.wait = null;
          this.pump();
          continue;
        case 'animation': {
          const sprite = this.effectSprite;
          if (sprite !== null && sprite.mode === 0) {
            sprite.counter = sprite.frameCount;
          }
          if (this.releaseFinishedSprite() && this.gamePack.id === 1) return this.snapshot();
          this.wait = null;
          this.pump();
          continue;
        }
        case 'camera':
          this.finishCameraInstant();
          this.wait = null;
          this.pump();
          continue;
        case 'mapEffect': {
          const alreadyDone = this.gamePack.id === 1 && this.mapFx?.settle === true;
          if (!alreadyDone) this.completeNativeMapCover(this.mapFx);
          this.mapFx = null;
          if (!alreadyDone) this.effects.push({ type: 'mapFxDone', mapId: this.mapId, via: 'skip' });
          this.wait = null;
          this.pump();
          continue;
        }
        case 'focus':
          this.finishFocusInstant();
          this.wait = null;
          this.pump();
          continue;
        case 'shake': {
          const shake = this.game.shake;
          if (this.gamePack.id === 1 && shake !== null && !shake.settle) {
            // procCamera's skip branch still consumes the final two draws
            // before clearing the offsets (0x51078 -> 0x50f04). Preserve
            // the stream shared with later camera and minigame effects.
            // Approved ROP1-B99 (S03-V01, round 9): the APK draws shakeX from UM_Rand(-5, 0) (procCamera 0x50f04..0x50f14); the port uses [-5, 5] for symmetric horizontal jitter.
            this.nativeRandom.range(-5, 5);
            this.nativeRandom.range(-5, 5);
          }
          this.game.shake = null;
          this.effects.push({ type: 'shakeDone', mapId: this.mapId, count: shake === null ? 0 : shake.count, via: 'skip' });
          this.wait = null;
          this.pump();
          continue;
        }
        case 'cursor':
          this.finishCursorInstant();
          this.wait = null;
          this.pump();
          continue;
        case 'title':
          this.game.titleCounter = null;
          this.effects.push({ type: 'titleDone', mapId: this.mapId, via: 'skip' });
          this.wait = null;
          this.pump();
          continue;
        case 'image':
        case 'yield':
        case 'effect':
          this.wait = null;
          this.pump();
          continue;
        case 'fade':
        case 'fade44': {
          if (this.gamePack.id !== 1) {
            // Packs 2-6 keep one tickAlpha 0x352dc step per skip tick.
            if (this.wait === 'fade') this.progressFade();
            else this.progressScreenAlpha();
            return this.snapshot();
          }
          // Approved ROP1-B162 (S04-02): the APK's EventMgr_movieSkip 0x37a5c returns 0 for a running opcode 44/47 (0x37b30/0x37b3c -> 0x37b8c), so SKIP freezes the screen until the fade ends; the port finishes that fade in this tick at the same end alpha, colour and flags, then resumes the script the way the un-skipped completion tick does.
          const kind = this.wait;
          let steps = 0;
          while (this.wait === kind) {
            if (++steps > 64) this.halt({ message: `Game: fade skip did not settle at map ${this.mapId}` });
            const record = kind === 'fade' ? this.fade : this.game.screenAlpha;
            const phaseBefore = record?.phase;
            if (kind === 'fade') this.progressFade();
            else this.progressScreenAlpha();
            if (phaseBefore === 'settle') break;
          }
          return this.snapshot();
        }
        case 'yieldTo': {
          const action = this.yieldTo;
          this.yieldTo = null;
          this.wait = null;
          this.fireYieldAction(action);
          if (this.wait === null && this.funcQueue.length === 0) {
            this.skipping = false;
            return this.snapshot();
          }
          continue;
        }
        case 'popup':
        case 'select':
          return this.snapshot();
        case 'loader':
          if (this.gamePack.id !== 1) this.halt({ message: `Game: unsupported loader owner for pack ${this.gamePack.id}` });
          this.skipping = false;
          this.nativeSkipKeepReplace = false;
          return this.snapshot();
        case 'minigame':
        case 'gameover':
        case 'credits':
          // The handoff ends the EventMgr movie (op19 mirrors native
          // endEvent(0); GameOver/MiniGame/credits own the following
          // input). The per-event flag must not survive into the
          // terminal wait: the host response APIs are skip-gated and
          // every key is ignored while _bSkipEvent holds.
          this.skipping = false;
          this.nativeSkipKeepReplace = false;
          return this.snapshot();
        default:
          this.halt({ message: `Game: unknown wait kind ${this.wait} at map ${this.mapId}` });
      }
    }
  }

  /**
   * Skip flag access (native _bSkipEvent 0x8bbd8: set by the '#' key /
   * right SKIP softkey via EventMgr_KeyPressed 0x379ac..0x379c4, cleared by
   * EvetMgr_stopSkip 0x35570). While set every further key is ignored and
   * the renderer holds its frame; tick() applies the movieSkip policy.
   */
  setSkipEvent(flag) {
    this.throwIfBlocked();
    if (this.gamePack.id === 1 && this.wait === 'loader') return this.snapshot(); // MainFrame_NullKey
    if (flag === true && this.gamePack.id === 1) {
      // Approved ROP1-B252 (S09-02): a '#' EventMgr_KeyPressed
      // 0x379ac..0x379c0 accepts while the choice sits at phase 0
      // (EventMgr_isSelectPopup 0x35554..0x35560 needs phase > 0) or while
      // the one-frame opcode-20 yield runs (EventMgr_onFunctions
      // 0x38b2c..0x38b44) is kept across that replacement instead of being
      // cleared by endEvent(0)->initTemp 0x37fbc..0x37fd0. A skip armed in
      // any other frame is ordinary and the replacement still ends it.
      // S01-01: keep only an opcode-20 yield that follows a 50/51 confirmed in the same function (map 12 F21 has none, endEvent clears its skip).
      this.nativeSkipKeepReplace = (this.wait === 'select'
          && this.select !== null && this.select.confirmed === true)
        || (this.wait === 'yieldTo' && this.yieldTo?.op === 20 && this.nativeYieldFollowsChoice());
    } else if (flag !== true) {
      this.nativeSkipKeepReplace = false;
    }
    this.skipping = flag === true;
    return this.snapshot();
  }

  /** True while event fast-forward holds (snapshot().skipping). */
  isSkipping() {
    return this.skipping === true;
  }

  /**
   * '#' admission at a wait (EventMgr_KeyPressed 0x379ac..0x379c4: the
   * skip byte is set unless a popup descriptor or a select phase owns the
   * key). Room idle, an active choice, a live popup descriptor, the pack-1
   * loader and the terminal handoffs never admit it. Approved ROP1-B252
   * (S09-02) uses this to replay a kept skip at the continuation event's
   * first wait.
   */
  nativeKeptSkipAdmitted() {
    if (this.wait === null || this.wait === undefined) return false;
    switch (this.wait) {
      case 'select':
      case 'loader':
      case 'minigame':
      case 'gameover':
      case 'credits':
      case 'blocked':
        return false;
      case 'popup':
        // EventMgr_KeyPressed 0x379b4 tests isNtPopup: only an already
        // closed descriptor admits '#', in packs 2-6 never.
        return this.gamePack.id === 1 && this.popup === null && this.select === null;
      default:
        return true;
    }
  }

  /**
   * S01-01: true when the live opcode-20 yield (EventMgr_onFunctions 0x38b2c)
   * follows a choice (opcode 50/51) already executed in the same function
   * (the queue head's executed prefix). Approved ROP1-B252 keeps a skip only
   * for that post-choice yield; any other yield's skip is cleared by
   * endEvent(0) -> initTemp 0x37fbc before the continuation.
   */
  nativeYieldFollowsChoice() {
    const head = this.funcQueue[0];
    if (!head || !Array.isArray(head.instructions)) return false;
    const pc = Number.isInteger(head.pc) ? head.pc : 0;
    for (let i = 0; i < pc && i < head.instructions.length; i++) {
      const opcode = head.instructions[i]?.opcode;
      if (opcode === 50 || opcode === 51) return true;
    }
    return false;
  }

  /** Pack 3: EventMgr_initTextBox @0x48b8c zeroes MainFrame_Get()[0] (@0x48bd4-@0x48bdc).
   *  Overridden by GameSessionRop3, and provided on the shared GameSession base so
   *  generic tests and shared sessions running pack 3 execute the reset without throwing. */
  _initTextBoxClock() {
    this._mainFrameCount = 0;
  }

  /**
   * OK tap during an opcode-14 delay (EventMgr_KeyPressed 0x379d0..0x37a00):
   * zeroes _scriptDelay (GOT 0x8ba1c) so the wait completes on the next
   * tick (0x37ea4..0x37ec0). No effect in other waits; no-op while
   * skipping (skip already zeroes delays and ignores keys 0x37914..0x37920).
   */
  cutDelay() {
    this.throwIfBlocked();
    if (this.skipping) return this.snapshot();
    if (this.wait === 'delay') {
      this.delayTicks = 0;
    }
    return this.snapshot();
  }

  /**
   * Advance the Pack-1 OUT map-effect draw counter (cam[0x49] u8) after an
   * owned drawMap paint (drawMap 0x4fde8..0x4fdfc for state 7 blind mode 1;
   * 0x4ffd4..0x4fff8 for state 5 coverOut). Covered rooms (drawMap 0x4f7a8,
   * cam[0x4c] != 0) and settled/inactive effects do not reach the jump table.
   */
  commitMapEffectDraw(paintedFx = this.mapFx) {
    if (this.gamePack.id !== 1 || this.game.covered === true) return;
    const fx = this.mapFx;
    if (fx === null || fx.settle === true) return;
    if (paintedFx !== undefined && paintedFx !== null
      && (paintedFx.kind !== fx.kind || paintedFx.mode !== fx.mode
        || (Number.isInteger(paintedFx.drawCount) && paintedFx.drawCount !== fx.drawCount))) {
      return;
    }
    if ((fx.kind === 'blind' && fx.mode !== 0) || fx.kind === 'coverOut') {
      fx.drawCount = ((fx.drawCount ?? 0) + 1) & 0xff;
    }
  }

  /**
   * ACKNOWLEDGEMENT AFTER the host paints: records one effect-sprite
   * paint (counter += 1, frame = counter % N), advances the Pack-1 OUT
   * map-effect draw counter when EventMgr_Render drew the map, and
   * decrements the title counter once (including 0 -> -1). Never pumps the
   * script; completion is observed by the next tick. `advanceFrame()` is an
   * alias.
   */
  didRender() {
    this.throwIfBlocked();
    if (this.gamePack.id === 1 && this.wait === 'loader') return this.snapshot(); // reservation had no paint
    if (this.gamePack.id === 1 && this.alpha !== 0 && this.dialogue?.mode !== 2) {
      this.commitMapEffectDraw();
    }
    const sprite = this.effectSprite;
    if (sprite !== null && sprite.mode !== -1) {
      if (!Number.isInteger(sprite.frameCount) || sprite.frameCount <= 0) {
        this.halt({ message: `Game: effect sprite ${sprite.id} seq ${sprite.seq} has no frames`, opcode: null });
      }
      if (!(sprite.mode === 0 && sprite.counter >= sprite.frameCount)) {
        sprite.counter += 1;
        sprite.frame = sprite.counter % sprite.frameCount;
      }
    }
    if (this.game.titleCounter !== null) {
      this.game.titleCounter -= 1;
    }
    return this.snapshot();
  }

  advanceFrame() {
    return this.didRender();
  }

  /**
   * User advances the blocking textbox (native initTextBox: text/face/
   * closeup/speaker are cleared BEFORE the script resumes). Throws when
   * not in a dialogue wait or while a select popup is active (the select
   * wait owns its body text until respondSelect). Never auto-advances.
   */
  advanceDialogue() {
    this.throwIfBlocked();
    // While _bSkipEvent holds every key is ignored (0x37914..0x37920):
    // input APIs are no-ops and the skip tick owns progress.
    if (this.skipping) return this.snapshot();
    if (this.wait !== 'dialogue') {
      throw new Error(`advanceDialogue: not waiting for dialogue (wait=${this.wait})`);
    }
    if (this.select !== null) {
      throw new Error('advanceDialogue: select popup owns its body text; call respondSelect');
    }
    this.nativeWaitAck = null;
    this.dialogue = null;
    this.wait = null;
    this.pump();
    return this.snapshot();
  }

  /** User dismisses an acquisition popup; throws when none waits. */
  dismissPopup() {
    this.throwIfBlocked();
    if (this.skipping) return this.snapshot();
    if (this.wait !== 'popup') {
      throw new Error(`dismissPopup: not waiting for popup (wait=${this.wait})`);
    }
    this.nativeWaitAck = null;
    this.popup = null;
    this.wait = null;
    this.pump();
    return this.snapshot();
  }

  /** Pack1 input seam: keyPressedInTextBox only sets _proceedTalk. The
   * following tickTextBox/tickMovie owns retirement and the script pump.
   * Legacy direct advanceDialogue/dismissPopup callers remain immediate. */
  requestDialogueAdvance(isCurrentOwner) {
    return this.requestNativeWaitAck('dialogue', isCurrentOwner);
  }

  /** Ordinary Pack1 OK is one proceed bit, not an input-time decision to
   * fill, turn, or retire. The host owns font/page state and services that
   * state once from this VM's regular textbox tick. */
  requestDialogueProceed(isCurrentOwner, service) {
    if (typeof service !== 'function') throw new TypeError('Native dialogue proceed requires a textbox service');
    return this.requestNativeWaitAck('dialogue', isCurrentOwner, service);
  }

  /** closeEvtPopup retires its descriptor at key time, but its event owner
   * and token survive until the following EventMgr_Render services it. */
  requestPopupDismiss(isCurrentOwner) {
    return this.requestNativeWaitAck('popup', isCurrentOwner);
  }

  hasPendingNativeWaitAck() {
    return this.nativeWaitAck != null;
  }

  requestNativeWaitAck(kind, isCurrentOwner, service = null) {
    this.throwIfBlocked();
    if (this.gamePack.id !== 1 && this.gamePack.id !== 2) throw new Error('Native wait acknowledgement requires Pack1 or Pack2');
    if (typeof isCurrentOwner !== 'function') throw new TypeError('Native wait acknowledgement requires an owner guard');
    if (this.skipping || !isCurrentOwner() || this.nativeWaitAck != null) return false;
    if (!['dialogue', 'popup'].includes(kind) || this.wait !== kind || this.select !== null || this[kind] == null) {
      throw new Error(`Native wait acknowledgement: invalid ${kind} owner (wait=${this.wait})`);
    }
    // EventMgr_isNtPopup accepts types 0..2 in Pack 1, and unsigned 0..3 in Pack 2 (@0x397bc cmp #3).
    // Select and the other specialized popup owners do not share this key contract.
    const allowedPopupTypes = this.gamePack.id === 2 ? [0, 1, 2, 3] : [0, 1, 2];
    if (kind === 'popup' && !allowedPopupTypes.includes(this.popup.type)) {
      throw new Error(`Native wait acknowledgement: unsupported popup type ${this.popup.type}`);
    }
    this.nativeWaitAck = { kind, mapId: this.mapId, owner: this[kind], queueHead: this.funcQueue[0], isCurrentOwner, service };
    if (kind === 'popup' || (this.gamePack.id === 2 && kind === 'dialogue')) this[kind] = null;
    return true;
  }

  cancelNativeWaitAck() {
    const ack = this.nativeWaitAck;
    this.nativeWaitAck = null;
    // Cancellation of an obsolete host request must not leave an orphaned
    // popup wait. Restore only this exact untouched wait, never a new owner.
    if (ack?.kind === 'popup' && this.mapId === ack.mapId && this.wait === 'popup'
      && this.popup === null && this.funcQueue[0] === ack.queueHead) this.popup = ack.owner;
    if (ack?.kind === 'dialogue' && this.mapId === ack.mapId && this.wait === 'dialogue'
      && this.dialogue === null && this.funcQueue[0] === ack.queueHead) this.dialogue = ack.owner;
  }

  consumeNativeWaitAck() {
    const ack = this.nativeWaitAck;
    if (ack == null) return false;
    if (!this.nativeWaitAckIsCurrent()) { this.cancelNativeWaitAck(); return false; }
    if (ack.kind === 'dialogue' && ack.service !== null) {
      const result = ack.service();
      this.nativeDialogueServiceCount += 1;
      this.nativeDialoguePaintReceipt = {
        ack, textbox: ack.owner, sequence: this.nativeDialogueServiceCount, consumed: false,
      };
      if (!this.nativeWaitAckIsCurrent()) { this.cancelNativeWaitAck(); return false; }
      if (result === 'pending') return false; // zero-total initialization keeps _proceedTalk
      if (result === 'serviced') { this.nativeWaitAck = null; return true; }
      if (result !== 'retire') throw new Error(`Native dialogue proceed: invalid service result ${String(result)}`);
    }
    this.nativeWaitAck = null;
    if (ack.kind === 'dialogue') this.dialogue = null;
    this.wait = null;
    this.pump();
    // Do not service a new delay/text/loader/mini/choice in this same tick.
    return true;
  }

  nativeWaitAckIsCurrent() {
    const ack = this.nativeWaitAck;
    return ack != null && [1, 2].includes(this.gamePack.id) && this.mapId === ack.mapId && this.wait === ack.kind
      && this.funcQueue[0] === ack.queueHead && this.select === null
      && (ack.kind === 'dialogue' ? (this.dialogue === ack.owner || this.dialogue === null) : this.popup === null)
      && ack.isCurrentOwner();
  }

  /**
   * Host answers a blocking choice (opcodes 50/51). Sets the selected
   * option's quest switch to 1 (EventMgr_KeyPressed confirm path) and
   * resumes. Never autoselects: throws unless a select waits, rejects
   * out-of-range indices.
   *
   * Native seam (op50 three/op51 two): the original confirm sets the
   * selected quest bit immediately then runs eight real paints before
   * resuming. beginSelectConfirm commits the quest + selectResult
   * exactly once while retaining the select wait/body/queue (no pump);
   * finishSelectResume requires the same pending identity + confirmed
   * state and pumps once only. respondSelect composes both synchronously
   * for the established nonvisual engine consumer.
   */
  beginSelectConfirm(index, expectedId = undefined) {
    this.throwIfBlocked();
    if (this.skipping) return this.snapshot();
    if (this.wait !== 'select' || this.select === null) {
      throw new Error(`beginSelectConfirm: not waiting for selection (wait=${this.wait})`);
    }
    if (expectedId !== undefined && expectedId !== null && expectedId !== this.select.id) {
      throw new Error(`beginSelectConfirm: stale choice id ${String(expectedId)} (live ${String(this.select.id)})`);
    }
    if (this.select.confirmed === true) {
      throw new Error('beginSelectConfirm: choice already confirmed');
    }
    if (!Number.isInteger(index) || index < 0 || index >= this.select.options.length) {
      throw new RangeError(`beginSelectConfirm: index ${index} out of range for ${this.select.options.length} options`);
    }
    const option = this.select.options[index];
    setSwitchQuest(this.game, option.questId, 1);
    this.effects.push({ type: 'selectResult', mapId: this.mapId, index, questId: option.questId, selectId: this.select.id, gen: this.select.gen ?? null });
    this.select.selected = index;
    this.select.confirmed = true;
    this.select.confirmedIndex = index;
    this.select.questId = option.questId;
    return this.snapshot();
  }

  /**
   * Delayed resume after the eight real choice paints. Requires the same
   * pending request identity (select id) and confirmed state; pumps once
   * only. Clears the retained select wait/body and resumes the queue.
   */
  finishSelectResume(expectedId) {
    this.throwIfBlocked();
    if (this.wait !== 'select' || this.select === null) {
      throw new Error(`finishSelectResume: not waiting for selection (wait=${this.wait})`);
    }
    if (typeof expectedId !== 'string' || expectedId.length === 0) {
      throw new TypeError('finishSelectResume: select id required');
    }
    if (expectedId !== this.select.id) {
      throw new Error(`finishSelectResume: stale choice id ${String(expectedId)} (live ${String(this.select.id)})`);
    }
    if (this.select.confirmed !== true) {
      throw new Error('finishSelectResume: choice not confirmed');
    }
    const finished = { index: this.select.confirmedIndex, questId: this.select.questId, selectId: this.select.id };
    // Approved ROP1-B153 (S10-02): the APK's EventMgr_drawSelect 0x35b48 phase-0 tail (0x35c20 -> EventMgr_closeEvtPopup 0x354dc) is unreachable because EventMgr_Render reaches drawSelect only through EventMgr_isSelectPopup 0x35534 (type==3 && phase>0) and EventMgr_tickMovie arm 50/51 (0x37d44) only clears lastFuncIndex, so _evtNtPopup stays {type 3, phase 0}; the port drops the select record here instead of retaining a stale popup.
    this.select = null;
    if (this.gamePack?.id !== 2 || this.dialogue?.closed === true) {
      this.dialogue = null;
    }
    this.wait = null;
    this.effects.push({ type: 'selectResume', mapId: this.mapId, ...finished });
    if (this.gamePack?.id !== 2) {
      this.pump();
    }
    return this.snapshot();
  }

  /**
   * Legacy synchronous answer for a FRESH unconfirmed blocking choice:
   * validates the index, commits the quest (begin) and resumes (finish)
   * in one call. Once confirmed, EVERY call rejects — valid and invalid
   * indices alike — preserving wait/body/queue/chosen quest/effects; only
   * the dedicated finishSelectResume may release after verified host paint.
   */
  respondSelect(index) {
    this.throwIfBlocked();
    if (this.wait !== 'select' || this.select === null) {
      throw new Error(`respondSelect: not waiting for selection (wait=${this.wait})`);
    }
    if (this.select.confirmed === true) {
      throw new Error('respondSelect: choice already confirmed; finishSelectResume releases after the native paint countdown');
    }
    if (!Number.isInteger(index) || index < 0 || index >= this.select.options.length) {
      throw new RangeError(`respondSelect: index ${index} out of range for ${this.select.options.length} options`);
    }
    const liveId = this.select.id;
    this.beginSelectConfirm(index, liveId);
    const snap = this.finishSelectResume(liveId);
    if (this.gamePack?.id === 2 && this.wait === null) {
      this.dialogue = null;
      this.pump();
      return this.snapshot();
    }
    return snap;
  }

  /**
   * Atomic validated minigame handoff (MiniGame_ExitMiniGame 0x54234).
   * Accepts the actual mini-pack completion `{ id, outcome, ... }` where
   * outcome is success|failure|return|timeout. Validation, in order:
   * pending minigame wait with matching id, known outcome, id 0..6, and
   * rejection of ID3 success (the slate UI never produces it). The
   * external success flag is never trusted: the bit comes from the
   * native MINIGAME_SUC_SWITCH table. Success sets only its own event
   * bit; failure/return never clear acquired bits. Non-timeout outcomes
   * reload the ORIGINAL room and run entry chunk 0 (reward/door
   * follow-ups live there); the old VM tail is discarded, never resumed.
   * Timeout sets bit 110, stops the timer, and enters GameOver kind 0
   * directly (never room event 11, never a success bit).
   */
  resolveMinigame(pack) {
    this.throwIfBlocked();
    if (this.wait !== 'minigame' || this.pendingRequest === null || this.pendingRequest.type !== 'minigame') {
      throw new Error(`resolveMinigame: not waiting for minigame (wait=${this.wait})`);
    }
    if (pack === null || typeof pack !== 'object') {
      throw new TypeError('resolveMinigame: pack { id, outcome } is required');
    }
    const pendingId = this.pendingRequest.id;
    if (!Number.isInteger(pack.id) || pack.id !== pendingId) {
      throw new RangeError(`resolveMinigame: pack id ${pack?.id} does not match pending minigame ${pendingId}`);
    }
    if (!MINIGAME_OUTCOMES.includes(pack.outcome)) {
      throw new RangeError(`resolveMinigame: unsupported outcome ${pack?.outcome}`);
    }
    const minigameMaxId = this.gamePack?.minigames?.maxId ?? 6;
    if (pack.id < 0 || pack.id > minigameMaxId) {
      throw new RangeError(`resolveMinigame: unsupported minigame id ${pack.id}`);
    }
    const originMap = this.mapId;
    if (pack.outcome === 'timeout') {
      if (this.gamePack.id === 1) { this.pendingTimerExpiry = false; this.pendingTimerExpiryMapId = null; } // S02-01: an abandoned hold takes its origin with it.
      this.effects.push({ type: 'minigameResult', mapId: originMap, minigameId: pack.id, outcome: 'timeout', flagSet: null, originMap });
      // Approved ROP1-B64 (S17-07): APK skips the room's ending/save event on mini expiry; dispatch the armed room timer's event11.
      if (this.gamePack.id === 1 && this.game.timer?.running && this.game.timer.minutes > 0) {
        this.pendingRequest = null;
        this.endEventToIdle();
        if (this.fireTimerExpiry()) return this.snapshot();
      }
      // A standalone mini timeout or a map without event11 retains its
      // direct death path; a missing room script must not leave it idle.
      setSwitchEvent(this.game, TIMER_EVENT_BIT, 1);
      this.game.timer = { minutes: 0, running: false };
      this.pendingRequest = { type: 'gameover', id: 0 };
      this.effects.push({ type: 'gameover', mapId: originMap, gameOverId: 0, via: 'minigameTimeout' });
      this.wait = 'gameover';
      return this.snapshot();
    }
    const flag = pack.outcome === 'success' ? MINIGAME_SUCCESS_FLAGS[pack.id] : null;
    if (flag !== null) {
      setSwitchEvent(this.game, flag, 1);
    }
    this.pendingRequest = null;
    this.effects.push({ type: 'minigameResult', mapId: originMap, minigameId: pack.id, outcome: pack.outcome, flagSet: flag, originMap });
    if (this.gamePack.id === 1) {
      // Native MiniGame_ExitMiniGame reserves loader7 and returns with the
      // last result-popup pixels intact. Loading/room paint belong to the
      // next outer Process, not this retiring mini's KeyProc.
      this.nativeWaitAck = null;
      this.funcQueue = [];
      this.yieldTo = null;
      this.delayTicks = 0;
      this.dialogue = null;
      this.popup = null;
      this.select = null;
      this.skipping = false;
      this.pendingMapId = null;
      this.pendingLoader = { kind: 7, reason: 'minigame-exit', originMapId: originMap, targetMapId: originMap };
      this.wait = 'loader';
      this.effects.push({ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...this.pendingLoader });
      return this.snapshot();
    }
    this.enterMap(originMap);
    return this.snapshot();
  }

  /**
   * Explicit GameOver resolution for typed pending kinds 0..3
   * (GameOver_end 0x3e41c). Never auto-resolves and never returns to
   * plain room idle:
   * - kind 0: exact partial checkpoint reset, then Pack1 reserves loader7
   *   for map 16 (retry); its next outer tick owns map initialization.
   * - kind 1: Pack1 reserves loader6/-3; its next tick resets the run and
   *   starts map 105 with route flag 1. Other packs retain immediate entry.
   * - kind 2: Pack1 reserves loader10; the next tick emits the credits
   *   request. Other packs retain immediate credits. No save/ending bit.
   * - kind 3: return to menu (no save, no unlock).
   * Profile endings/options always survive.
   */
  resolveGameOver() {
    this.throwIfBlocked();
    if (this.wait !== 'gameover' || this.pendingRequest === null || this.pendingRequest.type !== 'gameover') {
      throw new Error(`resolveGameOver: not waiting for game over (wait=${this.wait})`);
    }
    const kind = this.pendingRequest.id;
    if (!Number.isInteger(kind) || kind < 0 || kind > 3) {
      this.halt({ message: `Game: unsupported game-over kind ${kind} at map ${this.mapId}` });
    }
    this.pendingRequest = null;
    if (this.gamePack.id === 1) { this.pendingTimerExpiry = false; this.pendingTimerExpiryMapId = null; } // S02-01: terminal game-over ends any held expiry with it.
    if (kind === 0) {
      this.applyGameOverRetryReset();
      this.effects.push({ type: 'gameoverResolve', mapId: this.mapId, kind });
      if (this.gamePack.id === 1) {
        // GameOver_end @3e490 resets retry banks, then @3e468 reserves
        // loader7. The terminating Render retains its last GO picture;
        // only the next LoadFrame_Process @4d728 initializes map16.
        // Drain the retired event without resetting its scene/paint state.
        this.nativeWaitAck = null;
        this.funcQueue = [];
        this.yieldTo = null;
        this.delayTicks = 0;
        this.dialogue = null;
        this.popup = null;
        this.select = null;
        this.skipping = false;
        this.pendingMapId = null;
        this.pendingLoader = { kind: 7, reason: 'gameover-retry', originMapId: this.mapId, targetMapId: GAMEOVER_RETRY_MAP };
        this.wait = 'loader';
        this.effects.push({ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...this.pendingLoader });
        return this.snapshot();
      }
      this.enterMap(GAMEOVER_RETRY_MAP);
      return this.snapshot();
    }
    if (kind === 1) {
      if (this.gamePack.id === 1) {
        // GameOver_end @3e46c selects -3/loader6 and releases GO art only.
        // The next LoadFrame_Process @4d774 resets banks/items; @4d82c
        // zeros playtime and selects route1/map105. Keep the old map and
        // run untouched until that Process owns initialization.
        this.nativeWaitAck = null;
        this.funcQueue = [];
        this.yieldTo = null;
        this.delayTicks = 0;
        this.dialogue = null;
        this.popup = null;
        this.select = null;
        this.skipping = false;
        this.pendingMapId = null;
        this.pendingLoader = { kind: 6, reason: 'gameover-nextcycle', originMapId: this.mapId, targetMapId: NEW_GAME_MAP_ID, route: 1 };
        this.wait = 'loader';
        this.effects.push({ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...this.pendingLoader });
        return this.snapshot();
      }
      this.game = createGameState({ clearCount: 1 });
      // Approved ROP1-B129 (S11-02, round 14): APK retains stale _useData across next-cycle restart; port starts from reset tuple.
      if (this.gamePack.id === 1) initUseData(this.game);
      this.resetTransient();
      this.effects.push({ type: 'gameoverResolve', mapId: null, kind, route: 1 });
      this.enterMap(NEW_GAME_MAP_ID);
      return this.snapshot();
    }
    if (kind === 2) {
      if (this.gamePack.id === 1) {
        // GameOver_end reserves loader10; LoadFrame_Process owns the
        // following credits initialization. Keep the final GO scene intact.
        this.nativeWaitAck = null;
        this.funcQueue = [];
        this.yieldTo = null;
        this.delayTicks = 0;
        this.dialogue = null;
        this.popup = null;
        this.select = null;
        this.skipping = false;
        this.pendingMapId = null;
        this.pendingLoader = { kind: 10, reason: 'gameover-credits', originMapId: this.mapId, gameOverId: 2 };
        this.wait = 'loader';
        this.effects.push({ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...this.pendingLoader });
        return this.snapshot();
      }
      this.pendingRequest = { type: 'credits', gameOverId: 2 };
      this.effects.push({ type: 'credits', mapId: this.mapId, gameOverId: 2 });
      this.wait = 'credits';
      return this.snapshot();
    }
    if (this.gamePack.id === 1) {
      // GameOver_end kind3 @3e484..3e48c selects loader5. Its final
      // no-draw Render retains map/banks; next Process installs MenuFrame.
      this.nativeWaitAck = null;
      this.funcQueue = [];
      this.yieldTo = null;
      this.delayTicks = 0;
      this.dialogue = null;
      this.popup = null;
      this.select = null;
      this.skipping = false;
      this.pendingMapId = null;
      this.pendingLoader = { kind: 5, reason: 'gameover-menu', originMapId: this.mapId, gameOverId: 3 };
      this.wait = 'loader';
      this.effects.push({ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...this.pendingLoader });
      return this.snapshot();
    }
    return this.returnToMenu(3);
  }

  /** StepRelease (0x3def8): credits reserve MenuFrame for the next Process. */
  resolveCredits() {
    this.throwIfBlocked();
    if (this.wait !== 'credits' || this.pendingRequest?.type !== 'credits'
      || this.pendingRequest.gameOverId !== 2) {
      throw new Error(`resolveCredits: not waiting for credits (wait=${this.wait})`);
    }
    if (this.gamePack.id !== 1) return this.returnToMenu(2);
    this.pendingRequest = null;
    { this.pendingTimerExpiry = false; this.pendingTimerExpiryMapId = null; } // S02-01: credits ends any held expiry with it.
    this.nativeWaitAck = null;
    this.funcQueue = [];
    this.yieldTo = null;
    this.delayTicks = 0;
    this.dialogue = null;
    this.popup = null;
    this.select = null;
    this.skipping = false;
    this.pendingMapId = null;
    this.pendingLoader = { kind: 5, reason: 'credits-menu', originMapId: this.mapId, gameOverId: 2 };
    this.wait = 'loader';
    this.effects.push({ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...this.pendingLoader });
    return this.snapshot();
  }

  /**
   * Return to menu (loader 5): no run save, no ending unlock. Allowed
   * from credits/gameover waits or clean idle; never aborts an
   * in-flight event. The menu state is mapId null with an empty queue.
   */
  returnToMenu(kind = null) {
    this.throwIfBlocked();
    if (this.gamePack.id === 1 && this.pendingLoader != null) {
      throw new Error('returnToMenu: pending loader in flight');
    }
    const eventWaits = ['delay', 'animation', 'image', 'yield', 'yieldTo', 'camera', 'cursor',
      'effect', 'mapEffect', 'focus', 'fade', 'fade44', 'shake', 'title', 'dialogue', 'popup', 'select'];
    // Entries already at EOF are consumed, not in flight.
    this.funcQueue = this.funcQueue.filter((entry) => entry.pc < entry.instructions.length);
    if (this.funcQueue.length > 0 || eventWaits.includes(this.wait)) {
      throw new Error(`returnToMenu: event busy (wait=${this.wait}, queued=${this.funcQueue.length})`);
    }
    if (this.wait !== null && this.wait !== 'gameover' && this.wait !== 'credits') {
      throw new Error(`returnToMenu: cannot leave wait ${this.wait}`);
    }
    this.endEventToIdle();
    this.pendingRequest = null;
    if (this.gamePack.id === 1) {
      this.pendingLoader = null;
      this.pendingTimerExpiry = false; // S02-01: a held expiry and its origin are abandoned together.
      this.pendingTimerExpiryMapId = null;
    }
    this.mapId = null;
    this.effects.push({ type: 'menu', mapId: null, gameOverId: kind });
    return this.snapshot();
  }

  /**
   * Exact kind-0 retry reset (GameOver_initGame 0x3e274). Only the
   * enumerated fields reset; other run switches/items, the route flag,
   * and the profile survive. Applying newGame() here would discard
   * valid progression.
   */
  applyGameOverRetryReset() {
    setSwitchQuest(this.game, 0, 0);
    for (let id = 70; id <= 97; id++) setSwitchEvent(this.game, id, 0);
    for (let type = 29; type <= 43; type++) removeItemAll(this.game, type);
    if (this.gamePack.id === 1 && Array.isArray(this.pendingAcquisitions)
      && this.pendingAcquisitions.length > 0) {
      // GameOver_initGame 0x3e2a8..0x3e2c0 removes Item_removeItemAll
      // (0x4a2e8) over types 43..29, so the APK never keeps such an item
      // across the retry. Approved ROP1-B30 holds full-bag grants; drop the
      // held ones of those types too so the retried run matches the APK bag.
      this.pendingAcquisitions = this.pendingAcquisitions.filter(
        (packed) => packed % 100 < 29 || packed % 100 > 43,
      );
    }
    // Approved ROP1-B278 (S02-03): the APK's reset covers maps 17..20 only
    // (GameOver_initGame 0x3e2c4..0x3e2f0, r5 = 0x11..cmp 0x15), so map 21's
    // fish tank keeps its after-the-hair-dryer motion 2 although the puzzle
    // bits and the key roll back; the port resets maps 17..21 so the tank
    // returns to motion 0 with the rest of the rolled-back room.
    const spriteResetLastMap = this.gamePack.id === 1 ? 21 : 20;
    for (let mapId = 17; mapId <= spriteResetLastMap; mapId++) {
      const key = String(mapId);
      const bank = this.game.npcSwitches[key];
      if (bank === undefined) continue;
      for (let index = 0; index <= 7; index++) {
        if (bank[index] !== undefined) bank[index] = 0;
      }
    }
    for (let id = 37; id <= 44; id++) setSwitchKeyword(this.game, id, 0);
    setSwitchEvent(this.game, 112, 0);
    setSwitchEvent(this.game, 128, 0);
    if (this.game.clearCount > 0) {
      for (let id = 22; id <= 25; id++) setSwitchQuest(this.game, id, 0);
      for (let id = 124; id <= 127; id++) setSwitchEvent(this.game, id, 0);
      // Approved ROP1-B373 (S02-01): the APK's GameOver_initGame 0x3e274 has no setSwitchEvent(0xa3, 0): switch 163 (map 18's one-shot entry flag set by F3 with keywords 68/69 as '?') survives the retry, so re-entering map 18 runs F2 and keyword 69's '?' entry is missing; the port clears it too so F3 runs again and re-registers both keywords as '?', while opcode 56 still cannot lower a state-2 keyword (EventMgr_setSwitch 0x381b0 bgt) and the first cycle is untouched.
      if (this.gamePack.id === 1) setSwitchEvent(this.game, 163, 0);
      setSwitchKeyword(this.game, 69, 0);
      // Approved ROP1-B281 (S02-06): the APK resets keyword 69 only
      // (0x3e378..0x3e380), so keywords 68, 70 and 71 granted in the same
      // timed segment stay and opcode 56 refuses their re-grant (no
      // popup); the port resets them with 69 so the scenes grant them
      // again with the acquisition popup.
      if (this.gamePack.id === 1) {
        for (const id of [68, 70, 71]) setSwitchKeyword(this.game, id, 0);
      }
      // Approved ROP1-B279 (S02-04): the APK restores 정은영 to row 12 (her
      // death record), so the notebook lists her as dead until the arming
      // scene runs again; the port restores row 11, the row map 16
      // registered before the timed segment.
      const eunRow = this.gamePack.id === 1 ? 11 : 12;
      if (this.gamePack.id === 1) this.clearSameProfileRows(eunRow);
      setSwitchChar(this.game, eunRow, 1);
      if (this.gamePack.id === 1) this.clearSameProfileRows(21);
      setSwitchChar(this.game, 21, 1);
    } else if (this.gamePack.id === 1) {
      // Approved ROP1-B280 (S02-05): the APK returns in the first cycle
      // before its character block (0x3e32c..0x3e33c), so 정은영 and
      // 허강민 stay marked separated (or dead) after the retry although the
      // player is back where both are alive; the port restores the rows
      // that were active before the timed segment (map 102 row 10 state 1,
      // map 103 row 21 state 1).
      this.clearSameProfileRows(10);
      setSwitchChar(this.game, 10, 1);
      this.clearSameProfileRows(21);
      setSwitchChar(this.game, 21, 1);
    }
  }

  // ---- event dispatch (host input) ----

  get busy() {
    return this.error !== null || this.wait !== null || this.funcQueue.length > 0;
  }

  /**
   * Generic native dispatch checkAndDoEvent(triggerType, eventId):
   * rejects negative event ids and missing data (returns false, keeping
   * any side effects), rejects concurrent dispatch while an event or
   * popup is active (throws), otherwise queues and pumps once and
   * returns true when anything was enqueued.
   */
  dispatchEvent(triggerType, eventId) {
    this.throwIfBlocked();
    if (!Number.isInteger(triggerType) || triggerType < 0 || triggerType > 255) {
      throw new RangeError(`dispatchEvent: triggerType must be a u8, got ${triggerType}`);
    }
    if (!Number.isInteger(eventId)) {
      throw new TypeError(`dispatchEvent: eventId must be an integer, got ${eventId}`);
    }
    if (eventId < 0) return false;
    this.game.triggerType = triggerType;
    if (this.wait !== null || this.funcQueue.length > 0) {
      return false;
    }
    const map = this.mapsById.get(this.mapId);
    if (map === undefined) return false;
    const chunk = map?.conditions?.chunks?.find((item) => item.id === eventId);
    if (chunk === undefined) return false;
    const queued = this.evaluateAndQueue(map, chunk, eventId);
    if (queued.length === 0) return false;
    this.pump(true);
    return true;
  }

  /**
   * Inspect/confirm the object carrying an event id
   * (OnEventMsgOkKey 0x394e8: trigger type 1).
   */
  inspect(eventId) {
    return this.dispatchEvent(TRIGGER_INSPECT, eventId);
  }

  /**
   * Cursor reaches a map edge (onMsgMoveEdge 0x3949c): the signed
   * edgeMap[edge-1] value is the event id, gated by canMoveMap.
   * Returns false (no state change) when the edge is disabled.
   */
  moveEdge(edge) {
    this.throwIfBlocked();
    const mapped = edgeEventFor(this.game, edge);
    if (mapped < 0) {
      this.effects.push({ type: 'edgeBlocked', mapId: this.mapId, edge });
      return false;
    }
    return this.dispatchEvent(TRIGGER_ENTRY, mapped);
  }

  /**
   * Host timer clock reports expiry in the ordinary room path
   * (GameFrame_drawTimer): sets event bit 110, stops the timer, then
   * dispatches trigger 255 / event 11. Requires room idle; returns
   * false when chunk 11 is absent or enqueues nothing.
   */
  fireTimerExpiry({ nativeFrameTail = false } = {}) {
    this.throwIfBlocked();
    if ((!nativeFrameTail || this.gamePack.id !== 1) && (this.wait !== null || this.funcQueue.length > 0)) {
      throw new Error(`fireTimerExpiry: event busy (wait=${this.wait})`);
    }
    // A timer that was never started must not expire. `GameFrame_drawTimer
    // @0x3d240` returns early twice before it can ever reach the expiry tail
    // @0x3d620: once on the loaded flag [G+0x34] == 0 (@0x3d27c) and once on
    // the limit [G+0x8]+[G+0xc] == 0 (@0x3d288). This seam had neither check,
    // so a fresh session could fire expiry on {minutes: 0, running: false} and
    // set bit 110 without a clock ever having run.
    //
    // `minutes` here is the CONFIGURED LIMIT, not remaining time — op-set at
    // vm.js:2763 as `{ minutes, running: minutes !== 0 }`, with the countdown
    // owned by the host (`timerRun.endsAt`). So at honest expiry both are still
    // truthy and this gate cannot block a real timeout. Packs 2 and 3 already
    // gate their equivalents (rop2/vm-rop2.js:1353, rop3/vm-rop3.js:1660);
    // pack 1 was the only one without it.
    //
    // The native tail additionally requires elapsed >= limit (unsigned-64
    // compare @0x3d60c-0x3d6c8: high words @0x3d60c/0x3d614/0x3d618, low
    // words @0x3d6b8-0x3d6c4, expiry tail @0x3d620). The pack-1 VM is
    // clockless by design, so that compare lives host-side: the only
    // pack-1 caller, finishNativeRoomTimerPaint, fires solely on a genuine
    // zero receipt (running, or the expired-while-paused latch, plus a
    // drawn remainingMs === 0, i.e. endsAt <= now), so no map, timer
    // state, or player action can reach this seam early. This seam
    // therefore trusts its host receipt; RoP2/RoP3, whose VMs own their
    // clocks, additionally gate elapsedMs >= limitMs in-VM.
    const t = this.game.timer;
    if (!t?.running || !(t.minutes > 0)) {
      throw new Error(
        `fireTimerExpiry: the pack-1 room clock was never started (minutes=${t?.minutes}, running=${t?.running}); start it honestly first`,
      );
    }
    setSwitchEvent(this.game, TIMER_EVENT_BIT, 1);
    this.game.timer = { minutes: 0, running: false };
    this.effects.push({ type: 'timerExpiry', mapId: this.mapId });
    // Approved ROP1-B116 (S02-V01, round 10): the APK drops event 11 when drawTimer expires after a same-frame confirmation starts an event; the port holds event 11 pending and dispatches it when the blocking event ends.
    if (this.gamePack.id === 1) {
      this.pendingTimerExpiry = nativeFrameTail
        && (this.wait !== null || this.funcQueue.length > 0)
        && this.wait !== 'gameover'
        && this.wait !== 'credits';
      // S02-01: bind the hold to the map mounted at expiry; it is resolved on that map before any opcode-25 load.
      this.pendingTimerExpiryMapId = this.pendingTimerExpiry ? this.mapId : null;
    }
    return this.dispatchEvent(TRIGGER_ENTRY, TIMER_EVENT_CHUNK);
  }

  /**
   * Status-change latch for the post-drain chunk-1 recheck. Native
   * setters never raise it automatically, and neither does this engine;
   * the hook exists so the exact raising callers can be wired from
   * evidence without touching every switch write.
   */
  notifyStatusChanged() {
    this.game.statusChanged = true;
  }

  // ---- inventory / use-data host APIs (validated) ----

  /** Player picks an occupied inventory slot as the use item (0x4b3bc). */
  selectUseSlot(slot) {
    this.throwIfBlocked();
    setUseItemSlot(this.game, slot);
    this.effects.push({ type: 'useItem', mapId: this.mapId, slot, itemType: this.game.useData[0] });
    return this.snapshot();
  }

  /** Menu confirmation's setUseCursorIdx: item TYPE/image id, not slot. */
  setUseCursorIndex(index) {
    this.throwIfBlocked();
    if (!Number.isInteger(index) || index < -1) throw new RangeError('setUseCursorIndex: invalid item index');
    this.game.useCursorIdx = index;
    if (index !== -1) this.game.cursorType = 1;
    else if (this.game.cursorType === 1) this.game.cursorType = 0;
    if (this.gamePack.id === 1) this.nativeCursorInput?.setUseCursorIndex(index);
    return this.snapshot();
  }

  /** GameData_initUseData calls setUseCursorIdx(-1) only if an item is armed. */
  clearUseData() {
    if (this.gamePack.id === 1 && this.game.useData[0] >= 0) this.setUseCursorIndex(-1);
    initUseData(this.game);
    return this.snapshot();
  }

  /** Player picks a character for use (GameData_setUseChar 0x3b5d8). */
  selectUseChar(charId) {
    this.throwIfBlocked();
    setUseChar(this.game, charId);
    this.effects.push({ type: 'useChar', mapId: this.mapId, charId });
    return this.snapshot();
  }

  /**
   * Host pointer support: keep the VM cursor in the same map-space
   * state the pointer resolves to (host owns screen-to-world mapping
   * and hit order, then dispatches inspect/edge itself). Clamps to the
   * native Cursor_moveX/Y window 4..mapSize-10 per axis (0x312a4,
   * 0x312b4..0x312b8), so the cursor never leaves the map.
   */
  setCursorPos(x, y) {
    this.throwIfBlocked();
    if (!Number.isInteger(x) || !Number.isInteger(y)) {
      throw new TypeError(`setCursorPos: expected integer coordinates, got ${x},${y}`);
    }
    let cx = x;
    let cy = y;
    if (this.viewport !== null) {
      const hiX = Math.max(PLAYER_CURSOR_MIN, this.viewport.dims.w - PLAYER_CURSOR_MAX_MARGIN);
      const hiY = Math.max(PLAYER_CURSOR_MIN, this.viewport.dims.h - PLAYER_CURSOR_MAX_MARGIN);
      cx = Math.max(PLAYER_CURSOR_MIN, Math.min(hiX, cx));
      cy = Math.max(PLAYER_CURSOR_MIN, Math.min(hiY, cy));
    }
    this.game.cursor = { x: cx, y: cy };
    this.refreshNativeCursorContact();
    this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind: 'host', x: cx, y: cy });
    return this.snapshot();
  }

  /**
   * Native tap-to-move (GameFrame_checkTouchPoint 0x3c840..0x3c874 ->
   * Cursor_forTouchMoveX 0x31b3c / Cursor_forTouchMoveY 0x3109c ->
   * Cursor_moveDirectX 0x31b14 / Cursor_moveDirectY 0x31074 ->
   * Cursor_moveX 0x31118 / Cursor_moveY 0x30e9c): dx/dy = tapped - cursor,
   * Pack1 Map_InitFirstState selects move option 1: crossing a deadzone
   * reserves smooth camera motion for a later Process, without moving it
   * during this Render. Native touch calls Y then X; an explicit axis lets
   * the host preserve each call and its independent rejection boundary.
   * Other packs retain immediate ordinary follow. Returns { moved }.
   */
  touchMoveTo(worldX, worldY, { axis = null } = {}) {
    this.throwIfBlocked();
    if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) {
      throw new TypeError(`touchMoveTo: expected finite coordinates, got ${worldX},${worldY}`);
    }
    if (axis !== null && axis !== 'x' && axis !== 'y') throw new TypeError('touchMoveTo: invalid axis');
    // [audit-J1] Cursor_forTouchMoveY 0x310b8 / X 0x310c8 refuse while the
    // native cursor show byte (cursor+0x4c) is 0.
    if (this.game.cursorVisible === false) {
      return { moved: false };
    }
    if (this.viewport === null) throw new Error('touchMoveTo: no viewport loaded');
    if (this.wait !== null || this.funcQueue.length > 0) {
      throw new Error(`touchMoveTo: event busy (wait=${this.wait})`);
    }
    const view = {
      dims: { ...this.viewport.dims },
      displayed: { ...this.viewport.displayed },
      maxscroll: { ...this.viewport.maxscroll },
    };
    const dx = Math.round(worldX) - this.game.cursor.x;
    const dy = Math.round(worldY) - this.game.cursor.y;
    const next = this.gamePack.id === 1
      ? this.applyScriptedCursorDelta(view, dx, dy, axis === null ? ['y', 'x'] : [axis])
      : applyCursorDelta(this.game.cursor, this.camera, view, dx, dy);
    const moved = next.cursor.x !== this.game.cursor.x || next.cursor.y !== this.game.cursor.y
      || next.camera.x !== this.camera.x || next.camera.y !== this.camera.y;
    this.game.cursor = next.cursor;
    this.camera = next.camera;
    this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind: 'touch', x: next.cursor.x, y: next.cursor.y });
    return { moved };
  }

  /**
   * Native player direction step (Pack1 Cursor_MoveAndCheck uses option 1;
   * other packs keep ordinary follow). GameFrame_KeyProcess rejects directions while
   * getCameraState() != 0, so scripted camera owns movement while active).
   * Refuses while an event waits, the queue runs, or a scripted camera
   * move is ACTIVE (camera wait, effect flag, or unfinished phase).
   * Completed motions deliberately retain cameraTarget/cameraKind as
   * historical descriptors, so those alone never block: only the live
   * phase/effect/wait counts. Never touches edge dispatch (caller probes).
   * Speeds come from the live cursor bank (opcode 11; native 5/9).
   * Returns { snapshot, atEdge }: atEdge when the push direction reached
   * the world bound (caller may probe the native edge gate).
   */
  movePlayer(dirX, dirY, { fast = false, nativeKeyStep = null } = {}) {
    this.throwIfBlocked();
    // [audit-J1] Cursor_MoveAndCheck 0x3162c opens with the show-byte test at
    // 0x31650-0x31664 and bails before any move while cursorShow == 0.
    if (this.game.cursorVisible === false) {
      return { snapshot: this.snapshot(), atEdge: false };
    }
    if (this.wait !== null || this.funcQueue.length > 0) {
      throw new Error(`movePlayer: event busy (wait=${this.wait})`);
    }
    // GameFrame_KeyProcess 0x3d7ac..0x3d7b4 ignores keys while the
    // nonblocking option-1 reservation owns camera state (not an error).
    if (this.gamePack.id === 1 && this.cursorCameraTarget !== null) {
      return { snapshot: this.snapshot(), atEdge: false };
    }
    if (this.wait === 'camera' || this.cameraEffOn || this.cameraPhase !== null) {
      throw new Error('movePlayer: scripted camera owns movement');
    }
    for (const d of [dirX, dirY]) {
      if (!Number.isInteger(d) || d < -1 || d > 1) {
        throw new RangeError(`movePlayer: direction must be -1..1, got ${String(d)}`);
      }
    }
    if (this.viewport === null) throw new Error('movePlayer: no viewport loaded');
    // Cursor_MoveAndCheck chooses literal key steps independently of the
    // script-controlled cursor speed banks. Other packs retain their old path.
    if (this.gamePack.id === 1 && nativeKeyStep !== null && ![5, 6, 9, 40].includes(nativeKeyStep)) {
      throw new RangeError('movePlayer: invalid native direction step');
    }
    const step = this.gamePack.id === 1 && nativeKeyStep !== null
      ? nativeKeyStep : fast ? this.game.cursorFastSpd : this.game.cursorDefSpd;
    const view = {
      dims: { ...this.viewport.dims },
      displayed: { ...this.viewport.displayed },
      maxscroll: { ...this.viewport.maxscroll },
    };
    const next = this.gamePack.id === 1
      ? this.applyScriptedCursorDelta(view, dirX * step, dirY * step,
        [dirX !== 0 ? 'x' : null, dirY !== 0 ? 'y' : null].filter(Boolean))
      : playerMoveStep(this.game.cursor, this.camera, view, dirX, dirY, step);
    this.game.cursor = next.cursor;
    this.camera = next.camera;
    this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind: 'player', x: next.cursor.x, y: next.cursor.y });
    const hiX = Math.max(PLAYER_CURSOR_MIN, view.dims.w - PLAYER_CURSOR_MAX_MARGIN);
    const hiY = Math.max(PLAYER_CURSOR_MIN, view.dims.h - PLAYER_CURSOR_MAX_MARGIN);
    const atEdge = (dirX > 0 && next.cursor.x >= hiX) || (dirX < 0 && next.cursor.x <= PLAYER_CURSOR_MIN)
      || (dirY > 0 && next.cursor.y >= hiY) || (dirY < 0 && next.cursor.y <= PLAYER_CURSOR_MIN);
    return { snapshot: this.snapshot(), atEdge };
  }

  /** Cursor inspect (0) vs item-use (1) mode. */
  setCursorType(type) {
    this.throwIfBlocked();
    if (type !== 0 && type !== 1) {
      throw new RangeError(`setCursorType: expected 0 or 1, got ${type}`);
    }
    this.game.cursorType = type;
    if (this.gamePack.id === 1 && this.nativeCursorInput) {
      const input = this.nativeCursorInput;
      // Approved ROP1-B282 (S02-07): on a passable (open) door the cursor
      // shows the walk cursor whenever no item cursor is active, and key 1
      // toggles between the armed item cursor and the walk cursor there
      // (APK shows the hand cursor until the cursor moves, Cursor_changeCursor
      // 0x2fd94..0x2fe1c never writes the saved pre-foot type +0x34).
      const doorIndex = input.contact?.doorIndex ?? input.contact?.hit?.index ?? null;
      const door = doorIndex != null ? this.game.doors?.[doorIndex] : null;
      const onPassableDoor = input.contact?.hit?.kind === 'door' && (door?.imageIndex ?? -1) === -1
        && (door?.state ?? 0) !== 0 && (input.contact?.edge ?? 0) === 0;
      if (onPassableDoor) {
        if (type === 0) {
          // Hand value on a passable door is the walk cursor, but an already
          // shown walk cursor is not re-entered: the APK keeps the running
          // motion and the _iPlayMotCnt model there (Cursor_ChangeFootCursor
          // 0x2fd1c..0x2fd28 refuses a nested entry). Re-entering would
          // reset the count to 0 and drop the motion.
          if (input.visualMode !== 'foot') {
            input.syncMovementMode('examine');
            input.syncMovementMode('foot');
          }
        } else {
          input.changeType('item');
        }
      } else if (input.visualMode !== 'foot') {
        input.syncMovementMode(type === 1 ? 'item' : 'examine');
      }
    }
    this.effects.push({ type: 'cursorType', mapId: this.mapId, cursorType: type });
    return this.snapshot();
  }

  /** Queued host effects since the last drain; clears the queue. */
  drainEffects() {
    const pending = this.effects;
    this.effects = [];
    return pending;
  }

  // ---- renderer view ----

  /** Renderer view (deep copy; safe to retain). */
  snapshot() {
    const status = this.error !== null ? 'blocked'
      : this.wait !== null ? 'waiting'
        : (this.funcQueue.length > 0 ? 'waiting' : 'done');
    const current = this.funcQueue[0] ?? null;
    return {
      mapId: this.mapId,
      funcId: current === null ? null : current.id,
      pc: current === null ? 0 : current.pc,
      queue: this.funcQueue.map((entry) => ({ id: entry.id, pc: entry.pc, length: entry.instructions.length })),
      status,
      wait: this.error !== null ? 'blocked' : this.wait,
      triggerType: this.game.triggerType,
      delayTicks: this.delayTicks,
      effectImage: this.effectImage === null ? null : { ...this.effectImage },
      effectSprite: this.effectSprite === null ? null : { ...this.effectSprite },
      dialogue: this.dialogue === null ? null : {
        ...this.dialogue,
        face: this.dialogue.face === undefined ? undefined : (this.dialogue.face === null ? null : { ...this.dialogue.face }),
        closeup: this.dialogue.closeup === undefined ? undefined : (this.dialogue.closeup === null ? null : { ...this.dialogue.closeup }),
      },
      black: this.black,
      // Native _screenAlpha slot (GOT 0x510 -> 0x8ba30): -1 = no overlay;
      // 0..255 = overlay fill alpha (255-alpha)/255 in screenColor.
      alpha: this.alpha,
      // Native EventMgr color struct (EventMgr_setColor 0x35594): black
      // default; white for op47 kinds 2/3; RGB from op44.
      screenColor: { ...this.screenColor },
      // Active map effect while effOn (procCamera states 3/5/6/7/8); the
      // persistent blind/cover/flash records below survive completion.
      mapEffect: this.mapFx === null || this.mapFx.settle === true ? null : { ...this.mapFx },
      // Native camera+0x4c persistent cover (set by CoverOut/BlindOut
      // completion or skip, cleared by CoverIn/BlindIn and map loads).
      covered: this.game.covered === true,
      // Native _bSkipEvent: the renderer holds its frame while true.
      skipping: this.skipping === true,
      camera: { ...this.camera },
      cameraTarget: this.cameraTarget === null ? null : { ...this.cameraTarget },
      cameraKind: this.cameraKind,
      cameraEffOn: this.cameraEffOn,
      ...(this.gamePack.id === 1 ? { cursorCameraTarget: this.cursorCameraTarget === null ? null : { ...this.cursorCameraTarget } } : {}),
      viewport: this.viewport === null ? null : {
        dims: { ...this.viewport.dims },
        displayed: { ...this.viewport.displayed },
        origin: { ...this.viewport.origin },
        maxscroll: { ...this.viewport.maxscroll },
      },
      bgm: { id: this.game.bgmId, enabled: this.game.bgmEnabled, selected: this.game.selectedBgm },
      fade: this.fade === null ? null : { ...this.fade },
      screenAlpha: this.game.screenAlpha === null ? null : { ...this.game.screenAlpha },
      blind: this.game.blind === null ? null : { ...this.game.blind },
      cover: this.game.cover === null ? null : { ...this.game.cover },
      flash: this.game.flash === null ? null : { ...this.game.flash },
      shake: this.game.shake === null ? null : { ...this.game.shake },
      titleCounter: this.game.titleCounter,
      popup: this.popup === null ? null : { ...this.popup },
      select: this.select === null ? null : {
        bodyTextId: this.select.bodyTextId,
        options: this.select.options.map((o) => ({ ...o })),
        selected: this.select.selected,
        id: this.select.id ?? null,
        gen: this.select.gen ?? null,
        opcode: this.select.opcode ?? null,
        confirmed: this.select.confirmed === true,
        confirmedIndex: this.select.confirmedIndex ?? null,
        questId: this.select.questId ?? null,
      },
      pendingRequest: this.pendingRequest === null ? null : { ...this.pendingRequest },
      pendingMapId: this.pendingMapId,
      ...([1, 2].includes(this.gamePack.id) ? { pendingLoader: this.pendingLoader == null ? null : { ...this.pendingLoader } } : {}),
      cursor: { ...this.game.cursor, type: this.game.cursorType, visible: this.game.cursorVisible },
      ...(this.gamePack.id === 1 ? { nativeCursorInput: this.nativeCursorInput?.snapshot() ?? null } : {}),
      cursorSpeeds: { def: this.game.cursorDefSpd, fast: this.game.cursorFastSpd },
      // Native drawMap 0x4fbac..0x4fbe0 draws the steady spotlight around
      // the STORED camera words ([cam,#0x38] x, [cam,#0x3c] y) + show origin,
      // radius 0x3c, then jumps to DM_MaskShape. Only writers are the
      // one-shot focus setters (Map_setFoucsDirectMove 0x4f0ac/0x4f0b0,
      // Map_setFocusSmoothMove 0x4f198/0x4f19c); procCamera never stores
      // +0x38 and the getCursorX/Y calls at 0x4fc3c/0x4fc44 sit past the
      // steady branch's terminal jump (they feed the +0x4e-gated flashlight
      // painter). Publish the stored point as-is; never the live cursor.
      focus: this.game.focus === null ? null : { ...this.game.focus },
      focusMove: this.game.focusMove === null ? null : { ...this.game.focusMove },
      flashlight: this.game.flashlight,
      mapInverted: this.game.mapInverted,
      bgInvertCount: this.game.bgInvertCount,
      bgImageId: this.game.bgImageId,
      timer: { ...this.game.timer },
      switches: {
        events: [...this.game.eventBytes],
        under: [...this.game.underBytes],
        char: [...this.game.charBytes],
        quest: [...this.game.questBytes],
        keywords: [...this.game.keywordBytes],
        minimap: [...this.game.minimapBytes],
      },
      inventory: [...this.game.itemSlots],
      useData: [...this.game.useData],
      edgeMap: [...this.game.edgeMap],
      doors: this.game.doors.map((d) => ({ ...d })),
      zones: this.game.zones.map((z) => ({ ...z })),
      spriteMotions: { ...this.game.spriteMotions },
      objPos: Object.fromEntries(Object.entries(this.game.objPos).map(([k, v]) => [k, { ...v }])),
      objShow: { ...this.game.objShow },
      npcSwitches: Object.fromEntries(
        Object.entries(this.game.npcSwitches).map(([k, v]) => [k, { ...v }]),
      ),
      clearCount: this.game.clearCount,
      statusChanged: this.game.statusChanged,
      error: this.error === null ? null : { ...this.error },
    };
  }

  // ---- versioned serialization ----

  /**
   * Versioned serializable core state (persistent banks plus exact
   * transient continuation: map, queue pcs, waits and counters).
   * JSON-safe. Restore with GameSession.deserialize.
   */
  serialize() {
    // Host-generation callbacks and a closed-but-unserviced popup cannot
    // be resumed safely from a save. Normal room checkpoints are unaffected.
    if (this.nativeWaitAck != null) {
      throw new Error('GameSession.serialize: pending native acknowledgement must be serviced or cancelled first');
    }
    if (this.gamePack.id === 1 && (this.pendingLoader != null || this.wait === 'loader')) this.validatePendingLoader(this);
    return {
      version: VM_VERSION,
      stateVersion: STATE_VERSION,
      game: snapshotState(this.game),
      mapId: this.mapId,
      funcQueue: this.funcQueue.map((entry) => ({ id: entry.id, pc: entry.pc })),
      wait: this.wait,
      yieldTo: this.yieldTo === null ? null : { ...this.yieldTo },
      delayTicks: this.delayTicks,
      effectImage: this.effectImage === null ? null : { ...this.effectImage },
      effectSprite: this.effectSprite === null ? null : { ...this.effectSprite },
      dialogue: this.dialogue === null ? null : JSON.parse(JSON.stringify(this.dialogue)),
      black: this.black,
      alpha: this.alpha,
      screenColor: { ...this.screenColor },
      skipping: this.skipping === true,
      mapFx: this.mapFx === null ? null : { ...this.mapFx },
      covered: this.game.covered === true,
      cursorGlide: this.cursorGlide === null ? null : { ...this.cursorGlide },
      camera: { ...this.camera },
      cameraTarget: this.cameraTarget === null ? null : { ...this.cameraTarget },
      cameraKind: this.cameraKind,
      cameraEffOn: this.cameraEffOn,
      cameraPhase: this.cameraPhase,
      ...(this.gamePack.id === 1 ? { cursorCameraTarget: this.cursorCameraTarget === null ? null : { ...this.cursorCameraTarget } } : {}),
      viewport: this.viewport === null ? null : JSON.parse(JSON.stringify(this.viewport)),
      fade: this.fade === null ? null : { ...this.fade },
      popup: this.popup === null ? null : { ...this.popup },
      select: this.select === null ? null : JSON.parse(JSON.stringify(this.select)),
      selectGen: this.selectGen,
      pendingRequest: this.pendingRequest === null ? null : { ...this.pendingRequest },
      pendingMapId: this.pendingMapId,
      ...([1, 2].includes(this.gamePack.id) ? { pendingLoader: this.pendingLoader == null ? null : { ...this.pendingLoader } } : {}),
      ...(this.gamePack.id === 1 && this.pendingAcquisitions?.length > 0
        ? { pendingAcquisitions: [...this.pendingAcquisitions] }
        : {}),
      ...(this.gamePack.id === 1 && this.pendingTimerExpiry === true
        // S02-01: the origin map travels with the hold so a restored drain still resolves on the origin.
        ? { pendingTimerExpiry: true, pendingTimerExpiryMapId: this.pendingTimerExpiryMapId ?? this.mapId }
        : {}),
    };
  }

  /**
   * Restore a serialize() payload. Re-decodes function code from the
   * caller's map records (records are read-only and never mutated) and
   * resumes exactly: same queue, pcs, waits and counters. Every
   * continuation is validated strictly (function ids, finite integer
   * pcs within 0..instructionCount, known map, supported wait kinds
   * with their required payloads); malformed saves throw instead of
   * resetting to room idle. Test/debug seam; hosts should prefer the
   * stable room checkpoint (exportCheckpoint/importCheckpoint).
   */
  static deserialize(data, { mapsJson, maps, spritesJson, sprites, imageDimensions, nativeRandom = pack1NativeRandom } = {}) {
    if (data === null || typeof data !== 'object' || data.version !== VM_VERSION) {
      throw new TypeError(`GameSession.deserialize: unsupported version ${data?.version ?? 'missing'}`);
    }
    const session = new GameSession({ mapsJson: mapsJson ?? maps, spritesJson: spritesJson ?? sprites, imageDimensions, nativeRandom });
    session.game = restoreState(data.game);
    session.validateRunBanks();
    session.effects = [];
    session.mapId = data.mapId;
    const map = session.mapsById.get(session.mapId);
    if (map === undefined && !(session.gamePack.id === 1 && data.mapId === null
      && data.wait === 'loader' && (data.pendingLoader?.kind === 6
        || (data.pendingLoader?.kind === 10 && data.pendingLoader.reason === 'gameover-credits'
          && data.pendingLoader.gameOverId === 2)
        || (data.pendingLoader?.kind === 5 && data.pendingLoader.reason === 'credits-menu'
          && data.pendingLoader.gameOverId === 2)))) {
      throw new RangeError(`GameSession.deserialize: unknown map ${session.mapId} in save data`);
    }
    session.funcQueue = [];
    if (!Array.isArray(data.funcQueue)) {
      throw new TypeError('GameSession.deserialize: funcQueue must be an array');
    }
    for (const entry of data.funcQueue) {
      if (entry === null || typeof entry !== 'object') {
        throw new TypeError('GameSession.deserialize: funcQueue entries must be objects');
      }
      const instructions = session.decodeFunctionOrThrow(map, entry.id);
      if (!Number.isInteger(entry.pc) || entry.pc < 0 || entry.pc > instructions.length) {
        throw new RangeError(
          `GameSession.deserialize: pc ${entry?.pc} out of range 0..${instructions.length} for map ${map.id} chunk ${entry?.id}`,
        );
      }
      session.funcQueue.push({ id: entry.id, pc: entry.pc, instructions });
    }
    session.validateWaitPayload(data);
    session.wait = data.wait;
    session.yieldTo = data.yieldTo === null ? null : { ...data.yieldTo };
    session.delayTicks = data.delayTicks;
    session.effectImage = data.effectImage === null ? null : { ...data.effectImage };
    session.effectSprite = data.effectSprite === null ? null : { ...data.effectSprite };
    session.dialogue = data.dialogue === null ? null : { ...data.dialogue };
    session.black = data.black;
    session.alpha = data.alpha;
    session.screenColor = data.screenColor !== undefined && data.screenColor !== null
      ? { ...data.screenColor } : { r: 0, g: 0, b: 0 };
    session.skipping = data.skipping === true;
    session.mapFx = data.mapFx === null || data.mapFx === undefined ? null : { ...data.mapFx };
    session.cursorGlide = data.cursorGlide === null || data.cursorGlide === undefined ? null : { ...data.cursorGlide };
    session.camera = { ...data.camera };
    session.cameraTarget = data.cameraTarget === null ? null : { ...data.cameraTarget };
    session.cameraKind = data.cameraKind;
    session.cameraEffOn = data.cameraEffOn;
    session.cameraPhase = data.cameraPhase;
    if (data.cursorCameraTarget != null) {
      if (session.gamePack.id !== 1 || !['x', 'y'].every(k => Number.isInteger(data.cursorCameraTarget[k])
        && data.cursorCameraTarget[k] >= 0 && data.cursorCameraTarget[k] <= data.viewport?.maxscroll?.[k])) {
        throw new RangeError('GameSession.deserialize: invalid cursor camera target');
      }
      session.cursorCameraTarget = { ...data.cursorCameraTarget };
    }
    session.viewport = data.viewport === null ? null : { ...data.viewport };
    session.fade = data.fade === null ? null : { ...data.fade };
    session.popup = data.popup === null ? null : { ...data.popup };
    session.select = data.select === null ? null : { ...data.select };
    session.selectGen = Number.isInteger(data.selectGen) && data.selectGen >= 0 ? data.selectGen
      : (session.select !== null && Number.isInteger(session.select.gen) ? session.select.gen : 0);
    if (session.select !== null && (typeof session.select.id !== 'string' || session.select.id.length === 0)) {
      session.selectGen += 1;
      session.select.id = `select:restored:${session.selectGen}`;
      if (!Number.isInteger(session.select.gen)) session.select.gen = session.selectGen;
      if (session.select.confirmed !== true) {
        session.select.confirmed = false;
        if (session.select.confirmedIndex === undefined) session.select.confirmedIndex = null;
        if (session.select.questId === undefined) session.select.questId = null;
      }
    }
    session.pendingRequest = data.pendingRequest === null ? null : { ...data.pendingRequest };
    session.pendingMapId = data.pendingMapId;
    if (session.gamePack.id === 1) session.pendingLoader = data.pendingLoader == null ? null : { ...data.pendingLoader };
    if (data.pendingAcquisitions != null) {
      session.pendingAcquisitions = copyPendingAcquisitions(data.pendingAcquisitions, 'GameSession.deserialize');
    }
    if (data.pendingTimerExpiry !== undefined) {
      if (session.gamePack.id !== 1 || typeof data.pendingTimerExpiry !== 'boolean') {
        throw new TypeError('GameSession.deserialize: invalid pendingTimerExpiry');
      }
      session.pendingTimerExpiry = data.pendingTimerExpiry;
      // S02-01: restore the origin with the hold; pre-origin saves bind to the map they were taken on.
      if (data.pendingTimerExpiry === true) {
        if (data.pendingTimerExpiryMapId !== undefined) {
          if (session.gamePack.id !== 1 || !Number.isInteger(data.pendingTimerExpiryMapId)
            || !session.mapsById.has(data.pendingTimerExpiryMapId)) {
            throw new TypeError('GameSession.deserialize: invalid pendingTimerExpiryMapId');
          }
          session.pendingTimerExpiryMapId = data.pendingTimerExpiryMapId;
        } else {
          session.pendingTimerExpiryMapId = session.mapId;
        }
      }
    }
    session.error = null;
    return session;
  }

  /** Throwing function decode for save validation (never halts). */
  decodeFunctionOrThrow(map, funcId) {
    const chunk = map?.functions?.chunks?.find((item) => item.id === funcId);
    if (chunk === undefined) {
      // Approved ROP1-B272 (S02-06): synthetic wrong-item function (APK has no such chunk, port synthesizes at load). Approved ROP1-B270 (S02-04): synthetic Map 3 zone re-hide, same path. Approved ROP1-B277 (S02-02): synthetic Map 1 cabinet function, same path.
      const syntheticHex = this.gamePack?.id === 1 ? syntheticFunctionHex(map.id, funcId) : null;
      if (syntheticHex !== null) {
        return this.loadFunctionChunk({ hex: syntheticHex }, map.id, funcId);
      }
      throw new RangeError(`GameSession.deserialize: missing function chunk ${funcId} for map ${map.id}`);
    }
    try {
      return this.loadFunctionChunk(chunk, map.id, funcId);
    } catch (error) {
      throw new RangeError(`GameSession.deserialize: function decode failed for map ${map.id} chunk ${funcId}: ${error.message}`);
    }
  }

  loadFunctionChunk(chunk, mapId, funcId) {
    const syntheticHex = this.gamePack?.id === 1 ? syntheticFunctionHex(mapId, funcId) : null;
    const bytes = hexToBytes(syntheticHex ?? chunk.hex);
    const instructions = decodeFunctionChunk(bytes, { mapId, chunkId: funcId }, this.scriptGeometry);
    // Approved ROP1-B126 (S12-V01, round 14): the APK omitted keyword 64 from map 12; the port grants keyword 64 right after keyword 33 in chunks 20 and 21.
    if (this.gamePack?.id === 1 && mapId === 12 && (funcId === 20 || funcId === 21)) {
      const idx = instructions.findIndex((ins) => ins.offset === 54 && ins.opcode === 56 && ins.operands[0] === 33);
      if (idx !== -1) {
        instructions.splice(idx + 1, 0, {
          opcode: 56,
          offset: 54,
          byteOffset: 54,
          operands: new Uint8Array([64, 2]),
        });
      }
    }
    // Approved ROP1-B144 (S01-V01): Map 12 chunk 19 op 0 encodes invalid focus target (85, 66) so Map_setFocusObject (0x4f3cc) falls back to (0, 0); the port patches it to event-12 zone (6, 8) at (63, 47).
    if (this.gamePack?.id === 1 && mapId === 12 && funcId === 19) {
      const op0 = instructions[0];
      if (op0?.offset === 0 && op0.opcode === 0 && op0.operands[0] === 85 && op0.operands[1] === 66) {
        op0.operands = new Uint8Array([6, 8]);
      }
    }
    // Approved ROP1-B172 (S02-V02): Map 22 functions 0 and 25 end with opcode
    // 32 operand 0 (EvtObject_SetDoorState 0x3a1f4 -> door[0].state = 1); the
    // APK's unintended event-0 fn 2 overwrote it back to 0. The merged entry
    // no longer queues fn 2, so the port writes the fn 1..4 form op 32(100).
    // Approved ROP1-B199 (S02-X01): Map 5 function 17's two opcode-33 zone
    // writes (Objects_setShow 0x5a5d4) leave event 10's zone hidden and
    // event 12's zone shown before the cabinet is pulled; the port writes the
    // entry function 2 form (zone 7 shown, zone 9 hidden).
    // Approved ROP1-B208 (S02-X11): Map 4 function 4 (the wall-opened entry
    // branch) omits the op 32(100) door-close command that the neighbouring
    // branches (functions 3 and 5) carry, leaving door 0 open after re-entry.
    // The port inserts 20 64 before the shipped fade 2f 00 at offset 8.
    // Approved ROP1-B276 (S02-01): Map 25 functions 0, 1 and 2 write door 0
    // open (op 32(0)); the port writes the closed state 32(100) so the examine
    // cursor agrees with the locked event (F8).
    // Approved ROP1-B383 (S02-V01): Map 7 day-2 entry functions 0 and 1 omit the door-5 close that re-entry functions 3, 5 and 6 carry; the port closes door 5 with a side effect after the shipped op 41(5) head (see APPROVED_SIDE_EFFECTS; only while switch 52 is set and switch 50 is clear).
    // Approved ROP1-B384 (S02-V02): Map 15 first-entry functions 3 and 4 omit the zone-7 hide that re-entry function 2 carries; the port hides zone 7 with a side effect after the shipped op 33(6,6,0) (see APPROVED_SIDE_EFFECTS).
    // Approved ROP1-B385 (S02-V03): Map 47 entry function 1 never closes door 0; the port closes door 0 with a side effect after the shipped op 30(0,1) head (see APPROVED_SIDE_EFFECTS; only while under-switch 1 is clear).
    // Every instruction correction only touches the exact shipped function chunks and the
    // sites declared in APPROVED_CORRECTED_INSTRUCTION_SITES.
    if (this.gamePack?.id === 1) {
      const sites = APPROVED_CORRECTED_INSTRUCTION_SITES.filter((site) => site.map === mapId && site.chunk === funcId);
      if (sites.length > 0 && PACK1_FUNCTION_CORRECTION_HEX[`${mapId}:${funcId}`] === bytesToHex(bytes)) {
        for (const site of sites) {
          if (site.suppressWrite === true) continue; // handled below, gated on the clear count
          if (site.insert === true) {
            const at = instructions.findIndex((ins) => ins.offset === site.offset && ins.opcode === site.beforeOpcode
              && ins.operands.length === site.beforeOperands.length
              && site.beforeOperands.every((value, index) => ins.operands[index] === value));
            if (at === -1) continue;
            instructions.splice(at, 0, {
              opcode: site.opcode,
              offset: site.offset,
              byteOffset: site.offset,
              operands: Uint8Array.from(site.correctedOperands),
            });
            continue;
          }
          const target = instructions.find((ins) => ins.offset === site.offset && ins.opcode === site.opcode
            && ins.operands.length === site.originalOperands.length
            && site.originalOperands.every((value, index) => ins.operands[index] === value));
          if (target !== undefined) target.operands = Uint8Array.from(site.correctedOperands);
        }
      }
    }
    // Approved ROP1-B275 (S12-V01): maps 27/28/30/31 ship five unguarded first-entry op56(id,1) registrations (EvtMgr_setSwitch 0x381b0 stores silently; maps 1/24 guard theirs with C7(1) at EventMgr_onConditions 0x38eb4), so the port suppresses the write while the clear count is 0.
    // S12-01: keep the shipped op56 so its frame yield stays (EventMgr_doInterpreteScrit 0x39024 ends the frame on a 0 return); mark it to skip only the store.
    if (this.gamePack?.id === 1 && this.game.clearCount < 1) {
      const suppressed = APPROVED_CORRECTED_INSTRUCTION_SITES.filter((site) => site.suppressWrite === true && site.map === mapId && site.chunk === funcId);
      if (suppressed.length > 0 && PACK1_FUNCTION_CORRECTION_HEX[`${mapId}:${funcId}`] === bytesToHex(bytes)) {
        for (const site of suppressed) {
          const at = instructions.findIndex((ins) => ins.offset === site.offset && ins.opcode === site.opcode
            && ins.operands.length === site.originalOperands.length
            && site.originalOperands.every((value, index) => ins.operands[index] === value));
          if (at !== -1) instructions[at].b275SuppressWrite = true;
        }
      }
    }
    return instructions;
  }

  /**
   * Parse one condition chunk and apply the Approved pack-1 corrections.
   * EventMgr_doInterpreteEvent (0x390b4) evaluates the parsed root stream;
   * the patches only normalize branch tables while keeping every shipped
   * branch order and target that is not named by an Approved item.
   */
  loadConditionChunk(map, bytes, chunkId) {
    const nodes = parseConditionChunk(bytes, map.functions.chunks.length, { mapId: map.id, chunkId }, this.scriptGeometry);
    if (this.gamePack?.id === 1) applyPack1ConditionCorrections(nodes, map.id, chunkId, bytes);
    return nodes;
  }

  /** Validate restored run banks (u8 byte arrays, compact valid inventory). */
  validateRunBanks() {
    for (const key of ['eventBytes', 'underBytes', 'charBytes', 'questBytes', 'keywordBytes', 'minimapBytes']) {
      const bank = this.game[key];
      if (!Array.isArray(bank)) throw new TypeError(`GameSession.deserialize: ${key} must be an array`);
      for (const byte of bank) {
        if (!Number.isInteger(byte) || byte < 0 || byte > 255) {
          throw new RangeError(`GameSession.deserialize: ${key} must hold u8 bytes`);
        }
      }
    }
    if (!Array.isArray(this.game.itemSlots) || this.game.itemSlots.length > INVENTORY_MAX_SLOTS) {
      throw new RangeError('GameSession.deserialize: inventory must hold at most 15 slots');
    }
    for (const type of this.game.itemSlots) {
      if (!Number.isInteger(type) || type < 0 || type > 99) {
        throw new RangeError(`GameSession.deserialize: inventory item ${type} outside 0..99`);
      }
    }
    if (!Array.isArray(this.game.useData) || this.game.useData.length !== 3) {
      throw new TypeError('GameSession.deserialize: useData must be a 3-tuple');
    }
    if (!Number.isInteger(this.game.bgInvertCount) || this.game.bgInvertCount < 0) {
      throw new RangeError('GameSession.deserialize: bgInvertCount must be an integer >= 0');
    }
    if (typeof this.game.mapInverted !== 'boolean'
      || this.game.mapInverted !== (this.game.bgInvertCount > 0)) {
      throw new RangeError('GameSession.deserialize: mapInverted must equal (bgInvertCount > 0)');
    }
  }

  /** Exact Pack1 loader union shared by live admission and debug restore.
   * Room checkpoint slots never include an in-flight loader. */
  validatePendingLoader(data) {
    const need = (cond, message) => {
      if (!cond) throw new RangeError(`GameSession loader: ${message}`);
    };
    const loader = data.pendingLoader;
    need(this.gamePack.id === 1 && data.wait === 'loader'
      && loader !== null && typeof loader === 'object' && !Array.isArray(loader), 'invalid loader owner');
    const freshLoader = loader.kind === 6 && loader.reason === 'new-game';
    const nextcycleLoader = loader.kind === 6 && loader.reason === 'gameover-nextcycle';
    const checkpointLoader = loader.kind === 6 && loader.reason === 'checkpoint-load';
    const mapLoader = loader.kind === 7 && loader.reason === 'event-map';
    const miniExitLoader = loader.kind === 7 && loader.reason === 'minigame-exit';
    const gameoverRetryLoader = loader.kind === 7 && loader.reason === 'gameover-retry';
    const miniLoader = loader.kind === 8 && loader.reason === 'event-minigame';
    const creditsLoader = loader.kind === 10 && loader.reason === 'gameover-credits';
    const gameoverMenuLoader = loader.kind === 5 && loader.reason === 'gameover-menu';
    const creditsMenuLoader = loader.kind === 5 && loader.reason === 'credits-menu';
    const keys = freshLoader || nextcycleLoader ? ['kind', 'reason', 'originMapId', 'targetMapId', 'route']
      : creditsLoader || gameoverMenuLoader || creditsMenuLoader ? ['kind', 'reason', 'originMapId', 'gameOverId']
      : ['kind', 'reason', 'originMapId', checkpointLoader || mapLoader || miniExitLoader || gameoverRetryLoader ? 'targetMapId' : 'miniId'];
    need((freshLoader || nextcycleLoader || checkpointLoader || mapLoader || miniExitLoader || gameoverRetryLoader || miniLoader || creditsLoader || gameoverMenuLoader || creditsMenuLoader) && Object.keys(loader).length === keys.length
      && keys.every(key => Object.hasOwn(loader, key)), 'invalid loader request');
    if (freshLoader) {
      need(loader.originMapId === null && data.mapId === null && data.pendingMapId === null
        && loader.targetMapId === NEW_GAME_MAP_ID && (loader.route === 0 || loader.route === 1), 'invalid fresh loader');
    } else if (nextcycleLoader) {
      need(loader.originMapId === data.mapId && (loader.originMapId === null
        || (Number.isInteger(loader.originMapId) && this.mapsById.has(loader.originMapId)))
        && data.pendingMapId === null && loader.targetMapId === NEW_GAME_MAP_ID && loader.route === 1,
      'invalid gameover nextcycle loader');
    } else if (checkpointLoader) {
      need(loader.originMapId === null && data.mapId === null && data.pendingMapId === null
        && Number.isInteger(loader.targetMapId) && this.mapsById.has(loader.targetMapId), 'invalid checkpoint loader');
    } else if (creditsLoader || gameoverMenuLoader || creditsMenuLoader) {
      // Public opcode18 also permits mapless GO2/GO3 components. Do not
      // generalize that admission to room/mini loaders.
      need(loader.originMapId === data.mapId && (loader.originMapId === null
        || (Number.isInteger(loader.originMapId) && this.mapsById.has(loader.originMapId)))
        && loader.gameOverId === (gameoverMenuLoader ? 3 : 2) && data.pendingMapId === null,
      creditsLoader || creditsMenuLoader ? 'invalid credits loader' : 'invalid gameover menu loader');
    } else {
      need(Number.isInteger(loader.originMapId) && loader.originMapId === data.mapId
        && this.mapsById.has(loader.originMapId), 'invalid loader origin');
    }
    if (mapLoader || miniExitLoader || gameoverRetryLoader) {
      need(Number.isInteger(loader.targetMapId) && this.mapsById.has(loader.targetMapId)
        && data.pendingMapId === null, 'invalid loader map');
      if (miniExitLoader) need(loader.targetMapId === loader.originMapId, 'mini exit must reload its origin');
      if (gameoverRetryLoader) need(loader.targetMapId === GAMEOVER_RETRY_MAP, 'gameover retry must load map16');
    } else if (miniLoader) {
      need(Number.isInteger(loader.miniId) && loader.miniId >= 0 && loader.miniId <= 6, 'invalid loader mini');
      // endEvent(0) does not clear _mapToLoad. Unlike a map loader, a mini
      // handoff can retain a previously requested map until map release.
      need(data.pendingMapId === null || (Number.isInteger(data.pendingMapId)
        && this.mapsById.has(data.pendingMapId)), 'invalid retained loader map');
    }
    need(Array.isArray(data.funcQueue) && data.funcQueue.length === 0 && data.pendingRequest === null
      && data.skipping === false && data.yieldTo === null && data.delayTicks === 0
      && data.dialogue === null && data.popup === null && data.select === null,
      'loader must exclusively own the drained event');
  }

  /** Validate a restored wait kind against its required payload. */
  validateWaitPayload(data) {
    const known = [null, 'delay', 'animation', 'image', 'yield', 'yieldTo', 'camera', 'cursor',
      'effect', 'mapEffect', 'focus', 'fade', 'fade44', 'shake', 'title', 'dialogue', 'popup', 'select', 'minigame', 'gameover',
      'tone', 'hold', 'route', 'showTitle', 'itemPopup', 'loader'];
    if (!known.includes(data.wait)) {
      throw new RangeError(`GameSession.deserialize: unsupported wait ${data?.wait}`);
    }
    const need = (cond, message) => {
      if (!cond) throw new RangeError(`GameSession.deserialize: ${message}`);
    };
    if (this.gamePack.id !== 2 && (data.pendingLoader != null || data.wait === 'loader')) {
      this.validatePendingLoader(data);
    }
    switch (data.wait) {
      case 'dialogue': need(data.dialogue !== null, 'dialogue wait without dialogue'); break;
      case 'popup': need(data.popup !== null, 'popup wait without popup'); break;
      case 'select': need(data.select !== null, 'select wait without select'); break;
      case 'yieldTo': need(data.yieldTo !== null, 'yieldTo wait without action'); break;
      case 'camera':
        need(data.cameraTarget !== null && data.cameraKind !== null, 'camera wait without target');
        break;
      case 'mapEffect':
        need(data.mapFx !== null && data.mapFx !== undefined, 'mapEffect wait without map effect state');
        break;
      case 'focus':
        need(data.game?.focus !== null && data.game?.focus !== undefined, 'focus wait without focus state');
        break;
      case 'fade': need(data.fade !== null, 'fade wait without fade state'); break;
      case 'fade44': need(data.game?.screenAlpha !== null, 'fade44 wait without screen alpha'); break;
      case 'shake': need(data.game?.shake !== null, 'shake wait without shake state'); break;
      case 'animation': need(data.effectSprite !== null, 'animation wait without effect sprite'); break;
      case 'image': need(data.effectImage !== null, 'image wait without effect image'); break;
      case 'delay': need(Number.isInteger(data.delayTicks) && data.delayTicks >= 0, 'delay wait without counter'); break;
      case 'minigame':
      case 'gameover':
        need(data.pendingRequest !== null, `${data.wait} wait without pending request`);
        break;
      case 'tone':
        need(Number.isInteger(data.game?.toneLeft4)
          && Number.isInteger(data.game?.toneBusy4)
          && Number.isInteger(data.game?.toneMode4), 'tone wait without tone cells');
        break;
      case 'hold': break; // op35 TickMovie @0x86d88: unconditional park, no payload
      case 'route': break; // op41 TickMovie @0x86d7c: host-answered park, no payload
      case 'showTitle':
        need(Number.isInteger(data.game?.showTitleBusy4), 'showTitle wait without title-busy cell');
        break;
      case 'itemPopup': break; // op48 TickMovie @0x871d0: host-dismissed park, no payload
      default: break;
    }
  }

  // ---- room checkpoint (native xk equivalent) ----

  /**
   * Export a stable room checkpoint (GameData_SaveGame equivalent
   * fields, JSON-safe). Only stable room idle qualifies: no event,
   * queue, dialogue, popup, select, minigame, transition, camera
   * action or error. Captures run banks, compact inventory, route,
   * map, NPC two-bit data, timer and host-provided remaining
   * countdown; the profile is independent and excluded. Resume with
   * importCheckpoint (map entry), never mid-dialogue.
   */
  exportCheckpoint({ timerRemainingMs = null } = {}) {
    this.throwIfBlocked();
    if (this.wait !== null || this.funcQueue.length > 0) {
      throw new Error(`exportCheckpoint: room not idle (wait=${this.wait}, queued=${this.funcQueue.length})`);
    }
    if (this.pendingRequest !== null || this.pendingMapId !== null
      || (this.gamePack.id === 1 && (this.pendingLoader != null || this.pendingTimerExpiry))) {
      throw new Error('exportCheckpoint: pending handoff or transition in flight');
    }
    if (timerRemainingMs !== null && (!Number.isFinite(timerRemainingMs) || timerRemainingMs < 0)) {
      throw new RangeError(`exportCheckpoint: timerRemainingMs must be null or finite >= 0, got ${timerRemainingMs}`);
    }
    return {
      version: CHECKPOINT_VERSION,
      kind: 'room-checkpoint',
      route: this.game.clearCount,
      mapId: this.mapId,
      eventBytes: [...this.game.eventBytes],
      underBytes: [...this.game.underBytes],
      charBytes: [...this.game.charBytes],
      questBytes: [...this.game.questBytes],
      keywordBytes: [...this.game.keywordBytes],
      minimapBytes: [...this.game.minimapBytes],
      npcSwitches: Object.fromEntries(
        Object.entries(this.game.npcSwitches).map(([k, v]) => [k, { ...v }]),
      ),
      inventory: [...this.game.itemSlots],
      ...(this.gamePack.id === 1 && this.pendingAcquisitions?.length > 0
        ? { pendingAcquisitions: [...this.pendingAcquisitions] }
        : {}),
      timer: { ...this.game.timer },
      timerRemainingMs,
      statusChanged: this.game.statusChanged,
    };
  }

  /**
   * Resume a room checkpoint: validate strictly, restore run banks
   * into fresh run state, then run the saved map's normal entry flow
   * (condition chunk 0, trigger 255). The live profile and character
   * catalog are injected BEFORE map entry (never transplanted after):
   * current options and all 24 ending bits survive, only the saved run
   * banks/timer route/map are imported. Throws on any malformed field
   * instead of loading a half-valid room.
   */
  static importCheckpoint(data, { mapsJson, maps, spritesJson, sprites, imageDimensions, profile, characterData, nativeRandom = pack1NativeRandom, nativeUseData, deferLoader = false } = {}) {
    if (data === null || typeof data !== 'object' || data.version !== CHECKPOINT_VERSION || data.kind !== 'room-checkpoint') {
      throw new TypeError(`GameSession.importCheckpoint: unsupported checkpoint ${data?.version ?? 'missing'}`);
    }
    if (data.route !== 0 && data.route !== 1) {
      throw new RangeError(`GameSession.importCheckpoint: route must be 0 or 1, got ${data?.route}`);
    }
    const bytes = (value, label) => {
      if (!Array.isArray(value)) throw new TypeError(`GameSession.importCheckpoint: ${label} must be an array`);
      for (const byte of value) {
        if (!Number.isInteger(byte) || byte < 0 || byte > 255) {
          throw new RangeError(`GameSession.importCheckpoint: ${label} must hold u8 bytes`);
        }
      }
      return [...value];
    };
    if (!Array.isArray(data.inventory) || data.inventory.length > INVENTORY_MAX_SLOTS) {
      throw new RangeError('GameSession.importCheckpoint: inventory must hold at most 15 slots');
    }
    for (const type of data.inventory) {
      if (!Number.isInteger(type) || type < 0 || type > 99) {
        throw new RangeError(`GameSession.importCheckpoint: inventory item ${type} outside 0..99`);
      }
    }
    if (data.timer === null || typeof data.timer !== 'object'
      || !Number.isInteger(data.timer.minutes) || data.timer.minutes < 0 || data.timer.minutes > 255
      || typeof data.timer.running !== 'boolean') {
      throw new TypeError('GameSession.importCheckpoint: timer must be { minutes u8, running bool }');
    }
    if (data.timerRemainingMs !== null && (!Number.isFinite(data.timerRemainingMs) || data.timerRemainingMs < 0)) {
      throw new RangeError('GameSession.importCheckpoint: timerRemainingMs must be null or finite >= 0');
    }
    if (data.npcSwitches === null || typeof data.npcSwitches !== 'object') {
      throw new TypeError('GameSession.importCheckpoint: npcSwitches must be an object');
    }
    const npc = {};
    for (const [mapKey, motions] of Object.entries(data.npcSwitches)) {
      if (!Number.isInteger(Number(mapKey)) || motions === null || typeof motions !== 'object') {
        throw new TypeError('GameSession.importCheckpoint: npcSwitches must map map ids to motion objects');
      }
      npc[mapKey] = {};
      for (const [index, motion] of Object.entries(motions)) {
        if (!Number.isInteger(Number(index)) || Number(index) < 0 || motion !== (motion & 3)) {
          throw new RangeError('GameSession.importCheckpoint: npc motions must be non-negative indices to 2-bit values');
        }
        npc[mapKey][index] = motion;
      }
    }
    const session = new GameSession({
      mapsJson: mapsJson ?? maps,
      spritesJson: spritesJson ?? sprites,
      imageDimensions,
      nativeRandom,
      nativeUseData,
      // Current host profile/catalog injected BEFORE saved-map entry so
      // entry-time same-profile clearing and popup identity see the live
      // dependencies. Undefined/null keeps the fresh-profile default for
      // older callers; the constructor validates any supplied profile.
      ...(profile !== undefined && profile !== null ? { profile } : {}),
      ...(characterData !== undefined && characterData !== null ? { characterData } : {}),
    });
    session.game = createGameState({ clearCount: data.route });
    // Approved ROP1-B129 (S11-02, round 14): the APK restores the saved _useData tuple on Continue (GameData_LoadGame, record bytes 222..224); the port starts Continue from the reset tuple.
    if (session.gamePack.id === 1) initUseData(session.game);
    session.game.eventBytes = bytes(data.eventBytes, 'eventBytes');
    session.game.underBytes = bytes(data.underBytes, 'underBytes');
    session.game.charBytes = bytes(data.charBytes, 'charBytes');
    session.game.questBytes = bytes(data.questBytes, 'questBytes');
    session.game.keywordBytes = bytes(data.keywordBytes, 'keywordBytes');
    session.game.minimapBytes = bytes(data.minimapBytes ?? [], 'minimapBytes');
    session.game.npcSwitches = npc;
    session.game.itemSlots = [...data.inventory];
    session.game.timer = { ...data.timer };
    session.game.statusChanged = data.statusChanged === true;
    session.effects = [];
    session.resetTransient();
    if (data.pendingAcquisitions != null) {
      session.pendingAcquisitions = copyPendingAcquisitions(data.pendingAcquisitions, 'GameSession.importCheckpoint');
    }
    session.effects.push({ type: 'checkpointLoad', mapId: data.mapId, route: data.route, timerRemainingMs: data.timerRemainingMs ?? null });
    if (session.gamePack.id === 1 && deferLoader) {
      // The title loader restores the saved banks before its first map
      // Process. Unlike a fresh loader6, it must never reset those banks.
      // Reject the same invalid destination before publishing a staged load.
      if (!Number.isInteger(data.mapId) || !session.mapsById.has(data.mapId)) {
        session.halt({ message: `Game: unknown map ${data.mapId}`, mapId: data.mapId, chunkId: null });
      }
      session.pendingLoader = { kind: 6, reason: 'checkpoint-load', originMapId: null, targetMapId: data.mapId };
      session.wait = 'loader';
    } else session.enterMap(data.mapId);
    return session;
  }

  // ---- internals ----

  throwIfBlocked() {
    if (this.error !== null) {
      throw new GameHaltError({ ...this.error });
    }
  }

  halt({ message, mapId = this.mapId, chunkId = null, offset = null, opcode = null, cause } = {}) {
    if (this.error === null) {
      this.error = { message, mapId, chunkId, offset, opcode };
    }
    this.wait = 'blocked';
    throw new GameHaltError({ message, mapId, chunkId, offset, opcode, cause });
  }

  /**
   * Map-load release + entry (EventMgr_setEvent 0x398c0 sequence without
   * guessing unaudited visuals): initEdgeMap, release per-event
   * resources (text refs, closeup, popups, effect image/sprite, pending
   * map, overlay alpha -1, title, script/token state, delay, status
   * latch), then rebuild scene-local containers from the destination
   * record and restore eligible NPC motions from that map's bank. Persistent
   * switch banks, inventory, profile, route flag and timer survive.
   */
  enterMap(mapId) {
    const map = this.mapsById.get(mapId);
    if (map === undefined) {
      this.halt({ message: `Game: unknown map ${mapId}`, mapId, chunkId: null });
    }
    this.nativeWaitAck = null;
    const hadMap = this.mapId !== null;
    this.mapId = mapId;
    // initEdgeMap: four -1 values before the new C0 runs.
    this.game.edgeMap = [-1, -1, -1, -1];
    // Release: scripts/FIFO, text/face/closeup, popups/select, effect
    // image/sprite, pending map, overlay alpha (inactive -1, black off),
    // title, current token, delay, status latch.
    this.funcQueue = [];
    this.wait = null;
    this.yieldTo = null;
    this.delayTicks = 0;
    this.dialogue = null;
    this.cameraTarget = null;
    this.cameraKind = null;
    this.cameraEffOn = false;
    this.cameraPhase = null;
    this.fade = null;
    this.popup = null;
    this.select = null;
    this.pendingMapId = null;
    if (this.gamePack.id === 1) this.pendingLoader = null;
    this.effectImage = null;
    this.effectSprite = null;
    // The map change clears the screen overlay unconditionally (the certified
    // 18/18 behaviour). 11730cd briefly kept a black hold (alpha 0) across
    // enterMap on the claim that onMsgLoadMap 0x50bfc leaves _screenAlpha
    // alone - but the real scripts prove the clear must happen on the map
    // change: 홀 (map 7) chunk 16 exits with 47(1,5) 25(13) and 계단 (map 13)
    // enters with chunk 7 45(5,0) 28 - a cover-in wipe that never steps
    // _screenAlpha - so the hold left the stairs black forever (live report
    // 2026-09-20). Moving this back to a conditional hold means every map
    // whose entry chunk lacks 47(0)/46(0) stays black.
    this.black = false;
    this.alpha = -1;
    // The persistent "covered" flag (camera+0x4c, aaa4b87) is cleared on
    // every map load too: loadResource @0x50948 zeroes it with the rest of
    // the camera effect block (0x42/0x43/0x47/0x4b/0x4c/0x4d). Without this
    // a skipped cover-out followed by 25(N) into a map that never runs a
    // cover-in (28 such transitions ship - e.g. 쪽방 4층 chunk 7 45(110,0)
    // 25(15) into 쪽방 3층) left the screen black for good (live report
    // 2026-09-21, "4층에서 3층으로 가는 구멍").
    this.game.covered = false;
    // RoP1 loadResource 0x50920..0x50928 clears camera+0x4e, the same
    // byte written by Map_setFlashLight (0x4e540). Reset before C0 so the
    // destination can explicitly enable its own light. Other packs have
    // separate native contracts; do not change their shared-VM behavior.
    if (this.gamePack.id === 1) this.game.flashlight = false;
    this.game.titleCounter = null;
    this.game.statusChanged = false;
    // Cursor init values (Cursor_InitCursorValue 0x30d80).
    this.game.cursorDefSpd = 5;
    this.game.cursorFastSpd = 9;
    this.game.triggerType = TRIGGER_ENTRY;
    this.game.doors = (map.doors ?? []).map((door) => ({
      x: door.x,
      y: door.y,
      eventId: door.eventId ?? null,
      imageIndex: door.resourceIndex === 0 ? -1 : door.resourceIndex,
      w: 0,
      h: 0,
      state: 0,
      unconfigured: false,
    }));
    this.game.zones = [];
    // Scene-local overlays start at the destination resource's defaults.
    this.game.objPos = Object.create(null);
    this.game.objShow = Object.create(null);
    this.game.spriteMotions = Object.create(null);
    // Approved ROP1-B151 (S02-01): GameData_setNpcObjectIdx 0x3c08c..0x3c098
    // restores the bank only for (int8)map <= 52 although setSwitchNpc 0x3baf8
    // stores every map; maps 100..118 own bank slots 416..567 of the 143-byte
    // _switchNPC bank (getMapSwitchNpc 0x3bae8), so the port restores those
    // too. Maps 53..99 keep the APK's skipped restore: their slots alias 5..51.
    const signedMapId = toSigned8(mapId);
    if (this.gamePack.id !== 1 || signedMapId <= 52
      || (signedMapId >= 100 && signedMapId <= 118)) {
      const ownNpc = this.game.npcSwitches[String(mapId)] ?? {};
      for (const [index, motion] of Object.entries(ownNpc)) {
        this.game.spriteMotions[index] = motion;
      }
    }
    this.game.bgImageId = null;
    this.game.mapInverted = false;
    this.game.bgInvertCount = 0;
    // Native loadMiniMap auto-visitation (setSwitchMiniMapAutoOn
    // 0x3ba94): mark the current room visited on EVERY room load,
    // including re-entry, before any floor handling. Only maps 0..33
    // participate (34+, incl. opening 105/106, set no bits). Never clears
    // prior bits or opcode-57 connector writes; saves persist the bank and
    // a fresh new game starts it empty.
    const visit = minimapAddress(mapId);
    if (visit !== null) setSwitchMiniMap(this.game, visit.bit, true);
    this.game.focus = null;
    this.game.focusMove = null;
    // Cursor_InitCursorValue 0x30d80 sets cursor type to 0 and writes
    // _iSelCursorIdx=-1 (0x30e28) on every map load WITHOUT touching _useData;
    // skip, map-effect and glide transients never survive a map release.
    // The type reset applies once a map was already loaded: a fresh session
    // starts at type 0, so the first load keeps injected boot/test state
    // while every real room change (the native leak path) resets.
    if (hadMap) this.game.cursorType = 0;
    if (this.gamePack.id === 1) {
      this.game.useCursorIdx = -1;
      // Approved ROP1-B129 (S11-02, round 14): APK leaves _useData on room change; port resets _useData where cursor falls back to examine cursor on map load (Cursor_InitCursorValue).
      if (hadMap) initUseData(this.game);
    }
    this.skipping = false;
    this.nativeSkipKeepReplace = false;
    this.mapFx = null;
    this.cursorGlide = null;
    this.initCamera(map, mapId);
    this.nativeCursorInput = null;
    this.nativeDirectionKeys?.resetForMap();
    this.nativeCursorNeedsCheck = false;
    this.nativeCursorRoomActive = false;
    // Cursor_InitCursorValue (0x30d80): the loader centers unconditionally
    // before C0, even when the old room's cursor still fits the new room.
    this.moveCenter(true);
    this.game.cursorVisible = true;
    this.effects.push({ type: 'mapEnter', mapId, imageId: map.imageId });
    const chunk = map?.conditions?.chunks?.find((item) => item.id === ENTRY_CONDITION_CHUNK);
    if (chunk === undefined) {
      this.halt({ message: `Game: missing condition chunk ${ENTRY_CONDITION_CHUNK} for map ${mapId}`, mapId, chunkId: ENTRY_CONDITION_CHUNK });
    }
    this.evaluateAndQueue(map, chunk, ENTRY_CONDITION_CHUNK);
    this.pump(true);
  }

  /** Map entry scroll: world-center of the map image, clamped to maxscroll. */
  initCamera(map, mapId) {
    const dims = this.imageDims.get(map.imageId);
    if (dims === undefined) {
      this.halt({ message: `Game: unknown image dimensions for map ${mapId} image ${map.imageId}`, mapId, chunkId: null });
    }
    this.viewport = computeViewport(dims.w, dims.h);
    this.camera = targetScroll(dims.w >> 1, dims.h >> 1, this.viewport);
    this.cameraTarget = null;
    this.cameraKind = null;
    this.cameraEffOn = false;
    this.cameraPhase = null;
    this.cursorCameraTarget = null;
  }

  /**
   * Room idle: ordinary event end (initTemp 0x38014 only). Resets
   * transient script/text/queue state; persistent banks, effect
   * image/sprite, overlay alpha and the pending map survive (native
   * endEvent never calls release/initEdgeMap and never clears
   * `_mapToLoad`). Only map release (enterMap) clears those.
   */
  endEventToIdle(idleDrain = false) {
    this.nativeWaitAck = null;
    if (this.gamePack.id === 1) this.pendingLoader = null;
    // GameFrame_SetElementFunc (0x3dbd4): return to interactive room owner.
    if (this.gamePack.id === 1 && !this.nativeCursorRoomActive) this.nativeCursorNeedsCheck = true;
    this.nativeCursorRoomActive = true;
    this.game.cursorVisible = true;
    this.funcQueue = [];
    this.wait = null;
    this.yieldTo = null;
    this.delayTicks = 0;
    this.dialogue = null;
    this.cameraTarget = null;
    this.cameraKind = null;
    this.cameraPhase = null;
    this.popup = null;
    this.select = null;
    // EventMgr_initTemp 0x37fbc..0x37fe0 clears the skip flag (plus title
    // counter and popup) at ordinary event end.
    this.skipping = false;
    this.nativeSkipKeepReplace = false;
    this.mapFx = null;
    this.cursorGlide = null;
    // Approved ROP1-B232 (S05-V04): EventMgr_endEvent 0x3800c keeps the pan a
    // scripted glide armed; the port drops it when the returning room cursor is
    // back inside the dead zone, so the room does not scroll by itself. An
    // already-idle tick is not an event end and must not abort a live follow.
    if (!idleDrain && typeof this.dropScriptedGestureCameraTarget === 'function') {
      this.dropScriptedGestureCameraTarget();
    }
  }

  /**
   * Evaluate one condition chunk and append every enqueued function
   * (decoded, with pc 0) to the FIFO. Returns the appended entries.
   * An all-side-effect chunk mutates state and returns [].
   */
  evaluateAndQueue(map, chunk, chunkId) {
    let nodes;
    try {
      const bytes = hexToBytes(chunk.hex);
      nodes = this.loadConditionChunk(map, bytes, chunkId);
    } catch (error) {
      this.halt({
        message: `Game: condition decode failed for map ${map.id} chunk ${chunkId}: ${error.message}`,
        mapId: map.id, chunkId,
        offset: error?.byteOffset ?? null, opcode: error?.opcode ?? null, cause: error,
      });
    }
    const refs = [];
    this.evalList(nodes, refs, chunkId);
    const appended = [];
    for (const ref of refs) {
      appended.push({ id: ref.id, pc: 0, instructions: this.decodeFunction(map, ref.id) });
    }
    this.funcQueue.push(...appended);
    return appended;
  }

  /**
   * Interpreter::CheckEvent(eventId) @0x9ffa8 (RoP4 EventMgr::CheckEventValue @0x88eb0): a pure probe of the current map's condition chunk
   * `eventId` - would it reach a function? The conditions run, nothing is queued and no trigger byte is stored (DoEvent's `int&` starts at
   * -1 and queues; CheckEvent's starts at 0 and only counts, @0x9fd4c-0x9fd58).
   */
  eventWouldFire(eventId) {
    const map = this.mapsById.get(this.mapId);
    const chunk = map?.conditions?.chunks?.find((item) => item.id === eventId);
    if (chunk === undefined) return false;
    let nodes;
    try {
      nodes = this.loadConditionChunk(map, hexToBytes(chunk.hex), eventId);
    } catch { return false; }
    const refs = [];
    this.evalList(nodes, refs, eventId);
    return refs.length > 0;
  }

  decodeFunction(map, funcId) {
    const chunk = map?.functions?.chunks?.find((item) => item.id === funcId);
    if (chunk === undefined) {
      // Approved ROP1-B272 (S02-06): synthetic wrong-item function (APK has no such chunk, port synthesizes at load). Approved ROP1-B270 (S02-04): synthetic Map 3 zone re-hide, same path. Approved ROP1-B277 (S02-02): synthetic Map 1 cabinet function, same path.
      const syntheticHex = this.gamePack?.id === 1 ? syntheticFunctionHex(map.id, funcId) : null;
      if (syntheticHex !== null) {
        return this.loadFunctionChunk({ hex: syntheticHex }, map.id, funcId);
      }
      this.halt({ message: `Game: missing function chunk ${funcId} for map ${map.id}`, mapId: map.id, chunkId: funcId });
    }
    try {
      return this.loadFunctionChunk(chunk, map.id, funcId);
    } catch (error) {
      this.halt({
        message: `Game: function decode failed for map ${map.id} chunk ${funcId}: ${error.message}`,
        mapId: map.id, chunkId: funcId,
        offset: error?.byteOffset ?? null, opcode: error?.opcode ?? null, cause: error,
      });
    }
    return [];
  }

  /**
   * Native doInterpreteEvent queue evaluation: every function reference
   * is enqueued and subsequent conditions still run until false/EOF;
   * side effects and queued functions survive a false. Branch tables
   * continue past the table either way; the first alternative that
   * enqueued >= 1 wins and later alternatives are skipped.
   */
  evalList(nodes, queue, chunkId) {
    for (const node of nodes) {
      if (node.kind === 'func') {
        queue.push({ id: node.id, offset: node.offset });
      } else if (node.kind === 'cond') {
        if (!this.evaluateCondition(node, chunkId)) return 'stopped';
      } else if (node.kind === 'branch') {
        for (const branch of node.branches) {
          const before = queue.length;
          this.evalList(branch, queue, chunkId);
          if (queue.length > before) break;
        }
      } else {
        this.halt({ message: `Game: unknown condition node kind ${node && node.kind}`, chunkId, offset: node?.offset ?? null });
      }
    }
    return 'eof';
  }

  /**
   * Door slot access. Native EvtObject handlers do not bounds-check the
   * index: slots beyond the loaded door count are zeroed/inert records
   * (no position, size, or event), so writes land without gameplay
   * effect. The engine extends with explicit `unconfigured` slots and
   * emits a diagnostic effect instead of halting or pretending the door
   * exists. Whether a map's empty door list is a data gap is flagged in
   * the result report for the extraction owner. Approved ROP1-B150 skips
   * this helper for out-of-range opcode-32 stores; the condition-2 door
   * setup command still uses it.
   */
  doorSlot(index, diag) {
    // Native SLOT identities are positional: filling index 5 on a map with
    // 0 authored doors must leave explicit inert records at 0..4, never
    // array holes (holes crash the host for-of marker loop on
    // door.eventId and become null after a JSON roundtrip). Each gap gets
    // a fresh record (never a shared alias) so later writes cannot leak
    // across slots. Existing configured slots are never overwritten.
    const makeInert = () => ({
      x: 0, y: 0, eventId: null, imageIndex: -1, w: 0, h: 0, state: 0, unconfigured: true,
    });
    for (let i = 0; i < index; i++) {
      if (this.game.doors[i] === undefined || this.game.doors[i] === null) {
        this.game.doors[i] = makeInert();
      }
    }
    let door = this.game.doors[index];
    if (door === undefined || door === null) {
      door = makeInert();
      this.game.doors[index] = door;
      this.effects.push({ type: 'doorUnconfigured', mapId: this.mapId, index });
    }
    return door;
  }

  /** All 16 native condition codes; commands always return true. */
  evaluateCondition(node, chunkId) {
    const operands = Array.from(node.operands);
    const diag = { chunkId, offset: node.offset, opcode: node.code };
    switch (node.code) {
      case 0: { // edge slot -> event id command, always succeeds
        const [slot, eventId] = operands;
        if (slot <= 3) {
          setEdgeMap(this.game, slot, eventId);
        }
        this.effects.push({ type: 'edgeMap', mapId: this.mapId, slot, eventId });
        return true;
      }
      case 1: { // BGM selection command, always succeeds
        const [bgmId, enabled] = operands;
        this.game.bgmId = bgmId;
        this.game.bgmEnabled = enabled;
        this.game.selectedBgm = enabled !== 0 ? bgmId : 255;
        this.effects.push({ type: 'bgm', mapId: this.mapId, bgmId, enabled, selected: this.game.selectedBgm });
        return true;
      }
      case 2: { // door setup command, always succeeds
        const [packedDoor, w, h] = operands;
        const index = packedDoor % 100;
        const state = packedDoor <= 99 ? 1 : 0;
        const door = this.doorSlot(index, diag);
        door.state = state;
        door.w = w;
        door.h = h;
        this.effects.push({ type: 'door', mapId: this.mapId, index, state, w, h });
        return true;
      }
      case 3: { // event-zone command, always succeeds
        const [x0, x1, y0, y1, w, h, eventId] = operands;
        const x = toSigned16(x0, x1);
        const y = toSigned16(y0, y1);
        // Approved ROP1-B204 (S02-X06): the entry chunk tests the searched
        // bit 15 and the revealed bit 14 in separate guarded branches; when
        // both hold, the second command must not append a duplicate zone.
        if (node.ifAbsent === true && this.game.zones.some((zone) => zone.x === x
          && zone.y === y && zone.w === w && zone.h === h && zone.eventId === eventId)) {
          return true;
        }
        this.game.zones.push({ x, y, w, h, eventId, enabled: true });
        this.effects.push({ type: 'zone', mapId: this.mapId, eventId });
        return true;
      }
      case 4: { // map-image command, always succeeds (never a predicate)
        const [eventBit, imageId] = operands;
        if (getSwitchEvent(this.game, eventBit) === 1) {
          this.game.bgImageId = imageId;
          // Literal raw replacement supplies a newly loaded background and
          // resets the framebuffer mutation history (native Map_changeMapImg).
          this.game.mapInverted = false;
          this.game.bgInvertCount = 0;
          this.effects.push({ type: 'bgImage', mapId: this.mapId, imageId, resource: `mt/_IMG_M_${imageId <= 9 ? '0' : ''}${imageId}` });
        }
        return true;
      }
      case 5: // char-info row equality (signed row)
        return getSwitchChar(this.game, toSigned8(operands[0])) === operands[1];
      case 6: { // current cursor type, including native temporary foot cursor
        const cursorType = this.gamePack.id === 1 && this.nativeCursorInput?.contact?.mode === 'foot'
          ? 2 : this.game.cursorType;
        return cursorType === operands[0];
      }
      case 7: // signed clear count >= UNSIGNED minimum (0x38eb4)
        return this.game.clearCount >= operands[0];
      case 8: // inventory possession (signed item type, any slot)
        return haveItem(this.game, toSigned8(operands[0]));
      case 9: // signed _useData[2] == UNSIGNED expected (0x38f08)
        return this.game.useData[2] === operands[0];
      case 10: { // quest equality
        const [questId, value] = operands;
        return getSwitchQuest(this.game, questId) === value;
      }
      case 11: // event-bit predicate (255 = ignore; all-255 = true)
        return condDefaultSw(this.game, operands);
      case 12: // under-bit predicate (255 = ignore; all-255 = true)
        return condUnderSw(this.game, operands);
      case 13: // unsigned trigger-type equality
        return this.game.triggerType === operands[0];
      case 14: { // item-use: cursor type 1, then signed _useData[0] == UNSIGNED (0x38fdc)
        if (this.gamePack.id === 1 && this.nativeCursorInput?.contact?.mode === 'foot') return false;
        if (this.game.cursorType !== 1) return false;
        return this.game.useData[0] === operands[0];
      }
      case 15: // suppress the current map title, always succeeds
        this.game.titleCounter = -1;
        this.effects.push({ type: 'titleSuppress', mapId: this.mapId });
        return true;
      default:
        // Native EventMgr_onConditions out-of-range arm (0x38cdc -> 0x38d40):
        // returns 0 (false) without error.
        return false;
    }
  }

  /**
   * Approved pack-1 side effect after one just-executed shipped instruction
   * (APPROVED_SIDE_EFFECTS, round 37 review ruling). Runs immediately after
   * the anchor instruction executes in pump(), with the same guard as the
   * former insertion: B383 only with event switch 52 set and switch 50
   * clear; B385 only with under-switch 1 clear; B384 has no switch guard.
   * The chunk must still be byte-identical to the shipped bytes
   * (PACK1_FUNCTION_CORRECTION_HEX) or no side effect runs, so a legal
   * authored opcode that merely shares the anchor's signature stays inert.
   * No instruction is inserted: decoded lists and queue PCs stay shipped.
   */
  applyApprovedSideEffect(entry, ins) {
    if (this.gamePack?.id !== 1) return;
    const side = APPROVED_SIDE_EFFECTS.find((candidate) => candidate.map === this.mapId
      && candidate.chunk === entry.id && candidate.anchorOffset === ins.offset
      && candidate.anchorOpcode === ins.opcode
      && candidate.anchorOperands.length === ins.operands.length
      && candidate.anchorOperands.every((value, index) => ins.operands[index] === value));
    if (side === undefined) return;
    const hex = PACK1_FUNCTION_CORRECTION_HEX[`${this.mapId}:${entry.id}`];
    if (hex === undefined) return;
    const map = this.mapsById.get(this.mapId);
    const chunk = map?.functions?.chunks?.find((item) => item.id === entry.id);
    if (chunk === undefined) return;
    if (bytesToHex(hexToBytes(chunk.hex)) !== hex) return;
    if (side.approved === 'ROP1-B383') {
      if (getSwitchEvent(this.game, 52) !== 1) return;
      if (getSwitchEvent(this.game, 50) === 1) return;
    }
    if (side.approved === 'ROP1-B385' && getSwitchUnder(this.game, 1) === 1) return;
    if (side.kind === 'door') {
      const index = side.doorIndex;
      const state = side.doorState;
      const doorCount = this.mapsById.get(this.mapId)?.doors?.length ?? 0;
      if (this.gamePack.id !== 1 || index < doorCount) {
        const door = this.doorSlot(index, { chunkId: entry.id, offset: side.anchorOffset, opcode: side.anchorOpcode });
        door.state = state;
      }
      this.refreshNativeCursorContact(this.game.cursor, false);
      this.effects.push({ type: 'door', mapId: this.mapId, index, state });
      return;
    }
    if (side.kind === 'zone') {
      const kind = side.zoneKind;
      const index = side.zoneIndex;
      const visible = side.zoneVisible === 1;
      if (this.gamePack.id !== 1 || kind !== 6 || index < this.game.zones.length) {
        this.game.objShow[`${kind}:${index}`] = visible;
      }
      this.effects.push({ type: 'objectShow', mapId: this.mapId, kind, index, visible });
    }
  }

  /** Auto-run the FIFO in the same tick until a wait, drain, or budget.
   *  `idleDrain` (tickNormal's already-idle tick only): the pump entered
   *  with no queued event, so a full drain ends nothing — forwarded to
   *  postDrain so Pack 2 can leave MainFrame[0] counting (I5) instead of
   *  running the event-end initTextBox zero (P2-DLG-04). */
  pump(startEvent = false, idleDrain = false) {
    if (this.gamePack.id === 1 && this.funcQueue.length > 0) this.nativeCursorRoomActive = false;
    let steps = 0;
    while (this.wait === null && this.funcQueue.length > 0) {
      const current = this.funcQueue[0];
      if (current.pc >= current.instructions.length) {
        this.funcQueue.shift();
        continue;
      }
      if (steps >= MAX_AUTO_STEPS) {
        this.halt({ message: `Game: instruction budget ${MAX_AUTO_STEPS} exceeded at map ${this.mapId} chunk ${current.id} pc ${current.pc}` });
      }
      steps += 1;
      const ins = current.instructions[current.pc];
      this.execute(current, ins);
      this.applyApprovedSideEffect(current, ins);
    }
    if (this.wait === null && this.funcQueue.length === 0) {
      this.postDrain(idleDrain);
    }
    // checkAndDoEvent first ticks the queue; only a still-running event
    // switches owner via EventMgr_OnMsgEvent (0x377f0), which hides the
    // cursor. Continuation ticks must not override an explicit opcode 10.
    if (startEvent && this.wait !== null) this.game.cursorVisible = false;
  }

  /**
   * Post-drain lifecycle: the status latch runs condition chunk 1 once
   * with the retained trigger; a deferred opcode-25 map then loads;
   * otherwise the room returns to interactive idle.
   */
  postDrain(idleDrain = false) {
    if (this.game.statusChanged) {
      idleDrain = false; // the consumed recheck latch is event activity: a real end
      this.game.statusChanged = false;
      const map = this.mapsById.get(this.mapId);
      const chunk = map?.conditions?.chunks?.find((item) => item.id === 1);
      if (chunk !== undefined) {
        this.effects.push({ type: 'statusRecheck', mapId: this.mapId, triggerType: this.game.triggerType });
        const queued = this.evaluateAndQueue(map, chunk, 1);
        if (queued.length > 0) {
          this.pump();
          return;
        }
      }
    }
    // S02-01: a held gas expiry drains on its origin map before the opcode-25 load: drop the load and dispatch event 11 there; if the origin cannot fire it, the load proceeds.
    if (this.gamePack.id === 1 && this.pendingTimerExpiry && this.pendingMapId !== null) {
      const droppedMapId = this.pendingMapId;
      this.pendingMapId = null;
      this.endEventToIdle(idleDrain);
      if (this.presentPendingTimerExpiry()) return;
      this.pendingMapId = droppedMapId;
    }
    if (this.pendingMapId !== null) {
      const target = this.pendingMapId;
      this.pendingMapId = null;
      this.endEventToIdle();
      this.effects.push({ type: 'mapLoad', mapId: this.mapId, targetMapId: target });
      if (this.gamePack.id === 1) {
        this.pendingLoader = { kind: 7, reason: 'event-map', originMapId: this.mapId, targetMapId: target };
        this.wait = 'loader';
        this.effects.push({ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...this.pendingLoader });
        return;
      }
      this.enterMap(target);
      return;
    }
    this.endEventToIdle(idleDrain);
    if (this.presentPendingTimerExpiry()) return;
    this.presentHeldAcquisition();
  }

  /**
   * Deliver a held Pack-1 gas-timer expiry (event 11) as soon as the
   * blocking event ends to room idle.
   */
  presentPendingTimerExpiry() {
    // Approved ROP1-B116 (S02-V01, round 10): the APK drops event 11 when drawTimer expires after a same-frame confirmation starts an event; the port holds event 11 pending and dispatches it when the blocking event ends.
    if (this.gamePack?.id !== 1 || !this.pendingTimerExpiry) return false;
    if (this.wait !== null || this.funcQueue.length > 0) return false;
    if (this.pendingMapId !== null || this.pendingLoader != null) return false;
    // S02-01: dispatch only on the origin map; a hold stranded across a load is dropped, never run on the destination.
    if (this.pendingTimerExpiryMapId !== null && this.pendingTimerExpiryMapId !== this.mapId) {
      this.pendingTimerExpiry = false;
      this.pendingTimerExpiryMapId = null;
      return false;
    }
    this.pendingTimerExpiry = false;
    this.pendingTimerExpiryMapId = null;
    return this.dispatchEvent(TRIGGER_ENTRY, TIMER_EVENT_CHUNK);
  }

  /**
   * Approved ROP1-B30 (S11-02): insert the oldest held pack-1 acquisition
   * and open the opcode 23/24 popup. A full bag leaves the queue untouched.
   * Returns true when a popup now waits.
   */
  takeHeldAcquisition() {
    if (this.gamePack?.id !== 1) return false;
    const pending = this.pendingAcquisitions;
    if (!Array.isArray(pending) || pending.length === 0) return false;
    const packed = pending[0];
    if (!insertItem(this.game, packed)) return false;
    pending.shift();
    const itemId = packed % 100;
    this.effects.push({
      type: 'acquire',
      mapId: this.mapId,
      packed,
      itemId,
      inserted: true,
    });
    this.openAcquisitionPopup(itemId);
    return true;
  }

  /**
   * Room-idle delivery. A running script, map handoff or loader keeps the hold.
   * A delivered popup enters the same presentation boundary as a message
   * event: EventMgr_OnMsgEvent 0x377f0..0x37800 calls Cursor_setCursorShow(0)
   * (0x30214 stores 0 at cursor+0x4c) and hands the owner to the event, so the
   * idle room cursor is hidden until the popup acknowledgement ends the event
   * (GameFrame_SetElementFunc 0x3dbd4 restores the room owner).
   */
  presentHeldAcquisition() {
    if (this.gamePack?.id !== 1) return false;
    if (this.wait !== null || this.funcQueue.length > 0) return false;
    if (this.pendingMapId !== null || this.pendingLoader != null) return false;
    if (!this.takeHeldAcquisition()) return false;
    this.nativeCursorRoomActive = false;
    this.game.cursorVisible = false;
    return true;
  }

  /** EventMgr_increaseItem 0x36528 popup and 0x36538 sound, one item. */
  openAcquisitionPopup(itemId) {
    this.popup = { type: 0, itemId, arg: 0, title: null, text: null };
    this.effects.push({ type: 'sound', mapId: this.mapId, a: 0, b: 0 });
    this.effects.push({ type: 'popup', mapId: this.mapId, popupType: 0, itemId });
    this.wait = 'popup';
  }

  /** Next-tick handoffs for opcodes 18/19/20 (yieldTo). */
  fireYieldAction(action) {
    if (action === null || action === undefined) {
      this.pump();
      return;
    }
    if (action.op === 18) {
      if (this.gamePack.id === 1) { this.pendingTimerExpiry = false; this.pendingTimerExpiryMapId = null; } // S02-01: a held expiry and its origin are abandoned together.
      this.pendingRequest = { type: 'gameover', id: action.id };
      this.effects.push({ type: 'gameover', mapId: this.mapId, gameOverId: action.id });
      this.wait = 'gameover';
      return;
    }
    if (action.op === 19) {
      if (this.gamePack.id === 1 && (!Number.isInteger(action.id) || action.id < 0 || action.id > 6)) {
        this.halt({ message: `Game: minigame ${String(action.id)} outside 0..6`, opcode: 19 });
      }
      // endEvent(0): queue/text/face/select reset, but the pending map
      // survives (only a later opcode 25 or a map release changes it).
      this.nativeWaitAck = null;
      this.funcQueue = [];
      this.dialogue = null;
      this.popup = null;
      this.select = null;
      // Approved ROP1-B116 (S02-V01, round 10): the APK drops event 11 when drawTimer expires after a same-frame confirmation starts an event; the port dispatches held event 11 before opening an untimed minigame.
      if (this.gamePack.id === 1 && this.pendingTimerExpiry) {
        this.nativeCheckColorPrv = false;
        this.yieldTo = null;
        this.delayTicks = 0;
        this.skipping = false;
        this.pendingRequest = null;
        this.endEventToIdle();
        if (this.presentPendingTimerExpiry()) return;
      }
      if (this.gamePack.id === 1) {
        // endEvent(0)/initTemp clears _checkColorPrv (0x395ec/0x37fb4).
        this.nativeCheckColorPrv = false;
        // MiniGame_LoadMiniGame -> TimerPause(1)/setLoadWhat(8), followed
        // by endEvent(0)/initTemp. The current EventMgr_Render returns
        // without drawing; NEXT public tick owns LoadFrame_Process.
        this.yieldTo = null;
        this.delayTicks = 0;
        this.skipping = false;
        this.pendingRequest = null;
        this.pendingLoader = { kind: 8, reason: 'event-minigame', originMapId: this.mapId, miniId: action.id };
        this.wait = 'loader';
        this.effects.push({ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...this.pendingLoader });
        return;
      }
      this.pendingRequest = { type: 'minigame', id: action.id };
      this.effects.push({ type: 'minigame', mapId: this.mapId, minigameId: action.id });
      this.wait = 'minigame';
      return;
    }
    if (action.op === 20) {
      const eventId = action.eventId;
      // Native endEvent(0) clears skip before checkAndDoEvent(-1, id).
      let keptReplaceSkip = false;
      if (this.gamePack.id === 1) {
        // Approved ROP1-B252 (S09-02): the APK clears _bSkipEvent in
        // initTemp 0x37fbc..0x37fd0, so a '#' armed in the choice phase-0
        // frame or this opcode-20 yield was dropped by the replacement.
        // The approved correction keeps that skip and replays it at the
        // continuation's first wait, where a '#' EventMgr_KeyPressed
        // 0x379ac..0x379c0 would have been accepted: the replacement itself
        // runs unskipped (endEvent(0) cleared the flag in the APK), and the
        // kept intent is re-armed only after pump() stops at that wait. A
        // skip that was already draining the replaced event still ends here.
        keptReplaceSkip = this.nativeSkipKeepReplace === true && this.skipping === true;
        this.nativeSkipKeepReplace = false;
        this.skipping = false;
        // 0x395b8 -> initTemp 0x37fb4 clears color before dispatch at 0x395c4.
        this.nativeCheckColorPrv = false;
      }
      this.funcQueue = [];
      this.dialogue = null;
      this.popup = null;
      this.select = null;
      this.game.triggerType = TRIGGER_ENTRY;
      this.effects.push({ type: 'eventReplace', mapId: this.mapId, eventId });
      const map = this.mapsById.get(this.mapId);
      const chunk = map?.conditions?.chunks?.find((item) => item.id === eventId);
      if (chunk === undefined) {
        this.endEventToIdle();
        if (this.presentPendingTimerExpiry()) return;
        this.presentHeldAcquisition();
        return;
      }
      const queued = this.evaluateAndQueue(map, chunk, eventId);
      if (queued.length === 0) {
        this.endEventToIdle();
        if (this.presentPendingTimerExpiry()) return;
        this.presentHeldAcquisition();
        return;
      }
      this.pump(true);
      // Approved ROP1-B252 (S09-02): the '#' kept across the replacement now
      // behaves exactly like one accepted at the continuation's first wait:
      // the replacement itself ran unskipped (endEvent(0) cleared the flag in
      // the APK), then the kept intent re-arms here and the skip pump goes on.
      if (keptReplaceSkip && this.nativeKeptSkipAdmitted()) {
        this.skipping = true;
        // setSkipEvent's window rule for a '#' at that same wait: only the
        // opcode-20 yield keeps it across another replacement.
        // S01-01: the chained yield must also follow a 50/51 in its own function, else endEvent clears it.
        this.nativeSkipKeepReplace = this.wait === 'yieldTo' && this.yieldTo?.op === 20 && this.nativeYieldFollowsChoice();
      }
      return;
    }
    this.halt({ message: `Game: unknown yield action ${action && action.op} at map ${this.mapId}` });
  }

  /** tickEffSprite: release a finished mode 0 sprite; resume if blocking. */
  releaseFinishedSprite() {
    const sprite = this.effectSprite;
    if (sprite === null || sprite.mode !== 0) return false;
    if (sprite.counter < sprite.frameCount) return false;
    this.effectSprite = null;
    this.effects.push({ type: 'releaseSprite', mapId: this.mapId, spriteId: sprite.id, seq: sprite.seq });
    if (this.wait === 'animation') {
      this.wait = null;
      this.pump();
      return true;
    }
    return false;
  }

  /**
   * Cursor_moveCenter(1) 0x30cfc: when checkCursorInsideMap 0x30418 fails
   * (cursor outside the scroll-edge guard) the cursor recenters to
   * camera + DPX/DPY + show/2; DPY is 52, not the centered image origin.
   * Hover
   * re-evaluates (renderer-owned). Called on scripted camera completion
   * (procCamera states 1/2 at 0x50e5c/0x510fc) and at the end of focus
   * moves (state 9 at 0x50f5c..0x51050).
   */
  moveCenter(force = false) {
    if (this.viewport === null) return false;
    const rx = this.camera.x;
    const ry = this.camera.y;
    const w = this.viewport.displayed.w;
    const h = this.viewport.displayed.h;
    const { x, y } = this.game.cursor;
    const loX = rx === 0 ? 0 : 40, loY = ry === 0 ? 0 : 20;
    const hiX = w - (rx === this.viewport.maxscroll.x ? 0 : 40);
    const hiY = h - (ry === this.viewport.maxscroll.y ? 0 : 20);
    if (!force && x >= rx + loX && x <= rx + hiX && y >= ry + loY && y <= ry + hiY) return false;
    // Silent like native (no event): PKG-B re-reads snapshot.cursor.
    // Approved ROP1-B15 (S05-02): the APK adds viewport margin to world coordinates; the port centers within the camera viewport without double-adding margins.
    if (this.gamePack.id === 1) {
      this.game.cursor = { x: rx + (w >> 1), y: ry + (h >> 1) };
    } else {
      this.game.cursor = { x: rx + VIEWPORT.x + (w >> 1), y: ry + VIEWPORT.y + (h >> 1) };
    }
    // Approved ROP1-B154 (S05-01): the APK's Cursor_moveCenter 0x30cfc ends in Cursor_CheckObject 0x30510 only, so a cursor that stood on an edge band keeps canMoveEdge (+0x44) and the foot cursor after the recentre; the port re-checks the edge here and clears that stale state.
    this.refreshNativeCursorContact();
    return true;
  }

  /** Camera tick (non-skip mode only): direct applies, smooth steps 5px. */
  progressCamera() {
    if (this.cameraTarget === null || this.cameraKind === null) {
      this.halt({ message: `Game: camera wait with no camera target (map ${this.mapId})` });
    }
    if (this.cameraKind === 'direct') {
      if (this.cameraPhase === 'applied') {
        this.cameraPhase = null;
        if (this.gamePack.id !== 1) this.moveCenter();
        this.wait = null;
        this.effects.push({ type: 'cameraDone', mapId: this.mapId, kind: 'direct', x: this.camera.x, y: this.camera.y });
        this.pump();
        return;
      }
      this.camera = { ...this.cameraTarget };
      const recenter = this.gamePack.id === 1 && this.cameraEffOn;
      this.cameraEffOn = false;
      // procCamera 0x50e78..0x50e90 -> 0x50e44..0x50e5c recenters now.
      if (recenter) this.moveCenter();
      this.cameraPhase = 'applied';
      this.effects.push({ type: 'cameraApplied', mapId: this.mapId, kind: 'direct', x: this.camera.x, y: this.camera.y });
      return;
    }
    if (this.cameraKind === 'smooth') {
      if (this.cameraPhase === 'cleared') {
        this.cameraPhase = null;
        if (this.gamePack.id !== 1) this.moveCenter();
        this.wait = null;
        this.effects.push({ type: 'cameraDone', mapId: this.mapId, kind: 'smooth', x: this.camera.x, y: this.camera.y });
        this.pump();
        return;
      }
      const dx = this.cameraTarget.x - this.camera.x;
      const dy = this.cameraTarget.y - this.camera.y;
      if (dx === 0 && dy === 0) {
        this.cameraEffOn = false;
        this.cameraPhase = 'cleared';
        // procCamera 0x50e50..0x50e5c clears effOn and recenters in the
        // same call; EventMgr resumes bytecode on the following owner tick.
        if (this.gamePack.id === 1) this.moveCenter();
        this.effects.push({ type: 'cameraApplied', mapId: this.mapId, kind: 'smooth', x: this.camera.x, y: this.camera.y });
        return;
      }
      const step = (d) => Math.sign(d) * Math.min(Math.abs(d), CAMERA_SMOOTH_STEP);
      this.camera = { x: this.camera.x + step(dx), y: this.camera.y + step(dy) };
      return;
    }
    this.halt({ message: `Game: unknown camera kind ${this.cameraKind} (map ${this.mapId})` });
  }

  /**
   * Skip-mode camera finish (EventMgr_movieSkip 0x37b64/0x37c08: one
   * procCamera step then the wait ends): apply the target at once.
   */
  finishCameraInstant() {
    if (this.cameraTarget !== null) {
      this.camera = { ...this.cameraTarget };
    }
    this.cameraEffOn = false;
    this.cameraPhase = null;
    this.moveCenter();
    this.effects.push({ type: 'cameraDone', mapId: this.mapId, kind: this.cameraKind ?? 'direct', x: this.camera.x, y: this.camera.y, via: 'skip' });
  }

  /**
   * Native tickAlpha 0x352dc shared by opcodes 44/47 over the ONE global
   * _screenAlpha (GOT 0x510 -> 0x8ba30): alpha += dx; while |dx| <= 49 the
   * step accelerates via dx += dx>>1 (5,7,10,15,22,33,49,73...); clamp
   * 0/255 (or floor/255 for op44) settles. Operates on a {alpha, dx} pair and
   * mirrors the slot into the published snapshot().alpha every tick.
   */
  tickNativeAlpha(alpha, dx, floor = 0) {
    let next = alpha + dx;
    if (dx >= -49 && dx <= 49) {
      dx = dx + (dx >> 1);
    }
    if (next > 254) {
      next = 255;
      dx = 0;
    } else if (next < floor) {
      next = floor;
      dx = 0;
    }
    this.alpha = next;
    return { alpha: next, dx, settled: dx === 0 };
  }

  /** tickAlpha for opcode 47: accelerated fade step; clamp holds, next clears. */
  progressFade() {
    const fade = this.fade;
    if (fade === null) {
      this.halt({ message: `Game: fade wait with no fade state (map ${this.mapId})` });
    }
    if (fade.phase === 'settle') {
      fade.phase = 'done';
      fade.step = 0;
      fade.dx = 0;
      this.alpha = fade.alpha;
      this.effects.push({ type: 'fadeDone', mapId: this.mapId, kind: fade.kind, alpha: fade.alpha });
      this.wait = null;
      this.pump();
      return;
    }
    const out = this.tickNativeAlpha(fade.alpha, fade.step, 0);
    fade.alpha = out.alpha;
    fade.step = out.dx;
    fade.dx = out.dx;
    if (out.settled) fade.phase = 'settle';
  }

  /** tickAlpha(floor) for opcode 44: same accelerating native step with operand-4 floor. */
  progressScreenAlpha() {
    const sa = this.game.screenAlpha;
    if (sa === null) {
      this.halt({ message: `Game: screen-alpha wait with no state (map ${this.mapId})` });
    }
    if (sa.phase === 'settle') {
      sa.phase = 'done';
      sa.dx = 0;
      this.alpha = sa.alpha;
      this.effects.push({ type: 'screenAlphaDone', mapId: this.mapId, alpha: sa.alpha });
      this.wait = null;
      this.pump();
      return;
    }
    // Approved ROP1-B324 (S04-V03): stepping toward op4 from below uses the native accelerating step with the target as the clamp instead of the floor snap.
    if (sa.stepToward === true) {
      const target = sa.floor ?? 0;
      let next = sa.alpha + sa.dx;
      let dx = sa.dx;
      if (dx >= -49 && dx <= 49) dx = dx + (dx >> 1);
      if (next >= target) {
        next = target;
        dx = 0;
      }
      sa.alpha = next;
      sa.dx = dx;
      this.alpha = next;
      if (dx === 0) sa.phase = 'settle';
      return;
    }
    const out = this.tickNativeAlpha(sa.alpha, sa.dx, sa.floor ?? 0);
    sa.alpha = out.alpha;
    sa.dx = out.dx;
    if (out.settled) sa.phase = 'settle';
  }

  /**
   * Shake ticks (Map_SetEffShake 0x4f560 + procCamera state 4
   * 0x50ee4..0x50f58): count N consumes N+1 shake calls with native-range
   * offsets, then one later tick resumes. Scroll targets are never
   * permanently changed. The CURRENT tick offsets ride snapshot().shake
   * (dx in -5..5 per Approved ROP1-B99, dy in -5..5; non-Pack1 dx in -5..0)
   * for PKG-B; shakeDone nulls them.
   */
  progressShake() {
    const shake = this.game.shake;
    if (shake === null) {
      this.halt({ message: `Game: shake wait with no shake state (map ${this.mapId})` });
    }
    if (shake.settle) {
      this.game.shake = null;
      this.effects.push({ type: 'shakeDone', mapId: this.mapId, count: shake.count });
      this.wait = null;
      this.pump();
      return;
    }
    shake.callsLeft -= 1;
    if (this.gamePack.id === 1) {
      // Approved ROP1-B99 (S03-V01, round 9): the APK draws shakeX from UM_Rand(-5, 0) (procCamera 0x50f04..0x50f14); the port uses [-5, 5] for symmetric horizontal jitter.
      shake.dx = this.nativeRandom.range(-5, 5);
      shake.dy = this.nativeRandom.range(-5, 5);
    } else {
      shake.seed = ((shake.seed * 1664525 + 1013904223) >>> 0);
      shake.dx = -5 + (shake.seed % 6);
      shake.dy = -5 + (((shake.seed >>> 3) % 11));
    }
    this.effects.push({ type: 'shakeFrame', mapId: this.mapId, dx: shake.dx, dy: shake.dy });
    if (shake.callsLeft <= 0) {
      shake.settle = true;
      // procCamera still consumes both UM_Rand calls when counter was 0,
      // then clears the offsets BEFORE that frame is painted (0x50f48/4c).
      // The event interpreter resumes on the following tick as before.
      if (this.gamePack.id === 1) { shake.dx = 0; shake.dy = 0; }
    }
  }

  /**
   * Map-effect tick (procCamera 0x50cd4 states 3/5/6/7/8): decrement the
   * counter once per tick and only then clear effOn — the script waits on
   * Map_isEffOn 0x4ee30. procCamera 0x51060-0x51074 checks counter == 0,
   * decrements, and ends on reading 0 (spanning count+1 ticks, including
   * drawing the frame with counter == 0).
   */
  completeNativeMapCover(fx) {
    if (this.gamePack.id !== 1 || fx == null) return;
    // procCamera 0x50ebc..0x50edc: both countdown and active-skip completion
    // store camera+0x4c for states 5..8. State 3 (flash) leaves it unchanged.
    if (fx.kind === 'coverOut') this.game.covered = true;
    else if (fx.kind === 'coverIn') this.game.covered = false;
    else if (fx.kind === 'blind') this.game.covered = fx.mode !== 0;
  }

  progressMapFx() {
    const fx = this.mapFx;
    if (fx === null) {
      this.halt({ message: `Game: map-effect wait with no map effect state (map ${this.mapId})` });
    }
    // EventMgr_tickMovie 0x37e74 reads effOn BEFORE procCamera and returns
    // 1 after that call even when it clears effOn (0x50ed8). Only the next
    // owner tick resumes bytecode. Keep the settled state for save/import,
    // but snapshot no longer exposes it as an active drawing effect.
    if (fx.settle === true) {
      this.mapFx = null;
      this.wait = null;
      this.pump();
      return;
    }
    if (fx.counter === 0) {
      if (this.gamePack.id === 1) {
        this.completeNativeMapCover(fx);
        fx.settle = true;
        this.effects.push({ type: 'mapFxDone', mapId: this.mapId, kind: fx.kind });
        return;
      }
      this.mapFx = null;
      this.effects.push({ type: 'mapFxDone', mapId: this.mapId, kind: fx.kind });
      this.wait = null;
      this.pump();
      return;
    }
    fx.counter -= 1;
  }

  /**
   * Focus tick (procCamera state 9 0x50f5c..0x51050 / state 10 direct /
   * state 11 cancel 0x50dcc..0x50e00): smooth 'move' steps the camera 5px
   * per tick toward the focus target, then a 'hold' (10 ticks smooth,
   * 2 ticks direct), then persistent 'spot' (radius-60 mask, no wait);
   * 'cancel' runs the 5-tick expansion counter 5..1 then clears.
   */
  progressFocus() {
    const focus = this.game.focus;
    if (focus === null || focus.phase === undefined) {
      this.halt({ message: `Game: focus wait with no focus state (map ${this.mapId})` });
    }
    if (focus.phase === 'move') {
      if (this.cameraTarget === null) {
        this.halt({ message: `Game: focus move with no camera target (map ${this.mapId})` });
      }
      const dx = this.cameraTarget.x - this.camera.x;
      const dy = this.cameraTarget.y - this.camera.y;
      if (dx === 0 && dy === 0) {
        focus.phase = 'hold';
        focus.counter = focus.direct !== 0 ? 2 : 10;
        this.effects.push({ type: 'focusHold', mapId: this.mapId, x: focus.x, y: focus.y });
        return;
      }
      const step = (d) => Math.sign(d) * Math.min(Math.abs(d), CAMERA_SMOOTH_STEP);
      this.camera = { x: this.camera.x + step(dx), y: this.camera.y + step(dy) };
      return;
    }
    if (focus.phase === 'direct') {
      focus.counter -= 1;
      if (focus.counter > 0) return;
      focus.phase = 'hold';
      focus.counter = 10;
      this.effects.push({ type: 'focusHold', mapId: this.mapId, x: focus.x, y: focus.y });
      return;
    }
    if (focus.phase === 'hold') {
      focus.counter -= 1;
      if (focus.counter > 0) return;
      focus.phase = 'spot';
      focus.counter = 0;
      this.cameraEffOn = false;
      this.moveCenter();
      this.effects.push({ type: 'focusSpot', mapId: this.mapId, x: focus.x, y: focus.y });
      // EventMgr_tickMovie 0x37e74..0x37e88 tests effOn BEFORE procCamera
      // and keeps waiting when this call clears it. Resume next owner tick.
      if (this.gamePack.id === 1) { this.wait = 'yield'; return; }
      this.wait = null;
      this.pump();
      return;
    }
    if (focus.phase === 'cancel') {
      focus.counter -= 1;
      if (focus.counter > 0) return;
      this.game.focus = null;
      this.cameraEffOn = false;
      this.effects.push({ type: 'focusCancel', mapId: this.mapId });
      // The cancel frame loses its mask now; bytecode still waits one tick.
      if (this.gamePack.id === 1) { this.wait = 'yield'; return; }
      this.wait = null;
      this.pump();
      return;
    }
    this.halt({ message: `Game: focus wait in phase ${focus.phase} (map ${this.mapId})` });
  }

  /**
   * Skip-mode focus finish: jump to the terminal state at once (camera to
   * target, hold skipped, cancel cleared). Pack 1 cancel skips the recenter:
   * native Map_setFocusCancel @0x4e64c skip arm (0x4e674-0x4e680) clears only
   * camera+0x4d and returns without Cursor_moveCenter @0x30cfc.
   */
  finishFocusInstant() {
    const focus = this.game.focus;
    const isCancel = focus !== null && focus.phase === 'cancel';
    if (focus !== null && focus.phase === 'move' && this.cameraTarget !== null) {
      this.camera = { ...this.cameraTarget };
    }
    if (isCancel) {
      this.game.focus = null;
    } else if (focus !== null) {
      focus.phase = 'spot';
      focus.counter = 0;
    }
    this.cameraEffOn = false;
    if (!(isCancel && this.gamePack.id === 1)) {
      this.moveCenter();
    }
    this.effects.push({ type: 'focusSpot', mapId: this.mapId, via: 'skip' });
  }

  /**
   * Cursor-glide tick (Cursor_procCursor 0x3149c): each axis steps by at
   * most the cursor speed toward the clamped target through Cursor_moveX
   * 0x31118 / Cursor_moveY 0x30e3c (deadzone camera follow). Pack1 clears
   * movement on the call AFTER arrival; tickMovie resumes one tick later.
   * A plain one-tick cursor wait (opcode 6) still clears next tick.
   */
  progressCursor() {
    const glide = this.cursorGlide;
    if (glide === null) {
      this.wait = null;
      this.pump();
      return;
    }
    if (this.viewport === null) {
      this.halt({ message: `Game: cursor glide with no viewport (map ${this.mapId})` });
    }
    // Cursor_procCursor 0x31500..0x31534 only clears type/effOn when both
    // deltas were zero at entry. EventMgr_tickMovie 0x37e8c..0x37ea0
    // checks movement BEFORE that call and keeps waiting even if it clears.
    if (this.gamePack.id === 1 && this.game.cursor.x === glide.tx && this.game.cursor.y === glide.ty) {
      // Approved ROP1-B232 (S05-V04): end of the cursor wait; keep the pan only
      // while the cursor is still outside the dead zone on the armed side.
      this.dropScriptedGestureCameraTarget();
      this.cursorGlide = null;
      this.wait = 'yield';
      return;
    }
    const step = this.game.cursorDefSpd;
    const dx = Math.max(-step, Math.min(step, glide.tx - this.game.cursor.x));
    const dy = Math.max(-step, Math.min(step, glide.ty - this.game.cursor.y));
    const view = {
      dims: { ...this.viewport.dims },
      displayed: { ...this.viewport.displayed },
      maxscroll: { ...this.viewport.maxscroll },
    };
    const next = this.applyScriptedCursorDelta(view, dx, dy,
      this.gamePack.id === 1 ? [dx !== 0 ? 'x' : null, dy !== 0 ? 'y' : null].filter(Boolean) : ['x', 'y']);
    this.game.cursor = next.cursor;
    this.camera = next.camera;
    this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind: 'glide', x: next.cursor.x, y: next.cursor.y });
    if (this.gamePack.id !== 1 && next.cursor.x === glide.tx && next.cursor.y === glide.ty) {
      this.cursorGlide = null;
      this.wait = null;
      this.pump();
    }
  }

  /** Skip-mode cursor finish (Cursor_setCursorMoveType immediate path 0x31394). */
  finishCursorInstant() {
    const glide = this.cursorGlide;
    if (glide !== null && this.viewport !== null) {
      const view = {
        dims: { ...this.viewport.dims },
        displayed: { ...this.viewport.displayed },
        maxscroll: { ...this.viewport.maxscroll },
      };
      const next = this.applyScriptedCursorDelta(
        view,
        glide.tx - this.game.cursor.x,
        glide.ty - this.game.cursor.y,
      );
      this.game.cursor = next.cursor;
      this.camera = next.camera;
    }
    // Approved ROP1-B232 (S05-V04): a skipped cursor wait ends with the same
    // dead-zone test as the ordinary glide.
    this.dropScriptedGestureCameraTarget();
    this.cursorGlide = null;
    this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind: 'glideSkip', x: this.game.cursor.x, y: this.game.cursor.y });
  }

  /** tickMovie title wait: ticks hold while the counter is >= 0. */
  progressTitle() {
    if (this.game.titleCounter === null || this.game.titleCounter < 0) {
      this.game.titleCounter = null;
      this.effects.push({ type: 'titleDone', mapId: this.mapId });
      this.wait = null;
      this.pump();
    }
  }

  execute(entry, ins) {
    const operands = Array.from(ins.operands);
    const diag = { chunkId: entry.id, offset: ins.offset, opcode: ins.opcode };
    switch (ins.opcode) {
      case 0: { // focus camera on a shared-namespace object (Map_setFocusObject 0x4f3cc: camera state 1 smooth scroll, NO iris)
        const [kind, index] = operands;
        const { x, y } = this.resolveSharedObject(kind, index);
        const target = targetScroll(x, y, this.viewport);
        this.effects.push({ type: 'focus', mapId: this.mapId, kind, index, x, y });
        entry.pc += 1;
        if (this.skipping) {
          this.camera = { ...target };
          this.cameraEffOn = false;
          this.cameraPhase = null;
          this.moveCenter();
          this.effects.push({ type: 'cameraDone', mapId: this.mapId, kind: 'smooth', x: this.camera.x, y: this.camera.y, via: 'skip' });
          return 1;
        }
        this.startCamera('smooth', target, [0, 0, 0, 0]);
        return 0;
      }
      case 1: { // camera direct to world center, BLOCKING
        const target = targetScroll(
          toSigned16(operands[0], operands[1]), toSigned16(operands[2], operands[3]), this.viewport,
        );
        entry.pc += 1;
        if (this.skipping) {
          // Skip helper runs one procCamera step and ends the wait
          // (0x37b64/0x37c08): apply the target at once.
          this.camera = { ...target };
          this.cameraEffOn = false;
          this.cameraPhase = null;
          this.moveCenter();
          this.effects.push({ type: 'cameraDone', mapId: this.mapId, kind: 'direct', x: this.camera.x, y: this.camera.y, via: 'skip' });
          return 1;
        }
        this.startCamera('direct', target, operands);
        return 0;
      }
      case 2: { // camera smooth to world center, BLOCKING
        const target = targetScroll(
          toSigned16(operands[0], operands[1]), toSigned16(operands[2], operands[3]), this.viewport,
        );
        entry.pc += 1;
        if (this.skipping) {
          this.camera = { ...target };
          this.cameraEffOn = false;
          this.cameraPhase = null;
          this.moveCenter();
          this.effects.push({ type: 'cameraDone', mapId: this.mapId, kind: 'smooth', x: this.camera.x, y: this.camera.y, via: 'skip' });
          return 1;
        }
        this.startCamera('smooth', target, operands);
        return 0;
      }
      case 3: { // focus zoom/move (EventMgr_setZoomIn 0x38608)
        if (this.gamePack.id === 1) this.cursorCameraTarget = null;
        const [direct, x0, x1, y0, y1] = operands;
        const x = toSigned16(x0, x1);
        const y = toSigned16(y0, y1);
        this.game.focusMove = { direct, x, y };
        this.effects.push({ type: 'focusMove', mapId: this.mapId, direct, x, y });
        entry.pc += 1;
        if (direct !== 0) {
          // Map_setFoucsDirectMove 0x4f08c: immediate camera + 2-tick state 10 phase 0,
          // then reloads counter=10 phase 1 (closing iris), then phase 2 persistent spot (12 ticks total).
          const target = targetScroll(x, y, this.viewport);
          this.camera = { ...target };
          this.cameraEffOn = true;
          this.cameraTarget = target;
          this.cameraKind = 'direct';
          this.cameraPhase = null;
          this.game.focus = { kind: null, index: null, x, y, phase: 'direct', counter: 2, direct };
          this.effects.push({ type: 'cameraApplied', mapId: this.mapId, kind: 'direct', x, y });
          if (this.skipping) {
            this.finishFocusInstant();
            return 1;
          }
          this.wait = 'focus';
          return 0;
        }
        // Map_setFocusSmoothMove 0x4f178: smooth camera move to
        // reviseCamera(x-showW/2, y-showH/2), 10-tick hold, then the
        // persistent radius-60 spotlight (+ Cursor_moveCenter(1) at the end,
        // procCamera state 9 0x50f5c..0x51050).
        const target = targetScroll(x, y, this.viewport);
        this.game.focus = { kind: null, index: null, x, y, phase: 'move', counter: 0, direct };
        this.startFocusMove(target);
        if (this.skipping) {
          this.finishFocusInstant();
          return 1;
        }
        this.wait = 'focus';
        return 0;
      }
      case 4: { // cancel focus (Map_setFocusCancel 0x4e64c)
        if (this.gamePack.id === 1) this.cursorCameraTarget = null;
        const prev = this.game.focus;
        this.game.focus = {
          kind: prev?.kind ?? null,
          index: prev?.index ?? null,
          x: prev?.x ?? 0,
          y: prev?.y ?? 0,
          // 5-tick expansion radius 60+30*(5-counter), state 11
          // 0x50dcc..0x50e00, then null.
          phase: 'cancel',
          counter: 5,
          direct: 0,
        };
        this.cameraEffOn = true;
        this.effects.push({ type: 'focusCancel', mapId: this.mapId });
        entry.pc += 1;
        if (this.skipping) {
          this.finishFocusInstant();
          return 1;
        }
        this.wait = 'focus';
        return 0;
      }
      case 5: { // flashlight enabled iff byte == 1, immediate
        this.game.flashlight = operands[0] === 1;
        this.effects.push({ type: 'flashlight', mapId: this.mapId, enabled: this.game.flashlight });
        entry.pc += 1;
        return 1;
      }
      case 6: { // direct cursor position (Cursor_moveDirectX 0x31b14
        // tail-calls Cursor_moveX: pack1 reserves the option-1 camera;
        // EventMgr_onFunctions 0x389b4..0x389cc returns _bSkipEvent != 0)
        const x = toSigned16(operands[0], operands[1]);
        const y = toSigned16(operands[2], operands[3]);
        this.moveCursorImmediate(x, y, 'direct');
        entry.pc += 1;
        if (this.gamePack.id === 1 && this.skipping) return 1;
        this.wait = 'cursor';
        return 0;
      }
      case 7: { // cursor movement type 1 with target (Cursor_setCursorMoveType
        // 0x31350: clamp target to 4..mapSize-10, Map_setEffOn(1)); the
        // script waits on Cursor_isCursorMoving 0x301e4 while
        // Cursor_procCursor 0x3149c glides. Immediate only while skipping.
        const x = toSigned16(operands[0], operands[1]);
        const y = toSigned16(operands[2], operands[3]);
        entry.pc += 1;
        if (this.skipping) {
          this.moveCursorImmediate(x, y, 'type1');
          return 1;
        }
        this.startCursorGlide(x, y, 'type1');
        this.wait = 'cursor';
        return 0;
      }
      case 8: { // center cursor (absent from corpus); immediate
        this.moveCenter(true);
        this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind: 'center', ...this.game.cursor });
        entry.pc += 1;
        return 1;
      }
      case 9: { // clear use data + cursor type 0, immediate
        this.clearUseData();
        this.game.cursorType = 0;
        // Cursor_ChangeCursorType changes only the bank; no motion reset
        // or setBeforeCursor restoration occurs here (0x38bbc..0x38bc4).
        if (this.gamePack.id === 1) this.nativeCursorInput?.changeType('examine');
        this.effects.push({ type: 'useClear', mapId: this.mapId });
        entry.pc += 1;
        return 1;
      }
      case 10: { // cursor visibility iff byte == 1 (absent corpus), immediate
        this.game.cursorVisible = operands[0] === 1;
        this.effects.push({ type: 'cursorShow', mapId: this.mapId, visible: this.game.cursorVisible });
        entry.pc += 1;
        return 1;
      }
      case 11: { // cursor speeds (absent corpus), immediate
        this.game.cursorDefSpd = operands[0];
        this.game.cursorFastSpd = operands[1];
        this.effects.push({ type: 'cursorSpeed', mapId: this.mapId, def: operands[0], fast: operands[1] });
        entry.pc += 1;
        return 1;
      }
      case 12: { // remove one packed item + clear use data/cursor, immediate
        const removed = removeItemAll(this.game, operands[0]);
        this.clearUseData();
        if (this.game.cursorType === 1) this.game.cursorType = 0;
        this.game.useCursorIdx = -1;
        this.effects.push({ type: 'removeItem', mapId: this.mapId, packed: operands[0], removed });
        entry.pc += 1;
        return 1;
      }
      case 13: { // remove three packed items + clear use data/cursor (absent), immediate
        const removed = operands.map((packed) => removeItemAll(this.game, packed));
        this.clearUseData();
        if (this.game.cursorType === 1) this.game.cursorType = 0;
        this.game.useCursorIdx = -1;
        this.effects.push({ type: 'removeItem', mapId: this.mapId, packed: operands, removed });
        entry.pc += 1;
        return 1;
      }
      case 14: { // blocking tick countdown
        entry.pc += 1;
        if (this.skipping) {
          // MovieSkip 0x37bac: delay cleared, script continues in the pump.
          this.delayTicks = 0;
          this.effects.push({ type: 'delay', mapId: this.mapId, ticks: operands[0], via: 'skip' });
          return 1;
        }
        this.delayTicks = operands[0];
        this.wait = 'delay';
        this.effects.push({ type: 'delay', mapId: this.mapId, ticks: operands[0] });
        return 0;
      }
      case 15: { // load effect sprite at seq 0 / frame 0
        const [spriteId, mode] = operands;
        const frameCount = this.spriteFrameCount(spriteId, 0, diag);
        this.effectSprite = {
          id: spriteId, seq: 0, frame: 0, counter: 0, mode, frameCount,
          x: EFFECT_BASE_X, y: EFFECT_BASE_Y, direction: EFFECT_DIRECTION,
          // Pack1 native SS_LoadSprite (0x5db50..78) loads the effect GBM bank
          // only for s/RMES0.
          ...(this.gamePack.id === 1 ? {
            // Approved ROP1-B12 (S03-05): the APK draws effect sprites from the retained RMES0 bank; the port selects each effect's own image bank.
            // Approved ROP1-B74 (S19-01): the APK loads effect GBM bank only for RMES0 leaving sprite 1 blank; the port loads spriteId's bank.
            imageBankId: spriteId,
          } : {}),
        };
        this.effects.push({ type: 'loadSprite', mapId: this.mapId, spriteId, seq: 0, mode, resource: `s/RCES${spriteId}` });
        entry.pc += 1;
        if (this.skipping && this.gamePack.id !== 1) {
          // MovieSkip 0x37bf4: mode-0 sprites jump to counter 1000, then
          // tick the effect sprite; mode 1 stays concurrent.
          if (mode === 0) {
            this.effectSprite.counter = frameCount;
            this.releaseFinishedSprite();
          }
          return 1;
        }
        return this.blockOnSpriteMode(mode, diag);
      }
      case 16: { // release effect image/sprite, immediate
        this.effectImage = null;
        this.effects.push({ type: 'releaseImage', mapId: this.mapId });
        entry.pc += 1;
        return 1;
      }
      case 17: { // load u/RPE{id}, wait until next game tick
        const [imageId, mode] = operands;
        this.effectImage = { id: imageId, mode, resource: `u/RPE${imageId}` };
        this.effects.push({ type: 'loadImage', mapId: this.mapId, imageId, mode, resource: `u/RPE${imageId}` });
        this.wait = 'image';
        entry.pc += 1;
        return 0;
      }
      case 18: // game-over handoff on the next tick; never auto-succeeds
      case 19: // minigame handoff on the next tick; never auto-succeeds
      case 20: { // event replacement on the next tick
        const id = toSigned8(operands[0]);
        const kind = ins.opcode === 18 ? 'gameover' : ins.opcode === 19 ? 'minigame' : 'eventReplace';
        this.effects.push({ type: kind, mapId: this.mapId, id, pending: true });
        this.yieldTo = ins.opcode === 20
          ? { op: 20, eventId: id }
          : { op: ins.opcode, id };
        this.wait = 'yieldTo';
        entry.pc += 1;
        return 0;
      }
      case 21: { // change current effect sprite seq, frame 0
        const [seq, mode] = operands;
        const frameCount = this.effectSprite !== null
          ? this.spriteFrameCount(this.effectSprite.id, seq, diag)
          : 0;
        if (this.effectSprite !== null) {
          this.effectSprite = { ...this.effectSprite, seq, frame: 0, counter: 0, mode, frameCount };
        }
        this.effects.push({ type: 'spriteSeq', mapId: this.mapId, spriteId: this.effectSprite?.id ?? null, seq, mode });
        entry.pc += 1;
        if (this.skipping && this.gamePack.id !== 1) {
          if (mode === 0 && this.effectSprite !== null) {
            this.effectSprite.counter = frameCount;
            this.releaseFinishedSprite();
          }
          return 1;
        }
        return this.blockOnSpriteMode(mode, diag);
      }
      case 22: { // timer minutes (0 = off), immediate; countdown is host-owned
        const minutes = operands[0];
        if (this.gamePack.id === 1) { this.pendingTimerExpiry = false; this.pendingTimerExpiryMapId = null; } // S02-01: opcode 22 rearm abandons the hold with its origin.
        this.game.timer = { minutes, running: minutes !== 0 };
        this.effects.push({ type: 'timer', mapId: this.mapId, minutes, running: this.game.timer.running });
        entry.pc += 1;
        return 1;
      }
      case 23: // acquire one packed item: popup + sound, waits dismissal
      case 24: { // acquire by clear-count-capped index (absent corpus)
        let packed;
        if (ins.opcode === 23) {
          packed = operands[0];
        } else {
          const index = Math.min(Math.max(0, this.game.clearCount), 2);
          packed = operands[index];
        }
        if (packed > 199) {
          this.effects.push({ type: 'acquire', mapId: this.mapId, packed, inserted: false });
          entry.pc += 1;
          if (this.skipping) return 1;
          this.wait = 'yield';
          return 0;
        }
        // EvetMgr_stopSkip 0x35570 (0x36518): acquisitions stay interactive.
        this.skipping = false;
        const itemId = packed % 100;
        // Approved ROP1-B30 (S11-02): the APK drops a full-bag acquisition and still notifies; the port holds it until a slot is free, then uses this same popup and sound path.
        if (this.gamePack?.id === 1 && this.takeHeldAcquisition()) return 0;
        const inserted = insertItem(this.game, packed);
        if (this.gamePack?.id === 1 && !inserted) {
          if (!Array.isArray(this.pendingAcquisitions)) this.pendingAcquisitions = [];
          this.pendingAcquisitions.push(packed);
        }
        this.effects.push({
          type: 'acquire',
          mapId: this.mapId,
          packed,
          itemId,
          inserted: this.gamePack?.id === 1 ? inserted : true,
        });
        if (this.gamePack?.id !== 1 || inserted) {
          this.openAcquisitionPopup(itemId);
          entry.pc += 1;
          return 0;
        }
        entry.pc += 1;
        this.wait = 'yield';
        return 0;
      }
      case 25: { // deferred map transition: store pending id, yield
        this.pendingMapId = operands[0];
        this.effects.push({ type: 'transition', mapId: this.mapId, targetMapId: operands[0] });
        entry.pc += 1;
        this.wait = 'yield';
        return 0;
      }
      case 26: { // raw background image swap (no camera recalculation)
        const imageId = operands[0];
        this.game.bgImageId = imageId;
        // Freshly loaded background resets the inversion history.
        this.game.mapInverted = false;
        this.game.bgInvertCount = 0;
        this.effects.push({ type: 'mapImage', mapId: this.mapId, imageId, resource: `mt/_IMG_M_${imageId <= 9 ? '0' : ''}${imageId}` });
        entry.pc += 1;
        return 1;
      }
      case 27: { // cumulative native background inversion (Map_setMapInvertColor)
        this.game.bgInvertCount = (this.game.bgInvertCount ?? 0) + 1;
        this.game.mapInverted = true;
        this.effects.push({ type: 'invert', mapId: this.mapId, inverted: true, count: this.game.bgInvertCount });
        entry.pc += 1;
        if (this.gamePack.id === 1 && this.skipping) return 1;
        this.wait = 'yield';
        return 0;
      }
      case 28: { // map title: counter 23, 24 render acks, ticks hold >= 0
        this.game.titleCounter = TITLE_INITIAL;
        this.effects.push({ type: 'title', mapId: this.mapId, counter: TITLE_INITIAL });
        entry.pc += 1;
        this.wait = 'title';
        return 0;
      }
      case 29: { // native inert case (absent corpus); one-tick completion
        this.effects.push({ type: 'inert', mapId: this.mapId, opcode: 29 });
        entry.pc += 1;
        if (this.gamePack.id === 1 && this.skipping) return 1;
        this.wait = 'yield';
        return 0;
      }
      case 30: { // sprite motion + per-map NPC persistence, immediate
        const [spriteIndex, motion] = operands;
        if (!Number.isInteger(motion)) {
          this.halt({ message: `Game: opcode 30 non-integer motion at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`, ...diag });
        }
        // Approved ROP1-B150 (S01-V01): the APK writes _cAniObj[idx*0x2c+0x24] and the NPC bank for any index (AniObject_SetMotion 0x39a58, setSwitchNpc 0x3baf8, no bounds check) although loadEvtObj 0x3a470 initialises only the _iIDMap[0x18] placed sprites (0x3a6a8); the port skips the out-of-range motion and bank write (maps 35..42 name sprites 0..2 with fewer placed).
        const placedSprites = this.mapsById.get(this.mapId)?.sprites?.length ?? 0;
        // Approved ROP1-B361 (S03-01): the APK keeps the per-resource frame counter across a motion change (AniObject_SetMotion 0x39a58 writes only placement motion+0x24; drawAniObj 0x3a21c + SS_DrawSpriteColl 0x5cf40 keep rec+0xc), while the port restarts that counter at 0 when opcode 30 changes a placed sprite's motion.
        let spritePhaseReset = false;
        let spriteResourceId;
        if (this.gamePack.id !== 1 || spriteIndex < placedSprites) {
          if (this.gamePack.id === 1 && spriteIndex < placedSprites && spriteIndex >= 0) {
            const currentMotion = this.game.spriteMotions[spriteIndex] ?? 0;
            spritePhaseReset = currentMotion !== motion;
            spriteResourceId = this.mapsById.get(this.mapId)?.sprites?.[spriteIndex]?.resourceId;
          }
          this.game.spriteMotions[spriteIndex] = motion;
          // setSwitchNpc path: the persistent bank keeps the 2-bit store
          // (motion 2 remains 2, never booleanized).
          writeNpcSwitch(this.game, this.mapId, spriteIndex, motion);
        }
        this.effects.push(this.gamePack.id === 1
          ? { type: 'spriteMotion', mapId: this.mapId, spriteIndex, motion, phaseReset: spritePhaseReset, ...(spriteResourceId !== undefined ? { resourceId: spriteResourceId } : {}) }
          : { type: 'spriteMotion', mapId: this.mapId, spriteIndex, motion });
        entry.pc += 1;
        return 1;
      }
      // Approved ROP1-B115 (S03-01, round 10): the APK's five map-4 opcode-31 moves write unused door 6 (EventMgr_setObjScript 0x3855c -> Objects_moveXY 0x5a760); the port applies those five moves to animated object 6.
      case 31: { // shared-object world coordinates; kinds outside 1..6 ignored
        const [rawKind, index, x0, x1, y0, y1] = operands;
        const x = toSigned16(x0, x1);
        const y = toSigned16(y0, y1);
        const isMap4Sprite6Move = this.gamePack?.id === 1
          && this.mapId === 4
          && rawKind === 4
          && index === 6
          && ((entry.id === 23 && ins.offset === 21 && x === 117 && y === 142)
            || (entry.id === 24 && ins.offset === 17 && x === 117 && y === 142)
            || (entry.id === 31 && ((ins.offset === 0 && x === 117 && y === 149)
              || (ins.offset === 40 && x === 117 && y === 142)
              || (ins.offset === 74 && x === 117 && y === 149))));
        const kind = isMap4Sprite6Move ? 5 : rawKind;
        if (kind >= 1 && kind <= 6) {
          this.game.objPos[`${kind}:${index}`] = { x, y };
          this.effects.push({ type: 'objectMove', mapId: this.mapId, kind, index, x, y });
        } else {
          this.effects.push({ type: 'objectMove', mapId: this.mapId, kind, index, ignored: true });
        }
        entry.pc += 1;
        return 1;
      }
      case 32: { // door state + collision refresh, immediate
        const packed = operands[0];
        const index = packed % 100;
        const state = packed <= 99 ? 1 : 0;
        // Approved ROP1-B150 (S01-V01): the APK stores _cEvtObj[idx*0x28+0x10] for any index (EvtObject_SetDoorState 0x3a1f4, no bounds check) although loadEvtObj 0x3a470 initialises only the _iIDMap[0x17] authored doors (0x3a4a4); the port skips the out-of-range state store, inert slot and doorUnconfigured effect (map 22 door 1, map 102 door 5), keeping the cursor refresh, pc advance and timing.
        const doorCount = this.mapsById.get(this.mapId)?.doors?.length ?? 0;
        if (this.gamePack.id !== 1 || index < doorCount) {
          const door = this.doorSlot(index, diag);
          door.state = state;
        }
        // EvtObject_SetDoorState tail-calls CheckObject, without a new
        // CheckMapEdge or a cursor move.
        this.refreshNativeCursorContact(this.game.cursor, false);
        this.effects.push({ type: 'door', mapId: this.mapId, index, state });
        entry.pc += 1;
        return 1;
      }
      // Approved ROP1-B141 (S01-01): the APK's eight map-4 / map-14 opcode-33 kind-4 hides write unused _cEvtObj door slots (EventMgr_setObjScript 0x384d4 -> Objects_setShow 0x5a664); the port applies those eight hides to animated sprites (kind 5).
      // Approved ROP1-B247 (S03-01): the APK's map-7 function-22 offset-39 opcode-33 kind-4 show rewrites door 0's _cEvtObj byte (EventMgr_setObjScript 0x384d4 -> Objects_setShow 0x5a664); the port applies that one show to animated sprite 0 (kind 5).
      case 33: { // shared-object show flag iff visible == 1; bad kinds ignored
        const [rawKind, index, visible] = operands;
        const isPack1SpriteHide = this.gamePack?.id === 1
          && rawKind === 4
          && visible === 0
          && ((this.mapId === 4
            && ((entry.id === 0 && ins.offset === 0 && index === 5)
              || ((entry.id === 3 || entry.id === 4)
                && ((ins.offset === 0 && index === 4) || (ins.offset === 4 && index === 1)))
              || (entry.id === 17 && ins.offset === 18 && index === 4)))
            || (this.mapId === 14
              && index === 0
              && ((entry.id === 0 && ins.offset === 0) || (entry.id === 11 && ins.offset === 22))));
        const isPack1SpriteShow247 = this.gamePack?.id === 1
          && rawKind === 4
          && visible === 1
          && index === 0
          && this.mapId === 7
          && entry.id === 22
          && ins.offset === 39;
        const kind = (isPack1SpriteHide || isPack1SpriteShow247) ? 5 : rawKind;
        if (kind >= 1 && kind <= 6) {
          // Approved ROP1-B150 (S01-V01): the APK stores _cEvtZone[idx*0x28+0x10] for any index (Objects_setShow 0x5a604, no bounds check) although loadEvtObj 0x3a470 zeroes the zone count _iIDMap[0x19] (0x3a778) and only cond-3 EvtObject_makeZoneObj 0x3a3dc appends zones; the port skips the out-of-range kind-6 show flag (map 113 zones 5..7), keeping every in-range write and other kind.
          if (this.gamePack.id !== 1 || kind !== 6 || index < this.game.zones.length) {
            this.game.objShow[`${kind}:${index}`] = visible === 1;
          }
          this.effects.push({ type: 'objectShow', mapId: this.mapId, kind, index, visible: visible === 1 });
        } else {
          this.effects.push({ type: 'objectShow', mapId: this.mapId, kind, index, ignored: true });
        }
        entry.pc += 1;
        return 1;
      }
      case 34: { // textbox mode 2
        const [textId] = operands;
        const rawText = this.mapString(textId, diag);
        entry.pc += 1;
        if (this.skipping) {
          // MovieSkip 0x37be8: text boxes discarded, script continues.
          this.dialogue = null;
          this.effects.push({ type: 'textbox', mapId: this.mapId, profileId: null, textId, mode: 2, via: 'skip' });
          return 1;
        }
        this.dialogue = { rawText, profileId: null, mode: 2, side: 'none', textId, face: null };
        this.effects.push({ type: 'textbox', mapId: this.mapId, profileId: null, textId, mode: 2 });
        this.wait = 'dialogue';
        return 0;
      }
      case 35: // portrait dialogue (mode 0 + face), waits for advance
      case 36: // closeup (u/RPU) dialogue (mode 0), waits for advance
      case 37: // textbox mode 0 with speaker, waits for advance
      case 38: // textbox mode 3 (borderless, right aligned), waits
      case 39: { // fullscreen textbox mode 1, waits for advance
        entry.pc += 1;
        if (this.skipping) {
          this.dialogue = null;
          this.effects.push({ type: 'textbox', mapId: this.mapId, opcode: ins.opcode, via: 'skip' });
          return 1;
        }
        this.startText(ins.opcode, operands, diag);
        this.wait = 'dialogue';
        return 0;
      }
      case 40: { // zero-byte text helper (absent corpus); one-tick completion
        this.effects.push({ type: 'inert', mapId: this.mapId, opcode: 40 });
        entry.pc += 1;
        if (this.skipping) return 1;
        this.wait = 'yield';
        return 0;
      }
      case 41: { // map blind (Map_setBlind 0x4e748: camera state 7/8,
        // mode = packed>99, type = packed%100, counter = type)
        // Approved ROP1-B138 (S04-02): the APK's EventMgr_setScreenEffect 0x3827c..0x38288 returns on _bSkipEvent != 0 before Map_setBlind, leaving camera+0x4c stuck after an out; the port applies Map_setBlind's mode-0 skip arm (0x4e7cc) to clear covered on skipped in-effects while keeping out-effects skipped.
        // Approved ROP1-B346 (S04-V01): the APK's EventMgr_setScreenEffect gate makes Map_setBlind's OUT skip arm (0x4e784) dead code so a skipped OUT leaves covered = false and the next skip-stopper exposes the room; the port applies the intended OUT arm (covered = true) while IN keeps cleared covered.
        if (this.gamePack.id === 1 && this.skipping) { this.game.covered = operands[0] > 99; entry.pc += 1; return 1; }
        const packed = operands[0];
        const mode = packed > 99 ? 1 : 0;
        const type = packed % 100;
        this.game.blind = { mode, type };
        this.effects.push({ type: 'blind', mapId: this.mapId, mode, blindType: type });
        entry.pc += 1;
        // Native Map_setBlind 0x4e748: mode 0 (0x4e7cc) clears camera+0x4c
        // unconditionally; mode != 0 (0x4e784) sets it only under skip.
        if (mode === 0) this.game.covered = false;
        else if (this.skipping) this.game.covered = true;
        if (this.skipping) return 1; // setScreenEffect gate: no mutation
        const total = Math.max(1, type);
        const step = type > 20 ? 1 : Math.floor(20 / total);
        const showX = this.viewport?.origin?.x ?? VIEWPORT.x;
        const showY = this.viewport?.origin?.y ?? VIEWPORT.y;
        const showW = this.viewport?.displayed?.w ?? VIEWPORT.w;
        const showH = this.viewport?.displayed?.h ?? VIEWPORT.h;
        this.mapFx = {
          kind: 'blind', type, mode, speed: 0, step, counter: total, total, showX, showY, showW, showH,
          ...(this.gamePack.id === 1 && mode !== 0 ? { drawCount: 0 } : {}),
        };
        if (this.gamePack.id === 1) this.cursorCameraTarget = null;
        this.wait = 'mapEffect';
        return 0;
      }
      case 42: // native no-setter cases (absent corpus); map-effect wait
      case 43: {
        this.effects.push({ type: 'inert', mapId: this.mapId, opcode: ins.opcode });
        entry.pc += 1;
        if (this.skipping) return 1;
        this.wait = 'effect';
        return 0;
      }
      case 44: { // colored alpha transition (EventMgr_setScreenEffect
        // 0x38264 over the shared _screenAlpha slot; wrapper 0x38a54 clears
        // skip first). direction!=0 fades to the scene (dx +5, floor 0);
        // direction==0 fades to the color (dx -5, floor = tail); RGB stored.
        // Nudge only when at saturated endpoints:
        // direction!=0: if (_screenAlpha == 0) _screenAlpha = 1 (0x383b0)
        // direction==0: if (_screenAlpha == 255) _screenAlpha = 254 (0x38468)
        const [direction, r, g, b, tail = 0] = operands;
        this.skipping = false;
        this.screenColor = { r, g, b };
        const toScene = direction !== 0;
        // Pack 1 direction 0 starts the fade at 254 when the disabled -1
        // sentinel is on entry, exactly like 255 (Approved ROP1-B251); the
        // sentinel is still kept for direction 1 and everywhere else.
        const floor = toScene ? 0 : (Number.isInteger(tail) ? tail : 0);
        let currentAlpha = typeof this.alpha === 'number'
          && (this.alpha >= 0 || (this.gamePack.id === 1 && this.alpha === -1)) ? this.alpha : 255;
        if (toScene) {
          if (currentAlpha === 0) currentAlpha = 1;
        } else {
          // Approved ROP1-B251 (S09-01): EventMgr_setScreenEffect's direction-0
          // arm (0x38454..0x3846c) normalises only _screenAlpha==255 to 254 and
          // leaves the disabled -1 sentinel, so the APK snaps -1 straight to
          // the floor in one EventMgr_tickAlpha 0x352dc tick. The port starts
          // that fade at 254, exactly like the 255 case.
          // S04-01: B251's -1 -> 254 start applies only when floor < 255; at floor 255 the APK keeps -1 (no fill, EventMgr_drawAlpha 0x35860 bhi) and tickNativeAlpha settles to 255.
          if (currentAlpha === -1 && this.gamePack.id === 1 && floor < 255) currentAlpha = 254;
          // Approved ROP1-B359 (S04-V01): the APK nudges 255 to 254 even at floor 255 causing a one-frame 1/255 tint blip; the port keeps 255 at floor 255 (no fill), still settling to 255 in one tick.
          if (currentAlpha === 255 && (this.gamePack.id !== 1 || floor < 255)) currentAlpha = 254;
        }
        // Approved ROP1-B324 (S04-V03): EventMgr_setScreenEffect 0x38454 stores op4 as the floor with dx -5 even when _screenAlpha is already below it, so EventMgr_tickAlpha 0x3532c snaps alpha up to op4 in one tick (map 50 F8: 0 -> 190). The port steps toward op4 at the normal 5-per-tick step instead. Direction 1 and every other opcode-44 case keep the native snap/clamp. Pack 1 only; packs 2-6 keep the native snap.
        // S04-01: exclude the kept -1 sentinel from stepToward so floor-255 settles via tickNativeAlpha(-1, -5, 255) to 255 in one tick instead of stepping up from 4.
        const stepToward = this.gamePack.id === 1 && !toScene && currentAlpha >= 0 && currentAlpha < floor;
        this.game.screenAlpha = {
          direction, r, g, b, tail,
          alpha: currentAlpha,
          dx: stepToward ? 5 : (toScene ? 5 : -5),
          floor,
          ...(stepToward ? { stepToward: true } : {}),
          phase: 'fading',
        };
        this.alpha = currentAlpha;
        this.effects.push({ type: 'screenAlpha', mapId: this.mapId, direction, r, g, b, tail, alpha: currentAlpha, floor });
        entry.pc += 1;
        this.wait = 'fade44';
        return 0;
      }
      case 45: { // map cover in/out (Map_SetEffCoverIn 0x4e834 /
        // CoverOut 0x4e8d4: camera state 6/5, type = packed%100, speed byte
        // 1..4 = wipe direction: 1 top, 2 bottom, 3 left, 4 right.
        // Counter is type (+0x47), step is span/type (+0x46))
        // Approved ROP1-B138 (S04-02): the APK's EventMgr_setScreenEffect 0x3827c..0x38288 returns on _bSkipEvent != 0 before Map_SetEffCoverIn/Out, leaving camera+0x4c stuck after an out; the port applies Map_SetEffCoverIn's skip arm (0x4e85c) to clear covered on skipped in-effects while keeping out-effects skipped.
        // Approved ROP1-B346 (S04-V01): the APK's EventMgr_setScreenEffect gate makes Map_SetEffCoverOut's skip arm (0x4e90c) dead code so a skipped cover-out leaves covered = false and the next skip-stopper exposes the room; the port applies the intended OUT arm (covered = true) while IN keeps cleared covered.
        if (this.gamePack.id === 1 && this.skipping) { this.game.covered = operands[0] > 99; entry.pc += 1; return 1; }
        const [packed, speedByte] = operands;
        const inward = packed <= 99;
        const type = packed % 100;
        const speed = (speedByte + 1) & 255;
        this.game.cover = { inward, type, speed };
        this.effects.push({ type: 'cover', mapId: this.mapId, inward, coverType: type, speed });
        entry.pc += 1;
        // Native Map_SetEffCoverIn 0x4e85c clears camera+0x4c
        // unconditionally; Map_SetEffCoverOut 0x4e90c sets it only under skip.
        if (inward) this.game.covered = false;
        else if (this.skipping) this.game.covered = true;
        if (this.skipping) return 1; // setScreenEffect gate: no mutation
        const showX = this.viewport?.origin?.x ?? VIEWPORT.x;
        const showY = this.viewport?.origin?.y ?? VIEWPORT.y;
        const showW = this.viewport?.displayed?.w ?? VIEWPORT.w;
        const showH = this.viewport?.displayed?.h ?? VIEWPORT.h;
        const span = (speed === 1 || speed === 2) ? showH : showW;
        const total = Math.max(1, type);
        // Approved ROP1-B156 (S04-V02): the APK stores step = floor(span/type)
        // in camera+0x46 (Map_SetEffCoverIn 0x4e8a4..0x4e8c0 / CoverOut
        // 0x4e950..0x4e968) and its last effect frame leaves a span%type sliver.
        // The port keeps that native step in the state; the pack-1 painter
        // spreads the body over the same span (renderer.js paintMapEffect).
        const step = type > 0 ? Math.floor(span / type) : span;
        this.mapFx = {
          kind: inward ? 'coverIn' : 'coverOut', type, mode: inward ? 0 : 1, speed, step, counter: total, total, showX, showY, showW, showH,
          ...(this.gamePack.id === 1 && !inward ? { drawCount: 0 } : {}),
        };
        if (this.gamePack.id === 1) this.cursorCameraTarget = null;
        this.wait = 'mapEffect';
        return 0;
      }
      case 46: { // fade flag, immediate (EventMgr_onFunctions 0x38a18 / 0x38c08)
        const value = operands[0];
        if (value === 1) {
          this.screenColor = { r: 0, g: 0, b: 0 };
          this.black = true;
          this.alpha = 0;
        } else {
          this.black = false;
          this.alpha = -1;
        }
        this.effects.push({ type: 'fade', mapId: this.mapId, value, black: this.black, alpha: this.alpha });
        entry.pc += 1;
        return 1;
      }
      case 47: { // blocking accelerated fade over the shared _screenAlpha
        // slot (EventMgr_setScreenFade 0x355bc; wrapper clears skip first;
        // stored alpha is inverse to visible opacity). Even kinds (0/2) run
        // to the scene (start 1, +step), odd kinds (1/3) to the color
        // (start 254, -step); step trunc(255/(duration*4)) with sign.
        const [kind, durationRaw] = operands;
        const duration = toSigned8(durationRaw);
        if (duration === 0) {
          this.halt({ message: `Game: unsupported 47 duration 0 at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`, ...diag });
        }
        this.skipping = false;
        const isWhite = kind > 1;
        const odd = (kind & 1) === 1;
        this.screenColor = isWhite ? { r: 255, g: 255, b: 255 } : { r: 0, g: 0, b: 0 };
        let step = Math.trunc(255 / (duration * 4));
        if (odd) step = -step;
        // Approved ROP1-B323 (S04-V02): EventMgr_setScreenFade 0x355bc resets _screenAlpha to 254/1 even over an opaque overlay (solid black on maps 15/100, dark red on map 103, the 39% tint on map 108 F2); the port starts a fade-Out at the overlay's current darkness instead, so it never brightens. Fade-In keeps the native start (1 when solid) so EventMgr_drawMap 0x37884 still paints the map. Colour, step and end states are native; with no overlay up (alpha -1/255) the native start is unchanged. Pack 1 only; packs 2-6 keep the native reset.
        const overlayVisible = this.gamePack.id === 1 && Number.isInteger(this.alpha) && this.alpha >= 0 && this.alpha <= 254;
        this.fade = {
          kind,
          color: isWhite ? 'white' : 'black',
          duration,
          alpha: overlayVisible ? (odd ? this.alpha : Math.max(1, this.alpha)) : (odd ? 254 : 1),
          step,
          odd,
          phase: step === 0 ? 'settle' : 'fading',
        };
        this.alpha = this.fade.alpha;
        this.effects.push({ type: 'fadeStart', mapId: this.mapId, kind, duration, alpha: this.fade.alpha, step });
        this.wait = 'fade';
        entry.pc += 1;
        return 0;
      }
      case 48: { // map flash (Map_SetEffFlash 0x4e97c: camera state 3,
        // mode = floor(packed/100) kept, count = packed%100; the quotient
        // rides the transient mapFx + flash effect, never dropped)
        if (this.gamePack.id === 1 && this.skipping) { entry.pc += 1; return 1; }
        const packed = operands[0];
        const mode = Math.floor(packed / 100);
        const count = packed % 100;
        this.game.flash = { param: count };
        this.effects.push({ type: 'flash', mapId: this.mapId, param: count, mode, count });
        entry.pc += 1;
        if (this.skipping) return 1; // setScreenEffect gate: no mutation
        const total = Math.max(1, count);
        const showX = this.viewport?.origin?.x ?? VIEWPORT.x;
        const showY = this.viewport?.origin?.y ?? VIEWPORT.y;
        const showW = this.viewport?.displayed?.w ?? VIEWPORT.w;
        const showH = this.viewport?.displayed?.h ?? VIEWPORT.h;
        this.mapFx = { kind: 'flash', type: count, mode, speed: 0, counter: total, total, showX, showY, showW, showH };
        if (this.gamePack.id === 1) this.cursorCameraTarget = null;
        this.wait = 'mapEffect';
        return 0;
      }
      case 49: { // screen shake; N+1 shake calls then a resume tick
        const count = operands[0];
        entry.pc += 1;
        if (this.skipping) return 1; // setScreenEffect gate: no mutation
        this.game.shake = { count, callsLeft: count + 1, settle: false, seed: ((count * 2654435761 + 1) >>> 0), dx: 0, dy: 0 };
        if (this.gamePack.id === 1) this.cursorCameraTarget = null;
        this.effects.push({ type: 'shakeStart', mapId: this.mapId, count });
        this.wait = 'shake';
        return 0;
      }
      case 50: // three-way select; blocking choice
      case 51: { // two-way select; blocking choice
        const [bodyTextId, ...rest] = operands;
        const optionCount = ins.opcode === 50 ? 3 : 2;
        const labels = rest.slice(0, optionCount);
        const quests = rest.slice(optionCount, optionCount * 2);
        const rawBody = this.mapString(bodyTextId, diag);
        const options = labels.map((labelTextId, i) => ({
          labelTextId,
          labelText: this.servedChoiceLabel(labelTextId, diag),
          questId: quests[i],
        }));
        this.dialogue = { rawText: rawBody, profileId: null, mode: 0, side: 'none', textId: bodyTextId, face: null };
        this.selectGen += 1;
        const selectId = `select:${this.mapId}:${entry.id}:${ins.offset}:${this.selectGen}`;
        this.select = { bodyTextId, options, selected: 0, id: selectId, gen: this.selectGen, opcode: ins.opcode, confirmed: false, confirmedIndex: null, questId: null };
        // EvetMgr_stopSkip 0x35570 right after EventMgr_setSelect
        // (0x38a08..0x38a10): choices stay interactive.
        this.skipping = false;
        this.effects.push({ type: 'select', mapId: this.mapId, bodyTextId, options: options.map((o) => ({ ...o })), selectId, gen: this.selectGen, opcode: ins.opcode });
        entry.pc += 1;
        this.wait = 'select';
        return 0;
      }
      case 52: { // effect sound, immediate
        // Approved ROP1-B244 (S16-01): EventMgr_setParam1 0x38824 -> 0x38880
        // calls SM_PlayEff 0x5c6c0 without the _bSkipEvent test that
        // Map_SetEffShake 0x4f574 and setScreenEffect 0x3827c apply; the APK
        // starts every effect of a skipped script at once, so the port drops
        // the effect sound while skipping (the rest of the opcode is only it).
        if (this.gamePack.id === 1 && this.skipping) { entry.pc += 1; return 1; }
        this.effects.push({ type: 'sound', mapId: this.mapId, soundId: operands[0] });
        entry.pc += 1;
        return 1;
      }
      case 53: { // char row; newly setting 1 opens a profile popup
        const [rowRaw, valueRaw] = operands;
        const row = toSigned8(rowRaw);
        const value = toSigned8(valueRaw);
        if (row < 0) {
          this.halt({ message: `Game: 53 negative character row ${row} at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`, ...diag });
        }
        const oldValue = getSwitchChar(this.game, row);
        if (oldValue === value) {
          this.effects.push({ type: 'charReg', mapId: this.mapId, row, value, updated: false, oldValue });
          entry.pc += 1;
          if (this.skipping) return 1;
          this.wait = 'yield';
          return 0;
        }
        // setSwitchChar path (0x3c260): clear other positive rows with
        // the same profile first (initSwitchCharOff via the character
        // catalog), then write this row.
        this.clearSameProfileRows(row);
        setSwitchChar(this.game, row, value & 3);
        this.effects.push({ type: 'charReg', mapId: this.mapId, row, value, updated: true, oldValue });
        entry.pc += 1;
        if (value === 1) {
          // EvetMgr_stopSkip 0x35570: acquisitions stay interactive.
          this.skipping = false;
          const title = this.characterPopupTitle(row);
          this.popup = { type: 1, characterRow: row, arg: -1, title, text: null };
          this.effects.push({ type: 'sound', mapId: this.mapId, a: 0, b: 0 });
          this.effects.push({ type: 'popup', mapId: this.mapId, popupType: 1, characterRow: row });
          this.wait = 'popup';
          return 0;
        }
        if (this.skipping) return 1;
        this.wait = 'yield';
        return 0;
      }
      case 54: { // ending unlock into the persistent profile bank, immediate
        const endingId = operands[0];
        if (!Number.isInteger(endingId) || endingId < 0 || endingId > ENDING_MAX_ID) {
          this.halt({ message: `Game: 54 ending id ${endingId} outside bank 0..${ENDING_MAX_ID} at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`, ...diag });
        }
        const isNew = setSwitchEndOn(this.profile, endingId);
        this.effects.push({ type: 'ending', mapId: this.mapId, endingId, unlocked: true, isNew });
        if (isNew) {
          // Native unlock calls OptionMenu_SaveFile immediately: the host
          // must persist the exported profile independently of run saves.
          this.effects.push({ type: 'profileSave', mapId: this.mapId, endings: [...this.profile.endings] });
        }
        entry.pc += 1;
        return 1;
      }
      case 55: { // event bit = (value == 1), immediate
        const [eventId, valueRaw] = operands;
        const value = toSigned8(valueRaw);
        setSwitchEvent(this.game, eventId, value);
        this.effects.push({ type: 'eventBit', mapId: this.mapId, eventId, value, set: value === 1 });
        entry.pc += 1;
        return 1;
      }
      case 56: { // 2-bit keyword iff old <= 1, always skip-gated
        const [idRaw, valueRaw] = operands;
        const id = toSigned8(idRaw);
        const value = toSigned8(valueRaw);
        if (id < 0) {
          this.halt({ message: `Game: 56 negative keyword id ${id} at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`, ...diag });
        }
        const oldValue = getSwitchKeyword(this.game, id);
        // S12-01: a B275-suppressed registration takes the same no-write yield arm as old > 1 (EventMgr_setSwitch 0x381b0 bgt path, frame end at 0x39068).
        const b275Suppressed = this.gamePack?.id === 1 && this.game.clearCount < 1 && ins.b275SuppressWrite === true;
        if (oldValue > 1) {
          this.effects.push({ type: 'keyword', mapId: this.mapId, id, value, updated: false, oldValue });
          entry.pc += 1;
          if (this.skipping) return 1;
          this.wait = 'yield';
          return 0;
        }
        if (b275Suppressed) {
          this.effects.push({ type: 'keyword', mapId: this.mapId, id, value, updated: false, oldValue });
          entry.pc += 1;
          if (this.skipping) return 1;
          this.wait = 'yield';
          return 0;
        }
        setSwitchKeyword(this.game, id, value);
        this.effects.push({ type: 'keyword', mapId: this.mapId, id, value, updated: true, oldValue });
        entry.pc += 1;
        if (value === 2) {
          // EvetMgr_stopSkip 0x35570: acquisitions stay interactive.
          this.skipping = false;
          this.popup = { type: 2, keywordId: id, arg: -1, title: null, text: null };
          this.effects.push({ type: 'sound', mapId: this.mapId, a: 0, b: 0 });
          this.effects.push({ type: 'popup', mapId: this.mapId, popupType: 2, keywordId: id });
          this.wait = 'popup';
          return 0;
        }
        if (this.skipping) return 1;
        this.wait = 'yield';
        return 0;
      }
      // Approved ROP1-B40 (S12-R7-03): the APK map27 chunk10 wrote unmapped bit27; the port maps it to bit 25 so the shower room connector draws.
      case 57: { // minimap bit floor*10 + room, value = packed <= 99
        const [floor, packedRoom] = operands;
        let room = packedRoom % 100;
        if (this.gamePack?.id === 1 && this.mapId === 27 && floor === 2 && room === 7) {
          room = 5;
        }
        const bit = floor * 10 + room;
        const on = packedRoom <= 99;
        setSwitchMiniMap(this.game, bit, on);
        this.effects.push({ type: 'minimap', mapId: this.mapId, floor, room, bit, on });
        entry.pc += 1;
        return 1;
      }
      case 58: { // quest state, immediate
        const [questId, valueRaw] = operands;
        const value = toSigned8(valueRaw);
        setSwitchQuest(this.game, questId, value & 3);
        this.effects.push({ type: 'quest', mapId: this.mapId, questId, value });
        entry.pc += 1;
        return 1;
      }
      case 59: { // under-state bit = (value == 1), immediate
        const [underId, valueRaw] = operands;
        const value = toSigned8(valueRaw);
        setSwitchUnder(this.game, underId, value);
        this.effects.push({ type: 'under', mapId: this.mapId, underId, value, set: value === 1 });
        entry.pc += 1;
        return 1;
      }
      default:
        // Native EventMgr_onFunctions out-of-range arm (0x388c0 -> 0x389b8):
        // zero-operand no-op that returns !!_bSkipEvent.
        entry.pc += 1;
        if (this.skipping) return 1;
        this.wait = 'yield';
        return 0;
    }
  }

  /**
   * Native initSwitchCharOff: clear other positive rows sharing this
   * row's profile before writing it. Without character catalog data the
   * grouping is unknown and nothing is cleared (documented degraded
   * mode); unknown rows (RangeError from the catalog) are skipped.
   */
  clearSameProfileRows(row) {
    const data = this.characterData;
    if (data === null) return;
    let profile;
    try {
      profile = data.profileOfRow(row);
    } catch (error) {
      if (error instanceof RangeError) return;
      throw error;
    }
    if (profile === null || profile === undefined) return;
    for (let other = 0; other < 28; other++) {
      if (other === row || getSwitchChar(this.game, other) <= 0) continue;
      let otherProfile;
      try {
        otherProfile = data.profileOfRow(other);
      } catch (error) {
        if (error instanceof RangeError) continue;
        throw error;
      }
      if (otherProfile === profile) {
        setSwitchChar(this.game, other, 0);
        this.effects.push({ type: 'charReg', mapId: this.mapId, row: other, value: 0, updated: true, clearedByProfile: row });
      }
    }
  }

  /**
   * Acquisition popup identity: CharListInfo_getProfile(row) then the
   * RDI4 profile name. Unresolvable rows stay null, never invented.
   */
  characterPopupTitle(row) {
    const data = this.characterData;
    if (data === null) return null;
    try {
      const profile = data.profileOfRow(row);
      if (profile === null || profile === undefined) return null;
      return data.profileName(profile) ?? null;
    } catch (error) {
      if (error instanceof RangeError) return null;
      throw error;
    }
  }

  /**
   * Resolve a shared-namespace object to its world coordinates
   * (Map_setFocusObject 0x4f3cc / Map_setObjectPos 0x4f348).
   * Kinds 1..6:
   *   1: Top objects (_cTObj)
   *   2: Bottom objects (_cBObj)
   *   3: Default objects (_cDObj) / doors
   *   4: Event objects / placed sprites (_cEvtObj)
   *   5: Animated sprites (_cAniObj)
   *   6: Event zones (_cEvtZone)
   * Kinds outside 1..6 resolve to (0, 0).
   * Opcode 31 overrides (this.game.objPos) take precedence.
   */
  resolveSharedObject(kind, index) {
    if (kind < 1 || kind > 6) {
      return { x: 0, y: 0 };
    }
    const override = this.game.objPos?.[`${kind}:${index}`];
    if (override !== undefined) {
      return { x: override.x, y: override.y };
    }
    const map = this.mapsById.get(this.mapId);
    let obj = null;
    switch (kind) {
      case 1:
        obj = map?.objects?.top?.[index];
        break;
      case 2:
        obj = map?.objects?.bottom?.[index];
        break;
      case 3:
        obj = map?.objects?.default?.[index];
        break;
      case 4:
        obj = this.game.doors?.[index] ?? map?.doors?.[index];
        break;
      case 5:
        obj = map?.sprites?.[index];
        break;
      case 6:
        obj = this.game.zones?.[index] ?? map?.zones?.[index];
        break;
      default:
        break;
    }
    if (obj && Number.isFinite(obj.x) && Number.isFinite(obj.y)) {
      return { x: obj.x, y: obj.y };
    }
    return { x: 0, y: 0 };
  }

  /** Focus smooth-move start shared by opcodes 0 (invalid kind) and 3. */
  startFocusMove(target) {
    if (this.gamePack.id === 1) this.cursorCameraTarget = null;
    this.cameraTarget = target;
    this.cameraKind = 'smooth';
    this.cameraEffOn = true;
    this.cameraPhase = null;
    this.effects.push({
      type: 'cameraStart', mapId: this.mapId, kind: 'focus',
      target: { ...target },
    });
  }

  /** Cursor glide setup shared by opcode 7 (and the skip path). */
  clampCursorTarget(x, y) {
    const lo = PLAYER_CURSOR_MIN;
    const hiX = Math.max(lo, this.viewport.dims.w - PLAYER_CURSOR_MAX_MARGIN);
    const hiY = Math.max(lo, this.viewport.dims.h - PLAYER_CURSOR_MAX_MARGIN);
    return {
      tx: Math.max(lo, Math.min(hiX, x)),
      ty: Math.max(lo, Math.min(hiY, y)),
    };
  }

  /** Pack1 option 1: reserve half-LCD scroll on a crossed deadzone.
   * Each axis calls setSmoothCameraPixel separately; the later Y call
   * replaces both target coordinates, rather than adding to an X target.
   * The current camera and effOn are unchanged (0x31324 / 0x31048).
   */
  applyScriptedCursorDelta(view, dx, dy, axes = ['x', 'y']) {
    if (this.gamePack.id !== 1) return applyCursorDelta(this.game.cursor, this.camera, view, dx, dy);
    const cursor = { ...this.game.cursor };
    for (const axis of axes) {
      const [delta, size, deadzone, halfLcd] = axis === 'x'
        ? [dx, 'w', PLAYER_DEADZONE_X, 120] : [dy, 'h', PLAYER_DEADZONE_Y, 200];
      const candidate = cursor[axis] + delta, camera = this.camera[axis], maximum = view.maxscroll[axis];
      const direction = delta >= 0 && candidate - camera > view.displayed[size] - deadzone && camera < maximum ? 1
        : delta < 0 && candidate - camera < deadzone && camera > 0 ? -1 : 0;
      if (direction) this.cursorCameraTarget = {
        ...this.camera, [axis]: Math.max(0, Math.min(maximum, camera + direction * halfLcd)),
      };
      // Approved ROP1-B160 (S05-01): the APK stores cursor.x = cursor.x + delta with no low clamp when camX != 0 (Cursor_moveX 0x3131c); the port clamps that X arm to 4. Y stays unclamped while its camera is not 0.
      const lowClampedCandidate = (camera === 0 || axis === 'x')
        ? Math.max(PLAYER_CURSOR_MIN, candidate) : candidate;
      cursor[axis] = Math.min(view.dims[size] - PLAYER_CURSOR_MAX_MARGIN, lowClampedCandidate);
      // Each original X/Y call checks the intermediate position; touch
      // uses Y then X, whereas scripted movement uses X then Y.
      this.refreshNativeCursorContact(cursor);
    }
    return { cursor, camera: { ...this.camera } };
  }

  /** Cursor_CheckMapEdge -> CheckObject at their actual mutation boundary.
   * The saved event survives stationary renders, animation and OK motion.
   * This transient owner is never serialized in a checkpoint.
   */
  refreshNativeCursorContact(cursor = this.game.cursor, checkEdge = true) {
    if (this.gamePack.id !== 1 || this.viewport === null || this.mapId === null) return null;
    this.nativeCursorInput ??= new NativeCursorInput(this.nativeDirectionKeys);
    const snapshot = this.snapshot();
    snapshot.cursor = { ...snapshot.cursor, ...cursor };
    return checkNativeCursorContact(this.nativeCursorInput, snapshot,
      this.mapsById.get(this.mapId), this.nativeCursorSpriteDefs,
      { checkEdge }); // Authored ROP1 doors are all sentinel resources; map image sizes are not door sizes.
  }

  /** GameFrame_Process calls procCamera; EventMgr does not while waiting
   * on cursor/text/fade. This reservation has effOn=0, so completion must
   * not recenter the cursor. Target arrival clears state on the NEXT tick.
   */
  progressCursorCamera() {
    const target = this.cursorCameraTarget;
    if (target === null) return;
    if (this.skipping) {
      this.camera = { ...target };
      this.cursorCameraTarget = null;
      return;
    }
    const dx = target.x - this.camera.x, dy = target.y - this.camera.y;
    if (dx === 0 && dy === 0) { this.cursorCameraTarget = null; return; }
    const step = d => Math.sign(d) * Math.min(Math.abs(d), CAMERA_SMOOTH_STEP);
    this.camera = { x: this.camera.x + step(dx), y: this.camera.y + step(dy) };
  }

  /** Approved ROP1-B232 (S05-V04): Cursor_moveX 0x31168..0x311a4 /
   * Cursor_moveY arms a pan while a scripted glide crosses the edge, and the
   * APK lets that reservation outlive the glide and the whole event
   * (EventMgr_endEvent 0x3800c never clears _iCameraState). The port drops it
   * when the glide ends with the cursor back inside the dead zone on the
   * armed side, keeping only the follow toward a hotspot the cursor still
   * stands outside of (map 27).
   */
  dropScriptedGestureCameraTarget() {
    if (this.gamePack.id !== 1 || this.cursorCameraTarget === null || this.viewport === null) return;
    const target = this.cursorCameraTarget;
    const { displayed } = this.viewport;
    const screenX = this.game.cursor.x - this.camera.x;
    const screenY = this.game.cursor.y - this.camera.y;
    const armedX = target.x === this.camera.x ? null : target.x > this.camera.x;
    const armedY = target.y === this.camera.y ? null : target.y > this.camera.y;
    const stillOutX = armedX === null
      || (armedX ? screenX > displayed.w - PLAYER_DEADZONE_X : screenX < PLAYER_DEADZONE_X);
    const stillOutY = armedY === null
      || (armedY ? screenY > displayed.h - PLAYER_DEADZONE_Y : screenY < PLAYER_DEADZONE_Y);
    if (!stillOutX || !stillOutY) this.cursorCameraTarget = null;
  }

  /** Immediate scripted placement; pack1 follows its reserved camera policy. */
  moveCursorImmediate(x, y, kind) {
    const { tx, ty } = this.clampCursorTarget(x, y);
    const view = {
      dims: { ...this.viewport.dims },
      displayed: { ...this.viewport.displayed },
      maxscroll: { ...this.viewport.maxscroll },
    };
    const next = this.applyScriptedCursorDelta(
      view,
      tx - this.game.cursor.x, ty - this.game.cursor.y,
    );
    this.game.cursor = next.cursor;
    this.camera = next.camera;
    this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind, x: next.cursor.x, y: next.cursor.y });
  }

  /** Glide start: clamp the target and arm per-tick stepping. */
  startCursorGlide(x, y, kind) {
    const { tx, ty } = this.clampCursorTarget(x, y);
    this.cursorGlide = { tx, ty };
    this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind, x: tx, y: ty });
  }

  /** Camera start shared by opcodes 1/2. */
  startCamera(kind, target, operands) {
    if (this.gamePack.id === 1) this.cursorCameraTarget = null;
    this.cameraTarget = target;
    this.cameraKind = kind;
    this.cameraEffOn = true;
    this.cameraPhase = kind === 'direct' ? 'pending' : 'moving';
    this.effects.push({
      type: 'cameraStart', mapId: this.mapId, kind,
      worldCenter: { x: toSigned16(operands[0], operands[1]), y: toSigned16(operands[2], operands[3]) },
      target: { ...target },
    });
    this.wait = 'camera';
  }

  /** Text opcodes 35..39 shared setup (S: waits for advance). */
  startText(opcode, operands, diag) {
    if (opcode === 35) {
      const [a, bRaw, textId] = operands;
      const motion = toSigned8(bRaw);
      const faceId = a % 10;
      const profileBase = (a % 100) <= 10 ? a % 10 : 10;
      const speaker = (a > 100 ? 100 : 0) + profileBase;
      const side = a > 99 ? 'right' : 'left';
      const rawText = this.mapString(textId, diag);
      this.dialogue = {
        rawText, profileId: speaker, mode: 0, side, textId,
        face: { a, faceId, motion, speaker },
      };
      this.effects.push({ type: 'portrait', mapId: this.mapId, a, faceId, motion, speaker, textId });
      return;
    }
    if (opcode === 36) {
      const [closeupId, textId] = operands;
      const rawText = this.mapString(textId, diag);
      this.dialogue = {
        rawText, profileId: null, mode: 0, side: 'none', textId, face: null,
        closeup: { id: closeupId, resource: `u/RPU${closeupId}` },
      };
      this.effects.push({ type: 'closeup', mapId: this.mapId, closeupId, textId, resource: `u/RPU${closeupId}` });
      return;
    }
    if (opcode === 37) {
      const [profileId, textId] = operands;
      const rawText = this.mapString(textId, diag);
      const side = profileId === 255 ? 'none' : (profileId <= 99 ? 'left' : 'right');
      this.dialogue = { rawText, profileId, mode: 0, side, textId, face: null };
      this.effects.push({ type: 'textbox', mapId: this.mapId, profileId, textId, mode: 0 });
      return;
    }
    if (opcode === 38) {
      const [textId] = operands;
      const rawText = this.mapString(textId, diag);
      this.dialogue = { rawText, profileId: null, mode: 3, side: 'none', textId, face: null };
      this.effects.push({ type: 'textbox', mapId: this.mapId, profileId: null, textId, mode: 3 });
      return;
    }
    if (opcode === 39) {
      const [textId] = operands;
      const rawText = this.mapString(textId, diag);
      this.dialogue = { rawText, profileId: null, mode: 1, side: 'none', textId, face: null };
      this.effects.push({ type: 'textbox', mapId: this.mapId, profileId: null, textId, mode: 1, fullscreen: true });
      return;
    }
    this.halt({ message: `Game: unsupported text opcode ${opcode}`, ...diag });
  }

  /** Native 15/21 tail-call rule: continue iff mode == 1, else block. */
  blockOnSpriteMode(mode) {
    if (mode === 1) return 1;
    this.wait = 'animation';
    return 0;
  }

  spriteFrameCount(spriteId, seq, diag) {
    const sequences = this.spriteFrames.get(`s/RCES${spriteId}`);
    if (sequences === undefined) {
      this.halt({ message: `Game: unknown effect sprite s/RCES${spriteId} at map ${this.mapId} chunk ${diag.chunkId} offset ${diag.offset}`, ...diag });
    }
    const frameCount = sequences[seq];
    if (!Number.isInteger(frameCount)) {
      this.halt({ message: `Game: effect sprite s/RCES${spriteId} has no sequence ${seq} at map ${this.mapId} chunk ${diag.chunkId} offset ${diag.offset}`, ...diag });
    }
    return frameCount;
  }

  mapString(textId, diag) {
    // Approved ROP1-B272 (S02-06): synthetic wrong-item text (APK string table has no such entry, port supplies the standard line).
    if (this.gamePack?.id === 1 && textId === SYNTHETIC_WRONG_ITEM_TEXT_ID && SYNTHETIC_WRONG_ITEM_MAPS.has(this.mapId)) {
      return SYNTHETIC_WRONG_ITEM_TEXT;
    }
    const map = this.mapsById.get(this.mapId);
    const entry = map?.strings?.entries?.find((item) => item.id === textId);
    if (entry === undefined) {
      this.halt({ message: `Game: unknown string ${textId} at map ${this.mapId} chunk ${diag.chunkId} offset ${diag.offset}`, ...diag });
    }
    return entry.text;
  }

  // Approved ROP1-B319 (S20-05): opcode 50/51 option labels are drawn by
  // EventMgr_drawSelectBar 0x3594c via EventMgr_getString 0x35280 at
  // EventMgr_getSelectBarLine 0x3564c (width B-14), never through the
  // dialogue layout that serves APPROVED_OPENING_TEXT corrections; Pack 1
  // serves the approved label corrections below, packs 2-6 keep shipped text.
  // Approved ROP1-B333 (S10-01): the APK draws the shipped strings verbatim (EventMgr_getString 0x35280 adds the base to the offset with no transform); pack 1 serves the standard spellings for the five declared labels instead.
  servedChoiceLabel(textId, diag) {
    const rawText = this.mapString(textId, diag);
    if (this.gamePack?.id !== 1) return rawText;
    const declared = APPROVED_CHOICE_LABEL_CORRECTIONS.find(
      (c) => c.mapId === this.mapId && c.textId === textId && rawText === c.shipped,
    );
    return declared ? declared.served : rawText;
  }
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
