export const SHORT_RUN_MIN_TRACKED = 20;
export const SHORT_RUN_RATIO = 0.5;

export function isShortRun(returned: number, tracked: number): boolean {
  return tracked >= SHORT_RUN_MIN_TRACKED && returned < tracked * SHORT_RUN_RATIO;
}
