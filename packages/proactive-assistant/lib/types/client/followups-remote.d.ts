import { type RemoteResult } from '@deepseek-ai/dsh-typert-protocol';
import type { ProactiveSnapshot, ProactiveStatus } from '../types.ts';
export declare const followupsRemote: import("@deepseek-ai/dsh-typert-protocol").TypertRemoteInfo<Readonly<Record<string, import("@deepseek-ai/dsh-typert-protocol").TypertRemoteMethod<object, unknown, "unary", never, unknown> | import("@deepseek-ai/dsh-typert-protocol").TypertRemoteMethod<object, unknown, "stream", unknown, unknown>>>>;
export interface ProactiveFollowupsRemoteNamespace {
    watch(signal: AbortSignal): AsyncIterable<ProactiveSnapshot>;
    setStatus(key: string, status: ProactiveStatus): Promise<RemoteResult<ProactiveSnapshot>>;
}
declare module '@deepseek-ai/dsh-typert-protocol' {
    interface TypertRemoteMap {
        'proactiveFollowups/watch': ProactiveFollowupsRemoteNamespace['watch'];
        'proactiveFollowups/setStatus': ProactiveFollowupsRemoteNamespace['setStatus'];
    }
    interface TypertRemoteNamespaceMap {
        proactiveFollowups: ProactiveFollowupsRemoteNamespace;
    }
}
export default followupsRemote;
