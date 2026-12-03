// RoP6 theater-mode state (P6-TM, round 10 phase 2).
//
// The bridge's OfflineTheaterService state (theater @server+0xad0, DT3 S3c)
// as a plain-JS struct + the moderncity_theater_state_v1.dat codec. Every
// layout claim below is re-derived from the bridge saver @0x244c38 (this
// lane's probes, TM record S2); DT3 gave the keys/magic, the value grammar
// (| separators, base64 values, line order) is new from the saver bytes.
//
// Layout (saver @0x244c38):
// - story vec @state+0x0, stride 0x38 (add @0x244fe0): id w32 @+0, title
//   (24B flag-first string @+8: flag @+8, len @+0x10, ptr @+0x18, short
//   data @+9), scene-id u32 vec @+0x20 (begin/end/cap).
// - scene vec @state+0x18, stride 0x58 (0x21 mid-loop + 0x37 back-edge
//   @0x24501c): id @+0, title @+8, desc @+0x20, story-link w32 @+0x38
//   (-1 = unattached, createscene @0x246008), script vec @+0x40.
// - script elem stride 0x38 (@0x2453c0): script_idx w32 @+0, cmd_idx w32
//   @+4, tag (24B string @+8), param vec @+0x20 of 24B strings (0x18
//   stride @0x245318).
// - counters: next_story @state+0x30 (createstory @0x2458d4), next_scene
//   @state+0x34 (createscene @0x245fcc), next_script @state+0x38
//   (insertscript @0x24c7c8).
// - pending file-action queue @theater+0x58 (pop @0x242f0c; DT3 S4).
//
// .dat lines (saver emission order):
//   MODERNCITY_THEATER_STATE_V2\n
//   next_story=N\n next_scene=N\n next_script=N\n
//   story=<id>|<b64 title>|<id,id,...>\n   (empty links: trailing | @0x244f70 b.eq)
//   scene=<id>|<b64 title>|<b64 desc>|<storyLink>\n
//   script=<sceneId>|<scriptIdx>|<cmdIdx>|<b64 tag>|<n>|<b64 p0>,<b64 p1>...\n
//   (n=0: trailing | @0x245248 then \n; tag from table[ci+1]:
//   base 0x44e578 = entry[1] (@0x2451f8-0x245200, entries counted from
//   0x44e568), ci clamped 1..61 @0x2451ec-0x2451f4, out-of-range -> empty)
// String values pass the base64 encoder @0x2427f0 (standard alphabet
// @0x127a2e, = padding @0x242904/@0x242920). Ints print SIGNED decimal
// (@0x43fbe0). Separators: 0x7c | @0x244ec4, 0x2c , @0x244ecc,
// 0x0a \n @0x244ec8.

/** .dat file name (bridge @0x11c637). */
export const ROP6_THEATER_DAT_FILE = 'moderncity_theater_state_v1.dat';
/** .dat magic, first line (bridge @0x120d4f). */
export const ROP6_THEATER_DAT_MAGIC = 'MODERNCITY_THEATER_STATE_V2';
/** .dat key lines (bridge @0x124794/@0x130e13/@0x1203bd/@0x11e449/@0x12923b/@0x11e407). */
export const ROP6_THEATER_DAT_KEYS = Object.freeze({
  nextStory: 'next_story=',
  nextScene: 'next_scene=',
  nextScript: 'next_script=',
  story: 'story=',
  scene: 'scene=',
  script: 'script=',
});

/** Story cap: count < 100 enforced (cmp #0x64 @0x245898, b.lo). */
export const ROP6_THEATER_STORY_CAP = 100;
/** Scene cap: count < 500 enforced (cmp #0x1f4 @0x245f70, b.lo). */
export const ROP6_THEATER_SCENE_CAP = 500;
/** Scripts/scene cap: count > 499 fails (cmp #0x1f3 @0x24c6cc, b.hi). */
export const ROP6_THEATER_SCRIPT_CAP = 500;
/** Global script cap: total>>3 < 625, i.e. total < 5000 (@0x24c7a4-0x24c7ac). */
export const ROP6_THEATER_SCRIPT_TOTAL_CAP = 5000;
/** Story-link cap: pre-push link bytes < 397 (99*4=396 < 397), i.e. 100 links (cmp #0x18d @0x24992c, b.lo). */
export const ROP6_THEATER_LINK_CAP = 100;
/** ID-space guard: next_* + new <= 1000001 (cloneScene @0x246c88-0x246cac). */
export const ROP6_THEATER_ID_SPACE = 1000001;

/** Structure strides (saver loop steps @0x244fe0/@0x2453d0/@0x2453c0). */
export const ROP6_THEATER_STRIDES = Object.freeze({ story: 0x38, scene: 0x58, script: 0x38 });

// Script-op vocabulary: 63 {ptr,len} entries @bridge 0x44e568 (fileoff
// 0x44a568), stride 16. [0] = bundle magic (len 29), [1] = empty (len 0),
// [2..62] = the 61 command names (lens verified in-file; ptrs are
// RELA-patched at load so names come from DT3 ops.json, verified against
// the cmd.m2t Lua function names in public/assets6/blobs/cmd.png).
// Usable ci = 1..61 (1-based): all three table readers use base 0x44e578
// = entry[1] (@0x2451f8 saver, @0x24c584 insert, @0x23c908 script-JSON),
// so tag(ci) = entry[ci+1]: ci 1 -> entry[2] PrintSetting (len 12
// @0x44e590, admitted), ci 61 -> entry[62] CameraMove (live). insertscript
// rejects ci-1 >= 61 (sub #1 @0x24c578, cmp #0x3d @0x24c57c, b.hs),
// i.e. ci 0 and ci 62+; the cbz-len leg @0x24c5a0 is unreachable (len 0
// only at entry[1]/[63+], i.e. ci 0/62+, rejected earlier).
export const ROP6_THEATER_OPS = Object.freeze([
  'PrintSetting', 'PrintAlign', 'PrintText', 'PrintDelay', 'PrintDelayEnd',
  'TextWindowOff', 'PrintOrderMonoFade', 'PrintOnceMonoFade',
  'PrintOnceMonoFade2', 'CameraMoveFixedPixel', 'CameraMoveAccelFixedPixel',
  'CameraCenter', 'CameraShake', 'PlayBgmSound', 'VolumeBgmSound',
  'PlayEffectSound', 'VolumeEffectSound', 'PlayVoiceSound',
  'VolumeVoiceSound', 'Reaction', 'Delay', 'DelaySecond', 'CharacterAppear',
  'CharacterLeave', 'CharacterMotion', 'CharacterShake', 'CharacterAllLeave',
  'CharacterY', 'ScreenFadeOut', 'ScreenFadeIn', 'ScreenAllFadeOut',
  'ScreenAllFadeIn', 'ScreenScrollline', 'ScreenFocuslines',
  'ScreenFixedFocuslines', 'ScreenHorizontalFocuslines', 'ScreenCoverOn',
  'ScreenCoverOff', 'ScreenFlashback', 'ScreenFrame', 'ScreenBlur',
  'ScreenNegative', 'ScreenGray', 'ScreenBlendingOn', 'ScreenBlendingOff',
  'ScreenShockOn', 'ScreenShockOff', 'EffectSpritePlay',
  'EffectSpriteChangeMotion', 'EffectSpriteDelete', 'EffectFixedSpritePlay',
  'EffectFixedSpriteDelete', 'EffectDelay', 'CostumeChange',
  'CostumeForceChange', 'CostumeReturn', 'SetBackground', 'CameraFocusOn',
  'CameraFocusOff', 'CameraZoom', 'CameraMove',
]); // device ci 1..61; tag(ci) = OPS[ci-1] (table[ci+1], see above)
export const ROP6_THEATER_CI_MIN = 1;
export const ROP6_THEATER_CI_MAX = 61;

/** cmd_tag for a ci (insert path @0x24c578-5a0), or '' when rejected. */
export function roP6TheaterCmdTag(ci) {
  const n = Math.trunc(ci);
  if (n < 1 || n > 61) return '';
  return ROP6_THEATER_OPS[n - 1] ?? '';
}

/** File/JSON tag for a ci: the saver re-reads table[ci+1] at write time and
 *  clamps ci to 1..61 (sub+cmp @0x2451ec-0x2451f4, b.hi -> empty), so the
 *  tag is ALWAYS table-derived, never the stored string. Server paths admit
 *  the same ci 1..61 (@0x24c578-5a0), so memory/file/JSON agree. */
export function roP6TheaterFileTag(ci) {
  const n = Math.trunc(ci);
  if (n < 1 || n > 61) return '';
  return ROP6_THEATER_OPS[n - 1] ?? '';
}

// ---- base64 (bridge @0x2427f0 semantics: standard alphabet, = padding) ----

const B64ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** UTF-8 bytes of a string (bridge strings are UTF-8; titles are Korean). */
export function roP6TheaterUtf8Bytes(s) {
  const out = [];
  const str = String(s);
  for (let i = 0; i < str.length; i += 1) {
    let cp = str.charCodeAt(i);
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < str.length) {
      const lo = str.charCodeAt(i + 1);
      if (lo >= 0xdc00 && lo <= 0xdfff) {
        cp = 0x10000 + ((cp - 0xd800) << 10) + (lo - 0xdc00);
        i += 1;
      }
    }
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  return out;
}

/** Standard base64 encode of a byte array (matches @0x2427f0 incl. padding). */
export function roP6TheaterB64Encode(bytes) {
  const len = bytes.length;
  let s = '';
  let i = 0;
  for (; i + 2 < len; i += 3) {
    const b0 = bytes[i] & 0xff;
    const b1 = bytes[i + 1] & 0xff;
    const b2 = bytes[i + 2] & 0xff;
    s += B64ABC[b0 >> 2] + B64ABC[((b0 & 3) << 4) | (b1 >> 4)]
      + B64ABC[((b1 & 0xf) << 2) | (b2 >> 6)] + B64ABC[b2 & 0x3f];
  }
  const rem = len - i;
  if (rem === 1) {
    const b0 = bytes[i] & 0xff;
    s += B64ABC[b0 >> 2] + B64ABC[(b0 & 3) << 4] + '==';
  } else if (rem === 2) {
    const b0 = bytes[i] & 0xff;
    const b1 = bytes[i + 1] & 0xff;
    s += B64ABC[b0 >> 2] + B64ABC[((b0 & 3) << 4) | (b1 >> 4)]
      + B64ABC[(b1 & 0xf) << 2] + '=';
  }
  return s;
}

/** Standard base64 decode to bytes; null on any malformed input (never throws). */
export function roP6TheaterB64Decode(s) {
  const str = String(s);
  if (str.length % 4 !== 0) return null;
  const rev = new Map();
  for (let i = 0; i < 64; i += 1) rev.set(B64ABC[i], i);
  const out = [];
  for (let i = 0; i < str.length; i += 4) {
    const c0 = rev.get(str[i]);
    const c1 = rev.get(str[i + 1]);
    const c2 = str[i + 2] === '=' ? -1 : rev.get(str[i + 2]);
    const c3 = str[i + 3] === '=' ? -1 : rev.get(str[i + 3]);
    if (c0 === undefined || c1 === undefined || c2 === undefined || c3 === undefined) return null;
    if ((c2 === -1 && c3 !== -1) || (c3 === -1 && i + 4 !== str.length)) return null;
    out.push(((c0 << 2) | (c1 >> 4)) & 0xff);
    if (c2 >= 0) out.push((((c1 & 0xf) << 4) | (c2 >> 2)) & 0xff);
    if (c3 >= 0) out.push((((c2 & 3) << 6) | c3) & 0xff);
  }
  return out;
}

/** UTF-8 bytes -> string; null on malformed sequences (never throws). */
export function roP6TheaterUtf8Decode(bytes) {
  const out = [];
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i] & 0xff;
    if (b0 < 0x80) { out.push(String.fromCharCode(b0)); i += 1; } else if ((b0 & 0xe0) === 0xc0) {
      if (i + 1 >= bytes.length) return null;
      const b1 = bytes[i + 1] & 0xff;
      if ((b1 & 0xc0) !== 0x80) return null;
      const cp = ((b0 & 0x1f) << 6) | (b1 & 0x3f);
      if (cp < 0x80) return null;
      out.push(String.fromCharCode(cp)); i += 2;
    } else if ((b0 & 0xf0) === 0xe0) {
      if (i + 2 >= bytes.length) return null;
      const b1 = bytes[i + 1] & 0xff;
      const b2 = bytes[i + 2] & 0xff;
      if ((b1 & 0xc0) !== 0x80 || (b2 & 0xc0) !== 0x80) return null;
      const cp = ((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f);
      if (cp < 0x800 || (cp >= 0xd800 && cp <= 0xdfff)) return null;
      out.push(String.fromCharCode(cp)); i += 3;
    } else if ((b0 & 0xf8) === 0xf0) {
      if (i + 3 >= bytes.length) return null;
      const b1 = bytes[i + 1] & 0xff;
      const b2 = bytes[i + 2] & 0xff;
      const b3 = bytes[i + 3] & 0xff;
      if ((b1 & 0xc0) !== 0x80 || (b2 & 0xc0) !== 0x80 || (b3 & 0xc0) !== 0x80) return null;
      const cp = ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
      if (cp < 0x10000 || cp > 0x10ffff) return null;
      const hi = 0xd800 + (((cp - 0x10000) >> 10) & 0x3ff);
      const lo = 0xdc00 + ((cp - 0x10000) & 0x3ff);
      out.push(String.fromCharCode(hi, lo)); i += 4;
    } else return null;
  }
  return out.join('');
}

/** base64(utf8(s)): the .dat/bundle string encoding. */
export function roP6TheaterB64Str(s) {
  return roP6TheaterB64Encode(roP6TheaterUtf8Bytes(s));
}

/** utf8(base64(s)): null on malformed input (never throws). */
export function roP6TheaterUnb64Str(s) {
  const bytes = roP6TheaterB64Decode(s);
  if (!bytes) return s === '' ? '' : null;
  return roP6TheaterUtf8Decode(bytes);
}

// ---- JSON string escaper (bridge @0x23bcc8) ----

const HEXLO = '0123456789abcdef'; // @0x12dfb9

/** JSON-escape a string exactly like @0x23bcc8: \\ \" \b \f \n \r \t
 *  short forms (@0x121f05/@0x125ee4/@0x12ca9c/@0x12b7b1/@0x12fc5c/
 *  @0x1247a0/@0x12e0be), other C0 controls as \u00xx (@0x130e1f),
 *  everything else (incl. all Korean UTF-8) verbatim. */
export function roP6TheaterJsonEscape(s) {
  const str = String(s);
  let out = '';
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    const cp = str.charCodeAt(i);
    if (ch === '"') out += '\\"';
    else if (ch === '\\') out += '\\\\';
    else if (cp === 0x08) out += '\\b';
    else if (cp === 0x09) out += '\\t';
    else if (cp === 0x0a) out += '\\n';
    else if (cp === 0x0c) out += '\\f';
    else if (cp === 0x0d) out += '\\r';
    else if (cp < 0x20) out += `\\u00${HEXLO[(cp >> 4) & 0xf]}${HEXLO[cp & 0xf]}`;
    else out += ch;
  }
  return out;
}

// ---- state ----

/** Fresh theater state: empty vecs, counters initialized to 1
 *  (@B OfflineTheaterService::init 0x239198: movi v0.2s, #1; mov w8, #1). */
export function createRoP6TheaterState() {
  return {
    stories: [], // [{ idx, title, scenes: [sceneIdx...] }] in vec order
    scenes: [], // [{ idx, title, desc, story, scripts: [{ ri, ci, tag, params }] }]
    nextStory: 1,
    nextScene: 1,
    nextScript: 1,
    pending: [], // file-action queue [{ op, name, payload }]
  };
}

/** Deep-clone a theater state (plain data only). */
export function cloneRoP6TheaterState(st) {
  return {
    stories: st.stories.map((s) => ({ idx: s.idx, title: s.title, scenes: s.scenes.slice() })),
    scenes: st.scenes.map((s) => ({
      idx: s.idx,
      title: s.title,
      desc: s.desc,
      story: s.story,
      scripts: s.scripts.map((r) => ({ ri: r.ri, ci: r.ci, tag: r.tag, params: r.params.slice() })),
    })),
    nextStory: st.nextStory | 0,
    nextScene: st.nextScene | 0,
    nextScript: st.nextScript | 0,
    pending: st.pending.map((p) => ({ op: p.op, name: p.name, payload: p.payload })),
  };
}

// ---- .dat codec ----

function datInt(n) {
  return String(Math.trunc(n)); // SIGNED decimal @0x43fbe0
}

function parseDatInt(s) {
  if (!/^-?\d+$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isSafeInteger(n)) return null;
  return n;
}

/** Serialize state to the .dat bytes (saver @0x244c38 order + grammar). */
export function serializeRoP6TheaterDat(st) {
  const L = [];
  L.push(ROP6_THEATER_DAT_MAGIC);
  L.push(`${ROP6_THEATER_DAT_KEYS.nextStory}${datInt(st.nextStory)}`);
  L.push(`${ROP6_THEATER_DAT_KEYS.nextScene}${datInt(st.nextScene)}`);
  L.push(`${ROP6_THEATER_DAT_KEYS.nextScript}${datInt(st.nextScript)}`);
  for (const s of st.stories) {
    L.push(`${ROP6_THEATER_DAT_KEYS.story}${datInt(s.idx)}|${roP6TheaterB64Str(s.title)}|${s.scenes.map(datInt).join(',')}`);
  }
  for (const s of st.scenes) {
    L.push(`${ROP6_THEATER_DAT_KEYS.scene}${datInt(s.idx)}|${roP6TheaterB64Str(s.title)}|${roP6TheaterB64Str(s.desc)}|${datInt(s.story)}`);
  }
  for (const s of st.scenes) {
    for (const r of s.scripts) {
      L.push(`${ROP6_THEATER_DAT_KEYS.script}${datInt(s.idx)}|${datInt(r.ri)}|${datInt(r.ci)}|${roP6TheaterB64Str(roP6TheaterFileTag(r.ci))}|${datInt(r.params.length)}|${r.params.map(roP6TheaterB64Str).join(',')}`);
    }
  }
  return `${L.join('\n')}\n`;
}

function parseScriptDatParams(n, raw) {
  if (n === 0) return raw === '' ? [] : null;
  const parts = raw.split(',');
  if (parts.length !== n) return null;
  const params = [];
  for (const p of parts) {
    const s = roP6TheaterUnb64Str(p);
    if (s === null) return false;
    params.push(s);
  }
  return params;
}

function clampTheaterNextCounters(st) {
  let maxStory = 0;
  for (const s of st.stories) if (s.idx > maxStory) maxStory = s.idx;
  let maxScene = 0;
  let maxScript = 0;
  for (const s of st.scenes) {
    if (s.idx > maxScene) maxScene = s.idx;
    for (const r of s.scripts) if (r.ri > maxScript) maxScript = r.ri;
  }
  st.nextStory = Math.max(1, st.nextStory, maxStory + 1);
  st.nextScene = Math.max(1, st.nextScene, maxScene + 1);
  st.nextScript = Math.max(1, st.nextScript, maxScript + 1);
}

/** Parse .dat bytes (or string) back to state. Returns { state } or
 *  { refusal } — never throws. Magic must match exactly (the main-state
 *  loader precedent @0x232834); unknown keys are skipped; \r is stripped
 *  per line (the import line-split strips \r @0x2430ec-0x243124).
 *  Malformed value lines refuse BY NAME (the loader's strict legs @0x233670
 *  are the main-state precedent; theater G5 keeps the exact fatal set open).
 */
export function parseRoP6TheaterDat(input) {
  let text;
  try {
    if (typeof input === 'string') text = input;
    else if (input instanceof Uint8Array) {
      const dec = roP6TheaterUtf8Decode(Array.from(input));
      if (dec === null) return { refusal: 'rop6-theater-dat-not-utf8' };
      text = dec;
    } else return { refusal: 'rop6-theater-dat-bad-input' };
  } catch {
    return { refusal: 'rop6-theater-dat-bad-input' };
  }
  const lines = text.split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  const magic = lines.length ? (lines[0].endsWith('\r') ? lines[0].slice(0, -1) : lines[0]) : '';
  if (!lines.length || magic !== ROP6_THEATER_DAT_MAGIC) {
    return { refusal: 'rop6-theater-dat-bad-magic' };
  }
  const st = createRoP6TheaterState();
  const byScene = new Map();
  for (let li = 1; li < lines.length; li += 1) {
    const raw = lines[li].endsWith('\r') ? lines[li].slice(0, -1) : lines[li];
    if (raw === '') continue;
    const eq = raw.indexOf('=');
    if (eq < 0) continue; // unknown line: skip (main-state precedent @0x232a64)
    const key = raw.slice(0, eq + 1);
    const val = raw.slice(eq + 1);
    if (key === ROP6_THEATER_DAT_KEYS.nextStory) {
      const n = parseDatInt(val);
      if (n === null) return { refusal: 'rop6-theater-dat-bad-next-story' };
      st.nextStory = n;
    } else if (key === ROP6_THEATER_DAT_KEYS.nextScene) {
      const n = parseDatInt(val);
      if (n === null) return { refusal: 'rop6-theater-dat-bad-next-scene' };
      st.nextScene = n;
    } else if (key === ROP6_THEATER_DAT_KEYS.nextScript) {
      const n = parseDatInt(val);
      if (n === null) return { refusal: 'rop6-theater-dat-bad-next-script' };
      st.nextScript = n;
    } else if (key === ROP6_THEATER_DAT_KEYS.story) {
      const f = val.split('|');
      if (f.length !== 3) return { refusal: 'rop6-theater-dat-bad-story' };
      const idx = parseDatInt(f[0]);
      const title = roP6TheaterUnb64Str(f[1]);
      if (idx === null || title === null) return { refusal: 'rop6-theater-dat-bad-story' };
      const scenes = [];
      if (f[2] !== '') {
        for (const p of f[2].split(',')) {
          const id = parseDatInt(p);
          if (id === null) return { refusal: 'rop6-theater-dat-bad-story' };
          scenes.push(id);
        }
      }
      st.stories.push({ idx, title, scenes });
    } else if (key === ROP6_THEATER_DAT_KEYS.scene) {
      const f = val.split('|');
      if (f.length !== 4) return { refusal: 'rop6-theater-dat-bad-scene' };
      const idx = parseDatInt(f[0]);
      const title = roP6TheaterUnb64Str(f[1]);
      const desc = roP6TheaterUnb64Str(f[2]);
      const story = parseDatInt(f[3]);
      if (idx === null || title === null || desc === null || story === null) {
        return { refusal: 'rop6-theater-dat-bad-scene' };
      }
      const rec = { idx, title, desc, story, scripts: [] };
      st.scenes.push(rec);
      byScene.set(idx, rec);
    } else if (key === ROP6_THEATER_DAT_KEYS.script) {
      const f = val.split('|');
      if (f.length !== 6) return { refusal: 'rop6-theater-dat-bad-script' };
      const sceneId = parseDatInt(f[0]);
      const ri = parseDatInt(f[1]);
      const ci = parseDatInt(f[2]);
      const tag = roP6TheaterUnb64Str(f[3]);
      const n = parseDatInt(f[4]);
      if (sceneId === null || ri === null || ci === null || tag === null || n === null || n < 0) {
        return { refusal: 'rop6-theater-dat-bad-script' };
      }
      const params = parseScriptDatParams(n, f[5]);
      if (params === false) return { refusal: 'rop6-theater-dat-bad-script' };
      if (params === null) return { refusal: 'rop6-theater-dat-bad-script-count' };
      const rec = byScene.get(sceneId);
      if (!rec) return { refusal: 'rop6-theater-dat-script-orphan' };
      rec.scripts.push({ ri, ci, tag, params });
    }
    // else: unknown key — skip.
  }
  clampTheaterNextCounters(st);
  return { state: st };
}
