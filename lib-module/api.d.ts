export type Speaker = {
    id: string;
    name: string;
    side: 'left' | 'right';
    portrait?: string;
    color?: string;
};
export type Run = {
    type: 'text';
    text: string;
    bold?: boolean;
    color?: string;
} | {
    type: 'ruby';
    base: string;
    reading: string;
};
export type Line = {
    id: string;
    speakerId: string;
    text: string;
    runs?: readonly Run[];
    figure?: {
        asset: string;
        alt: string;
        caption?: string;
    };
};
export type Entry = {
    kind: 'line';
    line: Line;
    speaker: Speaker;
} | {
    kind: 'divider';
    text: string;
};
export type Choice = {
    id: string;
    label: string;
};
export type Result<T> = {
    ok: true;
    value: T;
} | {
    ok: false;
    code: string;
};
export interface ChatView<EventSymbol = unknown> {
    configure(options: {
        title?: string;
        background?: string;
    }): Result<void>;
    setSpeaker(speaker: Speaker): Result<void>;
    show(area: 'full' | 'top' | 'bottom'): Result<void>;
    hide(): void;
    append(line: Line): Result<void>;
    divider(text: string): Result<void>;
    typing(speakerId: string, active: boolean): Result<void>;
    waitForContinue(signal: AbortSignal): Promise<Result<void>>;
    choose(items: readonly Choice[], signal: AbortSignal): Promise<Result<string>>;
    setInput(enabled: boolean, placeholder?: string): void;
    bindViewEvent(kind: 'input' | 'choice' | 'continue', event: EventSymbol): Result<() => void>;
    onInput(fn: (text: string) => void): () => void;
    history(): readonly Entry[];
    clear(): void;
    /** Drop project-owned state while retaining a reusable host-supplied view. */
    reset?(): void;
    dispose(): void;
}
export type Area = 'full' | 'top' | 'bottom';
export type Action = 'input' | 'choice' | 'continue';
export type Rect = {
    x: number;
    y: number;
    width: number;
    height: number;
};
export type Scene = {
    area: Area;
    title: string;
    background: string;
    entries: readonly Entry[];
    typing: readonly string[];
    input: string | undefined;
    choices: readonly Choice[] | undefined;
};
export type Actions = {
    submit(text: string): void;
    advance(choiceId?: string): void;
};
export interface Surface {
    render(scene: Scene): void;
    dispose(): void;
}
export interface EventSource {
    bind(source: object, event: unknown): Result<() => void>;
    tryEmit(source: object, data: unknown): {
        accepted: number;
        full: number;
        unavailable: number;
    };
}
export interface ChatHost {
    mount?(actions: Actions): Surface | undefined;
    resolveAsset?(id: string): string | undefined;
    events?(): EventSource | undefined;
    report?(code: string): void;
}
