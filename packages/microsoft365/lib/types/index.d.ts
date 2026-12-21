import type { Context } from '@deepseek-ai/cordis';
import { Config, type Config as Microsoft365Config } from './config.ts';
export declare const name = "microsoft365";
export declare const inject: string[];
export { Config };
export declare function apply(ctx: Context, config: Microsoft365Config): void;
