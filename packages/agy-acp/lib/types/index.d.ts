import { type Context } from '@deepseek-ai/cordis';
import { Config, type Config as AgyConfig } from './config.ts';
export type * from './types.ts';
export { Config };
export declare const name = "agy-activity";
export declare const inject: string[];
export declare function apply(ctx: Context, _config: AgyConfig): void;
