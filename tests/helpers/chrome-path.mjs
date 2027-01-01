import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

const DEFAULT_CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];

function playwrightChromePath() {
  try {
    return chromium.executablePath();
  } catch {
    return null;
  }
}

export function chromePath() {
  return [
    process.env.QA_HEADLESS_CHROME_PATH,
    process.env.PLAYWRIGHT_CHROME_PATH,
    process.env.CHROME_PATH,
    process.env.ROP_CHROME,
    ...DEFAULT_CHROME_CANDIDATES,
    playwrightChromePath(),
  ].find((p) => p && existsSync(p));
}
