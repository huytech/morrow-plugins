export type AgyRunStatus = 'running' | 'done' | 'failed' | 'canceled';
export interface AgyRunRecord {
    runId: string;
    childId: string;
    parentSessionId: string;
    status: AgyRunStatus;
    startedAt: number;
    endedAt?: number;
    stopReason?: string;
}
export interface AgyActivityConfigValue {
    runs: AgyRunRecord[];
}
export interface AgyRunStart {
    runId: string;
    id: string;
    parentSessionId: string;
    provider: string;
    local: boolean;
}
export interface AgyRunEnd extends AgyRunStart {
    stopReason: string;
    lastAssistantMessage?: readonly unknown[];
}
