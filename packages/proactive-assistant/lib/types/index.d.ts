import type { Context } from '@deepseek-ai/cordis';
import { Config, type Config as ProactiveConfig } from './config.ts';
export type * from './types.ts';
export declare const name = "proactive-assistant";
export declare const inject: string[];
export { Config };
export declare function apply(ctx: Context, config: ProactiveConfig): Promise<void>;
