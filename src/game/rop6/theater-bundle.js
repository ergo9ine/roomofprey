// RoP6 theater .theater bundle build/parse/import (P6-TM; P6-C40).
//
// Both directions mirror the bridge (libmoderncity2_bridge.so in
// 회색도시2_64bit_v5.apk); tests/rop6-theater.test.js pins goldens recorded
// by running those routines under Unicorn.
//
// Export = uploadStory @0x23f5f0. For each id in story.scenes (story
// order) the first scene with that id is taken; missing ids are skipped
// (@0x23f868-0x23f940). Text: op-table[0] magic (@0x23f964), `\nmeta=`
// b64(st)|b64(ss)|sp|ev `\n` (@0x23f988-0x23fac0; ss is the share text
// AFTER the base64 decode @0x23f6a0; sp/ev unchecked), `scene_count=` +
// found count (@0x23fb68), then per scene `scene=` b64(title)|b64(desc)|
// script count (@0x23fc50-0x23ffec) immediately followed by that scene's
// `script=` ci|param count|b64(p0),b64(p1).. lines (@0x2400c4-0x2404ec;
// ci as stored), then `end\n` (@0x240700). No scene/story/row ids, links
// or tags are written.
//
// Import = @0x243034, checks in file order; each failure has its own reply
// literal (ROP6_THEATER_BUNDLE_REPLIES) and nothing is committed. Strings
// are canonical base64 (@0x241d08) of strict UTF-8: titles 1..240 bytes
// without C0/DEL (@0x2443e0), descriptions <= 32768 bytes without NUL
// (@0x2423c8), params <= 8192 bytes without NUL (@0x24390c/@0x243920/
// @0x2447d8). The commit (@0x243c20-0x243f24) checks the slot caps, then
// gives the new story, its scenes and their scripts fresh ids from the
// counters; meta ss/sp/ev are validated only.
//
// Not here (P6-C41 delivery path): the hUpload ss decode and the 8 MiB
// 'too large' leg (@0x23f6a0/@0x24071c), the export file name (@0x242a58),
// the pending cap (@0x24298c) and the save + rollback after an import
// (@0x243f2c).

import {
  ROP6_THEATER_ID_SPACE,
  ROP6_THEATER_SCENE_CAP,
  ROP6_THEATER_SCRIPT_TOTAL_CAP,
  ROP6_THEATER_STORY_CAP,
  roP6TheaterB64Decode,
  roP6TheaterB64Encode,
  roP6TheaterB64Str,
  roP6TheaterFileTag,
  roP6TheaterUtf8Decode,
} from './theater-state.js';

/** Bundle magic = op-table[0] (bridge 0x44e568, len 29). */
export const ROP6_THEATER_BUNDLE_MAGIC = 'MODERNCITY2_THEATER_BUNDLE_V1';

/** Pending file-action op for exports (pop @0x242f0c; DT3 S4). */
export const ROP6_THEATER_PENDING_EXPORT = 1;

/** Bundle bytes: import needs 1..0x800000 (@0x24305c/@0x243068, b.hs
 *  @0x243070); export fails past it (@0x24071c). */
export const ROP6_THEATER_BUNDLE_MAX_BYTES = 0x800000;
/** Lines: 16*lines >= 0x13f41 fails (w28 @0x2430b0/@0x2430cc, @0x2431d0). */
export const ROP6_THEATER_BUNDLE_MAX_LINES = 5108;
/** scene_count 0..100 (cmp w1,#0x65 @0x243500, b.hs). */
export const ROP6_THEATER_BUNDLE_MAX_SCENES = 100;
/** Scripts per scene 0..500 (cmp w8,#0x1f5 @0x243680, b.hs). */
export const ROP6_THEATER_BUNDLE_MAX_SCENE_SCRIPTS = 500;
/** Params per script 0..10 (cmp w8,#0xb @0x2437cc, b.hs). */
export const ROP6_THEATER_BUNDLE_MAX_PARAMS = 10;
/** Scripts per bundle; the 5001st fails (#0x1389 @0x2439d4, b.lo). */
export const ROP6_THEATER_BUNDLE_MAX_SCRIPTS = 5000;

/** Importer reply literals (bridge VAs), keyed by refusal suffix. */
export const ROP6_THEATER_BUNDLE_REPLIES = Object.freeze({
  ok: 'OK\n회색극장 파일을 스토리 목록으로 가져왔습니다.', // @0x11cfb1
  'save-failed': 'ERROR\n가져온 극장 파일을 저장하지 못했습니다.', // @0x129242
  'bad-size': 'ERROR\n파일이 비어 있거나 8 MiB 제한을 초과합니다.', // @0x12b6c2
  'too-many-lines': 'ERROR\n극장 파일의 레코드 수가 제한을 초과합니다.', // @0x11d8d2
  'bad-format': 'ERROR\n회색도시2 회색극장 파일 형식이 아닙니다.', // @0x12ca5c
  'bad-meta': 'ERROR\n공유 정보가 손상되었습니다.', // @0x1227e2
  'bad-count': 'ERROR\n장면 수가 올바르지 않습니다.', // @0x123e81
  'scene-truncated': 'ERROR\n장면 데이터가 중간에서 끊겼습니다.', // @0x1231a7
  'bad-scene': 'ERROR\n장면 정보가 손상되었습니다.', // @0x11f89b
  'script-truncated': 'ERROR\n스크립트 데이터가 중간에서 끊겼습니다.', // @0x125e06
  'bad-script': 'ERROR\n스크립트 명령이 손상되었습니다.', // @0x130d63
  'param-count': 'ERROR\n스크립트 인자 수가 일치하지 않습니다.', // @0x13045e
  'bad-param': 'ERROR\n스크립트 인자가 손상되었습니다.', // @0x121ed1
  'too-many-scripts': 'ERROR\n스크립트 수가 제한을 초과합니다.', // @0x12d4c2
  'no-end': 'ERROR\n파일 끝 표시가 없거나 데이터가 남아 있습니다.', // @0x12473e
  'after-end': 'ERROR\n파일 끝에 알 수 없는 데이터가 있습니다.', // @0x13049a
  'no-slots': 'ERROR\n로컬 극장 슬롯이 부족합니다.', // @0x130d97
});

function refuse(key) {
  return { refusal: `rop6-theater-bundle-${key}`, reply: ROP6_THEATER_BUNDLE_REPLIES[key] };
}

function datInt(n) {
  return String(Math.trunc(n));
}

/** UTF-8 byte length (same encoding as roP6TheaterUtf8Bytes). */
export function roP6TheaterBundleByteLength(text) {
  const s = String(text);
  let n = 0;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length && (s.charCodeAt(i + 1) & 0xfc00) === 0xdc00) {
      n += 4;
      i += 1;
    } else n += 3;
  }
  return n;
}

/** Latin-1 view of raw bytes: each byte becomes one char, so any byte >=
 *  0x80 fails in whatever field it sits in, as it does natively. */
function latin1(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return s;
}

// std::from_chars<int> @0x1e5fbc + full-consume compare: optional '-',
// digits, no '+'/space, int32 range ('02' and '-0' pass).
function fromCharsInt(s) {
  if (!/^-?[0-9]+$/.test(s)) return null;
  const n = Number(s);
  if (n < -0x80000000 || n > 0x7fffffff) return null;
  return n | 0;
}

// @0x241d08 accepts only canonical base64 (len%4, '=' in the last quad,
// zero pad bits @0x2422bc-0x2422e8): exactly the strings that re-encode
// to themselves.
function unb64Bytes(s) {
  const bytes = roP6TheaterB64Decode(s);
  if (!bytes || roP6TheaterB64Encode(bytes) !== s) return null;
  return bytes;
}

/** Title field (@0x2443e0): 1..240 bytes, no C0/DEL, strict UTF-8. */
function titleField(s) {
  const b = unb64Bytes(s);
  if (!b || b.length < 1 || b.length > 240) return null;
  for (const x of b) if (x < 0x20 || x === 0x7f) return null;
  return roP6TheaterUtf8Decode(b);
}

/** Description field (@0x2423c8): <= 32768 bytes, no NUL, strict UTF-8. */
function descField(s) {
  const b = unb64Bytes(s);
  if (!b || b.length > 32768 || b.includes(0)) return null;
  return roP6TheaterUtf8Decode(b);
}

/** Script param (@0x24390c/@0x243920/@0x2447d8): <= 8192 bytes, no NUL, strict UTF-8. */
function paramField(s) {
  const b = unb64Bytes(s);
  if (!b || b.length > 8192 || b.includes(0)) return null;
  return roP6TheaterUtf8Decode(b);
}

/** Build an export bundle exactly like uploadStory @0x23f5f0. meta.ss is
 *  the DECODED share text (bridge decodes the ss param @0x23f6a0). */
export function buildRoP6TheaterBundle(st, story, meta) {
  const L = [ROP6_THEATER_BUNDLE_MAGIC];
  L.push(`meta=${roP6TheaterB64Str(meta.st)}|${roP6TheaterB64Str(meta.ss)}|${datInt(meta.sp)}|${datInt(meta.ev)}`);
  const linked = [];
  for (const id of story.scenes) {
    const s = st.scenes.find((x) => x.idx === id);
    if (s) linked.push(s);
  }
  L.push(`scene_count=${linked.length}`);
  for (const s of linked) {
    L.push(`scene=${roP6TheaterB64Str(s.title)}|${roP6TheaterB64Str(s.desc)}|${s.scripts.length}`);
    for (const r of s.scripts) {
      L.push(`script=${datInt(r.ci)}|${r.params.length}|${r.params.map(roP6TheaterB64Str).join(',')}`);
    }
  }
  L.push('end');
  return `${L.join('\n')}\n`;
}

/** Parse a bundle like the importer @0x243034. Never throws. Accepts a
 *  string or the file's raw bytes (Uint8Array/ArrayBuffer); pass raw bytes
 *  so a BOM is not stripped (native rejects it). Returns { bundle: { meta:
 *  { st, ss, sp, ev }, scenes: [{ title, desc, scripts: [{ ci, tag,
 *  params }] }] } } or { refusal, reply } (reply = the native literal;
 *  'bad-input' is port-only and has none). */
export function parseRoP6TheaterBundle(input) {
  let text;
  let size;
  if (typeof input === 'string') {
    text = input;
    size = roP6TheaterBundleByteLength(input);
  } else if (input instanceof Uint8Array || input instanceof ArrayBuffer) {
    const u8 = input instanceof Uint8Array ? input : new Uint8Array(input);
    size = u8.length;
    text = size >= 1 && size <= ROP6_THEATER_BUNDLE_MAX_BYTES ? latin1(u8) : '';
  } else return { refusal: 'rop6-theater-bundle-bad-input' };
  if (size < 1 || size > ROP6_THEATER_BUNDLE_MAX_BYTES) return refuse('bad-size');
  // Line split @0x2430d8-0x2431e8: a final \n ends the last line.
  const lines = text.split('\n');
  if (text.endsWith('\n')) lines.pop();
  if (lines.length > ROP6_THEATER_BUNDLE_MAX_LINES) return refuse('too-many-lines');
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].endsWith('\r')) lines[i] = lines[i].slice(0, -1);
  }
  // Header @0x2431ec-0x2432a8.
  if (lines.length < 4 || lines[0] !== ROP6_THEATER_BUNDLE_MAGIC
    || !lines[1].startsWith('meta=') || !lines[2].startsWith('scene_count=')) {
    return refuse('bad-format');
  }
  // Meta @0x2432bc-0x2434bc.
  const mf = lines[1].slice(5).split('|');
  if (mf.length !== 4) return refuse('bad-meta');
  const mst = titleField(mf[0]);
  const mss = descField(mf[1]);
  const msp = fromCharsInt(mf[2]);
  const mev = fromCharsInt(mf[3]);
  if (mst === null || mss === null || msp === null || msp < -1 || msp > 100 || mev === null || mev < 0) {
    return refuse('bad-meta');
  }
  // scene_count @0x2434c0-0x243504.
  const count = fromCharsInt(lines[2].slice(12));
  if (count === null || count < 0 || count > ROP6_THEATER_BUNDLE_MAX_SCENES) return refuse('bad-count');
  // Scenes, each followed by its scripts (@0x243554-0x243a8c).
  const scenes = [];
  let at = 3;
  let total = 0;
  for (let si = 0; si < count; si += 1) {
    if (at >= lines.length || !lines[at].startsWith('scene=')) return refuse('scene-truncated');
    const f = lines[at].slice(6).split('|');
    at += 1;
    if (f.length !== 3) return refuse('bad-scene');
    const title = titleField(f[0]);
    const desc = descField(f[1]);
    const n = fromCharsInt(f[2]);
    if (title === null || desc === null || n === null || n < 0 || n > ROP6_THEATER_BUNDLE_MAX_SCENE_SCRIPTS) {
      return refuse('bad-scene');
    }
    const scripts = [];
    for (let k = 0; k < n; k += 1) {
      if (at >= lines.length || !lines[at].startsWith('script=')) return refuse('script-truncated');
      const g = lines[at].slice(7).split('|');
      at += 1;
      if (g.length !== 3) return refuse('bad-script');
      const ci = fromCharsInt(g[0]);
      const pc = fromCharsInt(g[1]);
      if (ci === null || ci < 1 || ci > 61 || roP6TheaterFileTag(ci) === ''
        || pc === null || pc < 0 || pc > ROP6_THEATER_BUNDLE_MAX_PARAMS) {
        return refuse('bad-script');
      }
      let raw = [];
      if (pc === 0) {
        if (g[2] !== '') return refuse('param-count');
      } else {
        raw = g[2].split(',');
        if (raw.length !== pc) return refuse('param-count');
      }
      const params = [];
      for (const p of raw) {
        const v = paramField(p);
        if (v === null) return refuse('bad-param');
        params.push(v);
      }
      scripts.push({ ci, tag: roP6TheaterFileTag(ci), params });
      total += 1;
      if (total > ROP6_THEATER_BUNDLE_MAX_SCRIPTS) return refuse('too-many-scripts');
    }
    scenes.push({ title, desc, scripts });
  }
  // Terminator @0x243b88-0x243c18: exactly `end`, then only empty lines.
  if (at >= lines.length || lines[at] !== 'end') return refuse('no-end');
  for (let j = at + 1; j < lines.length; j += 1) {
    if (lines[j] !== '') return refuse('after-end');
  }
  return { bundle: { meta: { st: mst, ss: mss, sp: msp, ev: mev }, scenes } };
}

/** Commit a parsed bundle like @0x243c20-0x243f24: refuse (state
 *  untouched) past the slot/id caps, else add one new story (title =
 *  meta.st) whose scenes and scripts take fresh ids from the counters.
 *  Persisting the .dat (native save @0x243f2c) is the caller's job.
 *  Returns { storyIdx, sceneIdxs } or { refusal, reply }. */
export function importIntoRoP6TheaterState(st, bundle) {
  const newScenes = bundle.scenes.length;
  let newScripts = 0;
  for (const bs of bundle.scenes) newScripts += bs.scripts.length;
  let haveScripts = 0;
  for (const s of st.scenes) haveScripts += s.scripts.length;
  if (st.stories.length >= ROP6_THEATER_STORY_CAP // cmp x3,#0x63 @0x243c44
    || st.scenes.length + newScenes > ROP6_THEATER_SCENE_CAP // cmp #0x1f4 @0x243c88
    || haveScripts + newScripts > ROP6_THEATER_SCRIPT_TOTAL_CAP // #0x1388 @0x243d58
    || st.nextStory + 1 > ROP6_THEATER_ID_SPACE // @0x243d74
    || st.nextScene + newScenes > ROP6_THEATER_ID_SPACE // @0x243d88
    || st.nextScript + newScripts > ROP6_THEATER_ID_SPACE) { // @0x243d9c
    return refuse('no-slots');
  }
  const storyIdx = st.nextStory;
  st.nextStory += 1;
  const story = { idx: storyIdx, title: bundle.meta.st, scenes: [] };
  const sceneIdxs = [];
  for (const bs of bundle.scenes) {
    const idx = st.nextScene;
    st.nextScene += 1;
    story.scenes.push(idx);
    const scripts = bs.scripts.map((r) => {
      const ri = st.nextScript;
      st.nextScript += 1;
      return { ri, ci: r.ci, tag: roP6TheaterFileTag(r.ci), params: r.params.slice() };
    });
    st.scenes.push({ idx, title: bs.title, desc: bs.desc, story: storyIdx, scripts });
    sceneIdxs.push(idx);
  }
  st.stories.push(story); // pushed after its scenes (@0x243f24)
  return { storyIdx, sceneIdxs };
}

/** Encode a pending file-action packet: op u8 + payload-len u32LE +
 *  name + payload (DT3 S4; pop @0x242f0c, push @0x240410/0x2435d8).
 *  Returns a Uint8Array. */
export function encodeRoP6TheaterPending(op, name, payload) {
  const nameBytes = [];
  for (let i = 0; i < name.length; i += 1) nameBytes.push(name.charCodeAt(i) & 0xff);
  const payBytes = typeof payload === 'string'
    ? Array.from(payload).map((c) => c.charCodeAt(0) & 0xff)
    : Array.from(payload);
  const out = new Uint8Array(1 + 4 + nameBytes.length + 1 + payBytes.length);
  out[0] = op & 0xff;
  const len = payBytes.length;
  out[1] = len & 0xff;
  out[2] = (len >> 8) & 0xff;
  out[3] = (len >> 16) & 0xff;
  out[4] = (len >> 24) & 0xff;
  out.set(nameBytes, 5);
  out[5 + nameBytes.length] = 0;
  out.set(payBytes, 5 + nameBytes.length + 1);
  return out;
}
