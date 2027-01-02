# TurboWarp Chat UI

<img src="assets/block-icon.svg" alt="" width="48" height="48">

English | [日本語](README.ja.md)

Build offline conversations with speakers, figures, choices and text input. This implements the [Chat UI design](https://github.com/kubohiroya/turbowarp-chat-ui/issues/1) with the provisional ID `kubohiroyachatui`. Load the standalone [27 bilingual blocks](src/block-definitions.json) unsandboxed to access the stage overlay and VM.

## Example project

1. Create view class, place speaker t as Teacher on the left, and show class in the full area.
2. Ask “At what temperature does water freeze?” and wait for “0 °C” or “100 °C”. Click or press the corresponding number key. Read the one-based selected index in the same script. Say and wait accepts Continue, Space or Enter.
3. Enable input and read the submitted view ID and text in the input hat. The project decides what to display or send. With project chat, send only on input and append only confirmed posts by post ID. Events also require an explicit binding.
4. Switching views cancels the wait and retains the last 500 entries including dividers. Line numbers exclude dividers. A repeated ID with identical content is a no-op. Changed content returns `ID_CONFLICT`. Stop, restart and project load discard the state. Nothing is automatically saved to SB3.

View, speaker and line IDs accept general symbols from [Named Values](https://github.com/kubohiroya/turbowarp-named-values) 0.11.0 or later, which also decides which sprite may use one. A saved symbol value stays valid across renames. Plain IDs such as `teacher` or `teacher:Sam` stay distinct from the symbol with ID `teacher`. If external IDs could exactly match a serialized symbol value, prefix them consistently with `participant/` in both speaker and line blocks. The event menu lists event symbols for the edited target.

## Host integration

Imports are side effect free. Create one host per runtime. Showing without a display returns `UNAVAILABLE`. Pass a host-managed single [ChatView](src/api.ts) as argument two or a multi-view host as argument three. Layout supplies an optional visible rectangle measured from the top left of the stage, occupied area callback, resize subscription and key priority.

```ts
import {createExtension, domHost, viewCapability, type Display, type Layout,
  type ScratchApi} from '@kubohiroya/turbowarp-chat-ui';

export function register(scratch: ScratchApi, display: Display, layout: Layout,
  resolveAsset: (id: string) => string | undefined) {
  const host = domHost(display, scratch.translate.language?.startsWith('ja'), layout, resolveAsset);
  const extension = createExtension(scratch, undefined, host);
  scratch.extensions.register(extension);
  return {capability: viewCapability(host), dispose: extension.dispose};
}
```

The standalone reads costume asset IDs already in the project. Module users can provide an asset resolver. Only Base64 PNG, JPEG, GIF and WebP data URLs are accepted. Figures require alt text. No remote URLs, HTML or custom CSS are evaluated. Use `#RRGGBB` for colors and API `runs` for ruby and bold. Connect Events and Named Values for event bindings and the thread execution port for overlapping input hats.

The renderer clips the visible rectangle to the stage before splitting it into halves. An empty or invalid rectangle hides the overlay. `occupied` reports changes only, using top-left stage coordinates and `null` on release. A recording host must convert these coordinates into its capture space. Text entry, IME and figure zoom take priority. Return `false` from `layout.claimKey` to pass a key and its release to a Guide or physical keyboard listener. A cancelled keydown cannot advance the conversation.

In Plus Editor, the stage can expose its cropped region as left, top, width and height fractions in `data-plus-stage-clip`. The standalone view follows this region as it changes. An explicit `layout.visible` takes precedence. Guide can measure the visible `[data-tw-chat-ui]` overlay to keep its actors and speech clear of the conversation.

The standalone view follows changes in its parent size. An empty visible area disables submission and choices. Enter commits an IME composition without sending. Press Enter again or use the Send button to submit. Keep invitations and admission controls in the host outside the stage. Tell participants that stage recordings may include visible names and posts.

The VM retains registered extensions across `vm.clear()`. On `RUNTIME_DISPOSED`, clear the current project's state and keep the VM listeners active. Call `extension.dispose()` when detaching the extension or shutting down the host. A supplied single view should implement `ChatView.reset()` to release speakers, input settings and event bindings.

## Build and test

Use Node.js 26 and pnpm 12.31.0. Run `pnpm install --frozen-lockfile` and `pnpm check`. Additional tests after building use the host package paths below. Plus Editor, lessons and packaged HTML require separate integration tests. To roll back, dispose, disconnect and restore the previous pinned versions.

```sh
SCRATCH_VM_PATH=/path/to/scratch-vm LOADER_DIR=/path/to/turbowarp-extension-loader/dist/scratch-vm node tests/input.vm.mjs
PLAYWRIGHT_PATH=/path/to/playwright node tests/renderer.browser.mjs
PLAYWRIGHT_PATH=/path/to/playwright node tests/layout.browser.mjs
```

## Tracking

[#442](https://github.com/kubohiroya/turbowarp-plus-packages/issues/442) · [#436](https://github.com/kubohiroya/turbowarp-plus-packages/issues/436) · [#434](https://github.com/kubohiroya/turbowarp-plus-packages/issues/434) · [#440](https://github.com/kubohiroya/turbowarp-plus-packages/issues/440) · [#461](https://github.com/kubohiroya/turbowarp-plus-packages/issues/461) · [#447](https://github.com/kubohiroya/turbowarp-plus-packages/issues/447)

Build tooling adapted from [turbowarp-extension-template 0.13.5](https://github.com/kubohiroya/turbowarp-extension-template/tree/57bc0de6de4babb5211cc14da9110bed00e1c2a5). [MPL-2.0](LICENSE).
