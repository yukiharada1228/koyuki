import {readFileSync,mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..');const readme=readFileSync(join(root,'README.md'),'utf8');
mkdirSync(join(root,'artifacts'),{recursive:true});const dir=mkdtempSync(join(root,'artifacts/readme-alpha10-'));
const code=[...readme.matchAll(/```tsx\n([\s\S]*?)```/g)];assert.equal(code.length,1);
writeFileSync(join(dir,'app.tsx'),code[0][1]);
writeFileSync(join(dir,'tsconfig.json'),JSON.stringify(JSON.parse(readme.match(/```json\n([\s\S]*?)```/)[1])));
writeFileSync(join(dir,'package.json'),JSON.stringify({private:true,type:'module'}));
for(const [label,args] of [['install',['install','--ignore-scripts','--no-audit','--no-fund','koyuki@0.1.0-alpha.10','react@19.3.1','typescript@7.0.2','tsx@4.23.15','@types/react@19.3.0']],['typecheck',['exec','--','tsc','--noEmit']],['execute',['exec','--','tsx','app.tsx']]]){
 const r=spawnSync('npm',args,{cwd:dir,encoding:'utf8',maxBuffer:8*1024*1024});writeFileSync(join(dir,label+'.log'),r.stdout+r.stderr);assert.equal(r.status,0,label+': '+r.stdout+r.stderr);
}
const links=[];
for(const match of readme.matchAll(/\]\((https:[^)]+)\)/g)){
 const url=match[1];let response=await fetch(url);
 for(let attempt=0;attempt<2&&response.status>=500;attempt++)response=await fetch(url);
 if(!response.ok&&response.status>=500){
  const raw=url.replace('https://github.com/','https://raw.githubusercontent.com/').replace('/blob/','/');
  const source=await fetch(raw);assert(source.ok,raw+': '+source.status);
  links.push({url,status:response.status,source:raw,sourceStatus:source.status});
 }else{assert(response.ok,url+': '+response.status);links.push({url,status:response.status});}
}
writeFileSync(join(dir,'links.json'),JSON.stringify(links,null,2));console.log('Published alpha.10 README example and '+links.length+' links passed: '+dir);
