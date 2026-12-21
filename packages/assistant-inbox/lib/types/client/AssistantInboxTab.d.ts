import { type ReactNode } from 'react';
import type { SessionId } from '@deepseek-ai/dsh-session/types';
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client';
import type { InjectFace, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { AssistantInboxConfigValue } from '../types.ts';
import type { AssistantLocaleKey } from './locales.ts';
export interface AssistantInboxFace {
    form: ConfigForm<AssistantInboxConfigValue>;
    openSession: (sessionId: SessionId) => void;
    t: (key: AssistantLocaleKey, params?: Record<string, unknown>) => string;
}
type Props = PropsRuntime<'main'> & InjectFace<AssistantInboxFace>;
export declare function AssistantInboxTab(props: Props): ReactNode;
export {};
