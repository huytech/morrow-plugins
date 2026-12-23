import type { CloudConfigurationInput, Task } from './types.ts';
export interface EncryptedTaskRecord {
    id: string;
    nonce: string;
    ciphertext: string;
    keyVersion: number;
    updatedAt: number;
    deleted: boolean;
    remoteRevision: number;
    dirty: boolean;
}
export interface SyncRecord {
    taskId: string;
    baseRevision: number;
    keyVersion: number;
    nonce: string;
    ciphertext: string;
    updatedAt: number;
    deleted: boolean;
}
export interface RemoteRecord {
    taskId: string;
    revision: number;
    keyVersion: number;
    nonce: string;
    ciphertext: string;
    updatedAt: number;
    deleted: boolean;
}
export interface VaultEnvelope {
    kdfSalt: string;
    iterations: number;
    wrappedKey: string;
    wrapNonce: string;
    keyVersion: number;
}
export interface CloudRow {
    server_url: string;
    vault_id: string | null;
    cursor: number;
    last_synced_at: number | null;
    envelope_configured: number;
    connection_exported: number;
}
export declare function defaultDatabasePath(): string;
export declare class TaskStore {
    private readonly db;
    private readonly path;
    private version;
    constructor(path?: string);
    close(): void;
    schemaVersion(): number;
    legacyTasks(): Array<Task & {
        deleted: boolean;
        remoteRevision: number;
        dirty: boolean;
    }>;
    migrateLegacy(records: EncryptedTaskRecord[], outbox: SyncRecord[]): string | undefined;
    encryptedTasks(): EncryptedTaskRecord[];
    encryptedTask(id: string): EncryptedTaskRecord | undefined;
    putEncrypted(record: EncryptedTaskRecord, outbox?: SyncRecord): void;
    outbox(): SyncRecord[];
    markPushed(id: string, revision: number): void;
    queueRemote(record: RemoteRecord): void;
    pendingRemote(): RemoteRecord[];
    clearPendingRemote(id: string, revision: number): void;
    localEnvelope(): VaultEnvelope | undefined;
    saveLocalEnvelope(envelope: VaultEnvelope): void;
    cloud(): CloudRow | undefined;
    configure(input: CloudConfigurationInput): void;
    setEnvelopeConfigured(value: boolean): void;
    setConnectionExported(value: boolean): void;
    setCursor(cursor: number, lastSyncedAt?: number): void;
    private createEncryptedTasksTable;
    private createEncryptedIndexes;
    private putOutboxStatement;
    private requireEncrypted;
}
