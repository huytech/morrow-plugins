import type { PluginConfigViewProps } from '@deepseek-ai/dsh-client-ui-plugin-manager/client';
export declare function ConfigPage({ view, form, onSaved }: PluginConfigViewProps & {
    readonly onSaved?: () => void | Promise<void>;
}): import("react").JSX.Element | "Personal Google account and permissions.";
