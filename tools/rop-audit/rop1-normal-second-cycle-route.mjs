/** Same live public-input bridge and private helpers as the first-cycle route.
 * Includes ID6 wrong000 ACK, map25 return and public-pointer reentry before
 * the unchanged success415 ACK + map25 return; not the ending10 terminal.
 */
export { runNormalEarnedSecondCycleRoute, NORMAL_SECOND_CYCLE_LIMITS,
  NORMAL_SECOND_CYCLE_CHOICE_SITES, normalEarnedSecondCycleMini6Plan,
} from './rop1-normal-earned-id0-route.mjs';
