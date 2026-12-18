// Consolidated unit suite (1 source file): tests/unit/rop6/rop6-native-p3.test.js
import { parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';
import { getActiveRoP6PatchPolicy, setActiveRoP6PatchPolicy, STRICT_ORIGINAL_ROP6_POLICY } from '../../../src/packs/rop6/core/patches/policy.js';
import { buildRoP6TheaterBundle, encodeRoP6TheaterPending, importIntoRoP6TheaterState, parseRoP6TheaterBundle, ROP6_THEATER_BUNDLE_MAGIC, ROP6_THEATER_BUNDLE_REPLIES, roP6TheaterBundleByteLength } from '../../../src/packs/rop6/core/theater-bundle.js';
import { createRoP6TheaterPlay, roP6TheaterPlayExpand, roP6TheaterPlayOp, roP6TheaterPlayOps } from '../../../src/packs/rop6/core/theater-play.js';
import { createRoP6TheaterServer, roP6TheaterComposer, roP6TheaterStatics } from '../../../src/packs/rop6/core/theater-server.js';
import { createRoP6TheaterState, parseRoP6TheaterDat, ROP6_THEATER_DAT_MAGIC, ROP6_THEATER_OPS, roP6TheaterB64Str, roP6TheaterFileTag, roP6TheaterJsonEscape, roP6TheaterUnb64Str, serializeRoP6TheaterDat } from '../../../src/packs/rop6/core/theater-state.js';
import { planRoP6TheaterList, planRoP6TheaterListRows, planRoP6TheaterMapOverlay, planRoP6TheaterPlayEvent, planRoP6TheaterScreen, ROP6_THEATER_LABEL_BAND, ROP6_THEATER_MAP_OVERLAY, ROP6_THEATER_THUMB_ARGB, roP6TheaterListGeom, roP6TheaterRectAnd, roP6TheaterScrollThumb, stampRoP6TheaterCells } from '../../../src/packs/rop6/render/theater-paint.js';
import { ROP6_THEATER_GATE_OPEN } from '../../../src/packs/rop6/ui/theater-editor-schema.js';
import { mountRoP6Theater, parseRoP6TheaterForm, ROP6_THEATER_FORMS } from '../../../src/packs/rop6/ui/theater.js';
import { decodeFttEntry, parseFttContainer } from '../../../src/platform/primitives/ftt-container.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

function withStrictOriginalPolicy(fn) {
  const prev = getActiveRoP6PatchPolicy();
  setActiveRoP6PatchPolicy(STRICT_ORIGINAL_ROP6_POLICY);
  try {
    return fn();
  } finally {
    setActiveRoP6PatchPolicy(prev);
  }
}

/** RoP6 theater mode (P6-TM): route goldens, form censuses, author->play loop.
 *
 * Drive REAL shipped bytes through the real code: the gameui.png container
 * decodes + the staged 1_42..1_55 blobs (form census), the bridge .so
 * literals + tables (claim pins), the theater guest overlay table, and a
 * full author->play UI loop on real blobs with real hit-testing. Nothing
 * here touches the network; the server under test is the port of the
 * bridge's OfflineTheaterService composer (47 sites, 0x227f90-0x2286c8).
 */

const here = path.dirname(fileURLToPath(__TESTS_URL));
const ASSETS6 = path.join(here, '..', 'public', 'assets6');
const BLOBS = path.join(ASSETS6, 'blobs', 'gameui.png');
const XLSX = path.join(ASSETS6, 'blobs', 'xlsx.png', 'container.bin');
// Bridge .so is an unpacked-APK artifact, not tracked. Prefer the repo-local
// analysis copies; keep the historical D:/p6-brief location as last fallback
// so a machine without any copy still fails loudly (ENOENT), never skips.
const BRIDGE = [
  process.env.ROP6_BRIDGE,
  path.join(here, '..', '.analysis', 'rop6', 'native', 'lib', 'arm64-v8a', 'libmoderncity2_bridge.so'),
  path.join(here, '..', '.analysis', 'rop6', 'scratch', 'bridge.so'),
  'D:/p6-brief/bridge/libmoderncity2_bridge.so',
].find((p) => p && fs.existsSync(p)) ?? 'D:/p6-brief/bridge/libmoderncity2_bridge.so';
const THEATER_GUEST = path.join(here, '..', '.analysis', 'rop6', 'native', 'assets', 'guest', 'libmyst2.theater.5579f076.arm32');

let CACHED_TABLES = null;
function loadTheaterTables() {
  return (CACHED_TABLES ??= parseRoP6Tables(new Uint8Array(fs.readFileSync(XLSX))));
}

function loadGameuiTheater() {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', 'gameui.png')));
  const parsed = parseFttContainer(bytes, { name: 'gameui.png' });
  const dec = new Map();
  const walk = (list) => {
    for (const e of list) {
      if (e.file) dec.set(e.path, decodeFttEntry(bytes, e, { name: 'gameui.png' }).data);
      else if (e.children) walk(e.children);
    }
  };
  walk(parsed.entries);
  const blobs = {};
  for (let id = 43; id <= 56; id += 1) blobs[id] = new Uint8Array(dec.get(`/1/${id - 1}`));
  return { info: new Uint8Array(dec.get('/0')), blobs };
}

function loadStagedTheater() {
  const info = new Uint8Array(fs.readFileSync(path.join(BLOBS, '0.bin')));
  const blobs = {};
  for (let id = 43; id <= 56; id += 1) {
    blobs[id] = new Uint8Array(fs.readFileSync(path.join(BLOBS, `1_${id - 1}.bin`)));
  }
  return { info, blobs };
}

function freshServer() {
  const st = createRoP6TheaterState();
  const srv = createRoP6TheaterServer(st, {
    cash: 777,
    buildBundle: (state, story, meta) => buildRoP6TheaterBundle(state, story, meta),
  });
  return { st, srv };
}

function cstrAt(buf, off, max = 128) {
  let end = off;
  while (end < off + max && buf[end] !== 0) end += 1;
  return Buffer.from(buf.subarray(off, end)).toString('utf8');
}

// ------------------------------------------------------------------ census

test('theater forms: container decode matches staged blobs byte-for-byte (42..55)', () => {
  const live = loadGameuiTheater();
  const staged = loadStagedTheater();
  assert.deepEqual(Buffer.from(live.info), Buffer.from(staged.info), 'info 0.bin');
  for (let id = 43; id <= 56; id += 1) {
    assert.deepEqual(Buffer.from(live.blobs[id]), Buffer.from(staged.blobs[id]), `blob 1_${id - 1}`);
  }
});

test('theater forms: census (bytes/top/total/reg) reproduces DT3 S1a over real blobs', () => {
  const { info, blobs } = loadStagedTheater();
  const seen = [];
  let regTotal = 0;
  for (const desc of ROP6_THEATER_FORMS) {
    const m = parseRoP6TheaterForm(desc.id, blobs[desc.id], info);
    assert.equal(m.census.bytes, desc.bytes, `form ${desc.id} bytes`);
    assert.equal(m.census.top, desc.top, `form ${desc.id} top`);
    assert.equal(m.census.total, desc.total, `form ${desc.id} total`);
    assert.equal(m.census.reg, desc.reg, `form ${desc.id} reg`);
    // Names are unique within a form (the binder map<string,el*> key).
    const names = m.elements.map((e) => e.name);
    assert.equal(new Set(names).size, names.length, `form ${desc.id} unique names`);
    seen.push(desc.id);
    regTotal += m.census.reg;
  }
  assert.deepEqual(seen, [43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56]);
  assert.equal(regTotal, 904, '904 registered theater controls (DT3 headline)');
});

test('theater forms: anchor controls exist with sane rects', () => {
  const { info, blobs } = loadStagedTheater();
  const anchors = [
    [43, 'm_pnlStoryItem_Touch_PlayBtn'], [43, 'm_pnlBottomBar_Touch_SceneBtn'],
    [44, 'm_pnlSceneItem_Touch_CreateBtn'], [45, 'm_pnlTouch_MyStoryBtn'],
    [46, 'm_pnlTouch_TabSearch'], [47, 'm_pnlTouch_MainMenuBtn'],
    [48, 'm_pnlSceneItem_Touch_AddBtn'], [49, 'm_pnlTopBar_Touch_ConfirmBtn'],
    [50, 'm_pnlTouch_CreateBtn'], [51, 'm_pnlTouch_UploadBtn'],
    [52, 'm_pnlTouch_ReasonBtn4'], [53, 'm_pnlTouch_GoodBtn'],
    [54, 'm_pnlTouch_TestPlayBtn'], [55, 'm_pnlTouch_ConfirmBtn'],
    [56, 'm_pnlTouch_ItemBuyBtn'],
  ];
  for (const [id, name] of anchors) {
    const m = parseRoP6TheaterForm(id, blobs[id], info);
    const row = m.elements.find((e) => e.name === name);
    assert.ok(row, `form ${id} has ${name}`);
    assert.ok(row.rect.w > 0 && row.rect.h > 0, `${name} rect ${JSON.stringify(row.rect)}`);
  }
});

test('theater list geometry: templates sit at list origin (row taps are exact)', () => {
  const { info, blobs } = loadStagedTheater();
  const pairs = [
    [43, 'm_pnlStoryItemBase'], [44, 'm_pnlSceneItemBase'], [48, 'm_pnlSceneItemBase'],
    [49, 'm_pnlSceneItemBase'], [54, 'm_pnlNormalItemBase'],
  ];
  for (const [id, tpl] of pairs) {
    const m = parseRoP6TheaterForm(id, blobs[id], info);
    const list = m.elements.find((e) => e.name === 'm_pnlItemList').rect;
    const t = m.elements.find((e) => e.name === tpl).rect;
    assert.equal(t.x, list.x, `form ${id} tpl x`);
    assert.equal(t.y, list.y, `form ${id} tpl y`);
    assert.ok(t.h > 0, `form ${id} row h`);
  }
});

// ------------------------------------------------------------- bridge pins

test('bridge pins: theater literals sit at their cited file offsets', () => {
  const b = fs.readFileSync(BRIDGE);
  assert.equal(cstrAt(b, 0x11c637), 'moderncity_theater_state_v1.dat');
  assert.equal(cstrAt(b, 0x120d4f), 'MODERNCITY_THEATER_STATE_V2');
  assert.equal(cstrAt(b, 0x124794), 'next_story=');
  assert.equal(cstrAt(b, 0x130e13), 'next_scene=');
  assert.equal(cstrAt(b, 0x1203bd), 'next_script=');
  assert.equal(cstrAt(b, 0x11e449), 'story=');
  assert.equal(cstrAt(b, 0x12923b), 'scene=');
  assert.equal(cstrAt(b, 0x11e407), 'script=');
  assert.equal(cstrAt(b, 0x126732).slice(0, 6), '\nmeta=');
  assert.equal(cstrAt(b, 0x129acc), '{"result_code":0,"message_desc":""}');
  assert.equal(cstrAt(b, 0x11c538), '{"result_code":9001,"message_desc":"Unmapped local Theater route."}');
  assert.equal(cstrAt(b, 0x12c029), '{"item_idx":-1,"item_price":0,"item_discount_percent":0}');
});

test('bridge pins: op table lens @fileoff 0x44a568 (63 entries, stride 16)', () => {
  const b = fs.readFileSync(BRIDGE);
  const len = (i) => Number(b.readBigUInt64LE(0x44a568 + i * 16 + 8));
  assert.equal(len(0), 29, '[0] bundle magic len');
  assert.equal(len(1), 0, '[1] empty len');
  assert.equal(len(2), 12, '[2] PrintSetting len');
  assert.equal(len(62), ROP6_THEATER_OPS[60].length, '[62] CameraMove len');
  for (let i = 2; i <= 62; i += 1) {
    assert.equal(len(i), ROP6_THEATER_OPS[i - 2].length, `op ${i} len`);
  }
});

test('bridge pins: composer keys sit at their cited offsets', () => {
  const b = fs.readFileSync(BRIDGE);
  assert.equal(cstrAt(b, 0x12271f), '/theater/status');
  assert.equal(cstrAt(b, 0x11c522), '/theater/sceneScript/');
  assert.equal(cstrAt(b, 0x12aba0), '/theater/story/');
  assert.equal(cstrAt(b, 0x12c98e), '/theaterboard/uploadStory');
  assert.equal(cstrAt(b, 0x121e60), '/theater');
  assert.equal(cstrAt(b, 0x11cf44), '/theaterboard');
});

test('theater guest pins: overlay table @T+0x85c720', () => {
  const b = fs.readFileSync(THEATER_GUEST);
  // The tool-verified VA read gave [465,465,466,467,0,1,0,0] at 0x85c720,
  // 32 bytes before the TheaterMap typeinfo at 0x85c740; re-derive from
  // the file by scanning every typeinfo occurrence for that predecessor.
  const needle = Buffer.from('10TheaterMap\0', 'utf8');
  const want = [465, 465, 466, 467, 0, 1, 0, 0];
  let found = 0;
  let at = b.indexOf(needle);
  while (at > 0) {
    const words = [];
    for (let i = 1; i <= 8; i += 1) words.push(b.readUInt32LE(at - i * 4));
    words.reverse();
    if (words.every((w, i) => w === want[i])) found += 1;
    at = b.indexOf(needle, at + 1);
  }
  assert.equal(found, 1, 'exactly one table instance precedes the typeinfo');
  assert.deepEqual([...ROP6_THEATER_MAP_OVERLAY], [465, 465, 466, 467]);
});

// --------------------------------------------------------------- .dat codec

test('theater b64: standard vectors incl padding + round-trip', () => {
  assert.equal(roP6TheaterB64Str(''), '');
  assert.equal(roP6TheaterB64Str('f'), 'Zg==');
  assert.equal(roP6TheaterB64Str('fo'), 'Zm8=');
  assert.equal(roP6TheaterB64Str('foo'), 'Zm9v');
  assert.equal(roP6TheaterB64Str('first'), 'Zmlyc3Q=');
  assert.equal(roP6TheaterUnb64Str('Zmlyc3Q='), 'first');
  assert.equal(roP6TheaterUnb64Str(''), '');
  assert.equal(roP6TheaterUnb64Str('!!!'), null);
  assert.equal(roP6TheaterUnb64Str('abc'), null);
});

test('theater json escape: short forms + \\u00xx, Korean verbatim', () => {
  assert.equal(roP6TheaterJsonEscape('a"b\\c'), 'a\\"b\\\\c');
  assert.equal(roP6TheaterJsonEscape('\b\t\n\f\r'), '\\b\\t\\n\\f\\r');
  assert.equal(roP6TheaterJsonEscape('\x01\x1f'), '\\u0001\\u001f');
  assert.equal(roP6TheaterJsonEscape('첫 이야기'), '첫 이야기');
});

test('theater .dat: golden bytes (magic, keys, | seps, b64 values)', () => {
  const st = createRoP6TheaterState();
  st.stories.push({ idx: 0, title: 'first', scenes: [0] });
  st.stories.push({ idx: 1, title: 'empty', scenes: [] });
  st.scenes.push({
    idx: 0, title: 's1', desc: '', story: 0,
    scripts: [{ ri: 0, ci: 3, tag: 'PrintText', params: ['1', 'hello'] }],
  });
  st.nextStory = 2;
  st.nextScene = 1;
  st.nextScript = 1;
  const dat = serializeRoP6TheaterDat(st);
  assert.equal(dat, [
    ROP6_THEATER_DAT_MAGIC,
    'next_story=2',
    'next_scene=1',
    'next_script=1',
    'story=0|Zmlyc3Q=|0',
    'story=1|ZW1wdHk=|',
    'scene=0|czE=||0',
    'script=0|0|3|UHJpbnRUZXh0|2|MQ==,aGVsbG8=',
    '',
  ].join('\n'));
});

test('theater .dat: round-trip incl Korean titles + empty states', () => {
  const st = createRoP6TheaterState();
  st.stories.push({ idx: 5, title: '첫 이야기', scenes: [7, 8] });
  st.scenes.push({ idx: 7, title: '장면|파이프', desc: 'd,x', story: 5, scripts: [] });
  st.scenes.push({
    idx: 8, title: 's', desc: '', story: 5,
    scripts: [{ ri: 9, ci: 57, tag: 'SetBackground', params: ['a|b', 'c,d', ''] }],
  });
  st.nextStory = 6;
  st.nextScene = 9;
  st.nextScript = 10;
  const back = parseRoP6TheaterDat(serializeRoP6TheaterDat(st));
  assert.ok(back.state, back.refusal);
  assert.deepEqual(back.state.stories, st.stories);
  assert.deepEqual(back.state.scenes, st.scenes);
  assert.equal(back.state.nextStory, 6);
  assert.equal(back.state.nextScene, 9);
  assert.equal(back.state.nextScript, 10);
  const empty = parseRoP6TheaterDat(serializeRoP6TheaterDat(createRoP6TheaterState()));
  assert.ok(empty.state);
  assert.deepEqual(empty.state.stories, []);
});

test('theater .dat: refusals never throw', () => {
  assert.equal(parseRoP6TheaterDat('bogus\n').refusal, 'rop6-theater-dat-bad-magic');
  assert.equal(parseRoP6TheaterDat('').refusal, 'rop6-theater-dat-bad-magic');
  assert.equal(parseRoP6TheaterDat(`${ROP6_THEATER_DAT_MAGIC}\nnext_story=x\n`).refusal, 'rop6-theater-dat-bad-next-story');
  assert.equal(parseRoP6TheaterDat(`${ROP6_THEATER_DAT_MAGIC}\nstory=0|!!!|0\n`).refusal, 'rop6-theater-dat-bad-story');
  assert.equal(parseRoP6TheaterDat(`${ROP6_THEATER_DAT_MAGIC}\nscript=9|0|4||0|\n`).refusal, 'rop6-theater-dat-script-orphan');
  // Unknown keys are skipped (main-state precedent).
  const r = parseRoP6TheaterDat(`${ROP6_THEATER_DAT_MAGIC}\nfuture_key=1\nnext_story=3\n`);
  assert.ok(r.state);
  assert.equal(r.state.nextStory, 3);
});

// ---------------------------------------------------------- server goldens

test('theater composer: 47 sites in bridge order (probes 48/49/50)', () => {
  const sites = roP6TheaterComposer();
  assert.equal(sites.length, 47);
  const keys = sites.map((s) => s[0]);
  assert.deepEqual(keys.slice(0, 5), [
    '/theater/status', '/theater/mystory', '/theater/myscene', '/theater/unattachedScene', '/theater/expandSlot',
  ]);
  assert.equal(keys[22], '/theater/createscene');
  assert.equal(keys[40], '/theater/changeSceneScriptOrder');
  assert.deepEqual(keys.slice(41, 47), [
    '/theater/sceneScript/', '/theater/loadscene/', '/theater/loadstory/', '/theater/story/',
    '/theater', '/theaterboard',
  ]);
  // Site VAs ascend in composer order.
  for (let i = 1; i < sites.length; i += 1) {
    assert.ok(sites[i][1] > sites[i - 1][1], `site ${i} VA order`);
  }
  assert.equal(sites[0][1], 0x227f90);
  assert.equal(sites[46][1], 0x2286c8);
});

test('theater status golden: slots + counts + result_point, NO lists (TM correction)', () => {
  const { srv } = freshServer();
  assert.equal(
    srv.request('/theater/status'),
    '{"result_code":0,"message_desc":"","event_flag":0,"pass_fail_msg":"","pass_avail":1,'
    + '"story_slot_expandable":0,"story_slot_expand_count":0,"story_slot_count":0,"story_slot_max":100,'
    + '"story_slot_product_info":{"item_idx":-1,"item_price":0,"item_discount_percent":0},'
    + '"scene_slot_expandable":0,"scene_slot_expand_count":0,"scene_slot_count":0,"scene_slot_max":500,'
    + '"scene_slot_product_info":{"item_idx":-1,"item_price":0,"item_discount_percent":0},'
    + '"scene_total_count":0,"scene_total_max":500,'
    + '"archive_slot_count":0,"archive_slot_max":100,'
    + '"archive_slot_expandable_flag":0,"archive_slot_expand_count":0,'
    + '"archive_slot_expand_product_info":{"item_idx":-1,"item_price":0,"item_discount_percent":0},'
    + '"board_stories_idx":[],"result_point":777}',
  );
});

test('theater mystory/myscene/unattached goldens on empty state', () => {
  const { srv } = freshServer();
  assert.equal(
    srv.request('/theater/mystory'),
    '{"result_code":0,"message_desc":"","story_slot_expandable":0,"story_slot_expand_count":0,'
    + '"story_slot_count":0,"story_slot_max":100,'
    + '"story_slot_product_info":{"item_idx":-1,"item_price":0,"item_discount_percent":0},'
    + '"story_order":[],"board_stories_idx":[],"story":[]}',
  );
  assert.equal(
    srv.request('/theater/myscene'),
    '{"result_code":0,"message_desc":"","scene_slot_expandable":0,"scene_slot_expand_count":0,'
    + '"scene_slot_count":0,"scene_slot_max":500,'
    + '"scene_slot_product_info":{"item_idx":-1,"item_price":0,"item_discount_percent":0},'
    + '"scene_total_count":0,"scene_total_max":500,"scene_order":[],"scene":[]}',
  );
  assert.equal(srv.request('/theater/unattachedScene'), '{"result_code":0,"message_desc":"","scene":[]}');
});

test('theater CRUD goldens: create echoes the new item (not plain-OK)', () => {
  const { srv } = freshServer();
  assert.equal(
    srv.request('/theater/createstory', { st: 'my story' }),
    '{"result_code":0,"message_desc":"","story_slot_count":1,"story_slot_max":100,'
    + '"story":[{"idx":1,"scene_slot_count":0,"scene_slot_max":100,"title":"my story"}]}',
  );
  assert.equal(
    srv.request('/theater/createscene', { st: 'sc"1' }),
    '{"result_code":0,"message_desc":"","scene_slot_count":1,"scene_slot_max":500,'
    + '"scene_total_count":1,"scene_total_max":500,'
    + '"scene":[{"idx":1,"script_slot_count":0,"script_slot_max":500,"title":"sc\\"1","description":"","story_idx":-1,"story_title":""}]}',
  );
  // Empty/missing title -> invalid (str-A flag @0x245874).
  assert.equal(
    srv.request('/theater/createstory', { st: '' }),
    '{"result_code":1,"message_desc":"Invalid story title."}',
  );
  assert.equal(
    srv.request('/theater/createscene', {}),
    '{"result_code":1,"message_desc":"Invalid scene title."}',
  );
});

test('theater script goldens: insert echoes loadscene-minus-title/desc; modify/remove echo loadscene', () => {
  const { srv } = freshServer();
  srv.request('/theater/createscene', { st: 's' });
  const ins = srv.request('/theater/insertscript', { si: '1', ci: '3', p: '1,hi,0' });
  assert.ok(ins.startsWith('{"result_code":0,"message_desc":"","scene_idx":1,"script_slot_expandable":0'), ins);
  assert.ok(ins.includes('"script_slot_count":1'), ins);
  assert.ok(ins.includes('{"script_idx":1,"cmd_idx":3,"cmd_tag":"PrintText","param":["1","hi","0"]}'), ins);
  assert.ok(!ins.includes('"title"'), 'no title/desc in insert echo');
  const alias = srv.request('/theater/insertScript', { si: '1', ci: '31', p: '5' });
  assert.ok(alias.includes('"script_slot_count":2'), alias);
  const mod = srv.request('/theater/modifyScript', { si: '1', ri: '1', ci: '5', p: '9' });
  assert.ok(mod.includes(',"title":"s","'), 'modify echoes full loadscene');
  assert.ok(mod.includes('{"script_idx":1,"cmd_idx":5,"cmd_tag":"PrintDelayEnd","param":["9"]}'), mod);
  // sci/qry fallback addressing (chain @0x24d8b0-0x24d900).
  const mod2 = srv.request('/theater/modifyscript', { si: '1', qry: '2', ci: '6', p: '' });
  assert.ok(mod2.includes('{"script_idx":2,"cmd_idx":6,"cmd_tag":"TextWindowOff","param":[]}'), mod2);
  const rem = srv.request('/theater/removeScript', { si: '1', sci: '1' });
  assert.ok(rem.includes('"script_slot_count":1'), rem);
  assert.ok(rem.includes(',"title":"s","'), 'remove echoes full loadscene');
  assert.equal(
    srv.request('/theater/removeScript', { si: '1', ri: '1' }),
    '{"result_code":1,"message_desc":"Script not found."}',
  );
});

test('theater ci validation: 0 and 62+ rejected, 1..61 live (1-based)', () => {
  const { srv } = freshServer();
  srv.request('/theater/createscene', { st: 's' });
  for (const ci of ['0', '62', '63', '999']) {
    assert.equal(
      srv.request('/theater/insertscript', { si: '1', ci, p: '' }),
      '{"result_code":1,"message_desc":"Unsupported Theater command."}',
      `ci ${ci}`,
    );
  }
  // ci=1 admitted (entry[2] PrintSetting, len 12 @0x44e590 — the cbz leg
  // @0x24c5a0 never fires); ci=61 is the live CameraMove.
  const one = srv.request('/theater/insertscript', { si: '1', ci: '1', p: 'a' });
  assert.ok(one.includes('"cmd_tag":"PrintSetting"'), one);
  const sixty = srv.request('/theater/insertscript', { si: '1', ci: '61', p: 'a,b,c' });
  assert.ok(sixty.includes('"cmd_tag":"CameraMove"'), sixty);
  assert.equal(
    srv.request('/theater/insertscript', { si: '1', p: '' }),
    '{"result_code":1,"message_desc":"Invalid script command."}',
  );
  assert.equal(roP6TheaterFileTag(0), '');
  assert.equal(roP6TheaterFileTag(1), 'PrintSetting');
  assert.equal(roP6TheaterFileTag(61), 'CameraMove');
  assert.equal(roP6TheaterFileTag(62), '');
});

test('theater ints: zero-strip + i32 range (@0x1e5fbc grammar)', () => {
  const { srv } = freshServer();
  srv.request('/theater/createscene', { st: 's' });
  // Leading zeros strip before the 10-digit count (@0x1e6004-1c), so
  // zero-padded > 10-char inputs parse.
  const zp = srv.request('/theater/insertscript', { si: '01', ci: '0003', p: 'x' });
  assert.ok(zp.includes('"cmd_tag":"PrintText"'), zp);
  const zp2 = srv.request('/theater/insertscript', { si: '00000000001', ci: '3', p: '' });
  assert.ok(zp2.includes('"script_slot_count":2'), zp2);
  // Out-of-i32-range -> ERANGE (w1 = 0x22): positive bit31 (@0x1e6208),
  // > 10 significant digits, and lone '-' all fail the read.
  for (const si of ['9999999999', '2147483648', '00000000000000000001x', '-']) {
    assert.equal(
      srv.request('/theater/insertscript', { si, ci: '3', p: '' }),
      '{"result_code":1,"message_desc":"Invalid script command."}',
      `si ${si}`,
    );
  }
  // i32 edges: 2147483647 parses (then misses the scene), -2147483648 parses.
  assert.equal(
    srv.request('/theater/insertscript', { si: '2147483647', ci: '3', p: '' }),
    '{"result_code":1,"message_desc":"Scene not found."}',
  );
});

test('theater statics: 4201/4202A/4202B/4203 are byte-exact Korean literals', () => {
  const b = fs.readFileSync(BRIDGE);
  const statics = roP6TheaterStatics();
  assert.equal(statics['static:4201'], cstrAt(b, 0x12fa54, 256));
  assert.equal(statics['static:4202A'], cstrAt(b, 0x11d6dc, 256));
  assert.equal(statics['static:4202B'], cstrAt(b, 0x130375, 256));
  assert.equal(statics['static:4203'], cstrAt(b, 0x12aafd, 256));
  assert.ok(!statics['static:4201'].includes('product_id'), 'no invented fields');
  assert.ok(!statics['static:4202B'].includes('scene'), 'single literal only');
});

test('theater link goldens: one-story rule, dup, plain-OK', () => {
  const { srv } = freshServer();
  srv.request('/theater/createstory', { st: 'a' });
  srv.request('/theater/createstory', { st: 'b' });
  srv.request('/theater/createscene', { st: 's' });
  assert.equal(srv.request('/theater/insertStoryScene', { si: '1', qry: '1' }), '{"result_code":0,"message_desc":""}');
  assert.equal(
    srv.request('/theater/insertStoryScene', { si: '2', qry: '1' }),
    '{"result_code":1,"message_desc":"Scene is already linked."}',
  );
  assert.equal(srv.request('/theater/removeStoryScene', { si: '1', qry: '1' }), '{"result_code":0,"message_desc":""}');
  assert.equal(
    srv.request('/theater/removeStoryScene', { si: '1', qry: '1' }),
    '{"result_code":1,"message_desc":"Story/scene link not found."}',
  );
  assert.equal(
    srv.request('/theater/insertStoryScene', { si: '9', qry: '1' }),
    '{"result_code":1,"message_desc":"Story or scene not found."}',
  );
});

test('theater story golden: scene[] + scene_data[] (full loadscene bodies)', () => {
  const { st, srv } = freshServer();
  srv.request('/theater/createstory', { st: 'a' });
  srv.request('/theater/createscene', { st: 's' });
  srv.request('/theater/insertscript', { si: '1', ci: '3', p: 'x' });
  srv.request('/theater/insertStoryScene', { si: '1', qry: '1' });
  const a = srv.request('/theater/story/1');
  const b = srv.request('/theater/loadstory/1');
  assert.equal(a, b, '53/54 share @0x24b0e0');
  const p = JSON.parse(a);
  assert.equal(p.scene.length, 1);
  assert.equal(p.scene_data.length, 1);
  assert.equal(p.scene_data[0].scene_idx, 1);
  assert.equal(p.scene_data[0].script_json[0].cmd_tag, 'PrintText');
  assert.deepEqual(p.scene_order, [1]);
  assert.equal(st.stories.length, 1);
  assert.equal(srv.request('/theater/story/7'), '{"result_code":1,"message_desc":"Story not found."}');
  assert.equal(srv.request('/theater/story/'), '{"result_code":1,"message_desc":"Story not found."}');
});

test('theater order goldens: (move a after b), b=0 to front, a>=1 quirk', () => {
  const { srv } = freshServer();
  srv.request('/theater/createstory', { st: 'a' });
  srv.request('/theater/createstory', { st: 'b' });
  srv.request('/theater/createstory', { st: 'c' });
  // Stories are 1-based [1, 2, 3]; b = 0 ALWAYS means front (cbz w26 @0x249efc -> insert-at-begin).
  const moved = JSON.parse(srv.request('/theater/changeAuthorStoryOrder', { qry: '2|0' }));
  assert.equal(moved.result_code, 0);
  assert.deepEqual(moved.story_order, [2, 1, 3]);
  // (3 after 2) on [2,1,3] -> [2,3,1].
  const after = JSON.parse(srv.request('/theater/changeAuthorStoryOrder', { qry: '3|2' }));
  assert.deepEqual(after.story_order, [2, 3, 1]);
  // Move story 1 to front -> [1,2,3].
  const front = JSON.parse(srv.request('/theater/changeAuthorStoryOrder', { qry: '1|0' }));
  assert.deepEqual(front.story_order, [1, 2, 3]);
  // Id 0 is invalid on move source (a>=1 @0x24a544-548).
  assert.equal(
    srv.request('/theater/changeAuthorStoryOrder', { qry: '0|1' }),
    '{"result_code":1,"message_desc":"Invalid story order change."}',
  );
  // Malformed pairs + missing targets.
  for (const qry of ['1', '1|2|3', 'a|b', '1|1', '']) {
    assert.equal(
      JSON.parse(srv.request('/theater/changeAuthorStoryOrder', { qry })).result_code,
      1,
      `qry ${qry}`,
    );
  }
  assert.equal(
    srv.request('/theater/changeAuthorStoryOrder', { qry: '9|1' }),
    '{"result_code":1,"message_desc":"Story order target not found."}',
  );
  // Multi-pair chains apply in order: [1,2,3] -> (3 after 1) -> [1,3,2] -> (2 front) -> [2,1,3].
  const multi = JSON.parse(srv.request('/theater/changeAuthorStoryOrder', { qry: '3|1^2|0' }));
  assert.deepEqual(multi.story_order, [2, 1, 3]);
});

test('theater removes/modifies/clone echo goldens', () => {
  const { srv } = freshServer();
  srv.request('/theater/createstory', { st: 'a' });
  srv.request('/theater/createstory', { st: 'b' });
  srv.request('/theater/createscene', { st: 's' });
  srv.request('/theater/insertscript', { si: '1', ci: '3', p: 'x' });
  const modS = srv.request('/theater/modifyStory', { si: '1', st: 'a2' });
  assert.equal(modS, '{"result_code":0,"message_desc":"","story":[{"idx":1,"title":"a2"}]}');
  const modC = srv.request('/theater/modifyScene', { si: '1', st: 's2' });
  assert.equal(modC, '{"result_code":0,"message_desc":"","scene":[{"idx":1,"title":"s2"}]}');
  assert.equal(
    srv.request('/theater/modifyStory', { si: '1' }),
    '{"result_code":1,"message_desc":"Invalid story update."}',
  );
  // Clone ids must be >= 1 (cmp #1/b.lt @0x24699c); unparseable, < 1 and
  // duplicate ids share the DUP leg @0x246aa0; E_CLONE = missing qry.
  const DUP = '{"result_code":1,"message_desc":"Invalid or duplicate scene id."}';
  assert.equal(srv.request('/theater/cloneScene', { qry: '0' }), DUP);
  assert.equal(srv.request('/theater/cloneScene', { qry: 'x' }), DUP);
  assert.equal(
    srv.request('/theater/cloneScene', {}),
    '{"result_code":1,"message_desc":"Invalid scene clone request."}',
  );
  srv.request('/theater/createscene', { st: 't' });
  const clone = JSON.parse(srv.request('/theater/cloneScene', { qry: '2' }));
  assert.equal(clone.result_code, 0);
  assert.equal(clone.scene_slot_count, 3);
  assert.equal(clone.scene.length, 1, 'clone echoes the newly created clone (@B 0x246dd0..0x247168)');
  assert.equal(clone.scene[0].idx, 3);
  assert.equal(clone.scene[0].title, 't');
  assert.equal(srv.request('/theater/cloneScene', { qry: '2^2' }), DUP);
  const remS = JSON.parse(srv.request('/theater/removescene', { qry: '3' }));
  assert.equal(remS.result_code, 0);
  assert.deepEqual(remS.scene, [], 'remove echoes empty list');
  assert.deepEqual(remS.scene_order, [1, 2]);
  const remS2 = JSON.parse(srv.request('/theater/removescene', { qry: '2' }));
  assert.equal(remS2.result_code, 0);
  assert.deepEqual(remS2.scene_order, [1]);
  const remT = JSON.parse(srv.request('/theater/removestory', { qry: '2' }));
  assert.equal(remT.result_code, 0);
  assert.deepEqual(remT.story, []);
  assert.deepEqual(remT.story_order, [1]);
  assert.equal(
    srv.request('/theater/removestory', { qry: '9' }),
    '{"result_code":1,"message_desc":"Story not found."}',
  );
  assert.equal(
    srv.request('/theater/removestory', {}),
    '{"result_code":1,"message_desc":"Invalid story id."}',
  );
});

test('theater statics + catch-alls: all 45 routes + 2 catch-alls answer', () => {
  const { srv } = freshServer();
  const statics = roP6TheaterStatics();
  assert.equal(srv.request('/theater/expandSlot'), statics['static:4201']);
  for (const u of ['/theaterboard/all/9', '/theaterboard/mystory', '/theaterboard/playranking',
    '/theaterboard/likeranking', '/theaterboard/eventapplied']) {
    assert.equal(
      srv.request(u),
      '{"result_code":0,"message_desc":"","page_max_count":1,"best_entry_idx":[],"entries":[]}',
      u,
    );
  }
  const arch = '{"result_code":0,"message_desc":"","archive_slot_count":0,"archive_slot_max":100,'
    + '"archive_slot_expandable_flag":0,"archive_slot_expand_count":0,'
    + `"archive_slot_expand_product_info":${JSON.stringify({ item_idx: -1, item_price: 0, item_discount_percent: 0 })},`
    + '"entries":[]}';
  assert.equal(srv.request('/theaterboard/archives'), arch);
  assert.equal(srv.request('/theaterboard/uploads'), arch);
  assert.equal(srv.request('/theaterboard/storyData'), statics['static:4202B']);
  assert.equal(srv.request('/theaterboard/story'), statics['static:4202A']);
  for (const u of ['/theaterboard/archive', '/theaterboard/like', '/theaterboard/reportabuse',
    '/theaterboard/remove', '/theaterboard/rmarchive', '/theaterboard/updateArchive', '/theaterboard/play']) {
    assert.equal(srv.request(u), statics['static:4203'], u);
  }
  // Catch-alls (the /theaterboard site is unreachable — both give 9001).
  assert.equal(srv.request('/theater/bogus'), statics['static:9001']);
  assert.equal(srv.request('/theaterboard/bogus'), statics['static:9001']);
  assert.equal(srv.request('/nothing/here'), statics['static:9001']);
  // Board/game key disjointness: no false substring hits.
  assert.ok(srv.request('/theaterboard/story').includes('"result_code":4202'));
  assert.ok(srv.request('/theater/story/0').includes('Story not found'));
});

test('theater caps: story 100 / scene 500 / link 100 / script 500+5000', () => {
  const st = createRoP6TheaterState();
  for (let i = 1; i <= 100; i += 1) st.stories.push({ idx: i, title: `t${i}`, scenes: [] });
  st.nextStory = 101;
  const srv = createRoP6TheaterServer(st, {});
  assert.equal(
    srv.request('/theater/createstory', { st: 'overflow' }),
    '{"result_code":1,"message_desc":"No story slots are available."}',
  );
  const st2 = createRoP6TheaterState();
  st2.stories.push({ idx: 1, title: 'a', scenes: [] });
  for (let i = 1; i <= 100; i += 1) {
    st2.scenes.push({ idx: i, title: `s${i}`, desc: '', story: -1, scripts: [] });
  }
  st2.nextStory = 2;
  st2.nextScene = 101;
  const srv2 = createRoP6TheaterServer(st2, {});
  for (let i = 1; i <= 100; i += 1) {
    assert.equal(srv2.request('/theater/insertStoryScene', { si: '1', qry: String(i) }).slice(15, 16), '0', `link ${i}`);
  }
  st2.scenes.push({ idx: 101, title: 's101', desc: '', story: -1, scripts: [] });
  assert.equal(
    srv2.request('/theater/insertStoryScene', { si: '1', qry: '101' }),
    '{"result_code":1,"message_desc":"No story scene slots are available."}',
  );
  assert.ok(srv2.request('/theater/mystory').includes('"scene_slot_max":100'));
});

test('theater upload: validation legs + plain-OK + pending op 1', () => {
  const { st, srv } = freshServer();
  srv.request('/theater/createstory', { st: 'a' });
  assert.equal(
    srv.request('/theaterboard/uploadStory', { si: '1', st: 'a' }),
    '{"result_code":1,"message_desc":"Invalid story sharing data."}',
  );
  assert.equal(
    srv.request('/theaterboard/uploadStory', { si: '9', st: 'a', ss: 'n', sp: '0', ev: '0' }),
    '{"result_code":1,"message_desc":"Invalid story sharing data."}',
  );
  assert.equal(
    srv.request('/theaterboard/uploadStory', { si: '9', st: 'a', ss: roP6TheaterB64Str('n'), sp: '0', ev: '0' }),
    '{"result_code":1,"message_desc":"Story not found."}',
  );
  assert.equal(
    srv.request('/theaterboard/uploadStory', { si: '1', st: 'a', ss: roP6TheaterB64Str('notice'), sp: '1', ev: '0' }),
    '{"result_code":0,"message_desc":""}',
  );
  assert.equal(st.pending.length, 1);
  assert.equal(st.pending[0].op, 1);
  assert.equal(st.pending[0].name, 'a.theater');
  assert.ok(st.pending[0].payload.startsWith(`${ROP6_THEATER_BUNDLE_MAGIC}\n`), 'bundle payload');
  assert.ok(st.pending[0].payload.includes(`|${roP6TheaterB64Str('notice')}|`), 'decoded ss re-encoded once');
});

// ------------------------------------------------------------------ bundle

// Native goldens (P6-C40/TH-10): libmoderncity2_bridge.so from 회색도시2_64bit_v5.apk
// (ELF sha256 7f399476f0f546f7018d64d73df19e65e95ec338b78983ebceeba9eda0d72033) run
// under Unicorn. Exporter uploadStory @0x23f5f0 with only the HTTP param readers
// (@0x241130/@0x24128c/@0x2413fc) and libc/STL stubbed, text read at @0x24087c
// (x29-0xa0). Importer @0x243034 with libc/STL and the saver @0x244c38 stubbed.
// Every expectation below is a recorded native output.
const BM = ROP6_THEATER_BUNDLE_MAGIC;
const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
const b64raw = (s) => Buffer.from(s, 'latin1').toString('base64');
const bundleLines = (lines) => `${lines.join('\n')}\n`;
const BH = [BM, 'meta=QQ==|Qg==|0|0'];
const NATIVE_EX = `${BM}\nmeta=QQ==|Qg==|0|0\nscene_count=1\nscene=Uw==||1\nscript=3|3|LTE=,MA==,SGVsbG8=\nend\n`;
const NATIVE_EMPTY = `${BM}\nmeta=QQ==|Qg==|0|0\nscene_count=0\nend\n`;
const NATIVE_TWO = bundleLines([BM, `meta=${b64('공유제목')}|${b64('설명\n둘째줄')}|-1|7`, 'scene_count=2',
  `scene=${b64('장면1')}|${b64('')}|2`, `script=3|3|${['-1', '0', '안녕'].map(b64).join(',')}`, 'script=21|0|',
  `scene=${b64('S2')}|${b64('d')}|0`, 'end']);
const NATIVE_EXPORT = `${BM}\nmeta=6rO17Jyg7KCc66qp|7ISk66qFCuuRmOynuOykhA==|-1|7\nscene_count=2\nscene=7J6l66m0MQ==||3\nscript=3|3|LTE=,MA==,7JWI64WV\nscript=21|0|\nscript=61|2|,LHg=\nscene=UzI=|ZA==|0\nend\n`;
const NATIVE_REPLIES = {
  ok: 'OK\n회색극장 파일을 스토리 목록으로 가져왔습니다.',
  'save-failed': 'ERROR\n가져온 극장 파일을 저장하지 못했습니다.',
  'bad-size': 'ERROR\n파일이 비어 있거나 8 MiB 제한을 초과합니다.',
  'too-many-lines': 'ERROR\n극장 파일의 레코드 수가 제한을 초과합니다.',
  'bad-format': 'ERROR\n회색도시2 회색극장 파일 형식이 아닙니다.',
  'bad-meta': 'ERROR\n공유 정보가 손상되었습니다.',
  'bad-count': 'ERROR\n장면 수가 올바르지 않습니다.',
  'scene-truncated': 'ERROR\n장면 데이터가 중간에서 끊겼습니다.',
  'bad-scene': 'ERROR\n장면 정보가 손상되었습니다.',
  'script-truncated': 'ERROR\n스크립트 데이터가 중간에서 끊겼습니다.',
  'bad-script': 'ERROR\n스크립트 명령이 손상되었습니다.',
  'param-count': 'ERROR\n스크립트 인자 수가 일치하지 않습니다.',
  'bad-param': 'ERROR\n스크립트 인자가 손상되었습니다.',
  'too-many-scripts': 'ERROR\n스크립트 수가 제한을 초과합니다.',
  'no-end': 'ERROR\n파일 끝 표시가 없거나 데이터가 남아 있습니다.',
  'after-end': 'ERROR\n파일 끝에 알 수 없는 데이터가 있습니다.',
  'no-slots': 'ERROR\n로컬 극장 슬롯이 부족합니다.',
};

test('theater bundle: build reproduces the native exporter (uploadStory @0x23f5f0)', () => {
  const st = {
    scenes: [
      { idx: 3, title: 'S2', desc: 'd', story: 5, scripts: [] },
      {
        idx: 7, title: '장면1', desc: '', story: 5,
        scripts: [
          { ri: 11, ci: 3, tag: 'PrintText', params: ['-1', '0', '안녕'] },
          { ri: 12, ci: 21, tag: 'Delay', params: [] },
          { ri: 13, ci: 61, tag: 'CameraMove', params: ['', ',x'] },
        ],
      },
    ],
  };
  const story = { idx: 5, title: '로컬', scenes: [7, 99, 3] };
  assert.equal(
    buildRoP6TheaterBundle(st, story, { st: '공유제목', ss: '설명\n둘째줄', sp: -1, ev: 7 }),
    NATIVE_EXPORT,
  );
  const empty = { scenes: [] };
  assert.equal(
    buildRoP6TheaterBundle(empty, { scenes: [] }, { st: 'T', ss: 'x', sp: 0, ev: 0 }),
    `${BM}\nmeta=VA==|eA==|0|0\nscene_count=0\nend\n`,
  );
  assert.equal(
    buildRoP6TheaterBundle(empty, { scenes: [] }, { st: 'T', ss: 'x', sp: 200, ev: -5 }),
    `${BM}\nmeta=VA==|eA==|200|-5\nscene_count=0\nend\n`,
  );
  assert.ok(
    buildRoP6TheaterBundle(empty, { scenes: [] }, { st: 'T', ss: '', sp: 0, ev: 0 }).includes('\nmeta=VA==||0|0\n'),
  );
  st.scenes[1].scripts[2].ci = 62;
  assert.ok(buildRoP6TheaterBundle(st, story, { st: '공유제목', ss: '설명\n둘째줄', sp: -1, ev: 7 }).includes('\nscript=62|2|,LHg=\n'));
});

test('theater bundle: parse reproduces the native importer outcomes (@0x243034)', () => {
  assert.deepEqual(ROP6_THEATER_BUNDLE_REPLIES, NATIVE_REPLIES);
  const S1 = (line) => bundleLines([...BH, 'scene_count=1', 'scene=Uw==||1', line, 'end']);
  const many = (per) => {
    const L = [...BH, `scene_count=${per.length}`];
    for (const n of per) {
      L.push(`scene=Uw==||${n}`);
      for (let i = 0; i < n; i += 1) L.push('script=3|0|');
    }
    L.push('end');
    return bundleLines(L);
  };
  const T = NATIVE_TWO;
  const CASES = [
    ['native example', NATIVE_EX, 'ok'],
    ['old port export', `${BM}\nmeta=QQ==|Qg==|0|0\nscene_count=1\nscene=0|Uw==||0\nscript=0|0|3|UHJpbnRUZXh0|3|LTE=,MA==,SGVsbG8=\nend\n`, 'bad-scene'],
    ['ci62', NATIVE_EX.replace('script=3|', 'script=62|'), 'bad-script'],
    ['ci61', NATIVE_EX.replace('script=3|', 'script=61|'), 'ok'],
    ['ci0', NATIVE_EX.replace('script=3|', 'script=0|'), 'bad-script'],
    ['no scenes', NATIVE_EMPTY, 'ok'],
    ['8 MiB + 1', 'A'.repeat(0x800001), 'bad-size'],
    ['empty', '', 'bad-size'],
    ['crlf', NATIVE_EX.replace(/\n/g, '\r\n'), 'ok'],
    ['missing end', NATIVE_EX.replace('end\n', ''), 'no-end'],
    ['duplicate end', `${NATIVE_EX}end\n`, 'after-end'],
    ['data after end', `${NATIVE_EX}alien=123\n`, 'after-end'],
    ['blank before meta', NATIVE_EX.replace('meta=', '\nmeta='), 'bad-format'],
    ['unknown before meta', NATIVE_EX.replace('meta=', 'alien=123\nmeta='), 'bad-format'],
    ['eleven params', NATIVE_EX.replace('script=3|3|LTE=,MA==,SGVsbG8=', `script=3|11|${Array(11).fill('QQ==').join(',')}`), 'bad-script'],
    ['two scenes', T, 'ok'],
    ['no final LF', T.slice(0, -1), 'ok'],
    ['blank lines after end', `${T}\n\n`, 'ok'],
    ['n=0 with value', T.replace('script=21|0|', 'script=21|0|QQ=='), 'param-count'],
    ['n=1 empty value', T.replace('script=21|0|', 'script=21|1|'), 'ok'],
    ['empty middle param', T.replace('script=21|0|', 'script=21|3|QQ==,,QQ=='), 'ok'],
    ['scene 2 fields', T.replace(`scene=${b64('S2')}|${b64('d')}|0`, `scene=${b64('S2')}|0`), 'bad-scene'],
    ['scene_count too small', T.replace('scene_count=2', 'scene_count=1'), 'no-end'],
    ['scene_count too big', T.replace('scene_count=2', 'scene_count=3'), 'scene-truncated'],
    ['scene_count 101', T.replace('scene_count=2', 'scene_count=101'), 'bad-count'],
    ['scene_count -1', T.replace('scene_count=2', 'scene_count=-1'), 'bad-count'],
    ['scene_count +2', T.replace('scene_count=2', 'scene_count=+2'), 'bad-count'],
    ['scene_count 02', T.replace('scene_count=2', 'scene_count=02'), 'ok'],
    ['500 scripts', bundleLines([...BH, 'scene_count=1', 'scene=Uw==||500', ...Array(500).fill('script=3|0|'), 'end']), 'ok'],
    ['501 scripts', bundleLines([...BH, 'scene_count=1', 'scene=Uw==||501', ...Array(501).fill('script=3|0|'), 'end']), 'bad-scene'],
    ['empty scene title', T.replace(`scene=${b64('S2')}`, 'scene='), 'bad-scene'],
    ['empty meta title', T.replace(`meta=${b64('공유제목')}`, 'meta='), 'bad-meta'],
    ['empty meta desc', T.replace(`|${b64('설명\n둘째줄')}|`, '||'), 'ok'],
    ['title tab', T.replace(b64('S2'), b64('S\t2')), 'bad-scene'],
    ['title 240', T.replace(b64('S2'), b64('a'.repeat(240))), 'ok'],
    ['title 241', T.replace(b64('S2'), b64('a'.repeat(241))), 'bad-scene'],
    ['desc NUL', T.replace(`|${b64('d')}|`, `|${b64raw('d\0e')}|`), 'bad-scene'],
    ['non-canonical b64', T.replace(b64('S2'), 'UzN='), 'bad-scene'],
    ['sp -2', T.replace('|-1|7', '|-2|7'), 'bad-meta'],
    ['sp 100', T.replace('|-1|7', '|100|7'), 'ok'],
    ['sp 101', T.replace('|-1|7', '|101|7'), 'bad-meta'],
    ['ev -1', T.replace('|-1|7', '|-1|-1'), 'bad-meta'],
    ['meta 3 fields', T.replace('|-1|7', '|-1'), 'bad-meta'],
    ['param 8193 B', T.replace('script=21|0|', `script=21|1|${b64('a'.repeat(8193))}`), 'bad-param'],
    ['param 8192 B', T.replace('script=21|0|', `script=21|1|${b64('a'.repeat(8192))}`), 'ok'],
    ['BOM', `\ufeff${T}`, 'bad-format'],
    ['magic + space', T.replace(BM, `${BM} `), 'bad-format'],
    ['ci -1', T.replace('script=21|', 'script=-1|'), 'bad-script'],
    ['5108 lines', NATIVE_EMPTY + '\n'.repeat(5104), 'ok'],
    ['5109 lines', NATIVE_EMPTY + '\n'.repeat(5105), 'too-many-lines'],
    ['5000 scripts', many(Array(10).fill(500)), 'ok'],
    ['5001 scripts', many([...Array(10).fill(500), 1]), 'too-many-scripts'],
    ['3 lines', bundleLines([...BH, 'scene_count=0']), 'bad-format'],
    ['3 lines no LF', `${BM}\nmeta=QQ==|Qg==|0|0\nscene_count=0`, 'bad-format'],
    ['end\\r\\r', NATIVE_EMPTY.replace('end\n', 'end\r\r\n'), 'no-end'],
    ['lone \\r after end', `${NATIVE_EMPTY}\r\n`, 'ok'],
    ['space after end', `${NATIVE_EMPTY} \n`, 'after-end'],
    ['ev int32 max', NATIVE_EMPTY.replace('|0|0', '|0|2147483647'), 'ok'],
    ['ev int32 over', NATIVE_EMPTY.replace('|0|0', '|0|2147483648'), 'bad-meta'],
    ['sp -0', NATIVE_EMPTY.replace('|0|0', '|-0|0'), 'ok'],
    ['sp space', NATIVE_EMPTY.replace('|0|0', '| 0|0'), 'bad-meta'],
    ['scenex=', bundleLines([...BH, 'scene_count=1', 'scenex=Uw==||0', 'end']), 'scene-truncated'],
    ['scripts=', S1('scripts=3|0|'), 'script-truncated'],
    ['blank before end', bundleLines([...BH, 'scene_count=0', '', 'end']), 'no-end'],
    ['bare meta line', bundleLines([BM, 'meta', 'scene_count=0', 'end']), 'bad-format'],
    ['empty scene_count', bundleLines([...BH, 'scene_count=', 'end']), 'bad-count'],
    ['scenecount=', bundleLines([...BH, 'scenecount=0', 'end']), 'bad-format'],
    ['bad meta + no count', bundleLines([BM, 'meta=@@', 'x', 'end']), 'bad-format'],
    ['ci61 n0', S1('script=61|0|'), 'ok'],
    ['n -1', S1('script=3|-1|'), 'bad-script'],
    ['n2 one value', S1('script=3|2|QQ=='), 'param-count'],
    ['param bad b64', S1('script=3|1|QQ='), 'bad-param'],
    ['param bad utf8', S1(`script=3|1|${b64raw('\xff')}`), 'bad-param'],
    ['param NUL', S1(`script=3|1|${b64raw('a\0')}`), 'bad-param'],
    ['param newline', S1(`script=3|1|${b64('a\nb')}`), 'ok'],
    ['script 4 fields', S1('script=3|0||'), 'bad-script'],
    ['desc 32769 B', bundleLines([...BH, 'scene_count=1', `scene=Uw==|${b64('a'.repeat(32769))}|0`, 'end']), 'bad-scene'],
    ['desc 32768 B', bundleLines([...BH, 'scene_count=1', `scene=Uw==|${b64('a'.repeat(32768))}|0`, 'end']), 'ok'],
    ['title DEL', bundleLines([...BH, 'scene_count=1', `scene=${b64raw('a\x7f')}||0`, 'end']), 'bad-scene'],
    ['title 240 B Korean', bundleLines([...BH, 'scene_count=1', `scene=${b64('가'.repeat(80))}||0`, 'end']), 'ok'],
    ['title 243 B Korean', bundleLines([...BH, 'scene_count=1', `scene=${b64('가'.repeat(81))}||0`, 'end']), 'bad-scene'],
    ['meta title 241', NATIVE_EMPTY.replace('meta=QQ==', `meta=${b64('a'.repeat(241))}`), 'bad-meta'],
  ];
  for (const [name, input, key] of CASES) {
    const r = parseRoP6TheaterBundle(input);
    if (key === 'ok') {
      assert.ok(r.bundle, `${name}: expected ok, got ${r.refusal}`);
      assert.equal(r.reply, undefined, `${name}: ok has no reply`);
    } else {
      assert.deepEqual(r, { refusal: `rop6-theater-bundle-${key}`, reply: NATIVE_REPLIES[key] }, name);
    }
  }
  assert.deepEqual(parseRoP6TheaterBundle(NATIVE_EX).bundle, {
    meta: { st: 'A', ss: 'B', sp: 0, ev: 0 },
    scenes: [{ title: 'S', desc: '', scripts: [{ ci: 3, tag: 'PrintText', params: ['-1', '0', 'Hello'] }] }],
  });
  assert.deepEqual(parseRoP6TheaterBundle(NATIVE_EXPORT).bundle, {
    meta: { st: '공유제목', ss: '설명\n둘째줄', sp: -1, ev: 7 },
    scenes: [
      {
        title: '장면1', desc: '',
        scripts: [
          { ci: 3, tag: 'PrintText', params: ['-1', '0', '안녕'] },
          { ci: 21, tag: 'Delay', params: [] },
          { ci: 61, tag: 'CameraMove', params: ['', ',x'] },
        ],
      },
      { title: 'S2', desc: 'd', scripts: [] },
    ],
  });
  assert.deepEqual(parseRoP6TheaterBundle(NATIVE_TWO.replace('script=21|0|', 'script=21|1|')).bundle.scenes[0].scripts[1].params, ['']);
  assert.deepEqual(parseRoP6TheaterBundle(T.replace('script=21|0|', 'script=21|3|QQ==,,QQ==')).bundle.scenes[0].scripts[1].params, ['A', '', 'A']);
  assert.deepEqual(parseRoP6TheaterBundle(S1(`script=3|1|${b64('a\nb')}`)).bundle.scenes[0].scripts[0].params, ['a\nb']);
  assert.equal(parseRoP6TheaterBundle(NATIVE_EX.replace('script=3|', 'script=61|')).bundle.scenes[0].scripts[0].tag, 'CameraMove');
});

test('theater pending packet: op u8 + len u32LE + name + payload', () => {
  const pkt = encodeRoP6TheaterPending(1, 'a.theater', 'PAY');
  assert.equal(pkt[0], 1);
  assert.equal(pkt[1] | (pkt[2] << 8) | (pkt[3] << 16) | (pkt[4] << 24), 3);
  assert.equal(Buffer.from(pkt.subarray(5, 14)).toString('utf8'), 'a.theater');
  assert.equal(pkt[14], 0);
  assert.equal(Buffer.from(pkt.subarray(15)).toString('utf8'), 'PAY');
});

test('theater bundle: a server-authored story exports to a native-valid bundle and re-imports', () => {
  const { st, srv } = freshServer();
  srv.request('/theater/createstory', { st: '이야기' });
  srv.request('/theater/createscene', { st: '첫 장면' });
  srv.request('/theater/createscene', { st: '둘째' });
  srv.request('/theater/insertscript', { si: '1', ci: '3', p: '-1,0,안녕' });
  srv.request('/theater/insertscript', { si: '2', ci: '21', p: '' });
  srv.request('/theater/insertStoryScene', { si: '1', qry: '2' });
  srv.request('/theater/insertStoryScene', { si: '1', qry: '1' });
  const text = buildRoP6TheaterBundle(st, st.stories[0], { st: '공유', ss: '', sp: 0, ev: 0 });
  assert.equal(text, `${BM}\nmeta=${b64('공유')}||0|0\nscene_count=2\nscene=${b64('둘째')}||1\nscript=21|0|\nscene=${b64('첫 장면')}||1\nscript=3|3|LTE=,MA==,7JWI64WV\nend\n`);
  const p = parseRoP6TheaterBundle(text);
  assert.ok(p.bundle, p.refusal);
  const st2 = createRoP6TheaterState();
  assert.deepEqual(importIntoRoP6TheaterState(st2, p.bundle), { storyIdx: 1, sceneIdxs: [1, 2] });
  assert.deepEqual(
    st2.scenes.map((s) => [s.title, s.story, s.scripts.map((r) => [r.ri, r.ci, r.tag, r.params])]),
    [['둘째', 1, [[1, 21, 'Delay', []]]], ['첫 장면', 1, [[2, 3, 'PrintText', ['-1', '0', '안녕']]]]],
  );
});

test('theater bundle: import gives fresh ids and refuses atomically past the native slot caps (@0x243c20-0x243f24)', () => {
  const IMPORT_TWO = bundleLines([BM, 'meta=VA==|eA==|0|0', 'scene_count=2', 'scene=UzE=|ZA==|2',
    'script=3|1|QQ==', 'script=22|0|', 'scene=UzI=||1', 'script=61|0|', 'end']);
  const two = parseRoP6TheaterBundle(IMPORT_TWO).bundle;

  const st = createRoP6TheaterState();
  st.nextStory = 7;
  st.nextScene = 20;
  st.nextScript = 300;
  assert.deepEqual(importIntoRoP6TheaterState(st, two), { storyIdx: 7, sceneIdxs: [20, 21] });
  assert.deepEqual(st.stories, [{ idx: 7, title: 'T', scenes: [20, 21] }]);
  assert.deepEqual(st.scenes, [
    {
      idx: 20, title: 'S1', desc: 'd', story: 7,
      scripts: [{ ri: 300, ci: 3, tag: 'PrintText', params: ['A'] }, { ri: 301, ci: 22, tag: 'DelaySecond', params: [] }],
    },
    { idx: 21, title: 'S2', desc: '', story: 7, scripts: [{ ri: 302, ci: 61, tag: 'CameraMove', params: [] }] },
  ]);
  assert.deepEqual([st.nextStory, st.nextScene, st.nextScript], [8, 22, 303]);

  const mkScript = (i) => ({ ri: i, ci: 3, tag: 'PrintText', params: [] });
  const seed = ({ stories = 0, scenes = 0, sceneScripts = 0, nextStory = 1, nextScene = 1, nextScript = 1 }) => {
    const s = createRoP6TheaterState();
    for (let i = 0; i < stories; i += 1) s.stories.push({ idx: i, title: 'x', scenes: [] });
    for (let i = 0; i < scenes; i += 1) s.scenes.push({ idx: i, title: 'x', desc: '', story: 0, scripts: [] });
    if (sceneScripts) {
      const scripts = [];
      for (let i = 0; i < sceneScripts; i += 1) scripts.push(mkScript(i));
      s.scenes.push({ idx: 0, title: 'x', desc: '', story: 0, scripts });
    }
    s.nextStory = nextStory;
    s.nextScene = nextScene;
    s.nextScript = nextScript;
    return s;
  };

  const ok = [
    ['99 stories', seed({ stories: 99 })],
    ['498 scenes', seed({ scenes: 498 })],
    ['1 scene with 4997 scripts', seed({ sceneScripts: 4997 })],
  ];
  for (const [name, s] of ok) {
    const r = importIntoRoP6TheaterState(s, two);
    assert.ok(r.storyIdx !== undefined, `${name}: expected ok, got ${r.refusal}`);
  }
  assert.equal(importIntoRoP6TheaterState(seed({ nextStory: 1000000 }), two).storyIdx, 1000000);
  assert.deepEqual(importIntoRoP6TheaterState(seed({ nextScene: 999999 }), two).sceneIdxs, [999999, 1000000]);
  assert.deepEqual(
    importIntoRoP6TheaterState(seed({ nextScript: 999998 }), two).sceneIdxs,
    [1, 2],
  );
  const ris = seed({ nextScript: 999998 });
  importIntoRoP6TheaterState(ris, two);
  assert.deepEqual(ris.scenes.map((s) => s.scripts.map((r) => r.ri)), [[999998, 999999], [1000000]]);

  const refused = [
    ['100 stories', seed({ stories: 100 })],
    ['499 scenes', seed({ scenes: 499 })],
    ['1 scene with 4998 scripts', seed({ sceneScripts: 4998 })],
    ['nextStory 1000001', seed({ nextStory: 1000001 })],
    ['nextScene 1000000', seed({ nextScene: 1000000 })],
    ['nextScript 999999', seed({ nextScript: 999999 })],
  ];
  for (const [name, s] of refused) {
    const before = structuredClone(s);
    assert.deepEqual(
      importIntoRoP6TheaterState(s, two),
      { refusal: 'rop6-theater-bundle-no-slots', reply: NATIVE_REPLIES['no-slots'] },
      name,
    );
    assert.deepEqual(s, before, `${name}: state must be untouched`);
  }
});

test('theater bundle: raw file bytes parse like the native buffer', () => {
  const bytes = new TextEncoder().encode(NATIVE_EX);
  const fromStr = parseRoP6TheaterBundle(NATIVE_EX);
  assert.deepEqual(parseRoP6TheaterBundle(bytes), fromStr);
  assert.deepEqual(parseRoP6TheaterBundle(bytes.buffer), fromStr);
  assert.deepEqual(parseRoP6TheaterBundle(Uint8Array.of(0xef, 0xbb, 0xbf, ...bytes)), {
    refusal: 'rop6-theater-bundle-bad-format',
    reply: NATIVE_REPLIES['bad-format'],
  });
  assert.deepEqual(parseRoP6TheaterBundle(new Uint8Array(0)), {
    refusal: 'rop6-theater-bundle-bad-size',
    reply: NATIVE_REPLIES['bad-size'],
  });
  assert.deepEqual(parseRoP6TheaterBundle(new Uint8Array(0x800001)), {
    refusal: 'rop6-theater-bundle-bad-size',
    reply: NATIVE_REPLIES['bad-size'],
  });
  assert.deepEqual(parseRoP6TheaterBundle(42), { refusal: 'rop6-theater-bundle-bad-input' });
  assert.equal(roP6TheaterBundleByteLength('가a'), 4);
});

// --------------------------------------------------------------------- play

test('theater play: 61 rows match the op table + arity/waits', () => {
  const rows = roP6TheaterPlayOps();
  assert.equal(rows.length, 61);
  for (const r of rows) {
    assert.equal(r.name, ROP6_THEATER_OPS[r.ci - 1], `ci ${r.ci} name`);
  }
  assert.equal(roP6TheaterPlayOp(3).event, 'talk');
  assert.equal(roP6TheaterPlayOp(3).wait, 'print');
  assert.equal(roP6TheaterPlayOp(21).wait, 'ticks');
  assert.equal(roP6TheaterPlayOp(22).wait, 'ticks');
  // Arities are the Lua formals, exactly (cmd.m2t function lines).
  assert.equal(roP6TheaterPlayOp(12).arity, 0, 'CameraCenter()');
  assert.equal(roP6TheaterPlayOp(26).arity, 4, 'CharacterShake(a,b,c,d)');
  assert.equal(roP6TheaterPlayOp(34).arity, 3, 'ScreenFocuslines(a,b,c)');
  assert.equal(roP6TheaterPlayOp(40).arity, 1, 'ScreenFrame(a)');
  assert.equal(roP6TheaterPlayOp(48).arity, 7, 'EffectSpritePlay(a..g)');
  assert.equal(roP6TheaterPlayOp(1).name, 'PrintSetting');
  assert.equal(roP6TheaterPlayOp(61).name, 'CameraMove');
  assert.equal(roP6TheaterPlayOp(0), null);
  assert.equal(roP6TheaterPlayOp(62), null);
  // Params pass through untouched (zero empty-compares in the Lua);
  // missing params read '' (tonumber-equivalent to Lua nil).
  assert.deepEqual(roP6TheaterPlayExpand({ ri: 0, ci: 14, params: ['', '', '', ''] }).event.args, ['', '', '', '']);
  assert.deepEqual(roP6TheaterPlayExpand({ ri: 0, ci: 44, params: ['x'] }).event.args, ['x', '', '', '', '', '']);
  assert.equal(roP6TheaterPlayExpand({ ri: 0, ci: 61, params: [] }).event.t, 'camMoveFree');
  assert.equal(roP6TheaterPlayExpand({ ri: 0, ci: 62 }).refusal, 'rop6-theater-play-bad-ci');
  assert.equal(roP6TheaterPlayExpand({ ri: 0, ci: 99 }).refusal, 'rop6-theater-play-bad-ci');
});

test('theater play: talk waits for tap, delay counts ticks, then end', () => {
  const play = createRoP6TheaterPlay([
    { ri: 0, ci: 3, tag: 'PrintText', params: ['1', 'hello', '0'] },
    { ri: 1, ci: 21, tag: 'Delay', params: ['2'] },
    { ri: 2, ci: 57, tag: 'SetBackground', params: ['bg1', ''] },
  ]);
  const s1 = play.step();
  assert.equal(s1.length, 1);
  assert.equal(s1[0].t, 'talk');
  assert.deepEqual(play.waiting, { kind: 'print', ci: 3, ri: 0 });
  assert.deepEqual(play.step(), [], 'print wait blocks');
  assert.equal(play.tap()[0].t, 'printAdvance');
  const s2 = play.step();
  assert.equal(s2[0].t, 'delay');
  assert.equal(play.waiting.kind, 'ticks');
  assert.deepEqual(play.step(), []);
  const s4 = play.step();
  assert.equal(s4[0].t, 'bg');
  assert.equal(play.finished, true);
});

// -------------------------------------------------------------- author loop

function tapCenter(t, name) {
  const r = t.touchRect(name);
  assert.ok(r, `rect ${name}`);
  return t.tap(r.x + r.w / 2, r.y + r.h / 2);
}

function tapRow(t, name, tplName, listName, row) {
  const r = t.itemRect(tplName, listName, row);
  const touch = t.touchRect(name);
  assert.ok(r && touch, `row rect ${name}#${row}`);
  // x from the template touch control, y from the stamped row band.
  return t.tap(touch.x + touch.w / 2, r.y + r.h / 2);
}

/** Run `n` guest ticks (the container eases toward alignTarget). */
function ticks(t, n) {
  for (let i = 0; i < n; i += 1) t.tick();
}

/** Plan the active screen after syncing `S.list` from the container. */
function planScreen(t) {
  t.listView();
  return planRoP6TheaterScreen(t.state, t.mounted);
}

function mountUi() {
  const { info, blobs } = loadStagedTheater();
  const st = createRoP6TheaterState();
  const srv = createRoP6TheaterServer(st, {
    buildBundle: (state, story, meta) => buildRoP6TheaterBundle(state, story, meta),
  });
  const t = mountRoP6Theater({
    blobs, infoBytes: info, server: srv, play: { createRoP6TheaterPlay },
    tables: loadTheaterTables(), gate: ROP6_THEATER_GATE_OPEN,
  });
  return { st, srv, t };
}

test('theater UI loop: enter -> author story+scene+link+script -> play -> back -> exit', () => {
  const { st, t } = mountUi();
  // Entry: code 50 -> form 43.
  const status = JSON.parse(t.enter());
  assert.equal(status.result_code, 0);
  assert.equal(t.state.screen, 43);
  assert.equal(t.state.stories.length, 0);
  // Story create via the row Create slot + NameEdit popup.
  let r = tapRow(t, 'm_pnlStoryItem_Touch_CreateBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0);
  assert.equal(r.intent, 'theater-popup-open');
  assert.equal(t.state.popup.form, 50);
  r = tapCenter(t, 'm_pnlTouch_CreateBtn');
  // Empty text -> server refuses, popup still closes (device posts the
  // request and reads result_code; the port mirrors the post).
  assert.equal(r.intent, 'theater-name-confirm');
  assert.equal(t.state.lastResult, 1);
  tapRow(t, 'm_pnlStoryItem_Touch_CreateBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0);
  const rc = t.touchRect('m_pnlTouch_CreateBtn');
  r = t.tap(rc.x + rc.w / 2, rc.y + rc.h / 2, 'my play');
  assert.equal(r.intent, 'theater-name-confirm');
  assert.equal(t.state.lastResult, 0);
  assert.equal(t.state.stories.length, 1);
  assert.equal(st.stories[0].title, 'my play');
  // Scene tab -> scene create the same way.
  r = tapCenter(t, 'm_pnlBottomBar_Touch_SceneBtn');
  assert.equal(r.intent, 'theater-tab');
  assert.equal(t.state.screen, 44);
  tapRow(t, 'm_pnlSceneItem_Touch_CreateBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0);
  const rc2 = t.touchRect('m_pnlTouch_CreateBtn');
  t.tap(rc2.x + rc2.w / 2, rc2.y + rc2.h / 2, 'scene one');
  assert.equal(t.state.scenes.length, 1);
  // Back to stories, open the story (row Edit slot) -> form 48.
  tapCenter(t, 'm_pnlBottomBar_Touch_StartBtn');
  r = tapRow(t, 'm_pnlStoryItem_Touch_EditBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0);
  assert.equal(r.intent, 'theater-open-story');
  assert.equal(t.state.screen, 48);
  assert.equal(t.state.storyDetail.scene.length, 0);
  // Add -> link picker (49), select the unattached scene, confirm.
  r = tapRow(t, 'm_pnlSceneItem_Touch_AddBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0);
  assert.equal(r.intent, 'theater-link-open');
  assert.equal(t.state.screen, 49);
  assert.equal(t.state.unattached.length, 1);
  r = tapRow(t, 'm_pnlSceneItem_Touch_SelectBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0);
  assert.equal(r.intent, 'theater-select');
  r = tapCenter(t, 'm_pnlTopBar_Touch_ConfirmBtn');
  assert.equal(r.intent, 'theater-link-confirm');
  assert.equal(t.state.screen, 48);
  assert.equal(t.state.storyDetail.scene.length, 1);
  // Open the scene editor (54) via the linked row, author BG first, then Talk.
  r = tapRow(t, 'm_pnlSceneItem_Touch_EditBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0);
  assert.equal(r.intent, 'theater-open-scene');
  assert.equal(t.state.screen, 54);
  r = tapCenter(t, 'm_pnlBottomBar_Touch_BGBtn');
  assert.equal(r.intent, 'theater-script-new');
  assert.equal(t.state.screen, 55);
  t.tick();
  assert.deepEqual(t.setDraft(57, ['407', '0']), { content: 1, complete: true });
  r = tapCenter(t, 'm_pnlTouch_ConfirmBtn');
  assert.equal(r.intent, 'theater-script-confirm');
  for (let i = 0; i < 3; i += 1) t.tick();
  assert.equal(t.state.screen, 54);
  r = tapCenter(t, 'm_pnlBottomBar_Touch_TalkBtn');
  assert.equal(r.intent, 'theater-script-new');
  assert.equal(t.state.screen, 55);
  t.tick();
  assert.deepEqual(t.setDraft(3, ['1', '-1', 'hello theater']), { content: 23, complete: true });
  r = tapCenter(t, 'm_pnlTouch_ConfirmBtn');
  assert.equal(r.intent, 'theater-script-confirm');
  for (let i = 0; i < 3; i += 1) t.tick();
  assert.equal(t.state.screen, 54);
  assert.equal(t.state.scripts.length, 2);
  assert.equal(t.state.scripts[1].cmd_tag, 'PrintText');
  // Test-play the scene: talk event, 1 tap advances and ends -> back to 54.
  r = tapCenter(t, 'm_pnlTouch_TestPlayBtn');
  assert.equal(r.intent, 'theater-play-start');
  assert.equal(t.state.screen, 'play');
  r = t.tap(640, 384);
  assert.equal(r.intent, 'theater-play-end');
  assert.equal(r.events[0].t, 'printAdvance');
  assert.equal(t.state.screen, 54);
  // Back out to stories, play the whole story, then exit theater.
  t.back();
  assert.equal(t.state.screen, 48);
  t.back();
  assert.equal(t.state.screen, 43);
  r = tapRow(t, 'm_pnlStoryItem_Touch_PlayBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0);
  assert.equal(r.intent, 'theater-play-start');
  r = t.tap(640, 384);
  assert.equal(r.intent, 'theater-play-end');
  r = tapCenter(t, 'm_pnlTopBar_Touch_CancelBtn');
  assert.equal(r.intent, 'theater-exit');
  assert.equal(t.state.screen, 0);
});

// ------------------------------------------------------------------ paint

test('theater paint: overlay modes 0..3 -> sets, 4+ refused', () => {
  assert.deepEqual(planRoP6TheaterMapOverlay(0), { mode: 0, set: 465 });
  assert.deepEqual(planRoP6TheaterMapOverlay(2), { mode: 2, set: 466 });
  assert.deepEqual(planRoP6TheaterMapOverlay(3), { mode: 3, set: 467 });
  assert.equal(planRoP6TheaterMapOverlay(4).set, 0);
  assert.equal(planRoP6TheaterMapOverlay(4).refusal, 'rop6-theater-overlay-mode');
  assert.equal(planRoP6TheaterMapOverlay(7).set, 0);
});

test('theater paint: list plans stamp rows at template pitch', () => {
  const rows = planRoP6TheaterList({
    items: [{ idx: 5, title: 'a' }, { idx: 6, title: 'b' }],
    listRect: { x: 51, y: 89, w: 1135, h: 575 },
    tplRect: { x: 51, y: 89, w: 1135, h: 154 },
    selected: new Set([6]),
  });
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0].rect, { x: 51, y: 89, w: 1135, h: 154 });
  assert.deepEqual(rows[1].rect, { x: 51, y: 243, w: 1135, h: 154 });
  assert.equal(rows[0].index, '1');
  assert.equal(rows[1].selected, true);
  assert.equal(rows[0].selected, false);
  assert.deepEqual(rows[0].clip, { x: 51, y: 89, w: 1135, h: 575 });
  // The 45/46 stamp keeps the template pitch but the native list clip ends
  // the rows: a 5th row starting past the clip bottom is dropped, and row 3
  // (starting at y 551) is cut at the list bottom 664 -> h 113.
  const five = planRoP6TheaterList({
    items: Array.from({ length: 5 }, (_, i) => ({ idx: i, title: `t${i}` })),
    listRect: { x: 51, y: 89, w: 1135, h: 575 },
    tplRect: { x: 51, y: 89, w: 1135, h: 154 },
    selected: new Set(),
  });
  assert.equal(five.length, 4);
  assert.deepEqual(five[3].full, { x: 51, y: 551, w: 1135, h: 154 });
  assert.deepEqual(five[3].rect, { x: 51, y: 551, w: 1135, h: 113 });
  assert.equal(five[3].index, '4');
});

// ------------------------------------------------------ P6-C36 list geom

test('theater paint: list geometry is the anchored native tree (43/44/48/49/54)', () => {
  const { t } = mountUi();
  const R = (o) => ({ x: o.x, y: o.y, w: o.w, h: o.h });
  for (const id of [43, 44, 48, 49, 54]) {
    const g = roP6TheaterListGeom(t.mounted.get(id), id);
    assert.ok(g, `geom ${id}`);
    assert.deepEqual(R(g.list), { x: 51, y: 89, w: 1134, h: 574 }, `list ${id}`);
    assert.deepEqual(R(g.bar.frame), { x: 1199, y: 89, w: 24, h: 574 }, `bar frame ${id}`);
    assert.deepEqual(R(g.bar.body), { x: 1199, y: 95, w: 24, h: 562 }, `bar body ${id}`);
    assert.deepEqual(R(g.bar.thumb), { x: 1203, y: 95, w: 14, h: 562 }, `bar thumb ${id}`);
    assert.equal(g.bar.track, 562, `bar track ${id}`);
    // Same object on a second call (per-mount cache).
    assert.equal(roP6TheaterListGeom(t.mounted.get(id), id), g, `cache ${id}`);
  }
  const base = { x: 0, y: 0, w: 1134, h: 154 };
  assert.deepEqual(roP6TheaterListGeom(t.mounted.get(43), 43).templates.get('m_pnlStoryItemBase').rel, base);
  for (const id of [44, 48, 49]) {
    const g = roP6TheaterListGeom(t.mounted.get(id), id);
    assert.deepEqual(g.templates.get('m_pnlSceneItemBase').rel, { x: 0, y: 0, w: 1134, h: 154 }, `tpl ${id}`);
  }
  const g54 = roP6TheaterListGeom(t.mounted.get(54), 54);
  assert.deepEqual(g54.templates.get('m_pnlNormalItemBase').rel, { x: 0, y: 0, w: 1134, h: 88 });
  assert.deepEqual(g54.templates.get('m_pnlTalkItemBase').rel, { x: 0, y: 0, w: 1134, h: 163 });
  // realOrder = blob child order of the header + trailers.
  const ro = (id) => roP6TheaterListGeom(t.mounted.get(id), id).realOrder;
  assert.deepEqual(ro(43), ['m_pnlSlotBuy', 'm_pnlCurSlotCountText']);
  assert.deepEqual(ro(44), ['m_pnlSlotBuy', 'm_pnlCurSlotCountText']);
  assert.deepEqual(ro(48), ['m_pnlStoryNameItem', 'm_pnlSlotBuy', 'm_pnlCurSlotCountText']);
  assert.deepEqual(ro(49), ['m_pnlNoticeTextArea']);
  assert.deepEqual(ro(54), ['m_pnlSlotBuy', 'm_pnlTestPlay', 'm_pnlCurSlotCountText']);
  // Real rels.
  const realRel = (id, nm) => roP6TheaterListGeom(t.mounted.get(id), id).reals.get(nm).rel;
  assert.deepEqual(realRel(48, 'm_pnlStoryNameItem'), { x: 59, y: 0, w: 1032, h: 84 });
  assert.deepEqual(realRel(49, 'm_pnlNoticeTextArea'), { x: 0, y: 0, w: 1134, h: 67 });
  assert.deepEqual(realRel(43, 'm_pnlCurSlotCountText'), { x: 0, y: 0, w: 1134, h: 85 });
  assert.deepEqual(realRel(43, 'm_pnlSlotBuy'), { x: 0, y: 0, w: 1134, h: 188 });
  assert.deepEqual(realRel(54, 'm_pnlTestPlay'), { x: 0, y: 0, w: 1134, h: 168 });
  // Every §1.3 cell: rel + clipRel. Template cells are per-cell clones
  // re-parented to m_pnlItemList (__CreateSceneItem @0x22ba2c / SceneEditer
  // __CreateItem @0x2340bc + SetParent @0x247e7c) and drawn one by one inside
  // OnDraw_ItemList (__DrawSceneItem @0x22c880, __DrawItem @0x234dd0), so the
  // row base and its wrapper panels clip nothing: clipRel null (list clip
  // only). Real children (header/trailers) keep the nested container clip.
  const cellsOf = (id, entry) => {
    const g = roP6TheaterListGeom(t.mounted.get(id), id);
    const e = g.templates.get(entry) ?? g.reals.get(entry);
    return e.cells;
  };
  const cellTable = [
    [44, 'm_pnlSceneItemBase', 'm_pnlSceneItem_Touch_EditBtn', { x: 1016, y: 0, w: 116, h: 143 }, null],
    [44, 'm_pnlSceneItemBase', 'm_sgSceneItem_EditBtn', { x: 1015, y: 17, w: 105, h: 105 }, null],
    [44, 'm_pnlSceneItemBase', 'm_pnlSceneItem_Index', { x: 32, y: 31, w: 109, h: 80 }, null],
    [54, 'm_pnlNormalItemBase', 'm_pnlNormalItem_Touch_EditBtn', { x: 1012, y: -6, w: 84, h: 84 }, null],
    [54, 'm_pnlNormalItemBase', 'm_sgNormalItem_EditBtn', { x: 1014, y: -4, w: 84, h: 84 }, null],
    [54, 'm_pnlTalkItemBase', 'm_pnlTalkItem_Touch_EditBtn', { x: 976, y: 9, w: 98, h: 123 }, null],
    [54, 'm_pnlTalkItemBase', 'm_sprTalkItem_SkinSelected', { x: 259, y: 9, w: 818, h: 126 }, null],
    [48, 'm_pnlStoryNameItem', 'm_sgStoryNameItem_Touch_EditBtn', { x: 952, y: -6, w: 84, h: 84 }, { x: 0, y: 0, w: 1032, h: 84 }],
    // The header IS a real container: its edit sprite is cut 6 px at the top
    // and 4 px at the right by the 1032x84 header box (header ∩ wrapper @320).
    [48, 'm_pnlStoryNameItem', 'm_sgStoryNameItem_EditBtn', { x: 952, y: -6, w: 84, h: 84 }, { x: 952, y: 0, w: 80, h: 78 }],
    [48, 'm_pnlStoryNameItem', 'm_pnlStoryNameItem_Contents', { x: 75, y: 0, w: 874, h: 73 }, { x: 0, y: 0, w: 1032, h: 84 }],
    [54, 'm_pnlTestPlay', 'm_pnlTouch_TestPlayBtn', { x: 380, y: 0, w: 296, h: 108 }, { x: 0, y: 0, w: 1134, h: 168 }],
    [54, 'm_pnlTestPlay', 'm_sgTestPlayBtn', { x: 420, y: 30, w: 296, h: 108 }, { x: 420, y: 30, w: 296, h: 108 }],
  ];
  for (const [id, entry, name, wantRel, wantClip] of cellTable) {
    const c = cellsOf(id, entry).find((k) => k.name === name);
    assert.ok(c, `cell ${id} ${name}`);
    assert.deepEqual(c.rel, wantRel, `rel ${id} ${name}`);
    assert.deepEqual(c.clipRel, wantClip, `clipRel ${id} ${name}`);
  }
  // Structural: no template cell of any live list carries an element clip;
  // every real-child cell does.
  for (const id of [43, 44, 48, 49, 54]) {
    const g = roP6TheaterListGeom(t.mounted.get(id), id);
    for (const [nm, e] of g.templates) {
      assert.ok(e.cells.length > 0, `${id} ${nm} has cells`);
      for (const c of e.cells) assert.equal(c.clipRel, null, `${id} ${nm} ${c.name} per-clone`);
    }
    for (const [nm, e] of g.reals) {
      for (const c of e.cells) assert.ok(c.clipRel, `${id} ${nm} ${c.name} nested`);
    }
  }
  // The five live lists only; 45/46/50/55 have no container port.
  for (const id of [45, 46, 50, 55]) {
    assert.equal(roP6TheaterListGeom(t.mounted.get(id), id), null, `no geom ${id}`);
  }
});

test('theater paint: VScrollBarBase thumb vectors (track 562, page 574)', () => {
  const thumb = (span, cur) => roP6TheaterScrollThumb({ span, page: 574, track: 562, cur });
  const V = [
    [701, 460, [[0, 0], [35, 28], [62, 50], [127, 102]]],
    [1779, 181, [[0, 0], [275, 87], [462, 146], [1205, 381]]],
    [785, 411, [[0, 0], [56, 40], [211, 151]]],
    [837, 385, [[0, 0], [69, 46], [263, 177]]],
    [680, 474, [[0, 0], [30, 25], [106, 88]]],
    [1009, 320, [[0, 0], [112, 62], [435, 242]]],
    [575, 561, [[0, 0], [1, 1]]],
  ];
  for (const [span, len, pairs] of V) {
    for (const [cur, pos] of pairs) {
      const r = thumb(span, cur);
      assert.equal(r.len, len, `len span ${span}`);
      assert.equal(r.pos, pos, `pos span ${span} cur ${cur}`);
    }
  }
  // Frame hidden when span <= page.
  assert.equal(thumb(574, 0), null);
  assert.equal(thumb(239, 0), null);
  // cur clamped to [0, span]; maxPos reached at span.
  assert.equal(thumb(701, -5).pos, 0);
  assert.equal(thumb(701, 9999).pos, thumb(701, 701).maxPos);
  // Box intersection (@0x244a2c): max origins, min far edges; empty -> w 0.
  assert.deepEqual(roP6TheaterRectAnd({ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 0, w: 5, h: 5 }), { x: 20, y: 0, w: 0, h: 5 });
  assert.equal(ROP6_THEATER_THUMB_ARGB, 0xffc8b78c);
  assert.deepEqual(ROP6_THEATER_LABEL_BAND, { row: 34, slot: 26 });
});

test('theater paint: 43 plans the native create slot and CurSlot trailer', () => {
  // Empty list: the create slot + the CurSlot trailer, no scroll bar.
  const empty = mountUi();
  empty.t.enter();
  let ops = planScreen(empty.t);
  assert.deepEqual(ops.map((o) => o.op), ['row', 'slot']);
  const row = ops[0];
  assert.equal(row.at, 0);
  assert.equal(row.kind, 'create');
  assert.deepEqual(row.full, { x: 51, y: 89, w: 1134, h: 154 });
  assert.deepEqual(row.rect, { x: 51, y: 89, w: 1134, h: 154 });
  assert.equal(row.index, '');
  assert.equal(row.title, '');
  assert.equal(row.selected, false);
  const slot = ops[1];
  assert.deepEqual(slot.rect, { x: 51, y: 243, w: 1134, h: 85 });
  assert.equal(slot.text, '0/100');
  assert.equal(ops.find((o) => o.op === 'scrollbar'), undefined, 'span 239 hides the bar');
  // One story: item row + create row + CurSlot trailer at the running y.
  empty.srv.request('/theater/createstory', { st: 'a' });
  empty.t.enter();
  ops = planScreen(empty.t);
  assert.deepEqual(ops.map((o) => o.op), ['row', 'row', 'slot']);
  assert.equal(ops[0].kind, 'item');
  assert.deepEqual(ops[0].full, { x: 51, y: 89, w: 1134, h: 154 });
  assert.equal(ops[0].index, '1');
  assert.equal(ops[0].title, 'a');
  assert.equal(ops[1].kind, 'create');
  assert.deepEqual(ops[1].full, { x: 51, y: 243, w: 1134, h: 154 });
  assert.deepEqual(ops[2].rect, { x: 51, y: 397, w: 1134, h: 85 });
  assert.equal(ops[2].text, '1/100');
});

test('theater paint: rows clip to the list panel while scrolled (44, three scenes)', () => {
  const { srv, t } = mountUi();
  for (const c of ['s0', 's1', 's2']) srv.request('/theater/createscene', { st: c });
  t.enter();
  tapCenter(t, 'm_pnlBottomBar_Touch_SceneBtn');
  assert.equal(t.state.screen, 44);
  // value 0: item x3 + create, the create row cut at the list bottom 663.
  let ops = planScreen(t);
  assert.deepEqual(ops.map((o) => o.op), ['row', 'row', 'row', 'row', 'scrollbar']);
  assert.equal(ops[3].kind, 'create');
  assert.deepEqual(ops[3].full, { x: 51, y: 551, w: 1134, h: 154 });
  assert.deepEqual(ops[3].rect, { x: 51, y: 551, w: 1134, h: 112 });
  const bar0 = ops[4];
  assert.deepEqual(bar0.thumb.rect, { x: 1203, y: 95, w: 14, h: 460 });
  assert.equal(bar0.thumb.argb, ROP6_THEATER_THUMB_ARGB);
  // Bottom + 2 ticks (value 62): row 0 becomes top-clipped; the trailer shows.
  t.tap(1251, 633);
  ticks(t, 2);
  ops = planScreen(t);
  assert.deepEqual(ops.map((o) => o.op), ['row', 'row', 'row', 'row', 'slot', 'scrollbar']);
  assert.deepEqual(ops[0].full, { x: 51, y: 27, w: 1134, h: 154 });
  assert.deepEqual(ops[0].rect, { x: 51, y: 89, w: 1134, h: 92 });
  assert.equal(ops[0].index, '');
  assert.equal(ops[0].title, '');
  assert.deepEqual(ops[1].full, { x: 51, y: 181, w: 1134, h: 154 });
  assert.equal(ops[1].index, '2');
  assert.equal(ops[1].title, 's1');
  assert.deepEqual(ops[2].full, { x: 51, y: 335, w: 1134, h: 154 });
  assert.deepEqual(ops[3].full, { x: 51, y: 489, w: 1134, h: 154 });
  assert.deepEqual(ops[4].full, { x: 51, y: 643, w: 1134, h: 85 });
  assert.deepEqual(ops[4].rect, { x: 51, y: 643, w: 1134, h: 20 });
  assert.equal(ops[4].text, '');
  assert.deepEqual(ops[5].thumb.rect, { x: 1203, y: 145, w: 14, h: 460 });
  assert.equal(ops[5].pos, 50);
  // 6 more ticks (value 127): row 0 fully clipped to 27 px; slot back in view.
  ticks(t, 6);
  ops = planScreen(t);
  assert.deepEqual(ops[0].rect, { x: 51, y: 89, w: 1134, h: 27 });
  assert.deepEqual(ops[1].full, { x: 51, y: 116, w: 1134, h: 154 });
  assert.equal(ops[1].index, '2');
  assert.deepEqual(ops[4].full, { x: 51, y: 578, w: 1134, h: 85 });
  assert.deepEqual(ops[4].rect, { x: 51, y: 578, w: 1134, h: 85 });
  assert.equal(ops[4].text, '3/500');
  assert.deepEqual(ops[5].thumb.rect, { x: 1203, y: 197, w: 14, h: 460 });
  // Every non-bar op stays inside the list rect and is non-empty.
  const list = { x: 51, y: 89, right: 51 + 1134, bottom: 89 + 574 };
  for (const o of ops) {
    if (o.op === 'scrollbar') continue;
    assert.ok(o.rect.h > 0 && o.rect.w > 0, `${o.op} non-empty`);
    assert.ok(o.rect.x >= list.x && o.rect.y >= list.y
      && o.rect.x + o.rect.w <= list.right && o.rect.y + o.rect.h <= list.bottom, `${o.op} inside`);
  }
});

test('theater paint: a list that shrinks to fit keeps the stale VSBar1 thumb until the menu is rebuilt', () => withStrictOriginalPolicy(() => {
  // Native (THEATER guest, ROP6-B22 strict-original): UIHelper_VScrollBarBase::SetMaxValue @0x1f2738
  // hides only the frame and returns without recomputing the thumb when
  // max <= page; SetCurValue @0x1f2768 then puts it at pos 0. The thumb
  // panel is a SIBLING of m_pnlScrollbar and VSBar1::Draw @0x2088a2 fills it
  // (0,pos,w,len) whenever enable [+0x2c] is set, so the device keeps drawing
  // the old length at the top until the menu instance (and its VSBar1, ctor
  // SceneMenu @0x22daec) is rebuilt. The real code under Unicorn gives the
  // same fields for this exact call sequence (len 377, maxPos 185, pos 0).
  const { srv, t } = mountUi();
  for (const c of ['s0', 's1', 's2', 's3']) srv.request('/theater/createscene', { st: c });
  t.enter();
  tapCenter(t, 'm_pnlBottomBar_Touch_SceneBtn');
  let ops = planScreen(t);
  let bar = ops.find((o) => o.op === 'scrollbar');
  assert.equal(bar.span, 855);
  assert.equal(bar.shown, true);
  assert.deepEqual(bar.thumb.rect, { x: 1203, y: 95, w: 14, h: 377 });
  // Bottom, settle at max 281: the thumb reaches maxPos 562 - 377 = 185.
  t.tap(1251, 633);
  ticks(t, 20);
  assert.equal(t.listView().value, 281);
  bar = planScreen(t).find((o) => o.op === 'scrollbar');
  assert.deepEqual(bar.thumb.rect, { x: 1203, y: 280, w: 14, h: 377 });
  // Edit mode by touch (anchored top-bar Edit slot), select rows 1..3 on
  // their visible Select parts, delete -> item + create + CurSlot = 393.
  assert.equal(t.tap(1224, 39).intent, 'theater-edit-on');
  for (const y of [97, 187, 341]) assert.equal(t.tap(1087, y).intent, 'theater-select');
  assert.deepEqual([...t.state.editSel].sort((a, b) => a - b), t.state.scenes.slice(1).map((s) => s.idx));
  assert.equal(tapCenter(t, 'm_sgBottomBar_Edit_Touch_DeleteBtn').intent, 'theater-delete');
  assert.equal(t.state.scenes.length, 1);
  const v = t.listView();
  assert.equal(v.value, 0);
  assert.deepEqual({ shown: v.bar.shown, max: v.bar.max, len: v.bar.len, maxPos: v.bar.maxPos, pos: v.bar.pos },
    { shown: false, max: 393, len: 377, maxPos: 185, pos: 0 });
  ops = planScreen(t);
  bar = ops.find((o) => o.op === 'scrollbar');
  assert.ok(bar, 'stale thumb still planned');
  assert.equal(bar.shown, false, 'frame hidden');
  assert.deepEqual(bar.thumb.rect, { x: 1203, y: 95, w: 14, h: 377 });
  // The fresh-instance model has no thumb for the same (span, value).
  assert.equal(roP6TheaterScrollThumb({ span: 393, page: 574, track: 562, cur: 0 }), null);
  // Re-entering the menu builds a new VSBar1: no thumb at all.
  assert.equal(t.tap(1224, 39).intent, 'theater-edit-off');
  tapCenter(t, 'm_pnlBottomBar_Touch_StartBtn');
  tapCenter(t, 'm_pnlBottomBar_Touch_SceneBtn');
  ops = planScreen(t);
  assert.equal(ops.find((o) => o.op === 'scrollbar'), undefined);
  assert.deepEqual({ shown: t.listView().bar.shown, len: t.listView().bar.len }, { shown: false, len: 0 });
}));

test('theater paint: 54 normal/talk rows use their own templates; TestPlay is clipped', () => {
  const { srv, t } = mountUi();
  srv.request('/theater/createscene', { st: 'sc' });
  for (const ci of ['57', '3', '14']) srv.request('/theater/insertscript', { si: '1', ci, p: '' });
  t.enter();
  tapCenter(t, 'm_pnlBottomBar_Touch_SceneBtn');
  t.tap(1125, 166);
  assert.equal(t.state.screen, 54);
  let ops = planScreen(t);
  assert.deepEqual(ops.map((o) => o.op), ['row', 'row', 'row', 'row', 'testPlay', 'slot', 'scrollbar']);
  const g = roP6TheaterListGeom(t.mounted.get(54), 54);
  assert.equal(ops[0].kind, 'header');
  assert.equal(ops[0].tpl, 'm_pnlNormalItemBase');
  assert.deepEqual(ops[0].full, { x: 51, y: 89, w: 1134, h: 88 });
  assert.equal(ops[0].index, '');
  assert.equal(ops[1].kind, 'bg');
  assert.deepEqual(ops[1].full, { x: 51, y: 177, w: 1134, h: 88 });
  assert.equal(ops[1].index, '1');
  assert.equal(ops[2].kind, 'talk');
  assert.equal(ops[2].tpl, 'm_pnlTalkItemBase');
  assert.deepEqual(ops[2].full, { x: 51, y: 265, w: 1134, h: 163 });
  assert.equal(ops[2].index, '2');
  assert.equal(ops[3].kind, 'script');
  assert.deepEqual(ops[3].full, { x: 51, y: 428, w: 1134, h: 88 });
  assert.equal(ops[3].index, '3');
  assert.deepEqual(ops[4].full, { x: 51, y: 601, w: 1134, h: 168 });
  assert.deepEqual(ops[4].rect, { x: 51, y: 601, w: 1134, h: 62 });
  assert.deepEqual(ops[5].full, { x: 51, y: 516, w: 1134, h: 85 });
  assert.equal(ops[5].text, '3/500');
  assert.deepEqual(ops[6].thumb.rect, { x: 1203, y: 95, w: 14, h: 474 });
  // Per-clone cell stamping (SceneEditer::__CreateItem @0x2340bc clones each
  // cell; __DrawItem @0x234dd0 draws it under the list clip only): the 54
  // normal edit button pokes 4 px above its row band and stays whole inside
  // the list; the talk selection skin is not cut by its 816x124 wrapper. Only
  // the list clip cuts: the header row's edit button loses the 4 px above y 89.
  const list = { x: 51, y: 89, w: 1134, h: 574 };
  const bg = ops[1];
  const bgCells = stampRoP6TheaterCells(g.templates.get('m_pnlNormalItemBase'), bg.full, bg.clip);
  const editCell = bgCells.find((c) => c.name === 'm_sgNormalItem_EditBtn');
  assert.deepEqual(editCell.rect, { x: 1065, y: 173, w: 84, h: 84 });
  assert.deepEqual(editCell.clip, list);
  assert.deepEqual(roP6TheaterRectAnd(editCell.rect, editCell.clip), { x: 1065, y: 173, w: 84, h: 84 });
  const hdCells = stampRoP6TheaterCells(g.templates.get('m_pnlNormalItemBase'), ops[0].full, ops[0].clip);
  const hdEdit = hdCells.find((c) => c.name === 'm_sgNormalItem_EditBtn');
  assert.deepEqual(hdEdit.rect, { x: 1065, y: 85, w: 84, h: 84 });
  assert.deepEqual(roP6TheaterRectAnd(hdEdit.rect, hdEdit.clip), { x: 1065, y: 89, w: 84, h: 80 });
  const talk = ops[2];
  const talkCells = stampRoP6TheaterCells(g.templates.get('m_pnlTalkItemBase'), talk.full, talk.clip);
  const skin = talkCells.find((c) => c.name === 'm_sprTalkItem_SkinSelected');
  assert.deepEqual(skin.rect, { x: 310, y: 274, w: 818, h: 126 });
  assert.deepEqual(skin.clip, list);
  const testPlay = ops[4];
  const tpCells = stampRoP6TheaterCells(g.reals.get('m_pnlTestPlay'), testPlay.full, testPlay.clip);
  assert.deepEqual(tpCells.find((c) => c.name === 'm_sgTestPlayBtn').rect, { x: 471, y: 631, w: 296, h: 108 });
  assert.deepEqual(tpCells.find((c) => c.name === 'm_sgTestPlayBtn').clip, { x: 471, y: 631, w: 296, h: 32 });
  assert.deepEqual(tpCells.find((c) => c.name === 'm_pnlTouch_TestPlayBtn').rect, { x: 431, y: 601, w: 296, h: 108 });
  assert.deepEqual(tpCells.find((c) => c.name === 'm_pnlTouch_TestPlayBtn').clip, { x: 51, y: 601, w: 1134, h: 62 });
  // Down + 8 ticks (value 106): the header clone is gone; the rows follow.
  t.tap(1251, 570);
  ticks(t, 8);
  ops = planScreen(t);
  assert.equal(ops.find((o) => o.at === 0), undefined);
  assert.deepEqual(ops[0].full, { x: 51, y: 71, w: 1134, h: 88 });
  assert.deepEqual(ops[0].rect, { x: 51, y: 89, w: 1134, h: 70 });
  assert.equal(ops[0].index, '');
  assert.deepEqual(ops[1].full, { x: 51, y: 159, w: 1134, h: 163 });
  assert.deepEqual(ops[2].full, { x: 51, y: 322, w: 1134, h: 88 });
  assert.deepEqual(ops[3].rect, { x: 51, y: 495, w: 1134, h: 168 });
  assert.deepEqual(ops[4].full, { x: 51, y: 410, w: 1134, h: 85 });
  assert.deepEqual(ops[5].thumb.rect, { x: 1203, y: 183, w: 14, h: 474 });
});

test('theater paint: 48 header follows the scroll and hides past first', () => {
  const { srv, t } = mountUi();
  srv.request('/theater/createstory', { st: 'st' });
  for (const c of ['a', 'b', 'c']) srv.request('/theater/createscene', { st: c });
  for (let i = 1; i <= 3; i += 1) srv.request('/theater/insertStoryScene', { si: '1', qry: String(i) });
  t.enter();
  t.tap(1125, 166);
  assert.equal(t.state.screen, 48);
  let ops = planScreen(t);
  assert.deepEqual(ops.map((o) => o.op), ['row', 'row', 'row', 'row', 'header', 'storyName', 'scrollbar']);
  const view = t.listView();
  for (const [i, at] of [[0, 1], [1, 2], [2, 3]]) {
    assert.equal(ops[i].at, at);
    assert.equal(ops[i].index, String(at));
    assert.equal(ops[i].title, view.rows[at].data.title);
  }
  assert.deepEqual(ops[0].full, { x: 51, y: 173, w: 1134, h: 154 });
  assert.deepEqual(ops[1].full, { x: 51, y: 327, w: 1134, h: 154 });
  assert.deepEqual(ops[2].full, { x: 51, y: 481, w: 1134, h: 154 });
  assert.deepEqual(ops[3].full, { x: 51, y: 635, w: 1134, h: 154 });
  assert.deepEqual(ops[3].rect, { x: 51, y: 635, w: 1134, h: 28 });
  assert.deepEqual(ops[4].full, { x: 110, y: 89, w: 1032, h: 84 });
  assert.deepEqual(ops[4].rect, { x: 110, y: 89, w: 1032, h: 84 });
  assert.deepEqual(ops[5].rect, { x: 185, y: 89, w: 874, h: 73 });
  assert.deepEqual(ops[5].clip, { x: 110, y: 89, w: 1032, h: 84 });
  assert.equal(ops[5].text, 'st');
  assert.deepEqual(ops[6].thumb.rect, { x: 1203, y: 95, w: 14, h: 411 });
  // Down + 10 ticks (value 211): the header scrolls away; the slot returns.
  t.tap(1251, 570);
  ticks(t, 10);
  ops = planScreen(t);
  assert.deepEqual(ops.map((o) => o.op), ['row', 'row', 'row', 'row', 'slot', 'scrollbar']);
  assert.deepEqual(ops[0].rect, { x: 51, y: 89, w: 1134, h: 27 });
  assert.equal(ops[0].index, '');
  assert.deepEqual(ops[4].full, { x: 51, y: 578, w: 1134, h: 85 });
  assert.equal(ops[4].text, '3/100\n3/500');
  assert.deepEqual(ops[5].thumb.rect, { x: 1203, y: 246, w: 14, h: 411 });
});

test('theater paint: 49 notice header and rows', () => {
  const { srv, t } = mountUi();
  srv.request('/theater/createstory', { st: 'st' });
  for (const c of ['a', 'b', 'c', 'd', 'e']) srv.request('/theater/createscene', { st: c });
  t.enter();
  t.tap(1125, 166);
  t.tap(1125, 250);
  assert.equal(t.state.screen, 49);
  let ops = planScreen(t);
  assert.deepEqual(ops.map((o) => o.op), ['row', 'row', 'row', 'row', 'header', 'scrollbar']);
  assert.deepEqual(ops[4].full, { x: 51, y: 89, w: 1134, h: 67 });
  assert.deepEqual(ops[0].full, { x: 51, y: 156, w: 1134, h: 154 });
  assert.equal(ops[3].at, 4);
  assert.deepEqual(ops[3].full, { x: 51, y: 618, w: 1134, h: 154 });
  assert.deepEqual(ops[3].rect, { x: 51, y: 618, w: 1134, h: 45 });
  assert.equal(ops[3].index, '4');
  assert.deepEqual(ops[5].thumb.rect, { x: 1203, y: 95, w: 14, h: 385 });
  // Down + 11 ticks (value 263).
  t.tap(1251, 570);
  ticks(t, 11);
  ops = planScreen(t);
  assert.deepEqual(ops.map((o) => o.op), ['row', 'row', 'row', 'row', 'scrollbar']);
  assert.deepEqual(ops[0].full, { x: 51, y: 47, w: 1134, h: 154 });
  assert.deepEqual(ops[0].rect, { x: 51, y: 89, w: 1134, h: 112 });
  assert.equal(ops[0].index, '');
  assert.equal(ops[3].at, 5);
  assert.deepEqual(ops[3].full, { x: 51, y: 509, w: 1134, h: 154 });
  assert.equal(ops[3].index, '5');
  assert.deepEqual(ops[4].thumb.rect, { x: 1203, y: 272, w: 14, h: 385 });
  // A selection repaints through the shared S.list view.
  t.state.linkSel.add(t.listView().rows[3].data.idx);
  const selOps = planScreen(t);
  assert.equal(selOps.find((o) => o.at === 3).selected, true);
});

test('theater paint: stale list view plans no rows', () => {
  const { t } = mountUi();
  t.enter();
  t.listView();
  // Switch screens without syncing: the stale S.list.form !== screen.
  t.state.screen = 44;
  const ops = planRoP6TheaterScreen(t.state, t.mounted);
  assert.equal(ops.find((o) => o.op === 'row'), undefined);
  assert.equal(ops.find((o) => o.op === 'slot'), undefined);
  assert.equal(ops.find((o) => o.op === 'scrollbar'), undefined);
  // Syncing brings the 44 rows back.
  const ops2 = planScreen(t);
  assert.ok(ops2.some((o) => o.op === 'row'));
});

test('theater paint: an empty clip box draws nothing (@0x244ac6)', () => {
  const { t } = mountUi();
  const geom = roP6TheaterListGeom(t.mounted.get(44), 44);
  const row = (rowY) => [{
    index: 0, kind: 'item', size: 154, rowY, visible: true,
    data: { idx: 0, title: 'x' }, dataIndex: 0,
  }];
  const view = (rowY) => ({ form: 44, value: 0, viewport: 574, rows: row(rowY) });
  assert.equal(planRoP6TheaterListRows(view(574), geom).length, 0);
  const op = planRoP6TheaterListRows(view(573), geom)[0];
  assert.deepEqual(op.rect, { x: 51, y: 662, w: 1134, h: 1 });
  assert.equal(op.title, '');
});

test('theater paint: NameEdit popup (form 50) plans anchored chrome panels', () => {
  const { t } = mountUi();
  t.enter();
  tapRow(t, 'm_pnlStoryItem_Touch_CreateBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0);
  assert.equal(t.state.popup.form, 50);
  assert.equal(t.state.popup.mode, 'story-create');
  const ops = planRoP6TheaterScreen(t.state, t.mounted);
  const byName = new Map(ops.filter((o) => o.op === 'panel').map((p) => [p.name, p.rect]));
  // Anchored device rects: blob 1_49 through the rop6AdjustFormTree
  // cascade (device opens the popup unconditionally on Create-tap:
  // TheaterUI_StoryMenu::OnAction_StoryItem_CreateBtn @T 0x23811d, no
  // guards, mode byte [r4+0x210] = 0 story-create).
  assert.deepEqual(byName.get('m_sgSkin'), { x: 111, y: 77, w: 1056, h: 682 });
  assert.deepEqual(byName.get('m_sgInputAreaBG'), { x: 444, y: 210, w: 613, h: 90 });
  assert.deepEqual(byName.get('m_sgCreateBtn_Act'), { x: 492, y: 410, w: 299, h: 133 });
  assert.deepEqual(byName.get('m_sgCloseBtn'), { x: 154, y: 118, w: 59, h: 59 });
  assert.deepEqual(byName.get('m_pnlTitleArea'), { x: 244, y: 125, w: 402, h: 45 });
  assert.deepEqual(byName.get('m_pnlInputTextArea'), { x: 464, y: 231, w: 520, h: 45 });
  assert.deepEqual(byName.get('m_pnlNoticeTextArea'), { x: 155, y: 554, w: 964, h: 35 });
});

test('theater paint: play events map to render/sound ops', () => {
  assert.deepEqual(planRoP6TheaterPlayEvent({ t: 'talk', ci: 3, args: ['1', 'v', 'hi'], ri: 0 }), {
    render: { op: 'talk', char: '1', voice: 'v', text: 'hi' }, wait: 'tap',
  });
  assert.deepEqual(planRoP6TheaterPlayEvent({ t: 'bgm', ci: 14, args: ['3', '', '1', '0'], ri: 1 }), {
    sound: { op: 'bgm', id: '3', opt: '', flag: '1' },
  });
  assert.deepEqual(planRoP6TheaterPlayEvent({ t: 'voice', ci: 18, args: ['7', '1'], ri: 3 }), {
    sound: { op: 'voice', id: '7', opt: '1' },
  });
  assert.deepEqual(planRoP6TheaterPlayEvent({ t: 'bg', ci: 57, args: ['b', ''], ri: 2 }), {
    render: { op: 'bg', bg: 'b', a: '' },
  });
  assert.deepEqual(planRoP6TheaterPlayEvent({ t: 'camMoveFree', ci: 61, args: ['1', '2', '3'], ri: 4 }), {
    render: { op: 'camMoveFree', args: ['1', '2', '3'] },
  });
  assert.equal(planRoP6TheaterPlayEvent({ t: 'bogus', ci: 0, args: [], ri: 0 }).refusal, 'rop6-theater-play-render');
});
