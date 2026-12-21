import type { Context } from '@deepseek-ai/cordis';
import { Config, type Config as GoogleConfig } from './config.ts';
export declare const name = "google-workspace";
export declare const inject: string[];
export { Config };
export declare function apply(ctx: Context, config: GoogleConfig): void;
