import {visibleClick} from './visible-click.mjs';
// Intercept only the sandbox-creation boundary; never create a remote sandbox.
export async function forkScenario(page, baseURL) {
  const checks=[];
  const check=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
  const button='button[title="編集したコードをCodeSandboxで開く"]';
  await page.waitForFunction(()=>{const button=document.querySelector('button[title="編集したコードをCodeSandboxで開く"]');return button&&!button.disabled;});
  await page.evaluate(()=>{
    const key=Symbol.for('koyuki.fork.test');
    const originalFetch=window.fetch,originalOpen=window.open;
    const state={mode:'success',requests:[],windows:[],resolve:null};
    window[key]=state;
    state.restore=()=>{window.fetch=originalFetch;window.open=originalOpen;delete window[key];};
    window.open=()=>{
      if(state.mode==='blocked')return null;
      const popup={closed:false,opener:window,url:null,close(){this.closed=true;},location:{replace(url){popup.url=url;}}};
      state.windows.push(popup);return popup;
    };
    window.fetch=(input,init)=>{
      if(String(input)!=='https://codesandbox.io/api/v1/sandboxes/define?json=1')return originalFetch(input,init);
      state.requests.push(JSON.parse(init.body));
      if(state.mode==='invalid')return Promise.resolve(new Response(JSON.stringify({error:'Injected malformed response'})));
      if(state.mode==='reject')return Promise.reject(new TypeError('Injected sandbox export rejection'));
      if(state.mode==='pending')return new Promise(resolve=>{state.resolve=()=>resolve(new Response(JSON.stringify({sandbox_id:'test-pending'})));});
      return Promise.resolve(new Response(JSON.stringify({sandbox_id:'test-only'})));
    };
  });
  try {
    // The export must include the current edit; do not read a cached initial setup.
    await page.focus('.cm-content');await page.press('.cm-content','ControlOrMeta+End');await page.press('.cm-content','Enter');
    await page.keyboard.insertText('// fork-current-edit');
    await visibleClick(page, button);
    await page.waitForFunction(()=>window[Symbol.for('koyuki.fork.test')].windows.at(-1)?.url);
    check(await page.evaluate(()=>{const s=window[Symbol.for('koyuki.fork.test')],p=s.windows.at(-1);return s.requests.length===1&&p.url==='https://codesandbox.io/s/test-only'&&p.opener===null&&Object.values(s.requests[0].files).some(file=>file.content.includes('// fork-current-edit'));}),'Fork exports current edits once and opens the returned editor without an opener');
    check(await page.evaluate(() => {
      const files=window[Symbol.for('koyuki.fork.test')].requests[0].files;
      const find=name=>Object.entries(files).find(([path])=>path.replace(/^\//,'')==='node_modules/koyuki/'+name)?.[1].content;
      const manifest=JSON.parse(find('package.json'));
      return manifest.types==='index.d.ts' && find('index.d.ts')==="export { workflow } from './workflow.js';\nexport { ok, err } from './result.js';\n" &&
        find('workflow.d.ts').includes('export declare class Workflow<') && find('result.d.ts').includes('type Result');
    }), 'Fork includes the typed preview entry and real SDK declarations');
    await page.evaluate(()=>{window[Symbol.for('koyuki.fork.test')].mode='reject';});
    await visibleClick(page, button);await page.waitForSelector('.fork-status:not(:empty)');
    check(await page.evaluate(()=>window[Symbol.for('koyuki.fork.test')].windows.at(-1).closed&&!document.querySelector('button[title="編集したコードをCodeSandboxで開く"]').disabled),'failed Fork closes its blank window and permits retry');
    await page.evaluate(()=>{window[Symbol.for('koyuki.fork.test')].mode='invalid';});
    await visibleClick(page, button);
    await page.waitForFunction(()=>window[Symbol.for('koyuki.fork.test')].windows.at(-1).closed);
    check(await page.evaluate(()=>!window[Symbol.for('koyuki.fork.test')].windows.at(-1).url&&!!document.querySelector('.fork-status').textContent),'malformed sandbox response is reported without opening an invalid editor');
    await page.evaluate(()=>{window[Symbol.for('koyuki.fork.test')].mode='blocked';});
    const requests=await page.evaluate(()=>window[Symbol.for('koyuki.fork.test')].requests.length);
    await visibleClick(page, button);
    check(await page.evaluate(count=>window[Symbol.for('koyuki.fork.test')].requests.length===count,requests),'popup rejection does not create a sandbox');
    await page.evaluate(()=>{window[Symbol.for('koyuki.fork.test')].mode='success';});
    await visibleClick(page, button);await page.waitForFunction(()=>!document.querySelector('.fork-status').textContent);
    check(true,'Fork retry clears its failure message');
    await page.evaluate(()=>{window[Symbol.for('koyuki.fork.test')].mode='pending';});
    await visibleClick(page, button);
    await page.waitForFunction(()=>document.querySelector('button[title="編集したコードをCodeSandboxで開く"]').disabled);
    check(await page.evaluate(()=>document.querySelector('button[title="編集したコードをCodeSandboxで開く"]').textContent==='Opening…'),'pending Fork disables repeated exports');
    await visibleClick(page, '.page-navigation .next');
    await page.waitForFunction(()=>location.pathname==='/learn/domain');
    await page.evaluate(()=>{window[Symbol.for('koyuki.fork.test')].resolve();});
    await page.waitForFunction(()=>window[Symbol.for('koyuki.fork.test')].windows.at(-1).closed);
    check(await page.evaluate(()=>{const p=window[Symbol.for('koyuki.fork.test')].windows.at(-1);return !p.url&&!document.querySelector('.fork-status');}),'unmount closes pending Fork window and suppresses late navigation');

  } finally {
    await page.evaluate(()=>window[Symbol.for('koyuki.fork.test')]?.restore());
  }
  await page.goto(baseURL+"/learn");
  await page.waitForSelector("main h1");
  return checks;
}

/** The caller blocks the preview origin; source export must not depend on its handshake. */
export async function previewStartupScenario(page, baseURL) {
  await page.goto(baseURL + '/learn');
  await page.waitForSelector('.cm-content');
  await page.waitForFunction(() => !document.querySelector('button[title="編集したコードをCodeSandboxで開く"]').disabled);
  const reloadDisabled = await page.evaluate(() => [...document.querySelectorAll('.playground-actions button')].find(button => button.textContent === 'Reload')?.disabled);
  if (!reloadDisabled) throw Error('Reload requires a connected preview, while Fork can export source independently');
  return ['preview startup waits for its channel without disabling source export', ...(await forkScenario(page, baseURL)).map(check => 'unconnected preview: ' + check)];
}
