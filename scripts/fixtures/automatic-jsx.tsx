import { ok, createApplication, createContext, useContext, defineOperation, Operation } from 'koyuki';
const Actor = createContext<string>();
let mounted = 0, saved = 0;
const first = defineOperation('jsx.first.v1', () => {
  const actor = useContext(Actor);
  return { load: async (value: number) => ok(value), execute: (value: number) => ok(`${actor}:${value}`),
    save: async (value: string) => { saved++; return ok(value); } };
});
const second = defineOperation('jsx.second.v1', () => {
  const actor = useContext(Actor);
  return { load: async (value: number) => ok(value), execute: (value: number) => ok(`${actor}:${value}`),
    save: async (value: string) => { saved++; return ok(value); } };
});
function Business(props: { label: string }) {
  const { label } = props;
  if (Object.hasOwn(props, 'key')) throw new Error('JSXKeyLeakedIntoBusinessProps');
  mounted++;
  if (useContext(Actor) !== label) throw new Error('ProviderDidNotPrecedeEvaluation');
  return <><Operation operation={first} /><Operation operation={second} /></>;
}
const tree = <Actor.Provider value="alice"><Business key="business" label="alice" /></Actor.Provider>;
if (mounted || saved) throw new Error('JSXEvaluatedEagerly');
const app = createApplication(tree);
if (saved) throw new Error('MountSavedBusinessState');
const a = await app.execute(first, 1), b = await app.execute(second, 2);
if (!a.ok || a.value !== 'alice:1' || !b.ok || b.value !== 'alice:2') throw new Error('IncorrectAutomaticJSX');
if (false) {
  // @ts-expect-error Required component props stay checked without React types.
  void <Business />;
  // @ts-expect-error Provider values retain their Context type.
  void <Actor.Provider value={123}><Business label="alice" /></Actor.Provider>;
  // @ts-expect-error JSX registration requires an operation declaration.
  void <Operation operation="jsx.first.v1" />;
  // @ts-expect-error Composition keys are strings or numbers, not business objects.
  void <Business key={{ id: 'wrong' }} label="alice" />;
}
console.log('Automatic JSX: fragments, props, deferred Providers and explicit execution passed.');
