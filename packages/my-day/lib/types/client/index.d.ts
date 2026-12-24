import type { Context } from '@deepseek-ai/cordis';
import { type MyDayLocaleKey } from './locales.ts';
declare module '@deepseek-ai/dsh-client-ui-slots/client' {
    interface LocaleNamespaceMap {
        morrowMyDay: MyDayLocaleKey;
    }
}
export declare const inject: string[];
export declare function apply(ctx: Context): Promise<() => Promise<void>>;
