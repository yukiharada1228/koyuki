import { chromium } from '@playwright/test';
import{mkdirSync,writeFileSync,readFileSync}from'node:fs';import{resolve}from'node:path';
import{docsScenario}from'./scenarios.mjs';
import{previewStartupScenario}from'./fork-scenario.mjs';
import{playwrightPage}from'./playwright-adapter.mjs';
const browser=await chromium.launch();
const context=await browser.newContext({permissions:['clipboard-read','clipboard-write'],reducedMotion:'reduce'});
const tab=await context.newPage();const output=resolve('artifacts/docs-browser-'+Date.now());mkdirSync(output,{recursive:true});
const monitor=await context.newCDPSession(tab),diagnostics=[];
let monitorControl;
try {
 monitor.on('Runtime.consoleAPICalled',event=>{if(['error','assert'].includes(event.type))diagnostics.push({kind:'console',message:event.args.map(arg=>arg.description??arg.value??arg.type).join(' ')});});
 monitor.on('Runtime.exceptionThrown',event=>diagnostics.push({kind:'exception',message:event.exceptionDetails.exception?.description||event.exceptionDetails.text}));
 monitor.on('Log.entryAdded',({entry})=>{if(entry.source==='security')diagnostics.push({kind:'security',...entry});});
 await monitor.send('Runtime.enable');await monitor.send('Log.enable');
 await tab.evaluate(()=>{
  window.__koyukiCiMonitor={error:false,rejection:false};
  addEventListener('error',event=>{if(event.message.includes('KoyukiCiExceptionControl'))window.__koyukiCiMonitor.error=true;});
  addEventListener('unhandledrejection',event=>{if(String(event.reason).includes('KoyukiCiRejectionControl'))window.__koyukiCiMonitor.rejection=true;});
  console.error('KoyukiCiConsoleControl');
  setTimeout(()=>{throw Error('KoyukiCiExceptionControl');},0);
  Promise.reject(Error('KoyukiCiRejectionControl'));
 });
 await tab.waitForFunction(()=>window.__koyukiCiMonitor.error&&window.__koyukiCiMonitor.rejection);
 monitorControl=[...diagnostics];
 if(!['KoyukiCiConsoleControl','KoyukiCiExceptionControl','KoyukiCiRejectionControl'].every(marker=>monitorControl.some(entry=>entry.message.includes(marker))))throw Error('Browser diagnostics positive control failed');
 diagnostics.length=0;
 const page=playwrightPage(tab,context.request);
 const checks=await docsScenario(page,{baseURL:process.env.DOCS_URL||'http://127.0.0.1:4173',viewport:(width,height)=>tab.setViewportSize({width,height}),screenshot:name=>tab.screenshot({path:resolve(output,name+'.png')}),record:(name,data)=>writeFileSync(resolve(output,name+'.json'),JSON.stringify(data,null,2))});
 const startupOffset=diagnostics.length;
 const clientVersion=JSON.parse(readFileSync(new URL('../../node_modules/@codesandbox/sandpack-client/package.json',import.meta.url),'utf8')).version;
 const previewPattern='https://'+clientVersion.replaceAll('.','-')+'-sandpack.codesandbox.io/**';
 await context.route(previewPattern,route=>route.abort());
 try {
  checks.push(...await previewStartupScenario(page,process.env.DOCS_URL||'http://127.0.0.1:4173'));
  const startupDiagnostics=diagnostics.slice(startupOffset);
  writeFileSync(resolve(output,'preview-startup.json'),JSON.stringify({blockedPreview:previewPattern,diagnostics:startupDiagnostics},null,2));
  if(startupDiagnostics.length)throw Error('Unconnected preview generated runtime/security diagnostics: '+JSON.stringify(startupDiagnostics));
  checks.push('unconnected preview emits no runtime or security diagnostic');
 } finally {
  await context.unroute(previewPattern);
 }
 writeFileSync(resolve(output,'runtime-diagnostics.json'),JSON.stringify({monitorControl,diagnostics},null,2));
 if(diagnostics.length)throw Error('Document runtime/security diagnostics: '+JSON.stringify(diagnostics));
 checks.push('browser monitor captures console errors, exceptions and rejected Promises','all document scenarios emit no console errors, uncaught exceptions or security diagnostics');
 writeFileSync(resolve(output,'results.json'),JSON.stringify({engine:'Chromium / Playwright',checks},null,2));console.log(JSON.stringify({output,checks},null,2));
}catch(error){
 writeFileSync(resolve(output,'runtime-diagnostics.json'),JSON.stringify({monitorControl,diagnostics},null,2));
 writeFileSync(resolve(output,'failure.json'),JSON.stringify({engine:'Chromium / Playwright',error:String(error),url:tab.url()},null,2));
 await tab.screenshot({path:resolve(output,'failure.png')}).catch(()=>{});
 throw error;
}finally{try{await monitor.detach();}finally{await browser.close();}}
