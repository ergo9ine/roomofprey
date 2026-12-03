// RoP6 theater-mode offline server (P6-TM, round 10 phase 2).
//
// The bridge's OfflineTheaterService composer (0x227f90-0x2286c8, 47 sites)
// as a pure module. P6-EA dispatches /theater* URLs into
// roP6TheaterRequest (see the HANDOFF hunk in TM-theater-build.md S7);
// until then the theater UI calls it directly. Request params arrive as a
// plain object of decoded strings (the host owns transport decoding).
//
// All handler semantics + JSON literals below are re-derived from the
// bridge's own bytes this lane (probes in D:/p6-brief/tmp-TM/, record S2):
// composer keys/lens/order (probe48/49/50), serializers (probe7/9/10/24),
// mutators (probe14-22/27-37), readers (probe25/26), upload head (probe51).
// DT3 gave the map; this module corrects it in five places (record S3):
// status carries NO lists; creates echo the new item (not plain-OK);
// removes echo counts+order; script mutators echo loadscene; createscene
// takes NO desc; order pairs are (move a after b, b=0 -> front, a >= 1).

import {
  ROP6_THEATER_SCENE_CAP,
  ROP6_THEATER_SCRIPT_CAP,
  ROP6_THEATER_SCRIPT_TOTAL_CAP,
  ROP6_THEATER_STORY_CAP,
  ROP6_THEATER_LINK_CAP,
  ROP6_THEATER_ID_SPACE,
  roP6TheaterB64Decode,
  roP6TheaterB64Encode,
  roP6TheaterFileTag,
  roP6TheaterJsonEscape,
  roP6TheaterUtf8Bytes,
  roP6TheaterUtf8Decode,
} from './theater-state.js';

// ---- JSON literals (bridge .rodata; each cites its address) ----

const L_OK = '{"result_code":0,"message_desc":""}'; // 0x129acc
const L_ERR_HEAD = '{"result_code":1,"message_desc":"'; // @0x24254c frame
const L_QBRACE = '"}'; // 0x120b9a
const L_BRACE = '}'; // 0x11cdf9
const L_PRODUCT = '{"item_idx":-1,"item_price":0,"item_discount_percent":0}'; // 0x12c029

// story item @0x23b778
const L_STORY_HEAD = '{"idx":'; // 0x130d3a
const L_STORY_COUNT = ',"scene_slot_count":'; // 0x12e088
const L_STORY_MAX = ',"scene_slot_max":'; // 0x127ae7
const L_STORY_TITLE = ',"title":"'; // 0x12d42f
// scene item @0x23be80
const L_SCENE_COUNT = ',"script_slot_count":'; // 0x12b6ac
const L_SCENE_MAX = ',"script_slot_max":'; // 0x121ebd
const L_SCENE_DESC = '","description":"'; // 0x130d42
const L_SCENE_STORY = '","story_idx":'; // 0x11d8c3
const L_SCENE_STORY_TITLE = ',"story_title":"'; // 0x12d43a
// script item @0x23c8c0
const L_SCRIPT_HEAD = '{"script_idx":'; // 0x11e311
const L_SCRIPT_CI = ',"cmd_idx":'; // 0x11c5e8
const L_SCRIPT_TAG = ',"cmd_tag":"'; // 0x124731
const L_SCRIPT_PARAM = '","param":'; // 0x12ca51
// status @0x23a87c (NO lists — TM correction of DT3 S1b)
const L_STATUS_HEAD = '{"result_code":0,"message_desc":"","event_flag":0,"pass_fail_msg":"","pass_avail":1,"story_slot_expandable":0,"story_slot_expand_count":0,"story_slot_count":'; // 0x12fb5b
const L_STORY_SLOT_MAX = ',"story_slot_max":'; // 0x12ac5e
const L_STORY_PRODUCT = ',"story_slot_product_info":'; // 0x12318b
const L_SCENE_SLOTS = ',"scene_slot_expandable":0,"scene_slot_expand_count":0,"scene_slot_count":'; // 0x1291a9
const L_SCENE_SLOT_MAX = ',"scene_slot_max":'; // 0x127ae7
const L_SCENE_PRODUCT = ',"scene_slot_product_info":'; // 0x1291f4
const L_SCENE_TOTAL = ',"scene_total_count":'; // 0x12d419
const L_SCENE_TOTAL_MAX = ',"scene_total_max":'; // 0x12ac71
const L_ARCH_HEAD = ',"archive_slot_count":0,"archive_slot_max":'; // 0x125dda
const L_ARCH_REST = ',"archive_slot_expandable_flag":0,"archive_slot_expand_count":0,"archive_slot_expand_product_info":'; // 0x121685
const L_BOARD_RESULT = ',"board_stories_idx":[],"result_point":'; // 0x129210
// mystory @0x23d394 / myscene @0x23dea4
const L_MY_HEAD = '{"result_code":0,"message_desc":"","story_slot_expandable":0,"story_slot_expand_count":0,"story_slot_count":'; // 0x120350
const L_MYSCENE_HEAD = '{"result_code":0,"message_desc":"","scene_slot_expandable":0,"scene_slot_expand_count":0,"scene_slot_count":'; // 0x11e320
const L_STORY_ORDER = ',"story_order":'; // 0x123e71
const L_MY_STORY = ',"board_stories_idx":[],"story":'; // 0x1285d4
const L_SCENE_ORDER = ',"scene_order":'; // 0x1272a9
const L_MY_SCENE = ',"scene":'; // 0x12c01f
// story/loadstory @0x24b0e0
const L_STORY_RESP_HEAD = '{"result_code":0,"message_desc":"","story_idx":'; // 0x12933b
const L_SCENE_DATA = ',"scene_data":'; // 0x124785
// loadscene @0x24dcf0
const L_LOAD_HEAD = '{"result_code":0,"message_desc":"","scene_idx":'; // 0x12b763
const L_LOAD_TITLE = ',"title":"'; // 0x12d42f (shared)
const L_LOAD_SCRIPT_SLOTS = '","script_slot_expandable":0,"script_slot_expand_count":0,"script_slot_product_info":'; // 0x125e8e
const L_INSERT_SLOTS = ',"script_slot_expandable":0,"script_slot_expand_count":0,"script_slot_product_info":'; // 0x123ee4 (insertscript echo: no title/desc)
const L_SCRIPT_TOTAL = ',"script_total_count":'; // 0x12fc45
const L_SCRIPT_TOTAL_MAX = ',"script_total_max":'; // 0x12eb9a
const L_SCRIPT_ORDER = ',"script_order":'; // 0x12932a
const L_SCRIPT_JSON = ',"script_json":'; // 0x11f8da
const L_SCRIPT_JSON_BR = ',"script_json":['; // 0x12ebaf (insertscript inline)
// unattached @0x23ec7c
const L_UNATT_HEAD = '{"result_code":0,"message_desc":"","scene":'; // 0x11e38d
// archives @0x23f32c / board reads @0x23f2cc
const L_ARCHIVES_HEAD = '{"result_code":0,"message_desc":"","archive_slot_count":0,"archive_slot_max":'; // 0x11e3b9
const L_ARCHIVES_TAIL = ',"entries":[]}'; // 0x130d54
const L_BOARD_EMPTY = '{"result_code":0,"message_desc":"","page_max_count":1,"best_entry_idx":[],"entries":[]}'; // 0x12d44b
// creates
const L_CREATE_STORY = '{"result_code":0,"message_desc":"","story_slot_count":'; // 0x122810
const L_CREATE_STORY_ARR = ',"story":['; // 0x11ed6e
const L_CREATE_SCENE = '{"result_code":0,"message_desc":"","scene_slot_count":'; // 0x12b704
const L_CREATE_SCENE_ARR = ',"scene":['; // 0x12d4f7
const L_ARR_CLOSE = ']}'; // 0x129281
// removes
const L_REMOVE_STORY_TAIL = ',"board_stories_idx":[],"story":[]}'; // 0x130dc6
const L_REMOVE_SCENE_TAIL = ',"scene":[]}'; // 0x1272b9
// modifies
const L_MOD_STORY = '{"result_code":0,"message_desc":"","story":[{"idx":'; // 0x129284
const L_MOD_SCENE = '{"result_code":0,"message_desc":"","scene":[{"idx":'; // 0x125e5a
const L_MOD_TAIL = '"}]}'; // 0x12e09d
// statics
const L_9001 = '{"result_code":9001,"message_desc":"Unmapped local Theater route."}'; // 0x11c538

// Error messages (@0x24254c bodies; each cites its literal address).
const E_STORY_SLOTS = 'No story slots are available.'; // 0x1253aa (29B, w2=0x1d)
const E_STORY_TITLE = 'Invalid story title.'; // 0x12ac88 (20B, w2=0x14)
const E_SCENE_SLOTS = 'No scene slots are available.'; // 0x127b0a
const E_SCENE_TITLE = 'Invalid scene title.'; // 0x123eb0
const E_SCRIPT_SLOTS = 'No script slots are available.'; // 0x123ec5 (30B, w2=0x1e)
const E_SCRIPT_CMD = 'Invalid script command.'; // 0x11d933 (23B, w2=0x17)
const E_UNSUPPORTED = 'Unsupported Theater command.'; // 0x130dea (28B, w2=0x1c)
const E_SCENE_NF = 'Scene not found.'; // 0x11f8c9 (16B, w2=0x10)
const E_STORY_NF = 'Story not found.'; // 0x126721 (16B, w2=0x10)
const E_SCRIPT_NF = 'Script not found.'; // 0x1216e9 (17B, w2=0x11)
const E_STORY_ID = 'Invalid story id.'; // 0x12fc1a
const E_SCENE_ID = 'Invalid scene id.'; // 0x11e40f
const E_STORY_UPDATE = 'Invalid story update.'; // 0x125e44 (21B, w2=0x15)
const E_SCENE_UPDATE = 'Invalid scene update.'; // 0x129d7a
const E_SCRIPT_UPDATE = 'Invalid script update.'; // 0x12b793 (22B, w2=0x16)
const E_SCRIPT_REMOVE = 'Invalid script removal.'; // 0x1292f3
const E_LINK = 'Invalid story/scene link.'; // 0x1272c6 (25B, w2=0x19)
const E_UNLINK = 'Invalid story/scene unlink.'; // 0x1292b8
const E_LINK_NF = 'Story/scene link not found.'; // 0x1292d4
const E_LINK_BOTH_NF = 'Story or scene not found.'; // 0x1285f5 (25B, w2=0x19)
const E_LINK_DUP = 'Scene is already linked.'; // 0x12fc2c (24B, w2=0x18)
const E_LINK_SLOTS = 'No story scene slots are available.'; // 0x11c613 (35B, w2=0x23)
const E_ORDER_STORY = 'Invalid story order change.'; // 0x11cff6
const E_ORDER_STORY_NF = 'Story order target not found.'; // 0x1231df
const E_ORDER_SCENE = 'Invalid scene order change.'; // 0x12e0a2
const E_ORDER_SCENE_NF = 'Scene order target not found.'; // 0x11d915
const E_ORDER_LINK = 'Invalid linked scene order change.'; // 0x11e421
const E_ORDER_LINK_NF = 'Linked scene order target not found.'; // 0x1304d8
const E_ORDER_SCRIPT = 'Invalid script order change.'; // 0x12ebc3
const E_ORDER_SCRIPT_NF = 'Script order target not found.'; // 0x12930b
const E_CLONE = 'Invalid scene clone request.'; // 0x12d502 (28B, w2=0x1c)
const E_CLONE_DUP = 'Invalid or duplicate scene id.'; // 0x11c5f4 (30B, w2=0x1e)
const E_CLONE_SLOTS = 'No scene or script slots are available.'; // 0x12b73b (39B, w2=0x27)
const E_SHARE = 'Invalid story sharing data.'; // 0x1227c1
const E_TOO_LARGE = 'The shared story is too large.'; // 0x12d4a3 (30B, w2=0x1e)
const UPLOAD_BUNDLE_MAX_BYTES = 0x800000; // 8 MiB (@0x24071c)

function err(msg) {
  return `${L_ERR_HEAD}${msg}${L_QBRACE}`;
}

function js(n) {
  return String(Math.trunc(n)); // SIGNED decimal @0x43fbe0
}

// Int grammar @0x1e5fbc (from_chars shape (start, end, outptr), errc in
// w1): one optional '-' (@0x1e5fe0-8), strip leading '0's (@0x1e6004-1c),
// then 1..10 significant digits, full-consumed; all-stripped -> 0 (mov
// w8,wzr @0x1e60cc); empty input and lone '-' take the EINVAL leg
// (@0x1e60e0); > 10 digits, trailing garbage (>= 0x30), or out-of-i32-range
// -> ERANGE (w1 = 0x22 @0x1e61e4/@0x1e621c; positive bit31 set @0x1e6208,
// magnitude > 2^31 with sign @0x1e6200). Residual, observed but unreached
// from the guest and NOT modelled: trailing chars < 0x30 accept partial
// (tbz @0x1e61b4 -> success) and "0<garbage>" reads 0 (@0x1e60c4).
function parseTheaterInt(raw) {
  if (typeof raw !== 'string' || raw.length === 0) return { ok: 0, value: 0 };
  const neg = raw[0] === '-';
  const body = neg ? raw.slice(1) : raw;
  const sig = body.replace(/^0+/, '');
  if (sig === '') {
    if (!/^-?0+$/.test(raw)) return { ok: 0, value: 0 }; // EINVAL leg
    return { ok: 1, value: 0 }; // all zeros (lone '-' fails the regex)
  }
  if (!/^\d{1,10}$/.test(sig)) return { ok: 0, value: 0 };
  let u = 0;
  for (let i = 0; i < sig.length; i += 1) u = u * 10 + (sig.charCodeAt(i) - 48);
  if (!neg && u > 0x7fffffff) return { ok: 0, value: 0 };
  if (neg && u > 0x80000000) return { ok: 0, value: 0 };
  return { ok: 1, value: neg && u !== 0 ? -u : u };
}

// int reader @0x241130 over a decoded param object. Returns { found, value }.
function readInt(params, name) {
  const r = parseTheaterInt(params[name]);
  return { found: r.ok, value: r.value };
}

// str-A reader @0x24128c: fixed param 'st' (@0x12e0cf). Flag 0 when the
// param is missing or empty (createstory tbz @0x245874 -> E_STORY_TITLE).
function readSt(params) {
  const raw = params.st;
  if (typeof raw !== 'string' || raw.length === 0) return { found: 0, value: '' };
  return { found: 1, value: raw };
}

// str-B reader @0x2413fc(name): the named string param. Callers treat the
// flag as present-and-usable; empty string reads as present (the payload
// reader's empty-p leg @0x24d358 succeeds with zero params).
function readStr(params, name) {
  const raw = params[name];
  if (typeof raw !== 'string') return { found: 0, value: '' };
  return { found: 1, value: raw };
}

// Payload reader @0x24d260 over param 'p' (@0x11e46a): comma-split
// (memchr 0x2c @0x24d3a4), total <= 32768 (cmp #8,lsl#12 @0x24d300),
// each segment <= 8192 (cmp #2,lsl#12 @0x24d4c4), no NUL (memchr 0
// @0x24d4e0 -> fail). Empty p = zero params, success.
function readPayload(params) {
  const r = readStr(params, 'p');
  if (!r.found) return { found: 0, value: [] };
  if (r.value.length > 32768) return { found: 0, value: [] };
  if (r.value === '') return { found: 1, value: [] };
  const parts = r.value.split(',');
  for (const p of parts) {
    if (p.length > 8192 || p.indexOf('\0') >= 0) return { found: 0, value: [] };
  }
  return { found: 1, value: parts };
}

// Order reader @0x24a1ec over param 'qry' (@0x127b28): '^'-separated
// (memchr 0x5e @0x24a290) segments, each exactly 2 '|' fields
// (32 bytes @0x24a4e0), both full-consume ints (@0x1e5fbc @0x24a500/
// @0x24a52c), first >= 1 (@0x24a544-548), second >= 0 (sign bit
// @0x24a550), first != second (@0x24a554-558).
function readOrder(params) {
  const r = readStr(params, 'qry');
  if (!r.found) return { found: 0, value: [] };
  const pairs = [];
  for (const seg of r.value.split('^')) {
    const f = seg.split('|');
    if (f.length !== 2) return { found: 0, value: [] };
    const pa = parseTheaterInt(f[0]);
    const pb = parseTheaterInt(f[1]);
    if (!pa.ok || !pb.ok) return { found: 0, value: [] };
    const a = pa.value;
    const b = pb.value;
    if (a < 1 || b < 0 || a === b) return { found: 0, value: [] };
    pairs.push([a, b]);
  }
  return { found: 1, value: pairs };
}

// REST-suffix id reader (@0x22dee8): the int AFTER the matched key;
// missing/unparseable -> -1 (G1 keeps the guest URL legs open; the
// bridge side is: strict decimal, full consume).
function readSuffix(url, key) {
  const at = url.indexOf(key);
  if (at < 0) return -1;
  const rest = url.slice(at + key.length);
  if (!/^-?\d+$/.test(rest)) return -1;
  const n = Number(rest);
  return Number.isSafeInteger(n) ? n : -1;
}

// ---- response builders (literal order = emission order) ----

function storyTitleOf(st, idx) {
  const s = st.stories.find((x) => x.idx === idx);
  return s ? s.title : '';
}

// story item @0x23b778. Display max and link cap are both 100 (@0x23b868 / @0x24992c).
function storyItem(st, s) {
  return `${L_STORY_HEAD}${js(s.idx)}${L_STORY_COUNT}${js(s.scenes.length)}${L_STORY_MAX}100${L_STORY_TITLE}${roP6TheaterJsonEscape(s.title)}${L_QBRACE}`;
}

// scene item @0x23be80. Unlinked scenes (story -1) carry story_idx -1
// and an empty story_title (no lookup target; the literal always emits
// a string — residual R5, see record).
function sceneItem(st, s) {
  return `${L_STORY_HEAD}${js(s.idx)}${L_SCENE_COUNT}${js(s.scripts.length)}${L_SCENE_MAX}500${L_STORY_TITLE}${roP6TheaterJsonEscape(s.title)}${L_SCENE_DESC}${roP6TheaterJsonEscape(s.desc)}${L_SCENE_STORY}${js(s.story)}${L_SCENE_STORY_TITLE}${roP6TheaterJsonEscape(s.story >= 0 ? storyTitleOf(st, s.story) : '')}${L_QBRACE}`;
}

// script item @0x23c8c0: tag is table-derived (roP6TheaterFileTag);
// params are a JSON array of escaped strings (quotes @0x23c950,
// separators @0x23ca78, close @0x23cd54).
function scriptItem(r) {
  const ps = r.params.map((p) => `"${roP6TheaterJsonEscape(p)}"`).join(',');
  return `${L_SCRIPT_HEAD}${js(r.ri)}${L_SCRIPT_CI}${js(r.ci)}${L_SCRIPT_TAG}${roP6TheaterJsonEscape(roP6TheaterFileTag(r.ci))}${L_SCRIPT_PARAM}[${ps}]${L_BRACE}`;
}

function scriptTotal(st) {
  let n = 0;
  for (const s of st.scenes) n += s.scripts.length;
  return n;
}

// loadscene body @0x24dcf0 (shared by codes 55/56, modifyScript,
// removeScript, order-script, and per-scene inside scene_data[]).
function loadsceneBody(st, scene) {
  const items = scene.scripts.map(scriptItem).join(',');
  const order = scene.scripts.map((r) => js(r.ri)).join(',');
  return `${L_LOAD_HEAD}${js(scene.idx)}${L_LOAD_TITLE}${roP6TheaterJsonEscape(scene.title)}${L_LOAD_SCRIPT_SLOTS}${L_PRODUCT}${L_SCENE_COUNT}${js(scene.scripts.length)}${L_SCENE_MAX}500${L_SCRIPT_TOTAL}${js(scriptTotal(st))}${L_SCRIPT_TOTAL_MAX}5000${L_SCRIPT_ORDER}[${order}]${L_SCRIPT_JSON}[${items}]${L_BRACE}`;
}

// insertscript echo: the loadscene shape MINUS title/description
// (inline @0x24c82c-0x24cb98: head + @0x123ee4 slots leg + counts +
// script_json array).
function insertscriptEcho(st, scene) {
  const items = scene.scripts.map(scriptItem).join(',');
  return `${L_LOAD_HEAD}${js(scene.idx)}${L_INSERT_SLOTS}${L_PRODUCT}${L_SCENE_COUNT}${js(scene.scripts.length)}${L_SCENE_MAX}500${L_SCRIPT_TOTAL}${js(scriptTotal(st))}${L_SCRIPT_TOTAL_MAX}5000${L_SCRIPT_JSON_BR}${items}${L_ARR_CLOSE}`;
}

// story/loadstory body @0x24b0e0 (shared by codes 53/54): scene[] =
// scene items of the LINKED scenes in link order (@0x23be80 @0x24b3b4),
// scene_data[] = full loadscene bodies for the same scenes (@0x24dcf0
// @0x24b3e8), scene_order = the link order.
function storyBody(st, story) {
  const linked = [];
  for (const id of story.scenes) {
    const s = st.scenes.find((x) => x.idx === id);
    if (s) linked.push(s);
  }
  const items = linked.map((s) => sceneItem(st, s)).join(',');
  const datas = linked.map((s) => loadsceneBody(st, s)).join(',');
  const order = linked.map((s) => js(s.idx)).join(',');
  return `${L_STORY_RESP_HEAD}${js(story.idx)}${L_STORY_COUNT}${js(story.scenes.length)}${L_STORY_MAX}100${L_SCENE_PRODUCT}${L_PRODUCT}${L_SCENE_TOTAL}${js(st.scenes.length)}${L_SCENE_TOTAL_MAX}500${L_SCENE_ORDER}[${order}]${L_MY_SCENE}[${items}]${L_SCENE_DATA}[${datas}]${L_BRACE}`;
}

// mystory body @0x23d394 (shared by code 51, removeStory, order-story).
function mystoryBody(st) {
  const items = st.stories.map((s) => storyItem(st, s)).join(',');
  const order = st.stories.map((s) => js(s.idx)).join(',');
  return `${L_MY_HEAD}${js(st.stories.length)}${L_STORY_SLOT_MAX}100${L_STORY_PRODUCT}${L_PRODUCT}${L_STORY_ORDER}[${order}]${L_MY_STORY}[${items}]${L_BRACE}`;
}

// myscene body @0x23dea4 (shared by code 52, removeScene, order-scene).
function mysceneBody(st) {
  const items = st.scenes.map((s) => sceneItem(st, s)).join(',');
  const order = st.scenes.map((s) => js(s.idx)).join(',');
  return `${L_MYSCENE_HEAD}${js(st.scenes.length)}${L_SCENE_SLOT_MAX}500${L_SCENE_PRODUCT}${L_PRODUCT}${L_SCENE_TOTAL}${js(st.scenes.length)}${L_SCENE_TOTAL_MAX}500${L_SCENE_ORDER}[${order}]${L_MY_SCENE}[${items}]${L_BRACE}`;
}

// Order application (order-story @0x249da0): each pair (a,b) moves item
// a to right AFTER item b; b = 0 moves to FRONT (@0x249f44 leg). Items
// are matched by idx; a miss on either side fails the whole request
// ('Story/Scene/Linked/Script order target not found.'). The vec itself
// is reordered (there is no separate order vec in the .dat — order
// arrays always mirror vec order).
function applyOrder(vec, pairs, keyOf) {
  const byId = new Map(vec.map((e) => [keyOf(e), e]));
  for (const [a, b] of pairs) {
    const ea = byId.get(a);
    if (!ea) return false;
    if (b !== 0 && !byId.get(b)) return false;
  }
  for (const [a, b] of pairs) {
    const at = vec.findIndex((e) => keyOf(e) === a);
    const [ea] = vec.splice(at, 1);
    if (b === 0) vec.unshift(ea);
    else vec.splice(vec.findIndex((e) => keyOf(e) === b) + 1, 0, ea);
  }
  return true;
}

// ---- handlers (bridge VAs in comments; params = decoded object) ----

function hStatus(ctx) {
  const { st, cash } = ctx;
  return `${L_STATUS_HEAD}${js(st.stories.length)}${L_STORY_SLOT_MAX}100${L_STORY_PRODUCT}${L_PRODUCT}${L_SCENE_SLOTS}${js(st.scenes.length)}${L_SCENE_SLOT_MAX}500${L_SCENE_PRODUCT}${L_PRODUCT}${L_SCENE_TOTAL}${js(st.scenes.length)}${L_SCENE_TOTAL_MAX}500${L_ARCH_HEAD}100${L_ARCH_REST}${L_PRODUCT}${L_BOARD_RESULT}${js(cash)}${L_BRACE}`;
}

function hMystory(ctx) {
  return mystoryBody(ctx.st);
}

function hMyscene(ctx) {
  return mysceneBody(ctx.st);
}

function hUnattached(ctx) {
  const items = ctx.st.scenes
    .filter((s) => s.story < 0)
    .map((s) => `${L_STORY_HEAD}${js(s.idx)}${L_STORY_TITLE}${roP6TheaterJsonEscape(s.title)}${L_QBRACE}`)
    .join(',');
  return `${L_UNATT_HEAD}[${items}]${L_BRACE}`;
}

function hStory(ctx, _params, url, key) {
  const id = readSuffix(url, key);
  const story = ctx.st.stories.find((s) => s.idx === id);
  if (!story) return err(E_STORY_NF);
  return storyBody(ctx.st, story);
}

function hLoadscene(ctx, _params, url, key) {
  const id = readSuffix(url, key);
  const scene = ctx.st.scenes.find((s) => s.idx === id);
  if (!scene) return err(E_SCENE_NF);
  return loadsceneBody(ctx.st, scene);
}

function hCreateStory(ctx, params) {
  const { st } = ctx;
  const t = readSt(params);
  if (!t.found) return err(E_STORY_TITLE);
  if (st.stories.length >= ROP6_THEATER_STORY_CAP) return err(E_STORY_SLOTS);
  if (st.nextStory + 1 > ROP6_THEATER_ID_SPACE) return err(E_STORY_SLOTS);
  const rec = { idx: st.nextStory, title: t.value, scenes: [] };
  st.stories.push(rec);
  st.nextStory += 1;
  return `${L_CREATE_STORY}${js(st.stories.length)}${L_STORY_SLOT_MAX}100${L_CREATE_STORY_ARR}${storyItem(st, rec)}${L_ARR_CLOSE}`;
}

function hCreateScene(ctx, params) {
  const { st } = ctx;
  const t = readSt(params);
  if (!t.found) return err(E_SCENE_TITLE);
  if (st.scenes.length >= ROP6_THEATER_SCENE_CAP) return err(E_SCENE_SLOTS);
  if (st.nextScene + 1 > ROP6_THEATER_ID_SPACE) return err(E_SCENE_SLOTS);
  // No desc param exists (createscene @0x245fcc-0x246048 zeroes the desc
  // staging and never reads a second string — TM correction of DT3).
  const rec = { idx: st.nextScene, title: t.value, desc: '', story: -1, scripts: [] };
  st.scenes.push(rec);
  st.nextScene += 1;
  return `${L_CREATE_SCENE}${js(st.scenes.length)}${L_SCENE_SLOT_MAX}500${L_SCENE_TOTAL}${js(st.scenes.length)}${L_SCENE_TOTAL_MAX}500${L_CREATE_SCENE_ARR}${sceneItem(st, rec)}${L_ARR_CLOSE}`;
}

function hRemoveStory(ctx, params) {
  const { st } = ctx;
  const q = readInt(params, 'qry');
  if (!q.found) return err(E_STORY_ID);
  const at = st.stories.findIndex((s) => s.idx === q.value);
  if (at < 0) return err(E_STORY_NF);
  const [gone] = st.stories.splice(at, 1);
  // Linked scenes are unlinked (their story dies with the story vec
  // elem; leaving the link would dangle — derived R1, see record).
  for (const id of gone.scenes) {
    const s = st.scenes.find((x) => x.idx === id);
    if (s && s.story === gone.idx) s.story = -1;
  }
  const order = st.stories.map((s) => js(s.idx)).join(',');
  return `${L_CREATE_STORY}${js(st.stories.length)}${L_STORY_SLOT_MAX}100${L_STORY_ORDER}[${order}]${L_REMOVE_STORY_TAIL}`;
}

function hRemoveScene(ctx, params) {
  const { st } = ctx;
  const q = readInt(params, 'qry');
  if (!q.found) return err(E_SCENE_ID);
  const at = st.scenes.findIndex((s) => s.idx === q.value);
  if (at < 0) return err(E_SCENE_NF);
  const [gone] = st.scenes.splice(at, 1);
  // The id is dropped from every story link vec (derived R1).
  for (const story of st.stories) {
    const li = story.scenes.indexOf(gone.idx);
    if (li >= 0) story.scenes.splice(li, 1);
  }
  const order = st.scenes.map((s) => js(s.idx)).join(',');
  return `${L_CREATE_SCENE}${js(st.scenes.length)}${L_SCENE_SLOT_MAX}500${L_SCENE_TOTAL}${js(st.scenes.length)}${L_SCENE_TOTAL_MAX}500${L_SCENE_ORDER}[${order}]${L_REMOVE_SCENE_TAIL}`;
}

function hModifyStory(ctx, params) {
  const { st } = ctx;
  const si = readInt(params, 'si');
  const t = readSt(params);
  if (!si.found || !t.found) return err(E_STORY_UPDATE);
  const story = st.stories.find((s) => s.idx === si.value);
  if (!story) return err(E_STORY_NF);
  story.title = t.value;
  return `${L_MOD_STORY}${js(story.idx)}${L_STORY_TITLE}${roP6TheaterJsonEscape(story.title)}${L_MOD_TAIL}`;
}

function hModifyScene(ctx, params) {
  const { st } = ctx;
  const si = readInt(params, 'si');
  const t = readSt(params);
  if (!si.found || !t.found) return err(E_SCENE_UPDATE);
  const scene = st.scenes.find((s) => s.idx === si.value);
  if (!scene) return err(E_SCENE_NF);
  // Only the title is writable (modifyScene reads si + st only); desc
  // stays "" forever — nothing on any path writes it.
  scene.title = t.value;
  return `${L_MOD_SCENE}${js(scene.idx)}${L_STORY_TITLE}${roP6TheaterJsonEscape(scene.title)}${L_MOD_TAIL}`;
}

function hCloneScene(ctx, params) {
  const { st } = ctx;
  const q = readStr(params, 'qry');
  if (!q.found || q.value === '') return err(E_CLONE);
  // qry = '^'-separated scene ids (memchr 0x5e @0x246890), each parsed
  // (@0x1e5fbc @0x246984). Unparseable (b.ne @0x246990), < 1 (cmp #1 +
  // b.lt @0x246998-9c), or duplicate (b.eq @0x2469b4) share ONE leg
  // @0x246aa0 -> E_CLONE_DUP; E_CLONE @0x246a88 = missing/empty qry only.
  const ids = [];
  const seen = new Set();
  for (const seg of q.value.split('^')) {
    const pn = parseTheaterInt(seg);
    if (!pn.ok) return err(E_CLONE_DUP);
    const n = pn.value;
    if (n < 1 || seen.has(n)) return err(E_CLONE_DUP);
    seen.add(n);
    ids.push(n);
  }
  const sources = [];
  for (const id of ids) {
    const s = st.scenes.find((x) => x.idx === id);
    if (!s) return err(E_SCENE_NF);
    sources.push(s);
  }
  let newScripts = 0;
  for (const s of sources) newScripts += s.scripts.length;
  if (st.scenes.length + sources.length > ROP6_THEATER_SCENE_CAP) return err(E_CLONE_SLOTS);
  if (scriptTotal(st) + newScripts > ROP6_THEATER_SCRIPT_TOTAL_CAP) return err(E_CLONE_SLOTS);
  if (st.nextScene + sources.length > ROP6_THEATER_ID_SPACE) return err(E_CLONE_SLOTS);
  if (st.nextScript + newScripts > ROP6_THEATER_ID_SPACE) return err(E_CLONE_SLOTS);
  const clones = [];
  for (const s of sources) {
    const scripts = s.scripts.map((r) => {
      const ri = st.nextScript;
      st.nextScript += 1;
      return { ri, ci: r.ci, tag: roP6TheaterFileTag(r.ci), params: r.params.slice() };
    });
    const rec = { idx: st.nextScene, title: s.title, desc: s.desc, story: -1, scripts };
    st.scenes.push(rec);
    clones.push(rec);
    st.nextScene += 1;
  }
  // Echo newly created clone scenes in request order (@B 0x246dd0..0x247168).
  const echo = clones.map((s) => sceneItem(st, s)).join(',');
  return `${L_CREATE_SCENE}${js(st.scenes.length)}${L_SCENE_SLOT_MAX}500${L_SCENE_TOTAL}${js(st.scenes.length)}${L_SCENE_TOTAL_MAX}500${L_MY_SCENE}[${echo}]${L_BRACE}`;
}

function hInsertStoryScene(ctx, params) {
  const { st } = ctx;
  const q = readInt(params, 'qry');
  const si = readInt(params, 'si');
  if (!q.found || !si.found) return err(E_LINK);
  const story = st.stories.find((s) => s.idx === si.value);
  const scene = st.scenes.find((s) => s.idx === q.value);
  if (!story || !scene) return err(E_LINK_BOTH_NF);
  // A scene links to at most one story (sign check @0x24987c; the
  // memchr @0x43fbc0 dup check @0x249880-8ac reports the same error).
  if (scene.story >= 0 || story.scenes.includes(scene.idx)) return err(E_LINK_DUP);
  if (story.scenes.length >= ROP6_THEATER_LINK_CAP) return err(E_LINK_SLOTS);
  story.scenes.push(scene.idx);
  scene.story = story.idx;
  return L_OK;
}

function hRemoveStoryScene(ctx, params) {
  const { st } = ctx;
  const q = readInt(params, 'qry');
  const si = readInt(params, 'si');
  if (!q.found || !si.found) return err(E_UNLINK);
  const story = st.stories.find((s) => s.idx === si.value);
  const scene = st.scenes.find((s) => s.idx === q.value);
  if (!story || !scene) return err(E_LINK_NF);
  const li = story.scenes.indexOf(scene.idx);
  if (li < 0 || scene.story !== story.idx) return err(E_LINK_NF);
  story.scenes.splice(li, 1);
  scene.story = -1;
  return L_OK;
}

function hOrderStory(ctx, params) {
  const o = readOrder(params);
  if (!o.found) return err(E_ORDER_STORY);
  if (!applyOrder(ctx.st.stories, o.value, (s) => s.idx)) return err(E_ORDER_STORY_NF);
  return mystoryBody(ctx.st);
}

function hOrderScene(ctx, params) {
  const o = readOrder(params);
  if (!o.found) return err(E_ORDER_SCENE);
  if (!applyOrder(ctx.st.scenes, o.value, (s) => s.idx)) return err(E_ORDER_SCENE_NF);
  return mysceneBody(ctx.st);
}

function hOrderLink(ctx, params) {
  const si = readInt(params, 'si');
  if (!si.found) return err(E_ORDER_LINK);
  const story = ctx.st.stories.find((s) => s.idx === si.value);
  if (!story) return err(E_STORY_NF);
  const o = readOrder(params);
  if (!o.found) return err(E_ORDER_LINK);
  // Link-vec pairs move scene ids; anchors are scene ids in the link vec.
  const vec = story.scenes.map((id) => ({ id }));
  if (!applyOrder(vec, o.value, (e) => e.id)) return err(E_ORDER_LINK_NF);
  story.scenes = vec.map((e) => e.id);
  return storyBody(ctx.st, story);
}

function hOrderScript(ctx, params) {
  const si = readInt(params, 'si');
  if (!si.found) return err(E_ORDER_SCRIPT);
  const scene = ctx.st.scenes.find((s) => s.idx === si.value);
  if (!scene) return err(E_SCENE_NF);
  const o = readOrder(params);
  if (!o.found) return err(E_ORDER_SCRIPT);
  if (!applyOrder(scene.scripts, o.value, (r) => r.ri)) return err(E_ORDER_SCRIPT_NF);
  return loadsceneBody(ctx.st, scene);
}

function ciUsable(ci) {
  // insertscript @0x24c578-5a0: ci-1 >= 61 (sub #1 + cmp #0x3d, b.hs)
  // -> 'Unsupported Theater command.'; usable ci = 1..61, tag(ci) =
  // table[ci+1] (base 0x44e578 @0x24c584-590); cbz-len @0x24c5a0 dead.
  if (ci < 1 || ci > 61) return false;
  return roP6TheaterFileTag(ci) !== '';
}

function hInsertScript(ctx, params) {
  const { st } = ctx;
  const si = readInt(params, 'si');
  const ci = readInt(params, 'ci');
  const p = readPayload(params);
  if (!si.found || !ci.found || !p.found) return err(E_SCRIPT_CMD);
  if (!ciUsable(ci.value)) return err(E_UNSUPPORTED);
  const scene = st.scenes.find((s) => s.idx === si.value);
  if (!scene) return err(E_SCENE_NF);
  if (scene.scripts.length > ROP6_THEATER_SCRIPT_CAP - 1) return err(E_SCRIPT_SLOTS);
  if (scriptTotal(st) + 1 > ROP6_THEATER_SCRIPT_TOTAL_CAP) return err(E_SCRIPT_SLOTS);
  if (st.nextScript + 1 > ROP6_THEATER_ID_SPACE) return err(E_SCRIPT_SLOTS);
  const rec = { ri: st.nextScript, ci: ci.value, tag: roP6TheaterFileTag(ci.value), params: p.value.slice() };
  st.nextScript += 1;
  scene.scripts.push(rec);
  return insertscriptEcho(st, scene);
}

// Script-row selector: ri ?? sci ?? qry, first FOUND wins (fallback
// chain @0x24d8b0-0x24d900 in modifyScript; removeScript identical).
function readScriptRow(params) {
  for (const name of ['ri', 'sci', 'qry']) {
    const r = readInt(params, name);
    if (r.found) return r;
  }
  return { found: 0, value: 0 };
}

function hModifyScript(ctx, params) {
  const { st } = ctx;
  const si = readInt(params, 'si');
  const row = readScriptRow(params);
  const ci = readInt(params, 'ci');
  const p = readPayload(params);
  if (!si.found || !row.found || !ci.found || !p.found) return err(E_SCRIPT_UPDATE);
  if (!ciUsable(ci.value)) return err(E_UNSUPPORTED);
  const scene = st.scenes.find((s) => s.idx === si.value);
  if (!scene) return err(E_SCENE_NF);
  const rec = scene.scripts.find((r) => r.ri === row.value);
  if (!rec) return err(E_SCRIPT_NF);
  rec.ci = ci.value;
  rec.tag = roP6TheaterFileTag(ci.value);
  rec.params = p.value.slice();
  return loadsceneBody(st, scene);
}

function hRemoveScript(ctx, params) {
  const { st } = ctx;
  const si = readInt(params, 'si');
  const row = readScriptRow(params);
  if (!si.found || !row.found) return err(E_SCRIPT_REMOVE);
  const scene = st.scenes.find((s) => s.idx === si.value);
  if (!scene) return err(E_SCENE_NF);
  const at = scene.scripts.findIndex((r) => r.ri === row.value);
  if (at < 0) return err(E_SCRIPT_NF);
  scene.scripts.splice(at, 1);
  return loadsceneBody(st, scene);
}

function isValidShareTitle(s) {
  const bytes = roP6TheaterUtf8Bytes(s);
  if (bytes.length < 1 || bytes.length > 240) return false;
  for (const b of bytes) if (b < 0x20 || b === 0x7f) return false;
  return true;
}

function decodeShareSummary(raw) {
  const bytes = roP6TheaterB64Decode(raw);
  if (!bytes || roP6TheaterB64Encode(bytes) !== raw) return null;
  if (bytes.length > 32768 || bytes.includes(0)) return null;
  return roP6TheaterUtf8Decode(bytes);
}

function utf8ByteLength(str) {
  let n = 0;
  for (let i = 0; i < str.length; i += 1) {
    const c = str.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length && (str.charCodeAt(i + 1) & 0xfc00) === 0xdc00) {
      n += 4;
      i += 1;
    } else n += 3;
  }
  return n;
}

// Upload @0x23f5f0: si (int) + st (title validated @0x2443e0) + ss (canonical
// base64 decoded @0x23f6a0/@0x241d08, validated @0x2423c8) + sp (-1..100) +
// ev (>=0); builds bundle, enforces 8 MiB cap (@0x24071c), enqueues pending op 1.
function hUpload(ctx, params) {
  const { st, buildBundle } = ctx;
  const si = readInt(params, 'si');
  const title = readSt(params);
  const ss = readStr(params, 'ss');
  const sp = readInt(params, 'sp');
  const ev = readInt(params, 'ev');
  if (!si.found || !title.found || !isValidShareTitle(title.value)
    || !ss.found || !sp.found || sp.value < -1 || sp.value > 100
    || !ev.found || ev.value < 0) {
    return err(E_SHARE);
  }
  const ssDecoded = decodeShareSummary(ss.value);
  if (ssDecoded === null) return err(E_SHARE);
  const story = st.stories.find((s) => s.idx === si.value);
  if (!story) return err(E_STORY_NF);
  const payload = buildBundle(st, story, { st: title.value, ss: ssDecoded, sp: sp.value, ev: ev.value });
  if (utf8ByteLength(payload) > UPLOAD_BUNDLE_MAX_BYTES) return err(E_TOO_LARGE);
  st.pending.push({ op: 1, name: `${title.value}.theater`, payload });
  return L_OK;
}

function hArchives() {
  return `${L_ARCHIVES_HEAD}100${L_ARCH_REST}${L_PRODUCT}${L_ARCHIVES_TAIL}`;
}

function hBoardEmpty() {
  return L_BOARD_EMPTY;
}

// ---- composer (bridge 0x227f90-0x2286c8; substring, first hit wins;
// keys include the leading '/', REST keys the trailing '/'; site VAs
// from probe48/49, handler VAs from DT3 S3a re-verified by call targets).
// The '/theaterboard' catch-all is UNREACHABLE (every board URL already
// contains '/theater') — modelled anyway, same 9001 either way.
const COMPOSER = [
  ['/theater/status', 0x227f90, hStatus],
  ['/theater/mystory', 0x227fbc, hMystory],
  ['/theater/myscene', 0x227fe4, hMyscene],
  ['/theater/unattachedScene', 0x22800c, hUnattached],
  ['/theater/expandSlot', 0x228034, 'static:4201'],
  ['/theaterboard/uploadStory', 0x228058, hUpload],
  ['/theaterboard/all/', 0x228088, hBoardEmpty],
  ['/theaterboard/mystory', 0x2280a0, hBoardEmpty],
  ['/theaterboard/playranking', 0x2280b8, hBoardEmpty],
  ['/theaterboard/likeranking', 0x2280d0, hBoardEmpty],
  ['/theaterboard/eventapplied', 0x2280e8, hBoardEmpty],
  ['/theaterboard/archives', 0x228110, hArchives],
  ['/theaterboard/uploads', 0x228128, hArchives],
  ['/theaterboard/storyData', 0x228150, 'static:4202B'],
  ['/theaterboard/story', 0x228174, 'static:4202A'],
  ['/theaterboard/archive', 0x228198, 'static:4203'],
  ['/theaterboard/like', 0x2281b0, 'static:4203'],
  ['/theaterboard/reportabuse', 0x2281c8, 'static:4203'],
  ['/theaterboard/remove', 0x2281e0, 'static:4203'],
  ['/theaterboard/rmarchive', 0x2281f8, 'static:4203'],
  ['/theaterboard/updateArchive', 0x228210, 'static:4203'],
  ['/theaterboard/play', 0x228228, 'static:4203'],
  ['/theater/createscene', 0x22824c, hCreateScene],
  ['/theater/cloneScene', 0x22827c, hCloneScene],
  ['/theater/createstory', 0x2282ac, hCreateStory],
  ['/theater/modifyScene', 0x2282dc, hModifyScene],
  ['/theater/modifyStory', 0x22830c, hModifyStory],
  ['/theater/removescene', 0x22833c, hRemoveScene],
  ['/theater/removestory', 0x22836c, hRemoveStory],
  ['/theater/insertStoryScene', 0x22839c, hInsertStoryScene],
  ['/theater/removeStoryScene', 0x2283cc, hRemoveStoryScene],
  ['/theater/changeAuthorStoryOrder', 0x2283fc, hOrderStory],
  ['/theater/changeAuthorSceneOrder', 0x22842c, hOrderScene],
  ['/theater/changeStorySceneOrder', 0x22845c, hOrderLink],
  ['/theater/insertscript', 0x22848c, hInsertScript],
  ['/theater/insertScript', 0x2284a4, hInsertScript],
  ['/theater/modifyscript', 0x2284d4, hModifyScript],
  ['/theater/modifyScript', 0x2284ec, hModifyScript],
  ['/theater/removescript', 0x22851c, hRemoveScript],
  ['/theater/removeScript', 0x228534, hRemoveScript],
  ['/theater/changeSceneScriptOrder', 0x228564, hOrderScript],
  ['/theater/sceneScript/', 0x228594, hLoadscene],
  ['/theater/loadscene/', 0x2285c4, hLoadscene],
  ['/theater/loadstory/', 0x22860c, hStory],
  ['/theater/story/', 0x22863c, hStory],
  ['/theater', 0x2286b0, 'static:9001'],
  ['/theaterboard', 0x2286c8, 'static:9001'],
];

/** Composer site list (for tests + EA dispatch): [key, siteVA, handler]. */
export function roP6TheaterComposer() {
  return COMPOSER.map(([key, va, h]) => [key, va, typeof h === 'string' ? h : h.name]);
}

/** Statics table: the board/slot legs serve single Korean literals
 *  (bridge @0x12fa54/@0x11d6dc/@0x130375/@0x12aafd/@0x11c538). */
export function roP6TheaterStatic(which, statics) {
  return statics[which];
}

/** Default statics (exact bridge literals, byte-verified vs the image;
 *  same bytes as EA offline-server.js L_THEATER_*). */
export function roP6TheaterStatics() {
  return {
    'static:4201': '{"result_code":4201,"message_desc":"로컬 극장 슬롯은 이미 최대 확장 상태입니다."}',
    'static:4202A': '{"result_code":4202,"message_desc":"온라인 극장 게시물은 로컬판에 존재하지 않습니다."}',
    'static:4202B': '{"result_code":4202,"message_desc":"온라인 극장 데이터 대신 .theater 파일 불러오기를 사용해 주세요."}',
    'static:4203': '{"result_code":4203,"message_desc":"종료된 온라인 게시판 기능입니다. .theater 파일 공유를 사용해 주세요."}',
    'static:9001': L_9001,
  };
}

/** Create a theater server over a theater state. cash = the server+0x40
 *  cash echo in status/result_point. buildBundle injects the .theater
 *  builder (theater-bundle.js) to keep this module dependency-clean. */
export function createRoP6TheaterServer(st, opts = {}) {
  const cash = opts.cash ?? 0;
  const statics = opts.statics ?? roP6TheaterStatics();
  const buildBundle = opts.buildBundle ?? (() => '');
  const ctx = { st, cash, buildBundle };
  return {
    state: st,
    /** Route one request: substring match in composer order, first hit wins. */
    request(url, params = {}) {
      const u = String(url);
      for (const [key, , h] of COMPOSER) {
        if (u.indexOf(key) < 0) continue;
        if (typeof h === 'string') return statics[h];
        return h(ctx, params, u, key);
      }
      return statics['static:9001'];
    },
  };
}
