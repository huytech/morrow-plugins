export type TaskStatus = 'open' | 'completed';
export type TaskPriority = 'high' | 'medium' | 'low';
export type TaskCategory = 'work' | 'personal' | 'learning';
export type CloudPhase = 'unconfigured' | 'locked' | 'connecting' | 'connected' | 'syncing' | 'error';
export interface Task {
    id: string;
    title: string;
    note: string;
    due: string;
    dueTime?: string;
    priority: TaskPriority;
    category: TaskCategory;
    status: TaskStatus;
    createdAt: number;
    updatedAt: number;
}
export interface TaskDraft {
    id?: string;
    title: string;
    note: string;
    due: string;
    dueTime?: string;
    priority: TaskPriority;
    category: TaskCategory;
}
export interface CloudSnapshot {
    phase: CloudPhase;
    serverUrl: string;
    vaultId?: string;
    tokenConfigured: boolean;
    envelopeConfigured: boolean;
    connectionExported: boolean;
    lastSyncedAt?: number;
    error?: string;
}
export interface TasksSnapshot {
    revision: number;
    locked: boolean;
    tasks: Task[];
    cloud: CloudSnapshot;
}
export interface CloudConfigurationInput {
    serverUrl: string;
    vaultId: string;
    token?: string;
}
