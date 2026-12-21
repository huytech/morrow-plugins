import type { Context } from '@deepseek-ai/cordis';
import { Config, type Config as AssistantConfig } from './config.ts';
export type * from './types.ts';
export declare const name = "assistant-inbox";
export declare const inject: string[];
export { Config };
export declare function apply(ctx: Context, config: AssistantConfig): void;
