import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import type { TypertContribution } from '@deepseek-ai/dsh-typert-registry/types';
import type { CloudConfigurationInput, TaskDraft, TasksSnapshot, TaskStatus } from './types.ts';
import type { TasksController } from './controller.ts';
export declare const TASKS_TYPERT: TypertContribution;
declare module '@deepseek-ai/cordis' {
    interface Context {
        morrowTasks: TasksRemoteService;
    }
}
export declare class TasksRemoteService extends TypertRemoteService {
    private readonly controller;
    constructor(ctx: Context, controller: TasksController);
    watch(signal: AbortSignal): AsyncIterable<TasksSnapshot>;
    save(draft: TaskDraft): Promise<TasksSnapshot>;
    setStatus(id: string, status: TaskStatus): Promise<TasksSnapshot>;
    delete(id: string): Promise<TasksSnapshot>;
    configure(input: CloudConfigurationInput): Promise<TasksSnapshot>;
    unlock(password: string): Promise<TasksSnapshot>;
    lock(): TasksSnapshot;
    sync(): Promise<TasksSnapshot>;
    exportConnection(password: string): Promise<string>;
    importConnection(document: string, password: string): Promise<TasksSnapshot>;
}
