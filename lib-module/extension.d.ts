import type { ScratchApi, TurboWarpExtension } from './runtime-api.js';
import type { ChatView } from './api.js';
export declare class ChatUIExtension implements TurboWarpExtension {
    private readonly scratch;
    readonly api?: ChatView | undefined;
    constructor(scratch: ScratchApi, api?: ChatView | undefined);
    getInfo(): {
        id: string;
        name: string;
        docsURI: string;
        blockIconURI: string;
        blocks: {
            opcode: string;
            blockType: string;
            text: string;
            arguments: {};
        }[];
    };
    hasProvider(): boolean;
}
