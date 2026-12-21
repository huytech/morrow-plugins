import type { Context } from '@deepseek-ai/cordis';
import { type AssistantLocaleKey } from './locales.ts';
declare module '@deepseek-ai/dsh-client-ui-slots/client' {
    interface LocaleNamespaceMap {
        assistantInbox: AssistantLocaleKey;
    }
}
export declare const inject: string[];
export declare function apply(ctx: Context): void;
