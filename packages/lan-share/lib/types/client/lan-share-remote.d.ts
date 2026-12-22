import { type RemoteResult } from '@deepseek-ai/dsh-typert-protocol';
import type { LanShareSnapshot } from '../types.ts';
export declare const lanShareRemote: import("@deepseek-ai/dsh-typert-protocol").TypertRemoteInfo<Readonly<Record<string, import("@deepseek-ai/dsh-typert-protocol").TypertRemoteMethod<object, unknown, "unary", never, unknown> | import("@deepseek-ai/dsh-typert-protocol").TypertRemoteMethod<object, unknown, "stream", unknown, unknown>>>>;
export interface LanShareRemoteNamespace {
    watch(signal: AbortSignal): AsyncIterable<LanShareSnapshot>;
    start(folder: string): Promise<RemoteResult<LanShareSnapshot>>;
    stop(): Promise<RemoteResult<LanShareSnapshot>>;
    regenerate(): Promise<RemoteResult<LanShareSnapshot>>;
    setText(text: string): Promise<RemoteResult<LanShareSnapshot>>;
    beginUpload(name: string, size: number): Promise<RemoteResult<string>>;
    uploadChunk(id: string, encoded: string): Promise<RemoteResult<number>>;
    finishUpload(id: string): Promise<RemoteResult<LanShareSnapshot>>;
    cancelUpload(id: string): Promise<RemoteResult<LanShareSnapshot>>;
}
declare module '@deepseek-ai/dsh-typert-protocol' {
    interface TypertRemoteMap {
        'lanShare/watch': LanShareRemoteNamespace['watch'];
        'lanShare/start': LanShareRemoteNamespace['start'];
        'lanShare/stop': LanShareRemoteNamespace['stop'];
        'lanShare/regenerate': LanShareRemoteNamespace['regenerate'];
        'lanShare/setText': LanShareRemoteNamespace['setText'];
        'lanShare/beginUpload': LanShareRemoteNamespace['beginUpload'];
        'lanShare/uploadChunk': LanShareRemoteNamespace['uploadChunk'];
        'lanShare/finishUpload': LanShareRemoteNamespace['finishUpload'];
        'lanShare/cancelUpload': LanShareRemoteNamespace['cancelUpload'];
    }
    interface TypertRemoteNamespaceMap {
        lanShare: LanShareRemoteNamespace;
    }
}
export default lanShareRemote;
