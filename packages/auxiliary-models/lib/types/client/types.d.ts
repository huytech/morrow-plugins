import type { ModelCatalog } from '@deepseek-ai/dsh-api-settings-controller/types';
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client';
import type { FormKey } from './model-config.ts';
export interface AuxiliaryModelsOperations {
    catalog(): Promise<ModelCatalog>;
}
export type AuxiliaryModelForms = Readonly<Record<FormKey, ConfigForm<Record<string, unknown>>>>;
