// Self-checking replay for ending 2 (속죄의 세례) — VERIFIED-MODEL, exit 0.
import { replayEnding } from './_replay.mjs';
replayEnding(2).then((s) => process.exit(s.status === 'VERIFIED-MODEL' ? 0 : 1)).catch((e) => { console.error(String(e.message || e)); process.exit(1); });
