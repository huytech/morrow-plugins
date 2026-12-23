import { type RemoteResult } from '@deepseek-ai/dsh-typert-protocol';
import type { CloudConfigurationInput, TaskDraft, TasksSnapshot, TaskStatus } from '../types.ts';
export declare const tasksRemote: import("@deepseek-ai/dsh-typert-protocol").TypertRemoteInfo<Readonly<Record<string, import("@deepseek-ai/dsh-typert-protocol").TypertRemoteMethod<object, unknown, "unary", never, unknown> | import("@deepseek-ai/dsh-typert-protocol").TypertRemoteMethod<object, unknown, "stream", unknown, unknown>>>>;
export interface TasksRemoteNamespace {
    watch(signal: AbortSignal): AsyncIterable<TasksSnapshot>;
    save(draft: TaskDraft): Promise<RemoteResult<TasksSnapshot>>;
    setStatus(id: string, status: TaskStatus): Promise<RemoteResult<TasksSnapshot>>;
    delete(id: string): Promise<RemoteResult<TasksSnapshot>>;
    configure(input: CloudConfigurationInput): Promise<RemoteResult<TasksSnapshot>>;
    unlock(password: string): Promise<RemoteResult<TasksSnapshot>>;
    lock(): Promise<RemoteResult<TasksSnapshot>>;
    sync(): Promise<RemoteResult<TasksSnapshot>>;
    exportConnection(password: string): Promise<RemoteResult<string>>;
    importConnection(document: string, password: string): Promise<RemoteResult<TasksSnapshot>>;
}
declare module '@deepseek-ai/dsh-typert-protocol' {
    interface TypertRemoteMap {
        'morrowTasks/watch': TasksRemoteNamespace['watch'];
        'morrowTasks/save': TasksRemoteNamespace['save'];
        'morrowTasks/setStatus': TasksRemoteNamespace['setStatus'];
        'morrowTasks/delete': TasksRemoteNamespace['delete'];
        'morrowTasks/configure': TasksRemoteNamespace['configure'];
        'morrowTasks/unlock': TasksRemoteNamespace['unlock'];
        'morrowTasks/lock': TasksRemoteNamespace['lock'];
        'morrowTasks/sync': TasksRemoteNamespace['sync'];
        'morrowTasks/exportConnection': TasksRemoteNamespace['exportConnection'];
        'morrowTasks/importConnection': TasksRemoteNamespace['importConnection'];
    }
    interface TypertRemoteNamespaceMap {
        morrowTasks: TasksRemoteNamespace;
    }
}
export default tasksRemote;
