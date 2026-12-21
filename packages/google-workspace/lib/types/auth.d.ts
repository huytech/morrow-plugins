import { type Server } from 'node:http';
import { type Credentials } from 'google-auth-library';
import type { Context } from '@deepseek-ai/cordis';
import { type CredentialRecord } from '@deepseek-ai/dsh-credentials';
import type { ResolvedConfig } from './config.ts';
export interface AccountSummary {
    email?: string;
    name?: string;
    picture?: string;
}
interface TokenPayload {
    clientId: string;
    scopeKey: string;
    credentials: Credentials;
    account?: AccountSummary;
}
declare function payloadOf(record: CredentialRecord | undefined): TokenPayload | undefined;
export interface GoogleLoginNotice {
    authorizationUrl: string;
}
export declare class GoogleWorkspaceAuth {
    private readonly ctx;
    private readonly config;
    private login;
    private access;
    constructor(ctx: Context, config: () => ResolvedConfig);
    configured(): boolean;
    account(): Promise<AccountSummary | undefined>;
    acquireToken(signal?: AbortSignal): Promise<string>;
    connect(onNotice: (notice: GoogleLoginNotice) => void, signal: AbortSignal): Promise<AccountSummary>;
    signOut(): Promise<void>;
    private acquireTokenOnce;
    private connectOnce;
    private persist;
}
declare function listen(server: Server): Promise<void>;
declare function close(server: Server): Promise<void>;
export declare const testing: {
    payloadOf: typeof payloadOf;
    listen: typeof listen;
    close: typeof close;
};
export {};
