/** Structural host contract; owners may extend it for optional TurboWarp capabilities. */
export interface TurboWarpExtension {
    getInfo(): Record<string, unknown>;
}
export interface ScratchTranslate {
    readonly language?: string;
    (text: string): string;
    (message: {
        default: string;
        description?: string;
    }, placeholders?: Record<string, string | number>): string;
}
export interface ScratchApi {
    vm?: {
        runtime: Runtime;
        editingTarget?: {
            id: string;
        };
    };
    renderer?: import('./renderer.js').Display;
    extensions: {
        projectOpcode?(local: string): string;
        unsandboxed: boolean;
        register(extension: TurboWarpExtension): void;
    };
    BlockType: Record<'COMMAND' | 'REPORTER' | 'BOOLEAN' | 'HAT', string>;
    ArgumentType: Record<'STRING' | 'NUMBER' | 'BOOLEAN', string>;
    Cast: {
        toString(value: unknown): string;
        toNumber(value: unknown): number;
        toBoolean(value: unknown): boolean;
    };
    translate: ScratchTranslate;
}
export interface ExtensionModuleMetadata {
    readonly formatVersion: 1;
    readonly id: string;
    readonly unsandboxed: 'required' | 'optional' | 'not-needed';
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
