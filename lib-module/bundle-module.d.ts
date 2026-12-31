import { ChatUIExtension } from './extension.js';
import type { ChatHost, ChatView } from './api.js';
import type { ExtensionModuleMetadata, ScratchApi } from './runtime-api.js';
export type * from './api.js';
export type * from './runtime-api.js';
export { ChatUIExtension };
export declare const bundleModuleMetadata: ExtensionModuleMetadata;
/** The host owns the provider and registers the extension explicitly. */
export declare function createExtension(scratch: ScratchApi, api?: ChatView, host?: ChatHost): ChatUIExtension;
export { domHost, type Layout, type Display } from './renderer.js';
export { createChatView, disposeViews, viewCapability, type Conversation } from './view.js';
