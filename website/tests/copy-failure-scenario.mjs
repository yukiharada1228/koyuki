/** Clipboard refusal must not orphan a later Markdown rejection. */
export async function copyFailureScenario(page,{baseURL,screenshot}) {
  const checks=[];
  try {
    for(const consumesBlob of [false,true]) {
      await page.goto(baseURL+'/learn/domain');
      await page.waitForSelector('button[data-copy-page]');
      await page.evaluate(consumes=>{
        window.__copyFailure={errors:[],reject:null};
        addEventListener('unhandledrejection',event=>{
          window.__copyFailure.errors.push(String(event.reason));event.preventDefault();
        });
        const original=window.fetch;
        window.fetch=(...args)=>String(args[0]).endsWith('.md')
          ?new Promise((_,reject)=>{window.__copyFailure.reject=reject;}):original(...args);
        window.ClipboardItem=class {constructor(values){this.values=values;}};
        Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
          write:items=>consumes?Promise.all(items.map(item=>item.values['text/plain'])):Promise.reject(Error('ClipboardDenied')),
        }});
      },consumesBlob);
      await page.click('button[data-copy-page]');
      await page.waitForFunction(()=>typeof window.__copyFailure.reject==='function');
      if(!consumesBlob)await page.waitForFunction(()=>document.querySelector('[data-copy-page] span').textContent==='コピーできませんでした');
      await page.evaluate(async()=>{
        window.__copyFailure.reject(Error('MarkdownUnavailable'));
        // Cross task boundaries so unhandledrejection can actually be delivered.
        await new Promise(resolve=>setTimeout(resolve,0));
        await new Promise(resolve=>setTimeout(resolve,0));
      });
      await page.waitForFunction(()=>document.querySelector('[data-copy-page] span').textContent==='コピーできませんでした');
      const errors=await page.evaluate(()=>window.__copyFailure.errors);
      if(errors.length)throw Error('Unhandled copy rejection: '+JSON.stringify(errors));
      checks.push('page copy reports failure without orphaned rejection; consumes Blob='+consumesBlob);
      await screenshot('copy-failure-'+consumesBlob);
    }
  } finally {
    // Discard only this page's test doubles/listener, without touching browser storage.
    await page.goto(baseURL+'/learn/domain');
  }
  return checks;
}
