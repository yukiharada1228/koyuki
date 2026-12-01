import {cpSync,copyFileSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync,readdirSync,symlinkSync} from 'node:fs';
import {join,resolve,relative} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..');
mkdirSync(join(root,'artifacts'),{recursive:true});
const evidence=mkdtempSync(join(root,'artifacts/booking-authoring-alpha12-'));
const project=join(evidence,'project'),control=join(evidence,'maintainer-control');
mkdirSync(project);mkdirSync(control);
const sourceCommit='5e5251ff8472950a16279a2ab26edd483127b2ec';
const sourceFile=file=>{const result=spawnSync('git',['show',sourceCommit+':scripts/fixtures/booking-alpha11-study/'+file],{cwd:root,encoding:'utf8'});assert.equal(result.status,0,'Missing frozen study source: '+file);return result.stdout;};
for(const file of ['model.ts','domain.ts','ports.ts','repository.ts','use-case.ts','fixtures.ts','main.tsx','http.tsx','serve.tsx','test-support.ts','tsconfig.json'])writeFileSync(join(project,file),sourceFile(file));
for(const file of ['app.tsx','domain.test.ts','contracts.test.tsx','capture-boundary.test.ts','test-support.ts','type-contracts.tsx','verify.mjs'])writeFileSync(join(control,file),sourceFile(file));
const pkg=JSON.parse(sourceFile('package.json'));
pkg.name='koyuki-booking-alpha12-authoring-study';pkg.dependencies.koyuki='0.1.0-alpha.12';pkg.scripts={check:pkg.scripts.check,'check:ts6':pkg.scripts['check:ts6'],start:pkg.scripts.start};
writeFileSync(join(project,'package.json'),JSON.stringify(pkg,null,2)+'\n');
cpSync(join(root,'website/content'),join(project,'docs'),{recursive:true});
writeFileSync(join(project,'app.tsx'),'// Implement the composition described in TASK.md here.\nexport {};\n');
writeFileSync(join(project,'TASK.md'),`# Booking composition study (published alpha.12)

Implement app.tsx using React and the public Koyuki imports. The supplied model, pure domain workflow, SQLite repository and createBookingUseCase are already implemented. This is a composition task, not a request to implement persistence or a new runner.

Export typed operation declarations creation, change and cancellation named booking.create.v1, booking.change.v1 and booking.cancel.v1. Their inputs are CreateInput, ChangeInput and CancelInput; their execution returns Promise<BookingReport>.

Export ServiceProps and BookingService(props), accepting repository: Repository, actor: ActorId, notify: (event: Notification) => Promise<void>, clock: () => number and required cancellationHours: number. A React Context and custom Hook should supply dependencies to the operations. Keep cancellation rules in the supplied pure domain workflow. Validate the policy with parsePolicy. Re-rendering BookingService with a different cancellationHours must affect subsequent executions without changing global state or the workflow. Different roots/actors/repositories must remain isolated.

Use createBookingUseCase to retain replay, capture and persistence semantics. Only a successful business result should trigger repository.deliver(actor, notify); attach its returned failures as deliveryFailures while keeping the business result. Do not turn unexpected exceptions into ordinary business errors. Do not add a save/replay loop.

Export async startService(props), rendering BookingService into createServerRoot and returning the root. If initial rendering fails, release the root before rejecting. This API supports the supplied main/HTTP entry points; it is a study compatibility requirement, not a new SDK API.

Allowed: this project, docs snapshot, installed public README and .d.ts; ordinary TypeScript/React knowledge. Do not inspect SDK implementation JS, the original repository, history, other artifacts, maintainer-control or reference answers. This is procedural isolation, not an OS sandbox.

Only edit app.tsx, add participant.test.tsx if useful, and write STUDY.md plus a command log. Do not change supplied core, package/lockfile, docs, configuration or test expectations. Use no any or unchecked type assertions. Record every command and first failures, concepts requiring lookup, required type annotations and remaining handwritten wiring. Do not claim human usability evidence. Run npm run check and npm run check:ts6, and any tests you add. A separate maintainer assessment follows submission.
`);
const files={};function collect(dir,base=''){for(const entry of readdirSync(dir,{withFileTypes:true})){const name=join(base,entry.name),file=join(dir,entry.name);if(entry.isDirectory())collect(file,name);else files[name]=createHash('sha256').update(readFileSync(file)).digest('hex');}}collect(project);
writeFileSync(join(evidence,'manifest.json'),JSON.stringify({preparedAt:new Date().toISOString(),version:pkg.dependencies.koyuki,sourceCommit,project,control,files,editable:['app.tsx','participant.test.tsx','STUDY.md','commands.jsonl'],limits:'Procedural isolation; AI study, not human evidence. Existing reference app already implements cancellationHours; it is withheld, not missing functionality.'},null,2)+'\n');
const install=spawnSync('npm',['install','--ignore-scripts','--no-audit','--no-fund'],{cwd:project,encoding:'utf8',maxBuffer:16*1024*1024});
writeFileSync(join(evidence,'install.log'),(install.stdout??'')+(install.stderr??''));
assert.equal(install.status,0,'Public package installation failed; see '+evidence);
const manifestPath=join(evidence,'manifest.json'),manifest=JSON.parse(readFileSync(manifestPath));
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
manifest.lockfileSha256=hash(join(project,'package-lock.json'));
manifest.install=JSON.parse(readFileSync(join(project,'package-lock.json'))).packages['node_modules/koyuki'];
assert.equal(manifest.install.version,pkg.dependencies.koyuki);
assert(manifest.install.resolved.startsWith('https://registry.npmjs.org/koyuki/'));
writeFileSync(manifestPath,JSON.stringify(manifest,null,2)+'\n');
for(const file of readdirSync(project,{withFileTypes:true}))if(file.isFile()&&file.name!=='app.tsx')copyFileSync(join(project,file.name),join(control,file.name));
// Controls use exactly the installed public dependency tree, never a source alias.
symlinkSync(join(project,'node_modules'),join(control,'node_modules'),'dir');
const verifier=join(control,'verify.mjs');writeFileSync(verifier,readFileSync(verifier,'utf8').replace("pkg.resolved.startsWith('file:')","pkg.resolved.startsWith('https://registry.npmjs.org/koyuki/')"));
copyFileSync(join(root,'scripts/fixtures/booking-authoring-study/props.test.tsx'),join(control,'props.test.tsx'));
const frozenFiles=[join(root,'scripts/fixtures/booking-authoring-study/props.test.tsx'),...readdirSync(control,{withFileTypes:true}).filter(f=>f.isFile()).map(f=>join(control,f.name))];
writeFileSync(join(evidence,'assessment-frozen.json'),JSON.stringify({frozenAt:new Date().toISOString(),files:Object.fromEntries(frozenFiles.map(file=>[relative(root,file),hash(file)]))},null,2)+'\n');
console.log(evidence);
