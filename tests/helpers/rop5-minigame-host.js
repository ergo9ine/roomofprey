import fs from 'node:fs';
import { createRoP5Boot, createRoP5PlayLoop } from '../../src/packs/rop5/host/boot.js';
import { createRop5AssetLoader } from '../../src/packs/rop5/resources/assets.js';
import { createRoP5ArtMount } from '../../src/packs/rop5/resources/mount.js';

export const readMinigameBytes = (url) => new Uint8Array(fs.readFileSync(new URL(`../../public/assets5/${url.replace(/^assets5\//, '')}`, import.meta.url)));
const fetchJson = (url) => JSON.parse(fs.readFileSync(new URL(`../../public/assets5/${url.replace(/^assets5\//, '')}`, import.meta.url), 'utf8'));
export const mgU16 = (n) => [n & 255, (n >>> 8) & 255];
export const mgU32 = (n) => [...mgU16(n), ...mgU16(n >>> 16)];

/** Real boot/tables/assets, small launcher and observable result blocks. */
export async function minigameHost(op, args, options = {}) {
  const surface = { width: 960, height: 640 };
  const boot = await createRoP5Boot({ fetchJson, fetchBytes: readMinigameBytes, surface, hosts: {} });
  const seams = typeof options === 'function' ? await options(boot) : options;
  const out = [];
  let prev = 0;
  const emit = (id, arg = []) => {
    out.push(...mgU16(id), arg.length, prev, 0, 0, 0, 0, ...arg);
    prev = arg.length;
  };
  // Keep the synthetic stream ordered for the VM's block lookup; integration
  // tests can arm timers in a separate field block before entering the game.
  const blocks = [
    { id: 1505, cmds: [{ op, args }] },
    { id: 1506, cmds: [{ op: 125, args: mgU32(10) }] },
    { id: 1507, cmds: [{ op: 125, args: mgU32(10) }] },
    ...(seams.extraBlocks ?? []),
  ].sort((a, b) => a.id - b.id);
  for (const { id, cmds } of blocks) {
    emit(1, mgU32(id));
    for (const cmd of cmds) emit(cmd.op, cmd.args ?? []);
    emit(2);
  }
  const streams = new Map(boot.script.streams);
  streams.set(3, { bytes: Uint8Array.from([...out, ...new TextEncoder().encode(seams.bankText ?? ''), 0]), count: blocks.length, bank: out.length });
  const sounds = [];
  const loader = createRop5AssetLoader({ fetchBytes: readMinigameBytes, fetchJson });
  const art = createRoP5ArtMount({
    loadSetBytes: (id) => readMinigameBytes(`blobs/sprite.png/1_${id}.bin`),
    loadImage: (set, img) => loader.loadImage(set, img),
  });
  const storage = new Map();
  let clock = 1000;
  const play = createRoP5PlayLoop({
    boot: { ...boot, script: { streams }, ctx2dOf: () => seams.ctx2d ?? null }, tables: boot.tables, surface,
    audio: { playAudioEvent() {}, tickSound() {}, snapshot: () => ({}), playUiSound: (id) => sounds.push(id) },
    art,
    measure: (bytes) => bytes.length * 10, now: () => (clock += 33),
    storage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) },
    ...seams,
  });
  play.startBlock(seams.initialBlock ?? 1505);
  return { play, boot, sounds, surface, art, loader };
}
