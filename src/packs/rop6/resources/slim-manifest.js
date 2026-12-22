/** [p6-PH3] The title's own part of the staged manifest (XS-G1 / PH2 S6 P2).
 *
 * `manifest.json` (1,751,980 B staged) gates the boot, but the runtime reads only
 * a projection of it: `kind`, `counts`, `delivery.{containerDir,hotSets}`, `refused`
 * and the 199 `files[containers/*]` pins (boot.js checkManifest + status; assets.js
 * + asset-transport.js seedFromManifest/recOf; no other runtime reader of `files[`,
 * audio/blob pins, or packEntries/opaque/raw). The build derives that projection as
 * `dist/assets6/manifest.boot.json` from the verified full record (scripts/build.mjs;
 * the stage is untouched) and the client prefers it — ONLY in the built bundle:
 *
 * - `ROP6_PH3_SLIM` is an esbuild `--define` (true in dist/b/*.js, undefined in dev
 *   and in every node test). Dev boots and all existing suites therefore fetch
 *   `manifest.json` exactly as before (no extra 404, no wholeLog churn); the dist
 *   bundle fetches the ~28 KB slim part first and falls back to the full record
 *   on any failure (a partial stage still boots).
 * - The slim part carries `fullBytes` + `slimBytes` (stamped by the build) so PH2's
 *   adaptive deferral can size-normalize its link probe: `effectiveMs =
 *   manifestMs * referenceBytes / slimBytes`. Full records carry no stamps and get
 *   factor 1 = PH2's `manifestMs >= deferAfterMs` predicate exactly.
 */

/* global ROP6_PH3_SLIM -- esbuild --define (dist bundle only); never a runtime global. */

export const ROP6_MANIFEST_BOOT = 'manifest.boot.json';
export const ROP6_MANIFEST_FULL = 'manifest.json';
export const ROP6_MANIFEST_KIND = 'rop6.manifest';

/** True only inside the built bundle (the define is replaced at build time). */
export function rop6Ph3SlimEnabled() {
  return typeof ROP6_PH3_SLIM !== 'undefined' && ROP6_PH3_SLIM === true;
}

/** Fetch the slim part when enabled and well-formed, else the full record. Never throws
 *  for the slim leg itself: any slim failure falls back to `manifest.json`. */
export async function rop6FetchManifest(fetchJson) {
  if (rop6Ph3SlimEnabled()) {
    try {
      const slim = await fetchJson(ROP6_MANIFEST_BOOT);
      if (slim && slim.kind === ROP6_MANIFEST_KIND) return slim;
    } catch { /* a missing/unparsable slim part falls back to the full record */ }
  }
  return fetchJson(ROP6_MANIFEST_FULL);
}

/** Size-normalized link probe for PH2's adaptive deferral (PH2 S4: 2500 ms for the
 *  original staged record). Audio filtering can shrink the deployed record by
 *  over 70% without changing the script or image data needed by the story.
 *  Use the unfiltered size when available. Older builds retain their own
 *  full/boot ratio, and an unstamped full record uses the observed time. */
export function rop6Ph3EffectiveMs(manifestMs, manifest) {
  const full = manifest ? Number(manifest.fullBytes) : NaN;
  const slim = manifest ? Number(manifest.slimBytes) : NaN;
  if (!Number.isFinite(full) || !Number.isFinite(slim) || full <= 0 || slim <= 0 || full < slim) return manifestMs;
  const source = manifest?.delivery?.audioDecision?.sourceManifestBytes;
  const reference = Number.isSafeInteger(source) && source > full ? source : full;
  return (manifestMs * reference) / slim;
}

const AUDIO_ALL_MODES = new Set(['all', 'keep-all', 'ship-all', 'keep', 'ship']);
const AUDIO_NONE_MODES = new Set(['none', 'drop-all', 'drop']);

function normalizeAudioRel(name) {
  if (typeof name !== 'string' || !name) return '';
  const clean = name.replace(/^\/+/, '');
  if (!clean || clean === 'audio/') return '';
  return clean.startsWith('audio/') ? clean : `audio/${clean}`;
}

function decisionAudioMode(decision) {
  if (typeof decision.mode === 'string') return decision.mode;
  if (typeof decision.ship === 'string') return decision.ship;
  if (typeof decision.decision === 'string') return decision.decision;
  return null;
}

function decisionAudioConstraint(decision) {
  if (decision === undefined || decision === null) return null;
  if (typeof decision === 'string') return AUDIO_NONE_MODES.has(decision) ? new Set() : null;
  if (typeof decision !== 'object' || Array.isArray(decision)) return null;
  const mode = decisionAudioMode(decision);
  if (AUDIO_NONE_MODES.has(mode) || AUDIO_NONE_MODES.has(decision.ship) || AUDIO_NONE_MODES.has(decision.decision)) {
    return new Set();
  }
  if (mode && AUDIO_ALL_MODES.has(mode)) return null;
  if (!Array.isArray(decision.files)) return null;
  const set = new Set();
  for (const entry of decision.files) {
    const rel = normalizeAudioRel(entry);
    if (rel) set.add(rel);
  }
  return set;
}

function filesAudioSet(files) {
  if (!files || typeof files !== 'object') return null;
  const set = new Set();
  for (const key of Object.keys(files)) {
    if (key.startsWith('audio/')) {
      const rel = normalizeAudioRel(key);
      if (rel) set.add(rel);
    }
  }
  return set.size > 0 ? set : null;
}

/** Build an O(1) audio-presence predicate `(name) => boolean` from a slim or full
 *  Pack 6 manifest (`delivery.audioDecision` when pruned/listed, else `files['audio/...']`
 *  when audio pins exist, defaulting to `true` only when unconstrained). */
export function rop6AudioHasFromManifest(manifest) {
  if (!manifest || typeof manifest !== 'object') return (name) => Boolean(normalizeAudioRel(name));
  const constrained = decisionAudioConstraint(manifest.delivery?.audioDecision)
    ?? filesAudioSet(manifest.files);
  if (!constrained) return (name) => Boolean(normalizeAudioRel(name));
  return (name) => {
    const rel = normalizeAudioRel(name);
    return Boolean(rel && constrained.has(rel));
  };
}
