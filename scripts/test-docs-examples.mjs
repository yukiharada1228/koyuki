import {mkdtempSync,copyFileSync,writeFileSync,existsSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';import{resolve,join}from'node:path';import{execFileSync}from'node:child_process';
const root=resolve(import.meta.dirname,'..');const cwd=mkdtempSync(join(tmpdir(),'koyuki-docs-'));
const run=(cmd,args,dir=cwd)=>execFileSync(cmd,args,{cwd:dir,encoding:'utf8',stdio:['ignore','pipe','pipe']});
const packed=process.argv.includes('--registry')?null:JSON.parse(run('npm',['pack','--json','--pack-destination',cwd],root))[0];
writeFileSync(join(cwd,'package.json'),JSON.stringify({private:true,type:'module',dependencies:{koyuki:packed?join(cwd,packed.filename):'0.1.0-alpha.8'},devDependencies:{typescript:'7.0.2',tsx:'4.23.15'}}));
for(const file of ['quickstart.tsx','expense-lesson.tsx'])copyFileSync(join(root,'website/examples',file),join(cwd,file));
writeFileSync(join(cwd,'run.ts'),`import{demo}from'./quickstart.js';import{verifyLesson}from'./expense-lesson.js';const result=await demo();if(!result.ok)throw Error('QuickStartFailed');await verifyLesson();`);
writeFileSync(join(cwd,'tsconfig.json'),JSON.stringify({compilerOptions:{target:'ES2022',module:'NodeNext',moduleResolution:'NodeNext',strict:true,jsx:'react',jsxFactory:'h',lib:['ES2022','DOM'],types:[],noEmit:true},include:['*.ts','*.tsx']}));
run('npm',['install','--ignore-scripts','--no-audit','--no-fund']);
for(const version of ['7.0.2','6.0.3']){
 if(version.startsWith('6'))run('npm',['install','--save-dev','typescript@'+version,'--ignore-scripts','--no-audit','--no-fund']);
 run('npx',['tsc']);if(existsSync(join(cwd,'declaration-client.ts')))unlinkSync(join(cwd,'declaration-client.ts'));run('npx',['tsc','--noEmit','false','--declaration','--emitDeclarationOnly','--outDir','declarations']);
 writeFileSync(join(cwd,'declaration-client.ts'),`import{verifyLesson}from'./declarations/expense-lesson.js';export const verify=verifyLesson;`);run('npx',['tsc']);
 console.log(run('npx',['tsx','run.ts']));console.log('Docs public import / declarations / negative types TS',version,'passed');
}
console.log('Preserved docs consumer:',cwd);
