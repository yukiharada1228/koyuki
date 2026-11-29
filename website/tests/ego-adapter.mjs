import {docsScenario} from './scenarios.mjs';
import{mkdirSync,writeFileSync}from'node:fs';import{resolve}from'node:path';
export async function runEgo(task,{baseURL='http://127.0.0.1:4173',output}) {
 const page=task.page('p1');mkdirSync(output,{recursive:true});
 await page.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 const checks=await docsScenario(page,{baseURL,viewport:(width,height)=>page.cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600}),screenshot:name=>page.screenshot({path:resolve(output,name+'.png')})});
 writeFileSync(resolve(output,'results.json'),JSON.stringify({engine:'Ego Lite',checks},null,2));
 return {spaceId:task.spaceId,output,checks};
}
