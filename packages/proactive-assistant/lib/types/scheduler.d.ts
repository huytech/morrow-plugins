import type { Context } from '@deepseek-ai/cordis';
import type { ProactiveCommitment, ProactiveStatus } from './types.ts';
import type { ProactiveStore } from './store.ts';
interface MorrowPetNotify {
    notifyFollowup(title: string): void;
}
declare module '@deepseek-ai/cordis' {
    interface Context {
        morrowPetNotify: MorrowPetNotify;
    }
}
export declare class ProactiveScheduler {
    private readonly ctx;
    private readonly store;
    private readonly now;
    private readonly notifyNative;
    private timer?;
    private initialTimer?;
    private work;
    constructor(ctx: Context, store: ProactiveStore, now?: () => Date, notifyNative?: (title: string) => boolean);
    reconcile(): Promise<void>;
    start(): () => Promise<void>;
    sync(item: ProactiveCommitment): Promise<ProactiveCommitment>;
    unschedule(item: ProactiveCommitment): Promise<ProactiveCommitment>;
    close(item: ProactiveCommitment, status?: ProactiveStatus): Promise<ProactiveCommitment>;
    tick(): Promise<void>;
    private enqueueTick;
    private run;
    private tickNow;
    private removeLegacySchedule;
}
export {};
