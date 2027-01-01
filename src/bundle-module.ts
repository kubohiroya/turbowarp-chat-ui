import {moduleMetadata} from '@kubohiroya/turbowarp-runtime-adapter/extension';
import {extensionConfig} from './config.js';
import {ChatUIExtension} from './extension.js';
import type {ChatHost, ChatView} from './api.js';
import type {ExtensionModuleMetadata, ScratchApi} from './runtime-api.js';

export type * from './api.js';
export type * from './runtime-api.js';
export {ChatUIExtension};

export const bundleModuleMetadata: ExtensionModuleMetadata = moduleMetadata(extensionConfig);

/** The host owns the provider and registers the extension explicitly. */
export function createExtension(scratch: ScratchApi, api?: ChatView, host?: ChatHost): ChatUIExtension {
  return new ChatUIExtension(scratch, api, host);
}

export {domHost, type Layout, type Display} from './renderer.js';
export {createChatView, disposeViews, viewCapability, type Conversation} from './view.js';
