import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client';
import type { SessionPanelActivityItem } from '@deepseek-ai/dsh-client-ui-session-panel/client';
import type { SessionId } from '@deepseek-ai/dsh-session/types';
import type { AgyRunRecord } from '../types.ts';
import type { AgyActivityLocaleKey } from './locales.ts';
export type AgyTranslate = (key: AgyActivityLocaleKey, params?: Record<string, unknown>) => string;
export declare function agyActivityItems(runs: readonly AgyRunRecord[], list: SessionListState, sessionId: SessionId, t: AgyTranslate): SessionPanelActivityItem[];
