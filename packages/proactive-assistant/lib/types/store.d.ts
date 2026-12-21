import type { ProactiveCommitment, ProactiveSnapshot, ProactiveStatus } from './types.ts';
export declare function proactiveDatabasePath(): string;
export declare class ProactiveStore {
    readonly path: string;
    private readonly db;
    private revision;
    private commitments;
    private readonly listeners;
    constructor(path?: string);
    snapshot(): ProactiveSnapshot;
    list(): readonly ProactiveCommitment[];
    upsert(item: ProactiveCommitment): void;
    setStatus(key: string, status: ProactiveStatus, updatedAt?: string): ProactiveSnapshot;
    migrate(items: readonly ProactiveCommitment[]): number;
    waitForChange(afterRevision: number, signal: AbortSignal): Promise<ProactiveSnapshot>;
    close(): void;
    private readAll;
    private publish;
}
