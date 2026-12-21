import type { Context } from '@deepseek-ai/cordis';
import { type AgyActivityLocaleKey } from './locales.ts';
declare module '@deepseek-ai/dsh-client-ui-slots/client' {
    interface LocaleNamespaceMap {
        agyActivity: AgyActivityLocaleKey;
    }
}
export declare const inject: string[];
export declare function apply(ctx: Context): void;
