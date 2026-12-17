import { BinaryReader } from '../../src/platform/primitives/binary.js';

/** MIDASKernelManager::hash, ARM address 0x6840c. Hashes bytes up to the first NUL. */
export function resourceHash(name) {
  const bytes = typeof name === 'string' ? new TextEncoder().encode(name) : name;
  if (!(bytes instanceof Uint8Array)) throw new TypeError('Expected resource name or Uint8Array');
  let hash = 5381;
  for (const byte of bytes) {
    if (byte === 0) break;
    hash = (Math.imul(hash, 33) + byte) >>> 0;
  }
  return hash;
}

/** Offline/build-time resource container decoding; never loads or executes ARM code. */
export function parseVfs(bytes) {
  const reader = new BinaryReader(bytes, 'VFS');
  const records = [];
  const byHash = new Map();
  while (reader.remaining > 0) {
    const headerOffset = reader.offset;
    reader.require(8);
    const hash = reader.u32();
    const size = reader.u32();
    const payloadOffset = reader.offset;
    const payload = reader.take(size);
    if (byHash.has(hash)) throw new Error(`VFS: duplicate resource hash ${hash.toString(16)}`);
    const record = { index: records.length, hash, size, headerOffset, payloadOffset, payload };
    records.push(record);
    byHash.set(hash, record);
  }
  return { records, byHash };
}

/** File catalog from record 0xbc909d54: u32 count followed by NUL-terminated ASCII paths. */
export function parseCatalog(bytes) {
  const reader = new BinaryReader(bytes, 'VFS catalog');
  const count = reader.u32();
  if (count > reader.remaining) throw new RangeError('VFS catalog: impossible path count');
  const names = [];
  const seen = new Set();
  for (let i = 0; i < count; i++) {
    let name = '';
    for (;;) {
      const byte = reader.u8();
      if (byte === 0) break;
      if (byte < 32 || byte > 126) throw new Error('VFS catalog: expected ASCII path');
      name += String.fromCharCode(byte);
    }
    if (!name || seen.has(name)) throw new Error(`VFS catalog: empty or duplicate path ${name}`);
    seen.add(name);
    names.push(name);
  }
  if (reader.remaining) throw new Error('VFS catalog: trailing data');
  return names;
}

export function indexNamedResources(bytes) {
  const { records, byHash } = parseVfs(bytes);
  const catalog = byHash.get(0xbc909d54);
  if (!catalog) throw new Error('VFS: original filename catalog is missing');
  const byName = new Map();
  const usedHashes = new Set();
  for (const name of parseCatalog(catalog.payload)) {
    const hash = resourceHash(name);
    if (usedHashes.has(hash)) throw new Error(`VFS: colliding catalog name ${name}`);
    const record = byHash.get(hash);
    if (!record) throw new Error(`VFS: missing catalog resource ${name}`);
    record.name = name;
    byName.set(name, record);
    usedHashes.add(hash);
  }
  return { records, byName, unnamed: records.filter(record => !record.name) };
}
