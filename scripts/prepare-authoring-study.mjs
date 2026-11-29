import {expandExamples} from '../website/content-source.mjs';
import{mkdtempSync,mkdirSync,copyFileSync,cpSync,writeFileSync,readFileSync,readdirSync}from'node:fs';import{join,resolve}from'node:path';import{tmpdir}from'node:os';
const root=resolve(import.meta.dirname,'..');const target=mkdtempSync(join(tmpdir(),'koyuki-blind-authoring-'));mkdirSync(join(target,'docs'));
for(const f of ['domain.ts','application.tsx'])copyFileSync(join(root,'examples/expenses-workers',f),join(target,f));
cpSync(join(root,'website/content'),join(target,'docs'),{recursive:true});copyFileSync(join(root,'scripts/fixtures/authoring-study/TASK.md'),join(target,'TASK.md'));
for(const entry of readdirSync(join(target,'docs'),{recursive:true,withFileTypes:true})){if(entry.isFile()&&entry.name.endsWith('.md')){const path=join(entry.parentPath,entry.name);writeFileSync(path,expandExamples(readFileSync(path,'utf8'),root));}}
writeFileSync(join(target,'package.json'),JSON.stringify({private:true,type:'module',dependencies:{koyuki:'0.1.0-alpha.8',valibot:'1.5.0'},devDependencies:{typescript:'7.0.2',tsx:'4.23.15'}},null,2));
writeFileSync(join(target,'tsconfig.json'),JSON.stringify({compilerOptions:{target:'ES2022',module:'NodeNext',moduleResolution:'NodeNext',strict:true,jsx:'react-jsx',jsxImportSource:'koyuki',lib:['ES2022','DOM'],types:[],noEmit:true},include:['*.ts','*.tsx']},null,2));console.log(target);
