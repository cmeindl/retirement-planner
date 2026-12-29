import { planner } from './deps.ts';

/** Daily. Syncs balances and updates this week's progress point. Throwing lets Lambda retry; nothing is written on failure. */
export const handler = async () => {
  await planner().snapshot();
};
