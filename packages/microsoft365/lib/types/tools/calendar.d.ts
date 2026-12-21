import type { Context } from '@deepseek-ai/cordis';
import type { ResolvedConfig } from '../config.ts';
import { type MicrosoftGraph } from '../graph.ts';
export declare function registerCalendar(ctx: Context, graph: MicrosoftGraph, config: () => ResolvedConfig): void;
