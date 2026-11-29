import { chromium } from '@playwright/test';
import{mkdirSync,writeFileSync}from'node:fs';import{resolve}from'node:path';
import{docsScenario}from'./scenarios.mjs';
const browser=await chromium.launch();
const context=await browser.newContext({permissions:['clipboard-read','clipboard-write'],reducedMotion:'reduce'});
const tab=await context.newPage();const output=resolve('artifacts/docs-browser-'+Date.now());mkdirSync(output,{recursive:true});
try {
 const page={
  goto:url=>tab.goto(url),reload:()=>tab.reload(),click:s=>tab.locator(s).click(),fill:(s,v)=>tab.locator(s).fill(v),press:(s,k)=>tab.locator(s).press(k),evaluate:(fn,arg)=>tab.evaluate(fn,arg),waitForSelector:s=>tab.waitForSelector(s),waitForFunction:fn=>tab.waitForFunction(fn),fetch:async url=>{const r=await context.request.get(url);return{status:r.status()};},
 };
 const checks=await docsScenario(page,{baseURL:process.env.DOCS_URL||'http://127.0.0.1:4173',viewport:(width,height)=>tab.setViewportSize({width,height}),screenshot:name=>tab.screenshot({path:resolve(output,name+'.png')})});
 writeFileSync(resolve(output,'results.json'),JSON.stringify({engine:'Chromium / Playwright',checks},null,2));console.log(JSON.stringify({output,checks},null,2));
}catch(error){
 writeFileSync(resolve(output,'failure.json'),JSON.stringify({engine:'Chromium / Playwright',error:String(error),url:tab.url()},null,2));
 await tab.screenshot({path:resolve(output,'failure.png')}).catch(()=>{});
 throw error;
}finally{await browser.close();}
