import { type ReactNode } from 'react';
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client';
import type { InjectFace, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { MemOSClientOperations } from './types.ts';
interface MemOSMemoryTabFace {
    readonly form: ConfigForm<Record<string, unknown>>;
    readonly operations: MemOSClientOperations;
}
type MemOSMemoryTabProps = PropsRuntime<'plugins.tab'> & InjectFace<MemOSMemoryTabFace>;
export declare function MemOSMemoryTab({ form, operations }: MemOSMemoryTabProps): ReactNode;
export {};
