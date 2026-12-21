import type { CredentialInfo } from '@deepseek-ai/dsh-api-remotes/client';
import type { ModelCatalog } from '@deepseek-ai/dsh-api-settings-controller/types';
export interface MemOSClientOperations {
    catalog(): Promise<ModelCatalog>;
    describeCredentials(refs: readonly string[]): Promise<Record<string, CredentialInfo>>;
    storeCredential(ref: string, value: string): Promise<void>;
    exportBackup(password: string): Promise<string>;
    prepareImport(contents: string, password: string): Promise<{
        readonly token: string;
        readonly configJson: string;
        readonly credentialCount: number;
        readonly fileCount: number;
    }>;
    commitImport(token: string): Promise<{
        readonly credentialCount: number;
        readonly fileCount: number;
    }>;
    cancelImport(token: string): Promise<void>;
}
