import type { ResolvedConfig } from './config.ts';
import type { Microsoft365Auth } from './auth.ts';
export type GraphMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
export interface GraphRequest {
    body?: unknown;
    rawBody?: string;
    contentType?: string;
    headers?: Record<string, string>;
    signal?: AbortSignal;
}
export declare class MicrosoftGraph {
    private readonly auth;
    private readonly config;
    constructor(auth: Microsoft365Auth, config: () => ResolvedConfig);
    request<T = unknown>(method: GraphMethod, path: string, options?: GraphRequest): Promise<T>;
    list(path: string, signal?: AbortSignal): Promise<unknown[]>;
}
export declare function required(args: Record<string, unknown>, name: string): string;
export declare function objectArg(args: Record<string, unknown>, name: string): Record<string, unknown>;
