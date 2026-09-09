/** Phase-3 app integration. Run with QA_HEADLESS_CASES set to this module;
 * each case uses an isolated real Chromium context and the repo QA runner.
 */
import { cases as commerce } from './rop4-online-commerce.mjs';
import { cases as storyCoupon } from './rop4-online-story-coupon.mjs';
import { cases as rankingReturns } from './rop4-online-ranking-returns.mjs';

export const cases = [...commerce, ...storyCoupon, ...rankingReturns];
