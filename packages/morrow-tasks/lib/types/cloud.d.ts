import type { TaskStore } from './store.ts';
import type { Task } from './types.ts';
export interface ConnectionPayload {
    serverUrl: string;
    vaultId: string;
    token: string;
}
export declare function encryptConnection(password: string, payload: ConnectionPayload): Promise<string>;
export declare function decryptConnection(password: string, document: string): Promise<ConnectionPayload>;
export declare class TaskCloud {
    private readonly store;
    private readonly token;
    private master?;
    private keyVersion;
    constructor(store: TaskStore, token: () => Promise<string | undefined>);
    unlocked(): boolean;
    lock(): void;
    unlock(password: string): Promise<{
        envelopeConfigured: boolean;
        created: boolean;
        backupPath?: string;
    }>;
    tasks(): Promise<Task[]>;
    seal(task: Task, deleted: boolean, remoteRevision: number, dirty?: boolean): Promise<void>;
    prepareOutbox(): Promise<void>;
    sync(): Promise<{
        conflicts: number;
    }>;
    private applyPending;
    private encryptLocal;
    private decryptLocal;
    private encryptRemote;
    private decryptRemote;
    private requireUnlocked;
}
