// Run after building with PLAYWRIGHT_PATH pointing to the host's playwright package.
/* global process, window, document, HTMLInputElement, KeyboardEvent, CompositionEvent */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath, URL} from 'node:url';
const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const browser = await chromium.launch({headless: true});
try {
  const page = await browser.newPage({viewport: {width:480,height:360}});
  const requests = [], errors = [];
  page.on('request', req => requests.push(req.url()));
  page.on('pageerror', err => errors.push(err.message));
  await page.setContent('<!doctype html><body style="margin:0;width:480px;height:360px;position:relative"></body>');
  await page.evaluate(() => {
    window.hats = [];
    window.Scratch = {
      extensions:{unsandboxed:true, register: ext => { window.ui = ext; }},
      BlockType:{}, ArgumentType:{}, translate:Object.assign(s=>s,{language:'ja'}),
      renderer:{addOverlay:el=>document.body.append(el),removeOverlay:el=>el.remove()},
      vm:{runtime:{targets:[{getCostumes:()=>[{
        assetId:'pic',asset:{encodeDataURI:()=> 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='}
      }]}],startHats:()=>{const t={};window.hats.push(t);return [t];}}}
    };
  });
  await page.addScriptTag({path:fileURLToPath(new URL('../dist/turbowarp-chat-ui.js', import.meta.url))});
  await page.evaluate(() => {
    const ext = window.ui;
    const u = window.util = {thread:{},target:{id:'cat'}};
    const base = window.base = {VIEW:'class',SPEAKER:'t'};
    ext.createView(base,u);
    ext.setTitle({...base,TEXT:'理科の時間'},u);
    ext.setSpeaker({...base,NAME:'先生',SIDE:'left'},u);
    ext.say({...base,TEXT:'水は何度で凍るかな？'},u);
    ext.setSpeaker({...base,SPEAKER:'p',NAME:'ひなた',SIDE:'right'},u);
    ext.say({...base,SPEAKER:'p',TEXT:'氷ができる温度ですね。'},u);
    ext.showView({...base,AREA:'full'},u);
    ext.setInput({...base,STATE:'on',TEXT:'答えを入力'},u);
    window.pending = ext.choose({...base,FIRST:'0 ℃',SECOND:'100 ℃'},u);
  });
  await page.waitForFunction(() => document.activeElement.tagName === 'SECTION');
  await page.evaluate(() => new Promise(resolve => window.requestAnimationFrame(()=>resolve())));
  if (process.env.PREVIEW) await page.screenshot({path:process.env.PREVIEW});
  await page.keyboard.press('1');
  assert.equal(await page.evaluate(async () => {
    await window.pending;
    return window.ui.selected({PART:'index'},window.util);
  }),1);
  await page.locator('input').fill('こおり');
  await page.evaluate(() => {
    const el = document.activeElement;
    if (!(el instanceof HTMLInputElement)) throw Error('input missing');
    el.dispatchEvent(new CompositionEvent('compositionstart'));
    if (!el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true,cancelable:true}))) {
      throw Error('IME commit must not be cancelled');
    }
    el.form.requestSubmit();
    el.dispatchEvent(new CompositionEvent('compositionend'));
    el.form.requestSubmit();
    el.dispatchEvent(new KeyboardEvent('keyup',{key:'Enter',bubbles:true}));
  });
  assert.equal(await page.evaluate(()=>window.hats.length),0);
  await page.keyboard.press('Enter');
  assert.deepEqual(await page.evaluate(()=>window.hats.map(thread=>window.ui.inputText({},{thread}))),['こおり']);
  await page.evaluate(() => {
    window.ui.showView({...window.base,AREA:'bottom'},window.util);
    window.ui.say({...window.base,TEXT:'<img src="https://invalid.example" />'},window.util);
  });
  assert.deepEqual(await page.locator('section').boundingBox(),{x:0,y:180,width:480,height:180});
  assert.equal(await page.locator('img').count(),0);
  // The standalone host has no explicit layout provider.
  await page.evaluate(() => { document.body.style.height = '300px'; });
  await page.waitForFunction(() => document.querySelector('section').offsetTop === 150);
  assert.deepEqual(await page.locator('section').boundingBox(),{x:0,y:150,width:480,height:150});
  await page.evaluate(() => { document.body.style.height = '360px'; });
  await page.evaluate(() => {
    const u = window.util;
    window.ui.showView({...window.base,AREA:'full'},u);
    window.ui.clear(window.base,u);
    window.ui.postFigure({...window.base,ASSET:'pic',ALT:'Ice'},u);
    window.waiting = true;
    window.continued = window.ui.sayAndWait({...window.base,TEXT:'Continue?'},u).then(()=>{window.waiting=false;});
  });
  await page.getByAltText('Ice').click();
  await page.getByRole('button',{name:'図を閉じる'}).click();
  assert.equal(await page.evaluate(()=>window.waiting),true);
  await page.getByRole('button',{name:'次へ'}).click();
  await page.evaluate(()=>window.continued);
  assert.equal(await page.evaluate(()=>window.waiting),false);
  await page.evaluate(() => window.ui.dispose());
  assert.equal(await page.locator('section').count(),0);
  assert.deepEqual(requests,[]);
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
