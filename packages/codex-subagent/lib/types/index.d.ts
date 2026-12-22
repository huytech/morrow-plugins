import type { Context } from '@deepseek-ai/cordis'
import type { Config as ProviderConfig } from './provider.js'

export { Config, inject, name } from './provider.js'
export declare function apply(ctx: Context, config: ProviderConfig): void
