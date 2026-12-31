# TurboWarp Chat UI

<img src="assets/block-icon.svg" alt="" width="48" height="48">

English | [日本語](README.ja.md)

Build offline dialogue screens with speakers, choices and text input. This is the development scaffold for [#436](https://github.com/kubohiroya/turbowarp-plus-packages/issues/436). The feature runtime is still planned.

## Current behavior

The **Chat UI API connected?** block checks only whether the host supplied a provider. Loading `dist/turbowarp-chat-ui.js` on its own registers one block and returns false when queried. It starts no background work or network connections. The development ID `kubohiroyachatui` and opcode `hasProvider` are provisional.

## Build and test

Use Node.js 26 and pnpm 11.28.8. The build produces the standalone extension, its manifest, and the typed ESM entry in `lib-module/`.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm check
```

## Host integration

After building, use the local package or its `/bundle-module` export. Importing it does not register blocks. The host supplies and owns the [draft ChatView interface](src/api.ts) implementation.

```ts
import {createExtension, type ChatView, type ScratchApi} from '@kubohiroya/turbowarp-chat-ui';

export function register(scratch: ScratchApi, api: ChatView) {
  scratch.extensions.register(createExtension(scratch, api));
}
```

## Tracking

[#442](https://github.com/kubohiroya/turbowarp-plus-packages/issues/442) · [#436](https://github.com/kubohiroya/turbowarp-plus-packages/issues/436) · [#434](https://github.com/kubohiroya/turbowarp-plus-packages/issues/434) · [#440](https://github.com/kubohiroya/turbowarp-plus-packages/issues/440) · [#461](https://github.com/kubohiroya/turbowarp-plus-packages/issues/461) · [#447](https://github.com/kubohiroya/turbowarp-plus-packages/issues/447)

Build tooling adapted from [turbowarp-extension-template 0.13.5](https://github.com/kubohiroya/turbowarp-extension-template/tree/57bc0de6de4babb5211cc14da9110bed00e1c2a5). [MPL-2.0](LICENSE).
