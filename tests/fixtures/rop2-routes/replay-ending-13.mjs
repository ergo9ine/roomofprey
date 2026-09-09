// Self-checking replay for ending 13 (그게나야 2009) — VERIFIED-MODEL, exit 0.
import { replayEnding } from './_replay.mjs';
replayEnding(13).then((s) => process.exit(s.status === 'VERIFIED-MODEL' ? 0 : 1)).catch((e) => { console.error(String(e.message || e)); process.exit(1); });
