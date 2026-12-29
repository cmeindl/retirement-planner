import { planner } from './deps.ts';

/** Weekly. Throwing lets Lambda retry; nothing is written on failure. */
export const handler = async () => {
  await planner().snapshot();
};
