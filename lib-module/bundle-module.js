import { extensionConfig } from './config.js';
import { ChatUIExtension } from './extension.js';
export { ChatUIExtension };
export const bundleModuleMetadata = Object.freeze({
    formatVersion: 1,
    id: extensionConfig.id,
    unsandboxed: extensionConfig.unsandboxed ? 'required' : 'not-needed'
});
/** The host owns the provider and registers the extension explicitly. */
export function createExtension(scratch, api) {
    return new ChatUIExtension(scratch, api);
}
