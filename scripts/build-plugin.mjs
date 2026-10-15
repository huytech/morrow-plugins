import { existsSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const packageDir = resolve(process.cwd())

mkdirSync(resolve(packageDir, 'lib'), { recursive: true })

await esbuild.build({
  entryPoints: [resolve(packageDir, 'src/index.ts')],
  outfile: resolve(packageDir, 'lib/index.js'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  sourcemap: false,
  legalComments: 'linked',
  logLevel: 'info',
  nodePaths: [resolve(root, 'node_modules'), resolve(packageDir, 'node_modules')],
  external: [
    '@deepseek-ai/*',
    '@anthropic-ai/*',
    '@modelcontextprotocol/*',
    '@openai/*',
    'zod',
  ],
})

const serverEntry = resolve(packageDir, 'src/server.ts')
if (existsSync(serverEntry)) {
  await esbuild.build({
    entryPoints: [serverEntry],
    outfile: resolve(packageDir, 'lib/server.js'),
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node24',
    sourcemap: false,
    legalComments: 'linked',
    logLevel: 'info',
    nodePaths: [resolve(root, 'node_modules'), resolve(packageDir, 'node_modules')],
    banner: {
      js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
    },
  })
}
