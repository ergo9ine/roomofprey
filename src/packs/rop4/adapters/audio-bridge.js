// @ts-check
/**
 * Pack 4 audio bridge: the VM's staged-track player, the UI-sound host,
 * the front-end `PlaySound`/`StopSound`/`SM_Pause`/`SM_Resume` seam, and the
 * media-port suspend/resume pair.
 *
 * Playback keeps `createRoP4AudioPlayer` (the native namespace/gate model);
 * the element factory prefers a runtime media-port element and falls back to
 * the host `Audio` constructor for the headless `FakeAudio` stubs.
 */

import { siteBaseFromUrl, resolveAssetSrc } from '../../../resources/assets.js';
import { createRoP4AudioPlayer, createRoP4AudioHost } from '../presentation/ui/audio-host.js';

/**
 * @param {string} src
 * @param {any} host
 * @returns {any}
 */
function createAudioElement(src, host) {
  const portEl = host.ports.media?.createElement?.(src);
  if (portEl && typeof portEl.play === 'function') {
    try { portEl.style.display = 'none'; } catch { /* expected: tag is best-effort */ }
    if (host.audioBox && portEl.parentNode !== host.audioBox) {
      try { host.audioBox.appendChild(portEl); } catch { /* expected: attach is best-effort */ }
    }
    return portEl;
  }
  const AudioCtor = host.win?.Audio ?? globalThis.Audio;
  if (typeof AudioCtor !== 'function') return null;
  const el = new AudioCtor(src);
  try { el.style.display = 'none'; } catch { /* expected: tag is best-effort */ }
  try { host.audioBox?.appendChild?.(el); } catch { /* expected: attach is best-effort */ }
  return el;
}

/** @param {any} host @returns {void} */
export function createRop4AudioBridge(host) {
  installAudioPlayback(host);
  installAudioUi(host);
  installAudioFront(host);
}

/** @param {any} host @returns {any} */
function installAudioPlayback(host) {
  host.publishAudio = /** @param {any} key @param {any} value @returns {any} */ (key, value) => {
    try {
      if (value === null || value === undefined) delete host.canvas.dataset[key];
      else host.canvas.dataset[key] = String(value);
    } catch { /* expected: dataset publish is best-effort */ }
  };

  /** Play the VM audio effects recorded since the last drain. */
  host.drainAudio = () => {
    if (!host.gate.isCurrent(host.token) || !host.rop4Boot) return null;
    let descriptors = [];
    try {
      const fresh = host.rop4Boot.session.effects.slice(host.audioCursor);
      host.audioCursor = host.rop4Boot.session.effects.length;
      descriptors = host.rop4Boot.audioHost.consumeEffects(fresh);
    } catch (error) {
      host.publishAudio('rop4AudioError', String((/** @type {any} */ (error))?.message ?? error).slice(0, 160));
      return null;
    }
    let bgm = null;
    let sfx = null;
    for (const descriptor of descriptors) {
      if (!descriptor || typeof descriptor.action !== 'string') continue;
      try {
        if (descriptor.kind === 'bgm') {
          host.audioPlayer.playBgm(descriptor);
          if (descriptor.action === 'play') {
            bgm = `play:${descriptor.bgmId}`;
            host.publishAudio('rop4AudioBgmSrc', descriptor.src);
          } else if (descriptor.action === 'stop') {
            bgm = 'stop';
          } else if (descriptor.action === 'none') {
            bgm = `none:${descriptor.reason ?? 'none'}`;
          } else {
            bgm = `skip:${descriptor.reason ?? 'skip'}`;
          }
        } else if (descriptor.kind === 'sfx' && descriptor.action === 'play') {
          host.audioPlayer.playSfx(descriptor);
          sfx = `play:${descriptor.byte}`;
        }
      } catch (error) {
        host.publishAudio('rop4AudioError', String((/** @type {any} */ (error))?.message ?? error).slice(0, 160));
      }
    }
    if (bgm !== null) host.publishAudio('rop4AudioBgm', bgm);
    if (sfx !== null) host.publishAudio('rop4AudioSfx', sfx);
    try {
      const snap = host.audioPlayer.snapshot();
      host.publishAudio('rop4AudioBlocked', snap.blocked ? '1' : null);
      if (snap.error) host.publishAudio('rop4AudioError', snap.error);
    } catch { /* expected: snapshot is best-effort */ }
    return descriptors;
  };

}

/** @param {any} host @returns {any} */
function installAudioUi(host) {
  host.uiAudioHostGet = async () => {
    if (host.rop4Boot?.audioHost) return host.rop4Boot.audioHost;
    if (host.uiAudioHost) return host.uiAudioHost;
    try {
      const [audioJson, manifestJson] = await Promise.all([
        host.fetchJson('audio.json').catch(() => null),
        host.fetchJson('manifest.json').catch(() => null),
      ]);
      const siteBase = siteBaseFromUrl(host.locationHref());
      const byRecord = new Map();
      for (const entry of manifestJson?.audio ?? []) {
        if (entry?.name && entry?.src) byRecord.set(entry.name, resolveAssetSrc(entry.src, siteBase));
      }
      const srcFor = /** @param {any} track @returns {any} */ (track) => {
        const byManifest = track?.record ? byRecord.get(track.record) : null;
        if (byManifest) return byManifest;
        const hash = track?.vfs?.hash;
        if (typeof hash === 'string' && /^[0-9a-f]+$/.test(hash)) return resolveAssetSrc(`/assets4/audio/${hash}.ogg`, siteBase);
        return null;
      };
      host.uiAudioHost = createRoP4AudioHost(/** @type {any} */ ({
        tracks: Array.isArray(audioJson?.tracks) ? audioJson.tracks : [],
        srcFor,
      }));
    } catch { host.uiAudioHost = null; }
    return host.uiAudioHost;
  };

  host.uiSfx = /** @param {any} soundId @param {any} site @returns {Promise<any>} */ async (soundId, site) => {
    try {
      const uiHost = await host.uiAudioHostGet();
      if (!uiHost) return;
      const [descriptor] = uiHost.consumeEffects([{ type: 'sound', soundId }]);
      if (descriptor?.kind === 'sfx' && descriptor.action === 'play') {
        host.audioPlayer.playSfx(descriptor);
        host.publishAudio('rop4AudioSfx', `ui:${descriptor.byte}`);
      }
      host.canvas.dataset.rop4AudioUiSfx = `${soundId}:${descriptor?.action ?? 'none'}:${descriptor?.reason ?? 'play'}:${site}`;
    } catch { /* expected: the click sound never breaks the tap path */ }
  };

}

/** @param {any} host @returns {any} */
function installAudioFront(host) {
  host.frontSound = /** @param {any} req @returns {Promise<any>} */ async (req) => {
    try {
      const uiHost = await host.uiAudioHostGet();
      const options = host.optionsRead();
      uiHost?.setOptionBytes?.({ bgm: options[1] & 0xff, sfx: options[2] & 0xff });
      if (req.kind === 'PlaySound') {
        const bg = req.id - 0x63c;
        if (bg >= 0 && bg <= 0x15) {
          const [d] = uiHost ? uiHost.consumeEffects([{ type: 'bgm', bgmId: bg }]) : [];
          if (d) {
            host.audioPlayer.playBgm(d);
            host.publishAudio('rop4AudioBgm', d.action === 'play' ? `play:${d.bgmId}` : String(d.action));
          }
        } else {
          await host.uiSfx(req.id, 'frontend');
        }
      } else if (req.kind === 'StopSound') {
        host.audioPlayer.stopAll();
        host.publishAudio('rop4AudioBgm', 'stop');
      } else if (req.kind === 'SM_Pause') {
        host.audioPlayer.suspend();
      } else if (req.kind === 'SM_Resume') {
        host.audioPlayer.resume({ bgm: (options[1] & 0xff) !== 0, sfx: (options[2] & 0xff) !== 0 });
      } else if (req.kind === 'PlayGameBgMusic') {
        const [d] = (host.rop4Boot?.audioHost ?? uiHost)?.consumeEffects([{ type: 'bgm', mode: 'lastRequested' }]) ?? [];
        if (d?.action === 'play') {
          host.audioPlayer.playBgm(d);
          host.publishAudio('rop4AudioBgm', `play:${d.bgmId}`);
        }
      }
    } catch { /* expected: the front-end sound is best-effort */ }
  };

  host.suspendAudio = () => {
    try {
      const first = host.audioPlayer.suspend();
      host.ports.media?.suspend?.();
      return first;
    } catch { return false; }
  };

  host.resumeAudio = (options = {}) => {
    try {
      const was = host.audioPlayer.resume(options);
      host.ports.media?.resume?.();
      return was;
    } catch { return false; }
  };
}

/**
 * Build the audio box, player, and UI host from a session context.
 * @param {any} host
 * @returns {void}
 */
export function mountRop4Audio(host) {
  let audioBox = host.doc?.getElementById?.('rop4-audio') ?? null;
  if (!audioBox && host.doc) {
    audioBox = host.doc.createElement('div');
    audioBox.id = 'rop4-audio';
    audioBox.setAttribute('data-rop4-audio', '1');
    try { host.doc.body?.appendChild?.(audioBox); } catch { /* expected: attach is best-effort */ }
  }
  host.audioBox = audioBox;
  host.audioPlayer = createRoP4AudioPlayer(/** @type {any} */ ({
    patchPolicy: host.rop4PatchPolicy,
    createAudio: /** @param {any} src @returns {any} */ (src) => createAudioElement(src, host),
  }));
  try {
    for (const stale of host.audioBox?.querySelectorAll?.('audio[data-rop4]') ?? []) stale.remove();
  } catch { /* expected: cleanup is best-effort */ }
}
