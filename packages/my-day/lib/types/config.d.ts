import type { Volatile } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import type { MyDaySettings } from './types.ts';
export type Config = {
    readonly [K in keyof MyDaySettings]: Volatile<MyDaySettings[K]>;
};
export declare const DEFAULT_MICROSOFT_SCOPES: string;
export declare const Config: z<Schemastery.ObjectS<NoInfer<{
    enabled: z<boolean, boolean, "volatile-defined">;
    scanIntervalMinutes: z<number, number, "volatile-defined">;
    lookbackHours: z<number, number, "volatile-defined">;
    maxItems: z<number, number, "volatile-defined">;
    microsoftEnabled: z<boolean, boolean, "volatile-defined">;
    microsoftTeamsEnabled: z<boolean, boolean, "volatile-defined">;
    microsoftTenantId: z<string, string, "volatile-defined">;
    microsoftClientId: z<string, string, "volatile-defined">;
    microsoftScopes: z<string, string, "volatile-defined">;
    googleEnabled: z<boolean, boolean, "volatile-defined">;
    googleOAuthFileName: z<string, string, "volatile-defined">;
    googleProjectId: z<string, string, "volatile-defined">;
    googleClientId: z<string, string, "volatile-defined">;
    notificationsEnabled: z<boolean, boolean, "volatile-defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    enabled: z<boolean, boolean, "volatile-defined">;
    scanIntervalMinutes: z<number, number, "volatile-defined">;
    lookbackHours: z<number, number, "volatile-defined">;
    maxItems: z<number, number, "volatile-defined">;
    microsoftEnabled: z<boolean, boolean, "volatile-defined">;
    microsoftTeamsEnabled: z<boolean, boolean, "volatile-defined">;
    microsoftTenantId: z<string, string, "volatile-defined">;
    microsoftClientId: z<string, string, "volatile-defined">;
    microsoftScopes: z<string, string, "volatile-defined">;
    googleEnabled: z<boolean, boolean, "volatile-defined">;
    googleOAuthFileName: z<string, string, "volatile-defined">;
    googleProjectId: z<string, string, "volatile-defined">;
    googleClientId: z<string, string, "volatile-defined">;
    notificationsEnabled: z<boolean, boolean, "volatile-defined">;
}>>, "plain">;
export declare function settings(config: Config): MyDaySettings;
