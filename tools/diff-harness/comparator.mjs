// 4-Channel Lockstep Differential Comparator (Domain B: ARM32 vs JS).
//
// Compares:
//   Channel 1 — Canonical Game State Vector (exact scalar/array/bit-level diff)
//   Channel 2 — Audio & Storage Ordered Call Ledger (call receipts, NOT PCM)
//   Channel 3 — Draw-List & RGB565LE Framebuffer Parity (0 masks, 0 tolerances)
//   Channel 4 — UM_Rand RNG Synchronization Receipts & State Digest
//
// Modes:
//   --mode strict-original : ZERO allowed divergences across all 4 channels.
//   --mode patched         : Divergences allowed ONLY when explained by a
//                            declared ROP*-Bxx patch in `jsObs.patchFired`.
import { createHash } from 'node:crypto';
import { deflateSync, inflateSync } from 'node:zlib';

export const PATCH_MODES = Object.freeze(['strict-original', 'patched']);

// Declarative write-sets for approved behavioral patches (extensible by callers).
export const APPROVED_PATCH_CATALOG = Object.freeze({
  'ROP1-B12': Object.freeze({
    description: 'Own effect sprite bank for non-zero effect IDs (S03-05)',
    channels: Object.freeze(['visual']),
    paths: Object.freeze(['visual.framebuffer', 'visual.draws']),
  }),
  'ROP1-B22': Object.freeze({
    description: 'Approved dialogue text copy-edit overlay',
    channels: Object.freeze(['visual']),
    paths: Object.freeze(['visual.framebuffer', 'visual.draws']),
  }),
  'ROP1-B24': Object.freeze({
    description: 'Approved dialogue text copy-edit overlay',
    channels: Object.freeze(['visual']),
    paths: Object.freeze(['visual.framebuffer', 'visual.draws']),
  }),
  'ROP1-B30': Object.freeze({
    description: 'Full-bag acquisition hold fix',
    channels: Object.freeze(['state', 'visual']),
    paths: Object.freeze(['state.bag', 'state.banks', 'visual.framebuffer']),
  }),
  'ROP1-B40': Object.freeze({
    description: 'Map 27 switchEvent bit 25 progression fix',
    channels: Object.freeze(['state']),
    paths: Object.freeze(['state.banks.event']),
  }),
  'ROP1-B140': Object.freeze({
    description: 'Suppress uninitialized birth-frame down-arrow (S09-01)',
    channels: Object.freeze(['visual']),
    paths: Object.freeze(['visual.framebuffer', 'visual.draws']),
  }),
  'ROP2-B01': Object.freeze({
    description: 'Approved Pack 2 behavioral fix',
    channels: Object.freeze(['state', 'visual']),
    paths: Object.freeze(['state', 'visual']),
  }),
  'ROP2-B04': Object.freeze({
    description: 'Pack 2 retired NetMenu offline popup',
    channels: Object.freeze(['state', 'visual']),
    paths: Object.freeze(['state', 'visual']),
  }),
  'ROP3-D1': Object.freeze({
    description: 'Pack 3 offline service contract decision D1',
    channels: Object.freeze(['state', 'ledgers', 'visual']),
    paths: Object.freeze(['state', 'ledgers.storage', 'visual']),
  }),
  'ROP4-B01': Object.freeze({
    description: 'Pack 4 approved condition evaluation fix',
    channels: Object.freeze(['state']),
    paths: Object.freeze(['state']),
  }),
});

export function sha256Hex(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

export function decodeRgb565Frame(visual) {
  if (!visual) return null;
  if (visual.framebuffer_raw) {
    return Buffer.isBuffer(visual.framebuffer_raw)
      ? visual.framebuffer_raw
      : Buffer.from(visual.framebuffer_raw);
  }
  if (!visual.framebuffer_deflate_b64) return null;
  const raw = inflateSync(Buffer.from(visual.framebuffer_deflate_b64, 'base64'));
  const expectedBytes = (visual.width || 0) * (visual.height || 0) * 2;
  if (expectedBytes > 0 && raw.length !== expectedBytes) {
    throw new Error(`RGB565 framebuffer byte length mismatch: got ${raw.length}, expected ${expectedBytes}`);
  }
  if (visual.framebuffer_sha256 && sha256Hex(raw) !== visual.framebuffer_sha256) {
    throw new Error('RGB565 framebuffer SHA-256 integrity mismatch');
  }
  return raw;
}

export function compareRgb565Buffers(nativeBuf, jsBuf, width, height) {
  const expected = width * height * 2;
  if (nativeBuf.length !== expected || jsBuf.length !== expected) {
    throw new Error(`Expected ${expected}-byte RGB565 buffers (${width}x${height})`);
  }
  let different = 0;
  let maxDelta = 0;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  const first = [];
  const totalPixels = width * height;
  for (let p = 0; p < totalPixels; p += 1) {
    const a = nativeBuf.readUInt16LE(p * 2);
    const b = jsBuf.readUInt16LE(p * 2);
    if (a === b) continue;
    different += 1;
    const x = p % width;
    const y = Math.floor(p / width);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    const delta = Math.max(
      Math.abs((a >>> 11) - (b >>> 11)),
      Math.abs(((a >>> 5) & 63) - ((b >>> 5) & 63)),
      Math.abs((a & 31) - (b & 31)),
    );
    if (delta > maxDelta) maxDelta = delta;
    if (first.length < 8) {
      first.push({ x, y, native565: a, js565: b, xor: a ^ b, delta });
    }
  }
  return {
    width,
    height,
    different_pixels: different,
    max_component_delta: maxDelta,
    bounds: different > 0 ? [minX, minY, maxX, maxY] : null,
    first,
    native_sha256: sha256Hex(nativeBuf),
    js_sha256: sha256Hex(jsBuf),
  };
}

export function compareRgb565WithRgba8(native565, jsRgba, width, height) {
  const totalPixels = width * height;
  if (native565.length !== totalPixels * 2 || jsRgba.length !== totalPixels * 4) {
    throw new Error(`Invalid buffer dimensions for ${width}x${height} RGB565 vs RGBA8 comparison`);
  }
  let rgb565Diff = 0;
  let rgbaDiff = 0;
  let nonOpaque = 0;
  let maxDelta = 0;
  const first = [];
  for (let p = 0; p < totalPixels; p += 1) {
    const a = native565.readUInt16LE(p * 2);
    const q = p * 4;
    const r = jsRgba[q];
    const g = jsRgba[q + 1];
    const bl = jsRgba[q + 2];
    const al = jsRgba[q + 3];
    const b = ((r >> 3) << 11) | ((g >> 2) << 5) | (bl >> 3);
    const nr = Math.round((a >>> 11) * 255 / 31);
    const ng = Math.round(((a >>> 5) & 63) * 255 / 63);
    const nb = Math.round((a & 31) * 255 / 31);
    if (r !== nr || g !== ng || bl !== nb || al !== 255) rgbaDiff += 1;
    if (al !== 255) nonOpaque += 1;
    if (a === b && al === 255) continue;
    rgb565Diff += 1;
    const delta = Math.max(
      Math.abs((a >>> 11) - (b >>> 11)),
      Math.abs(((a >>> 5) & 63) - ((b >>> 5) & 63)),
      Math.abs((a & 31) - (b & 31)),
    );
    if (delta > maxDelta) maxDelta = delta;
    if (first.length < 8) {
      first.push({ x: p % width, y: Math.floor(p / width), native565: a, js565: b, alpha: al, delta });
    }
  }
  const classification = rgb565Diff > 0
    ? 'RGB565_DIVERGENCE'
    : rgbaDiff > 0
      ? 'SAME_RGB565_BUCKET_RGBA8_DIFFERENCE'
      : 'EXACT_RGBA8';
  return {
    different_pixels: rgb565Diff,
    rgba_different_pixels: rgbaDiff,
    non_opaque_pixels: nonOpaque,
    max_component_delta: maxDelta,
    classification,
    first,
  };
}

function countBits(n) {
  let v = n >>> 0;
  let c = 0;
  while (v) {
    c += v & 1;
    v >>>= 1;
  }
  return c;
}

function diffValues(a, b, path, out, limit = 64) {
  if (out.length >= limit) return;
  if (Object.is(a, b)) return;
  if (Number.isInteger(a) && Number.isInteger(b)) {
    const xor = (a ^ b) >>> 0;
    out.push({
      channel: 'state',
      path,
      kind: 'int-mismatch',
      nativeValue: a,
      jsValue: b,
      xorMask: xor,
      differingBits: countBits(xor),
    });
    return;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) {
      out.push({ channel: 'state', path, kind: 'array-length', nativeValue: a.length, jsValue: b.length });
      return;
    }
    for (let i = 0; i < a.length; i += 1) {
      diffValues(a[i], b[i], `${path}[${i}]`, out, limit);
      if (out.length >= limit) return;
    }
    return;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
    for (const k of keys) {
      diffValues(a[k], b[k], `${path}.${k}`, out, limit);
      if (out.length >= limit) return;
    }
    return;
  }
  out.push({ channel: 'state', path, kind: 'value-mismatch', nativeValue: a, jsValue: b });
}

export function diffStateVectors(nativeState, jsState) {
  const diffs = [];
  diffValues(nativeState ?? null, jsState ?? null, 'state', diffs);
  return { ok: diffs.length === 0, diffs };
}

function stableJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stableJson(value[k])}`).join(',')}}`;
}

function compareLedgerStream(nativeList, jsList, subpath) {
  const a = Array.isArray(nativeList) ? nativeList : [];
  const b = Array.isArray(jsList) ? jsList : [];
  const diffs = [];
  const maxLen = Math.max(a.length, b.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (i >= a.length || i >= b.length || stableJson(a[i]) !== stableJson(b[i])) {
      diffs.push({
        channel: 'ledgers',
        path: `${subpath}[${i}]`,
        kind: i >= a.length ? 'extra-js-call' : i >= b.length ? 'missing-js-call' : 'ledger-entry-mismatch',
        nativeValue: a[i] ?? null,
        jsValue: b[i] ?? null,
      });
      if (diffs.length >= 32) break;
    }
  }
  return diffs;
}

export function diffLedgers(nativeLedgers, jsLedgers) {
  const diffs = [
    ...compareLedgerStream(nativeLedgers?.audio, jsLedgers?.audio, 'ledgers.audio'),
    ...compareLedgerStream(nativeLedgers?.storage, jsLedgers?.storage, 'ledgers.storage'),
  ];
  return {
    ok: diffs.length === 0,
    domain: 'audio-and-storage-call-ledger-not-pcm',
    diffs,
  };
}

export function diffVisuals(nativeVisual, jsVisual) {
  const diffs = [];
  let pixelSummary = null;
  const nv = nativeVisual ?? {};
  const jv = jsVisual ?? {};

  if ((nv.width ?? null) !== (jv.width ?? null) || (nv.height ?? null) !== (jv.height ?? null)) {
    diffs.push({
      channel: 'visual',
      path: 'visual.dimensions',
      kind: 'dimension-mismatch',
      nativeValue: [nv.width ?? null, nv.height ?? null],
      jsValue: [jv.width ?? null, jv.height ?? null],
    });
  }

  const nDraws = Array.isArray(nv.draws) ? nv.draws : [];
  const jDraws = Array.isArray(jv.draws) ? jv.draws : [];
  if (nDraws.length !== jDraws.length || stableJson(nDraws) !== stableJson(jDraws)) {
    let firstIdx = 0;
    const lim = Math.max(nDraws.length, jDraws.length);
    while (firstIdx < lim && stableJson(nDraws[firstIdx]) === stableJson(jDraws[firstIdx])) firstIdx += 1;
    diffs.push({
      channel: 'visual',
      path: `visual.draws[${firstIdx}]`,
      kind: 'draw-list-mismatch',
      nativeValue: nDraws[firstIdx] ?? null,
      jsValue: jDraws[firstIdx] ?? null,
      nativeCount: nDraws.length,
      jsCount: jDraws.length,
    });
  }

  const nBuf = decodeRgb565Frame(nv);
  const jBuf = decodeRgb565Frame(jv);
  if (nBuf && jv.rgba_raw) {
    const rgbaBuf = Buffer.isBuffer(jv.rgba_raw) ? jv.rgba_raw : Buffer.from(jv.rgba_raw);
    pixelSummary = compareRgb565WithRgba8(nBuf, rgbaBuf, nv.width, nv.height);
    if (pixelSummary.different_pixels > 0) {
      diffs.push({
        channel: 'visual',
        path: 'visual.framebuffer',
        kind: 'rgb565-pixel-mismatch',
        different_pixels: pixelSummary.different_pixels,
        max_component_delta: pixelSummary.max_component_delta,
        first: pixelSummary.first,
      });
    }
  } else if (nBuf && jBuf) {
    pixelSummary = compareRgb565Buffers(nBuf, jBuf, nv.width, nv.height);
    if (pixelSummary.different_pixels > 0) {
      diffs.push({
        channel: 'visual',
        path: 'visual.framebuffer',
        kind: 'rgb565-pixel-mismatch',
        different_pixels: pixelSummary.different_pixels,
        bounds: pixelSummary.bounds,
        max_component_delta: pixelSummary.max_component_delta,
        first: pixelSummary.first,
        native_sha256: pixelSummary.native_sha256,
        js_sha256: pixelSummary.js_sha256,
      });
    }
  } else if (nv.framebuffer_sha256 && jv.framebuffer_sha256 && nv.framebuffer_sha256 !== jv.framebuffer_sha256) {
    diffs.push({
      channel: 'visual',
      path: 'visual.framebuffer',
      kind: 'framebuffer-hash-mismatch',
      nativeValue: nv.framebuffer_sha256,
      jsValue: jv.framebuffer_sha256,
    });
  }

  return { ok: diffs.length === 0, pixelSummary, diffs };
}

export function diffRng(nativeRng, jsRng) {
  const diffs = [];
  const nr = nativeRng ?? {};
  const jr = jsRng ?? {};
  if ((nr.total_calls ?? 0) !== (jr.total_calls ?? 0)) {
    diffs.push({
      channel: 'rng',
      path: 'rng.total_calls',
      kind: 'rng-call-count',
      nativeValue: nr.total_calls ?? 0,
      jsValue: jr.total_calls ?? 0,
    });
  }
  const nCalls = Array.isArray(nr.calls) ? nr.calls : [];
  const jCalls = Array.isArray(jr.calls) ? jr.calls : [];
  const lim = Math.max(nCalls.length, jCalls.length);
  for (let i = 0; i < lim; i += 1) {
    if (stableJson(nCalls[i]) !== stableJson(jCalls[i])) {
      diffs.push({
        channel: 'rng',
        path: `rng.calls[${i}]`,
        kind: 'rng-draw-mismatch',
        nativeValue: nCalls[i] ?? null,
        jsValue: jCalls[i] ?? null,
      });
      if (diffs.length >= 16) break;
    }
  }
  if (nr.state_digest && jr.state_digest && nr.state_digest !== jr.state_digest) {
    diffs.push({
      channel: 'rng',
      path: 'rng.state_digest',
      kind: 'rng-state-digest',
      nativeValue: nr.state_digest,
      jsValue: jr.state_digest,
    });
  }
  return { ok: diffs.length === 0, diffs };
}

function diffExplainedByPatch(diff, patchEvent, catalog) {
  const id = patchEvent?.id;
  if (typeof id !== 'string' || !/^ROP[1-6]-[BD]\d+$/.test(id)) return null;
  const spec = catalog[id] || null;
  const allowedChannels = patchEvent.channels ?? spec?.channels ?? [];
  const allowedPaths = patchEvent.paths ?? spec?.paths ?? [];
  if (allowedChannels.length > 0 && !allowedChannels.includes(diff.channel)) return null;
  if (allowedPaths.length === 0) return spec ? { id, reason: spec.description } : null;
  const matched = allowedPaths.some(
    (prefix) => diff.path === prefix || diff.path.startsWith(`${prefix}.`) || diff.path.startsWith(`${prefix}[`),
  );
  if (!matched) return null;
  return {
    id,
    site: patchEvent.site ?? null,
    reason: patchEvent.reason ?? spec?.description ?? `Declared write-set for ${id}`,
  };
}

// Raw ARM32 C-pointer / vtable / guest-memory fields excluded from the
// semantic-scope state projection (mirrors `DEFAULT_SEMANTIC_EXCLUDES` in
// `./patch-catalog.mjs`; kept local to avoid a circular import).
const SEMANTIC_EXCLUDED_FIELDS = Object.freeze([
  'owners',
  'loadWhat',
  'loadStep',
  'mainFrame',
  'frameVtable',
  'gameDataSha256',
  'gameDataHead',
]);

function projectSemanticState(nativeState, jsState, semanticFields) {
  const native = nativeState && typeof nativeState === 'object' ? nativeState : {};
  const js = jsState && typeof jsState === 'object' ? jsState : {};
  const nativeKeys = Object.keys(native);
  const jsKeys = Object.keys(js);
  const nativeKeySet = new Set(nativeKeys);
  const jsKeySet = new Set(jsKeys);
  const unmappedKeys = [
    ...nativeKeys.filter((k) => !jsKeySet.has(k)),
    ...jsKeys.filter((k) => !nativeKeySet.has(k)),
  ].sort();

  let wanted = null;
  if (semanticFields != null) {
    if (!Array.isArray(semanticFields) && !(semanticFields instanceof Set)) {
      throw new RangeError('compareStep: semanticFields must be an array of field names or null');
    }
    wanted = new Set(semanticFields);
  }
  const excluded = wanted ? null : new Set(SEMANTIC_EXCLUDED_FIELDS);

  const projectedNative = {};
  const projectedJs = {};
  for (const k of nativeKeys) {
    if (!jsKeySet.has(k)) continue;
    if (wanted ? !wanted.has(k) : excluded.has(k)) continue;
    projectedNative[k] = native[k];
    projectedJs[k] = js[k];
  }

  const missingDiffs = [];
  if (wanted) {
    for (const k of unmappedKeys) {
      if (!wanted.has(k)) continue;
      const onNative = nativeKeySet.has(k);
      missingDiffs.push({
        channel: 'state',
        path: `state.${k}`,
        kind: onNative ? 'missing-js-field' : 'missing-native-field',
        nativeValue: onNative ? native[k] : null,
        jsValue: onNative ? null : js[k],
      });
    }
  }
  return { projectedNative, projectedJs, unmappedKeys, missingDiffs };
}

function ledgerEntryCount(ledgers) {
  if (!ledgers || typeof ledgers !== 'object') return 0;
  return (Array.isArray(ledgers.audio) ? ledgers.audio.length : 0)
    + (Array.isArray(ledgers.storage) ? ledgers.storage.length : 0);
}

function hasFramebufferBytes(visual) {
  return Boolean(visual && (visual.framebuffer_raw || visual.framebuffer_deflate_b64));
}

export function compareStep(nativeObs, jsObs, options = {}) {
  const {
    mode = 'strict-original',
    channelScope = 'full',
    semanticFields = null,
    patchCatalog = null,
    includeLedgers = false,
  } = options ?? {};
  if (!PATCH_MODES.includes(mode)) {
    throw new RangeError(`Invalid comparator mode '${mode}'; expected one of ${PATCH_MODES.join(', ')}`);
  }
  if (channelScope !== 'full' && channelScope !== 'semantic') {
    throw new RangeError(`Invalid channelScope '${channelScope}'; expected 'full' or 'semantic'`);
  }
  const catalog = patchCatalog ?? APPROVED_PATCH_CATALOG;

  let stateRes;
  let ledgerRes;
  let visualRes;
  let rngRes;
  if (channelScope === 'semantic') {
    const { projectedNative, projectedJs, unmappedKeys, missingDiffs } =
      projectSemanticState(nativeObs?.state, jsObs?.state, semanticFields);
    const base = diffStateVectors(projectedNative, projectedJs);
    const stateDiffs = [...missingDiffs, ...base.diffs];
    stateRes = { ok: stateDiffs.length === 0, diffs: stateDiffs, unmappedKeys };

    const nativeRng = nativeObs?.rng;
    const jsRng = jsObs?.rng;
    rngRes = nativeRng?.mode === 'inject' && jsRng?.mode === 'inject'
      ? diffRng(nativeRng, jsRng)
      : { ok: true, diffs: [], skipped: true };

    const nativeLedgers = nativeObs?.ledgers;
    const jsLedgers = jsObs?.ledgers;
    const compareLedgersNow = includeLedgers === true
      || (nativeLedgers != null && jsLedgers != null
        && (ledgerEntryCount(nativeLedgers) > 0 || ledgerEntryCount(jsLedgers) > 0));
    ledgerRes = compareLedgersNow
      ? diffLedgers(nativeLedgers, jsLedgers)
      : { ok: true, domain: 'audio-and-storage-call-ledger-not-pcm', diffs: [], skipped: true };

    const nativeVisual = nativeObs?.visual;
    const jsVisual = jsObs?.visual;
    const bothVisual = nativeVisual != null && jsVisual != null;
    const bothFb = hasFramebufferBytes(nativeVisual) && hasFramebufferBytes(jsVisual);
    const anyDraws = bothVisual
      && ((Array.isArray(nativeVisual?.draws) && nativeVisual.draws.length > 0)
        || (Array.isArray(jsVisual?.draws) && jsVisual.draws.length > 0));
    visualRes = bothFb || anyDraws
      ? diffVisuals(nativeVisual, jsVisual)
      : { ok: true, pixelSummary: null, diffs: [], skipped: true };
  } else {
    stateRes = diffStateVectors(nativeObs?.state, jsObs?.state);
    ledgerRes = diffLedgers(nativeObs?.ledgers, jsObs?.ledgers);
    visualRes = diffVisuals(nativeObs?.visual, jsObs?.visual);
    rngRes = diffRng(nativeObs?.rng, jsObs?.rng);
  }

  const allDiffs = [...stateRes.diffs, ...ledgerRes.diffs, ...visualRes.diffs, ...rngRes.diffs];
  const patchFired = Array.isArray(jsObs?.patchFired) ? jsObs.patchFired : [];
  const explainedDiffs = [];
  const unexplainedDiffs = [];

  for (const diff of allDiffs) {
    let explanation = null;
    if (mode === 'patched' && patchFired.length > 0) {
      for (const patchEvent of patchFired) {
        explanation = diffExplainedByPatch(diff, patchEvent, catalog);
        if (explanation) break;
      }
    }
    if (explanation) {
      explainedDiffs.push({ ...diff, explainedBy: explanation });
    } else {
      unexplainedDiffs.push(diff);
    }
  }

  const result = {
    ok: unexplainedDiffs.length === 0,
    mode,
    step: nativeObs?.step ?? jsObs?.step ?? 0,
    channels: {
      state: stateRes,
      ledgers: ledgerRes,
      visual: visualRes,
      rng: rngRes,
    },
    diffs: allDiffs,
    unexplainedDiffs,
    explainedDiffs,
    patchFired,
  };
  if (channelScope === 'semantic') result.channelScope = 'semantic';
  return result;
}

export function injectCanaryMutation(obs, kind = 'state-1bit', options = {}) {
  const mutated = structuredClone(obs);
  if (kind === 'state-1bit') {
    const state = mutated.state || {};
    if (state.banks && typeof state.banks === 'object') {
      const bankName = options.bank || Object.keys(state.banks)[0];
      const bank = state.banks[bankName];
      if (Array.isArray(bank) && bank.length > 0) {
        const idx = options.index ?? 0;
        const bit = options.bit ?? 0;
        bank[idx] = (bank[idx] ^ (1 << bit)) & 0xFF;
        return { mutated, injected: { channel: 'state', path: `state.banks.${bankName}[${idx}]`, bit } };
      }
    }
    if (Array.isArray(state.gameDataHead) && state.gameDataHead.length > 0) {
      state.gameDataHead[0] = (state.gameDataHead[0] ^ 1) & 0xFF;
      return { mutated, injected: { channel: 'state', path: 'state.gameDataHead[0]', bit: 0 } };
    }
    state.mapId = ((state.mapId ?? 0) ^ 1);
    mutated.state = state;
    return { mutated, injected: { channel: 'state', path: 'state.mapId', bit: 0 } };
  }

  if (kind === 'pixel-1px') {
    const raw = decodeRgb565Frame(mutated.visual);
    if (!raw) throw new Error('pixel-1px canary requires framebuffer_deflate_b64 or framebuffer_raw');
    const copy = Buffer.from(raw);
    const width = mutated.visual.width;
    const x = options.x ?? 0;
    const y = options.y ?? 0;
    const offset = (y * width + x) * 2;
    const before = copy.readUInt16LE(offset);
    const after = before ^ 1;
    copy.writeUInt16LE(after, offset);
    mutated.visual.framebuffer_sha256 = sha256Hex(copy);
    mutated.visual.framebuffer_deflate_b64 = deflateSync(copy, { level: 1 }).toString('base64');
    return { mutated, injected: { channel: 'visual', path: 'visual.framebuffer', x, y, before, after } };
  }

  if (kind === 'ledger') {
    mutated.ledgers = mutated.ledgers || { audio: [], storage: [] };
    mutated.ledgers.audio.push({ op: 'play', name: 'canary_unexpected.ogg', parameter: 1 });
    return { mutated, injected: { channel: 'ledgers', path: 'ledgers.audio' } };
  }

  if (kind === 'rng') {
    mutated.rng = mutated.rng || { calls: [], total_calls: 0, state_digest: '' };
    mutated.rng.total_calls = (mutated.rng.total_calls ?? 0) + 1;
    return { mutated, injected: { channel: 'rng', path: 'rng.total_calls' } };
  }

  throw new RangeError(`Unknown canary mutation kind: ${kind}`);
}
