/**
 * rop6-solve / script-index — a STATIC, read-only view of the shipped script
 * corpus (39,618 blocks over 366 command chunks), used ONLY to prune and to
 * explain; it never decides an outcome (the VM does, in `sim.mjs`).
 *
 * What it answers, from the raw bytes (THEATER numbering; operand layouts are
 * the ones `src/game/rop6/vm.js` reads — cited there):
 *   - calls(id): absolute block ids an op3 CallBlock / op4-5 JumpBlock names
 *     (u32@+8; the only block-to-block edges that are not band-relative);
 *   - cursorItems(id): the item ids an op206/207/208 CheckCursor (s16@+8) or
 *     an op211 CheckUseCursor (4 x s16 @+8/+10/+12/+14) tests — the items whose
 *     ARMED tap can differ from a plain tap;
 *   - passChecks(id): the (item, pass char) pairs an op208 tests — THEATER
 *     case @0x19b22e: CheckCursor(s16@+8) @0x198ab0, then (`bne.w @0x19bfd4`)
 *     CheckPassChar(s16@+10) @0x198b50 (`ldrsh [sp,#0x6a]` @0x19bfd4, `bl`
 *     @0x19bfda: `ldrsb [Item+0x28]` == c), then CheckEvent(&s16@+12, 4)
 *     @0x198b14 (`add r1,sp,#0x6c; movs r2,#4` @0x19bfe4-e8, `bl` @0x19bfea);
 *     the +10 halfword is a PASS CHARACTER (313/313 shipped sites carry one of
 *     op194's chars 1/3/8/9/12/14/16/17), never an event id (SV3; SV1/SV2 read
 *     it as a flag);
 *   - maps(id): ChangeMap targets (op72 s16@+8, op73 u32@+8) — the exits;
 *   - effects(id): item inserts/removes (op107-110), event bits written
 *     (op195) and read (op203 7 words @0x19b2be-c4, op207 6 words after the
 *     cursor @0x19c164-6c, op208 4 words after cursor + char), verdict ops.
 * `closure(id, depth)` follows calls/jumps over-approximating every branch of
 * a block (an `if` arm is never pruned), so a cursor item found in the closure
 * is a SUPERSET of what the dispatch can test: pruning by it is sound for the
 * op3/op4/op5 edges; the solver keeps a complete fallback (all items) for the
 * edges this index does not follow (select answers, verdict fires, merges).
 * SV2: `verdictEdges` / `exitsViaVerdicts` read the win / lose scripts of the
 * quick-time and minigame ops for the stuck EXPLANATION only (hub 260's exit
 * hides behind a TabRush win); `closure` / `exits` are unchanged.
 */
import { parseRoP6ScriptFileMap, mapRoP6FileOfBlock } from '../../../src/packs/rop6/core/script.js';
import { roP6QteSpec } from '../../../src/packs/rop6/core/minigames/qte.js';
import { roP6MinigameSpec } from '../../../src/packs/rop6/core/minigames/minigame.js';

const u16 = (s, o) => s[o] | (s[o + 1] << 8);
const s16 = (s, o) => { const v = u16(s, o); return v > 32767 ? v - 65536 : v; };
const u32 = (s, o) => (s[o] | (s[o + 1] << 8) | (s[o + 2] << 16) | (s[o + 3] << 24)) >>> 0;
const i32 = (s, o) => u32(s, o) | 0;

export const OP = Object.freeze({
  CALL: 3, JUMP4: 4, JUMP5: 5, MAP72: 72, MAP73: 73, OFFSET74: 74,
  INSERT107: 107, INSERT108: 108, INSERT109: 109, REMOVE110: 110,
  SETEVENT195: 195, CHECKEVENT203: 203, CURSOR206: 206, CURSOR207: 207, CURSOR208: 208, USECURSOR211: 211,
  QTE135: 135, QTE136: 136, QTE137: 137, QTE138: 138, QTE139: 139, QTE141: 141,
});

export class ScriptIndex {
  constructor(chunks) {
    this.chunks = chunks;
    this.parsedChunk = new Map(); // chunk -> Map(id -> {id, chunk, at, end, cmds})
    this.infoCache = new Map();
    this.fileMap = null;
    const one = chunks.get(1);
    if (one) {
      try { this.fileMap = parseRoP6ScriptFileMap(one.stream.subarray(one.bank), { chunkIndex: 1 }); } catch { /* expected: invalid or missing filemap disables lookup */ this.fileMap = null; }
    }
  }

  chunkOf(id) {
    if (!Number.isInteger(id) || id < 0) return null;
    if (!this.fileMap) return null;
    const f = mapRoP6FileOfBlock(this.fileMap, id);
    if (f.file < 0) return null;
    return f.file + 1; // native file index (0..499) maps 1:1 to 1-based script000 chunks
  }

  _parse(chunk) {
    if (this.parsedChunk.has(chunk)) return this.parsedChunk.get(chunk);
    const raw = this.chunks.get(chunk);
    const blocks = new Map();
    if (raw) {
      const { stream, bank } = raw;
      let cur = null;
      let at = 0;
      while (at < bank) {
        const op = u16(stream, at);
        const fwd = stream[at + 2];
        if (op === 1) {
          cur = { id: i32(stream, at + 8), chunk, stream, cmds: [] };
          blocks.set(cur.id, cur);
        }
        if (cur) cur.cmds.push({ op, at, fwd });
        at += 8 + fwd;
      }
    }
    this.parsedChunk.set(chunk, blocks);
    return blocks;
  }

  /** Every shipped block (chunks 2..), as `{id, chunk, stream, cmds}` — the census walk. */
  * blocks() {
    for (const chunk of [...this.chunks.keys()].sort((a, b) => a - b)) {
      if (chunk < 2) continue;
      for (const b of this._parse(chunk).values()) yield b;
    }
  }

  /** The decoded block or null (id not shipped / unroutable). */
  block(id) {
    const chunk = this.chunkOf(id);
    if (chunk === null) return null;
    return this._parse(chunk).get(id) ?? null;
  }

  /** Static summary of ONE block. */
  info(id) {
    if (this.infoCache.has(id)) return this.infoCache.get(id);
    const b = this.block(id);
    let info = null;
    if (b) {
      info = { id, chunk: b.chunk, calls: [], cursorItems: new Set(), passChecks: [], maps: [], inserts: [], removes: [], setBits: [], readBits: [], verdicts: [], offsets: [], ops: new Set() };
      const s = b.stream;
      for (const c of b.cmds) {
        info.ops.add(c.op);
        const a = c.at;
        switch (c.op) {
          case OP.CALL: case OP.JUMP4: case OP.JUMP5: info.calls.push(u32(s, a + 8)); break;
          case OP.MAP72: info.maps.push({ op: 72, map: s16(s, a + 8) }); break;
          case OP.MAP73: info.maps.push({ op: 73, map: u32(s, a + 8), offset: i32(s, a + 12) }); break;
          case OP.OFFSET74: info.offsets.push(i32(s, a + 8)); break;
          case OP.INSERT107: case OP.INSERT108: case OP.INSERT109: info.inserts.push(s16(s, a + 8)); break;
          case OP.REMOVE110: info.removes.push(s16(s, a + 8)); break;
          case OP.SETEVENT195: info.setBits.push({ id: s16(s, a + 8), val: s[a + 10] > 127 ? s[a + 10] - 256 : s[a + 10] }); break;
          case OP.CHECKEVENT203: for (let i = 0; i < 7; i += 1) { const v = s16(s, a + 8 + i * 2); if (v !== -1) info.readBits.push(v); } break;
          case OP.CURSOR206: case OP.CURSOR207: case OP.CURSOR208: {
            const it = s16(s, a + 8);
            if (it >= 0) info.cursorItems.add(it);
            // op207 = cursor + 6 flag words (CheckEvent(&s16@+10, 6) @0x19c164-6c; dest s8 @0x16); op208 = cursor + the
            // PASS CHAR s16@+10 (CheckPassChar @0x198b50) + 4 flag words (CheckEvent(&s16@+12, 4) @0x19bfe4-ea; dest
            // s8 @0x14 — a 7th word would swallow it). The pass char is never an event id (SV3: SV1/SV2 read it as one).
            if (c.op === OP.CURSOR208) info.passChecks.push({ item: it, char: s16(s, a + 10) });
            const first = c.op === OP.CURSOR208 ? 2 : 1;
            if (c.op !== OP.CURSOR206) for (let i = first; i < (c.op === OP.CURSOR208 ? 6 : 7); i += 1) { const v = s16(s, a + 8 + i * 2); if (v !== -1) info.readBits.push(v); }
            break;
          }
          case OP.USECURSOR211: for (let i = 0; i < 4; i += 1) { const v = s16(s, a + 8 + i * 2); if (v >= 0) info.cursorItems.add(v); } break;
          default:
            if ((c.op >= 135 && c.op <= 141) || (c.op >= 225 && c.op <= 233)) info.verdicts.push(c.op);
            break;
        }
      }
    }
    this.infoCache.set(id, info);
    return info;
  }

  /** Blocks reachable through op3/op4/op5 from `id` (depth-limited, includes `id`). */
  closure(id, depth = 4) {
    const seen = new Set();
    const walk = (cur, d) => {
      if (seen.has(cur)) return;
      const i = this.info(cur);
      if (!i) return;
      seen.add(cur);
      if (d <= 0) return;
      for (const c of i.calls) walk(c, d - 1);
    };
    walk(id, depth);
    return seen;
  }

  /** Union of cursor items over the closure of a dispatch block. Memoised. */
  cursorItems(id, depth = 4) {
    const k = `${id}/${depth}`;
    if (!this.itemCache) this.itemCache = new Map();
    if (this.itemCache.has(k)) return this.itemCache.get(k);
    const out = new Set();
    for (const b of this.closure(id, depth)) for (const it of this.info(b).cursorItems) out.add(it);
    this.itemCache.set(k, out);
    return out;
  }

  /** The op208 (item, pass char) tests over the closure of a dispatch block: `[{block, item, char}]`. Memoised. A pass
   *  char lands on the cursor only through the inventory PASS (PassItem @0x159844 writes [Item+0x28]; a USE writes 0xff
   *  @0x1598cc), so these are the taps a PASS-ARMED cursor can change. */
  passChecks(id, depth = 4) {
    const k = `${id}/${depth}`;
    if (!this.passCache) this.passCache = new Map();
    if (this.passCache.has(k)) return this.passCache.get(k);
    const out = [];
    for (const b of this.closure(id, depth)) for (const p of this.info(b).passChecks) out.push({ block: b, ...p });
    this.passCache.set(k, out);
    return out;
  }

  /** Does any block in the closure run op251 (SetIngameState 2/3: the inventory RE-OPENS when the script ends — SV3 fix
   *  MF1)? Static and over-approximating (every arm counts): it only widens the candidate set, the VM decides. Memoised. */
  reopens(id, depth = 4) {
    const k = `${id}/${depth}`;
    if (!this.reopenCache) this.reopenCache = new Map();
    if (this.reopenCache.has(k)) return this.reopenCache.get(k);
    let out = false;
    for (const b of this.closure(id, depth)) if (this.info(b).ops.has(251)) { out = true; break; }
    this.reopenCache.set(k, out);
    return out;
  }

  /** ChangeMap targets reachable in the closure (exits). Memoised. */
  exits(id, depth = 6) {
    const k = `${id}/${depth}`;
    if (!this.exitCache) this.exitCache = new Map();
    if (this.exitCache.has(k)) return this.exitCache.get(k);
    const out = [];
    for (const b of this.closure(id, depth)) for (const m of this.info(b).maps) out.push({ block: b, ...m });
    this.exitCache.set(k, out);
    return out;
  }

  /**
   * The VERDICT edges of a block (SV2): the win / lose script of every quick-time (op135-139, 141) or minigame
   * (op225, 227-233) command, decoded by the committed models' own spec readers (`roP6QteSpec` /
   * `roP6MinigameSpec`), as absolute ids at the block's own band (a verdict script fires band-relative,
   * @0x177990; the static view assumes the record arms its own band). The op3/4/5 closure does not follow
   * them — hub 260's only exit 260185 (op72 -> 261) sits behind 260184's op139 TabRush win (script 185).
   */
  verdictEdges(id) {
    if (!this.verdictCache) this.verdictCache = new Map();
    if (this.verdictCache.has(id)) return this.verdictCache.get(id);
    const out = [];
    const b = this.block(id);
    if (b) {
      const band = Math.floor(id / 1000) * 1000;
      for (const c of b.cmds) {
        const qte = (c.op >= 135 && c.op <= 139) || c.op === 141;
        const mg = c.op === 225 || (c.op >= 227 && c.op <= 233);
        if (!qte && !mg) continue;
        let spec = null;
        try { spec = qte ? roP6QteSpec(c.op, b.stream.subarray(c.at + 8, c.at + 8 + c.fwd), {}) : roP6MinigameSpec(c.op, b.stream.subarray(c.at + 8, c.at + 8 + c.fwd), {}); } catch { spec = null; }
        if (!spec) continue;
        const kind = qte ? spec.kind : spec.game;
        for (const leg of ['win', 'lose']) if (Number.isInteger(spec[leg]) && spec[leg] >= 0) out.push({ op: c.op, kind, leg, script: spec[leg], to: band + spec[leg] });
      }
    }
    this.verdictCache.set(id, out);
    return out;
  }

  /** Exits reachable only THROUGH a verdict edge from the closure of `id`: [{via: {block, op, kind, leg, to}, block, op, map}]. */
  exitsViaVerdicts(id, depth = 6) {
    const plain = this.closure(id, depth);
    const out = [];
    const seen = new Set();
    for (const b of plain) {
      for (const e of this.verdictEdges(b)) {
        for (const x of this.closure(e.to, depth)) {
          if (plain.has(x)) continue;
          for (const m of this.info(x).maps) {
            const k = `${b}:${e.leg}>${x}:${m.map}`;
            if (seen.has(k)) continue;
            seen.add(k);
            out.push({ via: { block: b, op: e.op, kind: e.kind, leg: e.leg, to: e.to }, block: x, ...m });
          }
        }
      }
    }
    return out;
  }
}
