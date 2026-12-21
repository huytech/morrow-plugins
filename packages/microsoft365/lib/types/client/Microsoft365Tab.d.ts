import { type ReactNode } from 'react';
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client';
import type { InjectFace, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { Microsoft365AccountFace } from './account-controller.ts';
interface Microsoft365TabFace extends Microsoft365AccountFace {
    readonly form: ConfigForm<Record<string, unknown>>;
    readonly refreshAccount: () => void;
}
type Microsoft365TabProps = PropsRuntime<'plugins.tab'> & InjectFace<Microsoft365TabFace>;
export declare function Microsoft365Tab(props: Microsoft365TabProps): ReactNode;
export {};
