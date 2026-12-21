import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import type { TypertContribution } from '@deepseek-ai/dsh-typert-registry/types';
export declare const MEMOS_BACKUP_TYPERT: TypertContribution;
declare const FORMAT = "morrow-memos-config";
declare const LEGACY_VERSION = 1;
declare const VERSION = 2;
type BackupVersion = typeof LEGACY_VERSION | typeof VERSION;
export interface PreparedMemosImport {
    readonly token: string;
    readonly configJson: string;
    readonly credentialCount: number;
    readonly fileCount: number;
}
export interface CommittedMemosImport {
    readonly credentialCount: number;
    readonly fileCount: number;
}
interface CuratedBackupFiles {
    soul?: string;
    memory?: string;
}
export interface MemosBackupPaths {
    readonly soulPath: string;
    readonly memoryPath: string;
}
interface BackupPayload {
    readonly format: typeof FORMAT;
    readonly version: BackupVersion;
    readonly exportedAt: string;
    readonly config: Record<string, string | number | boolean>;
    readonly credentials: Record<string, string>;
    readonly files?: CuratedBackupFiles;
}
export declare function portableMemosConfig(input: Readonly<Record<string, unknown>>): Record<string, string | number | boolean>;
export declare function encryptMemosBackup(payload: BackupPayload, password: string): Promise<string>;
export declare function decryptMemosBackup(contents: string, password: string): Promise<BackupPayload>;
declare module '@deepseek-ai/cordis' {
    interface Context {
        memosBackup: MemosBackupService;
    }
}
export declare class MemosBackupService extends TypertRemoteService {
    private readonly readConfig;
    private readonly paths?;
    private readonly pending;
    constructor(ctx: Context, readConfig: () => Readonly<Record<string, unknown>>, paths?: MemosBackupPaths | undefined);
    exportEncrypted(password: string): Promise<string>;
    prepareImport(contents: string, password: string): Promise<PreparedMemosImport>;
    commitImport(token: string): Promise<CommittedMemosImport>;
    cancelImport(token: string): boolean;
    private cleanupPending;
}
export {};
