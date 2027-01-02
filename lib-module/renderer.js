import { image } from './model.js';
export function domHost(display, japanese = false, layout = {}, assets) {
    const host = {
        resolveAsset: id => assets?.(id),
        mount: actions => typeof document === 'undefined' ? undefined : mount(actions)
    };
    return host;
    function mount(actions) {
        function node(tag, css, text = '') {
            const el = document.createElement(tag);
            el.style.cssText = css;
            el.textContent = text;
            return el;
        }
        const root = node('section', 'position:absolute;display:flex;flex-direction:column;isolation:isolate;overflow:hidden;pointer-events:auto;color:#28253a;font:14px/1.45 system-ui,sans-serif;overflow-wrap:anywhere');
        root.tabIndex = -1;
        root.dataset.twChatUi = '';
        const header = node('header', 'background:#3a3153;color:white;font-weight:700;padding:6px 14px;text-overflow:ellipsis;white-space:nowrap;overflow:hidden;flex:none');
        const log = node('div', 'flex:1;overflow:auto;overscroll-behavior:contain;padding:10px 14px;min-height:0;user-select:text');
        log.setAttribute('role', 'log');
        const typing = node('div', 'font-size:12px;color:#66587a;background:white;text-align:center');
        const controls = node('div', 'display:flex;flex:none;gap:8px;padding:6px 12px;background:#fff;overflow:auto');
        const form = node('form', 'display:flex;gap:8px;padding:6px 12px;background:#fff;border-top:1px solid #eee7f2');
        const input = node('input', 'flex:1;min-width:0;border:1px solid #d2cbe0;border-radius:8px;padding:6px 10px;font:inherit;color:inherit');
        const submit = japanese ? '送信' : 'Send';
        input.setAttribute('aria-label', japanese ? '入力文' : 'Message');
        input.autocomplete = 'off';
        const button = (text) => node('button', 'flex:1;cursor:pointer;border:0;border-radius:8px;padding:6px 12px;font:inherit;font-weight:600;background:#6945a7;color:white', text);
        const send = button(submit);
        send.style.flex = 'none';
        form.append(input, send);
        root.append(header, log, typing, controls, form);
        display.addOverlay(root, 'scale');
        let composing = false;
        let confirming = false;
        let zoom;
        let scene;
        let active = true;
        let armed = false;
        let generation = 0;
        let previousChoices = '';
        let previousEntries = [];
        let occupied;
        let previousFocus = null;
        const close = () => {
            zoom?.remove();
            zoom = undefined;
            if (previousFocus instanceof HTMLElement && root.contains(previousFocus))
                previousFocus.focus();
        };
        function row(entry) {
            if (entry.kind === 'divider')
                return node('div', 'text-align:center;margin:8px;color:#655d73;font-size:12px', entry.text);
            const { line, speaker } = entry;
            const right = speaker.side === 'right';
            const wrap = node('div', 'display:flex;gap:8px;margin-bottom:10px;flex-direction:' + (right ? 'row-reverse' : 'row'));
            const portrait = speaker.portrait && image(host, speaker.portrait);
            const avatar = node('div', 'width:30px;height:30px;flex:none;border-radius:50%;display:grid;place-items:center;font-weight:bold;color:white;background:#645296;overflow:hidden');
            avatar.style.backgroundColor = speaker.color ?? (right ? '#386f74' : '#645296');
            if (portrait) {
                const img = node('img', 'width:100%;height:100%;object-fit:cover');
                img.alt = '';
                img.src = portrait;
                avatar.append(img);
            }
            else
                avatar.textContent = [...speaker.name][0] ?? '';
            const column = node('div', 'max-width:78%;min-width:0');
            const name = node('div', 'font-size:11px;font-weight:600;margin-bottom:3px;text-align:' + speaker.side, speaker.name);
            name.style.color = speaker.color ?? '#514760';
            const bubble = node('div', 'white-space:pre-wrap;padding:8px 11px;box-shadow:0 1px 3px #28164a12');
            bubble.style.backgroundColor = right ? '#d3f1e9' : '#fff';
            bubble.style.borderRadius = right ? '13px 3px 13px 13px' : '3px 13px 13px 13px';
            if (!line.runs?.length)
                bubble.textContent = line.text;
            for (const run of line.runs ?? []) {
                if (run.type === 'ruby') {
                    const ruby = node('ruby', '', run.base);
                    ruby.append(node('rt', '', run.reading));
                    bubble.append(ruby);
                }
                else {
                    const span = node(run.bold ? 'strong' : 'span', '', run.text);
                    if (run.color)
                        span.style.color = run.color;
                    bubble.append(span);
                }
            }
            if (line.figure) {
                const src = image(host, line.figure.asset);
                if (src) {
                    const thumb = node('button', 'display:block;cursor:zoom-in;border:0;padding:0;background:transparent;max-width:100%');
                    const img = node('img', 'display:block;max-height:120px;max-width:100%;object-fit:contain;border-radius:5px');
                    img.alt = line.figure.alt;
                    img.src = src;
                    thumb.append(img);
                    thumb.onclick = () => {
                        previousFocus = thumb;
                        zoom = node('button', 'position:absolute;inset:0;background:#201834eb;cursor:zoom-out;border:0');
                        zoom.setAttribute('aria-label', japanese ? '図を閉じる' : 'Close figure');
                        const enlarged = img.cloneNode();
                        enlarged.style.cssText = 'max-height:100%;max-width:100%;object-fit:contain';
                        zoom.append(enlarged);
                        zoom.onclick = close;
                        root.append(zoom);
                        zoom.focus();
                    };
                    bubble.append(thumb);
                }
                else
                    bubble.append(node('div', '', line.figure.alt));
                if (line.figure.caption)
                    bubble.append(node('small', 'display:block', line.figure.caption));
            }
            column.append(name, bubble);
            wrap.append(avatar, column);
            return wrap;
        }
        input.addEventListener('compositionstart', () => { composing = true; });
        input.addEventListener('compositionend', () => { composing = false; });
        // Keep the IME's native Enter action. The browser may try to submit after compositionend.
        input.addEventListener('keydown', event => {
            confirming = event.key === 'Enter' && (composing || event.isComposing || event.keyCode === 229);
        });
        input.addEventListener('keyup', () => { confirming = false; });
        input.addEventListener('blur', () => { composing = confirming = false; });
        form.onsubmit = event => {
            event.preventDefault();
            const text = input.value;
            if (active && occupied && !zoom && !composing && !confirming && text.trim() && scene?.input !== undefined) {
                input.value = '';
                input.focus();
                actions.submit(text);
            }
        };
        const stop = (event) => event.stopPropagation();
        for (const type of ['pointerdown', 'mousedown', 'touchstart', 'click', 'wheel'])
            root.addEventListener(type, stop);
        // A key handed to the host must also deliver its release there.
        const handedOff = new Set();
        root.onkeypress = event => {
            if (!handedOff.has(event.code || event.key))
                event.stopPropagation();
        };
        root.onkeyup = event => {
            if (!handedOff.delete(event.code || event.key))
                event.stopPropagation();
        };
        root.onkeydown = event => {
            if (!active || !occupied || event.defaultPrevented)
                return;
            const key = event.code || event.key;
            if (event.repeat && handedOff.has(key))
                return;
            handedOff.delete(key);
            const control = form.contains(event.target) || event.target instanceof HTMLButtonElement;
            if (!control && !zoom && !composing && !event.isComposing && event.keyCode !== 229 &&
                layout.claimKey?.(event) === false) {
                handedOff.add(key);
                return;
            }
            event.stopPropagation();
            if (event.isComposing || composing || event.keyCode === 229)
                return;
            if (event.repeat) {
                if (event.key === 'Enter')
                    event.preventDefault();
                return;
            }
            if (zoom) {
                if (event.key === 'Escape')
                    close();
                return;
            }
            if (control || !armed || !scene?.choices || event.altKey || event.ctrlKey || event.metaKey)
                return;
            const choice = scene.choices[Number(event.key) - 1];
            if (choice || (!scene.choices.length && [' ', 'Enter'].includes(event.key))) {
                event.preventDefault();
                actions.advance(choice?.id);
            }
        };
        // The stage frame crops a centred drawing. Its clip is independent of the overlay scale.
        const stage = layout.visible ? null : root.closest('[data-gui-stage]');
        const stageClip = (width, height) => {
            const clip = stage?.dataset.plusStageClip;
            if (clip === undefined)
                return { x: 0, y: 0, width, height };
            const [x = NaN, y = NaN, w = NaN, h = NaN] = clip.split(' ').map(Number);
            return { x: x * width, y: y * height, width: w * width, height: h * height };
        };
        const resize = () => {
            if (!active || !scene)
                return;
            const width = root.parentElement?.clientWidth || 480;
            const height = root.parentElement?.clientHeight || 360;
            const visible = layout.visible?.() ?? stageClip(width, height);
            const x = Math.max(0, visible.x);
            const y = Math.max(0, visible.y);
            const w = Math.min(width, visible.x + visible.width) - x;
            const h = Math.min(height, visible.y + visible.height) - y;
            if (![visible.x, visible.y, visible.width, visible.height].every(Number.isFinite) || w <= 0 || h <= 0) {
                root.style.display = 'none';
                if (occupied === null)
                    return;
                occupied = null;
                layout.occupied?.(null);
                return;
            }
            const rect = { x, y, width: w, height: scene.area === 'full' ? h : h / 2 };
            if (scene.area === 'bottom')
                rect.y += rect.height;
            if (occupied && occupied.x === x && occupied.y === rect.y &&
                occupied.width === w && occupied.height === rect.height)
                return;
            occupied = rect;
            Object.assign(root.style, { display: 'flex', left: x + 'px', top: rect.y + 'px', width: w + 'px', height: rect.height + 'px' });
            layout.occupied?.({ ...rect });
        };
        const clipObserver = stage ? new MutationObserver(resize) : undefined;
        if (stage)
            clipObserver?.observe(stage, { attributes: true, attributeFilter: ['data-plus-stage-clip'] });
        const off = layout.onResize?.(resize);
        const observer = !layout.onResize && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : undefined;
        if (root.parentElement)
            observer?.observe(root.parentElement);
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
                    if (zoom)
                        close();
                    log.replaceChildren();
                    previousEntries = [];
                }
                for (const entry of entries.slice(previousEntries.length))
                    log.append(row(entry));
                previousEntries = entries;
                typing.textContent = scene.typing.length ? scene.typing.join(', ') + (japanese ? ' が入力中…' : ' typing…') : '';
                const enabled = scene.input !== undefined;
                form.style.display = enabled ? 'flex' : 'none';
                if (!enabled) {
                    input.value = '';
                    composing = confirming = false;
                }
                input.placeholder = scene.input ?? '';
                const items = scene.choices;
                const key = JSON.stringify(items) ?? '';
                if (key !== previousChoices) {
                    previousChoices = key;
                    controls.replaceChildren();
                    armed = false;
                    const token = ++generation;
                    if (items) {
                        const choices = items.length ? items : [{ id: undefined, label: japanese ? '次へ' : 'Continue' }];
                        choices.forEach(({ id, label }, i) => {
                            const el = button((id ? (i + 1) + '. ' : '') + label);
                            el.onclick = () => { if (active && occupied && !zoom && armed && generation === token)
                                actions.advance(id); };
                            controls.append(el);
                        });
                        if (!zoom && !form.contains(document.activeElement))
                            root.focus({ preventScroll: true });
                        requestAnimationFrame(() => { if (active && generation === token)
                            armed = true; });
                    }
                }
                controls.style.display = items ? 'flex' : 'none';
                if (pinned)
                    log.scrollTop = log.scrollHeight;
            },
            dispose() {
                active = false;
                observer?.disconnect();
                clipObserver?.disconnect();
                off?.();
                display.removeOverlay(root);
                if (occupied)
                    layout.occupied?.(null);
                occupied = null;
            }
        };
    }
}
