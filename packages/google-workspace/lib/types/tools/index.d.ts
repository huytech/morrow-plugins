import type { Context } from '@deepseek-ai/cordis';
import type { ResolvedConfig } from '../config.ts';
import type { GoogleWorkspaceApi } from '../google.ts';
export declare function registerTools(ctx: Context, api: GoogleWorkspaceApi, config: () => ResolvedConfig): void;
