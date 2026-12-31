import type { ChatHost, Rect } from './api.js';
export interface Display {
    addOverlay(node: HTMLElement, mode: 'scale'): unknown;
    removeOverlay(node: HTMLElement): void;
}
export interface Layout {
    visible?(): Rect;
    occupied?(rect: Rect | null): void;
    onResize?(refresh: () => void): () => void;
    /** Return false to let the host handle this key outside text entry and figure zoom. */
    claimKey?(event: KeyboardEvent): boolean;
}
export declare function domHost(display: Display, japanese?: boolean, layout?: Layout, assets?: (id: string) => string | undefined): ChatHost;
