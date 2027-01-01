import type { ScratchApi, Target, TurboWarpExtension } from './runtime-api.js';
import type { ChatHost, ChatView } from './api.js';
type Utility = {
    thread: object;
    target: Target;
};
type Args = Record<string, unknown>;
export declare class ChatUIExtension implements TurboWarpExtension {
    private readonly scratch;
    readonly api?: ChatView | undefined;
    private host;
    private views;
    private inputs;
    private selectedByThread;
    private callbacks;
    private errors;
    private waiting;
    private versions;
    private nextId;
    private readonly menus;
    private stop;
    constructor(scratch: ScratchApi, api?: ChatView | undefined, host?: ChatHost);
    private prune;
    private reset;
    dispose: () => void;
    private get japanese();
    private opcode;
    /** What a script gives as an ID. Menu syntax such as "id:name" is also a valid external ID, so it stays as it is. */
    private id;
    eventMenu(): {
        text: string;
        value: string;
    }[];
    getInfo(): {
        menus: {
            [k: string]: {
                items: string | string[] | {
                    value: string;
                    text: string;
                }[];
                acceptReporters: boolean;
            } | {
                items: string | string[] | {
                    value: string;
                    text: string;
                }[];
                acceptReporters: boolean;
            } | {
                items: string | string[] | {
                    value: string;
                    text: string;
                }[];
                acceptReporters: boolean;
            } | {
                items: string | string[] | {
                    value: string;
                    text: string;
                }[];
                acceptReporters: boolean;
            } | {
                items: string | string[] | {
                    value: string;
                    text: string;
                }[];
                acceptReporters: boolean;
            } | {
                items: string | string[] | {
                    value: string;
                    text: string;
                }[];
                acceptReporters: boolean;
            } | {
                items: string | string[] | {
                    value: string;
                    text: string;
                }[];
                acceptReporters: boolean;
            };
        };
        id: string;
        name: string;
        docsURI: string | undefined;
        blockIconURI: string | undefined;
        blocks: {
            blockType: string;
            text: string;
            arguments: Record<string, import("@kubohiroya/turbowarp-runtime-adapter/extension").DescribedArgument>;
            branchCount?: number;
            isEdgeActivated?: boolean;
            opcode: string;
        }[];
    };
    hasProvider(): boolean;
    private result;
    lastError(_: Args, u: Utility): string;
    private view;
    private apply;
    private input;
    createView(a: Args, u: Utility): void;
    showView(a: Args, u: Utility): void;
    hideView(a: Args, u: Utility): void;
    clear(a: Args, u: Utility): void;
    private revision;
    private invalidate;
    setTitle(a: Args, u: Utility): void;
    setBackground(a: Args, u: Utility): void;
    setSpeaker(a: Args, u: Utility): void;
    private style;
    setPortrait(a: Args, u: Utility): void;
    setColor(a: Args, u: Utility): void;
    private post;
    say(a: Args, u: Utility): void;
    postFigure(a: Args, u: Utility): void;
    appendById(a: Args, u: Utility): void;
    divider(a: Args, u: Utility): void;
    typing(a: Args, u: Utility): void;
    setInput(a: Args, u: Utility): void;
    inputText(_: Args, u: Utility): string;
    inputView(_: Args, u: Utility): string;
    history(a: Args, u: Utility): string;
    private lines;
    count(a: Args, u: Utility): number | "";
    lineField(a: Args, u: Utility): string;
    bindViewEvent(a: Args, u: Utility): void;
    sayAndWait(a: Args, u: Utility): Promise<void>;
    choose(a: Args, u: Utility): Promise<void>;
    private wait;
    selected(a: Args, u: Utility): string | number;
}
export {};
