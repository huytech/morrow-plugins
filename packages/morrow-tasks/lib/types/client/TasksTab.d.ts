import { type ReactNode } from 'react';
import type { InjectFace, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { CloudConfigurationInput, TaskDraft, TasksSnapshot, TaskStatus } from '../types.ts';
import type { TasksLocaleKey } from './locales.ts';
export interface TasksFace {
    model: {
        subscribe(listener: () => void): () => void;
        getSnapshot(): TasksSnapshot;
    };
    save(draft: TaskDraft): Promise<void>;
    setStatus(id: string, status: TaskStatus): Promise<void>;
    delete(id: string): Promise<void>;
    configure(input: CloudConfigurationInput): Promise<void>;
    unlock(password: string): Promise<void>;
    lock(): Promise<void>;
    sync(): Promise<void>;
    exportConnection(password: string): Promise<string>;
    importConnection(document: string, password: string): Promise<void>;
    t: (key: TasksLocaleKey) => string;
}
type Props = PropsRuntime<'main'> & InjectFace<TasksFace>;
export declare function TasksTab(props: Props): ReactNode;
export {};
