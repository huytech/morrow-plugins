import * as provider from './provider.js'
import { defaultCodexHome } from './home.js'

export const name = provider.name
export const inject = provider.inject
export const Config = provider.Config

export function apply(ctx, config) {
  const configuredHome = config.env?.CODEX_HOME?.trim()
  provider.apply(ctx, {
    ...config,
    env: {
      ...config.env,
      CODEX_HOME: configuredHome || defaultCodexHome(),
    },
  })
}
