import type { ResolvedConfig } from './config.ts';
import type { GoogleWorkspaceAuth } from './auth.ts';
export type GoogleMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
export interface GoogleRequest {
    body?: unknown;
    rawBody?: string;
    contentType?: string;
    signal?: AbortSignal;
}
export declare class GoogleWorkspaceApi {
    private readonly auth;
    private readonly config;
    constructor(auth: GoogleWorkspaceAuth, config: () => ResolvedConfig);
    request<T = unknown>(method: GoogleMethod, url: string | URL, options?: GoogleRequest): Promise<T>;
    list<T = unknown>(url: URL, field: string, pageSizeName?: string, signal?: AbortSignal): Promise<T[]>;
}
export declare function required(args: Record<string, unknown>, name: string): string;
export declare function objectArg(args: Record<string, unknown>, name: string): Record<string, unknown>;
