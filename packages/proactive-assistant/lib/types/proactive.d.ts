import type { Context } from '@deepseek-ai/cordis';
import type { Session, SessionEvent } from '@deepseek-ai/dsh-session';
import type { ProactiveResolution } from './types.ts';
import type { ProactiveStore } from './store.ts';
import type { ProactiveScheduler } from './scheduler.ts';
declare module '@deepseek-ai/dsh-llm/types' {
    interface LlmRequestPurposeMap {
        'morrow-proactive-observer': true;
    }
}
interface ObserverRoute {
    provider: string;
    model: string;
}
interface TurnState {
    userText: string[];
    assistantText: string[];
    route?: ObserverRoute;
}
interface PlannedCommitment {
    key: string;
    title: string;
    summary: string;
    nextAction?: string;
    dueAt?: string;
    nextCheckAt?: string | null;
    action: 'create' | 'update' | 'resolve';
    resolution?: ProactiveResolution;
    confidence: number;
}
declare function trivial(value: string): boolean;
declare function routeOf(ctx: Context, session: Session, state?: TurnState): ObserverRoute | undefined;
declare function parsePlan(value: string, existingKeys?: ReadonlySet<string>): PlannedCommitment[];
export declare class ProactiveAssistant {
    private readonly ctx;
    private readonly store;
    private readonly scheduler;
    private readonly now;
    private readonly turns;
    private readonly activeTurn;
    private readonly queues;
    private mutations;
    private readonly abort;
    constructor(ctx: Context, store: Pick<ProactiveStore, 'list' | 'upsert'>, scheduler: Pick<ProactiveScheduler, 'sync' | 'unschedule' | 'close'>, now?: () => Date);
    start(): () => Promise<void>;
    observe(session: Session, event: SessionEvent): void;
    private ensure;
    private enqueue;
    private analyze;
    private applyPlan;
    private applyPlanNow;
    private mutate;
}
export declare const proactiveTesting: {
    parsePlan: typeof parsePlan;
    routeOf: typeof routeOf;
    trivial: typeof trivial;
};
export {};
