import type { ExtensionHost } from '@kubohiroya/turbowarp-runtime-adapter/extension';
export type { ExtensionModuleMetadata, ScratchTranslate, TurboWarpExtension } from '@kubohiroya/turbowarp-runtime-adapter/extension';
export interface ScratchApi extends ExtensionHost {
    vm?: {
        runtime: Runtime;
        editingTarget?: {
            id: string;
        };
    };
    renderer?: import('./renderer.js').Display;
}
export type Target = {
    id: string;
    getCostumes?(): readonly {
        assetId?: string;
        asset?: {
            encodeDataURI?(): string;
        };
    }[];
    blocks?: {
        getScripts(): string[];
        getBlock(id: string): {
            opcode: string;
        } | undefined;
    };
};
export interface Runtime {
    getEditingTarget?(): {
        id: string;
    } | null | undefined;
    renderer?: import('./renderer.js').Display;
    targets?: Target[];
    threads?: object[];
    on?(name: string, fn: () => void): void;
    off?(name: string, fn: () => void): void;
    removeListener?(name: string, fn: () => void): void;
    startHats?(opcode: string): object[];
    getThreadExecutionPort?(): {
        startScript(id: string, target: Target): object;
    } | undefined;
}
