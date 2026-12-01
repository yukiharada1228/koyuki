import {build} from 'esbuild';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
const root=resolve(import.meta.dirname,'..');
const consumer=process.argv[2]&&resolve(process.argv[2]);
if(!consumer)throw Error('Usage: node scripts/verify-alpha11-browser.mjs /path/to/candidate-consumer [--serve]');
const manifest=JSON.parse(readFileSync(join(consumer,'node_modules/koyuki/package.json')));
if(manifest.name!=='koyuki'||!/^\d+\.\d+\.\d+-alpha\.\d+$/.test(manifest.version))throw Error('Expected installed Koyuki alpha package');
mkdirSync(join(root,'artifacts'),{recursive:true});
const evidence=mkdtempSync(join(root,'artifacts/alpha11-browser-'));
const source=readFileSync(join(root,'scripts/fixtures/alpha11-browser.ts'),'utf8');
const bundled=await build({absWorkingDir:consumer,stdin:{resolveDir:consumer,contents:source,loader:'ts',sourcefile:'alpha11-browser.ts'},bundle:true,platform:'browser',format:'iife',write:false});
writeFileSync(join(evidence,'browser-bundle.js'),bundled.outputFiles[0].contents);
writeFileSync(join(evidence,'index.html'),'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Koyuki alpha browser contract</title><style>body{font:16px system-ui;max-width:1000px;margin:32px auto;padding:16px}button{font:inherit;padding:12px}pre{background:#f3f5f7;padding:16px;white-space:pre-wrap}body[data-status="passed"] h1{color:#176b36}body[data-status="failed"] h1{color:#ad2020}</style><body data-status="ready"><h1>Koyuki alpha browser contract</h1><p>Local candidate package · public imports · in-memory test data only</p><button>Run browser contracts</button><pre>Ready</pre><script src="/browser-bundle.js"></script></body></html>');
const metadata={consumer,package:manifest.version,evidence,bundleBytes:bundled.outputFiles[0].contents.length,bundleSha256:createHash('sha256').update(bundled.outputFiles[0].contents).digest('hex')};
writeFileSync(join(evidence,'build.json'),JSON.stringify(metadata,null,2)+'\n');
console.log(JSON.stringify(metadata));
if(process.argv.includes('--serve')){
 const server=createServer((request,response)=>{
  const file=request.url==='/'?'index.html':request.url==='/browser-bundle.js'?'browser-bundle.js':null;
  if(!file){response.writeHead(request.url==='/favicon.ico'?204:404);response.end();return;}
  response.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'text/html');response.end(readFileSync(join(evidence,file)));
 });
 server.listen(0,'127.0.0.1',()=>console.log(JSON.stringify({url:'http://127.0.0.1:'+server.address().port,evidence,pid:process.pid})));
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close());
}
