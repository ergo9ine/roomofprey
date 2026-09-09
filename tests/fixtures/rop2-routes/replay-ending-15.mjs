// Self-checking replay for ending 15 (농락) — VERIFIED-MODEL, exit 0.
import { replayEnding } from './_replay.mjs';
replayEnding(15).then((s) => process.exit(s.status === 'VERIFIED-MODEL' ? 0 : 1)).catch((e) => { console.error(String(e.message || e)); process.exit(1); });
