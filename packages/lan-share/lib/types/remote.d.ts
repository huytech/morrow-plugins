import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import type { TypertContribution } from '@deepseek-ai/dsh-typert-registry/types';
import type { LanShareSnapshot } from './types.ts';
import type { LanShareController } from './server.ts';
export declare const LAN_SHARE_TYPERT: TypertContribution;
declare module '@deepseek-ai/cordis' {
    interface Context {
        lanShare: LanShareService;
    }
}
export declare class LanShareService extends TypertRemoteService {
    private readonly controller;
    constructor(ctx: Context, controller: LanShareController);
    watch(signal: AbortSignal): AsyncIterable<LanShareSnapshot>;
    start(folder: string): Promise<LanShareSnapshot>;
    stop(): Promise<LanShareSnapshot>;
    regenerate(): Promise<LanShareSnapshot>;
    setText(text: string): LanShareSnapshot;
    beginUpload(name: string, size: number): Promise<string>;
    uploadChunk(id: string, encoded: string): Promise<number>;
    finishUpload(id: string): Promise<LanShareSnapshot>;
    cancelUpload(id: string): Promise<LanShareSnapshot>;
}
