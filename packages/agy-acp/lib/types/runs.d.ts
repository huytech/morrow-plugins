import type { AgyRunEnd, AgyRunRecord, AgyRunStart } from './types.ts';
export declare const MAX_AGY_RUNS = 24;
export declare function startAgyRun(current: readonly AgyRunRecord[], info: AgyRunStart, startedAt: number): AgyRunRecord[];
export declare function endAgyRun(current: readonly AgyRunRecord[], info: AgyRunEnd, endedAt: number): AgyRunRecord[];
