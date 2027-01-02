/** Shared setup for the S04 surface pins (tests/rop3-s04-*.test.js).
 *
 *  Boots the SERVED pack-3 (public/assets3, committed) through the production
 *  createRoP3Boot facade with a tiny canvas renderer, and reaches the shipped
 *  first room / inspect hotspot. The native ELF under .analysis is an optional
 *  staged oracle (skip when absent), the convention of
 *  tests/rop3-font-atlas.test.js; the pack itself is never optional.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRoP3Boot } from '../../src/packs/rop3/adapters/boot.js';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const A3 = path.join(ROOT, 'public', 'assets3');
export const STAGED = fs.existsSync(path.join(A3, 'manifest.json'));
export const NATIVE_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
export const NATIVE = fs.existsSync(NATIVE_PATH) ? fs.readFileSync(NATIVE_PATH) : null;
export const SKIP_NATIVE = NATIVE === null ? 'guest3.arm32 not staged' : false;
export const word = (va) => NATIVE.readUInt32LE(va); // text VA == file offset

export const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

const IMAGE_DIMS = new Map();
if (STAGED) for (const image of readJson(path.join(A3, 'manifest.json')).images) IMAGE_DIMS.set(image.src, { width: image.width, height: image.height });

function fakeRenderer() {
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    fillStyle: '#000000', globalAlpha: 1, globalCompositeOperation: 'source-over', imageSmoothingEnabled: false,
    save() {}, restore() {}, beginPath() {}, closePath() {}, clip() {}, moveTo() {}, lineTo() {}, arc() {},
    rect() {}, fill() {}, stroke() {}, translate() {}, scale() {}, rotate() {}, setTransform() {},
    fillRect(...a) { ops.push(['fillRect', ...a]); }, clearRect() {}, drawImage(...a) { ops.push(['drawImage', ...a]); },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push(['putImageData', x, y]),
  };
  return {
    ctx, ops,
    async loadImage(src) {
      const dims = IMAGE_DIMS.get(src) ?? { width: 240, height: 320 };
      return { __id: src, width: dims.width, height: dims.height, px: new Uint8ClampedArray(dims.width * dims.height * 4) };
    },
  };
}

export async function bootPack3() {
  const renderer = fakeRenderer();
  const boot = await createRoP3Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  return { boot, renderer };
}

/** Scene 1 (SCR_M_01) entry: its F0 op62 parks on the title banner; the room
 *  entry condition creates PAR_PO_00 at (140,140). Returns the session once the
 *  banner has run out. */
export async function scene1TitleDone(boot) {
  const S = boot.session;
  S.resetRoP3Run();
  boot.enterScene(1);
  for (let i = 0; i < 40 && S.wait === 'title'; i += 1) S.tick(52);
  return S;
}

/** Inspect hotspot 10 on the live first room: its condition selects
 *  ms/SCR_M_01 F13 op3[15,1,143,0,5] (x271,y143,speed5) then op56[255,85]. */
export function inspectHotspot10(S) {
  const fired = S.dispatchEvent(2, 10);
  if (fired !== true) throw new Error('the shipped first-room condition did not dispatch hotspot 10');
  if (S.wait !== 'dialogue') throw new Error(`hotspot 10 did not park on its dialogue (wait=${S.wait})`);
}

/** The first PAR_PO_00 particle's y (set header layout: particle record +0x1e). */
export function partY(S) {
  const parts = S._parSets?.[0]?.set?.parts;
  if (!parts || parts.length < 0x20) return null;
  return ((parts[0x1e] | (parts[0x1f] << 8)) << 16) >> 16;
}

/** The first PAR_PO_00 particle's age (particle record +8, ParticleOnIdle
 *  internal_Update `age += dt` @0x85e80-@0x85ea0). */
export function partAge(S) {
  const parts = S._parSets?.[0]?.set?.parts;
  if (!parts || parts.length < 0x20) return null;
  return (parts[8] | (parts[9] << 8) | (parts[10] << 16) | (parts[11] << 24)) >>> 0;
}
