import {docsScenario} from './scenarios.mjs';
import{mkdirSync,writeFileSync}from'node:fs';import{resolve}from'node:path';
export async function runEgo(task,{baseURL='http://127.0.0.1:4173',output}) {
 const page=task.page('p1');mkdirSync(output,{recursive:true});
 await page.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 try {
  const checks=await docsScenario(page,{baseURL,viewport:(width,height)=>page.cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600}),screenshot:name=>page.screenshot({path:resolve(output,name+'.png')}),record:(name,data)=>writeFileSync(resolve(output,name+'.json'),JSON.stringify(data,null,2))});
  writeFileSync(resolve(output,'results.json'),JSON.stringify({engine:'Ego Lite',checks},null,2));
  return {spaceId:task.spaceId,output,checks};
 } catch(error) {
  const failure={engine:'Ego Lite',spaceId:task.spaceId,message:error instanceof Error?error.message:String(error)};
  try { failure.url=await page.url(); failure.snapshot=await page.snapshot(); }
  catch(observationError) { failure.observationError=String(observationError); }
  try { await page.screenshot({path:resolve(output,'failure.png')}); }
  catch(screenshotError) { failure.screenshotError=String(screenshotError); }
  writeFileSync(resolve(output,'failure.json'),JSON.stringify(failure,null,2));
  throw error;
 }
}
