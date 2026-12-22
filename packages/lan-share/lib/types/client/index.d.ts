import type { Context } from '@deepseek-ai/cordis';
import { type LanShareLocaleKey } from './locales.ts';
declare module '@deepseek-ai/dsh-client-ui-slots/client' {
    interface LocaleNamespaceMap {
        lanShare: LanShareLocaleKey;
    }
}
export declare const inject: string[];
export declare function apply(ctx: Context): Promise<() => Promise<void>>;
