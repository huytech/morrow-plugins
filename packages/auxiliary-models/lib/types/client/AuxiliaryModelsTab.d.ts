import { type ReactNode } from 'react';
import type { AuxiliaryModelForms, AuxiliaryModelsOperations } from './types.ts';
interface Props {
    readonly forms: AuxiliaryModelForms;
    readonly operations: AuxiliaryModelsOperations;
}
export declare function AuxiliaryModelsTab({ forms, operations }: Props): ReactNode;
export {};
