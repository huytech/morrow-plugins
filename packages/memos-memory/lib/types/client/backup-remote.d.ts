import { type RemoteResult } from '@deepseek-ai/dsh-typert-protocol';
export interface PreparedMemosImportWire {
    readonly token: string;
    readonly configJson: string;
    readonly credentialCount: number;
    readonly fileCount: number;
}
export interface CommittedMemosImportWire {
    readonly credentialCount: number;
    readonly fileCount: number;
}
export declare const backupRemote: import("@deepseek-ai/dsh-typert-protocol").TypertRemoteInfo<Readonly<Record<string, import("@deepseek-ai/dsh-typert-protocol").TypertRemoteMethod<object, unknown, "unary", never, unknown> | import("@deepseek-ai/dsh-typert-protocol").TypertRemoteMethod<object, unknown, "stream", unknown, unknown>>>>;
export interface MemosBackupRemoteNamespace {
    exportEncrypted(password: string): Promise<RemoteResult<string>>;
    prepareImport(contents: string, password: string): Promise<RemoteResult<PreparedMemosImportWire>>;
    commitImport(token: string): Promise<RemoteResult<CommittedMemosImportWire>>;
    cancelImport(token: string): Promise<RemoteResult<boolean>>;
}
declare module '@deepseek-ai/dsh-typert-protocol' {
    interface TypertRemoteMap {
        'memosBackup/exportEncrypted': MemosBackupRemoteNamespace['exportEncrypted'];
        'memosBackup/prepareImport': MemosBackupRemoteNamespace['prepareImport'];
        'memosBackup/commitImport': MemosBackupRemoteNamespace['commitImport'];
        'memosBackup/cancelImport': MemosBackupRemoteNamespace['cancelImport'];
    }
    interface TypertRemoteNamespaceMap {
        memosBackup: MemosBackupRemoteNamespace;
    }
}
export default backupRemote;
