import type { Context } from '@deepseek-ai/cordis';
import { Config, type Config as MyDayConfig } from './config.ts';
export type * from './types.ts';
export declare const name = "morrow-my-day";
export declare const inject: string[];
export { Config };
export declare function apply(ctx: Context, config: MyDayConfig): void;
