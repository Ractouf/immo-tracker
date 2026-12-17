/**
 * A site that suddenly returns far fewer ads than we track for that search (a narrower search, a hiccup, rate
 * limiting) would otherwise send hundreds of tracked ads through the one-by-one "is it gone?" check. Such a run
 * is treated as incomplete: nothing is checked for removal, the next normal sync does it.
 */
export const SHORT_RUN_MIN_TRACKED = 20;
export const SHORT_RUN_RATIO = 0.5;

export function isShortRun(returned: number, tracked: number): boolean {
  return tracked >= SHORT_RUN_MIN_TRACKED && returned < tracked * SHORT_RUN_RATIO;
}
