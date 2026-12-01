import {test} from 'node:test';import assert from 'node:assert/strict';
import {workflow,process,ok,withReplay,type WorkflowCapture} from 'koyuki';
test('alpha.11 opt-in selects inner rules without a bridge',async()=>{
 const flow=workflow('inner-rule',(value:number)=>ok(value+1));
 const capture:WorkflowCapture<string,string>={input:(_value,step)=>step,result:(_result,step)=>step};
 const direct=flow.inspect(1,capture);assert(direct.observations.some(o=>o.step==='inner-rule'));
 const command=process<number>().effect('nested',process<number>().through(flow));
 const report=await command.runDetailed(1,{...capture,includeNested:true});
 assert(report.trace.some(t=>t.step==='inner-rule'));
 assert(report.observations.some(o=>o.step==='inner-rule'));
 const action=process<number>().effect('save',async value=>ok({kind:'committed' as const,value}));
 const replay=withReplay(action,{lookup:()=>ok({kind:'missing' as const}),resolveAfter:()=>false});
 const replayed=await replay.runDetailed(1,{...capture,includeNested:true});
 assert(replayed.observations.length>0);
});
