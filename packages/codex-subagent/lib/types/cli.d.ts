import type { ChildProcess, SpawnOptions } from 'node:child_process'

export declare function runCodexCli(
  args: readonly string[],
  spawnProcess?: (command: string, args: readonly string[], options: SpawnOptions) => ChildProcess,
): Promise<number>
