import { type AccountInfo, type AuthenticationResult } from '@azure/msal-node';
import type { Context } from '@deepseek-ai/cordis';
import type { ResolvedConfig } from './config.ts';
export interface LoginNotice {
    userCode: string;
    verificationUri: string;
    message: string;
}
export declare class Microsoft365Auth {
    private readonly ctx;
    private readonly config;
    private app;
    private identity;
    private login;
    constructor(ctx: Context, config: () => ResolvedConfig);
    configured(): boolean;
    accounts(): Promise<AccountInfo[]>;
    acquireToken(signal?: AbortSignal): Promise<AuthenticationResult>;
    connect(onCode: (notice: LoginNotice) => void, signal: AbortSignal): Promise<AuthenticationResult>;
    signOut(): Promise<void>;
    private application;
}
