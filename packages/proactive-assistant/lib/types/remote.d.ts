import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import type { TypertContribution } from '@deepseek-ai/dsh-typert-registry/types';
import type { ProactiveSnapshot, ProactiveStatus } from './types.ts';
import type { ProactiveStore } from './store.ts';
import type { ProactiveScheduler } from './scheduler.ts';
export declare const PROACTIVE_FOLLOWUPS_TYPERT: TypertContribution;
declare module '@deepseek-ai/cordis' {
    interface Context {
        proactiveFollowups: ProactiveFollowupsService;
    }
}
export declare class ProactiveFollowupsService extends TypertRemoteService {
    private readonly store;
    private readonly scheduler;
    constructor(ctx: Context, store: ProactiveStore, scheduler: ProactiveScheduler);
    watch(signal: AbortSignal): AsyncIterable<ProactiveSnapshot>;
    setStatus(key: string, status: ProactiveStatus): Promise<ProactiveSnapshot>;
}
