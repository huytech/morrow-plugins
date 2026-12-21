import z from '@deepseek-ai/schemastery';
import type { Volatile } from '@deepseek-ai/cordis';
export type PermissionMode = 'read-only' | 'read-write';
export interface ResolvedConfig {
    oauthFileName: string;
    projectId: string;
    clientId: string;
    clientSecret: string;
    authUri: string;
    tokenUri: string;
    permissionMode: PermissionMode;
    gmailEnabled: boolean;
    calendarEnabled: boolean;
    driveEnabled: boolean;
    contactsEnabled: boolean;
    tasksEnabled: boolean;
    maxItems: number;
    maxTextChars: number;
}
export type Config = {
    readonly [K in keyof ResolvedConfig]: Volatile<ResolvedConfig[K]>;
};
export declare const Config: z<Schemastery.ObjectS<NoInfer<{
    oauthFileName: z<string, string, "volatile-defined">;
    projectId: z<string, string, "volatile-defined">;
    clientId: z<string, string, "volatile-defined">;
    clientSecret: z<string, string, "volatile-defined">;
    authUri: z<string, string, "volatile-defined">;
    tokenUri: z<string, string, "volatile-defined">;
    permissionMode: z<string, string, "volatile-defined">;
    gmailEnabled: z<boolean, boolean, "volatile-defined">;
    calendarEnabled: z<boolean, boolean, "volatile-defined">;
    driveEnabled: z<boolean, boolean, "volatile-defined">;
    contactsEnabled: z<boolean, boolean, "volatile-defined">;
    tasksEnabled: z<boolean, boolean, "volatile-defined">;
    maxItems: z<number, number, "volatile-defined">;
    maxTextChars: z<number, number, "volatile-defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    oauthFileName: z<string, string, "volatile-defined">;
    projectId: z<string, string, "volatile-defined">;
    clientId: z<string, string, "volatile-defined">;
    clientSecret: z<string, string, "volatile-defined">;
    authUri: z<string, string, "volatile-defined">;
    tokenUri: z<string, string, "volatile-defined">;
    permissionMode: z<string, string, "volatile-defined">;
    gmailEnabled: z<boolean, boolean, "volatile-defined">;
    calendarEnabled: z<boolean, boolean, "volatile-defined">;
    driveEnabled: z<boolean, boolean, "volatile-defined">;
    contactsEnabled: z<boolean, boolean, "volatile-defined">;
    tasksEnabled: z<boolean, boolean, "volatile-defined">;
    maxItems: z<number, number, "volatile-defined">;
    maxTextChars: z<number, number, "volatile-defined">;
}>>, "plain">;
export declare function validateConfig(config: ResolvedConfig): void;
export declare function scopes(config: ResolvedConfig): string[];
