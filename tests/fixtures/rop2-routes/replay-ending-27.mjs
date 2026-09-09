// Self-checking replay for ending 27 (혼비백산) — VERIFIED-MODEL, exit 0.
import { replayEnding } from './_replay.mjs';
replayEnding(27).then((s) => process.exit(s.status === 'VERIFIED-MODEL' ? 0 : 1)).catch((e) => { console.error(String(e.message || e)); process.exit(1); });
