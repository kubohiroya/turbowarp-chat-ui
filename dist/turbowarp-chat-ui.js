// Name: TurboWarp Chat UI
// ID: kubohiroyachatui
// Description: Build offline dialogue screens with speakers, choices and text input.
// By: Hiroya Kubo
// License: MPL-2.0
// Unsandboxed: required

(function (Scratch) {
  'use strict';

// node_modules/.pnpm/@kubohiroya+turbowarp-runtime-adapter@0.8.1/node_modules/@kubohiroya/turbowarp-runtime-adapter/dist/extension.js
/** What every extension of the family needs to describe itself to TurboWarp. No DOM and no VM. */
/** What an entry for bundles says about the extension before there is a host. */
var moduleMetadata = ({ id, unsandboxed }) => Object.freeze({
	formatVersion: 1,
	id,
	unsandboxed: unsandboxed ? "required" : "not-needed"
});
/** For a standalone script, before it registers an extension that cannot work in the sandbox. */
function requireUnsandboxed({ extensions }, { name, unsandboxed }) {
	if (unsandboxed && !extensions.unsandboxed) throw new Error(`${name} must run unsandboxed. When TurboWarp asks to load it, choose to run it without the sandbox.`);
}
var isJapanese = ({ translate }) => /^ja(?:-|$)/i.test(translate?.language ?? "");
/** The opcode that a block has in a project, also in a bundle that renames it. */
var projectOpcode = ({ extensions }, id, opcode) => extensions.projectOpcode?.(opcode) ?? `${id}_${opcode}`;
/** `getInfo` without the menus, from `extension-config.json` and `block-definitions.json`. */
function describeExtension(scratch, config, definitions, japaneseName) {
	const japanese = isJapanese(scratch);
	const typeIn = (types, type) => types[type];
	return {
		id: config.id,
		name: japanese ? japaneseName : scratch.translate(definitions.extensionName),
		docsURI: config.docsURI,
		blockIconURI: config.blockIconURI,
		blocks: definitions.blocks.map((block) => ({
			opcode: block.opcode,
			...block.blockType === "EVENT" ? { isEdgeActivated: false } : {},
			...block.blockType === "LOOP" ? { branchCount: 1 } : {},
			blockType: typeIn(scratch.BlockType, block.blockType) ?? block.blockType.toLowerCase(),
			text: japanese ? block.ja : scratch.translate(block.text),
			arguments: Object.fromEntries(Object.entries(block.arguments).map(([name, argument]) => [name, {
				...argument,
				type: typeIn(scratch.ArgumentType, argument.type)
			}]))
		}))
	};
}
/** Listens until the returned function is called. Does nothing without a runtime. */
function listen(runtime, listeners) {
	for (const [event, listener] of Object.entries(listeners)) runtime?.on?.(event, listener);
	return () => {
		const off = runtime?.off ?? runtime?.removeListener;
		for (const [event, listener] of Object.entries(listeners)) off?.call(runtime, event, listener);
	};
}
/**
* For `listen`: when what belongs to one run or one project ends. The VM disposes the runtime for each project, but
* keeps the extensions for the next one, so this is the time to forget and not to stop listening.
*/
var projectBoundaries = (reset) => ({
	PROJECT_STOP_ALL: reset,
	PROJECT_START: reset,
	PROJECT_LOADED: reset,
	RUNTIME_DISPOSED: reset
});
/**
* Starts the scripts under a hat and gives each thread before it runs. With the Plus VM each delivery has threads of its
* own, so what belongs to an earlier delivery stays with its scripts; elsewhere a hat that still runs starts again.
*/
function startHats(runtime, opcode, fields, attach) {
	const engine = runtime.getThreadExecutionPort?.();
	if (!engine || !runtime.targets) {
		for (const thread of runtime.startHats?.(opcode, fields) ?? []) attach(thread);
		return;
	}
	const wanted = Object.entries(fields ?? {});
	for (const target of runtime.targets) for (const id of target.blocks?.getScripts() ?? []) {
		const block = target.blocks?.getBlock(id);
		if (block?.opcode !== opcode || wanted.some(([name, value]) => block.fields?.[name]?.value !== value)) continue;
		attach(engine.startScript(id, target));
	}
}
/** The two outcomes of an operation that does not throw. */
var success = (value) => ({
	ok: true,
	value
});
var failure = (code) => ({
	ok: false,
	code
});
// src/config.ts
var extensionConfig = Object.freeze({
	id: "kubohiroyachatui",
	slug: "turbowarp-chat-ui",
	name: "TurboWarp Chat UI",
	description: "Build offline dialogue screens with speakers, choices and text input.",
	author: "Hiroya Kubo",
	license: "MPL-2.0",
	unsandboxed: true,
	docsURI: "https://github.com/kubohiroya/turbowarp-chat-ui#readme",
	blockIconURI: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA0OCA0OCI+PHJlY3Qgd2lkdGg9IjQ4IiBoZWlnaHQ9IjQ4IiByeD0iMTIiIGZpbGw9IiNBRDM4NkQiLz48ZyBzdHJva2U9IndoaXRlIiBmaWxsPSJub25lIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS13aWR0aD0iMyI+PHBhdGggZD0iTTkgMTBoMzB2MjJIMjJsLTkgN3YtN0g5WiBNMTYgMThoMTZNMTYgMjRoOSIvPjwvZz48L3N2Zz4K"
});
// node_modules/.pnpm/@kubohiroya+turbowarp-runtime-adapter@0.8.1/node_modules/@kubohiroya/turbowarp-runtime-adapter/dist/ports.js
/**
* How an extension uses the symbols of Named Values and the functions of Named Functions. Those two decide who may use
* what; nothing here repeats their rules. Ports are looked up at each use, so the order of loading does not matter.
*/
var SYMBOLS_PORT = Symbol.for("@kubohiroya/turbowarp-named-values/symbols/v1");
/** Undefined without Named Values. */
var symbolsOf = (runtime) => runtime && Reflect.get(runtime, SYMBOLS_PORT);
/** The symbol that the value stands for, if a script of the target may use it. */
function resolveSymbol(runtime, value, caller) {
	return symbolsOf(runtime)?.resolveFor?.(value, caller) ?? failure("UNAVAILABLE");
}
/** The events that the sprite in the editor can use, for a dynamic menu. Never empty, as ScratchBlocks needs an item. */
function eventMenu(scratch) {
	const { vm } = scratch;
	const runtime = vm?.runtime;
	const target = vm?.editingTarget ?? runtime?.getEditingTarget?.();
	const items = target && symbolsOf(runtime)?.menuItems?.(target.id, "event");
	return items?.length ? items : [{
		text: isJapanese(scratch) ? "イベントなし" : "(no events)",
		value: ""
	}];
}
/**
* Registers the menus of events once with each Named Values that turns up. Call the returned function whenever the
* blocks may be shown; it gives the port. The editor then offers to make an event from those menus.
*/
function eventMenus(menus, onProvider) {
	let known;
	return (runtime) => {
		const port = symbolsOf(runtime);
		if (port !== known) {
			known = port;
			onProvider?.(port);
			for (const menu of menus) port?.registerMenu?.({
				...menu,
				use: "event"
			});
		}
		return port;
	};
}
var block_definitions_default = {
	extensionName: "Chat UI",
	blocks: [
		{
			"opcode": "hasProvider",
			"blockType": "BOOLEAN",
			"text": "Chat UI API connected?",
			"description": "Checks whether the host supplied an API provider to this instance.",
			"arguments": {},
			"ja": "会話画面 API に接続している"
		},
		{
			"opcode": "createView",
			"blockType": "COMMAND",
			"text": "create view [VIEW]",
			"ja": "会話画面 [VIEW] を作る",
			"arguments": { "VIEW": {
				"type": "STRING",
				"defaultValue": "class"
			} }
		},
		{
			"opcode": "showView",
			"blockType": "COMMAND",
			"text": "show [VIEW] in [AREA]",
			"ja": "[VIEW] を [AREA] に表示する",
			"arguments": {
				"VIEW": {
					"type": "STRING",
					"defaultValue": "class"
				},
				"AREA": {
					"type": "STRING",
					"menu": "AREA"
				}
			}
		},
		{
			"opcode": "hideView",
			"blockType": "COMMAND",
			"text": "hide [VIEW]",
			"ja": "[VIEW] を隠す",
			"arguments": { "VIEW": {
				"type": "STRING",
				"defaultValue": "class"
			} }
		},
		{
			"opcode": "setTitle",
			"blockType": "COMMAND",
			"text": "set [VIEW] title to [TEXT]",
			"ja": "[VIEW] の題名を [TEXT] にする",
			"arguments": {
				"VIEW": {
					"type": "STRING",
					"defaultValue": "class"
				},
				"TEXT": {
					"type": "STRING",
					"defaultValue": "Hello!"
				}
			}
		},
		{
			"opcode": "setBackground",
			"blockType": "COMMAND",
			"text": "set [VIEW] background to [COLOR]",
			"ja": "[VIEW] の背景を [COLOR] にする",
			"arguments": {
				"VIEW": {
					"type": "STRING",
					"defaultValue": "class"
				},
				"COLOR": {
					"type": "STRING",
					"defaultValue": "#634599"
				}
			}
		},
		{
			"opcode": "setSpeaker",
			"blockType": "COMMAND",
			"text": "in [VIEW] place [SPEAKER] as [NAME] on [SIDE]",
			"ja": "[VIEW] で [SPEAKER] を [NAME] として [SIDE] に置く",
			"arguments": {
				"VIEW": {
					"type": "STRING",
					"defaultValue": "class"
				},
				"SPEAKER": {
					"type": "STRING",
					"defaultValue": "t"
				},
				"NAME": {
					"type": "STRING",
					"defaultValue": "Teacher"
				},
				"SIDE": {
					"type": "STRING",
					"menu": "SIDE"
				}
			}
		},
		{
			"opcode": "setPortrait",
			"blockType": "COMMAND",
			"text": "in [VIEW] set [SPEAKER] portrait to [ASSET]",
			"ja": "[VIEW] で [SPEAKER] の表情を [ASSET] にする",
			"arguments": {
				"VIEW": {
					"type": "STRING",
					"defaultValue": "class"
				},
				"SPEAKER": {
					"type": "STRING",
					"defaultValue": "t"
				},
				"ASSET": {
					"type": "STRING",
					"defaultValue": "figure"
				}
			}
		},
		{
			"opcode": "setColor",
			"blockType": "COMMAND",
			"text": "in [VIEW] set [SPEAKER] color to [COLOR]",
			"ja": "[VIEW] で [SPEAKER] の色を [COLOR] にする",
			"arguments": {
				"VIEW": {
					"type": "STRING",
					"defaultValue": "class"
				},
				"SPEAKER": {
					"type": "STRING",
					"defaultValue": "t"
				},
				"COLOR": {
					"type": "STRING",
					"defaultValue": "#634599"
				}
			}
		},
		{
			"opcode": "say",
			"blockType": "COMMAND",
			"text": "in [VIEW] [SPEAKER] says [TEXT]",
			"ja": "[VIEW] で [SPEAKER] が [TEXT] と発言する",
			"arguments": {
				"VIEW": {
					"type": "STRING",
					"defaultValue": "class"
				},
				"SPEAKER": {
					"type": "STRING",
					"defaultValue": "t"
				},
				"TEXT": {
					"type": "STRING",
					"defaultValue": "Hello!"
				}
			}
		},
		{
			"opcode": "sayAndWait",
			"blockType": "COMMAND",
			"text": "in [VIEW] [SPEAKER] says [TEXT] and waits",
			"ja": "[VIEW] で [SPEAKER] が [TEXT] と発言して待つ",
			"arguments": {
				"VIEW": {
					"type": "STRING",
					"defaultValue": "class"
				},
				"SPEAKER": {
					"type": "STRING",
					"defaultValue": "t"
				},
				"TEXT": {
					"type": "STRING",
					"defaultValue": "Hello!"
				}
			}
		},
		{
			"opcode": "appendById",
			"blockType": "COMMAND",
			"text": "in [VIEW] [SPEAKER] says [TEXT] with ID [ID]",
			"ja": "[VIEW] で [SPEAKER] の発言 [TEXT] を ID [ID] で追加する",
			"arguments": {
				"VIEW": {
					"type": "STRING",
					"defaultValue": "class"
				},
				"SPEAKER": {
					"type": "STRING",
					"defaultValue": "t"
				},
				"TEXT": {
					"type": "STRING",
					"defaultValue": "Hello!"
				},
				"ID": {
					"type": "STRING",
					"defaultValue": "post1"
				}
			}
		},
		{
			"opcode": "postFigure",
			"blockType": "COMMAND",
			"text": "in [VIEW] [SPEAKER] posts [ASSET] with alt text [ALT]",
			"ja": "[VIEW] で [SPEAKER] が図 [ASSET] を説明 [ALT] 付きで投稿する",
			"arguments": {
				"VIEW": {
					"type": "STRING",
					"defaultValue": "class"
				},
				"SPEAKER": {
					"type": "STRING",
					"defaultValue": "t"
				},
				"ASSET": {
					"type": "STRING",
					"defaultValue": "figure"
				},
				"ALT": {
					"type": "STRING",
					"defaultValue": "Diagram"
				}
			}
		},
		{
			"opcode": "divider",
			"blockType": "COMMAND",
			"text": "in [VIEW] insert divider [TEXT]",
			"ja": "[VIEW] に区切り [TEXT] を入れる",
			"arguments": {
				"VIEW": {
					"type": "STRING",
					"defaultValue": "class"
				},
				"TEXT": {
					"type": "STRING",
					"defaultValue": "Hello!"
				}
			}
		},
		{
			"opcode": "typing",
			"blockType": "COMMAND",
			"text": "in [VIEW] set [SPEAKER] typing [STATE]",
			"ja": "[VIEW] で [SPEAKER] の入力中表示を [STATE] にする",
			"arguments": {
				"VIEW": {
					"type": "STRING",
					"defaultValue": "class"
				},
				"SPEAKER": {
					"type": "STRING",
					"defaultValue": "t"
				},
				"STATE": {
					"type": "STRING",
					"menu": "STATE"
				}
			}
		},
		{
			"opcode": "choose",
			"blockType": "COMMAND",
			"text": "in [VIEW] wait for [FIRST] or [SECOND]",
			"ja": "[VIEW] で [FIRST] か [SECOND] を選ぶまで待つ",
			"arguments": {
				"VIEW": {
					"type": "STRING",
					"defaultValue": "class"
				},
				"FIRST": {
					"type": "STRING",
					"defaultValue": "Yes"
				},
				"SECOND": {
					"type": "STRING",
					"defaultValue": "No"
				}
			}
		},
		{
			"opcode": "selected",
			"blockType": "REPORTER",
			"text": "selected [PART]",
			"ja": "選んだ [PART]",
			"arguments": { "PART": {
				"type": "STRING",
				"menu": "PART"
			} }
		},
		{
			"opcode": "setInput",
			"blockType": "COMMAND",
			"text": "in [VIEW] set input [STATE] with hint [TEXT]",
			"ja": "[VIEW] の入力欄を [STATE] にしヒントを [TEXT] にする",
			"arguments": {
				"VIEW": {
					"type": "STRING",
					"defaultValue": "class"
				},
				"STATE": {
					"type": "STRING",
					"menu": "STATE"
				},
				"TEXT": {
					"type": "STRING",
					"defaultValue": "Hello!"
				}
			}
		},
		{
			"opcode": "whenInput",
			"blockType": "EVENT",
			"text": "when text submitted",
			"ja": "会話画面で文章が入力されたとき",
			"arguments": {}
		},
		{
			"opcode": "inputText",
			"blockType": "REPORTER",
			"text": "submitted text",
			"ja": "入力文",
			"arguments": {}
		},
		{
			"opcode": "inputView",
			"blockType": "REPORTER",
			"text": "submitted view ID",
			"ja": "入力した画面 ID",
			"arguments": {}
		},
		{
			"opcode": "count",
			"blockType": "REPORTER",
			"text": "line count in [VIEW]",
			"ja": "[VIEW] の発言数",
			"arguments": { "VIEW": {
				"type": "STRING",
				"defaultValue": "class"
			} }
		},
		{
			"opcode": "lineField",
			"blockType": "REPORTER",
			"text": "in [VIEW] [FIELD] of line [INDEX]",
			"ja": "[VIEW] の [INDEX] 番目の発言の [FIELD]",
			"arguments": {
				"VIEW": {
					"type": "STRING",
					"defaultValue": "class"
				},
				"FIELD": {
					"type": "STRING",
					"menu": "FIELD"
				},
				"INDEX": {
					"type": "NUMBER",
					"defaultValue": 1
				}
			}
		},
		{
			"opcode": "history",
			"blockType": "REPORTER",
			"text": "history JSON of [VIEW]",
			"ja": "[VIEW] の履歴 JSON",
			"arguments": { "VIEW": {
				"type": "STRING",
				"defaultValue": "class"
			} }
		},
		{
			"opcode": "clear",
			"blockType": "COMMAND",
			"text": "clear [VIEW]",
			"ja": "[VIEW] を消去する",
			"arguments": { "VIEW": {
				"type": "STRING",
				"defaultValue": "class"
			} }
		},
		{
			"opcode": "bindViewEvent",
			"blockType": "COMMAND",
			"text": "in [VIEW] emit [EVENT] on [KIND]",
			"ja": "[VIEW] の [KIND] 時にイベント [EVENT] を送る",
			"arguments": {
				"VIEW": {
					"type": "STRING",
					"defaultValue": "class"
				},
				"EVENT": {
					"type": "STRING",
					"menu": "events"
				},
				"KIND": {
					"type": "STRING",
					"menu": "KIND"
				}
			}
		},
		{
			"opcode": "lastError",
			"blockType": "REPORTER",
			"text": "last view error",
			"ja": "会話画面の直前のエラー",
			"arguments": {}
		}
	],
	menus: {
		"AREA": {
			"items": [
				"full",
				"top",
				"bottom"
			],
			"acceptReporters": true
		},
		"SIDE": {
			"items": ["left", "right"],
			"acceptReporters": true
		},
		"STATE": {
			"items": ["on", "off"],
			"acceptReporters": true
		},
		"KIND": {
			"items": [
				"input",
				"choice",
				"continue"
			],
			"acceptReporters": true
		},
		"PART": {
			"items": [
				"index",
				"label",
				"id"
			],
			"acceptReporters": true
		},
		"FIELD": {
			"items": [
				"text",
				"speakerId",
				"name",
				"id",
				"asset",
				"alt",
				"caption"
			],
			"acceptReporters": true
		},
		"events": {
			"items": "eventMenu",
			"acceptReporters": true
		}
	}
};
// src/model.ts
var valid = (text) => typeof text === "string" && text.trim() !== "";
var color = (value) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
function image(host, id) {
	if (!valid(id)) return;
	const url = host.resolveAsset?.(id);
	if (url && /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/]+=*$/i.test(url)) return url;
}
function cleanRun(run) {
	if (run?.type === "ruby" && valid(run.base) && valid(run.reading)) return {
		type: "ruby",
		base: run.base,
		reading: run.reading
	};
	if (run?.type !== "text" || typeof run.text !== "string" || run.bold !== void 0 && typeof run.bold !== "boolean" || run.color !== void 0 && !color(run.color)) return;
	return {
		type: "text",
		text: run.text,
		...run.bold && { bold: true },
		...run.color && { color: run.color }
	};
}
var Model = class {
	constructor(host) {
		this.host = host;
		this.speakers = /* @__PURE__ */ new Map();
		this.typing = /* @__PURE__ */ new Set();
		this.entries = [];
		this.ids = /* @__PURE__ */ new Map();
		this.next = 0;
	}
	allocateId() {
		let id;
		do
			id = "line-" + ++this.next;
		while (this.ids.has(id));
		return id;
	}
	speaker(s) {
		if (!valid(s?.id) || !valid(s.name) || !["left", "right"].includes(s.side)) return failure("INVALID_SPEAKER");
		if (s.color !== void 0 && !color(s.color)) return failure("INVALID_COLOR");
		if (s.portrait !== void 0 && !image(this.host, s.portrait)) return failure("UNKNOWN_ASSET");
		this.speakers.set(s.id, {
			id: s.id,
			name: s.name,
			side: s.side,
			...s.color && { color: s.color },
			...s.portrait && { portrait: s.portrait }
		});
		return success(void 0);
	}
	append(raw) {
		if (!valid(raw?.id) || typeof raw.text !== "string") return failure("INVALID_LINE");
		const speaker = this.speakers.get(raw.speakerId);
		if (!speaker) return failure("UNKNOWN_SPEAKER");
		const line = {
			id: raw.id,
			speakerId: raw.speakerId,
			text: raw.text
		};
		if (raw.runs !== void 0) {
			if (!Array.isArray(raw.runs)) return failure("INVALID_RUN");
			const runs = [];
			for (const rawRun of raw.runs) {
				const run = cleanRun(rawRun);
				if (!run) return failure("INVALID_RUN");
				runs.push(run);
			}
			line.runs = runs;
		}
		const f = raw.figure;
		if (f !== void 0) {
			if (!valid(f?.alt) || f.caption !== void 0 && typeof f.caption !== "string") return failure("INVALID_FIGURE");
			if (!image(this.host, f.asset)) return failure("UNKNOWN_ASSET");
			line.figure = {
				asset: f.asset,
				alt: f.alt,
				...f.caption && { caption: f.caption }
			};
		}
		const key = JSON.stringify(line);
		const old = this.ids.get(line.id);
		if (old !== void 0) return old === key ? success(void 0) : failure("ID_CONFLICT");
		this.ids.set(line.id, key);
		this.push({
			kind: "line",
			line,
			speaker: { ...speaker }
		});
		this.typing.delete(line.speakerId);
		return success(void 0);
	}
	push(entry) {
		this.entries.push(entry);
		if (this.entries.length > 500) {
			const first = this.entries.shift();
			if (first?.kind === "line") this.ids.delete(first.line.id);
		}
	}
	clear() {
		this.entries.length = 0;
		this.ids.clear();
		this.typing.clear();
	}
};
// src/renderer.ts
function domHost(display, japanese = false, layout = {}, assets) {
	const host = {
		resolveAsset: (id) => assets?.(id),
		mount: (actions) => typeof document === "undefined" ? void 0 : mount(actions)
	};
	return host;
	function mount(actions) {
		function node(tag, css, text = "") {
			const el = document.createElement(tag);
			el.style.cssText = css;
			el.textContent = text;
			return el;
		}
		const root = node("section", "position:absolute;display:flex;flex-direction:column;isolation:isolate;overflow:hidden;pointer-events:auto;color:#28253a;font:14px/1.45 system-ui,sans-serif;overflow-wrap:anywhere");
		root.tabIndex = -1;
		root.dataset.twChatUi = "";
		const header = node("header", "background:#3a3153;color:white;font-weight:700;padding:6px 14px;text-overflow:ellipsis;white-space:nowrap;overflow:hidden;flex:none");
		const log = node("div", "flex:1;overflow:auto;overscroll-behavior:contain;padding:10px 14px;min-height:0;user-select:text");
		log.setAttribute("role", "log");
		const typing = node("div", "font-size:12px;color:#66587a;background:white;text-align:center");
		const controls = node("div", "display:flex;flex:none;gap:8px;padding:6px 12px;background:#fff;overflow:auto");
		const form = node("form", "display:flex;gap:8px;padding:6px 12px;background:#fff;border-top:1px solid #eee7f2");
		const input = node("input", "flex:1;min-width:0;border:1px solid #d2cbe0;border-radius:8px;padding:6px 10px;font:inherit;color:inherit");
		const submit = japanese ? "送信" : "Send";
		input.setAttribute("aria-label", japanese ? "入力文" : "Message");
		input.autocomplete = "off";
		const button = (text) => node("button", "flex:1;cursor:pointer;border:0;border-radius:8px;padding:6px 12px;font:inherit;font-weight:600;background:#6945a7;color:white", text);
		const send = button(submit);
		send.style.flex = "none";
		form.append(input, send);
		root.append(header, log, typing, controls, form);
		display.addOverlay(root, "scale");
		let composing = false;
		let confirming = false;
		let zoom;
		let scene;
		let active = true;
		let armed = false;
		let generation = 0;
		let previousChoices = "";
		let previousEntries = [];
		let occupied;
		let previousFocus = null;
		const close = () => {
			zoom?.remove();
			zoom = void 0;
			if (previousFocus instanceof HTMLElement && root.contains(previousFocus)) previousFocus.focus();
		};
		function row(entry) {
			if (entry.kind === "divider") return node("div", "text-align:center;margin:8px;color:#655d73;font-size:12px", entry.text);
			const { line, speaker } = entry;
			const right = speaker.side === "right";
			const wrap = node("div", "display:flex;gap:8px;margin-bottom:10px;flex-direction:" + (right ? "row-reverse" : "row"));
			const portrait = speaker.portrait && image(host, speaker.portrait);
			const avatar = node("div", "width:30px;height:30px;flex:none;border-radius:50%;display:grid;place-items:center;font-weight:bold;color:white;background:#645296;overflow:hidden");
			avatar.style.backgroundColor = speaker.color ?? (right ? "#386f74" : "#645296");
			if (portrait) {
				const img = node("img", "width:100%;height:100%;object-fit:cover");
				img.alt = "";
				img.src = portrait;
				avatar.append(img);
			} else avatar.textContent = [...speaker.name][0] ?? "";
			const column = node("div", "max-width:78%;min-width:0");
			const name = node("div", "font-size:11px;font-weight:600;margin-bottom:3px;text-align:" + speaker.side, speaker.name);
			name.style.color = speaker.color ?? "#514760";
			const bubble = node("div", "white-space:pre-wrap;padding:8px 11px;box-shadow:0 1px 3px #28164a12");
			bubble.style.backgroundColor = right ? "#d3f1e9" : "#fff";
			bubble.style.borderRadius = right ? "13px 3px 13px 13px" : "3px 13px 13px 13px";
			if (!line.runs?.length) bubble.textContent = line.text;
			for (const run of line.runs ?? []) if (run.type === "ruby") {
				const ruby = node("ruby", "", run.base);
				ruby.append(node("rt", "", run.reading));
				bubble.append(ruby);
			} else {
				const span = node(run.bold ? "strong" : "span", "", run.text);
				if (run.color) span.style.color = run.color;
				bubble.append(span);
			}
			if (line.figure) {
				const src = image(host, line.figure.asset);
				if (src) {
					const thumb = node("button", "display:block;cursor:zoom-in;border:0;padding:0;background:transparent;max-width:100%");
					const img = node("img", "display:block;max-height:120px;max-width:100%;object-fit:contain;border-radius:5px");
					img.alt = line.figure.alt;
					img.src = src;
					thumb.append(img);
					thumb.onclick = () => {
						previousFocus = thumb;
						zoom = node("button", "position:absolute;inset:0;background:#201834eb;cursor:zoom-out;border:0");
						zoom.setAttribute("aria-label", japanese ? "図を閉じる" : "Close figure");
						const enlarged = img.cloneNode();
						enlarged.style.cssText = "max-height:100%;max-width:100%;object-fit:contain";
						zoom.append(enlarged);
						zoom.onclick = close;
						root.append(zoom);
						zoom.focus();
					};
					bubble.append(thumb);
				} else bubble.append(node("div", "", line.figure.alt));
				if (line.figure.caption) bubble.append(node("small", "display:block", line.figure.caption));
			}
			column.append(name, bubble);
			wrap.append(avatar, column);
			return wrap;
		}
		input.addEventListener("compositionstart", () => {
			composing = true;
		});
		input.addEventListener("compositionend", () => {
			composing = false;
		});
		input.addEventListener("keydown", (event) => {
			confirming = event.key === "Enter" && (composing || event.isComposing || event.keyCode === 229);
		});
		input.addEventListener("keyup", () => {
			confirming = false;
		});
		input.addEventListener("blur", () => {
			composing = confirming = false;
		});
		form.onsubmit = (event) => {
			event.preventDefault();
			const text = input.value;
			if (active && occupied && !zoom && !composing && !confirming && text.trim() && scene?.input !== void 0) {
				input.value = "";
				input.focus();
				actions.submit(text);
			}
		};
		const stop = (event) => event.stopPropagation();
		for (const type of [
			"pointerdown",
			"mousedown",
			"touchstart",
			"click",
			"wheel"
		]) root.addEventListener(type, stop);
		const handedOff = /* @__PURE__ */ new Set();
		root.onkeypress = (event) => {
			if (!handedOff.has(event.code || event.key)) event.stopPropagation();
		};
		root.onkeyup = (event) => {
			if (!handedOff.delete(event.code || event.key)) event.stopPropagation();
		};
		root.onkeydown = (event) => {
			if (!active || !occupied || event.defaultPrevented) return;
			const key = event.code || event.key;
			if (event.repeat && handedOff.has(key)) return;
			handedOff.delete(key);
			const control = form.contains(event.target) || event.target instanceof HTMLButtonElement;
			if (!control && !zoom && !composing && !event.isComposing && event.keyCode !== 229 && layout.claimKey?.(event) === false) {
				handedOff.add(key);
				return;
			}
			event.stopPropagation();
			if (event.isComposing || composing || event.keyCode === 229) return;
			if (event.repeat) {
				if (event.key === "Enter") event.preventDefault();
				return;
			}
			if (zoom) {
				if (event.key === "Escape") close();
				return;
			}
			if (control || !armed || !scene?.choices || event.altKey || event.ctrlKey || event.metaKey) return;
			const choice = scene.choices[Number(event.key) - 1];
			if (choice || !scene.choices.length && [" ", "Enter"].includes(event.key)) {
				event.preventDefault();
				actions.advance(choice?.id);
			}
		};
		const stage = layout.visible ? null : root.closest("[data-gui-stage]");
		const stageClip = (width, height) => {
			const clip = stage?.dataset.plusStageClip;
			if (clip === void 0) return {
				x: 0,
				y: 0,
				width,
				height
			};
			const [x = NaN, y = NaN, w = NaN, h = NaN] = clip.split(" ").map(Number);
			return {
				x: x * width,
				y: y * height,
				width: w * width,
				height: h * height
			};
		};
		const resize = () => {
			if (!active || !scene) return;
			const width = root.parentElement?.clientWidth || 480;
			const height = root.parentElement?.clientHeight || 360;
			const visible = layout.visible?.() ?? stageClip(width, height);
			const x = Math.max(0, visible.x);
			const y = Math.max(0, visible.y);
			const w = Math.min(width, visible.x + visible.width) - x;
			const h = Math.min(height, visible.y + visible.height) - y;
			if (![
				visible.x,
				visible.y,
				visible.width,
				visible.height
			].every(Number.isFinite) || w <= 0 || h <= 0) {
				root.style.display = "none";
				if (occupied === null) return;
				occupied = null;
				layout.occupied?.(null);
				return;
			}
			const rect = {
				x,
				y,
				width: w,
				height: scene.area === "full" ? h : h / 2
			};
			if (scene.area === "bottom") rect.y += rect.height;
			if (occupied && occupied.x === x && occupied.y === rect.y && occupied.width === w && occupied.height === rect.height) return;
			occupied = rect;
			Object.assign(root.style, {
				display: "flex",
				left: x + "px",
				top: rect.y + "px",
				width: w + "px",
				height: rect.height + "px"
			});
			layout.occupied?.({ ...rect });
		};
		const clipObserver = stage ? new MutationObserver(resize) : void 0;
		if (stage) clipObserver?.observe(stage, {
			attributes: true,
			attributeFilter: ["data-plus-stage-clip"]
		});
		const off = layout.onResize?.(resize);
		const observer = !layout.onResize && typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : void 0;
		if (root.parentElement) observer?.observe(root.parentElement);
		return {
			render(next) {
				scene = next;
				resize();
				root.style.backgroundColor = scene.background;
				header.textContent = scene.title;
				header.hidden = !scene.title;
				const entries = scene.entries;
				const pinned = log.scrollHeight - log.scrollTop - log.clientHeight < 16;
				const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
				if (previousEntries.length > entries.length || !previousEntries.every((e, i) => same(e, entries[i]))) {
					if (zoom) close();
					log.replaceChildren();
					previousEntries = [];
				}
				for (const entry of entries.slice(previousEntries.length)) log.append(row(entry));
				previousEntries = entries;
				typing.textContent = scene.typing.length ? scene.typing.join(", ") + (japanese ? " が入力中…" : " typing…") : "";
				const enabled = scene.input !== void 0;
				form.style.display = enabled ? "flex" : "none";
				if (!enabled) {
					input.value = "";
					composing = confirming = false;
				}
				input.placeholder = scene.input ?? "";
				const items = scene.choices;
				const key = JSON.stringify(items) ?? "";
				if (key !== previousChoices) {
					previousChoices = key;
					controls.replaceChildren();
					armed = false;
					const token = ++generation;
					if (items) {
						(items.length ? items : [{
							id: void 0,
							label: japanese ? "次へ" : "Continue"
						}]).forEach(({ id, label }, i) => {
							const el = button((id ? i + 1 + ". " : "") + label);
							el.onclick = () => {
								if (active && occupied && !zoom && armed && generation === token) actions.advance(id);
							};
							controls.append(el);
						});
						if (!zoom && !form.contains(document.activeElement)) root.focus({ preventScroll: true });
						requestAnimationFrame(() => {
							if (active && generation === token) armed = true;
						});
					}
				}
				controls.style.display = items ? "flex" : "none";
				if (pinned) log.scrollTop = log.scrollHeight;
			},
			dispose() {
				active = false;
				observer?.disconnect();
				clipObserver?.disconnect();
				off?.();
				display.removeOverlay(root);
				if (occupied) layout.occupied?.(null);
				occupied = null;
			}
		};
	}
}
// src/interaction.ts
var Interaction = class {
	get choices() {
		return this.pending?.items;
	}
	wait(items, signal, render) {
		if (signal.aborted) return Promise.resolve(failure("CANCELLED"));
		if (this.pending) return Promise.resolve(failure("BUSY"));
		if (!Array.isArray(items) || items.some((item) => !valid(item?.id) || !valid(item.label)) || new Set(items.map((item) => item.id)).size !== items.length) return Promise.resolve(failure("INVALID_CHOICE"));
		return new Promise((resolve) => {
			const abort = () => finish(failure("CANCELLED"));
			const finish = (result) => {
				if (this.pending?.finish !== finish) return;
				this.pending = void 0;
				signal.removeEventListener("abort", abort);
				resolve(result);
				render();
			};
			this.pending = {
				items: items.map(({ id, label }) => ({
					id,
					label
				})),
				finish
			};
			signal.addEventListener("abort", abort, { once: true });
			render();
		});
	}
	advance(id) {
		const wait = this.pending;
		if (!wait || (wait.items.length ? !wait.items.some((i) => i.id === id) : id !== void 0)) return false;
		wait.finish(success(id ?? ""));
		return true;
	}
	cancel() {
		this.pending?.finish(failure("CANCELLED"));
	}
};
// src/view.ts
var groups = /* @__PURE__ */ new WeakMap();
function createChatView(host, id) {
	if (!valid(id)) throw new TypeError("INVALID_VIEW");
	const group = groups.get(host) ?? { views: /* @__PURE__ */ new Map() };
	groups.set(host, group);
	const view = group.views.get(id) ?? new Conversation(host, id, group);
	group.views.set(id, view);
	return view;
}
var Conversation = class {
	constructor(host, id, group) {
		this.host = host;
		this.id = id;
		this.group = group;
		this.interaction = new Interaction();
		this.listeners = /* @__PURE__ */ new Set();
		this.bindings = /* @__PURE__ */ new Map();
		this.area = "full";
		this.title = "";
		this.background = "#f5f3f9";
		this.disposed = false;
		this.lastNotificationError = "";
		this.revision = 0;
		this.render = () => {
			if (!this.surface) return;
			this.surface.render({
				area: this.area,
				title: this.title,
				background: this.background,
				entries: this.history(),
				input: this.input,
				choices: structuredClone(this.interaction.choices),
				typing: Array.from(this.model.typing, (id) => this.model.speakers.get(id).name)
			});
		};
		this.model = new Model(host);
	}
	update(result) {
		if (result.ok) this.render();
		return result;
	}
	configure(options) {
		if (this.disposed) return failure("CANCELLED");
		if (options.background !== void 0 && !color(options.background)) return failure("INVALID_COLOR");
		if (options.title !== void 0 && typeof options.title !== "string") return failure("INVALID_TITLE");
		this.title = options.title ?? this.title;
		this.background = options.background ?? this.background;
		return this.update(success(void 0));
	}
	setSpeaker(speaker) {
		return this.disposed ? failure("CANCELLED") : this.update(this.model.speaker(speaker));
	}
	getSpeaker(id) {
		const speaker = this.model.speakers.get(id);
		return speaker && { ...speaker };
	}
	show(area) {
		if (this.disposed) return failure("CANCELLED");
		if (![
			"full",
			"top",
			"bottom"
		].includes(area)) return failure("INVALID_AREA");
		if (!this.surface) {
			const surface = this.host.mount?.({
				submit: (text) => {
					if (this.surface !== surface || this.input === void 0 || !valid(text)) return;
					this.notify("input", { text });
					for (const fn of [...this.listeners]) fn(text);
				},
				advance: (id) => {
					if (this.surface !== surface || !this.interaction.advance(id)) return;
					this.notify(id === void 0 ? "continue" : "choice", id === void 0 ? {} : { choiceId: id });
				}
			});
			if (!surface) return failure("UNAVAILABLE");
			this.group.active?.hide();
			this.group.active = this;
			this.surface = surface;
		}
		this.area = area;
		return this.update(success(void 0));
	}
	hide() {
		this.revision++;
		if (this.group.active === this) delete this.group.active;
		this.surface?.dispose();
		this.surface = void 0;
		this.interaction.cancel();
	}
	append(line) {
		return this.disposed ? failure("CANCELLED") : this.update(this.model.append(line));
	}
	say(line) {
		return this.append({
			...line,
			id: this.model.allocateId()
		});
	}
	divider(text) {
		if (this.disposed) return failure("CANCELLED");
		if (typeof text !== "string") return failure("INVALID_LINE");
		this.model.push({
			kind: "divider",
			text
		});
		return this.update(success(void 0));
	}
	typing(id, active) {
		if (this.disposed) return failure("CANCELLED");
		if (!this.model.speakers.has(id)) return failure("UNKNOWN_SPEAKER");
		if (active) this.model.typing.add(id);
		else this.model.typing.delete(id);
		return this.update(success(void 0));
	}
	async waitForContinue(signal) {
		if (!this.surface) return failure("HIDDEN");
		const result = await this.interaction.wait([], signal, this.render);
		return result.ok ? success(void 0) : result;
	}
	async choose(items, signal) {
		if (!this.surface) return failure("HIDDEN");
		if (!items?.length) return failure("INVALID_CHOICE");
		return this.interaction.wait(items, signal, this.render);
	}
	setInput(enabled, placeholder = "") {
		this.input = enabled ? placeholder : void 0;
		this.render();
	}
	onInput(fn) {
		if (!this.disposed) this.listeners.add(fn);
		return () => {
			this.listeners.delete(fn);
		};
	}
	bindViewEvent(kind, event, port = this.host.events?.()) {
		if (this.disposed || !port) return failure("UNAVAILABLE");
		if (![
			"input",
			"choice",
			"continue"
		].includes(kind)) return failure("INVALID_ACTION");
		const source = {};
		const result = port.bind(source, event);
		if (!result.ok) return result;
		this.bindings.get(kind)?.off();
		const off = () => {
			if (this.bindings.get(kind)?.source !== source) return;
			this.bindings.delete(kind);
			result.value();
		};
		this.bindings.set(kind, {
			source,
			port,
			off
		});
		return success(off);
	}
	notify(kind, extra) {
		this.lastNotificationError = "";
		const bound = this.bindings.get(kind);
		if (!bound) return;
		const { full, unavailable } = bound.port.tryEmit(bound.source, {
			viewId: this.id,
			...extra
		});
		this.lastNotificationError = full ? "FULL" : unavailable ? "UNAVAILABLE" : "";
		if (this.lastNotificationError) this.host.report?.(this.lastNotificationError);
	}
	history() {
		return structuredClone(this.model.entries);
	}
	clear() {
		this.revision++;
		this.model.clear();
		this.interaction.cancel();
		this.render();
	}
	reset() {
		this.hide();
		this.clear();
		this.model.speakers.clear();
		this.input = void 0;
		this.title = "";
		this.background = "#f5f3f9";
		this.lastNotificationError = "";
		for (const binding of this.bindings.values()) binding.off();
	}
	dispose() {
		if (this.disposed) return;
		this.disposed = true;
		this.reset();
		this.listeners.clear();
		this.group.views.delete(this.id);
	}
};
// src/extension.ts
var eventsKey = Symbol.for("@kubohiroya/turbowarp-events/events/v1");
var text = (value) => String(value ?? "");
var ChatUIExtension = class {
	constructor(scratch, api, host) {
		this.scratch = scratch;
		this.api = api;
		this.views = /* @__PURE__ */ new Map();
		this.inputs = /* @__PURE__ */ new WeakMap();
		this.selectedByThread = /* @__PURE__ */ new WeakMap();
		this.callbacks = [];
		this.errors = /* @__PURE__ */ new WeakMap();
		this.waiting = /* @__PURE__ */ new Map();
		this.versions = /* @__PURE__ */ new WeakMap();
		this.nextId = 0;
		this.stop = () => void 0;
		this.prune = () => {
			const threads = this.scratch.vm?.runtime.threads;
			if (!threads || !this.waiting.size) return;
			for (const [thread, controller] of this.waiting) if (!threads.includes(thread)) controller.abort();
		};
		this.reset = () => {
			for (const controller of this.waiting.values()) controller.abort();
			this.waiting.clear();
			this.callbacks.splice(0).forEach((off) => off());
			for (const view of this.views.values()) if (view !== this.api) view.dispose();
			else if (view.reset) view.reset();
			else {
				view.hide();
				view.clear();
				view.setInput(false);
			}
			this.views.clear();
			this.inputs = /* @__PURE__ */ new WeakMap();
			this.selectedByThread = /* @__PURE__ */ new WeakMap();
			this.errors = /* @__PURE__ */ new WeakMap();
		};
		this.dispose = () => {
			this.reset();
			this.stop();
		};
		this.menus = eventMenus([{
			opcode: this.opcode("menu_events"),
			field: "events"
		}]);
		const vm = scratch.vm?.runtime;
		const display = scratch.renderer ?? vm?.renderer;
		const resolveAsset = (id) => {
			for (const target of vm?.targets ?? []) {
				const costume = target.getCostumes?.().find((c) => c.assetId === id);
				if (costume?.asset?.encodeDataURI) return costume.asset.encodeDataURI();
			}
		};
		this.host = host ?? (display?.addOverlay ? domHost(display, this.japanese, {}, resolveAsset) : {});
		this.stop = listen(vm, {
			...projectBoundaries(this.reset),
			AFTER_EXECUTE: this.prune
		});
	}
	get japanese() {
		return isJapanese(this.scratch);
	}
	opcode(local) {
		return projectOpcode(this.scratch, extensionConfig.id, local);
	}
	/** What a script gives as an ID. Menu syntax such as "id:name" is also a valid external ID, so it stays as it is. */
	id(raw, { target }) {
		const object = typeof raw === "object" && raw !== null;
		if (object || typeof raw === "string" && raw.startsWith("{")) {
			const runtime = this.scratch.vm?.runtime;
			const found = resolveSymbol(runtime, raw, {
				callerTargetId: target?.id ?? "",
				use: "general"
			});
			if (found.ok) return symbolsOf(runtime)?.valueOf(found.value.id) ?? "";
			if (![
				"UNAVAILABLE",
				"INVALID_SYMBOL",
				"NOT_FOUND"
			].includes(found.code)) return "";
			if (object) {
				const key = Reflect.get(raw, "$symbol");
				return valid(key) ? "@symbol:" + key : "";
			}
		}
		const value = text(raw);
		return value.startsWith("@") ? "@" + value : value;
	}
	eventMenu() {
		this.menus(this.scratch.vm?.runtime);
		return eventMenu(this.scratch);
	}
	getInfo() {
		this.menus(this.scratch.vm?.runtime);
		const labels = {
			full: "全体",
			top: "上半分",
			bottom: "下半分",
			left: "左",
			right: "右",
			on: "表示",
			off: "非表示",
			input: "入力",
			choice: "選択",
			continue: "次へ",
			index: "番号",
			label: "項目",
			id: "ID",
			text: "本文",
			speakerId: "話者ID",
			name: "話者名",
			asset: "素材",
			alt: "代替文",
			caption: "説明"
		};
		return {
			...describeExtension(this.scratch, extensionConfig, block_definitions_default, "会話画面"),
			menus: Object.fromEntries(Object.entries(block_definitions_default.menus).map(([name, menu]) => [name, {
				...menu,
				items: this.japanese && Array.isArray(menu.items) ? menu.items.map((value) => ({
					value,
					text: labels[value] ?? value
				})) : menu.items
			}]))
		};
	}
	hasProvider() {
		return !!this.api || !!this.host.mount;
	}
	result(thread, result) {
		if (result.ok) this.errors.delete(thread);
		else this.errors.set(thread, result.code);
	}
	lastError(_, u) {
		return this.errors.get(u.thread) ?? "";
	}
	view(a, u) {
		const view = this.views.get(this.id(a.VIEW, u));
		this.result(u.thread, view ? success(view) : failure("UNKNOWN_VIEW"));
		return view;
	}
	apply(a, u, fn) {
		const view = this.view(a, u);
		if (view) this.result(u.thread, fn(view) ?? success(void 0));
	}
	input(view, text) {
		const runtime = this.scratch.vm?.runtime;
		if (!runtime) return;
		const opcode = this.opcode("whenInput");
		const attach = (thread) => {
			this.inputs.set(thread, {
				view,
				text
			});
			const error = this.views.get(view)?.lastNotificationError;
			if (error) this.errors.set(thread, error);
		};
		startHats(runtime, opcode, void 0, attach);
	}
	createView(a, u) {
		const { thread } = u;
		const key = this.id(a.VIEW, u);
		if (!valid(key)) return this.result(thread, failure("INVALID_VIEW"));
		if (!this.views.has(key)) {
			if (this.api && this.views.size) return this.result(thread, failure("UNAVAILABLE"));
			const view = this.api ?? createChatView(this.host, key);
			this.views.set(key, view);
			this.callbacks.push(view.onInput((value) => this.input(key, value)));
		}
		this.result(thread, success(void 0));
	}
	showView(a, u) {
		this.apply(a, u, (v) => v.show(a.AREA));
	}
	hideView(a, u) {
		this.apply(a, u, (v) => this.invalidate(v, false));
	}
	clear(a, u) {
		this.apply(a, u, (v) => this.invalidate(v, true));
	}
	revision(view) {
		return view.revision ?? this.versions.get(view) ?? 0;
	}
	invalidate(view, clear) {
		this.versions.set(view, this.revision(view) + 1);
		if (clear) view.clear();
		else view.hide();
	}
	setTitle(a, u) {
		this.apply(a, u, (v) => v.configure({ title: text(a.TEXT) }));
	}
	setBackground(a, u) {
		this.apply(a, u, (v) => v.configure({ background: text(a.COLOR) }));
	}
	setSpeaker(a, u) {
		this.apply(a, u, (v) => v.setSpeaker({
			id: this.id(a.SPEAKER, u),
			name: text(a.NAME),
			side: a.SIDE
		}));
	}
	style(a, u, values) {
		this.apply(a, u, (v) => {
			const speaker = v.getSpeaker?.(this.id(a.SPEAKER, u));
			return speaker ? v.setSpeaker({
				...speaker,
				...values
			}) : failure("UNKNOWN_SPEAKER");
		});
	}
	setPortrait(a, u) {
		this.style(a, u, { portrait: text(a.ASSET) });
	}
	setColor(a, u) {
		this.style(a, u, { color: text(a.COLOR) });
	}
	post(v, a, u, figure = false) {
		const line = {
			speakerId: this.id(a.SPEAKER, u),
			text: text(a.TEXT),
			...figure && { figure: {
				asset: text(a.ASSET),
				alt: text(a.ALT)
			} }
		};
		return v.say?.(line) ?? v.append({
			...line,
			id: "auto-" + ++this.nextId
		});
	}
	say(a, u) {
		this.apply(a, u, (v) => this.post(v, a, u));
	}
	postFigure(a, u) {
		this.apply(a, u, (v) => this.post(v, a, u, true));
	}
	appendById(a, u) {
		this.apply(a, u, (v) => v.append({
			id: this.id(a.ID, u),
			speakerId: this.id(a.SPEAKER, u),
			text: text(a.TEXT)
		}));
	}
	divider(a, u) {
		this.apply(a, u, (v) => v.divider(text(a.TEXT)));
	}
	typing(a, u) {
		this.apply(a, u, (v) => v.typing(this.id(a.SPEAKER, u), a.STATE === "on"));
	}
	setInput(a, u) {
		this.apply(a, u, (v) => v.setInput(a.STATE === "on", text(a.TEXT)));
	}
	inputText(_, u) {
		return this.inputs.get(u.thread)?.text ?? "";
	}
	inputView(_, u) {
		return this.inputs.get(u.thread)?.view ?? "";
	}
	history(a, u) {
		const view = this.view(a, u);
		return view ? JSON.stringify({
			version: 1,
			entries: view.history()
		}) : "";
	}
	lines(a, u) {
		return this.view(a, u)?.history().flatMap((entry) => entry.kind === "line" ? [entry] : []);
	}
	count(a, u) {
		return this.lines(a, u)?.length ?? "";
	}
	lineField(a, u) {
		const lines = this.lines(a, u);
		if (!lines) return "";
		const entry = lines[Number(a.INDEX) - 1];
		if (!entry) {
			this.errors.set(u.thread, "OUT_OF_RANGE");
			return "";
		}
		const { line, speaker } = entry;
		const fields = new Map(Object.entries({
			text: line.text,
			speakerId: speaker.id,
			name: speaker.name,
			id: line.id,
			asset: line.figure?.asset,
			alt: line.figure?.alt,
			caption: line.figure?.caption
		}));
		if (!fields.has(text(a.FIELD))) this.errors.set(u.thread, "INVALID_FIELD");
		return fields.get(text(a.FIELD)) ?? "";
	}
	bindViewEvent(a, u) {
		this.apply(a, u, (v) => {
			const runtime = this.scratch.vm?.runtime;
			const port = runtime && Reflect.get(runtime, eventsKey)?.forTarget?.(u.target);
			const kind = a.KIND;
			const result = port && !this.api ? v.bindViewEvent(kind, a.EVENT, port) : v.bindViewEvent(kind, a.EVENT);
			if (result.ok && this.api) this.callbacks.push(result.value);
			return result;
		});
	}
	sayAndWait(a, u) {
		return this.wait(a, u, false);
	}
	choose(a, u) {
		return this.wait(a, u, true);
	}
	async wait(a, u, choose) {
		const { thread } = u;
		const view = this.view(a, u);
		this.selectedByThread.delete(thread);
		if (!view) return;
		if (this.waiting.has(thread)) return this.result(thread, failure("BUSY"));
		const items = [a.FIRST, a.SECOND].map((value, i) => ({
			id: String(i + 1),
			label: text(value)
		}));
		const version = this.revision(view);
		const controller = new AbortController();
		this.waiting.set(thread, controller);
		try {
			if (!choose) {
				const line = this.post(view, a, u);
				if (!line.ok) return this.result(thread, line);
			}
			const result = choose ? await view.choose(items, controller.signal) : await view.waitForContinue(controller.signal);
			if (this.waiting.get(thread) !== controller) return;
			if (this.revision(view) !== version) return this.result(thread, failure("CANCELLED"));
			this.result(thread, result);
			if (result.ok && choose) {
				const index = items.findIndex((item) => item.id === result.value);
				const item = items[index];
				if (item) this.selectedByThread.set(thread, {
					...item,
					index: index + 1,
					view,
					version
				});
			}
			const error = view.lastNotificationError;
			if (result.ok && error) this.errors.set(thread, error);
		} finally {
			if (this.waiting.get(thread) === controller) this.waiting.delete(thread);
		}
	}
	selected(a, u) {
		const choice = this.selectedByThread.get(u.thread);
		if (!choice || this.revision(choice.view) !== choice.version) return "";
		return a.PART === "index" ? choice.index : a.PART === "id" ? choice.id : choice.label;
	}
};
moduleMetadata(extensionConfig);
/** The host owns the provider and registers the extension explicitly. */
function createExtension(scratch, api, host) {
	return new ChatUIExtension(scratch, api, host);
}
// src/index.ts
requireUnsandboxed(Scratch, extensionConfig);
Scratch.extensions.register(createExtension(Scratch));

})(Scratch);
