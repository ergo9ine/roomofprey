// Clean-checkout stand-in for the gitignored local pack `.analysis/rop5/native/assets/game/city1.offline.pack`.
//
// The pack is not in Git, but every one of its 4,394 entries is pinned (size + sha256) by the reviewed reference
// manifest `reference/assets/rop5/manifest.json`, and `npm run assets:verify -- --game 5` ties those pins to the
// pack's ZIP payloads. The bytes live in Git where `public/assets5/**` or `reference/assets/rop5/files/**` keeps
// them. A suite that only needs an entry's BYTES asks for them here and gets them sha256-verified against the pin;
// a suite that needs ZIP framing (central directory, local headers, CRC) cannot be served and still needs the pack.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const LOCAL_PACK_PATH = path.join(ROOT, '.analysis', 'rop5', 'native', 'assets', 'game', 'city1.offline.pack');
export const hasLocalPack = () => fs.existsSync(LOCAL_PACK_PATH);

let entries = null;
function referenceEntries() {
  if (!entries) {
    const ref = JSON.parse(fs.readFileSync(path.join(ROOT, 'reference', 'assets', 'rop5', 'manifest.json'), 'utf8'));
    entries = ref.entries.slice(0, 4394); // the 2 APK fonts after them are not pack entries
  }
  return entries;
}

/** Bytes of one pack entry by its UTF-8 name, checked against the reference pin. */
export function referencePackEntry(name) {
  const hex = Buffer.from(name, 'utf8').toString('hex');
  const found = referenceEntries().filter((e) => e.nameHex === hex);
  if (found.length !== 1) throw new Error(`reference pack: ${found.length} entries named ${name}`);
  const e = found[0];
  const data = fs.readFileSync(path.join(ROOT, e.path));
  if (data.length !== e.bytes) throw new Error(`reference pack: ${name} is ${data.length} B at ${e.path}, pin ${e.bytes} B`);
  if (crypto.createHash('sha256').update(data).digest('hex') !== e.sha256) throw new Error(`reference pack: ${name} sha256 differs from the pin`);
  return new Uint8Array(data.buffer, data.byteOffset, data.length);
}
