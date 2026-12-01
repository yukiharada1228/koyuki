import {mkdirSync,mkdtempSync,cpSync,existsSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
const root=resolve(import.meta.dirname,'..');
const prepare=process.argv[2]==='--prepare'&&process.argv[3];
if(!prepare&&process.argv[2]!=='--verify')throw Error('Use --prepare /unused/path or --verify');
mkdirSync(join(root,'artifacts'),{recursive:true});
const evidence=mkdtempSync(join(root,'artifacts/booking-alpha10-consumer-'));
const consumer=prepare?resolve(prepare):join(evidence,'consumer');
if(existsSync(consumer))throw Error('Refusing to overwrite existing project');
cpSync(join(root,'scripts/fixtures/booking-alpha10-study'),consumer,{recursive:true});
if(prepare){console.log('Prepared published-alpha.10 project: '+consumer);process.exit(0);}
for(const [label,args] of [['install',['ci','--ignore-scripts','--no-audit','--no-fund']],['validation',['run','verify']]]){
 const r=spawnSync('npm',args,{cwd:consumer,encoding:'utf8',maxBuffer:12*1024*1024});
 writeFileSync(join(evidence,label+'.log'),r.stdout+r.stderr);
 if(r.status!==0)throw Error('Published alpha.10 study failed: '+join(evidence,label+'.log'));
}
console.log('Published alpha.10 study passed; retained consumer: '+consumer);
