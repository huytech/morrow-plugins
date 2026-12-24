import { type AccountInfo } from '@azure/msal-node';
import { type Credentials } from 'google-auth-library';
import type { Context } from '@deepseek-ai/cordis';
import { type CredentialRecord } from '@deepseek-ai/dsh-credentials';
import type { MyDaySettings } from './types.ts';
interface MicrosoftCache {
    cache: string;
    clientId: string;
    tenantId: string;
}
interface StoredGoogleAccount {
    id: string;
    label: string;
    credentials: Credentials;
}
interface GooglePayload {
    clientId: string;
    accounts: StoredGoogleAccount[];
}
export interface ConnectedIdentity {
    id: string;
    label: string;
}
export interface MicrosoftNotice {
    userCode: string;
    verificationUri: string;
}
export interface GoogleNotice {
    authorizationUrl: string;
}
export interface GoogleOAuthFields {
    fileName: string;
    projectId: string;
    clientId: string;
    clientSecret: string;
}
declare function microsoftCache(record: CredentialRecord | undefined): MicrosoftCache | undefined;
declare function googlePayload(record: CredentialRecord | undefined): GooglePayload | undefined;
export declare function parseGoogleOAuth(document: string, fileName: string): GoogleOAuthFields;
export declare class MicrosoftAuth {
    private readonly ctx;
    private readonly settings;
    private app?;
    private identity;
    constructor(ctx: Context, settings: () => MyDaySettings);
    configured(): boolean;
    accountInfos(): Promise<AccountInfo[]>;
    accounts(): Promise<ConnectedIdentity[]>;
    token(accountId: string, signal?: AbortSignal, scopes?: readonly string[]): Promise<string>;
    connect(onNotice: (notice: MicrosoftNotice) => void, signal: AbortSignal): Promise<ConnectedIdentity>;
    signOut(accountId: string): Promise<void>;
    private application;
}
export declare class GoogleAuth {
    private readonly ctx;
    private readonly settings;
    constructor(ctx: Context, settings: () => MyDaySettings);
    configured(): boolean;
    accounts(): Promise<ConnectedIdentity[]>;
    saveClientSecret(secret: string): Promise<void>;
    private secret;
    token(accountId: string, signal?: AbortSignal): Promise<string>;
    connect(onNotice: (notice: GoogleNotice) => void, signal: AbortSignal): Promise<ConnectedIdentity>;
    signOut(accountId: string): Promise<void>;
    private persist;
}
export declare function microsoftScopes(settings: MyDaySettings): string[];
export declare function microsoftMailScopes(settings: MyDaySettings): string[];
export declare function microsoftTeamsScopes(): string[];
export declare const authTesting: {
    parseGoogleOAuth: typeof parseGoogleOAuth;
    microsoftScopes: typeof microsoftScopes;
    microsoftMailScopes: typeof microsoftMailScopes;
    microsoftTeamsScopes: typeof microsoftTeamsScopes;
    microsoftCache: typeof microsoftCache;
    googlePayload: typeof googlePayload;
};
export {};
