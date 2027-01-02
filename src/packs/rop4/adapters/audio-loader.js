// @ts-check
/** GAME-PACK 4 (RoP4) audio band: raw `df<1596+i>_0` record decoder +
 *  served-audio index.
 *
 * Native framing (libroomofprey4.arm32 — `.analysis/rop4/spec-content/audio.md`):
 *  - op108 `EventMgr::SetPlayBg 0x83558`: s8 BGM id; `#0x64` (100) restores
 *    the default (`0x835ac`), negative stops (tails to `StopSound 0xc9570`
 *    `0x835a0`), else `PlaySound(soundMgr, id+0x63c, -1, 0) 0xc9574`
 *    (`add r1,#0x630` + `add r1,#0xc 0x83580-88`, `mvn r2,#0`, `mov r3,#0`).
 *  - op109 `SoundMgr::PlaySound 0xc9574` via `EventMgr::SetParam1 0x88708`
 *    (`0x8880c`: `r1 = u8(byte)+0x650+2`, sound manager from `[r3,#0xb0]`,
 *    tail-call PlaySound with r2=1, r3=0).
 *  - `SoundMgr::PlaySound 0xc9574` routes on the id AND the request kind:
 *    `IsBGSound 0xc90e0` (`id-0x63c <= 0x15`, `cmp r1,#0x150000 0xc90ec`)
 *    with r2==-1 takes the BGM arm (`SM_StopBgmSound 0xc9544` → `SM_FreeBGMSound
 *    0xc917c` → `SM_LoadBGMSound(id) 0xc91ac` → `SM_PlayBgmSound(id,1)
 *    0xc949c`); `IsEffSound 0xc90fc` (`id-0x652 <= 0x40`,
 *    `cmp r1,#0x400000 0xc9108`) with r2==1 takes the effect arm
 *    (`SM_StopEffectSound 0xc9514` on slot `[r7,#0x108]`, then
 *    `SM_PlayEffSound(index,0) 0xc9444` where index = id-0x652).
 *  - Both loaders fetch bytes through `CUSTOM_mdaClipPutDataByFile 0x3dd10`
 *    (`tempLocalGetExactFilename 0x3dca4` + `MC::mdaClipPutDataByFile 0xd949c`)
 *    after `MC::mdaClipCreate 0xd97d0`, and both arms play through
 *    `MC::mdaPlay 0xd931c` (`SM_PlayEffSound 0xc9488`, `SM_PlayBgmSound
 *    0xc94fc`). The effect bank is pre-loaded by `SM_LoadEffectSound 0xc923c`,
 *    whose slot loop runs r6 = 0..0x104 step 4 (`cmp r6,#0x104 0xc92e8`) =
 *    65 slots at ids 0x652+0..64 (`add r7,r7,#1 0xc92ec` from 0x652).
 *  - `StopSound 0xc9570` is a 1-instruction branch to `SM_StopBgmSound 0xc9544`.
 *  - The guest holds NO audio codec for this path: no Ogg/Vorbis strings in
 *    the binary, and the in-guest parsers sit on OTHER paths —
 *    `WaveParser::parseFromBuffer 0xe07b0` (WAV/RIFF field walk, sole caller
 *    `MIDASKernelManager::decodeAudioFromBuffer 0xdec98`) and
 *    `SDKSoundManager::loadSound 0x7523c` (`MThd`/MIDI vs `MMMD`/SMAF magic
 *    checks `0x752b0-0x75364`, reached only from `SDKSoundManager::playSound`
 *    itself, which has no game caller). Decode of the band happens
 *    kernel-side (Midas Clip service / Android media stack), outside the guest.
 *
 * Record format (measured from the 87 payloads, NOT assumed): every record is
 * an Ogg container (`OggS` page walk with per-page CRC, exact EOF) whose first
 * packet is a Vorbis identification header (`0x01` + `vorbis`). The decoder
 * below walks the Ogg page envelope exactly and parses the 30-byte Vorbis
 * ident exactly; every byte after the ident packet (comments, codebook setup,
 * audio packets) is counted but marked OPAQUE — no Vorbis decoder is built.
 *
 * Playback: Ogg Vorbis is directly playable in the browser (HTMLAudioElement
 * / Web Audio decodeAudioData) on Chromium/Firefox/Edge with no transcode and
 * no synth — Vorbis is a transform codec, not a sequenced format, so no
 * instrument data ships with it. Safari does not decode Ogg Vorbis: serve a
 * transcoded fallback (AAC/MP3/WAV) there.
 *
 * No DOM, no fs: pure over Uint8Array records / decoded JSON.
 */

export const ROP4_AUDIO_FORMAT = 'roomofprey4-audio-v1';

/** op108 BGM: `id + 0x63c`; loader bound `IsBGSound 0xc90e0` (`<= 0x15`). */
export const ROP4_BGM_ASSET_BASE = 0x63c; // 1596
export const ROP4_BGM_ID_MAX = 0x15; // 21
export const ROP4_BGM_COUNT = 22; // assets 1596..1617
/** op109 SFX: `u8 + 0x652`; loader bound `IsEffSound 0xc90fc` (`<= 0x40`). */
export const ROP4_SFX_ASSET_BASE = 0x652; // 1618
export const ROP4_SFX_ID_MAX = 0x40; // 64
export const ROP4_SFX_COUNT = 65; // assets 1618..1682
/** Whole band: 22 + 65 = 87 contiguous assets 1596..1682. */
export const ROP4_AUDIO_COUNT = 87;
export const ROP4_AUDIO_FIRST_ASSET = 1596;
export const ROP4_AUDIO_LAST_ASSET = 1682;

/** op108 special operands: 100 = restore default, negative = stop. */
export const ROP4_BGM_RESTORE_ID = 100;

/* ------------------------------ CRC-32 (Ogg) ----------------------------- */

/** Ogg page CRC: MSB-first, polynomial 0x04C11DB7 — byte-identical to
 *  `scripts/extract_assets.py::validate_ogg` (NOT IEEE-reflected zlib CRC). */
const CRC_POLY = 0x04c11db7;
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let r = (n << 24) >>> 0;
    for (let k = 0; k < 8; k += 1) r = (r & 0x80000000 ? ((r << 1) ^ CRC_POLY) : (r << 1)) >>> 0;
    t[n] = r;
  }
  return t;
})();

/** Ogg CRC-32 over `bytes` (no xor-in/out, init 0). */
export function rop4Crc32(/** @type {any} */ bytes) {
  let c = 0;
  for (let i = 0; i < bytes.length; i += 1) c = (CRC_TABLE[((c >>> 24) ^ bytes[i]) & 0xff] ^ (c << 8)) >>> 0;
  return c >>> 0;
}

function asBytes(/** @type {any} */ raw, /** @type {any} */ name) {
  if (raw instanceof Uint8Array) return raw;
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  throw new TypeError(`rop4 audio: ${name} must be a Uint8Array`);
}

function u32le(/** @type {any} */ b, /** @type {any} */ o) {
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
}

/* ------------------------------- Ogg walk -------------------------------- */

/**
 * Walk every Ogg page in `bytes` exactly (mirrors
 * `scripts/extract_assets.py::validate_ogg`: magic, version, lacing bounds,
 * payload bounds, per-page CRC, exact EOF, non-empty stream).
 * FAIL-CLOSED: any structural or CRC fault throws — a declared audio record
 * that does not parse is a FAILURE, never a silent skip.
 * Returns the page table; `packets` counts packet terminations (a lacing
 * value < 255 ends a packet, continued across pages).
 */
export function walkRoP4OggPages(/** @type {any} */ raw) {
  const bytes = asBytes(raw, 'ogg');
  const pages = [];
  let off = 0;
  let packets = 0;
  let continued = false;
  while (off < bytes.length) {
    if (bytes.length - off < 27) {
      throw new Error(`rop4 audio: truncated Ogg page header at ${off}`);
    }
    if (bytes[off] !== 0x4f || bytes[off + 1] !== 0x67 || bytes[off + 2] !== 0x67
      || bytes[off + 3] !== 0x53 || bytes[off + 4] !== 0) {
      throw new Error(`rop4 audio: invalid OggS header at ${off}`);
    }
    const headerType = bytes[off + 5];
    const lo = u32le(bytes, off + 6);
    const hi = u32le(bytes, off + 10);
    const granule = hi * 0x100000000 + lo;
    const serial = u32le(bytes, off + 14);
    const seq = u32le(bytes, off + 18);
    const storedCrc = u32le(bytes, off + 22);
    const nseg = bytes[off + 26];
    if (bytes.length - off - 27 < nseg) {
      throw new Error(`rop4 audio: truncated Ogg lacing table at page ${pages.length}`);
    }
    let payloadLen = 0;
    for (let i = 0; i < nseg; i += 1) {
      const v = bytes[off + 27 + i];
      payloadLen += v;
      if (v < 255) {
        packets += 1;
        continued = false;
      } else {
        continued = true;
      }
    }
    const pageLen = 27 + nseg + payloadLen;
    if (payloadLen > bytes.length - off - 27 - nseg) {
      throw new Error(`rop4 audio: Ogg page ${pages.length} payload exceeds bounds`);
    }
    const stored = bytes.slice(off, off + pageLen);
    const zeroed = stored.slice();
    zeroed[22] = 0; zeroed[23] = 0; zeroed[24] = 0; zeroed[25] = 0;
    if (rop4Crc32(zeroed) !== storedCrc) {
      throw new Error(`rop4 audio: Ogg page ${pages.length} CRC mismatch`);
    }
    pages.push({
      index: pages.length,
      offset: off,
      headerType,
      granule,
      serial,
      seq,
      segments: nseg,
      payloadLen,
      pageLen,
    });
    off += pageLen;
  }
  if (pages.length === 0) throw new Error('rop4 audio: empty Ogg stream');
  if (continued) throw new Error('rop4 audio: stream ends mid-packet');
  return { pages, packets, byteLength: bytes.length, exactEof: true };
}

/** Reassemble packet 0 (must terminate inside the walked pages). */
export function rop4OggFirstPacket(/** @type {any} */ raw, /** @type {any} */ walk) {
  const bytes = asBytes(raw, 'ogg-first-packet');
  const out = [];
  for (const pg of walk.pages) {
    let segOff = pg.offset + 27 + pg.segments;
    for (let i = 0; i < pg.segments; i += 1) {
      const v = bytes[pg.offset + 27 + i];
      for (let k = 0; k < v; k += 1) out.push(bytes[segOff + k]);
      segOff += v;
      if (v < 255) return Uint8Array.from(out);
    }
  }
  throw new Error('rop4 audio: first packet never terminates');
}

/**
 * Parse the 30-byte Vorbis identification header (Vorbis I §4.2.2 header
 * decode, exact field layout). Throws unless packet[0] == 0x01 and
 * packet[1..6] == `vorbis`.
 */
export function parseRoP4VorbisIdent(/** @type {any} */ packet) {
  const p = asBytes(packet, 'vorbis-ident');
  if (p.length < 30) throw new Error(`rop4 audio: vorbis ident too short (${p.length} B)`);
  if (p[0] !== 0x01) throw new Error(`rop4 audio: not a vorbis ident packet (type ${p[0]})`);
  if (p[1] !== 0x76 || p[2] !== 0x6f || p[3] !== 0x72 || p[4] !== 0x62
    || p[5] !== 0x69 || p[6] !== 0x73) {
    throw new Error('rop4 audio: first packet is not vorbis');
  }
  const version = u32le(p, 7);
  if (version !== 0) throw new Error(`rop4 audio: vorbis version ${version} != 0`);
  const channels = p[11];
  const sampleRate = u32le(p, 12);
  if (channels === 0) throw new Error('rop4 audio: vorbis channels == 0');
  if (sampleRate === 0) throw new Error('rop4 audio: vorbis sample rate == 0');
  const bitrateMax = u32le(p, 16) | 0;
  const bitrateNominal = u32le(p, 20) | 0;
  const bitrateMin = u32le(p, 24) | 0;
  const blockLo = p[28] & 0x0f;
  const blockHi = (p[28] >> 4) & 0x0f;
  if (blockLo < 6 || blockLo > 13 || blockHi < 6 || blockHi > 13) {
    throw new Error(`rop4 audio: vorbis blocksize out of range (${blockHi},${blockLo})`);
  }
  if ((p[29] & 0x01) !== 1) throw new Error('rop4 audio: vorbis framing bit not set');
  return {
    codec: 'vorbis',
    version,
    channels,
    sampleRate,
    bitrateMax,
    bitrateNominal,
    bitrateMin,
    blocksizeShort: 1 << blockLo,
    blocksizeLong: 1 << blockHi,
    byteLength: 30,
  };
}

/* ------------------------------ id mapping ------------------------------- */

/**
 * Classify a full asset id (1596..1682) into its loader namespace.
 * Bounds are the native range checks, not the corpus: BGM `id-0x63c <= 0x15`
 * (`IsBGSound 0xc90e0`), SFX `id-0x652 <= 0x40` (`IsEffSound 0xc90fc`).
 * Returns { kind: 'bgm'|'sfx', index } or null outside the band.
 */
export function classifyRoP4AudioId(/** @type {any} */ assetId) {
  if (!Number.isInteger(assetId)) return null;
  const bgm = assetId - ROP4_BGM_ASSET_BASE;
  if (bgm >= 0 && bgm <= ROP4_BGM_ID_MAX) return { kind: 'bgm', index: bgm };
  const sfx = assetId - ROP4_SFX_ASSET_BASE;
  if (sfx >= 0 && sfx <= ROP4_SFX_ID_MAX) return { kind: 'sfx', index: sfx };
  return null;
}

/** op108 operand (s8) → { mode, assetId }. 100 restores, negative stops. */
export function resolveRoP4BgmOperand(/** @type {any} */ s8) {
  if (!Number.isInteger(s8) || s8 < -128 || s8 > 127) {
    throw new RangeError(`rop4 audio: op108 operand out of s8 range: ${s8}`);
  }
  if (s8 === ROP4_BGM_RESTORE_ID) return { mode: 'restore', assetId: null };
  if (s8 < 0) return { mode: 'stop', assetId: null };
  if (s8 > ROP4_BGM_ID_MAX) {
    throw new RangeError(`rop4 audio: op108 id ${s8} exceeds loader bound 0x15 (IsBGSound @0xc90e0)`);
  }
  return { mode: 'play', assetId: ROP4_BGM_ASSET_BASE + s8 };
}

/** op109 operand (u8) → full SFX asset id. Loader bound 0x40 (`IsEffSound 0xc90fc`). */
export function resolveRoP4SfxOperand(/** @type {any} */ u8) {
  if (!Number.isInteger(u8) || u8 < 0 || u8 > 255) {
    throw new RangeError(`rop4 audio: op109 operand out of u8 range: ${u8}`);
  }
  if (u8 > ROP4_SFX_ID_MAX) {
    throw new RangeError(`rop4 audio: op109 byte ${u8} exceeds loader bound 0x40 (IsEffSound @0xc90fc)`);
  }
  return ROP4_SFX_ASSET_BASE + u8;
}

/* ------------------------------ record decode ---------------------------- */

/**
 * Decode one audio-band record to structured data. The Ogg page envelope is
 * walked exactly (CRC + exact EOF) and the Vorbis ident header is parsed
 * exactly; every byte after the ident packet is counted in
 * `payloadOpaque` and NOT interpreted (no Vorbis decoder is built).
 */
export function decodeRoP4AudioRecord(/** @type {any} */ raw, /** @type {any} */ assetId, /** @type {any} */ opts = {}) {
  const bytes = asBytes(raw, `df${assetId}_0`);
  const slot = classifyRoP4AudioId(assetId);
  if (!slot) throw new RangeError(`rop4 audio: asset ${assetId} is outside 1596..1682`);
  const walk = walkRoP4OggPages(bytes);
  const first = rop4OggFirstPacket(bytes, walk);
  const ident = parseRoP4VorbisIdent(first);
  let samplesTotal = 0;
  for (const pg of walk.pages) {
    if (pg.granule > samplesTotal) samplesTotal = pg.granule;
  }
  return {
    assetId,
    record: `df${assetId}_0`,
    kind: slot.kind,
    index: slot.index,
    byteLength: bytes.length,
    exactEof: true,
    ogg: {
      pages: walk.pages.length,
      serial: walk.pages[0].serial,
      packets: walk.packets,
      seqOk: walk.pages.every((/** @type {any} */ pg, /** @type {any} */ i) => pg.seq === i),
    },
    vorbis: ident,
    samplesTotal,
    durationSec: ident.sampleRate ? samplesTotal / ident.sampleRate : null,
    payloadOpaque: {
      bytesAfterIdent: bytes.length - first.length,
      note: 'vorbis comments/setup/audio packets: counted, not decoded (no in-guest codec; '
        + 'decode is kernel-side via MC::mdaClipPutDataByFile @0xd949c / MC::mdaPlay @0xd931c)',
    },
    sha256: opts.sha256 ?? null,
  };
}

/* --------------------------- served-manifest build ----------------------- */

/** Build the served bundle from decoded records (must cover the whole band). */
export function buildRoP4AudioManifest(/** @type {any} */ decoded, /** @type {any} */ opts = {}) {
  if (!Array.isArray(decoded) || decoded.length !== ROP4_AUDIO_COUNT) {
    throw new Error(
      `rop4 audio: manifest needs all ${ROP4_AUDIO_COUNT} records, got ${decoded?.length ?? 0}`,
    );
  }
  const byId = new Map(decoded.map((/** @type {any} */ d) => [d.assetId, d]));
  for (let id = ROP4_AUDIO_FIRST_ASSET; id <= ROP4_AUDIO_LAST_ASSET; id += 1) {
    if (!byId.get(id)) throw new Error(`rop4 audio: asset ${id} missing — FAILURE, never a silent skip`);
  }
  const tracks = [...decoded].sort((/** @type {any} */ a, /** @type {any} */ b) => a.assetId - b.assetId).map((/** @type {any} */ d) => ({
    assetId: d.assetId,
    record: d.record,
    kind: d.kind,
    index: d.index,
    vfs: opts.vfsByAsset?.[d.assetId] ?? {},
    ogg: d.ogg,
    vorbis: {
      channels: d.vorbis.channels,
      sampleRate: d.vorbis.sampleRate,
      bitrateNominal: d.vorbis.bitrateNominal,
      blocksizeShort: d.vorbis.blocksizeShort,
      blocksizeLong: d.vorbis.blocksizeLong,
    },
    byteLength: d.byteLength,
    samplesTotal: d.samplesTotal,
    durationSec: d.durationSec,
    payloadOpaque: d.payloadOpaque,
  }));
  const counts = {
    tracks: tracks.length,
    bgm: tracks.filter((/** @type {any} */ t) => t.kind === 'bgm').length,
    sfx: tracks.filter((/** @type {any} */ t) => t.kind === 'sfx').length,
    oggValid: tracks.length,
    vorbisIdent: tracks.length,
  };
  return {
    format: ROP4_AUDIO_FORMAT,
    schemaVersion: 1,
    source: opts.source || {},
    loaderScheme: {
      bgm: {
        op: 108,
        callee: 'EventMgr::SetPlayBg @0x83558',
        assetBase: ROP4_BGM_ASSET_BASE,
        idMax: ROP4_BGM_ID_MAX,
        bound: 'SoundMgr::IsBGSound @0xc90e0 (id-0x63c <= 0x15)',
        play: 'SoundMgr::PlaySound @0xc9574 (r2=-1 arm) -> SM_LoadBGMSound @0xc91ac -> SM_PlayBgmSound @0xc949c',
        stop: 'SoundMgr::StopSound @0xc9570 -> SM_StopBgmSound @0xc9544',
        restoreId: ROP4_BGM_RESTORE_ID,
      },
      sfx: {
        op: 109,
        via: 'EventMgr::SetParam1 @0x88708 (@0x8880c: u8+0x652)',
        assetBase: ROP4_SFX_ASSET_BASE,
        idMax: ROP4_SFX_ID_MAX,
        bound: 'SoundMgr::IsEffSound @0xc90fc (id-0x652 <= 0x40)',
        play: 'SoundMgr::PlaySound @0xc9574 (r2=1 arm) -> SM_PlayEffSound @0xc9444',
        preload: 'SoundMgr::SM_LoadEffectSound @0xc923c (65 slots, cmp r6,#0x104 @0xc92e8)',
      },
      fetch: 'CUSTOM_mdaClipPutDataByFile @0x3dd10 -> MC::mdaClipPutDataByFile @0xd949c; play MC::mdaPlay @0xd931c',
      inGuestCodecsElsewhere:
        'WaveParser::parseFromBuffer @0xe07b0 (WAV; only via MIDASKernelManager::decodeAudioFromBuffer @0xdec98); '
        + 'SDKSoundManager::loadSound @0x7523c MThd/MMMD checks (MIDI/SMAF; no game caller) — neither is on the band path',
    },
    playback: {
      container: 'Ogg',
      codec: 'Vorbis',
      strategy: 'direct',
      synth: null,
      instruments: null,
      directApis: ['HTMLAudioElement', 'Web Audio decodeAudioData'],
      caveat: 'Safari does not decode Ogg Vorbis: serve a transcoded fallback (AAC/MP3/WAV) there',
    },
    verification: opts.verification || {},
    counts,
    tracks,
  };
}

/* ------------------------------ served loader ---------------------------- */

/** Validate + index a served audio.json. Throws on a malformed shape. */
export function loadRoP4Audio(/** @type {any} */ audioJson) {
  if (!audioJson || !Array.isArray(audioJson.tracks) || audioJson.tracks.length !== ROP4_AUDIO_COUNT) {
    throw new Error('rop4 audio: unexpected audio.json');
  }
  const byAssetId = new Map(audioJson.tracks.map((/** @type {any} */ t) => [t.assetId, t]));
  return {
    raw: audioJson,
    counts: { ...(audioJson.counts || {}) },
    tracks: [...audioJson.tracks],
    bgmTracks: audioJson.tracks.filter((/** @type {any} */ t) => t.kind === 'bgm'),
    sfxTracks: audioJson.tracks.filter((/** @type {any} */ t) => t.kind === 'sfx'),
    byAssetId,
  };
}

export function getRoP4AudioTrack(/** @type {any} */ content, /** @type {any} */ assetId) {
  return content?.byAssetId.get(assetId) ?? null;
}
export function getRoP4BgmTrack(/** @type {any} */ content, /** @type {any} */ bgmId) {
  if (!Number.isInteger(bgmId) || bgmId < 0 || bgmId > ROP4_BGM_ID_MAX) return null;
  return content?.byAssetId.get(ROP4_BGM_ASSET_BASE + bgmId) ?? null;
}
export function getRoP4SfxTrack(/** @type {any} */ content, /** @type {any} */ byte) {
  if (!Number.isInteger(byte) || byte < 0 || byte > ROP4_SFX_ID_MAX) return null;
  return content?.byAssetId.get(ROP4_SFX_ASSET_BASE + byte) ?? null;
}
