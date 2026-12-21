import { type ReactNode } from 'react';
import type { SessionId } from '@deepseek-ai/dsh-session/types';
import type { InjectFace, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { ProactiveSnapshot, ProactiveStatus } from '../types.ts';
import type { ProactiveLocaleKey } from './locales.ts';
export interface ProactiveFace {
    model: {
        subscribe(listener: () => void): () => void;
        getSnapshot(): ProactiveSnapshot;
    };
    setStatus: (key: string, status: ProactiveStatus) => Promise<void>;
    openSession: (sessionId: SessionId) => void;
    t: (key: ProactiveLocaleKey) => string;
}
type Props = PropsRuntime<'main'> & InjectFace<ProactiveFace>;
export declare function ProactiveTab(props: Props): ReactNode;
export {};
