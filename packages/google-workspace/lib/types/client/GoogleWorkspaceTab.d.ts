import { type ReactNode } from 'react';
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client';
import type { InjectFace, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { GoogleAccountFace } from './account-controller.ts';
interface GoogleWorkspaceTabFace extends GoogleAccountFace {
    readonly form: ConfigForm<Record<string, unknown>>;
    readonly refreshAccount: () => void;
}
type GoogleWorkspaceTabProps = PropsRuntime<'plugins.tab'> & InjectFace<GoogleWorkspaceTabFace>;
export declare function GoogleWorkspaceTab(props: GoogleWorkspaceTabProps): ReactNode;
export {};
