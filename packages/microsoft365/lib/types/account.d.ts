import type { ConnectorAccountCopy, ConnectorAccountDisplay, ConnectorAccountSource, ConnectorAccountView, ConnectorOperationId } from '@deepseek-ai/dsh-client-ui-connector-account/types';
import type { Microsoft365Auth } from './auth.ts';
type State = {
    state: 'unconfigured';
} | {
    state: 'disconnected';
} | {
    state: 'connected';
    username?: string;
    name?: string;
} | {
    state: 'authorizing';
    userCode?: string;
};
type Kind = 'check' | 'connect' | 'sign-out';
type Phase = 'checking' | 'authorizing' | 'signing-out';
type View = ConnectorAccountView<State, Kind, Phase, string>;
export declare const copy: ConnectorAccountCopy;
export declare class Microsoft365Account implements ConnectorAccountSource<View> {
    private readonly auth;
    private view;
    private readonly listeners;
    private current;
    constructor(auth: Microsoft365Auth);
    snapshot(): View;
    observe(listener: () => void): () => void;
    refresh(): void;
    start(kind: Kind): ConnectorOperationId;
    cancel(id: ConnectorOperationId): Promise<void>;
    private perform;
    private publishLogin;
    private finish;
    private publish;
}
export declare function present(view: View): ConnectorAccountDisplay;
export declare const accountOperations: ({
    kind: "check";
    notice?: undefined;
} | {
    kind: "connect";
    notice: {
        en: string;
        zh: string;
    };
} | {
    kind: "sign-out";
    notice: {
        en: string;
        zh: string;
    };
})[];
export {};
