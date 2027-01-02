# TurboWarp Chat UI

<img src="assets/block-icon.svg" alt="" width="48" height="48">

[English](README.md) | 日本語

[会話画面の設計](https://github.com/kubohiroya/turbowarp-chat-ui/issues/1) に基づく開発版です。通信なしで話者、発言、図、選択肢、入力欄を組み合わせます。開発用 ID は `kubohiroyachatui` です。[日英27ブロック](src/block-definitions.json) を含む単体版では、ステージの表示面と VM に接続するためサンドボックス外で読み込んでください。

## 作品例

1. 「会話画面 class を作る」で画面を作り、話者 t を「先生」として左側に登録します。「class を全体に表示する」で開きます。
2. 「水は何度で凍るかな？」と発言し、「0 ℃」と「100 ℃」の選択を待ちます。クリックか数字キーで選び、同じスクリプトから「選んだ番号」を読みます。番号は1から始まります。「発言して待つ」は次へボタン、Space、Enter に対応します。
3. 入力欄を表示すると、確定した文ごとにハットが起動します。受信スクリプトの「入力した画面 ID」と「入力文」を使います。入力は自動で送信・表示しません。作品用チャットを使う場合だけ、入力時に送信し、確定した発言を投稿 ID で追加します。イベントへの通知も明示的に結び付けたときだけ行います。
4. 表示は同時に1画面です。切替時は待機を取り消して履歴を残します。履歴は区切りを含む直近500項目で、発言番号は区切りを除きます。同じ ID と内容は再追加せず、同じ ID の異なる内容は `ID_CONFLICT` です。全停止・再実行・作品切替で破棄し、SB3 に自動保存しません。

画面・話者・発言の ID には [Named Values](https://github.com/kubohiroya/turbowarp-named-values) （0.11.0 以降）の一般シンボルを使えます。どのスプライトが使えるかは Named Values が決めます。改名後も保存済みのシンボル値で参照できます。固有 ID が `teacher` のシンボルと、文字列 `teacher` や `teacher:Sam` は別に扱います。外部 ID がシンボルの JSON 値と完全一致し得る場合は、話者登録と発言の両方で外部 ID の先頭に `participant/` を付けてください。イベントのメニューには編集中の対象で使えるイベント用シンボルが並びます。

## ホストとの接続

ESM は読込時に登録しません。実行環境ごとにホストを作ります。表示面がない場合、表示は `UNAVAILABLE` です。ホストが単一画面を管理する場合は第2引数に [ChatView](src/api.ts) を渡せます。複数画面は第3引数にホストを渡します。下記の `layout` はステージ座標系の左上を原点とする可視矩形、占有範囲の通知、サイズ変更購読とキーの優先判定を受け持ちます。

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

単体版は読込済みのコスチュームの素材 ID を参照します。モジュール版ではホストの素材解決を使えます。PNG、JPEG、GIF、WebP の Base64 データ URL のみ表示します。図の代替文は必須です。外部 URL、HTML、任意の CSS は使えません。色は `#RRGGBB`、ルビ・太字は API の `runs` で指定します。イベントは Events と Named Values を接続してください。ステージ内で入力が重なる場合は Thread 実行ポートを使います。

可視矩形をステージ内に収めてから上下に分割します。範囲が空または不正な場合は非表示にします。`occupied` は範囲の変更時に左上原点のステージ座標を通知し、解放時に `null` を通知します。録画側では録画領域の座標に変換してください。入力欄、IME、図版拡大を優先し、それ以外で `layout.claimKey` が `false` を返すと Guide や物理キーのリスナーに押下と解放を渡します。既にキャンセルされたキーでは会話を進めません。

Plus Editor が `data-plus-stage-clip` に表示範囲（左端・上端・幅・高さの比率）を渡すと、単体版が切り取り枠の変化に追従します。ホストが `layout.visible` を指定した場合はそちらを優先します。Guide は表示中の `[data-tw-chat-ui]` の矩形を測定し、案内役や吹き出しを会話と重ならない位置に置けます。

単体版は表示面の親要素のサイズ変更に追従します。表示範囲が空の間は送信と選択を受け付けません。日本語変換の確定キーでは送信せず、次の Enter か送信ボタンで入力を確定します。招待・参加確認はステージ外のホストで扱い、表示した発言や名前がステージ録画に残る可能性を利用者に知らせてください。

VM は `vm.clear()` 後も登録済みの拡張を再利用します。`RUNTIME_DISPOSED` では作品ごとの状態を破棄し、VM の購読は維持します。拡張の取り外しやホストの終了時に `extension.dispose()` を呼び出してください。 単一画面を注入する場合は、`ChatView.reset()` で話者、入力設定、イベントの宛先も破棄してください。

## ビルドと検証

Node.js 26 と pnpm 12.31.0 で `pnpm install --frozen-lockfile` と `pnpm check` を実行します。下記はビルド後の追加試験です。ホスト側のパッケージへのパスを指定します。Plus Editor と配布 HTML、教材への結線は別途検証します。切り戻す場合は dispose して結線と固定版を戻してください。

```sh
SCRATCH_VM_PATH=/path/to/scratch-vm LOADER_DIR=/path/to/turbowarp-extension-loader/dist/scratch-vm node tests/input.vm.mjs
PLAYWRIGHT_PATH=/path/to/playwright node tests/renderer.browser.mjs
PLAYWRIGHT_PATH=/path/to/playwright node tests/layout.browser.mjs
```

## 関連 Issue

[#442](https://github.com/kubohiroya/turbowarp-plus-packages/issues/442) · [#436](https://github.com/kubohiroya/turbowarp-plus-packages/issues/436) · [#434](https://github.com/kubohiroya/turbowarp-plus-packages/issues/434) · [#440](https://github.com/kubohiroya/turbowarp-plus-packages/issues/440) · [#461](https://github.com/kubohiroya/turbowarp-plus-packages/issues/461) · [#447](https://github.com/kubohiroya/turbowarp-plus-packages/issues/447)

ビルド構成は [turbowarp-extension-template 0.13.5](https://github.com/kubohiroya/turbowarp-extension-template/tree/57bc0de6de4babb5211cc14da9110bed00e1c2a5) を基にしています。[MPL-2.0](LICENSE) で提供します。
