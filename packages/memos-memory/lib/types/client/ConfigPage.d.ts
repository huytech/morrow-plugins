import type { PluginConfigViewProps } from '@deepseek-ai/dsh-client-ui-plugin-manager/client';
import { type ReactNode } from 'react';
import type { MemOSClientOperations } from './types.ts';
export declare function ConfigPage({ view, form, operations }: PluginConfigViewProps & {
    readonly operations: MemOSClientOperations;
}): ReactNode;
