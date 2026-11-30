const core = await import('koyuki/core');
const app = await import('koyuki');
const result = await app.process().through(core.workflow('increment', n => core.ok(n + 1))).run(2);
if (!result.ok || result.value !== 3) throw Error('Headless execution failed');
