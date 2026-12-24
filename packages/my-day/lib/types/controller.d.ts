import type { Context } from '@deepseek-ai/cordis';
import type { Config } from './config.ts';
import { GoogleAuth, MicrosoftAuth } from './auth.ts';
import { MyDayStore } from './store.ts';
import type { ExistingConfigSource, GoogleOAuthImport, MyDayCategory, MyDayItem, MyDaySettingsInput, MyDaySnapshot } from './types.ts';
declare module '@deepseek-ai/dsh-llm/types' {
    interface LlmRequestPurposeMap {
        'morrow-my-day': true;
    }
}
interface ClassifiedItem {
    category: MyDayCategory;
    summary: string;
    reason?: string;
    visible: boolean;
}
declare function parseBriefing(output: string): {
    headline?: string;
    items: Map<string, ClassifiedItem>;
};
declare function parseHeadline(output: string): string | undefined;
export declare class MyDayController {
    private readonly ctx;
    private readonly config;
    private readonly store;
    private snapshot;
    private readonly listeners;
    private timer?;
    private scanWork?;
    private readonly lifetime;
    private cursors;
    private analysisVersion;
    readonly microsoft: MicrosoftAuth;
    readonly google: GoogleAuth;
    constructor(ctx: Context, config: Config, store?: MyDayStore);
    start(): () => Promise<void>;
    current(): MyDaySnapshot;
    wait(revision: number, signal: AbortSignal): Promise<MyDaySnapshot>;
    saveSettings(input: MyDaySettingsInput): Promise<MyDaySnapshot>;
    importGoogle(input: GoogleOAuthImport): Promise<MyDaySnapshot>;
    importExisting(source: ExistingConfigSource): Promise<MyDaySnapshot>;
    connectMicrosoft(): Promise<MyDaySnapshot>;
    connectGoogle(): Promise<MyDaySnapshot>;
    disconnectMicrosoft(accountId: string): Promise<MyDaySnapshot>;
    disconnectGoogle(accountId: string): Promise<MyDaySnapshot>;
    refreshAccounts(): Promise<MyDaySnapshot>;
    scan(): Promise<MyDaySnapshot>;
    private scanNow;
    private summarize;
    private summarizeHeadline;
    private connected;
    private scheduleNext;
    private update;
}
declare function fallbackHeadline(stats: MyDaySnapshot['stats']): string;
declare function resolveHeadline(previous: string, candidate: string | undefined, fetchedCount: number, sameItems: boolean, stats: MyDaySnapshot['stats']): string;
declare function sameItemIds(previous: readonly MyDayItem[], current: readonly MyDayItem[]): boolean;
declare function runLimited<T extends {
    source: string;
    run: () => Promise<{
        items: MyDayItem[];
        cursor: string;
    }>;
}>(work: readonly T[], limit: number): Promise<Array<PromiseSettledResult<{
    source: string;
    batch: {
        items: MyDayItem[];
        cursor: string;
    };
}>>>;
export declare const controllerTesting: {
    parseBriefing: typeof parseBriefing;
    parseHeadline: typeof parseHeadline;
    fallbackHeadline: typeof fallbackHeadline;
    resolveHeadline: typeof resolveHeadline;
    sameItemIds: typeof sameItemIds;
    runLimited: typeof runLimited;
};
export {};
